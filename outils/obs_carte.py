"""Cartes observées (couches Température et Vent de « En direct », mode Observé) : champs continus tirés des relevés des stations Météo-France.
Entrées :
  - radar/obs.json (outils/obs_frais.py, pas de 6 min) : température (5e valeur) ; vent (10e et 4e valeurs à partir de la 9e : voir obs_frais.plus) s'il y a la direction ;
  - à défaut de direction du vent dans obs.json : obs/dernieres.json.gz (outils/observations.py, paquet horaire : dd, ff) + obs/stations.csv (altitude, nom).
Sorties (dans RADAR_DIR, radar/ par défaut), recopiées dans d/ par la publication :
  - obsc_t.webp : 1500 x 938, même grille et même codage que les cartes de température (rouge = (t + 25) x 3,6), vert = part mesurée (255 près d'une station, 0 sans station à moins de 50 km) ;
  - obsc_v.webp : 3 panneaux de 1200 x 750 empilés, même codage que les cartes de vent (vitesse x 1,25 ; composantes est et nord + 128, en km/h), vert du 1er panneau = part mesurée ;
  - obsc.json : heures des relevés (t : paquet 6 min, th : dernier relevé horaire, tv : vent), nombre de stations, erreur constatée entre les stations, méthode,
    st : toutes les stations [nom, lat, lon, alt, principale] (paquet 6 min et relevés horaires réunis), id : leurs identifiants Météo-France,
    jour : {debut, fin, hier, heures, avec6, dernier_horaire} : journée des mini, maxi, rafales et pluie (depuis minuit, heure de Paris ; avant 1 h, la veille entière),
    c : valeurs par station, dans l'ordre de st (null = non mesuré) : t (dernier relevé 6 min), tn, tx (mini et maxi du jour : relevés horaires + relevé 6 min),
        ff, dd (vent moyen km/h et direction du dernier relevé qui donne la direction), fx, dx (rafale maxi du jour km/h et sa direction ; null tant qu'aucune
        station n'a de rafale), rj (pluie du jour, mm) ; rafales : nombre de stations avec une rafale ; tni, txi : aplats du mini et du maxi présents ;
  - obsc_tn.webp, obsc_tx.webp : aplats du mini et du maxi du jour (codage de obsc_t.webp) ;
  - obsh.json : 24 derniers relevés horaires par station (h : heures ; t °C, r pluie de l'heure mm), pour la courbe de la fiche station.
  Fond de relief de la carte « Observé » : python3 outils/obs_carte.py --hypso (site/img/hypso.webp, à refaire seulement si relief_carte.npz change).
  Entrées : OBS_FRAIS (RADAR_DIR/obs.json), OBS_HORAIRE (obs/dernieres.json.gz, branche historique), OBS_STATIONS (obs/stations.csv, ou RADAR_DIR/stations.csv).
  Stations des pays voisins (Suisse : MétéoSuisse, Belgique : IRM, Luxembourg : MeteoLux ; outils/obs_voisins.py) : en fin de liste de obs.json (clé « voisins »),
  identifiées par « ch:GVE », « be:6447 »… ; leurs mini, maxi, pluie et rafale du jour et la courbe de leur fiche viennent de leurs séries (RADAR_DIR/obs_voisins_etat.json.gz) ;
  dans obsc.json : 6e valeur de st = service (« ch », « be », « lu »), c.q = heure de leur relevé, voisins = nombre de stations par service.
Méthode (choisie par validation croisée, chaque station retirée puis prédite par les autres ; voir --verif) :
  chaque point de la carte prend la moyenne des stations voisines, pondérée par la distance (gaussienne, 18 km) ET par l'écart d'altitude (gaussienne, 120 m),
  chaque relevé ramené à l'altitude du point avec −6,5 °C/km. Les fonds de vallée prennent ainsi les stations de fond de vallée, les versants celles des versants :
  les inversions de température (vallée froide, versants doux) sont respectées, ce que ne fait pas une simple correction à −6,5 °C/km. Au-dessus de la station
  la plus haute, la température décroît de 6,5 °C/km. Puis petit recalage pour que la carte redonne exactement la valeur mesurée au pied de chaque station.
Relief : outils/relief_carte.npz (le même que pour la pluie ou neige d'AROME-PI). Rien n'est dessiné sur la mer ni loin des stations (part mesurée nulle).
Ne fait jamais échouer le passage du radar."""
import datetime as dt, gzip, io, csv, json, math, os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import emprise

D = os.environ.get('RADAR_DIR', 'radar')
ICI = os.path.dirname(os.path.abspath(__file__))
LON0, DLON, LAT0 = emprise.LON0, emprise.L, emprise.LAT0
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
Y1, DY = float(my(LAT0)), emprise.DY
MI, TV = ((1500, 938), (1200, 750)) if DLON == 22.5 else (tuple(round(DLON * x) for x in (200 / 3, 125 / 3)), tuple(round(DLON * x) for x in (160 / 3, 100 / 3)))   # mêmes tailles que collecte.py (24° : 1600 x 1000, 1280 x 800)
GAMMA = -.0065                          # °C par mètre (atmosphère standard)
# emprise des stations retenues : France et pays voisins couverts par la grille d'affichage (Belgique, Luxembourg, Suisse) ; les stations un peu à l'est du bord
# de la carte (Grisons, jusqu'à 10,6° E) ne sont pas dessinées mais servent encore aux valeurs estimées près du bord
EMPRISE = lambda la, lo: 41 < la < 51.6 and -5.6 < lo < 10.6
# stations des services étrangers (outils/obs_voisins.py) : préfixe de leur identifiant -> nom du service (fiche station, légende, attribution)
SOURCES = {'ch': 'MétéoSuisse', 'be': 'IRM', 'lu': 'MeteoLux', 'ic': 'Infoclimat'}
ST = dict(sh=18., sz=120., plein=25., zero=50.)   # température : portée horizontale (km), verticale (m), part mesurée pleine jusqu'à 25 km, nulle à 50 km
SV = dict(sh=15., sz=150., plein=20., zero=40.)   # vent : plus local

def relief(w, h):
    from PIL import Image
    e = np.load(emprise.RELIEF)['e'].astype('f4')
    return np.asarray(Image.fromarray(e).resize((w, h), Image.BOX), 'f4')

def grille(w, h):
    """Latitude et longitude du centre de chaque pixel de la carte (Mercator, comme le site)."""
    x = (np.arange(w) + .5) / w; y = (np.arange(h) + .5) / h
    lo = LON0 + x * DLON; la = np.degrees(2 * np.arctan(np.exp(np.radians(Y1 - y * DY))) - np.pi / 2)
    return np.meshgrid(lo, la)

km = lambda la, lo: np.c_[lo * 111.2 * math.cos(math.radians(46.5)), la * 111.2]

def champ(sla, slo, sz, val, la, lo, z, P, gamma, k=40, recale=True):
    """Moyenne des stations pondérée par la distance et l'écart d'altitude, sur les points (la, lo, z) ; renvoie (valeur, part mesurée 0..1).
    val : (n,) ou (n, m) ; gamma : correction d'altitude (°C/m pour la température, 0 pour le vent)."""
    from scipy.spatial import cKDTree
    S = km(sla, slo); tr = cKDTree(S); Q = km(la.ravel(), lo.ravel()); zq = z.ravel()
    d1, _ = tr.query(Q, k=1); cov = np.clip((P['zero'] - d1) / (P['zero'] - P['plein']), 0, 1)
    v2 = val.reshape(len(val), -1); out = np.full((len(Q), v2.shape[1]), np.nan, 'f4')
    ok = np.where(cov > 0)[0]; k = min(k, len(S))
    for a in range(0, len(ok), 150000):
        i = ok[a:a + 150000]; dd, ii = tr.query(Q[i], k=k)
        dz = sz[ii] - zq[i, None]
        lw = -.5 * (dd / P['sh']) ** 2 - .5 * (dz / P['sz']) ** 2; w = np.exp(lw - lw.max(1, keepdims=True))
        for j in range(v2.shape[1]):
            v = v2[ii, j] + gamma * (zq[i, None] - sz[ii])
            out[i, j] = (w * v).sum(1) / w.sum(1)
    if recale:   # écart restant au pied de chaque station, réparti autour d'elle (6 km, même altitude) : la carte redonne la valeur mesurée
        dd, ii = tr.query(km(sla, slo), k=k); dz = sz[ii] - sz[:, None]
        lw = -.5 * (dd / P['sh']) ** 2 - .5 * (dz / P['sz']) ** 2; w = np.exp(lw - lw.max(1, keepdims=True))
        ici = np.stack([(w * (v2[ii, j] + gamma * (sz[:, None] - sz[ii]))).sum(1) / w.sum(1) for j in range(v2.shape[1])], 1)
        r = v2 - ici
        for a in range(0, len(ok), 150000):
            i = ok[a:a + 150000]; dd, ii = tr.query(Q[i], k=8)
            g = np.exp(-.5 * (dd / 6.) ** 2 - .5 * ((sz[ii] - zq[i, None]) / P['sz']) ** 2)
            for j in range(v2.shape[1]): out[i, j] += (g * r[ii, j]).sum(1) / (g.sum(1) + .35)
    sh = la.shape + ((v2.shape[1],) if val.ndim > 1 else ())
    return out.reshape(sh), cov.reshape(la.shape)

def verif(sla, slo, sz, val, P, gamma):
    """Validation croisée : chaque station est prédite par les autres. Renvoie l'écart quadratique moyen."""
    from scipy.spatial import cKDTree
    S = km(sla, slo); dd, ii = cKDTree(S).query(S, k=41); dd, ii = dd[:, 1:], ii[:, 1:]
    lw = -.5 * (dd / P['sh']) ** 2 - .5 * ((sz[ii] - sz[:, None]) / P['sz']) ** 2; w = np.exp(lw - lw.max(1, keepdims=True))
    p = (w * (val[ii] + gamma * (sz[:, None] - sz[ii]))).sum(1) / w.sum(1)
    return float(np.sqrt(np.mean((p - val) ** 2))), float(np.mean(np.abs(p - val)))

def ecrit_webp(nom, planes):
    from PIL import Image
    a = np.concatenate(planes, 0) if isinstance(planes, list) else planes
    Image.fromarray(a.astype('u1'), 'RGB').save(nom, 'WEBP', lossless=True, quality=100, method=4)

def temperature(o, P=ST):
    S = [s for s in o['s'] if s[3] is not None and s[4] is not None and EMPRISE(s[1], s[2])]
    sla, slo, sz, t = (np.array([s[i] for s in S], 'f8') for i in (1, 2, 3, 4))
    w, h = MI; lo, la = grille(w, h); z = relief(w, h)
    T, cov = champ(sla, slo, sz, t, la, lo, z, P, GAMMA)
    img = np.zeros((h, w, 3), 'u1'); img[..., 0] = np.clip(np.round((np.nan_to_num(T, nan=0) + 25) * 3.6), 0, 255); img[..., 1] = np.round(cov * 255)
    pastilles = [[x[0], x[1], x[2], x[3], x[4], 1 if len(x) > 6 else 0] for x in S]   # 6e valeur : station principale (mesure aussi l'humidité, le vent…), montrée d'abord
    return img, pastilles, verif(sla, slo, sz, t, P, GAMMA)

def vents_horaires(fobs, fst):
    """Dernier relevé horaire de vent (direction et force) de chaque station : obs/dernieres.json.gz + obs/stations.csv."""
    sys.path.insert(0, ICI); import nomsta
    alt, brut = {}, {}
    for r in csv.reader(io.StringIO(open(fst, 'rb').read().decode('utf-8', 'replace')), delimiter=';'):
        try: alt[r[0].strip()] = float(r[5]); brut[r[0].strip()] = r[2]
        except (ValueError, IndexError): pass
    L = json.load(gzip.open(fobs, 'rt')); der = {}
    for x in L:
        if x.get('dd') is None or x.get('ff') is None or x.get('lat') is None: continue
        k = str(x['geo_id_insee'])
        if k not in der or x['validity_time'] > der[k]['validity_time']: der[k] = x
    if not der: return None, []
    tmax = max(x['validity_time'] for x in der.values()); C = nomsta.communes(os.path.join(ICI, '..', 'site', 'communes.json'))
    out = []
    for k, x in der.items():
        if x['validity_time'] != tmax or k not in alt or nomsta.exclue(brut.get(k)): continue   # un seul instant : pas de mélange d'heures sur la carte
        nom = nomsta.nom_station(brut[k], k, C) or k
        g = premier(x, RAFALE)
        out.append([nom, round(x['lat'], 4), round(x['lon'], 4), round(alt[k]), round(float(x['dd'])), round(float(x['ff']) * 3.6), None if g is None else round(float(g) * 3.6)])
    return tmax[:16] + 'Z', out

def vents_frais(o):
    """Vent du paquet 6 min, si obs_frais.py garde la direction (10e valeur) : [nom, lat, lon, alt, dd, ff km/h, rafale km/h]."""
    out = []
    for s in o['s']:
        if len(s) > 9 and s[9] is not None and len(s) > 8 and s[8] is not None:
            out.append([s[0], s[1], s[2], s[3], s[9], round(s[8] * 3.6), round(s[10] * 3.6) if len(s) > 10 and s[10] is not None else None])
    return out

def vent(V, P=SV):
    sla, slo, sz = (np.array([s[i] for s in V], 'f8') for i in (1, 2, 3))
    dd, ff = np.radians([s[4] for s in V]), np.array([s[5] for s in V], 'f8')
    u, v = -ff * np.sin(dd), -ff * np.cos(dd)   # composantes vers l'est et vers le nord (direction où va le vent)
    w, h = TV; lo, la = grille(w, h); z = relief(w, h)
    X, cov = champ(sla, slo, sz, np.c_[ff, u, v], la, lo, z, P, 0.)
    X = np.nan_to_num(X, nan=0.); X[..., 0] = np.maximum(X[..., 0], 0)
    p0 = np.zeros((h, w, 3), 'u1'); p0[..., 0] = np.clip(np.round(X[..., 0] * 1.25), 0, 255); p0[..., 1] = np.round(cov * 255)
    pu = np.zeros((h, w, 3), 'u1'); pu[..., 0] = np.clip(np.round(X[..., 1] * cov + 128), 0, 255)
    pv = np.zeros((h, w, 3), 'u1'); pv[..., 0] = np.clip(np.round(X[..., 2] * cov + 128), 0, 255)
    return [p0, pu, pv], verif(sla, slo, sz, ff, P, 0.)

# ---- relevés de toutes les stations pour la carte « Observé » (étiquettes, fiche station, classement)
HEURES = 24
# noms possibles de la rafale maxi et de sa direction dans les paquets de l'API (outils/observations.py et obs_frais.py les gardent tous ;
# le diagnostic obs/champs.json et radar/obs_champs.json dira lesquels sont vraiment remplis) : le premier rempli est pris
RAFALE = ('fxi', 'fxi10', 'fxy', 'raf', 'raf10', 'fxi3s')
DIR_RAF = ('dxi', 'dxi10', 'dxy')
premier = lambda x, ks: next((x[k] for k in ks if x.get(k) is not None), None)

def horaire(fobs):
    """Relevés horaires (obs/dernieres.json.gz) : {id: {iso: relevé}} et la liste triée de toutes les heures présentes."""
    L = json.load(gzip.open(fobs, 'rt')); par = {}
    for x in L:
        if x.get('lat') is None or not x.get('validity_time'): continue
        par.setdefault(str(x['geo_id_insee']), {})[x['validity_time']] = x
    return par, sorted({h for r in par.values() for h in r})

def etat_voisins():
    """Séries des stations des pays voisins (RADAR_DIR/obs_voisins_etat.json.gz, outils/obs_voisins.py) : {id: {n, la, lo, z, r (pas en min), v: {iso: [t, u, ff, dd, g, rr, p]}}}."""
    try: return json.load(gzip.open(os.path.join(D, 'obs_voisins_etat.json.gz'), 'rt', encoding='utf-8')).get('st') or {}
    except Exception: return {}

def jour_voisin(st, a, b, hier):
    """Mini, maxi, pluie et rafale maxi du jour d'une station étrangère, sur ses relevés (pas de 10 min, 30 min ou 1 h) de a à b (hier) ou à son dernier relevé.
    Mêmes règles que pour Météo-France : mini et maxi s'il ne manque pas plus d'une heure de relevés, pluie seulement si aucun relevé ne manque.
    Relevés de 10 min : la rafale et la pluie de chacun couvrent les 10 minutes qui finissent à son heure (MétéoSuisse, IRM)."""
    if not st or not st.get('v'): return {}
    r = int(st.get('r') or 10); pas = dt.timedelta(minutes=r); tol = max(1, 60 // r)
    D_ = lambda q: dt.datetime.fromisoformat(q.replace('Z', '+00:00'))
    P = sorted((D_(q), v) for q, v in st['v'].items() if a <= D_(q) <= b + dt.timedelta(minutes=30))
    P = [(d, v) for d, v in P if d <= b] if hier else P
    if not P: return {}
    der = P[-1][0]
    if hier and der < b - pas: return {}               # journée d'hier pas finie pour cette station
    n_int = int((der - a) / pas)                       # périodes qui finissent dans (a, der]
    out = {}
    T = [v[0] for d, v in P if v and v[0] is not None]
    if T and len(T) >= n_int + 1 - tol: out['tn'], out['tx'] = round(min(T), 1), round(max(T), 1)
    R = [v[5] if len(v) > 5 else None for d, v in P if d > a]
    if r <= 10 and n_int and len(R) == n_int and all(x is not None for x in R): out['rj'] = round(sum(max(0., x) for x in R), 1)
    G = [v[4] for d, v in P if d > a and len(v) > 4 and v[4] is not None]
    if G and len(G) >= n_int - tol: out['fx'] = int(round(max(G) * 3.6))
    return out

def horaires_voisin(st, H24):
    """Courbe de la fiche d'une station étrangère : température à chaque heure pile de H24 et pluie de l'heure (si ses 10 min sont tous là)."""
    if not st or not st.get('v') or not H24: return None
    V = st['v']; r = int(st.get('r') or 10)
    q = lambda d: d.strftime('%Y-%m-%dT%H:%MZ')
    D_ = lambda h: dt.datetime.fromisoformat(h.replace('Z', '+00:00'))
    t, p = [], []
    for h in H24:
        x = V.get(q(D_(h))); t.append(None if not x or x[0] is None else round(x[0], 1))
        if r <= 10:
            L = [V.get(q(D_(h) - dt.timedelta(minutes=m))) for m in range(0, 60, r)]
            p.append(round(sum(max(0., x[5]) for x in L), 1) if all(x and len(x) > 5 and x[5] is not None for x in L) else None)
        else: p.append(None)
    return (t, p) if any(x is not None for x in t) else None

def paris(d):
    try:
        from zoneinfo import ZoneInfo; return d.astimezone(ZoneInfo('Europe/Paris'))
    except Exception: return d + dt.timedelta(hours=1)

def releves(o, fobs, fst):
    """Toutes les stations (paquet 6 min + relevés horaires) et leurs valeurs : température du dernier relevé, mini et maxi depuis minuit,
    vent moyen (dernier relevé avec direction), rafale maxi depuis minuit, pluie depuis minuit, et les 24 derniers relevés horaires (fiche station).
    Jour : depuis minuit, heure de Paris, jusqu'au dernier relevé (relevés horaires, puis le relevé 6 min s'il est plus récent).
    Avant 1 h du matin (un seul relevé horaire depuis minuit), le jour montré est la veille entière (« hier »).
    Renvoie (obsc : dict ajouté à obsc.json, obsh : dict écrit dans obsh.json, champs : {nom: (sla, slo, sz, val)} pour les aplats du mini et du maxi)."""
    sys.path.insert(0, ICI); import nomsta
    from scipy.spatial import cKDTree
    meta = {}
    for r in csv.reader(io.StringIO(open(fst, 'rb').read().decode('utf-8', 'replace')), delimiter=';'):
        try: meta[r[0].strip()] = (r[2], float(r[3]), float(r[4]), float(r[5]))
        except (ValueError, IndexError): pass
    par, HS = horaire(fobs) if fobs and os.path.exists(fobs) else ({}, [])
    C = nomsta.communes(os.path.join(ICI, '..', 'site', 'communes.json'))
    # stations du paquet 6 min (nom déjà lisible, pas d'identifiant) rapprochées de la liste Météo-France par la position (moins de 300 m)
    ids = sorted(k for k in meta if not nomsta.exclue(meta[k][0])); tr = cKDTree(np.array([[meta[k][1], meta[k][2]] for k in ids]))
    # stations des pays voisins (outils/obs_voisins.py) : en fin de liste, identifiant « ch:GVE », « be:6447 »… donné par obs.json (clé « voisins »)
    vo = o.get('voisins') or {}; i0 = vo['i0'] if isinstance(vo.get('i0'), int) else len(o['s']); vid = vo.get('id') or []
    St, six = {}, {}
    for j, x in enumerate(o['s']):
        if x[3] is None or not EMPRISE(x[1], x[2]): continue
        if i0 <= j < i0 + len(vid): k = vid[j - i0]
        else: d, i = tr.query([x[1], x[2]]); k = ids[i] if d < .003 else 'x' + x[0]
        St[k] = [x[0], x[1], x[2], round(x[3])]; six[k] = x
    iso = lambda d: d.strftime('%Y-%m-%dT%H:%M:%SZ'); D = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
    t6 = D(o['t']); tH = D(HS[-1]) if HS else None; dern = max(t6, tH) if tH else t6
    # jour montré : depuis minuit (heure de Paris) jusqu'au dernier relevé ; avant 1 h, la veille entière
    pa = paris(dern); minuit = pa.replace(hour=0, minute=0, second=0, microsecond=0)
    hier = pa.hour < 1
    if hier: minuit = paris(minuit - dt.timedelta(hours=12)).replace(hour=0, minute=0, second=0, microsecond=0)
    a = minuit.astimezone(dt.timezone.utc); b = paris(a + dt.timedelta(hours=30)).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(dt.timezone.utc) if hier else dern
    if hier and tH: b = min(b, tH)   # veille : jusqu'au dernier relevé horaire reçu (les relevés horaires arrivent avec 1 à 2 h de retard)
    HJ = [h for h in HS if a <= D(h) <= b]                     # relevés horaires du jour (instants), bornes comprises
    HP = [h for h in HS if a < D(h) <= b]                      # pluie et rafale de l'heure finissant à h : heures entièrement dans le jour
    avec6 = not hier and (tH is None or t6 > tH)               # le relevé 6 min complète la journée s'il est plus récent que le dernier relevé horaire
    for k, rel in par.items():
        if k in St or k not in meta or nomsta.exclue(meta[k][0]) or not any(h in rel for h in HJ): continue
        n, la, lo, al = meta[k]
        if EMPRISE(la, lo): St[k] = [nomsta.nom_station(n, k, C) or k.title(), round(la, 4), round(lo, 4), round(al)]
    K = sorted(St, key=lambda k: St[k][0]); N = len(K)
    hv = lambda k, h, c: (par.get(k, {}).get(h) or {}).get(c)
    # pluie de l'heure : quelques stations envoient −0,1 mm (code, pas une mesure : traces ou pluviomètre en défaut) ; compté comme 0
    hr1 = lambda k, h: (lambda x: None if x is None else max(0., float(x)))(hv(k, h, 'rr1'))
    v6 = lambda k, j: (six[k][j] if k in six and len(six[k]) > j else None)
    t_now = [v6(k, 4) for k in K]
    def jour(k, vals, f, n_att):   # extrême sur le jour s'il ne manque pas plus d'un relevé horaire (sinon : non calculé)
        v = [x for x in vals if x is not None]
        return round(f(v), 1) if v and len(v) >= n_att - 1 else None
    tn, tx, rj, fx, dx = [], [], [], [], []
    for k in K:
        th = [None if hv(k, h, 't') is None else hv(k, h, 't') - 273.15 for h in HJ]; ok = sum(x is not None for x in th) >= len(HJ) - 1 and HJ
        extra = [v6(k, 4)] if avec6 and v6(k, 4) is not None else []; vt = [x for x in th if x is not None] + extra; ok = ok and vt   # tout début de journée : 1 relevé horaire manquant toléré, liste parfois vide (20/12, 0 h 42 UTC : min() d'une liste vide, carte des stations vide)
        tn.append(round(min(vt), 1) if ok else None); tx.append(round(max(vt), 1) if ok else None)
        r = [hr1(k, h) for h in HP]; rj.append(round(sum(r), 1) if HP and all(x is not None for x in r) else None)
        g = [(premier(par.get(k, {}).get(h) or {}, RAFALE), premier(par.get(k, {}).get(h) or {}, DIR_RAF)) for h in HP]
        if avec6 and v6(k, 10) is not None: g.append((v6(k, 10), None))
        g = [x for x in g if x[0] is not None]
        if g and len(g) >= len(HP) - 1: m = max(g, key=lambda x: x[0]); fx.append(int(round(float(m[0]) * 3.6))); dx.append(None if m[1] is None else int(round(float(m[1]))) % 360)
        else: fx.append(None); dx.append(None)
    # vent moyen : dernier relevé horaire avec direction, ou le paquet 6 min s'il donne la direction (10e valeur)
    tv = HS[-1] if HS else None
    ff = [None if hv(k, tv, 'ff') is None or hv(k, tv, 'dd') is None else int(round(hv(k, tv, 'ff') * 3.6)) for k in K] if tv else [None] * N
    dd = [None if f is None else int(round(hv(k, tv, 'dd'))) % 360 for k, f in zip(K, ff)] if tv else [None] * N
    if sum(1 for k in K if v6(k, 9) is not None and v6(k, 8) is not None) >= 100:
        ff = [None if v6(k, 9) is None or v6(k, 8) is None else int(round(v6(k, 8) * 3.6)) for k in K]; dd = [v6(k, 9) for k in K]; tv = o['t']
    # stations des pays voisins : vent du dernier relevé s'il n'est pas déjà pris ; mini, maxi, pluie et rafale du jour d'après leurs séries (obs_voisins.py)
    EV = etat_voisins(); VS = [i for i, k in enumerate(K) if ':' in k]
    for i in VS:
        k = K[i]
        if ff[i] is None and v6(k, 9) is not None and v6(k, 8) is not None: ff[i], dd[i] = int(round(v6(k, 8) * 3.6)), int(v6(k, 9)) % 360
        r = jour_voisin(EV.get(k), a, b, hier)
        tn[i], tx[i], rj[i] = r.get('tn'), r.get('tx'), r.get('rj')
        if r.get('fx') is not None and (fx[i] is None or r['fx'] > fx[i]): fx[i], dx[i] = r['fx'], None
    prio = [1 if (k in six and len(six[k]) > 6 and not k.startswith('ic:')) else 0 for k in K]   # station principale (mesure aussi l'humidité, le vent…), montrée d'abord à faible zoom
    fin = iso(b if hier or not avec6 else t6) if HJ or avec6 else None
    raf6 = avec6 and any(v6(k, 10) is not None for k in K)   # rafale du paquet 6 min lue : la journée des rafales va jusqu'à lui, sinon jusqu'au dernier relevé horaire
    jr = {'debut': iso(a), 'fin': fin, 'fin_raf': fin if raf6 or hier else (iso(min(b, tH)) if tH else None), 'hier': hier, 'heures': len(HJ), 'avec6': avec6, 'dernier_horaire': HS[-1] if HS else None}
    # rafale maxi du jour suivie passage après passage : le paquet 6 min donne la rafale maxi des 10 dernières minutes (raf10), à chaque passage du radar
    # (toutes les 5 à 6 min, donc sans trou) ; le maximum depuis minuit est gardé dans RADAR_DIR/obs_raf_jour.json (branche radar, reprise à chaque passage).
    # Les relevés horaires n'ont pas de rafale à ce jour ; s'ils en ont un jour, le plus fort des deux est pris.
    fr = os.path.join(os.environ.get('RADAR_DIR', 'radar'), 'obs_raf_jour.json'); cle = paris(a).strftime('%Y-%m-%d')
    try: RJ = json.load(open(fr, encoding='utf-8'))
    except Exception: RJ = {}
    if RJ.get('jour') != cle and not hier:   # nouvelle journée : l'ancienne devient la veille (pour l'affichage « hier » entre 0 h et 1 h)
        RJ = {'jour': cle, 'debut': o['t'], 'm': {}, 'veille': RJ if RJ.get('jour') else None}
    cour = RJ if RJ.get('jour') == cle else (RJ.get('veille') or {}) if hier else RJ
    if not hier and avec6:
        for k in K:
            g = v6(k, 10)
            if g is None: continue
            g = int(round(g * 3.6)); d = v6(k, 9); m = RJ['m'].get(k)
            if m is None or g > m[0]: RJ['m'][k] = [g, None if d is None else int(d) % 360]
        try: json.dump(RJ, open(fr, 'w', encoding='utf-8'), separators=(',', ':'))
        except Exception: pass
    suivi = (cour or {}).get('m') or {}
    if suivi:
        for i, k in enumerate(K):
            m = suivi.get(k)
            if m and (fx[i] is None or m[0] > fx[i]): fx[i], dx[i] = m[0], m[1]
        db = (cour or {}).get('debut')
        if db and D(db) > a + dt.timedelta(minutes=20): jr['debut_raf'] = db[:16] + 'Z'   # suivi commencé après minuit (premier jour) : la carte le dit
        if raf6 or hier: jr['fin_raf'] = fin
    nfx = sum(x is not None for x in fx)
    try:   # épisode suivi (page /tempete-eric) : rafales de chaque station gardées heure par heure (stations françaises de métropole)
        import evenement_obs
        if avec6 or hier: evenement_obs.suit(o['t'], {k: [St[k][0], St[k][1], St[k][2], St[k][3], v6(k, 10), None if hier else fx[i]] for i, k in enumerate(K) if ':' not in k and St[k][1] > 41},
                                     os.environ.get('RADAR_DIR', 'radar'), os.path.join(ICI, '..', 'site', 'evenement.json'), paris)
    except Exception as e: print('épisode : relevés non gardés :', repr(e)[:200], flush=True)
    # 6e valeur de st (stations étrangères seulement) : préfixe du service (« ch », « be », « lu ») ; c.q : heure du relevé de ces stations (null = celle de t)
    obsc = {'st': [St[k] + [p] + ([k.split(':')[0]] if ':' in k else []) for k, p in zip(K, prio)], 'id': K, 'th': HS[-1][:16] + 'Z' if HS else None, 'tv': tv[:16] + 'Z' if tv else None, 'jour': jr,
            'c': {'t': t_now, 'tn': tn, 'tx': tx, 'ff': ff, 'dd': dd, 'fx': fx if nfx else None, 'dx': dx if nfx else None, 'rj': rj},
            'rafales': nfx}
    # heure du relevé de chaque station quand ce n'est pas celle du paquet (t) : stations étrangères, et aussi les stations françaises dont la dernière
    # valeur est plus ancienne (relevé horaire seulement). 19/12, Raph : Col de Porte affiché « 3,5 °C, mesuré à 21 h 12 » alors que c'était le relevé
    # de 20 h (il faisait 0 °C à 21 h) ; la page affichait l'heure du paquet pour toutes les stations françaises.
    qs = [six[k][5] if k in six and isinstance(six[k][5], str) and six[k][5][:16] != str(o['t'])[:16] else None for k in K]
    if any(qs): obsc['c']['q'] = qs
    if VS:
        n_ = {}
        for i in VS: p_ = K[i].split(':')[0]; n_[p_] = n_.get(p_, 0) + 1
        obsc['voisins'] = {p_: {'n': n_[p_], 'nom': SOURCES.get(p_, p_)} for p_ in sorted(n_)}
    # fiche station : 24 derniers relevés horaires (température, pluie de l'heure)
    H24 = HS[-HEURES:]
    obsh = {'h': [h[:16] + 'Z' for h in H24], 't': [[None if hv(k, h, 't') is None else round(hv(k, h, 't') - 273.15, 1) for h in H24] for k in K],
            'r': [[None if hr1(k, h) is None else round(hr1(k, h), 1) for h in H24] for k in K]}
    for i in VS:   # stations des pays voisins : température à l'heure pile et pluie de l'heure tirées de leurs séries
        ht = horaires_voisin(EV.get(K[i]), H24)
        if ht: obsh['t'][i], obsh['r'][i] = ht
    champs = {}
    for nom, col in (('tn', tn), ('tx', tx)):
        ii = [i for i, v in enumerate(col) if v is not None]
        if len(ii) >= 200: champs[nom] = tuple(np.array([St[K[i]][j] for i in ii], 'f8') for j in (1, 2, 3)) + (np.array([col[i] for i in ii], 'f8'),)
    return obsc, obsh, champs

def carte_t(sla, slo, sz, val, w=MI[0], h=MI[1], P=ST):
    lo, la = grille(w, h); z = relief(w, h)
    X, cov = champ(sla, slo, sz, val, la, lo, z, P, GAMMA)
    img = np.zeros((h, w, 3), 'u1'); img[..., 0] = np.clip(np.round((np.nan_to_num(X, nan=0) + 25) * 3.6), 0, 255); img[..., 1] = np.round(cov * 255)
    return img

def hypso(dest):
    """Fond de relief de la carte « Observé » (site/img/hypso.webp) : altitude du terrain (relief_carte.npz) en niveaux de gris, 18,4 m par niveau (0 à 4 700 m), 1500 x 938."""
    a = relief(1500, 938); ecrit_webp(dest, np.repeat(np.clip(np.round(a / 4700 * 255), 0, 255)[..., None], 3, 2))

def neige_obs(o):
    """Neige vue par les stations (19/12, demande de Raph : ce soir-là, neige à Saint-Pierre-de-Chartreuse (891 m) et au Col de Porte, alors qu'AROME-PI,
    et donc la carte radar, ne donnait que de la pluie). Même règle prudente que la page prévision (site/app.js, s.neObs) :
    - station à 60 % d'humidité au moins (90 % avant le 1/1/2027, Raph : il neigeait par 1,8 °C et 82 %), ou pluie de la période sans humidité mesurée ; et relevé de moins de 75 min (100 min pour un relevé horaire) ;
    - neige à la station si son thermomètre mouillé <= 0,3 °C, ou <= 0,7 °C avec une station 150 à 700 m plus haut (15 km) au thermomètre mouillé <= 0,3 °C ;
    - pluie à la station si son thermomètre mouillé >= 1,4 °C.
    Carte (1500 x 938, grille de obsc_t.webp) : autour des stations en neige (poids gaussien de 6 km, jusqu'à 15 km), limite = altitude de la plus basse − 100 m (choix de Raph, 19/12 : 150 m mordait sur la zone mêlée) ;
    neige là où le relief est au-dessus de cette limite et où les stations en neige pèsent plus que celles en pluie situées au niveau de la limite ou
    au-dessus (une station de vallée sous la pluie ne contredit pas la neige des pentes). Canal vert = part de neige 0-255, le reste à 0 : la page
    la superpose (max) à la part de neige d'AROME-PI du mode Observé, pour les images radar à moins de 75 min du relevé. Ne retire jamais de neige.
    Renvoie (image, nombre de stations en neige) ou (None, 0)."""
    t0 = dt.datetime.fromisoformat(o['t'].replace('Z', '+00:00'))
    def tw(T, H):
        H = min(100., max(5., H)); return T * math.atan(.151977 * math.sqrt(H + 8.313659)) + math.atan(T + H) - math.atan(H - 1.676331) + .00391838 * H ** 1.5 * math.atan(.023101 * H) - 4.686035
    S = []
    for x in o['s']:
        if not x or x[3] is None or x[4] is None or not x[5] or not EMPRISE(x[1], x[2]): continue
        try: age = (t0 - dt.datetime.fromisoformat(str(x[5]).replace('Z', '+00:00'))).total_seconds()
        except ValueError: continue
        if not -600 < age < (6000 if str(x[5])[14:16] == '00' else 4500): continue   # relevé horaire : le suivant n'arrive que vers la 30e minute (31/12)
        h = x[7] if len(x) > 7 else None; rr = x[11] if len(x) > 11 else None
        if not ((h is not None and h >= 60) or (h is None and rr is not None and rr > 0)): continue
        S.append([x[1], x[2], float(x[3]), tw(x[4], 100. if h is None else h), float(x[4]), float('nan') if h is None else float(h)])
    if not S: return None, 0
    A = np.array(S); K = km(A[:, 0], A[:, 1]); su = ~np.isnan(A[:, 5])
    for i in np.nonzero(~su)[0]:   # humidité non mesurée : celle de la station la plus proche où il tombe aussi quelque chose (15 km, 300 m de dénivelé) si l'air y est sec (moins de 90 %), sinon 100 %
        d = np.where(su & (np.abs(A[:, 2] - A[i, 2]) <= 300), np.hypot(*(K - K[i]).T), 99.)
        j = int(np.argmin(d))
        if d[j] < 15 and A[j, 5] < 90: A[i, 3] = tw(A[i, 4], A[j, 5])
    froid = A[:, 3] <= .3; neige = froid.copy()
    for i in np.nonzero(~froid & (A[:, 3] <= .7))[0]:
        dz = A[:, 2] - A[i, 2]; d = np.hypot(*(K - K[i]).T); neige[i] = bool(np.any(froid & (dz >= 150) & (dz <= 700) & (d < 15)))
    pluie = A[:, 3] >= 1.4
    if not neige.any(): return None, 0
    w, h = MI; lo, la = grille(w, h); z = relief(w, h); Px, Py = (lo * 111.2 * math.cos(math.radians(46.5))), la * 111.2
    Ws, Ls, Wr = np.zeros((h, w)), np.zeros((h, w)), np.zeros((h, w))
    def fen(i):   # fenêtre de la grille à moins de 15 km de la station i (lignes, colonnes) et distances (km)
        c = (A[i, 1] - LON0) / DLON * w; r = (Y1 - my(A[i, 0])) / DY * h; n = 15 / (111.2 * math.cos(math.radians(A[i, 0])) * DLON / w) + 2
        r0, r1, c0, c1 = max(0, int(r - n)), min(h, int(r + n) + 1), max(0, int(c - n)), min(w, int(c + n) + 1)
        return (slice(r0, r1), slice(c0, c1)), np.hypot(Px[r0:r1, c0:c1] - K[i, 0], Py[r0:r1, c0:c1] - K[i, 1])
    Ls[:] = 9e9
    for i in np.nonzero(neige)[0]:   # limite : la plus basse des stations en neige à moins de 15 km (une moyenne la remontait : 19/12 à 23 h 35, Saint-Pierre-de-
        # Chartreuse, 891 m, restait en pluie parce que le Col de Porte (1 325 m) et Saint-Hilaire Nivose (1 756 m) tiraient la limite au-dessus du village)
        q, d = fen(i); g = np.where(d < 15, np.exp(-(d / 6) ** 2), 0); Ws[q] += g; Ls[q] = np.where(d < 15, np.minimum(Ls[q], A[i, 2] - 100), Ls[q])
    L = Ls
    # plancher des stations sous la pluie (19/12, Raph : Saint-Hilaire, 990 m, pluie à 2,9 °C, passait en neige à 6 km de Saint-Pierre-les-Egaux) : près d'une
    # station où il pleut, la limite ne descend pas sous son altitude + 100 m, plus 150 m par degré de thermomètre mouillé au-delà de 0,7 °C (600 m au plus ; 20/12, Raph : Saint-Hilaire à 2,9 °C -> limite vers 1 300 m) ; plancher plein jusqu’à 4 km, puis 300 m plus bas par km
    # aussi les stations « entre deux » (thermomètre mouillé au-dessus de 0,7 °C sans être en neige : pluie et neige mêlées probables ; 20/12, Raph : Saint-Pancrasse,
    # 992 m, en neige à côté de Saint-Hilaire à 1,4 °C) : la neige franche n'y descend pas, plancher à leur altitude + 50 m au moins
    for i in np.nonzero(~neige & (A[:, 3] > .7))[0]:
        q, d = fen(i); L[q] = np.maximum(L[q], np.where(d < 12, A[i, 2] + min(600., max(50., (A[i, 3] - .7) * 150)) - np.maximum(0, d - 4) * 300, -9e9))
    for i in np.nonzero(pluie)[0]:
        q, d = fen(i); Wr[q] += np.where((d < 15) & (A[i, 2] >= L[q] - 50), np.exp(-(d / 6) ** 2), 0)
    fr = Ws / np.maximum(Ws + Wr, 1e-9); part = np.clip((fr - .4) / .2, 0, 1) * np.clip(Ws / .2, 0, 1) * np.clip((z - L) / 100 + .5, 0, 1)
    img = np.zeros((h, w, 3), 'u1'); img[..., 1] = np.round(part * 255)
    return img, int(neige.sum())

def main():
    t0 = time.time(); fo = os.environ.get('OBS_FRAIS', f'{D}/obs.json')
    o = json.load(open(fo, encoding='utf-8'))
    img, ps, vt = temperature(o); ecrit_webp(f'{D}/obsc_t.webp', img); nt = len(ps)
    res = {'t': o['t'], 'emp': emprise.L, 'nt': nt, 'verif_t': [round(vt[0], 2), round(vt[1], 2)],
           'methode': 'moyenne des stations voisines pondérée par la distance (18 km) et l’écart d’altitude (120 m), −6,5 °C/km pour ramener chaque relevé à l’altitude du terrain'}
    try:   # neige vue par les stations (neige_obs) : obsc_ne.webp, seulement s'il y en a quelque part
        ne, nn = neige_obs(o)
        ok = ne is not None and bool(ne[..., 1].any())
        if ok: ecrit_webp(f'{D}/obsc_ne.webp', ne); res['ne'] = {'t': o['t'], 'n': nn}
        # historique heure par heure (20/12, Raph : la neige des stations restait figée sur les 75 dernières minutes de l'animation) : pour chaque heure UTC,
        # le dernier calcul de l'heure, en demi-résolution (750 x 469, vert seul), obsc_ne_hHH.webp (24 noms fixes, réécrits en boucle) ; obsc_ne.json garde
        # les 5 dernières heures (h : [[heure du relevé, fichier ou null s'il ne neigeait nulle part]]). La page fond d'une heure à l'autre.
        hh = o['t'][11:13]; nom = f'obsc_ne_h{hh}.webp'
        if ok:
            from PIL import Image
            Image.fromarray(ne).resize((MI[0] // 2, (MI[1] + 1) // 2), Image.BOX).save(f'{D}/{nom}', 'WEBP', lossless=True, quality=100, method=4)
        try: H = json.load(open(f'{D}/obsc_ne.json', encoding='utf-8')); H = H.get('h') or [] if emprise.meme(H) else []
        except Exception: H = []
        H = [x for x in H if isinstance(x, list) and len(x) == 2 and x[0][:13] != o['t'][:13]] + [[o['t'], nom if ok else None]]
        tob = dt.datetime.fromisoformat(o['t'].replace('Z', '+00:00')); H = sorted(x for x in H if (tob - dt.datetime.fromisoformat(x[0].replace('Z', '+00:00'))).total_seconds() < 5.5 * 3600)[-6:]   # (pas t0 : chronomètre de main)
        json.dump({'t': o['t'], 'emp': emprise.L, 'ne': nn if ok else 0, 'h': H}, open(f'{D}/obsc_ne.json', 'w'), separators=(',', ':'))   # lu par site/carte.js (chargeNeo)
    except Exception as e: print('neige des stations non calculée :', repr(e)[:200])
    fh, fst = os.environ.get('OBS_HORAIRE', 'obs/dernieres.json.gz'), os.environ.get('OBS_STATIONS', 'obs/stations.csv')
    if not os.path.exists(fst) and os.path.exists(f'{D}/stations.csv'): fst = f'{D}/stations.csv'   # copie gardée par obs_frais.py
    V = vents_frais(o); tv = o['t']
    if len(V) < 100 and os.path.exists(fh) and os.path.exists(fst): tv, V = vents_horaires(fh, fst)
    if len(V) >= 100:
        pl, vv = vent(V); ecrit_webp(f'{D}/obsc_v.webp', pl)
        res.update(tv=tv, nv=len(V), verif_v=[round(vv[0], 1), round(vv[1], 1)])
    # toutes les stations et les six paramètres (étiquettes, fiche, classement) ; aplats du mini et du maxi
    try:
        if os.path.exists(fst):
            ob, oh, ch = releves(o, fh, fst)
            for k, (a, b, c, d) in ch.items(): ecrit_webp(f'{D}/obsc_{k}.webp', carte_t(a, b, c, d)); ob[k + 'i'] = 1
            if oh['h']: json.dump(oh, open(f'{D}/obsh.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            res.update(ob)
        else: print('cartes observées : pas de liste des stations', fst)
    except Exception as e: print('relevés détaillés non mis à jour :', repr(e)[:300])
    json.dump(res, open(f'{D}/obsc.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    j = res.get('jour', {})
    print('cartes observées :', nt, 'stations de température (', o['t'], ', erreur entre stations', [round(x, 2) for x in vt], ')', res.get('nv', 0), 'de vent (', res.get('tv'), ')',
          len(res.get('st', [])), 'stations en tout, jour', j.get('debut'), '->', j.get('fin'), '(hier)' if j.get('hier') else '', j.get('heures'), 'relevés horaires,',
          res.get('rafales', 0), 'stations avec rafale,', round(time.time() - t0), 's')

if __name__ == '__main__':
    if sys.argv[1:2] == ['--hypso']: hypso(sys.argv[2] if len(sys.argv) > 2 else os.path.join(ICI, '..', 'site', 'img', 'hypso.webp')); sys.exit(0)
    try: main()
    except Exception as e: print('cartes observées non mises à jour :', repr(e)[:300])
    sys.exit(0)
