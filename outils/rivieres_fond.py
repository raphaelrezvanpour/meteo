"""Fond et références de la page « Crues et rivières » → dossier site/rivieres/ (fichiers fixes, à refaire une fois par an environ).

À lancer là où le réseau est ouvert (GitHub Actions) : voir « Refaire » en bas de ce commentaire.
Écrit :
- geo/<lat>_<lon>.json : tracés réels des cours d'eau par carré de 1° (BD Carthage, IGN et Sandre) : [[code, nom, classe, [lon0, lat0, dlon, dlat, …] en 1/10 000 de degré], …] ;
  classes 1 à 4 entières, 5 et au-delà seulement les cours d'eau qui portent une station de mesure
- france.json : cours d'eau de classe 1 et tronçons Vigicrues très simplifiés (vue France), contours des départements
- reseau.json : pour chaque station, son cours d'eau et sa distance depuis la source (km) ; pour chaque cours d'eau, son nom, sa longueur et celui où il se jette (« Au fil de l'eau »).
  L'ordre vient du tracé, orienté de l'amont vers l'aval et vérifié avec la surface du bassin versant de chaque site (Hub'Eau) ; un cours d'eau incohérent est écarté (ko)
- saison/<lat>_<lon>.json : débits journaliers de référence par station et par mois (Hub'Eau, obs_elab QmnJ) : centiles 10, 25, 50, 75, 90 sur 8 ans au moins, hors des 60 derniers jours
Refaire : copier ce fichier sous le nom outils/crues.py sur une branche d'essai, puis gh workflow run crues.yml --ref <branche d'essai> -f code=<même branche> ;
  le résultat arrive sur la branche essai-crues-<branche> ; puis, depuis le dépôt : python outils/rivieres_fond.py --ranger <dossier de cette branche>
  (range tout dans site/rivieres/, ajoute l'index des stations pour la recherche, les villes de la carte et les tronçons Vigicrues simplifiés).
"""
import concurrent.futures as cf, datetime as dt, json, math, os, re, sys, time
import numpy as np, requests
T0 = time.time(); BUD = float(os.environ.get('FOND_BUDGET', 1560)); SRC = 'sortie_crues'; OUT = os.path.join(SRC, 'fond')
S = requests.Session(); S.headers['User-Agent'] = 'Embellie/1.0 (site meteo ; github.com/raphaelrezvanpour/meteo)'
S.mount('https://', requests.adapters.HTTPAdapter(pool_maxsize=16))
def log(*a): print(f'[{time.time() - T0:5.0f}]', *a, flush=True)
def get(u, p=None, t=90, n=4, txt=False):
    for i in range(n):
        try:
            r = S.get(u, params=p, timeout=(10, t))
            if r.status_code in (200, 206): return r.text if txt else r.json()
            if r.status_code in (400, 404): log('  ', r.status_code, r.url[:200], r.text[:200].replace('\n', ' ')); return None
        except Exception as e:
            if i == n - 1: log('  échec', u[:80], str(e)[:120])
        time.sleep(1.5 + 3 * i)
    return None
def ecrit(f, o):
    f = os.path.join(OUT, f); os.makedirs(os.path.dirname(f), exist_ok=True); json.dump(o, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); return os.path.getsize(f)
def km(a, b):   # a, b : tableaux [lon, lat]
    a, b = np.asarray(a, float), np.asarray(b, float); k = np.cos(np.radians((a[..., 1] + b[..., 1]) / 2)); return np.hypot((b[..., 0] - a[..., 0]) * k, b[..., 1] - a[..., 1]) * 111.2
def dp(P, tol):   # Douglas-Peucker (tol en degrés de latitude)
    P = np.asarray(P, float); n = len(P)
    if n < 3: return P
    k = math.cos(math.radians(P[:, 1].mean())); Q = P * [k, 1]; garde = np.zeros(n, bool); garde[[0, -1]] = True; pile = [(0, n - 1)]
    while pile:
        a, b = pile.pop()
        if b - a < 2: continue
        d = Q[b] - Q[a]; L = math.hypot(*d); R = Q[a + 1:b] - Q[a]
        h = np.abs(d[0] * R[:, 1] - d[1] * R[:, 0]) / L if L > 1e-12 else np.hypot(R[:, 0], R[:, 1])
        i = int(h.argmax())
        if h[i] > tol: garde[a + 1 + i] = True; pile += [(a, a + 1 + i), (a + 1 + i, b)]
    return P[garde]
def code_pts(P):   # lon/lat → entiers en écarts successifs
    Q = np.round(np.asarray(P) * 1e4).astype(int); D = np.diff(Q, axis=0); D = D[(D != 0).any(1)]; return [int(x) for x in np.concatenate([Q[:1], D]).ravel()]

def ranger(src, but='site/rivieres'):   # de la branche d'essai au dossier du site
    global OUT
    import glob, html, shutil
    OUT = but; shutil.rmtree(but, ignore_errors=True); lit = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8')); 
    def U(n):   # « le cher » → « Le Cher », « rivière l'indre » → « L’Indre »
        n = re.sub(r'^(rivi[eè]re|fleuve) (?=(la |le |les |l[’\']))', '', html.unescape(n).replace("'", '’').strip(), flags=re.I); m = re.match(r'^(la |le |les |l’)?(.*)$', n, re.I)
        a, b = (m.group(1) or ''), m.group(2); return (a[:1].upper() + a[1:].lower() + b[:1].upper() + b[1:]) if b else n
    cache_ = lambda n: re.match(r'^(aqueduc|conduite|galerie|canalisation|souterrain)', html.unescape(n), re.I)   # sous terre : pas sur la carte
    # tronçons Vigicrues posés sur le tracé fin du même cours d'eau (le leur est grossier) : pour chaque tronçon, le ou les cours d'eau qui le suivent à moins de 600 m ;
    # la partie concernée porte son code (5e valeur). Un tronçon mal reconnu (moins de 70 % de sa longueur) garde son propre tracé : il n'est pas dans « pose »
    T = lit('cache/vigilance_ok.json')['T']; G = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(src + '/fond/geo/*.json')}
    def decode(q): return np.cumsum(np.array(q, float).reshape(-1, 2), axis=0) / 1e4
    def dist(P, L):   # distance (km) de chaque point de P à la ligne L
        k = math.cos(math.radians(L[:, 1].mean())) * 111.2; A = L[:-1] * [k, 111.2]; B = np.diff(L * [k, 111.2], axis=0); Q = P * [k, 111.2]; L2 = (B ** 2).sum(1); L2[L2 == 0] = 1e-9
        D2 = Q[:, None] - A[None]; t = np.clip((D2 * B[None]).sum(2) / L2, 0, 1); return np.sqrt(((D2 - t[..., None] * B[None]) ** 2).sum(2)).min(1)
    def seme(L, pas=.4):   # points tous les 400 m
        o = []
        for a, b in zip(L[:-1], L[1:]): n = max(1, int(km(a, b) / pas)); o += [a + (b - a) * i / n for i in range(n)]
        return np.array(o + [L[-1]])
    LI = [dict(k=k, i=i, c=c, cl=cl, P=decode(q), s=[None] * (len(q) // 2)) for k, L in G.items() for i, (c, n, cl, q) in enumerate(L) if not cache_(n)]
    for l in LI: l['bb'] = (*l['P'].min(0), *l['P'].max(0))
    pose = []
    for t in T:
        V = [np.array(l, float) for l in t['lignes'] if len(l) > 1]; S_ = np.vstack([seme(l) for l in V]); bb = (*(S_.min(0) - .01), *(S_.max(0) + .01)); libre = np.ones(len(S_), bool); C = {}
        for l in LI:
            if l['bb'][0] < bb[2] and l['bb'][2] > bb[0] and l['bb'][1] < bb[3] and l['bb'][3] > bb[1]: C.setdefault(l['c'], []).append(l)
        couv = {c: np.min([dist(S_, l['P']) for l in L], axis=0) < .6 for c, L in C.items()}; pris = []
        while couv:
            c = max(couv, key=lambda c: (couv[c] & libre).sum() * (1.15 if C[c][0]['cl'] <= 2 else 1)); n = (couv[c] & libre).sum()
            if n < max(6, .08 * len(S_)): break
            pris.append(c); libre &= ~couv[c]; del couv[c]
        if libre.mean() > .3: continue
        pose.append(t['code'])
        for c in pris:
            for l in C[c]:
                d = np.min([dist(l['P'], v) for v in V], axis=0)
                for j in np.where(d < .7)[0]: l['s'][j] = t['code']
    for k, L in G.items():
        o = []
        for l in (x for x in LI if x['k'] == k):
            c, n, cl, q = L[l['i']]; s_, P = l['s'], l['P']; a = 0
            for j in range(1, len(P) + 1):   # morceaux de même code, un point commun
                if j == len(P) or s_[j] != s_[a]:
                    m = P[max(0, a - 1) if s_[a] is None or a == 0 or s_[a - 1] is None else a - 1:j]
                    if len(m) > 1: o.append([c, U(n), cl, code_pts(m)] + ([s_[a]] if s_[a] else []))
                    a = j
        ecrit(f'geo/{k}.json', o)
    print(len(pose), 'tronçons posés sur', len(T), '; non posés :', ', '.join(t['nom'] for t in T if t['code'] not in pose))
    for f in glob.glob(src + '/fond/saison/*.json'): ecrit('saison/' + os.path.basename(f), json.load(open(f)))
    R = lit('fond/reseau.json')
    for r in R['riv'].values():
        r['n'] = U(r['n'])
        if 'vn' in r: r['vn'] = U(r['vn'])
    ecrit('reseau.json', R)
    F = lit('fond/france.json'); long = lambda q: float(km(decode(q)[:-1], decode(q)[1:]).sum()); F['riv'] = [[c, U(n), p] for c, n, p in F['riv'] if not cache_(n) and long(p) > 130]; F['tr'] = [[t['code'], t['nom'], [code_pts(dp(l, .006)) for l in t['lignes'] if len(l) > 1]] for t in T]; F['pose'] = pose
    ecrit('france.json', F)
    I = {}
    for f in glob.glob(src + '/st/*.json'):
        for x in json.load(open(f))['s']: I[x['c']] = [x['c'], x['n'], x.get('r') or '', x.get('l') or '', round(x['la'], 4), round(x['lo'], 4), x.get('dep') or ('CH' if x.get('p') == 'CH' else '')]
    ecrit('stations.json', sorted(I.values()))
    ecrit('villes.json', [[c[0], round(c[3], 3), round(c[4], 3), c[5]] for c in json.load(open('site/communes.json')) if c[5] and c[5] >= 5000])
    print(len(I), 'stations,', len(F['tr']), 'tronçons ;', sum(os.path.getsize(os.path.join(d, f)) for d, _, L in os.walk(but) for f in L) // 1024, 'Ko')
if len(sys.argv) > 2 and sys.argv[1] == '--ranger': ranger(sys.argv[2]); sys.exit()
log('départ'); os.makedirs(OUT, exist_ok=True)
# ---------- stations et sites
ST = json.load(open(SRC + '/cache/reseau.json'))['st']; HUB = 'https://hubeau.eaufrance.fr/api/v2/hydrometrie/'
SITES = {}
for pg in range(1, 6):
    j = get(HUB + 'referentiel/sites', dict(size=5000, page=pg, fields='code_site,surface_bv,code_entite_hydro_site,longitude_site,latitude_site'))
    for s in (j or {}).get('data', []): SITES[s['code_site']] = s
    if not j or len(j['data']) < 5000: break
log(len(ST), 'stations,', len(SITES), 'sites ;', sum(1 for s in SITES.values() if s.get('surface_bv')), 'avec une surface,', sum(1 for s in SITES.values() if s.get('code_entite_hydro_site')), 'avec un cours d’eau')
site = lambda c: SITES.get(c[:8]) or {}
UTILES = {site(c).get('code_entite_hydro_site') for c in ST} - {None, ''}; log(len(UTILES), 'cours d’eau avec station')
# ---------- tracés (BD Carthage, WFS du Sandre)
WFS = 'https://services.sandre.eaufrance.fr/geo/eth'; RIV = {}   # code → (nom, classe, [lignes])
def page(cl, i, n=150):
    return get(WFS, dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES=f'sa:CoursEau_classe{cl}_Carthage', COUNT=n, STARTINDEX=i, SRSNAME='EPSG:4326'), t=180, txt=True)
def lis(x, cl):
    n = 0
    for m in re.finditer(r'<wfs:member>(.*?)</wfs:member>', x, re.S):
        b = m.group(1); n += 1; c = re.search(r'gml:id="CoursEau_classe\d_Carthage\.([^"]+)"', b); nom = re.search(r'<sa:NomEntiteHydrographique>([^<]*)<', b) or re.search(r'<sa:(?:Nom|Toponyme)[^>]*>([^<]*)<', b)
        if not c: continue
        L = []
        for p in re.findall(r'<gml:posList[^>]*>([^<]+)<', b):
            v = np.array(p.split(), float).reshape(-1, 2)[:, ::-1]
            if len(v) > 1: L.append(v)
        if L: RIV.setdefault(c.group(1), [(nom.group(1).strip() if nom else ''), cl, []])[2].extend(L)
    return n
EX = page(1, 0, 1); log('exemple de propriétés :', re.sub(r'<gml:posList.*?</gml:posList>', '…', EX or '', flags=re.S)[-1500:].replace('\n', ' '))
for cl in range(1, 8):
    h = get(WFS, dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES=f'sa:CoursEau_classe{cl}_Carthage', resultType='hits'), txt=True) or ''
    m = re.search(r'numberMatched="(\d+)"', h); N = int(m.group(1)) if m else 0
    if not N or time.time() - T0 > 560: log('classe', cl, ':', N, 'non lue'); continue
    pas = 150 if cl < 4 else 400; n0 = len(RIV)
    with cf.ThreadPoolExecutor(6) as ex:
        for x in ex.map(lambda i: page(cl, i, pas), range(0, N, pas)):
            if x: lis(x, cl)
    if cl >= 5:
        for c in [c for c, r in RIV.items() if r[1] == cl and c not in UTILES]: del RIV[c]
    log('classe', cl, ':', N, 'annoncés,', len(RIV) - n0, 'gardés')
log(len(RIV), 'cours d’eau ; avec station :', len(UTILES & set(RIV)), 'sur', len(UTILES))
def joint(L):   # morceaux bout à bout quand leurs extrémités se touchent (60 m)
    L = [l for l in L]; ch = True
    while ch and len(L) > 1:
        ch = False
        for i in range(len(L)):
            for j in range(len(L)):
                if i != j and km(L[i][-1], L[j][0]) < .06: L[i] = np.vstack([L[i], L[j][1:]]); L.pop(j); ch = True; break
            if ch: break
    return sorted(L, key=lambda l: -float(km(l[:-1], l[1:]).sum()))
for c, r in RIV.items(): r[2] = joint(r[2])
# ---------- carrés de 1°
TU = {}
for c, (nom, cl, L) in RIV.items():
    for l in L:
        p = dp(l, .0006 if cl <= 2 else .0005); cell = np.floor(p).astype(int); i = 0
        while i < len(p):   # découpe par carré, un point de recouvrement de chaque côté
            j = i
            while j + 1 < len(p) and (cell[j + 1] == cell[i]).all(): j += 1
            seg = p[max(0, i - 1):j + 2]
            if len(seg) > 1: TU.setdefault((cell[i][1], cell[i][0]), []).append([c, nom, cl, code_pts(seg)])
            i = j + 1
tot = [ecrit(f'geo/{a}_{b}.json', v) for (a, b), v in TU.items()]; log('carrés :', len(tot), 'fichiers,', sum(tot) // 1024, 'Ko, le plus gros', max(tot or [0]) // 1024, 'Ko')
# ---------- vue France
FR = dict(riv=[[c, r[0], code_pts(dp(l, .008))] for c, r in RIV.items() if r[1] == 1 for l in r[2][:1] if 41 < l[:, 1].mean() < 51.5 and -5.5 < l[:, 0].mean() < 10 and float(km(l[:-1], l[1:]).sum()) > 60])
V = json.load(open(SRC + '/cache/vigilance_ok.json')); V = V.get('vig') or V.get('v') or V.get('troncons') or V if isinstance(V, dict) else V
log('vigilance_ok :', type(V), str(V)[:200])
if isinstance(V, list): FR['tr'] = [[t.get('code') or t['nom'], t['nom'], [code_pts(dp(l, .008)) for l in t['lignes'] if len(l) > 1]] for t in V]
D = json.load(open(SRC + '/cache/departements.geojson')); FR['dep'] = []
for f in D['features']:
    G = f['geometry']; polys = G['coordinates'] if G['type'] == 'MultiPolygon' else [G['coordinates']]
    FR['dep'].append([f['properties']['code'], f['properties']['nom'], [code_pts(dp(p[0], .012)) for p in polys if len(p[0]) > 8]])
log('france.json :', ecrit('france.json', FR) // 1024, 'Ko')
# ---------- amont → aval
def projette(l, q):   # (distance au tracé km, abscisse km)
    k = math.cos(math.radians(q[1])); A = (l - q) * [k * 111.2, 111.2]; B, E = A[:-1], A[1:]; d = E - B; L2 = (d ** 2).sum(1); L2[L2 == 0] = 1e-12
    t = np.clip(-(B * d).sum(1) / L2, 0, 1); P = B + d * t[:, None]; h = np.hypot(P[:, 0], P[:, 1]); i = int(h.argmin()); s = np.concatenate([[0], np.cumsum(np.sqrt((d ** 2).sum(1)))]); return float(h[i]), float(s[i] + t[i] * (s[i + 1] - s[i])), float(s[-1])
PAR = {}
for c, s in ST.items():
    e = site(c); r = RIV.get(e.get('code_entite_hydro_site'))
    if not r: continue
    l = r[2][0]; d, a, Lg = projette(l, np.array([s['lo'], s['la']]))
    if d < 1.2: PAR.setdefault(e['code_entite_hydro_site'], []).append([c, a, e.get('surface_bv')])
sens = [0, 0, 0]; SENS = {}
for c, L in PAR.items():
    P = [(a, b) for _, a, b in L if b]; n = m = 0
    for i in range(len(P)):
        for j in range(len(P)):
            if P[j][0] - P[i][0] > 1 and abs(P[j][1] - P[i][1]) > .03 * P[i][1]: n += P[j][1] > P[i][1]; m += P[j][1] < P[i][1]
    SENS[c] = 1 if n and not m else -1 if m and not n else 0 if n and m else None; sens[0] += SENS[c] == 1; sens[1] += SENS[c] == -1; sens[2] += SENS[c] == 0
log('sens du tracé d’après les surfaces : amont-aval', sens[0], ', inverse', sens[1], ', incohérent', sens[2], ', sans preuve', sum(v is None for v in SENS.values()))
defaut = 1 if sens[0] > 5 * max(1, sens[1]) else -1 if sens[1] > 5 * max(1, sens[0]) else None
GR = {c: r[2][0] for c, r in RIV.items()}; BOX = {c: (l[:, 0].min() - .01, l[:, 1].min() - .01, l[:, 0].max() + .01, l[:, 1].max() + .01) for c, l in GR.items()}
RS = dict(st={}, riv={}); ko = 0
for c, L in PAR.items():
    s = SENS[c] if SENS[c] is not None else defaut
    if not s: ko += 1; RS['riv'][c] = dict(n=RIV[c][0], ko=1); s = 0
    l = GR[c]; Lg = float(km(l[:-1], l[1:]).sum())
    if s:
        b = l[-1] if s > 0 else l[0]; best = None   # embouchure : le cours d'eau le plus gros à moins de 400 m
        for c2, x in BOX.items():
            if c2 == c or not (x[0] <= b[0] <= x[2] and x[1] <= b[1] <= x[3]): continue
            d, a, L2 = projette(GR[c2], b)
            if d < .4 and min(a, L2 - a) > .3 and (best is None or L2 > best[2]): best = (c2, a, L2)
        o = dict(n=RIV[c][0], L=round(Lg, 1))
        if best:
            s2 = SENS.get(best[0]); s2 = s2 if s2 is not None else defaut
            o['v'] = best[0]; o['vn'] = RIV[best[0]][0]
            if s2: o['vk'] = round(best[1] if s2 > 0 else best[2] - best[1], 1)
        RS['riv'][c] = o
        for st, a, _ in L: RS['st'][st] = [c, round(a if s > 0 else Lg - a, 1)]
log('reseau.json :', ecrit('reseau.json', RS) // 1024, 'Ko ;', len(RS['st']), 'stations placées,', ko, 'cours d’eau écartés ; sens par défaut', defaut)
for c in ('V15-0400', 'W---0000', 'V151501', 'V---0000'): log(c, RS['riv'].get(c), sorted([(v[1], ST[k]['n']) for k, v in RS['st'].items() if v[0] == c])[:25])
log('affluents du Guiers :', [(k, v) for k, v in RS['riv'].items() if v.get('v') == 'V15-0400'])
# ---------- tuiles d'altitude pour les essais (jamais servies par le site)
def tt(z, x, y):
    try:
        r = S.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=30); f = f'{SRC}/fond_essai/{z}/{x}/{y}.png'; os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(r.content) if r.ok else None
    except Exception: pass
def carreaux(z, a, b, c, d):
    X = lambda lo: int((lo + 180) / 360 * 2 ** z); Y = lambda la: int((1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * 2 ** z); return [(z, x, y) for x in range(X(a), X(c) + 1) for y in range(Y(d), Y(b) + 1)]
with cf.ThreadPoolExecutor(12) as ex: list(ex.map(lambda k: tt(*k), carreaux(5, -8, 40, 12, 53) + carreaux(6, -8, 40, 12, 53) + carreaux(7, -6, 41, 10, 52) + carreaux(8, 3.5, 44, 7.5, 46.7) + carreaux(9, 4.6, 44.6, 6.9, 46.1) + carreaux(10, 5, 44.9, 6.5, 45.8) + carreaux(11, 5.3, 45, 6.3, 45.7) + carreaux(12, 5.55, 45.15, 6.05, 45.55)))
log('tuiles d’essai : ok')
# ---------- débits de saison
lim = (dt.date.today() - dt.timedelta(days=60)).isoformat(); SA = {}; faits = [0, 0]
def saison(c):
    if time.time() - T0 > BUD: return
    j = get(HUB + 'obs_elab', dict(code_entite=c, grandeur_hydro_elab='QmnJ', size=20000, date_debut_obs_elab='1990-01-01', fields='date_obs_elab,resultat_obs_elab'), t=60, n=2); faits[0] += 1
    R = [(x['date_obs_elab'][:10], x['resultat_obs_elab']) for x in (j or {}).get('data', []) if x.get('resultat_obs_elab') is not None and x['resultat_obs_elab'] >= 0 and x['date_obs_elab'][:10] < lim]
    if len(R) < 1500: return
    M = {}
    for d, v in R: M.setdefault(int(d[5:7]), {}).setdefault(d[:4], []).append(v / 1000)
    o = [None] * 12; ans = set()
    for m, A in M.items():
        A = {a: v for a, v in A.items() if len(v) >= 20}
        if len(A) >= 8: q = np.percentile(np.concatenate([np.array(v) for v in A.values()]), [10, 25, 50, 75, 90]); o[m - 1] = [float(f'{x:.3g}') for x in q] + [len(A), int(min(A)), int(max(A))]
    if any(o): SA[c] = o; faits[1] += 1
ordre = sorted(ST, key=lambda c: (0 if c[:4] in ('V150', 'V151', 'V153', 'W141') else 1, -(site(c).get('surface_bv') or 0)))
with cf.ThreadPoolExecutor(12) as ex: list(ex.map(saison, ordre))
par = {}
for c, o in SA.items(): par.setdefault((math.floor(ST[c]['la']), math.floor(ST[c]['lo'])), {})[c] = o
tot = [ecrit(f'saison/{a}_{b}.json', v) for (a, b), v in par.items()]
log('saison :', faits, 'stations lues / avec référence ;', len(tot), 'fichiers,', sum(tot) // 1024, 'Ko ; restantes', len(ordre) - faits[0]); log('Guiers', SA.get('V150401002'))
