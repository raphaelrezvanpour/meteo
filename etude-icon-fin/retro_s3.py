"""Bilan RÉTROSPECTIF à partir des fichiers OUVERTS d'Open-Meteo (dépôt AWS « openmeteo », licence CC BY 4.0, usage commercial permis),
sans passer par leur API gratuite (réservée aux usages non commerciaux, dont la « recherche non publiée d'une entreprise »).

Même calcul que retro_openmeteo.py (mesures data.gouv.fr, scores de verif_fins.py) ; seule la lecture des prévisions change :
  data/<modèle>/<variable>_previous_day<N>/chunk_<k>.om  (série « rolling timeseries » d'Open-Meteo : valeur prévue N jours avant l'heure visée,
  celle de leur API Previous Runs, gardée plusieurs années) ; métadonnées data/<modèle>/static/meta.json (pas de temps, longueur des morceaux),
  altitude du modèle data/<modèle>/static/HSURF.om.
Point de grille : le plus proche (grilles copiées du code source d'Open-Meteo, github.com/open-meteo/open-meteo, Sources/App/*Domain*.swift) ;
température ramenée à l'altitude de la station (0,65 °C / 100 m), comme le fait leur API avec « elevation ».

À lancer dans GitHub Actions (le dépôt S3 n'est pas joignable depuis l'espace de travail de Claude) :
  pip install omfiles fsspec aiohttp requests numpy
  python retro_s3.py --sonde                       # vérifie l'accès et affiche les métadonnées (une minute)
  python retro_s3.py --jours 45 --sortie retro     # le bilan (mêmes options que retro_openmeteo.py)
Mention à garder dans tout résultat publié : « Données de prévision : Open-Meteo (CC BY 4.0), d'après DWD, MeteoSwiss, Météo-France »."""
import argparse, datetime as dt, json, math, os, sys, time
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
import retro_openmeteo as RO, verif_fins as V

BASE = 'https://openmeteo.s3.amazonaws.com/'
log = RO.log
# nom du modèle dans le dépôt -> grille (copiée du code source d'Open-Meteo)
#   régulière : (nx, ny, latMin, lonMin, dx, dy) ; tournée (MeteoSwiss) : ('rot', nx, ny, latOrigine, lonOrigine, dx, dy, latPôle, lonPôle)
GRILLES = {
    'meteofrance_arome_france_hd': (2801, 1791, 37.5, -12.0, .01, .01),
    'meteofrance_arpege_europe': (741, 521, 20., -32., .1, .1),
    'dwd_icon_eu': (1377, 657, 29.5, -23.5, .0625, .0625),
    'dwd_icon_d2': (1215, 746, 43.18, -3.94, .02, .02),
    'meteoswiss_icon_ch1': ('rot', 1089, 705, -4.06, -6.46, .01, .01, 43., 190.),
    'meteoswiss_icon_ch2': ('rot', 545, 353, -4.06, -6.46, .02, .02, 43., 190.),
}
MOD_S3 = {'aro': 'meteofrance_arome_france_hd', 'arp': 'meteofrance_arpege_europe', 'icon': 'dwd_icon_eu', 'd2': 'dwd_icon_d2',
          'ch1': 'meteoswiss_icon_ch1', 'ch2': 'meteoswiss_icon_ch2'}

def rot_forward(lat, lon, plat, plon):
    """RotatedLatLonProjection.forward d'Open-Meteo (Sources/App/Domains/RotatedLatLon.swift) : (x, y) en degrés tournés."""
    th, ph = math.radians(90 + plat), math.radians(plon); lo, la = math.radians(lon), math.radians(lat)
    x, y, z = math.cos(lo) * math.cos(la), math.sin(lo) * math.cos(la), math.sin(la)
    x2 = math.cos(th) * math.cos(ph) * x + math.cos(th) * math.sin(ph) * y + math.sin(th) * z
    y2 = -math.sin(ph) * x + math.cos(ph) * y
    z2 = -math.sin(th) * math.cos(ph) * x - math.sin(th) * math.sin(ph) * y + math.cos(th) * z
    return -math.degrees(math.atan2(y2, x2)), -math.degrees(math.asin(max(-1., min(1., z2))))

def point(modele, lat, lon):
    """(ix, iy, nx) du point de grille le plus proche, ou None hors du domaine (findPointXy d'Open-Meteo)."""
    g = GRILLES[modele]
    if g[0] == 'rot':
        _, nx, ny, la0, lo0, dx, dy, plat, plon = g; px, py = rot_forward(lat, lon, plat, plon)
        x, y = round((px - lo0) / dx), round((py - la0) / dy)
    else:
        nx, ny, la0, lo0, dx, dy = g; x, y = round((lon - lo0) / dx), round((lat - la0) / dy)
    return (int(x), int(y), nx) if 0 <= x < nx and 0 <= y < ny else None

class Depot:
    """Lecture des fichiers .om du dépôt S3 (accès public HTTP, lectures partielles par plages d'octets)."""
    def __init__(s, base=BASE):
        import fsspec; s.fs = fsspec.filesystem('http'); s.base = base; s.cache = {}
    def json(s, p):
        try: return json.loads(s.fs.cat_file(s.base + p))
        except Exception as e: log('  illisible :', p, repr(e)[:120]); return None
    def lecteur(s, p):
        if p not in s.cache:
            import omfiles
            try: s.cache[p] = omfiles.OmFileReader.from_fsspec(s.fs, s.base + p)
            except Exception as e: log('  illisible :', p, repr(e)[:120]); s.cache[p] = None
        return s.cache[p]
    def serie(s, p, ix, iy, nx, t0, t1):
        """valeurs [t0, t1) au point (ix, iy) d'un morceau de série (dimensions [ny, nx, nt] ou [ny * nx, nt])."""
        R = s.lecteur(p)
        if R is None: return None
        sh = R.shape
        if len(sh) == 3: v = R[iy, ix, t0:t1]
        elif len(sh) == 2: v = R[iy * nx + ix, t0:t1]
        else: log('  dimensions inattendues', p, sh); return None
        return np.asarray(v, 'f4').ravel()

def alt_modele(D, m, ix, iy, nx):
    R = D.lecteur(f'data/{m}/static/HSURF.om')
    if R is None: return None
    try:
        v = R[iy, ix] if len(R.shape) == 2 else R[iy * nx + ix]
        v = float(np.asarray(v).ravel()[0]); return v if np.isfinite(v) else None
    except Exception as e: log('  altitude illisible', m, repr(e)[:100]); return None

def previsions_s3(st, j0, j1, url=None, cle=None, delai=(1, 2)):
    """Même sortie que retro_openmeteo.previsions : {(modèle, délai): {station: Serie}}."""
    D = Depot(); out = {}
    t_deb = dt.datetime.combine(j0 - dt.timedelta(days=1), dt.time(), dt.timezone.utc); t_fin = dt.datetime.combine(j1 + dt.timedelta(days=2), dt.time(), dt.timezone.utc)
    for k, m in MOD_S3.items():
        M = D.json(f'data/{m}/static/meta.json')
        if not M: log('modèle', m, ': pas de meta.json, ignoré'); continue
        pas, L = int(M['temporal_resolution_seconds']), M.get('chunk_time_length')
        if not L: log('modèle', m, ': longueur des morceaux inconnue', M); continue
        a, b = int(t_deb.timestamp()) // pas, int(t_fin.timestamp()) // pas   # indices de temps depuis 1970
        pts = {}
        for s_ in st:
            P = point(m, s_['lat'], s_['lon'])
            if P: pts[s_['id']] = (P, alt_modele(D, m, *P), s_['alt'])
        log('modèle', m, ':', len(pts), 'stations dans le domaine ; pas', pas, 's ; morceaux de', L)
        for n in delai:
            for var in ('temperature_2m', 'precipitation'):
                for c in range(a // L, b // L + 1):
                    p = f'data/{m}/{var}_previous_day{n}/chunk_{c}.om'
                    i0, i1 = max(a, c * L) - c * L, min(b, (c + 1) * L - 1) - c * L + 1
                    for sid, ((ix, iy, nx), zm, zs) in pts.items():
                        v = D.serie(p, ix, iy, nx, i0, i1)
                        if v is None: break   # morceau absent (variable non publiée pour ce modèle) : inutile d'essayer les autres stations
                        S = out.setdefault((k, n), {}).setdefault(sid, V.Serie())
                        for j, x in enumerate(v):
                            if not np.isfinite(x): continue
                            t = dt.datetime.fromtimestamp((c * L + i0 + j) * pas, dt.timezone.utc)
                            if var == 'temperature_2m': S.t[t] = float(x) + (0.0065 * (zm - zs) if zm is not None else 0.)
                            else: S.r[t] = float(x)   # pluie du pas qui finit à t (convention Open-Meteo)
        log('prévisions', m, ':', {n: sum(len(x.t) > 0 for x in out.get((k, n), {}).values()) for n in delai}, 'stations avec des valeurs')
    return out

def sonde():
    D = Depot(); ok = True
    for k, m in MOD_S3.items():
        M = D.json(f'data/{m}/static/meta.json'); log(m, 'meta.json :', M)
        if not M: ok = False; continue
        pas, L = int(M['temporal_resolution_seconds']), M.get('chunk_time_length'); c = int(time.time() - 3 * 86400) // pas // L
        for var in ('temperature_2m_previous_day1', 'precipitation_previous_day1'):
            R = D.lecteur(f'data/{m}/{var}/chunk_{c}.om'); log('  ', var, 'morceau', c, ':', None if R is None else (R.shape, R.dtype))
            ok &= R is not None
        P = point(m, 45.3418, 5.816); log('  Saint-Pierre-de-Chartreuse :', P, 'altitude du modèle', alt_modele(D, m, *P) if P else None)
        if P and R is not None: log('  pluie prévue la veille, 3 derniers jours :', np.round(D.serie(f'data/{m}/precipitation_previous_day1/chunk_{c}.om', *P, 0, 72), 1).tolist())
    log('sonde :', 'tout est lisible' if ok else 'des fichiers manquent (voir ci-dessus)')

if __name__ == '__main__':
    if '--sonde' in sys.argv: sonde(); sys.exit(0)
    RO.previsions = previsions_s3; RO.SOURCE = 'fichiers ouverts Open-Meteo sur AWS (CC BY 4.0), previous_day1 / day2 ; mesures data.gouv.fr'
    sys.argv = [a for a in sys.argv if not a.startswith('--url') and not a.startswith('--cle')]
    RO.main()
