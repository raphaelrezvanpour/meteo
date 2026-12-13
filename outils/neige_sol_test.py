"""Essai (jetable) pour la neige au sol : bulletins d'avalanche passés + météo passée aux altitudes des bulletins.
Sortie : neige_sol/ (archives BRA trouvées, météo horaire Open-Meteo, journal des sondes). Ne publie rien."""
import os, json, time, datetime as dt, xml.etree.ElementTree as ET, requests
O = 'neige_sol'; os.makedirs(O, exist_ok=True); R = requests.Session(); R.headers['User-Agent'] = 'embellie-essai'
M = json.load(open('outils/neige_sol_massifs.json')); J = []
def log(*a): print(*a, flush=True); J.append(' '.join(map(str, a)))
D0, D1 = dt.date(2026, 11, 20), dt.date(2026, 12, 13)
jours = [D0 + dt.timedelta(days=i) for i in range((D1 - D0).days + 1)]
# 1) bulletins passés : archive publique de Météo-France (liste du jour, puis un XML par massif)
B = 'https://donneespubliques.meteofrance.fr/donnees_libres/Pdf/BRA'
def num(x):
    try: return int(float(x))
    except (TypeError, ValueError): return None
hist = {}
for d in jours:
    try: r = R.get(f'{B}/bra.{d:%Y%m%d}.json', timeout=40)
    except Exception as e: log('liste', d, repr(e)[:120]); continue
    log('liste', d, r.status_code, r.text[:160].replace('\n', ' ') if d in (D0, D1) else len(r.text))
    if r.status_code != 200: continue
    try: L = r.json()
    except Exception: continue
    for e in L:
        nom, hs = (e.get('massif'), e.get('heures')) if isinstance(e, dict) else (None, None)
        if not nom or not hs: continue
        h = sorted(hs)[-1]
        try: x = R.get(f'{B}/BRA.{nom}.{h}.xml', timeout=40)
        except Exception as ex: log('xml', nom, h, repr(ex)[:100]); continue
        if x.status_code != 200: log('xml', nom, h, x.status_code); continue
        try:
            X = ET.fromstring(x.content); E = X.find('ENNEIGEMENT'); N = X.find('NEIGEFRAICHE')
            hist.setdefault(nom, []).append(dict(d=X.attrib.get('DATEBULLETIN'), mid=X.attrib.get('ID'), massif=X.attrib.get('MASSIF'),
                enn=dict(date=E.get('DATE'), nord=num(E.get('LimiteNord')), sud=num(E.get('LimiteSud')), niv=[[num(n.get('ALTI')), num(n.get('N')), num(n.get('S'))] for n in E.findall('NIVEAU')]) if E is not None else None,
                nf=dict(alt=num(N.get('ALTITUDESS')), j=[[n.get('DATE', '')[:10], num(n.get('SS24Min')), num(n.get('SS24Max'))] for n in N.findall('NEIGE24H')]) if N is not None else None))
        except Exception as ex: log('xml lu', nom, h, repr(ex)[:100])
        time.sleep(.2)
json.dump(hist, open(f'{O}/bra_hist.json', 'w'), ensure_ascii=False); log('archive BRA :', len(hist), 'massifs,', sum(len(v) for v in hist.values()), 'bulletins')
# 1 bis) sonde de l'API (au cas où l'archive publique ne répondrait plus)
K = os.environ.get('METEOFRANCE_CLE')
if K:
    A = 'https://public-api.meteofrance.fr/public/DPBRA/v1'
    for ch, p in [('/massif/BRA', {'id-massif': 3, 'format': 'xml', 'date': '2026-12-08'}), ('/massif/BRA', {'id-massif': 3, 'format': 'xml', 'date-bulletin': '2026-12-08'}), ('/massif/BRA/archive', {'id-massif': 3}), ('/massif/image/sept-derniers-jours', {'id-massif': 3})]:
        try: r = R.get(A + ch, params=p, headers={'apikey': K}, timeout=40); log('api', ch, p, r.status_code, r.headers.get('content-type'), r.text[:200].replace('\n', ' ') if 'xml' in (r.headers.get('content-type') or '') or 'json' in (r.headers.get('content-type') or '') else len(r.content))
        except Exception as e: log('api', ch, repr(e)[:100])
# 2) météo passée (Open-Meteo, prévisions archivées, modèles Météo-France) au centre de chaque massif, à chaque altitude du bulletin
P = [(m['c'], m['la'], m['lo'], z) for m in M for z in (m['alts'] or [])]
V = 'temperature_2m,precipitation,rain,snowfall,snow_depth'; met = {}
for mod in ('meteofrance_seamless', 'best_match'):
    met[mod] = []
    for i in range(0, len(P), 40):
        q = P[i:i + 40]
        for e in range(4):
            try:
                r = R.get('https://historical-forecast-api.open-meteo.com/v1/forecast', params=dict(latitude=','.join(str(p[1]) for p in q), longitude=','.join(str(p[2]) for p in q), elevation=','.join(str(p[3]) for p in q),
                          hourly=V, models=mod, start_date=str(D0), end_date=str(D1), timezone='GMT'), timeout=120)
                if r.status_code == 200: break
                log('open-meteo', mod, i, r.status_code, r.text[:200])
            except Exception as ex: log('open-meteo', mod, i, repr(ex)[:100])
            time.sleep(10 * (e + 1))
        else: continue
        x = r.json(); x = x if isinstance(x, list) else [x]
        for p, y in zip(q, x): met[mod].append(dict(c=p[0], la=p[1], lo=p[2], z=p[3], zm=y.get('elevation'), t=y['hourly']['time'][0], **{k: y['hourly'].get(k) for k in V.split(',')}))
    log('open-meteo', mod, len(met[mod]), 'points')
json.dump(dict(points=P, met=met), open(f'{O}/meteo.json', 'w')); open(f'{O}/journal.txt', 'w').write('\n'.join(J))
