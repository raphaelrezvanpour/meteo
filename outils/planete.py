"""Température de la planète : données du jour pour la page « Suivi de la température de la planète » d'Embellie.

Sources (sans clé) :
- Copernicus Climate Change Service, Climate Pulse : température moyenne mondiale de l'air à 2 m, quotidienne, réanalyse ERA5,
  depuis 1940, écart à 1991-2020 (CSV sur sites.ecmwf.int). Écart au préindustriel (1850-1900) = écart 1991-2020 + 0,88 °C
  (valeur retenue par Copernicus), sauf si le fichier fournit lui-même la colonne.
- Carte de l'écart d'hier : température à 2 m du modèle GFS de la NOAA (moyenne des échéances du jour, via ERDDAP) moins la normale ERA5
  1990-2019 (WeatherBench 2, Google Research, données publiques) ; « en France » approché sur la même grille de 1,5°.
- NOAA GML, observatoire de Mauna Loa : CO₂ quotidien, mensuel et annuel.
Entrées : le dossier de cache (branche « planete » reprise par le workflow) ; sortie : jour.json + cartes .webp.
Usage : python outils/planete.py [--synthetique]   (fausses données pour tester sans réseau)
Variables : PLANETE_SORTIE (défaut sortie_planete), PLANETE_CACHE (défaut <sortie>/cache).
"""
import datetime as dt, io, json, math, os, re, sys, time, traceback, glob
import numpy as np
from scipy import ndimage
from PIL import Image

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('PLANETE_SORTIE', 'sortie_planete')
CACHE = os.environ.get('PLANETE_CACHE', os.path.join(SORTIE, 'cache'))
os.makedirs(SORTIE, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
NB = ' '
PI_OFFSET = 0.88   # 1991-2020 est 0,88 °C plus chaud que 1850-1900 (Copernicus)
def fr(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def sg(v, n=1): return ('+' if round(v, n) > 0 else '') + fr(v, n) if round(v, n) != 0 else fr(0, n)
def r2(v, n=2): return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
def jm(d): return f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'
def j365(d):   # 0..364 (29 février fusionné avec le 28)
    j = d.timetuple().tm_yday - 1
    if d.year % 4 == 0 and (d.year % 100 != 0 or d.year % 400 == 0) and d.month > 2: j -= 1
    return min(j, 364)
def ordinal(n): return '' if n == 1 else f'{n}ᵉ{NB}'

import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-planete (github.com/raphaelrezvanpour/meteo)'
def _get(url, timeout=180, essais=3):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout)
            if r.status_code == 200: return r
            err = f'HTTP {r.status_code}'
            if r.status_code in (403, 404): break
        except Exception as e: err = repr(e)[:200]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url} : {err}')

def lit_json(f, defaut):
    try: return json.load(open(f, encoding='utf-8'))
    except Exception: return defaut
def ecrit_json(f, o): json.dump(o, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

PRECEDENT = lit_json(os.path.join(SORTIE, 'jour.json'), {})
JOURNAL = []
def note(*a): log(*a); JOURNAL.append(' '.join(map(str, a)))

# ====================================================================== 1. température mondiale (ERA5, Climate Pulse)
CP_URLS = ['https://sites.ecmwf.int/data/climatepulse/data/series/era5_daily_series_2t_global.csv',
           'https://sites.ecmwf.int/data/climatepulse/data/series/era5_daily_series_2t_global_v2.csv']
def lit_csv_cp(txt):
    lignes = [l for l in txt.splitlines() if l.strip() and not l.startswith('#')]
    tete = [c.strip().lower() for c in lignes[0].split(',')]
    def col(*mots):
        for i, c in enumerate(tete):
            if all(m in c for m in mots): return i
        return None
    i_d, i_t = col('date'), (col('2t') if col('2t') is not None else col('t2m'))
    i_c, i_a = col('clim'), col('ano', '91')
    i_p = col('ano', 'pi') if col('ano', 'pi') is not None else col('ano', '1850')
    i_s = col('status')
    D, T, C, A, P, S = [], [], [], [], [], []
    for l in lignes[1:]:
        c = l.split(',')
        try: d = dt.date.fromisoformat(c[i_d].strip()[:10])
        except Exception: continue
        f = lambda i: float(c[i]) if i is not None and i < len(c) and c[i].strip() not in ('', 'nan', 'NaN') else np.nan
        D.append(d); T.append(f(i_t)); C.append(f(i_c)); A.append(f(i_a)); P.append(f(i_p)); S.append(c[i_s].strip() if i_s is not None and i_s < len(c) else '')
    log(f'Climate Pulse : colonnes {tete} ; {len(D)} jours, du {D[0]} au {D[-1]}')
    T, C, A, P = map(np.array, (T, C, A, P))
    if np.all(np.isnan(A)) and not np.all(np.isnan(C)): A = T - C
    if np.all(np.isnan(P)): P = A + PI_OFFSET
    return D, T, C, A, P, S

def synth_cp():
    D, T, C, A, P, S = [], [], [], [], [], []
    d = dt.date(1940, 1, 1); fin = dt.date.today() - dt.timedelta(days=2); R = np.random.default_rng(3)
    trend = lambda y: -.65 + 1.25 / (1 + math.exp(-(y - 2005) / 14))
    a = 0
    while d <= fin:
        j = j365(d); cl = 13.8 + 2.4 * math.sin(2 * math.pi * (j - 105) / 365) * (1 if j < 365 else 1)
        a = .85 * a + .15 * R.normal(trend(d.year + j / 365), .25)
        D.append(d); C.append(cl); A.append(a); T.append(cl + a); P.append(a + PI_OFFSET); S.append('final')
        d += dt.timedelta(days=1)
    S[-5:] = ['preliminary'] * 5
    return D, np.array(T), np.array(C), np.array(A), np.array(P), S

CP = None
try:
    if SYNTH: CP = synth_cp()
    else:
        for u in CP_URLS:
            try: CP = lit_csv_cp(_get(u).text); note('température mondiale :', u); break
            except Exception as e: note('Climate Pulse indisponible', u, e)
        if CP is None:   # dernier recours : la série gardée en cache la veille
            c_ = lit_json(os.path.join(CACHE, 'cp.json'), None)
            if c_: CP = ([dt.date.fromisoformat(x) for x in c_['D']], *(np.array(c_[k], float) for k in 'TCAP'), c_['S']); note('température mondiale : cache de la veille')
    if CP and not SYNTH:
        D_, T_, C_, A_, P_, S_ = CP
        ecrit_json(os.path.join(CACHE, 'cp.json'), {'D': [d.isoformat() for d in D_], 'T': [r2(x, 3) for x in T_], 'C': [r2(x, 3) for x in C_], 'A': [r2(x, 3) for x in A_], 'P': [r2(x, 3) for x in P_], 'S': S_})
except Exception as e: note('température mondiale :', e); traceback.print_exc()

MONDE, RUBAN, ANNEE, COURBE = None, None, None, None
if CP:
    try:
        D, T, C, A, P, S = CP
        ok = ~np.isnan(T); D = [d for d, o in zip(D, ok) if o]; T, C, A, P = T[ok], C[ok], A[ok], P[ok]; S = [s for s, o in zip(S, ok) if o]
        dj = D[-1]; Y = dj.year; jj = j365(dj)
        # tableaux par année et par jour de l'année (365)
        ans = sorted({d.year for d in D})
        TT = {y: np.full(365, np.nan) for y in ans}; AA = {y: np.full(365, np.nan) for y in ans}; CL = np.full(365, np.nan)
        for d, t, c, a in zip(D, T, C, A):
            k = j365(d); TT[d.year][k] = t; AA[d.year][k] = a
            if np.isfinite(c): CL[k] = c
        if np.isnan(CL).any():   # normale reconstruite à partir des années 1991-2020 si la colonne manque
            CL = np.nanmean([TT[y] for y in range(1991, 2021) if y in TT], axis=0)
        # rang du jour pour la date (1 = le plus chaud)
        vals = [(TT[y][jj], y) for y in ans if np.isfinite(TT[y][jj])]
        vals.sort(reverse=True); rang_ = [i for i, (_, y) in enumerate(vals) if y == Y][0] + 1
        rec_v, rec_y = vals[0] if vals[0][1] != Y else (vals[1] if len(vals) > 1 else (np.nan, None))
        hier = AA[Y][jj - 1] if jj > 0 else AA.get(Y - 1, np.full(365, np.nan))[364]
        d_ = A[-1] - hier if np.isfinite(hier) else np.nan
        # records quotidiens battus cette année, jours au-dessus de +1,5 °C (préindustriel)
        rec_jours = 0
        for k in range(jj + 1):
            v = TT[Y][k]
            if np.isfinite(v) and all(not np.isfinite(TT[y][k]) or TT[y][k] < v for y in ans if y != Y): rec_jours += 1
        pi_annee = AA[Y][:jj + 1] + PI_OFFSET
        j15 = int(np.nansum(pi_annee >= 1.5))
        # série de jours au-dessus de +1,5
        serie15 = 0
        for v in pi_annee[::-1]:
            if np.isfinite(v) and v >= 1.5: serie15 += 1
            else: break
        # moyenne de l'année jusqu'à ce jour, comparée aux autres années sur la même période
        ytd = {y: np.nanmean(AA[y][:jj + 1]) for y in ans if np.isfinite(AA[y][:jj + 1]).sum() > jj * .9}
        ytd_tri = sorted(ytd, key=lambda y: -ytd[y]); rang_ytd = ytd_tri.index(Y) + 1 if Y in ytd else None
        annuel = {y: float(np.nanmean(AA[y])) for y in ans if y != Y and np.isfinite(AA[y]).sum() > 330}
        rec_an = max(annuel, key=annuel.get)
        # mois en cours
        km = [j365(dt.date(Y, dj.month, 1)), jj]
        mois_a = float(np.nanmean(AA[Y][km[0]:km[1] + 1]))
        MONDE = {'date': dj.isoformat(), 'statut': 'préliminaire' if 'prelim' in (S[-1] or '').lower() else 'définitif',
                 't': r2(T[-1]), 'a': r2(A[-1]), 'a_pi': r2(P[-1]), 'd': r2(d_), 'rang': [rang_, len(vals)],
                 'record_date': {'an': rec_y, 't': r2(rec_v)} if rec_y else None,
                 'hier': {'t': r2(TT[Y][jj - 1]) if jj > 0 else None, 'a': r2(hier)}}
        ANNEE = {'an': Y, 'jusqu_au': jm(dj), 'a': r2(float(np.nanmean(AA[Y][:jj + 1]))), 'a_pi': r2(float(np.nanmean(AA[Y][:jj + 1])) + PI_OFFSET),
                 'rang': [rang_ytd, len(ytd)] if rang_ytd else None, 'record': {'an': rec_an, 'a': r2(annuel[rec_an]), 'a_pi': r2(annuel[rec_an] + PI_OFFSET)},
                 'jours_records': rec_jours, 'jours_15': j15, 'serie_15': serie15, 'mois': {'nom': MOIS[dj.month - 1], 'a': r2(mois_a), 'a_pi': r2(mois_a + PI_OFFSET)}}
        PAS = 3
        COURBE = {'pas': PAS, 'unite': '°C', 'clim': [r2(x) for x in CL], 'y': [r2(x) for x in TT[Y][:jj + 1]],
                  'ans': {str(y): [r2(x) for x in TT[y][::PAS]] for y in ans if y != Y},
                  'rec': [r2(np.nanmax([TT[y][k] for y in ans if y != Y])) for k in range(365)],
                  'rec_an': [int(max((y for y in ans if y != Y and np.isfinite(TT[y][k])), key=lambda y: TT[y][k])) for k in range(365)]}
        RUBAN = {'ans': sorted(annuel) + [Y], 'a': [r2(annuel[y]) for y in sorted(annuel)] + [ANNEE['a']],
                 'a_pi': [r2(annuel[y] + PI_OFFSET) for y in sorted(annuel)] + [ANNEE['a_pi']], 'dernier_partiel': True}
        log(f'monde : {dj} {T[-1]:.2f} °C, écart {A[-1]:+.2f} (préindustriel {P[-1]:+.2f}), rang {rang_}/{len(vals)}, année {ANNEE["a_pi"]:+.2f} rang {rang_ytd}')
    except Exception as e: note('calculs température :', e); traceback.print_exc()

# ====================================================================== 2. carte de l'écart d'hier (GFS − normale ERA5)
ERDDAP = ['https://coastwatch.pfeg.noaa.gov/erddap', 'https://upwell.pfeg.noaa.gov/erddap']
GFS_DS = ['NCEP_Global_Best', 'ncep_global']
WB2 = 'https://storage.googleapis.com/weatherbench2/'
def lit_nc(b):
    from scipy.io import netcdf_file
    f = netcdf_file(io.BytesIO(b), mmap=False); out = {}
    for k, v in f.variables.items():
        a = np.array(v.data, dtype=np.float64); att = v._attributes
        for fk in ('_FillValue', 'missing_value'):
            if fk in att: a[a == np.asarray(att[fk]).astype(np.float64).ravel()[0]] = np.nan
        if 'scale_factor' in att: a = a * float(att['scale_factor'])
        if 'add_offset' in att: a = a + float(att['add_offset'])
        out[k] = a
    return out

def gfs_jour(jour):
    """Moyenne de la température à 2 m du GFS (analyses et prévisions courtes) sur un jour UTC, grille 1° → (lat, lon 0..359, champ °C)."""
    for base in ERDDAP[:1]:
        for ds in GFS_DS[:1]:
            try:
                info = _get(f'{base}/info/{ds}/index.json', timeout=120).json()['table']['rows']
                var = [r for r in info if r[0] == 'variable' and (r[1].lower().startswith('temperature_height_above_ground') or r[1].lower() in ('tmp2m', 't2m', 'tmp_2m', 'air_temperature_2m')) and 'max' not in r[1].lower() and 'min' not in r[1].lower()]
                if not var:
                    note('GFS', ds, ': variables', [(r[1], r[4]) for r in info if r[0] == 'variable'][:80]); continue
                nom, dims = var[0][1], [d.strip() for d in var[0][4].split(',')]
                sel = []
                for dname in dims:
                    if dname == 'time': sel.append(f'[({jour:%Y-%m-%d}T00:00:00Z):1:({jour:%Y-%m-%d}T18:00:00Z)]')
                    elif 'lat' in dname: sel.append('[(-90.0):2:(90.0)]')
                    elif 'lon' in dname: sel.append('[(0.0):2:(359.5)]')
                    else: sel.append('[(2.0)]')
                url = f'{base}/griddap/{ds}.nc?{nom}' + ''.join(sel)
                d = lit_nc(_get(url, timeout=600).content)
                v = d[nom]; v = v.reshape(-1, v.shape[-2], v.shape[-1])
                lat = d.get('latitude', d.get('lat')); lon = d.get('longitude', d.get('lon'))
                c = np.nanmean(v, 0); c = c - 273.15 if np.nanmean(c) > 150 else c
                log(f'GFS {ds} ({base.split("/")[2]}) {jour} : {v.shape[0]} échéances, grille {c.shape}, moyenne {np.nanmean(c):.1f} °C')
                return np.asarray(lat), np.asarray(lon), c
            except Exception as e: note('GFS indisponible', ds, base.split('/')[2], e)
    raise RuntimeError(f'pas de GFS pour le {jour}')

_WB = {}
def clim_jour(d):
    """Normale ERA5 (WeatherBench 2, 1990-2019) de la température à 2 m pour le jour de l'année de d → (lat, lon, champ °C), avec cache."""
    k = j365(d) + 1
    f = os.path.join(CACHE, f'clim_{k:03d}.npz')
    if os.path.exists(f):
        z = np.load(f); return z['lat'], z['lon'], z['t'].astype(np.float64)
    import zarr, fsspec
    if 'url' not in _WB:
        L = _get(f'https://storage.googleapis.com/storage/v1/b/weatherbench2/o?prefix=datasets/era5-hourly-climatology/&delimiter=/', timeout=60).json()
        noms = [p_.rstrip('/').split('/')[-1] for p_ in L.get('prefixes', [])]
        log('WeatherBench 2, normales disponibles :', noms)
        pref = [n for n in noms if '240x121' in n and '1990-2019' in n] or [n for n in noms if '1990-2019' in n and '1440x721' not in n] or noms
        _WB['url'] = WB2 + 'datasets/era5-hourly-climatology/' + sorted(pref)[0]
        _WB['z'] = zarr.open_consolidated(fsspec.get_mapper(_WB['url']), mode='r')
        log('normale :', _WB['url'], list(_WB['z'].array_keys())[:20])
    z = _WB['z']; t = z['2m_temperature']; dims = t.attrs.get('_ARRAY_DIMENSIONS', [])
    lat = np.asarray(z['latitude'][:]); lon = np.asarray(z['longitude'][:])
    idx = []
    for dn in dims:
        if dn == 'dayofyear': doy = np.asarray(z['dayofyear'][:]); idx.append(int(np.argmin(np.abs(doy - k))))
        else: idx.append(slice(None))
    c = np.asarray(t[tuple(idx)], dtype=np.float64)
    rest = [dn for dn in dims if dn != 'dayofyear']
    if 'hour' in rest: c = c.mean(axis=rest.index('hour')); rest.remove('hour')
    if rest == ['longitude', 'latitude']: c = c.T
    c = c - 273.15 if np.nanmean(c) > 150 else c
    if lat[0] < lat[-1]: lat, c = lat[::-1], c[::-1]
    np.savez_compressed(f, lat=lat, lon=lon, t=c.astype(np.float16))
    log(f'normale du jour {k} : grille {c.shape}, moyenne {np.nanmean(c):.1f} °C')
    return lat, lon, c

def regrille(lat0, lon0, c, lat1, lon1):
    """interpolation bilinéaire d'une grille régulière (lon 0..360) vers une autre."""
    lat0 = np.asarray(lat0); c = np.asarray(c)
    if lat0[0] < lat0[-1]: lat0, c = lat0[::-1], c[::-1]
    LA, LO = np.meshgrid(lat1, lon1, indexing='ij')
    yi = np.interp(-LA, -lat0, np.arange(len(lat0)))
    xi = (LO % 360 - lon0[0]) / (lon0[1] - lon0[0])
    cp = np.concatenate([c, c[:, :1]], 1)
    return ndimage.map_coordinates(cp, [yi, xi], order=1, mode='nearest')

def ncep():   # (nom gardé : champ d'écart du jour) → (dates, écarts [n,lat,lon], lat, lon) ; les jours passés viennent du cache
    if SYNTH:
        lat = np.linspace(90, -90, 121); lon = np.arange(240) * 1.5
        R = np.random.default_rng(5); fin = dt.date.today() - dt.timedelta(days=1); dates = [fin - dt.timedelta(days=30 - i) for i in range(31)]
        base = ndimage.gaussian_filter(R.normal(0, 6, (121, 240)), (3, 6), mode='wrap') * 3
        F = [base + ndimage.gaussian_filter(R.normal(0, 4, (121, 240)), (2, 4), mode='wrap') * 2 * (i / 30) + .6 * np.cos(np.radians(lat))[:, None] for i in range(31)]
        F[-1][15:30, 150:180] += 9
        return dates, np.array(F), lat, lon
    hier = dt.datetime.now(dt.timezone.utc).date() - dt.timedelta(days=1)
    os.makedirs(os.path.join(CACHE, 'ano'), exist_ok=True)
    lat1 = np.arange(90, -90.1, -1.5); lon1 = np.arange(0, 360, 1.5)
    # hier et avant-hier, puis quelques jours manquants des 30 derniers (rattrapage, pour la carte des 30 jours), tant que le GFS les garde
    manquants = [hier - dt.timedelta(days=k) for k in range(2, 31) if not os.path.exists(os.path.join(CACHE, 'ano', f'{hier - dt.timedelta(days=k):%Y%m%d}.npz'))]
    rattrape = int(os.environ.get('PLANETE_RATTRAPAGE', '6'))   # ≈ 1 min par jour
    echecs = 0
    for d in [hier - dt.timedelta(days=1), hier] + manquants[:rattrape]:
        f = os.path.join(CACHE, 'ano', f'{d:%Y%m%d}.npz')
        if os.path.exists(f) and d != hier: continue
        if echecs and d not in (hier, hier - dt.timedelta(days=1)): break   # GFS en panne, ou il ne garde plus ces jours : on n'insiste pas
        try:
            la_g, lo_g, g = gfs_jour(d); la_c, lo_c, c = clim_jour(d)
            a = regrille(la_g, lo_g, g, lat1, lon1) - regrille(la_c, lo_c, c, lat1, lon1)
            np.savez_compressed(f, a=a.astype(np.float16)); log(f'écart du {d} : moyenne {np.average(a, weights=np.repeat(np.cos(np.radians(lat1))[:, None], len(lon1), 1)):+.2f} °C')
        except Exception as e: echecs += 1; note('écart du', d, ':', str(e)[:200])
    fichiers = sorted(glob.glob(os.path.join(CACHE, 'ano', '*.npz')))
    for f in fichiers[:-31]: os.remove(f)
    fichiers = fichiers[-31:]
    if not fichiers: raise RuntimeError('aucun champ d’écart')
    dates = [dt.datetime.strptime(os.path.basename(f)[:8], '%Y%m%d').date() for f in fichiers]
    anos = np.array([np.load(f)['a'].astype(np.float64) for f in fichiers])
    return dates, anos, lat1, lon1

# palette de l'écart de l'air (°C) : bleu → crème → rouge → prune
ANO_P = [(-12, '#0E2C66'), (-7, '#2563C9'), (-3.5, '#6EA6E8'), (-1, '#D6E4F2'), (0, '#F2EFE8'), (1, '#F6E2BE'), (3.5, '#F6B24C'), (7, '#E5612A'), (12, '#B3172F'), (16, '#6E0B33')]
def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
def colorise(v):
    xs = [p[0] for p in ANO_P]; cs = np.array([hexrgb(p[1]) for p in ANO_P])
    v = np.clip(np.nan_to_num(v), xs[0], xs[-1]); return np.stack([np.interp(v, xs, cs[:, i]) for i in range(3)], -1)
BBOX = [-180, -90, 180, 90]
_TERRE = {}
def terre(LA, LO):
    k = LA.shape
    if k not in _TERRE:
        try:
            from global_land_mask import globe
            _TERRE[k] = globe.is_land(np.clip(LA, -89.99, 89.99), (LO + 180) % 360 - 180)
        except Exception as e: log('masque des terres indisponible :', e); _TERRE[k] = np.zeros(k, bool)
    return _TERRE[k]
def carte(nom, ano, lat, lon, W, q=82):
    H = W // 2
    LO = -180 + (np.arange(W) + .5) / W * 360; LA = 90 - (np.arange(H) + .5) / H * 180
    LA, LO = np.meshgrid(LA, LO, indexing='ij')
    # interpolation sur la grille gaussienne (latitudes décroissantes, longitudes 0..360)
    lat_ = np.asarray(lat); lon_ = np.asarray(lon); A = np.asarray(ano)
    if lat_[0] < lat_[-1]: lat_, A = lat_[::-1], A[::-1]
    yi = np.interp(-LA, -lat_, np.arange(len(lat_)))
    xi = ((LO % 360) - lon_[0]) / (lon_[1] - lon_[0])
    Ap = np.concatenate([A, A[:, :1]], 1)
    v = ndimage.map_coordinates(Ap, [yi, xi], order=1, mode='nearest')
    rgb = colorise(v)
    t = terre(LA, LO)
    cote = t & ~ndimage.binary_erosion(t)
    rgb = np.where(t[..., None], rgb * .9, rgb)    # terres un peu plus sombres
    rgb[cote] = rgb[cote] * .35 + hexrgb('#1E2A44') * .65
    # graticule discret tous les 30°
    for la in range(-60, 61, 30): rgb[int((90 - la) / 180 * H)] = rgb[int((90 - la) / 180 * H)] * .85 + .15
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(os.path.join(SORTIE, nom), 'WEBP', quality=q, method=5)
    return [W, H]
def xy(la, lo): return [r2((lo + 180) / 360, 4), r2((90 - la) / 180, 4)]

# nom, lat, lon (centre), rayon indicatif en degrés ; T = terres, M = mer : un point sur terre prend le nom d'une région de terre, un point en mer celui d'une mer
# (avant : la Tchoukotka, sur terre, était appelée « le Pacifique Nord »)
REGIONS_T = [
    ('la Sibérie', 65, 100, 18), ('l’Extrême-Orient russe', 64, 158, 12), ('l’Alaska', 64, -152, 10), ('le Grand Nord canadien', 68, -100, 14), ('le Canada', 54, -105, 13),
    ('le Québec', 52, -72, 8), ('le Groenland', 72, -40, 10), ('l’Europe de l’Ouest', 47, 2, 7), ('l’Europe centrale', 50, 15, 7), ('l’Europe de l’Est', 52, 32, 10),
    ('la Scandinavie', 64, 18, 8), ('la péninsule Ibérique', 40, -4, 5), ('les États-Unis', 39, -98, 14), ('le Mexique', 23, -102, 8), ('l’Amazonie', -4, -62, 11),
    ('le Brésil', -14, -48, 10), ('les Andes', -20, -68, 8), ('l’Argentine', -38, -65, 10), ('la Patagonie', -48, -70, 6), ('le Maghreb', 32, 2, 8), ('le Sahara', 23, 12, 13),
    ('le Sahel', 14, 5, 10), ('l’Afrique de l’Ouest', 9, -5, 7), ('l’Afrique centrale', 0, 20, 10), ('l’Afrique de l’Est', 3, 37, 9), ('l’Afrique australe', -25, 25, 12),
    ('Madagascar', -19, 47, 4), ('le Moyen-Orient', 28, 45, 10), ('l’Iran', 32, 55, 6), ('l’Inde', 21, 79, 10), ('l’Asie du Sud-Est', 15, 102, 9), ('la Chine', 33, 108, 12),
    ('la Mongolie', 46, 104, 8), ('le Tibet', 32, 88, 7), ('le Japon', 37, 138, 6), ('l’Asie centrale', 45, 65, 12), ('l’Australie', -25, 134, 14),
    ('la Nouvelle-Zélande', -42, 172, 5), ('l’Antarctique', -80, 0, 22), ('l’Indonésie', -2, 115, 10)]
REGIONS_M = [
    ('l’océan Arctique', 82, 0, 12), ('la mer de Barents', 74, 40, 8), ('la mer de Béring', 60, -178, 8), ('le Pacifique Nord', 40, -170, 18),
    ('le Pacifique Nord-Est', 35, -135, 14), ('le Pacifique Ouest', 15, 150, 16), ('le Pacifique équatorial', 0, -130, 22), ('le Pacifique Sud', -32, -130, 22),
    ('l’Atlantique Nord', 47, -35, 14), ('l’Atlantique tropical', 12, -38, 14), ('l’Atlantique Sud', -30, -15, 18), ('la Méditerranée', 38, 17, 7),
    ('l’océan Indien', -15, 80, 20), ('la mer d’Arabie', 15, 63, 8), ('l’océan Austral', -60, 0, 25), ('la mer de Tasman', -38, 160, 8), ('le golfe du Mexique', 25, -90, 5),
    ('la baie d’Hudson', 60, -85, 7), ('la mer du Japon', 40, 135, 5), ('la baie de Baffin', 72, -65, 6), ('la mer du Labrador', 58, -55, 6),
    ('la mer de Norvège', 68, 3, 7), ('la mer de Kara', 76, 70, 7), ('la mer de Beaufort', 73, -145, 7), ('la mer d’Okhotsk', 55, 150, 6),
    ('la mer de Chine', 14, 114, 8), ('le golfe de Guinée', 1, 3, 6), ('la mer Rouge', 20, 38, 4), ('la mer Noire', 43, 35, 4), ('la mer des Caraïbes', 15, -75, 6)]
def region(la, lo, terre_=None):
    if terre_ is None:
        try: terre_ = bool(terre(np.array([[la]]), np.array([[lo]]))[0, 0])
        except Exception: terre_ = None
    best, dmin = None, 1e9
    for n, a, o, r in (REGIONS_T if terre_ else REGIONS_M if terre_ is False else REGIONS_T + REGIONS_M):
        dl = abs(((lo - o) + 180) % 360 - 180) * math.cos(math.radians((la + a) / 2)); d = math.hypot(la - a, dl) / r
        if d < dmin: best, dmin = n, d
    return best

def extremes(A, lat, lon, seuil=2, n=3):
    """écarts les plus forts (lissés ~ 4°) au chaud et au froid, chacun dans une région différente, du plus fort au moins fort."""
    LAg = np.repeat(lat[:, None], len(lon), 1); LOg = np.repeat(((lon + 180) % 360 - 180)[None], len(lat), 0)
    Al = ndimage.gaussian_filter(np.nan_to_num(A), (2.5, 2.5), mode='wrap')
    T = terre(LAg, LOg)
    poids = np.cos(np.radians(LAg)) ** .3
    out, deja = [], []
    for signe in (1, -1):
        S_ = Al * signe * poids
        for _ in range(n):
            i, j = np.unravel_index(np.argmax(S_), S_.shape)
            la, lo, v = float(LAg[i, j]), float(LOg[i, j]), float(A[i, j])
            if v * signe <= seuil: break
            nom = region(la, lo, bool(T[i, j]))
            if nom not in deja:
                deja.append(nom); x, y = xy(la, lo)
                out.append({'nom': nom, 'la': r2(la, 1), 'lo': r2(lo, 1), 'a': r2(v, 1), 'x': x, 'y': y})
            # on éteint une zone de ±15° autour du point
            dlat = np.abs(LAg - la) < 15; dlon = np.abs(((LOg - lo) + 180) % 360 - 180) < 25
            S_[dlat & dlon] = -99
    out.sort(key=lambda e: -abs(e['a']))
    return out

CARTE, FRANCE, EXTREMES = None, None, []
try:
    dates, anos, lat, lon = ncep()
    lat = np.asarray(lat); lon = np.asarray(lon)
    nom_j = lambda d: f'monde_{d:%Y%m%d}.webp'
    taille = carte('monde.webp', anos[-1], lat, lon, 1800)
    taille_hd = carte('monde_hd.webp', anos[-1], lat, lon, 2800, q=80)
    anim = []
    for f in glob.glob(os.path.join(SORTIE, 'monde_2*.webp')):
        if os.path.basename(f) not in {nom_j(d) for d in dates[-30:]}: os.remove(f)
    for d, a in zip(dates[-30:], anos[-30:]):
        n = nom_j(d)
        if not os.path.exists(os.path.join(SORTIE, n)) or d >= dates[-3]: carte(n, a, lat, lon, 900, q=62)
        anim.append(n)
    # points remarquables : écart le plus fort (lissé) au chaud et au froid, chacun avec le nom de sa région (terre ou mer)
    A = anos[-1]; LAg = np.repeat(lat[:, None], len(lon), 1); LOg = np.repeat(((lon + 180) % 360 - 180)[None], len(lat), 0)
    EXTREMES = extremes(A, lat, lon)
    # les 30 derniers jours : moyenne des écarts quotidiens gardés en cache (au moins 7 jours, sinon pas de carte)
    J30 = None
    try:
        k30 = [k for k, d in enumerate(dates) if d > dates[-1] - dt.timedelta(days=30)]
        if len(k30) >= 7:
            A30 = np.nanmean(anos[k30], 0)
            t30 = carte('monde_30j.webp', A30, lat, lon, 1800); t30h = carte('monde_30j_hd.webp', A30, lat, lon, 2800, q=80)
            J30 = {'fichier': 'monde_30j.webp', 'taille': t30, 'hd': 'monde_30j_hd.webp', 'taille_hd': t30h,
                   'du': dates[k30[0]].isoformat(), 'au': dates[k30[-1]].isoformat(), 'n': len(k30), 'points': extremes(A30, lat, lon, seuil=1)[:6]}
        else:
            note(f'carte des 30 jours : seulement {len(k30)} jours en cache')
            for f in ('monde_30j.webp', 'monde_30j_hd.webp'):
                if os.path.exists(os.path.join(SORTIE, f)): os.remove(os.path.join(SORTIE, f))
    except Exception as e: note('carte des 30 jours :', e); traceback.print_exc()
    # grille compacte des écarts (1,5°, pas de 0,2 °C) : la page y lit l'écart près de la ville choisie
    try:
        import base64
        def b64(a):
            q = np.where(np.isfinite(a), np.clip(np.round(a / .2), -127, 127), -128).astype(np.int8)
            return base64.b64encode(q.tobytes()).decode()
        G = {'lat0': float(lat[0]), 'dlat': float(lat[1] - lat[0]), 'lon0': float(lon[0]), 'dlon': float(lon[1] - lon[0]), 'nlat': len(lat), 'nlon': len(lon), 'pas': .2, 'vide': -128,
             'hier': {'date': dates[-1].isoformat(), 'a': b64(anos[-1])}}
        if J30: G['j30'] = {'du': J30['du'], 'au': J30['au'], 'n': J30['n'], 'a': b64(A30)}
        ecrit_json(os.path.join(SORTIE, 'grille.json'), G)
    except Exception as e: note('grille :', e); traceback.print_exc()
    # « en France » (approché, grille 1,5°) : cases terrestres de la boîte France
    try:
        mb = (LAg > 42.3) & (LAg < 51.2) & (LOg > -4.8) & (LOg < 8.3)
        tl = terre(LAg, LOg) if True else mb
        m_ = mb & tl
        if m_.sum() < 3: m_ = mb
        fa = float(np.nanmean(anos[-1][m_])); fh = float(np.nanmean(anos[-2][m_]))
        f7 = float(np.nanmean([np.nanmean(a[m_]) for a in anos[-7:]]))
        FRANCE = {'date': dates[-1].isoformat(), 'a': r2(fa, 1), 'd': r2(fa - fh, 1), 'a7': r2(f7, 1), 'approche': True}
    except Exception as e: note('France :', e)
    CARTE = {'fichier': 'monde.webp', 'taille': taille, 'hd': 'monde_hd.webp', 'taille_hd': taille_hd, 'bbox': BBOX, 'proj': 'equirectangulaire',
             'date': dates[-1].isoformat(), 'source': 'GFS (NOAA) moins la normale ERA5 1990-2019 (WeatherBench 2)', 'echelle': [[v, c] for v, c in ANO_P],
             'anim': anim, 'anim_dates': [d.isoformat() for d in dates[-30:]], 'points': EXTREMES[:6], 'j30': J30, 'grille': 'grille.json',
             'etiq': [{'nom': n, 'x': xy(a, o)[0], 'y': xy(a, o)[1]}
                      for n, a, o in [('Europe', 52, 15), ('Afrique', 5, 20), ('Asie', 50, 95), ('Amérique du Nord', 48, -100), ('Amérique du Sud', -15, -60), ('Australie', -25, 134), ('Antarctique', -80, 30)]]}
    # carte dessinée par la page (WebGL, EMB_FLUIDE.Champ) : les écarts d'hier (rouge) et des 30 jours (vert) aux points de la grille de 1,5° (240 × 121),
    # codés 0-250 de −12 à +16 °C (251 = pas de donnée), sans perte ; masque des terres de 4096 px sur le même cadre (terre_monde.webp) :
    # la page interpole le champ en douceur et retrace les côtes d'un trait fin, net à tous les zooms (au lieu d'une image agrandie)
    try:
        la_, lo_ = np.asarray(lat, float), np.asarray(lon, float)
        def code(a):
            a = np.asarray(a, float)
            if la_[0] < la_[-1]: a = a[::-1]
            a = np.roll(a, -int(np.argmin(np.abs(((lo_ + 180) % 360 - 180) + 180))), 1)   # colonnes de −180° à +178,5°
            b = np.clip(np.round((a + 12) / 28 * 250), 0, 250).astype(np.uint8); b[~np.isfinite(a)] = 251; return b
        dl, dg = abs(float(la_[1] - la_[0])), float(lo_[1] - lo_[0]); ny, nx = len(la_), len(lo_)
        tu = np.zeros((ny, nx, 3), np.uint8); tu[..., 0] = code(anos[-1]); tu[..., 1] = code(A30) if J30 else tu[..., 0]
        Image.fromarray(tu, 'RGB').save(os.path.join(SORTIE, 'ecarts_gl.webp'), 'WEBP', lossless=True, quality=100, method=6)
        bb = [-180 - dg / 2, -90 - dl / 2, 180 - dg / 2, 90 + dl / 2]
        tm = os.path.join(SORTIE, 'terre_monde.webp')
        if not os.path.exists(tm):
            from global_land_mask import globe
            Wt = 4096; Ht = int(round(Wt * (bb[3] - bb[1]) / 360))
            LAt, LOt = np.meshgrid(bb[3] - (np.arange(Ht) + .5) / Ht * (bb[3] - bb[1]), bb[0] + (np.arange(Wt) + .5) / Wt * 360, indexing='ij')
            mt = ndimage.gaussian_filter(globe.is_land(np.clip(LAt, -89.99, 89.99), (LOt + 180) % 360 - 180).astype(np.float32), .75, mode=['nearest', 'wrap'])
            Image.fromarray(np.clip(np.round(mt * 255), 0, 255).astype(np.uint8), 'L').convert('RGB').save(tm, 'WEBP', lossless=True, quality=100, method=6)
        CARTE['gl'] = {'ecarts': 'ecarts_gl.webp', 'terre': 'terre_monde.webp', 'cols': 1, 'rows': 1, 'w': nx, 'h': ny, 'min': -12, 'max': 16, 'jours': ['hier', '30j'], 'bbox': bb}
        log(f'carte WebGL : {nx}×{ny}, terre_monde.webp {os.path.getsize(tm) // 1024} Ko')
    except Exception as e: note('carte WebGL :', e); traceback.print_exc()
    log(f'carte : {dates[-1]}, extrêmes {[(e["nom"], e["a"]) for e in EXTREMES[:4]]}, France {FRANCE}')
except Exception as e: note('carte :', e); traceback.print_exc()

# ====================================================================== 3. CO₂ (Mauna Loa)
GML = 'https://gml.noaa.gov/webdata/ccgg/trends/co2/'
def lit_gml(txt):
    L = [l for l in txt.splitlines() if l.strip() and not l.startswith('#')]
    tete = [c.strip().lower() for c in L[0].split(',')]
    rows = []
    for l in L[1:]:
        try: rows.append([float(x) for x in l.split(',')])
        except Exception: pass
    return tete, np.array(rows)
CO2 = None
try:
    if SYNTH:
        y0 = 1959; M = []
        for y in range(y0, dt.date.today().year + 1):
            for m in range(1, 13):
                if dt.date(y, m, 1) >= dt.date.today().replace(day=1): break
                M.append([y, m, y + (m - .5) / 12, 315 + 1.6 * (y - 1959) + .0125 * (y - 1959) ** 2 + 3 * math.sin(2 * math.pi * (m - 2) / 12), 0, 0, 0, 0])
        mm = (['year', 'month', 'decimal date', 'average', 'deseasonalized', 'ndays', 'sdev', 'unc'], np.array(M))
        dd = (['year', 'month', 'day', 'decimal', 'smoothed'], np.array([[2026, 12, d, 0, 427.5 + d * .02] for d in range(1, 10)]))
        an_ = (['year', 'mean', 'unc'], np.array([[y, 315 + 1.6 * (y - 1959) + .0125 * (y - 1959) ** 2, .1] for y in range(1959, dt.date.today().year)]))
    else:
        mm = lit_gml(_get(GML + 'co2_mm_mlo.csv').text)
        an_ = lit_gml(_get(GML + 'co2_annmean_mlo.csv').text)
        try: dd = lit_gml(_get(GML + 'co2_daily_mlo.csv').text)
        except Exception as e: dd = None; note('CO₂ quotidien indisponible :', e)
    th, M = mm; ci = lambda t, *m: next(i for i, c in enumerate(t) if all(x in c for x in m))
    iy, im, iav = ci(th, 'year'), ci(th, 'month'), ci(th, 'average')
    M = M[M[:, iav] > 0]
    der = M[-1]; y_, m_ = int(der[iy]), int(der[im])
    an_avant = M[(M[:, iy] == y_ - 1) & (M[:, im] == m_)]
    v_avant = float(an_avant[0, iav]) if len(an_avant) else None
    ta, A_ = an_; iya, ima = ci(ta, 'year'), ci(ta, 'mean')
    ans_c = [int(x) for x in A_[:, iya]]; ppm_c = [r2(x, 2) for x in A_[:, ima]]
    hausse10 = (ppm_c[-1] - ppm_c[-11]) / 10 if len(ppm_c) > 11 else None
    jour = None
    if dd is not None:
        tdd, Dd = dd
        if len(Dd):
            r = Dd[-1]; jour = {'date': dt.date(int(r[0]), int(r[1]), int(r[2])).isoformat(), 'ppm': r2(r[-1], 2)}
    CO2 = {'mois': {'nom': f'{MOIS[m_ - 1]} {y_}', 'ppm': r2(der[iav], 2), 'il_y_a_un_an': r2(v_avant, 2), 'hausse': r2(der[iav] - v_avant, 2) if v_avant else None},
           'jour': jour, 'hausse_par_an_10ans': r2(hausse10, 2), 'preindustriel': 280,
           'annees': {'ans': ans_c, 'ppm': ppm_c},
           'mensuel': {'dates': [f'{int(r[iy])}-{int(r[im]):02d}' for r in M[-60:]], 'ppm': [r2(r[iav], 2) for r in M[-60:]]}}
    log(f"CO₂ : {CO2['mois']}, jour {jour}, hausse/an {hausse10}")
except Exception as e: note('CO₂ :', e); traceback.print_exc()

# ====================================================================== 3 bis. chez toi : ERA5 au point de grille le plus proche des villes du site (Open-Meteo)
# Série quotidienne de la température moyenne de l'air à 2 m depuis 1940 (réanalyse ERA5, 0,25°, via l'API historique d'Open-Meteo, CC BY 4.0),
# pour les 49 villes de la liste du site (villes.json, noms de site/app.js) : la page prend la plus proche de la ville choisie.
# Open-Meteo compte une demande de plus de 2 semaines comme plusieurs appels (≈ 1 par tranche de 14 jours) et limite à 600 par minute,
# 5 000 par heure : la série complète d'une ville (≈ 2 300 appels) se charge par tranches de 10 ans, 2 villes par passage au plus ;
# ensuite chaque passage n'ajoute que les derniers jours. Tout est gardé dans le cache (cache/era5/<ville>.npz).
OM = 'https://archive-api.open-meteo.com/v1/archive'
D0 = dt.date(1940, 1, 1)
FINI = 9999   # « fait » : dernière année chargée ; FINI = série complète, il ne reste qu'à ajouter les derniers jours
def villes_site():
    L = lit_json('villes.json', [])
    try:
        t = open(os.path.join('site', 'app.js'), encoding='utf-8').read()
        m = re.search(r"^const V = \[(.*?)\]\]", t, re.M)
        noms = re.findall(r"\['([^']+)',(-?[\d.]+),(-?[\d.]+)", m.group(1)) if m else []
    except Exception: noms = []
    out = []
    for v in L:
        n = next((a for a, lo, la in noms if abs(float(lo) - v['lo']) < .01 and abs(float(la) - v['la']) < .01), None)
        out.append({'id': v['id'], 'nom': n or v['id'].replace('-', ' ').title(), 'la': v['la'], 'lo': v['lo']})
    return out

APPELS = [0.0]   # appels Open-Meteo comptés à leur façon (jours / 14)
def om_serie(la, lo, d1, d2):
    """température moyenne quotidienne ERA5 du d1 au d2 (inclus) → (dates, valeurs), (latitude, longitude, altitude) du point"""
    q = {'latitude': f'{la:.3f}', 'longitude': f'{lo:.3f}', 'start_date': d1.isoformat(), 'end_date': d2.isoformat(), 'daily': 'temperature_2m_mean', 'timezone': 'GMT', 'models': 'era5'}
    r = None
    for essai in range(3):
        try: r = SES.get(OM, params=q, timeout=120)
        except Exception as e: r = None; time.sleep(5 * (essai + 1)); continue
        if r.status_code == 429: raise RuntimeError('Open-Meteo : trop de demandes (429) ' + r.text[:120])
        if r.status_code == 200: break
        time.sleep(5 * (essai + 1))
    if r is None or r.status_code != 200: raise RuntimeError(f'Open-Meteo {"sans réponse" if r is None else "HTTP " + str(r.status_code) + " " + r.text[:160]}')
    APPELS[0] += max(1, ((d2 - d1).days + 1) / 14)
    j = r.json(); dd = j['daily']
    return [dt.date.fromisoformat(x) for x in dd['time']], [np.nan if v is None else v for v in dd['temperature_2m_mean']], (j.get('latitude'), j.get('longitude'), j.get('elevation'))

def resume_ville(t, pt):
    """chiffres d'une ville à partir de la série quotidienne t (index 0 = 1er janvier 1940) ; « normale » = moyenne 1991-2020 de la même période"""
    ok_ = np.where(np.isfinite(t))[0]
    dfin = D0 + dt.timedelta(days=int(ok_[-1]))
    ans = list(range(1940, dfin.year + 1))
    def moy(d1, d2):   # moyenne du d1 au d2 inclus (au moins 90 % des jours)
        k1, k2 = (d1 - D0).days, (d2 - D0).days
        if k1 < 0 or k2 >= len(t): return None
        s = t[k1:k2 + 1]; n = np.isfinite(s).sum()
        return float(np.nanmean(s)) if n >= .9 * len(s) else None
    annuel = {y: moy(dt.date(y, 1, 1), dt.date(y, 12, 31)) for y in ans if dt.date(y, 12, 31) <= dfin}
    annuel = {y: v for y, v in annuel.items() if v is not None}
    n9120 = float(np.mean([annuel[y] for y in range(1991, 2021)])) if all(y in annuel for y in range(1991, 2021)) else None
    n6190 = float(np.mean([annuel[y] for y in range(1961, 1991)])) if all(y in annuel for y in range(1961, 1991)) else None
    def periode(d1, d2, nom):   # une période de l'année (mois, début d'année), comparée à la même période des autres années depuis 1940
        vals = {}
        for y in ans:
            a1 = d1.replace(year=y)
            a2 = d2.replace(year=y) if not (d2.month == 2 and d2.day == 29) else dt.date(y, 2, 28)
            v = moy(a1, a2)
            if v is not None: vals[y] = v
        Y = d1.year
        nor = [vals[y] for y in range(1991, 2021) if y in vals]
        if Y not in vals or len(nor) < 27: return None
        tri = sorted(vals, key=lambda y: -vals[y]); n_ = float(np.mean(nor)); prec = [y for y in tri if y != Y]
        return {'nom': nom, 'du': d1.isoformat(), 'au': d2.isoformat(), 't': r2(vals[Y], 1), 'normale': r2(n_, 1), 'a': r2(vals[Y] - n_, 1),
                'rang': [tri.index(Y) + 1, len(tri)], 'record': {'an': prec[0], 't': r2(vals[prec[0]], 1)} if prec else None,
                'plus_froid': {'an': prec[-1], 't': r2(vals[prec[-1]], 1)} if prec else None}
    m1 = dfin.replace(day=1); pm2 = m1 - dt.timedelta(days=1); pm1 = pm2.replace(day=1)
    mois = [periode(pm1, pm2, f'{MOIS[pm1.month - 1]} {pm1.year}')]
    if dfin.day >= 5:
        m = periode(m1, dfin, f'{MOIS[m1.month - 1]} {m1.year}')
        if m: mois.append({**m, 'partiel': True})
    annee = periode(dt.date(dfin.year, 1, 1), dfin, str(dfin.year)) if dfin.timetuple().tm_yday >= 20 else None
    decs = []
    for d in range(1940, dfin.year, 10):
        v = [annuel[y] for y in range(d, d + 10) if y in annuel]
        if len(v) == 10 and n9120 is not None: decs.append([d, r2(np.mean(v) - n9120, 2)])
    y10 = sorted(annuel)[-10:]
    dix = {'de': y10[0], 'a': y10[-1], 't': r2(np.mean([annuel[y] for y in y10]), 1), 'vs_6190': r2(np.mean([annuel[y] for y in y10]) - n6190, 1)} if len(y10) == 10 and n6190 is not None else None
    return {'point': {'la': pt[0], 'lo': pt[1], 'alt': pt[2]}, 'fin': dfin.isoformat(), 'normale_9120': r2(n9120, 1), 'normale_6190': r2(n6190, 1),
            'an0': min(annuel) if annuel else None, 'ans': [r2(annuel.get(y), 2) for y in range(min(annuel), max(annuel) + 1)] if annuel else [],
            'mois': [m for m in mois if m], 'annee': annee, 'decennies': decs, 'dix_ans': dix}

VILLES = None
try:
    if not SYNTH and os.environ.get('PLANETE_VILLES', '1') != '0':
        os.makedirs(os.path.join(CACHE, 'era5'), exist_ok=True)
        VS = villes_site(); prio = [x for x in os.environ.get('PLANETE_VILLES_PRIO', '').split(',') if x]
        aujourd = dt.datetime.now(dt.timezone.utc).date()
        def lit_c(v):
            f = os.path.join(CACHE, 'era5', v['id'] + '.npz')
            if not os.path.exists(f): return None
            z = np.load(f); t = z['t'].astype(np.float64)
            return {'t': np.where(t <= -32768, np.nan, t / 10), 'fait': int(z['fait']), 'pt': [None if not np.isfinite(x) else float(x) for x in z['pt']]}
        def ecrit_c(v, c):
            t = np.where(np.isfinite(c['t']), np.round(c['t'] * 10), -32768).astype(np.int16)
            np.savez_compressed(os.path.join(CACHE, 'era5', v['id'] + '.npz'), t=t, fait=c['fait'], pt=np.array([np.nan if x is None else x for x in c['pt']], float))
        def pose(c, D, T):
            for d, x in zip(D, T):
                k = (d - D0).days
                if k >= len(c['t']): c['t'] = np.concatenate([c['t'], np.full(k + 1 - len(c['t']) + 400, np.nan)])
                c['t'][k] = x
        # 1) les villes déjà complètes : on ajoute les 20 derniers jours (ERA5 arrive avec ~ 5 jours de retard, ses derniers jours bougent un peu)
        C = {}
        for v in VS:
            c = lit_c(v)
            if c and c['fait'] == FINI: C[v['id']] = c
        for v in VS:
            c = C.get(v['id'])
            if not c: continue
            try: D, T, _ = om_serie(v['la'], v['lo'], aujourd - dt.timedelta(days=20), aujourd); pose(c, D, T); ecrit_c(v, c); time.sleep(.3)
            except Exception as e: note('Open-Meteo, mise à jour', v['id'], ':', str(e)[:160]); break
        # 2) chargement complet de quelques villes de plus, par tranches de 10 ans : d'abord les prioritaires, puis la plus éloignée de celles déjà faites
        n_max = int(os.environ.get('PLANETE_VILLES_MAX', '2'))
        restantes = [v for v in VS if v['id'] not in C]
        def dist(a, b): return math.hypot(a['la'] - b['la'], (a['lo'] - b['lo']) * math.cos(math.radians(a['la'])))
        ordre = [v for p in prio for v in restantes if v['id'] == p]
        ordre += [v for v in restantes if v not in ordre and (lit_c(v) or {}).get('fait', 0) >= 1940]   # chargements commencés
        while len(ordre) < len(restantes):
            faits = [v for v in VS if v['id'] in C] + ordre
            reste = [v for v in restantes if v not in ordre]
            ordre.append(max(reste, key=lambda v: min(dist(v, f) for f in faits)) if faits else next((v for v in reste if v['id'] == 'paris'), reste[0]))
        for v in ordre[:n_max]:
            c = lit_c(v) or {'t': np.full((aujourd - D0).days + 400, np.nan), 'fait': 1939, 'pt': [None, None, None]}
            try:
                while c['fait'] != FINI:
                    y1 = c['fait'] + 1; y2 = min(aujourd.year, y1 + 9)
                    D, T, pt = om_serie(v['la'], v['lo'], dt.date(y1, 1, 1), min(dt.date(y2, 12, 31), aujourd))
                    pose(c, D, T); c['pt'] = list(pt); c['fait'] = y2 if y2 < aujourd.year else FINI; ecrit_c(v, c)
                    log(f'Open-Meteo ERA5 {v["id"]} : {y1}-{y2} ({len(D)} jours, point {pt}) ; ≈ {APPELS[0]:.0f} appels')
                    if c['fait'] != FINI: time.sleep(31)   # 10 ans ≈ 260 appels : au plus 2 tranches par minute
                C[v['id']] = c
            except Exception as e: note('Open-Meteo, chargement', v['id'], ':', str(e)[:160]); break
        # 3) résumé par ville
        L = {}
        for v in VS:
            c = C.get(v['id'])
            if not c: continue
            try: L[v['id']] = {'nom': v['nom'], 'la': v['la'], 'lo': v['lo'], **resume_ville(c['t'], c['pt'])}
            except Exception as e: note('résumé', v['id'], ':', e); traceback.print_exc()
        VILLES = {'maj': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'source': 'Copernicus ERA5 (réanalyse, maille 0,25°), via Open-Meteo (CC BY 4.0)',
                  'reference': '1991-2020', 'prets': len(L), 'total': len(VS), 'en_attente': [{'id': v['id'], 'nom': v['nom'], 'la': v['la'], 'lo': v['lo']} for v in VS if v['id'] not in L], 'villes': L}
        ecrit_json(os.path.join(SORTIE, 'villes.json'), VILLES)
        log(f'villes ERA5 : {len(L)}/{len(VS)} prêtes ; ≈ {APPELS[0]:.0f} appels Open-Meteo')
except Exception as e: note('villes ERA5 :', e); traceback.print_exc()

# ====================================================================== 4. textes du jour
UNE, NEUF, PHRASE = None, [], None
try:
    if MONDE:
        dj = dt.date.fromisoformat(MONDE['date']); r, n = MONDE['rang']; api = MONDE['a_pi']; a = MONDE['a']
        if r == 1:
            PHRASE = f'Du jamais vu un {jm(dj)} depuis 1940 : la planète est {fr(api)}{NB}°C au-dessus de l’ère préindustrielle.'
        elif r <= 3:
            PHRASE = f'{ordinal(r)}journée la plus chaude pour un {jm(dj)} depuis 1940, {fr(api)}{NB}°C au-dessus de l’ère préindustrielle.'.capitalize()
        else:
            PHRASE = f'La planète est {fr(api)}{NB}°C au-dessus de l’ère préindustrielle, {sg(a)}{NB}°C par rapport à d’habitude.'
        # « Quoi de neuf depuis hier »
        if r == 1:
            rec = MONDE.get('record_date') or {}
            NEUF.append({'t': f'Record pour un {jm(dj)}', 'x': f'{fr(MONDE["t"], 2)}{NB}°C en moyenne' + (f', le précédent datait de {rec["an"]}' if rec.get('an') else ''), 'c': '#C3262F'})
        if MONDE.get('d') is not None and abs(MONDE['d']) >= .08:
            NEUF.append({'t': f'La planète {"se réchauffe" if MONDE["d"] > 0 else "se rafraîchit"} de {fr(abs(MONDE["d"]), 2)}{NB}°C en un jour', 'x': 'Variation normale d’un jour à l’autre : quelques centièmes de degré', 'c': '#E5612A' if MONDE['d'] > 0 else '#2563C9'})
        if ANNEE:
            ra = ANNEE['rang']
            if ra and ra[0] <= 3:
                NEUF.append({'t': f'{ANNEE["an"]} : l’année la plus chaude à cette date' if ra[0] == 1 else f'{ANNEE["an"]} : {ra[0]}ᵉ année la plus chaude à cette date',
                             'x': f'{fr(ANNEE["a_pi"])}{NB}°C au-dessus du préindustriel depuis le 1er janvier ; record annuel : {ANNEE["record"]["an"]} ({fr(ANNEE["record"]["a_pi"])}{NB}°C)', 'c': '#E5612A'})
            if ANNEE.get('serie_15', 0) >= 3:
                NEUF.append({'t': f'{ANNEE["serie_15"]} jours de suite au-dessus de +1,5{NB}°C', 'x': f'{ANNEE["jours_15"]} jours depuis le 1er janvier', 'c': '#B3172F'})
    if EXTREMES:
        e = EXTREMES[0]
        NEUF.append({'t': f'{e["nom"][0].upper() + e["nom"][1:]} : {sg(e["a"], 0)}{NB}°C par rapport à d’habitude', 'x': 'L’écart le plus fort de la planète aujourd’hui' + (' (au chaud)' if e['a'] > 0 else ' (au froid)'), 'c': '#E5612A' if e['a'] > 0 else '#2563C9'})
    if CO2 and CO2['mois'].get('hausse') is not None:
        NEUF.append({'t': f'CO₂ : {fr(CO2["mois"]["ppm"])}{NB}ppm en {CO2["mois"]["nom"]}', 'x': f'{sg(CO2["mois"]["hausse"])}{NB}ppm en un an (280 ppm avant l’ère industrielle)', 'c': '#6B7280'})
    NEUF = NEUF[:3]
    # le titre du jour
    if MONDE:
        dj = dt.date.fromisoformat(MONDE['date']); r = MONDE['rang'][0]
        # passe : le même titre au passé, sans la date, pour les nouvelles de l'accueil et des pages de ville (« Hier, … », « Le 12 décembre, … ») : la donnée a 1 à 2 jours de retard
        if r == 1: titre, passe = f'La planète bat un record de chaleur pour un {jm(dj)}', 'la planète a battu un record de chaleur pour cette date'
        elif EXTREMES and abs(EXTREMES[0]['a']) >= 8:
            e = EXTREMES[0]; titre = f'{"Douceur exceptionnelle" if e["a"] > 0 else "Froid inhabituel"} sur {e["nom"]} : {sg(e["a"], 0)}{NB}°C par rapport à d’habitude'
            passe = f'il a fait {"exceptionnellement doux" if e["a"] > 0 else "inhabituellement froid"} sur {e["nom"]} : {sg(e["a"], 0)}{NB}°C par rapport à d’habitude'
        elif ANNEE and ANNEE['rang'] and ANNEE['rang'][0] <= 2:
            titre = f'{ANNEE["an"]}, {"l’année la plus chaude" if ANNEE["rang"][0] == 1 else "2ᵉ année la plus chaude"} jusqu’ici'
            passe = f'{ANNEE["an"]} était {"l’année la plus chaude" if ANNEE["rang"][0] == 1 else "la 2ᵉ année la plus chaude"} jusqu’ici'
        else: titre, passe = f'La planète à {fr(MONDE["a_pi"])}{NB}°C au-dessus de l’ère préindustrielle', f'la planète était à {fr(MONDE["a_pi"])}{NB}°C au-dessus de l’ère préindustrielle'
        texte = PHRASE
        note_ = None
        if EXTREMES:
            e = EXTREMES[0]; note_ = {'txt': f'{e["nom"][0].upper() + e["nom"][1:]} : {sg(e["a"], 0)}{NB}°C', 'x': e['x'], 'y': e['y']}
        UNE = {'titre': titre, 'passe': passe, 'texte': texte, 'note': note_['txt'] if note_ else None, 'x': note_['x'] if note_ else None, 'y': note_['y'] if note_ else None}
except Exception as e: note('textes :', e); traceback.print_exc()

# ====================================================================== 5. sortie
maj = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
jour = {'date': MONDE['date'] if MONDE else None, 'maj': maj, 'une': UNE, 'phrase': PHRASE,
        'monde': MONDE, 'annee': ANNEE, 'courbe': COURBE, 'ruban': RUBAN, 'france': FRANCE, 'carte': CARTE, 'co2': CO2, 'neuf': NEUF,
        'villes': {'fichier': 'villes.json', 'prets': VILLES['prets'], 'total': VILLES['total'], 'maj': VILLES['maj']} if VILLES else None,
        'seuil_15': {'txt': 'L’accord de Paris vise à limiter le réchauffement à +1,5 °C par rapport à 1850-1900, en moyenne sur une vingtaine d’années : un jour ou une année au-dessus ne signifie pas que le seuil est franchi.'},
        'sources': ('Température mondiale de l’air à 2 m : Copernicus Climate Change Service / ECMWF, Climate Pulse (réanalyse ERA5, données préliminaires les derniers jours). '
                    '« D’habitude » = moyenne du même jour 1991-2020 ; préindustriel = 1850-1900 (écart 1991-2020 + 0,88 °C). '
                    'Carte : modèle GFS (NOAA, via ERDDAP) comparé à la normale ERA5 1990-2019 (WeatherBench 2, Google Research) ; indicative, grille 1,5°. '
                    'Près de chez toi : réanalyse ERA5 (Copernicus) au point de grille le plus proche (0,25°), via Open-Meteo (CC BY 4.0). CO₂ : NOAA Global Monitoring Laboratory, observatoire de Mauna Loa.'),
        'journal': JOURNAL[-10:]}
ecrit_json(os.path.join(SORTIE, 'jour.json'), jour)
log('jour.json écrit :', 'titre =', UNE and UNE['titre'])
if not MONDE and not CARTE and not CO2: sys.exit(1)
