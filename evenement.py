"""Épisode suivi (tempête nommée…) : données de la page spéciale du site (sortie/evt/), réglage dans site/evenement.json.

Calculé à la fin de la collecte (collecte.phase_fin), d'après ce que le site affiche déjà : les rafales de chaque commune (sortie/c/<dép>.webp),
heure par heure tant que la prévision AROME y va, par pas de 3 h ensuite ; pour les grandes villes, leur propre série (previsions.json).
Créneau = [début, fin] ; le tableau d'un lieu range la rafale à l'heure de DÉBUT du créneau (serie() et jourS() dans app.js) : même convention ici.
Les créneaux déjà passés, que la nouvelle prévision ne contient plus, sont repris de la publication précédente (precedent/evt/etat.npz).

Sorties : jour.json (créneaux, départements, régions, villes, lieux les plus exposés, grille), g.webp (une carte par créneau, empilées : rafale en km/h
dans le rouge), v.json (par département, dans l'ordre des lignes de c/<dép>.webp : modèle le plus faible et le plus fort), mod.json (même ordre : la rafale
la plus forte du jour selon chaque modèle, fenêtre « Les scénarios » ; 255 = pas de valeur), h/<dép>.bin (même ordre : rafale à chaque créneau), etat.npz (pour le passage suivant,
jamais copié sur le site). Fourchette : la rafale la plus forte de la journée selon chaque modèle (AROME, ARPEGE, ICON, IFS, GFS), sans réglage."""
import base64, datetime as dt, json, math, os
import numpy as np
import tempete as TP

LON, LAT, GL = (-5.4, 9.8), (41.2, 51.3), 304   # grille de la carte (Mercator)
MY = lambda a: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(a) / 2)))
GH = int(round(GL * (MY(LAT[1]) - MY(LAT[0])) / (LON[1] - LON[0])))
D = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00')).astimezone(dt.timezone.utc)
iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ')
b64 = lambda a: base64.b64encode(np.clip(np.asarray(a), 0, 255).astype('u1').tobytes()).decode()


def creneaux(P, d0, d1):
    """Colonnes de c/<dép>.webp qui couvrent l'épisode : [(début, fin, colonne, 'h' ou 'j', rang)]"""
    K, NH = P['communes'], P['heures']; J = P.get('jours') or {}; pas = J.get('pas') or []
    run = D(P['run']); jr = D(J.get('run') or P['run']); h = dt.timedelta(hours=1); C = []; fh = run
    ih = K['cles'].index('g') * NH; ij = len(K['cles']) * NH + (K['jcles'].index('g') * len(pas) if 'g' in K['jcles'] else 0)
    # heure par heure partout où la prévision le donne (le tableau et la phrase du lieu disent la même chose), pas de 3 h ensuite. Essayé le 30/12 : attendre que
    # le jour soit couvert à 18 h, comme les 10 jours ; à Brest le bandeau disait alors 93 km/h et l'heure par heure, juste dessous, 105
    fh = run
    for i in range(NH):   # colonne i : rafale entre run + i h et run + i + 1 h, affichée à run + i h dans le tableau du lieu
        a, b = run + i * h, run + (i + 1) * h
        if a >= d0 and b <= d1: C.append((a, b, ih + i, 'h', i))
        fh = b
    for i in range(1, len(pas)):
        a, b = jr + pas[i - 1] * h, jr + pas[i] * h
        if a >= max(d0, fh) and b <= d1: C.append((a, b, ij + i, 'j', i))
    return sorted(C)


def plage(fo, seuil=.93):
    """Créneaux qui se suivent autour du plus fort où le vent reste à au moins 93 % du maximum : « entre 10 h et 14 h » plutôt qu'une seule heure, plus précise que la prévision"""
    q = a = b = int(np.argmax(fo)); m = fo[q] * seuil
    while a > 0 and fo[a - 1] >= m: a -= 1
    while b < len(fo) - 1 and fo[b + 1] >= m: b += 1
    return [a, b]


def grille(la, lo, G):
    """Rafales des communes -> grille Mercator (4 communes les plus proches, pondérées par la distance), 0 loin de toute commune"""
    from scipy.spatial import cKDTree
    from scipy.ndimage import gaussian_filter
    x = LON[0] + (np.arange(GL) + .5) * (LON[1] - LON[0]) / GL; y = MY(LAT[1]) - (np.arange(GH) + .5) * (MY(LAT[1]) - MY(LAT[0])) / GH
    lat = np.degrees(2 * np.arctan(np.exp(np.radians(y))) - math.pi / 2); X, Y = np.meshgrid(x, lat); c = math.cos(math.radians(46.5)) * 111.2
    d, i = cKDTree(np.c_[lo * c, la * 111.2]).query(np.c_[X.ravel() * c, Y.ravel() * 111.2], k=4)
    w = 1 / np.maximum(d, .5) ** 2; w /= w.sum(1, keepdims=True); loin = d[:, 0] > 45
    out = []
    for k in range(G.shape[1]):
        v = (G[:, k][i] * w).sum(1); v = gaussian_filter(v.reshape(GH, GL), .7); v[loin.reshape(GH, GL)] = 0; out.append(np.round(v))
    return np.clip(np.concatenate(out), 0, 255).astype('u1')


PD = 4   # pas de la grille des directions : 4 fois plus lâche que celle des rafales
def directions(la, lo, U, V):
    """Sens du vent (vers où il va : est, nord ; moyenne des 12 communes les plus proches, prolongée en mer et chez les voisins) -> n x h/4 x l/4 x 2, octets centrés sur 128"""
    from scipy.spatial import cKDTree
    from scipy.ndimage import gaussian_filter
    w, h = GL // PD, GH // PD; x = LON[0] + (np.arange(w) + .5) * (LON[1] - LON[0]) / w; y = MY(LAT[1]) - (np.arange(h) + .5) * (MY(LAT[1]) - MY(LAT[0])) / h
    lat = np.degrees(2 * np.arctan(np.exp(np.radians(y))) - math.pi / 2); X, Y = np.meshgrid(x, lat); c = math.cos(math.radians(46.5)) * 111.2
    i = cKDTree(np.c_[lo * c, la * 111.2]).query(np.c_[X.ravel() * c, Y.ravel() * 111.2], k=12)[1]; out = np.zeros((U.shape[1], h, w, 2), 'u1')
    for k in range(U.shape[1]):
        a, b = (gaussian_filter(Z[:, k][i].mean(1).reshape(h, w), 1.5, mode='nearest') for Z in (U, V)); n = np.maximum(np.hypot(a, b), 1e-6)
        out[k, ..., 0], out[k, ..., 1] = np.round(128 + 127 * a / n), np.round(128 + 127 * b / n)
    return out


def calcule(sortie='sortie', site='site', prec='precedent', now=None):
    E = json.load(open(f'{site}/evenement.json')); now = now or dt.datetime.now(dt.timezone.utc)
    if not E.get('id') or not D(E['actif'][0]) <= now <= D(E['actif'][1]): print('épisode : aucun en cours', flush=True); return None
    from PIL import Image
    P = json.load(open(f'{sortie}/previsions.json')); d0, d1 = D(E['debut']), D(E['fin']); C = creneaux(P, d0, d1)
    CO = json.load(open(f'{site}/communes.json')); LIT = set(json.load(open(f'{site}/littoral.json'))); par = {}
    for i, c in enumerate(CO): par.setdefault(c[2], []).append(i)
    VI = {v['id']: k for k, v in enumerate(P['villes'])}; VC = {}
    try:
        for v in json.load(open('villes.json')): VC[v['id']] = v
    except Exception: pass
    n, G = len(CO), np.zeros((len(CO), len(C)), 'u1'); DI = np.zeros((len(CO), len(C)), 'f4'); vu = np.zeros(n, bool); JG = (P.get('jours') or {}).get('g')
    # direction du vent (d'où il vient) des mêmes créneaux : colonne « a » heure par heure, ou celle du mélange des jours
    K = P['communes']; NH = P['heures']; nj, nt = len((P.get('jours') or {}).get('pas') or []), len((P.get('tend') or {}).get('pas') or []); cd = []
    try:
        oj = len(K['cles']) * NH + len(K['jcles']) * nj + len(K['tcles']) * nt + len(K['cles2']) * NH
        cd = [(K['cles'].index('a') * NH + c[4]) if c[3] == 'h' else (oj + K['jcles2'].index('a') * nj + c[4]) for c in C]
    except Exception as e: print('épisode : directions du vent absentes :', repr(e)[:120], flush=True)
    for d, ix in par.items():
        f = f'{sortie}/c/{d}.webp'
        if not os.path.exists(f): continue
        im = np.asarray(Image.open(f).convert('RGB'))[:, :, 0]
        if im.shape[0] != len(ix) + 1: print('épisode : fichier', d, 'inattendu', im.shape, flush=True); continue
        G[ix] = im[:len(ix), [c[2] for c in C]]; vu[ix] = True
        if cd: DI[ix] = im[:len(ix), cd] / 255. * 2 * np.pi
    for i, c in enumerate(CO):   # grandes villes : la série de leur page
        s = TP.slug(c[0]); k = VI.get(s); v = VC.get(s)
        if k is None or v is None or abs(v['la'] - c[3]) >= .15 or abs(v['lo'] - c[4]) >= .2: continue
        for q, (a, b, _, m, r) in enumerate(C):
            x = P['villes'][k]['g'][r] if m == 'h' else JG[k][r] if JG and k < len(JG) else None
            if x is not None: G[i, q] = min(255, int(round(x)))
    T = [(a, b) for a, b, *_ in C]; DV = directions(np.array([c[3] for c in CO])[vu], np.array([c[4] for c in CO])[vu], -np.sin(DI[vu]), -np.cos(DI[vu])) if vu.any() and C else np.zeros((0, GH // PD, GL // PD, 2), 'u1')
    # créneaux passés, repris de la publication précédente
    try:
        Z = np.load(f'{prec}/evt/etat.npz')
        if str(Z['id']) == E['id'] and Z['G'].shape[0] == n:
            lim = min([a for a, _ in T] or [d1]); av = [q for q, b in enumerate(Z['b']) if D(str(b)) <= lim]
            if av: DV = np.concatenate([Z['DV'][av] if 'DV' in Z and len(Z['DV']) == len(Z['b']) else np.repeat(DV[:1], len(av), 0), DV])
            if av: G = np.concatenate([Z['G'][:, av], G], 1); T = [(D(str(Z['a'][q])), D(str(Z['b'][q]))) for q in av] + T; print(f'épisode : {len(av)} créneaux passés gardés', flush=True)
    except FileNotFoundError: pass
    except Exception as e: print('épisode : créneaux passés illisibles :', repr(e)[:120], flush=True)
    if not T or not vu.any(): print('épisode : pas encore dans la prévision', flush=True); return None
    la, lo = np.array([c[3] for c in CO], 'f8'), np.array([c[4] for c in CO], 'f8')
    ty = [TP.type_lieu(c[2], c[3], c[4], c[6] if len(c) > 6 else None, LIT) for c in CO]; S = np.array([TP.SEUIL[t] for t in ty]); pop = np.array([c[5] or 0 for c in CO])
    mx, qm = G.max(1).astype(int), G.argmax(1); lo_, hi_ = mx.copy(), mx.copy(); four = False; PM = {}   # PM : rafale du jour selon chaque modèle
    try:   # ce que voit chaque modèle ce jour-là (modeles.par_modele, gx)
        import modeles as MO; X = (MO.PARMOD or {}).get('gx') or {}; nV = len(P['villes']); L = [np.asarray(v, 'f8')[nV:nV + n] for (jr, k), v in X.items() if jr == E['jour']]
        PM = {k: np.where(np.isfinite(v), np.clip(np.round(np.nan_to_num(v)), 0, 254), 255).astype('u1') for (jr, k), v in ((c, np.asarray(x, 'f8')[nV:nV + n]) for c, x in X.items() if c[0] == E['jour']) if len(v) == n}
        if len(L) >= 2 and all(len(x) == n for x in L):
            A = np.array(L)
            with np.errstate(all='ignore'):
                import warnings; warnings.simplefilter('ignore', RuntimeWarning); a, b = np.nanmin(A, 0), np.nanmax(A, 0)
            lo_ = np.where(np.isfinite(a), np.minimum(mx, np.round(a)), mx).astype(int); hi_ = np.where(np.isfinite(b), np.maximum(mx, np.round(b)), mx).astype(int); four = True
    except Exception as e: print('épisode : fourchette des modèles indisponible :', repr(e)[:150], flush=True)
    if not four:   # sinon celle de la publication précédente (jour entamé), élargie à la prévision du moment
        try: lo_, hi_ = np.minimum(Z['lo'], mx), np.maximum(Z['hi'], mx); four = bool(Z['four'])
        except Exception: pass
    try:   # jour entamé : un modèle que le nouveau calcul ne donne plus garde sa dernière valeur
        for k in [str(x) for x in Z['pmk']] if str(Z['id']) == E['id'] else []: PM.setdefault(k, Z['pm_' + k])
    except Exception: pass
    PM = {k: PM[k] for k in ('aro', 'arp', 'icon', 'ifs', 'gfs') if k in PM and len(PM[k]) == n}
    lieu = lambda i: [CO[i][0], CO[i][1], CO[i][2], round(la[i], 3), round(lo[i], 3), ty[i], int(mx[i]), int(qm[i]), int(lo_[i]), int(hi_[i])]
    deps, FO = {}, {}
    for d, ix in par.items():
        if d not in TP.REGION: continue
        ix = np.array(ix); g = G[ix]; s = S[ix][:, None]; A = (g >= s).mean(0); m = mx[ix]; k = ix[int(np.argmax(m))]
        # heures les plus fortes du département : moyenne des 20 % de communes les plus ventées, créneau par créneau
        fo = np.sort(g, 0)[-max(1, len(ix) // 5):].mean(0)
        FO[d] = fo
        deps[d] = dict(p2=plage(fo), r=TP.REGION[d], tot=len(ix), n=int((m >= S[ix]).sum()), n2=int((m >= S[ix] + 20).sum()), max=int(m.max()), med=int(np.median(m)), q=int(np.argmax(fo)),
                       p=[int(round(100 * x)) for x in A], h=[int(x) for x in g.max(0)], c=lieu(k), hi=int(np.percentile(hi_[ix], 95)))
    regs = {}   # heures les plus fortes de chaque région : moyenne de ses départements largement touchés
    for r_ in set(x['r'] for x in deps.values()):
        L = [FO[d] for d, x in deps.items() if x['r'] == r_ and x['n'] >= .3 * x['tot']]
        if L: regs[r_] = plage(np.mean(L, 0))
    # publications précédentes (au moins 3 h d'écart) : heures et rafale de chaque région, pour dire ce qui a changé depuis (page de la tempête, « Le point »)
    bref = lambda o: dict(maj=o['maj'], conc=o['conc'], max=max(o['fr']['max']), r={r_: [o['t'][a][0], o['t'][b][1], max(x['max'] for x in o['deps'].values() if x['r'] == r_)] for r_, (a, b) in o['regs'].items()})
    hist = []
    try:
        av = json.load(open(f'{prec}/evt/jour.json'))
        if av.get('id') == E['id']:
            hist = av.get('hist') or []
            if not hist or D(av['maj']) - D(hist[-1]['maj']) >= dt.timedelta(hours=3): hist.append(bref(av))
            hist = hist[-8:]
    except FileNotFoundError: pass
    except Exception as e: print('épisode : publications précédentes illisibles :', repr(e)[:120], flush=True)
    conc = np.where((mx >= S) & vu)[0]; tri = conc[np.argsort(-mx[conc], kind='stable')][:40]
    gv = [i for i in np.argsort(-pop, kind='stable')[:160] if vu[i]]
    ev = f'{sortie}/evt'; os.makedirs(ev, exist_ok=True)
    Image.fromarray(np.repeat(grille(la[vu], lo[vu], G[vu])[..., None], 3, 2)).save(f'{ev}/g.webp', 'WEBP', lossless=True, quality=100, method=5)
    Image.fromarray(np.dstack([DV.reshape(-1, GL // PD, 2), np.full((len(DV) * (GH // PD), GL // PD, 1), 128, 'u1')])).save(f'{ev}/d.webp', 'WEBP', lossless=True, quality=100, method=5)
    o = dict(id=E['id'], nom=E['nom'], jour=E['jour'], maj=iso(now), run=P['run'], jrun=(P.get('jours') or {}).get('run'), collecte=P.get('collecte'), four=four, mods=list(PM), hist=hist,
             t=[[iso(a), iso(b)] for a, b in T], grille=dict(f='g.webp', w=GL, h=GH, lon=LON, lat=LAT, df='d.webp', dw=GL // PD, dh=GH // PD), seuils=TP.SEUIL, communes=int(vu.sum()), conc=int(len(conc)),
             fr=dict(p2=plage(((G >= S[:, None]) & vu[:, None]).sum(0), .6), n=[int(((G[:, k] >= S) & vu).sum()) for k in range(len(T))], max=[int(x) for x in G.max(0)]), deps=deps, regs=regs, lieux=[lieu(i) for i in tri], villes=[lieu(i) + [int(pop[i])] for i in gv])
    json.dump(o, open(f'{ev}/jour.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    # bandeau du site : départements touchés (au moins une commune sur dix en vent fort, les mêmes que la liste de la page), rafale maximale et heures les plus fortes
    json.dump(dict(id=E['id'], maj=iso(now), d={d: [x['max'], iso(T[x['p2'][0]][0]), iso(T[x['p2'][1]][1])] for d, x in deps.items() if x['n'] >= .1 * x['tot']}), open(f'{ev}/bandeau.json', 'w'), separators=(',', ':'))
    json.dump({d: [b64(mx[ix]), b64(qm[ix]), b64(lo_[ix]), b64(hi_[ix])] for d, ix in par.items()}, open(f'{ev}/v.json', 'w'), separators=(',', ':'))
    json.dump(dict(id=E['id'], maj=iso(now), jour=E['jour'], mods=list(PM), d={d: [b64(PM[k][ix]) for k in PM] for d, ix in par.items()}), open(f'{ev}/mod.json', 'w'), separators=(',', ':'))
    os.makedirs(f'{ev}/h', exist_ok=True)   # rafale de chaque commune à chaque créneau (octets : communes du département x créneaux) : graphique du lieu, heures déjà passées comprises
    for d, ix in par.items(): open(f'{ev}/h/{d}.bin', 'wb').write(np.ascontiguousarray(G[np.array(ix)]).astype('u1').tobytes())
    np.savez_compressed(f'{ev}/etat.npz', pmk=np.array(list(PM), 'U8'), **{'pm_' + k: v for k, v in PM.items()}, id=E['id'], G=G, a=[iso(a) for a, _ in T], b=[iso(b) for _, b in T], lo=lo_, hi=hi_, four=four, DV=DV)
    print(f"épisode {E['id']} : {len(T)} créneaux, {len(conc)} communes au seuil, {sum(x['n'] >= .3 * x['tot'] for x in deps.values())} départements touchés, max {mx.max()} km/h" + ('' if four else ', sans fourchette'), flush=True)
    return o


if __name__ == '__main__':
    import sys; calcule(*sys.argv[1:])
