#!/usr/bin/env python3
"""Cartes de probabilité et panaches de l'ensemble GEFS (NOAA, 31 membres, 0,5°, domaine public).

Usage : python outils/cartes_ensembles.py pub/gefs [--deja RUN] [--membres 31] [--max 384]

Source : https://noaa-gefs-pds.s3.amazonaws.com (gefs.AAAAMMJJ/HH/atmos/pgrb2ap5 et pgrb2bp5), lu message par message
(index .idx + requêtes HTTP Range) : seuls les champs utiles sont téléchargés.
  jusqu'à +240 h, toutes les 6 h : pluie (APCP 6 h), neige catégorielle (CSNOW), T 2 m, T 850 hPa, rafales (GUST, fichier b)
  de +246 à +384 h : T 2 m, T 850 hPa, pluie (panaches seulement)
Sorties (même géométrie que les autres cartes des modèles, voir cartes_modeles_rendu.py) :
  <carte><seuil>_hXX.webp : probabilité (en %) sur les 24 h qui finissent à l'échéance XX (24 à 240 h, toutes les 12 h)
      ppluie1/10/30 : plus de 1, 10, 30 mm ; pneige1/5/15 : plus de 1, 5, 15 cm de neige ; praf50/70/100 : rafales de plus de 50, 70, 100 km/h
  val_<carte>_hXX.bin : int16, grille 0,25° de la fenêtre ; champs [P seuil 1, P seuil 2, P seuil 3, moyenne, maximum des membres]
  panache/<i>_<j>.bin : int16 [3 champs][membres][échéances] au point de grille 0,5° (i depuis le nord, j depuis l'ouest),
      champs t850 et t2m en 0,1 °C, pluie des 6 h en 0,1 mm ; membre 0 = contrôle (gec00)
  index.json
Rien n'est inventé : un message manquant (téléchargement raté) laisse le membre de côté pour cette échéance (compté dans « manquants »).
"""
import json, os, re, sys, time, datetime as dt, threading
from concurrent.futures import ThreadPoolExecutor
from math import radians, degrees, log, tan, atan, exp, pi
import numpy as np, requests, eccodes
from PIL import Image
from scipy.ndimage import map_coordinates

ICI = os.path.dirname(os.path.abspath(__file__))
S3 = 'https://noaa-gefs-pds.s3.amazonaws.com'
args = sys.argv[1:]
def opt(nom, d):
    if nom in args: i = args.index(nom); v = args[i + 1]; del args[i:i + 2]; return v
    return d
DEJA = opt('--deja', ''); NMEM = int(opt('--membres', '31')); HMAX = int(opt('--max', '384')); HPROB = 240
SORTIE = args[0] if args else 'pub/gefs'
MEMBRES = ['gec00'] + [f'gep{k:02d}' for k in range(1, NMEM)]
PAS = list(range(6, HMAX + 1, 6))
# boîte extraite de la grille globale 0,5° (90 -> -90, 0 -> 359,5)
LAN, LAS, LOW, LOE = 57.0, 36.0, -10.0, 15.0
NY, NX = int((LAN - LAS) / .5) + 1, int((LOE - LOW) / .5) + 1
IY0 = int((90 - LAN) / .5); JX = [int(round(((LOW + .5 * j) % 360) / .5)) for j in range(NX)]
# panaches : France et Corse
PN, PS, PW, PE = 51.5, 41.0, -5.5, 10.0
T0 = time.time()
def log_(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

TLS = threading.local()
def ses():
    if not hasattr(TLS, 's'): TLS.s = requests.Session()
    return TLS.s
def get(url, rng=None, essais=4):
    for k in range(essais):
        try:
            r = ses().get(url, headers={'Range': f'bytes={rng[0]}-{rng[1]}'} if rng else {}, timeout=60)
            if r.status_code in (200, 206): return r.content
            if r.status_code in (403, 404): return None
        except requests.RequestException: pass
        time.sleep(1.5 * (k + 1))
    return None

def existe(url):
    try: return requests.head(url, timeout=20).status_code == 200
    except requests.RequestException: return False

def dernier_run():
    t = dt.datetime.utcnow().replace(minute=0, second=0, microsecond=0)
    t -= dt.timedelta(hours=t.hour % 6)
    for k in range(10):
        r = t - dt.timedelta(hours=6 * k)
        if existe(f'{S3}/gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2ap5/gep{NMEM - 1:02d}.t{r:%H}z.pgrb2a.0p50.f{HMAX:03d}.idx'): return r
    return None

def idx(url):
    b = get(url + '.idx')
    if not b: return None
    L = [l.split(':') for l in b.decode().strip().splitlines()]
    return [(int(l[1]), ':'.join(l[3:5]), l[5], (int(L[i + 1][1]) - 1) if i + 1 < len(L) else '') for i, l in enumerate(L)]

def champ(url, I, clef):
    for o, k, quand, fin in I:
        if k == clef:
            b = get(url, (o, fin) if fin != '' else (o, o + 30_000_000))
            if not b: return None, quand
            with DEC:   # décodage GRIB à un seul fil à la fois (sûreté d'eccodes)
                g = eccodes.codes_new_from_message(b)
                try:
                    ni, nj = eccodes.codes_get(g, 'Ni'), eccodes.codes_get(g, 'Nj')
                    v = eccodes.codes_get_values(g).reshape(nj, ni)
                finally: eccodes.codes_release(g)
            return v[IY0:IY0 + NY][:, JX].astype(np.float32), quand
    return None, None

# tableau des données : [membre][échéance][champ] ; champs : apcp (cumul tel que publié), csnow, t2m, t850, gust
CH = ['apcp', 'csnow', 't2m', 't850', 'gust']
D = np.full((NMEM, len(PAS), len(CH), NY, NX), np.nan, np.float32)
ACC = {}   # (membre, échéance) -> début du cumul de APCP (h)
VOL = [0, 0]; VL = threading.Lock(); DEC = threading.Lock()

def tache(r, m, k):
    s = PAS[k]; base = f'{S3}/gefs.{r:%Y%m%d}/{r:%H}/atmos'
    ua = f'{base}/pgrb2ap5/{MEMBRES[m]}.t{r:%H}z.pgrb2a.0p50.f{s:03d}'
    I = idx(ua); n = 0
    if I:
        voulus = [('apcp', 'APCP:surface'), ('t2m', 'TMP:2 m above ground'), ('t850', 'TMP:850 mb')] + ([('csnow', 'CSNOW:surface')] if s <= HPROB else [])
        for c, cl in voulus:
            v, quand = champ(ua, I, cl)
            if v is None: continue
            D[m, k, CH.index(c)] = v; n += 1
            if c == 'apcp':
                q = re.match(r'(\d+)-(\d+) hour acc', quand or '')
                ACC[(m, k)] = int(q.group(1)) if q else s - 6
    if s <= HPROB:
        ub = f'{base}/pgrb2bp5/{MEMBRES[m]}.t{r:%H}z.pgrb2b.0p50.f{s:03d}'
        Ib = idx(ub)
        if Ib:
            v, _ = champ(ub, Ib, 'GUST:surface')
            if v is not None: D[m, k, CH.index('gust')] = v; n += 1
    return n

def main():
    r = dernier_run()
    if r is None: log_('aucun run GEFS complet trouvé'); sys.exit(1)
    run = r.strftime('%Y-%m-%dT%H:00:00Z')
    if run == DEJA:
        log_('rien de neuf', run); open('ens_rien', 'w').close(); return
    log_('run GEFS', run, f'{NMEM} membres, +6 à +{HMAX} h')
    # volume : compté sur les réponses
    global get
    get0 = get
    def get(url, rng=None, essais=4):
        b = get0(url, rng, essais)
        if b:
            with VL: VOL[0] += len(b); VOL[1] += 1
        return b
    with ThreadPoolExecutor(48) as ex:
        n = sum(ex.map(lambda t: tache(r, *t), [(m, k) for k in range(len(PAS)) for m in range(NMEM)]))
    tdl = time.time() - T0
    log_(f'téléchargé : {n} champs, {VOL[1]} requêtes, {VOL[0] / 1e6:.0f} Mo en {tdl:.0f} s')

    # pluie des 6 h à partir des cumuls publiés (6 h en général ; un cumul plus long est différencié)
    P6 = np.full((NMEM, len(PAS), NY, NX), np.nan, np.float32)
    for m in range(NMEM):
        C = {0: np.zeros((NY, NX), np.float32)}
        for k, s in enumerate(PAS):
            v = D[m, k, 0]; a = ACC.get((m, k))
            if a is not None and a in C and not np.isnan(v).all(): C[s] = C[a] + v
            if s in C and (s - 6) in C: P6[m, k] = np.maximum(0, C[s] - C[s - 6])
    manq = {c: int(np.isnan(D[:, :len([s for s in PAS if s <= (HPROB if c in ('csnow', 'gust') else HMAX)]), i, 0, 0]).sum()) for i, c in enumerate(CH)}
    log_('manquants (membre × échéance) :', manq)

    os.makedirs(os.path.join(SORTIE, 'panache'), exist_ok=True)
    rendu(run, P6, manq, tdl)

# ---------------- rendu (géométrie de cartes_modeles_rendu.py) ----------------
LO0, LO1, LA0, LA1 = -7.8, 12.2, 38.4, 54.8
my = lambda la: degrees(log(tan(pi / 4 + radians(la) / 2)))
iy = lambda y: degrees(2 * atan(exp(radians(y))) - pi / 2)
W = 1620; SC = W / (LO1 - LO0); H = int(round((my(LA1) - my(LA0)) * SC)); WI, HI = 1080, 1303
CMM = lambda t: np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1, .75, .6])   # cm de neige par mm d'eau selon T 2 m
# probabilité : paliers de 10 % (transparent sous 10 %), même palette pour les trois cartes
PPAL = [(10, (47, 94, 170)), (20, (46, 132, 214)), (30, (47, 178, 222)), (40, (60, 204, 170)), (50, (110, 214, 100)), (60, (196, 222, 76)),
        (70, (246, 208, 70)), (80, (246, 156, 60)), (90, (236, 88, 60)), (100, (200, 40, 110))]
CARTES = {'pluie': ('ppluie', [1, 10, 30]), 'neige': ('pneige', [1, 5, 15]), 'rafales': ('praf', [50, 70, 100])}

def fond():
    T = np.asarray(Image.open(os.path.join(ICI, 'cartes_modeles_terre.png')).convert('L').resize((WI, HI), Image.BILINEAR), np.float32) / 255
    T = T[..., None]; return np.array([27, 43, 56], np.float32) * T + np.array([9, 22, 33], np.float32) * (1 - T)

def axes():
    lon = LO0 + (np.arange(WI) + .5) / SC * W / WI
    lat = np.array([iy(my(LA1) - (i + .5) / SC * H / HI) for i in range(HI)])
    return lon, lat

def interp(Z, lon, lat):
    """Z sur la boîte 0,5° (nord en haut) -> valeurs aux longitudes lon et latitudes lat (grille), bilinéaire."""
    jj = (np.asarray(lon) - LOW) / .5; ii = (LAN - np.asarray(lat)) / .5
    I, J = np.meshgrid(ii, jj, indexing='ij')
    return map_coordinates(np.nan_to_num(Z), [I, J], order=1, mode='nearest')

def rendu(run, P6, manq, tdl):
    t1 = time.time(); FOND = fond(); lon, lat = axes()
    LV = np.arange(LA1, LA0 - 1e-6, -.25); OV = np.arange(LO0, LO1 + 1e-6, .25)
    ECH = list(range(24, HPROB + 1, 12))
    kk = lambda s: PAS.index(s)
    seuils = np.array([p for p, _ in PPAL], np.float32); cols = np.array([c for _, c in PPAL], np.float32)
    cartes = []
    for nom, (pre, S) in CARTES.items():
        for s in S: cartes.append(f'{pre}{s}')
    for T in ECH:
        ks = [kk(s) for s in range(T - 18, T + 1, 6)]
        pl = P6[:, ks]                                                # [m][4][y][x] mm
        pluie = np.nansum(pl, 1)
        ok_p = ~np.isnan(pl).any(1)
        cs = D[:, ks, 1]; t2 = D[:, ks, 2] - 273.15
        nei = np.nansum(pl * np.clip(cs, 0, 1) * CMM(t2), 1)   # cm : pluie des 6 h × part de neige (CSNOW) × rapport neige/eau selon T 2 m
        ok_n = ok_p & ~np.isnan(cs).any(1) & ~np.isnan(t2).any(1)
        g = D[:, ks, 4] * 3.6; raf = np.nanmax(np.where(np.isnan(g), -1, g), 1)
        ok_g = ~np.isnan(g).all(1)
        for nom, (X, ok) in {'pluie': (pluie, ok_p), 'neige': (nei, ok_n), 'rafales': (raf, ok_g)}.items():
            pre, S = CARTES[nom]; nok = ok.sum(0).astype(np.float32)
            Pr = [np.where(nok > 0, (np.where(ok, X >= s, False).sum(0)) / np.maximum(nok, 1) * 100, np.nan) for s in S]
            Xm = np.where(ok, X, np.nan)
            moy = np.nanmean(Xm, 0); mx = np.nanmax(Xm, 0)
            fac = 1 if nom == 'rafales' else 10
            st = [interp(z, OV, LV) for z in Pr] + [interp(moy, OV, LV) * fac, interp(mx, OV, LV) * fac]
            np.stack([np.round(z) for z in st]).astype('<i2').tofile(os.path.join(SORTIE, f'val_{pre}_h{T:02d}.bin'))
            for s, z in zip(S, Pr):
                F = interp(z, lon, lat)
                c = np.clip(np.searchsorted(seuils, F, side='right') - 1, -1, len(PPAL) - 1)
                a = (c >= 0).astype(np.float32)[..., None] * .86
                rgb = cols[np.clip(c, 0, None)]
                img = FOND * (1 - a) + rgb * a
                Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(os.path.join(SORTIE, f'{pre}{s}_h{T:02d}.webp'), 'WEBP', quality=74, method=6)
    log_(f'cartes : {len(cartes)} × {len(ECH)} images')
    # panaches
    i0, i1 = int((LAN - PN) / .5), int((LAN - PS) / .5); j0, j1 = int((PW - LOW) / .5), int((PE - LOW) / .5)
    T85 = np.round((D[:, :, 3] - 273.15) * 10); T2 = np.round((D[:, :, 2] - 273.15) * 10); PP = np.round(P6 * 10)
    MQ = -32768
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            a = np.stack([T85[:, :, i, j], T2[:, :, i, j], PP[:, :, i, j]])
            np.where(np.isnan(a), MQ, a).astype('<i2').tofile(os.path.join(SORTIE, 'panache', f'{i - i0}_{j - j0}.bin'))
    npts = (i1 - i0 + 1) * (j1 - j0 + 1)
    log_(f'panaches : {npts} points')
    ix = {'modele': f'GEFS {NMEM} membres', 'mod': 'gefs', 'run': run, 'echeances': ECH, 'pas': [24] * len(ECH), 'cartes': cartes,
          'W': W, 'H': H, 'image': [WI, HI], 'fenetre': [LO0, LO1, LA0, LA1],
          'valeurs': {'pas': .25, 'nlat': len(LV), 'nlon': len(OV)},
          'ens': {'membres': NMEM, 'fenetre_h': 24, 'seuils': {k: v[1] for k, v in CARTES.items()}, 'prefixes': {k: v[0] for k, v in CARTES.items()},
                  'paliers': [p for p, _ in PPAL], 'couleurs': ['#%02X%02X%02X' % c for _, c in PPAL], 'manquants': manq,
                  'champs_val': ['P seuil 1 (%)', 'P seuil 2 (%)', 'P seuil 3 (%)', 'moyenne', 'maximum'], 'val_fac': {'pluie': 10, 'neige': 10, 'rafales': 1}},
          'panache': {'pas': .5, 'nord': PN, 'ouest': PW, 'ny': i1 - i0 + 1, 'nx': j1 - j0 + 1, 'echeances': PAS, 'membres': NMEM, 'controle': 0,
                      'champs': ['t850', 't2m', 'pluie6h'], 'echelle': .1, 'manquant': MQ},
          'source': 'NOAA/NCEP GEFS (ensemble du GFS), 31 membres, 0,5°', 'licence': 'Domaine public (NOAA)', 'res': '0,5° (≈ 50 km)',
          'duree': {'telechargement_s': round(tdl), 'calcul_s': round(time.time() - t1)}}
    json.dump(ix, open(os.path.join(SORTIE, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    tot = sum(os.path.getsize(os.path.join(d, f)) for d, _, F in os.walk(SORTIE) for f in F)
    log_(f'rendu en {time.time() - t1:.0f} s ; sortie {tot / 1e6:.1f} Mo')

if __name__ == '__main__':
    main()
