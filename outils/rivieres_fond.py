"""Fond et références de la page « Crues et rivières » → dossier site/rivieres/ (fichiers fixes, à refaire une fois par an environ).

Deux temps :
1. là où le réseau est ouvert (GitHub Actions), lire les sources et les garder brutes : copier ce fichier sous le nom outils/crues.py sur une branche d'essai, puis
   gh workflow run crues.yml --ref <branche d'essai> -f code=<même branche> ; le résultat arrive sur la branche essai-crues-<branche>, dossiers brut2/ et fond/saison/ ;
2. depuis le dépôt : python outils/rivieres_fond.py --ranger <dossier de cette branche> ; tout est calculé et rangé dans site/rivieres/ :
- geo/<lat>_<lon>.json : tracés réels des cours d'eau par carré de 1° : [[code, nom, classe, [lon0, lat0, dlon, dlat, …] en 1/10 000 de degré, tronçon Vigicrues éventuel], …]
  BD Carthage (IGN, Sandre), classes 1 à 4 entières, au-delà seulement les cours d'eau qui portent une station ; les absents (Ardèche, Vendée, Vilaine, Blavet, Oust…) viennent de la BD TOPO (IGN)
- france.json : grands cours d'eau et tronçons Vigicrues très simplifiés (vue France), contours des départements, tronçons « posés » sur le tracé fin
- reseau.json : pour chaque station, son cours d'eau et sa distance depuis la source (km) ; pour chaque cours d'eau, son nom, sa longueur et celui où il se jette (« Au fil de l'eau »).
  Le sens vient du tracé, vérifié avec la surface du bassin versant des sites (Hub'Eau) : sept comparaisons sur dix au moins doivent confirmer le sens du tracé (neuf sur dix pour l'inverser), sinon le cours d'eau est écarté (ko)
- saison/<lat>_<lon>.json : débits journaliers de référence par station et par mois (Hub'Eau, obs_elab QmnJ) : centiles 10, 25, 50, 75, 90 sur 8 ans au moins, hors des 60 derniers jours
- stations.json (index de recherche), villes.json (villes de la carte)
"""
import concurrent.futures as cf, datetime as dt, json, math, os, re, sys, time
import html, unicodedata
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
def joint(L):   # morceaux bout à bout quand leurs extrémités se touchent (60 m)
    L = [l for l in L]; ch = True
    while ch and len(L) > 1:
        ch = False
        for i in range(len(L)):
            for j in range(len(L)):
                if i != j and km(L[i][-1], L[j][0]) < .06: L[i] = np.vstack([L[i], L[j][1:]]); L.pop(j); ch = True; break
            if ch: break
    return sorted(L, key=lambda l: -float(km(l[:-1], l[1:]).sum()))
def projette(l, q):   # (distance au tracé km, abscisse km)
    k = math.cos(math.radians(q[1])); A = (l - q) * [k * 111.2, 111.2]; B, E = A[:-1], A[1:]; d = E - B; L2 = (d ** 2).sum(1); L2[L2 == 0] = 1e-12
    t = np.clip(-(B * d).sum(1) / L2, 0, 1); P = B + d * t[:, None]; h = np.hypot(P[:, 0], P[:, 1]); i = int(h.argmin()); s = np.concatenate([[0], np.cumsum(np.sqrt((d ** 2).sum(1)))]); return float(h[i]), float(s[i] + t[i] * (s[i + 1] - s[i])), float(s[-1])
nu = lambda n: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', html.unescape(n or '').lower()).encode('ascii', 'ignore').decode()).strip()   # « l'Ardèche » → « l ardeche »
base = lambda n: re.sub(r'^(la riviere|riviere|le fleuve|fleuve|le ruisseau|ruisseau|la|le|les|l)( de la| de l| du| de| la| le| l)? ', '', nu(n))
def decode(q): return np.cumsum(np.array(q, float).reshape(-1, 2), axis=0) / 1e4
def chaine(L, trou=1.6):   # le cours d'eau d'un bout à l'autre : le plus long morceau, prolongé par ceux qui le suivent ou le précèdent à moins de 1,6 km (plan d'eau, barrage)
    L = sorted(L, key=lambda l: -float(km(l[:-1], l[1:]).sum())); c, R = L[0], [l for l in L[1:] if float(km(l[:-1], l[1:]).sum()) > 1]
    while R:
        d = min(((float(km(c[-1], l[0])), i, 1) for i, l in enumerate(R)), default=None); e = min(((float(km(l[-1], c[0])), i, -1) for i, l in enumerate(R)), default=None); m = min(d, e)
        if m[0] > trou: break
        l = R.pop(m[1]); c = np.vstack([c, l]) if m[2] > 0 else np.vstack([l, c])
    return c
def ranger(src, but='site/rivieres'):   # de la branche d'essai au dossier du site
    global OUT
    import glob, shutil
    OUT = but; lit = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8')); sai = {os.path.basename(f): json.load(open(f)) for f in glob.glob((src + '/fond' if os.path.isdir(src + '/fond/saison') else but) + '/saison/*.json')}
    deps = lit('cache/departements.geojson') if os.path.exists(src + '/cache/departements.geojson') else None; av = None if deps else json.load(open(but + '/france.json'))['dep']
    def U(n):   # « le cher » → « Le Cher », « rivière l'indre » → « L’Indre »
        n = re.sub(r'^(rivi[eè]re|fleuve) (?=(la |le |les |l[’\']))', '', html.unescape(n).replace("'", '’').strip(), flags=re.I); m = re.match(r'^(la |le |les |l’)?(.*)$', n, re.I)
        a, b = (m.group(1) or ''), m.group(2); return (a[:1].upper() + a[1:].lower() + b[:1].upper() + b[1:]) if b else n
    cache_ = lambda n: re.match(r'^(aqueduc|conduite|galerie|canalisation|souterrain)', html.unescape(n), re.I)   # sous terre : pas sur la carte
    def dist(P, L):   # distance (km) de chaque point de P à la ligne L
        k = math.cos(math.radians(L[:, 1].mean())) * 111.2; A = L[:-1] * [k, 111.2]; B = np.diff(L * [k, 111.2], axis=0); Q = P * [k, 111.2]; L2 = (B ** 2).sum(1); L2[L2 == 0] = 1e-9
        D2 = Q[:, None] - A[None]; t = np.clip((D2 * B[None]).sum(2) / L2, 0, 1); return np.sqrt(((D2 - t[..., None] * B[None]) ** 2).sum(2)).min(1)
    def seme(L, pas=.4):   # points tous les 400 m
        o = []
        for a, b in zip(L[:-1], L[1:]): n = max(1, int(km(a, b) / pas)); o += [a + (b - a) * i / n for i in range(n)]
        return np.array(o + [L[-1]])
    # ---------- les cours d'eau : BD Carthage, complétée par la BD TOPO pour ceux d'une station restés sans tracé
    SI = lit('brut2/sites.json'); RIV = {c: [n, cl, [decode(q) for q in L]] for c, (n, cl, L) in lit('brut2/carthage.json').items() if not cache_(n)}; site = lambda c: SI.get(c[:8]) or [None] * 4
    ST = {}
    for f in glob.glob(src + '/st/*.json'):
        for x in json.load(open(f))['s']: ST[x['c']] = x
    if os.path.exists(src + '/brut2/reste.json'):   # cours d'eau perdus par un autre passage (pages du service sans ordre fixe)
        for c, (n, cl, L) in lit('brut2/reste.json').items():
            if c not in RIV: RIV[c] = [n, cl, joint([decode(q) for q in L])]
    TO = {}
    for k, (n, imp, L) in lit('brut2/topo.json').items():
        if n and not cache_(n): TO.setdefault(base(n), []).append([n, [decode(q) for q in L]])
    NOM = {}
    for c, r in RIV.items():
        if r[0]: NOM.setdefault(base(r[0]), []).append(c)
    pres = lambda L, q: min(projette(l, q)[0] for l in L); neuf, alias = {}, {}; CODE = {}
    nst = lambda s: (s.get('r') or re.split(r' (?:à|au|aux|en) ', s['n'])[0]).strip(' []')
    for c, s in ST.items():
        if s.get('p') == 'CH': continue
        e = site(c)[1]; q = np.array([s['lo'], s['la']])
        if e in RIV and pres(RIV[e][2], q) < 1.2: CODE[c] = e; continue
        b_ = base(nst(s)); k = min(((pres(RIV[x][2], q), x) for x in NOM.get(b_, [])), default=(9, None))
        if k[0] < .6: CODE[c] = k[1]; alias[k[1]] = alias.get(k[1], 0) + 1; continue
        t = min(((pres(x[1], q), i) for i, x in enumerate(TO.get(b_, []))), default=(9, None))
        if t[0] > .8 or len(b_) < 3: continue
        x = TO[b_][t[1]]; L = list(x[1]); ajout = True
        while ajout:   # le même cours d'eau peut être en plusieurs objets : ceux du même nom à moins de 2 km
            ajout = False
            for y in TO[b_]:
                if y is not x and not y[0].startswith('§') and y[1][0] is not None and not any(y[1][0] is l for l in L) and min(float(km(a_, b2)) for l in L[:6] for a_ in (l[0], l[-1]) for m_ in y[1][:6] for b2 in (m_[0], m_[-1])) < 2: L += y[1]; ajout = True
        if any((np.min([dist(seme(chaine(L), 2), l) for l in RIV[y][2]], axis=0) < .5).mean() > .5 for y in NOM.get(b_, [])): continue   # déjà tracé (station posée sur un canal ou une dérivation du même nom)
        L = [l for l in joint(L) if float(km(l[:-1], l[1:]).sum()) > .5]; lon = float(km(chaine(L)[:-1], chaine(L)[1:]).sum()); cle = e if e and e not in RIV else 'T' + b_.replace(' ', '') + str(int(q[0] * 10)) + str(int(q[1] * 10))
        RIV[cle] = [x[0], 1 if lon > 100 else 2 if lon > 50 else 3 if lon > 25 else 4, L]; NOM.setdefault(b_, []).append(cle); CODE[c] = cle; neuf[cle] = (x[0], round(lon))
    log(len(neuf), 'cours d’eau ajoutés (BD TOPO) :', ', '.join(f'{a_} {b2} km' for a_, b2 in sorted(neuf.values(), key=lambda z: -z[1])[:40])); log('rapprochés par leur nom :', sum(alias.values()), 'stations,', ', '.join(RIV[c][0] for c in list(alias)[:30]))
    shutil.rmtree(but, ignore_errors=True)
    # ---------- carrés de 1°
    G = {}
    for c, (nom, cl, L) in RIV.items():
        for l in L:
            p = dp(l, .0006 if cl <= 2 else .0005); cell = np.floor(p).astype(int); i = 0
            while i < len(p):   # découpe par carré, un point de recouvrement de chaque côté
                j = i
                while j + 1 < len(p) and (cell[j + 1] == cell[i]).all(): j += 1
                seg = p[max(0, i - 1):j + 2]
                if len(seg) > 1: G.setdefault(f'{cell[i][1]}_{cell[i][0]}', []).append([c, nom, cl, code_pts(seg)])
                i = j + 1
    # ---------- tronçons Vigicrues posés sur le tracé fin du même cours d'eau (le leur est simplifié) : pour chaque tronçon, le ou les cours d'eau qui le suivent à moins de 600 m ;
    # la partie concernée porte son code (5e valeur). Un tronçon mal reconnu (moins de 70 % de sa longueur : estuaire de la Gironde, suivi rive par rive) garde son propre tracé,
    # ajouté tel quel, une seule fois, aux carrés (sans nom, classe 2)
    T = lit('cache/vigilance_ok.json')['T']
    LI = [dict(k=k, i=i, c=c, cl=cl, P=decode(q), s=[None] * (len(q) // 2)) for k, L in G.items() for i, (c, n, cl, q) in enumerate(L) if not cache_(n)]
    for l in LI: l['bb'] = (*l['P'].min(0), *l['P'].max(0))
    pose, propre, bouts = [], [], []
    for t in T:
        V = [np.array(l, float) for l in t['lignes'] if len(l) > 1]; S_ = np.vstack([seme(l) for l in V]); bb = (*(S_.min(0) - .01), *(S_.max(0) + .01)); libre = np.ones(len(S_), bool); C = {}
        for l in LI:
            if l['bb'][0] < bb[2] and l['bb'][2] > bb[0] and l['bb'][1] < bb[3] and l['bb'][3] > bb[1]: C.setdefault(l['c'], []).append(l)
        couv = {c: np.min([dist(S_, l['P']) for l in L], axis=0) < .6 for c, L in C.items()}; pris = []
        while couv:
            c = max(couv, key=lambda c: (couv[c] & libre).sum() * (1.15 if C[c][0]['cl'] <= 2 else 1)); n = (couv[c] & libre).sum()
            if n < max(6, .08 * len(S_)): break
            pris.append(c); libre &= ~couv[c]; del couv[c]
        if libre.mean() > .3: propre.append(dict(nom=t['nom'], code=t['code'], lignes=t['lignes'])); continue
        o_ = 0; trous = []   # bouts du tronçon qu'aucun cours d'eau ne suit (1 km et plus) : on garde le tracé de Vigicrues à cet endroit, pour ne pas interrompre la couleur
        for l in V:
            q = seme(l); m_ = libre[o_:o_ + len(q)]; o_ += len(q); i = 0
            while i < len(q):
                j = i
                while j < len(q) and m_[j]: j += 1
                if j - i >= 3: trous.append(q[max(0, i - 1):j + 1].tolist())
                i = max(j, i + 1)
        if trous: bouts.append(dict(nom=t['nom'], code=t['code'], lignes=trous))
        pose.append(t['code'])
        for c in pris:
            for l in C[c]:
                d = np.min([dist(l['P'], v) for v in V], axis=0)
                for j in np.where(d < .7)[0]: l['s'][j] = t['code']
    for t in propre + bouts:
        for l in t['lignes']:
            p = dp(np.array(l, float), .0003); cell = np.floor(p).astype(int); i = 0
            while i < len(p):
                j = i
                while j + 1 < len(p) and (cell[j + 1] == cell[i]).all(): j += 1
                seg = p[max(0, i - 1):j + 2]
                if len(seg) > 1: G.setdefault(f'{cell[i][1]}_{cell[i][0]}', []).append(['V' + t['code'], '', 2, code_pts(seg)]); LI.append(dict(k=f'{cell[i][1]}_{cell[i][0]}', i=len(G[f'{cell[i][1]}_{cell[i][0]}']) - 1, c='V' + t['code'], cl=2, P=seg, s=[t['code']] * len(seg)))
                i = j + 1
    pose += [t['code'] for t in propre]
    print('tronçons gardés avec leur propre tracé :', ', '.join(t['nom'] for t in propre), '; complétés par endroits :', len(bouts))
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
    # ---------- vue France
    long = lambda l: float(km(l[:-1], l[1:]).sum())
    F = dict(riv=[[c, U(r[0]), code_pts(dp(l, .008))] for c, r in RIV.items() if r[1] == 1 for l in [chaine(r[2])] if 41 < l[:, 1].mean() < 51.5 and -5.5 < l[:, 0].mean() < 10 and long(l) > 130], dep=av or [])
    for f in (deps or {}).get('features', []):
        g = f['geometry']; P_ = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]; F['dep'].append([f['properties']['code'], f['properties']['nom'], [code_pts(dp(p[0], .012)) for p in P_ if len(p[0]) > 8]])
    F['tr'] = [[t['code'], t['nom'], [code_pts(dp(l, .006)) for l in t['lignes'] if len(l) > 1]] for t in T]; F['pose'] = pose; ecrit('france.json', F)
    # ---------- amont → aval
    GR = {c: chaine(r[2]) for c, r in RIV.items()}; PAR = {}
    for c, e in CODE.items():
        d, a, _ = projette(GR[e], np.array([ST[c]['lo'], ST[c]['la']]))
        if d < 1.2: PAR.setdefault(e, []).append([c, a, site(c)[0]])
    SENS, n3 = {}, [0, 0, 0]
    for c, L in PAR.items():
        P_ = [(a, b) for _, a, b in L if b]; n = m = 0
        for i in range(len(P_)):
            for j in range(len(P_)):
                if P_[j][0] - P_[i][0] > 1 and abs(P_[j][1] - P_[i][1]) > .03 * P_[i][1]: n += P_[j][1] > P_[i][1]; m += P_[j][1] < P_[i][1]
        SENS[c] = None if n + m == 0 else 1 if n >= .7 * (n + m) else -1 if m >= .9 * (n + m) else 0; n3 = [n3[0] + (SENS[c] == 1), n3[1] + (SENS[c] == -1), n3[2] + (SENS[c] == 0)]
        if SENS[c] == 0: print('  sens incertain :', RIV[c][0], n, 'contre', m)
    log('sens amont-aval', n3[0], ', inverse', n3[1], ', incertain', n3[2]); BOX = {c: (*(l.min(0) - .01), *(l.max(0) + .01)) for c, l in GR.items()}; R = dict(st={}, riv={})
    for c, L in PAR.items():
        s = SENS[c] if SENS[c] is not None else 1   # sans preuve : le sens de saisie, amont vers aval (vérifié sur plus de 99 % des cours d'eau qui ont une preuve)
        if not s: R['riv'][c] = dict(n=U(RIV[c][0]), ko=1); continue
        l = GR[c]; Lg = long(l); b = l[-1] if s > 0 else l[0]; best = None
        for c2, x in BOX.items():   # embouchure : le cours d'eau le plus long à moins de 400 m
            if c2 == c or not (x[0] <= b[0] <= x[2] and x[1] <= b[1] <= x[3]): continue
            d, a, L2 = projette(GR[c2], b)
            if d < .4 and min(a, L2 - a) > .3 and (best is None or L2 > best[2]): best = (c2, a, L2)
        o = R['riv'][c] = dict(n=U(RIV[c][0]), L=round(Lg, 1))
        if best:
            s2 = SENS.get(best[0]); s2 = 1 if s2 is None else s2; o['v'] = best[0]; o['vn'] = U(RIV[best[0]][0])
            if s2: o['vk'] = round(best[1] if s2 > 0 else best[2] - best[1], 1)
        for st, a, _ in L: R['st'][st] = [c, round(a if s > 0 else Lg - a, 1)]
    ecrit('reseau.json', R); print(len(R['st']), 'stations placées sur', len(ST))
    for f, o in sai.items(): ecrit('saison/' + f, o)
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
        if L:
            r = RIV.setdefault(c.group(1), [(nom.group(1).strip() if nom else ''), cl, []]); r[2] += [l for l in L if not any(len(l) == len(k) and (l == k).all() for k in r[2])]
    return n
EX = page(1, 0, 1); log('exemple de propriétés :', re.sub(r'<gml:posList.*?</gml:posList>', '…', EX or '', flags=re.S)[-1500:].replace('\n', ' '))
for cl in range(1, 8):
    h = get(WFS, dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES=f'sa:CoursEau_classe{cl}_Carthage', resultType='hits'), txt=True) or ''
    m = re.search(r'numberMatched="(\d+)"', h); N = int(m.group(1)) if m else 0
    if not N or time.time() - T0 > 560: log('classe', cl, ':', N, 'non lue'); continue
    pas = 150 if cl < 4 else 400; n0 = len(RIV)
    # les pages du service n'ont pas d'ordre fixe : deux passages de tailles différentes, pour ne perdre aucun cours d'eau
    with cf.ThreadPoolExecutor(6) as ex:
        for q in ((pas, 2 * pas + 37) if cl < 5 else (pas,)):
            for x in ex.map(lambda i: page(cl, i, q), range(0, N, q)):
                if x: lis(x, cl)
    if cl >= 5:
        for c in [c for c, r in RIV.items() if r[1] == cl and c not in UTILES]: del RIV[c]
    log('classe', cl, ':', N, 'annoncés,', len(RIV) - n0, 'gardés')
log(len(RIV), 'cours d’eau ; avec station :', len(UTILES & set(RIV)), 'sur', len(UTILES))
# ---------- ce que les sources ne donnent pas avec la BD Carthage : BD TOPO, par le nom des cours d'eau des stations
man = {re.sub(r"^(La |Le |Les |L['’]|l['’]|la |le )", '', (s.get('r') or re.split(r' (?:à|au|aux|en) ', s['n'])[0]).strip(' []')).strip() for c, s in ST.items() if site(c).get('code_entite_hydro_site') not in RIV}; T = {}
def topo(n):
    k = get('https://data.geopf.fr/wfs/ows', dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES='BDTOPO_V3:cours_d_eau', OUTPUTFORMAT='application/json', COUNT=60, SRSNAME='EPSG:4326', CQL_FILTER="toponyme ILIKE '%" + n.replace('’', "'").replace("'", "''") + "'"), t=180)
    for f in (k or {}).get('features', []):
        g = f['geometry']; L = joint([np.array(l, float)[:, :2] for l in (g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]) if len(l) > 1])
        if sum(float(km(l[:-1], l[1:]).sum()) for l in L) > 4: T[f['properties']['cleabs']] = [f['properties'].get('toponyme'), f['properties'].get('importance'), [code_pts(dp(l, .00015)) for l in L]]
with cf.ThreadPoolExecutor(8) as ex: list(ex.map(topo, sorted(x for x in man if len(x) > 2)))
OUT = os.path.join(SRC, 'brut2'); ecrit('topo.json', T); ecrit('sites.json', {c: [s.get('surface_bv'), s.get('code_entite_hydro_site'), s.get('longitude_site'), s.get('latitude_site')] for c, s in SITES.items()})
ecrit('carthage.json', {c: [html.unescape(r[0]), r[1], [code_pts(dp(l, .00015)) for l in joint(r[2])]] for c, r in RIV.items()}); log('brut2 écrit :', len(RIV), 'et', len(T), 'cours d’eau'); OUT = os.path.join(SRC, 'fond')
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
