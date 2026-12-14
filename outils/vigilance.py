"""Vigilance officielle de Météo-France (API Données Publiques Vigilance, Licence Ouverte) -> sortie/vigilance.json
Pour chaque département : les phénomènes en jaune, orange ou rouge, avec leur période."""
import datetime as dt, json, os, sys, time, requests
URL = 'https://public-api.meteofrance.fr/public/DPVigilance/v1/cartevigilance/encours'
PHEN = {1: 'vent violent', 2: 'pluie-inondation', 3: 'orages', 4: 'crues', 5: 'neige-verglas', 6: 'canicule', 7: 'grand froid', 8: 'avalanches', 9: 'vagues-submersion'}
def main(out='sortie'):
    cle = os.environ.get('METEOFRANCE_CLE', '').strip()
    if not cle: print('vigilance : pas de clé, rien à faire'); return
    for essai in range(4):
        try:
            r = requests.get(URL, headers={'apikey': cle, 'accept': 'application/json'}, timeout=40)
            if r.status_code == 200: break
            print('vigilance : réponse', r.status_code, r.text[:200], flush=True)
            if r.status_code in (401, 403): return
        except Exception as e: print('vigilance : nouvel essai', repr(e)[:120], flush=True)
        time.sleep(5 * (essai + 1))
    else: return
    j = r.json(); os.makedirs(out, exist_ok=True)
    if os.environ.get('VIG_BRUT'): json.dump(j, open(f'{out}/vigilance-brut.json', 'w'), ensure_ascii=False)
    p = j.get('product', j); dep, fin = {}, []
    for per in p.get('periods', []):
        for d in per.get('timelaps', {}).get('domain_ids', []):
            did = str(d.get('domain_id', ''))
            if not (did.isdigit() or did in ('2A', '2B')) or len(did) > 3: continue   # départements seuls (pas les zones côtières ni la France entière)
            for ph in d.get('phenomenon_items', []):
                for t in ph.get('timelaps_items', []):
                    c = int(t.get('color_id', 1))
                    if c >= 2: dep.setdefault(did, []).append([int(ph.get('phenomenon_id', 0)), c, t.get('begin_time'), t.get('end_time')])
    # fusionne les tranches qui se suivent pour un même phénomène et une même couleur
    for k, L in dep.items():
        L.sort(); M = []
        for x in L:
            if M and M[-1][0] == x[0] and M[-1][1] == x[1] and M[-1][3] >= x[2]: M[-1][3] = max(M[-1][3], x[3])
            else: M.append(x)
        dep[k] = M
    o = dict(maj=p.get('update_time') or dt.datetime.now(dt.timezone.utc).isoformat(), lu=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), noms=PHEN, dep=dep, source='Météo-France, vigilance météorologique')
    json.dump(o, open(f'{out}/vigilance.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print('vigilance : mise à jour', o['maj'], '-', len(dep), 'départements en jaune ou plus', {k: max(x[1] for x in v) for k, v in list(dep.items())[:12]}, flush=True)
if __name__ == '__main__':
    try: main(*sys.argv[1:])
    except Exception as e: print('vigilance : échec', repr(e)[:300])   # jamais bloquant pour le reste du site
