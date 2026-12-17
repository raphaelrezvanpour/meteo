#!/usr/bin/env python3
"""ESSAI (jetable, rien n'est publié) : ensembles du CEPMMT (ECMWF) à côté de GEFS — coût réel et sorties pour une petite liste de villes.

Usage : python outils/essai_ens_ecmwf.py <ifs|aifs|gefs> <sortie> [--run AAAAMMJJHH] [--max 360] [--champs 2t,tp,t850,msl,vent]

- ifs  : IFS ENS (CEPMMT), 50 membres (flux enfo, un fichier par échéance) + contrôle (= IFS « oper », même modèle), 0,25°.
- aifs : AIFS ENS (modèle IA du CEPMMT), 50 membres + contrôle, 0,25°, toutes les 6 h jusqu'à 360 h ; fichiers -cf et -pf séparés.
- gefs : GEFS (NOAA), 30 membres + contrôle, 0,5° (pour comparer sur le même run, mêmes villes).
Données ouvertes du CEPMMT : licence CC BY 4.0 (« Source : ECMWF »). Lecture message par message grâce aux index (JSON pour le CEPMMT,
.idx pour la NOAA) et à des requêtes HTTP partielles (Range) regroupées quand les messages se suivent.
Miroirs CEPMMT : AWS (ecmwf-forecasts), Google (ecmwf-open-data), puis data.ecmwf.int (≈ 4 jours, connexions limitées) ; un 503 (« SlowDown »)
est réessayé avec une attente croissante, puis le miroir suivant est pris.
Sorties (<sortie>/) :
  villes.npz : séries aux villes (interpolation bilinéaire) [membre][échéance] : t2m (°C), t850 (°C), pluie6h (mm), vent (m/s), msl (hPa)
  pluie24.npz : pluie des jours UTC complets [membre][jour][lat][lon] sur la boîte France 0,25° (float16), pour les cartes de probabilité
  panache/<ville>.bin : int16 [3 champs t850, t2m, pluie6h][membres][échéances] en 0,1 (même format que gefs/panache du site)
  mesure.json : volume téléchargé, requêtes, erreurs, durée (téléchargement, décodage), par champ
"""
import json, os, re, sys, time, random, threading, datetime as dt
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
import numpy as np, requests

args = sys.argv[1:]
def opt(nom, d):
    if nom in args: i = args.index(nom); v = args[i + 1]; del args[i:i + 2]; return v
    return d
RUN = opt('--run', ''); HMAX = int(opt('--max', '360')); CHAMPS = opt('--champs', '2t,tp,t850,msl,vent').split(',')
NPROC = int(opt('--proc', '4')); NFIL = int(opt('--fils', '12'))
MOD, SORTIE = args[0], args[1]
PAS = list(range(6, HMAX + 1, 6))
_M = {'aws': 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com', 'google': 'https://storage.googleapis.com/ecmwf-open-data', 'ecmwf': 'https://data.ecmwf.int/forecasts'}
ECM = [_M[x] for x in os.environ.get('MIROIRS', 'aws,google,ecmwf').split(',')]
GEFS = 'https://noaa-gefs-pds.s3.amazonaws.com'
# boîte France (0,25°), nord en haut
LAN, LAS, LOW, LOE = 52.0, 41.0, -5.5, 10.0
BLA = LAN - .25 * np.arange(int(round((LAN - LAS) / .25)) + 1); BLO = LOW + .25 * np.arange(int(round((LOE - LOW) / .25)) + 1)
VILLES = {'paris': (48.8566, 2.3522), 'lyon': (45.7640, 4.8357), 'grenoble': (45.1885, 5.7245), 'st-pierre-de-chartreuse': (45.3418, 5.8160),
          'marseille': (43.2965, 5.3698), 'brest': (48.3904, -4.4861), 'strasbourg': (48.5734, 7.7521), 'bordeaux': (44.8378, -0.5792),
          'lille': (50.6292, 3.0573), 'nice': (43.7102, 7.2620)}
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

# ---------------------------------------------------------------- réseau, avec comptage
TLS = threading.local()
def ses():
    if not hasattr(TLS, 's'):
        TLS.s = requests.Session(); TLS.s.mount('https://', requests.adapters.HTTPAdapter(pool_connections=4, pool_maxsize=4))
    return TLS.s
STAT = dict(octets=0, requetes=0, e503=0, erreurs=0, miroir={})
SL = threading.Lock()
def get(chemin, rng=None, miroirs=None, essais=5):
    """chemin relatif (après la racine du miroir) ; miroirs : racines dans l'ordre de préférence ; un 503 / 429 (limitation) fait passer
    tout de suite au miroir suivant (attente courte), les autres erreurs sont réessayées avec une attente croissante. Renvoie (octets, racine)."""
    mir = list(miroirs or [GEFS]); k = 0; n404 = set()
    while k < essais * len(mir) and len(n404) < len(mir):
        B = mir[k % len(mir)]; k += 1
        if B in n404: continue
        try:
            r = ses().get(f'{B}/{chemin}', headers={'Range': f'bytes={rng[0]}-{rng[1]}'} if rng else {}, timeout=120)
            if r.status_code in (200, 206):
                with SL:
                    STAT['octets'] += len(r.content); STAT['requetes'] += 1; m = STAT['miroir'].setdefault(B.split('/')[2], [0, 0]); m[0] += 1; m[1] += len(r.content)
                return r.content, B
            with SL:
                if r.status_code in (503, 429): STAT['e503'] += 1
                else: STAT['erreurs'] += 1
            if r.status_code in (403, 404): n404.add(B); continue
            time.sleep((.3 if r.status_code in (503, 429) else 1.5) * (1 + k // len(mir)) * (.5 + random.random()))
        except requests.RequestException:
            with SL: STAT['erreurs'] += 1
            time.sleep(1.5 * (1 + k // len(mir)) * (.5 + random.random()))
    return None, None

def existe(chemin, miroirs):
    for B in miroirs:
        try:
            r = ses().head(f'{B}/{chemin}', timeout=30)
            if r.status_code == 200: return B
        except requests.RequestException: pass
    return None

# ---------------------------------------------------------------- décodage : message GRIB -> boîte France 0,25° (et clé stepRange)
def decode(b):
    import eccodes as ec
    g = ec.codes_new_from_message(b)
    try:
        ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj'); la0 = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'); lo0 = ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
        dla, dlo = ec.codes_get(g, 'jDirectionIncrementInDegrees'), ec.codes_get(g, 'iDirectionIncrementInDegrees'); jpos = ec.codes_get(g, 'jScansPositively')
        try: sr = ec.codes_get(g, 'stepRange')
        except Exception: sr = ''
        v = ec.codes_get_values(g).reshape(nj, ni)
    finally: ec.codes_release(g)
    # interpolation bilinéaire sur la boîte 0,25° (exacte pour une grille 0,25° alignée, lissée pour GEFS 0,5°)
    fj = ((BLA - la0) if jpos else (la0 - BLA)) / dla; fi = ((BLO - lo0) % 360) / dlo
    j0 = np.clip(np.floor(fj).astype(int), 0, nj - 2); i0 = np.floor(fi).astype(int) % ni; i1 = (i0 + 1) % ni
    a = (fj - j0)[:, None]; c = (fi - np.floor(fi))[None, :]
    z = (v[np.ix_(j0, i0)] * (1 - a) * (1 - c) + v[np.ix_(j0, i1)] * (1 - a) * c + v[np.ix_(j0 + 1, i0)] * a * (1 - c) + v[np.ix_(j0 + 1, i1)] * a * c)
    return z.astype('f4'), sr

def plages(L, trou=0, maxi=64e6):
    """L : [(offset, longueur, clé)] -> requêtes regroupées [(début, fin incluse, [(offset, longueur, clé)])] ; trou : octets inutiles tolérés entre deux messages."""
    L = sorted(L); out = []
    for o, l, k in L:
        if out and o - (out[-1][1] + 1) <= trou and o + l - out[-1][0] <= maxi: out[-1][1] = max(out[-1][1], o + l - 1); out[-1][2].append((o, l, k))
        else: out.append([o, o + l - 1, [(o, l, k)]])
    return out

# ---------------------------------------------------------------- choix des messages, par modèle
# champ du site -> paramètres du CEPMMT (le premier trouvé)
ECP = {'2t': [('2t', 'sfc', 0)], 'tp': [('tp', 'sfc', 0)], 't850': [('t', 'pl', 850)], 'msl': [('msl', 'sfc', 0)],
       'vent': [('10fg', 'sfc', 0)] if MOD == 'ifs' else [('10u', 'sfc', 0), ('10v', 'sfc', 0)]}

def run_ecmwf():
    if RUN: return dt.datetime.strptime(RUN, '%Y%m%d%H')
    t = dt.datetime.utcnow().replace(minute=0, second=0, microsecond=0); t -= dt.timedelta(hours=t.hour % 12)
    for k in range(6):
        r = t - dt.timedelta(hours=12 * k)
        if existe(chemins_ecmwf(r, HMAX)[-1] + '.index', ECM[:2]): return r
    return None

def chemins_ecmwf(r, s):
    d = f'{r:%Y%m%d}/{r:%H}z'
    if MOD == 'ifs': return [f'{d}/ifs/0p25/oper/{r:%Y%m%d%H}0000-{s}h-oper-fc', f'{d}/ifs/0p25/enfo/{r:%Y%m%d%H}0000-{s}h-enfo-ef']   # contrôle = IFS « oper » (même modèle depuis 2023), puis les 50 membres
    return [f'{d}/aifs-ens/0p25/enfo/{r:%Y%m%d%H}0000-{s}h-enfo-cf', f'{d}/aifs-ens/0p25/enfo/{r:%Y%m%d%H}0000-{s}h-enfo-pf']

def tache_ecmwf(a):
    """Une échéance : index, messages voulus, requêtes regroupées, décodage. Renvoie (s, {(champ, membre, n° composante): boîte}, stats)."""
    r, s = a; out = {}; sr = {}; vol = {}; t0 = time.time(); td = 0
    for ch in chemins_ecmwf(r, s):
        b, B = get(ch + '.index', miroirs=ECM)
        if b is None: continue
        mir = [B] + [x for x in ECM if x != B]
        L = []
        for l in b.decode().splitlines():
            try: e = json.loads(l)
            except Exception: continue
            for c in CHAMPS:
                for n, (p, lt, lv) in enumerate(ECP[c]):
                    if e.get('param') == p and e.get('levtype') == lt and (lt != 'pl' or int(e.get('levelist', 0)) == lv) and e.get('type') in ('cf', 'pf', 'fc'):
                        m = 0 if e['type'] in ('cf', 'fc') else int(e['number'])
                        L.append((e['_offset'], e['_length'], (c, m, n)))
        if s == 12:
            Ls = sorted(L); log(f'  ordre des messages ({ch.split("/")[-1]}) :', [(k[0], k[1], o) for o, l, k in Ls[:8]], '…', len(Ls), 'messages ;',
                               'requêtes regroupées :', len(plages(L, trou=int(os.environ.get('TROU', '0')))), '; avec trou de 2 Mo :', len(plages(L, trou=2_000_000)),
                               'pour', round(sum(b - a + 1 for a, b, _ in plages(L, trou=2_000_000)) / 1e6), 'Mo au lieu de', round(sum(l for _, l, _ in L) / 1e6))
        with ThreadPoolExecutor(NFIL) as ex:
            def un(pl):
                a0, a1, ms = pl; q, _ = get(ch + '.grib2', (a0, a1), miroirs=mir)
                return pl, q
            for (a0, a1, ms), q in ex.map(un, plages(L, trou=int(os.environ.get('TROU', '0')))):
                if q is None: continue
                for o, l, k in ms:
                    t1 = time.time(); z, srr = decode(q[o - a0:o - a0 + l]); td += time.time() - t1
                    out[k] = z; sr[k[0]] = srr; vol[k[0]] = vol.get(k[0], 0) + l
    return s, out, dict(sr=sr, vol=vol, n=len(out), t=time.time() - t0, td=td, **{k: STAT[k] for k in ('octets', 'requetes', 'e503', 'erreurs')}, miroir=STAT['miroir'])

GMB = ['gec00'] + [f'gep{k:02d}' for k in range(1, 31)]
GCL = {'2t': [('TMP:2 m above ground', 'a')], 'tp': [('APCP:surface', 'a')], 't850': [('TMP:850 mb', 'a')], 'msl': [('PRMSL:mean sea level', 'a')],
       'vent': [('GUST:surface', 'b')]}
def tache_gefs(a):
    r, s = a; out = {}; sr = {}; vol = {}; t0 = time.time(); td = 0
    for m, k in enumerate(GMB):
        for f in ('a', 'b'):
            vc = [(c, cl) for c in CHAMPS for cl, ff in GCL[c] if ff == f]
            if not vc or (f == 'b' and s > 240): continue
            ch = f'gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2{f}p5/{k}.t{r:%H}z.pgrb2{f}.0p50.f{s:03d}'
            b, _ = get(ch + '.idx')
            if b is None: continue
            Lx = [l.split(':') for l in b.decode().strip().splitlines()]
            for i, l in enumerate(Lx):
                cle = ':'.join(l[3:5])
                for c, cl in vc:
                    if cle == cl:
                        o = int(l[1]); fin = int(Lx[i + 1][1]) - 1 if i + 1 < len(Lx) else o + 20_000_000
                        q, _ = get(ch, (o, fin))
                        if q is None: continue
                        t1 = time.time(); z, _sr = decode(q); td += time.time() - t1
                        out[(c, m, 0)] = z; vol[c] = vol.get(c, 0) + len(q)
                        if c == 'tp': sr['tp_' + str(m)] = l[5]
    return s, out, dict(sr=sr, vol=vol, n=len(out), t=time.time() - t0, td=td, **{k: STAT[k] for k in ('octets', 'requetes', 'e503', 'erreurs')}, miroir=STAT['miroir'])

def run_gefs():
    if RUN: return dt.datetime.strptime(RUN, '%Y%m%d%H')
    t = dt.datetime.utcnow().replace(minute=0, second=0, microsecond=0); t -= dt.timedelta(hours=t.hour % 6)
    for k in range(10):
        r = t - dt.timedelta(hours=6 * k)
        if existe(f'gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2ap5/gep30.t{r:%H}z.pgrb2a.0p50.f{HMAX:03d}.idx', [GEFS]): return r
    return None

def fen(steps_per_proc):
    """Exécuté dans un processus fils : une liste d'échéances, chacune avec ses fils de téléchargement."""
    out = []
    for a in steps_per_proc:
        av = {k: STAT[k] for k in ('octets', 'requetes', 'e503', 'erreurs')}; mav = {k: list(v) for k, v in STAT['miroir'].items()}
        s, o, st = (tache_gefs if MOD == 'gefs' else tache_ecmwf)(a)
        st.update({k: STAT[k] - av[k] for k in av}); st['miroir'] = {k: [v[0] - mav.get(k, [0, 0])[0], v[1] - mav.get(k, [0, 0])[1]] for k, v in STAT['miroir'].items()}
        out.append((s, o, st))
    return out

def main():
    os.makedirs(os.path.join(SORTIE, 'panache'), exist_ok=True)
    r = run_gefs() if MOD == 'gefs' else run_ecmwf()
    if r is None: log('aucun run complet'); sys.exit(1)
    NM = 31 if MOD == 'gefs' else 51
    log(f'{MOD} : run {r:%Y-%m-%d %H} UTC, {NM} membres, {len(PAS)} échéances (6 à {HMAX} h), champs {CHAMPS}, {NPROC} processus × {NFIL} fils')
    taches = [(r, s) for s in PAS]
    R = {}; ST = []
    from concurrent.futures import as_completed
    with ProcessPoolExecutor(NPROC) as ex:
        F = [ex.submit(fen, [t]) for t in taches]
        for n, f in enumerate(as_completed(F), 1):
            for s, o, st in f.result(): R[s] = o; ST.append((s, st))
            if n % 6 == 0 or n == len(F):
                log(f'  {n}/{len(F)} échéances ; {sum(x["octets"] for _, x in ST) / 1e6:.0f} Mo, {sum(x["requetes"] for _, x in ST)} requêtes, {sum(x["e503"] for _, x in ST)} réponses 503')
    tdl = time.time() - T0
    vol = {}
    for s, st in ST:
        for c, v in st['vol'].items(): vol[c] = vol.get(c, 0) + v
    td = sum(st['td'] for _, st in ST)
    # séries aux villes et pluie
    NC = {c: len(ECP[c]) if MOD != 'gefs' else 1 for c in CHAMPS}
    BOX = {}
    for c in CHAMPS:
        A = np.full((NM, len(PAS), len(BLA), len(BLO)), np.nan, 'f4')
        for k, s in enumerate(PAS):
            for m in range(NM):
                if c == 'vent' and MOD == 'aifs':
                    u, v = R.get(s, {}).get(('vent', m, 0)), R.get(s, {}).get(('vent', m, 1))
                    if u is not None and v is not None: A[m, k] = np.hypot(u, v)
                else:
                    z = R.get(s, {}).get((c, m, 0))
                    if z is not None: A[m, k] = z
        BOX[c] = A
    manq = {c: int(np.isnan(BOX[c][:, :, 0, 0]).sum()) for c in CHAMPS}
    log('manquants (membre × échéance) :', manq)
    # pluie des 6 h
    srs = sorted({str(st['sr'].get('tp', '')) for _, st in ST if 'tp' in st['sr']})[:6]
    log('stepRange de tp (exemples) :', srs)
    P6 = None
    if 'tp' in BOX:
        T = BOX['tp']
        if MOD == 'gefs':
            # APCP GEFS : cumuls de 6 h (texte « a-b hour acc ») ; un cumul « 0-b » serait différencié
            ex = [st['sr'] for _, st in ST][:3]; log('GEFS APCP (exemples) :', ex)
            P6 = np.clip(T, 0, None)
            if any(re.match(r'tp_', k) and re.match(r'0-(\d+) hour', v) and v != '0-6 hour acc fcst' for _, st in ST for k, v in st['sr'].items()):
                log('GEFS : cumuls depuis le départ détectés -> différences')
                P6 = np.clip(np.diff(np.concatenate([np.zeros_like(T[:, :1]), T], 1), axis=1), 0, None)
        else:
            cumul = all(re.match(r'^0-\d+$', str(st['sr'].get('tp', '0-6'))) for _, st in ST)
            log('tp cumulé depuis le départ :', cumul)
            mx = float(np.nanmax(T)); T = T * (1. if mx > 2 else 1000.)   # tp en m (IFS) ; AIFS ENS : en kg/m² = mm (un cumul de plus de 2 m serait absurde)
            log(f'tp : maximum brut {mx:.3g} -> unité', 'mm' if mx > 2 else 'm')
            P6 = np.clip(np.diff(np.concatenate([np.zeros_like(T[:, :1]), T], 1), axis=1), 0, None) if cumul else np.clip(T, 0, None)
    # villes
    def bil(A, la, lo):
        fj = (LAN - la) / .25; fi = (lo - LOW) / .25; j0, i0 = int(fj), int(fi); a, c = fj - j0, fi - i0
        return A[..., j0, i0] * (1 - a) * (1 - c) + A[..., j0, i0 + 1] * (1 - a) * c + A[..., j0 + 1, i0] * a * (1 - c) + A[..., j0 + 1, i0 + 1] * a * c
    V = {}
    for nom, (la, lo) in VILLES.items():
        d = {}
        if '2t' in BOX: d['t2m'] = bil(BOX['2t'], la, lo) - 273.15
        if 't850' in BOX: d['t850'] = bil(BOX['t850'], la, lo) - 273.15
        if P6 is not None: d['pluie6h'] = bil(P6, la, lo)
        if 'vent' in BOX: d['vent'] = bil(BOX['vent'], la, lo)
        if 'msl' in BOX: d['msl'] = bil(BOX['msl'], la, lo) / 100
        for k, v in d.items(): V[f'{nom}|{k}'] = v.astype('f4')
        if all(k in d for k in ('t850', 't2m', 'pluie6h')):
            a = np.stack([np.round(d['t850'] * 10), np.round(d['t2m'] * 10), np.round(d['pluie6h'] * 10)])
            np.where(np.isnan(a), -32768, a).astype('<i2').tofile(os.path.join(SORTIE, 'panache', f'{nom}.bin'))
    np.savez_compressed(os.path.join(SORTIE, 'villes.npz'), run=f'{r:%Y%m%d%H}', pas=np.array(PAS), **{k.replace('|', '__'): v for k, v in V.items()})
    # pluie des jours UTC complets
    if P6 is not None:
        jours = []; J = []
        for k0 in range(len(PAS)):
            fin = r + dt.timedelta(hours=PAS[k0])
            if fin.hour == 0 and k0 >= 3:
                ks = [k0 - 3, k0 - 2, k0 - 1, k0]; jours.append((fin - dt.timedelta(days=1)).strftime('%Y-%m-%d')); J.append(P6[:, ks].sum(1))
        np.savez_compressed(os.path.join(SORTIE, 'pluie24.npz'), jours=np.array(jours), p=np.stack(J, 1).astype('f2'), lat=BLA, lon=BLO, run=f'{r:%Y%m%d%H}')
    # mesure (compteurs exacts : différence avant / après chaque échéance, dans son processus)
    tot = {k: sum(st[k] for _, st in ST) for k in ('octets', 'requetes', 'e503', 'erreurs')}; mir = {}
    for _, st in ST:
        for k, v in st['miroir'].items(): mir.setdefault(k, [0, 0]); mir[k][0] += v[0]; mir[k][1] += v[1]
    M = dict(modele=MOD, run=f'{r:%Y-%m-%dT%H}', membres=NM, echeances=len(PAS), hmax=HMAX, champs=CHAMPS,
             volume_messages_Mo={c: round(v / 1e6, 1) for c, v in vol.items()}, volume_total_Mo=round(sum(vol.values()) / 1e6, 1),
             duree_telechargement_s=round(tdl), decodage_cpu_s=round(td), processus=NPROC, fils=NFIL, manquants=manq,
             octets_recus_Mo=round(tot['octets'] / 1e6, 1), requetes=tot['requetes'], reponses_503=tot['e503'], autres_erreurs=tot['erreurs'],
             miroirs={k: dict(requetes=v[0], Mo=round(v[1] / 1e6, 1)) for k, v in mir.items()},
             duree_par_echeance_s=round(float(np.mean([st['t'] for _, st in ST])), 1))
    json.dump(M, open(os.path.join(SORTIE, 'mesure.json'), 'w'), ensure_ascii=False, indent=1)
    log('MESURE', json.dumps({k: M[k] for k in ('modele', 'run', 'volume_messages_Mo', 'octets_recus_Mo', 'requetes', 'reponses_503', 'autres_erreurs', 'miroirs', 'duree_telechargement_s', 'decodage_cpu_s', 'manquants')}, ensure_ascii=False))
    log('fin, sortie', sum(os.path.getsize(os.path.join(d, f)) for d, _, F in os.walk(SORTIE) for f in F) / 1e6, 'Mo')

if __name__ == '__main__':
    main()
