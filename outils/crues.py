"""Essai : récupère brut ce qu'il faut pour compléter le fond des rivières (jamais mis en ligne)."""
import concurrent.futures as cf, json, math, os, re, sys, time, unicodedata, html, collections
import numpy as np, requests
src = open('outils/rivieres_fond.py', encoding='utf-8').read(); a = src.index('T0 = time.time()'); b = src.index("def ranger("); i0 = src.index('# ---------- stations et sites'); i1 = src.index('# ---------- carrés de 1°')
exec(src[a:b]); OUT = os.path.join(SRC, 'brut2'); os.makedirs(OUT, exist_ok=True); exec(src[i0:i1])
ecrit('sites.json', {c: [s.get('surface_bv'), s.get('code_entite_hydro_site'), s.get('longitude_site'), s.get('latitude_site')] for c, s in SITES.items()})
ecrit('carthage.json', {c: [html.unescape(r[0]), r[1], [code_pts(dp(l, .00015)) for l in r[2]]] for c, r in RIV.items()})
log('carthage écrit')
nu = lambda n: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', html.unescape(n or '').lower()).encode('ascii', 'ignore').decode()).strip()
base = lambda n: re.sub(r'^(la riviere|riviere|le fleuve|fleuve|le ruisseau|ruisseau|la|le|les|l)( de la| de l| du| de| la| le| l)? ', '', nu(n))
GEOP = 'https://data.geopf.fr/wfs/ows'
def topo(cql, props=None, n=1000, i=0):
    p = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES='BDTOPO_V3:cours_d_eau', OUTPUTFORMAT='application/json', COUNT=n, STARTINDEX=i, SRSNAME='EPSG:4326', CQL_FILTER=cql)
    if props: p['PROPERTYNAME'] = props
    return get(GEOP, p, t=180)
j = topo("toponyme LIKE '%Ardèche%'", n=5); F0 = (j or {}).get('features', []); log('BD TOPO :', len(F0), [dict(f['properties']) for f in F0][:3], str(F0[0].get('geometry'))[:200] if F0 else '')
NC = {base(r[0]) for r in RIV.values()}; GR = []
for imp in ('1', '2', '3'):
    i = 0
    while i < 8000:
        k = topo(f"importance='{imp}'", 'toponyme,importance,code_hydrographique,cleabs', 1000, i); F = (k or {}).get('features', []); GR += [dict(f['properties']) for f in F]; i += 1000
        if len(F) < 1000: break
    log('importance', imp, ':', len(GR))
abs_ = sorted({g['toponyme'] for g in GR if g.get('toponyme') and base(g['toponyme']) not in NC}); log(len(abs_), 'noms absents :', ', '.join(abs_[:150]))
man = collections.Counter()
for c, s in ST.items():
    e = site(c).get('code_entite_hydro_site')
    if e not in RIV: man[(s.get('r') or re.split(r' (?:à|au|aux|en) ', s['n'])[0]).strip()] += 1
log('stations sans code trouvé :', man.most_common(90))
V = json.load(open(SRC + '/cache/vigilance_ok.json')); ecrit('vig.json', V)
cher = {re.sub(r"^(La |Le |Les |L['’]|l['’]|la |le )", '', re.sub(r'[\[\]]', '', n)).strip() for n in list(man) + abs_}; cher = sorted(x for x in cher if len(x) > 2)[:700]; T = {}
def un(n):
    if time.time() - T0 > 1300: return
    k = topo("toponyme ILIKE '%" + n.replace('’', "'").replace("'", "''") + "'", n=60)
    for f in (k or {}).get('features', []):
        g = f['geometry']; L = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        L = joint([np.array(l, float)[:, :2] for l in L if len(l) > 1])
        if sum(float(km(l[:-1], l[1:]).sum()) for l in L) > 4: T[f['properties']['cleabs']] = [f['properties'].get('toponyme'), f['properties'].get('importance'), [code_pts(dp(l, .00015)) for l in L]]
with cf.ThreadPoolExecutor(8) as ex: list(ex.map(un, cher))
log(len(cher), 'noms demandés,', len(T), 'cours d’eau reçus'); log(ecrit('topo.json', T) // 1024, 'Ko')
