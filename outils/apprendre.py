"""Apprend les erreurs habituelles des modèles (biais de température) station par station.

- Anciennes prévisions : Open-Meteo « Previous Runs » (prévisions faites 1 à 5 jours avant, ramenées à l'altitude de la station).
- Mesures : fichiers horaires de Météo-France sur data.gouv (Licence Ouverte).
- Résultat : biais/biais.json = pour chaque station, l'écart moyen mesure - prévision du mélange Embellie,
  par délai de prévision (1 à 5 jours) et par tranche de 3 h (heure UTC), rétréci vers 0 quand il y a peu de cas.
"""
import csv, datetime as dt, gzip, io, json, os, sys, time, requests
import numpy as np

JOURS = int(os.environ.get('JOURS_APPRENTISSAGE', 60)); MAXST = int(os.environ.get('STATIONS_APPRENTISSAGE', 300))
MOD = {'aro': 'meteofrance_arome_france_hd', 'arp': 'meteofrance_arpege_europe', 'icon': 'icon_eu', 'ifs': 'ecmwf_ifs025', 'gfs': 'gfs_global'}
# poids du mélange Embellie selon le délai (mêmes que modeles.py) : jours 1-2 horaire AROME/ARPEGE/ICON, ensuite IFS/ARPEGE/ICON/GFS
POIDS = {1: dict(aro=.5, arp=.25, icon=.25), 2: dict(aro=.5, arp=.25, icon=.25), 3: dict(ifs=.35, arp=.2, icon=.2, gfs=.25), 4: dict(ifs=.35, arp=.2, icon=.2, gfs=.25), 5: dict(ifs=.35, arp=.2, icon=.2, gfs=.25)}

def stations():
    alt, pack = {}, {}
    for r in csv.reader(open('obs/stations.csv', encoding='latin-1'), delimiter=';'):
        try: alt[r[0]] = (float(r[3]), float(r[4]), float(r[5])); pack[r[0]] = r[7]
        except (ValueError, IndexError): pass
    vues = {x['geo_id_insee'] for x in json.load(gzip.open('obs/dernieres.json.gz', 'rt')) if x.get('t') is not None}
    S = [(k, *alt[k]) for k in vues if k in alt and 41 < alt[k][0] < 51.5 and -5.5 < alt[k][1] < 10]
    Z = [d for d in os.environ.get('OBS_DEPS', '').split(',') if d]
    if Z: S = [s for s in S if s[0][:2] in Z]
    S.sort(key=lambda s: (pack.get(s[0]) != 'RADOME', s[0])); choix, cases = [], set()   # une station par case de ~35 km, réseau principal d'abord
    for s in S:
        c = (round(s[1] / .32), round(s[2] / .45))
        if c not in cases: cases.add(c); choix.append(s)
    print('stations retenues :', len(choix[:MAXST]), 'sur', len(S), flush=True); return choix[:MAXST]

def mesures(st, d0, d1):
    """Températures horaires mesurées (°C), {station: {AAAAMMJJHH: t}}."""
    q = requests.get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/', timeout=60); q.raise_for_status()
    R = q.json()['resources']; print('data.gouv :', len(R), 'fichiers ; exemples', [x['title'] for x in R if '38' in x['title']][:6], [x['url'] for x in R if '38' in x['title']][:2], flush=True); deps = sorted({s[0][:2] for s in st}); ids = {s[0] for s in st}; O = {}
    for dep in deps:
        rs = sorted([x for x in R if x['title'].startswith(f'HOR_departement_{dep}_periode_')], key=lambda x: x['title'])[-2:]   # les deux périodes les plus récentes
        print('  ', dep, [(x['title'], x['url'][-60:]) for x in rs], flush=True)
        for x in rs:
            try: b = requests.get(x['url'], timeout=300).content
            except Exception as e: print('mesures', dep, repr(e)[:80], flush=True); continue
            f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)) if b[:2] == b'\x1f\x8b' else io.BytesIO(b), encoding='latin-1'); rd = csv.reader(f, delimiter=';'); h = next(rd); iN, iD, iT = h.index('NUM_POSTE'), h.index('AAAAMMJJHH'), h.index('T')
            for r in rd:
                if r[iN] in ids and d0 <= r[iD] <= d1 and r[iT]:
                    try: O.setdefault(r[iN], {})[r[iD]] = float(r[iT])
                    except ValueError: pass
    print('mesures :', sum(len(v) for v in O.values()), 'heures pour', len(O), 'stations', flush=True); return O

def previsions(st, j0, j1):
    """Anciennes prévisions de température : {station: {(modèle, délai): {AAAAMMJJHH: t}}}."""
    P = {}; V = [f'temperature_2m_previous_day{d}' for d in range(1, 6)]
    for i in range(0, len(st), 25):
        lot = st[i:i + 25]
        u = 'https://previous-runs-api.open-meteo.com/v1/forecast'
        p = dict(latitude=','.join(f'{s[1]:.4f}' for s in lot), longitude=','.join(f'{s[2]:.4f}' for s in lot), elevation=','.join(f'{s[3]:.0f}' for s in lot),
                 hourly=','.join(V), models=','.join(MOD.values()), start_date=j0, end_date=j1, timezone='GMT')
        for essai in range(4):
            r = requests.get(u, params=p, timeout=180)
            if r.status_code == 429: time.sleep(70); continue
            break
        if not r.ok: print('Open-Meteo', r.status_code, r.text[:200], flush=True); continue
        J = r.json(); J = J if isinstance(J, list) else [J]
        for s, j in zip(lot, J):
            hh = [t.replace('-', '').replace('T', '')[:10] for t in j['hourly']['time']]
            for k, m in MOD.items():
                for d in range(1, 6):
                    v = j['hourly'].get(f'temperature_2m_previous_day{d}_{m}')
                    if v: P.setdefault(s[0], {})[(k, d)] = {h: x for h, x in zip(hh, v) if x is not None}
        time.sleep(35)   # limite Open-Meteo gratuite : 600 appels par minute (une requête de 25 stations sur 60 jours en compte plusieurs centaines)
    print('prévisions :', len(P), 'stations', flush=True); return P

def main():
    st = stations(); fin = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=2); deb = fin - dt.timedelta(days=JOURS)
    O = mesures(st, deb.strftime('%Y%m%d00'), fin.strftime('%Y%m%d23')); P = previsions(st, deb.strftime('%Y-%m-%d'), fin.strftime('%Y-%m-%d'))
    B, N, Lst, avant, apres = [], [], [], [], []
    for s in st:
        if s[0] not in O or s[0] not in P: continue
        b = np.zeros((5, 8)); n = np.zeros((5, 8))
        for d in range(1, 6):
            for k in range(8):
                e = []
                for h, t in O[s[0]].items():
                    if int(h[8:]) // 3 != k: continue
                    w = [(wt, P[s[0]].get((m, d), {}).get(h)) for m, wt in POIDS[d].items()]; w = [(a, v) for a, v in w if v is not None]
                    if sum(a for a, _ in w) >= .6: e.append(t - sum(a * v for a, v in w) / sum(a for a, _ in w))
                if len(e) >= 8:
                    e = np.array(e); n[d - 1, k] = len(e); b[d - 1, k] = np.median(e) * len(e) / (len(e) + 15)   # rétréci vers 0 si peu de cas
                    # contrôle : erreur moyenne sur la seconde moitié de la période, corrigée avec le biais appris sur la première
                    h1 = len(e) // 2; bb = np.median(e[:h1]) * h1 / (h1 + 15); avant.append(np.mean(np.abs(e[h1:]))); apres.append(np.mean(np.abs(e[h1:] - bb)))
        if n.sum(): B.append(np.round(b, 2).tolist()); N.append(n.astype(int).tolist()); Lst.append([s[1], s[2], s[3]])
    os.makedirs('biais', exist_ok=True)
    json.dump(dict(fait=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), jours=JOURS, stations=Lst, biais=B, n=N), open('biais/biais.json', 'w'), separators=(',', ':'))
    if avant: print(f'biais appris pour {len(B)} stations ; erreur moyenne (seconde moitié de la période) {np.mean(avant):.2f} °C -> {np.mean(apres):.2f} °C après correction', flush=True)
    else: print('aucun biais appris', flush=True)

if __name__ == '__main__': main()
