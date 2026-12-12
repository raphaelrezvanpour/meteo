"""Nuages observés par satellite (EUMETSAT, EUMETView WMS, sans clé). Usage : python outils/satellite.py [dossier]  (défaut radar/, ou SAT_DIR)
- sat.webp (sans perte), grille équirectangulaire BB au pas de 0,02° : R = nuages (toutes couches) 0-255, fraction lissée ~5 km ;
  G = nuages bas (sommet < 2 500 m) 0-255 ; B = 255 si donnée valide. Masque nuageux MSG (msg_fes:clm) + hauteur du sommet (msg_fes:cth) ;
  la nuit (soleil sous -5° au point), les brouillards / nuages bas vus par le RGB « Fog / Low Clouds » (msg_fes:rgb_fog) s'ajoutent.
- satn/<HHMM>.webp : 12 dernières échéances (15 min, 3 h) au format des cartes nuages prévues (collecte.py, ecrire('nuages')) : 4 panneaux
  1500 x 938 empilés, Mercator sur l'emprise des cartes ; 0 = nuages bas, 1 = moyens/hauts combinés, 2 = clip((295 - BT) * 3) (IR 10,5 µm MTG),
  3 = 255 si donnée valide.
- sat/<HHMM>.webp : 12 images d'affichage brutes (le jour Geo Colour MTG, la nuit infrarouge 10,5 µm MTG en niveaux de gris).
Chaque étape est protégée : un échec est journalisé et n'empêche pas le reste. Durée bornée (SAT_LIMITE, 90 s)."""
import datetime as dt, io, json, math, os, re, shutil, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, cv2
from PIL import Image

URL = 'https://view.eumetsat.int/geoserver'
D = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('SAT_DIR', 'radar')
for d_ in ('sat', 'satn'): os.makedirs(f'{D}/{d_}', exist_ok=True)
BB = (-6., 41., 10.5, 51.6); PAS = .02; SW, SH = round((BB[2] - BB[0]) / PAS), round((BB[3] - BB[1]) / PAS)   # 825 x 530
# emprise Mercator des cartes (collecte.py) : W=2250, H=1406, LON0=-12.6, K=W/22.5 px/degré, haut = my(51.5)
W, H = 2250, 1406; K = W / 22.5; LON0 = -12.6; my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
RT = 6378137.0; M = lambda d: RT * math.radians(d)
BB3857 = (M(LON0), M(my(51.5) - H / K), M(LON0 + W / K), M(my(51.5))); FW, FH = 1500, 938
BAS, HAUT = 2500, 6500         # sommet des nuages bas ; au-dessus de HAUT : nuages hauts (comptés à 60 % comme dans les cartes prévues)
NFR = 12                       # échéances gardées (3 h)
TMIN, TMAX = 190., 301.        # IR 10,5 µm (style niveaux de gris) : valeur 1 (blanc) -> TMIN, 255 (noir) -> TMAX, linéaire (à recaler)
BRUT = os.environ.get('SAT_BRUT', '0') == '1'     # garde des images brutes dans sat_brut/ (contrôle)
T0 = time.time(); LIMITE = float(os.environ.get('SAT_LIMITE', 90))
S = requests.Session(); S.headers['User-Agent'] = 'Embellie-meteo/1.0 (site meteo non commercial)'
S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=4, pool_maxsize=16))
iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ')
def log(*a): print('satellite :', *a, flush=True)
def reste(): return LIMITE - (time.time() - T0)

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
    sans = nuage & np.isnan(z) if h is not None else np.zeros_like(nuage)
    nuage = nuage & ~sans          # « nuage » du masque sans hauteur de sommet : surtout du sol enneigé froid (Alpes, crépuscule) -> compté clair
    bas = nuage & (z < BAS); haut = nuage & (z >= HAUT); moyen = nuage & ~bas & ~haut     # (sommet inconnu seulement si cth manque : moyen)
    nuit = hauteur_soleil(t, g.lat[:, None], g.lon[None, :]) < -5; ajout = np.zeros_like(nuage); f = None     # sous -5° : 3,9 µm plus éclairé
    if nuit.any() and reste() > 15:
        try:
            f, bf = getmap('msg_fes:rgb_fog', t, g)
            fb = brouillard_nuit(f) & nuit & valide & ~(z >= BAS); ajout = fb & ~bas; bas |= fb; nuage |= fb; moyen &= ~fb
        except Exception as e: log('rgb_fog', repr(e)[:200])
    if BRUT and nom:
        open(f'{D}/sat_brut/{nom}_clm.png', 'wb').write(bc); couleurs(a, f'{nom} clm', 6)
        if bh: open(f'{D}/sat_brut/{nom}_cth.png', 'wb').write(bh); couleurs(h, f'{nom} cth', 15)
        if f is not None: Image.fromarray(f).save(f'{D}/sat_brut/{nom}_fog.png'); couleurs(f, f'{nom} fog', 15)
    nv = max(1, valide.sum())
    return dict(nuage=nuage, bas=bas, moyen=moyen, haut=haut, valide=valide, mer=mer, z=z, nuit=float(nuit.mean()), nuit_g=float(ajout.sum() / nv),
                txt=f'nuageux {100 * nuage.sum() / nv:.0f} %, bas {100 * bas.sum() / nv:.0f} %, moyens {100 * moyen.sum() / nv:.0f} %, hauts {100 * haut.sum() / nv:.0f} %, '
                    f'nuage sans sommet écarté {100 * sans.sum() / nv:.1f} %, valide {100 * valide.mean():.0f} %, nuit {100 * nuit.mean():.0f} % (brouillard ajouté {100 * ajout.sum() / nv:.1f} %)')

def sat_webp(t):
    c = champs(t, G4326, 'grille'); v = c['valide']; tot, fr = fractions(c, 1.3, 3)      # pixel 0,02° ~ 1,5 x 2,2 km
    img = np.dstack([np.round(tot * 255), np.round(fr['bas'] * 255), v * 255]).astype('uint8')
    Image.fromarray(img, 'RGB').save(f'{D}/sat.webp.tmp', 'webp', lossless=True, quality=100, method=4)       # mis en place à la fin (avec sat.json)
    log('sat.webp', iso(t), ':', c['txt']); return dict(nuit_g=round(c['nuit_g'], 4), nuit=round(c['nuit'], 3))

def ir_bt(t, mer=None):
    """Température de brillance (K) IR 10,5 µm MTG sur l'emprise des cartes (1500 x 938) ; image MTG la plus proche (pas de 10 min)."""
    tm = t - dt.timedelta(minutes=t.minute % 10)
    a, _ = getmap('mtg_fd:ir105_hrfi', tm, GMERC, 'mtg_fd_ir105_hrfi_grayscale', FW, FH, lin=True)
    b = 255. - a[..., :3].astype('f4').mean(-1)                                  # gris : 1 -> blanc (#FEFEFE), 255 -> noir (#010101)
    bt = TMIN + (np.clip(b, 1, 255) - 1) / 254 * (TMAX - TMIN); bt[a[..., 3] == 0] = np.nan
    if mer is not None and mer.any():                                            # contrôle du recalage : mer claire en décembre ~ 285-290 K
        m = cv2.resize(mer.astype('u1'), (FW, FH), interpolation=cv2.INTER_NEAREST) > 0
        log('IR', iso(tm), f'gris médian mer claire {np.nanmedian(255 - b[m]):.0f} -> {np.nanmedian(bt[m]):.1f} K ; BT p1/p50/p99 {np.nanpercentile(bt, 1):.0f}/{np.nanpercentile(bt, 50):.0f}/{np.nanpercentile(bt, 99):.0f} K')
    return bt

def satn(t):
    """Une échéance observée au format des cartes nuages prévues -> satn/<HHMM>.webp."""
    c = champs(t, GMERC); v = c['valide']; up = lambda x: cv2.resize(x.astype('f4'), (FW, FH), interpolation=cv2.INTER_LINEAR)
    _, fr = fractions(c, 1.5, 4); lo, mo, hi = (up(fr[k]) * 255 for k in ('bas', 'moyen', 'haut'))      # pixel ~2,3 km
    ir = True
    try: bt = ir_bt(t, c['mer']); BT = np.clip((295 - np.nan_to_num(bt, nan=295)) * 3, 0, 255)
    except Exception as e: log('IR', repr(e)[:200]); BT = np.zeros((FH, FW), 'f4'); ir = False
    P = [lo, 255 - (255 - mo) * (255 - .6 * hi) / 255, BT, up(v) * 255]
    a = np.vstack([np.clip(p, 0, 255) for p in P]).round().astype('uint8'); f = f'satn/{t:%H%M}.webp'
    Image.fromarray(a).convert('RGB').save(f'{D}/{f}.tmp', 'webp', quality=80, method=5); os.replace(f'{D}/{f}.tmp', f'{D}/{f}')
    log('satn', iso(t), ':', c['txt']); return dict(t=iso(t), f=f, **({} if ir else dict(ir=False)))     # ir=False : texture absente, refaite au passage suivant

# ---------- images d'affichage brutes ----------
JOUR = [('mtg_fd:rgb_geocolour', ''), ('msg_fes:rgb_natural', '')]
NUIT = [('mtg_fd:ir105_hrfi', 'mtg_fd_ir105_hrfi_grayscale'), ('msg_fes:rgb_fog', '')]
def images(deja):
    try: tl, pas = derniere('mtg_fd:rgb_geocolour')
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
                a, _ = getmap(couche, t, GMERC, style, FW, FH, lin=True)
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
    fin = lambda: T0 + LIMITE
    ex = ThreadPoolExecutor(6)
    # 1. dernières dates disponibles (masque nuageux MSG, images MTG)
    fc, fg = ex.submit(derniere, 'msg_fes:clm'), ex.submit(images, {x['f']: x for x in ancien.get('frames', [])})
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
        if ok and vieux[f].get('ir', True): return vieux[f]
        if reste() < 20: return vieux[f] if ok else None
        try: return satn(t)
        except Exception as e: log('satn', iso(t), repr(e)[:200])
    FN = [ex.submit(une, tc - dt.timedelta(minutes=pas * k)) for k in range(NFR)]
    # 4. images d'affichage brutes
    ex2 = ThreadPoolExecutor(4)                                                   # à part : les images MTG sont lentes à servir
    try: TF, unef = fg.result(timeout=30); FF = [ex2.submit(unef, t) for t in TF]
    except Exception as e: log('images', repr(e)[:200]); FF = []
    def pret(f, t=0):
        try: return f.result(timeout=max(.01, min(t, fin() - time.time())) if t else max(.01, fin() - time.time()))
        except Exception: return None
    rn = pret(fn); nu = sorted([x for x in map(pret, FN) if x], key=lambda x: x['t']); fr = sorted([x for x in map(pret, FF) if x], key=lambda x: x['t'])
    if not fr: fr = [x for x in ancien.get('frames', []) if os.path.exists(f'{D}/{x["f"]}')]
    if not nu: nu = [x for x in ancien.get('nuages', []) if os.path.exists(f'{D}/{x["f"]}')]
    for dos, L in (('sat', fr), ('satn', nu)):
        g = {x['f'] for x in L}
        for n in os.listdir(f'{D}/{dos}'):
            if f'{dos}/{n}' not in g and not n.endswith('.tmp'): os.remove(f'{D}/{dos}/{n}')
    if rn: t, inf = rn; os.replace(f'{D}/sat.webp.tmp', f'{D}/sat.webp'); o = dict(t=iso(t), bbox=list(BB), w=SW, h=SH, img='sat.webp')
    elif ancien.get('img') and os.path.exists(f'{D}/sat.webp'): inf = {k: ancien.get(k) for k in ('nuit_g', 'nuit')}; o = {k: ancien.get(k) for k in ('t', 'bbox', 'w', 'h', 'img')}; log('nuages : on garde', o['t'])
    else: inf = {}; o = dict(t=None, bbox=list(BB), w=SW, h=SH, img=None)
    o.update(frames=fr, nuages=nu, source='EUMETSAT (MSG/MTG), EUMETView', **inf)
    json.dump(o, open(f'{D}/sat.json.tmp', 'w'), separators=(',', ':')); os.replace(f'{D}/sat.json.tmp', f'{D}/sat.json')
    for dos in ('sat', 'satn'):                                                   # fichiers en cours d'écriture abandonnés
        for n in os.listdir(f'{D}/{dos}'):
            if n.endswith('.tmp'): os.remove(f'{D}/{dos}/{n}')
    if os.path.exists(f'{D}/sat.webp.tmp'): os.remove(f'{D}/sat.webp.tmp')
    log(f'sat.json écrit : nuages {o["t"]}, {len(nu)} échéances satn, {len(fr)} images en {time.time() - T0:.0f} s')
    sys.stdout.flush(); os._exit(0)                                               # sans attendre les téléchargements encore en cours

if __name__ == '__main__':
    main()
