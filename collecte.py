"""Récupère la dernière prévision AROME de Météo-France (Licence Ouverte 2.0) et dessine les cartes des 48 prochaines heures."""
import json, math, os, sys, time, datetime as dt
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, eccodes as ec
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
from PIL import Image
import cv2
import jour_passe
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'outils')); import emprise; emprise.collecte()

BASE = ['https://files.data.gouv.fr/meteofrance-pnt/pnt', 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt']
OUT, TMP = 'sortie', 'grib'; os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
W = round(100 * emprise.L); H = round(W * .625 - .01)   # la maille d'AROME : un pixel par centième de degré (2400 x 1500 pour 24°, 2250 x 1406 pour 22,5°)
MI, TV = (round(W / 1.5), round(H / 1.5 + .2)), (round(W * 1200 / 2250), round(W * 750 / 2250))   # nuages et températures (1600 x 1000), vent (1280 x 800)

def chemin(run, res, pkg, ech): return f'{run}/arome/{res}/{pkg}/arome__{res}__{pkg}__{ech}__{run}.grib2'

RELIEF_FIXE = os.environ.get('RELIEF_AROME', 'relief/arome_0025.npz')   # copie du relief AROME (il ne change pas), gardée en cache par la collecte (actions/cache)
ALERTES = []   # éléments manquants ou de secours de ce passage : (gravité, texte) ; gravité « bloquant » = la publication est bloquée (parallele.controle)
def alerte(gravite, texte):
    """Note un élément manquant ou pris en secours, en clair dans le journal ; le contrôle avant publication (parallele.controle) les reprend."""
    ALERTES.append((gravite, texte)); print(('ÉLÉMENT MANQUANT : ' if gravite == 'bloquant' else 'MODE DÉGRADÉ : ') + texte, flush=True)
def relief_fixe_lit(f=None):
    f = f or RELIEF_FIXE; z = np.load(f); h = z['h'].astype('f4'); GRILLE[h.shape] = tuple(float(x) for x in z['g'][:4]) + (int(z['g'][4]),); return h
def relief_fixe_ecrit(h, f=None):
    f = f or RELIEF_FIXE
    try:
        if os.path.exists(f): return
        os.makedirs(os.path.dirname(f) or '.', exist_ok=True); np.savez_compressed(f, h=np.asarray(h, 'f4'), g=np.array(GRILLE[h.shape], 'f8')); print('relief AROME : copie gardée dans', f, flush=True)
    except Exception as e: print('relief AROME : copie non gardée :', repr(e)[:120], flush=True)
def oro_arome(run):
    """Relief d'AROME 0,025° (champ « h » du paquet SP2). Il ne change pas d'un run à l'autre. Ordre : fichier du run ; sinon la copie gardée en cache
    (RELIEF_FIXE, écrite à chaque lecture réussie) ; sinon le fichier d'un run précédent (pas de 3 h, jusqu'à 2 jours, seulement ceux qui existent :
    un fichier absent coûte 1 min 30 de nouvelles tentatives). Le 18/12 (run de 6 h), son absence a fait sauter tout le mélange (prévision publiée
    AROME seul, sans jours mélangés ni détail par modèle) et la limite pluie-neige."""
    r0 = dt.datetime.fromisoformat(str(run).replace('Z', '+00:00')) if isinstance(run, str) else run; err = None
    rs_ = lambda r: r.strftime('%Y-%m-%dT%H:%M:%SZ') if isinstance(run, str) else r
    for k in range(17):
        rs = rs_(r0 - dt.timedelta(hours=3 * k))
        if k == 1 and os.path.exists(RELIEF_FIXE):
            try: h = relief_fixe_lit(); print('relief AROME : fichier du run', run, 'absent, copie gardée en cache reprise', flush=True); return h
            except Exception as e: print('relief AROME : copie en cache illisible :', repr(e)[:120], flush=True)
        if k and not existe(chemin(rs, '0025', 'SP2', '00H06H')): continue
        try:
            o = lire(telecharge(chemin(rs, '0025', 'SP2', '00H06H')), {'h': 'oro'}); h = next(iter(o.values()))
            if k: print('relief AROME : fichier du run', rs, 'repris (celui du run', run, 'manque)', flush=True)
            relief_fixe_ecrit(h); return h
        except Exception as e: err = err or e
    raise err or RuntimeError('relief AROME introuvable (run, copie en cache, runs précédents)')
def relief_approche(la, lo, f=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'outils', 'relief_carte.npz'), sig=2.5):
    """Dernier secours du relief AROME aux points, si ni le fichier du run, ni la copie en cache, ni un run précédent ne sont lisibles : relief réel
    de la grille des cartes (outils/relief_carte.npz, 0,01°) lissé à la maille d'AROME (~2,5 km). Approché (quelques dizaines de mètres d'écart,
    davantage en montagne) : la collecte le signale (MODE DÉGRADÉ)."""
    e = gaussian_filter(np.load(f)['e'].astype('f4'), sig)
    i = (my(51.5) - my(np.asarray(la, 'f8'))) * 100 - .5; j = (np.asarray(lo, 'f8') + 12.6) * 100 - .5   # relief_carte.npz : toujours 100 pixels par degré, quelle que soit l'emprise des cartes
    return map_coordinates(e, [np.ravel(i), np.ravel(j)], order=1, mode='nearest').reshape(np.shape(la)).astype('f4')

def existe(p):
    for b in BASE[::-1]:
        try:
            r = requests.get(f'{b}/{p}', timeout=30, headers={'Range': 'bytes=0-3'})
            if r.status_code == 206 and r.content == b'GRIB': return True
        except requests.RequestException: pass
    return False
def dernier_run():
    """Le run le plus récent qui couvre encore au moins 30 heures à partir de maintenant, sans trou."""
    now = dt.datetime.now(dt.timezone.utc); partiel = None; t = now.replace(hour=now.hour // 3 * 3, minute=0, second=0, microsecond=0)
    with ThreadPoolExecutor(16) as ex:
        for i in range(12):
            d = t - dt.timedelta(hours=3 * i); run = d.strftime('%Y-%m-%dT%H:00:00Z')
            ok = list(ex.map(lambda h: all(existe(chemin(run, '001', p, f'{h:02d}H')) for p in ('SP1', 'SP2', 'SP3')), range(1, 52))); nh = ok.index(False) if False in ok else 51
            print('run', run, nh, 'heures', flush=True)
            if d + dt.timedelta(hours=nh) < now + dt.timedelta(hours=30): continue
            # run encore en cours de publication (moins de 42 h) : on garde le précédent s'il va plus loin, le temps d'un passage (1/1/2027, Raph : l'heure par heure
            # s'arrêtait le lendemain à 21 h au lieu du surlendemain matin, run de 9 h pris à sa 36e heure alors que celui de 6 h en avait 51)
            if nh < 42 and partiel is None: partiel = (run, nh, d + dt.timedelta(hours=nh)); continue
            if partiel and d + dt.timedelta(hours=nh) <= partiel[2]: break
            if partiel: print('run', partiel[0], 'incomplet :', run, 'gardé en attendant', flush=True)
            return run, nh
    if partiel: return partiel[:2]
    sys.exit('Aucun run assez complet trouvé')
def telecharge(p):
    f = f'{TMP}/{os.path.basename(p)}'
    for essai in range(6):
        try:
            with requests.get(f'{BASE[essai % 2]}/{p}', stream=True, timeout=90) as r:
                r.raise_for_status()
                with open(f, 'wb') as o:
                    for c in r.iter_content(1 << 20): o.write(c)
            with open(f, 'rb') as o: o.seek(-4, 2); assert o.read() == b'7777'
            return f
        except Exception as e: print('  nouvel essai', p[-60:], e, flush=True); time.sleep(4 * (essai + 1))
    raise RuntimeError('Téléchargement impossible : ' + p)

GRILLE, VU = {}, set()
def lire(f, voulu):
    """Renvoie {(nom, heure): champ} pour les paramètres voulus."""
    o = {}
    with open(f, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = lambda n: ec.codes_get(g, n)
            nom = k('shortName'); cle = (nom, k('parameterCategory'), k('parameterNumber'), *((k('typeOfLevel'), k('level')) if k('productDefinitionTemplateNumber') != 32 else ('satellite', 0)))
            if nom == 'tirf' and '__10H__' in f: print('    cumul sur', k('stepRange'), flush=True)
            if (os.path.basename(f)[:17], cle) not in VU: VU.add((os.path.basename(f)[:17], cle)); print('   ', os.path.basename(f)[:17], *cle, k('stepRange'), flush=True)
            n = voulu.get(nom) or voulu.get((cle[1], cle[2], cle[3]))
            if n:
                ni, nj = k('Ni'), k('Nj'); ec.codes_set(g, 'missingValue', -9999); v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); v[v == -9999] = np.nan
                lo = k('longitudeOfFirstGridPointInDegrees'); lo -= 360 * (lo > 180); GRILLE[(nj, ni)] = (k('latitudeOfFirstGridPointInDegrees'), lo, k('jDirectionIncrementInDegrees'), k('iDirectionIncrementInDegrees'), 1 if k('jScansPositively') else -1)
                o[n, int(ec.codes_get(g, 'endStep'))] = v
            ec.codes_release(g)
    return o

my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
K = W / emprise.L; _y = my(51.5) - (np.arange(H) + .5) / K; LAT = np.degrees(2 * np.arctan(np.exp(np.radians(_y))) - np.pi / 2); LON = -12.6 + (np.arange(W) + .5) / K
def en(ch, la, lo, ordre=1):
    a, b, dj, di, s = GRILLE[ch.shape]; return map_coordinates(np.nan_to_num(ch), [np.ravel((la - a) / dj * s), np.ravel((lo - b) / di)], order=ordre, mode='nearest').reshape(np.shape(la))
LA2, LO2 = np.meshgrid(LAT, LON, indexing='ij'); carte = lambda ch: en(ch, LA2, LO2)

def flux(a, b):
    """Déplacement entre deux heures (en pixels), lissé : sert à animer, pas à prévoir."""
    q = lambda z: cv2.GaussianBlur(cv2.resize((np.clip(z, 0, 1) * 255).astype('uint8'), (W // 4, H // 4), interpolation=cv2.INTER_AREA), (0, 0), 2.2)
    f = cv2.calcOpticalFlowFarneback(q(a), q(b), None, .5, 6, 45, 4, 7, 1.5, cv2.OPTFLOW_FARNEBACK_GAUSSIAN); p = cv2.resize(((q(a) > 8) | (q(b) > 8)).astype('f4'), (W // 4, H // 4)) + .004
    return np.dstack([cv2.resize(cv2.GaussianBlur(f[..., c] * p, (0, 0), 16) / cv2.GaussianBlur(p, (0, 0), 16), (112, 70), interpolation=cv2.INTER_AREA) * 4 * 2250 / W for c in (0, 1)])   # déplacements toujours en 1/2250 de la largeur (unité du site)
def flux2(a, b, grille=(112, 70), sig=0):
    """Utilisé pour les cartes (validé par Raph le 12/12). Remplaçant de flux() : flot optique DIS (OpenCV) à demi-résolution, peu lissé, pondéré par l'intensité.
    Mesuré sur le run du 12/12 15 h (41 paires d'heures) : accord à mi-heure entre l'image h et h+1 déplacées (pluie > 0,1 mm/h)
    0,57 -> 0,64 (plus de 1 mm/h : 0,21 -> 0,26 ; nuages : 0,85 -> 0,87). Même format que flux() avec grille=(112, 70) :
    flux.webp inchangé, rien à toucher côté site. grille=(224, 140) : +1 point seulement, et il faut adapter carte.js (voir l'étude)."""
    w, h = W // 2, H // 2; qa, qb = [cv2.resize((np.clip(z, 0, 1) * 255).astype('uint8'), (w, h), interpolation=cv2.INTER_AREA) for z in (a, b)]
    f = cv2.resize(cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(qa, qb, None), (W // 4, H // 4), interpolation=cv2.INTER_AREA) * 2
    if sig:   # lissage facultatif, pondéré par l'intensité (les noyaux de pluie comptent plus que la bruine)
        p = np.sqrt(cv2.resize(np.maximum(qa, qb), (W // 4, H // 4), interpolation=cv2.INTER_AREA).astype('f4') / 255) + .004
        f = np.dstack([cv2.GaussianBlur(f[..., c] * p, (0, 0), sig) / cv2.GaussianBlur(p, (0, 0), sig) for c in (0, 1)])
    return cv2.resize(f, grille, interpolation=cv2.INTER_AREA) * 2250 / W   # en 1/2250 de la largeur (unité du site)
def ecrire(dossier, h, panneaux, taille, q):
    """Valeurs brutes en niveaux de gris, un panneau sous l'autre ; q=None : sans perte."""
    os.makedirs(f'{OUT}/{dossier}', exist_ok=True); a = np.vstack([np.clip(cv2.resize(np.asarray(p, 'f4'), taille, interpolation=cv2.INTER_AREA) if taille != p.shape[::-1] else p, 0, 255) for p in panneaux]).round().astype('uint8')
    Image.fromarray(a).convert('RGB').save(f'{OUT}/{dossier}/{h:02d}.webp', **(dict(lossless=True, quality=70, method=4) if q is None else dict(quality=q, method=5)))
def cartes_melangees(S, GA, g0, GRr, GRc, bord, sortie='_mix'):
    """Cartes nuages et températures corrigées par les autres modèles (sortie='' : à la place des cartes AROME ; sortie='_mix' : à part, pour comparer).
    Nuages : le détail d'AROME + l'écart lissé « avis de la majorité des modèles - AROME » ; là où AROME fait pleuvoir, jamais moins nuageux qu'AROME.
    Températures : le détail d'AROME + l'écart lissé « mélange - AROME » (autres modèles et stations)."""
    t0 = time.time(); n = len(S['t']); ok = bord.ok[np.ix_(GRr, GRc)].astype('f4'); sh = (len(GRr), len(GRc))
    def champ(d, taille):   # écart sur la grille grossière -> carte lissée, nulle hors du domaine AROME
        d = np.nan_to_num(np.asarray(d, 'f4').reshape(sh)) * ok; d = cv2.GaussianBlur(d, (0, 0), 1.2)
        return cv2.resize(d, taille, interpolation=cv2.INTER_LINEAR)
    lit = lambda p: np.asarray(Image.open(p).convert('L'), 'f4')
    mh = lambda m, h: 255 - (255 - np.asarray(m) * 2.55) * (255 - .6 * np.asarray(h) * 2.55) / 255
    for i in range(n):
        h = i + 1; fn, ft, fp = f'{OUT}/nuages/{h:02d}.webp', f'{OUT}/temp/{h:02d}.webp', f'{OUT}/pluie/{h:02d}.webp'
        if os.path.exists(fn):
            A = lit(fn); P = A.reshape(4, -1, A.shape[1]); w, hh = P.shape[2], P.shape[1]
            pl = lit(fp)[:H] if os.path.exists(fp) else None; pl = cv2.resize(pl, (w, hh), interpolation=cv2.INTER_AREA) > 0 if pl is not None else np.zeros((hh, w), bool)
            dl = champ((S['cl'][i][g0:] - GA['cl'][i]) * 2.55, (w, hh)); dm = champ(mh(S['cm'][i][g0:], S['ch'][i][g0:]) - mh(GA['cm'][i], GA['ch'][i]), (w, hh))
            n0, n1 = np.clip(P[0] + dl, 0, 255), np.clip(P[1] + dm, 0, 255); n0 = np.where(pl, np.maximum(n0, P[0]), n0); n1 = np.where(pl, np.maximum(n1, P[1]), n1)
            ecrire('nuages' + sortie, h, [n0, n1, P[2], P[3]], (w, hh), 80)
        if os.path.exists(ft):
            T = lit(ft); hh, w = T.shape; dt_ = champ((np.asarray(S['t'][i][g0:]) - GA['t'][i]) * 3.6, (w, hh)); ecrire('temp' + sortie, h, [np.clip(T + dt_, 0, 255)], (w, hh), 88)
    print('cartes mélangées :', n, 'heures en', round(time.time() - t0), 's', flush=True)
class Bord:
    """Comble la zone hors du domaine AROME (coin ouest) et fond doucement vers elle."""
    def __init__(s, ch):
        v = carte(np.isfinite(ch).astype('f4')) > .99; s.ok = v; s.i = distance_transform_edt(~v, return_distances=False, return_indices=True) if not v.all() else None; d = distance_transform_edt(v) if not v.all() else np.full(v.shape, 999.); s.f = np.clip(d / (.8 * K), 0, 1) ** 1.3
    def plein(s, m): return m[tuple(s.i)] if s.i is not None else m

def elev_frac(la, lo, t0, heures, seuil=4., pas=5):
    """Part de chaque intervalle [t0 + i h, t0 + (i + heures[i]) h[ où le soleil est à plus de `seuil` degrés au-dessus de l'horizon (échantillons toutes les `pas` min).
    heures : liste de (début en heures après t0, durée en heures). Renvoie un tableau intervalles x points."""
    L = np.radians(np.asarray(la, 'f8')); out = []
    for d0, du in heures:
        n, acc = 0, np.zeros(len(L))
        for m in np.arange(pas / 2, du * 60, pas):
            t = t0 + dt.timedelta(hours=d0, minutes=float(m)); j = t.timetuple().tm_yday; de = np.radians(-23.44 * math.cos(2 * math.pi * (j + 10) / 365))
            ha = np.radians((t.hour + t.minute / 60 + t.second / 3600 - 12) * 15 + np.asarray(lo, 'f8'))
            acc += np.sin(L) * math.sin(de) + np.cos(L) * math.cos(de) * np.cos(ha) > math.sin(math.radians(seuil)); n += 1
        out.append(acc / max(n, 1))
    return np.array(out)
def soleil(run, NH, la, lo):
    """Ensoleillement heure par heure (part de l'heure au soleil, en %), d'après le rayonnement solaire d'AROME (paquet SP3 à 0,025°) :
    indice de ciel clair kc = rayonnement net / rayonnement net par ciel clair (même albédo, donc = rayonnement reçu / reçu par ciel clair),
    part ensoleillée = (kc - 0,6) / 0,3 bornée à [0, 1], multipliée par la part de l'heure où le soleil dépasse 4° de hauteur (en dessous, le rayonnement
    direct reste sous le seuil OMM de 120 W/m²). Réglage vérifié sur 150 stations qui mesurent l'ensoleillement (9-13/12/2026, 747 jours-stations) :
    écart moyen 0,8 h par jour, sans biais marqué que le jour soit gris ou ensoleillé (l'estimation par la nébulosité sous-estimait les journées ensoleillées d'environ 1 h).
    Valeur -1 : inconnue (paquet absent)."""
    t0 = time.time(); blocs = ['00H06H'] + [f'{a:02d}H{min(a + 5, NH):02d}H' for a in range(7, NH + 1, 6)]; C = {}
    def un(b):
        try: return lire(telecharge(chemin(run, '0025', 'SP3', b)), {'ssr': 'ssr', 'ssrc': 'ssrc'})
        except Exception as e: print('  ensoleillement : paquet', b, 'absent', repr(e)[:80], flush=True); return {}
    with ThreadPoolExecutor(3) as ex:
        for o in ex.map(un, blocs): C.update(o)
    for f in os.listdir(TMP):
        if '__0025__SP3__' in f: os.remove(f'{TMP}/{f}')
    R0 = dt.datetime.fromisoformat(run.replace('Z', '+00:00')); P = elev_frac(la, lo, R0, [(h - 1, 1) for h in range(1, NH + 1)]); out = []
    cum = lambda k, h: np.zeros(len(la)) if h == 0 else (en(C[k, h], la, lo) if (k, h) in C else None)
    for h in range(1, NH + 1):
        a1, a0, c1, c0 = cum('ssr', h), cum('ssr', h - 1), cum('ssrc', h), cum('ssrc', h - 1)
        if any(x is None for x in (a1, a0, c1, c0)): out.append(np.full(len(la), -1.)); continue
        G, Gc = (a1 - a0) / 3600, (c1 - c0) / 3600; kc = np.where(Gc > 1, G / np.maximum(Gc, 1e-6), 0)
        out.append(np.where(Gc > 1, 100 * np.clip((kc - .6) / .3, 0, 1) * P[h - 1], 0))
    print('ensoleillement :', sum(1 for x in out if x[0] >= 0), '/', NH, 'heures en', round(time.time() - t0), 's', flush=True); return out
NOMS = {'tp': 'tp', 'tirf': 'rain', 'tsnowp': 'snow', 'tgrp': 'grau', (1, 8, 'surface'): 'tp', (1, 65, 'surface'): 'rain', (1, 66, 'surface'): 'snow', (1, 29, 'surface'): 'snow', (1, 75, 'surface'): 'grau',
        '2t': 't', '2r': 'rh', '10si': 'ws', '10wdir': 'wd', '10u': 'u', '10v': 'v', 'prmsl': 'p', 'fg10': 'g', '10fg': 'g', 'max_i10fg': 'g', 'i10fg': 'g', 'gust': 'g', 'max_10efg': 'gu', 'max_10nfg': 'gv', '10efg': 'gu', '10nfg': 'gv', (16, 193, 'surface'): 'z', 'CAPE_INS': 'cape', (7, 6, 'unknown'): 'cape', (5, 7, 'satellite'): 'bt', 'lcc': 'l', 'mcc': 'm', 'hcc': 'h', 'tcc': 'tc'}
# altitude de l'isotherme 0 °C et pression au niveau de la mer, heure par heure, aux points : AROME 0,025° (paquets IP1 et SP1, par groupes de 6 h).
# Le calcul de l'isotherme est celui des cartes des modèles (outils/cartes_modeles_extrait.py) : en partant du haut, le premier niveau où T >= 0 °C,
# interpolé avec le niveau du dessus (le 0 °C « libre », au-dessus d'une éventuelle inversion) ; 0 m si l'air est sous 0 °C à tous les niveaux.
NIV0 = [1000, 950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400]   # de bas en haut
GROUPES0 = ['00H06H', '07H12H', '13H18H', '19H24H', '25H30H', '31H36H', '37H42H', '43H48H', '49H51H']
def croise_v(T, Z):
    """Comme croise(T, Z, 0) (plus haut passage à 0 °C, en partant du haut), mais quand tout le profil est sous 0 °C : l'altitude où il passerait 0 °C
    en le prolongeant vers le bas depuis le niveau le plus bas (-0,65 °C / 100 m), donc sous ce niveau, parfois sous la mer. Sert à MÉLANGER des iso 0
    de modèles comme on mélange leurs températures (une moyenne avec un « sol » compté 0 m serait fausse) ; jamais affichée telle quelle (« sol » si < 0)."""
    z = croise(T, Z, 0.); return np.where((T >= 0).any(0), z, Z[0] + T[0] / .0065)
def croise(T, Z, seuil):
    ok = T >= seuil; k = T.shape[0] - 1 - np.argmax(ok[::-1], 0); a = ok.any(0); k1 = np.minimum(k + 1, T.shape[0] - 1)
    tk, tk1 = np.take_along_axis(T, k[None], 0)[0], np.take_along_axis(T, k1[None], 0)[0]; zk, zk1 = np.take_along_axis(Z, k[None], 0)[0], np.take_along_axis(Z, k1[None], 0)[0]
    f = np.clip((tk - seuil) / np.where(np.abs(tk - tk1) < 1e-6, 1e-6, tk - tk1), 0, 1); z = zk + f * (zk1 - zk)
    return np.where(a, np.where(k1 == k, zk, z), 0)
def lire_niv(f, voulus, heures, pas=2):
    """voulus : {(shortName, typeOfLevel, level): nom} ; renvoie {(nom, heure): champ} un point sur `pas` (0,05° pour pas=2), grille enregistrée pour en()."""
    o = {}
    with open(f, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = lambda n: ec.codes_get(g, n)
            n = voulus.get((k('shortName'), k('typeOfLevel'), k('level'))); h = int(k('endStep'))
            if n and h in heures:
                ni, nj = k('Ni'), k('Nj'); ec.codes_set(g, 'missingValue', -9999); v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); v[v == -9999] = np.nan; v = v[::pas, ::pas]
                lo0 = k('longitudeOfFirstGridPointInDegrees'); lo0 -= 360 * (lo0 > 180)
                GRILLE[v.shape] = (k('latitudeOfFirstGridPointInDegrees'), lo0, k('jDirectionIncrementInDegrees') * pas, k('iDirectionIncrementInDegrees') * pas, 1 if k('jScansPositively') else -1); o[n, h] = v
            ec.codes_release(g)
    return o
def iso0_pression(run, NH, la, lo):
    """Renvoie (iso 0 °C en m, pression mer en hPa) : une liste par heure (1 à NH) de valeurs aux points, NaN si l'heure manque."""
    t0 = time.time(); Z0, PM = [np.full(len(la), np.nan, 'f4') for _ in range(NH)], [np.full(len(la), np.nan, 'f4') for _ in range(NH)]
    VP = {('prmsl', 'meanSea', 0): 'pm'}; VI = {**{('t', 'isobaricInhPa', n): f't{n}' for n in NIV0}, **{('z', 'isobaricInhPa', n): f'z{n}' for n in NIV0}}
    gs = [(g, {h for h in range(max(int(g[:2]), 1), int(g[3:5]) + 1) if h <= NH}) for g in GROUPES0]; gs = [x for x in gs if x[1]]
    def dl(x):   # téléchargements en avance (2 groupes à la fois) ; le décodage reste dans le fil principal
        out = []
        for pk in ('SP1', 'IP1'):
            try: out.append(telecharge(chemin(run, '0025', pk, x[0])))
            except Exception as e: print('  iso 0 / pression :', pk, x[0], repr(e)[:120], flush=True); out.append(None)
        return x, out
    nn = 0
    with ThreadPoolExecutor(2) as ex:
        for (g, hs), (fp, fi) in ex.map(dl, gs):
            try:
                if fp:
                    o = lire_niv(fp, VP, hs)
                    for (_, h), v in o.items(): PM[h - 1] = en(v / 100, la, lo)
                if fi:
                    o = lire_niv(fi, VI, hs)
                    for h in sorted(hs):
                        if any((f'{c}{lv}', h) not in o for c in 'tz' for lv in NIV0): print('  iso 0 : niveaux incomplets', h, flush=True); continue
                        T = np.stack([o.pop((f't{lv}', h)) - 273.15 for lv in NIV0]); Zg = np.stack([o.pop((f'z{lv}', h)) / 9.80665 for lv in NIV0])
                        Z0[h - 1] = en(croise(T, Zg, 0.), la, lo); nn += 1
                    del o
            except Exception as e: print('  iso 0 / pression : groupe', g, repr(e)[:150], flush=True)
            for f in (fp, fi):
                if f and os.path.exists(f): os.remove(f)
    print('iso 0 °C et pression :', nn, 'heures sur', NH, 'en', round(time.time() - t0), 's', flush=True)
    return Z0, PM
ISO0_IFS = os.environ.get('ISO0_IFS', '1') != '0'; NIVI = (1000, 925, 850, 700, 600, 500)
# limite pluie-neige des jours (l7, voir limite_neige) : humidité relative (r) à 925, 850 et 700 hPa seulement (1000 hPa : humidité à 2 m, déjà lue ;
# 600 hPa : celle de 700), aux échéances de 48 à 180 h seulement (avant : AROME donne la limite ; après 7 jours : estimation du site), en UNE requête
# à part par échéance, après l'iso 0, sans nouvel essai : un échec ne touche ni l'iso 0 ni le reste ; après 3 échecs, ou passé L7_BUDGET secondes depuis
# le début d'IFS, plus de requête d'humidité (le site retombe sur iso 0 − 175 / 275 m). L7_IFS=0 : désactivé.
L7_IFS = os.environ.get('L7_IFS', '1') != '0'; NIVR = (925, 850, 700); L7_S = (48, 180); L7_BUDGET = int(os.environ.get('L7_BUDGET') or 330)
SFCI = ('2t', 'tp', '10u', '10v', 'tcc', '10fg', '10fg3', 'max_10fg3', 'sf', 'lcc', 'mcc', 'hcc', 'ssrd', 'msl', '2d')
# le miroir AWS (ecmwf-forecasts.s3.eu-central-1.amazonaws.com) a les mêmes chemins ; il retardait de plusieurs heures le 13/12, mais le 18/12 au soir
# data.ecmwf.int a coupé nos connexions pendant 3 h (« Remote end closed », IFS 12 UTC jamais pris) alors que le miroir avait le run : il sert de
# secours aux nouvelles tentatives d'une échéance (essai % len), jamais pour choisir le run (run_ifs lit le serveur principal)
# 19/12 (outils/sonde_ifs.py lancé depuis une machine GitHub) : data.ecmwf.int lent (27 s pour un index) et coupe 1 connexion sur 4 même à 2 fils,
# AWS répond 503 à tout (même aux runs anciens), Azure 409 (accès fermé) ; la copie Google Cloud (storage.googleapis.com/ecmwf-open-data,
# mêmes chemins) a tout servi, 36 échéances en 2 s. Google passe en premier (choix du run compris) ; IFS_SOURCES=ecmwf,aws pour revenir.
_SRC_IFS = {'google': 'https://storage.googleapis.com/ecmwf-open-data', 'ecmwf': 'https://data.ecmwf.int/forecasts',
            'aws': 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com'}
MIROIRS_IFS = [_SRC_IFS[k.strip()] for k in (os.environ.get('IFS_SOURCES') or 'google,ecmwf,aws').split(',') if k.strip() in _SRC_IFS] or list(_SRC_IFS.values())
def plages(E, trou=1 << 20):
    """Regroupe les messages voulus (entrées d'index triées par position) en quelques requêtes Range : moins de requêtes, donc moins de risque d'être freiné par le serveur."""
    E = sorted(E, key=lambda e: e['_offset']); G = []
    for e in E:
        if G and e['_offset'] - (G[-1][-1]['_offset'] + G[-1][-1]['_length']) <= trou: G[-1].append(e)
        else: G.append([e])
    return G
def run_ifs(B, pas):
    """Runs IFS candidats, du plus récent au plus ancien : un run n'est retenu que si le fichier de la dernière échéance est complet
    (index publié ET dernier octet du dernier champ lisible : pendant la publication, l'index peut précéder les données)."""
    now = dt.datetime.now(dt.timezone.utc); vus = []
    for i in range(8):
        d = now - dt.timedelta(hours=6 * i); d = d.replace(hour=d.hour // 12 * 12, minute=0, second=0, microsecond=0)
        if d in vus: continue
        vus.append(d); u = lambda s, e, b=B, d=d: f'{b}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.{e}'
        try:
            r = requests.get(u(pas[-1], 'index'), timeout=30)
            if r.status_code != 200: continue
            fin = max(json.loads(l)['_offset'] + json.loads(l)['_length'] for l in r.text.splitlines() if l.strip())
            if requests.get(u(pas[-1], 'grib2'), headers={'Range': f'bytes={fin - 4}-{fin - 1}'}, timeout=30).content == b'7777': yield d
            else: print('IFS : run', f'{d:%Y-%m-%d %H} h', 'en cours de publication, ignoré', flush=True)
        except Exception as x: print('IFS : run', f'{d:%Y-%m-%d %H} h', 'illisible', repr(x)[:80], flush=True)
IFS_FAC = 216   # au-delà : échéances en plus pour couvrir les jours 9 et 10 ; une échéance absente y coupe la série sans faire échouer le run
def fin_j10(d):
    """Dernière échéance utile (h depuis le run IFS d) : le 10e jour affiché en entier, plus l'échéance du lendemain (pluie du dernier créneau).
    Les jours du site partent de l'heure de consultation ; un run sert jusqu'à ~24 h après son heure (run suivant en retard, cache, marge de consultation) :
    on couvre le 10e jour compté depuis d + 24 h. Ne dépend que du run (même run, même série) : 288 h pour 00 h, 276 h pour 12 h. Pas de 6 h, au plus 360 h."""
    from zoneinfo import ZoneInfo
    PZ = ZoneInfo('Europe/Paris'); j = (d + dt.timedelta(hours=24)).astimezone(PZ).date() + dt.timedelta(days=11)
    h = (dt.datetime(j.year, j.month, j.day, tzinfo=PZ) - d).total_seconds() / 3600
    return int(min(360, max(IFS_FAC, math.ceil(h / 6) * 6)))
def semaine(la, lo, zt=None):
    """Jours 3 à 10 : modèle européen IFS du CEPMMT (données ouvertes, CC BY 4.0), un point tous les 25 km. Si un run échoue en cours de route, le précédent (12 h plus tôt).
    zt : altitude vraie des lieux (m, NaN si inconnue ; les points en plus, grille des cartes, sont sans altitude) -> 'tl', température de l'air libre d'IFS à cette altitude."""
    pas = list(range(3, 145, 3)) + list(range(150, IFS_FAC + 1, 6)); n = 0
    for d in run_ifs(MIROIRS_IFS[0], pas):   # run choisi sur l'échéance 216 h (comme avant) : les échéances en plus ne le retardent pas
        try: return semaine_run(la, lo, d, pas + list(range(IFS_FAC + 6, fin_j10(d) + 1, 6)), zt)
        except Exception as x:
            print('IFS : run', f'{d:%Y-%m-%d %H} h', 'abandonné :', repr(x)[:150], flush=True); n += 1
            if n >= 2: raise
    raise RuntimeError('aucun run IFS')
def limite_neige(T, H, Z, pluie):
    """Altitude (m) à partir de laquelle il tombe surtout de la neige (70 %) d'après un profil de niveaux de pression (niveaux x points, du bas vers le haut) :
    T (°C), H (humidité relative, %), Z (géopotentiel, m), pluie (mm/h) au même instant. Le site l'affiche (« neige dès … m ») au-delà d'AROME ; la pluie et
    neige mêlées va jusqu'à 250 m plus bas. z70 = altitude du thermomètre mouillé 0 °C + 90 m − 90 m × ln(1 + 2 × pluie) (la fonte sous une pluie soutenue
    refroidit l'air et fait descendre la neige). Réglée le 16/12 sur la limite d'AROME (lpn.py, z30 et z80 → z70), 1 236 cas case × heure à 18-57 h
    d'IFS (une moitié des heures pour régler, l'autre pour juger) : écart médian 65 m, biais +10 m ; l'ancienne estimation (iso 0 − 175 m) : 92 m,
    biais −75 m ; z30 (z70 − 250 m) : 69 m contre 125 m. Profil tout entier sous 0 °C (humide) : prolongé vers le bas (−0,65 °C / 100 m), borné à 0."""
    H = np.clip(H, 5, 100)
    tw = T * np.arctan(.151977 * np.sqrt(H + 8.313659)) + np.arctan(T + H) - np.arctan(H - 1.676331) + .00391838 * H ** 1.5 * np.arctan(.023101 * H) - 4.686035   # Stull 2011
    w0 = np.where((tw >= 0).any(0), croise(tw, Z, 0.), Z[0] + tw[0] / .0065)
    return np.maximum(0., w0 + 90 - 90 * np.log1p(2 * np.clip(np.nan_to_num(pluie), 0, None)))
def t_libre(T, Z, zt):
    """Température de l'air libre (°C) à l'altitude zt (m), lue dans le profil T (°C) / Z (m) des niveaux de pression (niveaux x points, du bas vers le haut),
    par interpolation linéaire entre les deux niveaux qui l'encadrent : le même profil que l'isotherme 0 °C (croise), donc toujours cohérent avec lui.
    Sous le niveau le plus bas : -0,65 °C / 100 m à partir de lui ; au-dessus du plus haut, ou altitude inconnue : NaN."""
    zt = np.asarray(zt, 'f4'); o = np.full(zt.shape, np.nan, 'f4')
    for k in range(T.shape[0] - 1):
        m = (zt >= Z[k]) & (zt < Z[k + 1]); f = (zt - Z[k]) / np.maximum(Z[k + 1] - Z[k], 1)
        o = np.where(m, T[k] + f * (T[k + 1] - T[k]), o)
    return np.where(zt < Z[0], T[0] + .0065 * (Z[0] - zt), o)
def semaine_run(la, lo, d, pas, zt=None):
    """Niveaux de pression (isotherme 0 °C) : aux échéances multiples de 6 h, et toutes les 3 h de 33 à 78 h (jours affichés toutes les 3 h) ; interpolés entre deux ailleurs ; jamais bloquants."""
    t0 = time.time(); z = d.hour; u = lambda s, e, b=MIROIRS_IFS[0]: f'{b}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/oper/{d:%Y%m%d}{z:02d}0000-{s}h-oper-fc.{e}'
    NR = [0, 0]; STOP = []; FR = [0, 0]   # requêtes faites, champs lus ; STOP : une échéance a échoué, les autres s'arrêtent vite ; FR : échecs et réussites de l'humidité (l7)
    UN = {}   # unité de chaque champ, lue dans le GRIB (nuages : « % » ou « (0 - 1) »)
    def champs(s, E, b, o, suffixe, delai=90):
        for G in plages(E):
            if STOP: raise RuntimeError('arrêt')
            a0, a1 = G[0]['_offset'], G[-1]['_offset'] + G[-1]['_length'] - 1
            q = requests.get(u(s, 'grib2', b), headers={'Range': f'bytes={a0}-{a1}'}, timeout=delai); assert q.status_code == 206, q.status_code; NR[0] += 1
            for e in G:
                g = ec.codes_new_from_message(q.content[e['_offset'] - a0: e['_offset'] - a0 + e['_length']]); v = ec.codes_get_values(g).reshape(721, 1440); NR[1] += 1
                if e['param'] not in UN:
                    try: UN[e['param']] = str(ec.codes_get(g, 'units'))
                    except Exception: UN[e['param']] = ''
                ec.codes_release(g)
                o[e['param'] + suffixe(e)] = map_coordinates(v, [(90 - la) / .25, ((lo + 180) % 360) / .25], order=1, mode='grid-wrap')
    def un(s):
        o = {}
        for essai in range(5 if s <= IFS_FAC else 2):
            if STOP: raise RuntimeError('arrêt')
            b = MIROIRS_IFS[essai % len(MIROIRS_IFS)]
            try:
                r = requests.get(u(s, 'index', b), timeout=60)
                if s > IFS_FAC and r.status_code == 404: return s, None   # échéance en plus pas (encore) publiée
                idx = [json.loads(l) for l in r.text.splitlines()]
                champs(s, [e for e in idx if e['levtype'] == 'sfc' and e['param'] in SFCI and e['param'] not in o], b, o, lambda e: '')
                break
            except Exception as x:
                if STOP: raise
                print('  IFS', s, b[8:20], repr(x)[:90], flush=True); time.sleep(3 * (essai + 1))
        else:
            if s > IFS_FAC: return s, None
            STOP.append(s); raise RuntimeError('IFS ' + str(s))
        # niveaux de pression (température et géopotentiel) : altitude de l'isotherme 0 °C au-delà d'AROME ; un échec ici ne fait perdre que l'iso 0 de l'échéance
        if ISO0_IFS and (s % 6 == 0 or 33 <= s <= 78):
            for essai in range(3):
                try:
                    if essai: b = MIROIRS_IFS[(essai + 1) % len(MIROIRS_IFS)]; idx = [json.loads(l) for l in requests.get(u(s, 'index', b), timeout=60).text.splitlines()]
                    champs(s, [e for e in idx if e['levtype'] == 'pl' and e['param'] in ('t', 'gh') and int(e.get('levelist') or 0) in NIVI and e['param'] + str(int(e['levelist'])) not in o], b, o, lambda e: str(int(e['levelist'])))
                    break
                except Exception as x:
                    if STOP: raise
                    print('  IFS niveaux', s, repr(x)[:90], flush=True); time.sleep(3)
            # humidité pour la limite pluie-neige (voir L7_IFS) : seulement si l'iso 0 de l'échéance est là ; une tentative, délai court, jamais bloquante
            if L7_IFS and L7_S[0] <= s <= L7_S[1] and FR[0] < 3 and time.time() - t0 < L7_BUDGET and all(f'{c}{n}' in o for c in ('t', 'gh') for n in NIVI):
                try: champs(s, [e for e in idx if e['levtype'] == 'pl' and e['param'] == 'r' and int(e.get('levelist') or 0) in NIVR], b, o, lambda e: str(int(e['levelist'])), 30); FR[1] += 1
                except Exception as x:
                    if STOP: raise
                    FR[0] += 1; print('  IFS humidité', s, repr(x)[:90], '(limite pluie-neige : repli du site)' + (' ; plus d\'humidité demandée' if FR[0] >= 3 else ''), flush=True)
        return s, o
    with ThreadPoolExecutor(int(os.environ.get('IFS_FILS') or 6)) as ex: R = list(ex.map(un, pas))
    k = next((j for j, (_, o) in enumerate(R) if o is None), len(R))   # échéances en plus : la série s'arrête à la première qui manque
    if k < len(R): print('IFS : échéance', pas[k], 'h absente, jours coupés à', pas[k - 1], 'h', flush=True); R, pas = R[:k], pas[:k]
    print('IFS : jusqu\'à', pas[-1], 'h (', len(pas), 'échéances )', flush=True)
    print('IFS :', NR[0], 'requêtes pour', NR[1], 'champs', flush=True)
    print('IFS', f'{d:%Y-%m-%d}', z, 'h', sorted(R[0][1]), 'en', round(time.time() - t0), 's', flush=True); F = lambda k, c: [[round(c(float(x)), 1) for x in o[k]] if k in o else None for _, o in R]; col = lambda a: [list(x) for x in zip(*a)] if a[0] is not None else None
    GN = ('10fg', '10fg3', 'max_10fg3', 'i10fg'); w = [[round(float(np.hypot(a, b)) * 3.6) for a, b in zip(o['10u'], o['10v'])] for _, o in R]; gs = [next((o[k] for k in GN if k in o), None) for _, o in R]
    def en_pct(k):
        """Facteur qui met le champ de nuages k en % : d'après l'unité écrite dans le GRIB (« % » ou « (0 - 1) »), sinon d'après la plus forte valeur
        de toute la série (toutes échéances, tous points : au-delà de 1,5, ce sont des %). Chaque champ est jugé à part (tcc, lcc, mcc, hcc)."""
        un_ = UN.get(k, '').replace(' ', '').lower()
        if '%' in un_ or 'percent' in un_: return 1
        if un_ in ('(0-1)', '0-1', 'proportion', 'fraction'): return 100
        return 1 if max(float(np.nanmax(o[k])) for _, o in R if k in o) > 1.5 else 100
    tc = en_pct('tcc')
    # nébulosité : par étage quand IFS les donne, avec la même formule que l'heure par heure (nuages hauts comptés à 45 % : un ciel de cirrus n'est pas « couvert »)
    # (corrigé le 14/12 : IFS donne ses nuages de 0 à 1 ; l'ancienne formule les divisait encore par 100, si bien qu'IFS voyait toujours un ciel clair, 0 à 2 %)
    if all(k in o for _, o in R for k in ('lcc', 'mcc', 'hcc')):
        f3 = {k: en_pct(k) for k in ('lcc', 'mcc', 'hcc')}
        fr = lambda k, v: np.clip(np.asarray(v) * f3[k] / 100, 0, 1)
        for _, o in R: o['c3'] = 100 * (1 - (1 - fr('lcc', o['lcc'])) * (1 - fr('mcc', o['mcc'])) * (1 - .45 * fr('hcc', o['hcc'])))
        # contrôle : la nébulosité par étage doit suivre la couverture totale d'IFS (un peu en dessous : les cirrus comptent moins)
        m3, mt = np.mean([o['c3'] for _, o in R]), np.mean([np.clip(o['tcc'] * tc, 0, 100) for _, o in R])
        print('IFS : nébulosité par étage (unités', ', '.join(f'{k} {UN.get(k) or "?"}' for k in ('tcc', 'lcc', 'mcc', 'hcc')), ') : moyenne', round(float(m3)), '% ; couverture totale', round(float(mt)), '%', flush=True)
        if mt > 10 and m3 < mt / 4: print('IFS : ATTENTION, nébulosité par étage bien plus faible que la couverture totale : unités à vérifier', flush=True)
    cle = 'c3' if 'c3' in R[0][1] else 'tcc'
    et = {n: col([[int(round(float(x))) for x in 100 * fr(k, o[k])] for _, o in R]) for n, k in (('nb', 'lcc'), ('nm', 'mcc'), ('nh', 'hcc'))} if cle == 'c3' else {}   # nuages par étage (%), pour les prochains jours
    # ensoleillement de chaque pas (part du pas au soleil, en %) : rayonnement reçu IFS / ciel clair (formule de Haurwitz), réglage vérifié sur 150 stations
    # (597 jours-stations, 10-13/12/2026, échéances 3 à 24 h) : (kc - 0,5) / 0,4 borné à [0, 1], fois la part du pas où le soleil dépasse 4°
    so = None
    if all('ssrd' in o for _, o in R):
        try:
            R0 = dt.datetime(d.year, d.month, d.day, z, tzinfo=dt.timezone.utc); so = []
            for j, s in enumerate(pas):
                s0 = pas[j - 1] if j else 0; Gm = (R[j][1]['ssrd'] - (R[j - 1][1]['ssrd'] if j else 0)) / ((s - s0) * 3600)
                cz = []
                for m in np.arange(5, (s - s0) * 60, 10):
                    t = R0 + dt.timedelta(hours=s0, minutes=float(m)); jj = t.timetuple().tm_yday; de = np.radians(-23.44 * math.cos(2 * math.pi * (jj + 10) / 365))
                    ha = np.radians((t.hour + t.minute / 60 - 12) * 15 + lo); cz.append(np.sin(np.radians(la)) * math.sin(de) + np.cos(np.radians(la)) * math.cos(de) * np.cos(ha))
                cz = np.array(cz); Gc = np.where(cz > 0, 1098 * cz * np.exp(-.057 / np.maximum(cz, 1e-3)), 0).mean(0); P = (cz > math.sin(math.radians(4))).mean(0)
                so.append(np.where(Gc > 5, 100 * np.clip((Gm / np.maximum(Gc, 1e-6) - .5) / .4, 0, 1) * P, 0))
            so = [[round(float(x)) for x in r] for r in np.array(so).T]; print('IFS : ensoleillement', flush=True)
        except Exception as e: print('IFS : ensoleillement indisponible', repr(e)[:120], flush=True); so = None
    # pression au niveau de la mer (hPa) et isotherme 0 °C (m, même calcul qu'AROME sur les niveaux 1000 à 500 hPa d'IFS)
    pm = col(F('msl', lambda x: x / 100)) if all('msl' in o for _, o in R) else None; z0 = tl = z0v = None
    ok6 = [j for j, (_, o) in enumerate(R) if all(f'{c}{n}' in o for c in ('t', 'gh') for n in NIVI)]
    if len(ok6) >= 2:   # isotherme aux échéances où les 6 niveaux sont là, puis interpolation dans le temps (pas de 3 h jusqu'à 144 h)
        Zk = np.array([croise(np.stack([R[j][1][f't{n}'] - 273.15 for n in NIVI]), np.stack([R[j][1][f'gh{n}'] for n in NIVI]), 0.) for j in ok6], 'f4')
        P = np.array([pas[j] for j in ok6], 'f4'); M = np.empty((len(pas), Zk.shape[1]), 'f4')
        for j, s in enumerate(pas):
            k = int(np.clip(np.searchsorted(P, s), 1, len(P) - 1)); f = float(np.clip((s - P[k - 1]) / (P[k] - P[k - 1]), 0, 1)); M[j] = Zk[k - 1] + f * (Zk[k] - Zk[k - 1])
        z0 = np.rint(M).astype(int).T.tolist(); print('IFS : isotherme 0 °C sur', len(ok6), 'échéances sur', len(pas), '(niveaux', NIVI, ')', flush=True)
        try:   # même iso 0, « virtuel » quand tout le profil est sous 0 °C (voir croise_v) : pour le mélange des modèles (modeles.melange)
            Zv = np.array([croise_v(np.stack([R[j][1][f't{n}'] - 273.15 for n in NIVI]), np.stack([R[j][1][f'gh{n}'] for n in NIVI])) for j in ok6], 'f4'); Mv = np.empty_like(M)
            for j, s in enumerate(pas):
                k = int(np.clip(np.searchsorted(P, s), 1, len(P) - 1)); f = float(np.clip((s - P[k - 1]) / (P[k] - P[k - 1]), 0, 1)); Mv[j] = Zv[k - 1] + f * (Zv[k] - Zv[k - 1])
            z0v = np.rint(Mv).astype(int).T.tolist()
        except Exception as e: print('IFS : iso 0 virtuel indisponible', repr(e)[:120], flush=True); z0v = None
        # température de l'air libre à l'altitude vraie de chaque lieu, dans le même profil (même interpolation dans le temps) : sert aux sommets,
        # bien plus hauts que le relief lissé d'IFS, où la température à 2 m extrapolée depuis ce relief est trop froide quand le sol du modèle est refroidi
        # (neige, pluie qui fond) ; voir communes()
        if zt is not None and len(zt) == len(la) and np.isfinite(zt).any():
            try:
                Tk = np.array([t_libre(np.stack([R[j][1][f't{n}'] - 273.15 for n in NIVI]), np.stack([R[j][1][f'gh{n}'] for n in NIVI]), zt) for j in ok6], 'f4'); TL = np.empty((len(pas), Tk.shape[1]), 'f4')
                for j, s in enumerate(pas):
                    k = int(np.clip(np.searchsorted(P, s), 1, len(P) - 1)); f = float(np.clip((s - P[k - 1]) / (P[k] - P[k - 1]), 0, 1)); TL[j] = Tk[k - 1] + f * (Tk[k] - Tk[k - 1])
                tl = [[None if not np.isfinite(x) else round(float(x), 1) for x in r] for r in TL.T]; print('IFS : air libre à l\'altitude des lieux pour', int(np.isfinite(zt).sum()), 'points', flush=True)
            except Exception as e: print('IFS : air libre indisponible', repr(e)[:150], flush=True); tl = None
    elif ISO0_IFS: print('IFS : niveaux de pression incomplets', len(ok6), 'échéances', flush=True)
    # altitude où il tombe surtout de la neige (70 %), au-delà d'AROME : voir limite_neige ; interpolée dans le temps comme l'iso 0
    l7 = None
    okr = [j for j in ok6 if all(f'r{n}' in R[j][1] for n in NIVR) and '2t' in R[j][1] and '2d' in R[j][1]]
    es_ = lambda t: np.exp(17.625 * t / (243.04 + t)); N5 = (1000, 925, 850, 700, 600)
    H5 = lambda o: np.stack([np.clip(100 * es_(o['2d'] - 273.15) / es_(o['2t'] - 273.15), 1, 100), o['r925'], o['r850'], o['r700'], o['r700']])   # 1000 hPa : humidité à 2 m ; 600 : celle de 700
    print('IFS : humidité pour la limite pluie-neige :', FR[1], 'échéances,', FR[0], 'échecs', flush=True)
    if len(okr) >= 2 and all('tp' in o for _, o in R):
        try:
            t_ = time.time(); Lk = np.array([limite_neige(np.stack([R[j][1][f't{n}'] - 273.15 for n in N5]), H5(R[j][1]), np.stack([R[j][1][f'gh{n}'] for n in N5]),
                                                      (R[j][1]['tp'] - (R[j - 1][1]['tp'] if j else 0)) * 1000 / (pas[j] - (pas[j - 1] if j else 0))) for j in okr], 'f4')
            P7 = np.array([pas[j] for j in okr], 'f4'); M7 = np.empty((len(pas), Lk.shape[1]), 'f4')
            for j, s in enumerate(pas):
                if s < P7[0] or s > P7[-1]: M7[j] = np.nan; continue   # hors des échéances d'humidité : vide (le site garde son estimation)
                k = int(np.clip(np.searchsorted(P7, s), 1, len(P7) - 1)); f = float(np.clip((s - P7[k - 1]) / (P7[k] - P7[k - 1]), 0, 1)); M7[j] = Lk[k - 1] + f * (Lk[k] - Lk[k - 1])
            l7 = [[None if not np.isfinite(x) else int(round(float(x))) for x in r] for r in M7.T]; print('IFS : limite pluie-neige (neige à 70 %) sur', len(okr), 'échéances en', round(time.time() - t_, 1), 's', flush=True)
        except Exception as e: print('IFS : limite pluie-neige indisponible', repr(e)[:150], flush=True); l7 = None
    # direction du vent (d'où il vient, degrés) et humidité relative (%, d'après le point de rosée à 2 m) : pour les tableaux des jours suivants
    a = col([[int(round(float(x))) % 360 for x in np.degrees(np.arctan2(-o['10u'], -o['10v'])) % 360] for _, o in R])
    hr = None
    if all('2d' in o for _, o in R):
        es = lambda t: np.exp(17.625 * t / (243.04 + t)); hr = col([[int(round(float(x))) for x in np.clip(100 * es(o['2d'] - 273.15) / es(o['2t'] - 273.15), 1, 100)] for _, o in R]); print('IFS : humidité', flush=True)
    else: print('IFS : pas de point de rosée, humidité indisponible au-delà d\'AROME', flush=True)
    return dict(run=f'{d:%Y-%m-%d}T{z:02d}:00:00Z', pas=pas, source='CEPMMT (ECMWF), modèle IFS, CC BY 4.0', **({'pm': pm} if pm else {}), **({'z0': z0} if z0 else {}), **({'l7': l7} if l7 else {}), **({'tl': tl} if tl else {}), **({'z0v': z0v} if z0v else {}), **({'sf': col(F('sf', lambda x: x * 1000))} if all('sf' in o for _, o in R) else {}), a=a, **({'h': hr} if hr else {}), t=col(F('2t', lambda x: x - 273.15)), tp=col(F('tp', lambda x: x * 1000)), w=col(w), g=col([[round(float(x) * 3.6) for x in (l if l is not None else np.zeros(len(la)))] for l in gs]), c=col(F(cle, lambda x: x * (1 if cle == 'c3' else tc))), **et, **({'so': so} if so else {}))
# prévisions de toutes les communes : une image sans perte par département, une ligne par commune, un octet par valeur
CC, JC, TC = ['r', 'n', 't', 'h', 'w', 'g', 'a', 'cl', 'cm', 'ch', 'pq', 'or', 'gl', 'so'], ['t', 'tp', 'w', 'g', 'c', 'u', 'pq', 'so'], ['t', 'o', 'p', 'q', 's']   # TC : tendances (contrôle GEFS, GFS, pluies sur 6 h, dispersion)
# colonnes ajoutées après les tendances (pression mer, isotherme 0 °C) : un site plus ancien lit cles, jcles, tcles dans l'ordre et ignore la suite
CC2, JC2 = ['pm', 'z0', 'p3'], ['pm', 'z0', 'a', 'h', 'fi', 'rp', 'l7', 'lb', 'lh', 'pn', 'nb', 'nm', 'nh']   # jours : aussi la direction du vent, l'humidité (absentes des colonnes jcles), la fiabilité du jour (%, ens.py)
# et la pluie de chaque pas (rp). Pourquoi rp : « tp » (jcles) est le cumul depuis le début du run, sur un octet à l'échelle logarithmique ; vers 30 à 45 mm de cumul,
# un octet vaut ~1 mm, si bien que la pluie d'un pas de 3 h (différence de deux cumuls) ne pouvait valoir que 0 ou ~1 mm (Saint-Pierre-de-Chartreuse, lundi 21/12 :
# créneaux à 0 ou 1 mm, risques de 100 % sur des créneaux « secs »). rp code la pluie du pas elle-même (de l'échéance i à i + 1, comme le site la calcule) sur la
# même échelle : ~0,01 mm près sous 0,5 mm, 3 % près au-delà. « tp » reste dans jcles pour les pages déjà ouvertes (un site plus ancien ignore rp) ; le site
# récent refait le cumul à partir de rp quand jcles2 le contient (et lit tp comme avant sur une prévision plus ancienne).
# l7 : altitude où il tombe surtout de la neige (70 %), pas par pas, d'après le profil IFS (limite_neige), décalée comme l'iso 0 mélangé (modeles.melange) ;
# le site s'en sert au-delà d'AROME (sinon iso 0 − 175 m comme avant).
# pn (depuis le 18/12, jours « au lieu », modeles.lieu_jours / parts_lieu) : part de neige au lieu (%, par 0,4) de l'eau du pas qui commence à l'échéance
# (eau de neige / eau des modèles, poids de la pluie) ; le site en tire pluie (< 30 %), mêlée (30-70 %) ou neige (>= 70 %). Ajoutée en dernier : un site plus
# ancien l'ignore (il lit les colonnes par leur nom et saute celles qu'il ne connaît pas).
# nb, nm, nh (depuis le 23/12, demande d'une visiteuse) : nuages bas, moyens, hauts des jours (%, arrondis à 10 pour des fichiers plus légers), même avis des modèles
# que la couverture c (modeles.melange) ; pour « Plus de données » des prochains jours, comme l'heure par heure.
def octet2(k, x):
    """Colonnes cles2 / jcles2 : 255 = inconnu ; pression 950 à 1077 hPa par demi-hPa ; isotherme 0 °C 0 à 5 080 m par 20 m ; direction 0 à 359° (254 pas) ; humidité et fiabilité % (par 0,4) ;
    p3 (heures, depuis le 18/12) : part des modèles qui font tomber au moins 0,2 mm sur [t − 1 h, t + 2 h] (%, par 0,4 ; modeles.melange), moyennée par le site avec PE-AROME."""
    x = np.asarray(x, 'f4'); y = {'pm': lambda v: (v - 950) * 2, 'z0': lambda v: v / 20, 'p3': lambda v: v * 2.5, 'a': lambda v: (v % 360) / 360 * 254, 'h': lambda v: v * 2.5, 'fi': lambda v: v * 2.5,
         'rp': lambda v: np.log1p(np.clip(v, 0, None) * 10) / np.log(2001) * 255, 'l7': lambda v: v / 20, 'lb': lambda v: v / 20, 'lh': lambda v: v / 20, 'pn': lambda v: np.clip(v, 0, 100) * 2.5, **{n: (lambda v: np.round(np.clip(v, 0, 100) / 10) * 25) for n in ('nb', 'nm', 'nh')}}[k](x)   # rp : pluie du pas (mm), 0 à ~196 mm (254)
    return np.where(np.isfinite(y), np.clip(np.round(np.nan_to_num(y)), 0, 254), 255).astype('uint8')
def pluie_pas(jours, a, b):
    """Pluie de chaque pas des jours (mm) pour les points a:b : de l'échéance i à l'échéance i + 1 (cumul tp), comme le site la lit (TP[i + 1] - TP[i]) ;
    dernier pas : 0 (rien après lui). Cumul inconnu : NaN (octet 255, le site garde alors tp)."""
    tp = np.array(jours['tp'][a:b], 'f4') if jours.get('tp') is not None else np.full((b - a, len(jours['pas'])), np.nan, 'f4')
    r = np.full_like(tp, np.nan); r[:, :-1] = np.maximum(tp[:, 1:] - tp[:, :-1], 0); r[:, -1] = np.where(np.isfinite(tp[:, -1]), 0, np.nan); return r
PRIVES = ('tl', 'z0v', 'z0mv', 'z0i', 'sf', 'dtv')   # dtv : correction de température des jours au village en air saturé (modeles.lieu_jours), appliquée par communes()   # sf : neige d'IFS (cumul, mm d'eau ; neige d'IFS de la fenêtre Scénarios, retirée par modeles.melange)   # champs internes des jours : air libre d'IFS aux lieux, iso 0 virtuels (IFS, mélange), iso 0 d'IFS seul
def signature(W, run, NH, jours, tend):
    """Dernière ligne de chaque fichier c/ et s/ (une ligne de plus que de lieux) : runs et disposition des colonnes, pour que le site vérifie qu'il lit
    le fichier avec le previsions.json du MÊME calcul. Sans elle, juste après une publication (caches de GitHub Pages et du navigateur), un fichier d'un
    calcul lu avec l'en-tête d'un autre décale toutes les colonnes : températures d'une autre heure, iso 0 « sol » et pression 997 hPa lus dans les tendances
    (La Scia, 14/12 vers 20 h). Octets : « EMB1 », run AROME (aa mm jj hh), heures, jours ? , run IFS, pas des jours, tendances ?, run des tendances, pas des
    tendances, nombre de colonnes cles, jcles, tcles, cles2, jcles2 ; 255 = absent. Un site plus ancien lit les lieux par leur rang et ignore cette ligne."""
    t = lambda s: [int(s[2:4]), int(s[5:7]), int(s[8:10]), int(s[11:13])] if s else [255] * 4
    v = [69, 77, 66, 49, *t(run), NH, 1 if jours else 0, *t(jours['run'] if jours else None), len(jours['pas']) if jours else 255, 1 if tend else 0, *t(tend['run'] if tend else None),
         len(tend['pas']) if tend else 255, len(CC), len(JC) if jours else 0, len(TC) if tend else 0, len(CC2), len(JC2) if jours else 0]
    o = np.zeros(W, 'uint8'); o[:len(v)] = np.clip(v, 0, 255); return o
def sans_signature(X):
    """Image d'un fichier c/ ou s/ sans sa ligne de signature (si elle y est)."""
    return X[:-1] if X.shape[0] > 1 and bytes(X[-1, :4].astype('uint8')) == b'EMB1' else X
def octet(k, x, jour=False):
    x = np.nan_to_num(np.asarray(x, 'f4'))
    if k == 't' or k == 'tt': y = (x + 40) * 3
    elif k in ('u', 'ts'): y = x * 20
    elif k == 'tq': y = np.log1p(np.clip(x, 0, None) * 10) / np.log(2001) * 255
    elif k in ('r', 'n', 'gl'): y = np.log1p(np.clip(x, 0, None) * 10) / np.log(501) * 255
    elif k == 'tp': y = np.log1p(np.clip(x, 0, None) * 10) / np.log(2001) * 255
    elif k == 'h': y = x * 2.5
    elif k == 'so': y = np.where(x < 0, 255, np.clip(x, 0, 100) * 2.5)   # ensoleillement en % ; 255 = inconnu
    elif k == 'a': y = (x % 360) / 360 * 255
    elif k in ('cl', 'cm', 'ch', 'c', 'pq', 'or'): y = x * 2.55
    else: y = x
    return np.clip(np.round(y), 0, 255).astype('uint8')
def four_villes(nV):
    """Fourchettes par jour des villes (voir modeles.fourchettes) : {jours, v: villes x jours x [max bas, max haut, min bas, min haut (écarts °C), pluie, pluie basse, pluie haute (mm), modèles]}."""
    try:
        import modeles as MO
        if MO.FOUR is None: return None
        r = lambda x: None if not np.isfinite(x) else round(float(x), 1)
        o = dict(jours=MO.FOUR['jours'], v=[[[r(x) for x in d] for d in MO.FOUR['v'][i]] for i in range(nV)])
        # ce que dit chaque modèle (feuille « scénarios ») : villes x jours x [max, min (°C), pluie (mm)], null là où le modèle ne va pas
        MM = MO.FOUR.get('m') or {}; ri = lambda x: None if not np.isfinite(x) else int(round(float(x)))
        o['m'] = {k: [[None if not np.isfinite(d[0]) else [ri(d[0]), ri(d[1]), r(d[2])] for d in MM[k][i]] for i in range(nV)] for k in MM}
        # part de la médiane GEFS dans notre prévision (réglage du 16/12, modeles.glisse_jours), par jour de four.jours : w (0-1) et, par ville,
        # [maxi, mini (°C, altitude AROME comme les modèles de m), pluie (mm)] de la médiane ; null quand elle n'entre pas. Pour que la feuille
        # « scénarios » puisse la citer parmi « les modèles de notre prévision » (le site ne la lit pas encore)
        G = MO.GLIS
        if G:
            gi = {D: k for k, D in enumerate(G['dates'])}; kk = [gi.get(D) for D in MO.FOUR['jours']]
            o['ens'] = dict(source='médiane des 31 scénarios GEFS (NOAA)', w=[round(float(G['w'][k]), 2) if k is not None else 0 for k in kk],
                            v=[[None if k is None or G['w'][k] <= 0 or not np.isfinite(G['tx'][k][i]) else [ri(G['tx'][k][i]), ri(G['tn'][k][i]), r(G['rr'][k][i])] for k in kk] for i in range(nV)])
        return o
    except Exception as e: print('fourchettes des villes indisponibles :', repr(e)[:150], flush=True); return None
RELIEF = None
TJ = (None, None)   # Min. et Max. du jour : (date, extrêmes des heures d'aujourd'hui antérieures à cette prévision), voir jour_passe.py
ACCORD_ALT = 500.   # m : altitude à partir de laquelle la règle ci-dessous s'applique (étudiée aux stations de 500 à 2 900 m)
ACCORD_ISO = ((-300., -100., 0., 100., 200., 300., 400., 500., 700., 1000.), (-1.7, -.5, 0., .45, .9, 1.55, 2.15, 2.65, 3.8, 5.35))   # (iso 0 − lieu en m, °C mesurés)
def accord_iso(T, Z0, TP, pas, alt):
    """Jours, quand il pleut ou neige en montagne : température rapprochée de moitié de celle qu'on mesure d'habitude sous cet iso 0 (Raph, 30/12 : Col de
    Porte, samedi 2 janvier, 0° à 10 h sous un iso 0 à 1 700 m). La température vient de l'air à 2 m de modèles au relief lissé, l'iso 0 de l'air libre :
    les deux peuvent se contredire. Étude du 30/12 (47 dates de l'hiver 2026 et de l'automne, 161 stations de montagne, +18 à +96 h, IFS, GFS et ICON-EU) :
    en moyenne ils sont d'accord ; quand la température est au moins 0,8° trop froide (ou trop douce) pour l'iso 0, la mesure tombe à mi-chemin. Écart
    moyen à la mesure : 1 200-1 600 m, 0,62 -> 0,56° (cols, stations) et 0,76 -> 0,64° (villages) ; 1 600 m et plus, 0,70 -> 0,58° et 0,99 -> 0,82°.
    Jours 5 à 10 (133 scénarios contre l'iso 0 d'IFS et GFS, mêmes dates) : 1,60 -> 1,49°, 1,73 -> 1,50°, puis 1,94 -> 1,93°.
    T (°C), Z0 (iso 0, m), TP (cumul, mm) : points x pas ; pas (h) ; alt (m, points). Part de 50 % quand il tombe au moins 0,2 mm/h sur le pas qui finit
    ou qui commence, iso 0 de 100 m sous le lieu à 500 m au-dessus ; nulle à 200 m dessous et à 800 m dessus. Renvoie T corrigée. ACCORD_ISO0=0 : coupé."""
    T, Z0, TP, alt = np.asarray(T, 'f4'), np.asarray(Z0, 'f4'), np.asarray(TP, 'f4'), np.asarray(alt, 'f4').reshape(-1, 1)
    r = np.zeros_like(T); q = np.maximum(np.nan_to_num(np.diff(TP, axis=1)), 0) / np.maximum(np.diff(np.asarray(pas, 'f4')), 1)[None]
    r[:, 1:] = q; r[:, :-1] = np.maximum(r[:, :-1], q); d = Z0 - alt
    with np.errstate(invalid='ignore'):
        p = .5 * np.clip(r / .2, 0, 1) * np.clip((d + 200) / 100, 0, 1) * np.clip((800 - d) / 300, 0, 1); p = np.where(np.isfinite(d) & (alt >= ACCORD_ALT), p, 0.)
        return (T + p * (np.interp(np.nan_to_num(d), *ACCORD_ISO) - T)).astype('f4')
def communes(S, jours, CO, nV, NH, SO=(), run=None, tend=None):
    t0 = time.time(); nC = len(CO)
    for dos, a, b, L in [('c', nV, nV + nC, CO), ('s', nV + nC, nV + nC + len(SO), SO)]:
        if not len(L): continue
        os.makedirs(f'{OUT}/{dos}', exist_ok=True); H = {k: (np.array(S[k])[:, a:b].T.astype('f4') if S.get(k) else np.full((b - a, len(S['t'])), -1 if k == 'so' else 0, 'f4')) for k in CC}
        J = {k: (np.array(jours[k][a:b], 'f4') if jours.get(k) is not None else np.full((b - a, len(jours['pas'])), -1 if k == 'so' else 0, 'f4')) for k in JC} if jours else None
        TT = {k: np.array(tend[k][a:b], 'f4') for k in TC} if tend else None
        H2 = {k: (np.array(S[k])[:, a:b].T.astype('f4') if S.get(k) else np.full((b - a, len(S['t'])), np.nan, 'f4')) for k in CC2}
        J2 = {k: (np.array(jours[k][a:b], 'f4') if jours.get(k) is not None else np.full((b - a, len(jours['pas'])), np.nan, 'f4')) for k in JC2 if k != 'rp'} if jours else None
        if J2 is not None: J2['rp'] = pluie_pas(jours, a, b)
        GH, GJ = gradients(S, a, b, H['t'].shape[1], run, jours)   # gradient vertical local d'AROME (°C/m, positif vers le bas), heure par heure ; -0,65 °C/100 m en secours
        if dos == 'c' and len(L[0]) > 6:   # communes : prévision ramenée à l'altitude du village (le relief du modèle peut être bien plus haut ou plus bas)
            try:
                import modeles; za = np.asarray(modeles.ZA, 'f4')[a:b, None]; zv = np.array([x[6] if len(x) > 6 and x[6] is not None else np.nan for x in L], 'f4')[:, None]
                dz = np.nan_to_num(np.clip(za - zv, -800, 800)); cor = GH * dz
                try:   # 20/12 : couche de fonte (modeles.rechauffement_neige) : il précipite (0,5 mm/h) et le village est sous le relief d'AROME : le réchauffement
                    # ne dépasse pas celui mesuré aux stations (si le gradient local d'AROME voit déjà la couche isotherme, rien ne change)
                    Rn, fn = modeles.rechauffement_neige(dz, H['t']); fo = (np.asarray(H['r'], 'f4') >= .5) & (dz > 0)
                    cor2 = np.where(fo, cor - fn * np.maximum(cor - Rn, 0), cor); nfo = int((np.abs(cor2 - cor) >= .05).sum())
                    if nfo: print('communes : couche de fonte sur', nfo, 'heures x communes (écart moyen', round(float(np.abs(cor2 - cor)[np.abs(cor2 - cor) >= .05].mean()), 2), '°C)', flush=True)
                    cor = cor2
                except Exception as e: print('communes : couche de fonte non appliquée :', repr(e)[:150], flush=True)
                H['t'] = H['t'] + cor
                sm = np.where(H['r'] > .05, np.clip(H['n'] / np.maximum(H['r'], 1e-3), 0, 1), 0.); fT = np.clip((2.5 - H['t']) / 3., 0, 1)
                pv = (sm < .3) & (H['t'] - cor <= 0) & (H['r'] > .05)   # pluie d'AROME par air gelé au sol (pluie verglaçante) : la garder telle quelle
                H['n'] = H['r'] * np.where(dz < -30, np.where(pv, sm, np.maximum(sm, fT)), np.where(dz > 30, np.minimum(sm, fT), sm))   # village plus haut : plus de neige ; plus bas : moins
                if J: J['t'] = J['t'] + GJ * dz
                if J and jours.get('dtv') is not None and len(jours['dtv']) >= b:   # jours « au lieu » (18/12) : en air saturé, température de chaque modèle au village (profil
                    DV = np.nan_to_num(np.array([[np.nan if x is None else x for x in r] for r in jours['dtv'][a:b]], 'f4'))   # d'IFS, 0,5 °C / 100 m), au lieu du chemin −0,65 °C / 100 m
                    if DV.shape == J['t'].shape: J['t'] = J['t'] + DV; print('communes : température des jours au village en air saturé sur', int((np.abs(DV) >= .05).sum()), 'pas x communes (écart moyen', round(float(np.abs(DV[np.abs(DV) >= .05]).mean()), 2) if (np.abs(DV) >= .05).any() else 0, '°C)', flush=True)
                if TT is not None: TT['t'] = TT['t'] + .0065 * dz; TT['o'] = np.where(TT['o'] > -39.9, TT['o'] + .0065 * dz, -40.)   # tendances (au-delà de 9 jours) : gradient standard
                print('communes ramenées à l\'altitude du village : écart moyen', round(float(np.mean(np.abs(dz))), 0), 'm, max', round(float(np.max(np.abs(dz))), 0), 'm ; correction moyenne',
                      round(float(np.mean(np.abs(GH * dz))), 2), '°C (gradient fixe :', round(float(np.mean(np.abs(.0065 * dz))), 2), '°C)', flush=True)
            except Exception as e: print('altitude des villages non prise en compte :', repr(e)[:120], flush=True)
        if dos == 's':   # sommets : le modèle voit un relief lissé ; on ramène la température à l'altitude vraie (-0,65° / 100 m) et on refait pluie ou neige
            ze, zm, zi = (np.array([p[i] or p[2] for p in L], 'f4')[:, None] for i in (2, 6, 7))
            try:   # relief réel du modèle AROME (champ « h » du paquet SP2 à 0,025°), à défaut le relief lissé calculé à part
                if os.environ.get('REJOUER'): raise RuntimeError('rejeu local : relief lissé')
                oro = RELIEF if RELIEF is not None else oro_arome(run)   # RELIEF : déjà lu par la partie AROME (collecte en parallèle)
                za = en(oro, np.array([p[3] for p in L]), np.array([p[4] for p in L]))[:, None]
                print('relief AROME : max', round(float(np.nanmax(oro))), 'm ; Croix de Chamrousse', [round(float(za[i, 0])) for i, p in enumerate(L) if p[0] == 'Croix de Chamrousse'], 'contre', [p[6] for p in L if p[0] == 'Croix de Chamrousse'], flush=True)
                if np.nanmax(oro) > 2500: zm = za
            except Exception as e: print('relief AROME indisponible :', repr(e)[:120], flush=True)
            H['t'] = H['t'] + GH * (zm - ze)
            # pluie ou neige : on part du partage fait par le modèle lui-même (pluie, neige, grésil, qui tient compte de l'iso 0),
            # corrigé seulement pour l'écart d'altitude : plus haut que le relief du modèle, jamais moins de neige ; plus bas, jamais plus
            sm = np.where(H['r'] > .05, np.clip(H['n'] / np.maximum(H['r'], 1e-3), 0, 1), 0.); fT = np.clip((2.5 - H['t']) / 3., 0, 1)
            H['n'] = H['r'] * np.where(ze >= zm, np.maximum(sm, fT), np.minimum(sm, fT))
            if J:
                J['t'] = J['t'] + GJ * ((zm if jours.get('u') is not None else zi) - ze)   # jours mélangés : déjà à l'altitude AROME
                # Jours 3 à 10 : la température ci-dessus vient de la température à 2 m de modèles au relief lissé (IFS : souvent 500 à 1 000 m sous le sommet),
                # remontée avec un gradient. Quand le sol du modèle est refroidi (neige, pluie qui fond, air froid en fond de vallée), elle devient bien trop froide
                # pour un sommet et contredit l'iso 0 affiché (même modèle, mais pris dans l'air libre) : ex. La Scia 1 791 m, -2 °C annoncés sous un iso 0 à 2 050 m
                # alors qu'IFS y voit +1 °C. Un sommet, un col ou une station de ski sont dans l'air libre : on passe progressivement à la température de l'air libre
                # d'IFS à l'altitude du lieu (même profil que l'iso 0), d'autant plus que le lieu domine le relief d'IFS (rien sous 150 m, tout au-delà de 600 m) ;
                # un peu moins pour un col et une station, plus souvent dans un creux où l'air froid stagne. Heures AROME (relief fin) : inchangées.
                tl = jours.get('tl')
                if tl is not None and len(tl) >= b:
                    try:
                        TLs = np.array([[np.nan if x is None else x for x in r] for r in tl[a:b]], 'f4')
                        # (pas de décalage selon l'iso 0 mélangé : dans les couches presque isothermes vers 0 °C, les modèles s'écartent de plusieurs centaines
                        # de mètres sur le 0 °C sans que la température bouge ; essai du 14/12 : décaler l'air libre faisait passer les cas « – » des sommets de 148 à 1 413)
                        fty = np.array([{'col': .8, 'station': .6}.get(p[1], 1.) for p in L], 'f4')[:, None]
                        wl = np.clip((ze - np.array([p[7] if len(p) > 7 and p[7] is not None else np.nan for p in L], 'f4')[:, None] - 150) / 450, 0, 1) * fty
                        wl = np.where(np.isfinite(wl) & np.isfinite(TLs), wl, 0); avant = J['t'].copy(); J['t'] = (1 - wl) * J['t'] + wl * np.nan_to_num(TLs)
                        print('sommets, jours : air libre d\'IFS pour', int((wl.max(1) > 0).sum()), 'lieux sur', len(L), '; écart moyen', round(float(np.mean((J['t'] - avant)[wl > 0])) if (wl > 0).any() else 0., 2), '°C',
                              '; La Scia', [round(float(x), 1) for x in (J['t'] - avant)[[i for i, p in enumerate(L) if p[0] == 'La Scia'][:1]].ravel()[::6]] if any(p[0] == 'La Scia' for p in L) else '', flush=True)
                    except Exception as e: print('sommets : air libre non pris en compte :', repr(e)[:150], flush=True)
        if J and J2 and os.environ.get('ACCORD_ISO0', '1') != '0':   # température et iso 0 d'accord en montagne quand il pleut ou neige (voir accord_iso)
            try:
                alt_ = np.array([(x[6] if len(x) > 6 and x[6] is not None else np.nan) if dos == 'c' else x[2] or np.nan for x in L], 'f4'); av_ = J['t']; J['t'] = accord_iso(av_, J2['z0'], J['tp'], jours['pas'], alt_)
                D_ = J['t'] - av_; m_ = np.abs(D_) >= .05; i_ = [i for i, x in enumerate(L) if x[0] in ('Col de Porte', 'La Scia', 'Saint-Pierre-de-Chartreuse', 'Val Thorens')]
                print(f'température et iso 0 accordés ({dos}) : {int(m_.sum())} pas x lieux sur {m_.size}, écart moyen {np.abs(D_[m_]).mean() if m_.any() else 0:.2f} °C, max {np.abs(D_).max():.1f}, moyenne {D_[m_].mean() if m_.any() else 0:+.2f}', flush=True)
                for i in i_: print('  ', L[i][0], int(alt_[i]), 'm :', ' '.join(f'+{s_}h {a_:.1f}>{b_:.1f}({int(z_)})' for s_, a_, b_, z_ in zip(jours['pas'], av_[i], J['t'][i], np.nan_to_num(J2['z0'][i])) if abs(a_ - b_) >= .05), flush=True)
            except Exception as e: print('température et iso 0 non accordés :', repr(e)[:150], flush=True)
        if J and J2 and jours.get('z0i') and run:   # cohérence température / iso 0 des jours affichés (après AROME), iso 0 mélangé contre IFS seul : dans le journal
            try:
                RA = dt.datetime.fromisoformat(run.replace('Z', '+00:00')) + dt.timedelta(hours=NH); RJ = dt.datetime.fromisoformat(jours['run'].replace('Z', '+00:00'))
                vis = np.array([RJ + dt.timedelta(hours=x) > RA for x in jours['pas']]); al = (np.array([x[6] if len(x) > 6 and x[6] is not None else np.nan for x in L], 'f4') if dos == 'c' else ze[:, 0])[:, None]
                t = np.round(J['t'])[:, vis]; ok = np.isfinite(al)
                for nom_, Z_ in (('IFS seul', np.array(jours['z0i'][a:b], 'f4')), ('mélange', np.array(J2['z0'], 'f4'))):
                    Z_ = Z_[:, vis]; c1 = ((t >= 1) & ((Z_ < 50) | (ok & (Z_ < al - 200)))).sum(); c2 = (ok & (t <= -1) & (Z_ > al + 500)).sum()
                    print(f'cohérence iso 0 / température ({dos}, jours après AROME, {nom_}) : {int(c1)} cas « >= 1 °C, iso 0 au sol ou sous le lieu », {int(c2)} cas « <= -1 °C, iso 0 > lieu + 500 m »', flush=True)
                print(f'  écart moyen iso 0 mélangé - IFS seul ({dos}) :', round(float(np.nanmean(np.abs(np.array(J2["z0"], "f4") - np.array(jours["z0i"][a:b], "f4"))[:, vis])), 0), 'm', flush=True)
            except Exception as e: print('cohérence iso 0 non mesurée :', repr(e)[:120], flush=True)
        if TT is not None and dos == 's': TT['t'] = TT['t'] + .0065 * (zm - ze); TT['o'] = np.where(TT['o'] > -39.9, TT['o'] + .0065 * (zm - ze), -40.)
        if os.environ.get('PLUIE_METHODE', '').strip().lower() not in ('ancienne', 'old', '0'):   # garde-fous à l'altitude du lieu (modeles.part_neige) : pas de pluie à -5 °C, pas de neige à +8 °C
            H['n'] = np.where(H['t'] <= -5, H['r'], np.where(H['t'] >= 8, 0., H['n']))
        X = np.hstack([octet(k, H[k]) for k in CC] + ([octet(k, J[k]) for k in JC] if J else []) + ([octet({'t': 'tt', 'o': 'tt', 'p': 'tq', 'q': 'tq', 's': 'ts'}[k], TT[k]) for k in TC] if TT else []) + [octet2(k, H2[k]) for k in CC2] + ([octet2(k, J2[k]) for k in JC2] if J2 else []) + ([jour_passe.octets(TJ[1], a, b)] if TJ[0] else []));   # dernières colonnes : extrêmes du jour déjà passés (jour_passe.py), hors signature : un site plus ancien les ignore
        dep = np.array([c[2] if dos == 'c' else c[5] for c in L]); n = 0
        sig = signature(X.shape[1], run, NH, jours, tend if TT is not None else None)   # dernière ligne : de quel calcul vient le fichier
        # 22/12 : sans perte comme avant (mêmes pixels), effort 50 au lieu de 100 (environ 2,7 fois plus rapide, fichiers 2 % plus gros) et un fil par cœur
        # (l'encodeur WebP relâche le verrou de Python) : 89 s pour les communes à 22 h 12 UTC, le mélange approchait sa limite de temps
        def _ecrit(d): Image.fromarray(np.vstack([X[dep == d], sig[None]])).save(f'{OUT}/{dos}/{d}.webp', lossless=True, quality=50, method=4)
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(max(1, min(4, os.cpu_count() or 1))) as _ex: n += len(list(_ex.map(_ecrit, sorted(set(dep)))))
        print(dos, ':', len(L), 'points en', n, 'départements,', round(sum(os.path.getsize(f'{OUT}/{dos}/{f}') for f in os.listdir(f'{OUT}/{dos}')) / 1e6, 1), 'Mo', flush=True)
    print('communes et sommets en', round(time.time() - t0), 's', flush=True)
def gradients(S, a, b, nh, run=None, jours=None):
    """Gradients verticaux (°C/m, comptés positivement quand la température baisse en montant, comme l'ancien 0,0065) pour les points a:b :
    GH (points x heures AROME) et GJ (points x échéances des jours). Heures : gradient local d'AROME (S['gam'], voir gradient.py).
    Jours : à l'intérieur des heures AROME, le gradient de l'heure ; au-delà, le gradient moyen d'AROME à la même heure de la journée,
    qui revient progressivement (sur ~2 jours) au gradient standard. Sans gradient AROME : 0,0065 partout (secours)."""
    G = S.get('gam') or []
    if len(G) < nh or run is None: GH = np.full((b - a, nh), .0065, 'f4')
    else: GH = -np.array([np.asarray(g, 'f4')[a:b] for g in G[:nh]]).T
    if not jours: return GH, None
    pas = jours['pas']; GJ = np.full((b - a, len(pas)), .0065, 'f4')
    if len(G) < nh or run is None: return GH, GJ
    R0 = dt.datetime.fromisoformat(run.replace('Z', '+00:00')); RI = dt.datetime.fromisoformat(jours['run'].replace('Z', '+00:00')); TS = [R0 + dt.timedelta(hours=i + 1) for i in range(nh)]
    for j, s in enumerate(pas):
        T = RI + dt.timedelta(hours=s); h = int(round((T - R0).total_seconds() / 3600)) - 1
        if 0 <= h < nh: GJ[:, j] = GH[:, h]; continue
        if h < 0: continue
        k = [i for i in range(max(0, nh - 24), nh) if TS[i].hour == T.hour] or [i for i in range(max(0, nh - 24), nh) if abs(TS[i].hour - T.hour) % 24 <= 1]
        if not k: continue
        f = np.exp(-(T - TS[-1]).total_seconds() / 3600 / 48); GJ[:, j] = .0065 + f * (GH[:, k].mean(1) - .0065)
    return GH, GJ
def villes_altitude(S, jours, V, nV, run):
    """Grandes villes (villes.json) : prévision ramenée à l'altitude de la commune, comme les communes (elle restait à l'altitude du relief d'AROME)."""
    try:
        import modeles as MO
        if MO.ZA is None or not S.get('gam'): return
        zv = altitude_villes(V); dz = np.nan_to_num(np.clip(np.asarray(MO.ZA[:nV], 'f4') - zv, -800, 800)); GH, GJ = gradients(S, 0, nV, len(S['t']), run, jours)
        for i in range(len(S['t'])): S['t'][i] = np.array(S['t'][i], 'f4'); S['t'][i][:nV] += GH[:, i] * dz
        if os.environ.get('PLUIE_METHODE', '').strip().lower() not in ('ancienne', 'old', '0') and len(S.get('n') or []) == len(S['t']):   # garde-fous (voir communes)
            for i in range(len(S['t'])):
                r_, n_, t_ = (np.array(S[k][i], 'f4') for k in ('r', 'n', 't')); n_[:nV] = np.where(t_[:nV] <= -5, r_[:nV], np.where(t_[:nV] >= 8, 0., n_[:nV])); S['n'][i] = n_
        if jours and GJ is not None: T2 = np.array(jours['t'], 'f4'); T2[:nV] += GJ * dz[:, None]; jours['t'] = [[round(float(x), 1) for x in r] for r in T2]
        print('villes ramenées à l\'altitude de la commune (relief AROME, commune, correction à la 1re heure) :', {v['id']: (round(float(MO.ZA[i])), None if np.isnan(zv[i]) else int(zv[i]), round(float(GH[i, 0] * dz[i]), 1)) for i, v in enumerate(V) if v['id'] in ('grenoble', 'lyon', 'paris', 'nice', 'clermont-ferrand')}, flush=True)
    except Exception as e: print('villes non ramenées à leur altitude :', repr(e)[:150], flush=True)
def altitude_villes(V):
    """Altitude des grandes villes (villes.json n'en a pas) : celle de la commune la plus peuplée à moins de 4 km."""
    try: CA = json.load(open('site/communes.json'))
    except Exception: return np.full(len(V), np.nan)
    o = []
    for v in V:
        L = [c for c in CA if len(c) > 6 and c[6] is not None and abs(c[3] - v['la']) < .04 and abs(c[4] - v['lo']) < .055 and math.hypot((c[3] - v['la']) * 111.2, (c[4] - v['lo']) * 78) < 4]
        o.append(max(L, key=lambda c: c[5] or 0)[6] if L else np.nan)
    return np.array(o, 'f4')
VOISINS_CADRE = (41., 52., -5.5, 11.)   # stations des pays voisins gardées (domaine d'AROME, autour de la France), mêmes bornes que outils/voisins_prep.py
def voisins_catalogue(f='obs/voisins_stations.json'):
    """Liste stable des stations des pays voisins (outils/voisins_prep.py, lue par les tâches dans la branche historique) -> {id: (lat, lon, altitude)} ; {} si absente."""
    if not os.path.exists(f): return {}
    a, b, c, d = VOISINS_CADRE
    try:
        L = (json.load(open(f, encoding='utf-8')) or {}).get('st') or {}
        return {k: (float(x[0]), float(x[1]), float(x[2])) for k, x in L.items() if ':' in k and len(x) >= 3 and None not in x[:3] and a < float(x[0]) < b and c < float(x[1]) < d}
    except Exception as e: print('liste des stations voisines illisible :', repr(e)[:120], flush=True); return {}
def stations_voisines(ref=None, f='obs/voisins_horaires.json.gz'):
    """Relevés des stations officielles des pays voisins (MétéoSuisse, IRM, MeteoLux ; valeurs à l'heure pile préparées par outils/voisins_prep.py) :
    pour chaque station, la valeur de l'heure ref (heure du dernier relevé Météo-France), sinon la plus récente avant elle, à 3 h près ; sans ref, la dernière heure du fichier.
    Jamais plus récentes que les relevés Météo-France : le recalage garde la même heure de départ. Fichier absent, ancien (plus de 3 h) ou illisible : liste vide."""
    import gzip
    if not os.path.exists(f) or time.time() - os.path.getmtime(f) > 3 * 3600: return []
    o = json.load(gzip.open(f, 'rt', encoding='utf-8')); M, H = o.get('st') or {}, o.get('h') or {}
    T = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
    if ref is None: ref = max((T(h) for x in H.values() for h in x), default=None)
    if ref is None: return []
    a, b, c, d = VOISINS_CADRE; L = []
    for k in sorted(H):
        m = M.get(k)
        if ':' not in k or not m or len(m) < 4 or m[3] is None or not (a < m[1] < b and c < m[2] < d): continue
        ok = [(T(h), x[0]) for h, x in H[k].items() if x and x[0] is not None and 0 <= (ref - T(h)).total_seconds() <= 3 * 3600]
        if ok: Tk, tk = max(ok); L.append((k, float(m[1]), float(m[2]), float(m[3]), Tk, float(tk)))
    return L
def stations_obs():
    """Dernières mesures des stations Météo-France (obs/dernieres.json.gz, moins de 3 h) -> points supplémentaires pour recaler les premières heures,
    puis, en fin de liste, celles des stations officielles des pays voisins (stations_voisines : identifiants « ch:GVE », « be:6447 », « lu:06590 »)."""
    import gzip, csv
    f = 'obs/dernieres.json.gz'; L, pack, alt = [], {}, {}
    if os.path.exists(f) and time.time() - os.path.getmtime(f) <= 3 * 3600:
        if os.path.exists('obs/stations.csv'):
            for r in csv.reader(open('obs/stations.csv', encoding='latin-1'), delimiter=';'):
                try: alt[r[0]] = float(r[5]); pack[r[0]] = r[7] if len(r) > 7 else ''
                except (ValueError, IndexError): pass
        last = {}
        for x in json.load(gzip.open(f, 'rt')):
            if x.get('t') is None or x.get('lat') is None or x['geo_id_insee'] not in alt: continue
            v = x['validity_time']
            if x['geo_id_insee'] not in last or v > last[x['geo_id_insee']]['validity_time']: last[x['geo_id_insee']] = x
        L = [x for x in last.values() if 41 < x['lat'] < 51.5 and -5.5 < x['lon'] < 10]
    TF = [dt.datetime.fromisoformat(x['validity_time'].replace('Z', '+00:00')) for x in L]
    try: VO = stations_voisines(max(TF) if TF else None)
    except Exception as e: print('stations voisines indisponibles :', repr(e)[:150], flush=True); VO = []
    if not L and not VO: return None
    if L: print('stations mesurées :', len(L), flush=True)
    if VO:
        par = {}
        for s in VO: par[s[0][:2]] = par.get(s[0][:2], 0) + 1
        print('stations des pays voisins mesurées :', len(VO), par, 'relevés de', min(s[4] for s in VO).strftime('%d %H:%M'), 'à', max(s[4] for s in VO).strftime('%d %H:%M'), 'UTC', flush=True)
    return dict(id=[x['geo_id_insee'] for x in L] + [s[0] for s in VO], pack=[pack.get(x['geo_id_insee'], '') for x in L] + [''] * len(VO),
                la=np.array([x['lat'] for x in L] + [s[1] for s in VO]), lo=np.array([x['lon'] for x in L] + [s[2] for s in VO]), z=np.array([alt[x['geo_id_insee']] for x in L] + [s[3] for s in VO]),
                T=TF + [s[4] for s in VO], t=np.array([x['t'] - 273.15 for x in L] + [s[5] for s in VO]))
def stabilite(jours, CO, SO, nV):
    """Compare avec la prévision précédente (dossier precedent/, la dernière publiée) : si chaque nouveau run change d'avis, la confiance baisse."""
    P = 'precedent'
    if not jours or jours.get('u') is None or not os.path.exists(f'{P}/previsions.json'): return
    m = json.load(open(f'{P}/previsions.json')); pj = m.get('jours') or {}; jc = (m.get('communes') or {}).get('jcles') or []
    if 't' not in jc or 'tp' not in jc or not pj.get('pas'): return
    nh, pp = m['heures'], pj['pas']; cc = (m.get('communes') or {}).get('cles') or []; n = len(pp); off = len(cc) * nh
    jc2, tcl, cc2 = (m.get('communes') or {}).get('jcles2') or [], (m.get('communes') or {}).get('tcles') or [], (m.get('communes') or {}).get('cles2') or []
    o2 = off + len(jc) * n + len(tcl) * len((m.get('tend') or {}).get('pas') or []) + len(cc2) * nh + jc2.index('rp') * n if 'rp' in jc2 else None
    def dec(X, k): b = X[:, off + jc.index(k) * n: off + (jc.index(k) + 1) * n].astype('f4'); return b / 3 - 40 if k == 't' else (np.exp(b / 255 * np.log(2001)) - 1) / 10
    N = len(jours['t']); Tp, Pp = np.full((N, n), np.nan, 'f4'), np.full((N, n), np.nan, 'f4')
    Tp[:nV], Pp[:nV] = np.array(pj['t'], 'f4')[:nV], np.array(pj['tp'], 'f4')[:nV]
    for dos, a, L in (('c', nV, CO), ('s', nV + len(CO), SO)):
        if not len(L): continue
        dep = np.array([x[2] if dos == 'c' else x[5] for x in L])
        for d in sorted(set(dep)):
            f = f'{P}/{dos}/{d}.webp'
            if not os.path.exists(f): continue
            X = np.array(Image.open(f)); X = sans_signature(X[..., 0] if X.ndim == 3 else X); ix = a + np.nonzero(dep == d)[0]
            if X.shape[0] != len(ix) or X.shape[1] < off + len(jc) * n: continue
            Tp[ix], Pp[ix] = dec(X, 't'), dec(X, 'tp')
            if o2 is not None and X.shape[1] >= o2 + n:   # pluie de chaque pas (rp) : cumul refait au pas près (tp seul : ~1 mm près vers 30 mm)
                b2 = X[:, o2:o2 + n].astype('f4'); r_ = np.where(b2 >= 255, np.nan, (np.exp(b2 / 255 * np.log(2001)) - 1) / 10)
                ok_ = np.isfinite(r_[:, :-1]).all(1); Pp[ix[ok_]] = np.c_[Pp[ix[ok_], :1], Pp[ix[ok_], :1] + np.cumsum(r_[ok_, :-1], 1)]
    r0, r1 = dt.datetime.fromisoformat(pj['run'].replace('Z', '+00:00')), dt.datetime.fromisoformat(jours['run'].replace('Z', '+00:00'))
    vp = {r0 + dt.timedelta(hours=s): i for i, s in enumerate(pp)}; T, Pc, U = np.array(jours['t'], 'f4'), np.array(jours['tp'], 'f4'), np.array(jours['u'], 'f4'); k = 0
    for j, s in enumerate(jours['pas']):
        v = r1 + dt.timedelta(hours=s); i = vp.get(v); i0 = vp.get(r1 + dt.timedelta(hours=jours['pas'][j - 1])) if j else None
        if i is None or s < 48: continue
        dT = np.abs(T[:, j] - Tp[:, i]); dP = np.abs((Pc[:, j] - (Pc[:, j - 1] if j else 0)) - (Pp[:, i] - (Pp[:, i0] if i0 is not None else 0))) if (not j or i0 is not None) else 0
        ch = np.nan_to_num(np.minimum(dT, 6) + .3 * np.minimum(dP, 10)); U[:, j] += .4 * np.maximum(ch - 1, 0); k += 1   # 1° de flottement normal d'un run à l'autre
    jours['u'] = [[round(float(x), 1) for x in r] for r in U]; print('stabilité : comparé au run', pj['run'], 'sur', k, 'échéances', flush=True)
def zt_points(ZT, la):
    """Altitude vraie de tous les points (NaN pour la grille des cartes, qui vient après les lieux) : pour l'air libre d'IFS (semaine)."""
    return np.r_[np.asarray(ZT, 'f4'), np.full(len(la) - len(ZT), np.nan, 'f4')]
def complements():
    """Lieux que le site ne lit qu'à la demande (site/complements/, outils/voisins_integrer.py) : sommets français de 1 000 à 1 500 m (« département »
    74.b…), Belgique, Suisse, Luxembourg (BE-WNA, CH-VS, LU…), villages et lieux-dits habités (74.h, CH-VS.h…, outils/hameaux_integrer.py). Ajoutés après communes.json et sommets.json : chaque « département » est le nom de
    son fichier de prévisions (d/c/BE-WNA.webp, d/s/74.b.webp), qui ne mêle jamais deux fichiers de lieux ; les rangs des lieux français ne bougent pas."""
    co, so, d = [], [], 'site/complements'
    try:
        if os.path.exists(f'{d}/sommets-bas.json'): so += json.load(open(f'{d}/sommets-bas.json'))
        for p in ('be', 'ch', 'lu'):
            if os.path.exists(f'{d}/{p}.json'): o = json.load(open(f'{d}/{p}.json')); co += o.get('c', []); so += o.get('s', [])
    except Exception as e: print('lieux complémentaires illisibles :', repr(e)[:150], flush=True); return [], []
    # villages et lieux-dits habités qui ont leur propre ligne (outils/hameaux_integrer.py) : fichiers d/c/74.h.webp, CH-VS.h.webp…, après tout le reste ;
    # illisibles : la collecte continue sans eux (le site leur donne alors « prévision indisponible », comme à un lieu dont le fichier manque)
    try:
        # 18/12 : +29 085 points = mémoire épuisée dans l'étape « melange » (runner arrêté, code 143, collectes arrêtées de suite) : coupé tant que la
        # collecte n'est pas allégée (HAMEAUX=1 pour les remettre) ; les lieux-dits restent cherchables, leur prévision propre manque d'ici là
        if os.environ.get('HAMEAUX', '1') == '1' and os.path.exists(f'{d}/hameaux.json'): h = json.load(open(f'{d}/hameaux.json')).get('c', []); co += h; print('villages et lieux-dits avec leur ligne :', len(h), flush=True)
        elif os.path.exists(f'{d}/hameaux.json'): print('villages et lieux-dits : lignes propres coupées (mémoire), HAMEAUX=1 pour les remettre', flush=True)
    except Exception as e: print('villages et lieux-dits illisibles :', repr(e)[:150], flush=True)
    return co, so
def lieux_base():
    """Villes, communes et sommets (mode rapide ZONE : quelques départements seulement), puis les lieux complémentaires."""
    V = json.load(open('villes.json')); CO = json.load(open('site/communes.json')); SO = json.load(open('site/sommets.json')) if os.path.exists('site/sommets.json') else []
    co, so = complements(); CO, SO = CO + co, SO + so
    ZONE = [z for z in os.environ.get('ZONE', '').split(',') if z]   # mode test rapide : quelques départements seulement
    if ZONE: CO = [x for x in CO if x[2].split('.')[0] in ZONE]; SO = [x for x in SO if x[5].split('.')[0] in ZONE]; print('mode rapide : départements', ZONE, '-', len(CO), 'communes,', len(SO), 'sommets', flush=True)
    return V, CO, SO
def lieux(V, CO, SO, OB):
    """Tous les points, dans l'ordre utilisé partout : villes, communes, sommets, stations (OB, en fin de liste, jamais publiées), grille grossière des cartes.
    Renvoie (la, lo, g0, GRr, GRc, ZT) ; ZT : altitude vraie des points avant la grille."""
    la, lo = np.array([v['la'] for v in V] + [c[3] for c in CO] + [p[3] for p in SO]), np.array([v['lo'] for v in V] + [c[4] for c in CO] + [p[4] for p in SO])
    if OB: OB['i0'] = len(la); la, lo = np.r_[la, OB['la']], np.r_[lo, OB['lo']]   # les stations, en fin de liste (jamais publiées)
    # grille grossière des cartes (un point tous les 15 pixels), en toute fin de liste : les autres modèles y sont lus avec les points,
    # puis l'écart « mélange - AROME » corrige les cartes nuages et températures (voir cartes_melangees)
    GRr, GRc = np.arange(7, H, 15), np.arange(7, W, 15); g0 = len(la); la, lo = np.r_[la, np.repeat(LAT[GRr], len(GRc))], np.r_[lo, np.tile(LON[GRc], len(GRr))]
    # altitude vraie des points (villes : celle de la commune, communes : du village, sommets : du sommet, stations : de la station) -> gradient local
    ZT = np.r_[altitude_villes(V), [c[6] if len(c) > 6 and c[6] is not None else np.nan for c in CO], [p[2] if p[2] is not None else np.nan for p in SO], OB['z'] if OB else []].astype('f4')
    return la, lo, g0, GRr, GRc, ZT
def phase_arome(run, NH, V, la, lo, g0, ZT, t0):
    """AROME heure par heure : cartes (pluie, nuages, températures, vent, flux), valeurs aux points (S), page montagne (accumulation), limite pluie-neige,
    puis ensoleillement, isotherme 0 °C et pression. Renvoie dict(S, bord, mont, Zo)."""
    Zo = VG = None
    bord, S, prec, av, zav, rav, gav, oav, FP, FN = None, {k: [] for k in 'r n t h w g a cl cm ch or gl gam pm z0'.split()}, {}, None, None, None, None, None, [], []
    import montagne; mont, ntot = montagne.Arome(), 0
    try:   # limite pluie-neige locale : relief du modèle en grille (0,025°)
        Zo = oro_arome(run); g0a, g0b, gdj, gdi, gsg = GRILLE[Zo.shape]
        import lpn; LP = lpn.LPN(Zo, g0a + gsg * gdj * np.arange(Zo.shape[0]), g0b + gdi * np.arange(Zo.shape[1]), en); print('limite pluie-neige : relief', Zo.shape, flush=True)
    except Exception as e: print('limite pluie-neige : relief indisponible', repr(e)[:150], flush=True); LP = None; alerte('bloquant', 'limite pluie-neige (lpn.json) : relief AROME indisponible')
    def heure(h): return h, [telecharge(chemin(run, '001', p, f'{h:02d}H')) for p in ('SP1', 'SP2', 'SP3')]
    with ThreadPoolExecutor(4) as ex:
        for h, fs in ex.map(heure, range(1, NH + 1)):
            C = {}
            for f in fs: C.update({k: v for (k, _), v in lire(f, NOMS).items()}); os.remove(f)
            if h in (1, NH): print('champs', h, sorted(C), flush=True)
            cum = C['tp'] if 'tp' in C else sum(C[k] for k in ('rain', 'snow', 'grau') if k in C); d = lambda k, v: np.clip(v - prec.get(k, 0), 0, None); r = d('r', cum); prec['r'] = cum
            if bord is None: bord = Bord(C['t'])
            u, v = C['u'], C['v']; gu = C['g'] if 'g' in C else np.hypot(C['gu'], C['gv']); vt = np.hypot(u, v); pl = lambda x: bord.plein(carte(x))
            # pluie à l'instant h : total des deux heures voisines, redistribué selon la structure fine instantanée du modèle (diagnostic de particules dans la colonne)
            # risque d'éclairs : du grésil (graupel) dans une masse d'air instable, c'est le moteur de l'électricité des orages
            gr = d('gr', C.get('grau', 0)); prec['gr'] = C.get('grau', 0); ca = np.nan_to_num(C.get('cape', np.zeros_like(r)))
            orx = np.sqrt(np.clip(np.nan_to_num(gr) / .6, 0, 1) * np.clip((ca - 150) / 500, 0, 1));   # en hiver, la neige contient souvent du grésil sans orage : il faut une vraie instabilité orx[np.nan_to_num(gr) < .03] = 0; orx = cv2.GaussianBlur(orx.astype('f4'), (0, 0), 4) * 1.6
            if h % 6 == 1 or orx.max() > .2: print('  orage', h, 'grésil max', round(float(np.nanmax(gr)), 2), 'cape max', round(float(ca.max())), 'risque max', round(float(orx.max()), 2), 'points >.2', int((orx > .2).sum()), flush=True)
            def pluie(hh, r0, r1, g, o0=None, o1=None):
                m = (np.nan_to_num(r0) + np.nan_to_num(r1)) / 2; fl = lambda x: cv2.GaussianBlur(x.astype('f4'), (0, 0), 13); gs = fl(g); p = np.clip(gs / .12, 0, 1) * .75; x = m * (1 - p) + p * fl(m) * np.clip(g / (gs + .03), 0, 5); x[cv2.dilate(m.astype('f4'), np.ones((7, 7), 'uint8')) < .04] = 0
                Z = np.clip(np.log(np.maximum(carte(x), .01) / .06) / np.log(1000), 0, 1) * bord.ok; o = (np.nan_to_num(o0) + np.nan_to_num(o1)) / 2 if o0 is not None else np.zeros_like(m); ecrire('pluie', hh, [np.round(Z * 63) * 4, np.clip(carte(o), 0, 1) * 255 * bord.ok], (W, H), None); return Z
            g = np.nan_to_num(C['z']); Z = pluie(h - 1, rav, r, gav, oav, orx) if h > 1 else None; rav, gav, oav = r, g, orx
            e = [np.clip(pl(C[k]), 0, 100) * 2.55 for k in 'lmh']; BT = np.clip((295 - pl(C['bt'])) * 3, 0, 255); ecrire('nuages', h, [e[0], 255 - (255 - e[1]) * (255 - .6 * e[2]) / 255, BT, bord.f * 255], MI, 80)
            ecrire('temp', h, [(pl(C['t'] - 273.15) + 25) * 3.6], MI, 88); ecrire('vent', h, [pl(gu * 3.6) * 1.25, pl(gaussian_filter(np.nan_to_num(u), 2)) * 3.6 + 128, pl(gaussian_filter(np.nan_to_num(v), 2)) * 3.6 + 128], TV, 85)
            ci = (e[0] * .45 + e[1] * .25 + BT * .5) / 255
            if zav is not None and Z is not None: FP.append(flux2(zav * 1.4, Z * 1.4))
            if av is not None: FN.append(flux2(av, ci))
            av, zav = ci, Z
            nn = C['snow'] + C.get('grau', 0); mont.heure(dict(t=C['t'] - 273.15, r=r, n=np.clip(nn - ntot, 0, None), g=gu * 3.6, c=1 - (1 - C['l'] / 100) * (1 - C['m'] / 100) * (1 - .45 * C['h'] / 100), l=C['l'] / 100, lm=1 - (1 - C['l'] / 100) * (1 - C['m'] / 100), **({'h': C['rh']} if 'rh' in C else {})), en); ntot = nn
            val = dict(r=r, t=C['t'] - 273.15, w=vt * 3.6, g=gu * 3.6, cl=C['l'], cm=C['m'], ch=C['h'], gl=np.nan_to_num(gr))
            val['or'] = np.clip(orx, 0, 1) * 100   # risque d'orage (%) : grésil dans un air instable, comme pour la carte
            if 'rh' in C: val['h'] = C['rh']
            if 'snow' in C: sg = C['snow'] + C.get('grau', 0); val['n'] = d('n', sg); prec['n'] = sg   # neige + grésil : tous deux tombent « blancs »
            if LP is not None: LP.heure(r, val['n']) if 'n' in val else LP.vide()
            for k, x in val.items(): S[k].append(en(x, la, lo))
            if LP is not None and VG is not False and os.environ.get('GRADIENT') != 'fixe':   # gradient vertical local d'AROME aux points (pas sur la grille grossière)
                try:
                    if VG is None:
                        import gradient; VG = gradient.Voisins(GRILLE[C['t'].shape], C['t'].shape, la[:g0], lo[:g0]); VG.relief(en(Zo, VG.gla, VG.glo)); ZAg = en(Zo, la[:g0], lo[:g0])
                        print('gradient local : voisins', VG.idx.shape, flush=True)
                    S['gam'].append(VG.effectif(C['t'] - 273.15, np.asarray(S['t'][-1][:g0], 'f4'), ZAg, ZT))   # gradient « effectif » : voir gradient.py
                    if h % 6 == 1: print('  gradient', h, '(°C/100 m) quantiles 5/50/95 %', np.round(np.percentile(S['gam'][-1], [5, 50, 95]) * 100, 2), 'part en inversion', round(float(np.mean(S['gam'][-1] > 0)), 3), flush=True)
                except Exception as e: print('gradient local indisponible :', repr(e)[:150], flush=True); S['gam'] = []; VG = False
            S['a'].append(np.degrees(np.arctan2(-en(u, la, lo), -en(v, la, lo))) % 360 if u is not None else en(C['wd'], la, lo))
    Z = pluie(NH, rav, rav, gav, oav, oav); FP.append(flux2(zav * 1.4, Z * 1.4)); FX = [np.vstack([np.hstack([f[..., 0], f[..., 1]]) for f in (a, b)]) for a, b in zip(FP, FN)]
    Image.fromarray(np.clip(np.vstack(FX) + 128, 0, 255).round().astype('uint8')).convert('RGB').save(f'{OUT}/flux.webp', lossless=True, quality=80)
    print('cartes en', round(time.time() - t0), 's', flush=True)
    try: S['so'] = soleil(run, NH, la, lo)
    except Exception as e: print('ensoleillement indisponible :', repr(e)[:150], flush=True)
    if os.environ.get('ISO0', '1') != '0':
        try:
            S['z0'], S['pm'] = iso0_pression(run, NH, la, lo); ig = next((i for i, v in enumerate(V) if v['id'] == 'grenoble'), 0)
            print('  Grenoble toutes les 6 h : iso 0', [None if not np.isfinite(S['z0'][h][ig]) else int(S['z0'][h][ig]) for h in range(0, NH, 6)], 'm ; pression', [None if not np.isfinite(S['pm'][h][ig]) else round(float(S['pm'][h][ig]), 1) for h in range(0, NH, 6)], 'hPa', flush=True)
        except Exception as e: print('iso 0 °C et pression indisponibles :', repr(e)[:200], flush=True); S['z0'], S['pm'] = [], []
    if LP is not None:
        try: LP.ecrit(f'{OUT}/lpn.json', (dt.datetime.fromisoformat(run.replace('Z', '+00:00')) + dt.timedelta(hours=1)).strftime('%Y-%m-%dT%H:00:00Z'))
        except Exception as e: print('limite pluie-neige : écriture impossible', repr(e)[:150], flush=True); alerte('bloquant', 'limite pluie-neige (lpn.json) non écrite')
    return dict(S=S, bord=bord, mont=mont, Zo=Zo)
def fiab_jours(E, jours):
    """Fiabilité (%) de chaque pas des jours : celle de sa date à Paris (E : sortie de ens.fiabilite, points dans l'ordre des jours)."""
    import zoneinfo; tz = zoneinfo.ZoneInfo('Europe/Paris'); r = dt.datetime.fromisoformat(jours['run'].replace('Z', '+00:00'))
    pos = {d: i for i, d in enumerate(E['dates'])}; n = len(jours['t']); F = np.asarray(E['f'], 'f4')[:, :n]
    cols = [pos.get((r + dt.timedelta(hours=h)).astimezone(tz).date().isoformat()) for h in jours['pas']]
    M = np.array([F[c] if c is not None else np.full(n, np.nan, 'f4') for c in cols]).T
    return [[int(round(float(x))) if np.isfinite(x) else None for x in row] for row in M]
def par_modele_json(P, a, b, run, jrun, j0=None):
    """Fichier m/<dép>.json (fenêtre « Scénarios » du site, aperçu ?scen=v2) pour les points a:b (communes d'un département, dans l'ordre des lignes de
    c/<dép>.webp) : ce que voit chaque modèle de notre prévision, jour par jour à partir de j0 (date ; défaut : lendemain du run AROME, heure de Paris),
    voir modeles.par_modele. Entiers, null = pas de valeur ; unités dans « u » : températures au demi-degré, pluie au dixième de mm (au demi-mm dès 2 mm).
    x[jour][modèle] = [écart du maxi au mélange, écart du mini, pluie de la nuit (0-6 h), du matin, de l'après-midi, du soir], chaque champ étant une
    liste sur les communes ; à partir du 5e jour, et pour « ens » (médiane GEFS), la 3e liste est la pluie du jour et les 3 suivantes sont vides.
    fi[jour] (jours heure par heure) = [fiabilité d'après l'accord AROME / ARPEGE / ICON (%, non bornée, sans PE-AROME), modèles voyant 1 mm (0-3)].
    ICON-CH2 (« ch2 », J+2 à J+4, une partie de la France) : seulement dans les fichiers des départements où il a une valeur (ailleurs, fichier comme avant),
    et alors c2 = sa part dans notre prévision à chaque commune (%, 0 = n'entre pas), pour le texte du rôle des modèles.
    ne : neige de chaque modèle par moment, seulement si un modèle en voit dans le département ; me : eau de sa pluie et neige mêlées (voir ne_json)."""
    import zoneinfo
    if j0 is None: j0 = (dt.datetime.fromisoformat(run.replace('Z', '+00:00')).astimezone(zoneinfo.ZoneInfo('Europe/Paris')).date() + dt.timedelta(days=1)).isoformat()
    qt = lambda A: [None if not np.isfinite(v) else int(round(float(v) * 2)) for v in A]
    qp = lambda A: [None if not np.isfinite(v) else (lambda x: x if x < 20 else int(round(x / 5)) * 5)(int(round(max(0., float(v)) * 10))) for v in A]
    qi = lambda A: [None if not np.isfinite(v) else int(round(float(v))) for v in A]
    o = dict(v=1, run=run, jrun=jrun, u=[2, 10], jours=[], mode=[], nh=[], mods=[], ens=[], x=[], fi=[])
    for d, (D, mods) in enumerate(zip(P['jours'], P['mods'])):
        if D < j0: continue
        mods = [k for k in mods if k != 'ch2' or np.isfinite(P['v'][(D, k)][:2, a:b]).any()]   # ICON-CH2 hors de sa zone : pas de ligne vide
        n = len(o['jours']); o['jours'].append(D)
        for k in ('mode', 'nh', 'ens'): o[k].append(P[k][d])
        o['mods'].append(mods)
        X = []
        for k in mods:
            V = P['v'][(D, k)][:, a:b]
            if k == 'ens' or n >= 4:   # pluie du jour seule
                r = V[2] if k == 'ens' else np.where(np.isfinite(V[2:6]).any(0), np.nansum(V[2:6], 0), np.nan)
                X.append([qt(V[0]), qt(V[1]), qp(r), [], [], []])
            else: X.append([qt(V[0]), qt(V[1])] + [qp(V[j]) for j in range(2, 6)] + ([qi(V[6])] if len(V) > 6 else []))   # 7e champ : rafale la plus forte (km/h)
        o['x'].append(X)
        F = P['fi'].get(D); o['fi'].append(None if F is None else [[None if not np.isfinite(v) else int(round(float(v))) for v in F[0, a:b]], [None if not np.isfinite(v) else int(v) for v in F[1, a:b]]])
    ne_json(o, P, a, b)
    if any('ch2' in m for m in o['mods']) and P.get('w2') is not None: o['c2'] = [int(round(100 * float(x))) for x in np.nan_to_num(np.asarray(P['w2'], 'f8')[a:b])]
    fiab3_json(o, P, a, b)
    return o
def ne_json(o, P, a, b):
    """Neige de chaque modèle (fenêtre Scénarios : « 4 cm » en lavande dans la case du moment, et dans la colonne Pluie), avec la même règle que notre
    prévision (iso 0 et limite pluie-neige de chaque modèle, sa température au village ; modeles.type_precip, même calcul que la fiabilité v3).
    ne[jour] : null si aucun modèle ne voit de neige dans le département ce jour-là ; sinon une liste alignée sur mods[jour], chaque élément null
    (pas de neige pour ce modèle) ou [nuit, matin, après-midi, soir] (dixièmes de cm, liste sur les communes) ;
    à partir du 5e jour, comme la pluie de x, un seul champ : la neige du jour. Fichiers sans neige : rien de plus (« ne » absent).
    me : même forme, eau tombée en pluie et neige mêlées (dixièmes de mm ; le site la compte en mm, jamais en cm : elle tient peu). Absent sans mêlée.
    nw : même forme que ne (mêmes modèles), eau tombée en neige (dixièmes de mm) : eau du moment (x) = nw + me + pluie, à l'arrondi près."""
    qp = lambda A: [None if not np.isfinite(v) else int(round(max(0., float(v)) * 10)) for v in A]   # dixièmes de cm, sans paliers : cases et total s'accordent
    for cle in ('ne', 'me', 'nw'):
        NE = P.get(cle) or {}; L = []
        for n, D in enumerate(o['jours']):
            J = []
            for k in o['mods'][n]:
                C = NE.get((D, k)); C = None if C is None else np.asarray(C, 'f4')[:, a:b]
                if C is None or not (np.nan_to_num(C) >= .05).any(): J.append(None); continue
                J.append([qp(np.where(np.isfinite(C).any(0), np.nansum(C, 0), np.nan))] if n >= 4 else [qp(C[q]) for q in range(4)])
            L.append(J if any(x is not None for x in J) else None)
        if any(x is not None for x in L): o[cle] = L
def par_modele_h3_json(P, a, b, run, jrun, jours_m):
    """Fichier m/<dép>-h.json (« Voir le détail des modèles » de la fenêtre Scénarios) pour les points a:b : jours heure par heure (AROME, ARPEGE, ICON)
    de m/<dép>.json, par pas de 3 h (0-3 h, 3-6 h… heure de Paris). h3[jour][modèle] = [pluie (dixièmes de mm), écart de température au mélange (demi-degrés),
    rafale la plus forte (km/h), nébulosité totale (dizaines de %)], chaque champ étant 8 listes (une par pas) sur les communes. Chargé seulement à l'ouverture
    du détail."""
    qt = lambda A: [None if not np.isfinite(v) else int(round(float(v) * 2)) for v in A]
    qp = lambda A: [None if not np.isfinite(v) else int(round(max(0., float(v)) * 10)) for v in A]
    qi = lambda A: [None if not np.isfinite(v) else int(round(float(v))) for v in A]
    qc = lambda A: [None if not np.isfinite(v) else int(round(min(100., max(0., float(v))) / 10)) for v in A]
    o = dict(v=1, run=run, jrun=jrun, jours=[], mods=[], h3=[])
    for D in jours_m:
        ks = [k for k in (P['mods'][P['jours'].index(D)] if D in P['jours'] else []) if (D, k) in P.get('h3', {})]
        if not ks: continue
        o['jours'].append(D); o['mods'].append(ks)
        o['h3'].append([[[f(P['h3'][(D, k)][j, q, a:b]) for q in range(8)] for j, f in enumerate((qp, qt, qi, qc))] for k in ks])
    return o if o['jours'] else None
def fiab3_json(o, P, a, b):
    """Fiabilité v3 (aperçu ?fiab=v3 du site) dans m/<dép>.json : jours f3j ; f3[jour] = [niveau de chaque commune (0 fiable, 1 moyenne, 2 incertaine, null),
    rang de sa phrase dans f3t, source : « h » AROME / ARPEGE / ICON, « j » modèles du mélange des jours, « e » ensembles] ; f3t : les phrases (fiab_v3.py)."""
    try:
        import fiab_v3 as F3
        T, f3 = {}, []
        o['f3j'] = sorted(D for D in (P.get('f3') or {}) if D >= o['jours'][0]) if o['jours'] else []   # jours de la fiabilité v3 (au-delà du détail par modèle : ensembles)
        for D in o['f3j']:
            R = (P.get('f3') or {}).get(D)
            if R is None: f3.append(None); continue
            r = F3.tranche(R, a, b); nv, s, ph = F3.evalue(r); ok = (np.asarray(r['n']) >= 2) & np.isfinite(np.asarray(r['pluie'], 'f8'))
            f3.append([[int(x) if k else None for x, k in zip(nv, ok)], [T.setdefault(p, len(T)) if k else None for p, k in zip(ph, ok)], (P.get('f3src') or {}).get(D, 'j')])
        o['f3'], o['f3t'] = f3, list(T)
    except Exception as e: print('fiabilité v3 non écrite :', repr(e)[:150], flush=True)
def fiab3_ens(P, E):
    """Fiabilité v3 des jours J+5 et au-delà : écart entre les versions de l'ensemble américain (quantiles, ens.py « v3 ») et désaccord des deux
    ensembles sur la pluie, à la place de l'écart entre modèles (fiab_v3.ens_brut), et pour les jours suivants (tendance) tant que les quantiles existent.
    Jours de date UTC = jour de Paris (une heure d'écart)."""
    if not P or not E or not E.get('v3'): return
    import fiab_v3 as F3
    Q, de, dt_ = E['v3'], list(E['v3']['dates']), list(E['dates']); n = 0
    if not P.get('jours'): return
    j0 = dt.date.fromisoformat(P['jours'][0]); ech = lambda D: P['ech'][0] + (dt.date.fromisoformat(D) - j0).days   # échéance, aussi pour les jours au-delà du mélange
    for D in de:
        if ech(D) < 5 or D < P['jours'][0]: continue
        q = np.asarray(Q['q'][de.index(D)], 'f4'); i = dt_.index(D) if D in dt_ else None
        pe = np.asarray(E['pe'][i], 'f4') if i is not None else None; pa = np.asarray(E['pa'][i], 'f4') if i is not None else None
        P['f3'][D] = F3.compact(F3.ens_brut(dict(rr=q[0], tx=q[1], tn=q[2]), pe, pa, ech=ech(D))); P['f3src'][D] = 'e'; n += 1   # échéance : seuils de température, « au-delà d'une semaine »
    print('fiabilité v3 : ensembles pour', n, 'jours', flush=True)
def par_modele_ecrire(CO, nV, run, jours):
    """m/<dép>.json pour toutes les communes (voir par_modele_json) ; rien si le mélange n'a pas pu le calculer."""
    import modeles as MO
    P = MO.PARMOD
    if not P or not P['jours']: print('par modèle : rien à écrire', flush=True); alerte('bloquant', 'détail par modèle (m/, fenêtre Scénarios) : rien à écrire (mélange incomplet)'); return
    t0 = time.time(); os.makedirs(f'{OUT}/m', exist_ok=True); dep = np.array([c[2] for c in CO]); tot = 0; n = 0
    for d in sorted(set(dep)):
        ix = np.where(dep == d)[0]
        # les communes d'un département se suivent dans CO (même ordre que les lignes de c/<dép>.webp) : un seul morceau a:b
        if len(ix) and ix[-1] - ix[0] + 1 == len(ix): a, b = nV + int(ix[0]), nV + int(ix[-1]) + 1; o = par_modele_json(P, a, b, run, jours['run'] if jours else None)
        else:
            import fiab_v3 as F3
            o = par_modele_json({**P, 'v': {k: v[:, nV + ix] for k, v in P['v'].items()}, 'fi': {k: v[:, nV + ix] for k, v in P['fi'].items()},
                                 'ne': {k: v[:, nV + ix] for k, v in (P.get('ne') or {}).items()}, 'me': {k: v[:, nV + ix] for k, v in (P.get('me') or {}).items()}, 'nw': {k: v[:, nV + ix] for k, v in (P.get('nw') or {}).items()},
                                 **({'w2': np.asarray(P['w2'])[nV + ix]} if P.get('w2') is not None else {}),
                                 'f3': {k: F3.tranche(v, nV + ix) for k, v in (P.get('f3') or {}).items()}}, 0, len(ix), run, jours['run'] if jours else None)
        f = f'{OUT}/m/{d}.json'; json.dump(o, open(f, 'w'), separators=(',', ':')); tot += os.path.getsize(f); n += 1
        try:   # détail par modèle, pas de 3 h (fichier à part, lu seulement à l'ouverture du détail)
            if len(ix) and ix[-1] - ix[0] + 1 == len(ix): Q, qa, qb = P, a, b
            else: Q, qa, qb = {**P, 'h3': {k: v[:, :, nV + ix] for k, v in (P.get('h3') or {}).items()}}, 0, len(ix)
            h = par_modele_h3_json(Q, qa, qb, run, jours['run'] if jours else None, o['jours'])
            if h: fh = f'{OUT}/m/{d}-h.json'; json.dump(h, open(fh, 'w'), separators=(',', ':')); tot += os.path.getsize(fh)
        except Exception as e: print('par modèle : pas de 3 h non écrits pour', d, ':', repr(e)[:150], flush=True)
    print('par modèle :', n, 'départements,', round(tot / 1e6, 1), 'Mo (avant compression) en', round(time.time() - t0), 's', flush=True)
def phase_fin(run, NH, V, CO, SO, la, lo, g0, GRr, GRc, OB, S, bord, mont, jours, t0, info=None, montpre=None):
    """Mélange des modèles, cartes mélangées, page montagne, stabilité, communes et sommets, previsions.json.
    info : modèles déjà téléchargés (collecte en parallèle), sinon modeles.melange les télécharge ; montpre : profils IFS et neige au sol de la page montagne, déjà lus."""
    nV = len(V)
    arr = lambda k, i: [None if not np.isfinite(x[i]) else round(float(x[i]), 1) if k in ('r', 'n', 't', 'gl') else int(round(float(x[i]))) for x in S[k]]
    GA = {k: [np.array(x[g0:], 'f4') for x in S[k]] for k in ('cl', 'cm', 'ch', 't')}   # AROME seul sur la grille grossière, avant le mélange
    try:
        import modeles; modeles.REF = next((i for i, v in enumerate(V) if v['id'] == 'grenoble'), None)
    except Exception: pass
    try:   # altitude de chaque village (communes), pour la neige de chaque modèle au lieu affiché (modeles.dt_village) ; le reste : relief AROME
        import modeles; zv = np.full(len(la), np.nan, 'f4'); zv[nV:nV + len(CO)] = [c[6] if len(c) > 6 and c[6] is not None else np.nan for c in CO]; modeles.ZV = zv
        # jours « au lieu » (modeles.lieu_jours) : altitude des lieux publiés (villes : commune, communes : village, sommets : sommet), NaN ailleurs
        zl = zv.copy(); zl[:nV] = altitude_villes(V); zl[nV + len(CO):nV + len(CO) + len(SO)] = [p[2] if p[2] is not None else np.nan for p in SO]; modeles.ZL = zl
    except Exception as e: print('altitude des villages (neige par modèle) indisponible :', repr(e)[:150], flush=True)
    try: import modeles; tend = modeles.melange(run, NH, S, jours, la, lo, nA=nV, obs=OB, archive=f'archive/{run[:13].replace("-", "").replace("T", "")}.npz', info=info)
    except Exception as e: print('mélange indisponible :', repr(e)[:300], flush=True); tend = None; alerte('bloquant', 'mélange des modèles impossible (' + repr(e)[:120] + ') : heures AROME seul, jours non mélangés')
    try: import modeles; modeles.compacte(jours); modeles.memoire('après le mélange')
    except Exception: pass
    try: cartes_melangees(S, GA, g0, GRr, GRc, bord, sortie='')   # validé par Raph : les cartes mélangées remplacent celles d'AROME seul
    except Exception as e: print('cartes mélangées indisponibles :', repr(e)[:200], flush=True); alerte('degrade', 'cartes mélangées indisponibles : cartes d\'AROME seul')
    # page montagne (après le mélange) : les nuages d'AROME autour de chaque station reçoivent la correction des autres modèles,
    # lue au point publié le plus proche (écart entre nuages mélangés et nuages d'AROME, ou d'IFS au-delà d'AROME)
    corr = None
    try:
        import modeles as MO
        if MO.NEB_MIX is not None:
            n0 = len(V) + len(CO) + len(SO); lp, op = np.radians(la[:n0]), np.radians(lo[:n0]); t0r = dt.datetime.fromisoformat(run.replace('Z', '+00:00'))
            DH = np.array(MO.NEB_MIX) - np.array(MO.NEB_AROME)
            DJ = (MO.JN_MIX - MO.JN_IFS, [(t - t0r).total_seconds() / 3600 for t in MO.JN_T]) if MO.JN_MIX is not None else None
            def corr(sla, slo, H):
                p = int(np.argmin((lp - np.radians(sla)) ** 2 + ((op - np.radians(slo)) * np.cos(np.radians(sla))) ** 2))
                return np.array([DH[h - 1, p] if h <= len(DH) else (np.interp(h, DJ[1], DJ[0][:, p]) if DJ else 0) for h in H])
    except Exception as e: print('montagne : correction des nuages indisponible', repr(e)[:150], flush=True)
    # fourchettes (écart entre modèles) : celles du point publié le plus proche de chaque station
    four = None
    try:
        import modeles as MO
        if MO.FOUR is not None:
            n0 = len(V) + len(CO) + len(SO); lp, op = np.radians(la[:n0]), np.radians(lo[:n0]); FV = MO.FOUR['v']
            def four(sla, slo):
                p = int(np.argmin((lp - np.radians(sla)) ** 2 + ((op - np.radians(slo)) * np.cos(np.radians(sla))) ** 2)); return MO.FOUR['jours'], FV[p]
    except Exception as e: print('montagne : fourchettes indisponibles', repr(e)[:150], flush=True)
    import montagne
    try:
        tm = time.time(); MT = montagne.calcule(run, NH, mont, corr, four, pre=montpre)
        try: nx = montagne.ecrit_plus(MT, OUT)   # stations de ski en plus (d/ski/) : jamais bloquant pour les 43
        except Exception as e: MT.pop('plus', None); nx = 0; print('stations en plus indisponibles :', repr(e)[:200], flush=True)
        json.dump(MT, open(f'{OUT}/montagne.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(f'montagne faite ({nx} stations en plus, {time.time() - tm:.0f} s)', flush=True)
    except Exception as e: print('montagne indisponible :', repr(e), flush=True); alerte('degrade', 'page montagne non calculée')
    if jours and (info or {}).get('ens'):   # fiabilité de chaque jour (%), d'après l'accord des scénarios des ensembles (ens.py) ; même valeur pour tous les pas d'un jour
        try: jours['fi'] = fiab_jours(info['ens'], jours); print('fiabilité : pourcentages ajoutés pour', len(info['ens']['dates']), 'jours', flush=True)
        except Exception as e: print('fiabilité indisponible :', repr(e)[:150], flush=True); alerte('bloquant', 'fiabilité des jours non calculée')
    if not jours: alerte('bloquant', 'jours (IFS) absents : pas de prévision des prochains jours')
    try: import modeles; modeles.memoire('avant communes')
    except Exception: pass
    try: stabilite(jours, CO, SO, nV)
    except Exception as e: print('stabilité indisponible :', repr(e)[:200], flush=True)
    villes_altitude(S, jours, V, nV, run)
    global TJ; TJ = (None, None)
    try:   # Min. et Max. du jour : heures d'aujourd'hui déjà passées, gardées de la publication précédente
        TJ = jour_passe.extremes(CO, SO, nV, [v['id'] for v in V], run, NH, sans_signature=sans_signature)
        print('min. et max. du jour :', f'heures passées du {TJ[0]} gardées pour {int(np.isfinite(TJ[1][:, 0]).sum())} lieux sur {len(TJ[1])}' if TJ[0] else 'heures depuis minuit incomplètes, rien cette fois', flush=True)
    except Exception as e: print('min. et max. du jour indisponibles :', repr(e)[:200], flush=True); TJ = (None, None)
    try: communes(S, jours, CO, nV, NH, SO, run, tend)
    except Exception as e: print('communes indisponibles :', repr(e), flush=True); alerte('bloquant', 'communes et sommets (c/, s/) non écrits : ' + repr(e)[:120])
    try:   # fiabilité v3 des jours J+5 et au-delà : versions des ensembles (les jours plus proches : écart entre modèles, modeles.par_modele)
        import modeles as MO; fiab3_ens(MO.PARMOD, (info or {}).get('ens'))
    except Exception as e: print('fiabilité v3 (ensembles) indisponible :', repr(e)[:150], flush=True)
    try: par_modele_ecrire(CO, nV, run, jours)   # fenêtre « Scénarios » (aperçu ?scen=v2) : ce que voit chaque modèle, toutes les communes
    except Exception as e: print('par modèle non écrit :', repr(e)[:200], flush=True); alerte('bloquant', 'détail par modèle (m/, fenêtre Scénarios) non écrit')
    try: import modeles; modeles.memoire('avant previsions.json')
    except Exception: pass
    if jours: jours = {k: (v[:nV] if (k in JC or k in JC2) and v is not None else v) for k, v in jours.items() if k not in PRIVES}   # champs internes (sommets, mélange de l'iso 0), pas publiés
    if tend: tend = {k: (v[:nV] if k in TC else v) for k, v in tend.items()}
    json.dump(dict(run=run, emp=emprise.L, collecte=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:00Z'), heures=NH, jours=jours, tend=tend, communes=dict(cles=CC, jcles=JC, tcles=TC if tend else [], cles2=CC2, jcles2=JC2 if jours else [], **({'tj': TJ[0]} if TJ[0] else {})), source='Météo-France, modèle AROME, Licence Ouverte 2.0', four=four_villes(nV), villes=[dict(id=v['id'], **{k: arr(k, i) for k in S if S[k] and k != 'gam'}, **({'tj': [round(float(x), 1) for x in TJ[1][i]]} if TJ[0] and np.isfinite(TJ[1][i]).all() else {})) for i, v in enumerate(V)]), open(f'{OUT}/previsions.json', 'w'), separators=(',', ':'))
    try: import tempete; tempete.calcule(OUT, 'site')   # page Tempête : rafales de toutes les communes, lieux les plus exposés (d/tempete.json)
    except Exception as e: print('tempête : résumé non écrit :', repr(e)[:200], flush=True)
    try: import evenement; evenement.calcule(OUT, 'site')   # épisode suivi (page /tempete-eric) : rafales prévues commune par commune, carte par créneau (d/evt/)
    except Exception as e: print('épisode : données non écrites :', repr(e)[:200], flush=True)
    print('fini en', round(time.time() - t0), 's', flush=True)
def main():
    run, NH = dernier_run(); NH = int(os.environ.get('HEURES') or NH); t0 = time.time(); V, CO, SO = lieux_base()
    try: OB = stations_obs()
    except Exception as e: print('mesures indisponibles :', repr(e)[:150], flush=True); OB = None
    la, lo, g0, GRr, GRc, ZT = lieux(V, CO, SO, OB)
    A = phase_arome(run, NH, V, la, lo, g0, ZT, t0)
    try: jours = semaine(la, lo, zt_points(ZT, la))
    except Exception as e: print('7 jours indisponibles :', repr(e), flush=True); jours = None
    phase_fin(run, NH, V, CO, SO, la, lo, g0, GRr, GRc, OB, A['S'], A['bord'], A['mont'], jours, t0)
if __name__ == '__main__': main()
