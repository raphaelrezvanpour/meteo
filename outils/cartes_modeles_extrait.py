"""Essai « cartes modèles » (agent, jetable) : repère dans les paquets AROME 0,025° la pression au niveau de la mer, le géopotentiel 500 hPa,
la température 850 hPa, les précipitations et le vent à 10 m, puis extrait un run réel toutes les 3 h de +0 à +48 h (fichiers npz compacts).
Données : Météo-France, AROME (Licence Ouverte 2.0), via le miroir data.gouv / OVH. Ne publie rien sur le site."""
import os, re, sys, json, time, datetime as dt, numpy as np, requests, eccodes as ec
S3 = 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net'
BASE = [S3 + '/pnt', 'https://files.data.gouv.fr/meteofrance-pnt/pnt']
OUT, TMP = 'cartes_modeles', '/tmp/g'; os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
GROUPES = ['00H06H', '07H12H', '13H18H', '19H24H', '25H30H', '31H36H', '37H42H', '43H48H', '49H51H']
ECH = list(range(0, 49, 3)); MESURES = {'telechargements': [], 'debut': time.time()}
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
def inventaire(f):
    vus = {}
    with open(f, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = lambda n: ec.codes_get(g, n)
            try: cle = f"{k('shortName')}|{k('parameterCategory')}.{k('parameterNumber')}|{k('typeOfLevel')}|{k('level')}"
            except Exception: cle = '?'
            vus.setdefault(cle, []).append(str(k('stepRange'))); ec.codes_release(g)
    return vus
def grille(g):
    k = lambda n: ec.codes_get(g, n); lo = k('longitudeOfFirstGridPointInDegrees'); lo -= 360 * (lo > 180)
    return dict(ni=k('Ni'), nj=k('Nj'), la0=k('latitudeOfFirstGridPointInDegrees'), lo0=lo, dla=k('jDirectionIncrementInDegrees'), dlo=k('iDirectionIncrementInDegrees'), jpos=int(k('jScansPositively')))
def lire(f, voulus):
    """voulus : {(shortName, typeOfLevel, level): nom}. Renvoie {(nom, heure): champ}."""
    o, G = {}, None
    with open(f, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = lambda n: ec.codes_get(g, n)
            n = voulus.get((k('shortName'), k('typeOfLevel'), k('level')))
            if n:
                G = grille(g); ec.codes_set(g, 'missingValue', -9999); v = ec.codes_get_values(g).reshape(G['nj'], G['ni']).astype('f4'); v[v == -9999] = np.nan
                o[n, int(k('endStep'))] = v
            ec.codes_release(g)
    return o, G

# 1. le run : le plus récent (00, 06, 12 ou 18 UTC, ceux qui vont à +51 h) dont le dernier groupe d'échéances est publié
now = dt.datetime.now(dt.timezone.utc); t = now.replace(hour=now.hour // 6 * 6, minute=0, second=0, microsecond=0); run = None
for i in range(8):
    r = (t - dt.timedelta(hours=6 * i)).strftime('%Y-%m-%dT%H:00:00Z')
    if existe(chemin(r, 'SP1', '43H48H')) and existe(chemin(r, 'IP1', '43H48H')): run = r; break
    log('run', r, 'incomplet')
if not run: sys.exit('aucun run complet')
log('RUN', run)
PROD = os.environ.get('CARTES_PROD') == '1'   # mise en ligne : pas d'inventaire, paquets connus (SP1 + IP1), arrêt si ce run est déjà publié
if PROD and os.environ.get('DEJA') == run: open(f'{OUT}/rien', 'w').write(run); log('run déjà publié, rien à faire'); sys.exit(0)
# 2. ce qui est publié pour ce run (noms + tailles)
L = None if PROD else liste(f'{run}/arome/0025/'); L1 = None if PROD else liste(f'{run}/arome/001/')
json.dump({'0025': L, '001_total_octets': sum(L1.values()) if L1 else None, '001_nb': len(L1) if L1 else None}, open(f'{OUT}/publie.json', 'w'), indent=0)
pk = [] if PROD else sorted({k.split('/')[3] for k in L}) if L else ['SP1', 'SP2', 'SP3', 'HP1', 'HP2', 'HP3', 'IP1', 'IP2', 'IP3', 'IP4', 'IP5']
if L: log('paquets 0,025 :', pk, '; total', round(sum(L.values()) / 1e9, 2), 'Go en', len(L), 'fichiers'); [log('  ', k.split('/')[-1], round(v / 1e6, 1), 'Mo') for k, v in sorted(L.items())]
# 3. inventaire du premier groupe de chaque paquet
INV = {}
for p in pk:
    try: f = telecharge(chemin(run, p, '00H06H')); INV[p] = inventaire(f); os.remove(f)
    except Exception as e: log('inventaire', p, 'impossible', e); continue
    log('==', p, len(INV[p]), 'champs'); [log('   ', c, v[0], '…', v[-1], f'({len(v)})') for c, v in INV[p].items()]
json.dump(INV, open(f'{OUT}/inventaire.json', 'w'), indent=0)
def ou(pred):   # paquets légers d'abord (SP ≈ 55 Mo / 6 h ; IP1 ≈ 420 Mo ; HP1 ≈ 690 Mo)
    for p, d in sorted(INV.items(), key=lambda kv: (kv[0][0] != 'S', kv[0][0] == 'H', kv[0])):
        for c in d:
            s, pc, tl, lv = c.split('|')
            if pred(s, pc, tl, lv): return p, (s, tl, int(lv))
    return None, None
CH = {'pmer': ou(lambda s, pc, tl, lv: tl == 'meanSea' and pc == '3.1') if ou(lambda s, pc, tl, lv: tl == 'meanSea' and pc == '3.1')[0] else ou(lambda s, pc, tl, lv: tl == 'meanSea'),
      'z500': ou(lambda s, pc, tl, lv: tl == 'isobaricInhPa' and lv == '500' and s in ('z', 'gh')),
      't850': ou(lambda s, pc, tl, lv: tl == 'isobaricInhPa' and lv == '850' and s == 't'),
      'u10': ou(lambda s, pc, tl, lv: s == '10u'), 'v10': ou(lambda s, pc, tl, lv: s == '10v'),
      'tp': ou(lambda s, pc, tl, lv: s == 'tp' and tl == 'surface'), 'rain': ou(lambda s, pc, tl, lv: s == 'tirf'),
      'snow': ou(lambda s, pc, tl, lv: s == 'tsnowp'), 'grau': ou(lambda s, pc, tl, lv: s == 'tgrp')}
if PROD:   # paquets reconnus par l'inventaire du 13/12/2026 (run 06 UTC)
    CH = {'pmer': ('SP1', ('prmsl', 'meanSea', 0)), 'z500': ('IP1', ('z', 'isobaricInhPa', 500)), 't850': ('IP1', ('t', 'isobaricInhPa', 850)), 'tp': ('SP1', ('tp', 'surface', 0)),
          'u10': (None, None), 'v10': (None, None)}
log('CHAMPS TROUVÉS', {k: v for k, v in CH.items()})
json.dump({k: v for k, v in CH.items()}, open(f'{OUT}/champs.json', 'w'))
ARP = {}
if not PROD and (not CH['z500'][0] or not CH['t850'][0]):   # repli : ARPEGE 0,1° (paquet IP1) pour l'altitude si AROME ne la donne pas
    log('altitude absente d AROME 0,025 : repli ARPEGE 0,1')
    for g in ['000H012H', '013H024H', '025H036H', '037H048H']:
        try: f = telecharge(chemin(run, 'IP1', g, 'arpege', '01'))
        except Exception as e: log('ARPEGE', g, e); continue
        if g == '000H012H': INV['ARPEGE_IP1'] = inventaire(f); json.dump(INV, open(f'{OUT}/inventaire.json', 'w'), indent=0)
        o, G = lire(f, {('z', 'isobaricInhPa', 500): 'z500', ('gh', 'isobaricInhPa', 500): 'z500', ('t', 'isobaricInhPa', 850): 't850'}); os.remove(f)
        for kk, v in o.items(): ARP[kk] = (v, G)
    log('ARPEGE', len(ARP), 'champs')
if CH['tp'][0]: [CH.pop(k, None) for k in ('rain', 'snow', 'grau')]
else: CH.pop('tp')
CH = {k: v for k, v in CH.items() if v[0]}
# 4. extraction toutes les 3 h (+ l'heure d'avant pour la pluie de l'heure)
par = {}
for n, (p, cle) in CH.items(): par.setdefault(p, {})[cle] = n
EC = set(ECH) | {h - 1 for h in ECH if h}
F, G0, tx = {}, {}, time.time()
for (n, h), (v, G) in ARP.items():
    if n not in CH and h in ECH: F[n, h] = v; G0[n] = dict(G, modele='ARPEGE 0,1')
for p, voulus in par.items():
    for g in GROUPES:
        a, b = int(g[:2]), int(g[3:5])
        if not any(a <= h <= b for h in EC): continue
        try: f = telecharge(chemin(run, p, g))
        except Exception as e: log('manque', p, g, e); continue
        o, G = lire(f, voulus); os.remove(f)
        for (n, h), v in o.items():
            if h in EC: F[n, h] = v; G0[n] = G
log('extraction', round(time.time() - tx), 's ;', len(F), 'champs')
def cum(h):
    if 'tp' in CH: return F.get(('tp', h))
    xs = [F.get((k, h)) for k in ('rain', 'snow', 'grau') if k in CH]
    return None if any(x is None for x in xs) or not xs else sum(np.nan_to_num(x) for x in xs)
gr = {}
for h in ECH:
    d = {}
    if ('pmer', h) in F: d['pmer'] = np.round(F['pmer', h][::2, ::2] - 100000).astype('i2'); gr['pmer'] = G0['pmer']   # Pa - 100000, 0,05°
    if ('z500', h) in F: z = F['z500', h]; z = z / 9.80665 if np.nanmean(z) > 20000 else z; d['z500'] = np.round(z[::2, ::2]).astype('i2'); gr['z500'] = G0['z500']   # mètres géopotentiels
    if ('t850', h) in F: d['t850'] = np.round((F['t850', h][::2, ::2] - 273.15) * 100).astype('i2'); gr['t850'] = G0['t850']   # centièmes de °C
    if ('u10', h) in F and ('v10', h) in F: d['vent'] = np.hypot(F['u10', h], F['v10', h]).astype('f2'); gr['vent'] = G0['u10']   # m/s, 0,025°
    if h and cum(h) is not None and cum(h - 1) is not None: d['pluie'] = np.clip(cum(h) - cum(h - 1), 0, None).astype('f2'); gr['pluie'] = G0[next(k for k in ('tp', 'rain') if k in G0)]   # mm sur l'heure
    np.savez_compressed(f'{OUT}/h{h:02d}.npz', **d); log('écrit h', h, sorted(d))
MESURES['total_s'] = round(time.time() - MESURES.pop('debut')); MESURES['run'] = run; MESURES['grilles'] = gr; MESURES['pas_sous_echantillonnage'] = {'pmer': 2, 'z500': 2, 't850': 2, 'vent': 1, 'pluie': 1}
json.dump(MESURES, open(f'{OUT}/mesures.json', 'w'), indent=0); log('FINI', MESURES['total_s'], 's')
