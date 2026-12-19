# Bord habituel de la banquise JOUR PAR JOUR (essai sur un mois), même méthode que le bord médian mensuel du NSIDC :
# pour un jour de l'année, une case fait partie de l'étendue habituelle si elle avait au moins 15 % de glace une année sur deux ou plus
# de 1981 à 2010 (cartes quotidiennes du Sea Ice Index, G02135). Le trou du pôle compte comme de la glace.
# Vérification : comparaison au bord médian MENSUEL publié par le NSIDC pour le même mois (écart en km).
# Sortie : le journal seulement (ne publie rien). Lignes « MASQUE <pôle> <MM-JJ> <base64 zlib> » (masques 0/1 de la grille NSIDC),
# « TERRE », « GLACE <date> » (carte d'un jour récent) et « NSIDC <lignes en pixels> » pour l'avant/après fait ailleurs.
# Lancer : workflow « Essai brouillard et soleil (agent) », script=bord_jour.py, args="N 12" (pôle, mois) ou "N tout" (les 365 jours :
# ligne « BORDS <pôle> <base64 gzip json> » = traits de chaque jour, en mètres de la projection NSIDC, prêts pour outils/banquise.py).
import subprocess, sys
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'tifffile', 'pyshp'], check=False)
import base64, datetime as dt, io, json, re, time, zipfile, zlib
import numpy as np, requests, tifffile, shapefile, gzip, cv2
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage

H = sys.argv[1] if len(sys.argv) > 1 else 'N'
TOUT = len(sys.argv) > 2 and (sys.argv[2] == 'tout' or '-' in sys.argv[2])
PLAGE = range(int(sys.argv[2].split('-')[0]), int(sys.argv[2].split('-')[1]) + 1) if len(sys.argv) > 2 and '-' in sys.argv[2] else range(1, 13)
MOIS = 12 if TOUT or len(sys.argv) <= 2 else int(sys.argv[2])
BASE = 'https://noaadata.apps.nsidc.org/NOAA/G02135'
HEMI = {'N': 'north', 'S': 'south'}
MOISC = ['01_Jan', '02_Feb', '03_Mar', '04_Apr', '05_May', '06_Jun', '07_Jul', '08_Aug', '09_Sep', '10_Oct', '11_Nov', '12_Dec']
ANS = range(1981, 2011)
T0 = time.time(); SES = requests.Session()
def log(*a): print(f'[{time.time() - T0:6.0f} s]', *a, flush=True)

def get(url, essais=7):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=(20, 120))
            if r.status_code == 200: return r
            err = f'HTTP {r.status_code}'
            if r.status_code == 404: break
        except Exception as e: err = repr(e)[:150]
        time.sleep(4 * (i + 1))
    raise RuntimeError(f'{url} : {err}')

LIST = {}
def liste(an, mois):
    k = (an, mois)
    if k not in LIST:
        u = f'{BASE}/{HEMI[H]}/daily/geotiff/{an}/{MOISC[mois - 1]}/'
        try: t = get(u).text; LIST[k] = (u, sorted(set(re.findall(rf'{H}_(\d{{8}})_concentration_v[\d.]+\.tif', t))), t)
        except Exception as e: log('liste', an, mois, e); return (u, [], '')   # pas gardée : nouvel essai au prochain appel
    return LIST[k]

def fichier(d):
    u, jours, t = liste(d.year, d.month); s = f'{d:%Y%m%d}'
    if s not in jours: return None
    n = sorted(re.findall(rf'{H}_{s}_concentration_v[\d.]+\.tif', t))[-1]
    return u + n

def lit(url):
    with tifffile.TiffFile(io.BytesIO(get(url).content)) as f: return f.pages[0].asarray()

def glace(a):
    """booléen : au moins 15 % de glace (le trou du pôle compte comme glace) ; None pour les cases terre / côte / sans mesure"""
    a = a.astype(np.int32); vmax = 1000 if a[(a <= 1000)].max() > 100 else 100
    pole = a == (251 if vmax == 100 else 2510)
    return ((a <= vmax) & (a >= .15 * vmax)) | pole, (a > vmax) & ~pole

def jour_an(an, mois, j):
    """carte du jour, ou du jour voisin (années 1981-1987 : un jour sur deux), ou None"""
    for dj in (0, -1, 1, -2, 2):
        try: d = dt.date(an, mois, j) + dt.timedelta(dj)
        except ValueError: continue
        u = fichier(d)
        if u:
            try: return lit(u)
            except Exception as e: log('  carte illisible, année laissée de côté pour ce jour :', str(e)[:120]); return None   # 29 ans au lieu de 30 : la médiane tient
    return None

def fichier_existe(an, mois, j):
    for dj in (0, -1, 1, -2, 2):
        try: d = dt.date(an, mois, j) + dt.timedelta(dj)
        except ValueError: continue
        if fichier(d): return True
    return False

def sortie(tete, txt, n=1500):   # lignes courtes : « tete k/total morceau »
    m = [txt[i:i + n] for i in range(0, len(txt), n)]
    for k, x in enumerate(m): print(f'{tete} {k + 1}/{len(m)} {x}', flush=True)

def b64(m): return base64.b64encode(zlib.compress(np.packbits(m.astype(np.uint8)).tobytes(), 9)).decode()


def georef(url):
    with tifffile.TiffFile(io.BytesIO(get(url).content)) as f:
        p = f.pages[0]; tags = {x.name: x.value for x in p.tags.values()}
    sc, tp = tags['ModelPixelScaleTag'], tags['ModelTiepointTag']; return tp[3] - tp[0] * sc[0], tp[4] + tp[1] * sc[1], sc[0], sc[1]

def masques_mois(mois):
    with ThreadPoolExecutor(8) as ex: list(ex.map(lambda k: liste(*k), [(a, m) for a in ANS for m in {mois, (mois % 12) + 1, ((mois - 2) % 12) + 1}]))
    nj = (dt.date(2001 + (mois == 12), mois % 12 + 1, 1) - dt.date(2001, mois, 1)).days; out = {}; ter = []
    for j in range(1, nj + 1):
        with ThreadPoolExecutor(4) as ex: R_ = dict(zip(ANS, ex.map(lambda an: jour_an(an, mois, j), ANS)))
        for tour in range(6):   # NSIDC débordé : on repasse sur les années manquantes après une pause (liste du dossier comprise), plutôt que d'abandonner
            manq = [a for a in ANS if R_[a] is None and (fichier_existe(a, mois, j) or (a, mois) not in LIST)]
            if not manq or len([v for v in R_.values() if v is not None]) >= 28: break
            time.sleep(20 * (tour + 1)); log(f'  {mois:02d}-{j:02d} : nouvel essai pour', manq)
            for a in manq: R_[a] = jour_an(a, mois, j)
        C = [c for c in R_.values() if c is not None]
        if len(C) < 20: raise RuntimeError(f'{mois:02d}-{j:02d} : seulement {len(C)} années lisibles')
        G = [glace(c) for c in C]; frq = np.mean([g for g, _ in G], 0); t_ = np.mean([t for _, t in G], 0) > .5; ter.append(t_)
        out[j] = (frq, t_); 
    log(f'mois {mois:02d} : {nj} jours, {len(C)} années le dernier jour')
    return out

def traits(frq, ter, geo, S=4):
    """traits du bord habituel (fréquence >= 50 %) en mètres NSIDC : lissés (grille x4), coupés près des terres, simplifiés (~3 km)"""
    x0, y0, sx, sy = geo
    f = ndimage.zoom(np.where(ter, 1., frq), S, order=1); f = ndimage.gaussian_filter(f, S * .5)
    cs, _ = cv2.findContours((f >= .5).astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    pres = ndimage.binary_dilation(ter, iterations=1); L = []
    for c in cs:
        c = c[:, 0, :].astype(float); seg = []
        for u, v in c:
            i_, j_ = int(v / S), int(u / S)
            if pres[min(i_, pres.shape[0] - 1), min(j_, pres.shape[1] - 1)]:
                if len(seg) > 2: L.append(seg)
                seg = []
            else: seg.append((u, v))
        if len(seg) > 2: L.append(seg)
    out = []
    for seg in L:
        a = cv2.approxPolyDP(np.array(seg, np.float32).reshape(-1, 1, 2), .45, False)[:, 0, :]
        if len(a) < 2: continue
        X = x0 + (a[:, 0] + .5) / S * sx; Y = y0 - (a[:, 1] + .5) / S * sy
        out.append([int(round(v / 100)) for xy in zip(X, Y) for v in xy])   # hectomètres
    return out

def ecart_ns(frq, ter, NSp):
    m = (frq >= .5) & ~ter; bord = m & ~ndimage.binary_erosion(m); d = ndimage.distance_transform_edt(~bord) * 25
    i = np.clip(np.round(NSp[:, 1] - .5).astype(int), 0, m.shape[0] - 1); jx = np.clip(np.round(NSp[:, 0] - .5).astype(int), 0, m.shape[1] - 1)
    v = d[i, jx]; return np.median(v), np.percentile(v, 90)

def nsidc_mois(mois, geo):
    x0, y0, sx, sy = geo
    b = f'{BASE}/{HEMI[H]}/monthly/shapefiles/shp_median/'
    nz = sorted(re.findall(rf'median_extent_{H}_{mois:02d}_1981-2010_polyline_v[\d.]+\.zip', get(b).text))[-1]
    z = zipfile.ZipFile(io.BytesIO(get(b + nz).content)); fn = lambda e: next(f for f in z.namelist() if f.lower().endswith(e))
    sf = shapefile.Reader(shp=io.BytesIO(z.read(fn('.shp'))), shx=io.BytesIO(z.read(fn('.shx'))), dbf=io.BytesIO(z.read(fn('.dbf'))))
    P = [((x - x0) / sx, (y0 - y) / sy) for s in sf.shapes() for x, y in s.points]
    return np.array(P)

log(f'bord habituel jour par jour : pôle {H}, {"toute l’année" if TOUT else f"mois {MOIS}"}, années {ANS.start}-{ANS.stop - 1}')
geo = georef(fichier(dt.date(2000, 1, 15)) or fichier(dt.date(2000, 1, 16)))
log('géoréférencement de la grille :', geo)
BORDS = {}
for mois in (PLAGE if TOUT else [MOIS]):
    M = masques_mois(mois)
    try:
        NSp = nsidc_mois(mois, geo); mm = np.mean([f for f, _ in M.values()], 0); t0_ = M[1][1]
        me, p9 = ecart_ns(mm, t0_, NSp); log(f'  contrôle : bord du NSIDC pour le mois / notre moyenne : écart médian {me:.0f} km, 90 % sous {p9:.0f} km')
    except Exception as e: log('  contrôle impossible :', repr(e)[:150])
    BM = {}
    for j, (frq, ter) in M.items():
        BORDS[f'{mois:02d}-{j:02d}'] = BM[f'{mois:02d}-{j:02d}'] = traits(frq, ter, geo)
        if not TOUT: print(f'MASQUE {H} {mois:02d}-{j:02d} {frq.shape[0]}x{frq.shape[1]} {b64((frq >= .5) & ~ter)}', flush=True)
    # chaque mois tout de suite au journal : une panne plus loin ne fait pas perdre les mois déjà faits
    sortie(f'BORDSMOIS {H} {mois:02d}', base64.b64encode(gzip.compress(json.dumps(BM, separators=(",", ":")).encode(), 9)).decode())
    if not TOUT: print(f'TERRE {H} {ter.shape[0]}x{ter.shape[1]} {b64(ter)}', flush=True)
n = sum(len(v) for v in BORDS.values()); pts = sum(len(l) // 2 for v in BORDS.values() for l in v)
z = gzip.compress(json.dumps({'pole': H, 'unite': 'hm', 'proj': 'NSIDC', 'jours': BORDS}, separators=(',', ':')).encode(), 9)
log(f'{len(BORDS)} jours, {n} traits, {pts} points ; {len(z) // 1024} Ko compressés')
# (le total n'est plus écrit d'un bloc : les journaux de GitHub coupent les lignes trop longues ; on recolle les mois)
log('fini')
