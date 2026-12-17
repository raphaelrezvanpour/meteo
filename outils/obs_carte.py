"""Cartes observées (couches Température et Vent de « En direct », mode Observé) : champs continus tirés des relevés des stations Météo-France.
Entrées :
  - radar/obs.json (outils/obs_frais.py, pas de 6 min) : température (5e valeur) ; vent (10e et 4e valeurs à partir de la 9e : voir obs_frais.plus) s'il y a la direction ;
  - à défaut de direction du vent dans obs.json : obs/dernieres.json.gz (outils/observations.py, paquet horaire : dd, ff) + obs/stations.csv (altitude, nom).
Sorties (dans RADAR_DIR, radar/ par défaut), recopiées dans d/ par la publication :
  - obsc_t.webp : 1500 x 938, même grille et même codage que les cartes de température (rouge = (t + 25) x 3,6), vert = part mesurée (255 près d'une station, 0 sans station à moins de 50 km) ;
  - obsc_v.webp : 3 panneaux de 1200 x 750 empilés, même codage que les cartes de vent (vitesse x 1,25 ; composantes est et nord + 128, en km/h), vert du 1er panneau = part mesurée ;
  - obsc.json : heures des relevés (t : paquet 6 min, th : dernier relevé horaire, tv : vent), nombre de stations, erreur constatée entre les stations, méthode,
    st : toutes les stations [nom, lat, lon, alt, principale] (paquet 6 min et relevés horaires réunis), id : leurs identifiants Météo-France,
    c : valeurs par station, dans l'ordre de st (null = non mesuré) : t, u (humidité %), td (point de rosée, Magnus) du paquet 6 min ; tn (mini 18 h -> 6 h UTC), tx (maxi 6 h -> 18 h UTC),
        r24 (pluie des 24 relevés horaires), rj (pluie depuis minuit, heure de Paris), ff, dd (vent moyen km/h et direction du dernier relevé horaire) ;
    per : période de chaque calcul [début, fin, heures lues, heures attendues] ; ski : neige déclarée par les stations de ski (skiradar.json) [nom, lat, lon, alt bas, alt haut, cm bas, cm haut, relevé, fiche, source, poste, altitude du poste] ;
    tni, txi : aplats du mini et du maxi présents ; film : [largeur, hauteur, colonnes] de la planche des aplats horaires ;
  - obsc_tn.webp, obsc_tx.webp : aplats du mini de la nuit et du maxi du jour (codage de obsc_t.webp) ;
  - obsh.json : 24 derniers relevés horaires par station (h : heures ; t °C, r pluie mm, u %, f vent km/h, d direction °), pour la fiche station et le film ;
  - obsh_t.webp : aplats de température des 24 heures, planche de 4 x 6 images de 480 x 300 (codage de obsc_t.webp).
  Fond de relief de la carte « Observé » : python3 outils/obs_carte.py --hypso (site/img/hypso.webp, à refaire seulement si relief_carte.npz change).
  Entrées facultatives : OBS_HORAIRE (obs/dernieres.json.gz), OBS_STATIONS (obs/stations.csv), OBS_SKI (RADAR_DIR/skiradar.json).
Méthode (choisie par validation croisée, chaque station retirée puis prédite par les autres ; voir --verif) :
  chaque point de la carte prend la moyenne des stations voisines, pondérée par la distance (gaussienne, 18 km) ET par l'écart d'altitude (gaussienne, 120 m),
  chaque relevé ramené à l'altitude du point avec −6,5 °C/km. Les fonds de vallée prennent ainsi les stations de fond de vallée, les versants celles des versants :
  les inversions de température (vallée froide, versants doux) sont respectées, ce que ne fait pas une simple correction à −6,5 °C/km. Au-dessus de la station
  la plus haute, la température décroît de 6,5 °C/km. Puis petit recalage pour que la carte redonne exactement la valeur mesurée au pied de chaque station.
Relief : outils/relief_carte.npz (le même que pour la pluie ou neige d'AROME-PI). Rien n'est dessiné sur la mer ni loin des stations (part mesurée nulle).
Ne fait jamais échouer le passage du radar."""
import datetime as dt, gzip, io, csv, json, math, os, sys, time
import numpy as np

D = os.environ.get('RADAR_DIR', 'radar')
ICI = os.path.dirname(os.path.abspath(__file__))
LON0, DLON, LAT0 = -12.6, 22.5, 51.5
my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
Y1, DY = float(my(LAT0)), 14.0625
GAMMA = -.0065                          # °C par mètre (atmosphère standard)
ST = dict(sh=18., sz=120., plein=25., zero=50.)   # température : portée horizontale (km), verticale (m), part mesurée pleine jusqu'à 25 km, nulle à 50 km
SV = dict(sh=15., sz=150., plein=20., zero=40.)   # vent : plus local

def relief(w, h):
    from PIL import Image
    e = np.load(os.path.join(ICI, 'relief_carte.npz'))['e'].astype('f4')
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
    S = [s for s in o['s'] if s[3] is not None and s[4] is not None and 41 < s[1] < 51.6 and -5.6 < s[2] < 10.2]
    sla, slo, sz, t = (np.array([s[i] for s in S], 'f8') for i in (1, 2, 3, 4))
    w, h = 1500, 938; lo, la = grille(w, h); z = relief(w, h)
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
        g = next((x[c] for c in ('fxi10', 'fxi', 'raf10', 'fxy') if x.get(c) is not None), None)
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
    w, h = 1200, 750; lo, la = grille(w, h); z = relief(w, h)
    X, cov = champ(sla, slo, sz, np.c_[ff, u, v], la, lo, z, P, 0.)
    X = np.nan_to_num(X, nan=0.); X[..., 0] = np.maximum(X[..., 0], 0)
    p0 = np.zeros((h, w, 3), 'u1'); p0[..., 0] = np.clip(np.round(X[..., 0] * 1.25), 0, 255); p0[..., 1] = np.round(cov * 255)
    pu = np.zeros((h, w, 3), 'u1'); pu[..., 0] = np.clip(np.round(X[..., 1] * cov + 128), 0, 255)
    pv = np.zeros((h, w, 3), 'u1'); pv[..., 0] = np.clip(np.round(X[..., 2] * cov + 128), 0, 255)
    return [p0, pu, pv], verif(sla, slo, sz, ff, P, 0.)

# ---- relevés de toutes les stations pour la carte « Observé » (étiquettes, fiche station, classement, film des 24 dernières heures)
HEURES = 24

def magnus(t, u):
    """Point de rosée (°C) d'après la température (°C) et l'humidité relative (%) mesurées (formule de Magnus, coefficients de Sonntag)."""
    if t is None or u is None or u <= 0: return None
    g = math.log(min(u, 100) / 100) + 17.62 * t / (243.12 + t)
    return round(243.12 * g / (17.62 - g), 1)

def horaire(fobs):
    """Relevés horaires (obs/dernieres.json.gz) : {id: {iso: relevé}}, et la liste des 24 dernières heures (iso)."""
    L = json.load(gzip.open(fobs, 'rt')); par = {}
    for x in L:
        if x.get('lat') is None: continue
        par.setdefault(str(x['geo_id_insee']), {})[x['validity_time']] = x
    hs = sorted({x['validity_time'] for x in L}); tmax = hs[-1] if hs else None
    if not tmax: return {}, []
    t1 = dt.datetime.fromisoformat(tmax.replace('Z', '+00:00'))
    H = [(t1 - dt.timedelta(hours=HEURES - 1 - i)).strftime('%Y-%m-%dT%H:%M:%SZ') for i in range(HEURES)]
    return par, H

def releves(o, fobs, fst, fski=None):
    """Toutes les stations (paquet 6 min + relevés horaires), valeurs actuelles, mini de la nuit, maxi du jour, pluie, séries des 24 dernières heures.
    Renvoie (obsc : dict ajouté à obsc.json, obsh : dict écrit dans obsh.json, champs : {nom: (sla, slo, sz, val)} pour les aplats)."""
    sys.path.insert(0, ICI); import nomsta
    meta = {}
    for r in csv.reader(io.StringIO(open(fst, 'rb').read().decode('utf-8', 'replace')), delimiter=';'):
        try: meta[r[0].strip()] = (r[2], float(r[3]), float(r[4]), float(r[5]))
        except (ValueError, IndexError): pass
    par, H = horaire(fobs) if fobs and os.path.exists(fobs) else ({}, [])
    C = nomsta.communes(os.path.join(ICI, '..', 'site', 'communes.json'))
    # stations du paquet 6 min (nom déjà lisible, pas d'identifiant) rapprochées de la liste Météo-France par la position (moins de 300 m)
    from scipy.spatial import cKDTree
    ids = sorted(k for k in meta if not nomsta.exclue(meta[k][0])); P = np.array([[meta[k][1], meta[k][2]] for k in ids]); tr = cKDTree(P)
    St = {}   # id -> [nom, lat, lon, alt]
    six = {}  # id -> relevé 6 min
    for s in o['s']:
        if s[3] is None or not (41 < s[1] < 51.6 and -5.6 < s[2] < 10.2): continue
        d, i = tr.query([s[1], s[2]]); k = ids[i] if d < .003 else 'x' + s[0]
        St[k] = [s[0], s[1], s[2], round(s[3])]; six[k] = s
    for k, rel in par.items():
        if k in St or k not in meta or nomsta.exclue(meta[k][0]): continue
        if not any(h in rel for h in H): continue
        n, la, lo, al = meta[k]
        if not (41 < la < 51.6 and -5.6 < lo < 10.2): continue
        St[k] = [nomsta.nom_station(n, k, C) or k.title(), round(la, 4), round(lo, 4), round(al)]
    K = sorted(St, key=lambda k: St[k][0]); N = len(K)
    v6 = lambda k, j: (six[k][j] if k in six and len(six[k]) > j else None)
    hv = lambda k, h, c: (par.get(k, {}).get(h) or {}).get(c)
    t_now = [v6(k, 4) for k in K]; u_now = [v6(k, 7) for k in K]
    td_now = [magnus(a, b) for a, b in zip(t_now, u_now)]
    # séries horaires (24 dernières heures) : température, pluie de l'heure, humidité, vent moyen et direction
    ser = {c: [[hv(k, h, c) for h in H] for k in K] for c in ('t', 'rr1', 'u', 'ff', 'dd')}
    T = [[None if x is None else round(x - 273.15, 1) for x in r] for r in ser['t']]
    R = [[None if x is None else round(x, 1) for x in r] for r in ser['rr1']]
    U = [[None if x is None else int(round(x)) for x in r] for r in ser['u']]
    F = [[None if x is None else int(round(x * 3.6)) for x in r] for r in ser['ff']]
    D = [[None if x is None else int(round(x)) % 360 for x in r] for r in ser['dd']]
    for i in range(N):   # direction sans vitesse ou l'inverse : rien
        for j in range(len(H)):
            if F[i][j] is None or D[i][j] is None: F[i][j] = D[i][j] = None
    per = {}
    def fen(a, b):   # heures (UTC) de la série dans [a, b]
        return [j for j, h in enumerate(H) if a <= h <= b]
    def ext(a, b, f):   # extrême des relevés horaires de température entre a et b (UTC, bornes comprises), s'il ne manque pas plus d'une heure
        d0 = dt.datetime.fromisoformat(a.replace('Z', '+00:00')); n = int((dt.datetime.fromisoformat(b.replace('Z', '+00:00')) - d0).total_seconds() // 3600) + 1
        hh = [(d0 + dt.timedelta(hours=i)).strftime('%Y-%m-%dT%H:%M:%SZ') for i in range(n)]; out = []
        for k in K:
            v = [hv(k, h, 't') for h in hh]; v = [x - 273.15 for x in v if x is not None]
            out.append(round(f(v), 1) if len(v) >= n - 1 else None)
        return out, n
    if H:
        t1 = dt.datetime.fromisoformat(H[-1].replace('Z', '+00:00')); iso = lambda d: d.strftime('%Y-%m-%dT%H:%M:%SZ')
        # mini de la nuit : 18 h UTC la veille -> 6 h UTC (fenêtre de Météo-France pour le minimum), dernière nuit finie ; maxi du jour : 6 h -> 18 h UTC, journée en cours
        f6 = t1.replace(hour=6, minute=0, second=0); f6 = f6 if f6 <= t1 else f6 - dt.timedelta(days=1)
        tn, n = ext(iso(f6 - dt.timedelta(hours=12)), iso(f6), min); per['tn'] = [iso(f6 - dt.timedelta(hours=12)), iso(f6), n, 13]
        d6 = f6; fx = min(t1, d6 + dt.timedelta(hours=12))
        tx, n = ext(iso(d6), iso(fx), max); per['tx'] = [iso(d6), iso(fx), n, 13]
        # pluie : 24 dernières heures (toutes les heures présentes), depuis minuit heure de Paris (l'heure qui finit à 0 h 00 + 1 h, soit 23 h UTC la veille en hiver)
        def somme(js):
            return [round(sum(r[j] for j in js), 1) if all(r[j] is not None for j in js) else None for r in R]
        r24 = somme(range(len(H))); per['r24'] = [H[0], H[-1], len(H), 24]
        try:
            from zoneinfo import ZoneInfo; pa = t1.astimezone(ZoneInfo('Europe/Paris'))
        except Exception: pa = t1 + dt.timedelta(hours=1)
        minuit = pa.replace(hour=0, minute=0, second=0).astimezone(dt.timezone.utc)
        jj = [j for j, h in enumerate(H) if h > iso(minuit)]; rj = somme(jj); per['rj'] = [iso(minuit), H[-1], len(jj), len(jj)]
    else: tn = tx = r24 = rj = [None] * N
    # vent : dernier relevé horaire avec direction (ou le paquet 6 min, s'il donne la direction)
    ff = [F[i][-1] if H else None for i in range(N)]; dd = [D[i][-1] if H else None for i in range(N)]; tv = H[-1] if H else None
    if sum(1 for k in K if v6(k, 9) is not None and v6(k, 8) is not None) >= 100:
        ff = [None if v6(k, 9) is None or v6(k, 8) is None else int(round(v6(k, 8) * 3.6)) for k in K]; dd = [v6(k, 9) for k in K]; tv = o['t']
    prio = [1 if (k in six and len(six[k]) > 6) else 0 for k in K]   # station principale (mesure aussi l'humidité, le vent…), montrée d'abord à faible zoom
    obsc = {'st': [St[k] + [p] for k, p in zip(K, prio)], 'id': K, 'th': H[-1][:16] + 'Z' if H else None, 'tv': tv[:16] + 'Z' if tv else None,
            'c': {'t': t_now, 'u': u_now, 'td': td_now, 'tn': tn, 'tx': tx, 'ff': ff, 'dd': dd, 'r24': r24, 'rj': rj},
            'per': {k: [v[0][:16] + 'Z', v[1][:16] + 'Z', v[2], v[3]] for k, v in per.items()}}
    # stations de ski : hauteurs de neige déclarées (skiradar.fr), si le fichier est là
    if fski and os.path.exists(fski):
        try:
            sk = json.load(open(fski, encoding='utf-8'))
            obsc['ski'] = [[s['n'], s['la'], s['lo'], s.get('ab'), s.get('as'), s.get('nb'), s.get('nh'), (s.get('rl') or '')[:16], s.get('u'), s.get('src'), s.get('po2'), s.get('pz')]
                           for s in sk.get('s', []) if s.get('la') is not None and (s.get('nb') is not None or s.get('nh') is not None)]
            obsc['ski_t'] = sk.get('t')
        except Exception as e: print('neige des stations de ski non lue :', repr(e)[:200])
    obsh = {'h': [h[:16] + 'Z' for h in H], 't': T, 'r': R, 'u': U, 'f': F, 'd': D}
    # aplats supplémentaires : mini de la nuit et maxi du jour, même méthode que la température
    arr = lambda col: [i for i, v in enumerate(col) if v is not None]
    champs = {}
    for nom, col in (('tn', tn), ('tx', tx)):
        ii = arr(col)
        if len(ii) >= 200: champs[nom] = (np.array([St[K[i]][1] for i in ii]), np.array([St[K[i]][2] for i in ii]), np.array([St[K[i]][3] for i in ii], 'f8'), np.array([col[i] for i in ii], 'f8'))
    return obsc, obsh, champs, T, K, St

def carte_t(sla, slo, sz, val, w=1500, h=938, P=ST):
    lo, la = grille(w, h); z = relief(w, h)
    X, cov = champ(sla, slo, sz, val, la, lo, z, P, GAMMA)
    img = np.zeros((h, w, 3), 'u1'); img[..., 0] = np.clip(np.round((np.nan_to_num(X, nan=0) + 25) * 3.6), 0, 255); img[..., 1] = np.round(cov * 255)
    return img

def film_t(T, K, St, w=480, h=300):
    """Aplats de température des 24 dernières heures, en planche de 4 colonnes x 6 lignes (480 x 300 chacun), même codage que obsc_t.webp."""
    n = len(T[0]) if T else 0; cols = 4; rows = (n + cols - 1) // cols
    out = np.zeros((rows * h, cols * w, 3), 'u1')
    for j in range(n):
        ii = [i for i in range(len(K)) if T[i][j] is not None]
        if len(ii) < 200: continue
        im = carte_t(np.array([St[K[i]][1] for i in ii]), np.array([St[K[i]][2] for i in ii]), np.array([St[K[i]][3] for i in ii], 'f8'), np.array([T[i][j] for i in ii], 'f8'), w, h)
        out[(j // cols) * h:(j // cols + 1) * h, (j % cols) * w:(j % cols + 1) * w] = im
    return out

def hypso(dest):
    """Fond de relief de la carte « Observé » (site/img/hypso.webp) : altitude du terrain (relief_carte.npz) en niveaux de gris, 18,4 m par niveau (0 à 4 700 m), 1500 x 938."""
    a = relief(1500, 938); ecrit_webp(dest, np.repeat(np.clip(np.round(a / 4700 * 255), 0, 255)[..., None], 3, 2))

def main():
    t0 = time.time(); fo = os.environ.get('OBS_FRAIS', f'{D}/obs.json')
    o = json.load(open(fo, encoding='utf-8'))
    img, ps, vt = temperature(o); ecrit_webp(f'{D}/obsc_t.webp', img); nt = len(ps)
    res = {'t': o['t'], 'nt': nt, 's': ps, 'verif_t': [round(vt[0], 2), round(vt[1], 2)],
           'methode': 'moyenne des stations voisines pondérée par la distance (18 km) et l’écart d’altitude (120 m), −6,5 °C/km pour ramener chaque relevé à l’altitude du terrain'}
    V = vents_frais(o); tv = o['t']
    if len(V) < 100 and os.path.exists(os.environ.get('OBS_HORAIRE', 'obs/dernieres.json.gz')):
        tv, V = vents_horaires(os.environ.get('OBS_HORAIRE', 'obs/dernieres.json.gz'), os.environ.get('OBS_STATIONS', 'obs/stations.csv'))
    if len(V) >= 100:
        pl, vv = vent(V); ecrit_webp(f'{D}/obsc_v.webp', pl)
        res.update(tv=tv, nv=len(V), verif_v=[round(vv[0], 1), round(vv[1], 1)], v=sorted(V, key=lambda s: s[0]))
    # toutes les stations et tous les paramètres (étiquettes, fiche, classement, film) ; aplats du mini et du maxi ; film des aplats de température
    try:
        fst = os.environ.get('OBS_STATIONS', 'obs/stations.csv')
        if os.path.exists(fst):
            ob, oh, ch, T, K, St = releves(o, os.environ.get('OBS_HORAIRE', 'obs/dernieres.json.gz'), fst, os.environ.get('OBS_SKI', f'{D}/skiradar.json'))
            for k, (a, b, c, d) in ch.items(): ecrit_webp(f'{D}/obsc_{k}.webp', carte_t(a, b, c, d)); ob[k + 'i'] = 1
            if oh['h']:
                ab = time.time(); ecrit_webp(f'{D}/obsh_t.webp', film_t(T, K, St)); ob['film'] = [480, 300, 4]; print('film des aplats :', round(time.time() - ab), 's')
                json.dump(oh, open(f'{D}/obsh.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            res.update(ob); res.pop('s', None); res.pop('v', None)   # anciennes listes (s, v) remplacées par st et c
    except Exception as e: print('relevés détaillés non mis à jour :', repr(e)[:300])
    json.dump(res, open(f'{D}/obsc.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('cartes observées :', nt, 'stations de température (', o['t'], ', erreur entre stations', vt, ')', res.get('nv', 0), 'de vent (', res.get('tv'), ')', len(res.get('st', [])), 'stations en tout', round(time.time() - t0), 's')

if __name__ == '__main__':
    if sys.argv[1:2] == ['--hypso']: hypso(sys.argv[2] if len(sys.argv) > 2 else os.path.join(ICI, '..', 'site', 'img', 'hypso.webp')); sys.exit(0)
    try: main()
    except Exception as e: print('cartes observées non mises à jour :', repr(e)[:300])
    sys.exit(0)
