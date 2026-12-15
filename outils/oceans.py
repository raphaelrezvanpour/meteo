"""Température des océans : données du jour pour la page « Océans » d'Embellie (site/pages/oceans.js).

Source : NOAA OISST v2.1 (grille 0,25°, quotidienne) via ERDDAP ; courbes de l'année calculées ici sur une grille de 2° (un jour sur trois pour les années passées).
(Université du Maine, même jeu OISST). « D'habitude » = moyenne du même jour de 1991 à 2020.

Entrées : le dossier de cache (branche « oceans » reprise par le workflow) ; sortie : jour.json + cotes.json (cases de mer près des côtes, pour « près de chez toi »)
+ cartes .webp (écart et température, tuiles nettes pour le zoom) + cache mis à jour.
Usage : python outils/oceans.py [--synthetique]   (le mode synthétique fabrique de fausses données pour tester sans réseau)
Variables : OCEANS_SORTIE (défaut sortie_oceans), OCEANS_CACHE (défaut <sortie>/cache), OCEANS_DATE (AAAA-MM-JJ, pour forcer le jour).
"""
import datetime as dt, io, json, math, os, sys, time, traceback, urllib.parse
import numpy as np
from scipy import ndimage
from PIL import Image

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('OCEANS_SORTIE', 'sortie_oceans')
CACHE = os.environ.get('OCEANS_CACHE', os.path.join(SORTIE, 'cache'))
os.makedirs(SORTIE, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

ERDDAP = ['https://coastwatch.pfeg.noaa.gov/erddap', 'https://upwell.pfeg.noaa.gov/erddap']
DS = {'nrt': ['ncdcOisst21NrtAgg_LonPM180', 'ncdcOisst21NrtAgg'], 'fin': ['ncdcOisst21Agg_LonPM180', 'ncdcOisst21Agg']}
CR = 'https://climatereanalyzer.org/clim/sst_daily/json/'
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
NB = ' '
def fr(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def sg(v, n=1): return ('+' if round(v, n) > 0 else '') + fr(v, n) if round(v, n) != 0 else fr(0, n)
def r2(v, n=2): return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
def jm(d): return f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'

# ====================================================================== accès aux données
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-oceans (github.com/raphaelrezvanpour/meteo)'
_DSOK = {}
def _get(url, timeout=300, essais=4):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout)
            if r.status_code == 200: return r
            err = f'HTTP {r.status_code} {r.text[:600]!r}'
            if r.status_code in (400, 404): break
        except Exception as e: err = repr(e)[:300]
        time.sleep(4 * (i + 1))
    raise RuntimeError(f'{url[:160]} : {err}')

def _lit_nc(b):
    from scipy.io import netcdf_file
    f = netcdf_file(io.BytesIO(b), mmap=False); out = {}
    for k, v in f.variables.items():
        a = np.array(v.data, dtype=np.float64)
        att = v._attributes
        for fk in ('_FillValue', 'missing_value'):
            if fk in att: a[a == np.asarray(att[fk]).astype(np.float64).ravel()[0]] = np.nan
        if 'scale_factor' in att: a = a * float(att['scale_factor'])
        if 'add_offset' in att: a = a + float(att['add_offset'])
        out[k] = a
    return out

def ds_id(kind):
    """identifiant ERDDAP qui répond, et si ses longitudes vont de −180 à 180"""
    if kind in _DSOK: return _DSOK[kind]
    for base in ERDDAP:
        for d in DS[kind]:
            try:
                t = [dt.date.fromisoformat(_get(f'{base}/griddap/{d}.json?' + urllib.parse.quote(f'time[{i}]'), 60, 2).json()['table']['rows'][0][0][:10]) for i in ('0', 'last')]
                _DSOK[kind] = (base, d, d.endswith('PM180'), t[0], t[-1])
                log(f'ERDDAP {kind} : {base} {d} du {t[0]} au {t[-1]}')
                return _DSOK[kind]
            except Exception as e: log('  pas', d, 'sur', base, ':', str(e)[:160])
    for base in ERDDAP:   # pour le diagnostic : les jeux OISST que propose le serveur
        try:
            r = _get(f'{base}/search/index.json?page=1&itemsPerPage=200&searchFor=oisst', 60, 1).json()['table']
            k = r['columnNames'].index('Dataset ID'); log('  jeux OISST sur', base, ':', ', '.join(x[k] for x in r['rows']))
        except Exception as e: log('  recherche impossible sur', base, str(e)[:300])
    raise RuntimeError(f'aucun jeu ERDDAP {kind}')

def _premier_dernier(kind):
    base, d, pm, t0, t1 = ds_id(kind); return t0, t1

def erddap(kind, vars_, d0, d1, tpas=1, pas=1, box=None):
    """champ (temps, lat, lon) ; lat croissantes, lon de −180 à 180 ; box = (lat0, lat1, lon0, lon1) en degrés"""
    if SYNTH: return synth_champ(vars_, d0, d1, tpas, pas, box)
    base, d, pm, _, _ = ds_id(kind)
    la0, la1, lo0, lo1 = box or (-89.875, 89.875, -179.875, 179.875)
    if not pm: lo0, lo1 = (0.125, 359.875)   # grille 0-360 : on prend tout et on découpe après
    sel = f'[({d0.isoformat()}T12:00:00Z):{tpas}:({d1.isoformat()}T12:00:00Z)][(0.0)][({la0}):{pas}:({la1})][({lo0}):{pas}:({lo1})]'
    q = ','.join(v + sel for v in vars_)
    url = f'{base}/griddap/{d}.nc?' + urllib.parse.quote(q, safe=',')
    t = time.time(); r = _get(url, 600)
    o = _lit_nc(r.content)
    lat, lon = o['latitude'], o['longitude']
    tt = [dt.date(1970, 1, 1) + dt.timedelta(seconds=float(s)) for s in np.atleast_1d(o['time'])]
    res = {'dates': tt, 'lat': lat, 'lon': lon}
    for v in vars_: res[v] = o[v][:, 0] if o[v].ndim == 4 else o[v]
    if not pm:
        lon2 = np.where(lon > 180, lon - 360, lon); k = np.argsort(lon2); res['lon'] = lon2[k]
        for v in vars_: res[v] = res[v][..., k]
        if box:
            m = (res['lon'] >= box[2] - 1e-6) & (res['lon'] <= box[3] + 1e-6); res['lon'] = res['lon'][m]
            for v in vars_: res[v] = res[v][..., m]
    log(f'  {d} {",".join(vars_)} {d0}→{d1} pas {pas} : {len(r.content) / 1e6:.1f} Mo en {time.time() - t:.0f} s')
    return res

def champ(vars_, d0, d1, tpas=1, pas=1, box=None):
    """découpe la période entre le jeu définitif et le jeu « temps quasi réel » et recolle"""
    if SYNTH: return synth_champ(vars_, d0, d1, tpas, pas, box)
    f0, f1 = _premier_dernier('fin')
    parts = []
    if d0 <= f1: parts.append(erddap('fin', vars_, d0, min(d1, f1), tpas, pas, box))
    if d1 > f1:
        s = max(d0, f1 + dt.timedelta(days=1))
        if tpas > 1 and d0 <= f1:   # garder le même rythme d'échantillonnage
            n = (s - d0).days; s = d0 + dt.timedelta(days=math.ceil(n / tpas) * tpas)
        if s <= d1:
            n0, n1 = _premier_dernier('nrt'); s = max(s, n0)
            if s <= min(d1, n1): parts.append(erddap('nrt', vars_, s, min(d1, n1), tpas, pas, box))
    if not parts: raise RuntimeError(f'pas de données du {d0} au {d1}')
    if len(parts) == 1: return parts[0]
    res = {'dates': parts[0]['dates'] + parts[1]['dates'], 'lat': parts[0]['lat'], 'lon': parts[0]['lon']}
    for v in vars_:
        if all(v in p for p in parts): res[v] = np.concatenate([p[v] for p in parts], 0)
    return res

def dernier_jour():
    if SYNTH: return dt.date.fromisoformat(os.environ.get('OCEANS_DATE', '2026-12-10'))
    if os.environ.get('OCEANS_DATE'): return dt.date.fromisoformat(os.environ['OCEANS_DATE'])
    n0, n1 = _premier_dernier('nrt'); return n1

# ---------------------------------------------------------------------- données synthétiques (tests hors ligne)
_GLM = None
def terre_cases(lat, lon):
    global _GLM
    try:
        if _GLM is None:
            from global_land_mask import globe; _GLM = globe
        LA, LO = np.meshgrid(lat, lon, indexing='ij'); return _GLM.is_land(np.clip(LA, -89.99, 89.99), np.clip(LO, -179.999, 179.999))
    except Exception:
        return np.zeros((len(lat), len(lon)), bool)
def synth_champ(vars_, d0, d1, tpas, pas, box):
    la0, la1, lo0, lo1 = box or (-89.875, 89.875, -179.875, 179.875)
    lat = np.arange(-89.875, 90, .25)[::pas]; lon = np.arange(-179.875, 180, .25)[::pas]
    lat = lat[(lat >= la0 - 1e-6) & (lat <= la1 + 1e-6)]; lon = lon[(lon >= lo0 - 1e-6) & (lon <= lo1 + 1e-6)]
    dates = []; d = d0
    while d <= d1: dates.append(d); d += dt.timedelta(days=tpas)
    LA, LO = np.meshgrid(lat, lon, indexing='ij'); land = terre_cases(lat, lon)
    res = {'dates': dates, 'lat': lat, 'lon': lon}
    S, A, I = [], [], []
    for d in dates:
        doy = d.timetuple().tm_yday; ph = np.cos(2 * np.pi * (doy - 45) / 365.25)
        base = 28 * np.cos(np.radians(LA)) ** 1.6 - 1.8 + 3.5 * ph * np.sign(LA) * np.sin(np.radians(np.abs(LA))) ** .7
        rnd = np.random.default_rng(d.toordinal())
        tend = .018 * (d.year - 2005) + .6 * np.exp(-((LA - 40) ** 2 / 60 + (LO + 62) ** 2 / 120)) * (d.year >= 2026) * min(1, max(0, (doy - 300) / 20))
        bruit = ndimage.gaussian_filter(rnd.normal(0, 1, LA.shape), 3 / pas) * 2.2
        s = np.maximum(base + tend + bruit * .3, -1.8); s[land] = np.nan
        S.append(s); A.append(s - (base - .15)); I.append(np.where(LA > 72, .9, np.where(LA < -66, .8, 0.)) * ~land)
    if 'sst' in vars_: res['sst'] = np.array(S)
    if 'anom' in vars_: res['anom'] = np.array(A)
    if 'ice' in vars_: res['ice'] = np.array(I)
    return res
def synth_cr(nom):
    out = []
    for y in range(1982, 2027):
        k = np.arange(366 if y % 4 == 0 else 365); b = (20.4 if 'world' in nom else 22.3) + (.35 if 'world' in nom else 1.8) * np.cos(2 * np.pi * (k - 70) / 365) + .015 * (y - 2005)
        if y == 2026: b = b[:343]
        out.append({'name': str(y), 'data': [round(float(x), 2) for x in b]})
    out.append({'name': '1991-2020 mean', 'data': [round(float(20.4 + .35 * np.cos(2 * np.pi * (k - 70) / 365)), 2) for k in range(366)]})
    return out

# ====================================================================== grilles, zones, masques
LAT4 = np.arange(-89.875, 90, .25); LON4 = np.arange(-179.875, 180, .25)
def cosw(lat): return np.cos(np.radians(lat))[:, None]
def lon360(lo): return np.where(lo < 0, lo + 360, lo)

def masque(z, LA, LO):
    L3 = lon360(LO)
    if z == 'monde': return (LA >= -60) & (LA <= 60)
    if z == 'natl': return (LA >= 0) & (LA <= 60) & (LO >= -80) & (LO <= 0) & ~((LA < 30) & (LO < -78) & (LA > 7))   # 0-60° N, 80° O-0° (comme Climate Reanalyzer)
    if z == 'med': return (LA >= 30) & (LA <= 46) & (LO >= -5.5) & (LO <= 36.5) & ~((LO < 3) & (LA > 43.3)) & ~((LO > 26.5) & (LA > 40.3))
    if z == 'manche': return (LA >= 48.4) & (LA <= 61) & (LO >= -6) & (LO <= 9.8) & ~((LO < -2) & (LA > 52)) & ~((LO > 7.5) & (LA > 56.8))   # Manche et mer du Nord
    if z == 'paci': return (LA >= -60) & (LA <= 60) & (L3 >= 120) & (L3 <= 290) & ~((LA > 8) & (L3 > 262)) & ~((LA > -6) & (LA < 25) & (L3 < 128) & (L3 > 120) & False)
    if z == 'indien': return (LA >= -60) & (LA <= 30) & (LO >= 20) & (LO <= 120) & ~((LA > 12) & (LO < 44)) & ~((LA > 23) & (LO < 58)) & ~((LA > -8) & (LO > 100))
    if z == 'poles': return (LA >= 66.5) | (LA <= -60)
    if z == 'arct': return LA >= 66.5
    if z == 'aust': return LA <= -50
    if z.startswith('mer:'): return masque_mer(z[4:], LA, LO)
    raise KeyError(z)
def dans_boite(b, LA, LO):
    la0, la1, lo0, lo1 = b
    lon_ok = (LO >= lo0) & (LO <= lo1) if lo0 <= lo1 else (LO >= lo0) | (LO <= lo1)
    return (LA >= la0) & (LA <= la1) & lon_ok
def masque_mer(mid, LA, LO):
    """une mer de la francophonie : sa boîte, moins les boîtes des mers placées avant elle dans la liste"""
    m = np.ones(np.shape(LA), bool)
    for k, _, _, b, _ in MERS:
        if k == mid:
            m &= dans_boite(b, LA, LO)
            if k in ('med_o', 'adri', 'med_c', 'med_e'): m &= masque('med', LA, LO)   # pas l'Atlantique ni la mer Noire
            if k == 'caraibes': m &= ~((LO < -83.6) & (LA < 14.5))   # pas la côte Pacifique de l'Amérique centrale
            return m
        m &= ~dans_boite(b, LA, LO)
    raise KeyError(mid)
def moyenne(f, lat, lon, z, w=None):
    LA, LO = np.meshgrid(lat, lon, indexing='ij'); m = masque(z, LA, LO) & np.isfinite(f)
    if not m.any(): return np.nan
    ww = np.broadcast_to(cosw(lat), f.shape)[m]; return float((f[m] * ww).sum() / ww.sum())

ZONES = {  # sujet, genre (m/f), nombre (s/p), sous-titre, nom court pour les étiquettes
    'monde': ('Les océans', 'm', 'p', 'Tous les océans, entre 60° S et 60° N', 'Le monde'),
    'natl': ('L’Atlantique Nord', 'm', 's', 'De l’équateur au sud du Groenland', 'Atlantique Nord'),
    'med': ('La Méditerranée', 'f', 's', 'De Gibraltar au Levant', 'Méditerranée'),
    'manche': ('La Manche et la mer du Nord', 'f', 'p', 'De Brest à la Norvège', 'Manche et mer du Nord'),
    'paci': ('Le Pacifique', 'm', 's', 'Le plus grand océan, entre 60° S et 60° N', 'Pacifique'),
    'indien': ('L’océan Indien', 'm', 's', 'De l’Afrique à l’Australie', 'Océan Indien'),
    'poles': ('Les eaux polaires', 'f', 'p', 'Océan Arctique et océan Austral', 'Pôles')}
BBOX = {'monde': [-180, -70, 180, 75], 'natl': [-98, 0, 12, 68], 'med': [-7, 29.5, 37.5, 46.5], 'manche': [-16, 45, 20, 61],
        'paci': [120, -60, 290, 62], 'indien': [18, -55, 122, 30]}   # [lon0, lat0, lon1, lat1] ; paci en longitudes 0-360
ETIQ = [('Pacifique', -12, -100, 'paci'), ('Atlantique Nord', 24, -40, 'natl'), ('Océan Indien', -22, 72, 'indien'), ('Méditerranée', 35, 19, 'med'),
        ('Manche et mer du Nord', 51, 0, 'manche'), ('Océan Austral', -48, 40, 'aust')]
POINTS = {
    'monde': [],
    'natl': [('Au large de New York', 40.5, -64), ('Sud du Groenland', 57, -38), ('Açores', 38, -28), ('Mer des Caraïbes', 16, -70), ('Golfe de Gascogne', 45.5, -5)],
    'med': [('Mer d’Alboran', 36, -3.5), ('Golfe du Lion', 42.8, 4.2), ('Baléares', 39.3, 2.5), ('Mer Tyrrhénienne', 40, 12), ('Mer Ionienne', 37, 18.5), ('Mer Égée', 38, 25)],
    'manche': [('Mer d’Iroise', 48.4, -5.3), ('Manche centrale', 50, -2), ('Pas de Calais', 51, 1.6), ('Mer du Nord', 55, 3), ('Côte norvégienne', 58.5, 5)],
    'paci': [('Au large du Japon', 37, 146), ('Golfe d’Alaska', 56, -145), ('Pacifique équatorial', 0, -140), ('Au large du Pérou', -10, -82), ('Mer de Corail', -17, 155)],
    'indien': [('Mer d’Arabie', 15, 64), ('Golfe du Bengale', 14, 88), ('Au large de Madagascar', -20, 52), ('Océan Indien central', -10, 75), ('Ouest de l’Australie', -26, 108)],
    'poles': [('Mer de Barents', 74, 40), ('Mer de Beaufort', 73, -140), ('Mer de Weddell', -66, -40), ('Mer de Ross', -72, -175)]}
# mers de la francophonie : id, nom, sous-titre, boîte [lat0, lat1, lon0, lon1] (lon en −180..180 ; lon0 > lon1 : passe la ligne de changement de date),
# point de l'étiquette (lat, lon) ; ordre = priorité (une case de mer va à la première boîte qui la contient)
MERS = [('manche', 'La Manche', 'de la Bretagne au pas de Calais', [48.3, 51.2, -5.7, 2.6], (49.9, -2.6)),
        ('nord', 'La mer du Nord', 'de la Belgique à la Norvège', [51.0, 58.5, -2.5, 9.5], (54.5, 3.5)),
        ('gasc', 'Le golfe de Gascogne', 'de la Bretagne au Pays basque', [43.3, 48.2, -6.5, -1.0], (45.8, -3.8)),
        ('med_o', 'La Méditerranée occidentale', 'du Maghreb au golfe du Lion et à la Corse', [35.0, 44.5, -5.6, 9.6], (39.5, 4.5)),
        ('adri', 'L’Adriatique', 'entre l’Italie et les Balkans', [40.2, 46.0, 12.0, 20.0], (43.0, 15.5)),
        ('med_c', 'La Méditerranée centrale', 'de la Tunisie et de la Libye à la Corse et à l’Italie', [30.0, 44.5, 9.6, 20.0], (36.0, 15.5)),
        ('med_e', 'La Méditerranée orientale', 'de la Grèce au Liban et à l’Égypte', [30.0, 41.0, 20.0, 36.5], (34.0, 28.5)),
        ('atl_ibe', 'L’Atlantique au large du Maroc', 'du Portugal aux Canaries', [27.0, 43.3, -20.0, -5.6], (33.0, -13.0)),
        ('atl_ao', 'L’Atlantique au large du Sénégal', 'de la Mauritanie à la Guinée', [9.0, 27.0, -26.0, -12.0], (17.0, -20.0)),
        ('guinee', 'Le golfe de Guinée', 'de la Côte d’Ivoire au Congo', [-8.0, 9.0, -16.0, 14.0], (1.0, 1.0)),
        ('stlaurent', 'Le golfe du Saint-Laurent', 'du Québec aux provinces atlantiques', [45.5, 52.5, -71.5, -59.0], (48.6, -62.5)),
        ('atl_no', 'L’Atlantique au large de Terre-Neuve', 'de la Nouvelle-Écosse à Saint-Pierre-et-Miquelon', [40.0, 52.5, -71.5, -45.0], (44.0, -57.0)),
        ('caraibes', 'La mer des Caraïbes', 'les Antilles, d’Haïti à la Martinique', [9.0, 21.0, -88.0, -59.0], (15.0, -71.0)),
        ('guyane', 'L’Atlantique au large de la Guyane', 'de l’Amazone au Suriname', [1.5, 9.0, -58.0, -47.0], (6.5, -51.5)),
        ('mozambique', 'Le canal du Mozambique', 'de Mayotte et des Comores au sud de Madagascar', [-27.0, -10.0, 35.0, 48.5], (-18.0, 41.5)),
        ('indien_so', 'Le sud-ouest de l’océan Indien', 'La Réunion, Maurice, l’est de Madagascar, les Seychelles', [-28.0, -3.0, 48.5, 65.0], (-17.0, 58.0)),
        ('rouge', 'La mer Rouge', 'et le golfe d’Aden, jusqu’à Djibouti', [11.0, 30.0, 32.0, 51.5], (20.0, 38.5)),
        ('polynesie', 'Le Pacifique autour de Tahiti', 'Polynésie française', [-28.0, -7.0, -156.0, -134.0], (-17.0, -146.0)),
        ('caledonie', 'La mer de Corail', 'Nouvelle-Calédonie et Vanuatu', [-25.0, -12.0, 159.0, 172.0], (-19.0, 166.0))]
# plages et ports de la francophonie : nom, où (pays, département ou île), région du monde, lat, lon
PLAGES = [('Dunkerque', 'Nord, France', 'europe', 51.06, 2.35), ('Boulogne-sur-Mer', 'Pas-de-Calais, France', 'europe', 50.73, 1.58), ('Le Touquet', 'Pas-de-Calais, France', 'europe', 50.52, 1.56),
          ('Dieppe', 'Seine-Maritime, France', 'europe', 49.94, 1.06), ('Le Havre', 'Seine-Maritime, France', 'europe', 49.49, 0.07), ('Deauville', 'Calvados, France', 'europe', 49.37, 0.06),
          ('Cherbourg', 'Manche, France', 'europe', 49.66, -1.62), ('Granville', 'Manche, France', 'europe', 48.84, -1.62), ('Saint-Malo', 'Ille-et-Vilaine, France', 'europe', 48.66, -2.04),
          ('Perros-Guirec', 'Côtes-d’Armor, France', 'europe', 48.83, -3.47), ('Roscoff', 'Finistère, France', 'europe', 48.73, -3.99), ('Brest', 'Finistère, France', 'europe', 48.36, -4.6),
          ('Douarnenez', 'Finistère, France', 'europe', 48.1, -4.37), ('Concarneau', 'Finistère, France', 'europe', 47.86, -3.93), ('Lorient', 'Morbihan, France', 'europe', 47.7, -3.42),
          ('Quiberon', 'Morbihan, France', 'europe', 47.47, -3.13), ('La Baule', 'Loire-Atlantique, France', 'europe', 47.27, -2.43), ('Les Sables-d’Olonne', 'Vendée, France', 'europe', 46.49, -1.8),
          ('Île de Ré', 'Charente-Maritime, France', 'europe', 46.2, -1.5), ('La Rochelle', 'Charente-Maritime, France', 'europe', 46.15, -1.25), ('Royan', 'Charente-Maritime, France', 'europe', 45.61, -1.05),
          ('Lacanau', 'Gironde, France', 'europe', 45.0, -1.22), ('Arcachon', 'Gironde, France', 'europe', 44.64, -1.26), ('Hossegor', 'Landes, France', 'europe', 43.66, -1.46),
          ('Biarritz', 'Pyrénées-Atlantiques, France', 'europe', 43.48, -1.58), ('Hendaye', 'Pyrénées-Atlantiques, France', 'europe', 43.38, -1.8), ('Argelès-sur-Mer', 'Pyrénées-Orientales, France', 'europe', 42.55, 3.06),
          ('Collioure', 'Pyrénées-Orientales, France', 'europe', 42.52, 3.11), ('Narbonne-Plage', 'Aude, France', 'europe', 43.16, 3.2), ('Sète', 'Hérault, France', 'europe', 43.39, 3.7),
          ('La Grande-Motte', 'Hérault, France', 'europe', 43.55, 4.08), ('Marseille', 'Bouches-du-Rhône, France', 'europe', 43.28, 5.33), ('La Ciotat', 'Bouches-du-Rhône, France', 'europe', 43.17, 5.6),
          ('Toulon', 'Var, France', 'europe', 43.09, 5.93), ('Hyères', 'Var, France', 'europe', 43.07, 6.15), ('Saint-Tropez', 'Var, France', 'europe', 43.27, 6.66),
          ('Cannes', 'Alpes-Maritimes, France', 'europe', 43.54, 7.02), ('Nice', 'Alpes-Maritimes, France', 'europe', 43.68, 7.27), ('Menton', 'Alpes-Maritimes, France', 'europe', 43.77, 7.51),
          ('Monaco', 'Monaco', 'europe', 43.73, 7.43), ('Ajaccio', 'Corse, France', 'europe', 41.91, 8.72), ('Calvi', 'Corse, France', 'europe', 42.57, 8.74),
          ('Bastia', 'Corse, France', 'europe', 42.7, 9.47), ('Porto-Vecchio', 'Corse, France', 'europe', 41.58, 9.32), ('Bonifacio', 'Corse, France', 'europe', 41.38, 9.16),
          ('La Panne', 'Belgique', 'europe', 51.1, 2.59), ('Ostende', 'Belgique', 'europe', 51.23, 2.92), ('Knokke-Heist', 'Belgique', 'europe', 51.35, 3.29),
          ('Îles-de-la-Madeleine', 'Québec, Canada', 'amerique', 47.4, -61.85), ('Gaspé', 'Québec, Canada', 'amerique', 48.83, -64.48), ('Percé', 'Québec, Canada', 'amerique', 48.52, -64.21),
          ('Sept-Îles', 'Québec, Canada', 'amerique', 50.2, -66.38), ('Rimouski', 'Québec, Canada', 'amerique', 48.45, -68.52), ('Shediac', 'Nouveau-Brunswick, Canada', 'amerique', 46.22, -64.54),
          ('Caraquet', 'Nouveau-Brunswick, Canada', 'amerique', 47.79, -64.95), ('Saint-Pierre', 'Saint-Pierre-et-Miquelon', 'amerique', 46.78, -56.17),
          ('Port-au-Prince', 'Haïti', 'amerique', 18.55, -72.34), ('Jacmel', 'Haïti', 'amerique', 18.23, -72.53), ('Saint-Martin', 'Saint-Martin', 'amerique', 18.07, -63.08),
          ('Saint-Barthélemy', 'Saint-Barthélemy', 'amerique', 17.9, -62.85), ('Le Gosier', 'Guadeloupe', 'amerique', 16.2, -61.49), ('Deshaies', 'Guadeloupe', 'amerique', 16.3, -61.8),
          ('Fort-de-France', 'Martinique', 'amerique', 14.6, -61.07), ('Sainte-Anne', 'Martinique', 'amerique', 14.43, -60.88), ('Cayenne', 'Guyane', 'amerique', 4.94, -52.32),
          ('Tanger', 'Maroc', 'afrique', 35.78, -5.81), ('Rabat', 'Maroc', 'afrique', 34.02, -6.84), ('Casablanca', 'Maroc', 'afrique', 33.6, -7.63), ('Essaouira', 'Maroc', 'afrique', 31.51, -9.77),
          ('Agadir', 'Maroc', 'afrique', 30.42, -9.6), ('Oran', 'Algérie', 'afrique', 35.71, -0.64), ('Alger', 'Algérie', 'afrique', 36.77, 3.06), ('Annaba', 'Algérie', 'afrique', 36.9, 7.77),
          ('Tunis', 'Tunisie', 'afrique', 36.85, 10.33), ('Hammamet', 'Tunisie', 'afrique', 36.4, 10.62), ('Sousse', 'Tunisie', 'afrique', 35.83, 10.64), ('Djerba', 'Tunisie', 'afrique', 33.87, 10.86),
          ('Beyrouth', 'Liban', 'afrique', 33.9, 35.48), ('Nouakchott', 'Mauritanie', 'afrique', 18.09, -16.03), ('Dakar', 'Sénégal', 'afrique', 14.69, -17.45), ('Saly', 'Sénégal', 'afrique', 14.44, -17.02),
          ('Conakry', 'Guinée', 'afrique', 9.51, -13.71), ('Abidjan', 'Côte d’Ivoire', 'afrique', 5.25, -3.97), ('Assinie', 'Côte d’Ivoire', 'afrique', 5.13, -3.3), ('Lomé', 'Togo', 'afrique', 6.12, 1.23),
          ('Cotonou', 'Bénin', 'afrique', 6.35, 2.42), ('Kribi', 'Cameroun', 'afrique', 2.94, 9.9), ('Libreville', 'Gabon', 'afrique', 0.39, 9.44), ('Port-Gentil', 'Gabon', 'afrique', -0.72, 8.78),
          ('Pointe-Noire', 'Congo', 'afrique', -4.8, 11.84), ('Muanda', 'RD Congo', 'afrique', -5.93, 12.35), ('Djibouti', 'Djibouti', 'indien', 11.6, 43.15),
          ('Saint-Gilles-les-Bains', 'La Réunion', 'indien', -21.05, 55.22), ('Saint-Pierre', 'La Réunion', 'indien', -21.34, 55.48), ('Grand Baie', 'Maurice', 'indien', -20.01, 57.58),
          ('Mamoudzou', 'Mayotte', 'indien', -12.78, 45.23), ('Moroni', 'Comores', 'indien', -11.7, 43.25), ('Nosy Be', 'Madagascar', 'indien', -13.33, 48.26), ('Toamasina', 'Madagascar', 'indien', -18.15, 49.41),
          ('Toliara', 'Madagascar', 'indien', -23.35, 43.66), ('Victoria', 'Seychelles', 'indien', -4.62, 55.45),
          ('Papeete', 'Tahiti, Polynésie française', 'pacifique', -17.54, -149.57), ('Bora-Bora', 'Polynésie française', 'pacifique', -16.5, -151.74), ('Nouméa', 'Nouvelle-Calédonie', 'pacifique', -22.28, 166.45),
          ('Port-Vila', 'Vanuatu', 'pacifique', -17.74, 168.31), ('Mata-Utu', 'Wallis-et-Futuna', 'pacifique', -13.28, -176.17)]
# mers nommées pour baptiser les vagues de chaleur : nom, lat, lon, « où », locatif
NOMMEES = [('Atlantique Nord-Ouest', 40, -62, 'au large de New York et de la Nouvelle-Écosse', 'dans l’Atlantique Nord-Ouest'),
           ('Mer du Labrador', 58, -54, 'entre le Canada et le Groenland', 'en mer du Labrador'),
           ('Atlantique Nord-Est', 50, -20, 'au large de l’Irlande et de la Bretagne', 'dans l’Atlantique Nord-Est'),
           ('Golfe de Gascogne', 45.5, -4, 'de la Bretagne au Pays basque', 'dans le golfe de Gascogne'),
           ('Méditerranée occidentale', 40, 5, 'des Baléares à la Corse', 'en Méditerranée occidentale'),
           ('Méditerranée orientale', 34, 25, 'de la Grèce au Levant', 'en Méditerranée orientale'),
           ('Mer du Nord', 56, 3, 'entre la Grande-Bretagne et la Norvège', 'en mer du Nord'),
           ('Mer de Norvège', 68, 5, 'au large de la Norvège', 'en mer de Norvège'),
           ('Mer de Barents', 74, 40, 'au nord de la Scandinavie et de la Russie', 'en mer de Barents'),
           ('Golfe du Mexique', 25, -90, 'entre le Mexique et la Floride', 'dans le golfe du Mexique'),
           ('Mer des Caraïbes', 15, -75, 'des Antilles à l’Amérique centrale', 'en mer des Caraïbes'),
           ('Atlantique tropical', 12, -35, 'entre l’Afrique et le Brésil', 'dans l’Atlantique tropical'),
           ('Golfe de Guinée', 0, 3, 'au large de l’Afrique de l’Ouest', 'dans le golfe de Guinée'),
           ('Atlantique Sud', -30, -20, 'entre l’Amérique du Sud et l’Afrique', 'dans l’Atlantique Sud'),
           ('Au large de l’Argentine', -45, -55, 'de l’Uruguay à la Patagonie', 'au large de l’Argentine'),
           ('Au large de l’Afrique du Sud', -37, 20, 'autour du cap de Bonne-Espérance', 'au large de l’Afrique du Sud'),
           ('Pacifique Nord-Est', 35, -130, 'au large de la Californie', 'dans le Pacifique Nord-Est'),
           ('Golfe d’Alaska', 54, -145, 'au sud de l’Alaska', 'dans le golfe d’Alaska'),
           ('Mer de Béring', 58, -178, 'entre la Sibérie et l’Alaska', 'en mer de Béring'),
           ('Pacifique Nord', 40, -170, 'au milieu du Pacifique Nord', 'dans le Pacifique Nord'),
           ('Pacifique Nord-Ouest', 37, 150, 'au large du Japon', 'au large du Japon'),
           ('Mer du Japon', 40, 135, 'entre le Japon et la Corée', 'en mer du Japon'),
           ('Mer de Chine', 15, 114, 'du Viêt Nam aux Philippines', 'en mer de Chine'),
           ('Pacifique équatorial', 0, -140, 'le long de l’équateur', 'dans le Pacifique équatorial'),
           ('Pacifique tropical Ouest', 5, 160, 'de l’Indonésie à la Micronésie', 'dans le Pacifique tropical Ouest'),
           ('Pacifique équatorial Est', -3, -92, 'au large de l’Équateur et du Pérou', 'dans le Pacifique équatorial Est'),
           ('Pacifique Sud-Est', -25, -90, 'au large du Pérou et du Chili', 'dans le Pacifique Sud-Est'),
           ('Polynésie', -18, -145, 'autour de Tahiti', 'en Polynésie'),
           ('Pacifique Sud', -40, -140, 'au milieu du Pacifique Sud', 'dans le Pacifique Sud'),
           ('Mer de Tasman', -38, 160, 'entre l’Australie et la Nouvelle-Zélande', 'en mer de Tasman'),
           ('Mer de Corail', -16, 155, 'au large du nord-est de l’Australie', 'en mer de Corail'),
           ('Mer d’Arabie', 15, 63, 'entre l’Afrique et l’Inde', 'en mer d’Arabie'),
           ('Golfe du Bengale', 14, 88, 'entre l’Inde et la Birmanie', 'dans le golfe du Bengale'),
           ('Océan Indien central', -10, 78, 'au sud de l’Inde', 'au centre de l’océan Indien'),
           ('Au large de Madagascar', -22, 52, 'autour de Madagascar et de La Réunion', 'au large de Madagascar'),
           ('Ouest de l’Australie', -28, 108, 'au large de Perth', 'à l’ouest de l’Australie'),
           ('Océan Indien Sud', -38, 80, 'entre l’Afrique du Sud et l’Australie', 'dans le sud de l’océan Indien'),
           ('Océan Austral', -58, 30, 'autour de l’Antarctique', 'dans l’océan Austral'),
           ('Mer de Ross', -70, -175, 'au sud de la Nouvelle-Zélande', 'en mer de Ross'),
           ('Mer de Weddell', -68, -40, 'au sud de l’Atlantique', 'en mer de Weddell'),
           ('Océan Arctique', 80, 0, 'autour du pôle Nord', 'dans l’océan Arctique')]
NIV = ['', 'Modérée', 'Forte', 'Sévère', 'Extrême']

def accord(z, adj):   # adj « chaud »/« froid »
    _, g, n, _, _ = ZONES[z] if z in ZONES else (None, 'f', 's', None, None)
    return adj + ('e' if g == 'f' else '') + ('s' if n == 'p' else '')
def verbe(z, s, p): return p if ZONES.get(z, (0, 'f', 's'))[2] == 'p' else s
def mi(t): return t[0].lower() + t[1:]   # « L’Atlantique » → « l’Atlantique » (après « Le 12 décembre, » ou « Hier, »)

# ====================================================================== JSON-cache
def lit_json(f, defaut):
    try: return json.load(open(os.path.join(CACHE, f), encoding='utf-8'))
    except Exception: return defaut
def ecrit_json(f, o):
    json.dump(o, open(os.path.join(CACHE, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

def date_annee(d, y):
    try: return d.replace(year=y)
    except ValueError: return d.replace(year=y, day=28)
def j365(d):
    """indice 0..364 du jour dans une année de 365 jours (le 29 février compte comme le 28)"""
    k = d.timetuple().tm_yday - 1
    if d.month > 2 and d.year % 4 == 0 and (d.year % 100 or d.year % 400 == 0): k -= 1
    return min(k, 364)

# ====================================================================== 1. le jour à traiter et l'état gardé
D = dernier_jour(); Y = D.year
log('jour traité :', D)
etat = lit_json('etat.json', {})
dernier = dt.date.fromisoformat(etat['date']) if etat.get('date') else None
VERSION = 3   # à augmenter quand le calcul des vagues change : tout est refait sur 30 jours
a_cache = os.path.exists(os.path.join(CACHE, 'vagues.npz')) and etat.get('v') == VERSION
manque = 34 if dernier is None or not a_cache or (D - dernier).days > 30 or (D - dernier).days < 0 else max(1, (D - dernier).days)
if dernier == D and a_cache: manque = 1   # rejoué le même jour : on recalcule seulement le jour
log('jours à rattraper pour les vagues de chaleur :', manque)

# ====================================================================== 2. champs du jour et de la veille (0,25°)
try: J = champ(['sst', 'anom', 'ice'], D - dt.timedelta(days=1), D)
except Exception as e:
    log('sans écart officiel ni glace :', str(e)[:200]); J = champ(['sst'], D - dt.timedelta(days=1), D)
    J['anom'] = np.full_like(J['sst'], np.nan); J['ice'] = np.zeros_like(J['sst'])
if len(J['dates']) < 2: raise SystemExit('pas de données pour la veille et le jour')
lat, lon = J['lat'], J['lon']
SST, SST_h = J['sst'][-1], J['sst'][-2]
ANOM, ANOM_h = J['anom'][-1], J['anom'][-2]
ICE = np.nan_to_num(J['ice'][-1])
log('champ du jour :', SST.shape, f'{np.nanmin(SST):.1f} à {np.nanmax(SST):.1f} °C')

# ====================================================================== 3. le même jour de 1982 à l'an dernier (1°) : normale 1991-2020, 90e centile, classement
FEN = 5
d_debut = manque + FEN
ANS_CLIM = range(1991, 2021)
CLIM = {}   # année -> (dates, champs (jours, lat1, lon1))
JOUR_ANS = {}   # année -> champ 1° du jour D
for y in range(1982, Y):
    dd = date_annee(D, y)
    try:
        if y in ANS_CLIM:
            r = champ(['sst'], dd - dt.timedelta(days=d_debut), dd + dt.timedelta(days=FEN), 1, 4)
            CLIM[y] = (r['dates'], r['sst'].astype(np.float32)); lat1, lon1 = r['lat'], r['lon']
            k = [i for i, x in enumerate(r['dates']) if x == dd]
            if k: JOUR_ANS[y] = r['sst'][k[0]]
        else:
            r = champ(['sst'], dd, dd, 1, 4); JOUR_ANS[y] = r['sst'][0]; lat1, lon1 = r['lat'], r['lon']
    except Exception as e: log('  année', y, 'manquante :', str(e)[:200])
log(f'normale : {len(CLIM)} années, classement : {len(JOUR_ANS)} années')

def normale(d):
    """moyenne et 90e centile 1991-2020 du jour d (fenêtre ±5 jours), grille 1°"""
    pile = []
    for y, (dates, f) in CLIM.items():
        c = date_annee(d, y)
        k = [i for i, x in enumerate(dates) if abs((x - c).days) <= FEN]
        if k: pile.append(f[k])
    P = np.concatenate(pile, 0)
    return np.nanmean(P, 0), np.nanpercentile(P, 90, axis=0)

M_j, P90_j = normale(D); M_h, _ = normale(D - dt.timedelta(days=1))
# écart à 1991-2020 en 0,25° : l'écart officiel (autre période de référence) corrigé d'un décalage lisse calculé en 1°
def lisse_trous(a, s=1.2):
    m = np.isfinite(a)
    if not m.any(): return np.zeros_like(a)
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    b = a[tuple(idx)]; return ndimage.gaussian_filter(b, s, mode=['nearest', 'wrap'])
def ecart(sst, anom, M):
    if anom is None or not np.isfinite(anom).any():
        up = ndimage.zoom(lisse_trous(M, .6), 4, order=1); return sst - up
    off = lisse_trous((sst - anom)[::4, ::4] - M)   # normale officielle − normale 1991-2020
    up = ndimage.zoom(off, 4, order=1)
    return anom + up
A = ecart(SST, ANOM, M_j); A_h = ecart(SST_h, ANOM_h, M_h)
log(f'écart du jour : moyenne mondiale {moyenne(A, lat, lon, "monde"):+.2f} °C')

# ====================================================================== 4. zones : valeur du jour, veille, classement
def rang(z, val_sous_ech):
    vals = []
    for y, f in JOUR_ANS.items():
        v = moyenne(f, lat1, lon1, z)
        if np.isfinite(v): vals.append((v, y))
    vals.append((val_sous_ech, Y)); vals.sort(reverse=True)
    r = [i for i, (v, y) in enumerate(vals) if y == Y][0] + 1
    prec = [y for v, y in vals if y != Y][:1]
    return [r, len(vals)], (prec[0] if prec else None), vals
Z = {}
for z in list(ZONES) + ['arct', 'aust']:
    try:
        t, th = moyenne(SST, lat, lon, z), moyenne(SST_h, lat, lon, z)
        a = moyenne(A, lat, lon, z); a_h = moyenne(A_h, lat, lon, z)
        rg, prec, vals = rang(z, moyenne(SST[::4, ::4], lat1, lon1, z))
        Z[z] = dict(t=t, a=a, d=t - th, da=a - a_h, rang=rg, prec=prec, vals=vals, depuis=min(y for v, y in vals))
        log(f'  {z:7s} {t:6.2f} °C  écart {a:+.2f}  depuis hier {t - th:+.2f}  rang {rg}')
    except Exception as e: log('  zone', z, ':', e); traceback.print_exc()

# ====================================================================== 5. vagues de chaleur marines (1°)
LA1, LO1 = np.meshgrid(lat1, lon1, indexing='ij')
mhw = {}
try:
    p = os.path.join(CACHE, 'vagues.npz')
    if os.path.exists(p) and manque < 34:
        q = np.load(p); mhw = {k: q[k] for k in ('duree', 'trou', 'cat', 'lab') if k in q.files}
        if dernier == D:   # même jour rejoué : repartir de l'état de la veille
            mhw = {k: q['h_' + k] for k in ('duree', 'trou', 'cat', 'lab')} if 'h_duree' in q.files else {}
except Exception as e: log('état des vagues illisible :', e)
if not a_cache: REG_REMISE = True
if not mhw or mhw['duree'].shape != LA1.shape:
    mhw = {'duree': np.zeros(LA1.shape, np.int16), 'trou': np.zeros(LA1.shape, np.int8), 'cat': np.zeros((30,) + LA1.shape, np.int8),
           'lab': np.zeros(LA1.shape, np.int16)}
    if manque < 34: log('  pas d’état de la veille : les durées repartent de zéro (le prochain passage complet les reconstruira)')
VEILLE = {('h_' + k): v.copy() for k, v in mhw.items()}   # état avant le jour traité (pour pouvoir rejouer le même jour)
jours_a_faire = [D - dt.timedelta(days=k) for k in range(manque - 1, -1, -1)]
if len(jours_a_faire) > 1:
    H = champ(['sst'], jours_a_faire[0], D, 1, 4); HJ = dict(zip(H['dates'], H['sst']))
else: HJ = {D: SST[::4, ::4]}
for d in jours_a_faire:
    if d == D: VEILLE = {('h_' + k): v.copy() for k, v in mhw.items()}
    if d not in HJ: log('  jour manquant pour les vagues :', d); continue
    T = HJ[d]; M, P90 = (M_j, P90_j) if d == D else normale(d)
    dep = T > P90
    mhw['duree'] = np.where(dep, mhw['duree'] + 1, np.where(mhw['trou'] < 2, mhw['duree'], 0)).astype(np.int16)
    mhw['trou'] = np.where(dep, 0, np.minimum(mhw['trou'] + 1, 9)).astype(np.int8)
    ratio = (T - M) / np.maximum(P90 - M, .05)
    cat = np.where(dep & (mhw['duree'] >= 5), np.clip(np.floor(ratio), 1, 4), 0).astype(np.int8)
    mhw['cat'] = np.concatenate([mhw['cat'][1:], cat[None]], 0)
ACT = mhw['cat'][-1] > 0
AIRE = 12364 * np.cos(np.radians(LA1))   # km² d'une case de 1°

def etiquettes_vagues(act):
    act = act & ~((LA1 >= 7) & (LA1 <= 10.5) & (LO1 >= -83) & (LO1 <= -76.5))   # l'isthme de Panama sépare Caraïbes et Pacifique
    lab, n = ndimage.label(act, structure=np.ones((3, 3)))
    # recoller les zones qui traversent la ligne de changement de date
    for i in range(lab.shape[0]):
        a, b = lab[i, 0], lab[i, -1]
        if a and b and a != b: lab[lab == b] = a
    return lab
def nomme(la, lo, deja):
    dist = [((la - y) ** 2 + (((lo - x + 180) % 360 - 180) * np.cos(np.radians(la))) ** 2, i) for i, (_, y, x, _, _) in enumerate(NOMMEES)]
    for _, i in sorted(dist):
        if NOMMEES[i][0] not in deja: return NOMMEES[i]
    return NOMMEES[sorted(dist)[0][1]]
VAGUES, LISTE_V, REG = [], [], ({} if globals().get('REG_REMISE') else lit_json('vagues.json', {}))
if dernier == D and isinstance(REG.get('h'), dict): REG = REG['h']   # même jour rejoué : comparer à la veille
REG_OLD = {k: v for k, v in REG.items() if k != 'h'}
try:
    lab = etiquettes_vagues(ACT); ids = [i for i in np.unique(lab) if i]
    hier_lab = mhw.get('lab', np.zeros_like(lab)); reg_h = REG.get('liste', [])
    amas = []
    for i in ids:
        m = lab == i; aire = float(AIRE[m].sum())
        if aire < 350_000: continue
        fo = np.where(m, ndimage.uniform_filter(np.nan_to_num(HJ[D] - M_j), 3, mode=['nearest', 'wrap']), -99)
        i_, j_ = np.unravel_index(np.argmax(fo), fo.shape); la, lo = float(lat1[i_]), float(lon1[j_])   # le cœur de la vague
        c = mhw['cat'][-1][m]; niv = max(k for k in range(1, 5) if (c >= k).mean() >= .15)
        an = (HJ[D] - M_j)[m]; a90 = float(np.nanpercentile(an, 90))
        jours = int(np.percentile(mhw['duree'][m], 75))
        s30 = [int(round(np.percentile(mhw['cat'][k][m], 75))) for k in range(30)]
        ov = hier_lab[m]; ov = ov[ov > 0]; idh = int(np.bincount(ov).argmax()) if len(ov) else 0
        amas.append(dict(m=m, aire=aire, la=la, lo=lo, niv=niv, a=a90, jours=jours, s30=s30, idh=idh, score=aire * (1 + niv)))
    amas.sort(key=lambda x: -x['score'])
    pris, nouv_lab, nouv_reg = set(), np.zeros_like(lab), []
    for k, x in enumerate(amas):
        prev = next((r for r in reg_h if r['id'] == x['idh']), None) if x['idh'] else None
        if prev and prev['nom'] not in pris: nom = next(n for n in NOMMEES if n[0] == prev['nom']) if any(n[0] == prev['nom'] for n in NOMMEES) else nomme(x['la'], x['lo'], pris)
        else: nom = nomme(x['la'], x['lo'], pris)
        pris.add(nom[0]); idn = k + 1; nouv_lab[x['m']] = idn
        if x['jours'] <= 7 and not prev: et = 'commence'
        elif prev and x['aire'] > prev['aire'] * 1.08: et = 's’étend'
        elif prev and (x['aire'] < prev['aire'] * .92 or x['a'] < prev.get('a', x['a']) - .15): et = 'faiblit'
        elif x['jours'] <= 7: et = 'commence'
        else: et = 'se maintient'
        x.update(id=idn, nom=nom[0], ou=nom[3], loc=nom[4], etat=et, nouveau=not prev, niv_h=prev['niv'] if prev else 0)
        nouv_reg.append(dict(id=idn, nom=nom[0], aire=x['aire'], a=x['a'], niv=x['niv']))
    finies = [r for r in reg_h if r.get('affiche') and not any(x['idh'] == r['id'] for x in amas)]
    VAGUES = amas
    for x in amas[:12]:
        LISTE_V.append({'nom': x['nom'], 'ou': x['ou'], 'niv': NIV[x['niv']], 'jours': x['jours'], 'etat': x['etat'], 'a': r2(x['a'], 1), 's30': x['s30'], 'la': round(x['la'], 1), 'lo': round(x['lo'], 1),
                        'aire': int(round(x['aire'] / 1000) * 1000)})
        next(r for r in nouv_reg if r['id'] == x['id'])['affiche'] = True
    for r in finies[:2]:
        loc = next((n[4] for n in NOMMEES if n[0] == r['nom']), '')
        LISTE_V.append({'nom': r['nom'], 'ou': next((n[3] for n in NOMMEES if n[0] == r['nom']), ''), 'niv': NIV[r.get('niv', 1)], 'jours': None, 'etat': 'terminée hier', 'a': r2(r.get('a'), 1), 's30': None})
    n_h = sum(1 for r in reg_h if r.get('affiche'))
    REG = {'date': D.isoformat(), 'liste': nouv_reg, 'n': len(amas), 'n_h': REG.get('n'), 'finies': [r['nom'] for r in finies], 'h': REG_OLD}
    mhw['lab'] = nouv_lab.astype(np.int16)
    log(f'vagues de chaleur : {len(amas)} zones notables ; {", ".join(x["nom"] + " (" + NIV[x["niv"]] + ", " + str(x["jours"]) + " j)" for x in amas[:6])}')
except Exception as e: log('vagues :', e); traceback.print_exc()

# ====================================================================== 6. mers de la francophonie, plages et ports, cases de mer près des côtes (0,25°, jour et veille)
# tout vient des champs du jour et de la veille déjà chargés (pas de téléchargement en plus) ; le classement vient des mêmes années que celui des zones (grille 1°)
MERS_J, PLAGES_J, COTES = [], [], None
LA4, LO4 = np.meshgrid(lat, lon, indexing='ij')
def rec_passe(vals):
    """le plus chaud des années passées pour la date (même grille de 1° que le classement)"""
    p = [(v, y) for v, y in vals if y != Y]
    return {'an': p[0][1], 't': r2(p[0][0], 2)} if p else None
try:
    for mid, nom, sous, bx, (lla, llo) in MERS:
        z = 'mer:' + mid
        t, th, a = moyenne(SST, lat, lon, z), moyenne(SST_h, lat, lon, z), moyenne(A, lat, lon, z)
        if not np.isfinite(t): log('  mer sans données :', mid); continue
        rg, prec, vals = rang(z, moyenne(SST[::4, ::4], lat1, lon1, z))
        MERS_J.append({'id': mid, 'nom': nom, 'sous': sous, 't': r2(t, 1), 'a': r2(a, 1), 'd': r2(t - th, 2), 'rang': rg, 'rec': rec_passe(vals),
                       'tj': r2(next(v for v, y in vals if y == Y), 2), 'depuis': min(y for v, y in vals), 'boite': bx, 'la': lla, 'lo': llo})
    log('mers de la francophonie :', ', '.join(f"{m['id']} {m['t']} ({m['a']:+})" for m in MERS_J))
except Exception as e: log('mers :', e); traceback.print_exc()
# à quelle mer appartient une case : indice dans MERS, sinon −1
def mer_de(LA_, LO_):
    out = np.full(np.shape(LA_), -1, np.int16)
    for k, (mid, *_r) in enumerate(MERS):
        out[(out < 0) & masque_mer(mid, LA_, LO_)] = k
    return out
def nommee_proche(la, lo):
    d = [((la - y) ** 2 + (((lo - x + 180) % 360 - 180) * np.cos(np.radians(la))) ** 2, i) for i, (_, y, x, _, _) in enumerate(NOMMEES)]
    return min(d)[1]
try:
    ok4 = np.isfinite(SST)
    for nom, ou, reg, pla, plo in PLAGES:
        i0, j0 = int(np.argmin(np.abs(lat - pla))), int(np.argmin(np.abs(lon - plo)))
        ii, jj = np.arange(i0 - 6, i0 + 7), np.arange(j0 - 6, j0 + 7) % len(lon)
        ii = ii[(ii >= 0) & (ii < len(lat))]
        sub = ok4[np.ix_(ii, jj)]
        if not sub.any(): log('  pas de mer près de', nom); continue
        dd = (lat[ii][:, None] - pla) ** 2 + ((((lon[jj][None] - plo + 180) % 360) - 180) * math.cos(math.radians(pla))) ** 2
        dd[~sub] = 1e9; k = np.unravel_index(np.argmin(dd), dd.shape); i, j = int(ii[k[0]]), int(jj[k[1]])
        t, a, th = float(SST[i, j]), float(A[i, j]), float(SST_h[i, j])
        mot = 'eau glaciale' if t < 10 else 'eau très froide' if t < 13 else 'eau fraîche' if t < 17 else 'eau un peu fraîche' if t < 20 else 'eau agréable' if t < 24 else 'eau chaude'
        mk = int(mer_de(np.array([lat[i]]), np.array([lon[j]]))[0])
        PLAGES_J.append({'nom': nom, 'ou': ou, 'reg': reg, 'la': pla, 'lo': plo, 't': r2(t, 1), 'a': r2(a, 1) if np.isfinite(a) else None, 'd': r2(t - th, 1) if np.isfinite(th) else None,
                         'mot': mot, 'mer': MERS[mk][0] if mk >= 0 else None})
    log(f'plages et ports : {len(PLAGES_J)} sur {len(PLAGES)}')
except Exception as e: log('plages :', e); traceback.print_exc()
try:
    # cases de 0,5° qui touchent la côte (à moins d'environ 50 km d'une terre), entre 60° S et 75° N : température, écart et mer, pour « près de chez toi »
    mer4 = np.isfinite(SST); pres = mer4 & ndimage.binary_dilation(~mer4, np.ones((3, 3), bool), iterations=2)
    n2 = (len(lat) // 2, 2, len(lon) // 2, 2)
    cote = pres[:2 * n2[0], :2 * n2[2]].reshape(n2).any(axis=(1, 3))
    with np.errstate(invalid='ignore'), __import__('warnings').catch_warnings():
        __import__('warnings').simplefilter('ignore')
        t2 = np.nanmean(SST[:2 * n2[0], :2 * n2[2]].reshape(n2), axis=(1, 3)); a2 = np.nanmean(A[:2 * n2[0], :2 * n2[2]].reshape(n2), axis=(1, 3))
    la2, lo2 = lat[:2 * n2[0]].reshape(-1, 2).mean(1), lon[:2 * n2[2]].reshape(-1, 2).mean(1)
    cote &= np.isfinite(t2) & ((la2 >= -60) & (la2 <= 75))[:, None]
    I, Jx = np.nonzero(cote)
    LA2, LO2 = la2[I], lo2[Jx]
    mk = mer_de(LA2, LO2)
    noms = []   # cases hors des mers de la francophonie : la mer nommée la plus proche (celles des vagues de chaleur)
    for q in np.nonzero(mk < 0)[0]:
        n = nommee_proche(LA2[q], LO2[q]); nm = NOMMEES[n][0]
        if nm not in noms: noms.append(nm)
        mk[q] = len(MERS) + noms.index(nm)
    COTES = {'pas': .5, 'la0': r2(la2[0], 3), 'lo0': r2(lo2[0], 3), 'date': D.isoformat(), 'mers': [m[0] for m in MERS], 'noms': noms,
             'i': I.tolist(), 'j': Jx.tolist(), 't': [int(round(v * 10)) for v in t2[I, Jx]], 'a': [int(round(v * 10)) if np.isfinite(v) else None for v in a2[I, Jx]], 'm': mk.tolist()}
    json.dump(COTES, open(os.path.join(SORTIE, 'cotes.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    log(f'cases de mer près des côtes : {len(I)}, cotes.json {os.path.getsize(os.path.join(SORTIE, "cotes.json")) // 1024} Ko')
except Exception as e: log('côtes :', e); traceback.print_exc()

# ====================================================================== 7. courbes de l'année
SER = lit_json('series.json', {})   # zone -> année -> 365 valeurs (null si inconnu), calculées sur une grille de 2°
def stocke(z, d, v):
    a = SER.setdefault(z, {}).setdefault(str(d.year), [None] * 365); a[j365(d)] = r2(v, 3)
def remplit_annee(y, d1=None):
    d0 = dt.date(y, 1, 1); d1 = d1 or dt.date(y, 12, 31)
    r = champ(['sst'], d0, d1, 3, 8)
    for k, d in enumerate(r['dates']):
        for z in ZONES: stocke(z, d, moyenne(r['sst'][k], r['lat'], r['lon'], z))
try:
    for y in range(1982, Y + 1):
        if all(str(y) in SER.get(z, {}) and sum(v is not None for v in SER[z][str(y)]) >= (100 if y < Y else 1) for z in ZONES): continue
        log('  courbe : année', y)
        try: remplit_annee(y, D if y == Y else None)
        except Exception as e: log('   année', y, ':', str(e)[:200])
        if time.time() - T0 > 2400: log('  temps limite : on finira au prochain passage'); break
    lat8, lon8 = lat[::8], lon[::8]
    for k, d in enumerate([D - dt.timedelta(days=1), D]):
        f = (SST_h if k == 0 else SST)[::8, ::8]
        for z in ZONES: stocke(z, d, moyenne(f, lat8, lon8, z))
except Exception as e: log('courbes :', e); traceback.print_exc()

def courbe_maison(z):
    s = SER.get(z, {})
    def rempli(a):
        a = np.array([np.nan if v is None else v for v in a], float); k = np.isfinite(a)
        if k.sum() < 3: return None
        x = np.arange(365); return np.interp(x, x[k], a[k])
    ans = {}
    for y in range(1982, Y):
        v = rempli(s.get(str(y), []) or [None] * 365)
        if v is not None: ans[str(y)] = [r2(q, 2) for q in v[::3]]
    cl = [rempli(s[str(y)]) for y in ANS_CLIM if str(y) in s]; cl = [c for c in cl if c is not None]
    clim = np.mean(cl, 0) if cl else None
    cur = s.get(str(Y))
    y_ = None
    if cur:
        a = np.array([np.nan if v is None else v for v in cur[:j365(D) + 1]], float); k = np.isfinite(a)
        if k.sum() >= 2: x = np.arange(len(a)); y_ = np.interp(x, x[k], a[k]); y_[:np.argmax(k)] = np.nan
    return {'clim': [r2(q, 2) for q in clim] if clim is not None else None, 'y': [r2(q, 2) for q in y_] if y_ is not None else None, 'ans': ans, 'pas': 3}

def courbe_cr(fichier):
    try:
        if SYNTH: data = synth_cr(fichier)
        else:
            rr = _get(CR + fichier, 120, 2)
            try: data = rr.json()
            except Exception: log('  Climate Reanalyzer', fichier, ': pas du JSON', rr.headers.get('content-type'), repr(rr.text[:300])); return None
    except Exception as e: log('  Climate Reanalyzer', fichier, ':', str(e)[:300]); return None
    log('  Climate Reanalyzer', fichier, ':', type(data).__name__, (list(data)[:8] if isinstance(data, dict) else [str(e.get('name')) if isinstance(e, dict) else type(e).__name__ for e in data[:3]] + [str(e.get('name')) if isinstance(e, dict) else '' for e in data[-6:]]))
    if isinstance(data, dict): data = data.get('data') or list(data.values())[0]
    def j365l(y, v):
        v = [np.nan if q is None else float(q) for q in v]
        if len(v) == 366: v = v[:59] + v[60:] if (y % 4 == 0 or not np.isfinite(v[59])) else v[:365]
        return np.array(v[:365] + [np.nan] * (365 - len(v[:365])))
    ans, clim, cur = {}, None, None
    for e in data:
        n = str(e.get('name', ''))
        if n.isdigit():
            y = int(n); v = j365l(y, e['data'])
            if y == Y: cur = v
            elif y >= 1982: ans[n] = v
        elif '1991-2020' in n: clim = j365l(2000, e['data'])
    if clim is None or not ans: log('  Climate Reanalyzer', fichier, ': format inattendu'); return None
    log(f'  Climate Reanalyzer {fichier} : {len(ans)} années, dernière valeur {np.nanmax(np.where(np.isfinite(cur), np.arange(365), -1)) if cur is not None else None}')
    out = {'clim': [r2(q, 2) for q in clim], 'y': None, 'ans': {k: [r2(q, 2) for q in v[::3]] for k, v in ans.items()}, 'pas': 3}
    if cur is not None:
        k = np.isfinite(cur); n = int(np.max(np.where(k, np.arange(365), -1))) + 1
        out['y'] = [r2(q, 2) for q in cur[:n]]
    out['_ans_complets'] = ans; out['_clim'] = clim
    return out

COURBES = {}
for z in ZONES:
    c = None
    # Climate Reanalyzer (oisst2.1_world2_sst_day.json) s'arrête en 2024 et n'a plus la normale 1991-2020 : on garde nos propres séries (grille de 2°)
    COURBES[z] = c or courbe_maison(z)
    COURBES[z]['source'] = 'cr' if c else 'maison'

# ruban : écart annuel du monde à 1991-2020
RUBAN = None
try:
    cm = COURBES['monde']
    if cm.get('_ans_complets'):
        moy = {int(y): float(np.nanmean(v)) for y, v in cm['_ans_complets'].items() if np.isfinite(v).sum() > 300}
        cur = cm['y'];
        if cur: moy[Y] = float(np.nanmean(np.array(cur, float) - np.array(cm['clim'][:len(cur)], float)) + np.nanmean(cm['_clim']))
    else:
        s = SER.get('monde', {}); moy = {}
        for y in range(1982, Y + 1):
            v = np.array([np.nan if q is None else q for q in s.get(str(y), [None])], float)
            if np.isfinite(v).sum() > (100 if y < Y else 10): moy[y] = float(np.nanmean(v))
        if Y in moy and str(Y) in s:   # année en cours : comparer aux mêmes jours de la normale
            v = np.array([np.nan if q is None else q for q in s[str(Y)]], float); k = np.isfinite(v)
            cl = np.nanmean([np.array([np.nan if q is None else q for q in s[str(y)]], float) for y in ANS_CLIM if str(y) in s], 0)
            moy[Y] = float(np.nanmean(v[k] - cl[k]) + np.nanmean(cl))
    base = np.mean([moy[y] for y in ANS_CLIM if y in moy])
    ans = sorted(moy); RUBAN = {'ans': ans, 'a': [r2(moy[y] - base, 2) for y in ans]}
except Exception as e: log('ruban :', e); traceback.print_exc()

# ====================================================================== 8. cartes
def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
ANO_P = [(-4, '#123A7A'), (-2.5, '#2563C9'), (-1.2, '#6EA6E8'), (-.35, '#D6E4F2'), (0, '#F2EFE8'), (.35, '#F6E2BE'), (1.2, '#F6B24C'), (2.5, '#E5612A'), (4, '#B3172F'), (5, '#6E0B33')]
# température de l'eau (°C) : même échelle que la légende de la page (site/pages/oceans.js, OC_TEMP)
TEMP_P = [(-2, '#3B1E6E'), (0, '#24408F'), (5, '#2563C9'), (10, '#3E9FD6'), (14, '#5CC7C0'), (18, '#A3DB8E'), (22, '#F2E27A'), (25, '#F6B24C'), (28, '#E5612A'), (30, '#B3172F'), (32, '#6E0B33')]
def colorise(v, P=None):
    P = P or ANO_P
    xs = [p[0] for p in P]; cs = np.array([hexrgb(p[1]) for p in P])
    v = np.clip(np.nan_to_num(v), xs[0], xs[-1]); return np.stack([np.interp(v, xs, cs[:, i]) for i in range(3)], -1)
TERRE, GLACE, COTE = hexrgb('#1E2A44'), hexrgb('#DDE7F1'), hexrgb('#8A97AE')
A_plein = lisse_trous(A, .01)   # comble les trous (terre) pour l'interpolation
def echant(champ_, LA, LO, g=None):
    la0, lo0, pas_ = g or (lat[0], lon[0], .25)
    yi = (LA - la0) / pas_; xi = ((LO + 180) % 360 - 180 - lo0) / pas_
    return ndimage.map_coordinates(champ_, [yi, xi % champ_.shape[1]], order=1, mode='nearest')
T_plein = None
def peint(LA, LO, Af=None, If=None, g=None, temp=False):
    global T_plein
    if temp and T_plein is None: T_plein = lisse_trous(SST, .01)
    v = echant((T_plein if temp else A_plein) if Af is None else Af, LA, LO, g)
    rgb = colorise(v, TEMP_P if temp else None)
    ice = echant(ICE if If is None else If, LA, LO, g); gl = ice > .5; rgb[gl] = rgb[gl] * .3 + GLACE * .7
    try:
        from global_land_mask import globe
        terre = globe.is_land(np.clip(LA, -89.99, 89.99), (LO + 180) % 360 - 180)
    except Exception:
        terre = echant(np.isnan(SST).astype(float), LA, LO) > .5
    dist = ndimage.gaussian_filter(terre.astype(float), 2.5)
    land = TERRE[None, None] * (1 + .22 * (1 - dist[..., None]))
    rgb = np.where(terre[..., None], land, rgb)
    cote = terre & ndimage.binary_dilation(~terre)
    rgb[cote] = COTE
    return (np.clip(rgb, 0, 1) * 255).astype(np.uint8)
def carte_eqr(nom, bbox, W, aspect=True, Af=None, If=None, g=None, q=84, temp=False):
    lo0, la0, lo1, la1 = bbox
    k = math.cos(math.radians((la0 + la1) / 2)) if aspect else 1
    H = int(round(W * (la1 - la0) / ((lo1 - lo0) * k)))
    LO = lo0 + (np.arange(W) + .5) / W * (lo1 - lo0); LA = la1 - (np.arange(H) + .5) / H * (la1 - la0)
    LA, LO = np.meshgrid(LA, LO, indexing='ij')
    Image.fromarray(peint(LA, LO, Af, If, g, temp)).save(os.path.join(SORTIE, nom), 'WEBP', quality=q, method=5)
    log(f'  carte {nom} {W}×{H}')
    return W, H
def xy_eqr(bbox, la, lo):
    lo0, la0, lo1, la1 = bbox
    if lo1 > 180 and lo < lo0: lo += 360
    return r2((lo - lo0) / (lo1 - lo0), 4), r2((la1 - la) / (la1 - la0), 4)
def carte_poles(nom, W=1200, temp=False):
    """deux disques en projection polaire stéréographique : Arctique à gauche, Antarctique à droite (jusqu'à 55°)"""
    R = W // 4; img = np.full((2 * R, W, 3), np.array([0x0D, 0x1B, 0x2E], np.uint8))
    yy, xx = np.mgrid[0:2 * R, 0:2 * R]; u = (xx + .5 - R) / R; v = (yy + .5 - R) / R; rr = np.hypot(u, v)
    t = np.tan(np.radians(90 - 55) / 2); co = np.degrees(2 * np.arctan(rr * t))
    for k, sud in enumerate([False, True]):
        LA = (-1 if sud else 1) * (90 - co); LO = np.degrees(np.arctan2(u, v if not sud else -v))   # Arctique : Greenwich en bas ; Antarctique : en haut
        p = peint(LA, LO, temp=temp)
        disque = np.where((rr <= 1)[..., None], p, img[:, :2 * R])
        img[:, k * (W // 2) + (W // 2 - 2 * R) // 2: k * (W // 2) + (W // 2 - 2 * R) // 2 + 2 * R] = disque
    Image.fromarray(img).save(os.path.join(SORTIE, nom), 'WEBP', quality=84, method=5); log(f'  carte {nom} {W}×{2 * R}')
    def xy(la, lo):
        sud = la < 0; c = np.radians(90 - abs(la)); r = np.tan(c / 2) / t; a = np.radians(lo)
        x = r * np.sin(a); y = r * np.cos(a) if not sud else -r * np.cos(a)
        x0 = (W // 2) * (1 if sud else 0) + (W // 2 - 2 * R) // 2 + R
        return r2((x0 + x * R) / W, 4), r2((R + y * R) / (2 * R), 4)
    return xy
TAILLES = {}
XY = {}
try:
    TAILLES['monde'] = carte_eqr('monde.webp', BBOX['monde'], 1860, aspect=False)
    XY['monde'] = lambda la, lo: xy_eqr(BBOX['monde'], la, lo)
    for z in ('natl', 'med', 'manche', 'paci', 'indien'):
        TAILLES[z] = carte_eqr(f'{z}.webp', BBOX[z], 1200, aspect=z not in ('paci', 'indien'))
        XY[z] = (lambda b: (lambda la, lo: xy_eqr(b, la, lo)))(BBOX[z])
    XY['poles'] = carte_poles('poles.webp'); TAILLES['poles'] = (1200, 600)
    TAILLES['monde_hd'] = carte_eqr('monde_hd.webp', BBOX['monde'], 2800, aspect=False, q=80)
except Exception as e: log('cartes :', e); traceback.print_exc()
# température de l'eau (et non plus seulement l'écart) : monde, pôles ; puis des tuiles nettes pour la carte zoomée de la page (16 px par degré,
# 4 × 2 tuiles de 90° × 72,5° sur le cadre du monde, écart et température) ; la page ne les charge qu'une fois zoomée, et seulement celles qu'on voit
TUILES = None
try:
    TAILLES['monde_t_hd'] = carte_eqr('monde_t_hd.webp', BBOX['monde'], 2800, aspect=False, q=80, temp=True)
    carte_poles('poles_t.webp', temp=True)
    lo0, la0, lo1, la1 = BBOX['monde']; nc, nl = 4, 2; dl, dh = (lo1 - lo0) / nc, (la1 - la0) / nl
    for m_ in ('a', 't'):
        for r_ in range(nl):
            for c_ in range(nc):
                carte_eqr(f'tuile_{m_}_{r_}{c_}.webp', [lo0 + c_ * dl, la1 - (r_ + 1) * dh, lo0 + (c_ + 1) * dl, la1 - r_ * dh], int(16 * dl), aspect=False, q=78, temp=m_ == 't')
    TUILES = {'col': nc, 'lig': nl, 'px': [int(16 * dl), int(round(16 * dl * dh / dl))], 'nom': 'tuile_{m}_{r}{c}.webp'}
except Exception as e: log('cartes de température et tuiles :', e); traceback.print_exc()

# carte dessinée par la page (WebGL) pour l'animation des 30 jours : l'écart de chaque jour sur une grille de 0,5° du cadre du monde (720 × 290),
# codé 0-250 pour −4 à +5 °C (pas de 0,036 °C), 255 = glace de mer ; trois jours par image (rouge, vert, bleu), en mosaïque, sans perte (ecarts30.webp) ;
# la page mêle deux jours voisins pixel par pixel (sans à-coups, comme le radar) et retrace les côtes d'après un masque des terres de 4096 px (terre_monde.webp) :
# nette à tous les zooms. Les jours passés sont gardés d'un jour à l'autre dans cache/ecarts30.npz, comme les images.
E30, GLM = {}, None
_e30 = os.path.join(SORTIE, 'cache', 'ecarts30.npz')
try:
    if os.path.exists(_e30): _z = np.load(_e30); E30 = {k: _z[k] for k in _z.files}
except Exception as e: log('cache des écarts :', e); E30 = {}
_lo0, _la0, _lo1, _la1 = BBOX['monde']
LA5, LO5 = np.meshgrid(_la1 - (np.arange(int(round((_la1 - _la0) / .5))) + .5) * .5, _lo0 + (np.arange(int(round((_lo1 - _lo0) / .5))) + .5) * .5, indexing='ij')
def code5(an, ice, g=None):
    v = echant(an, LA5, LO5, g); b = np.clip(np.round((v + 4) / 9 * 250), 0, 250).astype(np.uint8)
    b[echant(np.nan_to_num(ice), LA5, LO5, g) > .5] = 255; return b

# les 30 derniers jours en petites cartes (900 px) pour l'animation ; chaque carte est gardée d'un jour à l'autre sur la branche
ANIM = []
try:
    import glob, re as _re
    jours30 = [D - dt.timedelta(days=k) for k in range(29, -1, -1)]
    nomj = lambda d: f'monde_{d:%Y%m%d}.webp'
    for f in glob.glob(os.path.join(SORTIE, 'monde_2*.webp')):   # plus vieilles que 30 jours : supprimées
        m_ = _re.search(r'monde_(\d{8})\.webp$', f)
        if m_ and dt.datetime.strptime(m_.group(1), '%Y%m%d').date() < jours30[0]: os.remove(f)
    carte_eqr(nomj(D), BBOX['monde'], 900, aspect=False, q=72)
    try: E30[f'{D:%Y%m%d}'] = code5(A_plein, ICE)
    except Exception as e: log('écart du jour pour la page :', e)
    # jours à recalculer : image manquante, ou écart pas encore gardé pour la page (rattrapage limité à 6 jours par calcul, les plus récents d'abord :
    # un seul téléchargement de 29 jours ferait dépasser le temps du calcul ; le cache se remplit en quelques passages)
    sansE = [d for d in jours30[:-1] if os.path.exists(os.path.join(SORTIE, nomj(d))) and f'{d:%Y%m%d}' not in E30][-int(os.environ.get('OCEANS_RATTRAPAGE', '6')):]
    manquent = sorted(set(d for d in jours30[:-1] if not os.path.exists(os.path.join(SORTIE, nomj(d)))) | set(sansE))
    if manquent:
        off_ = ndimage.zoom(lisse_trous((SST - ANOM)[::4, ::4] - M_j), 2, order=1) if np.isfinite(ANOM).any() else None   # décalage de normale du jour, sur la grille 0,5°
        try: R_ = champ(['sst', 'anom', 'ice'], manquent[0], manquent[-1], 1, 2)
        except Exception: R_ = champ(['sst'], manquent[0], manquent[-1], 1, 2)
        g2 = (R_['lat'][0], R_['lon'][0], .5); M2 = ndimage.zoom(lisse_trous(M_j, .6), 2, order=1)
        for k, d in enumerate(R_['dates']):
            if d not in manquent: continue
            an = R_['anom'][k] + off_ if ('anom' in R_ and off_ is not None and np.isfinite(R_['anom'][k]).any()) else R_['sst'][k] - M2
            Af_, If_ = lisse_trous(an, .01), np.nan_to_num(R_['ice'][k]) if 'ice' in R_ else np.zeros_like(an)
            if not os.path.exists(os.path.join(SORTIE, nomj(d))): carte_eqr(nomj(d), BBOX['monde'], 900, aspect=False, Af=Af_, If=If_, g=g2, q=72)
            try: E30[f'{d:%Y%m%d}'] = code5(Af_, If_, g2)
            except Exception as e: log('écart pour la page', d, ':', e)
    ANIM = [nomj(d) for d in jours30 if os.path.exists(os.path.join(SORTIE, nomj(d)))]
    log(f'animation : {len(ANIM)} cartes, {sum(os.path.getsize(os.path.join(SORTIE, f)) for f in ANIM) // 1024} Ko')
except Exception as e: log('animation :', e); traceback.print_exc()
try:
    jj = [d for d in jours30 if f'{d:%Y%m%d}' in E30]
    os.makedirs(os.path.dirname(_e30), exist_ok=True); np.savez_compressed(_e30, **{f'{d:%Y%m%d}': E30[f'{d:%Y%m%d}'] for d in jj})
    if len(jj) >= 2:
        h5, w5 = LA5.shape; nt = (len(jj) + 2) // 3; cols = 2; rows = (nt + 1) // 2
        at = np.zeros((rows * h5, cols * w5, 3), np.uint8)
        for k, d in enumerate(jj):
            t = k // 3; at[t // cols * h5:(t // cols + 1) * h5, t % cols * w5:(t % cols + 1) * w5, k % 3] = E30[f'{d:%Y%m%d}']
        Image.fromarray(at, 'RGB').save(os.path.join(SORTIE, 'ecarts30.webp'), 'WEBP', lossless=True, quality=100, method=6)
        # masque des terres (part de terre de chaque pixel, bord adouci), 4096 px de large sur le cadre du monde ; le même chaque jour
        tm = os.path.join(SORTIE, 'terre_monde.webp')
        if not os.path.exists(tm):
            from global_land_mask import globe
            Wt = 4096; Ht = int(round(Wt * (_la1 - _la0) / (_lo1 - _lo0)))
            LAt, LOt = np.meshgrid(_la1 - (np.arange(Ht) + .5) / Ht * (_la1 - _la0), _lo0 + (np.arange(Wt) + .5) / Wt * (_lo1 - _lo0), indexing='ij')
            mt = ndimage.gaussian_filter(globe.is_land(LAt, LOt).astype(np.float32), .75, mode=['nearest', 'wrap'])
            Image.fromarray(np.clip(np.round(mt * 255), 0, 255).astype(np.uint8), 'L').convert('RGB').save(tm, 'WEBP', lossless=True, quality=100, method=6)   # WebP : outils/assemble.py ne publie que jour.json et les .webp
        GLM = dict(ecarts='ecarts30.webp', terre='terre_monde.webp', cols=cols, rows=rows, w=w5, h=h5, min=-4, max=5, jours=[d.isoformat() for d in jj])
        # le jour même en 0,25° (1 440 × 580), pour la carte agrandie : écart (−4 à +5 °C) et température (−2 à 32 °C), par pas de 2 codes (0,07 et 0,27 °C), 255 = glace ;
        # la page les dessine au lieu des tuiles d'images une fois la carte agrandie : champ interpolé et côtes nettes à tous les zooms
        try:
            LA25, LO25 = np.meshgrid(_la1 - (np.arange(int(round((_la1 - _la0) / .25))) + .5) * .25, _lo0 + (np.arange(int(round((_lo1 - _lo0) / .25))) + .5) * .25, indexing='ij')
            ice25 = echant(np.nan_to_num(ICE), LA25, LO25) > .5
            for nm_, f_, a_, b_ in (('ecart_jour.webp', A_plein, -4, 5), ('temp_jour.webp', lisse_trous(SST, .01), -2, 32)):
                c_ = np.clip(np.round((echant(f_, LA25, LO25) - a_) / (b_ - a_) * 125) * 2, 0, 250).astype(np.uint8); c_[ice25] = 255
                Image.fromarray(np.repeat(c_[..., None], 3, -1), 'RGB').save(os.path.join(SORTIE, nm_), 'WEBP', lossless=True, quality=100, method=6)
            GLM['jour'] = dict(ecart='ecart_jour.webp', temp='temp_jour.webp', w=LA25.shape[1], h=LA25.shape[0], amin=-4, amax=5, tmin=-2, tmax=32, date=D.isoformat())
            log(f'carte WebGL du jour : ecart_jour.webp {os.path.getsize(os.path.join(SORTIE, "ecart_jour.webp")) // 1024} Ko, temp_jour.webp {os.path.getsize(os.path.join(SORTIE, "temp_jour.webp")) // 1024} Ko')
        except Exception as e: log('carte WebGL du jour :', e); traceback.print_exc()
        log(f'carte WebGL : {len(jj)} jours, ecarts30.webp {os.path.getsize(os.path.join(SORTIE, "ecarts30.webp")) // 1024} Ko, terre_monde.webp {os.path.getsize(tm) // 1024} Ko')
except Exception as e: log('carte WebGL :', e); traceback.print_exc(); GLM = None

# ====================================================================== 9. textes
def point_val(la, lo, r=.5):
    m = (np.abs(lat - la)[:, None] <= r) & (np.abs(((lon - lo + 180) % 360) - 180)[None] <= r)
    t, a = SST[m], A[m]; th = SST_h[m]; k = np.isfinite(t)
    if not k.any(): return None
    return float(np.mean(t[k])), float(np.mean(a[k])), float(np.mean(t[k]) - np.nanmean(th[k]))
def chaud_mot(z, a):
    x = abs(a); adj = accord(z, 'chaud' if a > 0 else 'froid')
    if x < .15: return 'comme d’habitude'
    return f'{"un peu " if x < .4 else "nettement " if x < 1.5 and x >= .8 else "beaucoup " if x >= 1.5 else ""}{"plus " + adj}'
def plus_chaud_pt(z):
    best = None
    for nom, la, lo in POINTS.get(z, []):
        v = point_val(la, lo)
        if v and (best is None or v[1] > best[1]): best = (nom, v[1])
    return best
ICI = {'Au large de New York': 'au large de New York', 'Sud du Groenland': 'au sud du Groenland', 'Açores': 'autour des Açores', 'Mer des Caraïbes': 'en mer des Caraïbes',
       'Golfe de Gascogne': 'dans le golfe de Gascogne', 'Mer d’Alboran': 'en mer d’Alboran', 'Golfe du Lion': 'dans le golfe du Lion', 'Baléares': 'autour des Baléares',
       'Mer Tyrrhénienne': 'en mer Tyrrhénienne', 'Mer Ionienne': 'en mer Ionienne', 'Mer Égée': 'en mer Égée', 'Mer d’Iroise': 'en mer d’Iroise', 'Manche centrale': 'au milieu de la Manche',
       'Pas de Calais': 'dans le pas de Calais', 'Mer du Nord': 'en mer du Nord', 'Côte norvégienne': 'le long de la Norvège', 'Au large du Japon': 'au large du Japon',
       'Golfe d’Alaska': 'dans le golfe d’Alaska', 'Pacifique équatorial': 'le long de l’équateur', 'Au large du Pérou': 'au large du Pérou', 'Mer de Corail': 'en mer de Corail',
       'Mer d’Arabie': 'en mer d’Arabie', 'Golfe du Bengale': 'dans le golfe du Bengale', 'Au large de Madagascar': 'autour de Madagascar', 'Océan Indien central': 'au centre de l’océan',
       'Ouest de l’Australie': 'à l’ouest de l’Australie', 'Mer de Barents': 'en mer de Barents', 'Mer de Beaufort': 'en mer de Beaufort', 'Mer de Weddell': 'en mer de Weddell', 'Mer de Ross': 'en mer de Ross'}
def phrase_zone(z):
    q = Z.get(z)
    if not q: return None
    sj = ZONES[z][0]; est = verbe(z, 'est', 'sont'); a = q['a']
    s = f'{sj} {est} {chaud_mot(z, a)} que d’habitude' if abs(a) >= .15 else f'{sj} {est} proche{"s" if ZONES[z][2] == "p" else ""} de {"leurs" if ZONES[z][2] == "p" else "ses"} valeurs habituelles'
    r, n = q['rang']
    if r == 1: s += f', du jamais vu un {jm(D)} depuis {q["depuis"]}'
    elif r <= 3 and a > 0: s += f', au {r}ᵉ rang des {jm(D)} les plus chauds depuis {q["depuis"]}'
    pt = plus_chaud_pt(z)
    if pt and pt[1] > a + .6 and z != 'monde': s += f', surtout {ICI.get(pt[0], pt[0].lower())}'
    s += '.'
    if z == 'monde' and r > 1:
        rec = q['vals'][0]
        if rec[1] != Y: s += f' Le record pour un {jm(D)} reste {rec[1]} ({fr(rec[0])}{NB}°C).'
    return s

def neuf_zone(z):
    q = Z.get(z); out = []
    if not q: return out
    r, n = q['rang']; nm = ZONES[z][4]
    if r == 1: out.append((10, {'t': f'{nm} : record pour un {jm(D)}', 'x': f'{fr(q["t"])}{NB}°C' + (f', le précédent datait de {q["prec"]}' if q['prec'] else ''), 'a': r2(q['a'], 1)}))
    elif r == 2: out.append((7, {'t': f'{nm} : à un cheveu du record pour un {jm(D)}', 'x': f'{fr(q["t"])}{NB}°C, juste derrière {q["vals"][0][1]}', 'a': r2(q['a'], 1)}))
    if abs(q['d']) >= (.04 if z == 'monde' else .15):
        out.append((4 + abs(q['d']) * 3, {'t': f'{nm} : {"l’eau gagne" if q["d"] > 0 else "l’eau perd"} {fr(abs(q["d"]), 2 if abs(q["d"]) < .1 else 1)}{NB}°C en un jour', 'x': f'{fr(q["t"])}{NB}°C en moyenne, {sg(q["a"])}{NB}°C par rapport à d’habitude', 'a': r2(q['a'], 1)}))
    for x in VAGUES:
        LA_, LO_ = x['la'], x['lo']
        if z != 'monde' and not masque(z, np.array([LA_]), np.array([LO_]))[0]: continue
        if x['etat'] == 'commence' and x['nouveau']: out.append((8, {'t': f'{x["nom"]} : une vague de chaleur commence', 'x': f'{x["ou"].capitalize()}, {sg(x["a"])}{NB}°C', 'a': r2(x['a'], 1)}))
        elif x['niv'] > x['niv_h'] and x['niv'] >= 2 and not x['nouveau']: out.append((7, {'t': f'{x["nom"]} : la vague de chaleur devient {NIV[x["niv"]].lower()}', 'x': f'Depuis {x["jours"]} jours, {sg(x["a"])}{NB}°C', 'a': r2(x['a'], 1)}))
        elif x['etat'] == 'faiblit': out.append((3, {'t': f'{x["nom"]} : la vague de chaleur faiblit', 'x': f'Après {x["jours"]} jours au-dessus des seuils', 'a': r2(x['a'], 1)}))
    for nm_ in REG.get('finies', []):
        n_ = next((n for n in NOMMEES if n[0] == nm_), None)
        if n_ and (z == 'monde' or masque(z, np.array([n_[1]]), np.array([n_[2]]))[0]): out.append((6, {'t': f'{nm_} : la vague de chaleur est terminée', 'x': 'La mer est revenue sous les seuils', 'a': None}))
    return out

def points_zone(z):
    out = []
    for nom, la, lo in POINTS.get(z, []):
        v = point_val(la, lo)
        if not v: continue
        x, y = XY[z](la, lo) if z in XY else (None, None)
        out.append({'nom': nom, 'la': la, 'lo': lo, 't': r2(v[0], 1), 'a': r2(v[1], 1), 'd': r2(v[2], 1), 'x': x, 'y': y})
    return out

def chaud_max(z):
    """là où l'eau est la plus chaude par rapport à d'habitude dans la zone (lissé à ~2°)"""
    f = ndimage.uniform_filter(np.nan_to_num(A[::4, ::4], nan=-9), 3, mode=['nearest', 'wrap'])
    m = masque(z, LA1, LO1) & np.isfinite(A[::4, ::4]) & (LA1 > -60) & (LA1 < 66)
    f[~m] = -9; i, j = np.unravel_index(np.argmax(f), f.shape); return float(lat1[i]), float(lon1[j])

# ---------------------------------------------------------------------- le gros titre du jour
TITRES = lit_json('titres.json', [])
recents = [t.get('cle') for t in TITRES if t.get('date') != D.isoformat()][-3:]
cands = []
POIDS = {'monde': 110, 'natl': 100, 'med': 98, 'paci': 92, 'indien': 90, 'manche': 88, 'poles': 70}
for z, q in Z.items():
    if z not in ZONES: continue
    sj = ZONES[z][0]; r = q['rang'][0]
    if r == 1:
        la, lo = chaud_max(z)
        cands.append(dict(cle=f'record-{z}', score=POIDS[z], zone=z, la=la, lo=lo, note='Le record du jour',
                          titre=f'{sj} {verbe(z, "bat", "battent")} un record pour un {jm(D)}',
                          passe=f'{mi(sj)} {verbe(z, "a", "ont")} battu un record pour cette date',
                          texte=f'{fr(q["t"])}{NB}°C en moyenne : jamais vu à cette date depuis le début des mesures satellites, en {q["depuis"]}.' + (f' Le précédent record datait de {q["prec"]}.' if q['prec'] else '')))
    elif r == 2 and q['a'] > 0:
        la, lo = chaud_max(z)
        cands.append(dict(cle=f'presque-{z}', score=POIDS[z] * .6, zone=z, la=la, lo=lo, note='Presque un record',
                          titre=f'{sj} {verbe(z, "frôle", "frôlent")} {"son" if ZONES[z][2] == "s" else "leur"} record pour un {jm(D)}',
                          passe=f'{mi(sj)} {verbe(z, "a", "ont")} frôlé {"son" if ZONES[z][2] == "s" else "leur"} record pour cette date',
                          texte=f'{fr(q["t"])}{NB}°C en moyenne, juste derrière {q["vals"][0][1]} ({fr(q["vals"][0][0])}{NB}°C).'))
for x in VAGUES[:6]:
    zx = next((z for z in ('med', 'manche', 'natl', 'paci', 'indien', 'poles') if masque(z, np.array([x['la']]), np.array([x['lo']]))[0]), 'monde')
    if x['nouveau'] and x['etat'] == 'commence':
        cands.append(dict(cle=f'vague-{x["nom"]}', score=70 + 8 * x['niv'], zone=zx, la=x['la'], lo=x['lo'], note='Nouvelle vague de chaleur',
                          titre=f'Une vague de chaleur marine commence {x["loc"]}',
                          passe=f'une vague de chaleur marine a commencé {x["loc"]}',
                          texte=f'{x["ou"].capitalize()}, la mer est {sg(x["a"])}{NB}°C plus chaude que d’habitude depuis {x["jours"]} jours. Niveau : {NIV[x["niv"]].lower()}.'))
    elif x['niv'] > x['niv_h'] >= 1 and x['niv'] >= 3:
        cands.append(dict(cle=f'vague-niv-{x["nom"]}', score=80 + 5 * x['niv'], zone=zx, la=x['la'], lo=x['lo'], note='La vague s’intensifie',
                          titre=f'La vague de chaleur {x["loc"]} devient {NIV[x["niv"]].lower()}',
                          passe=f'la vague de chaleur {x["loc"]} est devenue {NIV[x["niv"]].lower()}',
                          texte=f'{x["ou"].capitalize()}, la mer est {sg(x["a"])}{NB}°C plus chaude que d’habitude, depuis {x["jours"]} jours.'))
for nm_ in REG.get('finies', [])[:1]:
    n_ = next((n for n in NOMMEES if n[0] == nm_), None)
    if n_: cands.append(dict(cle=f'fin-{nm_}', score=66, zone='monde', la=n_[1], lo=n_[2], note='Vague terminée', titre=f'Fin de la vague de chaleur {n_[4]}', passe=f'la vague de chaleur {n_[4]} a pris fin', texte=f'{n_[3].capitalize()}, la mer est repassée sous les seuils d’une vague de chaleur.'))
for m in MERS_J:   # une mer de la francophonie bat son record pour la date
    if m.get('rang') and m['rang'][0] == 1 and (m.get('a') or 0) > 0:
        cands.append(dict(cle=f'record-mer-{m["id"]}', score=75 + 5 * m['a'], zone='monde', la=m['la'], lo=m['lo'], note='Record pour la date',
                          titre=f'{m["nom"]} bat un record de chaleur pour un {jm(D)}', passe=f'{mi(m["nom"])} a battu un record de chaleur pour cette date',
                          texte=f'{fr(m["t"])}{NB}°C en moyenne, {sg(m["a"])}{NB}°C par rapport à d’habitude : jamais vu à cette date depuis le début des mesures satellites, en {m["depuis"]}.' + (f' Le précédent record datait de {m["rec"]["an"]}.' if m.get('rec') else '')))
for z in ('med', 'natl', 'paci', 'indien'):
    q = Z.get(z)
    if q and q['a'] >= .5:
        la, lo = chaud_max(z)
        cands.append(dict(cle=f'chaud-{z}', score=30 + 10 * q['a'], zone=z, la=la, lo=lo, note='Le plus chaud du jour',
                          titre=f'{ZONES[z][0]} {verbe(z, "reste", "restent")} {fr(q["a"])}{NB}°C plus {accord(z, "chaud")} que d’habitude',
                          passe=f'{mi(ZONES[z][0])} {verbe(z, "était", "étaient")} {fr(q["a"])}{NB}°C plus {accord(z, "chaud")} que d’habitude',
                          texte=f'{fr(q["t"])}{NB}°C en moyenne ce {jm(D)}.'))
if 'monde' in Z:
    q = Z['monde']; la, lo = chaud_max('monde')
    cands.append(dict(cle='monde', score=25, zone='monde', la=la, lo=lo, note='Le plus chaud du jour',
                      titre=f'Les océans restent {fr(abs(q["a"]))}{NB}°C plus {"chauds" if q["a"] > 0 else "froids"} que d’habitude',
                      passe=f'les océans étaient {fr(abs(q["a"]))}{NB}°C plus {"chauds" if q["a"] > 0 else "froids"} que d’habitude', texte=f'{fr(q["t"], 2)}{NB}°C en moyenne entre 60° S et 60° N.'))
for c in cands:   # varier d'un jour à l'autre : une nouvelle déjà en une hier ou avant-hier passe derrière
    if recents and c['cle'] == recents[-1]: c['score'] -= 15 if c['cle'].startswith('record') else 45
    elif c['cle'] in recents: c['score'] -= 30
cands.sort(key=lambda c: -c['score'])
UNE = cands[0] if cands else None
if UNE: log('UNE :', UNE['titre'], '|', UNE['texte'])

# ====================================================================== 10. jour.json
def bloc_zone(z):
    q = Z.get(z)
    if not q: return None
    neuf = sorted(neuf_zone(z), key=lambda x: -x[0])
    if z == 'monde':   # le monde : les nouvelles de toutes les zones
        tout = []
        for zz in ZONES: tout += neuf_zone(zz) if zz != 'monde' else [x for x in neuf_zone('monde') if 'vague' not in x[1]['t'] and 'terminée' not in x[1]['t']]
        vu, neuf = set(), []
        for s, x in sorted(tout, key=lambda x: -x[0]):
            if x['t'] not in vu: vu.add(x['t']); neuf.append((s, x))
    cb = {k: v for k, v in COURBES.get(z, {}).items() if not k.startswith('_')}
    etiq = []
    if z == 'monde':
        for nom, la, lo, zz in ETIQ:
            if zz in Z:
                x, y = XY['monde'](la, lo) if 'monde' in XY else (None, None)
                etiq.append({'nom': nom, 'la': la, 'lo': lo, 'a': r2(Z[zz]['a'], 1), 'd': r2(Z[zz]['d'], 2 if abs(Z[zz]['d']) < .1 else 1), 'x': x, 'y': y})
    o = {'nom': ZONES[z][0] if z != 'monde' else 'Le monde', 'sous': ZONES[z][3], 't': r2(q['t'], 2 if z == 'monde' else 1), 'a': r2(q['a'], 2 if z == 'monde' else 1),
         'd': r2(q['d'], 2), 'rang': q['rang'], 'rec': rec_passe(q['vals']), 'tj': r2(next(v for v, y in q['vals'] if y == Y), 2), 'phrase': phrase_zone(z), 'carte': f'{z}.webp' if z in TAILLES else None,
         'bbox': BBOX.get(z), 'taille': TAILLES.get(z), 'etiq': etiq, 'courbe': cb, 'points': points_zone(z), 'neuf': [x for _, x in neuf[:3]]}
    if z == 'poles':
        if os.path.exists(os.path.join(SORTIE, 'poles_t.webp')): o['carte_t'] = 'poles_t.webp'
        a1, a2 = Z.get('arct', {}).get('a'), Z.get('aust', {}).get('a')
        if a1 is not None and a2 is not None: o['txt'] = f'{sg(min(a1, a2))} à {sg(max(a1, a2))}'
        o['proj'] = 'polaire'; o['bbox'] = None
    if z == 'paci': o['lon360'] = True
    if z == 'monde':
        o['anim'] = ANIM; o['carte_hd'] = 'monde_hd.webp' if 'monde_hd' in TAILLES else None; o['taille_hd'] = TAILLES.get('monde_hd')
        o['carte_t_hd'] = 'monde_t_hd.webp' if 'monde_t_hd' in TAILLES else None; o['tuiles'] = TUILES; o['gl'] = GLM
    return o

vag_txt = None
try:
    n, nh = REG.get('n'), REG.get('n_h')
    comp = '' if nh is None else ', autant qu’hier' if n == nh else f', {"une" if abs(n - nh) == 1 else abs(n - nh)} de {"plus" if n > nh else "moins"} qu’hier'
    vag_txt = f'Quand la mer reste nettement plus chaude que d’habitude pendant au moins cinq jours. {n if n > 1 else "Une"} {"en cours" if n != 1 else "seule en cours"} aujourd’hui dans le monde{comp}.' if n else 'Quand la mer reste nettement plus chaude que d’habitude pendant au moins cinq jours. Aucune en cours aujourd’hui.'
except Exception as e: log('texte des vagues :', e)

une = None
if UNE:
    x, y = XY['monde'](UNE['la'], UNE['lo']) if 'monde' in XY else (None, None)
    # passe : le même titre au passé, sans la date, pour les nouvelles de l'accueil et des pages de ville (« Hier, … », « Le 12 décembre, … ») : la donnée a 1 à 2 jours de retard
    une = {'titre': UNE['titre'], 'passe': UNE.get('passe'), 'texte': UNE['texte'], 'zone': UNE['zone'], 'note': UNE['note'], 'la': r2(UNE['la'], 1), 'lo': r2(UNE['lo'], 1), 'x': x, 'y': y}
    if UNE['zone'] in XY and UNE['zone'] != 'monde':
        une['xz'], une['yz'] = XY[UNE['zone']](UNE['la'], UNE['lo'])
JOUR = {'date': D.isoformat(), 'jour': f'{JOURS[D.weekday()]} {jm(D)} {Y}', 'maj': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
        'une': une, 'zones': {z: bloc_zone(z) for z in ZONES}, 'mers': MERS_J, 'vagues': {'txt': vag_txt, 'liste': LISTE_V}, 'plages': PLAGES_J, 'ruban': RUBAN, 'cotes': 'cotes.json' if COTES else None,
        'sources': 'Température de la mer : NOAA OISST v2.1 (0,25°, satellites, bouées et navires ; domaine public), via ERDDAP. « D’habitude » = moyenne du même jour de 1991 à 2020. '
                   'Courbes : séries calculées par Embellie à partir d’OISST (grille de 2°). Vagues de chaleur marines : méthode de Hobday et al. (2016), au-dessus du 90ᵉ centile '
                   'pendant au moins 5 jours, calculée sur une grille de 1°. Plages, ports et « près de chez toi » : la case de mer de 0,25° la plus proche (moyennes de 0,5° pour les côtes). '
                   'Fond des cartes : global-land-mask (d’après GLOBE, NOAA). Les données ont 1 à 2 jours de décalage.'}
json.dump(JOUR, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
log('jour.json :', os.path.getsize(os.path.join(SORTIE, 'jour.json')) // 1024, 'Ko')

# ====================================================================== 11. cache
# chaque fichier est écrit à part : un échec n'empêche plus les autres (avant, l'état des vagues relu contenait aussi les clés « h_ » de la veille,
# np.savez_compressed refusait les clés en double et ni l'état, ni les séries, ni les titres n'étaient plus enregistrés)
def garde(nom, f):
    try: f()
    except Exception as e: log('cache', nom, ':', e); traceback.print_exc()
garde('vagues.npz', lambda: np.savez_compressed(os.path.join(CACHE, 'vagues.npz'), **{k: mhw[k] for k in ('duree', 'trou', 'cat', 'lab') if k in mhw}, **VEILLE))
garde('vagues.json', lambda: ecrit_json('vagues.json', REG))
garde('series.json', lambda: ecrit_json('series.json', SER))
TITRES = [t for t in TITRES if t.get('date') != D.isoformat()]
if UNE: TITRES.append({'date': D.isoformat(), 'cle': UNE['cle'], 'titre': UNE['titre']})
garde('titres.json', lambda: ecrit_json('titres.json', TITRES[-20:]))
garde('etat.json', lambda: ecrit_json('etat.json', {'date': D.isoformat(), 'v': VERSION}))
log('fini')
