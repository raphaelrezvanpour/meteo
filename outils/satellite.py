"""Nuages observés par satellite (EUMETSAT, EUMETView WMS, sans clé). Usage : python outils/satellite.py [dossier]  (défaut radar/, ou SAT_DIR)
- sat.webp (sans perte), grille équirectangulaire BB au pas de 0,02° : R = nuages (toutes couches) 0-255, fraction lissée ~5 km ;
  G = nuages bas (sommet < 2 500 m) 0-255 ; B = 0 si donnée absente, sinon 255 moins 100 x la part « claire au masque, mais blanche ou grise sur la vraie
  image du jour » (nappe de brouillard ratée par le masque, ou neige au sol : voir doute_visible ; le site tranche avec l'humidité). Masque nuageux MSG (msg_fes:clm) + hauteur du sommet (msg_fes:cth) ;
  la nuit (soleil sous -5° au point), les brouillards / nuages bas vus par le RGB « Fog / Low Clouds » (msg_fes:rgb_fog) s'ajoutent.
- satn/<HHMM>.webp : 16 dernières échéances (15 min, 4 h) au format des cartes nuages prévues (collecte.py, ecrire('nuages')) : 4 panneaux
  1500 x 938 empilés, Mercator sur l'emprise des cartes ; 0 = nuages bas, ou part opaque des moyens/hauts si plus forte (émissivité
  infrarouge, voir emissivite() ; entrées marquées « ep » dans sat.json), 1 = moyens/hauts combinés, 2 = clip((295 - BT) * 3) (IR 10,5 µm MTG),
  3 = 255 si donnée valide. satn/flux.webp (sat.json « nuages_fl ») : mouvement des nuages entre échéances consécutives (estimée comprise),
  une tuile par intervalle au format de flux.webp de la prévision (outils/mouvement.py).
- sat/<HHMM>.webp : 12 images d'affichage brutes (le jour Geo Colour MTG, la nuit infrarouge 10,5 µm MTG en niveaux de gris).
- Nuages « estimés » à l'heure de la dernière image radar (radar/radar.json, calculé juste avant) : le dernier masque nuageux MSG, déplacé
  selon le mouvement des nuages entre les deux dernières images IR (flot optique), sauf en montagne (image réelle gardée) ; les nuages bas
  restent aussi là où ils étaient (estime_classes). -> satn/e<HHMM>.webp (entrée « estime » de la liste nuages) ;
  sat.webp est remplacé par l'estimation (sat.json : t = image réelle, t_estime = heure estimée). sat.json « retards » : retard (min)
  de chaque produit (dernière date annoncée par EUMETView, ou servie un pas plus tard) au moment du passage ; « radar » : idem.
  Heures EUMETSAT = début du balayage ; la France est balayée ~11 min (MSG, 15 min) ou ~8 min (MTG, 10 min) plus tard (DECAL).
Chaque étape est protégée : un échec est journalisé et n'empêche pas le reste. Durée bornée (SAT_LIMITE, 105 s)."""
import datetime as dt, io, json, math, os, re, shutil, sys, threading, time
from concurrent.futures import Future, ThreadPoolExecutor
import numpy as np, requests, cv2
import emprise
from PIL import Image

URL = 'https://view.eumetsat.int/geoserver'
D = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('SAT_DIR', 'radar')
for d_ in ('sat', 'satn'): os.makedirs(f'{D}/{d_}', exist_ok=True)
BB = (-6., 41., 10.5, 51.6); PAS = .02; SW, SH = round((BB[2] - BB[0]) / PAS), round((BB[3] - BB[1]) / PAS)   # 825 x 530
# emprise Mercator des cartes (collecte.py) : W=2250, H=1406, LON0=-12.6, K=W/22.5 px/degré, haut = my(51.5)
W, H = 2250, 1406; K = W / emprise.L; LON0 = -12.6; my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
RT = 6378137.0; M = lambda d: RT * math.radians(d)
BB3857 = (M(LON0), M(my(51.5) - H / K), M(LON0 + W / K), M(my(51.5))); FW, FH = 1500, 938
BAS, HAUT = 2500, 6500         # sommet des nuages bas ; au-dessus de HAUT : nuages hauts (comptés à 60 % comme dans les cartes prévues)
NFR = 16                       # échéances gardées (4 h)
TMIN, TMAX = 190., 301.        # IR 10,5 µm (style niveaux de gris) : valeur 1 (blanc) -> TMIN, 255 (noir) -> TMAX, linéaire (à recaler)
BRUT = os.environ.get('SAT_BRUT', '0') == '1'     # garde des images brutes dans sat_brut/ (contrôle)
T0 = time.time(); LIMITE = float(os.environ.get('SAT_LIMITE', 105))
S = requests.Session(); S.headers['User-Agent'] = 'Embellie-meteo/1.0 (site meteo non commercial)'
S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=4, pool_maxsize=16))
iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ')
def log(*a): print('satellite :', *a, flush=True)
def reste(): return LIMITE - (time.time() - T0)
lit_t = lambda s: dt.datetime.strptime(s[:16], '%Y-%m-%dT%H:%M').replace(tzinfo=dt.timezone.utc)
MIN = dt.timedelta(minutes=1)
# produits dont on mesure le retard ; décalage (min) entre l'heure annoncée (début du balayage) et le passage du balayage sur la France
COUCHES = ['msg_fes:clm', 'msg_fes:cth', 'msg_fes:ir108', 'msg_fes:rgb_fog', 'mtg_fd:ir105_hrfi', 'mtg_fd:vis06_hrfi', 'mtg_fd:rgb_geocolour',
           'mtg_fd:rgb_fog', 'mtg_fd:rgb_cloudtype', 'mtg_fd:rgb_cloudphase', 'msg_rss:rgb_microphysics_nrt']
# images (niveau 1.5 / 1c) datées du début du cycle de balayage (sud -> nord : France vers la fin) ; produits MSG dérivés (masque nuageux,
# hauteur du sommet) datés de la fin du cycle de 15 min : le masque de 18:30 est servi dès ~18:34 (le GetCapabilities ne l'annonce que 15 min plus
# tard), avant même que le balayage commencé à 18:30 n'atteigne la France (~18:41) ; il s'agit donc du balayage 18:15-18:27 (France ~18:26)
DECAL = {'msg_fes': 11, 'mtg_fd': 8, 'msg_rss': 4, 'msg_fes:clm': -4, 'msg_fes:cth': -4}
dec = lambda couche: DECAL.get(couche, DECAL.get(couche.split(':')[0], 0))
eff = lambda t, couche: t + dec(couche) * MIN
IR, STY_IR = 'mtg_fd:ir105_hrfi', 'mtg_fd_ir105_hrfi_grayscale'
_VERROU = threading.Lock(); _MEMO = {}
def memo(cle, fn, *a, **k):
    """Calcul partagé entre fils : le premier appelant calcule, les suivants attendent le même résultat (ou la même exception)."""
    with _VERROU:
        f = _MEMO.get(cle); prem = f is None
        if prem: f = _MEMO[cle] = Future()
    if prem:
        try: f.set_result(fn(*a, **k))
        except BaseException as e: f.set_exception(e)
    return f.result()

class Grille:
    """Grille de calcul : CRS, BBOX (ordre WMS 1.3.0), taille, latitudes et longitudes des centres de pixels."""
    def __init__(s, crs, bbox, w, h, lat, lon): s.crs, s.bbox, s.w, s.h, s.lat, s.lon = crs, bbox, w, h, lat, lon
G4326 = Grille('EPSG:4326', (BB[1], BB[0], BB[3], BB[2]), SW, SH, BB[3] - (np.arange(SH) + .5) * PAS, BB[0] + (np.arange(SW) + .5) * PAS)
_ym = my(51.5) - (np.arange(FH // 2) + .5) * (H / K) / (FH // 2)
GMERC = Grille('EPSG:3857', BB3857, FW // 2, FH // 2, np.degrees(2 * np.arctan(np.exp(np.radians(_ym))) - np.pi / 2), LON0 + (np.arange(FW // 2) + .5) * (W / K) / (FW // 2))

def derniere(couche):
    """Dernière date disponible (et pas en minutes) d'une couche, lue dans son GetCapabilities."""
    ws, nom = couche.split(':')
    r = S.get(f'{URL}/{ws}/{nom}/wms', params=dict(service='WMS', version='1.3.0', request='GetCapabilities'), timeout=min(25, max(5, reste())))
    r.raise_for_status(); m = re.search(r'<Dimension[^>]*name="time"[^>]*>([^<]+)</Dimension>', r.text)
    v = m.group(1).strip().split(',')[-1]; fin, pas = v.split('/')[-2:] if '/' in v else (v, 'PT15M')     # « début/fin/PT15M » ou liste de dates
    t = dt.datetime.strptime(fin.strip()[:16], '%Y-%m-%dT%H:%M').replace(tzinfo=dt.timezone.utc)
    p = re.match(r'PT(\d+)M', pas.strip()); return t, int(p.group(1)) if p else 15
cap = lambda couche: memo(('cap', couche), derniere, couche)

def petite(couche, t, style=''):
    """Petite image (32 x 32, centre de la France) d'une couche à la date t : octets, ou None si refusée, vide ou « valeur la plus proche »."""
    p = dict(service='WMS', version='1.3.0', request='GetMap', layers=couche, styles=style, crs='EPSG:4326', bbox='45,1,48,5', width=32, height=32,
             format='image/png', transparent='true', time=iso(t).replace('Z', ':00Z'))
    r = S.get(f'{URL}/wms', params=p, timeout=min(15, max(3, reste()))); w = r.headers.get('Warning', '')
    if r.status_code != 200 or not r.headers.get('content-type', '').startswith('image') or 'earest' in w: return None
    al = np.asarray(Image.open(io.BytesIO(r.content)).convert('RGBA'))[..., 3]
    return r.content if (al.max() > 0 if couche.endswith('cth') else al.mean() > 128) else None     # cth : transparente là où il n'y a pas de nuage

def plus_recent(couche, style=''):
    """Dernière date du GetCapabilities, avancée d'un pas si la date suivante est déjà servie (image différente de la dernière annoncée)."""
    def f():
        t0, pas = cap(couche); t = t0
        try:
            ref = petite(couche, t0, style)
            for k in (1, 2):                                                      # jusqu'à deux pas au-delà
                n = t0 + k * pas * MIN; a = petite(couche, n, style)
                if a is None or a == ref: break
                t, ref = n, a
            if t > t0: log('déjà servi avant le GetCapabilities :', couche, iso(t), f'(annoncé : {iso(t0)})')
        except Exception as e: log('sonde', couche, repr(e)[:150])
        return t, pas
    return memo(('pr', couche), f)

def getmap(couche, t, g=None, style='', w=None, h=None, lin=False):
    """Image RGBA (uint8) d'une couche à la date t sur la grille g (plus proche voisin : couleurs exactes), ou exception.
    Grille Mercator : on demande la même emprise en EPSG:4326 (projection native des couches, bien plus rapide côté serveur)
    puis on replace les lignes en Mercator (les colonnes sont déjà alignées : la longitude est linéaire dans les deux)."""
    g = g or G4326; w = w or g.w; h = h or g.h; merc = g.crs == 'EPSG:3857'
    if merc:
        la0, la1 = (math.degrees(2 * math.atan(math.exp(v / RT)) - math.pi / 2) for v in (g.bbox[1], g.bbox[3]))
        crs, bb = 'EPSG:4326', (la0, math.degrees(g.bbox[0] / RT), la1, math.degrees(g.bbox[2] / RT))
    else: crs, bb = g.crs, g.bbox
    p = dict(service='WMS', version='1.3.0', request='GetMap', layers=couche, styles=style, crs=crs, bbox=','.join(f'{v:.6f}' for v in bb),
             width=w, height=h, format='image/png', transparent='true', time=iso(t).replace('Z', ':00Z'), interpolations='nearest neighbor')
    t0 = time.time(); r = S.get(f'{URL}/wms', params=p, timeout=min(40, max(5, reste())))
    if time.time() - t0 > 15: log('lent :', couche, iso(t), f'{time.time() - t0:.0f} s')
    if r.status_code != 200 or not r.headers.get('content-type', '').startswith('image'): raise RuntimeError(f'{couche} {iso(t)} : HTTP {r.status_code} {r.text[:200]!r}')
    a = np.asarray(Image.open(io.BytesIO(r.content)).convert('RGBA'))
    if merc:
        ym = g.bbox[3] - (np.arange(h) + .5) * (g.bbox[3] - g.bbox[1]) / h                  # ordonnée Mercator (m) de chaque ligne de sortie
        la = np.degrees(2 * np.arctan(np.exp(ym / RT)) - np.pi / 2); src = ((bb[2] - la) / (bb[2] - bb[0]) * h - .5).astype('f4')
        my_, mx_ = np.meshgrid(src, np.arange(w, dtype='f4'), indexing='ij')
        a = cv2.remap(np.ascontiguousarray(a), mx_, my_, cv2.INTER_LINEAR if lin else cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE)
    if not couche.endswith('cth'):                         # ces couches couvrent toute la France : sinon, image absente
        vis = a[..., 3] > 0
        if vis.mean() < .5 or (a[vis, :3].max(0) - a[vis, :3].min(0)).max() == 0: raise RuntimeError(f'{couche} {iso(t)} : image vide')
    return a, r.content

def couleurs(a, nom, n=12):
    """Journal : couleurs les plus fréquentes (contrôle du décodage)."""
    v = a.reshape(-1, 4); u, c = np.unique(v, axis=0, return_counts=True); o = np.argsort(-c)[:n]
    log(nom, 'couleurs :', ' '.join(f'{tuple(int(x) for x in u[i])}:{100 * c[i] / len(v):.1f}%' for i in o), f'({len(u)} couleurs)')

def hauteur_soleil(t, la, lo):
    """Hauteur du soleil (degrés), formule NOAA simplifiée ; la, lo en degrés (tableaux)."""
    n = t.timetuple().tm_yday; h = t.hour + t.minute / 60; g = 2 * math.pi / 365 * (n - 1 + (h - 12) / 24)
    de = .006918 - .399912 * math.cos(g) + .070257 * math.sin(g) - .006758 * math.cos(2 * g) + .000907 * math.sin(2 * g) - .002697 * math.cos(3 * g) + .00148 * math.sin(3 * g)
    eq = 229.18 * (.000075 + .001868 * math.cos(g) - .032077 * math.sin(g) - .014615 * math.cos(2 * g) - .040849 * math.sin(2 * g))
    ha = np.radians((h * 60 + eq + 4 * np.asarray(lo)) / 4 - 180); la = np.radians(la)
    return np.degrees(np.arcsin(np.sin(la) * math.sin(de) + np.cos(la) * math.cos(de) * np.cos(ha)))

# ---------- décodage des couleurs (légendes GetLegendGraphic des styles msg_clm et msg_cth d'EUMETView, lues le 12/12/2026) ----------
def proche(rgb, table):
    """Indice de la couleur la plus proche dans table (n x 3), par blocs pour limiter la mémoire."""
    t = np.asarray(table, 'f4'); x = rgb.reshape(-1, 3).astype('f4'); o = np.empty(len(x), 'i4')
    for i in range(0, len(x), 65536): o[i:i + 65536] = ((x[i:i + 65536, None, :] - t) ** 2).sum(-1).argmin(-1)
    return o.reshape(rgb.shape[:2])
CLM = [((0, 0, 255), 0), ((0, 192, 0), 1), ((255, 255, 255), 2)]        # clair sur mer (bleu), clair sur terre (vert), nuage (blanc) ; hors disque = transparent
def decode_clm(a):
    k = np.array([v for _, v in CLM])[proche(a[..., :3], [c for c, _ in CLM])]; valide = a[..., 3] > 0
    return (k == 2) & valide, valide, (k == 0) & valide
# barre de couleurs de msg_cth : « r,g,b,hauteur du sommet (m) », de 320 m (noir, brun) à 16 000 m (blanc) ; transparent = pas de nuage
CTH_LEG = """0,0,0,420 17,6,0,530 26,11,0,630 32,14,0,720 41,18,0,750 49,22,0,790 53,23,0,880 58,26,0,980 67,30,0,1010 79,35,0,1110 83,37,0,1200 90,39,2,1240 99,43,3,1270 105,45,5,1380
113,41,26,1490 119,38,37,1520 122,36,42,1620 124,35,50,1720 130,32,62,1750 137,29,74,1780 140,27,79,1880 146,24,94,1970 153,21,108,2010 157,18,117,2100 159,17,122,2200 164,15,133,2230 170,12,146,2260 174,9,154,2340
175,9,156,2420 179,7,165,2460 186,4,180,2490 190,1,189,2520 192,0,192,2620 181,0,196,2710 167,0,201,2750 154,0,204,2840 148,0,206,2940 134,0,211,2970 122,0,215,3000 117,0,216,3100 109,0,219,3200 96,0,224,3230
84,0,227,3260 79,0,229,3360 71,0,232,3450 57,0,236,3480 47,0,239,3520 41,0,241,3610 27,0,248,3710 15,0,251,3740 4,1,253,3850 0,19,255,4050 0,25,255,4160 0,35,255,4190 0,45,255,4300 0,52,255,4420
0,60,255,4450 0,69,255,4560 0,76,255,4670 0,85,255,4710 0,92,255,4740 0,95,255,4820 0,99,255,4900 0,107,255,4930 0,116,255,4960 0,121,255,5080 0,133,255,5190 0,141,255,5220 0,146,255,5320 0,155,255,5410
0,163,255,5440 0,169,255,5560 0,181,255,5670 0,190,255,5700 0,194,255,5800 0,198,255,5890 0,206,255,5930 0,215,255,5960 0,220,255,6060 0,228,255,6150 0,238,255,6180 0,244,255,6280 0,245,253,6380 0,246,244,6410
0,247,234,6440 0,248,226,6540 0,245,213,6630 0,240,194,6670 0,236,180,6700 0,235,177,6790 0,231,162,6890 0,227,143,6920 0,224,128,7020 0,222,123,7120 0,219,112,7150 0,214,92,7180 0,212,81,7210 0,211,77,7290
0,207,67,7370 0,202,50,7400 0,199,36,7440 0,198,27,7530 5,197,17,7650 10,194,0,7760 18,195,0,7850 27,197,0,7890 34,200,0,8000 43,201,0,8110 52,204,0,8140 60,206,0,8260 68,208,0,8370 77,210,0,8400
83,212,0,8500 90,214,0,8590 99,216,0,8630 109,219,0,8740 115,220,0,8850 125,223,0,8880 134,225,0,8980 139,227,0,9080 147,228,0,9110 155,230,0,9140 159,231,0,9240 164,232,0,9330 174,234,0,9360 184,237,0,9480
190,238,0,9590 198,241,0,9620 208,243,0,9720 212,244,0,9810 220,246,0,9850 230,248,0,9880 233,249,0,9980 237,250,0,10070 245,250,0,10100 254,251,0,10220 254,241,0,10330 254,232,0,10360 254,226,0,10470 254,214,0,10590
254,205,0,10620 254,201,0,10710 254,193,0,10810 254,184,0,10840 254,177,0,10940 254,176,0,11040 254,168,0,11070 254,158,0,11100 254,152,0,11200 254,148,0,11290 254,141,0,11320 254,128,0,11420 254,122,0,11530 254,110,0,11580
254,102,0,11690 254,94,0,11810 254,85,0,11840 254,77,0,11940 254,72,0,12030 254,63,0,12060 254,53,0,12180 254,47,0,12290 254,38,0,12320 254,28,0,12430 254,22,0,12550 254,12,0,12580 254,3,0,12670 250,11,8,12770
242,21,21,12800 238,26,26,12920 233,37,37,13030 226,48,48,13060 219,56,56,13090 219,57,57,13160 218,58,58,13220 216,63,63,13250 210,75,75,13280 204,84,84,13320 201,88,88,13410 197,96,96,13510 191,108,108,13540 183,120,120,13650
178,128,128,13770 172,140,140,13800 166,150,150,13900 166,155,155,13990 166,160,160,14020 167,166,166,14060 169,169,169,14170 175,175,175,14280 181,181,181,14380 183,183,183,14470 186,186,186,14510 190,190,190,14540 193,193,193,14650 199,199,199,14760
205,205,205,14880 208,208,208,14990 212,212,212,15020 218,218,218,15130 223,223,223,15240 230,230,230,15370 234,234,234,15500 239,239,239,15530 243,243,243,15630 247,247,247,15730 255,255,255,15840"""
CTH = np.array([[int(v) for v in x.split(',')] for x in CTH_LEG.split()])
def decode_cth(a):
    """Hauteur du sommet (m) par pixel, NaN si pas de nuage."""
    z = CTH[proche(a[..., :3], CTH[:, :3]), 3].astype('f4'); z[a[..., 3] == 0] = np.nan; return z

def brouillard_nuit(a):
    """RGB « Fog / Low Clouds » d'EUMETView, la nuit. Couleurs relevées le 12/12/2026 à 16 h UTC (classes clm + cth) :
    nuages bas gris neutre ~(131-143, 133-136, 122-129), nuages moyens beige ~(153, 133, 105), sol clair rose ~(156, 103, 142),
    mer claire bleue ~(116, 127, 217), nuages hauts violet sombre. Brouillard / nuage bas d'eau : vert au moins égal au rouge (à 5 près),
    vert > 115 et bleu pas au-dessus du vert (+20) ; on ne garde que les plages cohérentes (au moins 70 % de pixels semblables
    alentour, ~6 km), pour ne pas prendre des bords de nuages ou du sol pour du brouillard."""
    r, g, b = [a[..., i].astype('f4') for i in range(3)]
    d = (a[..., 3] > 0) & (g >= r - 5) & (g > 115) & (b < g + 20)
    return d & (cv2.GaussianBlur(d.astype('f4'), (0, 0), 3) > .7)

_REL = {}
def relief(g):
    """Altitude du terrain (m) sur la grille g (outils/relief_carte.npz, grille des cartes, Mercator), 0 si absente."""
    k = (len(g.lat), len(g.lon), float(g.lat[0]), float(g.lon[0]))
    if k not in _REL:
        try:
            e = np.load(emprise.RELIEF)['e'].astype('f4')
            K = 2250 / emprise.L; my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
            r = np.clip(((my(51.5) - my(np.asarray(g.lat))) * K).astype(int), 0, e.shape[0] - 1); c = np.clip(((np.asarray(g.lon) + 12.6) * K).astype(int), 0, e.shape[1] - 1)
            _REL[k] = e[r[:, None], c[None, :]]
        except Exception as ex: log('relief', repr(ex)[:120]); _REL[k] = np.zeros((len(g.lat), len(g.lon)), 'f4')
    return _REL[k]

def lisse(x, v, s=1.2):
    """Fraction lissée en ignorant les pixels non valides (s : écart type en pixels)."""
    x = (x * v).astype('f4'); v = v.astype('f4'); f = lambda z: cv2.GaussianBlur(z, (0, 0), s)
    return np.where(v > 0, f(x) / np.maximum(f(v), 1e-3), 0)

def fractions(c, s1, s2):
    """Nébulosité totale lissée finement (bords du masque nuageux, ~3-4 km) répartie entre bas / moyens / hauts selon leurs parts lissées
    plus largement (la hauteur du sommet est calculée par blocs de ~3 x 3 pixels SEVIRI : sans ce lissage, des carrés de ~12 km)."""
    v = c['valide']; tot = lisse(c['nuage'], v, s1); n2 = np.maximum(lisse(c['nuage'], v, s2), 1e-3)
    return tot, {k: tot * np.clip(lisse(c[k], v, s2) / n2, 0, 1) for k in ('bas', 'moyen', 'haut')}

def champs(t, g, nom=''):
    """clm + cth (+ RGB fog la nuit) à la date t sur la grille g -> dict de masques. Exception si le masque nuageux manque."""
    with ThreadPoolExecutor(2) as ex: fc, fh = ex.submit(getmap, 'msg_fes:clm', t, g), ex.submit(getmap, 'msg_fes:cth', t, g)
    a, bc = fc.result()
    try: h, bh = fh.result()
    except Exception as e: log('cth', repr(e)[:200]); h = bh = None
    nuage, valide, mer = decode_clm(a)
    z = decode_cth(h) if h is not None else np.full(nuage.shape, np.nan, 'f4')
    # « nuage » du masque sans hauteur de sommet : on le GARDE toujours (compté moyen) ; ne jamais faire disparaître un brouillard ou un nuage bas
    # passe avant tout. Essai du 12-13/12 (outils/sat_estime_test.py) : l'infrarouge seul ne sépare pas la neige du brouillard (même température
    # que le sol) ; une règle « neige prouvée » (couleurs naturelles + IR + relief) n'aurait retiré que 0 à 0,16 % de la carte : abandonnée.
    sans = np.zeros_like(nuage)
    nuage = nuage & ~sans
    bas = nuage & (z < BAS); haut = nuage & (z >= HAUT); moyen = nuage & ~bas & ~haut     # (sommet inconnu seulement si cth manque : moyen)
    nuit = hauteur_soleil(t, g.lat[:, None], g.lon[None, :]) < -5; ajout = np.zeros_like(nuage); f = None     # sous -5° : 3,9 µm plus éclairé
    if nuit.any() and reste() > 15:
        try:
            f, bf = getmap('msg_fes:rgb_fog', t, g)
            fb = brouillard_nuit(f) & nuit & valide & ~(z >= BAS); ajout = fb & ~bas; bas |= fb; nuage |= fb; moyen &= ~fb
        except Exception as e: log('rgb_fog', repr(e)[:200]); f = False
    if BRUT and nom:
        open(f'{D}/sat_brut/{nom}_clm.png', 'wb').write(bc); couleurs(a, f'{nom} clm', 6)
        if bh: open(f'{D}/sat_brut/{nom}_cth.png', 'wb').write(bh); couleurs(h, f'{nom} cth', 15)
        if f is not None and f is not False: Image.fromarray(f).save(f'{D}/sat_brut/{nom}_fog.png'); couleurs(f, f'{nom} fog', 15)
    nv = max(1, valide.sum())
    return dict(nuage=nuage, bas=bas, moyen=moyen, haut=haut, valide=valide, mer=mer, z=z, nuit=float(nuit.mean()), nuit_g=float(ajout.sum() / nv), fog_ok=f is not False,
                txt=f'nuageux {100 * nuage.sum() / nv:.0f} %, bas {100 * bas.sum() / nv:.0f} %, moyens {100 * moyen.sum() / nv:.0f} %, hauts {100 * haut.sum() / nv:.0f} %, '
                    f'nuage sans sommet écarté {100 * sans.sum() / nv:.1f} %, valide {100 * valide.mean():.0f} %, nuit {100 * nuit.mean():.0f} % (brouillard ajouté {100 * ajout.sum() / nv:.1f} %)')

champs_merc = lambda t: memo(('champs', iso(t)), champs, t, GMERC)

def mer_stations(c, g):
    """Mer de nuages vue par satellite, station de ski par station (stations3d.json ; points AROME 1 km de grilles.json, avec leur altitude).
    n : pour chacune des trois altitudes (sommet, milieu, bas ; points à ±200 m), [part de points nuageux, part de nuages bas], masque brut sans lissage.
    z : sommet de la mer de nuages quand des nuages bas couvrent les points d'en bas et que ceux d'en haut sont clairs (altitude qui sépare le mieux
    les deux, au pas de 50 m) ; cth : hauteur médiane du sommet donnée par le satellite sur ces nuages bas. Pixels de 0,02° (~2 km), masque MSG
    (~4 x 5 km) : un ordre de grandeur, pas au mètre près. Sert à griser une altitude qui est dans les nuages, jamais à en retirer."""
    try: ST = json.load(open('stations3d.json')); GR = json.load(open('grilles.json'))
    except Exception as e: log('mer de nuages : stations', repr(e)[:120]); return None
    o = {}
    for s in ST:
        p = np.asarray(GR.get(s['id']) or [], 'f8')
        if len(p) < 30: continue
        j = np.clip(np.round((BB[3] - p[:, 0]) / PAS - .5).astype(int), 0, g.h - 1); i = np.clip(np.round((p[:, 1] - BB[0]) / PAS - .5).astype(int), 0, g.w - 1)
        v = c['valide'][j, i]
        if v.mean() < .8: continue
        al = p[:, 2][v]; nu = c['nuage'][j, i][v].astype('f4'); ba = c['bas'][j, i][v].astype('f4'); zc = c['z'][j, i][v]
        Z = [s['h'], round((s['h'] + s['b']) / 2 / 50) * 50, s['b']]; niv = []
        for zz in Z:
            m = np.abs(al - zz) <= 200
            if m.sum() < 4: m = np.abs(al - zz) <= 400
            niv.append([round(float(nu[m].mean()), 2), round(float(ba[m].mean()), 2)] if m.sum() >= 4 else None)
        top, best = None, 0.
        for zz in range(int(al.min()) // 50 * 50 + 150, int(al.max()) - 100, 50):
            d, u = al < zz, al >= zz
            if d.sum() < 10 or u.sum() < 10: continue
            fd, fu = float(ba[d].mean()), float(nu[u].mean())
            if fd >= .6 and fu <= .25 and fd - fu > best: best, top = fd - fu, zz
        r = dict(n=niv)
        if top:
            q = zc[(al < top) & (ba > 0) & np.isfinite(zc)]; r['z'] = int(top)
            if len(q) >= 5: r['cth'] = int(round(float(np.median(q)) / 50) * 50)
        o[s['id']] = r
    log('mer de nuages vue par satellite :', ', '.join(f"{k} {x['z']} m" for k, x in o.items() if 'z' in x) or 'aucune')
    return o

def sat_webp(t):
    c = champs(t, G4326, 'grille'); v = c['valide']; tot, fr = fractions(c, 1.3, 3)      # pixel 0,02° ~ 1,5 x 2,2 km
    img = np.dstack([np.round(tot * 255), np.round(fr['bas'] * 255), v * 255]).astype('uint8')
    Image.fromarray(img, 'RGB').save(f'{D}/sat.webp.tmp', 'webp', lossless=True, quality=100, method=4)       # mis en place à la fin (avec sat.json)
    log('sat.webp', iso(t), ':', c['txt']); o = dict(nuit_g=round(c['nuit_g'], 4), nuit=round(c['nuit'], 3))
    try:   # mer de nuages par station (sat.json « mont »)
        m = mer_stations(c, G4326)
        if m: o['mont'] = dict(t=iso(t), s=m)
    except Exception as e: log('mer de nuages', repr(e)[:200])
    return o

ir_brut = lambda tm: memo(('irb', iso(tm)), lambda: getmap(IR, tm, GMERC, STY_IR, FW, FH, lin=True)[0])     # image grise brute (partagée)

def ir_plein(tm):
    """Température de brillance (K) IR 10,5 µm MTG à la date tm sur l'emprise des cartes (1500 x 938) ; partagée entre les étapes (ne pas modifier)."""
    def f():
        a = ir_brut(tm)
        b = 255. - a[..., :3].astype('f4').mean(-1)                              # gris : 1 -> blanc (#FEFEFE), 255 -> noir (#010101)
        bt = TMIN + (np.clip(b, 1, 255) - 1) / 254 * (TMAX - TMIN); bt[a[..., 3] == 0] = np.nan; return bt
    return memo(('ir', iso(tm)), f)

def ir_bt(t, mer=None):
    """Température de brillance (K) IR 10,5 µm MTG sur l'emprise des cartes (1500 x 938) ; image MTG la plus proche (pas de 10 min)."""
    tm = t - dt.timedelta(minutes=t.minute % 10); bt = ir_plein(tm); b = 1 + (bt - TMIN) / (TMAX - TMIN) * 254     # b = 255 - gris
    if mer is not None and mer.any():                                            # contrôle du recalage : mer claire en décembre ~ 285-290 K
        m = cv2.resize(mer.astype('u1'), (FW, FH), interpolation=cv2.INTER_NEAREST) > 0
        log('IR', iso(tm), f'gris médian mer claire {np.nanmedian(255 - b[m]):.0f} -> {np.nanmedian(bt[m]):.1f} K ; BT p1/p50/p99 {np.nanpercentile(bt, 1):.0f}/{np.nanpercentile(bt, 50):.0f}/{np.nanpercentile(bt, 99):.0f} K')
    return bt

def ecrit_satn(f, P):
    a = np.vstack([np.clip(p, 0, 255) for p in P]).round().astype('uint8')
    Image.fromarray(a).convert('RGB').save(f'{D}/{f}.tmp', 'webp', quality=80, method=5); os.replace(f'{D}/{f}.tmp', f'{D}/{f}')

# ---------- épaisseur des nuages moyens et hauts vue en infrarouge (émissivité) ----------
# Le satellite ne voit que le sommet : un nuage moyen ou haut opaque cache tout ce qui est dessous (la prévision y met souvent des nuages bas),
# un voile de cirrus laisse voir le sol. Émissivité effective à 10,5 µm : e = (B(Ts) - B(BT)) / (B(Ts) - B(Tn)), B = loi de Planck,
# Ts = surface sans nuage alentour (surface()), BT = température de brillance observée, Tn = température d'un nuage opaque dont le sommet
# est à la hauteur donnée par msg_fes:cth (5e centile de BT par tranche de 500 m sur l'image : les plus froids à cette hauteur sont opaques).
# Essai du 13/12/2026 (outils/nuages_obs_test.py, 18 heures de jour et de nuit) : e suit la brillance du visible (Geo Colour) sur les nuages
# moyens et hauts (corrélation +0,4 à +0,7 ; e < 0,3 : visible 0,49-0,54, e > 0,85 : 0,62-0,72), bien mieux que l'écart IR 10,8 - 12,0 µm
# (-0,25 à -0,4) ; EUMETView ne publie ni type de nuage ni épaisseur optique (GetCapabilities : 116 couches, aucune). Dans les cartes observées,
# la part opaque 0,85 x (moyens + 0,6 hauts) x e s'ajoute au panneau 0 (épaisseur vue d'en haut, jamais moins que les nuages bas) :
# rendu proche de la prévision (13/12, 12 h à 15 h UTC, AROME 09Z : opacité moyenne France 0,68 contre 0,65-0,67 en prévision et 0,71-0,72
# avant ; opaque à plus de 95 % sur 30-33 % de la carte contre 36-37 % en prévision et 47-49 % avant ; corrélation au visible inchangée, 0,83-0,87).
# Près des nuages bas (à moins de ~9 km, brouillard de nuit compris) rien ne change : sur 18 heures, aucun pixel de nuage bas moins opaque.
BAS_E = .85                    # épaisseur donnée à un nuage moyen/haut opaque (ancienne règle du shader : nuages bas = 0,85 x panneau 1)
def planck(T, lam=10.5e-6): return 1.191042e-16 / lam ** 5 / np.expm1(1.438777e-2 / (lam * np.asarray(T, 'f8')))
def emissivite(c, bt):
    """Émissivité (0-1, grille 750 x 469) des nuages moyens et hauts ; 1 ailleurs, et là où on ne peut pas trancher (nuage aussi chaud que
    la surface, hauteur du sommet inconnue, trop peu de nuages pour caler Tn). bt : température de brillance (K) sur la même grille."""
    v = c['valide'] & np.isfinite(bt); z = c['z']; mh = (c['moyen'] | c['haut']) & v & np.isfinite(z); e = np.ones(bt.shape, 'f4')
    if mh.sum() < 500: return e
    clair = v & ~c['nuage']; ts = surface(np.nan_to_num(bt, nan=280.), clair) if clair.sum() > 100 else np.full(bt.shape, float(np.nanpercentile(bt[v], 95)), 'f4')
    zs = np.arange(0, 14000, 500); T = np.full(len(zs), np.nan)
    for i, z0 in enumerate(zs):
        q = mh & (z >= z0 - 500) & (z < z0 + 1000)
        if q.sum() > 200: T[i] = np.percentile(bt[q], 5)
    ok = np.isfinite(T)
    if ok.sum() < 2: return e
    T = np.minimum.accumulate(np.interp(zs, zs[ok], T[ok]))                 # plus haut, jamais plus chaud
    Tn = np.interp(np.nan_to_num(z), zs, T); bs, bn = planck(ts), planck(Tn); den = bs - bn
    x = np.where((den > .08 * bs) & mh, (bs - planck(np.nan_to_num(bt, nan=280.))) / np.where(den > 0, den, 1), 1)   # moins de ~4 K d'écart : opaque
    e = lisse(np.clip(x, 0, 1).astype('f4'), mh, 2.)                     # moyenne locale (~5 km) sur les nuages moyens et hauts
    pres = cv2.dilate(c['bas'].astype('u1'), np.ones((9, 9), 'u1')) > 0      # nuages bas (brouillard de nuit compris) à moins de ~9 km :
    return np.where(mh & ~pres, e, 1).astype('f4')                          # épaisseur d'avant, jamais plus transparent

def epaisseur(lo, mo, hi, e):
    """Panneau 0 des cartes observées : nuages bas, ou part opaque des nuages moyens et hauts si elle est plus forte (0-255).
    Là où il y a des nuages bas (dès 15 % du pixel), les moyens et hauts voisins restent comptés opaques comme avant : un brouillard ou un
    nuage bas n'est jamais rendu plus transparent qu'avant (bords des plages de nuages bas, mélangés aux nuages plus hauts par le lissage)."""
    e = np.maximum(e, np.clip(lo / (.15 * 255), 0, 1))
    return np.maximum(lo, BAS_E * (255 - (255 - mo) * (255 - .6 * hi) / 255) * e)

def ir_repli(t, mer=None):
    """Température de brillance (K, 1500 x 938) de l'heure t ; infrarouge pas encore publié (~20 min de retard) : le plus récent des 30 min
    d'avant (le froid des sommets varie lentement ; sans lui, l'épaisseur des nuages tomberait à zéro et la dernière image paraîtrait
    transparente). -> (bt ou None, True si de la bonne heure)."""
    try: return ir_bt(t, mer), True
    except Exception as e: log('IR', repr(e)[:200])
    for k in (10, 20, 30):
        try: bt = ir_bt(t - dt.timedelta(minutes=k), mer); log('IR : repris de', k, 'min avant'); return bt, False
        except Exception: pass
    return None, False

def emis_merc(t, bt=None):
    """Émissivité (750 x 469) à l'heure du masque t, partagée entre les étapes ; None sans infrarouge. bt : infrarouge déjà lu (1500 x 938)."""
    def f():
        b = bt if bt is not None else ir_repli(t)[0]
        if b is None: return None
        e = emissivite(champs_merc(t), cv2.resize(np.nan_to_num(b, nan=280.).astype('f4'), (FW // 2, FH // 2), interpolation=cv2.INTER_AREA))
        log('émissivité', iso(t), f': nuages moyens et hauts semi-transparents (e < 0,5) {100 * (e < .5).mean():.0f} % de la carte'); return e
    return memo(('emis', iso(t)), f)

def satn(t):
    """Une échéance observée au format des cartes nuages prévues -> satn/<HHMM>.webp."""
    c = champs_merc(t); v = c['valide']; up = lambda x: cv2.resize(x.astype('f4'), (FW, FH), interpolation=cv2.INTER_LINEAR)
    _, fr = fractions(c, 1.5, 4); lo, mo, hi = (up(fr[k]) * 255 for k in ('bas', 'moyen', 'haut'))      # pixel ~2,3 km
    bt, ir = ir_repli(t, c['mer'])     # ir=False : refaite au passage suivant avec l'infrarouge de la bonne heure
    BT = np.clip((295 - np.nan_to_num(bt, nan=295)) * 3, 0, 255) if bt is not None else np.zeros((FH, FW), 'f4')
    e = emis_merc(t, bt) if bt is not None else None
    E = up(e) if e is not None else np.ones((FH, FW), 'f4')                    # sans infrarouge : opaque (comme avant)
    f = f'satn/{t:%H%M}.webp'; ecrit_satn(f, [epaisseur(lo, mo, hi, E), 255 - (255 - mo) * (255 - .6 * hi) / 255, BT, up(v) * 255])
    log('satn', iso(t), ':', c['txt'])           # ir=False : texture absente ; brouillard=False : RGB Fog absent la nuit -> refaite au passage suivant
    return dict(t=iso(t), f=f, ep=1, **({} if ir else dict(ir=False)), **({} if c['fog_ok'] else dict(brouillard=False)))

# ---------- nuages estimés à l'heure du dernier radar : masque MSG mis à jour par l'IR MTG, puis déplacé (flot optique IR) ----------
def heure_radar():
    """Heure de la dernière image radar observée (radar/radar.json, écrit juste avant dans le même passage)."""
    j = json.load(open(f'{D}/radar.json')); return lit_t(j['t'][j.get('obs', len(j['t'])) - 1])

def classes(c):
    """0 clair, 1 nuage bas, 2 moyen, 3 haut (uint8)."""
    return np.select([c['haut'], c['moyen'], c['bas'], c['nuage']], [3, 2, 1, 2], 0).astype('u1')

def base(tc):
    """Classes de nuages et validité du dernier masque nuageux (grille 750 x 469) : du passage en cours, sinon du fichier sat_base.npz."""
    f = f'{D}/sat_base.npz'
    try:
        z = np.load(f)
        if str(z['t']) == iso(tc): return z['k'], z['v'].astype(bool)
    except Exception: pass
    c = champs_merc(tc); k, v = classes(c), c['valide']
    try: e = emis_merc(tc)
    except Exception as x: log('émissivité', repr(x)[:150]); e = None
    try: np.savez_compressed(f, t=iso(tc) if c['fog_ok'] else '', k=k, v=v.astype('u1'), **({} if e is None else dict(e=np.round(e * 255).astype('u1'))))
    except Exception as e: log('sat_base', repr(e)[:150])
    return k, v

def eps_base(tc):
    """Émissivité du dernier masque nuageux (750 x 469) : du fichier sat_base.npz (écrit par base()), sinon calculée ; 1 partout à défaut."""
    try:
        z = np.load(f'{D}/sat_base.npz')
        if str(z['t']) == iso(tc) and 'e' in z: return z['e'].astype('f4') / 255
    except Exception: pass
    try: e = emis_merc(tc)
    except Exception as x: log('émissivité', repr(x)[:150]); e = None
    return e if e is not None else np.ones((FH // 2, FW // 2), 'f4')

def deplace(x, F, f, interp=cv2.INTER_NEAREST):
    """x déplacé de f fois le flot F (pixels par 10 min, grille 750 x 469 ; mis à l'échelle si x est plus fin) : x'(p) = x(p - f F)."""
    h, w = x.shape[:2]; s = w / F.shape[1]
    if s != 1: F = cv2.resize(F, (w, h), interpolation=cv2.INTER_LINEAR) * s
    gy, gx = np.mgrid[0:h, 0:w].astype('f4')
    return cv2.remap(np.ascontiguousarray(x), gx - F[..., 0] * f, gy - F[..., 1] * f, interp, borderMode=cv2.BORDER_REPLICATE)

def flot(a, b):
    """Déplacement de a vers b (pixels de la grille, 0-1 en entrée) : Farneback lissé comme flux() de collecte.py, pondéré par le relief de
    l'image (contours et texture des nuages : l'intérieur des plages uniformes, où Farneback ne voit rien, prend le mouvement de leurs bords)."""
    q = lambda z: cv2.GaussianBlur((np.clip(np.nan_to_num(z), 0, 1) * 255).astype('uint8'), (0, 0), 1)
    A, B = q(a), q(b); f = cv2.calcOpticalFlowFarneback(A, B, None, .5, 5, 31, 4, 7, 1.5, cv2.OPTFLOW_FARNEBACK_GAUSSIAN)
    gr = lambda X: np.hypot(cv2.Sobel(X, cv2.CV_32F, 1, 0), cv2.Sobel(X, cv2.CV_32F, 0, 1))
    p = cv2.GaussianBlur((gr(A) + gr(B)) * ((A > 25) | (B > 25)), (0, 0), 2) + 1   # relief des nuages seulement (le sol ne bouge pas)
    F = np.dstack([cv2.GaussianBlur(f[..., c] * p, (0, 0), 12) / cv2.GaussianBlur(p, (0, 0), 12) for c in (0, 1)])
    n = np.hypot(F[..., 0], F[..., 1]); return F * np.minimum(1, 14 / np.maximum(n, 1e-6))[..., None]        # au plus ~30 km / 10 min

def moy_locale(x, m, s):
    """Moyenne de x sur les pixels m, lissée (écart type s pixels) ; poids renvoyé à part."""
    w = cv2.GaussianBlur(m.astype('f4'), (0, 0), s); return cv2.GaussianBlur(np.where(m, x, 0).astype('f4'), (0, 0), s) / np.maximum(w, 1e-6), w

def surface(bt, clair):
    """Température attendue de la surface sans nuage : moyenne locale des pixels clairs (~20 km), complétée à plus grande échelle (~90 km)."""
    g = float(np.median(bt[clair])) if clair.sum() > 100 else 280.
    v1, w1 = moy_locale(bt, clair, 8); v2, w2 = moy_locale(bt, clair, 40); v2 = np.where(w2 > 1e-3, v2, g); a = np.clip(w1 / .05, 0, 1)
    return a * np.where(w1 > 1e-6, v1, v2) + (1 - a) * v2

_MONT = []
def montagne():
    """Relief tourmenté (grille 750 x 469) : au moins 800 m d'écart d'altitude à ~14 km alentour (13 % de la grille : Alpes, Pyrénées, Corse,
    Massif central, Jura, Vosges...)."""
    if not _MONT:
        Z = relief(GMERC); k = np.ones((13, 13), 'u1'); _MONT.append((cv2.dilate(Z, k) - cv2.erode(Z, k)) >= 800)
    return _MONT[0]

def estime_classes(K, F, f):
    """Classes de nuages estimées f x 10 min après le masque K, avec le flot F. Essai sur 42 cas (12-13/12/2026, outils/sat_estime_test.py),
    contre l'image réelle suivante : l'ancienne méthode (masque mis à jour par l'infrarouge puis tout déplacé) exagérait en montagne
    (Saint-Pierre-de-Chartreuse +5 points en moyenne, jusqu'à 37 % -> 76 % le 13/12 à 10 h 40 pour 37 % en réalité) et effaçait plus souvent
    les nuages bas (19 % des pixels de nuages bas réels vus clairs dans les Alpes, 12,5 % en France). D'où :
    - en montagne (relief tourmenté) : dernière image réelle telle quelle (nuages accrochés au relief : le flot, mesuré sur les nuages qui
      bougent, ne s'y applique pas ; Alpes : erreur moyenne 9,6 points contre 10,8) ;
    - ailleurs : nuages moyens et hauts déplacés ; nuages bas déplacés ET gardés là où ils étaient (un brouillard ne disparaît jamais d'une
      estimation : nuages bas réels vus clairs 8 % au lieu de 12,5 %) ; plus de mise à jour par l'infrarouge (elle dégradait le résultat).
    Contrôle sur 26 autres cas (11-13/12) : erreur moyenne France 5,8 (ancienne 6,5), Alpes 5,5 (6,8), Chartreuse 5,7 (7,7), Grenoble 7,3 (11,4).
    Variante « hybride partout » essayée (en montagne aussi, nuages moyens et hauts déplacés, nuages bas gardés en place) : moins bonne en
    montagne sur ces 26 cas (Alpes 6,3, Chartreuse 6,6, Grenoble 8,6) ; avec en plus les nuages bas déplacés : Chartreuse +7,7 de biais sur les 42."""
    mh = deplace(np.where(K >= 2, K, 0).astype('u1'), F, f); bas = K == 1
    bas = bas | (deplace(bas.astype('u1'), F, f) > 0)
    return np.where(montagne(), K, np.where(mh > 0, mh, np.where(bas, 1, 0))).astype('u1')

DBG = None                     # essais (outils/sat_estime_test.py) : dict où avance() dépose ses champs intermédiaires
RSS = 'msg_rss:rgb_microphysics_nrt'
def rss_bt(t):
    """Température de brillance (K) IR 10,8 µm du balayage rapide MSG (5 min, Europe) : canal bleu du RGB Day Microphysics
    (recette EUMETSAT : IR10.8 de 203 à 323 K, gamma 1), grille 750 x 469 (pixel SEVIRI ~4-5 km sur la France)."""
    def f():
        a, _ = getmap(RSS, t, GMERC, lin=True)
        bt = 203 + a[..., 2].astype('f4') / 255 * 120; bt[a[..., 3] == 0] = np.nan; return bt
    return memo(('rss', iso(t)), f)
SOURCES = {IR: dict(pas=10, bt=lambda t: ir_plein(t), nom='IR MTG'), RSS: dict(pas=5, bt=rss_bt, nom='IR MSG balayage rapide')}

def avance(tc, tr, dern):
    """Nuages estimés à l'heure tr (dernier radar) à partir du masque nuageux tc et de l'infrarouge le plus récent.
    dern : {couche IR: dernière date}. On essaie les sources de la plus récente (France balayée le plus tard) à la plus ancienne.
    -> (entrée de la liste nuages, fractions totale / basse sur la grille 750 x 469 pour sat.webp, infos)."""
    t0 = time.time(); ec = eff(tc, 'msg_fes:clm'); fk = ThreadPoolExecutor(1).submit(base, tc); err = []
    for src in sorted(dern, key=lambda c: (eff(dern[c], c), c == IR), reverse=True):
        til, pas, BTf = dern[src], SOURCES[src]['pas'] * MIN, SOURCES[src]['bt']; ei = eff(til, src); d0 = ec - dec(src) * MIN
        b0 = d0 - (d0.minute % (pas // MIN)) * MIN - d0.second * dt.timedelta(seconds=1)
        tcal = min([x for x in (b0, b0 + pas) if x <= til] or [til], key=lambda x: abs(eff(x, src) - ec)); tp = til - 10 * MIN; TT = sorted({til, tp, tcal})
        with ThreadPoolExecutor(3) as e:
            R = {t: e.submit(BTf, t) for t in TT}; BT = {}
            for t in TT:
                try: BT[t] = R[t].result()
                except Exception as x: log('estimation :', src, iso(t), repr(x)[:150])
        if til in BT and tp in BT: break
        err.append(src)
    else: raise RuntimeError(f'pas assez d’images IR pour le déplacement ({", ".join(err)})')
    K, V = fk.result(); nom = SOURCES[src]['nom']; K0 = K
    if tcal not in BT: tcal = til
    gw, gh = FW // 2, FH // 2; dn = lambda b: cv2.resize(np.nan_to_num(b, nan=290.), (gw, gh), interpolation=cv2.INTER_AREA)
    bt = {t: dn(BT[t]) for t in BT}; nuage = K > 0; Vc = V & np.isfinite(cv2.resize(BT[tcal], (gw, gh), interpolation=cv2.INTER_NEAREST))
    ts = surface(bt[tcal], Vc & ~nuage)
    z = lambda b: np.clip((ts - b + 2) / 70, 0, 1); F = flot(z(bt[tp]), z(bt[til]))     # 0 = surface attendue, 1 = 68 K plus froid
    km = emprise.L / gw * 111.2 * math.cos(math.radians(46)); vit = np.hypot(F[..., 0], F[..., 1]) * km * 6
    info = dict(base=iso(tc), source=src, vitesse=round(float(np.median(vit[nuage & V])), 1) if (nuage & V).any() else None)
    tb = ec; K = estime_classes(K0, F, (tr - tb) / (10 * MIN))
    c2 = dict(nuage=K > 0, bas=K == 1, moyen=K == 2, haut=K == 3, valide=V); up = lambda x: cv2.resize(x.astype('f4'), (FW, FH), interpolation=cv2.INTER_LINEAR)
    _, fr = fractions(c2, 1.5, 4); lo, mo, hi = (up(fr[k]) * 255 for k in ('bas', 'moyen', 'haut'))
    BTe = deplace(cv2.resize(np.nan_to_num(BT[til], nan=295.).astype('f4'), (FW, FH), interpolation=cv2.INTER_LINEAR), F, (tr - ei) / (10 * MIN), cv2.INTER_LINEAR)
    if DBG is not None: DBG.update(K0=K0, K=K, V=V, F=F, bt=bt, ts=ts, til=til, tcal=tcal, ei=ei, ec=ec, tb=tb, tr=tr, src=src)
    e0 = eps_base(tc); e = np.where(montagne(), e0, deplace(e0, F, (tr - tb) / (10 * MIN), cv2.INTER_LINEAR))   # suit les nuages moyens/hauts
    e[cv2.dilate((K == 1).astype('u1'), np.ones((9, 9), 'u1')) > 0] = 1                                      # près des nuages bas estimés : comme avant
    f = f'satn/e{tr:%H%M}.webp'; ecrit_satn(f, [epaisseur(lo, mo, hi, up(e)), 255 - (255 - mo) * (255 - .6 * hi) / 255, np.clip((295 - BTe) * 3, 0, 255), up(V) * 255])
    tot, frs = fractions(c2, 1., 2.5); info.update(dt=round((tr - tb) / MIN, 1))
    log('estimation', iso(tr), f': base {iso(tc)}, flot {nom} {iso(tp)} -> {iso(til)}, déplacement {info["dt"]:+.0f} min à',
        f'{info["vitesse"]} km/h (médiane), nuageux {100 * c2["nuage"][V].mean():.0f} %, bas {100 * c2["bas"][V].mean():.0f} %, en {time.time() - t0:.0f} s')
    return dict(t=iso(tr), f=f, estime=True, base=iso(tc), ep=1), (tot, frs['bas']), info

def flux_nuages(nu):
    """Mouvement des nuages entre échéances consécutives de la liste nuages (estimée comprise) -> satn/flux.webp, len(nuages)-1 tuiles empilées
    au format de flux.webp (cf. mouvement.py) ; flot optique sur les panneaux 0 et 1 (nuages bas, moyens/hauts), pondéré par eux là où la donnée
    est valide. -> 'satn/flux.webp', ou None en cas d'échec (fichier retiré : jamais de tuiles décalées par rapport à la liste)."""
    f = f'{D}/satn/flux.webp'
    try:
        if len(nu) < 2: raise ValueError(f'{len(nu)} échéance(s)')
        import mouvement
        B = [open(f'{D}/{x["f"]}', 'rb').read() for x in nu]
        def champs(i):
            A = np.asarray(Image.open(io.BytesIO(B[i])))[..., 0].astype('f4') / 255; P = A.reshape(4, -1, A.shape[1]); n = np.maximum(P[0], P[1])
            return n, n * (P[3] > .5)
        t0 = time.time(); w = mouvement.tuiles(B, champs, f'{D}/satn_fl_cache.npz', 'satellite : mouvement des nuages')
        open(f + '.tmp', 'wb').write(w); os.replace(f + '.tmp', f); log(f'mouvement des nuages en {time.time() - t0:.1f} s'); return 'satn/flux.webp'
    except Exception as e:
        log('mouvement des nuages : échec', repr(e)[:200])
        try: os.remove(f)
        except OSError: pass

def vers_4326(x):
    """Grille Mercator 750 x 469 -> grille de sat.webp (825 x 530) ; NaN hors de l'emprise des cartes."""
    gw, gh = FW // 2, FH // 2; col = (G4326.lon - LON0) / (W / K) * gw - .5
    ym = np.degrees(np.log(np.tan(np.pi / 4 + np.radians(G4326.lat) / 2))); row = (my(51.5) - ym) / (H / K) * gh - .5
    mx, my_ = np.meshgrid(col.astype('f4'), row.astype('f4'))
    return cv2.remap(np.asarray(x, 'f4'), mx, my_, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=float('nan'))

# ---------- brouillard et nuages bas ratés par le masque, le jour ----------
def doute_visible(a, fr, t, dos=None):
    """26/12 (Raph, Bons-en-Chablais : brouillard sur tout le bassin lémanique, « Soleil » affiché) : le masque nuageux MSG classe parfois « clair » une nappe de
    nuages bas pourtant bien blanche sur l'image en couleurs. Stations du 26/12, 10 h et 11 h UTC, là où le masque dit clair : image grise et claire (moyenne des
    couleurs > 125, écart entre couleurs < 16) : couvert mesuré 7 fois sur 7 ; image sombre (< 105) : 0 fois sur 31. La neige au sol a la même apparence : le site
    ne conclut au nuage que si l'air est humide (20 stations grises à >= 85 % d'humidité prévue : une seule sèche ; 34 grises et sèches, Alpes enneigées).
    a : sat.webp (RGB) ; fr : images « jour » ; t : heure des nuages. Renvoie (a avec B = 255 - 100 x part douteuse, heure de l'image) ou (a, None).
    Lumière : sous 10° de soleil l'image est trop sombre (nuages bas du 26/12 : brillance médiane 52 à 6-8°, 170 à 12-16°). Pour chaque point, on prend donc la
    dernière image où le soleil était à 11° au moins, vieille de 2 h au plus (en fin d'après-midi, le brouillard en place tient) ; sans image, B = 250 : « on ne sait pas »
    (le site ne retire alors pas de nuages bas prévus dans un air saturé). La nuit, rien."""
    J = sorted([x for x in fr if x.get('type') == 'jour' and -1200 <= (t - lit_t(x['t'])).total_seconds() <= 7200], key=lambda x: x['t'], reverse=True)
    la, lo = G4326.lat[:, None], G4326.lon[None, :]; jour = hauteur_soleil(t, la, lo) > -1
    if not jour.any(): return a, None
    gris = np.zeros(a.shape[:2], bool); vu = np.zeros(a.shape[:2], bool)
    for x in J:
        n = (hauteur_soleil(lit_t(x['t']), la, lo) >= 11) & ~vu
        if n.sum() < 200: continue                                               # rien de nouveau dans cette image
        c = np.asarray(Image.open(f'{dos or D}/{x["f"]}').convert('RGB')).astype('f4')
        c = cv2.resize(cv2.blur(c, (5, 5)), (FW // 2, FH // 2), interpolation=cv2.INTER_AREA); R, V, Bl = (vers_4326(c[..., i]) for i in range(3))
        with np.errstate(invalid='ignore'): g = ((R + V + Bl) / 3 > 125) & (np.maximum(np.maximum(R, V), Bl) - np.minimum(np.minimum(R, V), Bl) < 16)
        n &= np.isfinite(R); gris |= n & g; vu |= n
    ok = a[..., 2] > 0; cl = ok & jour & (a[..., 0] < 90); q = cl & gris; ns = cl & ~vu
    a = a.copy(); a[..., 2][ok] = 255; a[..., 2][q] = 155; a[..., 2][ns] = 250
    h = J[0]['t'] if J else iso(t)
    log(f'nappes grises sous un masque clair : {100 * q.sum() / max(1, ok.sum()):.1f} % de la grille, clair sans image assez éclairée : {100 * ns.sum() / max(1, ok.sum()):.1f} % (images jusqu\'à {h})'); return a, h

# ---------- images d'affichage brutes ----------
JOUR = [('mtg_fd:rgb_geocolour', ''), ('msg_fes:rgb_natural', '')]
NUIT = [('mtg_fd:ir105_hrfi', 'mtg_fd_ir105_hrfi_grayscale'), ('msg_fes:rgb_fog', '')]
def images(deja):
    try: tl, pas = cap('mtg_fd:rgb_geocolour')
    except Exception as e:
        log('GetCapabilities geocolour', repr(e)[:150]); tl = dt.datetime.now(dt.timezone.utc).replace(second=0, microsecond=0); tl -= dt.timedelta(minutes=tl.minute % 10 + 20); pas = 10
    T = []
    tl -= dt.timedelta(minutes=tl.minute % 15)                                    # dates fixes (quarts d'heure ramenés au pas MTG) : réutilisables d'un passage à l'autre
    for k in range(NFR):
        t = tl - dt.timedelta(minutes=15 * k); t -= dt.timedelta(minutes=t.minute % pas)
        if t not in T: T.append(t)
    def une(t):
        f = f'sat/{t:%H%M}.webp'; ty = 'jour' if hauteur_soleil(t, 46.5, 2.5) > 5 else 'nuit'
        if f in deja and deja[f].get('t') == iso(t) and deja[f].get('type') == ty and os.path.exists(f'{D}/{f}'): return dict(t=iso(t), f=f, type=ty)
        for couche, style in (JOUR if ty == 'jour' else NUIT):
            if reste() < 5: log('image', iso(t), ': plus le temps'); break
            try:
                a = ir_brut(t) if couche == IR else getmap(couche, t, GMERC, style, FW, FH, lin=True)[0]
                if 'ir105' in couche:                                             # contraste : ~290 K (sol, mer) noir -> ~220 K (sommets froids) blanc
                    g = np.clip((a[..., :3].astype('f4').mean(-1) - 25) / 160, 0, 1) ** .9 * 255; a = np.dstack([g, g, g]).astype('uint8')
                Image.fromarray(a).convert('RGB').save(f'{D}/{f}.tmp', 'webp', quality=75, method=4); os.replace(f'{D}/{f}.tmp', f'{D}/{f}')
                log('image', iso(t), ty, couche, f'{os.path.getsize(f"{D}/{f}") // 1000} ko'); return dict(t=iso(t), f=f, type=ty)
            except Exception as e: log('image', repr(e)[:200])
        return None
    return T, une

def main():
    """Les téléchargements tournent dans des fils ; à l'échéance (LIMITE), on écrit sat.json avec ce qui est prêt et on sort (os._exit)."""
    if BRUT: os.makedirs(f'{D}/sat_brut', exist_ok=True)
    elif os.path.isdir(f'{D}/sat_brut'): shutil.rmtree(f'{D}/sat_brut', ignore_errors=True)
    for dos in ('sat', 'satn'):
        for n in os.listdir(f'{D}/{dos}'):
            if n.endswith('.tmp'): os.remove(f'{D}/{dos}/{n}')
    try: ancien = json.load(open(f'{D}/sat.json'))
    except Exception: ancien = {}
    if ancien and not emprise.meme(ancien): log('emprise des cartes changée : tout est refait'); ancien = {}
    fin = lambda: T0 + LIMITE
    ex = ThreadPoolExecutor(6); exc = ThreadPoolExecutor(len(COUCHES))
    # 1. dernières dates disponibles (masque nuageux MSG, images MTG) ; retards de tous les produits utiles
    maintenant = dt.datetime.now(dt.timezone.utc); FC = {c: exc.submit(cap, c) for c in COUCHES}
    fc, fg = ex.submit(plus_recent, 'msg_fes:clm'), ex.submit(images, {x['f']: x for x in ancien.get('frames', [])})
    fir, frs, fth = exc.submit(plus_recent, IR, STY_IR), exc.submit(plus_recent, RSS), exc.submit(plus_recent, 'msg_fes:cth')
    try: tr = heure_radar()
    except Exception as e: log('radar.json', repr(e)[:150]); tr = None
    try: tc, pas = fc.result(timeout=30)
    except Exception as e:
        log('GetCapabilities clm', repr(e)[:150]); pas = 15; tc = dt.datetime.now(dt.timezone.utc).replace(second=0, microsecond=0); tc -= dt.timedelta(minutes=tc.minute % 15 + 15)
    # 2. sat.webp : dernière image (repli sur les précédentes), en priorité
    def nuages():
        for k in range(3):
            t = tc - dt.timedelta(minutes=pas * k)
            if reste() < 20: break
            try: return t, sat_webp(t)
            except Exception as e: log('nuages', iso(t), repr(e)[:200])
    fn = ex.submit(nuages)
    # 3. 12 échéances observées au format des cartes nuages (seules les nouvelles sont calculées, les plus récentes d'abord)
    vieux = {x['f']: x for x in ancien.get('nuages', [])}
    def une(t):
        f = f'satn/{t:%H%M}.webp'
        ok = f in vieux and vieux[f].get('t') == iso(t) and os.path.exists(f'{D}/{f}')
        if ok and vieux[f].get('ir', True) and vieux[f].get('brouillard', True): return vieux[f]
        if reste() < 20: return vieux[f] if ok else None
        try: return satn(t)
        except Exception as e: log('satn', iso(t), repr(e)[:200])
    FN = [ex.submit(une, tc - dt.timedelta(minutes=pas * k)) for k in range(NFR)]
    # 3 bis. nuages estimés à l'heure du dernier radar (masque + IR MTG plus récent, déplacés)
    def estime():
        dern = {}
        for c, f in ((IR, fir), (RSS, frs)):
            try: dern[c] = f.result(timeout=30)[0]
            except Exception as e: log('estimation : date', c, repr(e)[:150])
        r = None
        if tr is None or not (tc < tr <= tc + 75 * MIN): log('estimation : rien à faire', f'(radar {iso(tr) if tr else "?"}, masque {iso(tc)} : nuages au moins aussi récents)')
        else:
            try: r = avance(tc, tr, dern)
            except Exception as e: log('estimation', repr(e)[:300])
        return r
    fa = ThreadPoolExecutor(1).submit(estime)
    # 4. images d'affichage brutes
    ex2 = ThreadPoolExecutor(4)                                                   # à part : les images MTG sont lentes à servir
    try: TF, unef = fg.result(timeout=30); FF = [ex2.submit(unef, t) for t in TF]
    except Exception as e: log('images', repr(e)[:200]); FF = []
    def pret(f, t=0):
        try: return f.result(timeout=max(.01, min(t, fin() - time.time())) if t else max(.01, fin() - time.time()))
        except Exception: return None
    rn = pret(fn); nu = sorted([x for x in map(pret, FN) if x], key=lambda x: x['t']); fr = sorted([x for x in map(pret, FF) if x], key=lambda x: x['t'])
    if not fr: fr = [x for x in ancien.get('frames', []) if os.path.exists(f'{D}/{x["f"]}')]
    if not nu: nu = [x for x in ancien.get('nuages', []) if os.path.exists(f'{D}/{x["f"]}') and not x.get('estime')]
    ra = pret(fa)
    if ra and nu and ra[0]['base'] == nu[-1]['t'] and os.path.exists(f'{D}/{ra[0]["f"]}'): nu.append(ra[0])
    elif ra: ra = None; log('estimation : pas ajoutée (masque de base absent de la liste)')
    for dos, L in (('sat', fr), ('satn', nu)):
        g = {x['f'] for x in L} | {'satn/flux.webp'}
        for n in os.listdir(f'{D}/{dos}'):
            if f'{dos}/{n}' not in g and not n.endswith('.tmp'): os.remove(f'{D}/{dos}/{n}')
    nfl = flux_nuages(nu)
    est = {}
    if rn and ra and ra[0]['base'] == iso(rn[0]):                                # sat.webp : nuages estimés à l'heure du radar (dans l'emprise des cartes)
        try:
            a = np.array(Image.open(f'{D}/sat.webp.tmp').convert('RGB')); tot, bas = (vers_4326(x * 255) for x in ra[1]); m = np.isfinite(tot) & (a[..., 2] > 0)
            a[..., 0][m] = np.clip(tot[m], 0, 255).round(); a[..., 1][m] = np.clip(np.minimum(bas[m], tot[m]), 0, 255).round()
            Image.fromarray(a, 'RGB').save(f'{D}/sat.webp.tmp', 'webp', lossless=True, quality=100, method=4); est = dict(t_estime=ra[0]['t'])
            log(f'sat.webp estimé à {ra[0]["t"]} sur {100 * m.mean():.0f} % de la grille : nuageux {100 * a[..., 0][a[..., 2] > 0].mean() / 255:.0f} %')
        except Exception as e: log('sat.webp estimé', repr(e)[:200])
    if rn:                                                                       # brouillard raté par le masque : signalé au site, jamais bloquant
        try:
            a, td = doute_visible(np.array(Image.open(f'{D}/sat.webp.tmp').convert('RGB')), fr, lit_t(est.get('t_estime') or iso(rn[0])))
            if td: Image.fromarray(a, 'RGB').save(f'{D}/sat.webp.tmp', 'webp', lossless=True, quality=100, method=4); est['doute'] = td
        except Exception as e: log('nappes grises', repr(e)[:200])
    if rn: t, inf = rn; os.replace(f'{D}/sat.webp.tmp', f'{D}/sat.webp'); o = dict(t=iso(t), bbox=list(BB), w=SW, h=SH, img='sat.webp', **est)
    elif ancien.get('img') and os.path.exists(f'{D}/sat.webp'): inf = {k: ancien.get(k) for k in ('nuit_g', 'nuit', 'mont') if k in ancien}; o = {k: ancien.get(k) for k in ('t', 'bbox', 'w', 'h', 'img')}; log('nuages : on garde', o['t'])
    else: inf = {}; o = dict(t=None, bbox=list(BB), w=SW, h=SH, img=None)
    R = {}                                                                        # retards (min) au moment du passage
    for c, f in FC.items():
        for g in ({'msg_fes:clm': fc, IR: fir, RSS: frs, 'msg_fes:cth': fth}.get(c, f), f):   # date sondée (un pas plus loin) si disponible
            try:
                if g.done(): R[c] = g.result()[0]; break
            except Exception: pass
    ret = {c: round((maintenant - t) / MIN) for c, t in R.items()}
    if tr: ret['radar'] = round((maintenant - tr) / MIN)
    log('retards (min) :', ', '.join(f'{c} {v}' + (f' (France vue il y a ~{v - dec(c)})' if c != 'radar' else '') for c, v in sorted(ret.items(), key=lambda x: x[1])),
        '; absents :', ', '.join(c for c in COUCHES if c not in R) or 'aucun')
    if ra: log('écart nuages / radar :', f'masque {nu[-2]["t"] if len(nu) > 1 else "?"} -> estimé {ra[0]["t"]} = radar {iso(tr)}', ra[2])
    o.update(emp=emprise.L, frames=fr, nuages=nu, source='EUMETSAT (MSG/MTG), EUMETView', retards=ret, **inf, **({'nuages_fl': nfl} if nfl else {}))
    json.dump(o, open(f'{D}/sat.json.tmp', 'w'), separators=(',', ':')); os.replace(f'{D}/sat.json.tmp', f'{D}/sat.json')
    for dos in ('sat', 'satn'):                                                   # fichiers en cours d'écriture abandonnés
        for n in os.listdir(f'{D}/{dos}'):
            if n.endswith('.tmp'): os.remove(f'{D}/{dos}/{n}')
    if os.path.exists(f'{D}/sat.webp.tmp'): os.remove(f'{D}/sat.webp.tmp')
    log(f'sat.json écrit : nuages {o["t"]}, {len(nu)} échéances satn, {len(fr)} images en {time.time() - T0:.0f} s')
    sys.stdout.flush(); os._exit(0)                                               # sans attendre les téléchargements encore en cours

if __name__ == '__main__':
    main()
