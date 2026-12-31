"""Neige fraîche prévue (cm) pour la couche « Neige » de la carte (aperçu), sur le modèle de la couche Cumul (outils/cumul_pluie.py).

Pour chaque heure du modèle et chaque point de la carte :
  eau tombée (mm)      : images horaires de pluie déjà publiées (d/pluie-XX.json, panneau du haut, q = v / 252, mm/h = 0,06 x 1000^q, 0 sous q = 0,08) ;
  neige ou non         : même règle que les villes du site (app.js, typeP) : neige au-dessus de l'altitude où la neige fait 70 % de ce qui tombe (z70),
                         pluie et neige mêlées entre z30 et z70 (0 cm : elle tient peu, le site la compte en mm, jamais en cm), pluie en dessous.
                         z30 / z70 : AROME-PI (d/pi/lpn.json, theta'w 1,2 et 0,8 °C) pour les heures qu'il couvre, sinon AROME (d/lpn.json, z30 et z80,
                         z70 interpolé), comparés à l'altitude du point (img/hypso.webp) ; sans limite (hors grille, au-delà de ~51 h) : thermomètre
                         mouillé à 90 % d'humidité (la carte n'a pas l'humidité), neige sous 0,8 °C. Garde-fous du site : thermomètre mouillé <= 0 °C neige,
                         >= 2,5 °C pluie ;
  cm par mm d'eau      : table CMM du site (1,5 cm/mm à -15 °C ... 0,6 cm/mm à +1 °C), à la température du point (d/temp-XX.json, r / 3,6 - 25 °C,
                         ramenée à l'altitude du point comme la carte : terrain.webp, canal vert, 6 m par unité, 6,5 °C par km).
Écrit toutes les PAS heures le total depuis la première heure du modèle, comme le Cumul :
  d/neigecm/index.json  { "pas": 3, "k": 29.5, "h": [...], "w", "hh", "run" }
  d/neigecm/nHH.webp    cm en niveaux de gris, n = round(K x log2(1 + cm)), K = 29,5 ; moyenne par blocs de 2 x 2 de la grille 1500 x 938 puis léger lissage.
Jamais bloquant : sans données lisibles ou sans neige nulle part, pas de dossier neigecm (le site n'affiche alors que « Pas de neige fraîche prévue »).
Usage : python outils/neige_fraiche.py <dossier d> (comme cumul_pluie.py ; img/ est lu à côté de d/)
"""
import base64, datetime as dt, glob, io, json, math, os, shutil, sys, time
import numpy as np
from PIL import Image

PAS, K = 3, 29.5
D = (sys.argv[1] if len(sys.argv) > 1 else 'public/d').rstrip('/')
P = os.path.dirname(D) or '.'   # dossier publié : d/ (données) et img/ (relief) côte à côte
W, H = 1500, 938   # grille de la carte (hypso.webp, images de température)


def paquets(nom):
    """{heure: base64} de tous les paquets d/<nom>-XX.json lisibles"""
    o = {}
    for f in sorted(glob.glob(f'{D}/{nom}-[0-9][0-9].json')):
        try:
            o.update({int(h): b for h, b in json.load(open(f)).items()})
        except (ValueError, OSError) as e:
            print(f'neige fraîche : {os.path.basename(f)} illisible ({e}), sauté')
    return o


def img(b64):
    return Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB')


def eau(b64):
    """mm d'eau de l'heure, ramenés sur la grille W x H (moyenne de surface)"""
    im = img(b64)
    w = im.width
    im = im.crop((0, 0, w, round(w * .625))).getchannel(0)
    q = np.asarray(im.resize((W, H), Image.BOX), np.float32) / 252
    return np.where(q < .08, 0, .06 * np.power(1000, q)).astype(np.float32)


def CMM(t):
    """cm de neige par mm d'eau selon la température (°C) : la table du site (app.js, CMM)"""
    return np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1, .75, .6]).astype(np.float32)


def twb(t, h=90.):
    """thermomètre mouillé (Stull 2011), comme le site (app.js, twb) ; humidité 90 % par défaut, comme le site sans humidité"""
    return (t * np.arctan(.151977 * math.sqrt(h + 8.313659)) + np.arctan(t + h) - math.atan(h - 1.676331)
            + .00391838 * h ** 1.5 * math.atan(.023101 * h) - 4.686035)


EMP = 22.5   # largeur de la carte en degrés : « emp » de previsions.json (22,5 sans indication ; 24 = Corse entière), lue par main()


def coords():
    """latitude et longitude de chaque point de la grille (Mercator de la carte : 12,6° O à 9,9° E, 51,5° N en haut, 14,0625° de Mercator en hauteur ; plus large si EMP change)"""
    my = lambda la: math.log(math.tan(math.pi / 4 + la * math.pi / 360)) * 180 / math.pi
    fx = (np.arange(W) + .5) / W
    fy = (np.arange(H) + .5) / H
    lo = -12.6 + fx * EMP
    la = (2 * np.arctan(np.exp((my(51.5) - fy * EMP * .625) * math.pi / 180)) - math.pi / 2) * 180 / math.pi
    return la, lo


def bilin(Z, L, la, lo):
    """champ Z (nj x ni, NaN = sans valeur) de la grille L lu en chaque point de la carte, interpolé entre les 4 cellules voisines valides
    (une limite par cellule de 10 km ferait des carrés)"""
    y = (L['la0'] - la) / L['pas']
    x = (lo - L['lo0']) / L['pas']
    j0 = np.floor(y).astype(int)[:, None]
    i0 = np.floor(x).astype(int)[None, :]
    v = (y[:, None] - j0)
    u = (x[None, :] - i0)
    s = np.zeros((H, W), np.float32)
    p = np.zeros((H, W), np.float32)
    for dj, di, wt in ((0, 0, (1 - u) * (1 - v)), (0, 1, u * (1 - v)), (1, 0, (1 - u) * v), (1, 1, u * v)):
        jj, ii = j0 + dj, i0 + di
        ok = (jj >= 0) & (jj < L['nj']) & (ii >= 0) & (ii < L['ni'])
        z = np.where(ok, Z[np.clip(jj, 0, L['nj'] - 1), np.clip(ii, 0, L['ni'] - 1)], np.nan)
        g = np.isfinite(z)
        s += np.where(g, z, 0) * wt
        p += g * wt
    return np.where(p > .05, s / np.maximum(p, 1e-6), np.nan)


def lpn_arome():
    """d/lpn.json : z30 et z70 (m) par heure, sur sa grille ; règle de lpnT (app.js) : z80 manquant (relief du modèle trop bas) = z30 + écart
    médian des voisins (7 x 7), 15 unités (300 m) à défaut"""
    try:
        L = json.load(open(f'{D}/lpn.json'))
        b = np.frombuffer(base64.b64decode(L['m']), np.uint8).reshape(L['n'], 2, L['nj'], L['ni']).astype(np.float32)
    except Exception as e:
        print(f'neige fraîche : pas de limite AROME ({e})')
        return None
    a, c = b[:, 0], b[:, 1].copy()
    ga = a < 254
    for h in range(L['n']):
        m = ga[h] & (c[h] >= 254)
        if not m.any():
            continue
        e = np.where(ga[h] & (c[h] < 254) & (c[h] >= a[h]), c[h] - a[h], np.nan)
        for j, i in zip(*np.nonzero(m)):
            g = e[max(0, j - 3):j + 4, max(0, i - 3):i + 4]
            g = g[np.isfinite(g)]
            c[h, j, i] = min(253, a[h, j, i] + (np.sort(g)[len(g) >> 1] if len(g) >= 3 else 15))
    z30 = np.where(ga, a * 20, np.nan)
    z70 = np.where(ga, (a + (.7 - .3) / .5 * (c - a)) * 20, np.nan)
    L['t'] = dt.datetime.fromisoformat(L['t0'].replace('Z', '+00:00'))
    return L, z30, z70


def lpn_pi():
    """d/pi/lpn.json (AROME-PI) : altitudes de theta'w 0 °C et 1,5 °C ; z70 = theta'w 0,8 °C, z30 = 1,2 °C (règle de piLim / piFr du site)"""
    try:
        L = json.load(open(f'{D}/pi/lpn.json'))
        # plans theta'w 0 et 1,5 °C de chaque heure d'abord, puis le plan « vg » (verglas) de chaque heure, ajouté à la fin (comme piFr / piVg du site)
        n = len(L['h']) * 2 * L['nj'] * L['ni']
        b = np.frombuffer(base64.b64decode(L['m']), np.uint8)[:n].reshape(len(L['h']), 2, L['nj'], L['ni']).astype(np.float32)
    except Exception:
        return None
    t0 = dt.datetime.fromisoformat(L['t0'].replace('Z', '+00:00'))
    if (dt.datetime.now(dt.timezone.utc) - t0).total_seconds() > 3 * 3600:   # le site l'ignore au-delà de 3 h
        return None
    a0 = np.where(b[:, 0] > 0, b[:, 0] * 25 - 1000, np.nan)
    a15 = np.where(b[:, 0] > 0, b[:, 1] * 25 - 1000, np.nan)
    z = lambda th: a0 + (a15 - a0) * th / 1.5
    L['t'] = t0
    return L, z(1.2), z(.8)


def reduit(a):
    a = np.pad(a, ((0, -a.shape[0] % 2), (0, -a.shape[1] % 2)), mode='edge')
    h, w = a.shape
    return a.reshape(h // 2, 2, w // 2, 2).mean(axis=(1, 3))


def lisse(a):
    v = np.log2(1 + a)
    g = np.array([.2, .6, .2])
    p = np.pad(v, 1, mode='edge')
    v = g[0] * p[:-2, 1:-1] + g[1] * p[1:-1, 1:-1] + g[2] * p[2:, 1:-1]
    p = np.pad(v, ((0, 0), (1, 1)), mode='edge')
    return g[0] * p[:, :-2] + g[1] * p[:, 1:-1] + g[2] * p[:, 2:]


def main():
    global EMP, W, H
    t_dep = time.time()
    C = f'{D}/neigecm'
    shutil.rmtree(C, ignore_errors=True)
    try:
        pv = json.load(open(f'{D}/previsions.json'))
        run = dt.datetime.fromisoformat(pv['run'].replace('Z', '+00:00'))
        EMP = float(pv.get('emp') or 22.5); sx = '' if EMP == 22.5 else f'-{EMP:g}'   # fonds de la même emprise (hypso-24.webp…)
        z = np.asarray(Image.open(f'{P}/img/hypso{sx}.webp').convert('RGB').getchannel(0), np.float32) / 255 * 4700
        H, W = z.shape   # grille du fond d'altitude (1600 x 1000 pour 24°)
        tr = Image.open(f'{P}/img/terrain{sx}.webp').convert('RGB').getchannel(1).resize((W, H), Image.BOX)
        dz = (np.asarray(tr, np.float32) - 128) * 6 * .0065   # correction de température vers l'altitude du point (comme la carte)
    except Exception as e:
        print(f'neige fraîche : données de base manquantes ({e}), pas de couche')
        return
    if abs(H - W * .625) > 1:
        print(f'neige fraîche : relief de taille inattendue {z.shape}, pas de couche')
        return
    PL, TP = paquets('pluie'), paquets('temp')
    la, lo = coords()
    AR, PI = lpn_arome(), lpn_pi()
    cache = {}

    def limites(t):
        """(z30, z70) sur la grille de la carte à l'instant t : AROME-PI s'il couvre l'heure, sinon AROME ; None si aucune"""
        for src, S in (('pi', PI), ('ar', AR)):
            if not S:
                continue
            L, a, b = S
            k = round((t - L['t']).total_seconds() / 3600)
            idx = L['h'].index(k) if src == 'pi' and k in L['h'] else (k if src == 'ar' and 0 <= k < L['n'] else None)
            if idx is None:
                continue
            if (src, idx) not in cache:
                cache[(src, idx)] = (bilin(a[idx], L, la, lo), bilin(b[idx], L, la, lo), src)
            return cache[(src, idx)]
        return None

    tot, liste, d, n_pi, n_ar, n_t = None, [], None, 0, 0, 0
    for h in sorted(PL):
        if h not in TP:
            print(f'neige fraîche : pas de température à l\'heure {h}, sautée')
            continue
        try:
            e = eau(PL[h])
            ti = img(TP[h]).getchannel(0)
            if ti.size != (W, H):
                ti = ti.resize((W, H), Image.BILINEAR)
            T = np.asarray(ti, np.float32) / 3.6 - 25 - dz
        except Exception as x:
            print(f'neige fraîche : heure {h} illisible ({x}), sautée')
            continue
        if tot is None:
            tot = np.zeros((H, W), np.float32)
            os.makedirs(C, exist_ok=True)
            if h > 1 and (h - 1) % PAS == 0:
                Image.fromarray(np.zeros(reduit(tot).shape, np.uint8), 'L').save(f'{C}/n{h - 1:02d}.webp', quality=90, method=6)
                liste.append(h - 1)
        # l'heure h du modèle couvre h-1 à h : sa limite est lue au milieu de l'heure, arrondie à l'heure la plus proche
        tw = twb(T)
        lim = limites(run + dt.timedelta(hours=h - .5))
        if lim is None:
            neige = tw < .8
            n_t += 1
        else:
            z30, z70, src = lim
            neige = np.where(np.isfinite(z70), z >= z70, tw < .8)
            n_pi += src == 'pi'
            n_ar += 1
        neige = (neige | (tw <= 0)) & (tw < 2.5)
        tot += np.where(neige, e * CMM(T), 0)
        if h % PAS == 0:
            d = np.clip(np.round(K * lisse(reduit(tot))), 0, 255).astype(np.uint8)
            Image.fromarray(d, 'L').save(f'{C}/n{h:02d}.webp', quality=90, method=6)
            liste.append(h)
    if d is None or tot is None or tot.max() < .5:
        shutil.rmtree(C, ignore_errors=True)
        print('neige fraîche : pas de neige prévue lisible (ou aucune heure lisible), pas de couche')
        return
    hh, w = d.shape
    json.dump({'pas': PAS, 'k': K, 'h': liste, 'w': int(w), 'hh': int(hh), 'run': run.strftime('%Y-%m-%dT%H:%M:%SZ')}, open(f'{C}/index.json', 'w'))
    taille = sum(os.path.getsize(f'{C}/n{x:02d}.webp') for x in liste)
    print(f'neige fraîche : {len(liste)} images (heures {liste[0]} à {liste[-1]}), {taille / 1024:.0f} Ko, grille {w} x {hh}, '
          f'max {tot.max():.0f} cm ; limites : AROME-PI/AROME {n_ar} h (dont AROME-PI {n_pi}), température seule {n_t} h ; {time.time() - t_dep:.1f} s')


if __name__ == '__main__':
    try:
        main()
    except Exception as e:   # jamais bloquant
        shutil.rmtree(f'{D}/neigecm', ignore_errors=True)
        print(f'neige fraîche : échec ({e}), pas de couche')
