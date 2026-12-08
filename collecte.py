"""Récupère la dernière prévision AROME de Météo-France (Licence Ouverte 2.0) et dessine les cartes des 48 prochaines heures."""
import json, math, os, sys, time, datetime as dt
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, eccodes as ec
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image
import cv2

BASE = ['https://files.data.gouv.fr/meteofrance-pnt/pnt', 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt']
OUT, TMP = 'sortie', 'grib'; os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
NH, SUB, W, H = 48, 2, 2000, 1250                       # 48 h, une image toutes les 30 minutes
GROUPES = ['00H06H', '07H12H', '13H18H', '19H24H', '25H30H', '31H36H', '37H42H', '43H48H']

def chemin(run, res, pkg, ech): return f'{run}/arome/{res}/{pkg}/arome__{res}__{pkg}__{ech}__{run}.grib2'
def existe(p):
    for b in BASE:
        try:
            r = requests.get(f'{b}/{p}', stream=True, timeout=30, headers={'Range': 'bytes=0-3'})
            if r.status_code in (200, 206) and r.raw.read(4) == b'GRIB': return True
        except requests.RequestException: pass
    return False
def dernier_run():
    t = dt.datetime.now(dt.timezone.utc); t = t.replace(hour=t.hour // 3 * 3, minute=0, second=0, microsecond=0)
    for i in range(9):
        run = (t - dt.timedelta(hours=3 * i)).strftime('%Y-%m-%dT%H:00:00Z'); ok = existe(chemin(run, '001', 'SP1', '48H')) and existe(chemin(run, '0025', 'SP2', GROUPES[-1]))
        print('run', run, 'complet' if ok else 'absent', flush=True)
        if ok: return run
    import runpy; runpy.run_path('sonde.py'); sys.exit('Aucun run complet trouvé')
def telecharge(p):
    f = f'{TMP}/{os.path.basename(p)}'
    for essai in range(6):
        try:
            with requests.get(f'{BASE[essai % 2]}/{p}', stream=True, timeout=90) as r:
                r.raise_for_status()
                with open(f, 'wb') as o:
                    for c in r.iter_content(1 << 20): o.write(c)
            with open(f, 'rb') as o: o.seek(-4, 2); assert o.read() == b'7777'
            return f
        except Exception as e: print('  nouvel essai', p[-60:], e, flush=True); time.sleep(4 * (essai + 1))
    raise RuntimeError('Téléchargement impossible : ' + p)

GRILLE, VU = {}, set()
def lire(f, voulu):
    """Renvoie {(nom, heure): champ} pour les paramètres voulus."""
    o = {}
    with open(f, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = lambda n: ec.codes_get(g, n)
            nom = k('shortName'); cle = (nom, k('parameterCategory'), k('parameterNumber'), k('typeOfLevel'), k('level'))
            if (os.path.basename(f)[:17], cle) not in VU: VU.add((os.path.basename(f)[:17], cle)); print('   ', os.path.basename(f)[:17], *cle, k('stepRange'), flush=True)
            n = voulu.get(nom) or voulu.get((cle[1], cle[2], cle[3]))
            if n:
                ni, nj = k('Ni'), k('Nj'); ec.codes_set(g, 'missingValue', -9999); v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); v[v == -9999] = np.nan
                lo = k('longitudeOfFirstGridPointInDegrees'); lo -= 360 * (lo > 180); GRILLE[(nj, ni)] = (k('latitudeOfFirstGridPointInDegrees'), lo, k('jDirectionIncrementInDegrees'), k('iDirectionIncrementInDegrees'), 1 if k('jScansPositively') else -1)
                o[n, int(ec.codes_get(g, 'endStep'))] = v
            ec.codes_release(g)
    return o

my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
K = W / 22.5; _y = my(51.5) - (np.arange(H) + .5) / K; LAT = np.degrees(2 * np.arctan(np.exp(np.radians(_y))) - np.pi / 2); LON = -12.6 + (np.arange(W) + .5) / K
def en(ch, la, lo, ordre=1):
    a, b, dj, di, s = GRILLE[ch.shape]; return map_coordinates(np.nan_to_num(ch), [np.ravel((la - a) / dj * s), np.ravel((lo - b) / di)], order=ordre, mode='nearest').reshape(np.shape(la))
LA2, LO2 = np.meshgrid(LAT, LON, indexing='ij'); carte = lambda ch: en(ch, LA2, LO2)

STOPS = [(.1, (34, 104, 160, 0)), (.2, (42, 134, 196, 150)), (.6, (62, 160, 220, 215)), (1.2, (88, 196, 236, 235)), (2.5, (165, 236, 242, 245)), (5, (255, 228, 140, 250)), (10, (255, 154, 87, 255)), (20, (242, 85, 122, 255)), (50, (190, 40, 140, 255))]
def couleur(r):
    x = np.log(np.clip(r, .05, 60)); xs = [math.log(s[0]) for s in STOPS]; return np.dstack([np.interp(x, xs, [s[1][c] for s in STOPS]) for c in range(4)])
def flux(a, b):
    q = lambda z: cv2.resize((np.clip(np.log1p(z) / np.log(16), 0, 1) * 255).astype('uint8'), (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    f = cv2.calcOpticalFlowFarneback(q(a), q(b), None, .5, 5, 41, 4, 7, 1.5, 0); f = cv2.GaussianBlur(f, (0, 0), 9); return cv2.resize(f, (W, H)) * 4
GX, GY = np.meshgrid(np.arange(W, dtype='f4'), np.arange(H, dtype='f4'))
def entre(a, b, f, u):
    """Image intermédiaire : on suit le déplacement mesuré entre deux heures et on fond l'une dans l'autre."""
    d = lambda z, s: cv2.remap(z, (GX + f[..., 0] * s).astype('f4'), (GY + f[..., 1] * s).astype('f4'), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return d(a, -u) * (1 - u) + d(b, 1 - u) * u
def ecrire(dossier, i, rgba, q=78):
    os.makedirs(f'{OUT}/{dossier}', exist_ok=True); Image.fromarray(np.clip(rgba, 0, 255).astype('uint8'), 'RGBA').save(f'{OUT}/{dossier}/{i:03d}.webp', quality=q, method=4)

def main():
    run = os.environ.get('RUN') or dernier_run(); t0 = time.time()
    with ThreadPoolExecutor(6) as ex:
        hd = list(ex.map(telecharge, [chemin(run, '001', 'SP1', f'{h:02d}H') for h in range(NH + 1)])); s1 = list(ex.map(telecharge, [chemin(run, '0025', 'SP1', g) for g in GROUPES])); s2 = list(ex.map(telecharge, [chemin(run, '0025', 'SP2', g) for g in GROUPES]))
    print('téléchargé en', round(time.time() - t0), 's,', sum(os.path.getsize(f) for f in hd + s1 + s2) >> 20, 'Mo', flush=True)
    C = {}
    PLUIE = {'tp': 'tp', 'tirf': 'rain', 'tsnowp': 'snow', 'tgrp': 'grau', (1, 8, 'surface'): 'tp', (1, 65, 'surface'): 'rain', (1, 66, 'surface'): 'snow', (1, 75, 'surface'): 'grau'}
    for f in hd: C.update({('hd_' + k, h): v for (k, h), v in lire(f, PLUIE).items()})
    for f in s1 + s2: C.update(lire(f, {**PLUIE, '2t': 't', '2r': 'rh', '10si': 'ws', '10wdir': 'wd', '10u': 'u', '10v': 'v', 'prmsl': 'p', 'fg10': 'g', '10fg': 'g', 'max_i10fg': 'g', 'i10fg': 'g', '10efg': 'gu', '10nfg': 'gv', 'lcc': 'l', 'mcc': 'm', 'hcc': 'h'}))
    noms = sorted({k for k, _ in C}); print('champs', {n: sum(1 for k, _ in C if k == n) for n in noms}, flush=True)
    def cumul(pre, h):
        if (pre + 'tp', h) in C: return C[pre + 'tp', h]
        return sum(C[pre + n, h] for n in ('rain', 'snow', 'grau') if (pre + n, h) in C)
    def horaire(pre, h): a = cumul(pre, h); return np.clip(a - cumul(pre, h - 1), 0, None) if h > 1 else np.clip(a, 0, None)
    src = 'hd_' if any(n.startswith('hd_') for n in noms) else ''
    # pluie : moyenne de l'heure, placée au milieu de l'heure
    P = [carte(horaire(src, h)) for h in range(1, NH + 1)]; n = 0
    for h in range(NH):
        f = flux(P[h], P[min(NH - 1, h + 1)])
        for s in range(SUB): ecrire('pluie', n, couleur(entre(P[h], P[min(NH - 1, h + 1)], f, s / SUB))); n += 1
    # nuages : trois étages
    N = []
    for h in range(1, NH + 1):
        e = [np.clip(carte(C[k, h]) / 100, 0, 1) for k in 'lmh']; op = 1 - (1 - .92 * e[0]) * (1 - .82 * e[1]) * (1 - .42 * e[2]); N.append(np.dstack([op, np.clip(.55 * e[0] + .85 * e[1] + e[2] * .7, 0, 1)]).astype('f4'))
    n = 0
    for h in range(NH):
        b = N[min(NH - 1, h + 1)]; f = flux(N[h][..., 0] * 15, b[..., 0] * 15)
        for s in range(SUB):
            z = entre(N[h], b, f, s / SUB); rel = gaussian_filter(z[..., 0] * .6 + z[..., 1] * .4, 1.5); gy, gx = np.gradient(rel); l = np.clip(212 + 34 * z[..., 1] + (gx + gy) * -520, 150, 255)
            ecrire('nuages', n, np.dstack([l, l + 2, l + 5, z[..., 0] * 250]), 74); n += 1
    # villes
    V = json.load(open('villes.json')); la, lo = np.array([v['la'] for v in V]), np.array([v['lo'] for v in V]); S = [dict(id=v['id']) for v in V]
    def serie(nom, f, d=0):
        a = np.array([en(f(h), la, lo) for h in range(1, NH + 1)])
        for i, s in enumerate(S): s[nom] = [round(float(x), d) if d else int(round(float(x))) for x in a[:, i]]
    serie('r', lambda h: horaire(src, h), 1)
    if ('snow', 1) in C: serie('n', lambda h: np.clip(C['snow', h] - (C['snow', h - 1] if h > 1 else 0), 0, None), 1)
    serie('t', lambda h: C['t', h] - 273.15, 1); serie('h', lambda h: C['rh', h])
    vent = (lambda h: C['ws', h]) if ('ws', 1) in C else (lambda h: np.hypot(C['u', h], C['v', h])); raf = (lambda h: C['g', h]) if ('g', 1) in C else (lambda h: np.hypot(C['gu', h], C['gv', h]))
    serie('w', lambda h: vent(h) * 3.6); serie('g', lambda h: raf(h) * 3.6)
    if ('u', 1) in C: serie('a', lambda h: np.degrees(np.arctan2(-C['u', h], -C['v', h])) % 360)
    if ('p', 1) in C: serie('p', lambda h: C['p', h] / 100)
    for k in 'lmh': serie('c' + k, lambda h, k=k: C[k, h])
    json.dump(dict(run=run, pas_minutes=60 // SUB, images=n, debut_heure=1, source='Météo-France, modèle AROME, Licence Ouverte 2.0', villes=S), open(f'{OUT}/previsions.json', 'w'), separators=(',', ':'))
    print('fini en', round(time.time() - t0), 's', flush=True)
if __name__ == '__main__': main()
