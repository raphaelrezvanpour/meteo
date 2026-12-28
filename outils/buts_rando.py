"""Buts de balade et de randonnée des massifs français (OpenStreetMap, ODbL, extraits régionaux de Geofabrik) -> sortie/buts.json (site/buts.json), lu par la page
Montagne (« Où aller », Rando). Lacs, cascades, refuges et cabanes, belvédères, cols et sommets nommés, à 600 m d'altitude au moins (1 000 m pour les sommets),
SEULEMENT ceux qu'on atteint à pied par des sentiers depuis une route ouverte aux voitures, sans passage classé plus difficile que « randonnée en montagne »
(sac_scale). Le départ est le point de route qui demande le moins d'effort en suivant les vrais sentiers (100 m de montée comptent comme 1 km) ; distance et
montée sont celles de ce chemin, à l'aller. Écartés : moins de 300 m à pied (au bord de la route), plus de 9 km ou plus de 1 100 m de montée.
[nom, type, altitude, lat, lon, lat du départ, lon du départ, distance à pied (m), montée cumulée (m), altitude du départ] ; types : l lac, c cascade, r refuge,
b belvédère, s sommet, k col. Les cols et sommets connus du site gardent leurs coordonnées (même page). Une fois par an environ (.github/workflows/buts.yml)."""
import array, collections, io, json, math, os, re, subprocess, sys, time, unicodedata, concurrent.futures as cf
import numpy as np, osmium, requests
from PIL import Image
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
REG = 'corse rhone-alpes provence-alpes-cote-d-azur languedoc-roussillon midi-pyrenees aquitaine auvergne limousin franche-comte alsace lorraine'.split()
if os.environ.get('REGIONS'): REG = os.environ['REGIONS'].split()
SAC = {'strolling': 0, 'hiking': 1, 'mountain_hiking': 2, 'demanding_mountain_hiking': 3, 'alpine_hiking': 4, 'demanding_alpine_hiking': 5, 'difficult_alpine_hiking': 6}
GEN = re.compile(r'^(point de vue|belv[ée]d[èe]re|table d.orientation|panorama|vue|viewpoint|cascade|lac|refuge|cabane|abri|[ée]tang|mare|gouille|chalet)s?( panoramique)?$', re.I)
PASLAC = re.compile(r"(bassin|retenue|piscine|[ée]puration|lagun|carri[èe]re|gravi[èe]re|canal|rivi[èe]re|r[ée]servoir|b[ée]al\b|ruisseau|torrent|fleuve|p[êe]che|pisciculture|baignade|^(le |la |l')?(rh[ôo]ne|is[èe]re|durance|loire|allier|ain|arve|drac|verdon)$)", re.I)
PASBUT = re.compile(r"(ancienne gare|barrage du|barrage de|parking|aire de|chevaux|sans nom|observation des|t[ée]l[ée]ph[ée]rique|t[ée]l[ée]cabine|webcam|^sur l|local hors|mirador de chasse|aff[ûu]t|canyon)", re.I)
VOIT = {'motorway_link': 0, 'trunk': 1, 'trunk_link': 1, 'primary': 1, 'primary_link': 1, 'secondary': 1, 'secondary_link': 1, 'tertiary': 1, 'tertiary_link': 1, 'unclassified': 1, 'residential': 1, 'living_street': 1, 'service': 1}
PIED = {'path', 'footway', 'track', 'steps', 'bridleway', 'cycleway', 'pedestrian'}
def num(s):
    try: return float(str(s).replace(',', '.').split()[0].rstrip('m'))
    except Exception: return None
def genre(t):
    n = (t.get('name') or '').strip()
    if len(n) < 3 or GEN.match(n): return None
    if t.get('natural') in ('peak', 'volcano'): return 's'
    if t.get('mountain_pass') == 'yes' or t.get('natural') == 'saddle': return 'k'
    if t.get('waterway') == 'waterfall': return 'c'
    if t.get('tourism') in ('alpine_hut', 'wilderness_hut'): return None if t.get('access') in ('private', 'no') else 'r'
    if t.get('tourism') == 'viewpoint': return 'b'
    if t.get('natural') == 'water': return None if t.get('access') in ('private', 'no') or t.get('water') in ('river', 'canal', 'stream_pool', 'wastewater', 'basin', 'pool', 'moat', 'rapids', 'ditch') or PASLAC.search(n) else 'l'
sl = lambda s: re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).strip('-')
# ---- relief au zoom 12 (environ 27 m par pixel)
Z = 12; N = 2 ** Z * 256; DEM = {}
def pxy(la, lo): return (lo + 180) / 360 * N, (1 - np.log(np.tan(np.radians(la)) + 1 / np.cos(np.radians(la))) / np.pi) / 2 * N
def tuile(k):
    for q in range(5):
        try:
            a = np.asarray(Image.open(io.BytesIO(requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{k[0]}/{k[1]}.png', timeout=60).content)).convert('RGB'), 'f4')
            return k, (a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768).round().astype('i2')
        except Exception: time.sleep(2)
    return k, None
def alti(la, lo):   # altitude de chaque point (lissée entre les 4 pixels voisins)
    X, Y = pxy(np.asarray(la, 'f8'), np.asarray(lo, 'f8')); X, Y = X - .5, Y - .5; x0, y0 = np.floor(X).astype('i8'), np.floor(Y).astype('i8'); fx, fy = X - x0, Y - y0; out = np.zeros(len(X), 'f4')
    need = set(); 
    for dx in (0, 1):
        for dy in (0, 1): need |= set(np.unique(((x0 + dx) // 256) * 100000 + (y0 + dy) // 256).tolist())
    m = [(k // 100000, k % 100000) for k in need if (k // 100000, k % 100000) not in DEM]
    with cf.ThreadPoolExecutor(24) as ex:
        for k, a in ex.map(tuile, m): DEM[k] = a
    for dx, wx in ((0, 1 - fx), (1, fx)):
        for dy, wy in ((0, 1 - fy), (1, fy)):
            x, y = x0 + dx, y0 + dy; kk = (x // 256) * 100000 + y // 256; o = np.argsort(kk, kind='stable'); u, i = np.unique(kk[o], return_index=True)
            for k, idx in zip(u, np.split(o, i[1:])):
                a = DEM.get((int(k) // 100000, int(k) % 100000)); 
                if a is not None: out[idx] += (wx * wy)[idx] * a[y[idx] % 256, x[idx] % 256]
    return out
GR = .02; MARGE = 4   # grille pour ne garder que les chemins proches d'un but (~ 7 km)
def region(r):
    t0 = time.time(); f = f'/tmp/{r}.pbf'
    subprocess.run(['curl', '-sSfL', '--retry', '5', '-o', f, f'https://download.geofabrik.de/europe/france/{r}-latest.osm.pbf'], check=True)
    subprocess.run(['osmium', 'tags-filter', '-O', '-o', f'/tmp/{r}_b.pbf', f, 'n/natural=peak,volcano,saddle', 'n/mountain_pass=yes', 'nwr/waterway=waterfall', 'nwr/tourism=alpine_hut,wilderness_hut,viewpoint', 'nwr/natural=water'], check=True)
    subprocess.run(['osmium', 'tags-filter', '-O', '-o', f'/tmp/{r}_h.pbf', f, 'w/highway'], check=True); os.remove(f)
    B = []; rive = {}
    class H(osmium.SimpleHandler):
        def node(s, n):
            if len(n.tags) and 'name' in n.tags:
                t = dict(n.tags); g = genre(t)
                if g: B.append([t['name'].strip(), g, num(t.get('ele')), n.location.lat, n.location.lon, 80])
        def area(s, a):
            if 'name' not in a.tags: return
            t = dict(a.tags); g = genre(t)
            if not g: return
            P = [(n.lat, n.lon) for o in a.outer_rings() for n in o if n.location.valid()]
            if not P: return
            P = np.array(P); la, lo = P.mean(0); 
            if g == 'l':   # lac : la rive compte, pas le centre
                rive[len(B)] = P[:: max(1, len(P) // 60)]
            B.append([t['name'].strip(), g, num(t.get('ele')), float(la), float(lo), 80])
    H().apply_file(f'/tmp/{r}_b.pbf', locations=True, idx='flex_mem')
    if not B: return []
    z = alti([b[3] for b in B], [b[4] for b in B]); ok = [i for i, b in enumerate(B) if z[i] >= (900 if b[1] == 's' else 600)]
    C = set()
    for i in ok:
        a, b = int(B[i][3] / GR), int(B[i][4] / GR)
        for da in range(-MARGE, MARGE + 1):
            for db in range(-MARGE, MARGE + 1): C.add((a + da) * 100000 + b + db)
    ID, LA, LO, WA, WC = array.array('q'), array.array('d'), array.array('d'), array.array('q'), array.array('b')   # nœuds des chemins, à la suite ; WA : début de chaque chemin ; WC : 1 voiture, 0 à pied
    class W(osmium.SimpleHandler):
        def way(s, w):
            t = w.tags; h = t.get('highway'); v = VOIT.get(h)
            if v is None and h not in PIED: return
            ac = t.get('access'); 
            if ac in ('private', 'no') and t.get('foot') not in ('yes', 'designated', 'permissive'): return
            if t.get('foot') == 'no' and not v: return
            if SAC.get(t.get('sac_scale'), 0) > 2 or t.get('trail_visibility') in ('no', 'horrible'): return
            if v and (ac in ('private', 'no') or t.get('motor_vehicle') in ('private', 'no', 'agricultural', 'forestry') or t.get('vehicle') in ('private', 'no') or t.get('service') in ('driveway', 'emergency_access', 'drive-through')): v = 0
            nn = w.nodes
            try: a, b = nn[0].location, nn[len(nn) - 1].location; dd = int(a.lat / GR) * 100000 + int(a.lon / GR) in C or int(b.lat / GR) * 100000 + int(b.lon / GR) in C
            except Exception: return
            if not dd: return
            WA.append(len(ID)); WC.append(1 if v else 0)
            for n in nn:
                l = n.location
                if l.valid(): ID.append(n.ref); LA.append(l.lat); LO.append(l.lon)
    W().apply_file(f'/tmp/{r}_h.pbf', locations=True, idx='flex_mem')
    ID, LA, LO, WA, WC = np.frombuffer(ID, 'i8'), np.frombuffer(LA, 'f8'), np.frombuffer(LO, 'f8'), np.append(np.frombuffer(WA, 'i8'), len(ID)), np.frombuffer(WC, 'i1')
    print(r, len(B), 'lieux nommés,', len(ok), 'assez hauts ;', len(WC), 'chemins,', len(ID), 'points ;', round(time.time() - t0), 's', flush=True)
    u, prem, inv = np.unique(ID, return_index=True, return_inverse=True); la, lo = LA[prem], LO[prem]; alt = alti(la, lo)
    e = np.ones(len(ID), bool); e[WA[1:] - 1] = False; e = np.nonzero(e[:-1])[0] if not e[-1] else np.nonzero(e)[0]; typ = np.repeat(WC, np.diff(WA))
    a, b, tv = inv[e], inv[e + 1], typ[e]; lg = np.hypot((la[a] - la[b]) * 111320, (lo[a] - lo[b]) * 111320 * np.cos(np.radians(la[a]))) + .1; dz = np.abs(alt[a] - alt[b])
    # routes reliées au réseau (pas un bout de route isolé en haut d'un domaine skiable)
    n = len(u); gv = csr_matrix((np.ones(int(tv.sum())), (a[tv == 1], b[tv == 1])), (n, n)); _, co = connected_components(gv, False); t = np.bincount(co); vo = np.zeros(n, bool); vo[a[tv == 1]] = vo[b[tv == 1]] = True; vo &= t[co] >= 1500
    print(r, n, 'nœuds,', int(vo.sum()), 'de route reliée ;', round(time.time() - t0), 's', flush=True)
    poids = lg + 10 * dz   # 100 m de montée = 1 km ; symétrique : le chemin est cherché depuis le but
    R = []; bl = collections.defaultdict(list)
    for i in ok: bl[(int(B[i][3] / .25), int(B[i][4] / .25))].append(i)
    M = .085
    for (x, y), L in bl.items():
        s = (la > x * .25 - M - (.25 if x < 0 else 0)) & (la < x * .25 + .25 + M) & (lo > (y if y >= 0 and lo.min() >= 0 else y - 1) * .25 - M * 1.4) & (lo < (y + 1) * .25 + M * 1.4); q = np.nonzero(s)[0]
        if len(q) < 10: continue
        re_ = np.full(n, -1, 'i8'); re_[q] = np.arange(len(q)); k = (re_[a] >= 0) & (re_[b] >= 0); A, Bb, P, G, D = re_[a[k]], re_[b[k]], poids[k], lg[k], alt[q]
        g = csr_matrix((np.r_[P, P], (np.r_[A, Bb], np.r_[Bb, A])), (len(q), len(q))); qa, qo = la[q], lo[q]; V = vo[q]
        src = {}
        for i in L:
            pts = rive.get(i); pts = np.array([[B[i][3], B[i][4]]]) if pts is None else pts; best = None
            for pa, po in pts:
                d = np.hypot((qa - pa) * 111320, (qo - po) * 111320 * math.cos(math.radians(pa))); j = int(np.argmin(d))
                if best is None or d[j] < best[0]: best = (float(d[j]), j)
            if best[0] <= (60 if i in rive else B[i][5]): src[i] = best[1]
        I = list(src)
        for h in range(0, len(I), 24):
            J = I[h:h + 24]; dd, pr = dijkstra(g, directed=False, indices=[src[i] for i in J], limit=20000, return_predecessors=True)
            for i, dl, pl in zip(J, dd, pr):
                dv = np.where(V, dl, np.inf); j = int(np.argmin(dv))
                if not np.isfinite(dv[j]): continue
                ch = [j]
                while pl[ch[-1]] >= 0: ch.append(int(pl[ch[-1]]))
                ca, co_, cz = qa[ch], qo[ch], D[ch].astype('f8'); m = float(np.hypot(np.diff(ca) * 111320, np.diff(co_) * 111320 * math.cos(math.radians(ca[0]))).sum())
                up, ref = 0., cz[0]   # montée cumulée du départ au but, en ignorant les bosses de moins de 12 m (bruit du relief)
                bas = cz[0]
                for v in cz[1:]:
                    if v > ref + 12: up += v - ref; ref = v
                    elif v < ref - 12: ref = v
                up = max(up, float(cz[-1] - cz[0])); b_ = B[i]; lac = i in rive
                zb = float(D[src[i]]) if lac or b_[2] is None or abs(b_[2] - z[i]) > 80 else b_[2]
                R.append([b_[0], b_[1], zb, float(ca[-1]) if lac else b_[3], float(co_[-1]) if lac else b_[4], float(ca[0]), float(co_[0]), m, up, float(cz[0])])
    print(r, len(R), 'buts reliés à une route par des sentiers ;', round(time.time() - t0), 's', flush=True); DEM.clear()
    for x in ('b', 'h'): os.remove(f'/tmp/{r}_{x}.pbf')
    return R
T = []; ko = []
for r in REG:
    try: T += region(r)
    except Exception as e:
        import traceback; traceback.print_exc(); ko.append(r)
print(len(T), 'buts ; régions en échec :', ko, flush=True)
C = collections.defaultdict(list)
for f in ('site/sommets.json', 'site/complements/sommets-bas.json'):
    for s in json.load(open(f)): C[sl(s[0])].append(s)
V, DEJ, rej = [], collections.defaultdict(list), collections.Counter()
T.sort(key=lambda p: ({'l': 0, 'r': 1, 'c': 2, 'b': 3, 's': 4, 'k': 5}[p[1]], -p[2]))
for n, g, z, la, lo, da, do, m, up, zd in T:
    if z < (1000 if g == 's' else 600): rej['bas'] += 1; continue
    if m < 300: rej['route'] += 1; continue
    if m > 9000 or up > 1100: rej['loin'] += 1; continue
    c = math.cos(math.radians(la))
    if g in 'sk':
        ty = 'sommet' if g == 's' else 'col'; b = [s for s in C.get(sl(n), []) if s[1] == ty and math.hypot((s[3] - la) * 111, (s[4] - lo) * 111 * c) < 1]
        if not b: rej['inconnu'] += 1; continue
        n, z, la, lo = b[0][0], b[0][2], b[0][3], b[0][4]
    n = re.sub(r'\s*[\(\-–,]?\s*\d{3,4}\s?m\)?$', '', n).strip()   # altitude écrite dans le nom
    if len(n) < 3 or not re.search('[A-Za-zÀ-ÿ]{3}', n) or (g in 'rcb' and PASBUT.search(n)): rej['nom'] += 1; continue
    k = sl(n)
    if any(math.hypot((a - la) * 111, (b - lo) * 111 * c) < (1.5 if g == 'l' else .8) for a, b in DEJ[k]): rej['double'] += 1; continue
    DEJ[k].append((la, lo)); V.append([n, g, int(round(z)), round(la, 4), round(lo, 4), round(da, 4), round(do, 4), int(round(m, -1)), int(round(up)), int(round(zd))])
print(len(V), 'buts gardés :', collections.Counter(v[1] for v in V), '; écartés :', dict(rej)); print('balades (300 m de montée au plus) :', sum(v[8] <= 300 for v in V))
os.makedirs('sortie', exist_ok=True); json.dump(V, open('sortie/buts.json', 'w'), ensure_ascii=False, separators=(',', ':'))
for v in V:
    if math.hypot((v[3] - 45.3425) * 111, (v[4] - 5.8157) * 78) < 10: print(v)
if ko: sys.exit('régions manquantes')
