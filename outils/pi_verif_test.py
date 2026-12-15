"""ESSAI (ne publie rien sur le site) : relit les runs AROME-PI des dernières ~30 h encore servis par le WCS Météo-France,
pour les comparer ensuite (hors ligne) aux pluviomètres, au radar, au satellite et à la prévision classique.
Usage : python outils/pi_verif_test.py obs/dernieres.json.gz sortie.json   (clé : METEOFRANCE_CLE)
- pluie (0,01°) : cumul horaire (somme de 4 cumuls PT15M) des heures se terminant à run + 1, 2, 3, 4 h, lu aux stations
  (point le plus proche « p » et maximum dans ±3 px « v ») + part de la zone radar où le cumul dépasse 0,2 / 1 mm ;
- nuages (0,025°) : nuages bas / moyens / hauts à run + 1, 2, 3, 4 h, aux stations et sur la grille satellite à 0,1°
  (bbox -6, 41, 10,5, 51,6 ; moyenne de blocs), en octets 0-100 base64."""
import base64, datetime as dt, gzip, json, os, re, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests

K_ = os.environ.get('METEOFRANCE_CLE', ''); HD = {'apikey': K_}
BASE = 'https://public-api.meteofrance.fr/public/aromepi/1.0/wcs/MF-NWP-HIGHRES-AROMEPI-{}-FRANCE-WCS'
CUMUL = 'TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE'
iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ'); LOG = []
def log(*a): s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.append(s)

_v, _d = threading.Lock(), [0.]
def get(res, op, params, n=4):
    for e in range(n):
        with _v:
            d = _d[0] + 1.0 - time.time()
            if d > 0: time.sleep(d)
            _d[0] = time.time()
        try:
            r = requests.get(BASE.format(res) + op, params=params, headers=HD, timeout=90)
            if r.status_code == 429: time.sleep(15 + 10 * e); continue
            if r.status_code >= 500: time.sleep(5 + 5 * e); continue
            return r
        except requests.RequestException as x: log('réseau', repr(x)[:100]); time.sleep(5)
    return None

def couvertures(res):
    r = get(res, '/GetCapabilities', {'service': 'WCS', 'version': '2.0.1', 'language': 'eng'})
    if r is None or r.status_code != 200: log(res, 'GetCapabilities :', getattr(r, 'status_code', None)); return []
    return re.findall(r'<(?:wcs:)?CoverageId>([^<]+)</', r.text)

_ec = threading.Lock()
def grille(res, c, t, bb):
    import eccodes as ec
    r = get(res, '/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', c), ('format', 'application/wmo-grib'),
                                   ('subset', f'time({t})'), ('subset', f'lat({bb[1]},{bb[3]})'), ('subset', f'long({bb[0]},{bb[2]})')])
    if r is None or r.status_code != 200 or r.content[:4] != b'GRIB': raise RuntimeError(f'{c} {t} : {getattr(r, "status_code", "?")} {getattr(r, "text", "")[:120]}')
    with _ec:
        g = ec.codes_new_from_message(r.content)
        try:
            k = lambda n: ec.codes_get(g, n); ni, nj = k('Ni'), k('Nj')
            v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); mv = k('missingValue')
            la0, lo0, dj, di = k('latitudeOfFirstGridPointInDegrees'), k('longitudeOfFirstGridPointInDegrees'), k('jDirectionIncrementInDegrees'), k('iDirectionIncrementInDegrees')
            sj = 1 if k('jScansPositively') else -1
        finally: ec.codes_release(g)
    v[(v >= mv - 1) | (v > 9000)] = np.nan; lo0 -= 360 * (lo0 > 180)
    return v, la0, lo0, sj * dj, di

def idx(la, lo, geo, shape):
    la0, lo0, dj, di = geo; j = np.round((np.asarray(la) - la0) / dj).astype(int); i = np.round((np.asarray(lo) - lo0) / di).astype(int)
    ok = (j >= 0) & (j < shape[0]) & (i >= 0) & (i < shape[1]); return np.clip(j, 0, shape[0] - 1), np.clip(i, 0, shape[1] - 1), ok

def main():
    t0 = time.time(); f_obs, f_out = sys.argv[1], sys.argv[2]
    S = {}
    for x in json.load(gzip.open(f_obs)):
        if x.get('lat') is None or x.get('rr1') is None and x.get('n') is None: continue
        if 41 < x['lat'] < 51.7 and -5.8 < x['lon'] < 10: S[x['geo_id_insee']] = (round(x['lat'], 4), round(x['lon'], 4))
    ids = sorted(S); la = np.array([S[i][0] for i in ids]); lo = np.array([S[i][1] for i in ids]); log('stations', len(ids))
    C1, C25 = couvertures('001'), couvertures('0025'); log('couvertures 0,01 :', len(C1), '; 0,025 :', len(C25))
    noms = sorted({c.split('___')[0] for c in C25}); log('champs 0,025 :', noms)
    log('champs 0,01 :', sorted({c.split('___')[0] for c in C1}))
    nuage = {}
    for k, motif in (('t', 'NEBUL__'), ('l', 'LOW_CLOUD'), ('m', 'MEDIUM_CLOUD'), ('h', 'HIGH_CLOUD')):
        c = [n for n in noms if n.startswith(motif)] or [n for n in noms if motif in n]
        if c: nuage[k] = c[0]
    noms1 = sorted({c.split('___')[0] for c in C1}); RES = {k: '0025' for k in nuage}
    if 'l' not in nuage and 'LOW_CLOUD_COVER__GROUND_OR_WATER_SURFACE' in noms1: nuage['l'] = 'LOW_CLOUD_COVER__GROUND_OR_WATER_SURFACE'; RES['l'] = '001'
    nuage = {k: v for k, v in nuage.items() if k in os.environ.get('NUAGES', 'tlmh')}
    log('nuages :', nuage)
    pat = re.compile(re.escape(CUMUL) + r'___(\d{4}-\d\d-\d\dT\d\d)\.(\d\d)\.\d\dZ_PT15M$')
    runs = sorted({dt.datetime.strptime(m.group(1) + m.group(2), '%Y-%m-%dT%H%M').replace(tzinfo=dt.timezone.utc) for c in C1 for m in [pat.match(c)] if m})
    log('runs pluie au WCS :', len(runs), runs and iso(runs[0]), runs and iso(runs[-1]))
    runs = [r for r in runs if r.minute == 0][-int(os.environ.get('NRUNS', 30)):]
    lit = lambda v: dt.datetime.fromisoformat(v.replace('Z', '+00:00'))
    if os.environ.get('DEBUT'): runs = [r for r in runs if r >= lit(os.environ['DEBUT'])]
    if os.environ.get('FIN'): runs = [r for r in runs if r <= lit(os.environ['FIN'])]
    SANS_PLUIE = os.environ.get('SANS_PLUIE') == '1'; log('runs lus :', len(runs), runs and iso(runs[0]), runs and iso(runs[-1]), '; pluie' if not SANS_PLUIE else '; sans pluie')
    BBP = (-6.2, 41.2, 10.2, 51.6); BBN = (-6.1, 40.9, 10.6, 51.7)
    G = dict(la=np.round(41 + .05 + .1 * np.arange(106), 3).tolist(), lo=np.round(-6 + .05 + .1 * np.arange(165), 3).tolist())
    OUT = dict(stations=[[i, *S[i]] for i in ids], grille_nuages=G, runs={}, log=LOG)
    def un_run(run):
        R = dict(pluie={}, pluie_v={}, frac={}, nuages={}, nuages_st={}); cid = f'{CUMUL}___{run:%Y-%m-%dT%H.%M.%SZ}_PT15M'
        try:
            if SANS_PLUIE: raise StopIteration
            acc = {}
            for q in range(1, 17):
                v, *geo = grille('001', cid, 900 * q, BBP); h = (q + 3) // 4
                acc[h] = acc.get(h, 0) + np.nan_to_num(np.maximum(v, 0))
            for h, a in acc.items():
                j, i, ok = idx(la, lo, geo, a.shape)
                from scipy.ndimage import maximum_filter
                av = maximum_filter(a, size=7)
                R['pluie'][h] = [int(round(float(a[jj, ii]) * 100)) if o else -1 for jj, ii, o in zip(j, i, ok)]
                R['pluie_v'][h] = [int(round(float(av[jj, ii]) * 100)) if o else -1 for jj, ii, o in zip(j, i, ok)]
                LA = geo[0] + geo[2] * np.arange(a.shape[0]); LO = geo[1] + geo[3] * np.arange(a.shape[1])
                m = ((LA > 42.3) & (LA < 51.1))[:, None] & ((LO > -5.5) & (LO < 9.6))[None, :]
                R['frac'][h] = [round(float((a[m] >= .2).mean()), 4), round(float((a[m] >= 1).mean()), 4), round(float((a[m] >= .1).mean()), 4)]
        except StopIteration: pass
        except Exception as e: log('pluie', iso(run), repr(e)[:200])
        for k, c in nuage.items():
            for h in range(1, 5):
                try:
                    v, *geo = grille(RES[k], f'{c}___{run:%Y-%m-%dT%H.%M.%SZ}', 3600 * h, BBN)
                    if h == 1: log('  nuages', iso(run), 'max', float(np.nanmax(v)), 'forme', v.shape, 'pas', geo[2:])
                    x = np.nan_to_num(v, nan=-1); sc = 100 if np.nanmax(v) <= 1.5 else 1
                    j, i, ok = idx(la, lo, geo, v.shape)
                    R['nuages_st'].setdefault(h, {})[k] = [int(round(float(x[jj, ii]) * sc)) if o and x[jj, ii] >= 0 else -1 for jj, ii, o in zip(j, i, ok)]
                    gla, glo = np.array(G['la']), np.array(G['lo']); o = np.zeros((len(gla), len(glo)), 'u1')
                    for a_ in range(len(gla)):
                        jj = np.round((gla[a_] + np.array([-.0375, -.0125, .0125, .0375]) - geo[0]) / geo[2]).astype(int)
                        ii = np.round((glo[:, None] + np.array([-.0375, -.0125, .0125, .0375])[None, :] - geo[1]) / geo[3]).astype(int)
                        jj = np.clip(jj, 0, v.shape[0] - 1); ii = np.clip(ii, 0, v.shape[1] - 1)
                        blk = x[jj][:, ii]                     # (4, nlo, 4)
                        blk = np.where(blk < 0, np.nan, blk); mn = np.nanmean(blk, axis=(0, 2)) * sc
                        o[a_] = np.clip(np.nan_to_num(mn, nan=255), 0, 255).round().astype('u1')
                    R['nuages'].setdefault(h, {})[k] = base64.b64encode(o.tobytes()).decode()
                except Exception as e: log('nuages', k, h, iso(run), repr(e)[:160])
        log('run', iso(run), 'fait,', round(time.time() - t0), 's'); return iso(run), R
    with ThreadPoolExecutor(3) as ex:
        for r, R in ex.map(un_run, runs): OUT['runs'][r] = R
    json.dump(OUT, open(f_out, 'w'), separators=(',', ':')); log('écrit', f_out, os.path.getsize(f_out) // 1000, 'ko en', round(time.time() - t0), 's')

if __name__ == '__main__': main()
