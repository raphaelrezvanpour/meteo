"""Cartes des modèles, extracteur ARPEGE 0,1° (Météo-France, Licence Ouverte 2.0, miroir OVH / data.gouv, comme AROME) pour outils/cartes_modeles_multi.py.
Paquets de 12 h (SP1 : surface, SP2 : nuages, CAPE ; IP1 : niveaux de pression), échéances : toutes les 3 h de 0 à 48 h, puis toutes les 6 h
jusqu'à la fin du run (102 h pour 00 et 12 UTC s'ils sont publiés jusque-là, moins pour 06 et 18 UTC). Découpe : 16 W → 22 E, 34 → 60 N."""
import os, time, datetime as dt, numpy as np, requests, eccodes as ec
INFO = {'mod': 'arpege', 'nom': 'ARPEGE 0,1°', 'res': .1, 'source': 'Météo-France (ARPEGE, maille 0,1° sur l’Europe)', 'licence': 'Licence Ouverte 2.0'}
S3 = 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net'; BASE = [S3 + '/pnt', 'https://files.data.gouv.fr/meteofrance-pnt/pnt']; TMP = '/tmp/g_arpege'; os.makedirs(TMP, exist_ok=True)
GROUPES = ['000H012H', '013H024H', '025H036H', '037H048H', '049H060H', '061H072H', '073H084H', '085H096H', '097H102H']
BOITE = (-16., 22., 34., 60.)   # lon min, lon max, lat min, lat max
def log(*a): print('[arpege]', *a, flush=True)
def chemin(run, pkg, g): return f'{run}/arpege/01/{pkg}/arpege__01__{pkg}__{g}__{run}.grib2'
def bornes(g): return int(g[:3]), int(g[4:7])
def existe(p):
    for b in BASE:
        try:
            r = requests.get(f'{b}/{p}', timeout=30, headers={'Range': 'bytes=0-3'})
            if r.status_code == 206 and r.content == b'GRIB': return True
        except requests.RequestException: pass
    return False
def telecharge(p):
    f = f'{TMP}/{os.path.basename(p)}'
    for essai in range(6):
        try:
            t = time.time()
            with requests.get(f'{BASE[essai % 2]}/{p}', stream=True, timeout=180) as r:
                r.raise_for_status()
                with open(f, 'wb') as o:
                    for c in r.iter_content(1 << 20): o.write(c)
            with open(f, 'rb') as o: o.seek(-4, 2); assert o.read() == b'7777'
            log('reçu', os.path.basename(p), round(os.path.getsize(f) / 1e6, 1), 'Mo en', round(time.time() - t, 1), 's'); return f
        except Exception as e: log('nouvel essai', p[-60:], repr(e)[:120]); time.sleep(4 * (essai + 1))
    raise RuntimeError('Téléchargement impossible : ' + p)

def run_dispo():
    """Le run le plus récent dont les échéances jusqu'à +48 h sont publiées (SP1, SP2, IP1)."""
    now = dt.datetime.now(dt.timezone.utc); t = now.replace(hour=now.hour // 6 * 6, minute=0, second=0, microsecond=0)
    for i in range(8):
        r = (t - dt.timedelta(hours=6 * i)).strftime('%Y-%m-%dT%H:00:00Z')
        if all(existe(chemin(r, p, '037H048H')) for p in ('SP1', 'SP2', 'IP1')): return r
        log('run', r, 'incomplet')
    return None
_FIN = {}
def echeances(run):
    """3 h de 0 à 48 h, puis 6 h jusqu'au dernier groupe publié (102 h au plus)."""
    fin = 48
    for g in GROUPES[4:]:
        if existe(chemin(run, 'SP1', g)) and existe(chemin(run, 'IP1', g)): fin = bornes(g)[1]
        else: break
    _FIN[run] = fin; return list(range(0, 49, 3)) + list(range(54, fin + 1, 6))

# champs voulus : shortName (et niveau) -> nom de l'interface
SURF = {('prmsl', 'meanSea'): 'pmer', ('2t', 'heightAboveGround'): 't2', ('10u', 'heightAboveGround'): 'u', ('10v', 'heightAboveGround'): 'v',
        ('max_i10fg', 'heightAboveGround'): 'raf', ('10fg', 'heightAboveGround'): 'raf', ('i10fg', 'heightAboveGround'): 'raf',
        ('tp', 'surface'): 'tp', ('tsnowp', 'surface'): 'sn', ('tgrp', 'surface'): 'gr', ('sf', 'surface'): 'sn',
        ('lcc', 'surface'): 'cl', ('mcc', 'surface'): 'cm', ('hcc', 'surface'): 'ch', ('lcc', 'unknown'): 'cl', ('mcc', 'unknown'): 'cm', ('hcc', 'unknown'): 'ch',
        ('CAPE_INS', 'unknown'): 'cape', ('cape', 'surface'): 'cape', ('CAPE_INS', 'surface'): 'cape',
        ('sde', 'surface'): 'sd', ('sd', 'surface'): 'sdeq'}   # neige au sol, si publiée
CUMULS = ('tp', 'sn', 'gr')
NIV = [1000, 950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400]
_VU = set()

def lire(f, heures):
    """{(nom, endStep): (champ découpé, startStep)} ; niveaux : ('t'|'z'|'r', p, h). Note la grille découpée dans _G."""
    o = {}
    with open(f, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            try:
                k = lambda n: ec.codes_get(g, n); sn, tl = k('shortName'), k('typeOfLevel'); h = int(k('endStep'))
                if (sn, tl) not in _VU: _VU.add((sn, tl)); log('inventaire', os.path.basename(f)[:30], sn, tl, k('level'), 'pas', k('stepRange'))
                if h not in heures: continue
                if tl == 'isobaricInhPa' and sn in ('t', 'z', 'r', 'gh') and int(k('level')) in NIV: cle = ('z' if sn == 'gh' else sn, int(k('level')), h); fac = 9.80665 if sn == 'gh' else 1
                elif tl == 'isobaricInhPa' and sn in ('u', 'v', 'z', 'gh') and int(k('level')) == 300: cle = ('j' + ('z' if sn == 'gh' else sn), h); fac = 9.80665 if sn == 'gh' else 1   # courant-jet
                elif (sn, tl) in SURF: cle = (SURF[sn, tl], h); fac = 1
                else: continue
                ni, nj = k('Ni'), k('Nj'); lo0 = k('longitudeOfFirstGridPointInDegrees'); lo0 -= 360 * (lo0 > 180); la0 = k('latitudeOfFirstGridPointInDegrees')
                dlo, dla, jp = k('iDirectionIncrementInDegrees'), k('jDirectionIncrementInDegrees'), int(k('jScansPositively'))
                ec.codes_set(g, 'missingValue', -9999); v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); v[v == -9999] = np.nan
                lat = la0 + (dla if jp else -dla) * np.arange(nj); lon = lo0 + dlo * np.arange(ni)
                jj = np.nonzero((lat >= BOITE[2] - 1e-6) & (lat <= BOITE[3] + 1e-6))[0]; ii = np.nonzero((lon >= BOITE[0] - 1e-6) & (lon <= BOITE[1] + 1e-6))[0]
                _G.setdefault('g', dict(la0=float(lat[jj[0]]), lo0=float(lon[ii[0]]), dla=float(dla), dlo=float(dlo), nj=len(jj), ni=len(ii), jpos=jp))
                o[cle] = (v[jj[0]:jj[-1] + 1, ii[0]:ii[-1] + 1] * fac, int(k('startStep')))
            finally: ec.codes_release(g)
    return o
_G = {}

def champs(run, echs):
    voulues = set(echs); fin = max(echs); cum = {n: 0. for n in CUMULS}; vu = {}; rafmax = None
    for g in GROUPES:
        a, b = bornes(g)
        if a > fin: break
        heures = set(range(max(a, 0), b + 1))   # toutes les heures du groupe : cumuls par tranches et rafale maximale entre deux échéances
        D = {}
        for pk in ('SP1', 'SP2', 'IP1'):
            try: f = telecharge(chemin(run, pk, g))
            except RuntimeError as e:
                if pk == 'SP1': raise
                log(pk, g, 'indisponible', repr(e)[:80]); continue
            D.update(lire(f, heures)); os.remove(f)
        for h in sorted(heures):
            if h > fin: break
            # rafale maximale depuis l'échéance précédente
            if ('raf', h) in D: r = D[('raf', h)][0]; rafmax = r if rafmax is None else np.fmax(rafmax, r)
            # cumuls depuis le run : directs (startStep 0) ou recomposés à partir de tranches
            for n in CUMULS:
                if (n, h) in D:
                    v, s0 = D[(n, h)]; v = np.nan_to_num(v)
                    cum[n] = v if s0 == 0 else cum[n] + v   # cumul depuis le run, ou tranche (s0, h] ajoutée
                    vu[n] = True
            if h not in voulues: continue
            F = {'_grille': _G['g']}
            for n in ('pmer', 't2', 'u', 'v', 'cl', 'cm', 'ch', 'cape'):
                if (n, h) in D: F[n] = D[(n, h)][0]
            for n in CUMULS:
                if vu.get(n) or (h == 0 and n == 'tp'): F[n] = cum[n] if isinstance(cum[n], np.ndarray) else np.zeros((_G['g']['nj'], _G['g']['ni']), 'f4')
            if ('sd', h) in D: F['sd'] = np.clip(np.nan_to_num(D[('sd', h)][0]), 0, 60)
            elif ('sdeq', h) in D: F['sd'] = np.clip(np.nan_to_num(D[('sdeq', h)][0]) / 300, 0, 60)
            if rafmax is not None and h > 0: F['raf'] = rafmax
            if all(('j' + c, h) in D for c in 'uvz'): F.update({c + '300': D[('j' + c, h)][0] for c in 'uvz'})   # z : m²/s²
            rafmax = None
            P = [p for p in NIV if all((c, p, h) in D for c in 'tz')]
            if len(P) >= 3:
                F['niv'] = dict(p=P, t=np.stack([D[('t', p, h)][0] for p in P]), z=np.stack([D[('z', p, h)][0] for p in P]),
                                r=np.stack([D[('r', p, h)][0] for p in P]) if all(('r', p, h) in D for p in P) else None)
            log(f'+{h} h', sorted(k for k in F if k != '_grille'), 'niveaux', P)
            yield h, F
        del D
