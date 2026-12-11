"""Sonde ponctuelle : le flux SkiRadar est-il vivant ? (nombre de stations, données de neige et de pistes, fraîcheur)"""
import json, collections, datetime as dt, requests, time
U = 'https://api.skiradar.fr/api/v1/geo-feed'
S, p = [], 1
while True:
    r = requests.get(U, params={'niche': 'montagne', 'limit': 500, 'page': p}, timeout=60, headers={'User-Agent': 'Embellie (meteo; essai)'}); print('page', p, r.status_code, len(r.content), 'octets')
    if r.status_code != 200: break
    j = r.json(); L = j.get('stations') or j.get('items') or j.get('data') or j.get('features') or (j if isinstance(j, list) else [])
    if not L: print('clés :', list(j)[:20] if isinstance(j, dict) else type(j)); break
    S += L; print('  total', j.get('total'), 'pages', j.get('totalPages'), 'généré', j.get('generatedAt'))
    if p >= (j.get('totalPages') or 1): break
    p += 1; time.sleep(3)
print('stations :', len(S)); json.dump(S, open('skiradar.json', 'w'), ensure_ascii=False)
if S: print('champs :', sorted(S[0].keys())); print('exemple neige :', json.dumps(S[0].get('neige'), ensure_ascii=False)[:600]); print('exemple pistes :', json.dumps(S[0].get('pistes'), ensure_ascii=False)[:400]); print('exemple neigeObservee :', json.dumps(S[0].get('neigeObservee'), ensure_ascii=False)[:400]); print('exemple webcams :', json.dumps(S[0].get('webcams'), ensure_ascii=False)[:300])
now = dt.datetime.now(dt.timezone.utc); age = collections.Counter(); avec = 0; pist = 0; obs = 0; ouv = 0; cam = 0
def date(x):
    for k in ('releveLe', 'releveAt', 'dateReleve', 'date', 'releve', 'at', 'updatedAt'):
        v = (x or {}).get(k) if isinstance(x, dict) else None
        if v:
            try: return dt.datetime.fromisoformat(str(v).replace('Z', '+00:00'))
            except Exception: pass
for s in S:
    n = s.get('neige'); 
    if n: avec += 1; d = date(n); age['sans date' if not d else '<24h' if (now - d).days < 1 else '<3j' if (now - d).days < 3 else '<30j' if (now - d).days < 30 else 'vieux'] += 1
    pi = s.get('pistes')
    if pi: pist += 1; 
    if isinstance(pi, dict) and (pi.get('ouvertes') or 0) > 0: ouv += 1
    if s.get('neigeObservee'): obs += 1
    if s.get('webcams'): cam += 1
print('exemple complet Chamrousse :', json.dumps([s for s in S if 'chamrousse' in s.get('name','').lower()][:1], ensure_ascii=False)[:2500])
print('avec neige déclarée :', avec, dict(age)); print('avec pistes :', pist, '; dont au moins une ouverte :', ouv); print('avec neige observée (Météo-France ?) :', obs); print('avec webcams :', cam)
for nm in ('Chamrousse', 'Les 7 Laux', 'Villard-de-Lans', 'Tignes', 'Val Thorens', 'La Clusaz', 'Avoriaz', 'Font-Romeu', 'Superbagnères', 'Le Lioran', 'La Bresse', 'Métabief'):
    x = [s for s in S if nm.lower() in s.get('name', '').lower()][:1]
    print(nm, '->', json.dumps({k: x[0].get(k) for k in ('name', 'neige', 'pistes', 'neigeObservee')}, ensure_ascii=False)[:500] if x else 'absente')
