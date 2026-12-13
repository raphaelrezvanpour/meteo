"""Essai (jetable) pour la neige au sol : bulletins d'avalanche (actuels et, si l'API le permet, passés), hauteurs de neige mesurées
aux stations Météo-France (paquet horaire), météo passée (Open-Meteo) aux altitudes des bulletins. Sortie : neige_sol/. Ne publie rien."""
import os, json, time, subprocess, datetime as dt, xml.etree.ElementTree as ET, requests
O = 'neige_sol'; os.makedirs(O, exist_ok=True); R = requests.Session(); R.headers['User-Agent'] = 'embellie-essai'
M = json.load(open('outils/neige_sol_massifs.json')); J = []
def log(*a): print(*a, flush=True); J.append(' '.join(map(str, a)))
K = os.environ.get('METEOFRANCE_CLE'); A = 'https://public-api.meteofrance.fr/public/DPBRA/v1'
def num(x):
    try: return int(float(x))
    except (TypeError, ValueError): return None
def lit(c):
    X = ET.fromstring(c); E = X.find('ENNEIGEMENT'); N = X.find('NEIGEFRAICHE')
    return dict(d=X.attrib.get('DATEBULLETIN'), enn=dict(date=E.get('DATE'), nord=num(E.get('LimiteNord')), sud=num(E.get('LimiteSud')), niv=[[num(n.get('ALTI')), num(n.get('N')), num(n.get('S'))] for n in E.findall('NIVEAU')]) if E is not None else None,
                nf=dict(alt=num(N.get('ALTITUDESS')), j=[[n.get('DATE', '')[:10], num(n.get('SS24Min')), num(n.get('SS24Max'))] for n in N.findall('NEIGE24H')]) if N is not None else None)
# 1) l'API rend-elle un bulletin passé ? (on compare la date du bulletin rendu)
ok = None
if K:
    for p in ['date', 'date-bulletin', 'dateBulletin', 'datebulletin', 'date_bulletin', 'jour']:
        for v in ['2026-12-08', '20261208', '2026-12-08T16:00:00']:
            try:
                r = R.get(A + '/massif/BRA', params={'id-massif': 3, 'format': 'xml', p: v}, headers={'apikey': K}, timeout=40)
                d = lit(r.content)['d'] if r.status_code == 200 else None; log('api', p, v, r.status_code, d)
                if d and d[:10] < '2026-12-12': ok = (p, v); break
            except Exception as e: log('api', p, v, repr(e)[:100])
            time.sleep(1.2)
        if ok: break
hist = {}
if ok:
    p, f = ok
    for i in range(14):
        day = dt.date(2026, 11, 30) + dt.timedelta(days=i)
        for m in M:
            try:
                r = R.get(A + '/massif/BRA', params={'id-massif': m['c'], 'format': 'xml', p: day.isoformat() if '-' in f else day.strftime('%Y%m%d')}, headers={'apikey': K}, timeout=40)
                if r.status_code == 200: hist.setdefault(str(m['c']), []).append(lit(r.content))
            except Exception as e: log('hist', m['c'], day, repr(e)[:80])
            time.sleep(1.3)
    log('archive API :', sum(len(v) for v in hist.values()), 'bulletins')
json.dump(hist, open(f'{O}/bra_hist.json', 'w'), ensure_ascii=False)
# 2) bulletins du jour
if K: log(subprocess.run(['python', 'outils/bra.py', O], capture_output=True, text=True).stdout[-300:])
# 3) hauteurs de neige mesurées (paquet horaire, dernières 24 h) dans les départements de montagne
B = 'https://public-api.meteofrance.fr/public/DPPaquetObs'; OB = []
if K:
    for dep in ['01', '04', '05', '06', '09', '15', '25', '31', '38', '39', '63', '64', '65', '66', '68', '73', '74', '88', '2A', '2B']:
        for v in ('v2', 'v1'):
            try: r = R.get(f'{B}/{v}/paquet/horaire', params={'id-departement': dep, 'format': 'json'}, headers={'apikey': K, 'accept': '*/*'}, timeout=60)
            except Exception as e: log('obs', dep, repr(e)[:80]); continue
            if r.status_code == 200:
                L = r.json()
                if L and dep == '74': log('obs clés', sorted(L[0].keys()))
                OB += [dict(dep=dep, **x) for x in L if any(x.get(k) is not None for k in ('sss', 'ht_neige', 'neige'))]; break
            log('obs', dep, v, r.status_code)
        time.sleep(.8)
    log('obs neige :', len(OB), 'mesures,', len({(x.get('lat'), x.get('lon')) for x in OB}), 'stations')
json.dump(OB, open(f'{O}/obs_neige.json', 'w'), ensure_ascii=False)
# 4) météo passée (Open-Meteo, prévisions archivées, modèles Météo-France) au centre de chaque massif, à chaque altitude du bulletin
D0, D1 = dt.date(2026, 11, 25), dt.date(2026, 12, 13)
P = [(m['c'], m['la'], m['lo'], z) for m in M for z in (m['alts'] or [])]
V = 'temperature_2m,precipitation,rain,snowfall,snow_depth'; met = {}
for mod in ('meteofrance_seamless',):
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
        for p, y in zip(q, x): met[mod].append(dict(c=p[0], la=p[1], lo=p[2], z=p[3], zm=y.get('elevation'), t0=y['hourly']['time'][0], **{k: y['hourly'].get(k) for k in V.split(',')}))
    log('open-meteo', mod, len(met[mod]), 'points')
json.dump(dict(points=P, met=met), open(f'{O}/meteo.json', 'w')); open(f'{O}/journal.txt', 'w').write('\n'.join(J))
