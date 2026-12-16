"""Suivi des pollens en Europe : niveaux par ville et par plante, cartes de l'Europe, grille pour la ville choisie, saison, calendrier, textes du jour.
Source : Open-Meteo Air Quality (modèle CAMS Europe de Copernicus, prévisions horaires sur 4 jours), sans clé.
Sortie : dossier sortie_pollens/ (jour.json, grille.json, cartes webp, niveaux v_*.webp coloriés par la page, cache/ avec l'historique qui s'accumule).
Essai hors ligne : python outils/pollens.py --synthetique   (POLLENS_SAISON=hiver : tout à zéro, comme en décembre ; sinon printemps : bouleau, graminées…)
Zone couverte : celle du modèle européen CAMS (l'Europe). Pas de prévision de pollens pour le Québec, l'Afrique (Maghreb compris, grisé
sur les cartes), les Antilles, la Réunion… : la page le dit au lieu d'afficher « rien ».
"""
import datetime as dt, json, math, os, sys, time, warnings
import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import griddata
from scipy.ndimage import gaussian_filter, binary_dilation
from scipy.spatial import cKDTree
warnings.simplefilter('ignore', category=RuntimeWarning)

T0 = time.time()
SYNTH = '--synthetique' in sys.argv
SAISON_SYNTH = os.environ.get('POLLENS_SAISON', 'printemps')
SORTIE = os.environ.get('POLLENS_SORTIE', 'sortie_pollens')
CACHE = os.path.join(SORTIE, 'cache')
os.makedirs(CACHE, exist_ok=True)
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)
def lit_json(f, d=None):
    try: return json.load(open(f, encoding='utf-8'))
    except Exception: return d
def ecrit_json(f, o): json.dump(o, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

# ====================================================================== plantes prévues par CAMS (Open-Meteo)
# seuils en grains/m³ (moyenne de la journée) : nul < s[0] ≤ faible < s[1] ≤ moyen < s[2] ≤ élevé < s[3] ≤ très élevé
# repères indicatifs inspirés des échelles européennes usuelles ; l'ambroisie et les graminées gênent dès quelques grains
PLANTES = {
    'aulne':     dict(var='alder_pollen',   nom='Aulne',     art='l’aulne',      s=(1, 10, 50, 200), type='arbre',  allerg='moyen', couleur='#7A9A3A'),
    'bouleau':   dict(var='birch_pollen',   nom='Bouleau',   art='le bouleau',   s=(1, 10, 50, 200), type='arbre',  allerg='fort',  couleur='#3F8F5A'),
    'graminees': dict(var='grass_pollen',   nom='Graminées', art='les graminées', s=(1, 5, 30, 100), type='herbe',  allerg='fort',  couleur='#B48A2C'),
    'armoise':   dict(var='mugwort_pollen', nom='Armoise',   art='l’armoise',    s=(1, 5, 15, 50),   type='herbe',  allerg='moyen', couleur='#8C6BB1'),
    'olivier':   dict(var='olive_pollen',   nom='Olivier',   art='l’olivier',    s=(1, 10, 50, 200), type='arbre',  allerg='moyen', couleur='#6E8B3D'),
    'ambroisie': dict(var='ragweed_pollen', nom='Ambroisie', art='l’ambroisie',  s=(1, 3, 10, 30),   type='herbe',  allerg='fort',  couleur='#C2452D'),
}
KP = list(PLANTES)
NIVEAUX = ['nul', 'faible', 'moyen', 'élevé', 'très élevé']
NIV_COUL = ['#E9E4D8', '#BFDDA0', '#F2D65C', '#F29A3E', '#D9452F']
H_MIN = 18   # une journée n'a un niveau que si la source donne au moins 18 heures sur 24 (sinon : pas encore prévue, et non « nul »)

def niveau(v, s):
    if v is None or not np.isfinite(v): return None
    if v < s[0]: return 0
    return int(1 + sum(v >= x for x in s[1:]))
def niveau_frac(v, s):
    """niveau continu (0 → 4) pour colorer les cartes en douceur, sur une échelle logarithmique entre les seuils"""
    v = np.asarray(v, 'f8'); b = np.log10(np.array((s[0] * .5,) + tuple(s), 'f8')); x = np.log10(np.maximum(np.nan_to_num(v, nan=0), 1e-3))
    return np.where(np.isfinite(v), np.interp(x, b, [0, 1, 2, 3, 4]), np.nan)

# ====================================================================== calendrier des saisons (repères usuels en Europe de l'Ouest : France, Belgique, Suisse)
# (nom, début (mois, jour), fin (mois, jour), pic (mois), où, allergisant, prévue par le modèle)
CALENDRIER = [
    ('Cyprès', (1, 10), (4, 15), 2, 'surtout autour de la Méditerranée', 'fort', None),
    ('Noisetier', (1, 20), (3, 15), 2, 'partout', 'moyen', None),
    ('Aulne', (1, 25), (3, 31), 2, 'partout', 'moyen', 'aulne'),
    ('Frêne', (2, 25), (4, 30), 3, 'partout', 'fort', None),
    ('Charme', (3, 1), (4, 30), 4, 'partout', 'fort', None),
    ('Bouleau', (3, 15), (5, 15), 4, 'surtout dans le nord, l’est et en montagne', 'fort', 'bouleau'),
    ('Platane', (3, 25), (5, 10), 4, 'en ville', 'moyen', None),
    ('Chêne', (4, 1), (5, 31), 4, 'partout', 'moyen', None),
    ('Pariétaire', (3, 15), (10, 15), 6, 'surtout autour de la Méditerranée', 'fort', None),
    ('Olivier', (4, 25), (6, 20), 5, 'autour de la Méditerranée', 'moyen', 'olivier'),
    ('Graminées', (4, 25), (7, 31), 6, 'partout', 'fort', 'graminees'),
    ('Plantain', (5, 1), (8, 31), 6, 'partout', 'moyen', None),
    ('Tilleul', (6, 1), (7, 20), 6, 'partout', 'faible', None),
    ('Armoise', (7, 10), (9, 20), 8, 'partout', 'moyen', 'armoise'),
    ('Ambroisie', (8, 1), (10, 15), 8, 'surtout vallée du Rhône, nord de l’Italie, Europe centrale', 'fort', 'ambroisie'),
]

# ====================================================================== villes : celles du site (France), la francophonie d'Europe, et quelques repères européens
NOMS = {'nantes': 'Nantes', 'paris': 'Paris', 'lyon': 'Lyon', 'brest': 'Brest', 'marseille': 'Marseille', 'rennes': 'Rennes', 'cherbourg': 'Cherbourg',
        'lille': 'Lille', 'strasbourg': 'Strasbourg', 'dijon': 'Dijon', 'limoges': 'Limoges', 'bordeaux': 'Bordeaux', 'toulouse': 'Toulouse', 'nice': 'Nice',
        'ajaccio': 'Ajaccio', 'angers': 'Angers', 'tours': 'Tours', 'le-mans': 'Le Mans', 'caen': 'Caen', 'rouen': 'Rouen', 'le-havre': 'Le Havre',
        'amiens': 'Amiens', 'reims': 'Reims', 'metz': 'Metz', 'nancy': 'Nancy', 'mulhouse': 'Mulhouse', 'besancon': 'Besançon', 'orleans': 'Orléans',
        'bourges': 'Bourges', 'poitiers': 'Poitiers', 'la-rochelle': 'La Rochelle', 'clermont-ferrand': 'Clermont-Ferrand', 'saint-etienne': 'Saint-Étienne',
        'grenoble': 'Grenoble', 'chambery': 'Chambéry', 'annecy': 'Annecy', 'valence': 'Valence', 'avignon': 'Avignon', 'nimes': 'Nîmes',
        'montpellier': 'Montpellier', 'perpignan': 'Perpignan', 'toulon': 'Toulon', 'pau': 'Pau', 'biarritz': 'Biarritz', 'vannes': 'Vannes',
        'quimper': 'Quimper', 'saint-malo': 'Saint-Malo', 'saint-nazaire': 'Saint-Nazaire', 'bastia': 'Bastia'}
# rang : 1 = grande ville (étiquette prioritaire sur la carte), 2 = moyenne, 3 = petite
GRANDES = {'paris', 'lyon', 'marseille', 'toulouse', 'bordeaux', 'lille', 'nantes', 'strasbourg', 'nice', 'montpellier', 'rennes'}
VILLES = [dict(id=v['id'], la=v['la'], lo=v['lo'], nom=NOMS.get(v['id'], v['id'].replace('-', ' ').title()), pays='France', fr=True, rang=1 if v['id'] in GRANDES else 2)
          for v in json.load(open('villes.json', encoding='utf-8'))]
for (i, n, la, lo, p, fr_, r) in [
        ('bruxelles', 'Bruxelles', 50.85, 4.35, 'Belgique', True, 1), ('liege', 'Liège', 50.63, 5.57, 'Belgique', True, 2), ('namur', 'Namur', 50.47, 4.87, 'Belgique', True, 3),
        ('charleroi', 'Charleroi', 50.41, 4.44, 'Belgique', True, 3), ('mons', 'Mons', 50.45, 3.95, 'Belgique', True, 3),
        ('geneve', 'Genève', 46.20, 6.14, 'Suisse', True, 1), ('lausanne', 'Lausanne', 46.52, 6.63, 'Suisse', True, 2), ('neuchatel', 'Neuchâtel', 46.99, 6.93, 'Suisse', True, 3),
        ('fribourg', 'Fribourg', 46.80, 7.15, 'Suisse', True, 3), ('sion', 'Sion', 46.23, 7.36, 'Suisse', True, 3),
        ('luxembourg', 'Luxembourg', 49.61, 6.13, 'Luxembourg', True, 1), ('monaco', 'Monaco', 43.74, 7.42, 'Monaco', True, 3),
        ('londres', 'Londres', 51.51, -0.13, 'Royaume-Uni', False, 1), ('amsterdam', 'Amsterdam', 52.37, 4.90, 'Pays-Bas', False, 1), ('berlin', 'Berlin', 52.52, 13.40, 'Allemagne', False, 1),
        ('munich', 'Munich', 48.14, 11.58, 'Allemagne', False, 2), ('vienne', 'Vienne', 48.21, 16.37, 'Autriche', False, 1), ('prague', 'Prague', 50.08, 14.44, 'Tchéquie', False, 2),
        ('varsovie', 'Varsovie', 52.23, 21.01, 'Pologne', False, 1), ('budapest', 'Budapest', 47.50, 19.04, 'Hongrie', False, 1), ('milan', 'Milan', 45.46, 9.19, 'Italie', False, 1),
        ('rome', 'Rome', 41.90, 12.50, 'Italie', False, 1), ('madrid', 'Madrid', 40.42, -3.70, 'Espagne', False, 1), ('barcelone', 'Barcelone', 41.39, 2.17, 'Espagne', False, 1),
        ('seville', 'Séville', 37.39, -5.98, 'Espagne', False, 2), ('lisbonne', 'Lisbonne', 38.72, -9.14, 'Portugal', False, 1), ('athenes', 'Athènes', 37.98, 23.73, 'Grèce', False, 1),
        ('copenhague', 'Copenhague', 55.68, 12.57, 'Danemark', False, 1), ('stockholm', 'Stockholm', 59.33, 18.07, 'Suède', False, 1), ('dublin', 'Dublin', 53.35, -6.26, 'Irlande', False, 1),
        ('bucarest', 'Bucarest', 44.43, 26.10, 'Roumanie', False, 1), ('belgrade', 'Belgrade', 44.79, 20.45, 'Serbie', False, 2), ('zurich', 'Zurich', 47.38, 8.54, 'Suisse', False, 2)]:
    VILLES.append(dict(id=i, nom=n, la=la, lo=lo, pays=p, fr=fr_, rang=r))

# ====================================================================== cadre des cartes : l'Europe (Mercator), de l'Atlantique à la mer Noire
LON0, LON1, LAT_HAUT, LAT_BAS0 = -11.0, 32.0, 62.0, 35.0
def my(la): return np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
def la_de_y(y): return np.degrees(2 * np.arctan(np.exp(np.radians(y))) - np.pi / 2)
Y_HAUT, Y_BAS = float(my(LAT_HAUT)), float(my(LAT_BAS0))
RATIO = (Y_HAUT - Y_BAS) / (LON1 - LON0)   # hauteur / largeur de l'image
def xy(la, lo):   # fractions 0–1 de l'image
    return round((lo - LON0) / (LON1 - LON0), 4), round(float((Y_HAUT - my(la)) / (Y_HAUT - Y_BAS)), 4)

# ====================================================================== dates (heure de Paris)
def paris_now():
    u = dt.datetime.now(dt.timezone.utc); y = u.year
    def dim(m): d = dt.datetime(y, m, 31, 1, tzinfo=dt.timezone.utc); return d - dt.timedelta(days=(d.weekday() + 1) % 7)
    return u + dt.timedelta(hours=2 if dim(3) <= u < dim(10) else 1)
AUJ = paris_now().date()
if SYNTH and os.environ.get('POLLENS_JOUR'): AUJ = dt.date.fromisoformat(os.environ['POLLENS_JOUR'])   # essai hors ligne à une autre date
JOURS_P = [AUJ + dt.timedelta(days=i) for i in range(-1, 4)]   # hier, aujourd'hui, +1, +2, +3
def nom_jour(d):
    k = (d - AUJ).days
    return {-1: 'hier', 0: 'aujourd’hui', 1: 'demain'}.get(k, JOURS[d.weekday()])

# ====================================================================== frontières (Natural Earth 50 m) et masque de l'Afrique (hors de la zone couverte ici)
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-pollens (github.com/raphaelrezvanpour/meteo)'
def charge_pays():
    f = os.path.join(CACHE, 'pays_europe.json'); P = lit_json(f)
    if P: return P
    try:
        loc = os.environ.get('POLLENS_NE')
        g = json.load(open(loc, encoding='utf-8')) if loc else SES.get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson', timeout=120).json()
        P = []
        for ft in g['features']:
            geo = ft['geometry'] or {}; cont = (ft.get('properties') or {}).get('CONTINENT', '')
            polys = geo.get('coordinates', []) if geo.get('type') == 'MultiPolygon' else [geo.get('coordinates', [])]
            for poly in polys:
                for k, ring in enumerate(poly):
                    a = np.array(ring)
                    if a.ndim != 2 or a[:, 0].max() < LON0 - 3 or a[:, 0].min() > LON1 + 3 or a[:, 1].max() < LAT_BAS0 - 3 or a[:, 1].min() > LAT_HAUT + 3: continue
                    P.append(dict(a=cont == 'Africa', t=k == 0, p=[[round(float(x), 2), round(float(y), 2)] for x, y in a]))
        ecrit_json(f, P); log(f'frontières : {len(P)} contours')
    except Exception as e: log('frontières indisponibles :', e); P = []
    return P
PAYS = charge_pays()

from global_land_mask import globe
FONDS = {}
def fond(W, H):
    """latitudes, longitudes, terre et Afrique (masques) pour une taille d'image donnée (calculé une fois)"""
    if (W, H) in FONDS: return FONDS[(W, H)]
    yy = Y_HAUT - (np.arange(H) + .5) / H * (Y_HAUT - Y_BAS); LA = la_de_y(yy); LO = LON0 + (np.arange(W) + .5) / W * (LON1 - LON0)
    LA2, LO2 = np.meshgrid(LA, LO, indexing='ij'); terre = globe.is_land(LA2, LO2)
    m = Image.new('L', (W, H), 0); dr = ImageDraw.Draw(m)
    for c in PAYS:
        if c['a'] and c['t'] and len(c['p']) > 2:
            dr.polygon([((lo - LON0) / (LON1 - LON0) * W, (Y_HAUT - float(my(la))) / (Y_HAUT - Y_BAS) * H) for lo, la in c['p']], fill=255)
    afr = (np.array(m) > 0) & terre
    if not PAYS: afr = terre & (LA2 < 37.4) & (LO2 < 12) & ~((LA2 > 35.95) & (LO2 < 0))   # repli grossier sans frontières
    FONDS[(W, H)] = (LA2, LO2, terre, afr); return FONDS[(W, H)]

# ====================================================================== points de calcul : villes + grille fine (francophonie d'Europe) + grille large (reste de l'Europe)
_, _, _, AFR_M = fond(860, int(round(860 * RATIO)))
def en_afrique(la, lo):
    x = int((lo - LON0) / (LON1 - LON0) * AFR_M.shape[1]); y = int((Y_HAUT - my(la)) / (Y_HAUT - Y_BAS) * AFR_M.shape[0])
    return 0 <= x < AFR_M.shape[1] and 0 <= y < AFR_M.shape[0] and bool(AFR_M[y, x])
def grille(la0, la1, lo0, lo1, pas, hors=None):
    gla = np.arange(la0, la1 + 1e-6, pas); glo = np.arange(lo0, lo1 + 1e-6, pas)
    A, B = np.meshgrid(gla, glo, indexing='ij'); T = globe.is_land(A, B); D = binary_dilation(T, iterations=1)
    pts = [(round(float(a), 3), round(float(b), 3)) for a, b in zip(A[D], B[D])]
    return [p for p in pts if not en_afrique(*p) and not (hors and hors[0] <= p[0] <= hors[1] and hors[2] <= p[1] <= hors[3])]
PAS_F = float(os.environ.get('POLLENS_PAS', '0.45')); PAS_L = float(os.environ.get('POLLENS_PAS_EUROPE', '0.75'))
FIN = (41.0, 51.8, -5.4, 10.6)   # France, Belgique, Luxembourg, Suisse : grille fine, relue à chaque calcul
PTS_F = grille(FIN[0], FIN[1], FIN[2], FIN[3], PAS_F)
PTS_L = grille(LAT_BAS0, LAT_HAUT, LON0, LON1, PAS_L, hors=(FIN[0] + .2, FIN[1] - .2, FIN[2] + .2, FIN[3] - .2))
log(f'{len(VILLES)} villes, grille fine {len(PTS_F)} points (pas {PAS_F}°), grille Europe {len(PTS_L)} points (pas {PAS_L}°)')

# ====================================================================== téléchargement
URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
VARS = [p['var'] for p in PLANTES.values()]
PAUSE = float(os.environ.get('POLLENS_PAUSE', '11'))   # ≈ 100 lieux toutes les 11 s : sous la limite de 600 appels par minute de l'offre gratuite

def telecharge(points, extra=None, lot=100, pause=PAUSE):
    """renvoie (heures (list de str), tableau (points, variables, heures)) ; extra : paramètres à la place de past_days/forecast_days (dates d'archive…)"""
    out, heures = [], None
    for i in range(0, len(points), lot):
        pts = points[i:i + lot]
        prm = dict(latitude=','.join(f'{a:.3f}' for a, b in pts), longitude=','.join(f'{b:.3f}' for a, b in pts), hourly=','.join(VARS),
                   timezone='Europe/Paris', domains='cams_europe', **(extra or dict(past_days=1, forecast_days=4)))
        err = None
        for e in range(5):
            try:
                r = SES.get(URL, params=prm, timeout=180)
                if r.status_code == 200: break
                err = f'HTTP {r.status_code} {r.text[:300]}'
                if r.status_code == 429: time.sleep(40 * (e + 1)); continue
            except Exception as ex: err = repr(ex)[:200]
            time.sleep(5 * (e + 1))
        else: raise RuntimeError(err)
        js = r.json(); js = js if isinstance(js, list) else [js]
        for o in js:
            h = o['hourly']; heures = heures or h['time']
            out.append([[np.nan if x is None else x for x in h.get(v, [None] * len(h['time']))] for v in VARS])
        if i + lot < len(points): time.sleep(pause)
    return heures, np.array(out, 'f4')

def synthetique(points):
    """champs plausibles pour tester : printemps (bouleau au nord-est, graminées, olivier au sud) ou hiver (tout à zéro, comme CAMS en décembre)"""
    debut = dt.datetime.combine(JOURS_P[0], dt.time(0)); heures = [(debut + dt.timedelta(hours=k)).strftime('%Y-%m-%dT%H:00') for k in range(24 * 5)]
    A = np.zeros((len(points), len(VARS), len(heures)), 'f4')
    if SAISON_SYNTH != 'hiver':
        rng = np.random.default_rng(int(AUJ.strftime('%j'))); t = np.arange(len(heures)); jour = .55 + .45 * np.sin((t % 24 - 8) / 24 * 2 * np.pi)
        for i, (la, lo) in enumerate(points):
            bou = 260 * math.exp(-(((la - 51) / 3) ** 2 + ((lo - 9) / 7) ** 2)) * (.6 + .5 * np.tanh((t - 50) / 20))
            gra = 40 * math.exp(-(((la - 46.5) / 4) ** 2)) * (1 + .3 * np.sin(t / 30))
            amb = 35 * math.exp(-(((la - 45.4) / 1.2) ** 2 + ((lo - 8) / 5) ** 2)) * (t > 40)
            oli = 90 * math.exp(-(((la - 39) / 2.5) ** 2))
            A[i, 0] = 6 * jour; A[i, 1] = bou * jour; A[i, 2] = gra * jour; A[i, 3] = 2 * jour; A[i, 4] = oli * jour; A[i, 5] = amb * jour
        A = A * (1 + .15 * rng.standard_normal(A.shape)).clip(.5, 1.5)
    A[:, :, 24 * 4 + 2:] = np.nan   # comme la vraie source tôt le matin : le dernier jour n'est pas encore prévu
    return heures, A

ERREURS = []
PV = [(v['la'], v['lo']) for v in VILLES]
try:
    if SYNTH: HEURES, BV = synthetique(PV); _, BF = synthetique(PTS_F)
    else:
        HEURES, BV = telecharge(PV); log('villes reçues')
        HF, BF = telecharge(PTS_F); log('grille fine reçue')
        if HF != HEURES: raise RuntimeError('heures différentes entre villes et grille')
except Exception as e:
    log('ÉCHEC du téléchargement :', e); sys.exit(1)

# grille Europe : la prévision CAMS change une fois par jour ; on la garde en cache et on ne la relit qu'au plus une fois toutes les 20 h
CE = os.path.join(CACHE, 'europe.npz'); BL = None
try:
    z = np.load(CE, allow_pickle=False); hz = [str(x) for x in z['heures']]; age = (time.time() - float(z['t'])) / 3600
    if len(z['pts']) == len(PTS_L) and np.allclose(z['pts'], np.array(PTS_L)) and age < 20:
        idx = {h: k for k, h in enumerate(hz)}; BL = np.full((len(PTS_L), len(VARS), len(HEURES)), np.nan, 'f4')
        for k, h in enumerate(HEURES):
            if h in idx: BL[:, :, k] = z['brut'][:, :, idx[h]]
        log(f'grille Europe reprise du cache ({age:.1f} h)')
except Exception as e: log('pas de cache Europe :', str(e)[:80])
if BL is None:
    try:
        if SYNTH: HL, BL = synthetique(PTS_L)
        else: HL, BL = telecharge(PTS_L)
        if HL != HEURES: raise RuntimeError('heures différentes')
        np.savez_compressed(CE, heures=np.array(HEURES), brut=BL.astype('f4'), pts=np.array(PTS_L), t=time.time())
        log('grille Europe reçue')
    except Exception as e:
        log('grille Europe indisponible (cartes limitées à la grille fine) :', e); ERREURS.append('europe')
        BL = np.full((len(PTS_L), len(VARS), len(HEURES)), np.nan, 'f4')

log('heures', HEURES[0], '→', HEURES[-1], '; valeurs présentes : villes', f'{np.isfinite(BV).mean():.0%}', ', grille', f'{np.isfinite(BF).mean():.0%}', ', Europe', f'{np.isfinite(BL).mean():.0%}')
PTS = PTS_F + PTS_L; BG = np.concatenate([BF, BL], 0)
BV = np.where(np.isfinite(BV), BV.clip(0, None), np.nan); BG = np.where(np.isfinite(BG), BG.clip(0, None), np.nan)

# moyennes journalières (jours de Paris), sur les heures présentes seulement ; journée sans assez d'heures : manquante (NaN), jamais « nul »
JH = np.array([dt.date.fromisoformat(h[:10]) for h in HEURES])
def moy_jour(A, d):
    m = JH == d
    if not m.any(): return np.full(A.shape[:-1], np.nan, 'f4')
    n = np.isfinite(A[..., m]).sum(-1)
    return np.where(n >= H_MIN, np.nanmean(A[..., m], -1), np.nan).astype('f4')
DJ = {d: (moy_jour(BV, d), moy_jour(BG, d)) for d in JOURS_P}   # d → (villes × plantes, grille × plantes)
DISPO_J = {d: bool(np.isfinite(DJ[d][0]).mean() >= .8) for d in JOURS_P}   # jour prévu : au moins 80 % des villes ont une valeur
JOURS_OK = [d for d in JOURS_P[1:] if DISPO_J[d]]
DISPO = bool(DISPO_J[AUJ])
if not DISPO: ERREURS.append('aujourdhui')
log('jours prévus :', [d.isoformat() for d in JOURS_OK])

# ====================================================================== cartes de l'Europe
def hex2(c): return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], 'f4')
PAL = np.array([hex2(c) for c in NIV_COUL])
MER, TER, GRIS = hex2('#DCE6EE'), hex2('#F5F0E6'), hex2('#E2E0DC')
def couleur_niv(f):
    """niveau continu 0–4 → RVB (interpolé entre les 5 couleurs) et opacité (0 sous « faible »)"""
    f = np.clip(f, 0, 4); i = np.floor(f).astype(int).clip(0, 3); t = (f - i)[..., None]
    rgb = PAL[i] * (1 - t) + PAL[i + 1] * t; a = np.clip(f - .35, 0, 1) * .88
    return rgb, a

PTS_MY = np.array([(float(my(a)), b) for a, b in PTS])
def champ(niv_pts, W, H):
    """niveau continu aux points → image ; points sans valeur ignorés ; loin de tout point avec valeur : NaN (gris, « sans donnée »)"""
    LA2, LO2, terre, afr = fond(W, H); ok = np.isfinite(niv_pts)
    if ok.sum() < 4: return np.full((H, W), np.nan)
    p = PTS_MY[ok]; v = niv_pts[ok]; q = (my(LA2), LO2)
    z = griddata(p, v, q, method='linear'); z = np.where(np.isfinite(z), z, griddata(p, v, q, method='nearest'))
    d, _ = cKDTree(p).query(np.c_[q[0].ravel(), q[1].ravel()], distance_upper_bound=1.3)
    z = gaussian_filter(z, max(1, W / 500)); z[np.isinf(d.reshape(z.shape))] = np.nan
    return z

def dessine(f, W, H, fichier):
    LA2, LO2, terre, afr = fond(W, H)
    rgb, a = couleur_niv(np.nan_to_num(f, nan=0)); a = a * terre * ~afr
    base = np.where(terre[..., None], TER, MER)
    base = np.where(((terre & ~np.isfinite(f)) | afr)[..., None], GRIS, base)   # Afrique et terres sans donnée : gris (pas un faux « nul »)
    img = base * (1 - a[..., None]) + rgb * a[..., None]
    im = Image.fromarray(img.round().clip(0, 255).astype('uint8'), 'RGB')
    if PAYS:   # frontières (dessinées à 2× puis réduites : traits doux)
        S = 2; big = im.resize((W * S, H * S), Image.BILINEAR); dr = ImageDraw.Draw(big, 'RGBA')
        for c in PAYS:
            pts = [((lo - LON0) / (LON1 - LON0) * W * S, (Y_HAUT - float(my(la))) / (Y_HAUT - Y_BAS) * H * S) for lo, la in c['p']]
            if len(pts) > 2: dr.line(pts + [pts[0]], fill=(40, 50, 70, 110 if c['a'] else 170), width=max(1, round(S * 1.2 * W / 1000)))
        im = big.resize((W, H), Image.LANCZOS)
    im.save(os.path.join(SORTIE, fichier), quality=80, method=5)
    return os.path.getsize(os.path.join(SORTIE, fichier))

def valeurs(f, W, H, fichier):
    """niveaux sans couleur pour la page, qui les colorie elle-même (cartes nettes à tous les zooms) : gris sans perte,
    0–250 = niveau continu 0–4 (× 62,5), 255 = sans donnée (Afrique, terres loin de tout point) ; fond, côtes et frontières : dessinés par la page"""
    LA2, LO2, terre, afr = fond(W, H)
    v = np.where(np.isfinite(f) & ~afr, np.round(np.clip(np.nan_to_num(f, nan=0), 0, 4) * 62.5), 255).astype('uint8')
    Image.fromarray(v, 'L').save(os.path.join(SORTIE, fichier), lossless=True, quality=100, method=6)
    return os.path.getsize(os.path.join(SORTIE, fichier))

for f in os.listdir(SORTIE):
    if f.endswith('.webp'): os.remove(os.path.join(SORTIE, f))
W1 = int(os.environ.get('POLLENS_W', '1400')); H1 = int(round(W1 * RATIO))
WV = int(os.environ.get('POLLENS_WV', '700')); HV = int(round(WV * RATIO))   # niveaux : le champ est lisse (grille de 0,45° ≈ 15 px à 1 400 px), 700 px suffisent
CARTES, TOUTES, TAILLE, TAILLE_V = {k: [] for k in KP}, [], 0, 0
for d in JOURS_OK:
    nivs = []
    for kp, p in PLANTES.items():
        n = niveau_frac(DJ[d][1][:, KP.index(kp)], p['s']); nivs.append(n)
        nom = f'{kp}_{d:%Y%m%d}.webp'; TAILLE += dessine(champ(n, W1, H1), W1, H1, nom)
        nv = f'v_{kp}_{d:%Y%m%d}.webp'; TAILLE_V += valeurs(champ(n, WV, HV), WV, HV, nv); CARTES[kp].append(dict(jour=d.isoformat(), nom_jour=nom_jour(d), f=nom, v=nv))
    tout = np.nanmax(np.array(nivs), 0)
    nom = f'toutes_{d:%Y%m%d}.webp'; TAILLE += dessine(champ(tout, W1, H1), W1, H1, nom)
    nv = f'v_toutes_{d:%Y%m%d}.webp'; TAILLE_V += valeurs(champ(tout, WV, HV), WV, HV, nv); TOUTES.append(dict(jour=d.isoformat(), nom_jour=nom_jour(d), f=nom, v=nv))
log(f'cartes : {sum(len(c) for c in CARTES.values()) + len(TOUTES)} images {W1}×{H1}, {TAILLE / 1e6:.2f} Mo ; niveaux {WV}×{HV} sans perte, {TAILLE_V / 1e6:.2f} Mo')

# ====================================================================== grille.json : valeurs du jour et des jours suivants aux points de grille (pour la ville choisie)
def r1(x): return None if x is None or not np.isfinite(x) else (0 if x < .05 else round(float(x), 1) if x < 100 else int(round(float(x))))
GR = dict(maj=None, jours=[d.isoformat() for d in JOURS_P[1:]], pts=[[a, b] for a, b in PTS], pas=[PAS_F, PAS_L],
          plantes={k: [([r1(x) for x in DJ[d][1][:, KP.index(k)]] if DISPO_J[d] else None) for d in JOURS_P[1:]] for k in KP})

# ====================================================================== villes : niveaux, pics, plante dominante
ALL_RANG = {'fort': 3, 'moyen': 2, 'faible': 1}
def nmax(xs): xs = [x for x in xs if x is not None]; return max(xs) if xs else None
VJ = []
for i, v in enumerate(VILLES):
    o = dict(id=v['id'], nom=v['nom'], pays=v['pays'], fr=v['fr'], rang=v['rang'], la=v['la'], lo=v['lo']); o['x'], o['y'] = xy(v['la'], v['lo'])
    o['plantes'] = {}
    for kp in KP:
        vals = [float(DJ[d][0][i, KP.index(kp)]) for d in JOURS_P]
        nivs = [niveau(x, PLANTES[kp]['s']) for x in vals]
        o['plantes'][kp] = dict(v=r1(vals[1]), niv=nivs[1], hier=nivs[0], j=nivs[1:], vj=[r1(x) for x in vals[1:]])
    o['niv'] = nmax(o['plantes'][k]['niv'] for k in KP)
    dom = max(KP, key=lambda k: (o['plantes'][k]['niv'] or 0, ALL_RANG[PLANTES[k]['allerg']], o['plantes'][k]['v'] or 0))
    o['dominante'] = dom if (o['niv'] or 0) > 0 else None
    # pic à venir : le jour (aujourd'hui → +3) où le niveau le plus fort est atteint, s'il dépasse aujourd'hui
    jm = [nmax(o['plantes'][k]['j'][j] for k in KP) for j in range(4)]
    best = max(range(4), key=lambda j: (jm[j] if jm[j] is not None else -1, -j)); nb = jm[best]
    if nb is not None and nb >= 2 and best > 0 and nb > (o['niv'] or 0):
        kp = max(KP, key=lambda k: (o['plantes'][k]['j'][best] or 0, o['plantes'][k]['vj'][best] or 0))
        o['pic'] = dict(jour=JOURS_P[1 + best].isoformat(), nom_jour=nom_jour(JOURS_P[1 + best]), plante=kp, niv=nb)
    else: o['pic'] = None
    VJ.append(o)
VF = [o for o in VJ if o['fr']]   # la francophonie d'Europe : la nouvelle du jour parle d'abord d'elle

# ====================================================================== historique (s'accumule sur la branche) et saison de l'année
HIST_F = os.path.join(CACHE, 'historique.json')
HIST = lit_json(HIST_F, {}) or {}
RES = {}
for kp in KP:
    nivs = [o['plantes'][kp]['niv'] for o in VF if o['plantes'][kp]['niv'] is not None]
    vs = [o['plantes'][kp]['v'] for o in VF if o['plantes'][kp]['v'] is not None]
    RES[kp] = dict(moy=round(float(np.mean(vs)), 2) if vs else None, max=max(nivs) if nivs else None, villes_moyen_plus=sum(n >= 2 for n in nivs),
                   villes_eleve_plus=sum(n >= 3 for n in nivs))
def chiffres(o, cle='niv'):   # niveaux des 6 plantes en une chaîne « 000120 » (« - » : manquant)
    return ''.join('-' if o['plantes'][k][cle] is None else str(o['plantes'][k][cle]) for k in KP)
if DISPO:
    HIST[AUJ.isoformat()] = dict(plantes=RES, villes={o['id']: o['niv'] for o in VF}, vp={o['id']: chiffres(o) for o in VJ}, dispo=True)
hier = JOURS_P[0].isoformat()   # la veille : quand le calcul d'hier a manqué, on garde ce que la source redonne pour hier
if hier not in HIST and DISPO_J[JOURS_P[0]]: HIST[hier] = dict(vp={o['id']: chiffres(o, 'hier') for o in VJ}, dispo=True, repris=True)

# rattrapage de l'année (une fois par an, villes seulement) : archive CAMS Europe via Open-Meteo, du 1er janvier à la veille du début de l'historique
RAT_F = os.path.join(CACHE, 'rattrapage.json'); RAT = lit_json(RAT_F, {}) or {}
an = str(AUJ.year)
if not SYNTH and not RAT.get(an, {}).get('fait') and RAT.get(an, {}).get('essais', 0) < 3:
    jours_an = sorted(k for k in HIST if k.startswith(an) and HIST[k].get('vp'))
    fin = (dt.date.fromisoformat(jours_an[0]) if jours_an else AUJ) - dt.timedelta(days=1); deb = dt.date(AUJ.year, 1, 1)
    if fin >= deb:
        try:
            hz, AR = telecharge(PV, extra=dict(start_date=deb.isoformat(), end_date=fin.isoformat()), lot=10, pause=20)
            JA = np.array([dt.date.fromisoformat(h[:10]) for h in hz]); n_ok = 0
            for d in sorted(set(JA)):
                m = JA == d; nn = np.isfinite(AR[..., m]).sum(-1); s = np.where(nn >= H_MIN, np.nanmean(AR[..., m], -1), np.nan)
                if not np.isfinite(s).any(): continue
                vp = {v['id']: ''.join('-' if not np.isfinite(s[i, j]) else str(niveau(float(s[i, j]), PLANTES[k]['s'])) for j, k in enumerate(KP)) for i, v in enumerate(VILLES)}
                HIST.setdefault(d.isoformat(), dict(vp=vp, dispo=True, archive=True)); n_ok += 1
            RAT[an] = dict(fait=True, jours=n_ok, de=deb.isoformat(), a=fin.isoformat()); log(f'rattrapage de {an} : {n_ok} jours d’archive')
        except Exception as e:
            RAT[an] = dict(essais=RAT.get(an, {}).get('essais', 0) + 1, erreur=str(e)[:200]); log('rattrapage impossible :', e)
    else: RAT[an] = dict(fait=True, jours=0)
    ecrit_json(RAT_F, RAT)
HIST = dict(sorted(HIST.items())[-800:])
ecrit_json(HIST_F, HIST)
VEILLE = HIST.get((AUJ - dt.timedelta(days=1)).isoformat())
JAN = sorted(k for k in HIST if k.startswith(an) and HIST[k].get('vp'))
ANNEE = [k for k in JAN if max([int(c) for vid, s in HIST[k]['vp'].items() if vid in {o['id'] for o in VF} for c in s if c != '-'] or [0]) >= 3]
log('historique :', len(HIST), 'jours ; cette année :', len(JAN), 'jours connus, dont', len(ANNEE), 'avec une ville francophone à « élevé »')

# saison de l'année, ville par ville et plante par plante (depuis le premier jour connu de l'année)
def saison_ville(vid):
    S = {}
    for j, k in enumerate(KP):
        L = [(d, HIST[d]['vp'].get(vid, '')[j:j + 1]) for d in JAN]; act = [(d, int(c)) for d, c in L if c and c != '-' and int(c) >= 1]
        if not act: continue
        pm = max(n for _, n in act); pic = next(d for d, n in act if n == pm)
        S[k] = dict(j1=len(act), j2=sum(n >= 2 for _, n in act), j3=sum(n >= 3 for _, n in act), debut=act[0][0], fin=act[-1][0], pic=pic, pic_niv=pm)
    return S
for o in VJ: o['saison'] = saison_ville(o['id'])
SAISON = dict(an=AUJ.year, depuis=JAN[0] if JAN else None, jours=len(JAN), rattrapage=bool(RAT.get(an, {}).get('jours')),
              plantes={k: dict(villes_eleve=sum(1 for o in VF if o['saison'].get(k, {}).get('j3')),
                               debut=min([o['saison'][k]['debut'] for o in VF if k in o['saison']], default=None),
                               fin=max([o['saison'][k]['fin'] for o in VF if k in o['saison']], default=None),
                               record=max(([o['saison'][k]['j3'], o['nom']] for o in VF if k in o['saison']), default=None)) for k in KP})

# ====================================================================== calendrier : ce qui est en saison, ce qui arrive
def date_an(md, a): return dt.date(a, *md)
def en_saison(c, d): return date_an(c[1], d.year) <= d <= date_an(c[2], d.year)
def prochaine(c, d): deb = date_an(c[1], d.year); return deb if deb >= d else date_an(c[1], d.year + 1)
CAL = [dict(nom=c[0], debut=f'{c[1][0]:02d}-{c[1][1]:02d}', fin=f'{c[2][0]:02d}-{c[2][1]:02d}', pic=c[3], ou=c[4], allerg=c[5], mesure=c[6],
            en_saison=en_saison(c, AUJ), dans_jours=None if en_saison(c, AUJ) else (prochaine(c, AUJ) - AUJ).days) for c in CALENDRIER]
ARRIVENT = sorted([c for c in CAL if not c['en_saison']], key=lambda c: c['dans_jours'])
EN_SAISON = [c for c in CAL if c['en_saison']]
def quand(jours):
    if jours <= 1: return 'demain'
    if jours < 14: return f'dans {jours} jours'
    if jours < 60: return f'dans {round(jours / 7)} semaines'
    return f'dans {round(jours / 30)} mois'
def periode(md):
    m, j = md; q = 'début' if j <= 7 else 'mi-' if j <= 20 else 'fin'
    return f'{q} {MOIS[m - 1]}' if q != 'mi-' else f'mi-{MOIS[m - 1]}'

# ====================================================================== textes du jour (francophonie d'Europe d'abord)
ACTIF = [kp for kp in KP if (RES[kp]['max'] or 0) >= 1]
FORT = sorted([kp for kp in KP if RES[kp]['villes_moyen_plus']], key=lambda k: (-RES[k]['villes_eleve_plus'], -RES[k]['villes_moyen_plus']))
def villes_de(kp, nmin, n=3):
    L = sorted([o for o in VF if (o['plantes'][kp]['niv'] or 0) >= nmin], key=lambda o: -(o['plantes'][kp]['v'] or 0))
    return [o['nom'] for o in L[:n]], len(L)
def liste(noms): noms = list(noms); return '' if not noms else noms[0] if len(noms) == 1 else ', '.join(noms[:-1]) + ' et ' + noms[-1]
PICS = [o for o in VF if o['pic']]
p1 = ARRIVENT[0] if ARRIVENT else None
ARTC = {'Cyprès': 'le cyprès', 'Noisetier': 'le noisetier', 'Aulne': 'l’aulne', 'Frêne': 'le frêne', 'Charme': 'le charme', 'Bouleau': 'le bouleau', 'Platane': 'le platane', 'Chêne': 'le chêne', 'Pariétaire': 'la pariétaire', 'Olivier': 'l’olivier', 'Graminées': 'les graminées', 'Plantain': 'le plantain', 'Tilleul': 'le tilleul', 'Armoise': 'l’armoise', 'Ambroisie': 'l’ambroisie'}
prochains = [c for c in ARRIVENT if p1 and c['dans_jours'] - p1['dans_jours'] <= 7][:3]
une, phrase, note = None, None, None
if not DISPO:
    une = 'Prévision des pollens indisponible aujourd’hui'
    phrase = 'Le modèle européen n’a pas fourni la prévision du jour : on ne peut pas dire s’il y a des pollens dans l’air. Nouvel essai dans quelques heures.'
elif FORT:
    kp = FORT[0]; nmin = 3 if RES[kp]['villes_eleve_plus'] else 2; nv, nb = villes_de(kp, nmin)
    mot = 'élevé' if nmin == 3 else 'moyen'
    une = f'{PLANTES[kp]["nom"]} : risque {mot} ' + (f'à {liste(nv)}' if nb <= 3 else f'dans {nb} villes, dont {liste(nv[:2])}')
    top = max(VF, key=lambda o: o['plantes'][kp]['v'] or 0)
    note = dict(txt=f'{PLANTES[kp]["nom"]} : {NIVEAUX[top["plantes"][kp]["niv"]]} à {top["nom"]}', x=top['x'], y=top['y'], plante=kp)
    autres = [PLANTES[k]['art'] for k in FORT[1:3]]
    pl = PLANTES[kp]['art'].startswith('les'); plu = bool(autres) and (len(autres) > 1 or autres[0].startswith('les'))
    phrase = f'{PLANTES[kp]["art"].capitalize()} {"dominent" if pl else "domine"} aujourd’hui' + (f' ; {liste(autres)} {"sont" if plu else "est"} aussi {"présents" if plu else "présent"}' if autres else '') + '.'
    if PICS:
        o = max(PICS, key=lambda o: o['pic']['niv'])
        phrase += f' Pic attendu {o["pic"]["nom_jour"]} pour {PLANTES[o["pic"]["plante"]]["art"]} à {o["nom"]}.'
elif PICS:
    o = max(PICS, key=lambda o: (o['pic']['niv'], -(dt.date.fromisoformat(o['pic']['jour']) - AUJ).days)); kp = o['pic']['plante']
    nv = [x['nom'] for x in PICS if x['pic']['plante'] == kp and x['pic']['jour'] == o['pic']['jour']][:3]
    une = f'Le pic de {PLANTES[kp]["nom"].lower()} arrive {o["pic"]["nom_jour"]}'
    note = dict(txt=f'Pic {o["pic"]["nom_jour"]} : {NIVEAUX[o["pic"]["niv"]]}', x=o['x'], y=o['y'], plante=kp)
    phrase = f'Calme aujourd’hui, mais {PLANTES[kp]["art"]} monte : niveau {NIVEAUX[o["pic"]["niv"]]} attendu {o["pic"]["nom_jour"]} à {liste(nv)}.'
elif ACTIF:
    noms = [PLANTES[k]['nom'].lower() for k in ACTIF[:3]]
    une = f'Peu de pollens dans l’air : un peu de {liste(noms)}'
    phrase = 'Les niveaux restent faibles dans les villes suivies : une journée tranquille pour les allergiques.'
elif prochains:
    noms = [ARTC.get(c['nom'], c['nom'].lower()) for c in prochains]
    une = f'Pas de pollens dans l’air : {liste(noms)} {"arrivent" if len(noms) > 1 or noms[0].startswith("les") else "arrive"} {quand(p1["dans_jours"])}'
    ou = f' ({p1["ou"]})' if p1['ou'] != 'partout' else ''
    a1 = ARTC.get(p1['nom'], p1['nom'].lower())
    phrase = (f'C’est la pause de l’hiver pour les allergiques. Les premiers pollens de l’année, ceux {"du " + a1[3:] if a1.startswith("le ") else "de " + a1}{ou}, '
              f'arrivent en général {periode(next(c for c in CALENDRIER if c[0] == p1["nom"])[1])}.')
else:
    une = 'Pas de pollens dans l’air aujourd’hui'
    phrase = 'Aucune des six plantes prévues par le modèle européen ne pollinise en ce moment.'

# quoi de neuf depuis hier
neuf = []
if VEILLE and VEILLE.get('plantes') and DISPO:
    for kp in KP:
        a, b = VEILLE['plantes'].get(kp, {}).get('max') or 0, RES[kp]['max'] or 0
        if b > a and b >= 1: neuf.append(dict(t=f'{PLANTES[kp]["nom"]} : {"apparition" if a == 0 else "en hausse"}', x=f'Jusqu’au niveau « {NIVEAUX[b]} » ({liste(villes_de(kp, b, 2)[0])})', c=NIV_COUL[b], plante=kp))
        elif b < a: neuf.append(dict(t=f'{PLANTES[kp]["nom"]} : en baisse', x=f'Au plus « {NIVEAUX[b]} » aujourd’hui, contre « {NIVEAUX[a]} » hier', c='#6E9BC9', plante=kp))
    vv = VEILLE.get('villes') or {}
    monte = [o['nom'] for o in VF if o['id'] in vv and (o['niv'] or 0) > (vv[o['id']] or 0)]
    if len(monte) >= 3: neuf.append(dict(t=f'{len(monte)} villes en hausse', x=liste(monte[:3]) + (' et d’autres' if len(monte) > 3 else ''), c=NIV_COUL[2], plante=None))
for o in sorted(PICS, key=lambda o: -o['pic']['niv'])[:1]:
    neuf.append(dict(t=f'Pic attendu {o["pic"]["nom_jour"]}', x=f'{PLANTES[o["pic"]["plante"]]["nom"]} « {NIVEAUX[o["pic"]["niv"]]} » à {o["nom"]}', c=NIV_COUL[o['pic']['niv']], plante=o['pic']['plante']))
if not neuf:
    if not DISPO: neuf.append(dict(t='Prévision indisponible', x='Le modèle européen n’a pas répondu', c='#9AA3B5', plante=None))
    elif p1: neuf.append(dict(t='Rien de neuf : saison au repos', x=f'Prochaine plante : {ARTC.get(p1["nom"], p1["nom"].lower())}, {quand(p1["dans_jours"])}', c=NIV_COUL[0], plante=None))
    else: neuf.append(dict(t='Pas de changement depuis hier', x='Les niveaux restent les mêmes', c=NIV_COUL[0], plante=None))
neuf = neuf[:3]

# ====================================================================== jour.json et grille.json
MAJ = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'); GR['maj'] = MAJ
classement = sorted([o for o in VF if (o['niv'] or 0) > 0], key=lambda o: (-o['niv'], -max(o['plantes'][k]['v'] or 0 for k in KP)))
J = {
    'date': AUJ.isoformat(), 'maj': MAJ, 'dispo': DISPO, 'synthetique': SYNTH, 'erreurs': ERREURS,
    'jours': [dict(jour=d.isoformat(), nom_jour=nom_jour(d), prevu=DISPO_J[d]) for d in JOURS_P[1:]],
    'une': dict(titre=une, texte=phrase, **({'note': note['txt'], 'x': note['x'], 'y': note['y'], 'plante': note['plante']} if note else {})),
    'niveaux': [dict(n=i, nom=n, c=c) for i, (n, c) in enumerate(zip(NIVEAUX, NIV_COUL))],
    'plantes': {k: dict(nom=p['nom'], type=p['type'], allerg=p['allerg'], seuils=list(p['s']), unite='grains/m³', couleur=p['couleur'],
                        max=RES[k]['max'], villes_moyen_plus=RES[k]['villes_moyen_plus'], villes_eleve_plus=RES[k]['villes_eleve_plus'], moyenne_villes=RES[k]['moy'],
                        cartes=CARTES[k]) for k, p in PLANTES.items()},
    'toutes': dict(cartes=TOUTES),
    'cadre': dict(proj='mercator', lon0=LON0, lon1=LON1, lat_haut=LAT_HAUT, lat_bas=LAT_BAS0, taille=[W1, H1], taille_v=[WV, HV], code_v='0–250 = niveau continu × 62,5 ; 255 = sans donnée'),
    'zone': dict(texte='Le modèle européen CAMS prévoit les pollens sur toute l’Europe : France, Belgique, Suisse, Luxembourg, Monaco et les pays voisins, jusqu’à la Scandinavie et la mer Noire. '
                       'Il ne couvre pas le Québec, l’Afrique (Maghreb compris, en gris sur la carte), les Antilles, la Guyane, la Réunion, Mayotte ni le Pacifique : '
                       'pour ces régions, Embellie n’a pas de prévision de pollens.', bbox=[LON0, LAT_BAS0, LON1, LAT_HAUT]),
    'grille': dict(fichier='grille.json', pts=len(PTS), pas=[PAS_F, PAS_L]),
    'villes': VJ,
    'classement': [dict(id=o['id'], nom=o['nom'], niv=o['niv'], dominante=o['dominante']) for o in classement[:10]],
    'neuf': neuf,
    'calendrier': dict(en_saison=[c['nom'] for c in EN_SAISON], arrivent=[dict(nom=c['nom'], dans_jours=c['dans_jours'], quand=quand(c['dans_jours'])) for c in ARRIVENT[:4]], plantes=CAL),
    'annee': dict(jours_eleve=len(ANNEE), depuis=JAN[0] if JAN else None),
    'saison': SAISON,
    'sources': ('Prévisions de pollens : Copernicus Atmosphere Monitoring Service (CAMS, modèle européen, ECMWF), servies par Open-Meteo (open-meteo.com, CC BY 4.0). '
                'Frontières : Natural Earth. Seuils des niveaux : repères indicatifs (grains/m³, moyenne de la journée). Calendrier des saisons : repères usuels en Europe de l’Ouest. '
                'Comptages mesurés sur le terrain : RNSA (pollens.fr) en France, MétéoSuisse en Suisse, Sciensano en Belgique.'),
}
ecrit_json(os.path.join(SORTIE, 'jour.json'), J)
ecrit_json(os.path.join(SORTIE, 'grille.json'), GR)
log('jour.json écrit', f'({os.path.getsize(os.path.join(SORTIE, "jour.json")) / 1e3:.0f} ko) ; grille.json', f'({os.path.getsize(os.path.join(SORTIE, "grille.json")) / 1e3:.0f} ko)')
log('une :', une); log('phrase :', phrase)
for n in neuf: log('neuf :', n['t'], '—', n['x'])
log(f'terminé en {time.time() - T0:.0f} s')
