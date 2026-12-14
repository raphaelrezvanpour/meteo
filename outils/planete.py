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
    for d in (hier - dt.timedelta(days=1), hier):
        f = os.path.join(CACHE, 'ano', f'{d:%Y%m%d}.npz')
        if os.path.exists(f) and d != hier: continue
        try:
            la_g, lo_g, g = gfs_jour(d); la_c, lo_c, c = clim_jour(d)
            a = regrille(la_g, lo_g, g, lat1, lon1) - regrille(la_c, lo_c, c, lat1, lon1)
            np.savez_compressed(f, a=a.astype(np.float16)); log(f'écart du {d} : moyenne {np.average(a, weights=np.repeat(np.cos(np.radians(lat1))[:, None], len(lon1), 1)):+.2f} °C')
        except Exception as e: note('écart du', d, ':', e); traceback.print_exc()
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

REGIONS = [  # nom, lat, lon (centre), rayon indicatif en degrés
    ('l’Arctique', 82, 0, 12), ('la Sibérie', 65, 100, 18), ('l’Alaska', 64, -152, 10), ('le Canada', 60, -100, 18), ('le Groenland', 72, -40, 10),
    ('l’Europe', 50, 15, 14), ('la France', 46.5, 2.5, 5), ('la Scandinavie', 64, 18, 8), ('les États-Unis', 39, -98, 14), ('le Mexique', 23, -102, 8),
    ('l’Amérique du Sud', -15, -60, 18), ('l’Argentine', -38, -65, 10), ('le Sahara', 23, 10, 14), ('l’Afrique australe', -25, 25, 12),
    ('le Moyen-Orient', 28, 45, 10), ('l’Inde', 21, 79, 10), ('la Chine', 35, 105, 14), ('la Mongolie', 46, 104, 8), ('le Japon', 37, 138, 6),
    ('l’Australie', -25, 134, 14), ('l’Antarctique', -78, 0, 30), ('l’Asie centrale', 45, 65, 12), ('le Pacifique Nord', 40, -170, 20),
    ('l’Atlantique Nord', 45, -35, 15), ('l’océan Austral', -58, 60, 25), ('le Pacifique équatorial', 0, -130, 25), ('l’océan Indien', -15, 80, 20)]
def region(la, lo):
    best, dmin = None, 1e9
    for n, a, o, r in REGIONS:
        dl = abs(((lo - o) + 180) % 360 - 180) * math.cos(math.radians((la + a) / 2)); d = math.hypot(la - a, dl) / r
        if d < dmin: best, dmin = n, d
    return best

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
    # points remarquables : écart le plus fort (lissé ~ 10°) au chaud et au froid, hors bandes polaires extrêmes
    A = anos[-1]; LAg = np.repeat(lat[:, None], len(lon), 1); LOg = np.repeat(((lon + 180) % 360 - 180)[None], len(lat), 0)
    Al = ndimage.gaussian_filter(np.nan_to_num(A), (2.5, 2.5), mode='wrap')
    poids = np.cos(np.radians(LAg)) ** .3
    deja = []
    for signe in (1, -1):
        S_ = Al * signe * poids
        for _ in range(3):
            i, j = np.unravel_index(np.argmax(S_), S_.shape)
            la, lo, v = float(LAg[i, j]), float(LOg[i, j]), float(A[i, j])
            if v * signe <= 2: break
            nom = region(la, lo)
            if nom not in deja:
                deja.append(nom); x, y = xy(la, lo)
                EXTREMES.append({'nom': nom, 'la': r2(la, 1), 'lo': r2(lo, 1), 'a': r2(v, 1), 'x': x, 'y': y})
            # on éteint une zone de ±15° autour du point
            dlat = np.abs(LAg - la) < 15; dlon = np.abs(((LOg - lo) + 180) % 360 - 180) < 25
            S_[dlat & dlon] = -99
    EXTREMES.sort(key=lambda e: -abs(e['a']))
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
             'anim': anim, 'anim_dates': [d.isoformat() for d in dates[-30:]], 'points': EXTREMES[:6],
             'etiq': [{'nom': n, 'x': xy(a, o)[0], 'y': xy(a, o)[1]}
                      for n, a, o in [('Europe', 52, 15), ('Afrique', 5, 20), ('Asie', 50, 95), ('Amérique du Nord', 48, -100), ('Amérique du Sud', -15, -60), ('Australie', -25, 134), ('Antarctique', -80, 30)]]}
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
        'seuil_15': {'txt': 'L’accord de Paris vise à limiter le réchauffement à +1,5 °C par rapport à 1850-1900, en moyenne sur une vingtaine d’années : un jour ou une année au-dessus ne signifie pas que le seuil est franchi.'},
        'sources': ('Température mondiale de l’air à 2 m : Copernicus Climate Change Service / ECMWF, Climate Pulse (réanalyse ERA5, données préliminaires les derniers jours). '
                    '« D’habitude » = moyenne du même jour 1991-2020 ; préindustriel = 1850-1900 (écart 1991-2020 + 0,88 °C). '
                    'Carte : modèle GFS (NOAA, via ERDDAP) comparé à la normale ERA5 1990-2019 (WeatherBench 2, Google Research) ; indicative, grille 1,5°. CO₂ : NOAA Global Monitoring Laboratory, observatoire de Mauna Loa.'),
        'journal': JOURNAL[-10:]}
ecrit_json(os.path.join(SORTIE, 'jour.json'), jour)
log('jour.json écrit :', 'titre =', UNE and UNE['titre'])
if not MONDE and not CARTE and not CO2: sys.exit(1)
