"""Suivi des vagues : houle et mer du vent sur les côtes françaises, l'Atlantique Nord et la Méditerranée (page « Vagues » d'Embellie).

Sources :
  - cartes et tempêtes : NOAA GFS-Wave (WAVEWATCH III, grille 0,25°, prévisions toutes les 3 h sur 5 jours), sur le miroir AWS du NOAA (sans clé) ;
  - spots : Open-Meteo Marine API (hauteur, période, direction des vagues et de la houle) et Open-Meteo Forecast (vent), sans clé ;
  - « d'habitude » : ERA5 (réanalyse ECMWF/Copernicus) via Open-Meteo, maximum quotidien 1991-2020 pour quelques points de référence,
    récupéré par morceaux d'un run à l'autre et gardé dans le cache.
Sortie : jour.json + cartes .webp (maintenant, HD, animation sur 5 jours) + cache (historique, titres, normales).
Usage : python outils/vagues.py [--synthetique]   (fausses données pour tester sans réseau)
Variables : VAGUES_SORTIE (défaut sortie_vagues), VAGUES_CACHE (défaut <sortie>/cache), VAGUES_RUN (AAAAMMJJHH, pour forcer le run GFS).
Contrat de jour.json : outils/vagues_contrat.md
"""
import concurrent.futures as cf, datetime as dt, glob, json, math, os, sys, time, traceback
from zoneinfo import ZoneInfo
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('VAGUES_SORTIE', 'sortie_vagues')
CACHE = os.environ.get('VAGUES_CACHE', os.path.join(SORTIE, 'cache'))
os.makedirs(SORTIE, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)
PARIS = ZoneInfo('Europe/Paris'); UTC = dt.timezone.utc
NOW = dt.datetime.now(UTC)
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
NB = ' '
def fr(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def r2(v, n=2): return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
def iso(t): return t.astimezone(UTC).strftime('%Y-%m-%dT%H:%MZ')
def lit_json(f, defaut):
    try: return json.load(open(os.path.join(CACHE, f), encoding='utf-8'))
    except Exception: return defaut
def ecrit_json(f, o): json.dump(o, open(os.path.join(CACHE, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
def m(v): return f'{fr(v, 1 if v < 10 else 0)}{NB}m'.replace(',0' + NB, NB) if v is not None else '?'

def moment(t, court=False):
    """« ce soir », « demain matin », « samedi après-midi », « dans la nuit de samedi à dimanche »"""
    p = t.astimezone(PARIS); a = NOW.astimezone(PARIS).date(); h = p.hour
    quoi = 'nuit' if h < 6 else 'matin' if h < 12 else 'après-midi' if h < 18 else 'soir'
    if p.date() == a: return {'nuit': 'cette nuit', 'matin': 'ce matin', 'après-midi': 'cet après-midi', 'soir': 'ce soir'}[quoi]
    if p.date() == a + dt.timedelta(days=1): return 'cette nuit' if quoi == 'nuit' else 'demain ' + quoi
    j = JOURS[p.weekday()]
    if quoi == 'nuit': return j if court else f'dans la nuit de {JOURS[(p.weekday() - 1) % 7]} à {j}'
    return f'{j} {quoi}'
POINTS_CARD = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']
def dir_txt(d):
    if d is None or not np.isfinite(d): return None
    return POINTS_CARD[int(((d % 360) + 22.5) // 45) % 8]
HOULE_DE = {'N': 'du nord', 'NE': 'du nord-est', 'E': 'd’est', 'SE': 'du sud-est', 'S': 'du sud', 'SO': 'du sud-ouest', 'O': 'd’ouest', 'NO': 'du nord-ouest'}

# ====================================================================== lieux
# cartes : [lon0, lat0, lon1, lat1], équirectangulaire (x linéaire en longitude, y linéaire en latitude)
BBOX = {'france': [-11.0, 40.6, 11.6, 52.4], 'atlantique': [-75.0, 22.0, 25.0, 70.0]}
LARG = {'france': 1000, 'atlantique': 1100}
# spots : id, nom, où, type (surf / plage / port), lat, lon (en mer, à quelques km de la côte), orientation de la côte (vers où elle regarde, en degrés) pour les spots de surf
SPOTS = [
    ('dunkerque', 'Dunkerque', 'Nord', 'port', 51.10, 2.25, None), ('wissant', 'Wissant', 'Pas-de-Calais', 'surf', 50.92, 1.60, 315),
    ('le-touquet', 'Le Touquet', 'Pas-de-Calais', 'plage', 50.54, 1.48, None), ('dieppe', 'Dieppe', 'Seine-Maritime', 'port', 49.97, 1.03, None),
    ('etretat', 'Étretat', 'Seine-Maritime', 'plage', 49.73, 0.15, None), ('le-havre', 'Le Havre', 'Seine-Maritime', 'port', 49.50, -0.02, None),
    ('deauville', 'Deauville', 'Calvados', 'plage', 49.40, 0.02, None), ('cherbourg', 'Cherbourg', 'Manche', 'port', 49.70, -1.62, None),
    ('granville', 'Granville', 'Manche', 'port', 48.82, -1.65, None), ('saint-malo', 'Saint-Malo', 'Ille-et-Vilaine', 'port', 48.70, -2.07, None),
    ('perros-guirec', 'Perros-Guirec', 'Côtes-d’Armor', 'plage', 48.86, -3.48, None), ('ouessant', 'Ouessant', 'Finistère', 'port', 48.45, -5.20, None),
    ('pointe-du-raz', 'Pointe du Raz', 'Finistère', 'port', 48.03, -4.82, None), ('la-torche', 'La Torche', 'Finistère', 'surf', 47.83, -4.42, 250),
    ('lorient', 'Lorient', 'Morbihan', 'port', 47.66, -3.45, None), ('quiberon', 'Quiberon (côte sauvage)', 'Morbihan', 'surf', 47.48, -3.20, 245),
    ('la-baule', 'La Baule', 'Loire-Atlantique', 'plage', 47.24, -2.43, None), ('les-sables', 'Les Sables-d’Olonne', 'Vendée', 'surf', 46.47, -1.84, 225),
    ('ile-de-re', 'Île de Ré', 'Charente-Maritime', 'plage', 46.16, -1.58, None), ('la-rochelle', 'La Rochelle', 'Charente-Maritime', 'port', 46.12, -1.30, None),
    ('royan', 'Royan', 'Charente-Maritime', 'plage', 45.59, -1.12, None), ('lacanau', 'Lacanau', 'Gironde', 'surf', 45.00, -1.26, 270),
    ('cap-ferret', 'Cap-Ferret', 'Gironde', 'surf', 44.65, -1.30, 270), ('mimizan', 'Mimizan', 'Landes', 'surf', 44.21, -1.35, 270),
    ('hossegor', 'Hossegor', 'Landes', 'surf', 43.67, -1.48, 280), ('biarritz', 'Biarritz', 'Pays basque', 'surf', 43.49, -1.60, 300),
    ('saint-jean-de-luz', 'Saint-Jean-de-Luz', 'Pays basque', 'port', 43.42, -1.70, None), ('hendaye', 'Hendaye', 'Pays basque', 'surf', 43.40, -1.80, 340),
    ('collioure', 'Collioure', 'Pyrénées-Orientales', 'plage', 42.53, 3.15, None), ('leucate', 'Leucate', 'Aude', 'plage', 42.90, 3.10, None),
    ('sete', 'Sète', 'Hérault', 'port', 43.37, 3.72, None), ('la-grande-motte', 'La Grande-Motte', 'Hérault', 'plage', 43.52, 4.10, None),
    ('marseille', 'Marseille', 'Provence', 'port', 43.26, 5.30, None), ('cassis', 'Cassis', 'Provence', 'plage', 43.18, 5.53, None),
    ('toulon', 'Toulon', 'Var', 'port', 43.06, 5.93, None), ('hyeres', 'Hyères', 'Var', 'plage', 42.97, 6.20, None),
    ('saint-tropez', 'Saint-Tropez', 'Var', 'plage', 43.24, 6.72, None), ('cannes', 'Cannes', 'Côte d’Azur', 'plage', 43.51, 7.03, None),
    ('nice', 'Nice', 'Côte d’Azur', 'plage', 43.67, 7.28, None), ('menton', 'Menton', 'Côte d’Azur', 'plage', 43.75, 7.53, None),
    ('calvi', 'Calvi', 'Corse', 'plage', 42.59, 8.72, None), ('ajaccio', 'Ajaccio', 'Corse', 'port', 41.88, 8.66, None),
    ('bastia', 'Bastia', 'Corse', 'port', 42.70, 9.50, None), ('porto-vecchio', 'Porto-Vecchio', 'Corse', 'plage', 41.58, 9.38, None),
    ('bonifacio', 'Bonifacio', 'Corse', 'port', 41.35, 9.12, None)]
# côtes françaises par régions : id, nom, boîte [lat0, lat1, lon0, lon1] (cases de mer à moins de ~40 km de la côte), point de référence pour « d'habitude »
REGIONS = [('manche', 'Manche et mer du Nord', [48.6, 51.3, -4.2, 2.6], (49.9, -1.0)), ('bretagne', 'Bretagne', [46.9, 48.9, -5.4, -2.3], (48.1, -5.0)),
           ('gascogne', 'Vendée, Charentes et Gironde', [44.4, 46.9, -2.6, -1.0], (45.6, -1.6)), ('basque', 'Landes et Pays basque', [43.3, 44.4, -2.0, -1.2], (43.7, -1.7)),
           ('lion', 'Golfe du Lion', [42.3, 43.7, 2.9, 5.0], (42.9, 3.7)), ('azur', 'Provence et Côte d’Azur', [42.8, 43.9, 5.0, 7.7], (43.0, 6.4)),
           ('corse', 'Corse', [41.2, 43.2, 8.2, 9.8], (42.0, 8.4))]
# mers nommées pour situer les tempêtes : nom, lat, lon, « où »
MERS = [('au large de l’Irlande', 53, -15), ('au large de l’Islande', 62, -20), ('au sud du Groenland', 58, -42), ('au large de Terre-Neuve', 46, -48),
        ('en mer du Nord', 56.5, 3), ('au large de l’Écosse', 58.5, -8), ('en mer Celtique', 50, -8), ('dans le golfe de Gascogne', 45.5, -5),
        ('au large du Portugal', 40, -13), ('près des Açores', 38.5, -28), ('au large de la Bretagne', 48, -8.5), ('au milieu de l’Atlantique', 47, -33),
        ('au large des États-Unis', 38, -66), ('au large du Maroc', 32, -12), ('dans le golfe du Lion', 42.5, 4.5), ('aux Baléares', 39.5, 3),
        ('en mer Tyrrhénienne', 40, 12), ('en mer Ionienne', 37, 18.5), ('au large de l’Algérie', 37.5, 5), ('en mer Ligure', 43.6, 9),
        ('en mer de Norvège', 66, 4), ('en mer Égée', 38.5, 24.5)]
def lieu(la, lo):
    d = [(((la - a) ** 2 + ((lo - b) * math.cos(math.radians(la))) ** 2), n) for n, a, b in MERS]
    return min(d)[1]
def dist_km(la1, lo1, la2, lo2):
    p = math.radians; a = math.sin(p(la2 - la1) / 2) ** 2 + math.cos(p(la1)) * math.cos(p(la2)) * math.sin(p(lo2 - lo1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(a))

# ====================================================================== 1. GFS-Wave (WAVEWATCH III)
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-vagues (github.com/raphaelrezvanpour/meteo)'
S3 = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
NOMADS = 'https://nomads.ncep.noaa.gov/cgi-bin/filter_gfswave.pl'
VARS = {'HTSGW': 'h', 'PERPW': 'p', 'DIRPW': 'd', 'WIND': 'v', 'WDIR': 'vd'}
HEURES = list(range(0, 121, 3))   # 41 échéances
LAT0, LAT1, LON0, LON1 = 15.0, 75.0, -80.0, 45.0   # sous-domaine gardé (Atlantique Nord + Méditerranée)

def _get(url, timeout=120, essais=4, headers=None, stream=False):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout, headers=headers or {})
            if r.status_code in (200, 206): return r
            err = f'HTTP {r.status_code} {r.text[:300]!r}'
            if r.status_code in (403, 404): break
        except Exception as e: err = repr(e)[:300]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url[:170]} : {err}')

def url_s3(run, fh, idx=False):
    return f'{S3}/gfs.{run:%Y%m%d}/{run:%H}/wave/gridded/gfswave.t{run:%H}z.global.0p25.f{fh:03d}.grib2' + ('.idx' if idx else '')

def dernier_run():
    if os.environ.get('VAGUES_RUN'): return dt.datetime.strptime(os.environ['VAGUES_RUN'], '%Y%m%d%H').replace(tzinfo=UTC)
    t = NOW.replace(minute=0, second=0, microsecond=0); t -= dt.timedelta(hours=t.hour % 6)
    for k in range(6):
        run = t - dt.timedelta(hours=6 * k)
        try:
            r = SES.head(url_s3(run, 120, True), timeout=30)
            if r.status_code == 200: return run
            log(f'  run {run:%Y-%m-%d %HZ} : pas encore complet ({r.status_code})')
        except Exception as e: log('  HEAD', e)
    raise RuntimeError('aucun run GFS-Wave complet sur les 36 dernières heures')

def decode(octets):
    """messages GRIB2 → {nom court GRIB: champ (lat décroissante 90..-90, lon 0..359.75)}"""
    import eccodes as ec
    out = {}; i = 0
    while i < len(octets):
        j = octets.find(b'GRIB', i)
        if j < 0: break
        n = int.from_bytes(octets[j + 8:j + 16], 'big')
        g = ec.codes_new_from_message(octets[j:j + n])
        try:
            nom = ec.codes_get(g, 'shortName'); ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj')
            ec.codes_set(g, 'missingValue', 9999); v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); v[v >= 9990] = np.nan
            if ec.codes_get(g, 'jScansPositively'): v = v[::-1]
            out[ec.codes_get(g, 'parameterName') if nom == 'unknown' else nom] = v
        finally: ec.codes_release(g)
        i = j + n
    return out
NOMS_EC = {'swh': 'h', 'perpw': 'p', 'dirpw': 'd', 'ws': 'v', 'wind': 'v', 'wdir': 'vd', 'HTSGW': 'h', 'PERPW': 'p', 'DIRPW': 'd', 'WIND': 'v', 'WDIR': 'vd'}

def coupe(v):
    """garde le sous-domaine : lat LAT1..LAT0 (décroissante), lon LON0..LON1 (en −180..180)"""
    lat = 90 - .25 * np.arange(v.shape[0]); lon = .25 * np.arange(v.shape[1])
    v = np.roll(v, v.shape[1] // 2, axis=1); lon = np.roll(lon, v.shape[1] // 2); lon = np.where(lon >= 180, lon - 360, lon)
    iy = (lat <= LAT1 + 1e-6) & (lat >= LAT0 - 1e-6); ix = (lon >= LON0 - 1e-6) & (lon <= LON1 + 1e-6)
    return v[iy][:, ix], lat[iy], lon[ix]

def une_echeance(run, fh):
    """5 champs d'une échéance, par plages d'octets (.idx) ; sinon fichier entier ; sinon NOMADS"""
    try:
        idx = _get(url_s3(run, fh, True), 60).text.strip().split('\n')
        lignes = [l.split(':') for l in idx]
        voulus = []
        for k, l in enumerate(lignes):
            if len(l) > 4 and l[3] in VARS and l[4] == 'surface':
                deb = int(l[1]); fin = int(lignes[k + 1][1]) - 1 if k + 1 < len(lignes) else ''
                voulus.append((deb, fin))
        if not voulus: raise RuntimeError('idx sans les champs voulus')
        # plages contiguës regroupées
        voulus.sort(); grp = [list(voulus[0])]
        for a, b in voulus[1:]:
            if grp[-1][1] != '' and a == grp[-1][1] + 1: grp[-1][1] = b
            else: grp.append([a, b])
        octets = b''.join(_get(url_s3(run, fh), 120, headers={'Range': f'bytes={a}-{b}'}).content for a, b in grp)
    except Exception as e:
        log(f'  f{fh:03d} par plages impossible ({str(e)[:120]}) : fichier entier')
        try: octets = _get(url_s3(run, fh), 300).content
        except Exception as e2:
            q = '&'.join(f'var_{k}=on' for k in VARS) + f'&lev_surface=on&subregion=&toplat={LAT1}&leftlon={LON0 % 360}&rightlon={LON1}&bottomlat={LAT0}'
            octets = _get(f'{NOMADS}?dir=%2Fgfs.{run:%Y%m%d}%2F{run:%H}%2Fwave%2Fgridded&file=gfswave.t{run:%H}z.global.0p25.f{fh:03d}.grib2&{q}', 120).content
    d = decode(octets); o = {}
    for k, v in d.items():
        n = NOMS_EC.get(k) or NOMS_EC.get(k.lower())
        if n and v.shape == (721, 1440): o[n], la, lo = coupe(v)
        elif n: log(f'  champ {k} de forme inattendue {v.shape}')
    return o

def gfs_wave():
    run = dernier_run(); log(f'GFS-Wave : run {run:%Y-%m-%d %HZ}')
    F = {}
    with cf.ThreadPoolExecutor(8) as ex:
        fut = {ex.submit(une_echeance, run, fh): fh for fh in HEURES}
        for f in cf.as_completed(fut):
            fh = fut[f]
            try: F[fh] = f.result()
            except Exception as e: log(f'  f{fh:03d} : {str(e)[:200]}')
    hs = [fh for fh in HEURES if fh in F and 'h' in F[fh]]
    log(f'  {len(hs)} échéances sur {len(HEURES)}')
    if len(hs) < 10: raise RuntimeError('trop peu d’échéances GFS-Wave')
    lat = 90 - .25 * np.arange(721); lat = lat[(lat <= LAT1 + 1e-6) & (lat >= LAT0 - 1e-6)]
    lon = np.arange(LON0, LON1 + .001, .25)
    G = {k: np.stack([F[fh].get(k, np.full((len(lat), len(lon)), np.nan, 'f4')) for fh in hs]) for k in ('h', 'p', 'd', 'v', 'vd')}
    G['v'] = G['v'] * 3.6   # m/s → km/h
    return run, [run + dt.timedelta(hours=fh) for fh in hs], lat, lon, G

def synth_wave():
    run = dt.datetime(2026, 12, 12, 0, tzinfo=UTC)
    T = [run + dt.timedelta(hours=fh) for fh in HEURES]
    lat = np.arange(LAT1, LAT0 - .001, -.25); lon = np.arange(LON0, LON1 + .001, .25)
    LA, LO = np.meshgrid(lat, lon, indexing='ij')
    from global_land_mask import globe
    terre = globe.is_land(LA, LO)
    G = {k: [] for k in ('h', 'p', 'd', 'v', 'vd')}
    for k, t in enumerate(T):
        c_la, c_lo = 55 - .04 * k, -35 + .55 * k   # une dépression qui file vers l'est
        tempete = 10.5 * np.exp(-(((LA - c_la) / 6) ** 2 + ((LO - c_lo) / 11) ** 2))
        med = 2.8 * np.exp(-(((LA - 42) / 2) ** 2 + ((LO - 5) / 4) ** 2)) * (k > 20)
        h = 1.2 + .6 * np.sin(LA / 7) + tempete + med + .25 * np.sin(LO / 5 + k / 4)
        h = np.where(terre, np.nan, h)
        G['h'].append(h); G['p'].append(np.where(terre, np.nan, 7 + .9 * tempete + 2 * (LO < -5)))
        G['d'].append(np.where(terre, np.nan, (np.degrees(np.arctan2(LO - c_lo, LA - c_la)) + 180 + 270) % 360))
        G['v'].append(np.where(terre, np.nan, 15 + 6 * tempete)); G['vd'].append(np.where(terre, np.nan, 250 + 0 * LA))
    return run, T, lat, lon, {k: np.stack(v).astype('f4') for k, v in G.items()}

RUN = TT = LAT = LON = G = None
try:
    RUN, TT, LAT, LON, G = synth_wave() if SYNTH else gfs_wave()
    if SYNTH: NOW = dt.datetime(2026, 12, 12, 7, 30, tzinfo=UTC)
except Exception as e: log('GFS-Wave :', e); traceback.print_exc()
if G is None:
    log('pas de données GFS-Wave : on garde la publication précédente'); sys.exit(1)
K0 = int(np.argmin([abs((t - NOW).total_seconds()) for t in TT]))   # échéance la plus proche de maintenant
log(f'maintenant ≈ échéance {K0} ({TT[K0]:%d/%m %HZ})')

def echant(ch, la, lo, ordre=1):
    la = np.asarray(la, float); lo = np.asarray(lo, float); sh = la.shape
    yi = (LAT[0] - la.ravel()) / .25; xi = (lo.ravel() - LON[0]) / .25
    return ndimage.map_coordinates(ch, [yi, xi], order=ordre, mode='nearest').reshape(sh)
def comble(ch):
    """remplit la terre par la valeur de mer la plus proche (pour l'interpolation près des côtes)"""
    nan = ~np.isfinite(ch)
    if not nan.any(): return ch
    idx = ndimage.distance_transform_edt(nan, return_distances=False, return_indices=True)
    return ch[tuple(idx)]
def val_point(k, kt, la, lo):
    """valeur du champ k à l'échéance kt au point (la, lo), case de mer la plus proche"""
    iy = int(round((LAT[0] - la) / .25)); ix = int(round((lo - LON[0]) / .25))
    ch = G[k][kt]; best = None
    for r in range(0, 6):
        y0, y1, x0, x1 = max(0, iy - r), min(len(LAT), iy + r + 1), max(0, ix - r), min(len(LON), ix + r + 1)
        b = ch[y0:y1, x0:x1]
        if np.isfinite(b).any():
            yy, xx = np.nonzero(np.isfinite(b)); j = np.argmin((yy + y0 - iy) ** 2 + (xx + x0 - ix) ** 2)
            return float(b[yy[j], xx[j]])
    return best

# ====================================================================== 2. spots (Open-Meteo Marine + vent)
MARINE = 'https://marine-api.open-meteo.com/v1/marine'
METEO = 'https://api.open-meteo.com/v1/forecast'
def open_meteo(url, params, timeout=90):
    r = _get(url + '?' + '&'.join(f'{k}={v}' for k, v in params.items()), timeout, 3)
    j = r.json(); return j if isinstance(j, list) else [j]
SP = {}   # id -> {'t': [datetimes], 'h','p','d','sh','sp','sd','v','vd','raf'}
def spots_open_meteo():
    la = ','.join(f'{s[4]:.3f}' for s in SPOTS); lo = ','.join(f'{s[5]:.3f}' for s in SPOTS)
    mar = open_meteo(MARINE, {'latitude': la, 'longitude': lo, 'hourly': 'wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction',
                              'timezone': 'GMT', 'past_days': 1, 'forecast_days': 4, 'cell_selection': 'sea'})
    vent = open_meteo(METEO, {'latitude': la, 'longitude': lo, 'hourly': 'wind_speed_10m,wind_direction_10m,wind_gusts_10m', 'timezone': 'GMT', 'past_days': 1, 'forecast_days': 4})
    for s, a, b in zip(SPOTS, mar, vent):
        ha = a.get('hourly', {}); hb = b.get('hourly', {})
        t = [dt.datetime.fromisoformat(x).replace(tzinfo=UTC) for x in ha.get('time', [])]
        arr = lambda d, k: np.array([np.nan if x is None else x for x in d.get(k, [])], float)
        o = {'t': t, 'h': arr(ha, 'wave_height'), 'p': arr(ha, 'wave_period'), 'd': arr(ha, 'wave_direction'),
             'sh': arr(ha, 'swell_wave_height'), 'sp': arr(ha, 'swell_wave_period'), 'sd': arr(ha, 'swell_wave_direction')}
        tb = [dt.datetime.fromisoformat(x).replace(tzinfo=UTC) for x in hb.get('time', [])]
        vv = {k: arr(hb, n) for k, n in (('v', 'wind_speed_10m'), ('vd', 'wind_direction_10m'), ('raf', 'wind_gusts_10m'))}
        pos = {x: i for i, x in enumerate(tb)}
        for k in ('v', 'vd', 'raf'): o[k] = np.array([vv[k][pos[x]] if x in pos and pos[x] < len(vv[k]) else np.nan for x in t])
        if len(t) and np.isfinite(o['h']).sum() > 10: SP[s[0]] = o
    log(f'spots Open-Meteo : {len(SP)} sur {len(SPOTS)}')
def spots_gfs(manquants):
    """repli : valeurs GFS-Wave au point de mer le plus proche, toutes les 3 h"""
    for s in SPOTS:
        if s[0] not in manquants: continue
        o = {'t': list(TT)}
        for k in ('h', 'p', 'd', 'v', 'vd'): o[k] = np.array([val_point(k, kt, s[4], s[5]) or np.nan for kt in range(len(TT))], float)
        o['sh'] = o['h']; o['sp'] = o['p']; o['sd'] = o['d']; o['raf'] = o['v'] * 1.35
        SP[s[0]] = o
def spots_synth():
    for i, s in enumerate(SPOTS):
        t = [NOW.replace(minute=0, second=0, microsecond=0) - dt.timedelta(hours=24) + dt.timedelta(hours=k) for k in range(24 * 5)]
        atl = s[5] < 0; x = np.arange(len(t))
        h = (1.8 if atl else .6) + (1.3 if atl else .5) * np.sin(x / 17 + i / 5) + (2.5 * np.exp(-((x - 70) / 12) ** 2) if atl and s[4] > 47 else 0)
        SP[s[0]] = {'t': t, 'h': np.clip(h, .1, None), 'p': np.full(len(t), 11.0 if atl else 6.0), 'd': np.full(len(t), 285.0 if atl else 140.0),
                    'sh': np.clip(h * .8, .1, None), 'sp': np.full(len(t), 12.0 if atl else 6.5), 'sd': np.full(len(t), 290.0 if atl else 150.0),
                    'v': 12 + 10 * np.sin(x / 9 + i), 'vd': np.full(len(t), 80.0 if i % 2 else 260.0), 'raf': 20 + 15 * np.sin(x / 9 + i)}
try:
    if SYNTH: spots_synth()
    else: spots_open_meteo()
except Exception as e: log('spots Open-Meteo :', e)
manq = [s[0] for s in SPOTS if s[0] not in SP]
if manq:
    log(f'spots sans Open-Meteo ({len(manq)}) : valeurs GFS-Wave'); spots_gfs(set(manq))
SRC_SPOTS = 'gfs' if len(manq) == len(SPOTS) else 'open-meteo'

# ====================================================================== 3. « d'habitude » : ERA5 1991-2020 (maximum quotidien), par morceaux, gardé dans le cache
CLIM = lit_json('normales.json', {'ans': {}, 'v': 1})   # ans[str(année)][région] = 365 valeurs (max quotidien de la hauteur des vagues)
ANS_CLIM = list(range(1991, 2021))
def j365(d):
    k = d.timetuple().tm_yday - 1
    if d.month > 2 and d.year % 4 == 0 and (d.year % 100 or d.year % 400 == 0): k -= 1
    return min(k, 364)
def normales_morceau(n_ans=5):
    faits = {y for y in CLIM['ans'] if all(r[0] in CLIM['ans'][y] for r in REGIONS)}
    a_faire = [y for y in ANS_CLIM if str(y) not in faits][:n_ans]
    if not a_faire: return
    la = ','.join(str(r[3][0]) for r in REGIONS); lo = ','.join(str(r[3][1]) for r in REGIONS)
    for modele in ('era5_ocean', None):
        try:
            p = {'latitude': la, 'longitude': lo, 'daily': 'wave_height_max', 'timezone': 'GMT', 'start_date': f'{a_faire[0]}-01-01', 'end_date': f'{a_faire[-1]}-12-31', 'cell_selection': 'sea'}
            if modele: p['models'] = modele
            rep = open_meteo(MARINE, p, 180)
            for r, j in zip(REGIONS, rep):
                d = j.get('daily', {}); jours = d.get('time', []); v = d.get('wave_height_max', []) or d.get(f'wave_height_max_{modele}', [])
                for t, x in zip(jours, v):
                    if x is None: continue
                    t = dt.date.fromisoformat(t); CLIM['ans'].setdefault(str(t.year), {}).setdefault(r[0], [None] * 365)[j365(t)] = round(x, 2)
            log(f'normales : années {a_faire[0]}-{a_faire[-1]} récupérées ({modele or "modèle par défaut"})'); return
        except Exception as e: log(f'normales ({modele}) :', str(e)[:200])
def normale(reg, d):
    """médiane et 90ᵉ centile du maximum quotidien, ±15 jours autour de la date, sur les années disponibles"""
    v = []
    for y, R in CLIM['ans'].items():
        a = R.get(reg)
        if not a: continue
        k = j365(d)
        v += [a[(k + i) % 365] for i in range(-15, 16) if a[(k + i) % 365] is not None]
    if len(v) < 120: return None, None, 0
    return float(np.median(v)), float(np.percentile(v, 90)), len({y for y, R in CLIM['ans'].items() if R.get(reg)})
try:
    if not SYNTH: normales_morceau(6)
    else:
        rng = np.random.default_rng(3)
        for y in ANS_CLIM:
            CLIM['ans'][str(y)] = {r[0]: [round(float(max(.2, (2.6 if r[3][1] < 0 else 1.1) * (1 + .4 * math.cos(2 * math.pi * k / 365)) * rng.lognormal(0, .35))), 2) for k in range(365)] for r in REGIONS}
except Exception as e: log('normales :', e)

# ====================================================================== 4. analyses
HIST = lit_json('historique.json', {})    # date -> résumé du jour (régions, tempêtes, spots)
TITRES = lit_json('titres.json', [])
AUJ = NOW.astimezone(PARIS).date()
HIER = HIST.get((AUJ - dt.timedelta(days=1)).isoformat())
LA2, LO2 = np.meshgrid(LAT, LON, indexing='ij')
H = G['h']
FUT = [k for k, t in enumerate(TT) if t >= TT[K0]]

# régions côtières : cases de mer de la boîte proches de la terre (≤ 3 cases, ~ 30 km)
from global_land_mask import globe
TERRE = globe.is_land(LA2, LO2) | ~np.isfinite(H[K0])
PRES = ndimage.binary_dilation(TERRE, iterations=3) & ~TERRE
REG = {}
for rid, nom, (a0, a1, b0, b1), ref in REGIONS:
    msk = PRES & (LA2 >= a0) & (LA2 <= a1) & (LO2 >= b0) & (LO2 <= b1)
    if msk.sum() < 3: msk = ~TERRE & (LA2 >= a0) & (LA2 <= a1) & (LO2 >= b0) & (LO2 <= b1)
    s = np.array([np.nanmax(np.where(msk, H[k], np.nan)) if np.isfinite(np.where(msk, H[k], np.nan)).any() else np.nan for k in range(len(TT))])
    if not np.isfinite(s).any(): continue
    fut = [k for k in FUT if np.isfinite(s[k])]
    k5 = max(fut, key=lambda k: s[k]); k24 = max([k for k in fut if TT[k] <= TT[K0] + dt.timedelta(hours=24)] or [K0], key=lambda k: s[k])
    # où se produit le maximum (pour placer une note)
    hm = np.where(msk, H[k5], -1); iy, ix = np.unravel_index(np.nanargmax(hm), hm.shape)
    med, p90, n = normale(rid, AUJ)
    REG[rid] = {'id': rid, 'nom': nom, 'maintenant': r2(s[K0], 1), 'max24': r2(s[k24], 1), 'max5j': r2(s[k5], 1), 't_max': iso(TT[k5]), 'quand': moment(TT[k5]),
                'la': r2(LAT[iy], 2), 'lo': r2(LON[ix], 2), 'serie': [r2(x, 1) for x in s[K0:]],
                'habitude': r2(med, 1), 'p90': r2(p90, 1), 'n_ans': n, 'rapport': r2(s[k24] / med, 2) if med else None}
log('régions :', ', '.join(f"{r['id']} {r['maintenant']}→{r['max5j']} m" for r in REG.values()))

# tempêtes en mer : maxima de Hs ≥ 7 m sur 5 jours, séparés de ≥ 1200 km ou ≥ 36 h
TEMP = []
try:
    cand = []
    for k in FUT:
        h = np.nan_to_num(H[k]); lab, n = ndimage.label(h >= 7)
        for i in range(1, n + 1):
            z = lab == i
            if z.sum() < 6: continue
            hz = np.where(z, h, 0); iy, ix = np.unravel_index(np.argmax(hz), hz.shape)
            cand.append((float(h[iy, ix]), k, float(LAT[iy]), float(LON[ix])))
    cand.sort(reverse=True)
    for hmax, k, la, lo in cand:
        if any(dist_km(la, lo, t['la'], t['lo']) < 1200 and abs((TT[k] - dt.datetime.fromisoformat(t['t'].replace('Z', '+00:00'))).total_seconds()) < 36 * 3600 for t in TEMP): continue
        if any(t['ou'] == lieu(la, lo) for t in TEMP): continue
        brest = dist_km(la, lo, 48.4, -4.5)
        TEMP.append({'ou': lieu(la, lo), 'hs': r2(hmax, 1), 't': iso(TT[k]), 'quand': moment(TT[k]), 'la': r2(la, 2), 'lo': r2(lo, 2), 'dist_france_km': int(brest),
                     'mer': 'med' if lo > -6 and la < 46 else 'atl'})
        if len(TEMP) >= 4: break
except Exception as e: log('tempêtes :', e); traceback.print_exc()
log('tempêtes :', '; '.join(f"{t['hs']} m {t['ou']} ({t['quand']})" for t in TEMP) or 'aucune')

# plus forte vague prévue près des côtes françaises
COTE = None
if REG:
    r = max(REG.values(), key=lambda r: r['max5j'] or 0)
    COTE = {'hs': r['max5j'], 'region': r['id'], 'nom': r['nom'], 't': r['t_max'], 'quand': r['quand'], 'la': r['la'], 'lo': r['lo'],
            'habitude': r['habitude'], 'rapport': r2(r['max5j'] / r['habitude'], 2) if r['habitude'] else None}

# ---------------------------------------------------------------------- spots : maintenant, note, meilleur moment, 3 jours
def note(h, raf, p=None):
    if h is None or not np.isfinite(h): return None, None
    if h >= 4.5 or (raf is not None and np.isfinite(raf) and raf >= 75): return 'dangereux', 3
    if h >= 2.5: return 'grosse mer', 2
    if h >= .6: return ('belle houle', 1) if p is None or not np.isfinite(p) or p >= 7 else ('mer agitée', 1)
    return 'calme', 0
def ecart_angle(a, b): return abs(((a - b) + 180) % 360 - 180)
def score_surf(h, p, v, vd, cote):
    if not all(np.isfinite(x) for x in (h, p)): return -1
    sh = math.exp(-((h - 1.6) / .9) ** 2) if h < 1.6 else math.exp(-((h - 1.6) / 1.4) ** 2)
    sp = min(1, max(0, (p - 6) / 7))
    if not np.isfinite(v): sv = .6
    elif v <= 8: sv = 1
    else:
        off = (cote + 180) % 360   # vent qui souffle de la terre vers la mer
        sv = max(0, 1 - v / 40) * (.55 + .45 * math.cos(math.radians(ecart_angle(vd, off)))) if np.isfinite(vd) else max(0, 1 - v / 40)
    return sh * (.35 + .65 * sp) * sv
SPOTS_J = []
for sid, nom, ou, typ, la, lo, cote in SPOTS:
    o = SP.get(sid)
    if not o: continue
    t = o['t']; kt = int(np.argmin([abs((x - NOW).total_seconds()) for x in t])) if t else None
    g = lambda k, i: r2(o[k][i], 1) if i is not None and i < len(o[k]) and np.isfinite(o[k][i]) else None
    mn = {'t': iso(t[kt]), 'h': g('h', kt), 'p': g('p', kt), 'dir': g('d', kt), 'dir_txt': dir_txt(o['d'][kt]), 'houle_h': g('sh', kt), 'houle_p': g('sp', kt),
          'houle_dir': g('sd', kt), 'vent': g('v', kt), 'vent_dir': g('vd', kt), 'vent_dir_txt': dir_txt(o['vd'][kt]), 'raf': g('raf', kt)}
    nt, nn = note(mn['h'], mn['raf'], mn['p'])
    # 3 prochains jours, toutes les 3 h
    fin = NOW + dt.timedelta(hours=72)
    idx = [i for i, x in enumerate(t) if NOW - dt.timedelta(hours=1) <= x <= fin and x.hour % 3 == 0]
    prev = [{'t': iso(t[i]), 'h': g('h', i), 'p': g('p', i), 'dir': g('d', i), 'vent': g('v', i), 'raf': g('raf', i)} for i in idx]
    # meilleur moment de jour (8 h - 18 h, heure de Paris)
    jour = [i for i in idx if 8 <= t[i].astimezone(PARIS).hour <= 18]
    best = None
    if jour:
        if typ == 'surf':
            sc = [score_surf(o['h'][i], o['p'][i], o['v'][i], o['vd'][i], cote) for i in jour]; bi = jour[int(np.argmax(sc))]
            if max(sc) > .15:
                pq = 'vagues bien rangées' if o['p'][bi] >= 10 else 'houle courte'
                pv = 'peu de vent' if np.isfinite(o['v'][bi]) and o['v'][bi] <= 12 else 'vent de terre' if np.isfinite(o['vd'][bi]) and ecart_angle(o['vd'][bi], (cote + 180) % 360) < 60 else 'un peu de vent'
                best = {'t': iso(t[bi]), 'txt': moment(t[bi]), 'h': g('h', bi), 'p': g('p', bi), 'pourquoi': f'{m(o["h"][bi])}, {pq}, {pv}', 'genre': 'surf'}
            else: best = {'t': None, 'txt': None, 'h': None, 'p': None, 'pourquoi': 'pas de bon créneau pour surfer', 'genre': 'surf'}
        else:
            sc = [o['h'][i] + (o['v'][i] / 40 if np.isfinite(o['v'][i]) else 0) if np.isfinite(o['h'][i]) else 99 for i in jour]; bi = jour[int(np.argmin(sc))]
            best = {'t': iso(t[bi]), 'txt': moment(t[bi]), 'h': g('h', bi), 'p': g('p', bi), 'pourquoi': f'mer la plus calme : {m(o["h"][bi])}', 'genre': 'calme'}
    # comparaison à d'habitude (région la plus proche)
    rid = min(REGIONS, key=lambda r: dist_km(la, lo, r[3][0], r[3][1]))[0]
    hmax24 = np.nanmax([o['h'][i] for i in idx[:9]]) if idx else np.nan
    med = REG.get(rid, {}).get('habitude')
    SPOTS_J.append({'id': sid, 'nom': nom, 'ou': ou, 'type': typ, 'la': la, 'lo': lo, 'region': rid, 'maintenant': mn, 'note': nt, 'note_niv': nn, 'meilleur': best,
                    'max24': r2(hmax24, 1), 'habitude': med, 'rapport': r2(hmax24 / med, 2) if med and np.isfinite(hmax24) else None, 'prev': prev})
log(f'spots : {len(SPOTS_J)} (source {SRC_SPOTS})')

# ====================================================================== 5. cartes
PAL = [(0, '#EAF4F7'), (.5, '#C4E4EE'), (1, '#8DCDE0'), (1.5, '#55B2D3'), (2, '#3194C6'), (3, '#2F6EB4'), (4, '#F2C14E'), (5, '#F08A3C'),
       (6, '#E0533A'), (8, '#B3172F'), (10, '#7A0E3A'), (14, '#3D0626')]
def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
TERRE_C, COTE_C = hexrgb('#1E2A44'), hexrgb('#8A97AE')
def colorise(v):
    xs = [p[0] for p in PAL]; cs = np.array([hexrgb(p[1]) for p in PAL])
    v = np.clip(np.nan_to_num(v), xs[0], xs[-1]); return np.stack([np.interp(v, xs, cs[:, i]) for i in range(3)], -1)
_MASQUES = {}
def grille_carte(nom, W):
    lo0, la0, lo1, la1 = BBOX[nom]; k = math.cos(math.radians((la0 + la1) / 2))
    Hh = int(round(W * (la1 - la0) / ((lo1 - lo0) * k)))
    LO = lo0 + (np.arange(W) + .5) / W * (lo1 - lo0); LA = la1 - (np.arange(Hh) + .5) / Hh * (la1 - la0)
    LA, LO = np.meshgrid(LA, LO, indexing='ij')
    if (nom, W) not in _MASQUES:
        terre = globe.is_land(LA, LO); _MASQUES[nom, W] = (terre, terre & ndimage.binary_dilation(~terre), ndimage.gaussian_filter(terre.astype(float), 2.5))
    return LA, LO, _MASQUES[nom, W]
def carte(nom, k, W, fichier, q=80, fleches=True):
    LA, LO, (terre, cote, flou) = grille_carte(nom, W)
    hc = comble(H[k]); h = echant(hc, LA, LO); rgb = colorise(h)
    land = TERRE_C[None, None] * (1 + .22 * (1 - flou[..., None]))
    rgb = np.where(terre[..., None], land, rgb); rgb[cote] = COTE_C
    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))
    if fleches:   # traits dans le sens où vont les vagues (direction de la houle principale + 180°)
        S = 2; grand = img.resize((img.width * S, img.height * S), Image.BILINEAR); dr = ImageDraw.Draw(grand)
        pas = max(34, W // 26)
        ys, xs = np.mgrid[pas // 2:img.height:pas, pas // 2:img.width:pas]; ys, xs = ys.ravel(), xs.ravel()
        ok = ~terre[ys, xs]; ys, xs = ys[ok], xs[ok]
        la, lo = LA[ys, xs], LO[ys, xs]
        hv = echant(hc, la, lo); dv = echant(comble(G['d'][k]), la, lo, 0); pv = echant(comble(G['p'][k]), la, lo)
        for x, y, h_, d_, p_ in zip(xs, ys, hv, dv, pv):
            if not np.isfinite(h_) or h_ < .3 or not np.isfinite(d_): continue
            L = pas * (.35 + .35 * min(1, max(0, ((p_ if np.isfinite(p_) else 8) - 5) / 10)))
            a = math.radians(d_ + 180)   # vers où vont les vagues
            dx, dy = math.sin(a) * L / 2, -math.cos(a) * L / 2
            c = (255, 255, 255) if h_ < 4 else (255, 248, 230)
            x0, y0, x1, y1 = (x - dx) * S, (y - dy) * S, (x + dx) * S, (y + dy) * S
            dr.line([(x0, y0), (x1, y1)], fill=c, width=3)
            for s_ in (-1, 1):   # petite pointe
                b = a + math.pi + s_ * .5; dr.line([(x1, y1), (x1 + math.sin(b) * 5 * S, y1 - math.cos(b) * 5 * S)], fill=c, width=3)
        img = grand.resize(img.size, Image.LANCZOS)
    img.save(os.path.join(SORTIE, fichier), 'WEBP', quality=q, method=5)
    return img.size
def xy(nom, la, lo):
    lo0, la0, lo1, la1 = BBOX[nom]; return r2((lo - lo0) / (lo1 - lo0), 4), r2((la1 - la) / (la1 - la0), 4)
CARTES = {}
try:
    for f in glob.glob(os.path.join(SORTIE, '*.webp')): os.remove(f)   # la branche ne garde que le run du jour
    for nom in BBOX:
        W = LARG[nom]; taille = carte(nom, K0, W, f'{nom}.webp'); carte(nom, K0, W * 2, f'{nom}_hd.webp', q=74)
        pas_anim = 1 if nom == 'france' else 2   # France toutes les 3 h, Atlantique toutes les 6 h
        anim = []
        for k in FUT[::pas_anim]:
            f = f'{nom}_{(TT[k] - RUN).total_seconds() / 3600:03.0f}.webp'; carte(nom, k, 760, f, q=62, fleches=nom == 'france'); anim.append({'f': f, 't': iso(TT[k])})
        CARTES[nom] = {'img': f'{nom}.webp', 'hd': f'{nom}_hd.webp', 'bbox': BBOX[nom], 'taille': list(taille), 'taille_hd': [taille[0] * 2, taille[1] * 2], 'anim': anim}
        log(f'carte {nom} {taille[0]}×{taille[1]}, animation {len(anim)} images')
    tot = sum(os.path.getsize(f) for f in glob.glob(os.path.join(SORTIE, '*.webp')))
    log(f'cartes : {tot // 1024} Ko au total')
except Exception as e: log('cartes :', e); traceback.print_exc()

# ====================================================================== 6. textes
def nomr(rid): return {'manche': 'la Manche', 'bretagne': 'la Bretagne', 'gascogne': 'les côtes de Vendée, des Charentes et de Gironde', 'basque': 'les Landes et le Pays basque',
                       'lion': 'le golfe du Lion', 'azur': 'la Provence et la Côte d’Azur', 'corse': 'la Corse'}.get(rid, rid)
def sur(rid): return {'manche': 'en Manche', 'bretagne': 'en Bretagne', 'gascogne': 'de la Vendée à la Gironde', 'basque': 'sur les Landes et le Pays basque',
                      'lion': 'dans le golfe du Lion', 'azur': 'sur la Côte d’Azur', 'corse': 'autour de la Corse'}.get(rid, rid)
cands = []   # (poids, clé, titre, texte, carte, la, lo, note)
# a. mer forte près de nos côtes d'ici demain
for r in REG.values():
    if (r['max24'] or 0) >= 2.5:
        hab = f' C’est {fr(r["rapport"], 1)} fois plus que d’habitude à cette saison.' if r['rapport'] and r['rapport'] >= 1.5 else ''
        k24 = max([k for k in FUT if TT[k] <= TT[K0] + dt.timedelta(hours=24)], key=lambda k: REG[r['id']]['serie'][k - K0] or 0) if r['serie'] else K0
        q = moment(TT[k24]) if k24 != K0 else 'en ce moment'
        cands.append((72 + 10 * r['max24'] + (15 if r['rapport'] and r['rapport'] >= 1.8 else 0), f'fort-{r["id"]}-{AUJ}', f'Mer forte {sur(r["id"])} : jusqu’à {m(r["max24"])} {q}',
                      f'Les vagues les plus hautes de nos côtes d’ici demain sont {sur(r["id"])}.{hab}', 'france', r['la'], r['lo'], f'{m(r["max24"])} {q}'))
# b. plus forte vague prévue près des côtes sur 5 jours
if COTE and COTE['hs'] and COTE['hs'] >= 3:
    rap = COTE['rapport']; jours_ = max(0, (dt.datetime.fromisoformat(COTE['t'].replace('Z', '+00:00')) - NOW).total_seconds() / 86400)
    hab = f' C’est {fr(rap, 1)} fois plus que d’habitude à cette saison.' if rap and rap >= 1.5 else ''
    cands.append((55 + 8 * COTE['hs'] - 3 * jours_ + (25 if rap and rap >= 1.8 else 0), f'cote-{COTE["region"]}-{round(COTE["hs"])}', f'Grosse mer {sur(COTE["region"])} : jusqu’à {m(COTE["hs"])} {COTE["quand"]}',
                  f'Les vagues les plus hautes près de nos côtes sont attendues {sur(COTE["region"])}, {COTE["quand"]}.{hab}', 'france', COTE['la'], COTE['lo'], f'Jusqu’à {m(COTE["hs"])} {COTE["quand"]}'))
# b2. tempête au large
if TEMP:
    T1 = TEMP[0]; vers = T1['mer'] == 'atl' and T1['lo'] > -50 and T1['la'] < 62
    suite = ' Sa houle devrait atteindre nos côtes atlantiques dans les jours suivants.' if vers else ''
    cands.append((40 + 3 * T1['hs'] + (15 if vers else 0), f'tempete-{T1["ou"]}-{T1["t"][:10]}', f'Tempête {T1["ou"]} : des vagues de {m(T1["hs"])} {T1["quand"]}',
                  f'Le creux le plus fort de la semaine se forme {T1["ou"]}, {T1["quand"]}.{suite}', 'atlantique', T1['la'], T1['lo'], f'{m(T1["hs"])} {T1["quand"]}'))
# c. belle houle pour surfer
surf = [s for s in SPOTS_J if s['type'] == 'surf' and s['meilleur'] and s['meilleur']['t']]
if surf:
    S1 = max(surf, key=lambda s: score_surf(s['meilleur']['h'] or 0, s['meilleur']['p'] or 0, 5, 0, 0))
    if S1['meilleur']['h'] and 1 <= S1['meilleur']['h'] <= 3 and (S1['meilleur']['p'] or 0) >= 10:
        cands.append((50, f'surf-{S1["id"]}-{S1["meilleur"]["t"][:10]}', f'Belle houle pour surfer à {S1["nom"]} {S1["meilleur"]["txt"]}',
                      f'{S1["meilleur"]["pourquoi"][:1].upper()}{S1["meilleur"]["pourquoi"][1:]}. Le meilleur créneau des trois prochains jours sur nos côtes.', 'france', S1['la'], S1['lo'], f'{S1["nom"]} : {S1["meilleur"]["txt"]}'))
# d. calme plat
if REG and max((r['max24'] or 0) for r in REG.values()) < 1.2:
    cands.append((40, f'calme-{AUJ}', 'Mer calme sur toutes nos côtes', 'Moins d’un mètre de vagues partout d’ici demain, de la Manche à la Corse. Idéal pour sortir en mer.', 'france', 46.5, 1.5, None))
if not cands and REG:
    r = max(REG.values(), key=lambda r: r['max5j'] or 0)
    cands.append((30, f'max-{r["id"]}', f'Les plus belles vagues {sur(r["id"])} {r["quand"]}', f'Jusqu’à {m(r["max5j"])} attendus {sur(r["id"])}. Ailleurs, la mer reste peu agitée.', 'france', r['la'], r['lo'], f'{m(r["max5j"])} {r["quand"]}'))
recents = {t['cle'] for t in [t for t in TITRES if t.get('date') != AUJ.isoformat()][-3:]}   # les titres des jours précédents (pas celui du run précédent du même jour)
cands = [(p - (35 if c in recents else 0), c, *rest) for p, c, *rest in cands]
cands.sort(key=lambda c: -c[0])
UNE = None
if cands:
    p, cle, titre, texte, cartek, la, lo, nt = cands[0]
    x, y = xy(cartek, la, lo)
    UNE = {'titre': titre, 'texte': texte, 'carte': cartek, 'la': r2(la, 2), 'lo': r2(lo, 2), 'x': x, 'y': y, 'note': nt or 'Le fait du jour', 'cle': cle}

# phrase d'ensemble
def phrase():
    if not REG: return None
    atl = [r for r in REG.values() if r['id'] in ('manche', 'bretagne', 'gascogne', 'basque')]; med = [r for r in REG.values() if r['id'] in ('lion', 'azur', 'corse')]
    ma = max((r['max24'] or 0) for r in atl) if atl else 0; mm = max((r['max24'] or 0) for r in med) if med else 0
    qa = 'mer calme' if ma < 1 else 'houle modérée' if ma < 2.5 else 'grosse houle' if ma < 4.5 else 'très grosse mer'
    qm = 'calme' if mm < .8 else 'peu agitée' if mm < 1.5 else 'agitée' if mm < 2.5 else 'forte'
    return f'D’ici demain : {qa} côté Atlantique et Manche (jusqu’à {m(ma)}), mer {qm} en Méditerranée (jusqu’à {m(mm)}).'

# quoi de neuf depuis hier
NEUF = []
try:
    if HIER:
        for r in REG.values():
            h = HIER.get('regions', {}).get(r['id'])
            if not h or r['max5j'] is None or h.get('max5j') is None: continue
            dlt = r['max5j'] - h['max5j']
            if dlt >= 1: NEUF.append((dlt, {'t': f'{r["nom"]} : la houle grossit', 'x': f'Jusqu’à {m(r["max5j"])} attendus {r["quand"]}, contre {m(h["max5j"])} annoncés hier', 'c': '#E0533A'}))
            elif dlt <= -1: NEUF.append((-dlt, {'t': f'{r["nom"]} : la mer se calme', 'x': f'Pas plus de {m(r["max5j"])} sur cinq jours, contre {m(h["max5j"])} annoncés hier', 'c': '#3194C6'}))
        ou_hier = {t['ou'] for t in HIER.get('tempetes', [])}
        for t in TEMP[:2]:
            if t['ou'] not in ou_hier: NEUF.append((t['hs'] / 3, {'t': f'Nouvelle tempête {t["ou"]}', 'x': f'Des vagues de {m(t["hs"])} {t["quand"]}', 'c': '#B3172F'}))
    if not NEUF and TEMP: NEUF.append((1, {'t': f'Tempête {TEMP[0]["ou"]}', 'x': f'Des vagues de {m(TEMP[0]["hs"])} {TEMP[0]["quand"]}', 'c': '#B3172F'}))
    if len(NEUF) < 3 and surf:
        s = max(surf, key=lambda s: score_surf(s['meilleur']['h'] or 0, s['meilleur']['p'] or 0, 5, 0, 0))
        NEUF.append((.5, {'t': f'Surf : le meilleur créneau à {s["nom"]}', 'x': f'{s["meilleur"]["txt"][:1].upper()}{s["meilleur"]["txt"][1:]}, {s["meilleur"]["pourquoi"]}', 'c': '#2F6EB4'}))
    NEUF = [n for _, n in sorted(NEUF, key=lambda x: -x[0])][:3]
except Exception as e: log('quoi de neuf :', e); traceback.print_exc(); NEUF = []

# ====================================================================== 7. jour.json
for t in TEMP:
    t['x'], t['y'] = xy('atlantique', t['la'], t['lo'])
    if BBOX['france'][0] <= t['lo'] <= BBOX['france'][2] and BBOX['france'][1] <= t['la'] <= BBOX['france'][3]: t['xf'], t['yf'] = xy('france', t['la'], t['lo'])
for r in REG.values(): r['x'], r['y'] = xy('france', r['la'], r['lo'])
for s in SPOTS_J: s['x'], s['y'] = xy('france', s['la'], s['lo'])
if COTE: COTE['x'], COTE['y'] = xy('france', COTE['la'], COTE['lo'])
une = {k: v for k, v in UNE.items() if k != 'cle'} if UNE else None
JOUR = {'date': AUJ.isoformat(), 'jour': f'{JOURS[AUJ.weekday()]} {AUJ.day if AUJ.day > 1 else "1er"} {MOIS[AUJ.month - 1]} {AUJ.year}',
        'maj': NOW.strftime('%Y-%m-%dT%H:%MZ') if not SYNTH else dt.datetime.now(UTC).strftime('%Y-%m-%dT%H:%MZ'),
        'run': RUN.strftime('%Y-%m-%dT%HZ'), 'maintenant': iso(TT[K0]),
        'une': une, 'phrase': phrase(), 'neuf': NEUF, 'cartes': CARTES,
        'legende': {'unite': 'm', 'titre': 'Hauteur des vagues', 'palette': [[v, c] for v, c in PAL], 'fleches': 'Les traits blancs montrent vers où va la houle ; plus ils sont longs, plus elle est longue (période).'},
        'cote_max': COTE, 'tempetes': TEMP, 'regions': list(REG.values()), 'spots': SPOTS_J, 'source_spots': SRC_SPOTS,
        'sources': 'Cartes et tempêtes : NOAA GFS-Wave (modèle WAVEWATCH III, grille 0,25°, prévisions toutes les 3 h sur 5 jours ; domaine public). '
                   'Spots : Open-Meteo (modèles de vagues Météo-France MFWAM, ECMWF WAM et DWD ; vent : modèles météo combinés), sous licence CC BY 4.0. '
                   '« D’habitude » : réanalyse ERA5 de l’ECMWF / Copernicus (maximum quotidien 1991-2020, via Open-Meteo). '
                   'Hauteur des vagues = hauteur significative (moyenne du tiers des plus hautes) : certaines vagues isolées peuvent être presque deux fois plus hautes.'}
json.dump(JOUR, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), allow_nan=False)
log('jour.json :', os.path.getsize(os.path.join(SORTIE, 'jour.json')) // 1024, 'Ko')
if UNE: log('une :', UNE['titre'])

# ====================================================================== 8. cache
try:
    HIST[AUJ.isoformat()] = {'regions': {r['id']: {'maintenant': r['maintenant'], 'max24': r['max24'], 'max5j': r['max5j']} for r in REG.values()},
                             'tempetes': [{'ou': t['ou'], 'hs': t['hs'], 't': t['t']} for t in TEMP], 'spots': {s['id']: s['max24'] for s in SPOTS_J}, 'run': JOUR['run']}
    garde = sorted(HIST)[-400:]; ecrit_json('historique.json', {k: HIST[k] for k in garde})
    TITRES = [t for t in TITRES if t.get('date') != AUJ.isoformat()]
    if UNE: TITRES.append({'date': AUJ.isoformat(), 'cle': UNE['cle'], 'titre': UNE['titre']})
    ecrit_json('titres.json', TITRES[-20:]); ecrit_json('normales.json', CLIM)
except Exception as e: log('cache :', e); traceback.print_exc()
log('fini')
