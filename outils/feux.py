"""Suivi des feux de forêt : danger météo d'incendie en France, feux actifs dans le monde, surfaces brûlées.

Sorties dans sortie_feux/ (publiées sur la branche « feux » par le workflow Feux, toutes les 6 h) :
  jour.json                  contrat décrit dans outils/feux_contrat.md
  zone_danger.json           indice FWI de chaque point de grille (France, Belgique, Luxembourg, Suisse), 7 jours : le « près de chez toi » de la page
  zones/<lat>_<lon>.json     points chauds des dernières 24 h par case de 5° × 5° (monde entier) : les feux autour de la ville du visiteur
  france_J0..J6.webp         danger d'incendie par département (et Belgique, Luxembourg, Suisse), aujourd'hui puis les 6 jours suivants (animation)
  france_hd.webp             la carte d'aujourd'hui en grand
  monde.webp, monde_hd.webp  feux actifs des dernières 24 h (satellites VIIRS)
  europe.webp                feux actifs des dernières 24 h, Europe et Méditerranée
  cache/                     état de l'indice FWI, historique, contours (gardés d'un passage à l'autre)

Sources :
  - prévisions Open-Meteo (température, humidité, vent, pluie) sur une grille de 0,4° (France, Belgique, Luxembourg, Suisse) → indice forêt-météo
    canadien (FWI, Van Wagner 1987), celui qu'utilisent EFFIS et Météo-France pour la « météo des forêts » ;
  - NASA FIRMS : détections VIIRS (NOAA-20, NOAA-21) des dernières 24 h, fichiers publics ; avec la clé FIRMS_CLE
    (gratuite) on interroge aussi l'API (plus fraîche, avec Suomi-NPP) ;
  - EFFIS / GWIS (Copernicus) : surfaces brûlées hebdomadaires par pays depuis 2012 et feux cartographiés en Europe ;
  - contours : départements (france-geojson, Etalab) et pays (Natural Earth, domaine public).
"""
import datetime as dt, json, math, os, re, shutil, sys, time, io, csv, traceback
import numpy as np, requests
from PIL import Image, ImageDraw

OUT = 'sortie_feux'; CACHE = f'{OUT}/cache'
os.makedirs(CACHE, exist_ok=True)
H = {'User-Agent': 'embellie-meteo (github.com/raphaelrezvanpour/meteo)'}
NOW = dt.datetime.now(dt.timezone.utc)
AUJ = (NOW + dt.timedelta(hours=1)).date()          # jour à Paris (heure d'hiver ; l'écart d'été ne change rien ici)
VERSION = 2                                          # 2 : grille étendue à la Belgique, au Luxembourg et à la Suisse
SYNTH = os.environ.get('FEUX_SYNTH')                 # tests hors ligne : données fabriquées
T0 = time.time()

def log(*a): print(f'[{time.time() - T0:5.0f} s]', *a, flush=True)

def get(url, timeout=90, essais=3, attente=8, **kw):
    for i in range(essais):
        try:
            r = requests.get(url, headers=H, timeout=timeout, **kw)
            if r.status_code == 429:
                log('trop de requêtes, pause 65 s :', url[:90]); time.sleep(65); continue
            if r.status_code >= 500: raise RuntimeError(f'HTTP {r.status_code}')
            return r
        except Exception as e:
            log('réseau', i + 1, url[:100], e)
            time.sleep(attente * (i + 1))
    return None

def charge(nom, defaut):
    try: return json.load(open(f'{CACHE}/{nom}', encoding='utf-8'))
    except Exception: return defaut

def ecrit(chemin, obj):
    """écriture atomique : fichier temporaire (suffixe .tmp, jamais copié par assemble.py) puis remplacement d'un coup"""
    tmp = chemin + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f: json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, chemin)

def garde(nom, obj): ecrit(f'{CACHE}/{nom}', obj)

def fr1(x, n=1): return f'{x:.{n}f}'.replace('.', ',')
def entier(x): return f'{int(round(x)):,}'.replace(',', ' ')
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
def nom_jour(d, k): return "Aujourd’hui" if k == 0 else 'Demain' if k == 1 else JOURS[d.weekday()].capitalize()
# préposition juste pour chaque département (et pays voisin) : « dans le Var », « dans l'Ain », « dans les Landes », « en Isère », « au Luxembourg »
EN_LE = {'Bas-Rhin', 'Haut-Rhin', 'Calvados', 'Cantal', 'Cher', 'Doubs', 'Finistère', 'Gard', 'Gers', 'Jura', 'Loir-et-Cher', 'Loiret', 'Lot', 'Lot-et-Garonne',
         'Morbihan', 'Nord', 'Pas-de-Calais', 'Puy-de-Dôme', 'Rhône', 'Tarn', 'Tarn-et-Garonne', 'Territoire de Belfort', 'Val-de-Marne', "Val-d'Oise", 'Val-d’Oise',
         'Var', 'Vaucluse'}
EN_L = {'Ain', 'Aisne', 'Allier', 'Aube', 'Aude', 'Aveyron', 'Eure', 'Hérault', 'Indre', 'Oise', 'Orne', 'Yonne'}
EN_LES = {'Alpes-de-Haute-Provence', 'Hautes-Alpes', 'Alpes-Maritimes', 'Ardennes', 'Bouches-du-Rhône', "Côtes-d'Armor", 'Côtes-d’Armor', 'Deux-Sèvres', 'Landes',
          'Pyrénées-Atlantiques', 'Hautes-Pyrénées', 'Pyrénées-Orientales', 'Vosges', 'Yvelines', 'Hauts-de-Seine'}
def en(dep):
    """« dans le Var », « dans l'Ain », « dans les Landes », « en Isère », « à Paris », « au Luxembourg »"""
    if not dep: return ''
    if dep.startswith(('Les ', 'les ')): return 'dans les ' + dep[4:]
    if dep in EN_LE: return 'dans le ' + dep
    if dep in EN_L: return "dans l’" + dep
    if dep in EN_LES: return 'dans les ' + dep
    if dep == 'Paris': return 'à Paris'
    if dep == 'Luxembourg': return 'au Luxembourg'
    return 'en ' + dep

# ======================================================================= CONTOURS
DEP_URL = 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements-version-simplifiee.geojson'
NE_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_{}_admin_0_countries.geojson'

def polys(geom):
    if geom is None: return []
    return [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates'] if geom['type'] == 'MultiPolygon' else []

def contours():
    os.makedirs(f'{CACHE}/geo', exist_ok=True)
    def prend(nom, url, filtre=None):
        p = f'{CACHE}/geo/{nom}'
        if os.path.exists(p): return json.load(open(p, encoding='utf-8'))
        if SYNTH and os.path.exists(f'/tmp/fx/{url.split("/")[-1]}'):
            g = json.load(open(f'/tmp/fx/{url.split("/")[-1]}', encoding='utf-8'))
        else:
            r = get(url, timeout=120)
            if r is None or r.status_code != 200: raise RuntimeError(f'contours {nom} indisponibles')
            g = r.json()
        if filtre: g['features'] = [f for f in g['features'] if filtre(f)]
        for f in g['features']:   # on ne garde que l'utile
            pr = f['properties']; f['properties'] = {k: pr.get(k) for k in ('code', 'nom', 'NAME_FR', 'NAME', 'ISO_A2', 'ISO_A3', 'CONTINENT') if k in pr}
        json.dump(g, open(p, 'w', encoding='utf-8'), separators=(',', ':'))
        return g
    def europe(f):
        P = [c for poly in polys(f['geometry']) for c in poly[0]]
        xs = [c[0] for c in P]; ys = [c[1] for c in P]
        return max(xs) > -30 and min(xs) < 50 and max(ys) > 25 and min(ys) < 75
    dep = prend('departements.json', DEP_URL)
    ne50 = prend('pays_europe_50m.json', NE_URL.format('50m'), europe)
    ne110 = prend('pays_monde_110m.json', NE_URL.format('110m'))
    return dep, ne50, ne110

# ======================================================================= PROJECTIONS
class Proj:
    """équirectangulaire, x étiré par cos(latc) (latc = None pour le monde)"""
    def __init__(s, lon0, lat0, lon1, lat1, W, latc=None):
        s.b = [lon0, lat0, lon1, lat1]; s.k = math.cos(math.radians(latc)) if latc else 1.0
        s.W = W; s.H = int(round(W * (lat1 - lat0) / ((lon1 - lon0) * s.k)))
    def xy(s, lon, lat):
        lon0, lat0, lon1, lat1 = s.b
        return (np.asarray(lon, float) - lon0) / (lon1 - lon0) * s.W, (lat1 - np.asarray(lat, float)) / (lat1 - lat0) * s.H
    def frac(s, lon, lat):
        x, y = s.xy(lon, lat); return round(float(x) / s.W, 4), round(float(y) / s.H, 4)

def dessine(dr, geo, pr, coul, sc=1, contour=None, cw=1):
    for f in geo['features']:
        c = coul(f) if callable(coul) else coul
        for poly in polys(f['geometry']):
            for k, ring in enumerate(poly):
                a = np.asarray(ring, float)
                if len(a) < 3: continue
                x, y = pr.xy(a[:, 0], a[:, 1]); pts = list(zip((x * sc).tolist(), (y * sc).tolist()))
                if c is not None and k == 0: dr.polygon(pts, fill=c)
                if contour is not None: dr.line(pts + [pts[0]], fill=contour, width=cw)

# ======================================================================= INDICE FORÊT-MÉTÉO (FWI)
LE = [6.5, 7.5, 9.0, 12.8, 13.9, 13.9, 12.4, 10.9, 9.4, 8.0, 7.0, 6.0]     # longueur du jour efficace (DMC), lat. 46° N
LF = [-1.6, -1.6, -1.6, 0.9, 3.8, 5.8, 6.4, 5.0, 2.4, 0.4, -1.6, -1.6]      # facteur saisonnier (DC)

def pas_fwi(ffmc, dmc, dc, T, Hr, W, ro, mois):
    """un jour de calcul, vectoriel ; T °C, Hr %, W km/h à midi, ro pluie sur 24 h (mm)"""
    T = np.asarray(T, float); Hr = np.clip(np.asarray(Hr, float), 0, 100); W = np.maximum(np.asarray(W, float), 0); ro = np.maximum(np.asarray(ro, float), 0)
    with np.errstate(over='ignore', divide='ignore', invalid='ignore'):
        # FFMC (combustibles fins)
        mo = 147.2 * (101 - ffmc) / (59.5 + ffmc)
        rf = np.where(ro > .5, ro - .5, 0)
        mr = mo + 42.5 * rf * np.exp(-100 / (251 - mo)) * (1 - np.exp(-6.93 / np.maximum(rf, 1e-6)))
        mr = np.where(mo > 150, mr + .0015 * (mo - 150) ** 2 * np.sqrt(rf), mr)
        mo = np.where(ro > .5, np.minimum(mr, 250), mo)
        ed = .942 * Hr ** .679 + 11 * np.exp((Hr - 100) / 10) + .18 * (21.1 - T) * (1 - np.exp(-.115 * Hr))
        ew = .618 * Hr ** .753 + 10 * np.exp((Hr - 100) / 10) + .18 * (21.1 - T) * (1 - np.exp(-.115 * Hr))
        ko = .424 * (1 - (Hr / 100) ** 1.7) + .0694 * np.sqrt(W) * (1 - (Hr / 100) ** 8); kd = ko * .581 * np.exp(.0365 * T)
        k1 = .424 * (1 - ((100 - Hr) / 100) ** 1.7) + .0694 * np.sqrt(W) * (1 - ((100 - Hr) / 100) ** 8); kw = k1 * .581 * np.exp(.0365 * T)
        m = np.where(mo > ed, ed + (mo - ed) * 10 ** (-kd), np.where(mo < ew, ew - (ew - mo) * 10 ** (-kw), mo))
        ffmc2 = np.clip(59.5 * (250 - m) / (147.2 + m), 0, 101)
        # DMC (humus)
        re_ = .92 * ro - 1.27
        Mo = 20 + np.exp(5.6348 - dmc / 43.43)
        b = np.where(dmc <= 33, 100 / (.5 + .3 * dmc), np.where(dmc <= 65, 14 - 1.3 * np.log(np.maximum(dmc, 1e-6)), 6.2 * np.log(np.maximum(dmc, 1e-6)) - 17.2))
        Mr = Mo + 1000 * re_ / (48.77 + b * re_)
        Pr = np.maximum(244.72 - 43.43 * np.log(np.maximum(Mr - 20, 1e-6)), 0)
        Pr = np.where(ro > 1.5, Pr, dmc)
        K = np.where(T > -1.1, 1.894 * (T + 1.1) * (100 - Hr) * LE[mois - 1] * 1e-6, 0)
        dmc2 = np.maximum(Pr + 100 * K, 0)
        # DC (sécheresse profonde)
        rd = .83 * ro - 1.27
        Qr = 800 * np.exp(-dc / 400) + 3.937 * rd
        Dr = np.where(ro > 2.8, np.maximum(400 * np.log(800 / np.maximum(Qr, 1e-6)), 0), dc)
        V = np.maximum(.36 * (np.maximum(T, -2.8) + 2.8) + LF[mois - 1], 0)
        dc2 = np.maximum(Dr + .5 * V, 0)
        # ISI, BUI, FWI
        mm = 147.2 * (101 - ffmc2) / (59.5 + ffmc2)
        isi = .208 * np.exp(.05039 * W) * 91.9 * np.exp(-.1386 * mm) * (1 + mm ** 5.31 / 4.93e7)
        bui = np.where(dmc2 <= .4 * dc2, .8 * dmc2 * dc2 / np.maximum(dmc2 + .4 * dc2, 1e-6),
                       dmc2 - (1 - .8 * dc2 / np.maximum(dmc2 + .4 * dc2, 1e-6)) * (.92 + (.0114 * dmc2) ** 1.7))
        bui = np.maximum(np.nan_to_num(bui), 0)
        fD = np.where(bui <= 80, .626 * bui ** .809 + 2, 1000 / (25 + 108.64 * np.exp(-.023 * bui)))
        B = .1 * isi * fD
        S = np.where(B > 1, np.exp(2.72 * (.434 * np.log(np.maximum(B, 1e-6))) ** .647), B)
    return ffmc2, dmc2, dc2, np.nan_to_num(S)

CLASSES = [(5.2, 'très faible', '#B9DDB4'), (11.2, 'faible', '#E3E7A0'), (21.3, 'modéré', '#F5CF5F'),
           (38.0, 'élevé', '#F1953C'), (50.0, 'très élevé', '#D9452B'), (1e9, 'extrême', '#8E1B3A')]
NIVM = [c[1] for c in CLASSES]
def classe(v):
    for i, (s, _, _) in enumerate(CLASSES):
        if v < s: return i
    return len(CLASSES) - 1

# ======================================================================= PRÉVISIONS OPEN-METEO
FR_BOX = (-5.6, 41.2, 10.6, 51.6)                   # France métropolitaine, Belgique, Luxembourg et Suisse en entier
VOISINS = [('BE', 'Belgique'), ('LU', 'Luxembourg'), ('CH', 'Suisse')]   # pays francophones voisins : même calcul, codes ISO à la place du département
def voisins(ne50):
    return [f for f in ne50['features'] if f['properties'].get('ISO_A2') in dict(VOISINS)]

def grille(dep, ne50):
    """points de 0,4° en France métropolitaine (Corse comprise), en Belgique, au Luxembourg et en Suisse, avec leur département (ou leur pays)"""
    pr = Proj(*FR_BOX, 1560, 46.5)          # ≈ 1 km par pixel : sert à savoir qui est dans quel département
    im = Image.new('I', (pr.W, pr.H), 0); dr = ImageDraw.Draw(im)
    codes = []; feats = list(voisins(ne50)) + list(dep['features'])     # les départements par-dessus : une frontière douteuse va à la France
    for i, f in enumerate(feats):
        codes.append(f['properties'].get('code') or f['properties']['ISO_A2']); dessine(dr, {'features': [f]}, pr, i + 1)
    idx = np.array(im)
    pts = []
    for la in np.arange(41.4, 51.6, .4):
        for lo in np.arange(-5.2, 10.6, .4):
            x, y = pr.xy(lo, la); x, y = int(x), int(y)
            v = idx[min(max(y, 0), pr.H - 1), min(max(x, 0), pr.W - 1)]
            if v: pts.append((round(float(la), 2), round(float(lo), 2), codes[v - 1]))
    pris = {c for _, _, c in pts}           # petits départements (ou pays) sans point : un point à leur centre
    for i, f in enumerate(feats):
        c = codes[i]
        if c in pris: continue
        ys, xs = np.nonzero(idx == i + 1)
        if not len(xs): continue
        lo = pr.b[0] + xs.mean() / pr.W * (pr.b[2] - pr.b[0]); la = pr.b[3] - ys.mean() / pr.H * (pr.b[3] - pr.b[1])
        pts.append((round(float(la), 3), round(float(lo), 3), c))
    return pts

def meteo(pts, passes, jours=8):
    """{date: (T, Hr, W, pluie sur 24 h)} à 12 h UTC, tableaux alignés sur pts"""
    if SYNTH: return meteo_synth(pts, passes, jours)
    lots = [pts[i:i + 45] for i in range(0, len(pts), 45)]     # petits lots : les gros restent parfois bloqués 2 min chez Open-Meteo
    poids = max(1, math.ceil((passes + jours) / 14))
    pause = max(6, 60 * len(lots[0]) * poids / 500)       # reste sous 600 « appels » par minute (limite d'Open-Meteo)
    Ts, Hs, Ws, Ps, temps = [], [], [], [], None
    for k, lot in enumerate(lots):
        if k: time.sleep(pause)
        u = ('https://api.open-meteo.com/v1/forecast?latitude=' + ','.join(str(p[0]) for p in lot) + '&longitude=' + ','.join(str(p[1]) for p in lot)
             + f'&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&past_days={passes}&forecast_days={jours}&timezone=UTC')
        r = get(u, timeout=45, essais=4, attente=10)
        if r is None or r.status_code != 200: raise RuntimeError(f'Open-Meteo : {None if r is None else r.status_code} {None if r is None else r.text[:200]}')
        js = r.json(); js = js if isinstance(js, list) else [js]
        for j in js:
            h = j['hourly']
            if temps is None: temps = h['time']
            Ts.append(h['temperature_2m']); Hs.append(h['relative_humidity_2m']); Ws.append(h['wind_speed_10m']); Ps.append(h['precipitation'])
        log(f'Open-Meteo : lot {k + 1}/{len(lots)} ({len(lot)} points)')
    A = lambda L: np.array([[np.nan if v is None else v for v in l] for l in L], float)
    T, Hr, Wd, P = A(Ts), A(Hs), A(Ws), A(Ps)
    res = {}
    for i, s in enumerate(temps):
        ti = dt.datetime.fromisoformat(s)
        if ti.hour == 12 and i >= 23:
            res[ti.date().isoformat()] = (T[:, i], Hr[:, i], Wd[:, i], np.nansum(P[:, i - 23:i + 1], axis=1))
    return res

def meteo_synth(pts, passes, jours):
    rng = np.random.default_rng(3); n = len(pts); la = np.array([p[0] for p in pts]); res = {}
    ete = bool(os.environ.get('FEUX_ETE'))
    for k in range(-passes, jours):
        d = AUJ + dt.timedelta(days=k); sud = (la < 44.5)
        T = 8 + 6 * sud + rng.normal(0, 2, n) + 14 * ete
        Hr = np.clip(80 - 25 * sud + rng.normal(0, 8, n) - 40 * ete, 8, 100)
        W = np.clip(12 + 22 * sud * (k % 3 == 0) + rng.normal(0, 4, n), 0, 80)
        P = np.where(rng.random(n) < (.08 if ete else .5), rng.gamma(1.5, 4, n), 0)
        res[d.isoformat()] = (T, Hr, W, P)
    return res

def danger(dep, ne50, rapport):
    pts = grille(dep, ne50); n = len(pts)
    log('grille France, Belgique, Luxembourg, Suisse :', n, 'points')
    cle = f'{n}:{pts[0]}:{pts[-1]}'
    E = charge('fwi_etat.json', None)
    if E and (E.get('cle') != cle or E.get('version') != VERSION): log('état FWI : grille changée, on repart de zéro'); E = None
    if E:
        dern = dt.date.fromisoformat(E['date']); passes = min(45, max(2, (AUJ - dern).days + 1))
        ffmc, dmc, dc = (np.array(E[k], float) for k in ('ffmc', 'dmc', 'dc'))
    else:   # démarrage : 45 jours de rodage (valeurs de départ standard du FWI)
        dern = AUJ - dt.timedelta(days=46); passes = 45
        ffmc, dmc, dc = np.full(n, 85.0), np.full(n, 6.0), np.full(n, 15.0)
    log(f'état FWI au {dern} ; Open-Meteo : {passes} jours passés + 8 à venir')
    M = meteo(pts, passes)
    for d in sorted(M):            # 1) jours révolus : l'état avance et il est gardé
        dd = dt.date.fromisoformat(d)
        if dern < dd < AUJ:
            T, Hr, W, P = M[d]
            if np.isnan(T).mean() > .2: continue
            T, Hr, W, P = (np.nan_to_num(a, nan=np.nanmean(a)) for a in (T, Hr, W, P))
            ffmc, dmc, dc, _ = pas_fwi(ffmc, dmc, dc, T, Hr, W, P, dd.month); dern = dd
    garde('fwi_etat.json', {'version': VERSION, 'cle': cle, 'date': dern.isoformat(), 'ffmc': np.round(ffmc, 2).tolist(), 'dmc': np.round(dmc, 2).tolist(), 'dc': np.round(dc, 1).tolist()})
    out = []; f1, d1, c1 = ffmc.copy(), dmc.copy(), dc.copy()      # 2) aujourd'hui et les jours suivants (prévision)
    d = dern + dt.timedelta(days=1)
    while d.isoformat() in M and len(out) < 7:
        T, Hr, W, P = (np.nan_to_num(a, nan=np.nanmean(a)) for a in M[d.isoformat()])
        f1, d1, c1, fwi = pas_fwi(f1, d1, c1, T, Hr, W, P, d.month)
        if d >= AUJ: out.append((d, fwi.copy(), dict(T=T, H=Hr, W=W, P=P)))
        d += dt.timedelta(days=1)
    rapport['fwi'] = {'points': n, 'etat': dern.isoformat(), 'jours': len(out)}
    return pts, out, dc

# ======================================================================= CARTE FRANCE
def carte_france(dep, ne50, fwi_dep, W, nom):
    pr = Proj(*FR_BOX, W, 46.5); sc = 2
    im = Image.new('RGB', (pr.W * sc, pr.H * sc), '#0F2038'); dr = ImageDraw.Draw(im)
    dessine(dr, ne50, pr, '#25314E', sc, contour='#3A4767', cw=sc)
    col = {c: CLASSES[classe(v)][2] for c, v in fwi_dep.items()}
    vs = {'features': voisins(ne50)}            # Belgique, Luxembourg, Suisse : colorées comme un département
    dessine(dr, vs, pr, lambda f: col.get(f['properties']['ISO_A2'], '#3A4566'), sc)
    dessine(dr, dep, pr, lambda f: col.get(f['properties']['code'], '#3A4566'), sc)
    dessine(dr, dep, pr, None, sc, contour='#FFFDF7', cw=max(1, round(sc * W / 1100)))
    dessine(dr, vs, pr, None, sc, contour='#FFFDF7', cw=max(2, round(sc * W / 600)))     # frontières des pays voisins, un peu plus marquées
    im = im.resize((pr.W, pr.H), Image.LANCZOS)
    im.save(f'{OUT}/{nom}', 'WEBP', quality=84, method=6)
    return pr

def centres(dep):
    out = {}
    for f in dep['features']:
        best = max(polys(f['geometry']), key=lambda p: len(p[0]))
        a = np.asarray(best[0], float)
        out[f['properties']['code']] = (f['properties']['nom'], float(a[:, 0].mean()), float(a[:, 1].mean()))
    return out

# ======================================================================= FEUX ACTIFS (FIRMS)
FIXES_FR = [(43.44, 4.88, 'Fos-sur-Mer'), (43.40, 5.02, 'Lavéra'), (43.47, 5.16, 'Berre'), (43.48, 4.97, 'Fos (aciérie)'), (47.31, -2.07, 'Donges'),
            (49.48, 0.20, 'Gonfreville'), (49.47, 0.55, 'Port-Jérôme'), (45.67, 4.84, 'Feyzin'), (51.03, 2.25, 'Dunkerque'), (43.41, -0.63, 'Lacq'),
            (49.17, 6.72, 'Carling'), (48.60, 2.95, 'Grandpuits'), (43.36, 5.30, 'Marseille Nord'), (49.12, 6.15, 'Florange'), (45.35, 5.95, 'Grenoble Sud')]
FIRMS = ['https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv',
         'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_Global_24h.csv',
         'https://firms.modaps.eosdis.nasa.gov/data/active_fire/suomi-npp-viirs-c2/csv/SUOMI_VIIRS_C2_Global_24h.csv']
def firms(rapport):
    if SYNTH: return firms_synth()
    cle = os.environ.get('FIRMS_CLE', '').strip()
    urls = [(u.split('/')[-1], u) for u in FIRMS]
    if cle:   # API (monde, dernier jour) : un peu plus fraîche, et Suomi-NPP en plus ; les fichiers publics restent en secours
        urls = [(s, f'https://firms.modaps.eosdis.nasa.gov/api/area/csv/{cle}/{s}/world/1') for s in ('VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT', 'VIIRS_SNPP_NRT')] + urls
    L = []; srcs = []
    for nom, u in urls:
        if cle and len(srcs) >= 3: break
        r = get(u, timeout=180)
        if r is None or r.status_code != 200 or not r.text.startswith('latitude'):
            log('FIRMS : rien pour', nom, None if r is None else r.status_code); continue
        rows = list(csv.DictReader(io.StringIO(r.text)))
        if rows: srcs.append(nom); L += rows
    if not L: raise RuntimeError('FIRMS : aucune détection récupérée')
    la = np.array([float(r['latitude']) for r in L]); lo = np.array([float(r['longitude']) for r in L])
    frp = np.array([float(r.get('frp') or 0) for r in L])
    conf = np.array([(r.get('confidence') or 'n')[:1].lower() for r in L])
    quand = [f"{r.get('acq_date', '')}T{str(r.get('acq_time', '0')).zfill(4)[:2]}:{str(r.get('acq_time', '0')).zfill(4)[2:]}Z" for r in L]
    ok = conf != 'l'
    log(f'FIRMS : {len(L)} détections ({ok.sum()} de confiance nominale ou haute) — {", ".join(srcs)}')
    rapport['firms'] = {'detections': int(ok.sum()), 'sources': srcs, 'cle': bool(cle)}
    return la[ok], lo[ok], frp[ok], [q for q, o in zip(quand, ok) if o]

def firms_synth():
    rng = np.random.default_rng(5); la, lo = [], []
    for c, n, s in [((-33.5, 150.3), 400, .25), ((-15, -55), 900, 2.5), ((9, 15), 1500, 4), ((-10, 25), 1200, 4), ((43.4, 5.2), 6, .02), ((15, 105), 300, 2), ((44.1, 0.9), 4, .1)]:
        la += list(rng.normal(c[0], s, n)); lo += list(rng.normal(c[1], s, n))
    la, lo = np.array(la), np.array(lo); frp = rng.gamma(1.2, 8, len(la))
    return la, lo, frp, [NOW.strftime('%Y-%m-%dT%H:%MZ')] * len(la)

def raster_pays(ne110):
    """indice de pays à 0,1° (3600 × 1800) : dans quel pays tombe chaque détection"""
    pr = Proj(-180, -90, 180, 90, 3600)
    im = Image.new('I', (pr.W, pr.H), 0); dr = ImageDraw.Draw(im); noms = []
    for i, f in enumerate(ne110['features']):
        noms.append(f['properties']); dessine(dr, {'features': [f]}, pr, i + 1)
    return np.array(im), noms

def ij01(la, lo): return np.clip(((90 - np.asarray(la)) / .1).astype(int), 0, 1799), np.clip(((np.asarray(lo) + 180) / .1).astype(int), 0, 3599)
def nom_pays(p): return ((p or {}).get('NAME_FR') or (p or {}).get('NAME') or '')

RG = None
def lieu(la, lo):
    global RG
    try:
        if RG is None:
            import reverse_geocoder as rg; RG = rg
        r = RG.search([(float(la), float(lo))], mode=1, verbose=False)[0]
        return re.sub(r'\s+\d+$', '', r['name']), r.get('admin1') or '', r.get('cc') or ''
    except Exception as e:
        log('lieu :', e); return '', '', ''

def amas(la, lo, frp, pas=.25, mini=25, ecart=2.0):
    """grands foyers : fenêtres de 0,75° (3 × 3 cases de 0,25°) les plus puissantes, éloignées d'au moins 2° les unes des autres
    (les feux de savane couvrent des régions entières : on ne cherche pas des « feux » isolés, mais les points chauds du jour)"""
    from scipy import ndimage
    ny, nx = int(180 / pas), int(360 / pas)
    i = np.clip(((90 - la) / pas).astype(int), 0, ny - 1); j = np.clip(((lo + 180) / pas).astype(int), 0, nx - 1)
    N = np.zeros((ny, nx)); np.add.at(N, (i, j), 1); F = np.zeros((ny, nx)); np.add.at(F, (i, j), frp)
    N3 = ndimage.uniform_filter(N, 3, mode='wrap') * 9; F3 = ndimage.uniform_filter(F, 3, mode='wrap') * 9
    cand = np.argwhere(N3 >= mini)
    if not len(cand): return []
    ordre = cand[np.argsort(-F3[cand[:, 0], cand[:, 1]])]
    out = []
    for ci, cj in ordre[:5000]:
        cla, clo = 90 - (ci + .5) * pas, -180 + (cj + .5) * pas
        if any(abs(cla - o['la']) < ecart and abs(((clo - o['lo'] + 180) % 360) - 180) < ecart for o in out): continue
        m = (np.abs(i - ci) <= 1) & (np.abs(((j - cj + nx // 2) % nx) - nx // 2) <= 1)
        n = int(m.sum())
        out.append(dict(n=n, frp=float(frp[m].sum()), la=float(la[m].mean()), lo=float(lo[m].mean()), km2=round(n * .14, 1)))
        if len(out) >= 40: break
    return out

def carte_feux(geo, pr, la, lo, frp, nom, pas, rmin=1.2):
    sc = 2
    im = Image.new('RGB', (pr.W * sc, pr.H * sc), '#0F2038'); dr = ImageDraw.Draw(im)
    dessine(dr, geo, pr, '#25314E', sc, contour='#3A4767', cw=sc)
    lo0, la0, lo1, la1 = pr.b
    m = (la >= la0) & (la <= la1) & (lo >= lo0) & (lo <= lo1)
    if m.any():
        i = ((la1 - la[m]) / pas).astype(np.int64); j = ((lo[m] - lo0) / pas).astype(np.int64)
        u, inv = np.unique(i * 100000 + j, return_inverse=True)
        cnt = np.bincount(inv); fs = np.bincount(inv, weights=frp[m])
        cla = la1 - (u // 100000 + .5) * pas; clo = lo0 + (u % 100000 + .5) * pas
        x, y = pr.xy(clo, cla)
        for k in np.argsort(fs):
            cpx = pas / (pr.b[2] - pr.b[0]) * pr.W
            r = min(rmin * pr.W / 1800 + .45 * math.sqrt(cnt[k]), max(1.6, 1.6 * cpx)) * sc
            t = min(1, math.log10(1 + fs[k]) / 3.2)
            c = (255, int(228 - 168 * t), int(130 - 115 * t))
            dr.ellipse([x[k] * sc - r, y[k] * sc - r, x[k] * sc + r, y[k] * sc + r], fill=c)
    im = im.resize((pr.W, pr.H), Image.LANCZOS)
    im.save(f'{OUT}/{nom}', 'WEBP', quality=80, method=6)

# volcans à activité persistante (Smithsonian GVP, éruptions continues ou très fréquentes ces dernières années) : leur chaleur (lave, lac de lave)
# est vue par les satellites comme un « point chaud » ; on l'écarte comme une source fixe, dans le monde entier (rayon en degrés, plus large
# à Hawaï où les coulées partent loin du sommet). Un vrai feu de végétation tout près d'un de ces volcans serait aussi écarté : c'est le prix.
VOLCANS = [(19.41, -155.28, .25, 'Kīlauea'), (19.47, -155.60, .25, 'Mauna Loa'), (37.75, 14.99, .12, 'Etna'), (38.79, 15.21, .06, 'Stromboli'),
           (13.60, 40.67, .1, 'Erta Ale'), (-1.52, 29.25, .15, 'Nyiragongo'), (-1.41, 29.20, .15, 'Nyamuragira'), (-2.76, 35.91, .08, 'Ol Doinyo Lengai'),
           (-21.24, 55.71, .12, 'Piton de la Fournaise'), (63.88, -22.30, .15, 'Reykjanes'), (11.98, -86.16, .06, 'Masaya'), (12.42, -86.54, .06, 'Momotombo'),
           (14.47, -90.88, .08, 'Fuego'), (14.38, -90.60, .06, 'Pacaya'), (14.76, -91.55, .06, 'Santiaguito'), (19.02, -98.62, .08, 'Popocatépetl'),
           (19.51, -103.62, .06, 'Colima'), (-0.08, -77.66, .08, 'Reventador'), (-2.00, -78.34, .1, 'Sangay'), (-15.79, -71.86, .08, 'Sabancaya'),
           (-23.37, -67.73, .06, 'Láscar'), (-39.42, -71.93, .06, 'Villarrica'), (-16.25, 168.12, .1, 'Ambrym'), (-19.53, 169.44, .06, 'Yasur'),
           (-4.08, 145.04, .06, 'Manam'), (-6.14, 155.19, .06, 'Bagana'), (-77.53, 167.15, .06, 'Erebus'), (31.58, 130.66, .06, 'Sakurajima'),
           (29.64, 129.71, .05, 'Suwanosejima'), (27.25, 140.87, .06, 'Nishinoshima'), (32.88, 131.10, .05, 'Aso'), (-6.10, 105.42, .06, 'Anak Krakatau'),
           (-7.54, 110.45, .06, 'Merapi'), (-8.11, 112.92, .08, 'Semeru'), (-8.27, 123.51, .06, 'Lewotolok'), (1.49, 127.63, .06, 'Ibu'),
           (1.69, 127.89, .06, 'Dukono'), (3.17, 98.39, .06, 'Sinabung'), (-0.38, 100.47, .06, 'Marapi'), (13.26, 123.69, .06, 'Mayon'),
           (10.41, 123.13, .06, 'Kanlaon'), (14.00, 120.99, .06, 'Taal'), (56.06, 160.64, .12, 'Klioutchevskoï'), (56.65, 161.36, .12, 'Chivelouch'),
           (55.97, 160.59, .08, 'Bezymianny'), (54.05, 159.44, .06, 'Karymsky'), (50.69, 156.01, .05, 'Ebeko'), (-37.52, 177.18, .05, 'Whakaari'),
           (15.55, 41.83, .06, 'Jebel at Tair'), (-11.75, 43.38, .08, 'Karthala'), (4.20, 9.17, .08, 'Mont Cameroun')]
def volcans(la, lo):
    v = np.zeros(len(la), bool)
    for a, b, r, _ in VOLCANS: v |= (np.abs(la - a) < r) & (np.abs(((lo - b + 180) % 360) - 180) < r / max(.2, math.cos(math.radians(a))))
    return v

def points_monde(la, lo, frp, quand, fixe):
    """points chauds du monde réunis par case de 0,1° (la page Feux s'en sert pour la carte et pour regrouper les incendies) :
    [lat, lon, puissance totale MW, minutes avant le calcul de la détection la plus récente, de la plus ancienne, nombre de détections].
    Sources fixes écartées ; minutes arrondies à 20, puissance au MW (au dixième sous 1 MW) : le fichier reste léger (≈ 200 Ko compressé un jour chargé)."""
    t = np.array([dt.datetime.strptime(q, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc).timestamp() if re.match(r'\d{4}-\d\d-\d\dT\d\d:\d\dZ$', q) else np.nan for q in quand], float)
    age = np.clip((NOW.timestamp() - t) / 60, 0, 99999)
    m = ~fixe & np.isfinite(age)
    ia = np.round(la[m] * 10).astype(np.int64); io_ = np.round(lo[m] * 10).astype(np.int64)
    u, inv = np.unique((ia + 900) * 4000 + (io_ + 1800), return_inverse=True)
    fs = np.bincount(inv, weights=frp[m]); n = np.bincount(inv)
    amin = np.full(len(u), np.inf); np.minimum.at(amin, inv, age[m]); amax = np.zeros(len(u)); np.maximum.at(amax, inv, age[m])
    q = lambda v: int(round(v)) if v >= 1 else round(float(v), 1)
    P = [[round(float(u[k] // 4000 - 900) / 10, 1), round(float(u[k] % 4000 - 1800) / 10, 1), q(fs[k]), int(round(amin[k] / 20) * 20), int(round(amax[k] / 20) * 20), int(n[k])]
         for k in range(len(u))]
    ecrit(f'{OUT}/points_monde.json', {'maj': NOW.strftime('%Y-%m-%dT%H:%MZ'), 'pas': .1, 'champs': ['lat', 'lon', 'frp_mw', 'minutes_min', 'minutes_max', 'detections'], 'p': P})
    log(f'points_monde.json : {len(P)} cases de 0,1°, {os.path.getsize(f"{OUT}/points_monde.json") // 1024} Ko')

def dp(pts, tol):
    """Douglas-Peucker itératif sur un anneau [[x, y], …] (premier et dernier points gardés)"""
    P = np.asarray(pts, float); n = len(P)
    if n < 4: return P
    keep = np.zeros(n, bool); keep[0] = keep[-1] = True; pile = [(0, n - 1)]
    while pile:
        a, b = pile.pop()
        if b - a < 2: continue
        A, B = P[a], P[b]; sg = B - A; L = math.hypot(*sg); Q = P[a + 1:b]
        d = np.abs(sg[0] * (Q[:, 1] - A[1]) - sg[1] * (Q[:, 0] - A[0])) / L if L > 0 else np.hypot(Q[:, 0] - A[0], Q[:, 1] - A[1])
        k = int(np.argmax(d))
        if d[k] > tol: mm = a + 1 + k; keep[mm] = True; pile += [(a, mm), (mm, b)]
    return P[keep]

def allege(geo, tol, nd, props=None, boite=None, aire_min=0.0):
    """même structure GeoJSON, anneaux simplifiés, coordonnées arrondies à nd décimales, petites îles et anneaux hors boîte écartés"""
    def anneau(r):
        R = dp(r, tol)
        if len(R) < 4: return None
        x, y = R[:, 0], R[:, 1]
        if boite and (x.max() < boite[0] or x.min() > boite[2] or y.max() < boite[1] or y.min() > boite[3]): return None
        if aire_min and abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2 < aire_min: return None
        R = np.round(R, nd); R = R[np.r_[True, np.any(np.diff(R, axis=0) != 0, axis=1)]]
        if len(R) < 4: return None
        L = [[round(float(a), nd), round(float(b), nd)] for a, b in R]
        if L[0] != L[-1]: L.append(L[0])
        return L
    def poly(p):
        ext = anneau(p[0])
        return None if ext is None else [ext] + [h for h in (anneau(r) for r in p[1:]) if h]
    out = []
    for ft in geo['features']:
        g = ft['geometry']; t = g['type']
        if t == 'Polygon': c = poly(g['coordinates']); typ = 'Polygon'
        elif t == 'MultiPolygon':
            c = [q for q in (poly(p) for p in g['coordinates']) if q]; typ = 'MultiPolygon'
            if len(c) == 1: c, typ = c[0], 'Polygon'
        else: continue
        if not c: continue
        out.append({'type': 'Feature', 'properties': ft['properties'] if props is None else {k: ft['properties'].get(k) for k in props}, 'geometry': {'type': typ, 'coordinates': c}})
    return {'type': 'FeatureCollection', 'features': out}

def contours_page(dep, ne50, ne110):
    """contours allégés pour la page Feux (copiés tels quels par assemble.py) : départements (≈ 140 Ko), Europe (≈ 135 Ko), monde (≈ 145 Ko)"""
    P = ['NAME_FR', 'NAME', 'ISO_A2', 'ISO_A3', 'CONTINENT']
    for nom, g in (('geo_fr.json', allege(dep, .01, 3)), ('geo_europe.json', allege(ne50, .05, 3, P, (-32, 25, 50, 73), .01)),
                   ('geo_monde.json', allege(ne110, .12, 2, P, None, .02))):
        ecrit(f'{OUT}/{nom}', g); log(f'{nom} : {len(g["features"])} contours, {os.path.getsize(f"{OUT}/{nom}") // 1024} Ko')

TUILE = 5
def tuiles(la, lo, frp, quand, fixe, zone):
    """points chauds des dernières 24 h rangés par case de 5° × 5° (zones/<lat>_<lon>.json, coin sud-ouest) : la page lit seulement
    les cases autour de la ville du visiteur. Détections réunies au centième de degré (≈ 1 km : les satellites voient souvent le même feu),
    avec la puissance la plus forte et la détection la plus récente. Les sources fixes connues (usines, torchères, repérées seulement en Europe
    et autour de la Méditerranée) sont mises à part, pour pouvoir les signaler sans les compter comme des feux."""
    os.makedirs(f'{OUT}/zones', exist_ok=True)
    t = np.array([dt.datetime.strptime(q, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc).timestamp() if re.match(r'\d{4}-\d\d-\d\dT\d\d:\d\dZ$', q) else np.nan for q in quand], float)
    age = np.clip(np.round((NOW.timestamp() - t) / 60), 0, 99999)            # minutes avant le calcul (NaN si l'heure manque)
    ia = np.round(la * 100).astype(np.int64); io_ = np.round(lo * 100).astype(np.int64)
    cle = (ia + 9000) * 40000 + (io_ + 18000)
    T = {}
    for gr, m in (('p', ~fixe), ('f', fixe)):
        if not m.any(): continue
        u, inv = np.unique(cle[m], return_inverse=True)
        fmax = np.zeros(len(u)); np.maximum.at(fmax, inv, frp[m])
        amin = np.full(len(u), np.inf); a = np.where(np.isnan(age[m]), np.inf, age[m]); np.minimum.at(amin, inv, a)
        n = np.bincount(inv)
        ula = (u // 40000 - 9000) / 100; ulo = (u % 40000 - 18000) / 100
        for k in range(len(u)):
            key = f'{int(math.floor(ula[k] / TUILE) * TUILE)}_{int(math.floor(ulo[k] / TUILE) * TUILE)}'
            e = T.setdefault(key, {'p': [], 'f': []})
            e[gr].append([round(float(ula[k]), 2), round(float(ulo[k]), 2), round(float(fmax[k]), 1), None if not np.isfinite(amin[k]) else int(amin[k]), int(n[k])])
    for key, e in T.items():
        ecrit(f'{OUT}/zones/{key}.json', {'maj': NOW.strftime('%Y-%m-%dT%H:%MZ'), 'champs': ['lat', 'lon', 'frp_mw', 'minutes_avant_calcul', 'detections'], **e})
    log(f'cases de {TUILE}° : {len(T)} fichiers, {sum(len(e["p"]) for e in T.values())} points chauds (réunis au km), {sum(len(e["f"]) for e in T.values())} sources fixes')
    t0 = np.nanmin(t) if np.isfinite(t).any() else None     # le fichier « 24 h » de FIRMS contient parfois des passages plus anciens : la page le dit
    return {'dossier': 'zones', 'pas': TUILE, 'cases': sorted(T), 'heures': 24, 'fixes_zone': [-25, 27, 45, 72],
            'depuis': dt.datetime.fromtimestamp(t0, dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ') if t0 is not None else None}

# ======================================================================= SURFACES BRÛLÉES (GWIS / EFFIS)
UE = ['AUT', 'BEL', 'BGR', 'HRV', 'CYP', 'CZE', 'DNK', 'EST', 'FIN', 'FRA', 'DEU', 'GRC', 'HUN', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'POL', 'PRT', 'ROU', 'SVK', 'SVN', 'ESP', 'SWE']
SUD = [('AUS', 'Australie'), ('BRA', 'Brésil'), ('ARG', 'Argentine'), ('BOL', 'Bolivie'), ('ZAF', 'Afrique du Sud')]
FRANCO = [('BEL', 'Belgique'), ('LUX', 'Luxembourg'), ('CHE', 'Suisse'), ('CAN', 'Canada'), ('MAR', 'Maroc'), ('DZA', 'Algérie'), ('TUN', 'Tunisie'),
          ('SEN', 'Sénégal'), ('CIV', 'Côte d’Ivoire'), ('CMR', 'Cameroun'), ('COD', 'RD Congo'), ('MDG', 'Madagascar')]   # pays francophones : l'année en cours face à la moyenne GWIS
AN0 = 2012
def gwis(pays, an):
    r = get(f'https://api2.effis.emergency.copernicus.eu/statistics/v2/gwis/weekly?country={pays}&year={an}', timeout=60, essais=2, attente=5)
    if r is None or r.status_code != 200: return None
    try: w = r.json().get('banfweekly') or []
    except Exception: return None
    if not w: return None
    v = {k: [0.0] * 53 for k in ('sem', 'moy', 'min', 'max')}; v['feux'] = [0] * 53
    for e in w:
        k = int(e.get('week', 0)) - 1
        if 0 <= k < 53:
            v['sem'][k] = float(e.get('area_ha') or 0); v['feux'][k] = int(e.get('events') or 0)
            v['moy'][k] = float(e.get('area_ha_avg') or 0); v['min'][k] = float(e.get('area_ha_min') or 0); v['max'][k] = float(e.get('area_ha_max') or 0)
    return v

def cumul(s): return [round(x) for x in np.cumsum(s).tolist()]

def surfaces(rapport):
    if SYNTH: return surfaces_synth()
    C = charge('gwis.json', {})
    an = AUJ.year; sem = AUJ.isocalendar()[1]
    if AUJ.isocalendar()[0] != an: sem = 1 if AUJ.month == 1 else 53     # 1er janvier en semaine 53 (ou 31 décembre en semaine 1) : pas un an de travers
    nouveaux = [0]
    def prend(p, a):
        k = f'{p}:{a}'
        if k in C and a != an: return C[k]
        if a != an and nouveaux[0] >= 120: return None          # les années passées se remplissent sur quelques passages
        v = gwis(p, a)
        if a != an: nouveaux[0] += 1
        if v is not None: C[k] = v
        return v
    ans = {a: v for a in range(AN0, an + 1) for v in [prend('FRA', a)] if v}
    ue = {}
    for a in range(AN0, an + 1):
        vs = [prend(p, a) for p in UE]
        if all(v is not None for v in vs) or (a == an and sum(v is not None for v in vs) >= 20):
            ue[a] = [sum(v['sem'][k] for v in vs if v) for k in range(53)]
    sud = []
    for p, n in SUD:
        v = prend(p, an)
        if v: sud.append({'pays': n, 'ha': round(sum(v['sem'][:sem])), 'moy_ha': round(sum(v['moy'][:sem])), 'feux': sum(v['feux'][:sem])})
    franco = []
    for p, n in FRANCO:
        v = prend(p, an)
        if v: franco.append({'pays': n, 'iso': p, 'ha': round(sum(v['sem'][:sem])), 'moy_ha': round(sum(v['moy'][:sem])), 'feux': sum(v['feux'][:sem])})
    garde('gwis.json', C)
    out = {'sud': sud, 'francophonie': franco}
    if ans.get(an):
        v = ans[an]; s = sum(v['sem'][:sem])
        meme = {a: sum(x['sem'][:sem]) for a, x in ans.items()}
        out['france'] = {'annee': an, 'semaine': sem, 'ha': round(s), 'feux': sum(v['feux'][:sem]), 'moy_ha': round(sum(v['moy'][:sem])),
                         'rang': [1 + sum(1 for a, t in meme.items() if a != an and t > s), len(meme)],
                         'cumul': cumul(v['sem'][:sem]), 'moy': cumul(v['moy']), 'min': cumul(v['min']), 'max': cumul(v['max']),
                         'ans': {str(a): cumul(x['sem']) for a, x in ans.items() if a != an},
                         'total_ans': {str(a): round(sum(x['sem'])) for a, x in ans.items() if a != an}}
    if ue.get(an):
        s = sum(ue[an][:sem]); meme = {a: sum(t[:sem]) for a, t in ue.items()}
        passes = [a for a in ue if a != an]
        out['europe'] = {'annee': an, 'ha': round(s), 'moy_ha': round(float(np.mean([meme[a] for a in passes]))) if len(passes) >= 10 else None,
                         'rang': [1 + sum(1 for a, t in meme.items() if a != an and t > s), len(meme)] if len(passes) >= 10 else None,
                         'cumul': cumul(ue[an][:sem]), 'moy': cumul(np.mean([ue[a] for a in passes], axis=0)) if len(passes) >= 10 else None,
                         'ans': {str(a): cumul(ue[a]) for a in passes}, 'pays_ue': 27}
    rapport['surfaces'] = {'france_ans': sorted(ans), 'ue_ans': sorted(ue), 'sud': len(sud), 'francophonie': len(franco), 'nouvelles_requetes': nouveaux[0]}
    return out

def surfaces_synth():
    rng = np.random.default_rng(9); an = AUJ.year; sem = AUJ.isocalendar()[1]
    def courbe(f): return np.maximum(rng.gamma(.6, 600 * f, 53) * np.exp(-((np.arange(53) - 30) / 7) ** 2) * 6, 0)
    ans = {a: courbe(1 + .4 * rng.random()) for a in range(AN0, an + 1)}
    moy = np.mean([ans[a] for a in ans if a != an], axis=0)
    return {'france': {'annee': an, 'semaine': sem, 'ha': round(sum(ans[an][:sem])), 'feux': 412, 'moy_ha': round(sum(moy[:sem])), 'rang': [6, len(ans)],
                       'cumul': cumul(ans[an][:sem]), 'moy': cumul(moy), 'min': cumul(moy * .3), 'max': cumul(moy * 3),
                       'ans': {str(a): cumul(s) for a, s in ans.items() if a != an}, 'total_ans': {str(a): round(sum(s)) for a, s in ans.items() if a != an}},
            'europe': {'annee': an, 'ha': 390000, 'moy_ha': 410000, 'rang': [7, 15], 'cumul': cumul(ans[an] * 40), 'moy': cumul(moy * 40), 'ans': {}, 'pays_ue': 27},
            'sud': [{'pays': 'Australie', 'ha': 2100000, 'moy_ha': 3400000, 'feux': 9000}],
            'francophonie': [{'pays': 'Belgique', 'iso': 'BEL', 'ha': 1200, 'moy_ha': 900, 'feux': 14}, {'pays': 'Canada', 'iso': 'CAN', 'ha': 5100000, 'moy_ha': 2900000, 'feux': 2400}]}

def derniers_feux_fr():
    """derniers feux cartographiés par EFFIS en France (40 au plus : la page montre les 6 derniers, et ceux proches de la ville du visiteur)"""
    if SYNTH: return [{'date': '2026-11-28', 'commune': 'Gonfaron', 'dep': 'Var', 'ha': 32, 'la': 43.3, 'lo': 6.3}]
    r = get('https://api.effis.emergency.copernicus.eu/rest/2/burntareas/current/?country=FR&ordering=-firedate&limit=40', timeout=90, essais=2)
    if r is None or r.status_code != 200: return None
    out = []
    for e in r.json().get('results', []):
        if not out: log('EFFIS, champs :', sorted(k for k in e if k not in ('shape', 'bbox')))
        c = (e.get('centroid') or {}).get('coordinates') or [None, None]
        out.append({'date': (e.get('firedate') or '')[:10], 'commune': e.get('commune') or '', 'dep': e.get('province') or '', 'ha': e.get('area_ha'),
                    'la': None if c[1] is None else round(c[1], 3), 'lo': None if c[0] is None else round(c[0], 3)})
    return out

# ======================================================================= TEXTES (français simple)
def textes(J):
    F, M, S = J.get('france'), J.get('monde'), J.get('surfaces') or {}
    res = charge('resumes.json', {})
    hier = res.get((AUJ - dt.timedelta(days=1)).isoformat()) or {}
    an = AUJ.year; ete = AUJ.month in (6, 7, 8, 9)
    j0 = F['jours'][0] if F else None
    nmax = j0['niv_max'] if j0 else None
    suiv = F['jours'][1:4] if F else []
    jfut = max(suiv, key=lambda j: j['niv_max']) if suiv else None
    fut = jfut['niv_max'] if jfut else None
    g0 = (M or {}).get('grands') or []
    sud = [g for g in g0 if g['hem'] == 'sud']
    sf = S.get('france')
    une = None
    if j0 and nmax >= 3:                                    # 1. danger marqué en France aujourd'hui
        n = j0['n_eleve']
        une = {'titre': f"Danger d’incendie {NIVM[nmax]} " + (f"dans {n} départements" if n > 1 else en(j0['dep_max'])),
               'texte': f"Air sec et vent rendent la végétation très inflammable, surtout {en(j0['dep_max'])}. Pas de feu en forêt ni près des broussailles.",
               'carte': 'france', 'code': j0['code_max']}
    elif jfut and fut >= 3:                                 # 2. il va monter
        une = {'titre': f"Le danger d’incendie monte : {NIVM[fut]} {jfut['nom'].lower()} {en(jfut['dep_max'])}",
               'texte': f"Aujourd’hui, il reste {NIVM[nmax]} au plus fort. Prudence dès {jfut['nom'].lower()}.", 'carte': 'france', 'code': jfut['code_max']}
    elif F and (F.get('feux_n') or 0) >= 5:                 # 3. des points chauds repérés en France
        une = {'titre': f"{F['feux_n']} points chauds repérés en France par satellite", 'texte': 'Vus ces dernières 24 heures. Un point chaud n’est pas forcément un incendie : ce peut être un brûlage agricole ou un petit feu vite maîtrisé.', 'carte': 'france'}
    if une is None and g0:                                  # 4. saison calme ici : le grand feu du moment ailleurs
        g = (sud or g0)[0] if not ete else g0[0]
        ou = f" près de {g['pres']}" if g['pres'] else ''
        une = {'titre': f"{g['pays'] or 'Dans le monde'} : un grand feu brûle{ou}",
               'texte': (f"En France, la saison des feux est calme : danger {NIVM[nmax]} aujourd’hui. " if nmax is not None and not ete else '')
                        + f"Le plus gros foyer vu par satellite ces dernières 24 heures s’étend sur environ {fr1(g['km2'], 0)} km²"
                        + (", dans l’hémisphère Sud, où c’est l’été." if g['hem'] == 'sud' and not ete else '.'),
               'carte': 'monde', 'x': g['x'], 'y': g['y'], 'note': 'Le plus gros feu du jour'}
    if une is None and sf and F:                            # « calme » seulement si le danger du jour en France est connu
        une = {'titre': f"Saison calme en ce moment : {entier(sf['ha'])} hectares brûlés en France en {an}",
               'texte': f"{'Plus' if sf['ha'] > sf['moy_ha'] else 'Moins'} que la moyenne à cette date ({entier(sf['moy_ha'])} hectares)." if sf.get('moy_ha') else '', 'carte': 'france'}
    if une is None: une = {'titre': 'Suivi des feux de forêt', 'texte': '', 'carte': 'france'}
    if une.get('carte') == 'france' and F:
        code = une.pop('code', None) or (j0 or {}).get('code_max')
        d = next((d for d in F['deps'] if d['code'] == code), None)
        if d: une.update(x=d['x'], y=d['y']); une.setdefault('note', f"Danger {NIVM[d['niv'][0] or 0]} {en(d['nom'])}")
    une.pop('code', None)
    J['une'] = une
    if F:                                                   # phrase de la carte France
        p = f"Danger d’incendie {NIVM[nmax]} aujourd’hui au plus fort, {en(j0['dep_max'])}"
        if fut is not None and fut > nmax: p += f", en hausse {jfut['nom'].lower()} ({NIVM[fut]})"
        elif fut is not None and fut < nmax: p += ', en baisse les jours suivants'
        p += '. ' + F['secheresse']['mot'].capitalize() + '.'
        if sf and not ete and sf.get('moy_ha'):
            p += f" Depuis janvier, {entier(sf['ha'])} hectares ont brûlé en France, {'plus' if sf['ha'] > sf['moy_ha'] else 'moins'} que d’habitude ({entier(sf['moy_ha'])} ha)."
        F['phrase'] = p
    J['saison'] = 'active' if (nmax or 0) >= 3 or ete else 'calme'
    neuf = []                                               # quoi de neuf depuis hier
    if j0:
        if hier.get('niv_max') is not None and hier['niv_max'] != nmax:
            neuf.append({'t': f"France : le danger passe de {NIVM[hier['niv_max']]} à {NIVM[nmax]}", 'x': f"au plus fort {en(j0['dep_max'])}", 'c': CLASSES[nmax][2]})
        else:
            neuf.append({'t': f"France : danger {NIVM[nmax]}" + (', comme hier' if hier else ' au plus fort'), 'x': f"au plus fort {en(j0['dep_max'])}", 'c': CLASSES[nmax][2]})
    if g0:
        g = g0[0]; vieux = hier.get('grand')
        nouveau = bool(vieux) and (abs(vieux[0] - g['la']) > 1 or abs(vieux[1] - g['lo']) > 1)
        neuf.append({'t': f"{g['pays'] or 'Monde'} : {'nouveau ' if nouveau else ''}plus gros feu du jour",
                     'x': (f"près de {g['pres']}, " if g['pres'] else '') + f"environ {fr1(g['km2'], 0)} km² en feu", 'c': '#E2552E'})
    if M:
        part = f"{round(100 * M['n_sud'] / max(M['n'], 1))} % dans l’hémisphère Sud"
        if hier.get('n'):
            pc = round(100 * (M['n'] - hier['n']) / max(hier['n'], 1))
            x = (f"{'+' if pc > 0 else '−'}{abs(pc)} % par rapport à hier" if abs(pc) >= 3 else 'à peu près autant qu’hier') + ', ' + part
        else: x = part
        neuf.append({'t': f"Monde : {entier(M['n'])} points chauds repérés en 24 h", 'x': x, 'c': '#F1953C'})
    J['neuf'] = neuf[:3]
    res[AUJ.isoformat()] = {'niv_max': nmax, 'n': (M or {}).get('n'), 'grand': [g0[0]['la'], g0[0]['lo']] if g0 else None, 'ha_fr': (sf or {}).get('ha')}
    garde('resumes.json', {d: v for d, v in res.items() if dt.date.fromisoformat(d) > AUJ - dt.timedelta(days=20)})

# ======================================================================= ASSEMBLAGE
def main():
    rapport = {}
    for f in os.listdir(OUT):
        if f.endswith(('.webp', '.json', '.tmp')) and f != 'jour.json': os.remove(f'{OUT}/{f}')
    shutil.rmtree(f'{OUT}/zones', ignore_errors=True)
    J = {'date': AUJ.isoformat(), 'maj': NOW.strftime('%Y-%m-%dT%H:%MZ'), 'version': VERSION, 'erreurs': [],
         'classes': [{'niv': i, 'nom': n, 'fwi_max': (s if s < 1e8 else None), 'c': c} for i, (s, n, c) in enumerate(CLASSES)]}
    dep, ne50, ne110 = contours()
    log('contours :', len(dep['features']), 'départements,', len(ne50['features']), 'pays (Europe),', len(ne110['features']), 'pays (monde)')
    try: contours_page(dep, ne50, ne110)
    except Exception as e: log('contours de la page : échec', e); traceback.print_exc()
    # ---------- danger en France
    try:
        pts, jours, dc = danger(dep, ne50, rapport)
        tous = sorted({c for _, _, c in pts}); cen = centres(dep); prf = Proj(*FR_BOX, 900, 46.5)
        codes = [c for c in tous if c in cen]; cv = [c for c, _ in VOISINS if c in tous]     # départements français ; pays voisins
        par = {c: [k for k, p in enumerate(pts) if p[2] == c] for c in tous}
        D = {c: [float(np.percentile(fwi[par[c]], 75)) for d, fwi, met in jours] for c in tous}
        fr_pts = np.array([p[2] in cen for p in pts], bool)
        anim = []
        for k in range(len(jours)):
            carte_france(dep, ne50, {c: D[c][k] for c in tous}, 900, f'france_J{k}.webp'); anim.append(f'france_J{k}.webp')
        carte_france(dep, ne50, {c: D[c][0] for c in tous}, 1800, 'france_hd.webp')
        deps = []
        for c in codes:
            nom, lo, la = cen[c]; x, y = prf.frac(lo, la)
            deps.append({'code': c, 'nom': nom, 'fwi': [round(v, 1) for v in D[c]], 'niv': [classe(v) for v in D[c]], 'x': x, 'y': y})
        jl = []
        for k, (d, fwi, met) in enumerate(jours):
            vmax, cmax = max((D[c][k], c) for c in codes)
            jl.append({'date': d.isoformat(), 'nom': nom_jour(d, k), 'carte': anim[k], 'niv_max': classe(vmax), 'dep_max': cen[cmax][0], 'code_max': cmax,
                       'n_eleve': sum(1 for c in codes if classe(D[c][k]) >= 3), 'n_modere': sum(1 for c in codes if classe(D[c][k]) >= 2),
                       'pluie_mm': round(float(np.mean(met['P'][fr_pts])), 1), 'vent_max': round(float(np.max(met['W'][fr_pts])))})
        sec = float(np.mean(dc[fr_pts]))
        # le danger point par point (pour « près de chez toi ») : fichier à part, lu par la page seulement quand une ville est choisie
        ecrit(f'{OUT}/zone_danger.json', {'maj': J['maj'], 'pas': .4, 'jours': [d.isoformat() for d, _, _ in jours],
                   'pts': [[p[0], p[1], p[2], [round(float(fwi[k]), 1) for _, fwi, _ in jours]] for k, p in enumerate(pts)]})
        J['france'] = {'carte': anim[0], 'carte_hd': 'france_hd.webp', 'anim': anim, 'taille': [prf.W, prf.H], 'taille_hd': [1800, Proj(*FR_BOX, 1800, 46.5).H],
                       'bbox': list(FR_BOX), 'proj': 'equi', 'lat_ref': 46.5, 'jours': jl, 'deps': deps,
                       'secheresse': {'dc_moy': round(sec), 'mot': 'sols très secs en profondeur' if sec > 400 else 'sols secs en profondeur' if sec > 250 else 'sols bien humides en profondeur' if sec < 80 else 'sols moyennement secs en profondeur'},
                       'feux': None, 'feux_n': None,
                       'voisins': [{'code': c, 'nom': dict(VOISINS)[c], 'fwi': [round(v, 1) for v in D[c]], 'niv': [classe(v) for v in D[c]]} for c in cv],
                       'points': 'zone_danger.json'}
        log('danger : aujourd’hui', NIVM[jl[0]['niv_max']], 'au plus fort (', jl[0]['dep_max'], ') ; dans 3 jours :', NIVM[jl[min(3, len(jl) - 1)]['niv_max']])
    except Exception as e:
        log('DANGER : échec', e); traceback.print_exc(); J['france'] = None; J['erreurs'].append('danger')
    # ---------- feux actifs
    try:
        la, lo, frp, quand = firms(rapport)
        R, NOMS = raster_pays(ne110)
        pidx = R[ij01(la, lo)]
        # sources fixes (torchères, usines, volcans) : cases de 0,1° vues au moins 8 jours sur 30 (Europe et Méditerranée)
        Hc = charge('firms_cases.json', {})
        zone = (lo > -25) & (lo < 45) & (la > 27) & (la < 72)
        cle_c = np.array([f'{a:.1f}:{b:.1f}' for a, b in zip(la, lo)])
        Hc[AUJ.isoformat()] = sorted(set(cle_c[zone].tolist()))
        Hc = {d: v for d, v in Hc.items() if dt.date.fromisoformat(d) > AUJ - dt.timedelta(days=30)}
        garde('firms_cases.json', Hc)
        vu = {}
        for v in Hc.values():
            for c in v: vu[c] = vu.get(c, 0) + 1
        fixe = zone & np.array([vu.get(c, 0) >= 8 for c in cle_c], bool)
        for fa, fo, _ in FIXES_FR: fixe |= (np.abs(la - fa) < .035) & (np.abs(lo - fo) < .05)
        vol = volcans(la, lo); fixe |= vol
        log(f'volcans : {int(vol.sum())} détections écartées')
        frm = (la > 41.2) & (la < 51.3) & (lo > -5.6) & (lo < 10) & np.array([p > 0 and nom_pays(NOMS[p - 1]) == 'France' for p in pidx], bool)
        prf = Proj(*FR_BOX, 900, 46.5); fr_feux = []; n_fr = int((frm & ~fixe).sum())     # tous comptés, 80 points au plus dans la liste
        for k in np.nonzero(frm & ~fixe)[0][:80]:
            x, y = prf.frac(lo[k], la[k])
            fr_feux.append({'la': round(float(la[k]), 3), 'lo': round(float(lo[k]), 3), 'x': x, 'y': y, 'frp': round(float(frp[k]), 1), 'heure': quand[k], 'pres': lieu(la[k], lo[k])[0]})
        prm = Proj(-180, -58, 180, 78, 1800); grands = []
        for g in amas(la[~fixe], lo[~fixe], frp[~fixe])[:12]:
            nm, ad, cc = lieu(g['la'], g['lo']); p = R[ij01(g['la'], g['lo'])]
            x, y = prm.frac(g['lo'], g['la'])
            grands.append({'pres': nm, 'region': ad, 'pays': nom_pays(NOMS[p - 1]) if p else '', 'la': round(g['la'], 2), 'lo': round(g['lo'], 2), 'x': x, 'y': y,
                           'n': g['n'], 'frp': round(g['frp']), 'km2': g['km2'], 'hem': 'nord' if g['la'] >= 0 else 'sud'})
        cp = {}
        for p in pidx[pidx > 0]: cp[int(p)] = cp.get(int(p), 0) + 1
        top = sorted(cp.items(), key=lambda t: -t[1])[:10]
        carte_feux(ne110, prm, la, lo, frp, 'monde.webp', .5)
        prh = Proj(-180, -58, 180, 78, 2800); carte_feux(ne110, prh, la, lo, frp, 'monde_hd.webp', .25)
        pre = Proj(-11, 34, 35, 61, 1200, 48); ze = (la > 34) & (la < 61) & (lo > -11) & (lo < 35) & ~fixe
        carte_feux(ne50, pre, la[~fixe], lo[~fixe], frp[~fixe], 'europe.webp', .1, rmin=1.8)
        J['monde'] = {'carte': 'monde.webp', 'carte_hd': 'monde_hd.webp', 'taille': [prm.W, prm.H], 'taille_hd': [prh.W, prh.H], 'bbox': prm.b, 'proj': 'equi',
                      'periode': '24 h', 'n': int(len(la)), 'n_nord': int((la >= 0).sum()), 'n_sud': int((la < 0).sum()),
                      'pays': [{'nom': nom_pays(NOMS[p - 1]), 'n': n} for p, n in top], 'grands': grands}
        J['europe'] = {'carte': 'europe.webp', 'taille': [pre.W, pre.H], 'bbox': pre.b, 'proj': 'equi', 'lat_ref': 48, 'n': int(ze.sum()),
                       'sources_fixes': int((zone & fixe).sum())}
        if J.get('france'): J['france'].update(feux=fr_feux, feux_n=n_fr, sources_fixes=int((frm & fixe).sum()))
        J['proches'] = tuiles(la, lo, frp, quand, fixe, zone)
        try: points_monde(la, lo, frp, quand, fixe)
        except Exception as e: log('points_monde : échec', e); traceback.print_exc()
        log(f'feux : {len(la)} détections, {len(grands)} grands feux, France {len(fr_feux)} (+{int((frm & fixe).sum())} sources fixes écartées)')
    except Exception as e:
        log('FEUX ACTIFS : échec', e); traceback.print_exc(); J['monde'] = None; J['europe'] = None; J['proches'] = None; J['erreurs'].append('feux')
    # ---------- surfaces brûlées
    try: J['surfaces'] = surfaces(rapport)
    except Exception as e: log('SURFACES : échec', e); traceback.print_exc(); J['surfaces'] = None; J['erreurs'].append('surfaces')
    try: J['derniers_feux_fr'] = derniers_feux_fr()
    except Exception as e: log('EFFIS feux récents : échec', e); J['derniers_feux_fr'] = None
    if J['derniers_feux_fr'] is None: J['erreurs'].append('effis')
    try: textes(J)
    except Exception as e: log('TEXTES : échec', e); traceback.print_exc()
    sat = sorted({'Suomi NPP' if 'SNPP' in s or 'SUOMI' in s else 'NOAA-21' if 'NOAA21' in s or 'J2_' in s else 'NOAA-20' for s in (rapport.get('firms') or {}).get('sources', [])}) or ['NOAA-20', 'NOAA-21']
    J['sources'] = ('Danger d’incendie : indice forêt-météo (FWI) calculé par Embellie à partir des prévisions Open-Meteo (open-meteo.com, CC BY 4.0), '
                    'grille de 0,4° sur la France, la Belgique, le Luxembourg et la Suisse, classes EFFIS. '
                    f'Feux actifs : NASA FIRMS (LANCE, ESDIS), satellites VIIRS ({", ".join(sat)}), dernières 24 h. '
                    'Surfaces brûlées et feux cartographiés : EFFIS et GWIS, Copernicus, © Union européenne. Contours : france-geojson (Etalab), Natural Earth.')
    J['rapport'] = rapport
    ecrit(f'{OUT}/jour.json', J)
    log('jour.json écrit :', os.path.getsize(f'{OUT}/jour.json') // 1024, 'Ko')
    if not J.get('france') and not J.get('monde'): sys.exit(1)

if __name__ == '__main__':
    main()
