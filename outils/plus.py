"""Indice UV (maxi du jour et du lendemain) et qualité de l'air (indice européen actuel), Open-Meteo,
sur une grille de 0,5° couvrant la France (seulement les cases qui contiennent des communes)
-> sortie/plus.json = {"run": iso, "p": [[lat, lon, uv_auj, uv_dem, aqi], ...]} (lu par l'accueil, reste léger)
-> sortie/air.json = {"run": iso, "t0": "AAAA-MM-JJTHH:MM" (heure de Paris), "pol": ["pm2_5", "pm10", "ozone", "nitrogen_dioxide"],
   "p": [[lat, lon, [valeurs µg/m³ actuelles], [sous-indices européens actuels], [indice européen heure par heure sur 3 jours depuis t0]], ...]}
   (détail de la fenêtre Air, chargé seulement quand on l'ouvre ; même appel à Open-Meteo, aucun appel en plus).
Ne fait jamais échouer le workflow : une case qui n'a pas répondu garde la valeur du run précédent."""
import datetime as dt, json, os, shutil, sys, time, requests

OUT, PREC, PAS, PAQUET = 'sortie', 'precedent', .5, 100
POL = ['pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide']

def grille():
    """Centres des cases de 0,5° qui contiennent au moins une commune (environ 300 points terre)."""
    try: C = json.load(open('site/communes.json'))
    except Exception: C = None
    pts = set()
    if C:
        for c in C: pts.add((round(round(c[3] / PAS) * PAS, 2), round(round(c[4] / PAS) * PAS, 2)))
    else:
        for i in range(int((51.5 - 41) / PAS) + 1):
            for j in range(int((10 + 5.5) / PAS) + 1): pts.add((41 + i * PAS, -5.5 + j * PAS))
    return sorted(pts)

def appel(url, params):
    for essai in range(4):
        try:
            r = requests.get(url, params=params, timeout=60)
            if r.status_code == 429: time.sleep(30); continue
            r.raise_for_status(); j = r.json()
            return j if isinstance(j, list) else [j]
        except Exception as e:
            err = e; time.sleep(5 * (essai + 1))
    print('échec', url.split('/')[2], repr(err)[:120]); return None

def ecrit(nom, obj):
    """Écriture atomique : fichier temporaire puis remplacement."""
    json.dump(obj, open(f'{OUT}/{nom}.tmp', 'w'), separators=(',', ':')); os.replace(f'{OUT}/{nom}.tmp', f'{OUT}/{nom}')

def main():
    P = grille(); V = {p: [None, None, None] for p in P}; A = {}; T0 = [None]
    for i in range(0, len(P), PAQUET):
        q = P[i:i + PAQUET]; la = ','.join(str(p[0]) for p in q); lo = ','.join(str(p[1]) for p in q)
        u = appel('https://api.open-meteo.com/v1/forecast', {'latitude': la, 'longitude': lo, 'daily': 'uv_index_max', 'forecast_days': 2, 'timezone': 'Europe/Paris'})
        a = appel('https://air-quality-api.open-meteo.com/v1/air-quality', {'latitude': la, 'longitude': lo, 'timezone': 'Europe/Paris', 'forecast_days': 3,
                  'current': ','.join(['european_aqi'] + POL + ['european_aqi_' + x for x in POL]), 'hourly': 'european_aqi'})
        if i == 0 and u is None and a is None: raise RuntimeError('Open-Meteo injoignable')
        for k, p in enumerate(q):
            if u and k < len(u):
                d = (u[k].get('daily') or {}).get('uv_index_max') or []
                V[p][0] = None if len(d) < 1 or d[0] is None else round(d[0], 1)
                V[p][1] = None if len(d) < 2 or d[1] is None else round(d[1], 1)
            if a and k < len(a):
                cu = a[k].get('current') or {}; c = cu.get('european_aqi'); V[p][2] = None if c is None else round(c)
                h = a[k].get('hourly') or {}; ht, hv = h.get('time') or [], h.get('european_aqi') or []
                if T0[0] is None and ht: T0[0] = ht[0]
                ent = lambda v: None if v is None else round(v)
                if c is not None and ht and ht[0] == T0[0]:
                    A[p] = [[ent(cu.get(x)) for x in POL], [ent(cu.get('european_aqi_' + x)) for x in POL], [ent(v) for v in hv]]
        time.sleep(1)
    # trous : valeurs du run précédent
    try:
        old = {(x[0], x[1]): x[2:] for x in json.load(open(f'{PREC}/plus.json'))['p']}
        for p, v in V.items():
            for j in range(3):
                if v[j] is None and p in old: v[j] = old[p][j]
    except Exception: pass
    ok = sum(v[0] is not None for v in V.values()), sum(v[2] is not None for v in V.values())
    if not ok[0] and not ok[1]: raise RuntimeError('aucune réponse d’Open-Meteo')
    os.makedirs(OUT, exist_ok=True)
    run = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    ecrit('plus.json', {'run': run, 'p': [[p[0], p[1], *V[p]] for p in P]})
    # détail de l'air : seulement les cases qui ont répondu à ce run (pas de reprise d'anciennes courbes, leurs heures ne correspondraient plus)
    if A: ecrit('air.json', {'run': run, 't0': T0[0], 'pol': POL, 'p': [[p[0], p[1], *A[p]] for p in P if p in A]})
    print('détail de l’air :', len(A), 'points' + (f', {os.path.getsize(OUT + "/air.json") // 1024} Ko' if A else ' (air.json non écrit)'))
    print('UV et air :', len(P), 'points ;', ok[0], 'avec UV,', ok[1], 'avec qualité de l’air')

if __name__ == '__main__':
    try: main()
    except Exception as e:
        print('UV et air non mis à jour :', repr(e)[:200])
        if os.path.exists(f'{PREC}/plus.json') and not os.path.exists(f'{OUT}/plus.json'):
            os.makedirs(OUT, exist_ok=True); shutil.copy(f'{PREC}/plus.json', f'{OUT}/plus.json'); print('repris du run précédent')
    sys.exit(0)
