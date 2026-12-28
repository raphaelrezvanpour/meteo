#!/usr/bin/env python3
"""Étude (28/12, accord de Raph) : les 133 scénarios (GEFS 31, IFS ENS 51, AIFS ENS 51) font-ils mieux que nos deux modèles (IFS, GFS) aux jours 6 à 10 ?
Relit un ANCIEN run de 00 UTC dans les archives ouvertes (NOAA sur AWS ; CEPMMT, CC BY 4.0), aux stations de etude-icon-fin/stations_etude.json.
Usage : python etude-ens133/retro.py AAAAMMJJ sortie.npz      Ne publie rien, ne touche à aucune donnée du site.
Sortie (int16) : t (0,1 °C), p (pluie des 6 h, 0,1 mm), s (neige des 6 h, eau, 0,1 mm) : [membre][échéance][station] ; g_t, g_p, g_s : GFS déterministe
(IFS déterministe = membre 31, contrôle d'IFS ENS) ; -9999 : manquant."""
import sys, os, json, re, time, threading, datetime as dt, numpy as np, requests, eccodes
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'outils'))
import cartes_ensembles_ecmwf as EC
D, OUT = sys.argv[1], sys.argv[2]; R = dt.datetime.strptime(D, '%Y%m%d')
PAS = list(range(114, 265, 6)); LAN, LAS, LOW, LOE = 51.5, 41., -5.5, 10.
la = np.arange(LAN, LAS - .1, -.5); lo = np.arange(LOW, LOE + .1, .5); JX = [int(round((x % 360) / .5)) for x in lo]; IY0 = int((90 - LAN) / .5)
ST = json.load(open('etude-ens133/st_montagne.json', encoding='utf-8')); T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:5.0f} s]', *a, flush=True)
TLS = threading.local(); DEC = threading.Lock()
def get(u, rng=None):
    if not hasattr(TLS, 's'): TLS.s = requests.Session()
    for k in range(4):
        try:
            r = TLS.s.get(u, headers={'Range': f'bytes={rng[0]}-{rng[1]}'} if rng else {}, timeout=60)
            if r.status_code in (200, 206): return r.content
            if r.status_code in (403, 404): return None
        except requests.RequestException: pass
        time.sleep(1.5 * (k + 1))
def lit(u):   # {champ: (valeurs, début du cumul)}
    b = get(u + '.idx')
    if not b: return {}
    L = [l.split(':') for l in b.decode().strip().splitlines()]; o = {}
    for i, l in enumerate(L):
        c = {'APCP:surface': 'p', 'TMP:2 m above ground': 't', 'CSNOW:surface': 'c'}.get(':'.join(l[3:5]))
        if not c or c in o and c != 'c': continue
        q = re.match(r'(\d+)-(\d+) hour', l[5])
        if c == 'c' and 'c' in o and not q: continue
        d = get(u, (int(l[1]), int(L[i + 1][1]) - 1 if i + 1 < len(L) else int(l[1]) + 10_000_000))
        if not d: continue
        with DEC:
            g = eccodes.codes_new_from_message(d); ni, nj = eccodes.codes_get(g, 'Ni'), eccodes.codes_get(g, 'Nj'); v = eccodes.codes_get_values(g).reshape(nj, ni); eccodes.codes_release(g)
        o[c] = (v[IY0:IY0 + len(la)][:, JX].astype('f4'), int(q.group(1)) if q else None)
    return o
def pts(X):   # [..., lat, lon] -> [..., station], bilinéaire
    r = []
    for s in ST:
        fi, fj = (LAN - s['lat']) / .5, (s['lon'] - LOW) / .5
        if not (0 <= fi <= len(la) - 1.001 and 0 <= fj <= len(lo) - 1.001): r.append(np.full(X.shape[:-2], np.nan)); continue
        i, j = int(fi), int(fj); a, b = fi - i, fj - j
        r.append((1 - a) * (1 - b) * X[..., i, j] + (1 - a) * b * X[..., i, j + 1] + a * (1 - b) * X[..., i + 1, j] + a * b * X[..., i + 1, j + 1])
    return np.stack(r, -1)
def noaa(url, n):   # url(m, s) ; renvoie t, p6, s6
    T, P, C = (np.full((n, len(PAS), len(la), len(lo)), np.nan, 'f4') for _ in range(3)); DEB = {}; Z = {}
    def un(a):
        m, k = a; o = lit(url(m, PAS[k]))
        if 't' in o: T[m, k] = o['t'][0] - 273.15
        if 'c' in o: C[m, k] = o['c'][0]
        if 'p' in o: Z[m, k] = o['p']
    with ThreadPoolExecutor(32) as ex: list(ex.map(un, [(m, k) for k in range(len(PAS)) for m in range(n)]))
    for (m, k), (v, d) in Z.items():   # cumul depuis d ; 6 h en général, sinon différence avec le pas précédent de même départ
        DEB[d is None or PAS[k] - d] = DEB.get(d is None or PAS[k] - d, 0) + 1
        if d == PAS[k] - 6: P[m, k] = v
        elif k and (m, k - 1) in Z and Z[m, k - 1][1] == d: P[m, k] = np.maximum(0, v - Z[m, k - 1][0])
    log('   durées des cumuls :', DEB)
    return T, P, P * C
LE = EC.lance(['ifs', 'aifs'], R, PAS, 264, la, lo, nproc=4)
B = f'https://noaa-gefs-pds.s3.amazonaws.com/gefs.{D}/00/atmos/pgrb2ap5'; M = ['gec00'] + [f'gep{k:02d}' for k in range(1, 31)]
gt, gp, gs = noaa(lambda m, s: f'{B}/{M[m]}.t00z.pgrb2a.0p50.f{s:03d}', 31); log('GEFS', np.isfinite(gp[:, 1:, 0, 0]).mean(), 'de la pluie présente')
ft, fp, fs = noaa(lambda m, s: f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{D}/00/atmos/gfs.t00z.pgrb2.0p50.f{s:03d}', 1); log('GFS', np.isfinite(fp[:, 1:, 0, 0]).mean())
E = EC.recolte(LE, log)
t = np.concatenate([gt] + [E[f]['t2m'] for f in ('ifs', 'aifs')]); p = np.concatenate([gp] + [E[f]['p6'] for f in ('ifs', 'aifs')]); s = np.concatenate([gs] + [E[f]['p6'] * E[f]['snow'] for f in ('ifs', 'aifs')])
t8 = E['ifs']['t850'], E['aifs']['t850']
q = lambda x: np.where(np.isfinite(y := pts(x)), np.rint(np.nan_to_num(y) * 10), -9999).astype('i2')
np.savez_compressed(OUT, run=D, pas=np.array(PAS), ids=np.array([x['id'] for x in ST]), t8=q(np.concatenate(t8)), t=q(t), p=q(p), s=q(s), g_t=q(ft)[0], g_p=q(fp)[0], g_s=q(fs)[0])
z = np.load(OUT); log(OUT, os.path.getsize(OUT) // 1024, 'Ko', {k: round(float((z[k][:, 1:] == -9999).mean()), 3) for k in ('t', 'p', 's')})

if D == '20261208':   # relief des modèles (IFS, AIFS : z au sol à 0 h ; GEFS : HGT)
    Z = {}
    for nom, ch in dict(ifs=f'{D}/00z/ifs/0p25/oper/{D}000000-0h-oper-fc', aifs=f'{D}/00z/aifs-ens/0p25/enfo/{D}000000-0h-enfo-cf').items():
        try:
            L = [json.loads(l) for l in EC.get(ch + '.index')[0].decode().splitlines()]; print(nom, sorted({(e['param'], e['levtype']) for e in L if e['levtype'] == 'sfc'}))
            e = next(e for e in L if e['param'] == 'z' and e['levtype'] == 'sfc'); v, u, _ = EC.decode(EC.get(ch + '.grib2', (e['_offset'], e['_offset'] + e['_length'] - 1))[0], la, lo); Z[nom] = pts(v / 9.80665).tolist()
        except Exception as x: print(nom, repr(x)[:300])
    b = f'{B}/gec00.t00z.pgrb2a.0p50.f000'; L = [l.split(':') for l in get(b + '.idx').decode().strip().splitlines()]; k = next(i for i, l in enumerate(L) if ':'.join(l[3:5]) == 'HGT:surface')
    g = eccodes.codes_new_from_message(get(b, (int(L[k][1]), int(L[k + 1][1]) - 1))); v = eccodes.codes_get_values(g).reshape(361, 720)[IY0:IY0 + len(la)][:, JX]; Z['gefs'] = pts(v).tolist()
    json.dump(Z, open('r-relief.json', 'w'))
