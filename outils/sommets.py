"""Sommets, cols et stations de ski de France (OpenStreetMap, ODbL) -> sortie/sommets.json et sortie/sommets_bas.json
[nom, type, altitude, lat, lon, département, altitude du relief vu par AROME (lissé ~1,3 km), altitude vue par IFS (lissé ~15 km)]
Sommets d'au moins 1 000 m (décision de Raph, 17/12 ; avant 1 500 m) : ceux de 1 500 m et plus, les cols et les stations vont dans sommets.json (lu par
le site à la première recherche), ceux de 1 000 à 1 500 m dans sommets_bas.json (site/complements/sommets-bas.json, lu seulement quand une recherche
trouve peu de choses, voir outils/voisins_integrer.py), pour ne pas alourdir le site.
Seulement en France (zone OpenStreetMap du pays, depuis le 17/12) : avant, un lieu à moins de 9 km d'une commune française était gardé, si bien que des
sommets et cols suisses ou italiens étaient rangés dans un département français (col de la Forclaz suisse, La Dôle) ; outils/voisins.py les range dans
leur canton.
SOMMETS_BAS=1 : seulement les sommets de 1 000 à 1 500 m (sortie/sommets_bas.json), sans refaire le reste (workflow « Voisins »).
Overpass : outils/overpass_cache.py (copies gardées dans OVERPASS_CACHE, défaut cache_overpass/)."""
import io, json, math, os, sys, time, numpy as np, requests
from PIL import Image
from scipy.ndimage import gaussian_filter
BB = '(41.2,-5.6,51.4,9.9)'; SEUIL, HAUT = 1000, 1500; BAS = os.environ.get('SOMMETS_BAS') == '1'
FR = 'area["ISO3166-1"="FR"][admin_level=2]->.fr;'   # la France seulement
QS = [f'{FR}node["natural"~"^(peak|volcano)$"]["name"]["ele"](area.fr){BB};'] + ([] if BAS else [f'{FR}node["mountain_pass"="yes"]["name"](area.fr){BB};', f'{FR}node["natural"="saddle"]["name"]["ele"](area.fr){BB};', f'{FR}way["landuse"="winter_sports"]["name"](area.fr){BB};relation["landuse"="winter_sports"]["name"](area.fr){BB};'])
# Overpass via outils/overpass_cache.py : réponses vides ou tronquées refusées, dernière copie gardée reprise en cas de panne (workflow « Voisins »,
# branche voisins-donnees) ; sans réponse ni copie, ÉCHEC (avant le 17/12, une panne donnait en silence un fichier vide : sommets_bas.json = [])
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import overpass_cache
E = []
for q in QS:
    a, b = q.split('->.fr;')
    E += overpass_cache.requete(f'{a}->.fr;({b});out center tags;', 'france ' + b[:30], requis=True, mini=1000 if 'peak' in b else 0, timeout=500)
print(len(E), 'objets OSM')
def num(s):
    try: return float(str(s).replace(',', '.').split()[0].rstrip('m'))
    except Exception: return None
P = []
for e in E:
    t = e.get('tags', {}); la, lo = (e['lat'], e['lon']) if 'lat' in e else (e['center']['lat'], e['center']['lon'])
    if not (41.2 < la < 51.4 and -5.6 < lo < 9.9): continue
    ty = 'station' if t.get('landuse') == 'winter_sports' or t.get('tourism') == 'ski_resort' else 'col' if t.get('mountain_pass') == 'yes' or t.get('natural') == 'saddle' else 'sommet'
    z = num(t.get('ele'))
    if ty == 'sommet' and (z is None or z < SEUIL or (BAS and z >= HAUT)): continue
    if ty == 'col' and z is not None and z < 300: continue
    P.append([t['name'], ty, z, round(la, 4), round(lo, 4)])
# relief : tuiles Terrarium (AWS Open Data, Mapzen) au zoom 10 autour de chaque point
Z = 10; T = {}
def tuile(x, y):
    if (x, y) not in T:
        for k in range(3):
            try: b = requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', timeout=60).content; a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), 'f4'); T[(x, y)] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768; break
            except Exception: time.sleep(2)
        else: T[(x, y)] = np.zeros((256, 256), 'f4')
    return T[(x, y)]
def px(la, lo): n = 2 ** Z * 256; return (lo + 180) / 360 * n, (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * n
def bloc(la, lo, R):  # morceau de relief de R pixels de rayon autour du point
    X, Y = px(la, lo); x0, y0 = int(X) - R, int(Y) - R; out = np.zeros((2 * R + 1, 2 * R + 1), 'f4')
    for ty in range(y0 // 256, (y0 + 2 * R) // 256 + 1):
        for tx in range(x0 // 256, (x0 + 2 * R) // 256 + 1):
            a = tuile(tx, ty); ys, xs = max(y0, ty * 256), max(x0, tx * 256); ye, xe = min(y0 + 2 * R + 1, ty * 256 + 256), min(x0 + 2 * R + 1, tx * 256 + 256)
            out[ys - y0:ye - y0, xs - x0:xe - x0] = a[ys - ty * 256:ye - ty * 256, xs - tx * 256:xe - tx * 256]
    return out
CO = json.load(open('site/communes.json')); cla, clo, cdep = np.array([c[3] for c in CO]), np.array([c[4] for c in CO]), [c[2] for c in CO]
S = []; t0 = time.time()
for i, (nom, ty, z, la, lo) in enumerate(P):
    m = 40075016 * math.cos(math.radians(la)) / 2 ** Z / 256              # mètres par pixel
    b = bloc(la, lo, int(1600 / m) + 2); c = b.shape[0] // 2; z0 = float(b[c, c])
    k = gaussian_filter(b, 1300 / 2.2 / m)[c, c]                         # relief lissé comme le voit AROME (~1,3 km)
    if z is None: z = z0
    dd = (cla - la) ** 2 + ((clo - lo) * math.cos(math.radians(la))) ** 2; ic = int(np.argmin(dd))
    if dd[ic] ** .5 * 111 > 9: continue                                  # hors de France
    d = cdep[ic]
    S.append([nom, ty, int(round(z)), la, lo, d, int(round(k)), None])
    if i % 2000 == 0: print(i, len(P), round(time.time() - t0), 's', len(T), 'tuiles', flush=True)
# relief vu par IFS (~15 km) : tuiles au zoom 7, moyenne large
Z = 7; T.clear()
for s in S:
    m = 40075016 * math.cos(math.radians(s[3])) / 2 ** Z / 256; b = bloc(s[3], s[4], int(15000 / m) + 2); c = b.shape[0] // 2
    s[7] = int(round(gaussian_filter(b, 15000 / 2.2 / m)[c, c]))
# doublons : même nom et même type à moins de 1 km
S.sort(key=lambda s: ({'station': 0, 'sommet': 1, 'col': 2}[s[1]], -s[2])); V = []
for s in S:
    if any(v[0] == s[0] and v[1] == s[1] and abs(v[3] - s[3]) < .01 and abs(v[4] - s[4]) < .014 for v in V[-400:]): continue
    V.append(s)
os.makedirs('sortie', exist_ok=True)
bas = [s for s in V if s[1] == 'sommet' and s[2] < HAUT]
if not bas: sys.exit('aucun sommet de 1 000 à 1 500 m : données OpenStreetMap manquantes, rien d\'écrit')
if not BAS: json.dump([s for s in V if not (s[1] == 'sommet' and s[2] < HAUT)], open('sortie/sommets.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(bas, open('sortie/sommets_bas.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(bas), 'sommets de 1 000 à 1 500 m dans sortie/sommets_bas.json')
import collections; print(len(V), 'points', collections.Counter(s[1] for s in V), 'en', round(time.time() - t0), 's')
for n in ['Chamrousse', 'Croix de Chamrousse', 'Col du Galibier', "Col de l'Iseran", 'Mont Blanc / Monte Bianco', 'Pic du Midi de Bigorre', 'Dent Blanche']: print(n, [s for s in V if s[0] == n][:3])
