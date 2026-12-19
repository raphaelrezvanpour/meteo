"""Banquise : données du jour pour la page « Suivi de la banquise » d'Embellie (Arctique et Antarctique).

Source : NSIDC Sea Ice Index (G02135), mis à jour chaque jour :
  - étendue quotidienne de chaque pôle (CSV, depuis fin 1978) ;
  - étendues quotidiennes par région (classeurs « Regional Daily Data ») ;
  - concentration quotidienne en grille polaire stéréographique de 25 km (GeoTIFF) pour les cartes ;
  - bord médian 1981-2010 du mois (polyligne) pour le « bord habituel de la glace ».
Second avis : OSI SAF Sea Ice Index (EUMETSAT, OSI-420), étendue quotidienne de chaque pôle, comparée à la valeur brute du NSIDC du même jour.
Choix : la surface affichée est la moyenne glissante sur 5 jours (comme les graphiques du NSIDC), l'évolution « depuis hier »
est la différence de cette moyenne d'un jour à l'autre. « D'habitude » = moyenne des mêmes jours de 1981 à 2010.
Maximum et minimum de chaque année : sur la même moyenne 5 jours (comme les annonces du NSIDC), dans une fenêtre fixe
(Arctique : max février-avril, min août-octobre ; Antarctique : min mi-janvier-mars, max mi-août-octobre).
Aucun chiffre n'est inventé : si une source ne répond pas, le champ vaut None et l'état est noté dans JOUR['etat'].

Sortie : jour.json + cartes .webp dans le dossier BANQUISE_SORTIE (défaut sortie_banquise).
Usage : python outils/banquise.py [--synthetique]   (fausses données, pour tester sans réseau)
Variables : BANQUISE_SORTIE, BANQUISE_DATE (AAAA-MM-JJ, pour forcer le jour).
"""
import datetime as dt, glob, io, json, math, os, re, sys, time, traceback, zipfile
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('BANQUISE_SORTIE', 'sortie_banquise')
os.makedirs(SORTIE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

BASE = 'https://noaadata.apps.nsidc.org/NOAA/G02135'
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
MOISC = ['01_Jan', '02_Feb', '03_Mar', '04_Apr', '05_May', '06_Jun', '07_Jul', '08_Aug', '09_Sep', '10_Oct', '11_Nov', '12_Dec']
NB = ' '
FRANCE = 551695.0   # km², France métropolitaine
def fr(v, n=2): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def kmc(v):   # 51 000 km²
    v = int(round(abs(v) / 1000.0) * 1000); return f'{v:,}'.replace(',', NB) + NB + 'km²'
def jm(d): return f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'
def r2(v, n=2):
    try: return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
    except Exception: return None

# ====================================================================== accès aux données
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-banquise (github.com/raphaelrezvanpour/meteo)'
def get(url, timeout=180, essais=4):
    if not isinstance(timeout, tuple): timeout = (20, timeout)
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout)
            if r.status_code == 200: return r
            err = f'HTTP {r.status_code}'
            if r.status_code in (403, 404): break
        except Exception as e: err = repr(e)[:300]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url} : {err}')

_LIST = {}
def liste(url):
    """noms des fichiers et dossiers d'une page d'index HTTP"""
    if url not in _LIST:
        t = get(url.rstrip('/') + '/', 60).text
        _LIST[url] = sorted({h.rstrip('/').split('/')[-1] for h in re.findall(r'href="([^"?#]+)"', t) if not h.startswith('..') and not h.startswith('http')})
    return _LIST[url]

def cherche(url, motif):
    """dernier fichier d'un dossier dont le nom correspond au motif (la version la plus récente gagne : v4.0 > v3.0)"""
    c = [f for f in liste(url) if re.fullmatch(motif, f)]
    if not c: raise RuntimeError(f'rien qui corresponde à {motif} dans {url} ({", ".join(liste(url)[:30])})')
    return url.rstrip('/') + '/' + sorted(c, key=lambda f: [int(x) for x in re.findall(r'v(\d+)\.(\d+)', f)[-1]] if re.search(r'v\d+\.\d+', f) else [0, 0])[-1]

HEMI = {'N': 'north', 'S': 'south'}

# ---------------------------------------------------------------------- étendue quotidienne (CSV)
def etendue_csv(h):
    url = cherche(f'{BASE}/{HEMI[h]}/daily/data', rf'{h}_seaice_extent_daily_v[\d.]+\.csv')
    log('étendue', h, ':', url)
    lignes = get(url).text.splitlines()
    out = {}
    for l in lignes:
        p = [x.strip() for x in l.split(',')]
        if len(p) < 4 or not p[0].isdigit(): continue
        try:
            d = dt.date(int(p[0]), int(p[1]), int(p[2])); v = float(p[3])
            if v > 0: out[d] = v
        except Exception: pass
    log(f'  {len(out)} jours, du {min(out)} au {max(out)}')
    return out, url.split('/')[-1]

def jour365(d):
    """numéro du jour sur 365 (le 29 février est confondu avec le 28)"""
    n = d.timetuple().tm_yday
    if d.year % 4 == 0 and (d.year % 100 or d.year % 400 == 0) and d.month > 2: n -= 1
    return min(n, 365) - 1   # 0..364

def series(brut, lisse=True):
    """{année: tableau de 365 valeurs en millions de km² (moyenne 5 jours, NaN si inconnu)} ; trous de ≤ 12 jours bouchés
    lisse=False : valeurs déjà moyennées sur 5 jours par la source (classeurs des régions)"""
    if not brut: return {}, None
    d0, d1 = min(brut), max(brut)
    n = (d1 - d0).days + 1; v = np.full(n, np.nan)
    for d, x in brut.items(): v[(d - d0).days] = x
    ok = np.isfinite(v); idx = np.arange(n)
    # boucher les trous courts (un jour sur deux avant 1987)
    lab, nl = ndimage.label(~ok)
    w = np.interp(idx, idx[ok], v[ok])
    for i in range(1, nl + 1):
        m = lab == i
        if m.sum() > 12: w[m] = np.nan
    w[:np.argmax(ok)] = np.nan
    m5 = np.full(n, np.nan)
    if not lisse: m5 = w.copy()
    else:
        for i in range(4, n):
            s = w[i - 4:i + 1]
            if np.isfinite(s).all(): m5[i] = s.mean()
        m5[:4] = w[:4]
    S = {}
    for i in range(n):
        d = d0 + dt.timedelta(days=i)
        if d.month == 2 and d.day == 29: continue
        S.setdefault(d.year, np.full(365, np.nan))[jour365(d)] = m5[i]
    return S, d1

# ---------------------------------------------------------------------- régions (classeurs Excel)
REG = {
 'N': [  # identifiant, nom, mots-clés de la feuille, lon, lat (cœur), zoom
   ('barents', 'Mer de Barents', ['barents'], 42, 74.5, 2.4), ('hudson', 'Baie d’Hudson', ['hudson'], -84, 60, 2.6),
   ('bering', 'Mer de Béring', ['bering'], -178, 59, 2.6), ('okhotsk', 'Mer d’Okhotsk', ['okhotsk'], 149, 54, 2.6),
   ('groenland', 'Mer du Groenland', ['greenland'], -8, 75, 2.6), ('baffin', 'Baie de Baffin', ['baffin'], -62, 70, 2.6),
   ('kara', 'Mer de Kara', ['kara'], 70, 76, 2.6), ('laptev', 'Mer de Laptev', ['laptev'], 125, 76.5, 2.6),
   ('sibest', 'Mer de Sibérie orientale', ['east-sib', 'east sib', 'e. sib', 'east_sib', 'esib'], 162, 74, 2.6),
   ('tchouktches', 'Mer des Tchouktches', ['chukchi'], -168, 70, 2.6), ('beaufort', 'Mer de Beaufort', ['beaufort'], -142, 72.5, 2.6),
   ('archipel', 'Archipel canadien', ['canadian', 'archipelago'], -100, 75, 2.6), ('central', 'Arctique central', ['central'], 0, 86, 1.8),
   ('stlaurent', 'Golfe du Saint-Laurent', ['lawrence'], -62, 47.5, 3)],
 'S': [
   ('weddell', 'Mer de Weddell', ['weddell'], -40, -68, 2.2), ('ross', 'Mer de Ross', ['ross'], -178, -72, 2.2),
   ('bellingshausen', 'Mers de Bellingshausen et d’Amundsen', ['bell', 'amundsen'], -100, -69, 2.2),
   ('indien', 'Océan Indien austral', ['indian'], 70, -63, 2.2), ('pacifique', 'Pacifique ouest austral', ['pacific'], 135, -64, 2.2)]}
CHIPS = {'N': ['barents', 'hudson', 'bering', 'okhotsk', 'groenland'], 'S': ['weddell', 'ross', 'bellingshausen', 'indien', 'pacifique']}

def regions_xlsx(h):
    """{id: {année: 365 valeurs (millions de km², moyenne 5 jours)}} depuis le classeur des régions du NSIDC"""
    import openpyxl
    base = f'{BASE}/seaice_analysis'
    try: url = cherche(base, rf'{h}_Sea_Ice_Index_Regional_Daily_Data_G02135_v[\d.]+\.xlsx')
    except Exception as e:
        log('  régions : classeur introuvable :', str(e)[:300]); return {}
    log('régions', h, ':', url)
    wb = openpyxl.load_workbook(io.BytesIO(get(url, 300).content), read_only=True, data_only=True)
    log('  feuilles :', ' | '.join(wb.sheetnames))
    try:   # la notice du classeur (unités, moyenne glissante…) dans le journal
        doc = [s_ for s_ in wb.sheetnames if 'doc' in s_.lower()]
        if doc and h == 'N':
            for r_ in list(wb[doc[0]].iter_rows(values_only=True))[:40]:
                t_ = ' '.join(str(x) for x in r_ if x is not None).strip()
                if t_: log('  notice :', t_[:300])
    except Exception as e: log('  notice illisible :', e)
    out = {}
    for rid, nom, mots, *_ in REG[h]:
        fe = [s for s in wb.sheetnames if any(m in s.lower() for m in mots) and 'extent' in s.lower()]
        if rid == 'central': fe = [s for s in fe if 'central' in s.lower()]
        if not fe: log('  pas de feuille pour', rid); continue
        ws = wb[fe[0]]; rows = list(ws.iter_rows(values_only=True))
        # repérer la ligne d'en-tête (mois, jour, années…)
        hi = next((i for i, r in enumerate(rows[:10]) if r and sum(1 for x in r if isinstance(x, (int, float)) and 1978 <= x <= 2100 or (isinstance(x, str) and re.fullmatch(r'\d{4}', x.strip()))) >= 5), None)
        if hi is None: log('  en-tête introuvable', fe[0], rows[:3]); continue
        hd = rows[hi]; cols = {}
        for j, x in enumerate(hd):
            try:
                y = int(str(x).strip()[:4])
                if 1978 <= y <= 2100: cols[j] = y
            except Exception: pass
        brut = {}; mo = None
        MN = {m: i + 1 for i, m in enumerate(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'])}
        if rid == REG[h][0][0]: log('  aperçu', fe[0], ':', [list(x)[:6] for x in rows[hi:hi + 4]])
        for r in rows[hi + 1:]:
            if not r or len(r) < 2: continue
            m0 = r[0]
            if isinstance(m0, dt.datetime) or isinstance(m0, dt.date): mo = m0.month
            elif isinstance(m0, (int, float)) and 1 <= m0 <= 12: mo = int(m0)
            elif isinstance(m0, str) and m0.strip()[:3].lower() in MN: mo = MN[m0.strip()[:3].lower()]
            elif isinstance(m0, str) and m0.strip().isdigit() and 1 <= int(m0) <= 12: mo = int(m0)
            try: jo = int(r[1])
            except Exception: continue
            if mo is None or not 1 <= jo <= 31: continue
            for j, y in cols.items():
                x = r[j] if j < len(r) else None
                if isinstance(x, (int, float)) and np.isfinite(x) and x >= 0:
                    try: brut[dt.date(y, mo, jo)] = float(x)
                    except ValueError: pass
        if not brut: log('  feuille vide', fe[0]); continue
        unite = 1e6 if max(brut.values()) > 1e3 else 1.0   # km² ou millions de km²
        S, dmax = series({d: v / unite for d, v in brut.items()}, lisse=False)   # la notice du classeur : « 5-day trailing averages » (déjà moyenné)
        out[rid] = {'S': S, 'fin': dmax, 'feuille': fe[0]}
    log('  régions lues :', ', '.join(f'{k} (→{v["fin"]})' for k, v in out.items()))
    return out

# ---------------------------------------------------------------------- second avis : OSI SAF Sea Ice Index (EUMETSAT)
OSI_BASES = ['https://osisaf-hl.met.no/archive/osisaf/sea-ice-index', 'https://osisaf-hl.met.no/archive/ice/index']
OSI_HEMI = {'N': 'nh', 'S': 'sh'}
def _vers(f):
    m = re.search(r'v(\d+)p(\d+)', f); return (int(m[1]), int(m[2])) if m else (-1, -1)

_OSI = {}
def osisaf_url(h):
    """adresse du fichier texte d'étendue quotidienne de l'OSI SAF : version la plus récente, recherche dans ses sous-dossiers (3 niveaux au plus)"""
    if h in _OSI: return _OSI[h]
    err = []; vus = 0
    def bon(f): return re.search(r'sie|ice_extent', f, re.I) and not re.search(r'area', f, re.I) and re.search(r'daily', f, re.I) and OSI_HEMI[h] in f.lower() and re.search(r'\.(txt|csv)$', f, re.I)   # ex. ice_extent_nh_sii-v3p0_daily.txt
    for b in OSI_BASES:
        try: vs = [f for f in liste(b) if re.fullmatch(r'v\d+p\d+', f)]
        except Exception as e: err.append(f'{b} : {str(e)[:120]}'); continue
        log('  OSI SAF', b, ':', ', '.join(vs))
        for v in sorted(vs, key=_vers, reverse=True):
            file = [f'{b}/{v}']
            while file and vus < 40:
                d = file.pop(0); vus += 1
                try: fs = liste(d)
                except Exception as e: err.append(f'{d} : {str(e)[:80]}'); continue
                c = [f for f in fs if bon(f)]
                if c:
                    log('  OSI SAF fichiers', d, ':', ' | '.join(fs[:30]))
                    _OSI[h] = f'{d}/{sorted(c, key=len)[0]}'; return _OSI[h]
                log('  OSI SAF dossier', d, ':', ' | '.join(fs[:80]))
                sous = [f for f in fs if '.' not in f and f not in ('old-dirs', 'maps', 'en', 'sea-ice-index')]
                hem = [f for f in sous if f.lower() in (OSI_HEMI[h], 'arctic' if h == 'N' else 'antarctic')]
                if d.count('/') - b.count('/') < 4: file = [f'{d}/{f}' for f in hem] + file + ([f'{d}/{f}' for f in sous if f in ('timeseries', 'index', 'daily')] if not hem else [])
                err.append(f'{d} : (' + ' | '.join(fs[:12]) + ')')
    raise RuntimeError('fichier OSI SAF introuvable : ' + ' ; '.join(err)[:1200])

def osisaf(h):
    """{date: étendue en millions de km²} (valeur quotidienne, sans moyenne), nom du fichier"""
    url = osisaf_url(h); log('OSI SAF', h, ':', url)
    t = get(url, 90, 3).text; out = {}; vus = 0; src = {}
    for l in t.splitlines():
        if not l.strip() or l.lstrip()[0] in '#%!;':
            if vus < 6: log('  OSI SAF en-tête :', l[:200]); vus += 1
            continue
        p_ = l.replace(',', ' ').split()
        # format v3 : FracYear YYYY MM DD SIE_mean[km^2] SIE_source
        try:
            if len(p_) >= 5 and '.' in p_[0]: y_, m_, d_, x = int(p_[1]), int(p_[2]), int(p_[3]), float(p_[4])
            else: y_, m_, d_, x = int(p_[0]), int(p_[1]), int(p_[2]), float(p_[3])
            d = dt.date(y_, m_, d_)
        except Exception: continue
        if not np.isfinite(x) or x <= 0: continue
        v = x / 1e6 if x > 1e4 else x   # km² ou millions de km²
        if 0 < v < 40: out[d] = v; src[d] = p_[5] if len(p_) > 5 else ''
    if out: log('  OSI SAF dernière ligne :', [l for l in t.splitlines() if l.strip() and l.lstrip()[0] not in '#%!;'][-1][:200])
    if not out: raise RuntimeError(f'OSI SAF : aucune valeur lue dans {url} ({t[:300]!r})')
    log(f'  OSI SAF {h} : {len(out)} jours, du {min(out)} au {max(out)} ; derniers : ' + ', '.join(f'{d} {v:.3f}' for d, v in sorted(out.items())[-3:]))
    return out, url.split('/')[-1], src

# ---------------------------------------------------------------------- concentration (GeoTIFF) et bord médian
def tif_url(h, d):
    base = f'{BASE}/{HEMI[h]}/daily/geotiff/{d.year}/{MOISC[d.month - 1]}'
    return cherche(base, rf'{h}_{d:%Y%m%d}_concentration_v[\d.]+\.tif')

def lit_tif(b):
    import tifffile
    with tifffile.TiffFile(io.BytesIO(b)) as t:
        p = t.pages[0]; a = p.asarray()
        tags = {x.name: x.value for x in p.tags.values()}
    sc = tags.get('ModelPixelScaleTag'); tp = tags.get('ModelTiepointTag')
    if not sc or not tp: raise RuntimeError('GeoTIFF sans géoréférencement')
    x0, y0 = tp[3] - tp[0] * sc[0], tp[4] + tp[1] * sc[1]
    return a, (x0, y0, sc[0], sc[1])   # coin haut-gauche, taille de pixel

def concentration(h, d, essais=4):
    if SYNTH: return synth_conc(h, d)
    a, geo = lit_tif(get(tif_url(h, d), 120, essais).content)
    return a, geo

_BJ = {}
def bord_jour(h, d):
    """bord habituel DU JOUR (médiane 1981-2010 des cartes quotidiennes, même méthode que le bord mensuel du NSIDC ; calculé une fois par
    outils/bord_jour.py, rangé dans outils/banquise_bords/<pôle>.json.gz), même forme que bord_median : (lignes en mètres NSIDC, None), ou None"""
    if SYNTH: return None
    if h not in _BJ:
        try:
            import gzip
            with gzip.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'banquise_bords', f'{h}.json.gz'), 'rt') as f: _BJ[h] = json.load(f)['jours']
        except Exception as e: log('  bords quotidiens', h, ': absents', str(e)[:150]); _BJ[h] = None
    J = _BJ[h]; k = f'{d.month:02d}-{min(d.day, 28) if d.month == 2 and d.day == 29 else d.day:02d}'
    if not J or k not in J: return None
    return [np.array(l, float).reshape(-1, 2) * 100 for l in J[k] if len(l) >= 4], None

def bord_median(h, mois):
    """polylignes du bord médian 1981-2010 pour le mois (coordonnées projetées NSIDC), ou None"""
    if SYNTH: return None
    import shapefile
    base = f'{BASE}/{HEMI[h]}/monthly/shapefiles/shp_median'
    try: url = cherche(base, rf'median_extent_{h}_{mois:02d}_1981-2010_polyline_v[\d.]+\.zip')
    except Exception as e:
        log('  bord médian introuvable :', str(e)[:300]); return None
    z = zipfile.ZipFile(io.BytesIO(get(url).content))
    n = lambda e: next(f for f in z.namelist() if f.lower().endswith(e))
    sf = shapefile.Reader(shp=io.BytesIO(z.read(n('.shp'))), shx=io.BytesIO(z.read(n('.shx'))), dbf=io.BytesIO(z.read(n('.dbf'))))
    prj = z.read(n('.prj')).decode('utf-8', 'replace') if any(f.lower().endswith('.prj') for f in z.namelist()) else None
    lignes = []
    for s in sf.shapes():
        pts = np.array(s.points, float); parts = list(s.parts) + [len(pts)]
        for i in range(len(parts) - 1):
            if parts[i + 1] - parts[i] > 1: lignes.append(pts[parts[i]:parts[i + 1]])
    log(f'  bord médian {h} mois {mois} : {len(lignes)} lignes ({url.split("/")[-1]})')
    return lignes, prj

# ====================================================================== projections et rendu des cartes
from pyproj import CRS, Transformer
# projection d'affichage : la même que la maquette (Europe en bas pour l'Arctique)
AFF = {'N': '+proj=stere +lat_0=90 +lat_ts=70 +lon_0=0 +R=6371000', 'S': '+proj=stere +lat_0=-90 +lat_ts=-71 +lon_0=0 +R=6371000'}
DOM = {'N': 4000e3, 'S': 3900e3}
# grille NSIDC (EPSG 3411 / 3412, ellipsoïde Hughes 1980)
NSIDC = {'N': '+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +k=1 +x_0=0 +y_0=0 +a=6378273 +b=6356889.449 +units=m +no_defs',
         'S': '+proj=stere +lat_0=-90 +lat_ts=-70 +lon_0=0 +k=1 +x_0=0 +y_0=0 +a=6378273 +b=6356889.449 +units=m +no_defs'}
ETIQ = {
 'N': {'Pôle Nord': (0, 90, 'pole'), 'Groenland': (-42, 71.5, 'terre'), 'Canada': (-105, 63, 'terre'), 'Alaska': (-153, 65.5, 'terre'),
       'Sibérie': (110, 66.5, 'terre'), 'Europe': (18, 63, 'terre'), 'Svalbard': (22, 80.6, 'terre'), 'Islande': (-19, 64.9, 'terre')},
 'S': {'Pôle Sud': (0, -90, 'pole'), 'Antarctique': (60, -80, 'terre'), 'Amérique du Sud': (-68, -52, 'terre'), 'Afrique': (22, -33.5, 'terre'),
       'Australie': (134, -40, 'terre'), 'Nouvelle-Zélande': (172, -44, 'terre')}}

def tr(a, b): return Transformer.from_crs(CRS.from_proj4(a) if a.startswith('+') else CRS.from_user_input(a), CRS.from_proj4(b) if b.startswith('+') else CRS.from_user_input(b), always_xy=True)
LL = '+proj=longlat +datum=WGS84 +no_defs'
def pos(h, lo, la):
    x, y = tr(LL, AFF[h]).transform(lo, la); D = DOM[h]
    return round(50 + 50 * x / D, 2), round(50 - 50 * y / D, 2)

_GEOM = {}
def geometrie(h, n):
    """pour une image n×n : lon/lat de chaque pixel, terres, et coordonnées dans la projection NSIDC"""
    k = (h, n)
    if k in _GEOM: return _GEOM[k]
    D = DOM[h]; xs = (np.arange(n) + .5) / n * 2 * D - D
    X, Y = np.meshgrid(xs, -xs)
    lon, lat = tr(AFF[h], LL).transform(X, Y)
    from global_land_mask import globe
    terre = globe.is_land(np.clip(lat, -89.99, 89.99), ((lon + 180) % 360) - 180)
    nx, ny = tr(AFF[h], NSIDC[h]).transform(X, Y)
    g = dict(lon=lon, lat=lat, terre=terre, nx=nx, ny=ny, r=np.hypot(X, Y) / D)
    _GEOM[k] = g; return g

def conc_sur(h, n, a, geo):
    """concentration (0-100, NaN hors glace possible) et drapeau « terre NSIDC » aux pixels de l'image"""
    g = geometrie(h, n); x0, y0, sx, sy = geo
    col = (g['nx'] - x0) / sx - .5; lig = (y0 - g['ny']) / sy - .5
    a = a.astype(np.float64)
    vmax = 1000 if np.nanmax(np.where(a <= 1000, a, 0)) > 100 else 100
    ocean = a <= vmax; pole = a == (251 if vmax == 100 else 2510)
    c = np.where(ocean, a / vmax * 100, np.nan)   # trou du pôle (pas de mesure) : rempli par la glace qui l'entoure, comme les côtes
    # pôle et cases spéciales : valeurs voisines pour une interpolation propre
    terre_ns = ~ocean & ~pole
    idx = ndimage.distance_transform_edt(~np.isfinite(c), return_distances=False, return_indices=True)
    cf = c[tuple(idx)]
    ci = ndimage.map_coordinates(cf, [lig, col], order=1, mode='nearest')
    tn = ndimage.gaussian_filter(ndimage.map_coordinates(terre_ns.astype(float), [lig, col], order=1, mode='nearest'), max(.6, n / 900)) > .5
    hors = (col < -.5) | (lig < -.5) | (col > a.shape[1] - .5) | (lig > a.shape[0] - .5)
    ci[hors] = 0
    return ci, tn & ~hors

def rgb(hx): hx = hx.lstrip('#'); return np.array([int(hx[i:i + 2], 16) for i in (0, 2, 4)], float) / 255
GLACE = [(0, '#2F5F93'), (.25, '#4F86BC'), (.5, '#86B5DE'), (.75, '#CFE3F4'), (1, '#FFFFFF')]
def degrade(t):
    t = np.clip(t, 0, 1); xs = [p for p, _ in GLACE]; cs = np.array([rgb(c) for _, c in GLACE])
    return np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1)

def rendu(h, n, a, geo, med=None, lw=2.0, q=82):
    g = geometrie(h, n)
    c, tn = conc_sur(h, n, a, geo)
    terre = g['terre'] | (tn if h == 'S' else np.zeros_like(tn))   # plateformes de glace antarctiques : terre pour le NSIDC
    r = g['r']; t = np.clip(r / 1.02, 0, 1)[..., None]
    img = rgb('#163763') * (1 - t) + rgb('#0A1A35') * t
    ice = (c >= 15) & ~terre
    cc = degrade((c - 15) / 85)
    grain = ndimage.gaussian_filter(np.random.default_rng(5).standard_normal((n, n)), 1.2)
    cc = cc * (1 - .035 * grain[..., None])
    halo = ndimage.gaussian_filter(ice.astype(float), n / 260)
    img = img + (rgb('#2A5E99') - img) * (np.clip(halo * 1.4, 0, .55)[..., None] * (~ice)[..., None])
    img = np.where(ice[..., None], cc, img)
    m = ndimage.gaussian_filter(terre.astype(float), n / 300)
    sh = -ndimage.sobel(m, 1) + ndimage.sobel(m, 0)
    land = rgb('#323B4D') + np.clip(sh, -1, 1)[..., None] * .08
    inner = ndimage.gaussian_filter(terre.astype(float), n / 60)
    land = land + (rgb('#414B60') - rgb('#323B4D')) * np.clip((inner - .5) * 2, 0, 1)[..., None] * .6
    img = np.where(terre[..., None], land, img)
    # trait de côte discret
    cote = terre & ~ndimage.binary_erosion(terre)
    img = np.where(cote[..., None], img * .6 + rgb('#8C9AB5') * .4, img)
    img = img * (1 - .18 * np.clip((r - .45 * 2 ** .5) / .3, 0, 1))[..., None]
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGB')
    # graticule et bord médian, dessinés à 2× puis réduits (traits lissés)
    k = 2; big = im.resize((n * k, n * k), Image.BILINEAR); dr = ImageDraw.Draw(big, 'RGBA')
    D = DOM[h]; P = tr(LL, AFF[h]); sg = 1 if h == 'N' else -1
    px = lambda x, y: ((x + D) / (2 * D) * n * k, (D - y) / (2 * D) * n * k)
    for la in (50, 60, 70, 80):
        lo = np.linspace(-180, 180, 361); x, y = P.transform(lo, np.full_like(lo, sg * la))
        dr.line([px(a_, b_) for a_, b_ in zip(x, y)], fill=(255, 255, 255, 30), width=max(1, int(lw * .5 * k)))
    for lo in range(-180, 180, 30):
        la = np.linspace(sg * 40, sg * 89.5, 120); x, y = P.transform(np.full_like(la, lo), la)
        dr.line([px(a_, b_) for a_, b_ in zip(x, y)], fill=(255, 255, 255, 24), width=max(1, int(lw * .5 * k)))
    if med:
        lignes, prj = med
        T = tr(prj if prj else NSIDC[h], AFF[h])
        tt = terre_big = None
        for L in lignes:
            x, y = T.transform(L[:, 0], L[:, 1])
            pts = [px(a_, b_) for a_, b_ in zip(x, y)]
            # couper sur les terres
            seg = []
            for (u, v) in pts:
                i_, j_ = int(v / k), int(u / k)
                sur_terre = 0 <= i_ < n and 0 <= j_ < n and terre[i_, j_]
                if sur_terre or not (0 <= i_ < n and 0 <= j_ < n):
                    if len(seg) > 1: _trait(dr, seg, lw * k)
                    seg = []
                else: seg.append((u, v))
            if len(seg) > 1: _trait(dr, seg, lw * k)
    im = big.resize((n, n), Image.LANCZOS)
    return im, c, terre

# ====================================================================== carte dessinée par la page (WebGL), nette à tous les zooms et animée sans à-coups
# Au lieu d'images toutes faites, la page reçoit les données et dessine elle-même :
#  - {h}_glace.webp : la concentration de chaque jour (0-100 % → 0-250), dans la projection d'affichage, 640 × 640 px par jour (12,5 km par pixel,
#    plus fin que la grille de 25 km du NSIDC : rien n'est perdu), trois jours par image (canaux rouge, vert, bleu), en mosaïque, sans perte (WebP lossless) ;
#    la page mêle deux jours voisins pixel par pixel : la glace avance et recule en continu pendant l'animation, et le bord à 15 % est retracé net à chaque zoom ;
#  - {h}_terre.webp (2048 px) et {h}_terre_z.webp (4096 px, chargée seulement au zoom) : part de terre de chaque pixel (0-255, bord adouci), la page en tire
#    la côte d'un trait fin à tous les zooms ; {h}_relief.webp (1024 px) : léger modelé des terres (rouge : ombrage, vert : intérieur des terres) ;
#  - bord habituel du mois (médiane 1981-2010) en polylignes, coordonnées 0-1 de la carte, dessiné en vectoriel par la page.
GL_PX = 640

def masque_terre(h, n, a=None, geo=None):
    """part de terre (0-1, float32) de chaque pixel d'une carte n×n ; Antarctique : plateformes de glace comptées comme terre (comme le NSIDC)"""
    from global_land_mask import globe
    D = DOM[h]; xs = (np.arange(n) + .5) / n * 2 * D - D
    T1, T2 = tr(AFF[h], LL), tr(AFF[h], NSIDC[h])
    tns = None
    if h == 'S' and a is not None:
        a_ = a.astype(np.float64); vmax = 1000 if np.nanmax(np.where(a_ <= 1000, a_, 0)) > 100 else 100
        tns = ndimage.gaussian_filter((~(a_ <= vmax) & ~(a_ == (251 if vmax == 100 else 2510))).astype(np.float32), .7)
    out = np.zeros((n, n), np.float32)
    for i0 in range(0, n, 256):
        X, Y = np.meshgrid(xs, -xs[i0:i0 + 256])
        lon, lat = T1.transform(X, Y)
        t = globe.is_land(np.clip(lat, -89.99, 89.99), ((lon + 180) % 360) - 180).astype(np.float32)
        if tns is not None:
            x0, y0, sx, sy = geo; nx, ny = T2.transform(X, Y)
            t = np.maximum(t, (ndimage.map_coordinates(tns, [(y0 - ny) / sy - .5, (nx - x0) / sx - .5], order=1, mode='nearest') > .5).astype(np.float32))
        out[i0:i0 + 256] = t
    return out

def sauve_gl(h, o, jours, a, geo, med):
    """écrit les fichiers de la carte dessinée par la page ; o['gl'] et o['bord'] dans jour.json"""
    k_ = len(jours); nt = (k_ + 2) // 3; cols = min(5, nt); rows = (nt + cols - 1) // cols; n = GL_PX
    at = np.zeros((rows * n, cols * n, 3), np.uint8)
    for k, (_, c) in enumerate(jours):
        t = k // 3; i, j = t // cols, t % cols
        # par pas de 2 % (le fichier est deux fois plus léger ; le seuil de 15 % reste exact : ce qui est sous 15 % y reste, le reste aussi)
        c = np.clip(np.nan_to_num(c), 0, 100); q = np.round(c / 2) * 2; q[(c >= 15) & (q < 15)] = 16; q[(c < 15) & (q >= 15)] = 14
        at[i * n:(i + 1) * n, j * n:(j + 1) * n, k % 3] = np.round(q * 2.5).astype(np.uint8)
    pg = os.path.join(SORTIE, f'{h}_glace.webp'); Image.fromarray(at, 'RGB').save(pg, 'WEBP', lossless=True, quality=100, method=6)
    f = [f'{h}_glace.webp']
    m4 = masque_terre(h, 4096, a, geo)
    # en WebP sans perte (outils/assemble.py ne publie que jour.json et les .webp)
    for nm, mm in ((f'{h}_terre_z.webp', m4), (f'{h}_terre.webp', m4.reshape(2048, 2, 2048, 2).mean((1, 3)))):
        lis = ndimage.gaussian_filter(mm, .75 if mm.shape[0] == 4096 else .6)
        Image.fromarray(np.clip(np.round(lis * 255), 0, 255).astype(np.uint8), 'L').convert('RGB').save(os.path.join(SORTIE, nm), 'WEBP', lossless=True, quality=100, method=6); f.append(nm)
    m1 = m4.reshape(1024, 4, 1024, 4).mean((1, 3)); n1 = 1024
    mg = ndimage.gaussian_filter(m1, n1 / 300); sh = -ndimage.sobel(mg, 1) + ndimage.sobel(mg, 0); inner = ndimage.gaussian_filter(m1, n1 / 60)
    rel = np.stack([np.clip(sh, -1, 1) * .5 + .5, np.clip((inner - .5) * 2, 0, 1), np.zeros_like(m1)], -1)
    Image.fromarray(np.clip(np.round(rel * 255), 0, 255).astype(np.uint8), 'RGB').save(os.path.join(SORTIE, f'{h}_relief.webp'), 'WEBP', quality=85); f.append(f'{h}_relief.webp')
    o['gl'] = dict(glace=f[0], terre=f'{h}_terre.webp', terre_z=f'{h}_terre_z.webp', relief=f'{h}_relief.webp', px=n, cols=cols, rows=rows, jours=[d.isoformat() for d, _ in jours])
    # bord habituel : polylignes coupées sur les terres, coordonnées 0-1 (x vers la droite, y vers le bas), 4 décimales (moins de 1 km)
    def vers_page(med, nd=4):
        if not med: return None
        lignes, prj = med; T = tr(prj if prj else NSIDC[h], AFF[h]); D = DOM[h]; N4 = m4.shape[0]; out = []
        for L in lignes:
            x, y = T.transform(L[:, 0], L[:, 1]); u = (x + D) / (2 * D); v = (D - y) / (2 * D); seg = []
            for uu, vv in zip(u, v):
                i_, j_ = int(vv * N4), int(uu * N4)
                if not (0 <= i_ < N4 and 0 <= j_ < N4) or m4[i_, j_] > .5:
                    if len(seg) > 1: out.append(seg)
                    seg = []
                else: seg.append((round(float(uu), nd), round(float(vv), nd)))
            if len(seg) > 1: out.append(seg)
        return [[c for q in s_ for c in q] for s_ in out]
    o['bord'] = vers_page(med)
    # bord habituel de CHAQUE jour de l'animation (19/12, demande d'un lecteur relayée par Raph) : la page suit le jour affiché ; None si absent
    bj = [vers_page(bord_jour(h, d), 3) for d, _ in jours]   # 3 décimales (environ 8 km, la grille du NSIDC fait 25 km) : fichier plus léger
    o['bords'] = bj if any(bj) else None
    # sujet de la carte, pour le cadrage de départ de la page : cases d'une grille 32 × 32 où il y a eu de la glace (au moins 15 %) un des jours
    # de l'animation, ou par où passe le bord habituel ; la page cadre la carte pour que toutes ces cases tiennent dans la zone libre (hors titre, fiche, légende)
    G = 32; occ = np.zeros((n, n), bool)
    for _, c in jours: occ |= np.nan_to_num(c) >= 15
    occ &= ~(ndimage.zoom(m1, n / 1024, order=1) > .5)
    # une case compte si au moins 8 % de sa surface a eu de la glace (pas un lac ou un fond de golfe isolé), et seulement dans le disque visible de la carte (la page l'estompe au-delà)
    cel = occ.reshape(G, n // G, G, n // G).mean((1, 3)) > .08
    for b in o['bord'] or []:
        for q in range(0, len(b), 2): cel[min(G - 1, int(b[q + 1] * G)), min(G - 1, int(b[q] * G))] = True
    yy, xx = np.mgrid[0:G, 0:G]; cel &= np.hypot((xx + .5) / G - .5, (yy + .5) / G - .5) < .47
    o['sujet'] = dict(n=G, c=[int(i) for i in np.flatnonzero(cel)])
    return f

def _trait(dr, seg, w):
    dr.line(seg, fill=(10, 26, 53, 140), width=int(round(w * 2.4)), joint='curve')
    dr.line(seg, fill=(245, 184, 65, 255), width=max(1, int(round(w))), joint='curve')

def sauve(im, nom, q=82, taille=None):
    if taille: im = im.resize((taille, taille), Image.LANCZOS)
    p = os.path.join(SORTIE, nom); im.save(p, 'WEBP', quality=q, method=6)
    return os.path.getsize(p)

# ====================================================================== épaisseur de la glace (CS2SMOS, AWI : CryoSat-2 + Sentinel-3 + SMOS, moyenne de 7 jours)
# PROTOTYPE (agent-banquise-epaisseur) : source lue sur le FTP anonyme de l'AWI (ftp.awi.de/sea_ice/product/cryosat2_smos/v300). Ces mêmes données existent
# sous licence Copernicus Marine (usage commercial permis, compte gratuit) : produit SEAICE_ARC_PHY_L4_NRT_011_014. À basculer avant toute mise en ligne.
# Saison de mesure : Arctique du 15 octobre au 15 avril, Antarctique du 15 avril au 15 octobre (la fonte fausse la mesure en été).
# Carte : la dernière semaine mesurée, dans la projection d'affichage des cartes de la page (même cadre que {h}_hd.webp), en classes nettes.
# Courbe : épaisseur moyenne (m, pondérée par la concentration, cases d'au moins 15 % de glace) et volume (milliers de km³) à date de saison,
#   saison en cours chaque semaine, saisons passées une fois par mois (le 15) depuis 2010 ; gardé en cache entre deux calculs (BANQUISE_CACHE).
EP_RAC = {'N': '/sea_ice/product/cryosat2_smos/v300/nh', 'S': '/sea_ice/product/cryosat2_smos/v300/sh'}
EP_EASE = {'N': 'EPSG:6931', 'S': 'EPSG:6932'}
EP_DEB = {'N': (10, 15), 'S': (4, 15)}   # début de saison (mois, jour) ; fin 6 mois plus tard
EP_B = [0, .25, .5, 1, 1.5, 2, 2.5, 3, 4]
EP_C = ['#D8F1F6', '#A9DDEB', '#6FC0DD', '#3E9BCB', '#2F72B8', '#4B4FA6', '#6E3D9C', '#94308F', '#C02C78']
EP_CACHE = os.environ.get('BANQUISE_CACHE', 'cache_banquise')

class _Ftp:
    def __init__(s): s.f = None; s.ls = {}
    def co(s):
        import ftplib
        if s.f is None: s.f = ftplib.FTP('ftp.awi.de', timeout=90); s.f.login()
        return s.f
    def nlst(s, d):
        if d not in s.ls:
            try: s.ls[d] = sorted(x.rsplit('/', 1)[-1] for x in s.co().nlst(d))
            except Exception: s.ls[d] = []
        return s.ls[d]
    def lit(s, chemin):
        b = io.BytesIO(); s.co().retrbinary('RETR ' + chemin, b.write); return b.getvalue()
FTPA = _Ftp()

def ep_saison(h, d):
    """début de la saison de mesure qui contient (ou précède) le jour d"""
    m, j = EP_DEB[h]; s = dt.date(d.year, m, j)
    return s if d >= s else dt.date(d.year - 1, m, j)
def ep_lib(h, s): return f'{s.year}-{(s.year + 1) % 100:02d}' if h == 'N' else str(s.year)

def ep_fichier(h, fin):
    """chemin du fichier qui finit le jour fin (archive retraitée « r », sinon opérationnel « o » de LATEST)"""
    t = fin.strftime('%Y%m%d'); d = f'{EP_RAC[h]}/{fin:%Y}/{fin:%m}'
    for n in FTPA.nlst(d):
        if n.endswith('.nc') and f'_{t}_r_' in n: return f'{d}/{n}'
    d = f'{EP_RAC[h]}/LATEST'
    for n in FTPA.nlst(d):
        if n.endswith('.nc') and f'_{t}_' in n: return f'{d}/{n}'
    return None

def ep_lit(chemin):
    import netCDF4
    ds = netCDF4.Dataset('ep', memory=FTPA.lit(chemin))
    g = lambda k: np.ma.filled(ds.variables[k][:].astype(np.float64), np.nan)
    th, c = g('sea_ice_thickness')[0], g('sea_ice_concentration')[0]; xc, yc = g('xc'), g('yc'); ds.close()
    return th, c, xc, yc

def ep_stats(th, c):
    m = np.isfinite(th) & np.isfinite(c) & (c >= 15) & (th >= 0)
    if m.sum() < 500: return None
    w = c[m] / 100
    return dict(moy=float((th[m] * w).sum() / w.sum()), vol=float((th[m] * w).sum() * 156.25 / 1000 / 1000))   # m ; milliers de km³ (cases de 12,5 km)

def ep_carte(h, n, th, c, xc, yc):
    g = geometrie(h, n); D = DOM[h]; xs = (np.arange(n) + .5) / n * 2 * D - D
    X, Y = np.meshgrid(xs, -xs); ex, ey = tr(AFF[h], EP_EASE[h]).transform(X, Y)
    col = np.rint((ex - xc[0]) / (xc[1] - xc[0])).astype(int); lig = np.rint((ey - yc[0]) / (yc[1] - yc[0])).astype(int)
    dedans = (col >= 0) & (lig >= 0) & (col < th.shape[1]) & (lig < th.shape[0])
    col, lig = np.clip(col, 0, th.shape[1] - 1), np.clip(lig, 0, th.shape[0] - 1)
    t = np.where(dedans, th[lig, col], np.nan); cc = np.where(dedans, c[lig, col], np.nan)
    terre = g['terre']; r = g['r']; k = np.clip(r / 1.02, 0, 1)[..., None]
    img = rgb('#163763') * (1 - k) + rgb('#0A1A35') * k
    glace = np.isfinite(t) & np.isfinite(cc) & (cc >= 15) & ~terre
    cl = np.clip(np.searchsorted(EP_B, np.nan_to_num(t), side='right') - 1, 0, len(EP_C) - 1)
    pal = np.array([rgb(x) for x in EP_C])
    img = np.where(glace[..., None], pal[cl], img)
    m = ndimage.gaussian_filter(terre.astype(float), n / 300); sh = -ndimage.sobel(m, 1) + ndimage.sobel(m, 0)
    land = rgb('#323B4D') + np.clip(sh, -1, 1)[..., None] * .08
    img = np.where(terre[..., None], land, img)
    cote = terre & ~ndimage.binary_erosion(terre)
    img = np.where(cote[..., None], img * .6 + rgb('#8C9AB5') * .4, img)
    img = img * (1 - .18 * np.clip((r - .45 * 2 ** .5) / .3, 0, 1))[..., None]
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGB')

# valeurs pour la carte graphique de la page (classes nettes à tous les zooms) : même cadre que la carte, n × n cases (case la plus proche de la grille
# CS2SMOS de 12,5 km), sans perte ; code 0-250 → 0 à 5 m (pas de 2 cm) là où il y a de la glace (au moins 15 %), 255 ailleurs (mer libre, terre, hors mesure)
def ep_valeurs(h, n, th, c, xc, yc):
    D = DOM[h]; xs = (np.arange(n) + .5) / n * 2 * D - D
    X, Y = np.meshgrid(xs, -xs); ex, ey = tr(AFF[h], EP_EASE[h]).transform(X, Y)
    col = np.rint((ex - xc[0]) / (xc[1] - xc[0])).astype(int); lig = np.rint((ey - yc[0]) / (yc[1] - yc[0])).astype(int)
    dedans = (col >= 0) & (lig >= 0) & (col < th.shape[1]) & (lig < th.shape[0])
    col, lig = np.clip(col, 0, th.shape[1] - 1), np.clip(lig, 0, th.shape[0] - 1)
    t = np.where(dedans, th[lig, col], np.nan); cc = np.where(dedans, c[lig, col], np.nan)
    glace = np.isfinite(t) & np.isfinite(cc) & (cc >= 15)
    v = np.where(glace, np.clip(np.round(np.nan_to_num(t) / .02), 0, 250), 255).astype(np.uint8)
    return Image.fromarray(np.dstack([v] * 3), 'RGB')

def epaisseur(h, o, aujourdhui):
    t0 = time.time(); os.makedirs(EP_CACHE, exist_ok=True); fc = os.path.join(EP_CACHE, f'ep_{h}.json')
    try: C = json.load(open(fc))
    except Exception: C = {}
    # dernière semaine mesurée : le plus récent de LATEST
    L = [n for n in FTPA.nlst(f'{EP_RAC[h]}/LATEST') if n.endswith('.nc')]
    fins = sorted({dt.date(int(x[:4]), int(x[4:6]), int(x[6:8])) for n in L for x in re.findall(r'_\d{8}_(\d{8})_[or]_', n)})
    if not fins: raise RuntimeError('aucun fichier CS2SMOS')
    fin = fins[-1]; ch = ep_fichier(h, fin); th, c, xc, yc = ep_lit(ch); st = ep_stats(th, c)
    hors = (aujourdhui - fin).days > 14
    im = ep_carte(h, 1400, th, c, xc, yc); a1 = sauve(im, f'{h}_ep_hd.webp', 80); a2 = sauve(im, f'{h}_ep.webp', 84, 760)
    ev = None
    try: im_v = ep_valeurs(h, 800, th, c, xc, yc); im_v.save(os.path.join(SORTIE, f'{h}_ep_v.webp'), 'WEBP', lossless=True, quality=100, method=6); FICHIERS.append(f'{h}_ep_v.webp'); ev = dict(f=f'{h}_ep_v.webp', n=800, max=5)
    except Exception as e: log(f'  épaisseur {h} : valeurs : {str(e)[:200]}')
    FICHIERS.extend([f'{h}_ep_hd.webp', f'{h}_ep.webp']); log(f'  épaisseur {h} : semaine finie le {fin}, {a2 / 1e3:.0f} Ko / {a1 / 1e3:.0f} Ko')
    C[fin.isoformat()] = st
    # points de courbe : saison de la dernière mesure chaque semaine ; saisons passées depuis 2010 le 15 de chaque mois (et 7 jours après le début)
    s_cour = ep_saison(h, fin); voulu = []
    d = s_cour + dt.timedelta(days=6)
    while d <= fin: voulu.append(d); d += dt.timedelta(days=7)
    for an in range(2010, s_cour.year):
        s = dt.date(an, *EP_DEB[h]); e = s + dt.timedelta(days=182)
        voulu.append(s + dt.timedelta(days=6)); m_ = dt.date(s.year, s.month, 15) + dt.timedelta(days=31)
        while m_ <= e:
            voulu.append(dt.date(m_.year, m_.month, 15)); m_ = dt.date(m_.year + (m_.month == 12), m_.month % 12 + 1, 15)
        voulu.append(e)   # dernière semaine de la saison : la comparaison « à la même date » marche aussi hors saison (dernière mesure)
    lus = 0
    for d in sorted(set(voulu), reverse=True):
        k = d.isoformat()
        if k in C or time.time() - t0 > float(os.environ.get('BANQUISE_EP_MAX_S', 900)): continue
        try:
            p = ep_fichier(h, d)
            C[k] = ep_stats(*ep_lit(p)[:2]) if p else None; lus += 1
        except Exception as e: log(f'  épaisseur {h} {d} : {str(e)[:120]}')
    json.dump(C, open(fc, 'w'))
    log(f'  épaisseur {h} : {lus} fichiers lus pour la courbe, {len(C)} en cache ({time.time() - t0:.0f} s)')
    # courbes par saison : [jour de saison, épaisseur moyenne, volume]
    S = {}
    for k, v in C.items():
        if not v: continue
        d = dt.date.fromisoformat(k); s = ep_saison(h, d); j = (d - s).days
        if j > 185: continue
        S.setdefault(ep_lib(h, s), []).append([j, round(v['moy'], 3), round(v['vol'], 2)])
    for v in S.values(): v.sort()
    lib = ep_lib(h, s_cour); jf = (fin - s_cour).days
    def a_date(serie, j, i):
        if not serie or j < serie[0][0] - 10 or j > serie[-1][0] + 10: return None
        return float(np.interp(j, [p[0] for p in serie], [p[i] for p in serie]))
    ref_ans = [k for k in S if k != lib and k[:4].isdigit() and 2010 <= int(k[:4]) <= 2019]
    ref = lambda i: (lambda xs: float(np.mean(xs)) if len(xs) >= 5 else None)([x for x in (a_date(S[k], jf, i) for k in ref_ans) if x is not None])
    prec = ep_lib(h, dt.date(s_cour.year - 1, *EP_DEB[h]))
    rang = None
    vals = {k: a_date(v, jf, 1) for k, v in S.items()}; vals = {k: x for k, x in vals.items() if x is not None}
    if lib in vals and len(vals) >= 5: tri = sorted(vals, key=lambda k: vals[k]); rang = [tri.index(lib) + 1, len(tri)]   # rang seulement s'il y a assez de saisons comparables
    o['ep'] = dict(carte=f'{h}_ep.webp', carte_hd=f'{h}_ep_hd.webp', debut=(fin - dt.timedelta(days=6)).isoformat(), fin=fin.isoformat(), hors=hors,
                   moy=r2(st['moy']) if st else None, vol=r2(st['vol'], 1) if st else None, saison=lib, jour=jf,
                   ref_moy=r2(ref(1)), ref_vol=r2(ref(2), 1), prec=prec, prec_moy=r2(a_date(S.get(prec), jf, 1)), prec_vol=r2(a_date(S.get(prec), jf, 2), 1), rang=rang,
                   classes=EP_B, couleurs=EP_C, series=S, deb_mois=EP_DEB[h][0], gl=ev)

# ====================================================================== données synthétiques (tests sans réseau)
def synth_series(h):
    r = np.random.default_rng(1 if h == 'N' else 2)
    d0, d1 = dt.date(1978, 10, 26), dt.date.fromisoformat(os.environ.get('BANQUISE_DATE', '2026-12-11'))
    out = {}; d = d0
    while d <= d1:
        j = jour365(d); s = math.cos(2 * math.pi * (j - (64 if h == 'N' else 260)) / 365)
        base = (11.0 + 4.5 * s) if h == 'N' else (10.5 + 8.0 * s)
        tend = -(d.year - 1979) * (.05 if h == 'N' else .01)
        if h == 'S' and d.year >= 2016: tend -= 1.0
        if (d.year < 1987 and (d - d0).days % 2) or (dt.date(1987, 12, 3) <= d <= dt.date(1988, 1, 12)): d += dt.timedelta(days=1); continue
        out[d] = max(.5, base + tend + r.normal(0, .08)); d += dt.timedelta(days=1)
    return out, f'{h}_seaice_extent_daily_v4.0.csv'

def synth_regions(h):
    out = {}
    for i, (rid, nom, mots, lo, la, z) in enumerate(REG[h]):
        r = np.random.default_rng(10 + i); cap = r.uniform(.3, 1.2); brut = {}
        d = dt.date(1979, 1, 1); d1 = dt.date.fromisoformat(os.environ.get('BANQUISE_DATE', '2026-12-11'))
        while d <= d1:
            j = jour365(d); s = math.cos(2 * math.pi * (j - (64 if h == 'N' else 260)) / 365)
            v = cap * np.clip(.55 + .7 * s + r.normal(0, .03) - (d.year - 1979) * .004, 0, 1)
            brut[d] = v; d += dt.timedelta(days=1)
        S, fin = series(brut); out[rid] = {'S': S, 'fin': fin, 'feuille': nom}
    return out

def synth_conc(h, d):
    g = (448, 304) if h == 'N' else (332, 316)
    x0, y0 = (-3850000, 5850000) if h == 'N' else (-3950000, 4350000)
    ny, nx = g; xs = x0 + (np.arange(nx) + .5) * 25000; ys = y0 - (np.arange(ny) + .5) * 25000
    X, Y = np.meshgrid(xs, ys)
    lon, lat = tr(NSIDC[h], LL).transform(X, Y)
    from global_land_mask import globe
    terre = globe.is_land(np.clip(lat, -89.99, 89.99), lon)
    j = jour365(d); s = math.cos(2 * math.pi * (j - (64 if h == 'N' else 260)) / 365)
    edge = (70 - 8 * s + 4 * np.sin(np.radians(lon) * 3)) if h == 'N' else (-63 - 3 * s + 2 * np.sin(np.radians(lon) * 2))
    dist = (np.abs(lat) - np.abs(edge))
    c = np.clip(15 + dist * 30, 0, 100); c[dist < 0] = 0
    a = (c * 10).astype(np.uint16); a[terre] = 2540
    a[np.hypot(X, Y) < 100000] = 2510 if h == 'N' else a[np.hypot(X, Y) < 100000]
    return a, (x0, y0, 25000, 25000)

# ====================================================================== calculs
def calc_pole(h):
    brut, fichier = synth_series(h) if SYNTH else etendue_csv(h)
    S, dfin = series(brut)
    if os.environ.get('BANQUISE_DATE'): dfin = min(dfin, dt.date.fromisoformat(os.environ['BANQUISE_DATE']))
    j = jour365(dfin); an = dfin.year
    y = S[an][:j + 1]
    v = float(y[j]); vh = float(S[an][j - 1]) if j > 0 else float(S[an - 1][364])
    clim_ans = [S[a] for a in range(1981, 2011) if a in S]
    clim = np.nanmean(clim_ans, 0); med = np.nanmedian(clim_ans, 0)
    passees = {a: S[a] for a in S if 1979 <= a < an}
    tab = np.array([passees[a] for a in sorted(passees)])
    rec = np.nanmin(tab, 0); rec_an = sorted(passees)[int(np.nanargmin(tab[:, j]))]
    vals = {a: S[a][j] for a in S if 1979 <= a <= an and np.isfinite(S[a][j])}
    ordre = sorted(vals, key=lambda a: vals[a]); rang = ordre.index(an) + 1
    rec_jour = (rang == 1)
    # même jour l'an dernier
    v_an1 = float(S[an - 1][j]) if an - 1 in S else None
    # plus haut niveau jamais mesuré à cette date (années passées)
    hau_an = sorted(passees)[int(np.nanargmax(tab[:, j]))]
    return dict(h=h, date=dfin, j=j, an=an, S=S, v=v, d=(v - vh) * 1e6, a=v - float(clim[j]), clim=clim, med=med, rec=rec, rec_an=rec_an,
                rang=[rang, len(vals)], vals=vals, ordre=ordre, v_an1=v_an1, fichier=fichier, brut=brut,
                rec_j=(float(rec[j]), rec_an), haut_j=(float(tab[sorted(passees).index(hau_an), j]), hau_an))

# fenêtres (jours 0..364) où chercher le maximum et le minimum de chaque année
FEN = {'N': {'max': (31, 119), 'min': (212, 303)}, 'S': {'min': (14, 89), 'max': (226, 303)}}
def extremes(P):
    """maximum et minimum de chaque année (moyenne 5 jours), le dernier connu de chacun, son rang et les records"""
    S, dfin, an, jf = P['S'], P['date'], P['an'], P['j']; out = {}
    for k in ('max', 'min'):
        j0, j1 = FEN[P['h']][k]; ans = []
        for a in sorted(S):
            if a < 1979 or a > an: continue
            w = S[a][j0:j1 + 1]
            if a == an:
                if jf < j0: continue
                w = S[a][j0:min(j1, jf) + 1]
            if not len(w) or not np.isfinite(w).all(): continue
            i = int(np.argmax(w) if k == 'max' else np.argmin(w)); jj = j0 + i
            prov = a == an and jf <= j1   # fenêtre pas finie : extrême provisoire
            if prov and (jf - jj < 5 or (k == 'min' and P['v'] - w[i] < .05) or (k == 'max' and w[i] - P['v'] < .05)): continue   # trop récent pour être sûr
            d = dt.date(a, 1, 1) + dt.timedelta(days=jj + (1 if (a % 4 == 0 and (a % 100 or a % 400 == 0) and jj >= 59) else 0))
            ans.append(dict(an=a, v=round(float(w[i]), 3), date=d.isoformat(), prov=prov))
        if not ans: continue
        der = ans[-1]; tri = sorted(ans, key=lambda x: x['v'])
        moy = [x['v'] for x in ans if 1981 <= x['an'] <= 2010]
        out[k] = dict(dernier=dict(der, rang=[tri.index(der) + 1, len(tri)], normale=round(float(np.mean(moy)), 3) if moy else None),
                      bas=dict(an=tri[0]['an'], v=tri[0]['v'], date=tri[0]['date']), haut=dict(an=tri[-1]['an'], v=tri[-1]['v'], date=tri[-1]['date']),
                      ans=[[x['an'], x['v'], x['date'][5:]] for x in ans])
        log(f'  {k} {P["h"]} : dernier {der["date"]} {der["v"]:.3f}{" (provisoire)" if der["prov"] else ""}, rang {tri.index(der) + 1}/{len(tri)}, record bas {tri[0]["an"]} {tri[0]["v"]:.3f}')
    return out

def calc_regions(h, P):
    try: R = synth_regions(h) if SYNTH else regions_xlsx(h)
    except Exception as e:
        log('régions', h, ': échec', e); traceback.print_exc(); R = {}
    out = []
    for rid, nom, mots, lo, la, z in REG[h]:
        q = R.get(rid)
        x, y = pos(h, lo, la)
        o = dict(id=rid, nom=nom, x=x, y=y, k=z, v=None, a=None, d=None, etat=None, cap=None)
        if q:
            S = q['S']; an, j = P['an'], P['j']
            if an in S and np.isfinite(S[an][j]):
                v = float(S[an][j]); vh = float(S[an][j - 1]) if j > 0 and np.isfinite(S[an][j - 1]) else np.nan
                clim = np.nanmean([S[a] for a in range(1981, 2011) if a in S], 0)
                cap = float(np.nanmax([np.nanmax(S[a]) for a in S]))
                vals = {a_: float(S[a_][j]) for a_ in S if 1979 <= a_ <= an and np.isfinite(S[a_][j])}
                tri = sorted(vals, key=lambda a_: vals[a_]); past = [a_ for a_ in tri if a_ < an]
                # mer entièrement gelée (ou vide) : beaucoup d'années ont la même valeur, un rang n'aurait pas de sens
                plein = v >= .97 * cap
                egaux = sum(1 for a_ in vals if abs(vals[a_] - v) <= .01 * cap + 1e-4) if plein or v <= .01 * cap else 0
                o.update(v=v, vh=vh, a=v - float(clim[j]), n=float(clim[j]), d=(v - vh) * 1e6 if np.isfinite(vh) else None, cap=cap, S=S, clim=clim, plein=plein,
                         rang=[sum(1 for a_ in vals if vals[a_] < v - .005 * cap - 1e-4) + 1, len(tri)] if egaux < 5 else None,
                         rec_j=(vals[past[0]], past[0]) if past and egaux < 5 else None, haut_j=(vals[past[-1]], past[-1]) if past else None)
            else: log(f'  région {rid} : pas de valeur pour {P["date"]} (dernière : {q["fin"]})')
        out.append(o)
    return out

# ====================================================================== textes
def mkm(a_mkm2):
    """1,89 million de km² / 870 000 km²"""
    x = abs(a_mkm2)
    return f'{fr(x)} million{"s" if x >= 2 else ""} de km²' if x >= 1 else kmc(x * 1e6)

CHIF = {2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six', 7: 'sept', 8: 'huit', 9: 'neuf', 10: 'dix'}
def france(a_mkm2):
    x = abs(a_mkm2) * 1e6 / FRANCE
    if x < .3: return 'un quart de la France'
    if x < .45: return 'un tiers de la France'
    if x < .65: return 'la moitié de la France'
    if x < .9: return 'presque la France'
    if x < 1.25: return 'environ la France'
    n = math.floor(x); f = x - n
    if f >= .7: return f'presque {CHIF.get(n + 1, n + 1)} fois la France'
    if f <= .3: return f'environ {CHIF.get(n, n)} fois la France'
    return f'plus de {CHIF.get(n, n)} fois la France'

def saison_gel(h, date):
    """True si la glace grandit normalement à cette date"""
    m = date.month
    return (m >= 9 or m <= 2) if h == 'N' else (3 <= m <= 8)

def nom_pole(h): return 'l’Arctique' if h == 'N' else 'l’Antarctique'
def Nom(h): return 'L’Arctique' if h == 'N' else 'L’Antarctique'

def phrase(P):
    h, d, a = P['h'], P['d'], P['a']; gel = saison_gel(h, P['date'])
    if d > 0: p = 'La glace regagne du terrain chaque jour' + (', comme chaque hiver' if gel else ', alors qu’elle devrait plutôt fondre à cette saison')
    elif d < 0: p = 'La glace fond' + (', comme chaque été' if not gel else ', alors qu’elle devrait grandir à cette saison')
    else: p = 'La glace ne bouge presque plus'
    if a <= -.9: p += f', mais <em>elle part de très bas</em> : il manque {mkm(a)} par rapport à la moyenne 1981-2010.'
    elif a <= -.35: p += f', un peu en dessous de la moyenne 1981-2010 : il manque {mkm(a)}.'
    elif a < .35: p += ', à peu près comme la moyenne 1981-2010.'
    else: p += f', et <em>elle est plus étendue que la moyenne 1981-2010</em> : {mkm(a)} de plus.'
    if P['rang'][0] == 1: p += ' Jamais il n’y en a eu aussi peu à cette date.'
    return p

def evenements(P, R):
    """liste d'événements (score, objet) du plus marquant au moins marquant"""
    h, date, an, j = P['h'], P['date'], P['an'], P['j']; gel = saison_gel(h, date); ev = []
    def compare_an_dernier(r, seuil, monte):
        """date à laquelle la région avait franchi le même seuil l'an dernier → « N jours plus tôt/tard que l'an dernier »"""
        try:
            s = r['S'][an - 1]
            for k in range(365):
                if (s[k] >= seuil) if monte else (s[k] <= seuil):
                    if abs(k - j) > 120: continue
                    dd = k - j
                    if dd == 0: return 'Le même jour que l’an dernier'
                    return f'{abs(dd)} jour{"s" if abs(dd) > 1 else ""} plus {"tôt" if dd > 0 else "tard"} que l’an dernier'
        except Exception: pass
        return None
    # record du jour pour le pôle
    if P['rang'][0] == 1:
        ev.append((100, dict(t=f'{Nom(h)} : record de faiblesse pour un {jm(date)}', x=f'{fr(P["v"])} millions de km², le précédent datait de {P["ordre"][1]}',
                             note=f'Record : jamais si peu de glace un {jm(date)}', une=f'Jamais {nom_pole(h)} n’a eu aussi peu de glace un {jm(date)}', passe=f'jamais {nom_pole(h)} n’avait eu aussi peu de glace à cette date', c='#D9472B', reg=None)))
    elif P['rang'][0] <= 3:
        ev.append((30, dict(t=f'{Nom(h)} : {P["rang"][0]}ᵉ plus petite banquise pour un {jm(date)}', x=f'sur {P["rang"][1]} ans de mesures', note=None,
                            une=f'{Nom(h)} : {P["rang"][0]}ᵉ plus petite banquise pour un {jm(date)}', passe=f'la banquise de {nom_pole(h)} était la {P["rang"][0]}ᵉ plus petite pour cette date', c='#D9472B', reg=None)))
    elif P['rang'][0] >= P['rang'][1] - 2:
        ev.append((30, dict(t=f'{Nom(h)} : l’une des plus grandes banquises pour un {jm(date)}', x=f'{P["rang"][1] - P["rang"][0] + 1}ᵉ plus grande sur {P["rang"][1]} ans', note=None,
                            une=f'{Nom(h)} : banquise plus étendue que d’habitude', passe=f'la banquise de {nom_pole(h)} était plus étendue que d’habitude', c='#2563C9', reg=None)))
    for r in R:
        if r['v'] is None or not r['cap']: continue
        cap, v, vh, n = r['cap'], r['v'], r.get('vh'), r.get('n') or 0
        f, fh = v / cap, (vh / cap if vh is not None and np.isfinite(vh) else None)
        if fh is not None:
            if f >= .95 and fh < .95 and gel:
                ev.append((80, dict(t=f'{r["nom"]} : entièrement gelée', x=compare_an_dernier(r, .95 * cap, True) or 'La glace couvre toute la mer',
                                    note=f'Nouveau aujourd’hui : {r["nom"][0].lower() + r["nom"][1:]} est entièrement gelée', une=f'{r["nom"][0].lower() + r["nom"][1:]} est entièrement gelée', passe=f'{r["nom"][0].lower() + r["nom"][1:]} était entièrement gelée',
                                    c='#3BB273', reg=r, etat='gelée')))
            elif f >= .03 and fh < .03 and gel and cap > .05:
                ev.append((60, dict(t=f'{r["nom"]} : la glace apparaît', x='Les premières plaques de la saison', note=f'Nouveau aujourd’hui : la glace apparaît en {r["nom"][0].lower() + r["nom"][1:]}',
                                    une=f'la glace apparaît en {r["nom"][0].lower() + r["nom"][1:]}', passe=f'la glace est apparue en {r["nom"][0].lower() + r["nom"][1:]}', c='#F08A3C', reg=r, etat='commence à geler')))
            elif f <= .02 and fh > .02 and not gel and cap > .05:
                ev.append((70, dict(t=f'{r["nom"]} : libre de glace', x=compare_an_dernier(r, .02 * cap, False) or 'La dernière glace a fondu', note=f'Nouveau aujourd’hui : {r["nom"][0].lower() + r["nom"][1:]} est libre de glace',
                                    une=f'{r["nom"][0].lower() + r["nom"][1:]} est libre de glace', passe=f'{r["nom"][0].lower() + r["nom"][1:]} était libre de glace', c='#2563C9', reg=r, etat='libre de glace')))
        if n > .05 * cap and r['a'] is not None:
            q = r['a'] / n
            if q <= -.3:
                km = int(round(abs(r['a']) * 1e6 / 1000) * 1000)
                ev.append((40 + min(20, abs(q) * 20), dict(t=f'{r["nom"]} : toujours très en retard', x=f'{kmc(r["a"] * 1e6)} de glace de moins que d’habitude', note=f'{r["nom"]} : il manque {kmc(r["a"] * 1e6)} de glace',
                                                          une=None, c='#D9472B', reg=r, etat='en retard')))
            elif q >= .3:
                ev.append((35 + min(15, q * 15), dict(t=f'{r["nom"]} : en avance', x=f'{kmc(r["a"] * 1e6)} de glace de plus que d’habitude', note=f'{r["nom"]} : {kmc(r["a"] * 1e6)} de glace en plus', une=None, c='#2563C9', reg=r, etat='en avance')))
    if abs(P['d']) >= 100000:
        ev.append((25, dict(t=f'{Nom(h)} : {"+" if P["d"] > 0 else "−"}{kmc(P["d"])} en un jour', x='Une variation forte pour une seule journée', note=None,
                            une=f'{Nom(h)} {"gagne" if P["d"] > 0 else "perd"} {kmc(P["d"])} de glace en un jour', passe=f'{nom_pole(h)} a {"gagné" if P["d"] > 0 else "perdu"} {kmc(P["d"])} de glace en un jour', c='#2563C9' if P['d'] > 0 else '#D9472B', reg=None)))
    ev.sort(key=lambda e: -e[0])
    return [e[1] for e in ev]

def une_defaut(P):
    return f'{nom_pole(P["h"])} {"gagne" if P["d"] > 0 else "perd"} {kmc(P["d"])} de glace' if abs(P['d']) >= 1000 else f'{nom_pole(P["h"])} ne bouge presque pas'
def une_defaut_passe(P):
    return f'{nom_pole(P["h"])} a {"gagné" if P["d"] > 0 else "perdu"} {kmc(P["d"])} de glace en un jour' if abs(P['d']) >= 1000 else f'la banquise de {nom_pole(P["h"])} ne bougeait presque pas'

# ====================================================================== principal
JOUR = {'date': None, 'maj': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'poles': {}, 'sources': None, 'total': None,
        'etat': {'nsidc': {}, 'regions': {}, 'carte': {}, 'osisaf': {}}}
ETAT = JOUR['etat']
FICHIERS = []; PP = {}
for h in 'NS':
    try:
        P = calc_pole(h)
        log(f'{h} : {P["date"]} v={P["v"]:.3f} d={P["d"]:.0f} a={P["a"]:+.3f} rang={P["rang"]} record {P["rec_an"]}')
        ETAT['nsidc'][h] = 'ok'
    except Exception as e:
        log('pôle', h, ': échec', e); traceback.print_exc(); JOUR['poles'][h] = None; ETAT['nsidc'][h] = str(e)[:200]; continue
    PP[h] = P
    JOUR['date'] = max(JOUR['date'] or '', P['date'].isoformat())
    R = calc_regions(h, P)
    ETAT['regions'][h] = 'ok' if any(r['v'] is not None for r in R) else 'indisponible'
    o = dict(nom=Nom(h), v=r2(P['v'], 3), d=int(round(P['d'], -2)), a=r2(P['a']), rang=P['rang'],
             normale=r2(P['clim'][P['j']], 3), mediane=r2(P['med'][P['j']], 3), pct=r2(P['a'] / P['clim'][P['j']] * 100, 1),
             record=dict(v=r2(P['rec_j'][0], 3), an=P['rec_j'][1]), haut=dict(v=r2(P['haut_j'][0], 3), an=P['haut_j'][1]),
             an1=r2(P['v_an1'], 3) if P['v_an1'] is not None and np.isfinite(P['v_an1']) else None, extremes=None, osisaf=None, mers=[],
             phrase=None, une=None, une_passe=None, carte=None, carte_hd=None, carte_zoom=None, carte_nu=None, carte_date=None, anim=[], gl=None, bord=None, sujet=None, etiq=[], points=[], note=None, neuf=[], regions=[], courbe=None, date=P['date'].isoformat())
    # --- maximum et minimum de chaque année
    try: o['extremes'] = extremes(P)
    except Exception as e: log('extrêmes', h, ': échec', e); traceback.print_exc()
    # --- toutes les mers (région du NSIDC) : valeur, moyenne, écart, rang pour la date, courbe de l'année
    try:
        for r in R:
            if r['v'] is None: continue
            S_, an_, j_ = r['S'], P['an'], P['j']; n_ = r['n']; cap = r['cap'] or 0
            sens = n_ >= max(.01, .03 * cap)   # rang et % seulement si la mer a normalement de la glace à cette date
            o['mers'].append(dict(id=r['id'], nom=r['nom'], x=r['x'], y=r['y'], v=r2(r['v'], 3), n=r2(n_, 3), a=r2(r['a'], 3),
                                  pct=r2(r['a'] / n_ * 100, 0) if sens else None, d=int(round(r['d'], -2)) if r['d'] is not None else None,
                                  rang=r['rang'] if sens else None, rec=dict(v=r2(r['rec_j'][0], 3), an=r['rec_j'][1]) if sens and r.get('rec_j') else None, plein=bool(r.get('plein')),
                                  courbe=dict(pas=2, y=[r2(x, 3) for x in S_[an_][:j_ + 1:2]], clim=[r2(x, 3) for x in r['clim'][::2]],
                                              an1=[r2(x, 3) for x in S_[an_ - 1][::2]] if an_ - 1 in S_ else None)))
    except Exception as e: log('mers', h, ': échec', e); traceback.print_exc()
    # --- textes
    try:
        o['phrase'] = phrase(P)
        ev = evenements(P, R)
        o['neuf'] = [dict(t=e['t'], x=e['x'], c=e['c']) for e in ev[:3]] or [dict(t=f'{Nom(h)} : {"+" if P["d"] >= 0 else "−"}{kmc(P["d"])} depuis hier', x=f'{fr(P["v"])} millions de km² de glace', c='#2563C9')]
        eu = next((e for e in ev if e.get('une')), None)
        un = eu['une'] if eu else une_defaut(P)
        o['une'] = un[0].upper() + un[1:]
        # une_passe : la même nouvelle au passé, sans la date, pour l'accueil et les pages de ville (« Hier, … », « Le 12 décembre, … ») : la donnée a 1 à 2 jours de retard
        o['une_passe'] = (eu.get('passe') if eu else None) or une_defaut_passe(P)
        nt = next((e for e in ev if e.get('note')), None)
        if nt and nt.get('reg'): o['note'] = dict(txt=nt['note'], x=nt['reg']['x'], y=nt['reg']['y'])
        elif nt:
            rg = min((r for r in R if r['a'] is not None and r.get('n')), key=lambda r: r['a'] / r['n'], default=None)
            o['note'] = dict(txt=nt['note'], x=rg['x'] if rg else 50, y=rg['y'] if rg else 50)
        pts = []
        for e in ev:
            if e.get('reg') and e.get('etat') and e['reg']['id'] not in [p_['id'] for p_ in pts]:
                pts.append(dict(id=e['reg']['id'], nom=e['reg']['nom'], x=e['reg']['x'], y=e['reg']['y'], txt=e['etat'], c=e['c']))
        o['points'] = [{k: v for k, v in p_.items() if k != 'id'} for p_ in pts[:3]]
        etat_reg = {p_['id']: p_ for p_ in pts}
        for r in R:
            if r['id'] not in CHIPS[h] and r['id'] not in etat_reg: continue
            if r['v'] is None: continue
            o['regions'].append(dict(id=r['id'], nom=r['nom'], v=r2(r['v'], 3), a=r2(r['a'], 3), d=int(round(r['d'], -2)) if r['d'] is not None else None,
                                     c=etat_reg[r['id']]['c'] if r['id'] in etat_reg else '#9AA3B5', etat=etat_reg[r['id']]['txt'] if r['id'] in etat_reg else None,
                                     zoom=dict(x=r['x'], y=r['y'], k=r['k'])))
        o['regions'].sort(key=lambda r: (r['id'] not in CHIPS[h], CHIPS[h].index(r['id']) if r['id'] in CHIPS[h] else 99))
    except Exception as e: log('textes', h, ': échec', e); traceback.print_exc()
    # --- courbes
    try:
        S, an, j = P['S'], P['an'], P['j']
        L = lambda arr, n=2: [r2(x, n) for x in arr]
        o['courbe'] = dict(pas=2, clim=L(P['clim']), med=L(P['med']), rec=L(P['rec']), rec_an=P['rec_an'], y=L(S[an][:j + 1]),
                           ans={str(a): L(S[a][::2]) for a in sorted(S) if 1979 <= a < an})
    except Exception as e: log('courbes', h, ': échec', e); traceback.print_exc()
    # --- étiquettes
    o['etiq'] = [dict(nom=k, x=pos(h, lo, la)[0], y=pos(h, lo, la)[1], type=ty) for k, (lo, la, ty) in ETIQ[h].items()]
    # --- cartes
    try:
        med = None
        try: med = bord_median(h, P['date'].month)
        except Exception as e: log('bord médian', h, ': échec', e)
        dc = P['date']; a = None
        for k_ in range(4):
            try: a, geo = concentration(h, dc); break
            except Exception as e:
                log(f'  carte {h} du {dc} : {str(e)[:200]}'); dc -= dt.timedelta(days=1)
        if a is None: raise RuntimeError('aucune image de concentration récente')
        if dc.month != P['date'].month:
            try: med = bord_median(h, dc.month)
            except Exception as e: log('bord médian', h, ': échec', e)
        mj = bord_jour(h, dc); o['bord_jour'] = None
        if mj: med = mj; o['bord_jour'] = dc.isoformat()   # bord habituel du jour de la carte (sinon : celui du mois, publié par le NSIDC)
        o['carte_date'] = dc.isoformat(); o['bord_mois'] = dc.month if med else None
        im, c, terre = rendu(h, 1400, a, geo, med, lw=3.2)
        t1 = sauve(im, f'{h}_hd.webp', 80); t2 = sauve(im, f'{h}.webp', 84, 760)
        o['carte'], o['carte_hd'] = f'{h}.webp', f'{h}_hd.webp'; FICHIERS += [o['carte'], o['carte_hd']]
        log(f'  cartes {h} : {t2 / 1e3:.0f} Ko et {t1 / 1e3:.0f} Ko')
        # carte pour le zoom (2800 px) : la page ne la charge que quand on agrandit la carte ; la glace reste la grille de 25 km du NSIDC,
        # mais les côtes, le bord habituel et les parallèles restent nets au lieu de devenir flous ; en cas d'échec, la page garde la carte de 1400 px
        try:
            imz, _, _ = rendu(h, 2800, a, geo, med, lw=6.4)
            t3 = sauve(imz, f'{h}_zoom.webp', 76); o['carte_zoom'] = f'{h}_zoom.webp'; FICHIERS.append(o['carte_zoom'])
            log(f'  carte pour le zoom {h} : {t3 / 1e3:.0f} Ko')
        except Exception as e: log('  carte pour le zoom', h, ': échec', str(e)[:200])
        # carte « glace seule » (1400 px, sans le trait jaune du bord habituel) : la page ne la charge que quand on masque les repères ;
        # en cas d'échec, la page garde la carte avec le trait
        if med:
            try:
                imn, _, _ = rendu(h, 1400, a, geo, None, lw=3.2)
                t4 = sauve(imn, f'{h}_nu.webp', 80); o['carte_nu'] = f'{h}_nu.webp'; FICHIERS.append(o['carte_nu'])
                log(f'  carte sans repères {h} : {t4 / 1e3:.0f} Ko')
            except Exception as e: log('  carte sans repères', h, ': échec', str(e)[:200])
        # animation des 30 derniers jours (petites images)
        tot = 0; jours = []
        for k in range(29, -1, -1):
            d = dc - dt.timedelta(days=k)
            nom = f'{h}_{d:%Y%m%d}.webp'
            try:
                if k == 0: im_, a_, g_ = im, a, geo
                else:
                    a_, g_ = concentration(h, d, essais=2); im_, _, _ = rendu(h, 680, a_, g_, bord_jour(h, d) or med, lw=1.6)
                tot += sauve(im_, nom, 58, 340); o['anim'].append(nom); FICHIERS.append(nom)
                try: jours.append((d, conc_sur(h, GL_PX, a_, g_)[0]))
                except Exception as e: log('  concentration pour la page', d, ':', str(e)[:200])
            except Exception as e: log('  animation', d, ':', str(e)[:200])
        log(f'  animation {h} : {len(o["anim"])} images, {tot / 1e3:.0f} Ko')
        # carte dessinée par la page (WebGL) : en cas d'échec, la page garde les images ci-dessus
        try:
            t0 = time.time(); fg = sauve_gl(h, o, jours, a, geo, med); FICHIERS += fg
            log(f'  carte WebGL {h} : {len(jours)} jours, ' + ', '.join(f'{x} {os.path.getsize(os.path.join(SORTIE, x)) / 1e3:.0f} Ko' for x in fg) + f', bord {sum(len(b) // 2 for b in o["bord"] or [])} points ({time.time() - t0:.0f} s)')
        except Exception as e: log('  carte WebGL', h, ': échec', str(e)[:300]); traceback.print_exc(); o['gl'] = None
        ETAT['carte'][h] = 'ok'
    except Exception as e: log('cartes', h, ': échec', e); traceback.print_exc(); ETAT['carte'][h] = str(e)[:200]
    # --- second avis : OSI SAF, même jour, valeurs brutes (sans moyenne) des deux sources
    try:
        if SYNTH: raise RuntimeError('pas de second avis en mode synthétique')
        Oz, fo, so = osisaf(h)
        com = [d for d in sorted(Oz) if d in P['brut'] and d <= P['date']]
        if not com: raise RuntimeError('aucun jour commun avec le NSIDC')
        dj = com[-1]
        o['osisaf'] = dict(date=dj.isoformat(), v=r2(Oz[dj], 3), nsidc=r2(P['brut'][dj], 3), fichier=fo, dernier=max(Oz).isoformat(), rapide=so.get(dj, '').upper().endswith('FT'))   # OSI438AFT : produit « fast track », remplacé à J+16
        ETAT['osisaf'][h] = 'ok'
        log(f'  OSI SAF {h} : {dj} {Oz[dj]:.3f} contre NSIDC {P["brut"][dj]:.3f}')
    except Exception as e: log('OSI SAF', h, ': échec', str(e)[:600]); ETAT['osisaf'][h] = str(e)[:200]
    JOUR['poles'][h] = o

# --- les deux pôles ensemble (glace de mer de toute la planète) : seulement si les deux séries vont jusqu'au même jour
try:
    if 'N' in PP and 'S' in PP and PP['N']['date'] == PP['S']['date']:
        N_, S_ = PP['N'], PP['S']; j, an = N_['j'], N_['an']
        tot = {a: N_['S'][a][j] + S_['S'][a][j] for a in N_['S'] if a in S_['S'] and 1979 <= a <= an and np.isfinite(N_['S'][a][j]) and np.isfinite(S_['S'][a][j])}
        tri = sorted(tot, key=lambda a: tot[a]); clim = float(N_['clim'][j] + S_['clim'][j]); past = [a for a in tri if a < an]
        JOUR['total'] = dict(v=r2(tot[an], 3), normale=r2(clim, 3), a=r2(tot[an] - clim, 3), pct=r2((tot[an] - clim) / clim * 100, 1), rang=[tri.index(an) + 1, len(tri)],
                             record=dict(v=r2(tot[past[0]], 3), an=past[0]) if past else None)
        log(f'total : {tot[an]:.3f} (moyenne {clim:.3f}), rang {tri.index(an) + 1}/{len(tri)}')
except Exception as e: log('total : échec', e); traceback.print_exc()

# --- épaisseur (prototype, source CS2SMOS de l'AWI)
for h in 'NS':
    o_ = JOUR['poles'].get(h)
    if not o_ or SYNTH: continue
    try: epaisseur(h, o_, dt.date.today())
    except Exception as e: log('épaisseur', h, ': échec', str(e)[:300]); traceback.print_exc(); o_['ep'] = None
JOUR['ep_sources'] = ('Épaisseur : CS2SMOS v3.0 (CryoSat-2, Sentinel-3A/B et SMOS, moyenne de 7 jours, grille de 12,5 km), Alfred-Wegener-Institut (AWI), '
                      'Ricker et al. (2017), The Cryosphere 11, 1607-1623, doi:10.5194/tc-11-1607-2017 ; données de l’ESA. Calculs Embellie : épaisseur moyenne pondérée et volume.')
JOUR['sources'] = ('Glace de mer : Fetterer, F., Knowles, K., Meier, W. N., Savoie, M., Windnagel, A. K. et Stafford, T. (2025), Sea Ice Index, version 4 (G02135), '
                   'National Snow and Ice Data Center (NSIDC), Boulder (Colorado), doi:10.7265/a98x-0f50 ; étendue quotidienne, régions, concentration et bord médian 1981-2010. '
                   'Second avis : EUMETSAT OSI SAF, Sea-Ice Index (OSI-420), doi:10.15770/EUM_SAF_OSI_0022, licence CC BY 4.0. '
                   'Calculs Embellie : moyenne sur 5 jours, moyenne 1981-2010 du même jour, rangs, maximum et minimum de chaque année. Terres : global-land-mask.')
# ménage : images d'animation qui ne servent plus
for f in glob.glob(os.path.join(SORTIE, '*.webp')):
    if os.path.basename(f) not in FICHIERS: os.remove(f)
json.dump(JOUR, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
ok = [h for h in 'NS' if JOUR['poles'].get(h)]
log(f'jour.json écrit ({os.path.getsize(os.path.join(SORTIE, "jour.json")) / 1e3:.0f} Ko), pôles : {", ".join(ok) or "aucun"}')
sys.exit(0 if ok else 1)
