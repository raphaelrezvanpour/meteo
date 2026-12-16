"""Neige : données du jour pour la page « Suivi de l'enneigement » d'Embellie (hémisphère Nord).

Sources (sans clé) :
  - NOAA/NSIDC IMS, « Interactive Multisensor Snow and Ice Mapping System » (G02156), carte quotidienne de la neige et de la glace
    de mer de l'hémisphère Nord, grille polaire stéréographique de 24 km (1024 × 1024, depuis février 1997) :
    0 hors zone, 1 mer, 2 terre sans neige, 3 glace de mer, 4 neige ;
  - Rutgers University Global Snow Lab : surface enneigée hebdomadaire de l'hémisphère Nord depuis fin 1966 (pour les courbes de
    toutes les années et la normale 1991-2020).
Choix :
  - la surface du jour vient d'IMS (terres enneigées, hors Groenland, ou avec, selon ce qui colle à Rutgers), ramenée à l'échelle de Rutgers par un
    coefficient calculé sur les semaines communes de l'année ; « d'habitude » = moyenne 1991-2020 de Rutgers pour la date,
    le rang compare au même jour de chaque année Rutgers (interpolée entre deux semaines) ;
  - pour les régions et le « bord habituel » de la carte : même jour des années IMS 1998 → l'an dernier ;
  - hémisphère Sud : pas de produit quotidien sérieux et libre (IMS ne couvre que le Nord ; MODIS demande un compte NASA) → null.
Sortie : jour.json + cartes .webp dans NEIGE_SORTIE (défaut sortie_neige) ; cache/ y garde les séries et les masques récents.
Usage : python outils/neige.py [--synthetique]    Variables : NEIGE_SORTIE, NEIGE_DATE (AAAA-MM-JJ).
"""
import datetime as dt, glob, gzip, io, json, math, os, re, sys, time, traceback
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('NEIGE_SORTIE', 'sortie_neige')
CACHE = os.path.join(SORTIE, 'cache'); os.makedirs(os.path.join(CACHE, 'masques'), exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

BASE = 'https://noaadata.apps.nsidc.org/NOAA/G02156'
RUTGERS = 'https://climate.rutgers.edu/snowcover/files'
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
NB = ' '
def fr(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def kmc(v):
    v = int(round(abs(v) / 1000.0) * 1000); return f'{v:,}'.replace(',', NB) + NB + 'km²'
def jm(d): return f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'
def r2(v, n=2):
    try: return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
    except Exception: return None
def jour365(d):
    n = d.timetuple().tm_yday
    if d.year % 4 == 0 and (d.year % 100 or d.year % 400 == 0) and d.month > 2: n -= 1
    return min(n, 365) - 1

# ====================================================================== accès aux données
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-neige (github.com/raphaelrezvanpour/meteo)'
def get(url, timeout=120, essais=3):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout)
            if r.status_code == 200: return r
            err = f'HTTP {r.status_code}'
            if r.status_code in (403, 404): break
        except Exception as e: err = repr(e)[:300]
        time.sleep(2 * (i + 1))
    raise RuntimeError(f'{url} : {err}')

_LIST = {}
def liste(url):
    if url not in _LIST:
        t = get(url.rstrip('/') + '/', 60).text
        _LIST[url] = sorted({h.rstrip('/').split('/')[-1] for h in re.findall(r'href="([^"?#]+)"', t) if not h.startswith('..') and not h.startswith('http')})
    return _LIST[url]

def ims_url(d):
    """fichier IMS 24 km (ASCII compressé) du jour d ; la version la plus récente gagne"""
    base = f'{BASE}/24km/{d.year}'
    doy = d.timetuple().tm_yday
    c = [f for f in liste(base) if re.fullmatch(rf'ims{d.year}{doy:03d}(_\d\dUTC)?_24km_v[\d.]+\.asc(\.gz)?', f)]
    if not c: raise FileNotFoundError(f'pas de fichier IMS pour le {d} dans {base}')
    return base + '/' + sorted(c, key=lambda f: [int(x) for x in re.findall(r'v(\d+)\.(\d+)', f)[-1]])[-1]

def lit_asc(b, nom=''):
    if nom.endswith('.gz') or b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
    rows = []
    for l in b.split(b'\n'):
        s = l.strip()
        if len(s) >= 1000 and s.isdigit(): rows.append(np.frombuffer(s, np.uint8) - 48)
        elif len(s) >= 2000 and re.fullmatch(rb'[\d ]+', s):
            p = s.split()
            if len(p) >= 1000: rows.append(np.array(p, dtype=np.uint8))
    if len(rows) < 1000: raise RuntimeError(f'fichier IMS illisible ({len(rows)} lignes de données)')
    a = np.array(rows[-1024:], dtype=np.uint8)
    return a

def ims(d):
    """grille des classes IMS du jour d, ou None"""
    if SYNTH: return synth_grille(d)
    try:
        u = ims_url(d)
        return lit_asc(get(u).content, u)
    except FileNotFoundError: return None
    except Exception as e:
        log('  IMS', d, ':', str(e)[:200]); return None

# ====================================================================== géométrie de la grille IMS (calée une fois sur les terres)
R_T = 6371.228; LATS = math.radians(60.0)
def rho_de(lat): return R_T * (1 + math.sin(LATS)) * np.tan(np.pi / 4 - np.radians(lat) / 2)
def lat_de(rho): return np.degrees(np.pi / 2 - 2 * np.arctan(rho / (R_T * (1 + math.sin(LATS)))))
def k_de(lat): return (1 + math.sin(LATS)) / (1 + np.sin(np.radians(lat)))

def inv(x, y, lon0):
    lat = lat_de(np.hypot(x, y)); lon = lon0 + np.degrees(np.arctan2(x, -y))
    return lat, (lon + 180) % 360 - 180
def fwd(lat, lon, lon0):
    rho = rho_de(lat); t = np.radians(lon - lon0)
    return rho * np.sin(t), -rho * np.cos(t)

class Grille:
    def __init__(s, lon0, fl, mi, cell, n=1024): s.lon0, s.fl, s.mi, s.cell, s.n = lon0, fl, mi, cell, n
    def xy(s, r, c):
        m = (s.n - 1) / 2
        if s.fl: r = s.n - 1 - r
        x = (c - m) * s.cell * (-1 if s.mi else 1); y = (m - r) * s.cell
        return x, y
    def rc(s, x, y):
        m = (s.n - 1) / 2
        c = x / (s.cell * (-1 if s.mi else 1)) + m; r = m - y / s.cell
        if s.fl: r = s.n - 1 - r
        return r, c
    def latlon(s, r, c): return inv(*s.xy(r, c), s.lon0)
    def d(s): return dict(lon0=s.lon0, fl=s.fl, mi=s.mi, cell=s.cell, n=s.n)

def cale(a):
    """retrouve l'orientation de la grille en comparant ses terres (classes 2 et 4) au masque des terres"""
    from global_land_mask import globe
    n = a.shape[0]
    R, C = np.mgrid[8:n - 8:12, 8:n - 8:12]
    v = a[R, C]; ok = v > 0
    R, C, terre = R[ok], C[ok], np.isin(v[ok], (2, 4))
    best = (-1, None)
    def score(g):
        la, lo = g.latlon(R.astype(float), C.astype(float))
        m = la > 15
        if m.sum() < 500: return 0
        return float((globe.is_land(la[m], lo[m]) == terre[m]).mean())
    for cell in (23.684997, 24.0, 25.0):
        for fl in (0, 1):
            for mi in (0, 1):
                for lon0 in range(-180, 180, 10):
                    g = Grille(lon0, fl, mi, cell, n); sc = score(g)
                    if sc > best[0]: best = (sc, g)
    g = best[1]
    for lon0 in np.arange(g.lon0 - 6, g.lon0 + 6.1, 0.5):
        for cell in np.arange(g.cell * .98, g.cell * 1.021, g.cell * .005):
            h = Grille(float(lon0), g.fl, g.mi, float(cell), n); sc = score(h)
            if sc > best[0]: best = (sc, h)
    log(f'grille IMS calée : {best[1].d()} (accord terres {best[0]:.3f})')
    return best[1], best[0]

# ====================================================================== régions
FR_POLY = [(-1.8, 43.4), (-1.4, 46.2), (-2.3, 47.1), (-4.8, 47.9), (-4.6, 48.7), (-1.6, 48.7), (-1.9, 49.7), (0.2, 49.7), (1.6, 50.9), (2.6, 51.1),
           (4.2, 49.9), (5.9, 49.5), (8.2, 49.0), (7.6, 47.6), (6.0, 46.2), (7.0, 45.9), (6.6, 45.1), (7.6, 43.8), (6.2, 43.1), (4.6, 43.4),
           (3.1, 43.1), (3.2, 42.4), (1.7, 42.5), (0.0, 42.7), (-1.8, 43.4)]
def dans_poly(lo, la, P):
    P = np.array(P); x, y = P[:, 0], P[:, 1]; ins = np.zeros(lo.shape, bool)
    for i in range(len(P) - 1):
        c = ((y[i] > la) != (y[i + 1] > la)) & (lo < (x[i + 1] - x[i]) * (la - y[i]) / (y[i + 1] - y[i] + 1e-12) + x[i])
        ins ^= c
    return ins
def groenland(la, lo):
    g = (la > 59.5) & (lo > -74) & (lo < -10) & ~((la < 67) & (lo > -25.5))   # sans l'Islande
    g &= ~((la > 76) & (lo < -72))   # sans l'île d'Ellesmere
    return g
REGIONS = [  # identifiant, nom, couleur, fonction (lat, lon) → bool
    ('europe', 'Europe', '#2563C9', lambda la, lo: (la > 35) & (la < 72) & (lo > -11) & (lo < 60)),
    ('amerique', 'Amérique du Nord', '#C4561F', lambda la, lo: (lo > -170) & (lo < -50) & (la > 14)),
    ('asie', 'Asie', '#3BB273', lambda la, lo: ((lo >= 60) | (lo < -169)) & (la > 10)),
    ('alpes', 'Alpes', '#8E44AD', lambda la, lo: (la > 43.6) & (la < 48.2) & (lo > 5.0) & (lo < 16.5)),
    ('france', 'France', '#D9472B', lambda la, lo: dans_poly(lo, la, FR_POLY)),
]
LIEUX = [  # pour nommer l'endroit d'une nouveauté sur la carte
    ('la Scandinavie', 63, 15), ('les Alpes', 46.3, 9.5), ('les Pyrénées', 42.8, 0.5), ('les Carpates', 47.5, 25), ('les Balkans', 43, 21),
    ('le Caucase', 42.8, 44), ('la Turquie', 39, 34), ('l’Iran', 34, 52), ('l’Himalaya', 30, 82), ('le Tibet', 33, 90), ('la Mongolie', 47, 103),
    ('le nord de la Chine', 42, 118), ('le Japon', 39, 140), ('la Sibérie', 62, 100), ('le Kamtchatka', 56, 159), ('l’Alaska', 64, -152),
    ('les Rocheuses', 47, -113), ('les Grands Lacs', 45, -84), ('le Québec', 50, -71), ('les Grandes Plaines', 41, -100), ('les Appalaches', 38, -80),
    ('l’Écosse', 57, -4.5), ('l’Islande', 65, -18), ('l’Oural', 60, 59), ('la plaine russe', 55, 40), ('l’Europe centrale', 50, 15),
    ('la France', 46.5, 2.5), ('l’Allemagne', 51, 10), ('la Pologne', 52, 19), ('l’Ukraine', 49, 32), ('le Kazakhstan', 48, 67),
    ('le Grand Nord canadien', 64, -105), ('la Colombie-Britannique', 54, -125), ('le nord-est des États-Unis', 43, -73)]
def lieu(la, lo):
    best = min(LIEUX, key=lambda p: (p[1] - la) ** 2 + ((p[2] - lo) * math.cos(math.radians(la))) ** 2)
    return best[0]
ETIQ = {  # nom, lat, lon, type
    'Pôle Nord': (90, 0, 'pole'), 'Europe': (52, 12, 'terre'), 'France': (46.5, 2.5, 'terre'), 'Sibérie': (63, 100, 'terre'),
    'Canada': (58, -100, 'terre'), 'Alaska': (64, -152, 'terre'), 'Groenland': (73, -40, 'terre'), 'États-Unis': (40, -98, 'terre'),
    'Chine': (36, 104, 'terre'), 'Himalaya': (30, 82, 'terre'), 'Japon': (37, 139, 'terre'), 'Scandinavie': (64, 16, 'terre'),
    'Atlantique': (40, -40, 'mer'), 'Pacifique': (40, 170, 'mer')}

# ====================================================================== vue affichée (Europe en bas, France visible)
LON_VUE = 10.0
LAT_BORD = 20.0   # le carré affiché va jusqu'à cette latitude au milieu des côtés
def vue_xy(n):
    hs = rho_de(LAT_BORD)
    t = (np.arange(n) + .5) / n * 2 * hs - hs
    X, Y = np.meshgrid(t, -t)
    return X, Y, hs
def pos(la, lo):
    hs = rho_de(LAT_BORD); x, y = fwd(np.array(la, float), np.array(lo, float), LON_VUE)
    return r2((x + hs) / (2 * hs) * 100, 1), r2((hs - y) / (2 * hs) * 100, 1)

def rgb(hx): hx = hx.lstrip('#'); return np.array([int(hx[i:i + 2], 16) for i in (0, 2, 4)], float)
C_MER, C_TERRE, C_NEIGE, C_GLACE, C_GRAT, C_BORD = rgb('#0F2342'), rgb('#33415C'), rgb('#F4F8FC'), rgb('#7F9BC2'), rgb('#4E6386'), rgb('#F5B841')

_GEO = {}
def geo_vue(n, G):
    """pour une image de n px : latitudes, longitudes, terres, indices (fractionnaires) dans la grille IMS"""
    if n not in _GEO:
        from global_land_mask import globe
        X, Y, hs = vue_xy(n)
        la, lo = inv(X, Y, LON_VUE)
        terre = globe.is_land(np.clip(la, -89.9, 89.9), lo)
        gx, gy = fwd(la, lo, G.lon0)
        r, c = G.rc(gx, gy)
        _GEO[n] = (la, lo, terre, r, c)
    return _GEO[n]

def echant(f, r, c):
    return ndimage.map_coordinates(f.astype(np.float32), [r, c], order=1, mode='nearest')

def rendu(n, a, G, freq=None, lw=2.0):
    la, lo, terre, r, c = geo_vue(n, G)
    neige = echant(a == 4, r, c); glace = echant(a == 3, r, c); dedans = echant(a > 0, r, c) > .5
    img = np.empty((n, n, 3)); img[:] = C_MER
    img[terre] = C_TERRE
    mg = (~terre) & (glace > .5) & dedans
    img[mg] = C_MER * .55 + C_GLACE * .45
    s = np.clip((neige - .35) / .3, 0, 1) * terre * dedans
    img = img * (1 - s[..., None]) + C_NEIGE * s[..., None]
    # bord habituel (neige présente au moins une année sur deux ce jour-là)
    if freq is not None:
        f = echant(ndimage.gaussian_filter(freq.astype(np.float32), 1.0), r, c); M = (f >= .5) & terre
        M = ndimage.binary_fill_holes(ndimage.binary_opening(M, iterations=1))
        lab, nl = ndimage.label(M)
        if nl:
            t_ = ndimage.sum(M, lab, range(1, nl + 1)); petit = np.isin(lab, 1 + np.where(t_ < (n / 60) ** 2)[0]); M &= ~petit
        e = M ^ ndimage.binary_erosion(M, iterations=max(1, int(round(lw))))
        e &= ndimage.binary_erosion(terre, iterations=int(round(lw)) + 2)   # pas le long des côtes
        img[e] = C_BORD
    # hors zone IMS (coins) : un peu assombri
    img[~dedans] = img[~dedans] * .7
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).convert('RGBA')
    # graticule discret : parallèles 30°, 45°, 60°, 75° et méridiens tous les 30°
    ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); dg = ImageDraw.Draw(ov); hs = rho_de(LAT_BORD); sc = n / (2 * hs); m = n / 2
    wl = max(1, round(n / 700)); col = (200, 214, 235, 46)
    for L in (30, 45, 60, 75):
        rr = rho_de(L) * sc; dg.ellipse([m - rr, m - rr, m + rr, m + rr], outline=col, width=wl)
    for M_ in range(0, 360, 30):
        t = math.radians(M_ - LON_VUE); r1, r2_ = rho_de(84) * sc, rho_de(25) * sc
        dg.line([(m + r1 * math.sin(t), m + r1 * math.cos(t)), (m + r2_ * math.sin(t), m + r2_ * math.cos(t))], fill=col, width=wl)
    im = Image.alpha_composite(im, ov).convert('RGB')
    # pôle
    dr = ImageDraw.Draw(im); rr = max(2, n / 300)
    dr.ellipse([m - rr, m - rr, m + rr, m + rr], fill=(255, 255, 255))
    return im

def sauve(im, nom, q=82, taille=None):
    if taille: im = im.resize((taille, taille), Image.LANCZOS)
    p = os.path.join(SORTIE, nom); im.save(p, 'WEBP', quality=q, method=6); return os.path.getsize(p)

# ====================================================================== synthétique (tests sans réseau)
SG = Grille(-80.0, 0, 0, 23.684997)
def synth_grille(d):
    from global_land_mask import globe
    if not hasattr(synth_grille, 'b'):
        R, C = np.mgrid[0:1024, 0:1024].astype(float)
        la, lo = SG.latlon(R, C)
        synth_grille.b = (la, lo, globe.is_land(np.clip(la, -89.9, 89.9), lo), np.hypot(R - 511.5, C - 511.5) < 700)
    la, lo, terre, dedans = synth_grille.b
    j = jour365(d); saison = math.cos(2 * math.pi * (j - 30) / 365)   # 1 fin janvier, −1 fin juillet
    lim = 52 - 16 * saison + 4 * np.sin(np.radians(lo) * 3 + d.year) + (d.year - 2010) * .08 + .7 * math.sin(j / 3)
    a = np.where(terre, 2, 1).astype(np.uint8)
    a[terre & (la > lim)] = 4
    a[~terre & (la > lim + 14)] = 3
    a[~dedans] = 0
    return a
def synth_rutgers():
    rng = np.random.default_rng(3); L = []
    for y in range(1967, 2027):
        for w in range(1, 53):
            if y == 2026 and w > 48: break
            v = 25 + 20 * math.cos(2 * math.pi * (7 * w - 30) / 365) - (y - 1967) * .02 + rng.normal(0, .8)
            L.append((y, w, max(2, v) * 1e6))
    return L

# ====================================================================== Rutgers (courbes de toutes les années)
def rutgers():
    if SYNTH: return synth_rutgers(), 'synthétique'
    p = os.path.join(CACHE, 'rutgers_nh.txt'); txt = None
    for nom in ('wkcov.nhland.txt', 'wkcov.nh.txt'):
        try:
            txt = get(f'{RUTGERS}/{nom}', 60).text
            if re.search(r'^\s*\d{4}\s+\d+\s+\d', txt, re.M): open(p, 'w').write(txt); src = nom; break
            log('Rutgers', nom, ': format inattendu', repr(txt[:200])); txt = None
        except Exception as e: log('Rutgers', nom, ':', str(e)[:200])
    if txt is None and os.path.exists(p): txt = open(p).read(); src = 'cache'; log('Rutgers : on reprend la copie gardée')
    if txt is None: return [], None
    L = []
    for l in txt.splitlines():
        q = l.split()
        if len(q) >= 3 and q[0].isdigit() and q[1].isdigit():
            try:
                v = float(q[2])
                if v > 0: L.append((int(q[0]), int(q[1]), v))
            except Exception: pass
    log(f'Rutgers ({src}) : {len(L)} semaines, {L[0][:2] if L else "-"} → {L[-1][:2] if L else "-"} ; exemple de ligne : {txt.splitlines()[0][:80]!r}')
    return L, src

def series_rutgers(L):
    """{année: 365 valeurs (millions de km²), interpolées entre semaines ; NaN hors données}"""
    par = {}
    for y, w, v in L: par.setdefault(y, {})[w] = v / 1e6 if v > 1e4 else v
    S = {}
    for y, W in par.items():
        ws = sorted(W); xs = np.array([7 * (w - 1) + 3 for w in ws], float); vs = np.array([W[w] for w in ws])
        a = np.full(365, np.nan); j = np.arange(365)
        if len(xs) >= 2:
            a = np.interp(j, xs, vs, left=np.nan, right=np.nan)
            # pas d'interpolation à travers les trous de plus de 3 semaines
            for k in range(len(xs) - 1):
                if xs[k + 1] - xs[k] > 21: a[(j > xs[k]) & (j < xs[k + 1])] = np.nan
        S[y] = a
    return S

# ====================================================================== calcul principal
def totaux(a, AIRE, MASQ):
    neige = a == 4
    return {k: float(AIRE[neige & m].sum()) for k, m in MASQ.items()}

def main():
    JOUR = dict(date=None, maj=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), hemis=dict(N=None, S=None), sources=None,
                sud=dict(txt='Pas de carte quotidienne fiable de la neige pour l’hémisphère Sud : en dehors de l’Antarctique, elle ne couvre que les Andes, la Nouvelle-Zélande et quelques montagnes d’Afrique australe, et aucun satellite gratuit ne la suit chaque jour.'))
    aujourdhui = dt.date.fromisoformat(os.environ['NEIGE_DATE']) if os.environ.get('NEIGE_DATE') else dt.datetime.utcnow().date()
    # --- dernier jour IMS disponible
    a0, d0 = None, None
    for k in range(0, 7):
        d = aujourdhui - dt.timedelta(days=k)
        a = ims(d)
        if a is not None: a0, d0 = a, d; break
        log('pas encore d’IMS pour le', d)
    if a0 is None:
        for u in (BASE, BASE + '/24km', f'{BASE}/24km/{aujourdhui.year}'):
            try: L_ = liste(u); log('diagnostic', u, ':', len(L_), 'entrées :', L_[:8], '…', L_[-8:])
            except Exception as e: log('diagnostic', u, ':', str(e)[:300])
        raise RuntimeError('aucune carte IMS sur les 7 derniers jours')
    log('dernier jour IMS :', d0, 'classes', {int(k): int(v) for k, v in zip(*np.unique(a0, return_counts=True))})
    # --- géométrie (gardée en cache)
    pg = os.path.join(CACHE, 'grille.json')
    G = None
    if os.path.exists(pg) and not SYNTH:
        try: G = Grille(**json.load(open(pg))); log('grille IMS (cache) :', G.d())
        except Exception: G = None
    if G is None:
        G, sc = cale(a0)
        if sc < .85: log(f'ATTENTION : calage des terres médiocre ({sc:.3f})')
        json.dump(G.d(), open(pg, 'w'))
    n = a0.shape[0]
    R, C = np.mgrid[0:n, 0:n].astype(float)
    LA, LO = G.latlon(R, C)
    AIRE = (G.cell / k_de(LA)) ** 2 * (LA > 0)
    GL = groenland(LA, LO)
    MASQ = {'nh': ~GL, 'nh_gl': np.ones_like(GL)}
    for rid, _, _, f in REGIONS: MASQ[rid] = f(LA, LO) & ~GL
    TERRE = {k: float(AIRE[np.isin(a0, (2, 4)) & m].sum()) for k, m in MASQ.items()}
    # --- série de l'année (cache) : totaux IMS de chaque jour depuis le 1er janvier de l'an dernier
    ps = os.path.join(CACHE, 'serie.json')
    SER = {}
    if os.path.exists(ps):
        try: SER = json.load(open(ps))
        except Exception: SER = {}
    if SER.get('_v') != 2: SER = {'_v': 2}
    debut = dt.date(d0.year - 1, 11, 1)
    manque = [debut + dt.timedelta(days=i) for i in range((d0 - debut).days + 1) if (debut + dt.timedelta(days=i)).isoformat() not in SER]
    log(f'série : {len(SER) - 1} jours gardés, {len(manque)} à calculer')
    masques_garde = {d0 - dt.timedelta(days=k) for k in range(0, 32)}
    def un_jour(d):
        a = a0 if d == d0 else ims(d)
        return d, a
    t_lim = time.time() + 20 * 60
    with ThreadPoolExecutor(8) as ex:
        for d, a in ex.map(un_jour, manque):
            if a is None or a.shape != a0.shape: SER[d.isoformat()] = None; continue
            SER[d.isoformat()] = {k: round(v) for k, v in totaux(a, AIRE, MASQ).items()}
            if d in masques_garde:
                np.savez_compressed(os.path.join(CACHE, 'masques', f'{d:%Y%m%d}.npz'), b=np.packbits(a == 4), g=np.packbits(a == 3), o=np.packbits(a > 0))
            if time.time() > t_lim: log('série : temps maximal atteint, la suite demain'); break
    # le jour même est toujours recalculé et son masque toujours gardé
    SER[d0.isoformat()] = {k: round(v) for k, v in totaux(a0, AIRE, MASQ).items()}
    np.savez_compressed(os.path.join(CACHE, 'masques', f'{d0:%Y%m%d}.npz'), b=np.packbits(a0 == 4), g=np.packbits(a0 == 3), o=np.packbits(a0 > 0))
    for k in [k for k in SER if k != '_v' and dt.date.fromisoformat(k) < debut]: del SER[k]
    json.dump(SER, open(ps, 'w'), separators=(',', ':'))
    for f in glob.glob(os.path.join(CACHE, 'masques', '*.npz')):
        dd = dt.datetime.strptime(os.path.basename(f)[:8], '%Y%m%d').date()
        if dd not in masques_garde: os.remove(f)
    def val(d, k='nh'):
        e = SER.get(d.isoformat()); return None if not e else e.get(k)
    # --- mêmes jour et mois des années passées (régions, bord habituel, rang IMS)
    pp = os.path.join(CACHE, f'passe_{d0:%m%d}.json'); PASSE = None; FREQ = None
    pf = os.path.join(CACHE, f'freq_{d0:%m%d}.npz')
    if os.path.exists(pp) and os.path.exists(pf):
        try: PASSE = json.load(open(pp)); FREQ = np.load(pf)['f'].astype(np.float32) / 255; log('années passées (cache) :', len(PASSE))
        except Exception: PASSE = None
    if PASSE is None:
        ans = list(range(1998, d0.year))
        def passe(y):
            try: d = d0.replace(year=y)
            except ValueError: d = d0.replace(year=y, day=28)
            return y, ims(d)
        PASSE = {}; somme = np.zeros(a0.shape, np.float32); nb = 0
        with ThreadPoolExecutor(8) as ex:
            for y, a in ex.map(passe, ans):
                if a is None or a.shape != a0.shape: continue
                PASSE[str(y)] = {k: round(v) for k, v in totaux(a, AIRE, MASQ).items()}
                somme += (a == 4); nb += 1
        FREQ = somme / max(nb, 1) if nb else None
        log(f'années passées : {nb} cartes du {jm(d0)} ({min(PASSE) if PASSE else "-"} → {max(PASSE) if PASSE else "-"})')
        json.dump(PASSE, open(pp, 'w'))
        if FREQ is not None: np.savez_compressed(pf, f=(FREQ * 255).astype(np.uint8))
        for f in glob.glob(os.path.join(CACHE, 'passe_*.json')) + glob.glob(os.path.join(CACHE, 'freq_*.npz')):
            if f'{d0:%m%d}' not in f: os.remove(f)
    # --- Rutgers
    L, src = rutgers()
    SR = series_rutgers(L) if L else {}
    j = jour365(d0); an = d0.year
    # coefficient IMS → Rutgers sur les semaines communes de l'année (hors Groenland ; sinon avec)
    coef, base_k = 1.0, 'nh'
    if SR:
        rap = {'nh': [], 'nh_gl': []}
        for y, w, v in L:
            if y not in (an, an - 1): continue
            d1 = dt.date(y, 1, 1) + dt.timedelta(days=7 * (w - 1))
            for k in rap:
                vs = [val(d1 + dt.timedelta(days=i), k) for i in range(7)]
                vs = [x for x in vs if x]
                if len(vs) >= 5: rap[k].append((v if v > 1e4 else v * 1e6) / np.mean(vs))
        med = {k: float(np.median(v)) for k, v in rap.items() if v}
        log('coefficients IMS → Rutgers :', {k: round(v, 3) for k, v in med.items()}, {k: len(v) for k, v in rap.items()})
        if med:
            base_k = min(med, key=lambda k: abs(math.log(med[k])))
            coef = med[base_k]
            if not (.7 < coef < 1.4): log('coefficient hors bornes, on garde 1'); coef = 1.0
    v_raw = val(d0, base_k); v = v_raw * coef / 1e6
    d_h = (v_raw - (val(d0 - dt.timedelta(days=1), base_k) or v_raw)) * coef if val(d0 - dt.timedelta(days=1), base_k) else None
    d_s = (v_raw - val(d0 - dt.timedelta(days=7), base_k)) * coef if val(d0 - dt.timedelta(days=7), base_k) else None
    # normale 1991-2020 et rang (Rutgers) ; repli sur les années IMS
    clim = None; a_ = None; rang = None; sens = None; nb_ans = None; rec_bas = rec_haut = None
    if SR:
        M = np.array([SR[y] for y in range(1991, 2021) if y in SR])
        clim = np.nanmean(M, axis=0) if len(M) else None
        if clim is not None and np.isfinite(clim[j]): a_ = v - clim[j]
        hist = {y: SR[y][j] for y in SR if y < an and np.isfinite(SR[y][j])}
        if len(hist) >= 20:
            vals = sorted(hist.values()); r = 1 + sum(x < v for x in vals); nb_ans = len(vals) + 1
            rang, sens = (r, 'petite') if r <= nb_ans / 2 else (nb_ans - r + 1, 'grande')
            rec_bas = min(hist, key=hist.get); rec_haut = max(hist, key=hist.get)
            depuis = min(hist)
    if a_ is None and PASSE:
        m = np.mean([e[base_k] for e in PASSE.values()]); a_ = (v_raw - m) * coef / 1e6
    if rang is None and PASSE:
        vals = sorted(e[base_k] for e in PASSE.values()); r = 1 + sum(x < v_raw for x in vals); nb_ans = len(vals) + 1
        rang, sens = (r, 'petite') if r <= nb_ans / 2 else (nb_ans - r + 1, 'grande'); depuis = int(min(PASSE))
    log(f'surface du {d0} : {v:.2f} M km² (brut {v_raw / 1e6:.2f}, coef {coef:.3f}, base {base_k}) ; écart {a_} ; hier {d_h} ; semaine {d_s} ; rang {rang}/{nb_ans} ({sens})')
    # --- régions
    REG = []
    for rid, nom, coul, f in REGIONS:
        x = val(d0, rid); xh = val(d0 - dt.timedelta(days=1), rid); xs = val(d0 - dt.timedelta(days=7), rid)
        m = np.mean([e[rid] for e in PASSE.values() if rid in e]) if PASSE else None
        tot = TERRE.get(rid) or None
        lat_c = float(np.mean(LA[MASQ[rid]])) if MASQ[rid].any() else 50
        # centre de la région : moyenne des cases
        lo_c = float(np.degrees(np.arctan2(np.sin(np.radians(LO[MASQ[rid]])).mean(), np.cos(np.radians(LO[MASQ[rid]])).mean()))) if MASQ[rid].any() else 0
        if rid == 'alpes': lat_c, lo_c = 46.2, 10
        if rid == 'france': lat_c, lo_c = 46.5, 2.5
        px, py = pos(lat_c, lo_c)
        k = {'europe': 2.0, 'amerique': 1.7, 'asie': 1.5, 'alpes': 5.5, 'france': 4.0}[rid]
        REG.append(dict(id=rid, nom=nom, c=coul, v=r2(x / 1e6 if x is not None else None, 3), d=int(round(x - xh, -2)) if x is not None and xh is not None else None,
                        s=int(round(x - xs, -2)) if x is not None and xs is not None else None,
                        a=r2((x - m) / 1e6, 3) if x is not None and m is not None else None,
                        pc=r2(100 * x / tot, 0) if x is not None and tot else None, pc_hab=r2(100 * m / tot, 0) if m is not None and tot else None,
                        zoom=dict(x=px, y=py, k=k)))
    # --- nouveauté sur la carte : plus grande zone enneigée (ou déneigée) depuis hier
    note = None; nouv = None
    try:
        hier = None; ph = os.path.join(CACHE, 'masques', f'{d0 - dt.timedelta(days=1):%Y%m%d}.npz')
        if os.path.exists(ph):
            z = np.load(ph); hier = np.unpackbits(z['b'])[:a0.size].reshape(a0.shape).astype(bool)
        if hier is not None:
            for sens_, m_ in (('gagne', (a0 == 4) & ~hier), ('recule', hier & (a0 == 2))):
                m_ = m_ & ~GL & (LA > 15)
                lab, nl = ndimage.label(ndimage.binary_closing(m_, iterations=1))
                if nl == 0: continue
                aires = ndimage.sum(AIRE * m_, lab, range(1, nl + 1)); i = int(np.argmax(aires))
                if aires[i] < 15000: continue
                cr, cc = ndimage.center_of_mass(m_ & (lab == i + 1))
                la_, lo_ = G.latlon(np.array(cr), np.array(cc)); la_, lo_ = float(la_), float(lo_)
                cand = dict(sens=sens_, aire=float(aires[i]), la=la_, lo=lo_, lieu=lieu(la_, lo_))
                if nouv is None or cand['aire'] > nouv['aire'] * (1.3 if sens_ == 'recule' else 1): nouv = cand
        if nouv:
            px, py = pos(nouv['la'], nouv['lo'])
            txt = (f'Nouveau aujourd’hui : la neige gagne {nouv["lieu"]}' if nouv['sens'] == 'gagne' else f'Aujourd’hui : la neige recule sur {nouv["lieu"]}')
            note = dict(txt=txt, x=px, y=py, la=r2(nouv['la'], 1), lo=r2(nouv['lo'], 1))
            log('nouveauté :', nouv)
    except Exception as e: log('nouveauté : échec', e); traceback.print_exc()
    # --- textes
    hab = None if a_ is None else ('plus que d’habitude' if a_ > .3 else 'moins que d’habitude' if a_ < -.3 else 'comme d’habitude')
    tend = None if d_s is None else ('gagne du terrain' if d_s > 3e5 else 'recule' if d_s < -3e5 else 'bouge peu')
    phr = f'La neige couvre {fr(v)} millions de km² de terres dans l’hémisphère Nord' + (', Groenland compris' if base_k == 'nh_gl' else '')
    if hab: phr += f', {"à peu près " if hab == "comme d’habitude" else ""}{hab} pour un {jm(d0)}' if hab != 'comme d’habitude' else ', à peu près comme d’habitude pour la saison'
    if tend: phr += f'. Sur une semaine, elle {tend}' + (f' ({"+" if d_s > 0 else "−"}{fr(abs(d_s) / 1e6)} million{"s" if abs(d_s) >= 2e6 else ""} de km²)' if abs(d_s) >= 3e5 else '')
    phr += '.'
    neuf = []
    if nouv: neuf.append(dict(t=(f'{nouv["lieu"][0].upper() + nouv["lieu"][1:]} : la neige arrive' if nouv['sens'] == 'gagne' else f'{nouv["lieu"][0].upper() + nouv["lieu"][1:]} : la neige recule'),
                              x=f'{kmc(nouv["aire"])} {"nouvellement enneigés" if nouv["sens"] == "gagne" else "déneigés"} depuis hier', c='#2563C9' if nouv['sens'] == 'gagne' else '#C4561F'))
    for r in sorted([r for r in REG if r['d'] is not None and r['id'] in ('europe', 'amerique', 'asie')], key=lambda r: -abs(r['d']))[:1]:
        if abs(r['d']) >= 50000:
            neuf.append(dict(t=f'{r["nom"]} : {"+" if r["d"] > 0 else "−"}{kmc(r["d"])} de neige en un jour', x=f'{fr(r["v"], 1)} millions de km² enneigés' + (f', {"plus" if r["a"] > 0 else "moins"} que d’habitude' if r['a'] is not None and abs(r['a']) > .2 else ''), c=r['c']))
    for r in REG:
        if r['id'] in ('alpes', 'france') and r['pc'] is not None and r['d'] is not None and (abs(r['d']) >= 8000 or (r['pc'] >= 5 and len(neuf) < 3)):
            ph_ = f'{fr(r["pc"], 0)} % {"des Alpes" if r["id"] == "alpes" else "du pays"} sous la neige'
            if r['pc_hab'] is not None: ph_ += f' (d’habitude {fr(r["pc_hab"], 0)} %)'
            neuf.append(dict(t=f'{r["nom"]} : la neige {"progresse" if r["d"] > 0 else "recule" if r["d"] < 0 else "tient"}', x=ph_, c=r['c']))
    if rang and rang <= 5:
        neuf.append(dict(t=f'{"Le " if rang > 1 else ""}{rang if rang > 1 else "Record"}{"ᵉ " if rang > 1 else " : "}{"plus faible" if sens == "petite" else "plus fort"} enneigement pour un {jm(d0)}' if rang > 1 else f'Record : {"jamais si peu" if sens == "petite" else "jamais autant"} de neige un {jm(d0)}',
                         x=f'sur {nb_ans} ans de mesures, depuis {depuis}', c='#D9472B' if sens == 'petite' else '#2563C9'))
    neuf = neuf[:3]
    if rang == 1: une = f'{"Jamais si peu" if sens == "petite" else "Jamais autant"} de neige pour un {jm(d0)} dans l’hémisphère Nord'
    elif rang and rang <= 3: une = f'{rang}ᵉ {"plus faible" if sens == "petite" else "plus fort"} enneigement pour un {jm(d0)}'
    elif nouv and nouv['aire'] > 80000: une = f'La neige {"gagne" if nouv["sens"] == "gagne" else "recule sur"} {nouv["lieu"]}'
    elif hab and hab != 'comme d’habitude': une = f'Neige : {fr(v)} millions de km², {hab}'
    else: une = f'La neige couvre {fr(v)} millions de km² dans l’hémisphère Nord'
    une = une[0].upper() + une[1:]
    # une_passe : la même nouvelle au passé, sans la date, pour l'accueil et les pages de ville (« Hier, … », « Le 12 décembre, … ») : la donnée a 1 à 2 jours de retard
    if rang == 1: une_passe = f'jamais l’hémisphère Nord n’avait eu {"si peu" if sens == "petite" else "autant"} de neige à cette date'
    elif rang and rang <= 3: une_passe = f'l’hémisphère Nord a connu son {rang}ᵉ {"plus faible" if sens == "petite" else "plus fort"} enneigement pour cette date'
    elif nouv and nouv['aire'] > 80000: une_passe = f'la neige {"a gagné" if nouv["sens"] == "gagne" else "a reculé sur"} {nouv["lieu"]}'
    elif hab and hab != 'comme d’habitude': une_passe = f'la neige couvrait {fr(v)} millions de km² dans l’hémisphère Nord, {hab}'
    else: une_passe = f'la neige couvrait {fr(v)} millions de km² dans l’hémisphère Nord'
    o = dict(nom='Hémisphère Nord', v=r2(v, 2), d=int(round(d_h, -3)) if d_h is not None else None, s=int(round(d_s, -3)) if d_s is not None else None,
             a=r2(a_, 2), pct=r2(100 * a_ / clim[j], 1) if a_ is not None and clim is not None and np.isfinite(clim[j]) and clim[j] > 0 else None,   # écart en % de la moyenne 1991-2020 rang=[rang, nb_ans] if rang else None, sens=sens,
             phrase=phr, une=une, une_passe=une_passe, date=d0.isoformat(), carte=None, carte_hd=None, anim=[], note=note, neuf=neuf, regions=REG,
             etiq=[dict(nom=k, x=pos(la, lo)[0], y=pos(la, lo)[1], type=t) for k, (la, lo, t) in ETIQ.items()],
             points=[], courbe=None, coef=r2(coef, 3), base='avec le Groenland' if base_k == 'nh_gl' else 'sans le Groenland')
    # points : les régions qui bougent le plus (avec leur état)
    for r in REG:
        if r['id'] in ('alpes', 'france') or r['d'] is None or abs(r['d']) < 50000: continue
        o['points'].append(dict(nom=r['nom'], x=r['zoom']['x'], y=r['zoom']['y'], txt='la neige gagne' if r['d'] > 0 else 'la neige recule', c=r['c']))
    # --- courbes
    try:
        if SR:
            Lr = lambda arr, n=2: [r2(x, n) for x in arr]
            y_ = []
            for i in range(j + 1):
                d = dt.date(an, 1, 1) + dt.timedelta(days=i + (1 if (an % 4 == 0 and i >= 59) else 0))
                x = val(d, base_k); y_.append(r2(x * coef / 1e6, 2) if x else None)
            hist_y = [y for y in SR if y < an and np.isfinite(SR[y]).sum() > 300]
            Mh = np.array([SR[y] for y in hist_y])
            rec = np.nanmin(Mh, axis=0); recmax = np.nanmax(Mh, axis=0)
            o['courbe'] = dict(pas=3, clim=Lr(clim) if clim is not None else None, rec=Lr(rec), rec_an=rec_bas, max=Lr(recmax), max_an=rec_haut, y=y_,
                               ans={str(y): Lr(SR[y][::3]) for y in sorted(SR) if y < an and np.isfinite(SR[y]).sum() > 100},
                               src='Rutgers Global Snow Lab (hebdomadaire, interpolé au jour)')
            # records pour la date du jour : année la plus enneigée et la moins enneigée à cette date
            jj = min(j, Mh.shape[1] - 1); col = Mh[:, jj]
            if np.isfinite(col).any():
                o['courbe']['rec_haut_an'] = int(hist_y[int(np.nanargmax(col))]); o['courbe']['rec_bas_an'] = int(hist_y[int(np.nanargmin(col))])
    except Exception as e: log('courbes : échec', e); traceback.print_exc()
    # --- cartes
    FICH = ['jour.json']
    try:
        im = rendu(1400, a0, G, FREQ, lw=3)
        t1 = sauve(im, 'N_hd.webp', 80); t2 = sauve(rendu(760, a0, G, FREQ, lw=2), 'N.webp', 84)
        o['carte'], o['carte_hd'] = 'N.webp', 'N_hd.webp'; FICH += ['N.webp', 'N_hd.webp']
        sauve(rendu(1400, a0, G, None, lw=3), 'N_nu_hd.webp', 80); o['carte_nu'] = 'N_nu_hd.webp'; FICH.append('N_nu_hd.webp')   # sans le trait du bord habituel (masqué depuis la légende)
        # cartes de 2 800 px pour le zoom (la page ne les charge qu'une fois la carte agrandie) : côtes et bord de la neige nets au lieu d'une image agrandie
        try:
            sauve(rendu(2800, a0, G, FREQ, lw=6), 'N_zoom.webp', 76); sauve(rendu(2800, a0, G, None, lw=6), 'N_nu_zoom.webp', 76)
            o['carte_zoom'], o['carte_nu_zoom'] = 'N_zoom.webp', 'N_nu_zoom.webp'; FICH += ['N_zoom.webp', 'N_nu_zoom.webp']
        except Exception as e: log('cartes pour le zoom : échec', e)
        # valeurs pour la carte nette au zoom (page Enneigement, demande de Raph le 16/12) : la page colorie elle-même, sur le relief des tuiles d'altitude,
        # à partir de ces valeurs (image sans perte, 1 400 px suffisent : IMS est à 24 km) ; R = part de neige, V = part de glace de mer (0-254),
        # B : voir plus bas (zone IMS, terre, bord habituel)
        try:
            la_, lo_, terre_, r_, c_ = geo_vue(1400, G)
            # cases de 24 km légèrement lissées avant l'échantillonnage : bord de la neige arrondi au lieu d'escaliers une fois la carte agrandie
            lis = lambda m: ndimage.gaussian_filter(m.astype(np.float32), .8)
            nv = echant(lis(a0 == 4), r_, c_); gl = echant(lis(a0 == 3), r_, c_); de = echant(a0 > 0, r_, c_) > .5
            V = np.zeros((1400, 1400, 3), np.uint8); V[..., 0] = np.round(np.clip(nv, 0, 1) * 254); V[..., 1] = np.round(np.clip(gl, 0, 1) * 254)
            # B : 0 hors de la zone IMS, sinon 1 + terre + 2 × part des années enneigées ce jour-là (0-100, pour le trait du bord habituel)
            fq = echant(ndimage.gaussian_filter(FREQ.astype(np.float32), 1.0), r_, c_) if FREQ is not None else np.zeros_like(nv)
            V[..., 2] = np.where(de, 1 + terre_.astype(np.uint8) + 2 * np.round(np.clip(fq, 0, 1) * 100).astype(np.uint8), 0)
            pv = os.path.join(SORTIE, 'N_val.webp'); Image.fromarray(V, 'RGB').save(pv, 'WEBP', lossless=True, quality=80, method=4)
            o['val'] = 'N_val.webp'; FICH.append('N_val.webp'); log(f'valeurs pour le zoom : {os.path.getsize(pv) / 1e3:.0f} Ko')
        except Exception as e: log('valeurs pour le zoom : échec', e)
        log(f'cartes : {t2 / 1e3:.0f} Ko et {t1 / 1e3:.0f} Ko')
        tot = 0
        for k in range(29, -1, -1):
            d = d0 - dt.timedelta(days=k); nom = f'N_{d:%Y%m%d}.webp'; p = os.path.join(CACHE, 'masques', f'{d:%Y%m%d}.npz')
            if not os.path.exists(p): continue
            z = np.load(p); sh = a0.shape
            b = np.unpackbits(z['b'])[:a0.size].reshape(sh).astype(bool); g = np.unpackbits(z['g'])[:a0.size].reshape(sh).astype(bool); ou = np.unpackbits(z['o'])[:a0.size].reshape(sh).astype(bool)
            a = np.where(ou, 2, 0).astype(np.uint8); a[g] = 3; a[b] = 4
            a[(a == 2) & ~np.isin(a0, (2, 4))] = 1   # la mer d'après la carte du jour
            tot += sauve(rendu(760, a, G, FREQ, lw=1.6), nom, 62); o['anim'].append(nom); FICH.append(nom)   # 760 px : la carte de l'animation est affichée jusqu'à 760 px de large
        log(f'animation : {len(o["anim"])} images, {tot / 1e3:.0f} Ko')
    except Exception as e: log('cartes : échec', e); traceback.print_exc()
    JOUR['hemis']['N'] = o; JOUR['date'] = d0.isoformat()
    # --- compléments (outils/neige_monde.py) : hémisphère Sud (GMASI), hauteurs de neige mesurées en montagne, grille IMS autour des pays francophones ;
    #     chacun facultatif : en cas d'échec, la clé reste null et la page dit « données indisponibles »
    JOUR['montagnes'] = JOUR['grille'] = JOUR['epaisseur'] = JOUR['carte_fr'] = None
    if os.path.exists(os.path.join(SORTIE, 'montagnes.json')): os.remove(os.path.join(SORTIE, 'montagnes.json'))
    if not SYNTH:
        try: import neige_monde as NM
        except Exception as e: NM = None; log('compléments : module absent', e)
        if NM:
            try:
                S = NM.sud(SORTIE, CACHE, log, aujourdhui)
                if S:
                    JOUR['hemis']['S'] = S; FICH += [x for x in (S.get('carte'), S.get('carte_hd')) if x]
                    JOUR['sud'] = None
            except Exception as e: log('hémisphère Sud : échec', e); traceback.print_exc()
            # hauteurs mesurées et grille : dans montagnes.json, lu par la seule page Enneigement (jour.json est aussi chargé par l'accueil, il reste léger)
            MO = dict(maj=JOUR['maj'], montagnes=None, grille=None)
            try: MO['montagnes'] = NM.montagnes(CACHE, log, aujourdhui)
            except Exception as e: log('montagnes : échec', e); traceback.print_exc()
            try: MO['grille'] = NM.grille(G, a0, FREQ, CACHE, d0, fwd, log)
            except Exception as e: log('grille : échec', e); traceback.print_exc()
            json.dump(MO, open(os.path.join(SORTIE, 'montagnes.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            log(f'montagnes.json écrit ({os.path.getsize(os.path.join(SORTIE, "montagnes.json")) / 1e3:.0f} Ko)')
            JOUR['montagnes'] = dict(fichier='montagnes.json', sources=sorted((MO['montagnes'] or {}).get('sources') or {}), erreurs=(MO['montagnes'] or {}).get('erreurs') if MO['montagnes'] else ['mf', 'slf', 'eccc'])
            JOUR['grille'] = dict(fichier='montagnes.json') if MO['grille'] else None
            # couche « Épaisseur » (modèles IFS et ICON-D2) : facultative, a besoin d'eccodes
            try:
                EP = NM.epaisseur(SORTIE, log, (MO['montagnes'] or {}).get('stations'))
                if EP: FICH += EP.pop('fichiers'); JOUR['epaisseur'] = EP
            except Exception as e: log('épaisseur : échec', repr(e)[:200]); traceback.print_exc()
            # carte des massifs français (page Montagne et ski) : épaisseur ICON-D2 / ICON-EU sur relief ombré, en Mercator
            try:
                FR = NM.carte_france(SORTIE, CACHE, log, (MO['montagnes'] or {}).get('stations'))
                if FR: FICH += FR.pop('fichiers'); JOUR['carte_fr'] = FR
            except Exception as e: log('carte France : échec', repr(e)[:200]); traceback.print_exc()
            # neige fraîche prévue, cumulée jusqu'à J+1 … J+7 (couche « Neige à venir » de la page Montagne et ski) : carte_fr.avenir ;
            # facultative : si elle échoue, la page garde l'ancienne couche (épaisseur au sol et chiffres des stations)
            try: ST3 = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'stations3d.json')))   # stations suivies (id, la, lo, h haut, b bas)
            except Exception: ST3 = None
            try:
                NM._LIMITE[0] = time.time() + float(os.environ.get('NEIGE_FRAICHE_MAX_S', 420))   # au plus 7 min de téléchargements (IFS jusqu'à J+7 compris), puis on publie avec ce qu'on a
                try: NF = NM.neige_fraiche(SORTIE, CACHE, log, [(s['la'], s['lo'], s['h']) for s in ST3] if ST3 else None)
                finally: NM._LIMITE[0] = None
                if NF:
                    # cumul de la carte au point de chaque station suivie, en haut des pistes, jour par jour (la page en prend le relais quand les prévisions des stations s'arrêtent)
                    P = NF.pop('_points', None)
                    if P and ST3: NF['stations'] = {s['id']: [p[i] for p in P] for i, s in enumerate(ST3)}
                    FICH += NF.pop('fichiers')
                    if JOUR['carte_fr'] is None: JOUR['carte_fr'] = dict(src=[], box=NF['box'], taille_vue=NF['taille_vue'])
                    JOUR['carte_fr']['avenir'] = NF
            except Exception as e: log('neige fraîche : échec', repr(e)[:200]); traceback.print_exc()
            # heures de soleil J+1 … J+7 sur le relief, mer de nuages par massif, heures en haut et en bas des stations suivies (couche « Soleil ») : carte_fr.soleil ;
            # facultative : si elle échoue, la page garde l'ancienne couche (icônes du ciel de demain)
            try:
                NM._LIMITE[0] = time.time() + float(os.environ.get('NEIGE_SOLEIL_MAX_S', 180))   # au plus 3 min de téléchargements (d'habitude 15 à 40 s), puis les jours complets seulement
                try: SO = NM.soleil_montagne(SORTIE, CACHE, log, ST3)
                finally: NM._LIMITE[0] = None
                if SO:
                    FICH += SO.pop('fichiers')
                    if JOUR['carte_fr'] is None: JOUR['carte_fr'] = dict(src=[], box=SO['box'], taille_vue=SO['taille_vue'])
                    JOUR['carte_fr']['soleil'] = SO
            except Exception as e: log('soleil : échec', repr(e)[:200]); traceback.print_exc()
    JOUR['sources'] = ('Neige : NOAA/NSIDC IMS (Interactive Multisensor Snow and Ice Mapping System, G02156), carte quotidienne de l’hémisphère Nord à 24 km, '
                       'établie par des analystes à partir de satellites et de stations. Courbes et « d’habitude » (moyenne 1991-2020) : Rutgers University Global Snow Lab, '
                       'surface enneigée hebdomadaire de l’hémisphère Nord depuis 1966 (Groenland compris). Régions et bord habituel de la carte : même jour des années 1998 à ' + str(an - 1) + ' (IMS). Terres : global-land-mask.'
                       + (' Hémisphère Sud : NOAA/NESDIS GMASI (Global Multisensor Automated Snow/Ice), carte quotidienne mondiale à 2 km d’après les satellites (visible, infrarouge et micro-ondes).' if JOUR['hemis'].get('S') else '')
                       + (' Hauteurs de neige mesurées : Météo-France (bulletins d’estimation du risque d’avalanche et stations, Licence Ouverte)' if JOUR.get('montagnes') and 'mf' in JOUR['montagnes']['sources'] else '')
                       + (' ; WSL Institut pour l’étude de la neige et des avalanches SLF (www.slf.ch, CC BY 4.0)' if JOUR.get('montagnes') and 'slf' in JOUR['montagnes']['sources'] else '')
                       + (' ; Environnement et Changement climatique Canada (contient des informations visées par la Licence du gouvernement ouvert – Canada)' if JOUR.get('montagnes') and 'eccc' in JOUR['montagnes']['sources'] else '')
                       + ('.' if JOUR.get('montagnes') and JOUR['montagnes']['sources'] else ''))
    for f in glob.glob(os.path.join(SORTIE, '*.webp')) + glob.glob(os.path.join(SORTIE, 'FR_*_v*.png')):   # images, et grilles de valeurs du survol
        if os.path.basename(f) not in FICH: os.remove(f)
    json.dump(JOUR, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), default=lambda x: x.item() if hasattr(x, 'item') else str(x))
    log(f'jour.json écrit ({os.path.getsize(os.path.join(SORTIE, "jour.json")) / 1e3:.0f} Ko)')

if __name__ == '__main__':
    try: main()
    except Exception as e:
        log('ÉCHEC', e); traceback.print_exc(); sys.exit(1)
