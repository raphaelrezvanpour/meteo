"""Suivi des pollens en France : niveaux par ville et par plante, cartes, calendrier des saisons, textes du jour.
Source : Open-Meteo Air Quality (modèle CAMS Europe, prévisions horaires sur 4 jours), sans clé.
Sortie : dossier sortie_pollens/ (jour.json, cartes webp, cache/ avec l'historique qui s'accumule).
Essai hors ligne : python outils/pollens.py --synthetique
"""
import datetime as dt, json, math, os, sys, time
import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import griddata
from scipy.ndimage import gaussian_filter

T0 = time.time()
SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('POLLENS_SORTIE', 'sortie_pollens')
CACHE = os.path.join(SORTIE, 'cache')
os.makedirs(CACHE, exist_ok=True)
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

NB = ' '
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
def jm(d): return f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'
def ent(v): return f'{int(round(v)):,}'.replace(',', NB)

# ====================================================================== plantes mesurées par CAMS (Open-Meteo)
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
NIVEAUX = ['nul', 'faible', 'moyen', 'élevé', 'très élevé']
NIV_COUL = ['#E9E4D8', '#BFDDA0', '#F2D65C', '#F29A3E', '#D9452F']

def niveau(v, s):
    if v is None or not np.isfinite(v) or v < s[0]: return 0
    return 1 + sum(v >= x for x in s[1:])
def niveau_frac(v, s):
    """niveau continu (0 → 4) pour colorer les cartes en douceur, sur une échelle logarithmique entre les seuils"""
    v = np.asarray(v, 'f8'); b = np.log10(np.array((s[0] * .5,) + tuple(s), 'f8')); x = np.log10(np.maximum(v, 1e-3))
    return np.interp(x, b, [0, 1, 2, 3, 4])

# ====================================================================== calendrier des saisons en France (repères indicatifs)
# (nom, début (mois, jour), fin (mois, jour), pic (mois), où, allergisant, mesurée par la page)
CALENDRIER = [
    ('Cyprès', (1, 10), (4, 15), 2, 'surtout dans le Sud', 'fort', None),
    ('Noisetier', (1, 20), (3, 15), 2, 'partout', 'moyen', None),
    ('Aulne', (1, 25), (3, 31), 2, 'partout', 'moyen', 'aulne'),
    ('Frêne', (2, 25), (4, 30), 3, 'partout', 'fort', None),
    ('Charme', (3, 1), (4, 30), 4, 'partout', 'fort', None),
    ('Bouleau', (3, 15), (5, 15), 4, 'surtout au nord de la Loire et dans l’Est', 'fort', 'bouleau'),
    ('Platane', (3, 25), (5, 10), 4, 'en ville', 'moyen', None),
    ('Chêne', (4, 1), (5, 31), 4, 'partout', 'moyen', None),
    ('Pariétaire', (3, 15), (10, 15), 6, 'surtout autour de la Méditerranée', 'fort', None),
    ('Olivier', (4, 25), (6, 20), 5, 'autour de la Méditerranée', 'moyen', 'olivier'),
    ('Graminées', (4, 25), (7, 31), 6, 'partout', 'fort', 'graminees'),
    ('Plantain', (5, 1), (8, 31), 6, 'partout', 'moyen', None),
    ('Tilleul', (6, 1), (7, 20), 6, 'partout', 'faible', None),
    ('Armoise', (7, 10), (9, 20), 8, 'partout', 'moyen', 'armoise'),
    ('Ambroisie', (8, 1), (10, 15), 8, 'surtout dans la vallée du Rhône et le Centre', 'fort', 'ambroisie'),
]

# ====================================================================== villes (même liste que le site)
NOMS = {'nantes': 'Nantes', 'paris': 'Paris', 'lyon': 'Lyon', 'brest': 'Brest', 'marseille': 'Marseille', 'rennes': 'Rennes', 'cherbourg': 'Cherbourg',
        'lille': 'Lille', 'strasbourg': 'Strasbourg', 'dijon': 'Dijon', 'limoges': 'Limoges', 'bordeaux': 'Bordeaux', 'toulouse': 'Toulouse', 'nice': 'Nice',
        'ajaccio': 'Ajaccio', 'angers': 'Angers', 'tours': 'Tours', 'le-mans': 'Le Mans', 'caen': 'Caen', 'rouen': 'Rouen', 'le-havre': 'Le Havre',
        'amiens': 'Amiens', 'reims': 'Reims', 'metz': 'Metz', 'nancy': 'Nancy', 'mulhouse': 'Mulhouse', 'besancon': 'Besançon', 'orleans': 'Orléans',
        'bourges': 'Bourges', 'poitiers': 'Poitiers', 'la-rochelle': 'La Rochelle', 'clermont-ferrand': 'Clermont-Ferrand', 'saint-etienne': 'Saint-Étienne',
        'grenoble': 'Grenoble', 'chambery': 'Chambéry', 'annecy': 'Annecy', 'valence': 'Valence', 'avignon': 'Avignon', 'nimes': 'Nîmes',
        'montpellier': 'Montpellier', 'perpignan': 'Perpignan', 'toulon': 'Toulon', 'pau': 'Pau', 'biarritz': 'Biarritz', 'vannes': 'Vannes',
        'quimper': 'Quimper', 'saint-malo': 'Saint-Malo', 'saint-nazaire': 'Saint-Nazaire', 'bastia': 'Bastia'}
VILLES = [v for v in json.load(open('villes.json', encoding='utf-8'))]
for v in VILLES: v['nom'] = NOMS.get(v['id'], v['id'].replace('-', ' ').title())

# ====================================================================== cadre des cartes : celui des autres cartes du site (Mercator)
LON0, LON1, LAT_HAUT = -12.6, 9.9, 51.5
def my(la): return np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
def la_de_y(y): return np.degrees(2 * np.arctan(np.exp(np.radians(y))) - np.pi / 2)
Y_HAUT = my(LAT_HAUT); Y_BAS = Y_HAUT - (LON1 - LON0) * 6250 / 10000
LAT_BAS = float(la_de_y(Y_BAS))
def xy(la, lo):   # fractions 0–1 de l'image
    return round((lo - LON0) / (LON1 - LON0), 4), round(float((Y_HAUT - my(la)) / (Y_HAUT - Y_BAS)), 4)

# ====================================================================== dates (heure de Paris)
def paris_now():
    u = dt.datetime.now(dt.timezone.utc); y = u.year
    def dim(m): d = dt.datetime(y, m, 31, 1, tzinfo=dt.timezone.utc); return d - dt.timedelta(days=(d.weekday() + 1) % 7)
    return u + dt.timedelta(hours=2 if dim(3) <= u < dim(10) else 1)
NOW = paris_now(); AUJ = NOW.date()
JOURS_P = [AUJ + dt.timedelta(days=i) for i in range(-1, 4)]   # hier, aujourd'hui, +1, +2, +3
def nom_jour(d):
    k = (d - AUJ).days
    return {-1: 'hier', 0: 'aujourd’hui', 1: 'demain'}.get(k, JOURS[d.weekday()])

# ====================================================================== points de calcul : villes + grille terrestre
from global_land_mask import globe
PAS = float(os.environ.get('POLLENS_PAS', '0.45'))
gla = np.arange(41.0, 51.6, PAS); glo = np.arange(-5.4, 10.2, PAS)
GLA, GLO = np.meshgrid(gla, glo, indexing='ij')
TERRE = globe.is_land(GLA, GLO)
# un peu de mer autour des côtes pour que l'interpolation ne bave pas
from scipy.ndimage import binary_dilation
PTS = [(float(a), float(b)) for a, b in zip(GLA[binary_dilation(TERRE, iterations=1)], GLO[binary_dilation(TERRE, iterations=1)])]
log(f'{len(VILLES)} villes, {len(PTS)} points de grille (pas {PAS}°)')

# ====================================================================== téléchargement
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-pollens (github.com/raphaelrezvanpour/meteo)'
URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'
VARS = [p['var'] for p in PLANTES.values()]

def telecharge(points, lot=100):
    """renvoie (heures (list de str), tableau (points, variables, heures))"""
    out, heures = [], None
    for i in range(0, len(points), lot):
        pts = points[i:i + lot]
        prm = dict(latitude=','.join(f'{a:.3f}' for a, b in pts), longitude=','.join(f'{b:.3f}' for a, b in pts), hourly=','.join(VARS),
                   timezone='Europe/Paris', past_days=1, forecast_days=4, domains='cams_europe')
        err = None
        for e in range(5):
            try:
                r = SES.get(URL, params=prm, timeout=120)
                if r.status_code == 200: break
                err = f'HTTP {r.status_code} {r.text[:300]}'
                if r.status_code == 429: time.sleep(30 * (e + 1)); continue
            except Exception as ex: err = repr(ex)[:200]
            time.sleep(5 * (e + 1))
        else: raise RuntimeError(err)
        js = r.json(); js = js if isinstance(js, list) else [js]
        for o in js:
            h = o['hourly']; heures = heures or h['time']
            out.append([[np.nan if x is None else x for x in h.get(v, [None] * len(h['time']))] for v in VARS])
        time.sleep(1.5)
    return heures, np.array(out, 'f4')

def synthetique(points):
    """champs plausibles pour tester (bouleau au nord-est, graminées un peu partout, ambroisie vallée du Rhône)"""
    debut = dt.datetime.combine(JOURS_P[0], dt.time(0)); heures = [(debut + dt.timedelta(hours=k)).strftime('%Y-%m-%dT%H:00') for k in range(24 * 5)]
    rng = np.random.default_rng(int(AUJ.strftime('%j')))
    A = np.zeros((len(points), len(VARS), len(heures)), 'f4'); t = np.arange(len(heures)); jour = .55 + .45 * np.sin((t % 24 - 8) / 24 * 2 * np.pi)
    for i, (la, lo) in enumerate(points):
        bou = 260 * math.exp(-(((la - 49.5) / 1.6) ** 2 + ((lo - 5) / 2.5) ** 2)) * (.6 + .5 * np.tanh((t - 50) / 20))
        gra = 40 * math.exp(-(((la - 46.5) / 3) ** 2)) * (1 + .3 * np.sin(t / 30))
        amb = 35 * math.exp(-(((la - 45.2) / .8) ** 2 + ((lo - 4.8) / .7) ** 2)) * (t > 40)
        oli = 80 * math.exp(-(((la - 43.4) / .7) ** 2 + ((lo - 5.5) / 2) ** 2))
        A[i, 0] = 6 * jour; A[i, 1] = bou * jour; A[i, 2] = gra * jour; A[i, 3] = 2 * jour; A[i, 4] = oli * jour; A[i, 5] = amb * jour
    return heures, A * (1 + .15 * rng.standard_normal(A.shape)).clip(.5, 1.5)

TOUS = [(v['la'], v['lo']) for v in VILLES] + PTS
if SYNTH: HEURES, BRUT = synthetique(TOUS)
else: HEURES, BRUT = telecharge(TOUS)
log('données reçues :', BRUT.shape, 'heures', HEURES[0], '→', HEURES[-1], '; valeurs présentes', f'{np.isfinite(BRUT).mean():.0%}')
DISPO = bool(np.isfinite(BRUT).any())
BRUT = np.nan_to_num(BRUT, nan=0.0).clip(0, None)
NV = len(VILLES); BV, BG = BRUT[:NV], BRUT[NV:]

# moyennes journalières (jours de Paris)
JH = np.array([dt.date.fromisoformat(h[:10]) for h in HEURES])
def moy_jour(A, d):
    m = JH == d
    return A[..., m].mean(-1) if m.any() else np.full(A.shape[:-1], np.nan, 'f4')
DJ = {d: (moy_jour(BV, d), moy_jour(BG, d)) for d in JOURS_P}   # d → (villes × plantes, grille × plantes)
KP = list(PLANTES)

# ====================================================================== cartes
from scipy.interpolate import RegularGridInterpolator
CONT = None
try: CONT = json.load(open('site/img/contours.json', encoding='utf-8'))
except Exception as e: log('pas de contours :', e)
def chemins(d):
    """chemin SVG « M x y l dx dy … » (unités 10000 × 6250) → liste de polylignes"""
    out, cur, x, y, tok = [], None, 0, 0, []
    import re
    for cmd, args in re.findall(r'([MmLl])([^MmLl]*)', d):
        n = [float(t) for t in re.findall(r'-?\d+(?:\.\d+)?', args)]
        for j in range(0, len(n) - 1, 2):
            if cmd in 'Mm' and j == 0:
                x, y = (n[0], n[1]) if cmd == 'M' else (x + n[0], y + n[1]); cur = [(x, y)]; out.append(cur)
            elif cmd in 'Ll' or cmd in 'Mm':
                x, y = (n[j], n[j + 1]) if cmd in 'LM' else (x + n[j], y + n[j + 1]); cur.append((x, y))
    return out
LIGNES = {k: chemins(CONT[k]) for k in ('pays', 'dep')} if CONT else {}

FONDS = {}
def fond(W, H):
    """mer, terres et masque terre pour une taille donnée (calculé une fois)"""
    if (W, H) in FONDS: return FONDS[(W, H)]
    yy = Y_HAUT - (np.arange(H) + .5) / H * (Y_HAUT - Y_BAS); LA = la_de_y(yy); LO = LON0 + (np.arange(W) + .5) / W * (LON1 - LON0)
    LA2, LO2 = np.meshgrid(LA, LO, indexing='ij'); terre = globe.is_land(LA2, LO2)
    FONDS[(W, H)] = (LA2, LO2, terre); return FONDS[(W, H)]

def hex2(c): return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], 'f4')
PAL = np.array([hex2(c) for c in NIV_COUL])
MER, TER = hex2('#DCE6EE'), hex2('#F5F0E6')
def couleur_niv(f):
    """niveau continu 0–4 → RVB (interpolé entre les 5 couleurs) et opacité (0 sous « faible »)"""
    f = np.clip(f, 0, 4); i = np.floor(f).astype(int).clip(0, 3); t = (f - i)[..., None]
    rgb = PAL[i] * (1 - t) + PAL[i + 1] * t; a = np.clip(f - .35, 0, 1) * .88
    return rgb, a

def champ_image(vals_grille, W, H, s):
    """valeurs aux points de grille → niveau continu sur l'image (Mercator du site)"""
    LA2, LO2, terre = fond(W, H)
    pts = np.array([(my(a), b) for a, b in PTS])
    z = griddata(pts, vals_grille, (my(LA2), LO2), method='linear')
    z = np.where(np.isfinite(z), z, griddata(pts, vals_grille, (my(LA2), LO2), method='nearest'))
    z = gaussian_filter(z, max(1, W / 400))
    return niveau_frac(z, s), terre

def dessine(f, terre, W, H, fichier, titre=None):
    rgb, a = couleur_niv(f); a = a * terre
    base = np.where(terre[..., None], TER, MER)
    img = base * (1 - a[..., None]) + rgb * a[..., None]
    im = Image.fromarray(img.round().clip(0, 255).astype('uint8'), 'RGB')
    if LIGNES:   # frontières (dessinées à 2× puis réduites : traits doux)
        S = 2; big = im.resize((W * S, H * S), Image.BILINEAR); dr = ImageDraw.Draw(big, 'RGBA'); k = W * S / 10000
        for poly in LIGNES['dep']: dr.line([(x * k, y * k) for x, y in poly], fill=(60, 70, 90, 60), width=max(1, round(S * W / 1400)))
        for poly in LIGNES['pays']: dr.line([(x * k, y * k) for x, y in poly], fill=(40, 50, 70, 170), width=max(1, round(S * 1.6 * W / 1000)))
        im = big.resize((W, H), Image.LANCZOS)
    im.save(os.path.join(SORTIE, fichier), quality=82, method=5)
    return os.path.getsize(os.path.join(SORTIE, fichier))

for f in os.listdir(SORTIE):
    if f.endswith('.webp'): os.remove(os.path.join(SORTIE, f))
CARTES, TAILLE = {}, 0
W1, H1, WHD, HHD, WA, HA = 1000, 625, 2000, 1250, 800, 500
for kp, p in PLANTES.items():
    CARTES[kp] = []
    for d in JOURS_P[1:]:
        f, terre = champ_image(DJ[d][1][:, KP.index(kp)], W1, H1, p['s'])
        nom = f'{kp}_{d:%Y%m%d}.webp'; TAILLE += dessine(f, terre, W1, H1, nom); CARTES[kp].append(nom)
    f, terre = champ_image(DJ[AUJ][1][:, KP.index(kp)], WHD, HHD, p['s']); TAILLE += dessine(f, terre, WHD, HHD, f'{kp}_hd.webp')
log('cartes par plante :', len(CARTES) * 5, f'{TAILLE / 1e6:.2f} Mo')

# carte « toutes plantes » : le niveau le plus fort, toutes les 6 h sur 4 jours (animation) + jours + HD
def niv_max_grille(vals):   # vals : grille × plantes
    return np.max([niveau_frac(vals[:, i], PLANTES[k]['s']) for i, k in enumerate(KP)], axis=0)
def champ_niv(niv_grille, W, H):
    LA2, LO2, terre = fond(W, H); pts = np.array([(my(a), b) for a, b in PTS])
    z = griddata(pts, niv_grille, (my(LA2), LO2), method='linear'); z = np.where(np.isfinite(z), z, griddata(pts, niv_grille, (my(LA2), LO2), method='nearest'))
    return gaussian_filter(z, max(1, W / 400)), terre
ANIM = []
for k in range(0, len(HEURES), 6):
    h = dt.datetime.fromisoformat(HEURES[k])
    if h.date() < AUJ: continue
    blk = BG[:, :, k:k + 6].mean(-1); z, terre = champ_niv(niv_max_grille(blk), WA, HA)
    nom = f'toutes_{h:%Y%m%d%H}.webp'; TAILLE += dessine(z, terre, WA, HA, nom); ANIM.append(dict(f=nom, t=h.strftime('%Y-%m-%dT%H:00')))
TOUTES = []
for d in JOURS_P[1:]:
    z, terre = champ_niv(niv_max_grille(DJ[d][1]), W1, H1); nom = f'toutes_{d:%Y%m%d}.webp'; TAILLE += dessine(z, terre, W1, H1, nom); TOUTES.append(nom)
z, terre = champ_niv(niv_max_grille(DJ[AUJ][1]), WHD, HHD); TAILLE += dessine(z, terre, WHD, HHD, 'toutes_hd.webp')
log('toutes les cartes :', f'{TAILLE / 1e6:.2f} Mo')

# ====================================================================== villes : niveaux, pics, plante dominante
ALL_RANG = {'fort': 3, 'moyen': 2, 'faible': 1}
def niv_v(i, kp, d): return niveau(float(DJ[d][0][i, KP.index(kp)]), PLANTES[kp]['s'])
VJ = []
for i, v in enumerate(VILLES):
    o = dict(id=v['id'], nom=v['nom'], la=v['la'], lo=v['lo']); o['x'], o['y'] = xy(v['la'], v['lo'])
    o['plantes'] = {}
    for kp in KP:
        vals = [float(DJ[d][0][i, KP.index(kp)]) for d in JOURS_P]
        nivs = [niveau(x, PLANTES[kp]['s']) for x in vals]
        o['plantes'][kp] = dict(v=round(vals[1], 1), niv=nivs[1], hier=nivs[0], j=nivs[1:], vj=[round(x, 1) for x in vals[1:]])
    o['niv'] = max(o['plantes'][k]['niv'] for k in KP)
    dom = max(KP, key=lambda k: (o['plantes'][k]['niv'], ALL_RANG[PLANTES[k]['allerg']], o['plantes'][k]['v']))
    o['dominante'] = dom if o['niv'] > 0 else None
    # pic à venir : le jour (aujourd'hui → +3) où le niveau le plus fort est atteint, s'il dépasse aujourd'hui
    best = max(range(4), key=lambda j: (max(o['plantes'][k]['j'][j] for k in KP), -j))
    nb = max(o['plantes'][k]['j'][best] for k in KP)
    if nb >= 2 and best > 0 and nb > o['niv']:
        kp = max(KP, key=lambda k: (o['plantes'][k]['j'][best], o['plantes'][k]['vj'][best]))
        o['pic'] = dict(jour=JOURS_P[1 + best].isoformat(), nom_jour=nom_jour(JOURS_P[1 + best]), plante=kp, niv=nb)
    else: o['pic'] = None
    VJ.append(o)

# ====================================================================== historique (s'accumule sur la branche)
HIST_F = os.path.join(CACHE, 'historique.json')
try: HIST = json.load(open(HIST_F, encoding='utf-8'))
except Exception: HIST = {}
RES = {}
for kp in KP:
    nivs = [o['plantes'][kp]['niv'] for o in VJ]
    RES[kp] = dict(moy=round(float(np.mean([o['plantes'][kp]['v'] for o in VJ])), 2), max=max(nivs), villes_moyen_plus=sum(n >= 2 for n in nivs),
                   villes_eleve_plus=sum(n >= 3 for n in nivs))
HIST[AUJ.isoformat()] = dict(plantes=RES, villes={o['id']: o['niv'] for o in VJ}, dispo=DISPO)
HIST = dict(sorted(HIST.items())[-800:])
json.dump(HIST, open(HIST_F, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
VEILLE = HIST.get((AUJ - dt.timedelta(days=1)).isoformat())
# jours de l'année avec au moins une ville à « élevé » ou plus
ANNEE = [k for k, h in HIST.items() if k.startswith(str(AUJ.year)) and max(h['villes'].values() or [0]) >= 3]
log('historique :', len(HIST), 'jours ; cette année, jours avec une ville à « élevé » :', len(ANNEE))

# ====================================================================== calendrier : ce qui est en saison, ce qui arrive
def date_an(md, an): return dt.date(an, *md)
def en_saison(c, d):
    deb, fin = date_an(c[1], d.year), date_an(c[2], d.year)
    return deb <= d <= fin
def prochaine(c, d):
    deb = date_an(c[1], d.year)
    return deb if deb >= d else date_an(c[1], d.year + 1)
CAL = []
for c in CALENDRIER:
    CAL.append(dict(nom=c[0], debut=f'{c[1][0]:02d}-{c[1][1]:02d}', fin=f'{c[2][0]:02d}-{c[2][1]:02d}', pic=c[3], ou=c[4], allerg=c[5], mesure=c[6],
                    en_saison=en_saison(c, AUJ), dans_jours=None if en_saison(c, AUJ) else (prochaine(c, AUJ) - AUJ).days))
ARRIVENT = sorted([c for c in CAL if not c['en_saison']], key=lambda c: c['dans_jours'])
EN_SAISON = [c for c in CAL if c['en_saison']]
def quand(jours):
    if jours <= 1: return 'demain'
    if jours < 14: return f'dans {jours} jours'
    if jours < 60: return f'dans {round(jours / 7)} semaines'
    return f'dans {round(jours / 30)} mois'
def periode(md):
    m, j = md; q = 'début' if j <= 7 else 'mi-' if j <= 20 else 'fin'
    return (f'{q} {MOIS[m - 1]}' if q != 'mi-' else f'mi-{MOIS[m - 1]}')

# ====================================================================== textes du jour
ACTIF = [kp for kp in KP if RES[kp]['max'] >= 1]
FORT = sorted([kp for kp in KP if RES[kp]['villes_moyen_plus']], key=lambda k: (-RES[k]['villes_eleve_plus'], -RES[k]['villes_moyen_plus']))
def villes_de(kp, nmin, n=3):
    L = sorted([o for o in VJ if o['plantes'][kp]['niv'] >= nmin], key=lambda o: -o['plantes'][kp]['v'])
    return [o['nom'] for o in L[:n]], len(L)
def liste(noms):
    return noms[0] if len(noms) == 1 else ', '.join(noms[:-1]) + ' et ' + noms[-1]
PICS = [o for o in VJ if o['pic']]
p1 = ARRIVENT[0] if ARRIVENT else None
ARTC = {'Cyprès': 'le cyprès', 'Noisetier': 'le noisetier', 'Aulne': 'l’aulne', 'Frêne': 'le frêne', 'Charme': 'le charme', 'Bouleau': 'le bouleau', 'Platane': 'le platane', 'Chêne': 'le chêne', 'Pariétaire': 'la pariétaire', 'Olivier': 'l’olivier', 'Graminées': 'les graminées', 'Plantain': 'le plantain', 'Tilleul': 'le tilleul', 'Armoise': 'l’armoise', 'Ambroisie': 'l’ambroisie'}
prochains = [c for c in ARRIVENT if p1 and c['dans_jours'] - p1['dans_jours'] <= 12][:3]

une, phrase, note = None, None, None
if FORT:
    kp = FORT[0]; nmin = 3 if RES[kp]['villes_eleve_plus'] else 2; nv, nb = villes_de(kp, nmin)
    mot = 'élevé' if nmin == 3 else 'moyen'
    une = f'{PLANTES[kp]["nom"]} : risque {mot} ' + (f'à {liste(nv)}' if nb <= 3 else 'presque partout en France' if nb >= 35 else f'dans {nb} villes, dont {liste(nv[:2])}')
    top = max(VJ, key=lambda o: o['plantes'][kp]['v'])
    note = dict(txt=f'{PLANTES[kp]["nom"]} : {NIVEAUX[top["plantes"][kp]["niv"]]} à {top["nom"]}', x=top['x'], y=top['y'], plante=kp)
    autres = [PLANTES[k]['art'] for k in FORT[1:3]]
    pl = PLANTES[kp]['art'].startswith('les')
    phrase = f'{PLANTES[kp]["art"].capitalize()} {"dominent" if pl else "domine"} aujourd’hui' + (f' ; {liste(autres)} {"sont" if len(autres) > 1 or autres[0].startswith("les") else "est"} aussi {"présents" if len(autres) > 1 or autres[0].startswith("les") else "présent"}' if autres else '') + '.'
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
    phrase = 'Les niveaux restent faibles partout : une journée tranquille pour les allergiques.'
else:
    if prochains:
        noms = [ARTC.get(c['nom'], c['nom'].lower()) for c in prochains]
        une = f'Pas de pollens dans l’air : {liste(noms)} {"arrivent" if len(noms) > 1 or noms[0].startswith("les") else "arrive"} {quand(p1["dans_jours"])}'
        ou = f' ({p1["ou"]})' if p1['ou'] != 'partout' else ''
        phrase = (f'C’est la pause de l’hiver pour les allergiques. Les premiers pollens de l’année, ceux {"de " + ARTC.get(p1["nom"], p1["nom"].lower()) if not ARTC.get(p1["nom"], "").startswith("le ") else "du " + p1["nom"].lower()}{ou}, '
                  f'arrivent en général {periode(next(c for c in CALENDRIER if c[0] == p1["nom"])[1])}.')
    else:
        une = 'Pas de pollens dans l’air aujourd’hui'
        phrase = 'Aucune plante allergisante ne pollinise en ce moment en France.'
if not DISPO and not SYNTH:
    phrase = (phrase or '') + ' Le modèle européen ne publie pas de prévision de pollens hors saison : les cartes restent vides.'

# quoi de neuf depuis hier
neuf = []
if VEILLE:
    for kp in KP:
        a, b = VEILLE['plantes'].get(kp, {}).get('max', 0), RES[kp]['max']
        if b > a and b >= 1: neuf.append(dict(t=f'{PLANTES[kp]["nom"]} : {"apparition" if a == 0 else "en hausse"}', x=f'Jusqu’au niveau « {NIVEAUX[b]} » ({liste(villes_de(kp, b, 2)[0])})', c=NIV_COUL[b], plante=kp))
        elif b < a: neuf.append(dict(t=f'{PLANTES[kp]["nom"]} : en baisse', x=f'Au plus « {NIVEAUX[b]} » aujourd’hui, contre « {NIVEAUX[a]} » hier', c='#6E9BC9', plante=kp))
    monte = [o['nom'] for o in VJ if o['niv'] > VEILLE['villes'].get(o['id'], o['niv'])]
    if len(monte) >= 3: neuf.append(dict(t=f'{len(monte)} villes en hausse', x=liste(monte[:3]) + (' et d’autres' if len(monte) > 3 else ''), c=NIV_COUL[2], plante=None))
for o in sorted(PICS, key=lambda o: -o['pic']['niv'])[:1]:
    neuf.append(dict(t=f'Pic attendu {o["pic"]["nom_jour"]}', x=f'{PLANTES[o["pic"]["plante"]]["nom"]} « {NIVEAUX[o["pic"]["niv"]]} » à {o["nom"]}', c=NIV_COUL[o['pic']['niv']], plante=o['pic']['plante']))
if not neuf:
    if p1: neuf.append(dict(t='Rien de neuf : saison au repos', x=f'Prochaine plante : {ARTC.get(p1["nom"], p1["nom"].lower())}, {quand(p1["dans_jours"])}', c=NIV_COUL[0], plante=None))
    else: neuf.append(dict(t='Pas de changement depuis hier', x='Les niveaux restent les mêmes', c=NIV_COUL[0], plante=None))
neuf = neuf[:3]

# ====================================================================== jour.json
classement = sorted([o for o in VJ if o['niv'] > 0], key=lambda o: (-o['niv'], -max(o['plantes'][k]['v'] for k in KP)))
J = {
    'date': AUJ.isoformat(), 'maj': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'dispo': DISPO, 'synthetique': SYNTH,
    'une': dict(titre=une, texte=phrase, **({'note': note['txt'], 'x': note['x'], 'y': note['y'], 'plante': note['plante']} if note else {})),
    'niveaux': [dict(n=i, nom=n, c=c) for i, (n, c) in enumerate(zip(NIVEAUX, NIV_COUL))],
    'plantes': {k: dict(nom=p['nom'], type=p['type'], allerg=p['allerg'], seuils=list(p['s']), unite='grains/m³', couleur=p['couleur'],
                        max=RES[k]['max'], villes_moyen_plus=RES[k]['villes_moyen_plus'], villes_eleve_plus=RES[k]['villes_eleve_plus'], moyenne_villes=RES[k]['moy'],
                        cartes=[dict(jour=d.isoformat(), nom_jour=nom_jour(d), f=f) for d, f in zip(JOURS_P[1:], CARTES[k])], carte_hd=f'{k}_hd.webp')
                for k, p in PLANTES.items()},
    'toutes': dict(cartes=[dict(jour=d.isoformat(), nom_jour=nom_jour(d), f=f) for d, f in zip(JOURS_P[1:], TOUTES)], carte_hd='toutes_hd.webp', anim=ANIM),
    'cadre': dict(proj='mercator', lon0=LON0, lon1=LON1, lat_haut=LAT_HAUT, lat_bas=round(LAT_BAS, 4), taille=[W1, H1], taille_hd=[WHD, HHD], taille_anim=[WA, HA],
                  contours='img/contours.json (unités 10000 × 6250, même cadre)'),
    'villes': VJ,
    'classement': [dict(id=o['id'], nom=o['nom'], niv=o['niv'], dominante=o['dominante']) for o in classement[:10]],
    'neuf': neuf,
    'calendrier': dict(en_saison=[c['nom'] for c in EN_SAISON], arrivent=[dict(nom=c['nom'], dans_jours=c['dans_jours'], quand=quand(c['dans_jours'])) for c in ARRIVENT[:4]], plantes=CAL),
    'annee': dict(jours_eleve=len(ANNEE), depuis=min(HIST) if HIST else None),
    'sources': ('Prévisions de pollens : Copernicus Atmosphere Monitoring Service (CAMS, modèle européen), via Open-Meteo (open-meteo.com, CC BY 4.0). '
                'Seuils des niveaux : repères indicatifs (grains/m³, moyenne de la journée). Calendrier des saisons : repères usuels en France ; '
                'pour les mesures de terrain, voir le Réseau national de surveillance aérobiologique (RNSA, pollens.fr).'),
}
json.dump(J, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
log('jour.json écrit ; une :', une)
log('phrase :', phrase)
for n in neuf: log('neuf :', n['t'], '—', n['x'])
log(f'terminé en {time.time() - T0:.0f} s ; dossier {sum(os.path.getsize(os.path.join(SORTIE, f)) for f in os.listdir(SORTIE) if f.endswith(".webp")) / 1e6:.2f} Mo de cartes')
