"""Cartes des modèles : extrait d'un run AROME 0,025° (Météo-France, Licence Ouverte 2.0, miroir data.gouv / OVH) les champs des cartes,
toutes les heures de +0 à +48 h (fichiers npz compacts, un par échéance, écrits au fil des groupes de 6 h), pour outils/cartes_modeles_rendu.py.
Paquets (inventaire du 13/12/2026) : SP1 (pression mer, cumuls pluie totale / neige / grésil, T 2 m, vent et rafales à 10 m),
SP2 (nébulosité basse / moyenne / haute, CAPE), IP1 (géopotentiel, température, humidité sur les niveaux de pression).
Calculés ici : altitude de l'isotherme 0 °C et limite pluie-neige (altitude où la température humide passe 1 °C), d'après les niveaux de IP1.
Variable : DEJA=<run déjà publié> (arrêt immédiat si c'est le même)."""
import os, re, sys, json, time, datetime as dt, numpy as np, requests, eccodes as ec
S3 = 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net'
BASE = [S3 + '/pnt', 'https://files.data.gouv.fr/meteofrance-pnt/pnt']
OUT, TMP = 'cartes_modeles', '/tmp/g'; os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
GROUPES = ['00H06H', '07H12H', '13H18H', '19H24H', '25H30H', '31H36H', '37H42H', '43H48H', '49H51H']
ECH = list(range(0, 49)); MESURES = {'telechargements': [], 'debut': time.time()}
def log(*a): print(*a, flush=True)
def chemin(run, pkg, g, mod='arome', res='0025'): return f'{run}/{mod}/{res}/{pkg}/{mod}__{res}__{pkg}__{g}__{run}.grib2'
def liste(prefix):
    """Liste S3 (ListObjectsV2) du miroir OVH ; renvoie {nom: taille} ou None si la liste est refusée."""
    out, tok = {}, None
    try:
        while True:
            p = {'list-type': '2', 'prefix': 'pnt/' + prefix};
            if tok: p['continuation-token'] = tok
            r = requests.get(S3 + '/', params=p, timeout=30)
            if r.status_code != 200: log('liste S3 refusée', r.status_code, r.text[:200]); return None
            for k, s in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>', r.text, re.S): out[k[4:]] = int(s)
            m = re.search(r'<NextContinuationToken>([^<]+)<', r.text)
            if not m: return out
            tok = m.group(1)
    except requests.RequestException as e: log('liste S3 impossible', e); return None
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
            with requests.get(f'{BASE[essai % 2]}/{p}', stream=True, timeout=120) as r:
                r.raise_for_status()
                with open(f, 'wb') as o:
                    for c in r.iter_content(1 << 20): o.write(c)
            with open(f, 'rb') as o: o.seek(-4, 2); assert o.read() == b'7777'
            MESURES['telechargements'].append({'fichier': os.path.basename(p), 'octets': os.path.getsize(f), 's': round(time.time() - t, 1)})
            log('  reçu', os.path.basename(p), round(os.path.getsize(f) / 1e6, 1), 'Mo en', round(time.time() - t, 1), 's'); return f
        except Exception as e: log('  nouvel essai', p[-70:], repr(e)[:120]); time.sleep(4 * (essai + 1))
    raise RuntimeError('Téléchargement impossible : ' + p)
def grille(g):
    k = lambda n: ec.codes_get(g, n); lo = k('longitudeOfFirstGridPointInDegrees'); lo -= 360 * (lo > 180)
    return dict(ni=k('Ni'), nj=k('Nj'), la0=k('latitudeOfFirstGridPointInDegrees'), lo0=lo, dla=k('jDirectionIncrementInDegrees'), dlo=k('iDirectionIncrementInDegrees'), jpos=int(k('jScansPositively')))
G0 = {}
def lire(f, voulus, heures):
    """voulus : {(shortName, typeOfLevel, level): nom}. Renvoie {(nom, heure): champ} pour les heures voulues."""
    o = {}
    with open(f, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = lambda n: ec.codes_get(g, n)
            n = voulus.get((k('shortName'), k('typeOfLevel'), k('level'))); h = int(k('endStep'))
            if n and h in heures:
                G = grille(g); G0.setdefault('g', G); ec.codes_set(g, 'missingValue', -9999); v = ec.codes_get_values(g).reshape(G['nj'], G['ni']).astype('f4'); v[v == -9999] = np.nan
                o[n, h] = v
            ec.codes_release(g)
    return o

# 1. le run : le plus récent (00, 06, 12 ou 18 UTC, ceux qui vont à +51 h) dont le dernier groupe d'échéances est publié
now = dt.datetime.now(dt.timezone.utc); t = now.replace(hour=now.hour // 6 * 6, minute=0, second=0, microsecond=0); run = None
for i in range(8):
    r = (t - dt.timedelta(hours=6 * i)).strftime('%Y-%m-%dT%H:00:00Z')
    if all(existe(chemin(r, p, '43H48H')) for p in ('SP1', 'SP2', 'IP1')): run = r; break
    log('run', r, 'incomplet')
if not run: sys.exit('aucun run complet')
log('RUN', run)
if os.environ.get('DEJA') == run: open(f'{OUT}/rien', 'w').write(run); log('run déjà publié, rien à faire'); sys.exit(0)

# 2. les champs
SP1 = {('prmsl', 'meanSea', 0): 'pmer', ('tp', 'surface', 0): 'tp', ('tsnowp', 'surface', 0): 'sn', ('tgrp', 'surface', 0): 'gr', ('2t', 'heightAboveGround', 2): 't2',
       ('10u', 'heightAboveGround', 10): 'u', ('10v', 'heightAboveGround', 10): 'v', ('max_i10fg', 'heightAboveGround', 10): 'raf'}
SP2 = {('lcc', 'surface', 0): 'cl', ('mcc', 'surface', 0): 'cm', ('hcc', 'surface', 0): 'ch', ('CAPE_INS', 'unknown', 0): 'cape'}
NIV = [1000, 950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400]   # de bas en haut : assez pour un 0 °C jusqu'à ~7 000 m
IP1 = {**{('t', 'isobaricInhPa', n): f't{n}' for n in NIV}, **{('r', 'isobaricInhPa', n): f'r{n}' for n in NIV}, **{('z', 'isobaricInhPa', n): f'z{n}' for n in NIV}}
CUM = ('tp', 'sn', 'gr')
def croise(T, Z, seuil):
    """Altitude (m) où T passe le seuil, en cherchant depuis le haut le premier niveau à T >= seuil (le 0 °C « libre » au-dessus d'une éventuelle inversion).
    0 si l'air est sous le seuil à tous les niveaux (jusqu'au niveau de la mer)."""
    ok = T >= seuil; k = T.shape[0] - 1 - np.argmax(ok[::-1], 0); a = ok.any(0); k1 = np.minimum(k + 1, T.shape[0] - 1)
    tk, tk1 = np.take_along_axis(T, k[None], 0)[0], np.take_along_axis(T, k1[None], 0)[0]; zk, zk1 = np.take_along_axis(Z, k[None], 0)[0], np.take_along_axis(Z, k1[None], 0)[0]
    f = np.clip((tk - seuil) / np.where(np.abs(tk - tk1) < 1e-6, 1e-6, tk - tk1), 0, 1); z = zk + f * (zk1 - zk)
    return np.where(a, np.where(k1 == k, zk, z), 0)
def humide(T, RH):   # température humide (Stull 2011), °C, RH en %
    RH = np.clip(RH, 1, 100)
    return T * np.arctan(.151977 * np.sqrt(RH + 8.313659)) + np.arctan(T + RH) - np.arctan(RH - 1.676331) + .00391838 * RH ** 1.5 * np.arctan(.023101 * RH) - 4.686035

tx = time.time(); s2 = lambda x: x[::2, ::2]   # 0,05° pour les champs lisses
i2 = lambda x, k=1, o=0: np.round(np.nan_to_num((x - o) * k, nan=0)).astype('i2')
avant = {}   # cumuls de l'heure précédente (pour la pluie de l'heure)
def ecrit(h, F):
    d = {}
    if 'pmer' in F: d['pmer'] = i2(s2(F['pmer']), 1, 100000)                 # Pa - 100000, 0,05° (0 = hors domaine)
    for n in ('z500', 'iso0', 'lpn'):
        if n in F: d[n] = i2(F[n])                                            # m, 0,05°
    if 't850' in F: d['t850'] = i2(F['t850'], 100)                            # centièmes de °C, 0,05°
    if 't2' in F: d['t2'] = i2(F['t2'] - 273.15, 100)                         # centièmes de °C, 0,025°
    if 'raf' in F: d['raf'] = s2(F['raf']).astype('f2')                       # m/s, rafale max de l'heure, 0,05°
    if 'u' in F: d['u'], d['v'] = s2(F['u']).astype('f2'), s2(F['v']).astype('f2')
    for n in ('cl', 'cm', 'ch'):
        if n in F: d[n] = np.round(np.nan_to_num(F[n])).astype('u1')          # %, 0,05°
    if 'cape' in F: d['cape'] = F['cape'].astype('f2')                        # J/kg, 0,05°
    for n in CUM:   # cumuls depuis le début du run (mm), 0,025°, et ceux de l'heure
        if n in F:
            d['c' + n] = F[n].astype('f2')
            pr = avant.get(n, 0 if h == 1 else None)   # à +1 h, le cumul est la pluie de la première heure
            if pr is not None: d['h' + n] = np.clip(F[n] - pr, 0, None).astype('f2')
            avant[n] = F[n]
    np.savez_compressed(f'{OUT}/h{h:02d}.npz', **d)
for g in GROUPES:
    a, b = int(g[:2]), int(g[3:5]); hs = {h for h in ECH if a <= h <= b}
    if not hs: continue
    F = {}
    for pk, V, sub in (('SP1', SP1, False), ('SP2', SP2, True), ('IP1', IP1, False)):
        f = telecharge(chemin(run, pk, g)); o = lire(f, V, hs); os.remove(f)
        if pk == 'IP1':
            for h in sorted(hs):
                if any((f'{c}{n}', h) not in o for c in 'trz' for n in NIV): log('niveaux incomplets', h); continue
                T = np.stack([s2(o.pop((f't{n}', h))) - 273.15 for n in NIV]); Z = np.stack([s2(o.pop((f'z{n}', h))) / 9.80665 for n in NIV]); RH = np.stack([s2(o.pop((f'r{n}', h))) for n in NIV])
                F.setdefault(h, {}).update(z500=Z[NIV.index(500)], t850=T[NIV.index(850)], iso0=croise(T, Z, 0.), lpn=croise(humide(T, RH), Z, 1.))
        else:
            for (n, h), v in o.items(): F.setdefault(h, {})[n] = s2(v) if sub else v
        del o
    for h in sorted(F): ecrit(h, F[h])
    log('groupe', g, round(time.time() - tx), 's', sorted(F)); del F
log('extraction', round(time.time() - tx), 's')
MESURES['total_s'] = round(time.time() - MESURES.pop('debut')); MESURES['run'] = run; MESURES['grilles'] = {'0025': G0.get('g')}
json.dump(MESURES, open(f'{OUT}/mesures.json', 'w'), indent=0); log('FINI', MESURES['total_s'], 's')
