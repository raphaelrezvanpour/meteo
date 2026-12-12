"""Nuages observés par satellite (EUMETSAT, EUMETView WMS, sans clé) -> sat.webp + sat.json + sat/<HHMM>.webp.
Usage : python outils/satellite.py [dossier]   (par défaut radar/, ou SAT_DIR)
- sat.webp (sans perte), grille équirectangulaire BB au pas de 0,02° : R = nuages (toutes couches) 0-255, fraction lissée ~5 km ;
  G = nuages bas (sommet < 2 500 m) 0-255 ; B = 255 si donnée valide. Masque nuageux MSG (msg_fes:clm) + hauteur du sommet (msg_fes:cth) ;
  la nuit (soleil couché au point), les nuages bas / brouillards repérés par le RGB « Fog / Low Clouds » (msg_fes:rgb_fog) s'ajoutent au canal G.
- sat/<HHMM>.webp : 12 dernières images pour l'affichage (3 h), en Mercator sur l'emprise des cartes (collecte.py), 1500 x 938 :
  le jour Geo Colour MTG, la nuit infrarouge 10,5 µm MTG en niveaux de gris (repli : RGB MSG).
Chaque étape est protégée : un échec est journalisé et n'empêche pas le reste. Durée bornée (~100 s)."""
import datetime as dt, io, json, math, os, re, shutil, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests
from PIL import Image
try: import cv2
except Exception: cv2 = None

URL = 'https://view.eumetsat.int/geoserver'
D = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('SAT_DIR', 'radar'); os.makedirs(f'{D}/sat', exist_ok=True)
BB = (-6., 41., 10.5, 51.6); PAS = .02; SW, SH = round((BB[2] - BB[0]) / PAS), round((BB[3] - BB[1]) / PAS)   # 825 x 530
LAT = BB[3] - (np.arange(SH) + .5) * PAS; LON = BB[0] + (np.arange(SW) + .5) * PAS
# emprise Mercator des cartes (collecte.py) : W=2250, H=1406, LON0=-12.6, K=W/22.5 px/degré, haut = my(51.5)
W, H = 2250, 1406; K = W / 22.5; LON0 = -12.6; my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
RT = 6378137.0; M = lambda d: RT * math.radians(d)
BB3857 = (M(LON0), M(my(51.5) - H / K), M(LON0 + W / K), M(my(51.5))); FW, FH = 1500, 938
BAS = 2500                     # sommet des nuages bas (m)
NFR = 12                       # images d'affichage gardées (3 h)
BRUT = os.environ.get('SAT_BRUT', '1') == '1'     # garde les images brutes et les légendes dans sat_brut/ (contrôle)
T0 = time.time(); LIMITE = float(os.environ.get('SAT_LIMITE', 100))
S = requests.Session(); S.headers['User-Agent'] = 'Embellie-meteo/1.0 (site meteo non commercial)'
iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ')
def log(*a): print('satellite :', *a, flush=True)
def reste(): return LIMITE - (time.time() - T0)

def derniere(couche):
    """Dernière date disponible (et pas en minutes) d'une couche, lue dans son GetCapabilities."""
    ws, nom = couche.split(':')
    r = S.get(f'{URL}/{ws}/{nom}/wms', params=dict(service='WMS', version='1.3.0', request='GetCapabilities'), timeout=min(25, max(5, reste())))
    r.raise_for_status(); m = re.search(r'<Dimension[^>]*name="time"[^>]*>([^<]+)</Dimension>', r.text)
    v = m.group(1).strip().split(',')[-1]; fin, pas = v.split('/')[-2:] if '/' in v else (v, 'PT15M')     # « début/fin/PT15M » ou liste de dates
    t = dt.datetime.strptime(fin.strip()[:16], '%Y-%m-%dT%H:%M').replace(tzinfo=dt.timezone.utc)
    p = re.match(r'PT(\d+)M', pas.strip()); return t, int(p.group(1)) if p else 15

def getmap(couche, t, crs='EPSG:4326', style='', w=SW, h=SH, bb=None):
    """Image RGBA (uint8) d'une couche à la date t, ou exception si rien d'exploitable."""
    if bb is None: bb = (BB[1], BB[0], BB[3], BB[2])            # WMS 1.3.0 + EPSG:4326 : lat, lon
    p = dict(service='WMS', version='1.3.0', request='GetMap', layers=couche, styles=style, crs=crs, bbox=','.join(f'{v:.6f}' for v in bb),
             width=w, height=h, format='image/png', transparent='true', time=iso(t).replace('Z', ':00Z'))
    r = S.get(f'{URL}/wms', params=p, timeout=min(40, max(5, reste())))
    if r.status_code != 200 or not r.headers.get('content-type', '').startswith('image'): raise RuntimeError(f'{couche} {iso(t)} : HTTP {r.status_code} {r.text[:200]!r}')
    a = np.asarray(Image.open(io.BytesIO(r.content)).convert('RGBA'))
    vis = a[..., 3] > 0
    if vis.mean() < .5 or (a[vis, :3].max(0) - a[vis, :3].min(0)).max() == 0: raise RuntimeError(f'{couche} {iso(t)} : image vide')
    return a, r.content

def legende(couche, style):
    try:
        r = S.get(f'{URL}/wms', params=dict(service='WMS', version='1.3.0', request='GetLegendGraphic', format='image/png', layer=couche, style=style, width=640, height=80), timeout=20)
        if r.headers.get('content-type', '').startswith('image'): open(f'{D}/sat_brut/leg_{couche.split(":")[1]}.png', 'wb').write(r.content)
    except Exception as e: log('légende', couche, repr(e)[:120])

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

# ---------- décodage des couleurs (styles msg_clm et msg_cth d'EUMETView) ----------
def proche(rgb, table, tol):
    """Indice de la couleur la plus proche dans table (liste de (r,g,b)), -1 si aucune à moins de tol."""
    t = np.array(table, 'f4'); d = ((rgb[..., None, :].astype('f4') - t) ** 2).sum(-1); i = d.argmin(-1)
    return np.where(d.min(-1) <= tol * tol, i, -1)

# masque nuageux : couleur -> 0 clair mer, 1 clair terre, 2 nuage, 3 hors disque / non traité (provisoire : contrôlé sur les légendes)
CLM = [((0, 0, 255), 0), ((0, 128, 0), 1), ((255, 255, 255), 2), ((0, 0, 0), 3)]
def decode_clm(a):
    rgb = a[..., :3]; i = proche(rgb, [c for c, _ in CLM], 60); k = np.array([v for _, v in CLM] + [3])[i]
    nuage = k == 2; valide = (a[..., 3] > 0) & (k <= 2)
    if (i == -1).mean() > .01: log('clm : pixels de couleur inconnue', f'{100 * (i == -1).mean():.1f}%')
    return nuage, valide

# hauteur du sommet : barème couleur -> hauteur (m), lu sur la légende msg_cth (provisoire)
CTH = []
def decode_cth(a):
    """Hauteur du sommet (m) par pixel, NaN si pas de nuage ou couleur inconnue."""
    if not CTH: return np.full(a.shape[:2], np.nan, 'f4')
    i = proche(a[..., :3], [c for c, _ in CTH], 40); z = np.array([v for _, v in CTH] + [np.nan], 'f4')[i]
    z[a[..., 3] == 0] = np.nan; return z

def brouillard_nuit(a):
    """RGB Fog / Low Clouds (nuit) : brouillard et nuages bas d'eau en teintes aqua / vert pâle (G fort, R faible), cf. guide EUMETrain.
    Le sol clair est rose ou bleu (G faible), les nuages de glace rouge brun ou bleu foncé."""
    r, g, b = [a[..., i].astype('f4') for i in range(3)]
    return (a[..., 3] > 0) & (g > 140) & (g > r + 40) & (b > 90)

def lisse(x, v):
    """Fraction lissée sur ~5 km (gaussienne, en ignorant les pixels non valides)."""
    x = (x * v).astype('f4'); v = v.astype('f4')
    if cv2 is not None: f = lambda z: cv2.GaussianBlur(z, (0, 0), 1.2)
    else:
        def f(z):
            p = np.pad(z, 1, mode='edge'); return sum(p[i:i + z.shape[0], j:j + z.shape[1]] for i in range(3) for j in range(3)) / 9
    return np.where(v > 0, f(x) / np.maximum(f(v), 1e-3), 0)

def nuages():
    """Télécharge clm + cth (dernière image, repli sur l'avant-dernière) et écrit sat.webp. Renvoie (t, infos) ou None."""
    try: tc, pas = derniere('msg_fes:clm')
    except Exception as e: log('GetCapabilities clm', repr(e)[:150]); tc, pas = dt.datetime.now(dt.timezone.utc).replace(second=0, microsecond=0), 15; tc -= dt.timedelta(minutes=tc.minute % 15 + 15)
    a = h = bh = None
    for k in range(3):
        t = tc - dt.timedelta(minutes=pas * k)
        if reste() < 30: break
        try:
            with ThreadPoolExecutor(2) as ex: fc, fh = ex.submit(getmap, 'msg_fes:clm', t), ex.submit(getmap, 'msg_fes:cth', t)
            (a, bc) = fc.result()
            try: h, bh = fh.result()
            except Exception as e: log('cth', repr(e)[:200]); h, bh = None, None
            break
        except Exception as e: log('clm', repr(e)[:200]); a = None
    if a is None: return None
    if BRUT:
        open(f'{D}/sat_brut/clm.png', 'wb').write(bc); couleurs(a, 'clm')
        if bh: open(f'{D}/sat_brut/cth.png', 'wb').write(bh); couleurs(h, 'cth', 25)
    nuage, valide = decode_clm(a)
    z = decode_cth(h) if h is not None else np.full(nuage.shape, np.nan, 'f4')
    bas = nuage & (z < BAS)
    # la nuit, le RGB Fog / Low Clouds complète les nuages bas (soleil sous -3° au point), sauf sous des nuages hauts connus
    el = hauteur_soleil(t, LAT[:, None], LON[None, :]); nuit = el < -3; part_nuit = 0.
    if nuit.any() and reste() > 20:
        try:
            f, bf = getmap('msg_fes:rgb_fog', t)
            if BRUT: open(f'{D}/sat_brut/fog.png', 'wb').write(bf); couleurs(f, 'fog', 15)
            fb = brouillard_nuit(f) & nuit & valide & ~(z >= BAS)
            ajout = fb & ~bas; bas |= fb; nuage |= fb; part_nuit = float(ajout.sum() / max(1, valide.sum()))
        except Exception as e: log('rgb_fog', repr(e)[:200])
    R = lisse(nuage, valide); G = lisse(bas, valide)
    img = np.dstack([np.round(R * 255), np.round(G * 255), valide * 255]).astype('uint8')
    Image.fromarray(img, 'RGB').save(f'{D}/sat.webp', 'webp', lossless=True, quality=100, method=4)
    v = valide.mean(); n = float(nuage[valide].mean()) if valide.any() else 0; nb = float(bas[valide].mean()) if valide.any() else 0
    log(f'{iso(t)} : valide {100 * v:.0f} %, nuageux {100 * n:.0f} %, nuages bas {100 * nb:.0f} %, cth connu sur {100 * float(np.isfinite(z[nuage]).mean() if nuage.any() else 0):.0f} % des nuages,',
        f'nuit sur {100 * nuit.mean():.0f} % (brouillard ajouté {100 * part_nuit:.1f} %)')
    return t, dict(nuit_g=round(part_nuit, 4), nuit=round(float(nuit.mean()), 3))

# ---------- images d'affichage ----------
JOUR = [('mtg_fd:rgb_geocolour', ''), ('msg_fes:rgb_natural', '')]
NUIT = [('mtg_fd:ir105_hrfi', 'mtg_fd_ir105_hrfi_grayscale'), ('msg_fes:rgb_fog', '')]
def images(ancien):
    """12 dernières images (une toutes les ~15 min) ; réutilise celles déjà présentes (même date). Renvoie la liste des frames."""
    try: tl, pas = derniere('mtg_fd:rgb_geocolour')
    except Exception as e:
        log('GetCapabilities geocolour', repr(e)[:150]); tl = dt.datetime.now(dt.timezone.utc).replace(second=0, microsecond=0); tl -= dt.timedelta(minutes=tl.minute % 10 + 20); pas = 10
    T = []
    for k in range(NFR):
        t = tl - dt.timedelta(minutes=15 * k); t -= dt.timedelta(minutes=t.minute % pas)
        if t not in T: T.append(t)
    deja = {f['f']: f for f in ancien.get('frames', [])}
    def une(t):
        f = f'sat/{t:%H%M}.webp'; jour = hauteur_soleil(t, 46.5, 2.5) > 5; ty = 'jour' if jour else 'nuit'
        if f in deja and deja[f].get('t') == iso(t) and deja[f].get('type') == ty and os.path.exists(f'{D}/{f}'): return dict(t=iso(t), f=f, type=ty)
        for couche, style in (JOUR if jour else NUIT):
            if reste() < 8: break
            try:
                a, _ = getmap(couche, t, 'EPSG:3857', style, FW, FH, BB3857)
                im = Image.fromarray(a).convert('RGB'); im.save(f'{D}/{f}', 'webp', quality=75, method=4)
                log('image', iso(t), ty, couche, f'{os.path.getsize(f"{D}/{f}") // 1000} ko'); return dict(t=iso(t), f=f, type=ty, couche=couche)
            except Exception as e: log('image', repr(e)[:200])
        return None
    with ThreadPoolExecutor(4) as ex: L = [x for x in ex.map(une, T) if x]
    return sorted(L, key=lambda x: x['t'])

def main():
    if BRUT: os.makedirs(f'{D}/sat_brut', exist_ok=True)
    elif os.path.isdir(f'{D}/sat_brut'): shutil.rmtree(f'{D}/sat_brut', ignore_errors=True)
    try: ancien = json.load(open(f'{D}/sat.json'))
    except Exception: ancien = {}
    if BRUT:
        for c, s in (('msg_fes:clm', 'msg_clm'), ('msg_fes:cth', 'msg_cth')): legende(c, s)
    try: rn = nuages()
    except Exception as e: log('nuages', repr(e)[:200]); rn = None
    try: fr = images(ancien)
    except Exception as e: log('images', repr(e)[:200]); fr = []
    if not fr: fr = [f for f in ancien.get('frames', []) if os.path.exists(f'{D}/{f["f"]}')]
    for f in fr: f.pop('couche', None)
    gardes = {f['f'] for f in fr}
    for n in os.listdir(f'{D}/sat'):
        if f'sat/{n}' not in gardes: os.remove(f'{D}/sat/{n}')
    if rn: t, inf = rn; o = dict(t=iso(t), bbox=list(BB), w=SW, h=SH, img='sat.webp')
    elif ancien.get('img') and os.path.exists(f'{D}/sat.webp'): inf = {k: ancien.get(k) for k in ('nuit_g', 'nuit')}; o = {k: ancien.get(k) for k in ('t', 'bbox', 'w', 'h', 'img')}; log('nuages : on garde', o['t'])
    else: inf = {}; o = dict(t=None, bbox=list(BB), w=SW, h=SH, img=None)
    o.update(frames=fr, source='EUMETSAT (MSG/MTG), EUMETView', **inf)
    json.dump(o, open(f'{D}/sat.json', 'w'), separators=(',', ':'))
    log(f'sat.json écrit ({len(fr)} images, nuages {o["t"]}) en {time.time() - T0:.0f} s')

if __name__ == '__main__':
    main()
