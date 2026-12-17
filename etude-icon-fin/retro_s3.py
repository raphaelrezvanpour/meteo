"""Bilan RÉTROSPECTIF à partir des fichiers OUVERTS d'Open-Meteo (dépôt AWS « openmeteo », licence CC BY 4.0, usage commercial permis),
sans passer par leur API gratuite (réservée aux usages non commerciaux, dont la « recherche non publiée d'une entreprise »).

Même calcul que retro_openmeteo.py (mesures data.gouv.fr, scores de verif_fins.py) ; seule la lecture des prévisions change :
  data_run/<modèle>/<AAAA/MM/JJ/HHMMZ>/<variable>.om (runs complets, gardés 3 mois sur AWS) : pour chaque jour, le run de 12 UTC de la veille
  (15 UTC pour ICON-CH1, qui ne va qu'à 33 h ; à défaut un run plus tôt qui couvre la journée), et pour J+2 celui de l'avant-veille ;
  altitude du modèle data/<modèle>/static/HSURF.om. (Les séries « previous_day » de leur API ne sont pas publiées sur AWS : essai du 17/12.)
Point de grille : le plus proche (grilles copiées du code source d'Open-Meteo, github.com/open-meteo/open-meteo, Sources/App/*Domain*.swift) ;
température ramenée à l'altitude de la station (0,65 °C / 100 m), comme le fait leur API avec « elevation ».

À lancer dans GitHub Actions (le dépôt S3 n'est pas joignable depuis l'espace de travail de Claude) :
  pip install omfiles fsspec s3fs requests numpy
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
    """Lecture des fichiers .om du dépôt S3 « openmeteo » (accès anonyme, lectures partielles par plages d'octets)."""
    def __init__(s, base='openmeteo/'):
        import s3fs; s.fs = s3fs.S3FileSystem(anon=True); s.base = base; s.cache = {}
    def json(s, p):
        try: return json.loads(s.fs.cat_file(s.base + p))
        except Exception as e: log('  illisible :', p, repr(e)[:120]); return None
    def ls(s, p):
        try: return [x.rstrip('/').split('/')[-1] for x in s.fs.ls(s.base + p)]
        except Exception as e: return []
    def lecteur(s, p):
        if p not in s.cache:
            import omfiles
            try: s.cache[p] = omfiles.OmFileReader.from_fsspec(s.fs, s.base + p)
            except Exception as e: log('  illisible :', p, repr(e)[:120]); s.cache[p] = None
        return s.cache[p]
    def oublie(s, p): R = s.cache.pop(p, None); R is not None and hasattr(R, 'close') and R.close()
    def point(s, p, ix, iy, nx):
        """série complète au point (ix, iy) : dimensions [ny, nx, nt] (ou [ny * nx, nt]) ; [ny, nx] -> une valeur."""
        R = s.lecteur(p)
        if R is None: return None
        sh = R.shape
        if len(sh) == 3: v = R[iy, ix, :]
        elif len(sh) == 2 and sh[0] == nx * (sh[0] // nx) and sh[0] > 10000: v = R[iy * nx + ix, :]
        elif len(sh) == 2: v = R[iy, ix]
        else: log('  dimensions inattendues', p, sh); return None
        return np.asarray(v, 'f4').ravel()

def alt_modele(D, m, ix, iy, nx):
    v = D.point(f'data/{m}/static/HSURF.om', ix, iy, nx)
    return float(v[0]) if v is not None and len(v) and np.isfinite(v[0]) else None

# portée (h) de chaque modèle et heures de run préférées (la prévision disponible la veille au soir : 12 UTC, 15 UTC pour ICON-CH1 qui ne va qu'à 33 h)
PORTEE = {'aro': 51, 'arp': 102, 'icon': 120, 'd2': 48, 'ch1': 33, 'ch2': 120}
HEURES = {'aro': (12, 9, 6), 'arp': (12, 6), 'icon': (12, 9, 6), 'd2': (12, 9, 6), 'ch1': (15, 12), 'ch2': (12, 6)}

def run_pour(D, k, m, jour, n):
    """run du jour (jour - n) qui couvre tout le jour visé, de préférence 12 UTC (« prévision de la veille au soir ») ; (datetime, dossier) ou None."""
    j = jour - dt.timedelta(days=n); fin = dt.datetime.combine(jour + dt.timedelta(days=1), dt.time(), dt.timezone.utc)
    dispo = set(D.ls(f'data_run/{m}/{j:%Y/%m/%d}'))
    for h in HEURES[k]:
        r = dt.datetime.combine(j, dt.time(h), dt.timezone.utc)
        if f'{h:02d}00Z' in dispo and r + dt.timedelta(hours=PORTEE[k]) >= fin: return r, f'data_run/{m}/{j:%Y/%m/%d}/{h:02d}00Z'
    return None

def temps_du_run(D, dossier, r, nt, pas_defaut=3600):
    """instants des pas du run : meta.json du dossier (valid_times) s'il les donne, sinon pas horaires depuis le run."""
    M = D.json(dossier + '/meta.json') or {}
    vt = M.get('valid_times') or M.get('time') or None
    if vt and len(vt) >= nt:
        T = [dt.datetime.fromisoformat(str(x).replace('Z', '+00:00')) if not isinstance(x, (int, float)) else dt.datetime.fromtimestamp(x, dt.timezone.utc) for x in vt]
        return [t if t.tzinfo else t.replace(tzinfo=dt.timezone.utc) for t in T], M
    return [r + dt.timedelta(seconds=pas_defaut * i) for i in range(nt)], M

def previsions_s3(st, j0, j1, url=None, cle=None, delai=(1, 2)):
    """Même sortie que retro_openmeteo.previsions : {(modèle, délai): {station: Serie}}, lue dans data_run/ (runs complets, 3 mois)."""
    from concurrent.futures import ThreadPoolExecutor
    D0 = Depot(); out = {}; vu_meta = set()
    for k, m in MOD_S3.items():
        pts = {}
        for s_ in st:
            P = point(m, s_['lat'], s_['lon'])
            if P: pts[s_['id']] = P
        z = {sid: alt_modele(D0, m, *P) for sid, P in pts.items()}
        log('modèle', m, ':', len(pts), 'stations dans le domaine ; altitude du modèle lue pour', sum(v is not None for v in z.values()))
        taches = []
        for n in delai:
            d = j0
            while d <= j1:
                R = run_pour(D0, k, m, d, n)
                if R: taches.append((n, d, R))
                d += dt.timedelta(days=1)
        log('  runs trouvés :', {n: sum(t[0] == n for t in taches) for n in delai}, 'jours sur', (j1 - j0).days + 1)
        def fait(t):
            n, d, (r, dos) = t; D = Depot(); res = []
            for var in ('temperature_2m', 'precipitation'):
                p = f'{dos}/{var}.om'; R = D.lecteur(p)
                if R is None: continue
                nt = R.shape[-1]; T, M = temps_du_run(D, dos, r, nt)
                if dos.split('/')[1] not in vu_meta: vu_meta.add(dos.split('/')[1]); log('  exemple', p, 'dimensions', R.shape, '; meta.json :', {a: (b if not isinstance(b, list) else f'liste de {len(b)}') for a, b in M.items()} if M else 'absent')
                if var == 'precipitation' and len(T) == nt + 1: T = T[1:]   # cumul vers l'arrière : pas de premier pas (README d'Open-Meteo)
                for sid, (ix, iy, nx) in pts.items():
                    v = D.point(p, ix, iy, nx)
                    if v is None: continue
                    for t, x in zip(T, v):
                        if np.isfinite(x) and t.date() in (d - dt.timedelta(days=1), d, d + dt.timedelta(days=1)): res.append((sid, var, t, float(x)))
                D.oublie(p)
            return n, res
        with ThreadPoolExecutor(8) as ex:
            for n, res in ex.map(fait, taches):
                for sid, var, t, x in res:
                    S = out.setdefault((k, n), {}).setdefault(sid, V.Serie())
                    if var == 'temperature_2m': S.t[t] = x + (0.0065 * (z[sid] - next(s_['alt'] for s_ in st if s_['id'] == sid)) if z.get(sid) is not None else 0.)
                    else: S.r[t] = x
        log('prévisions', m, ':', {n: sum(len(x.t) > 0 for x in out.get((k, n), {}).values()) for n in delai}, 'stations avec des valeurs')
    return out

def sonde():
    D = Depot(); ok = True; hier = dt.date.today() - dt.timedelta(days=2)
    for k, m in MOD_S3.items():
        log(m, ': runs du', hier, ':', D.ls(f'data_run/{m}/{hier:%Y/%m/%d}'))
        R = run_pour(D, k, m, hier + dt.timedelta(days=1), 1); log('  run choisi pour le lendemain :', R)
        if not R: ok = False; continue
        dos = R[1]; log('  fichiers :', D.ls(dos)[:40])
        P = point(m, 45.3418, 5.816); log('  Saint-Pierre-de-Chartreuse :', P, 'altitude du modèle', alt_modele(D, m, *P) if P else None)
        for var in ('temperature_2m', 'precipitation'):
            L_ = D.lecteur(f'{dos}/{var}.om'); log('  ', var, ':', None if L_ is None else (L_.shape, L_.dtype))
            ok &= L_ is not None
            if L_ is not None and P: v = D.point(f'{dos}/{var}.om', *P); T, M = temps_du_run(D, dos, R[0], len(v)); log('    ', [(str(t)[5:16], round(float(x), 1)) for t, x in zip(T, v)][:30])
    log('sonde :', 'tout est lisible' if ok else 'des fichiers manquent (voir ci-dessus)')

if __name__ == '__main__':
    if '--sonde' in sys.argv: sonde(); sys.exit(0)
    RO.previsions = previsions_s3; RO.SOURCE = 'fichiers ouverts Open-Meteo sur AWS (CC BY 4.0), previous_day1 / day2 ; mesures data.gouv.fr'
    sys.argv = [a for a in sys.argv if not a.startswith('--url') and not a.startswith('--cle')]
    RO.main()
