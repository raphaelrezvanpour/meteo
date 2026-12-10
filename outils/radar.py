"""Radar Météo-France (mosaïque métropole, lame d'eau 5 min à 500 m) -> images de pluie pour la carte, au même format que la prévision.
Garde la dernière heure (12 images) dans radar/ ; écrit radar/radar.json {t: [heures ISO], i: [images webp en base64]}."""
import base64, datetime as dt, glob, gzip, io, json, os, tarfile, time, requests
import numpy as np, h5py, cv2
from PIL import Image
from pyproj import Transformer
W, H = 2250, 1406; K = W / 22.5; my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
_y = my(51.5) - (np.arange(H) + .5) / K; LAT = np.degrees(2 * np.arctan(np.exp(np.radians(_y))) - np.pi / 2); LON = -12.6 + (np.arange(W) + .5) / K
D = os.environ.get('RADAR_DIR', 'radar'); os.makedirs(D, exist_ok=True)

def paquet():
    K_ = os.environ['METEOFRANCE_CLE']
    for i in range(3):
        try: r = requests.get('https://public-api.meteofrance.fr/public/DPPaquetRadar/v1/mosaique/paquet', headers={'apikey': K_}, timeout=120); r.raise_for_status(); break
        except Exception as e: print('radar', repr(e)[:100]); time.sleep(10)
    t = tarfile.open(fileobj=io.BytesIO(gzip.decompress(r.content)))
    return {os.path.basename(m.name): t.extractfile(m).read() for m in t.getmembers() if m.isfile() and 'IPRN20' in m.name}

_IX = {}
def index(f):
    """Pour chaque pixel de la carte : ligne et colonne dans la grille radar (stéréographique polaire, 500 m)."""
    w = f['where'].attrs; cle = (w['projdef'], int(w['xsize']))
    if cle not in _IX:
        tr = Transformer.from_proj('+proj=longlat +datum=WGS84', w['projdef'].decode(), always_xy=True); x0, y0 = tr.transform(w['UL_lon'], w['UL_lat'])
        LO, LA = np.meshgrid(LON, LAT); X, Y = tr.transform(LO, LA)
        _IX[cle] = (((y0 - Y) / w['yscale']).astype('f4'), ((X - x0) / w['xscale']).astype('f4'))
    return _IX[cle]

def image(b):
    f = h5py.File(io.BytesIO(b)); d = f['dataset1/data1/data'][()].astype('f4'); q = dict(f['dataset1/data1/what'].attrs)
    vide = d >= q['undetect']; mm = np.where(vide, 0, d * q['gain'] + q['offset']) * 12          # lame d'eau 5 min -> intensité (mm/h)
    hors = d == q['nodata']; r, c = index(f)
    x = cv2.remap(mm, c, r, cv2.INTER_LINEAR, borderValue=0); ho = cv2.remap(hors.astype('f4'), c, r, cv2.INTER_NEAREST, borderValue=1) > .5
    x = cv2.GaussianBlur(x, (0, 0), .8); x[x < .1] = 0                                           # bruit et échos très faibles retirés
    Z = np.clip(np.log(np.maximum(x, .01) / .06) / np.log(1000), 0, 1); Z[ho] = 0
    a = np.vstack([np.round(Z * 63) * 4, np.zeros_like(Z)]).astype('uint8'); o = io.BytesIO(); Image.fromarray(a).convert('RGB').save(o, 'webp', lossless=True, quality=70, method=4)
    w = f['dataset1/what'].attrs; t = dt.datetime.strptime((w['enddate'] + w['endtime']).decode(), '%Y%m%d%H%M%S').replace(tzinfo=dt.timezone.utc)
    return t, o.getvalue(), float((x > .1).mean())

Z2R = lambda Z: np.where(Z > 0, .06 * 1000 ** Z, 0.)                                  # niveau d'image (0-1) -> mm/h
R2Z = lambda x: np.clip(np.log(np.maximum(x, .01) / .06) / np.log(1000), 0, 1) * (x >= .1)
def lit(f): return np.array(Image.open(f))[:H, :, 0].astype('f4') / 252

def modele(T):
    """Pluie prévue par le mélange Embellie à l'instant T (interpolée entre deux heures), lue dans la dernière prévision publiée (dossier prevision/)."""
    try:
        m = json.load(open('prevision/previsions.json')); R0 = dt.datetime.fromisoformat(m['run'].replace('Z', '+00:00')); h = (T - R0).total_seconds() / 3600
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

def main():
    t0 = time.time(); P = paquet()
    for n, b in sorted(P.items()):
        t, w, part = image(b); f = f'{D}/{t:%Y%m%d%H%M}.webp'
        if not os.path.exists(f): open(f, 'wb').write(w); print('radar', t.isoformat(), round(len(w) / 1e3), 'ko, pluie sur', round(100 * part, 1), '% de la carte', flush=True)
    L = sorted(glob.glob(f'{D}/2*.webp'))
    for f in L[:-12]: os.remove(f)
    L = L[-12:]; ts = [dt.datetime.strptime(os.path.basename(f)[:12], '%Y%m%d%H%M').strftime('%Y-%m-%dT%H:%MZ') for f in L]; im = [base64.b64encode(open(f, 'rb').read()).decode() for f in L]
    try: P = prolonge(L)
    except Exception as e: print('pluie dans l’heure indisponible :', repr(e)[:150]); P = []
    json.dump(dict(t=ts + [t.strftime('%Y-%m-%dT%H:%MZ') for t, _ in P], obs=len(ts), i=im + [base64.b64encode(b).decode() for _, b in P]), open(f'{D}/radar.json', 'w'), separators=(',', ':'))
    print('radar :', len(L), 'images, de', ts[0], 'à', ts[-1], 'en', round(time.time() - t0), 's', flush=True)

if __name__ == '__main__': main()
