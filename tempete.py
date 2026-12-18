"""Coup de vent et tempête : résumé des rafales prévues pour la page Tempête du site (sortie/tempete.json).

Lu par site/app.js (page #tempete). Calculé à la fin de la collecte, d'après ce que le site affiche déjà : les rafales heure par heure
de chaque commune (sortie/c/<dép>.webp, colonne « g » de previsions.json) et, pour les grandes villes du site, leur propre série
(previsions.json « villes », la même que leur page). Aucune autre source : pas de chiffre que le tableau d'un lieu n'affiche pas.

Seuil « vent fort » propre à chaque lieu (mêmes valeurs que TP_SEUIL dans site/app.js, vérifiées par outils/tempete_test.js) :
  - intérieur (plaines, collines, villages sous 1 500 m) : 80 km/h ;
  - littoral (à moins de 5 km de la mer et sous 200 m, site/littoral.json) : 90 km/h ;
  - Sud venté (mistral, tramontane, Corse : Aude, Bouches-du-Rhône, Gard, Hérault, Pyrénées-Orientales, Vaucluse, Corse) : 90 km/h ;
  - montagne (1 500 m et plus) : 110 km/h.
Un lieu est « concerné » quand ses rafales atteignent son seuil au moins 2 heures dans les 48 h qui viennent (TP_H) ;
au seuil + 20 km/h : coup de vent ; au seuil + 40 km/h : tempête.

Index des séries : i = 0 … heures - 1, l'heure affichée par le site est run + i h (même convention que serie() dans app.js).
Fenêtre de 48 h : elle commence à l'heure de la consultation ; les comptes par département sont donc donnés pour chaque début possible
(nc[d] = communes concernées si la fenêtre commence à l'index d, d = 0 … ND - 1).
"""
import json, math, os, re, sys, unicodedata
import numpy as np

SEUIL = {'interieur': 80, 'littoral': 90, 'sud': 90, 'montagne': 110}
SUD = {'11', '13', '30', '34', '66', '84', '2A', '2B'}
H_MIN, FEN, ND, NLIEUX = 2, 48, 12, 250
REGION = {}
for r, L in {'Auvergne-Rhône-Alpes': '01 03 07 15 26 38 42 43 63 69 73 74', 'Bourgogne-Franche-Comté': '21 25 39 58 70 71 89 90',
             'Bretagne': '22 29 35 56', 'Centre-Val de Loire': '18 28 36 37 41 45', 'Corse': '2A 2B', 'Grand Est': '08 10 51 52 54 55 57 67 68 88',
             'Hauts-de-France': '02 59 60 62 80', 'Île-de-France': '75 77 78 91 92 93 94 95', 'Normandie': '14 27 50 61 76',
             'Nouvelle-Aquitaine': '16 17 19 23 24 33 40 47 64 79 86 87', 'Occitanie': '09 11 12 30 31 32 34 46 48 65 66 81 82',
             'Pays de la Loire': '44 49 53 72 85', 'Provence-Alpes-Côte d’Azur': '04 05 06 13 83 84'}.items():
    for d in L.split(): REGION[d] = r


def slug(s):   # comme slug() de app.js
    return re.sub(r'[^a-z0-9]+', '-', ''.join(c for c in unicodedata.normalize('NFD', s) if not 0x300 <= ord(c) <= 0x36F).lower())


def case(la, lo): return f'{math.floor(la / .04 + .5)}_{math.floor(lo / .04 + .5)}'   # comme Math.round de app.js (surMer)


def type_lieu(dep, la, lo, z, LIT):
    if z is not None and z >= 1500: return 'montagne'
    if case(la, lo) in LIT: return 'littoral'
    if dep in SUD: return 'sud'
    return 'interieur'


def niveau(m, s): return 3 if m >= s + 40 else 2 if m >= s + 20 else 1 if m >= s else 0


def calcule(sortie='sortie', site='site'):
    P = json.load(open(f'{sortie}/previsions.json')); NH = P['heures']; CC = P['communes']['cles']; gi = CC.index('g')
    CO = json.load(open(f'{site}/communes.json')); LIT = set(json.load(open(f'{site}/littoral.json')))
    # grandes villes du site : leur page lit la série de previsions.json (enVille : même nom et même département qu'une commune)
    VL = {v['id']: v for v in P['villes']}; VC = {}
    try:
        for v in json.load(open('villes.json')): VC[v['id']] = v
    except Exception: pass
    from PIL import Image
    par = {}
    for c in CO: par.setdefault(c[2], []).append(c)
    lignes, deps = [], {}
    for d, cs in par.items():
        f = f'{sortie}/c/{d}.webp'
        if not os.path.exists(f): continue
        im = np.asarray(Image.open(f).convert('RGB'))[:, :, 0]
        if im.shape[0] != len(cs) + 1 or im.shape[1] < (gi + 1) * NH: print('tempête : fichier', d, 'inattendu', im.shape, flush=True); continue
        G = im[:len(cs), gi * NH:(gi + 1) * NH].astype('i4')
        for k, c in enumerate(cs):
            n, ins, dp, la, lo, pop = c[:6]; z = c[6] if len(c) > 6 else None; g = G[k]
            v = VL.get(slug(n)); vc = VC.get(slug(n))
            if v is not None and vc is not None and abs(vc['la'] - la) < .15 and abs(vc['lo'] - lo) < .2 and len(v.get('g') or []) == NH: g = np.array(v['g'], 'i4')
            t = type_lieu(dp, la, lo, z, LIT); lignes.append((n, ins, dp, la, lo, t, z, pop or 0, g))
    if not lignes: print('tempête : aucune commune lue, rien d’écrit', flush=True); return None
    S = np.array([SEUIL[l[5]] for l in lignes]); G = np.stack([l[8] for l in lignes]); A = G >= S[:, None]   # au seuil, heure par heure
    dep = np.array([l[2] for l in lignes]); nd = min(ND, max(1, NH - H_MIN))
    # communes concernées selon le début de la fenêtre (index d) : au moins H_MIN heures au seuil dans [d, d + 48)
    C = np.stack([A[:, d:d + FEN].sum(1) >= H_MIN for d in range(nd)], 1)
    for d in sorted(set(dep)):
        m = dep == d
        deps[d] = {'r': REGION.get(d, ''), 'tot': int(m.sum()), 'max': G[m].max(0).tolist(), 'n': A[m].sum(0).tolist(), 'nc': C[m].sum(0).tolist()}
    exc = (G - S[:, None]).max(1); mx = G.max(1)
    ix = list(np.argsort(-exc, kind='stable')[:NLIEUX]) + list(np.argsort(-mx, kind='stable')[:50]); vus, L = set(), []
    for i in ix:
        if i in vus: continue
        vus.add(i); n, ins, dp, la, lo, t, z, pop, g = lignes[i]
        L.append([n, ins, dp, round(la, 4), round(lo, 4), t, None if z is None else int(z), int(pop), g.tolist()])
    o = dict(run=P['run'], heures=NH, seuils=SEUIL, sud=sorted(SUD), h_min=H_MIN, fenetre=FEN, n=len(lignes),
             fr=dict(n=A.sum(0).tolist(), max=G.max(0).tolist()), deps=deps, lieux=L,
             source='Rafales prévues par Embellie (AROME et modèles mélangés), les mêmes que le tableau heure par heure de chaque lieu')
    json.dump(o, open(f'{sortie}/tempete.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    c0 = int(C[:, min(1, nd - 1)].sum())
    print(f'tempête : {len(lignes)} communes, {c0} concernées (fenêtre dès +1 h), rafale max {int(G[:, 1:].max())} km/h', flush=True)
    return o


if __name__ == '__main__':
    calcule(*sys.argv[1:])
