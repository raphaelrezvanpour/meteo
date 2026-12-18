"""ICON-CH2 (MeteoSwiss, maille de 2 km, 120 h, runs de 00, 06, 12 et 18 UTC) aux points, pour le mélange des jours de J+2 à J+4.

Étude du 17/12 (branche etude-icon-fin, retro/jours/resultats.md ; scripts etude-icon-fin/retro_s3.py et retro_jours.py de main) : ajouté au mélange
des jours, ICON-CH2 améliore le maxi, le mini et la pluie de J+2 à J+4 (maxi J+4 1,63 -> 1,52 °C ; Alpes, pluie oui / non 76,6 -> 80,1 %), mieux à
35 % qu'à 20 %. Intégration préparée à la demande de Raph (à lui montrer avant toute mise en ligne) ; ICH2=0 dans l'environnement la coupe (modeles.py).

Source : fichiers OUVERTS d'Open-Meteo sur AWS (bucket public « openmeteo », licence CC BY 4.0, usage commercial permis), PAS leur API gratuite
(usage commercial interdit). Mention : « MeteoSwiss, via les données ouvertes d'Open-Meteo (CC BY 4.0) ».
  data_run/meteoswiss_icon_ch2/AAAA/MM/JJ/HHMMZ/<variable>.om   (temperature_2m [ny, nx, nt] ; precipitation [ny, nx, nt - 1] : pas de premier pas)
  data_run/.../meta.json                                         (valid_times : instants des pas)
  data/meteoswiss_icon_ch2/static/HSURF.om                       (relief du modèle [ny, nx], pour ramener la température à l'altitude d'AROME)
Grille tournée (copiée du code source d'Open-Meteo, Sources/App/MeteoSwiss/*Domain*.swift, comme retro_s3.GRILLES) : 545 x 353 points, 0,02°,
origine (-6,46 ; -4,06) en degrés tournés, pôle tourné à 43° N, 190° E. Point de grille le plus proche (findPointXy d'Open-Meteo).

Lecture : dernier run complet (fichiers présents, au moins 97 pas), un seul téléchargement par fichier (quelques dizaines de Mo, une requête),
puis le BLOC de la grille qui contient les points (la France de l'est), lu d'un coup ; les points sont pris dans ce bloc. Fichier trop gros
(ICH2_MAX_MO) : lecture partielle du bloc par plages d'octets (omfiles + fsspec). Pas d'heures avant maintenant + 12 h (J+2 commence au plus tôt
21 h après la collecte) : moins de mémoire.

Sortie (même forme que modeles.icon_eu, pour que vers() et cumul() du mélange servent telles quelles) :
  dict(run, oro, h, t={h: °C}, tp={h: pluie cumulée depuis la première heure lue}, bord=distance au bord du domaine utile (km), fichiers)
  valeurs NaN hors du domaine. Essais hors ligne : ICH2_DEPOT=<dossier local> (faux dépôt, même arborescence), voir outils/ich2_test.py.

Lecture directe chez MeteoSwiss (18/12) : le 18/12, le run de 12 UTC n'était toujours pas dans la copie Open-Meteo à 17 h 39 UTC (la veille : 15 h 04),
alors que MeteoSwiss l'avait publié en entier vers 15 h 11 (heures mesurées : outils/fraicheur_mesure.py heures). MeteoSwiss publie ICON-CH2-EPS en
données ouvertes (STAC https://data.geo.admin.ch/api/stac/v1, collection ch.meteoschweiz.ogd-forecasting-icon-ch2 ; licence « CC-BY », MeteoSwiss
producteur et concédant ; mention : « Source : MétéoSuisse (MeteoSwiss), données ouvertes, CC BY 4.0 ») : un fichier GRIB2 par variable, par échéance
horaire (0 à 120 h) et par run, membre de contrôle (forecast:perturbed = false) à part des 20 membres perturbés ; grille NATIVE d'ICON (283 876
triangles, ~2,2 km), coordonnées et relief dans le fichier de constantes horizontales de la collection (tlat, tlon, h au sol) ; liens signés
(rgw.cscs.ch), valables quelques heures, éléments gardés 24 h. lire_meteoswiss() lit T_2M, TOT_PREC (cumul depuis le run), HZEROCL (iso 0, m)
et SNOW_GSP (neige de grande échelle, cumul ; ICON-CH2 n'a pas de neige convective publiée), maille la plus proche de chaque point (~550 fichiers de
0,57 Mo, session gardée, 16 à la fois). Mêmes sorties que lire() + 'z0' (iso 0 par pas, m au-dessus de la mer ; NaN = pas de 0 °C) et 'sn'.
lire() prend la source la plus RÉCENTE : MeteoSwiss si son run est plus récent que celui de la copie Open-Meteo (ou si celle-ci manque), sinon la copie
Open-Meteo (validée par l'étude du 17/12) ; MeteoSwiss en échec -> copie Open-Meteo. ICH2_SOURCE=meteoswiss / openmeteo : une seule des deux."""
import datetime as dt, json, math, os, tempfile, time
import numpy as np
UTC = dt.timezone.utc
MODELE = 'meteoswiss_icon_ch2'
# (nx, ny, latOrigine, lonOrigine, dx, dy, latPôle, lonPôle) : retro_s3.GRILLES['meteoswiss_icon_ch2']
GRILLE = (545, 353, -4.06, -6.46, .02, .02, 43., 190.)
PORTEE = 120          # h
PAS_MIN = 97          # pas horaires au moins (jusqu'à 96 h) pour qu'un run compte comme complet
VARS = ('temperature_2m', 'precipitation')
ISO0 = 'freezing_level_height.om'   # iso 0 (m), lu s'il est publié (vu dans les runs du 18/12, outils/village_modeles.py de la branche etude-village)
NEIGE = 'snowfall_water_equivalent.om'   # neige du modèle (mm d'eau de l'heure), lue seulement si le run la publie (non vérifié au 18/12 : voir RAPPORT neige-iso0)
log = lambda *a: print(*a, flush=True)
def maintenant():
    """Heure actuelle (UTC) ; ICH2_MAINTENANT (ISO) la remplace dans les essais hors ligne."""
    m = os.environ.get('ICH2_MAINTENANT'); return dt.datetime.fromisoformat(m) if m else dt.datetime.now(UTC)

def rot_forward(lat, lon, plat=GRILLE[6], plon=GRILLE[7]):
    """RotatedLatLonProjection.forward d'Open-Meteo (Sources/App/Domains/RotatedLatLon.swift), sur des tableaux : (x, y) en degrés tournés.
    Mêmes formules que retro_s3.rot_forward (un point à la fois)."""
    th, ph = math.radians(90 + plat), math.radians(plon); lo, la = np.radians(np.asarray(lon, 'f8')), np.radians(np.asarray(lat, 'f8'))
    x, y, z = np.cos(lo) * np.cos(la), np.sin(lo) * np.cos(la), np.sin(la)
    x2 = math.cos(th) * math.cos(ph) * x + math.cos(th) * math.sin(ph) * y + math.sin(th) * z
    y2 = -math.sin(ph) * x + math.cos(ph) * y
    z2 = -math.sin(th) * math.cos(ph) * x - math.sin(th) * math.sin(ph) * y + math.cos(th) * z
    return -np.degrees(np.arctan2(y2, x2)), -np.degrees(np.arcsin(np.clip(z2, -1., 1.)))

def points(la, lo, g=GRILLE):
    """Points de grille les plus proches (ix, iy), masque « dans la grille », et distance (km) au bord du rectangle de la grille tournée."""
    nx, ny, la0, lo0, dx, dy = g[:6]; px, py = rot_forward(la, lo, g[6], g[7])
    fx, fy = (px - lo0) / dx, (py - la0) / dy; ix, iy = np.round(fx).astype(int), np.round(fy).astype(int)
    dedans = (ix >= 0) & (ix < nx) & (iy >= 0) & (iy < ny)
    # distance au bord : en degrés tournés (près de l'équateur tourné, 1° vaut ~111 km dans les deux sens ; cos de la latitude tournée pour x)
    bx = np.minimum(fx, nx - 1 - fx) * dx * np.cos(np.radians(py)); by = np.minimum(fy, ny - 1 - fy) * dy
    return ix, iy, dedans, np.maximum(0., np.minimum(bx, by)) * 111.2

def bord_utile(Z, dx_km=2.2):
    """Distance (km) de chaque maille au bord du domaine UTILE : mailles valides (relief fini) ; le bord du rectangle compte comme un bord.
    Au cas où le domaine du modèle (grille native icosaédrique) ne remplirait pas tout le rectangle de la grille tournée."""
    from scipy.ndimage import distance_transform_edt
    ok = np.pad(np.isfinite(Z), 1, constant_values=False)
    return distance_transform_edt(ok)[1:-1, 1:-1] * dx_km

class Depot:
    """Dépôt « openmeteo » : S3 anonyme (s3fs), ou dossier local (ICH2_DEPOT, essais hors ligne : même arborescence)."""
    def __init__(s, base=None):
        base = base or os.environ.get('ICH2_DEPOT')
        if base: import fsspec; s.fs = fsspec.filesystem('file'); s.base = base.rstrip('/') + '/'
        else: import s3fs; s.fs = s3fs.S3FileSystem(anon=True, config_kwargs=dict(connect_timeout=20, read_timeout=60, retries={'max_attempts': 4})); s.base = 'openmeteo/'
        s.tmp = None
    def ls(s, p):
        try: return sorted(x.rstrip('/').split('/')[-1] for x in s.fs.ls(s.base + p, detail=False))
        except Exception: return []
    def json(s, p):
        try: return json.loads(s.fs.cat_file(s.base + p))
        except Exception as e: log('ICON-CH2 : illisible', p, repr(e)[:120]); return None
    def taille(s, p):
        try: return int(s.fs.info(s.base + p).get('size') or 0)
        except Exception: return None
    def lecteur(s, p, entier=True):
        """Lecteur omfiles : fichier téléchargé en entier (une requête) si sa taille le permet, sinon lecture partielle par plages d'octets."""
        import omfiles
        mx = float(os.environ.get('ICH2_MAX_MO', 400)) * 1e6; t = s.taille(p)
        if entier and t and t <= mx:
            s.tmp = s.tmp or tempfile.mkdtemp(prefix='ich2-'); f = os.path.join(s.tmp, p.replace('/', '_'))
            s.fs.get_file(s.base + p, f); return omfiles.OmFileReader.from_path(f)
        return omfiles.OmFileReader.from_fsspec(s.fs, s.base + p)

def instants(M, r, nt):
    """Instants des pas d'après meta.json (valid_times ; secondes Unix ou texte ISO), sinon pas horaires depuis le run (comme retro_s3.temps_du_run)."""
    vt = (M or {}).get('valid_times') or (M or {}).get('time')
    if vt and len(vt) >= nt:
        T = [dt.datetime.fromtimestamp(x, UTC) if isinstance(x, (int, float)) else dt.datetime.fromisoformat(str(x).replace('Z', '+00:00')) for x in vt]
        return [t if t.tzinfo else t.replace(tzinfo=UTC) for t in T][:nt]
    return [r + dt.timedelta(hours=i) for i in range(nt)]

def runs(D, now=None, jours=3):
    """Dossiers de run disponibles, du plus récent au plus ancien : [(heure du run, dossier)]."""
    now = now or maintenant(); L = []
    for k in range(jours):
        d = (now - dt.timedelta(days=k)).date()
        for x in D.ls(f'data_run/{MODELE}/{d:%Y/%m/%d}'):
            if len(x) == 5 and x.endswith('Z') and x[:4].isdigit():
                r = dt.datetime(d.year, d.month, d.day, int(x[:2]), int(x[2:4]), tzinfo=UTC)
                if r <= now: L.append((r, f'data_run/{MODELE}/{d:%Y/%m/%d}/{x}'))
    return sorted(L, reverse=True)

def dernier_run(D, now=None, bavard=False):
    """Dernier run complet : temperature_2m.om, precipitation.om et meta.json présents, au moins PAS_MIN instants. (run, dossier, meta) ou None."""
    for r, dos in runs(D, now)[:8]:
        fs = D.ls(dos)
        if bavard: log('ICON-CH2 : run', r.strftime('%Y-%m-%d %H UTC'), ':', len(fs), 'fichiers :', ', '.join(fs))
        if not all(f'{v}.om' in fs for v in VARS) or 'meta.json' not in fs: continue
        M = D.json(dos + '/meta.json') or {}; vt = M.get('valid_times') or M.get('time') or []
        if vt and len(vt) < PAS_MIN: continue
        return r, dos, M
    return None

def sonde(now=None):
    """Pour parallele.py sonde : run que lire() prendrait (clé du cache) : le plus récent de MeteoSwiss et de la copie Open-Meteo (voir lire)."""
    src = os.environ.get('ICH2_SOURCE', '').strip().lower(); rm = ro = None
    if os.environ.get('ICH2_DEPOT'): src = 'openmeteo'   # essais hors ligne (faux dépôt) : copie Open-Meteo seulement, comme lire()
    if src != 'openmeteo':
        try: import sondes; rm = sondes.ch2_meteoswiss(now)
        except Exception as e: log('ICON-CH2 MeteoSwiss : sonde en échec :', repr(e)[:150])
    if src != 'meteoswiss':
        D = Depot(); R = dernier_run(D, now, bavard=True); ro = R[0] if R else None
        if R:   # forme des fichiers du run (journal du premier vrai passage, et essai hors ligne)
            r, dos, M = R; log('ICON-CH2 : run retenu', dos, '; meta.json :', {k: (v if not isinstance(v, list) else f'liste de {len(v)}') for k, v in M.items()})
            for v in VARS:
                try: L = D.lecteur(f'{dos}/{v}.om', entier=False); log('  ', v, 'forme', L.shape, 'blocs', getattr(L, 'chunks', None), 'taille', round((D.taille(f'{dos}/{v}.om') or 0) / 1e6, 1), 'Mo')
                except Exception as e: log('  ', v, 'illisible :', repr(e)[:150])
    log('ICON-CH2 : MeteoSwiss', rm.strftime('%d/%m %H UTC') if rm else '—', '; copie Open-Meteo', ro.strftime('%d/%m %H UTC') if ro else '—')
    L = [r for r in (rm, ro) if r]
    if not L: log('ICON-CH2 : aucun run complet trouvé'); return None
    return max(L)

# ---------------- lecture directe chez MeteoSwiss (STAC data.geo.admin.ch), voir l'en-tête
MS_VARS = dict(t='T_2M', tp='TOT_PREC', z0='HZEROCL', sn='SNOW_GSP')
def ms_liens(r, v):
    """Liens (signés) des fichiers du membre de contrôle d'une variable pour le run r : {échéance (h): lien}. Pages suivantes : corps fusionné (merge)."""
    import sondes, re as _re
    q = {'collections': [sondes.COL_CH2], 'limit': 100, 'forecast:reference_datetime': r.strftime('%Y-%m-%dT%H:00:00Z'), 'forecast:variable': v, 'forecast:perturbed': False}
    S = sondes.session(); J = S.post(f'{sondes.STAC}/search', json=q, timeout=30).json(); L = {}
    for _ in range(10):
        for x in J.get('features') or []:
            m = _re.match(r'P(\d+)DT(\d+)H', x['properties'].get('forecast:horizon', ''))
            a = next(iter(x.get('assets', {}).values()), None)
            if m and a: L[int(m.group(1)) * 24 + int(m.group(2))] = a['href']
        nx = [l for l in J.get('links', []) if l.get('rel') == 'next']
        if not nx: break
        l = nx[0]; body = {**q, **(l.get('body') or {})} if l.get('merge') else l.get('body')
        J = S.request(l.get('method', 'GET'), l['href'], json=body, timeout=30).json()
    return L
def ms_grille():
    """Constantes horizontales de la collection : latitudes, longitudes (centres des triangles, °) et relief (m), en float64 / float32."""
    import sondes, eccodes as ec
    c = sondes.session().get(f'{sondes.STAC}/collections/{sondes.COL_CH2}', timeout=30).json()
    u = next(a['href'] for k, a in c['assets'].items() if k.startswith('horizontal_constants') and k.endswith('.grib2'))
    b = sondes.session().get(u, timeout=120).content; o = {}; f = tempfile.NamedTemporaryFile(suffix='.grib2', delete=False); f.write(b); f.close()
    with open(f.name, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = ec.codes_get(g, 'shortName'); s_ = ec.codes_get(g, 'typeOfFirstFixedSurface')
            if k in ('tlat', 'tlon') or (k == 'h' and str(s_) == 'sfc'): o[k] = ec.codes_get_values(g)
            ec.codes_release(g)
    os.remove(f.name)
    if not all(k in o for k in ('tlat', 'tlon', 'h')): raise RuntimeError(f'ICON-CH2 MeteoSwiss : constantes incomplètes {sorted(o)}')
    return o['tlat'], o['tlon'], o['h'].astype('f4')
def ms_bord(cla, clo, la, lo, pas=.02):
    """Distance (km) de chaque point au bord du domaine d'ICON-CH2 (grille native) : trame de 0,02° sur l'emprise du domaine, case « dedans » si un
    triangle est à moins de 2 km de son centre, puis distance au plus proche « dehors » (scipy distance_transform_edt, pas en km)."""
    from scipy.spatial import cKDTree
    from scipy.ndimage import distance_transform_edt
    X = lambda a, o: np.c_[np.cos(np.radians(a)) * np.cos(np.radians(o)), np.cos(np.radians(a)) * np.sin(np.radians(o)), np.sin(np.radians(a))]
    a0, a1, o0, o1 = cla.min() - .1, cla.max() + .1, clo.min() - .1, clo.max() + .1
    ya, xo = np.arange(a0, a1, pas), np.arange(o0, o1, pas); G = np.meshgrid(ya, xo, indexing='ij')
    d, _ = cKDTree(X(cla, clo)).query(X(G[0].ravel(), G[1].ravel())); ok = (d * 6371. < 2.).reshape(G[0].shape)
    E = distance_transform_edt(np.pad(ok, 1, constant_values=False), sampling=(pas * 111.2, pas * 111.2 * math.cos(math.radians((a0 + a1) / 2))))[1:-1, 1:-1]
    iy, ix = np.round((la - a0) / pas).astype(int), np.round((lo - o0) / pas).astype(int)
    dans = (iy >= 0) & (iy < len(ya)) & (ix >= 0) & (ix < len(xo)); b = np.zeros(len(la), 'f4'); b[dans] = E[iy[dans], ix[dans]]
    return b
def lire_meteoswiss(la, lo, now=None, r=None, fils=16):
    """ICON-CH2 aux points (la, lo), lu chez MeteoSwiss (voir l'en-tête). r : run (sinon sondes.ch2_meteoswiss). None si aucun run complet."""
    import sondes, eccodes as ec
    from scipy.spatial import cKDTree
    from concurrent.futures import ThreadPoolExecutor
    t0 = time.time(); now = now or maintenant(); la, lo = np.asarray(la, 'f8'), np.asarray(lo, 'f8'); n = len(la)
    r = r or sondes.ch2_meteoswiss(now)
    if r is None: log('ICON-CH2 MeteoSwiss : aucun run complet'); return None
    cla, clo, hs_ = ms_grille()
    X = lambda a, o: np.c_[np.cos(np.radians(a)) * np.cos(np.radians(o)), np.cos(np.radians(a)) * np.sin(np.radians(o)), np.sin(np.radians(a))]
    d, idx = cKDTree(X(cla, clo)).query(X(la, lo)); dedans = d * 6371. < 2.   # maille la plus proche (centres à ~1,3 km au plus dans le domaine)
    if not dedans.any(): log('ICON-CH2 MeteoSwiss : aucun point dans le domaine'); return None
    oro = np.where(dedans, hs_[idx], np.nan).astype('f4'); bord = np.where(dedans, ms_bord(cla, clo, la, lo), 0.).astype('f4')
    # domaine : celui de la copie Open-Meteo (rectangle de la grille tournée), sur lequel l'étude du 17/12 a validé ICON-CH2 et sa part dans le mélange.
    # La grille native de MeteoSwiss va plus loin (essai du 18/12 : 33 136 villes et communes dedans contre 27 967 ; Paris à 151 km de son bord) :
    # ICH2_DOMAINE=natif pour la prendre en entier (à valider d'abord, comme pour l'étude du 17/12)
    if os.environ.get('ICH2_DOMAINE', '').strip().lower() != 'natif':
        _, _, dr, br = points(la, lo); bord = np.where(dr, np.minimum(bord, br), 0.).astype('f4')
    hs = max(0, int(math.ceil((now + dt.timedelta(hours=12) - r).total_seconds() / 3600)))   # même règle que lire_openmeteo : J+2 au plus tôt ~21 h après
    L = {k: ms_liens(r, v) for k, v in MS_VARS.items()}
    H = [h for h in range(hs, PORTEE + 1) if h in L['t'] and h in L['tp']]
    if not H or H[-1] < PAS_MIN - 1: raise RuntimeError(f'ICON-CH2 MeteoSwiss : échéances incomplètes ({len(L["t"])} T_2M, {len(L["tp"])} TOT_PREC)')
    S = sondes.session()
    def un(kh):
        k, h = kh
        for essai in range(4):
            try:
                q = S.get(L[k][h], timeout=(15, 60)); q.raise_for_status(); g = ec.codes_new_from_message(q.content)
                v = ec.codes_get_values(g); ec.codes_release(g); return kh, v[idx].astype('f4')
            except Exception as e: err = e; time.sleep(2 * (essai + 1))
        raise RuntimeError(f'ICON-CH2 MeteoSwiss {k} {h} {err!r}'[:160])
    taches = [(k, h) for k in MS_VARS for h in H if h in L[k]]
    with ThreadPoolExecutor(fils) as ex: V = dict(ex.map(un, taches))
    NAN = np.full(n, np.nan, 'f4'); m = lambda v: np.where(dedans, v, np.nan).astype('f4')
    out_t = {h: m(V[('t', h)] - 273.15) for h in H}
    def cumul(k):   # cumul depuis la première heure lue (hs), comme lire_openmeteo ; trou dans les échéances : cumul arrêté
        o = {}; c0 = V.get((k, H[0]))
        if c0 is None: return o
        for h in H:
            if (k, h) not in V: break
            o[h] = m(np.clip(V[(k, h)] - c0, 0, None))
        return o
    out_tp, out_sn = cumul('tp'), cumul('sn')
    z0 = {h: m(np.where((V[('z0', h)] > -500) & (V[('z0', h)] < 9000), V[('z0', h)], np.nan)) for h in H if ('z0', h) in V}
    log('ICON-CH2 MeteoSwiss', r.strftime('%Y-%m-%d %H UTC'), ':', len(H), 'heures (', H[0], 'à', H[-1], 'h ),', len(taches), 'fichiers ;', int(dedans.sum()), 'points dans le domaine sur', n,
        '; neige', len(out_sn), '; iso 0', len(z0), ';', round(time.time() - t0), 's')
    return dict(run=r, oro=oro, h=H, t=out_t, tp=out_tp, bord=bord, dossier='meteoswiss:' + r.strftime('%Y-%m-%dT%H'), source='meteoswiss', z0=z0,
                **({'sn': out_sn} if len(out_sn) == len(out_tp) else {}))

def bloc(R, y0, y1, x0, x1, k0, k1, g=GRILLE):
    """Bloc [y0:y1, x0:x1] de la grille, pas k0:k1 : fichier [ny, nx, nt], ou [ny * nx, nt] (lignes de la grille à la suite)."""
    nx, ny = g[0], g[1]; sh = R.shape
    if len(sh) == 3: return np.asarray(R[y0:y1, x0:x1, k0:k1], 'f4')
    if len(sh) == 2 and sh[0] == nx * ny: return np.asarray(R[y0 * nx:y1 * nx, k0:k1], 'f4').reshape(y1 - y0, nx, k1 - k0)[:, x0:x1]
    raise RuntimeError(f'ICON-CH2 : dimensions inattendues {sh}')

def lire(la, lo, now=None, D=None):
    """ICON-CH2 aux points (la, lo) : source la plus récente (MeteoSwiss direct ou copie Open-Meteo, voir l'en-tête). None si aucun run complet."""
    now = now or maintenant(); src = os.environ.get('ICH2_SOURCE', '').strip().lower()
    if D is not None or os.environ.get('ICH2_DEPOT'): src = 'openmeteo'   # essais hors ligne (faux dépôt) : copie Open-Meteo seulement
    rm = ro = None
    if src != 'openmeteo':
        try: import sondes; rm = sondes.ch2_meteoswiss(now)
        except Exception as e: log('ICON-CH2 MeteoSwiss : sonde en échec :', repr(e)[:150])
    if src != 'meteoswiss':
        D = D or Depot()
        try: R = dernier_run(D, now); ro = R[0] if R else None
        except Exception as e: log('ICON-CH2 Open-Meteo : liste illisible :', repr(e)[:150])
    log('ICON-CH2 : dernier run complet chez MeteoSwiss', rm.strftime('%d/%m %H UTC') if rm else '—', '; copie Open-Meteo', ro.strftime('%d/%m %H UTC') if ro else '—')
    if rm and (ro is None or rm > ro):
        try:
            r = lire_meteoswiss(la, lo, now, rm)
            if r is not None: return r
        except Exception as e: log('ICON-CH2 MeteoSwiss : lecture en échec, copie Open-Meteo :', repr(e)[:200])
    if src == 'meteoswiss' or ro is None: return None
    return lire_openmeteo(la, lo, now, D)

def lire_openmeteo(la, lo, now=None, D=None):
    """ICON-CH2 aux points (la, lo), copie Open-Meteo : voir l'en-tête. None si aucun run complet ou aucun point dans le domaine."""
    t0 = time.time(); now = now or maintenant(); D = D or Depot(); la, lo = np.asarray(la, 'f8'), np.asarray(lo, 'f8'); n = len(la)
    R = dernier_run(D, now)
    if R is None: log('ICON-CH2 : aucun run complet'); return None
    r, dos, M = R; nx, ny = GRILLE[0], GRILLE[1]
    ix, iy, dedans, bord_r = points(la, lo)
    if not dedans.any(): log('ICON-CH2 : aucun point dans le domaine'); return None
    y0, y1, x0, x1 = int(iy[dedans].min()), int(iy[dedans].max()) + 1, int(ix[dedans].min()), int(ix[dedans].max()) + 1
    jx, jy = ix[dedans] - x0, iy[dedans] - y0
    # relief du modèle et domaine utile (mailles valides), sur toute la grille (353 x 545 : petit)
    HR = D.lecteur(f'data/{MODELE}/static/HSURF.om'); Z = np.asarray(HR[tuple(slice(None) for _ in HR.shape)], 'f4').reshape(ny, nx)
    Z = np.where(np.abs(Z) < 9000, Z, np.nan)
    if not np.isfinite(Z).any(): raise RuntimeError('ICON-CH2 : relief illisible')
    BU = bord_utile(Z); oro = np.full(n, np.nan, 'f4'); bord = np.zeros(n, 'f4')
    oro[dedans] = Z[iy[dedans], ix[dedans]]; bord[dedans] = np.minimum(bord_r[dedans], BU[iy[dedans], ix[dedans]])
    # heures utiles : à partir de maintenant + 12 h (J+2 commence au plus tôt ~21 h après la collecte), jusqu'à la fin du run
    hs = max(0, int(math.ceil((now + dt.timedelta(hours=12) - r).total_seconds() / 3600)))
    out_t, out_tp, H = {}, {}, []
    Rt = D.lecteur(f'{dos}/temperature_2m.om'); nt = Rt.shape[-1]; Tt = instants(M, r, nt)
    ht = [int(round((T - r).total_seconds() / 3600)) for T in Tt]; kt = [k for k, h in enumerate(ht) if hs <= h <= PORTEE]
    if not kt: raise RuntimeError(f'ICON-CH2 : aucune heure après {hs} h dans le run {dos}')
    k0, k1 = kt[0], kt[-1] + 1
    B = bloc(Rt, y0, y1, x0, x1, k0, k1); B = np.where(np.abs(B) < 80, B, np.nan)   # °C ; valeurs de remplissage écartées
    for j, k in enumerate(range(k0, k1)):
        v = np.full(n, np.nan, 'f4'); v[dedans] = B[jy, jx, j]; out_t[ht[k]] = v
    del B
    Rp = D.lecteur(f'{dos}/precipitation.om'); ntp = Rp.shape[-1]
    Tp = instants(M, r, nt)[1:] if ntp == nt - 1 else instants(M, r, ntp)   # pluie : pas de premier pas (README d'Open-Meteo), alignée sur les instants 1 à nt - 1
    hp = [int(round((T - r).total_seconds() / 3600)) for T in Tp]; kp = [k for k, h in enumerate(hp) if hs < h <= PORTEE]
    if kp:
        B = bloc(Rp, y0, y1, x0, x1, kp[0], kp[-1] + 1); B = np.where((B >= 0) & (B < 500), B, np.nan)   # mm de l'heure qui finit à h
        c = np.zeros(n, 'f4'); c[~dedans] = np.nan; out_tp[hs] = c.copy(); hprec = hs
        for j, k in enumerate(range(kp[0], kp[-1] + 1)):
            h = hp[k]
            if h != hprec + 1: break   # trou dans les pas : cumul arrêté (pas de pluie fausse)
            v = np.full(n, np.nan, 'f4'); v[dedans] = B[jy, jx, j]; c = c + v; out_tp[h] = c.copy(); hprec = h
        del B
    out_sn = {}   # neige (mm d'eau de l'heure, cumulée comme la pluie), si le run en a une (snowfall_water_equivalent.om) ; facultative : fenêtre Scénarios
    try:
        if NEIGE in D.ls(dos) and out_tp:
            Rs = D.lecteur(f'{dos}/{NEIGE}'); nts = Rs.shape[-1]
            Ts = instants(M, r, nt)[1:] if nts == nt - 1 else instants(M, r, nts)
            hn = [int(round((T - r).total_seconds() / 3600)) for T in Ts]; kn = [k for k, h in enumerate(hn) if hs < h <= PORTEE]
            if kn:
                B = bloc(Rs, y0, y1, x0, x1, kn[0], kn[-1] + 1); B = np.where((B >= 0) & (B < 500), B, np.nan)
                c = np.zeros(n, 'f4'); c[~dedans] = np.nan; out_sn[hs] = c.copy(); hprec = hs
                for j, k in enumerate(range(kn[0], kn[-1] + 1)):
                    h = hn[k]
                    if h != hprec + 1: break
                    v = np.full(n, np.nan, 'f4'); v[dedans] = B[jy, jx, j]; c = c + v; out_sn[h] = c.copy(); hprec = h
                del B
            log('ICON-CH2 neige :', len(out_sn), 'cumuls')
    except Exception as e: log('ICON-CH2 neige illisible :', repr(e)[:150]); out_sn = {}
    out_z0 = {}   # iso 0 du modèle (freezing_level_height, m au-dessus de la mer, aux instants de la température) : jours « au lieu » (modeles.lieu_jours) ; facultatif
    try:
        if ISO0 in D.ls(dos):
            Rz = D.lecteur(f'{dos}/{ISO0}'); ntz = Rz.shape[-1]; Tz = instants(M, r, ntz); hz = [int(round((T - r).total_seconds() / 3600)) for T in Tz]
            kz = [k for k, h in enumerate(hz) if hs <= h <= PORTEE]
            if kz:
                B = bloc(Rz, y0, y1, x0, x1, kz[0], kz[-1] + 1); B = np.where((B > -500) & (B < 9000), B, np.nan)   # pas de 0 °C : NaN (comme HZEROCL d'ICON-EU)
                for j, k in enumerate(range(kz[0], kz[-1] + 1)):
                    v = np.full(n, np.nan, 'f4'); v[dedans] = B[jy, jx, j]; out_z0[hz[k]] = v
                del B
            log('ICON-CH2 iso 0 :', len(out_z0), 'heures')
    except Exception as e: log('ICON-CH2 iso 0 illisible :', repr(e)[:150]); out_z0 = {}
    H = sorted(out_t)
    ndans = int(dedans.sum()); nval = int(np.isfinite(out_t[H[0]]).sum()) if H else 0
    log('ICON-CH2', r.strftime('%Y-%m-%d %H UTC'), ':', len(H), 'heures (', H[0] if H else '-', 'à', H[-1] if H else '-', 'h ),', len(out_tp), 'cumuls de pluie ;',
        ndans, 'points dans la grille,', nval, 'avec une valeur ; bloc', y1 - y0, 'x', x1 - x0, 'mailles ;', round(time.time() - t0), 's')
    return dict(run=r, oro=oro, h=H, t=out_t, tp=out_tp, bord=bord, dossier=dos, source='openmeteo', **({'sn': out_sn} if len(out_sn) == len(out_tp) else {}), **({'z0': out_z0} if out_z0 else {}))
