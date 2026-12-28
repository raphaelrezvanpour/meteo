"""Buts de balade et de randonnée des massifs français (OpenStreetMap, ODbL) -> site/complements/buts.json, lu par la page Montagne (« Où aller », Rando).
Lacs, cascades, refuges et cabanes, belvédères, cols et sommets nommés, à 600 m d'altitude au moins (1 000 m pour les sommets), et seulement ceux qu'un sentier ou un
chemin dessert (à 70 m au plus) sans être classé plus difficile que « randonnée en montagne » (sac_scale) : pas d'aiguille ni de lac sans accès à pied.
[nom, type, altitude, lat, lon] ; types : l lac, c cascade, r refuge, b belvédère, s sommet, k col. Pour un lac, le point est celui du sentier le plus proche du lac.
Les cols et sommets déjà connus du site gardent leurs coordonnées (même adresse de page). Une fois par an environ (.github/workflows/buts.yml)."""
import collections, io, json, math, os, re, sys, time, unicodedata, concurrent.futures as cf
import numpy as np, requests
from PIL import Image
# carreaux d'un demi-degré à un degré couvrant les massifs (S, O, N, E)
ZONES = [(43.6, 5.2, 46.6, 7.8), (42.2, -1.8, 43.4, 3.2), (43.4, 1.8, 46.4, 4.8), (45.6, 5.0, 47.5, 7.2), (47.5, 6.4, 49.0, 7.8), (41.3, 8.5, 43.1, 9.7)]
PAS = .5; T = set()
for s, o, n, e in ZONES:
    for i in range(math.floor(s / PAS), math.ceil(n / PAS)):
        for j in range(math.floor(o / PAS), math.ceil(e / PAS)): T.add((i * PAS, j * PAS))
T = sorted(T); print(len(T), 'carreaux', flush=True)
U = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
def demande(c, k0=0):
    s, o = c; q = f'''[out:json][timeout:240][bbox:{s},{o},{s + PAS},{o + PAS}];
(node["natural"~"^(peak|volcano)$"]["name"];node["mountain_pass"="yes"]["name"];node["natural"="saddle"]["name"];
nwr["natural"="water"]["name"]["access"!~"^(private|no)$"];nwr["waterway"="waterfall"]["name"];
nwr["tourism"~"^(alpine_hut|wilderness_hut)$"]["name"];nwr["tourism"="viewpoint"]["name"];)->.b;
.b out tags center;
way["highway"~"^(path|footway|track|steps|bridleway)$"]["access"!~"^(private|no)$"](around.b:70);out tags geom;'''
    for k in range(9):
        u = U[(k + k0) % 3]
        try:
            r = requests.post(u, data={'data': q}, timeout=300, headers={'User-Agent': 'embelliemeteo.com (buts de rando)'}); j = r.json()
            if 'elements' not in j or j.get('remark'): raise RuntimeError(str(j.get('remark'))[:150])
            return c, j['elements']
        except Exception as e: print('overpass', c, u[8:30], repr(e)[:120], flush=True); time.sleep(8 + 6 * k)
    return c, None
SAC = {'strolling': 0, 'hiking': 1, 'mountain_hiking': 2, 'demanding_mountain_hiking': 3, 'alpine_hiking': 4, 'demanding_alpine_hiking': 5, 'difficult_alpine_hiking': 6}
GEN = re.compile(r'^(point de vue|belv[ée]d[èe]re|table d.orientation|panorama|vue|viewpoint|cascade|lac|refuge|cabane|abri|[ée]tang|mare|gouille)s?( panoramique)?$', re.I)
PASLAC = re.compile(r'(bassin|retenue collinaire|piscine|station|[ée]puration|lagune|carri[èe]re|gravi[èe]re|canal|rivi[èe]re|\bl[ae]? ?(rh[ôo]ne|is[èe]re|durance|loire|allier)\b|r[ée]serve|b[ée]al|\bruisseau|\btorrent|p[êe]che|baignade|plan d.eau de loisir)', re.I)
def num(s):
    try: return float(str(s).replace(',', '.').split()[0].rstrip('m'))
    except Exception: return None
def genre(t):
    n = t['name'].strip()
    if len(n) < 3 or GEN.match(n): return None
    if t.get('natural') in ('peak', 'volcano'): return 's'
    if t.get('mountain_pass') == 'yes' or t.get('natural') == 'saddle': return 'k'
    if t.get('waterway') == 'waterfall': return 'c'
    if t.get('tourism') in ('alpine_hut', 'wilderness_hut'): return None if t.get('access') in ('private', 'no') else 'r'
    if t.get('tourism') == 'viewpoint': return 'b'
    if t.get('natural') == 'water': return None if t.get('water') in ('river', 'canal', 'stream_pool', 'wastewater', 'basin', 'pool', 'moat', 'oxbow', 'rapids', 'ditch') or PASLAC.search(n) else 'l'
P, VU, manque = [], set(), []; t0 = time.time()
with cf.ThreadPoolExecutor(3) as ex:
    for i, (c, E) in enumerate(ex.map(lambda a: demande(a[1], a[0]), list(enumerate(T)))):
        if E is None: manque.append(c); continue
        G = [e for e in E if not (e['type'] == 'way' and 'geometry' in e)]; W = [e for e in E if e['type'] == 'way' and 'geometry' in e]
        seg = []; 
        for w in W:
            t = w.get('tags', {}); d = SAC.get(t.get('sac_scale'), 0)
            if t.get('trail_visibility') in ('no', 'horrible'): d = max(d, 4)
            for g in w['geometry']:
                if g: seg.append((g['lat'], g['lon'], d))
            # points tous les 40 m environ entre deux sommets de la ligne
            gg = [g for g in w['geometry'] if g]
            for a, b in zip(gg, gg[1:]):
                m = math.hypot((a['lat'] - b['lat']) * 111320, (a['lon'] - b['lon']) * 78000); k = int(m // 40)
                for q in range(1, k + 1): seg.append((a['lat'] + (b['lat'] - a['lat']) * q / (k + 1), a['lon'] + (b['lon'] - a['lon']) * q / (k + 1), d))
        if not seg: continue
        S = np.array(seg); 
        for e in G:
            t = e.get('tags', {}); 
            if 'name' not in t or (e['type'], e['id']) in VU: continue
            VU.add((e['type'], e['id'])); g = genre(t)
            if not g: continue
            la, lo = (e['lat'], e['lon']) if 'lat' in e else (e.get('center', {}).get('lat'), e.get('center', {}).get('lon'))
            if la is None: continue
            dx = np.hypot((S[:, 0] - la) * 111320, (S[:, 1] - lo) * 111320 * math.cos(math.radians(la))); 
            R = 75 if e['type'] == 'node' else 900 if g == 'l' else 150   # lac : son centre peut être loin de la rive
            pres = dx <= R
            if not pres.any() or S[pres, 2].min() > 2: continue
            if g == 'l' and e['type'] != 'node': q = int(np.argmin(np.where(S[:, 2] <= 2, dx, 1e9))); la, lo = float(S[q, 0]), float(S[q, 1])
            P.append([t['name'].strip(), g, num(t.get('ele')), round(la, 4), round(lo, 4)])
        if i % 20 == 0: print(i, c, len(P), round(time.time() - t0), 's', flush=True)
print(len(P), 'lieux desservis par un sentier ; carreaux manquants :', manque, flush=True)
if len(manque) > 3: sys.exit('trop de carreaux manquants')
# relief au zoom 12 (environ 27 m par pixel) : contrôle ou remplace l'altitude écrite
Z = 12; N = 2 ** Z * 256
def px(la, lo): return (lo + 180) / 360 * N, (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * N
def tuile(k):
    for q in range(4):
        try: a = np.asarray(Image.open(io.BytesIO(requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{k[0]}/{k[1]}.png', timeout=60).content)).convert('RGB'), 'f4'); return k, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        except Exception: time.sleep(2)
    return k, None
K = collections.defaultdict(list)
for p in P: X, Y = px(p[3], p[4]); K[(int(X) // 256, int(Y) // 256)].append((p, int(X) % 256, int(Y) % 256))
with cf.ThreadPoolExecutor(12) as ex:
    for k, a in ex.map(tuile, list(K)):
        for p, x, y in K[k]:
            z = None if a is None else float(a[max(0, y - 1):y + 2, max(0, x - 1):x + 2].max() if p[1] == 's' else a[y, x])
            if z is not None and (p[2] is None or abs(p[2] - z) > 80): p[2] = z
P = [p for p in P if p[2] is not None and p[2] >= (1000 if p[1] == 's' else 600)]
# France seulement (commune la plus proche à moins de 9 km, et pas plus proche d'un lieu étranger connu) ; coordonnées du site pour les cols et sommets déjà connus
CO = json.load(open('site/communes.json')); cl = np.array([[c[3], c[4]] for c in CO])
sl = lambda s: re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).strip('-')
C = collections.defaultdict(list)
for f in ('site/sommets.json', 'site/complements/sommets-bas.json'):
    for s in json.load(open(f)): C[sl(s[0])].append(s)
ET = []
for f in ('ch', 'be', 'lu'):
    try:
        d = json.load(open(f'site/complements/{f}.json')); L = d if isinstance(d, list) else sum([v for v in d.values() if isinstance(v, list)], [])
        for x in L:
            v = [q for q in x if isinstance(q, float)] if isinstance(x, list) else []
            for a, b in zip(v, v[1:]):
                if 41 < a < 52 and 2 < b < 11: ET.append((a, b)); break
    except Exception as e: print(f, repr(e)[:100])
print(len(ET), 'lieux étrangers pour écarter la Suisse'); ET = np.array(ET) if ET else np.zeros((0, 2))
V = []; fr = 0; P.sort(key=lambda p: ({'l': 0, 'r': 1, 'c': 2, 'b': 3, 's': 4, 'k': 5}[p[1]], -p[2])); DEJ = collections.defaultdict(list)
for n, g, z, la, lo in P:
    m = math.cos(math.radians(la)); d = np.hypot(cl[:, 0] - la, (cl[:, 1] - lo) * m).min() * 111
    if d > 9: continue
    if g in 'sk':
        ty = 'sommet' if g == 's' else 'col'; b = [s for s in C.get(sl(n), []) if s[1] == ty and math.hypot((s[3] - la) * 111, (s[4] - lo) * 111 * m) < 1]
        if b: n, z, la, lo = b[0][0], b[0][2], b[0][3], b[0][4]; fr += 1
        else: continue   # la liste du site (France seulement) fait foi pour les cols et les sommets
    elif len(ET) and np.hypot(ET[:, 0] - la, (ET[:, 1] - lo) * m).min() * 111 < min(d, 3): continue
    k = sl(n)
    if any(math.hypot((a - la) * 111, (b - lo) * 111 * m) < (1.5 if g == 'l' else .8) for a, b in DEJ[k]): continue
    DEJ[k].append((la, lo)); V.append([n, g, int(round(z)), la, lo])
print(len(V), 'buts :', collections.Counter(v[1] for v in V), ';', fr, 'cols et sommets reliés à leur page')
os.makedirs('sortie', exist_ok=True); json.dump(V, open('sortie/buts.json', 'w'), ensure_ascii=False, separators=(',', ':'))
for v in V:
    if math.hypot((v[3] - 45.3425) * 111, (v[4] - 5.8157) * 78) < 12: print(v)
