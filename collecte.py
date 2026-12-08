"""Récupère la dernière prévision AROME de Météo-France (Licence Ouverte 2.0) et dessine les cartes des 48 prochaines heures."""
import json, math, os, sys, time, datetime as dt
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, eccodes as ec
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
from PIL import Image
import cv2

BASE = ['https://files.data.gouv.fr/meteofrance-pnt/pnt', 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt']
OUT, TMP = 'sortie', 'grib'; os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
SUB, W, H = 2, 1760, 1100                       # une image toutes les 30 minutes

def chemin(run, res, pkg, ech): return f'{run}/arome/{res}/{pkg}/arome__{res}__{pkg}__{ech}__{run}.grib2'
def existe(p):
    for b in BASE[::-1]:
        try:
            r = requests.get(f'{b}/{p}', timeout=30, headers={'Range': 'bytes=0-3'})
            if r.status_code == 206 and r.content == b'GRIB': return True
        except requests.RequestException: pass
    return False
def dernier_run():
    """Le run le plus récent qui couvre encore au moins 30 heures à partir de maintenant, sans trou."""
    now = dt.datetime.now(dt.timezone.utc); t = now.replace(hour=now.hour // 3 * 3, minute=0, second=0, microsecond=0)
    with ThreadPoolExecutor(16) as ex:
        for i in range(12):
            d = t - dt.timedelta(hours=3 * i); run = d.strftime('%Y-%m-%dT%H:00:00Z')
            ok = list(ex.map(lambda h: all(existe(chemin(run, '001', p, f'{h:02d}H')) for p in ('SP1', 'SP2')), range(1, 52))); nh = ok.index(False) if False in ok else 51
            print('run', run, nh, 'heures', flush=True)
            if d + dt.timedelta(hours=nh) >= now + dt.timedelta(hours=30): return run, nh
    sys.exit('Aucun run assez complet trouvé')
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
            if nom == 'tirf' and '__10H__' in f: print('    cumul sur', k('stepRange'), flush=True)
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
def ecrire(dossier, i, a, q=74, taille=None):
    os.makedirs(f'{OUT}/{dossier}', exist_ok=True); im = Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGBA' if a.shape[2] == 4 else 'RGB')
    (im.resize(taille, Image.LANCZOS) if taille else im).save(f'{OUT}/{dossier}/{i:03d}.webp', quality=q, alpha_quality=70, method=5)
def palette(x, stops): xs = [p[0] for p in stops]; return np.dstack([np.interp(x, xs, [int(p[1][i:i + 2], 16) for p in stops]) for i in (0, 2, 4)])
TEMP = [(-20, '5A2E8A'), (-14, '5B3C9E'), (-6, '5566D6'), (0, '3C8CEB'), (5, '33B6CF'), (10, '3FBF83'), (15, 'A3CF50'), (20, 'F2C640'), (26, 'F08A2C'), (33, 'DB4232'), (40, '8E1F3C')]
VENT = [(0, '1D4F72'), (20, '26788E'), (35, '2B9A98'), (50, '6CC27C'), (65, 'EAD45A'), (85, 'F28C3C'), (110, 'E4465E'), (140, 'A32A8E'), (180, '5A1A6E')]
class Bord:
    """Comble la zone hors du domaine AROME (coin ouest) et fond doucement vers elle."""
    def __init__(s, ch):
        v = carte(np.isfinite(ch).astype('f4')) > .99; s.ok = v; s.i = distance_transform_edt(~v, return_distances=False, return_indices=True) if not v.all() else None; d = distance_transform_edt(v) if not v.all() else np.full(v.shape, 999.); s.f = np.clip(d / (.8 * K), 0, 1) ** 1.3
    def plein(s, m): return m[tuple(s.i)] if s.i is not None else m
MK = {}

NOMS = {'tp': 'tp', 'tirf': 'rain', 'tsnowp': 'snow', 'tgrp': 'grau', (1, 8, 'surface'): 'tp', (1, 65, 'surface'): 'rain', (1, 66, 'surface'): 'snow', (1, 29, 'surface'): 'snow', (1, 75, 'surface'): 'grau',
        '2t': 't', '2r': 'rh', '10si': 'ws', '10wdir': 'wd', '10u': 'u', '10v': 'v', 'prmsl': 'p', 'fg10': 'g', '10fg': 'g', 'max_i10fg': 'g', 'i10fg': 'g', 'gust': 'g', 'max_10efg': 'gu', 'max_10nfg': 'gv', '10efg': 'gu', '10nfg': 'gv', 'lcc': 'l', 'mcc': 'm', 'hcc': 'h', 'tcc': 'tc'}
def semaine(la, lo):
    """Jours 3 à 8 : modèle européen IFS du CEPMMT (données ouvertes, CC BY 4.0), un point tous les 25 km."""
    B = 'https://data.ecmwf.int/forecasts'; now = dt.datetime.now(dt.timezone.utc); pas = list(range(3, 145, 3)) + list(range(150, 217, 6))
    for i in range(8):
        d = now - dt.timedelta(hours=6 * i); z = d.hour // 12 * 12; u = lambda s, e: f'{B}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/oper/{d:%Y%m%d}{z:02d}0000-{s}h-oper-fc.{e}'
        if requests.get(u(pas[-1], 'index'), timeout=30).status_code == 200: break
    else: raise RuntimeError('aucun run IFS')
    def un(s):
        o = {}
        for essai in range(5):
            try:
                idx = [json.loads(l) for l in requests.get(u(s, 'index'), timeout=60).text.splitlines()]
                for e in idx:
                    if e['levtype'] == 'sfc' and e['param'] in ('2t', 'tp', '10u', '10v', 'tcc', '10fg', '10fg3', 'max_10fg3', 'sf'):
                        q = requests.get(u(s, 'grib2'), headers={'Range': f"bytes={e['_offset']}-{e['_offset'] + e['_length'] - 1}"}, timeout=60); assert q.status_code == 206
                        g = ec.codes_new_from_message(q.content); v = ec.codes_get_values(g).reshape(721, 1440); ec.codes_release(g)
                        o[e['param']] = map_coordinates(v, [(90 - la) / .25, ((lo + 180) % 360) / .25], order=1, mode='grid-wrap')
                return s, o
            except Exception as x: print('  IFS', s, repr(x)[:90], flush=True); time.sleep(5 * (essai + 1))
        raise RuntimeError('IFS ' + str(s))
    with ThreadPoolExecutor(5) as ex: R = list(ex.map(un, pas))
    print('IFS', f'{d:%Y-%m-%d}', z, 'h', sorted(R[0][1]), flush=True); F = lambda k, c: [[round(c(float(x)), 1) for x in o[k]] if k in o else None for _, o in R]; col = lambda a: [list(x) for x in zip(*a)] if a[0] is not None else None
    GN = ('10fg', '10fg3', 'max_10fg3', 'i10fg'); w = [[round(float(np.hypot(a, b)) * 3.6) for a, b in zip(o['10u'], o['10v'])] for _, o in R]; gs = [next((o[k] for k in GN if k in o), None) for _, o in R]
    tc = 1 if max(o['tcc'].max() for _, o in R) > 1.5 else 100
    return dict(run=f'{d:%Y-%m-%d}T{z:02d}:00:00Z', pas=pas, source='CEPMMT (ECMWF), modèle IFS, CC BY 4.0', t=col(F('2t', lambda x: x - 273.15)), tp=col(F('tp', lambda x: x * 1000)), w=col(w), g=col([[round(float(x) * 3.6) for x in (l if l is not None else np.zeros(len(la)))] for l in gs]), c=col(F('tcc', lambda x: x * tc)))
def main():
    run, NH = dernier_run(); NH = int(os.environ.get('HEURES') or NH); t0 = time.time(); V = json.load(open('villes.json')); la, lo = np.array([v['la'] for v in V]), np.array([v['lo'] for v in V])
    P, N, UV, bord, S, prec = [], [], [], None, {k: [] for k in 'r n t h w g a p cl cm ch'.split()}, {}
    def heure(h): return h, [telecharge(chemin(run, '001', p, f'{h:02d}H')) for p in ('SP1', 'SP2')]
    with ThreadPoolExecutor(4) as ex:
        for h, fs in ex.map(heure, range(1, NH + 1)):
            C = {}
            for f in fs: C.update({k: v for (k, _), v in lire(f, NOMS).items()}); os.remove(f)
            if h in (1, NH): print('champs', h, sorted(C), flush=True)
            cum = C['tp'] if 'tp' in C else sum(C[k] for k in ('rain', 'snow', 'grau') if k in C); d = lambda k, v: np.clip(v - prec.get(k, 0), 0, None); r = d('r', cum); prec['r'] = cum
            if bord is None: bord = Bord(C['t'])
            P.append(carte(r)); e = [np.clip(carte(C[k]) / 100, 0, 1) for k in 'lmh']; N.append(np.dstack([1 - (1 - .92 * e[0]) * (1 - .82 * e[1]) * (1 - .42 * e[2]), np.clip(.55 * e[0] + .85 * e[1] + .7 * e[2], 0, 1)]).astype('f4'))
            u, v = C.get('u'), C.get('v'); vt = C['ws'] if 'ws' in C else np.hypot(u, v); gu = C['g'] if 'g' in C else np.hypot(C['gu'], C['gv'])
            ecrire('temp', h - 1, palette(bord.plein(carte(C['t'] - 273.15)), TEMP), 70, (1200, 750)); ecrire('vent', h - 1, palette(gaussian_filter(bord.plein(carte(gu * 3.6)), 1.2), VENT), 70, (1200, 750))
            gl, gb = np.meshgrid(np.arange(-11.5, 10.01, .5), np.arange(51.5, 40.9, -.5)); UV.append([[int(round(float(x) * 3.6)) for x in np.ravel(en(gaussian_filter(np.nan_to_num(q), 6), gb, gl))] for q in (u, v)])
            val = dict(r=r, t=C['t'] - 273.15, w=vt * 3.6, g=gu * 3.6, cl=C['l'], cm=C['m'], ch=C['h'])
            if 'rh' in C: val['h'] = C['rh']
            if 'p' in C: val['p'] = C['p'] / 100
            if 'snow' in C: val['n'] = d('n', C['snow']); prec['n'] = C['snow']
            for k, x in val.items(): S[k].append(en(x, la, lo))
            S['a'].append(np.degrees(np.arctan2(-en(u, la, lo), -en(v, la, lo))) % 360 if u is not None else en(C['wd'], la, lo))
    print('lu en', round(time.time() - t0), 's', flush=True); n = 0
    # pluie : total de l'heure, placé au milieu de l'heure ; nuages : trois étages
    for h in range(NH - 1):
        f = flux(P[h], P[h + 1]); q = flux(N[h][..., 0] * 15, N[h + 1][..., 0] * 15)
        for s in range(SUB):
            ecrire('pluie', n, couleur(entre(P[h], P[h + 1], f, s / SUB)))
            z = entre(N[h], N[h + 1], q, s / SUB); rel = gaussian_filter(z[..., 0] * .6 + z[..., 1] * .4, 1.5); gy, gx = np.gradient(rel); l = np.clip(212 + 34 * z[..., 1] - (gx + gy) * 520, 150, 255)
            ecrire('nuages', n, np.dstack([l, l + 2, l + 5, z[..., 0] * 250 * bord.f]), 66); n += 1
    arr = lambda k, i: [round(float(x[i]), 1) if k in 'rnt' else int(round(float(x[i]))) for x in S[k]]
    json.dump(dict(lon=-11.5, lat=51.5, pas=.5, nx=44, ny=22, uv=UV), open(f'{OUT}/vent.json', 'w'), separators=(',', ':'))
    try: jours = semaine(la, lo)
    except Exception as e: print('7 jours indisponibles :', repr(e), flush=True); jours = None
    json.dump(dict(run=run, heures=NH, jours=jours, pas_minutes=60 // SUB, images=n, source='Météo-France, modèle AROME, Licence Ouverte 2.0', villes=[dict(id=v['id'], **{k: arr(k, i) for k in S if S[k]}) for i, v in enumerate(V)]), open(f'{OUT}/previsions.json', 'w'), separators=(',', ':'))
    print('fini en', round(time.time() - t0), 's', flush=True)
if __name__ == '__main__': main()
