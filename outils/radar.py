"""Radar Météo-France (mosaïque métropole, lame d'eau 5 min à 500 m) -> images de pluie pour la carte, au même format que la prévision.
Garde les quatre dernières heures (48 images) dans radar/ ; écrit radar/radar.json {t: [heures ISO], i: [images webp en base64],
fl: mouvement de la pluie entre images consécutives (tuiles au format de flux.webp de la prévision, outils/mouvement.py ; absent en cas d'échec)}."""
import base64, datetime as dt, glob, gzip, io, json, os, re, tarfile, time, requests
import numpy as np, h5py, cv2
from PIL import Image
from pyproj import Transformer
import emprise
W, H = 2250, 1406; K = W / emprise.L; my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
_y = my(51.5) - (np.arange(H) + .5) / K; LAT = np.degrees(2 * np.arctan(np.exp(np.radians(_y))) - np.pi / 2); LON = -12.6 + (np.arange(W) + .5) / K
D = os.environ.get('RADAR_DIR', 'radar'); os.makedirs(D, exist_ok=True)

def paquet():
    K_ = os.environ['METEOFRANCE_CLE']
    for i in range(3):
        try: r = requests.get('https://public-api.meteofrance.fr/public/DPPaquetRadar/v1/mosaique/paquet', headers={'apikey': K_}, timeout=120); r.raise_for_status(); break
        except Exception as e: print('radar', repr(e)[:100]); time.sleep(10)
    t = tarfile.open(fileobj=io.BytesIO(gzip.decompress(r.content)))
    return {os.path.basename(m.name): t.extractfile(m).read() for m in t.getmembers() if m.isfile() and 'IPRN20' in m.name}

def dernier():
    """Dernière lame d'eau 5 min seule (API Ciblée Radar) : le paquet ne regroupe les images que par quart d'heure (jusqu'à ~18 min de retard)."""
    K_ = os.environ['METEOFRANCE_CLE']
    try:
        r = requests.get('https://public-api.meteofrance.fr/public/DPRadar/v1/mosaiques/METROPOLE/observations/LAME_D_EAU/produit', params={'maille': 500}, headers={'apikey': K_}, timeout=60)
        r.raise_for_status(); b = r.content
        if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
        if b[:4] != b'\x89HDF': raise RuntimeError(f'format inattendu {b[:8]!r} ({r.headers.get("content-type")})')
        return {'dernier.h5': b}
    except Exception as e: print('radar dernière image : indisponible', repr(e)[:160], flush=True); return {}

_IX = {}
def index(f, lon=None, lat=None):
    """Pour chaque pixel de la carte : ligne et colonne dans la grille radar (stéréographique polaire, 500 m). UL_lon, UL_lat = coin de la grille :
    le centre de la case i est à (i + 0,5) x 500 m, d'où le -0,5 (sans lui, tout était décalé de 250 m)."""
    lon, lat = LON if lon is None else lon, LAT if lat is None else lat; w = f['where'].attrs; cle = (w['projdef'], int(w['xsize']), len(lon))
    if cle not in _IX:
        tr = Transformer.from_proj('+proj=longlat +datum=WGS84', w['projdef'].decode(), always_xy=True); x0, y0 = tr.transform(w['UL_lon'], w['UL_lat'])
        LO, LA = np.meshgrid(lon, lat); X, Y = tr.transform(LO, LA)
        _IX[cle] = (((y0 - Y) / w['yscale'] - .5).astype('f4'), ((X - x0) / w['xscale'] - .5).astype('f4'))
    return _IX[cle]

def image(b):
    f = h5py.File(io.BytesIO(b)); d = f['dataset1/data1/data'][()].astype('f4'); q = dict(f['dataset1/data1/what'].attrs)
    vide = d >= q['undetect']; mm = np.where(vide, 0, d * q['gain'] + q['offset']) * 12          # lame d'eau 5 min -> intensité (mm/h)
    hors = d == q['nodata']; r, c = index(f)
    x = cv2.remap(mm, c, r, cv2.INTER_LINEAR, borderValue=0); ho = cv2.remap(hors.astype('f4'), c, r, cv2.INTER_NEAREST, borderValue=1) > .5
    # sans lissage (31/12, Raph : le radar doit rester précis en lecture) ; la pluie dans l'heure garde le sien (doux). Seuil d'effacement : 0,06 mm/h
    # (la bruine, 0,12 mm/h = 1 pas de la lame d'eau, reste visible comme chez Météociel)
    x[x < .06] = 0
    Z = np.clip(np.log(np.maximum(x, .01) / .06) / np.log(1000), 0, 1); Z[ho] = 0
    a = np.vstack([np.round(Z * 63) * 4, np.zeros_like(Z)]).astype('uint8'); o = io.BytesIO(); Image.fromarray(a).convert('RGB').save(o, 'webp', lossless=True, quality=70, method=4)
    w = f['dataset1/what'].attrs; t = dt.datetime.strptime((w['enddate'] + w['endtime']).decode(), '%Y%m%d%H%M%S').replace(tzinfo=dt.timezone.utc)
    return t, o.getvalue(), float((x > .1).mean())

WF, HF = 3750, 2344                                                                    # image fine : ~500 m par pixel, la finesse de la mosaïque
def fine(b):
    """Image fine pour le zoom (site/carte.js, finCharge) : même code des intensités que image(), à 500 m, sans aucun lissage. Un seul panneau.
    -> (nom du fichier, octets). Nom radar_fin_HMM, H = heure UTC modulo 4 : 48 fichiers réécrits toutes les 4 h (le site montre les 2 dernières heures), rien à nettoyer."""
    f = h5py.File(io.BytesIO(b)); d = f['dataset1/data1/data'][()].astype('f4'); q = dict(f['dataset1/data1/what'].attrs); k = WF / emprise.L
    y = my(51.5) - (np.arange(HF) + .5) * (H / W * WF / HF) / k; la = np.degrees(2 * np.arctan(np.exp(np.radians(y))) - np.pi / 2); lo = -12.6 + (np.arange(WF) + .5) / k
    mm = np.where(d >= q['undetect'], 0, d * q['gain'] + q['offset']) * 12; r, c = index(f, lo, la)
    x = cv2.remap(mm, c, r, cv2.INTER_LINEAR, borderValue=0); x[x < .06] = 0; Z = np.clip(np.log(np.maximum(x, .01) / .06) / np.log(1000), 0, 1)
    o = io.BytesIO(); Image.fromarray((np.round(Z * 63) * 4).astype('uint8')).convert('RGB').save(o, 'webp', lossless=True, quality=70, method=4)
    w = f['dataset1/what'].attrs; t = (w['enddate'] + w['endtime']).decode(); return f"radar_fin_{int(t[8:10]) % 4}{t[10:12]}.webp", o.getvalue()

Z2R = lambda Z: np.where(Z > 0, .06 * 1000 ** Z, 0.)                                  # niveau d'image (0-1) -> mm/h
R2Z = lambda x: np.clip(np.log(np.maximum(x, .01) / .06) / np.log(1000), 0, 1) * (x >= .1)
def lit(f): return np.array(Image.open(f))[:H, :, 0].astype('f4') / 252
def doux(z):
    """Léger lissage pour la pluie dans l'heure (jusqu'au 31/12 il était fait dans image()) : ne descend pas sous 60 % de la valeur brute du pixel."""
    x = Z2R(z).astype('f4'); x = np.maximum(cv2.GaussianBlur(x, (0, 0), .8), .6 * x); x[x < .06] = 0
    return np.round(np.clip(np.log(np.maximum(x, .01) / .06) / np.log(1000), 0, 1) * 63).astype('f4') / 63

def modele(T):
    """Pluie prévue par le mélange Embellie à l'instant T (interpolée entre deux heures), lue dans la dernière prévision publiée (dossier prevision/)."""
    try:
        m = json.load(open('prevision/previsions.json'))
        if not emprise.meme(m): return None
        R0 = dt.datetime.fromisoformat(m['run'].replace('Z', '+00:00')); h = (T - R0).total_seconds() / 3600
        a, u = int(h), h - int(h); f = lambda n: f'prevision/pluie/{n:02d}.webp'
        if not (os.path.exists(f(a)) and os.path.exists(f(a + 1))): return None
        return (1 - u) * Z2R(lit(f(a))) + u * Z2R(lit(f(a + 1)))
    except Exception as e: print('prévision indisponible :', repr(e)[:100]); return None

def prolonge(L):
    """Pluie dans l'heure : la dernière image radar est déplacée selon le mouvement des 10 dernières minutes, puis mélangée peu à peu
    à la prévision (75 % radar à +15 min, 50 % à +30, 25 % à +45). Au-delà, c'est la prévision seule."""
    if len(L) < 3: return []
    a, b = lit(L[-3]), lit(L[-1]); T = dt.datetime.strptime(os.path.basename(L[-1])[:12], '%Y%m%d%H%M').replace(tzinfo=dt.timezone.utc)
    q = lambda z: cv2.GaussianBlur(cv2.resize((z * 255).astype('uint8'), (W // 4, H // 4), interpolation=cv2.INTER_AREA), (0, 0), 2)
    fl = cv2.calcOpticalFlowFarneback(q(a), q(b), None, .5, 4, 25, 3, 7, 1.5, 0) / 2 * 4     # pixels pleine résolution par 5 min
    fl = cv2.resize(cv2.GaussianBlur(fl, (0, 0), 6), (W, H))
    gx, gy = np.meshgrid(np.arange(W, dtype='f4'), np.arange(H, dtype='f4')); x0 = Z2R(b); o = []
    for k, w in ((1, .75), (2, .5), (3, .25)):
        n = 3 * k; x = cv2.remap(x0, gx - fl[..., 0] * n, gy - fl[..., 1] * n, cv2.INTER_LINEAR, borderValue=0)
        Tk = T + dt.timedelta(minutes=15 * k); m = modele(Tk); y = w * x + (1 - w) * m if m is not None else x * (1 - .15 * k)
        Z = R2Z(cv2.GaussianBlur(y.astype('f4'), (0, 0), .6 + .4 * k)); im = np.vstack([np.round(Z * 63) * 4, np.zeros_like(Z)]).astype('uint8')
        f = io.BytesIO(); Image.fromarray(im).convert('RGB').save(f, 'webp', lossless=True, quality=70, method=4); o.append((Tk, f.getvalue()))
    print('pluie dans l’heure :', len(o), 'images,', 'mélangées à la prévision' if modele(T) is not None else 'sans prévision', '; déplacement moyen', round(float(np.hypot(*fl.reshape(-1, 2).T).mean()) * 12, 1), 'px/h', flush=True)
    return o

def pluie1h(L, f_com='site/communes.json'):
    """Pluie dans l'heure par commune : la dernière image radar est déplacée selon le mouvement observé (flot optique entre les images
    d'il y a ~10 min et la dernière), sur 12 pas de 5 min. Écrit pluie1h.json : valeur i = intensité (mm/h x 10, max 255) à t + 5*(i+1) min,
    communes dans l'ordre de site/communes.json."""
    if len(L) < 3 or not os.path.exists(f_com): print('pluie dans l’heure : pas assez d’images ou pas de communes'); return
    tt = lambda f: dt.datetime.strptime(os.path.basename(f)[:12], '%Y%m%d%H%M').replace(tzinfo=dt.timezone.utc)
    T = tt(L[-1]); a_ = next((f for f in reversed(L[:-1]) if 8 <= (T - tt(f)).total_seconds() / 60 <= 20), None)
    if a_ is None: print('pluie dans l’heure : pas d’image 10 à 20 min avant'); return
    dm = (T - tt(a_)).total_seconds() / 60; a, b = doux(lit(a_)), doux(lit(L[-1]))
    q = lambda z: cv2.GaussianBlur(cv2.resize((z * 255).astype('uint8'), (W // 4, H // 4), interpolation=cv2.INTER_AREA), (0, 0), 2)
    fl = cv2.calcOpticalFlowFarneback(q(a), q(b), None, .5, 4, 25, 3, 7, 1.5, 0) * 4 * 5 / dm          # pixels pleine résolution par 5 min
    # le mouvement n'est fiable que là où il pleut : on l'étend autour (moyenne pondérée par la pluie, ~60 km), sinon mouvement moyen de la carte
    w = cv2.resize(np.maximum(a, b), (W // 4, H // 4), interpolation=cv2.INTER_AREA).astype('f4'); w = (w > .02) * (.2 + w)
    if w.sum() < 50: fl[:] = 0
    else:
        g = (fl * w[..., None]).reshape(-1, 2).sum(0) / w.sum(); sw = cv2.GaussianBlur(w, (0, 0), 20)
        fl = (cv2.GaussianBlur(fl * w[..., None], (0, 0), 20) + 1e-3 * g) / (sw + 1e-3)[..., None]
    fl = cv2.resize(fl, (W, H))
    C = json.load(open(f_com)); la = np.array([c[3] for c in C], 'f8'); lo = np.array([c[4] for c in C], 'f8')
    xs = np.round((lo + 12.6) * K - .5).astype(int); ys = np.round((my(51.5) - my(la)) * K - .5).astype(int); ok = (xs >= 0) & (xs < W) & (ys >= 0) & (ys < H)
    xs, ys = np.clip(xs, 0, W - 1), np.clip(ys, 0, H - 1)
    gx, gy = np.meshgrid(np.arange(W, dtype='f4'), np.arange(H, dtype='f4')); x0 = Z2R(b).astype('f4'); o = np.zeros((len(C), 12), 'uint8')
    for k in range(1, 13):
        x = cv2.remap(x0, gx - fl[..., 0] * k, gy - fl[..., 1] * k, cv2.INTER_LINEAR, borderValue=0)
        x = cv2.GaussianBlur(x, (0, 0), .6 + .15 * k) * (1 - .015 * k)                      # plus flou et un peu plus faible avec l'échéance
        x = cv2.dilate(x, np.ones((5, 5), np.uint8))                                          # maximum à ~1,5 km autour de la mairie
        v = np.where(ok, x[ys, xs], 0); v[v < .1] = 0; o[:, k - 1] = np.clip(np.round(v * 10), 0, 255)
    json.dump(dict(t=T.strftime('%Y-%m-%dT%H:%MZ'), pas=5, n=12, debut=5, b64=base64.b64encode(o.tobytes()).decode()), open(f'{D}/pluie1h.json', 'w'), separators=(',', ':'))
    print('pluie dans l’heure :', len(C), 'communes ; pluie dans l’heure pour', round(100 * float((o.max(1) > 0).mean()), 1), '% ; max', o.max() / 10, 'mm/h ; déplacement', round(float(np.hypot(*fl.reshape(-1, 2).T).mean()) * 12, 1), 'px/h', flush=True)

def flux_radar(B):
    """Mouvement de la pluie entre images consécutives (observées et prolongées) : champ "fl" de radar.json (webp sans perte en base64,
    len(t)-1 tuiles empilées, format de flux.webp, cf. mouvement.py), pondéré par la pluie (présence, plus forte où il pleut fort)."""
    import mouvement
    def champs(i):
        z = np.array(Image.open(io.BytesIO(B[i])))[:H, :, 0].astype('f4') / 252
        return z * 1.4, (z > .05) * (.3 + z)
    t0 = time.time(); r = mouvement.b64(mouvement.tuiles(B, champs, f'{D}/fl_cache.npz', 'mouvement radar'))
    print('mouvement radar en', round(time.time() - t0, 1), 's', flush=True); return r

def change_emprise():
    """Emprise des cartes changée (emprise.json) depuis le dernier passage : les images gardées (4 h) sont remises à la nouvelle échelle.
    Appelé dès l'import : avant toute image neuve (radar_direct.py en écrit avant main), une seule fois (radar.json est aussitôt marqué)."""
    p = f'{D}/radar.json'
    try: o = json.load(open(p))
    except Exception: return
    if emprise.meme(o): return
    F = sorted(glob.glob(f'{D}/2*.webp'))
    for f in F: b = emprise.reprojette_webp(open(f, 'rb').read(), o.get('emp'), H); open(f, 'wb').write(b)
    N = {os.path.basename(f)[:12]: f for f in F}; L = [N.get(re.sub(r'\D', '', t)[:12]) for t in o.get('t', [])]
    if not all(L): o['t'], L = [t for t, f in zip(o['t'], L) if f], [f for f in L if f]; o['obs'] = len(L)
    o.update(emp=emprise.L, i=[base64.b64encode(open(f, 'rb').read()).decode() for f in L]); o.pop('fl', None); json.dump(o, open(p, 'w'), separators=(',', ':'))
    if os.path.exists(f'{D}/fl_cache.npz'): os.remove(f'{D}/fl_cache.npz')
    print('radar : emprise changée,', len(F), 'images gardées remises à', emprise.L, flush=True)
change_emprise()

def main():
    t0 = time.time(); P = paquet(); P.update(dernier())
    for n, b in sorted(P.items()):
        t, w, part = image(b); f = f'{D}/{t:%Y%m%d%H%M}.webp'
        if not os.path.exists(f): open(f, 'wb').write(w); print('radar', t.isoformat(), round(len(w) / 1e3), 'ko, pluie sur', round(100 * part, 1), '% de la carte', flush=True)
    L = sorted(glob.glob(f'{D}/2*.webp'))
    for f in L[:-48]: os.remove(f)
    L = L[-48:]; ts = [dt.datetime.strptime(os.path.basename(f)[:12], '%Y%m%d%H%M').strftime('%Y-%m-%dT%H:%MZ') for f in L]; B = [open(f, 'rb').read() for f in L]
    P = []   # radar prolongé : mis de côté (la carte radar montre seulement ce qui a été observé)
    B += [b for _, b in P]; o = dict(emp=emprise.L, t=ts + [t.strftime('%Y-%m-%dT%H:%MZ') for t, _ in P], obs=len(ts), i=[base64.b64encode(b).decode() for b in B])
    try: o['fl'] = flux_radar(B)
    except Exception as e: print('mouvement radar : échec', repr(e)[:200], flush=True)
    json.dump(o, open(f'{D}/radar.json', 'w'), separators=(',', ':'))
    try: pluie1h(L)
    except Exception as e: print('pluie dans l’heure : échec', repr(e)[:200])
    print('radar :', len(L), 'images, de', ts[0], 'à', ts[-1], 'en', round(time.time() - t0), 's', flush=True)

if __name__ == '__main__': main()
