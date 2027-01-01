"""Carte de pluie des widgets Android (1/1/2027, Raph) : la dernière image radar fine (radar.fine, 500 m), déjà coloriée comme sur le site
(bleu -> rouge pour la pluie, rose pour la neige), découpée en petites tuiles transparentes que le téléphone pose sur un fond de relief fixe.
Seules les tuiles où il tombe quelque chose sont écrites : par temps sec, le téléphone ne lit que l'index.
  d/w/radar.json          {t, emp, w, h, c, l, m, p: {"c_l": part de neige en %}}   (m : minute de l'image, dans le nom des tuiles)
  d/w/<MM>_<c>_<l>.webp   tuile colonne c, ligne l (transparente où il ne pleut pas) ; douze séries de noms réécrites d'une heure sur l'autre
Appelé par radar_direct.py après l'image fine ; un échec ici ne gêne rien d'autre."""
import io, json, time, urllib.request
import numpy as np
from PIL import Image
import emprise
C, L = 5, 4
BASE = 'https://donnees.embelliemeteo.com/d/'
# mêmes paliers et mêmes couleurs que la carte du site (site/carte.js : pcl, PL, palN)
B = np.array([.085, .17, .25, .33, .407, .46, .507, .575, .64, .69, .7406, .807, .8733, .9413, 1.])
PL = [(.085, '2B6FA8'), (.2746, '2F93D2'), (.4073, '4DB6EA'), (.5399, '93E3F2'), (.6403, 'FFE98F'), (.7406, 'FFB25C'), (.8733, 'FB6F5C'), (.9413, 'E0393F'), (1, '9B1B30')]
NE = [(.085, (243, 188, 217)), (.25, (240, 154, 203)), (.407, (234, 120, 184)), (.54, (220, 74, 155)), (.69, (184, 31, 114)), (.8733, (142, 20, 87)), (1, (94, 14, 58))]
_hex = lambda h: tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def _pal(P):
    m = (B[:-1] + B[1:]) / 2; x = [p for p, _ in P]; c = np.array([_hex(v) if isinstance(v, str) else v for _, v in P], 'f4')
    return np.stack([np.interp(m, x, c[:, k]) for k in range(3)], 1).round().astype('uint8')
PLUIE, NEIGE = _pal(PL), _pal(NE)

_mem = {}
def _lit(u, duree):
    """fichier public du site, gardé `duree` secondes ; dernière bonne copie (3 h au plus) si la lecture échoue"""
    t, b = _mem.get(u, (0, None))
    if b is not None and time.time() - t < duree: return b
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + u, headers={'User-Agent': 'embellie-radar'}), timeout=20) as r: n = r.read()
        _mem[u] = (time.time(), n)
        while len(_mem) > 12: _mem.pop(min(_mem, key=lambda k: _mem[k][0]))
        return n
    except Exception as e:
        print('carte des widgets :', u, repr(e)[:100], flush=True); return b if time.time() - t < 10800 else None

def _vert(b, w, h):
    a = Image.open(io.BytesIO(b)).convert('RGB').getchannel('G'); return np.asarray(a.resize((w, h), Image.BILINEAR), 'f4') / 255
def neige(T, w, h):
    """part de neige (0-1) sur la carte : type de précipitation d'AROME-PI le plus proche, complété par la neige vue aux stations. None : inconnue."""
    import datetime as dt
    s = lambda x: dt.datetime.fromisoformat(x.replace('Z', '+00:00')).timestamp(); N = None
    try:
        o = json.loads(_lit('pi.json', 600) or b'{}'); ty = [x for x in o.get('ty') or [] if emprise.meme(o)]
        if ty:
            e = min(ty, key=lambda x: abs(s(x['t']) - T))
            if abs(s(e['t']) - T) <= 3 * 3600: b = _lit(e['i'], 3600); N = _vert(b, w, h) if b else None
    except Exception as x: print('carte des widgets : neige AROME-PI', repr(x)[:100], flush=True)
    try:
        o = json.loads(_lit('obsc_ne.json', 300) or b'{}'); H = [x for x in o.get('h') or [] if x[1] and emprise.meme(o)]
        if H:
            e = min(H, key=lambda x: abs(s(x[0]) - T))
            if abs(s(e[0]) - T) <= 2700:
                b = _lit(e[1] + '?' + e[0][:16], 3600)
                if b: V = _vert(b, w, h); N = V if N is None else np.maximum(N, V)
    except Exception as x: print('carte des widgets : neige des stations', repr(x)[:100], flush=True)
    return N

def tuiles(fin, T, part=None):
    """fin : octets de radar_fin_MM.webp ; T : instant (s) -> ({nom: octets} des tuiles, index)"""
    import datetime as dt
    z = np.asarray(Image.open(io.BytesIO(fin)).convert('RGB').getchannel('R'), 'f4') / 252; h, w = z.shape
    # même lissage très léger que l'image habituelle : pas de pixels isolés criards à l'échelle d'un widget
    g = np.pad(z, 1, mode='edge'); z2 = (4 * g[1:-1, 1:-1] + 2 * (g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:]) + g[:-2, :-2] + g[:-2, 2:] + g[2:, :-2] + g[2:, 2:]) / 16
    z = np.maximum(z2, .75 * z); pl = z >= B[0]
    N = neige(T, w, h) if part is None else part; k = np.clip(np.searchsorted(B, z, 'right') - 1, 0, len(PLUIE) - 1)
    sn = (N > .5) if N is not None else np.zeros_like(pl); a = np.zeros((h, w, 4), 'uint8'); a[..., :3] = np.where(sn[..., None], NEIGE[k], PLUIE[k]); a[..., 3] = 242; a[~pl] = 0
    d = dt.datetime.fromtimestamp(T, dt.timezone.utc); m = f'{d:%M}'; F, P = {}, {}
    for l in range(L):
        for c in range(C):
            y0, y1, x0, x1 = h * l // L, h * (l + 1) // L, w * c // C, w * (c + 1) // C; p = pl[y0:y1, x0:x1]
            if p.sum() < 12: continue
            o = io.BytesIO(); Image.fromarray(a[y0:y1, x0:x1], 'RGBA').save(o, 'webp', lossless=True, quality=60, method=4)
            F[f'w/{m}_{c}_{l}.webp'] = o.getvalue(); P[f'{c}_{l}'] = int(round(100 * float(sn[y0:y1, x0:x1][p].mean())))
    return F, dict(t=f'{d:%Y-%m-%dT%H:%MZ}', emp=emprise.L, w=w, h=h, c=C, l=L, m=m, p=P)
