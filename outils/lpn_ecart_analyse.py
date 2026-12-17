"""Écart iso 0 − « Neige dès » (Heure par heure) mesuré par outils/lpn_ecart_mesure.js (18/12) : distribution, cas > 500 / > 600 m, conditions ;
puis essai « en aveugle » des replis à l'heure voisine et écart d'AROME à la même heure selon l'humidité et la pluie (réglage de GXI).
Lancer : python3 outils/lpn_ecart_analyse.py <mesure.json>"""
import json, sys, collections
import numpy as np
f = sys.argv[1]; X = json.load(open(f))
E = [x for x in X if x['iso'] is not None and x['ln'] is not None]
g = np.array([x['iso'] - x['ln'] for x in E])
print(f, ':', len(X), 'heures pluvieuses,', len(E), 'avec iso 0 et Neige dès ;', len({x['id'] for x in E}), 'communes')
print('écart iso 0 − neige dès : médiane', int(np.median(g)), 'quartiles', [int(v) for v in np.percentile(g, [25, 75])], 'p95', int(np.percentile(g, 95)), 'max', int(g.max()), 'min', int(g.min()))
for s in (300, 400, 500, 600): print(f'  > {s} m :', int((g > s).sum()), f'({100 * (g > s).mean():.1f} %)')
h = collections.Counter(int(v // 100 * 100) for v in g); print('  histogramme (tranches de 100 m) :', dict(sorted(h.items())))
def src(x):
    R = x['R']
    if R is None: return 'estimation iso 0'
    if R.get('pi'): return 'AROME-PI'
    return 'AROME même heure' if R['d'] == 0 else f'AROME heure voisine ±{abs(R["d"])} h'
by = collections.defaultdict(list)
for x, v in zip(E, g): by[src(x)].append(v)
print('par source :')
for k, v in sorted(by.items()): v = np.array(v); print(f'  {k:26s} n={len(v):5d} médiane {int(np.median(v)):4d}  p95 {int(np.percentile(v, 95)):4d}  >500 : {int((v > 500).sum()):4d}  >600 : {int((v > 600).sum()):4d}')
big = [(x, v) for x, v in zip(E, g) if v > 500]
if big:
    print('cas > 500 m : source', dict(collections.Counter(src(x) for x, _ in big)))
    print('  code de la carte AROME à l’heure (254 : pluie jusqu’aux sommets, 255 : rien autour) :', dict(collections.Counter(str(x['cd']['0']) if x['cd']['0'] in (254, 255) else 'valeur' for x, _ in big)))
    print('  pluie médiane', round(float(np.median([x['r'] for x, _ in big])), 1), 'mm/h ; humidité médiane', int(np.median([x['hu'] for x, _ in big])), '% ; température médiane', round(float(np.median([x['t'] for x, _ in big])), 1), '°C')
    print('  communes', len({x['id'] for x, _ in big}), '; heures (locales)', dict(sorted(collections.Counter(f"{x['j']}/{x['hl']}h" for x, _ in big).items(), key=lambda kv: -kv[1])[:12]))
    for x, v in sorted(big, key=lambda t: -t[1])[:8]: print('   ', x['n'], x['dep'], f"{x['j']}/{x['hl']}h", 'iso', x['iso'], 'neige dès', x['ln'], 'écart', v, src(x), 'pluie', x['r'], 'HR', x['hu'], 'T', round(x['t'], 1))

# essai en aveugle des replis : aux heures où la carte AROME donne la limite (z70), on la cache et on la prédit depuis l'heure voisine (à 1 h, puis
# à 2 h), déplacée d'une part alpha de la variation de l'iso 0 du lieu entre les deux heures (alpha = 0 : l'ancien repli, valeur telle quelle) ;
# erreur = prédiction − vraie valeur d'AROME. Et l'estimation iso 0 − 300 / 375 m (LNE) pour comparer.
ZK = {-2: 'z0m2', -1: 'z0p', 0: 'z0', 1: 'z0n', 2: 'z0p2'}
LNE = lambda r: 375 if r >= 1 else 300
print('\nessai en aveugle des replis (limite d’AROME de l’heure cachée, prédite depuis l’heure voisine ; erreur = prédiction − vraie valeur) :')
for D in (1, 2):
    rows = []
    for x in X:
        R = x['R']; v0 = x['nb'].get('0')
        if not R or R.get('pi') or v0 is None or x.get('z0') is None: continue
        for d in (D, -D):
            vn = x['nb'].get(str(d)); zn = x.get(ZK[d])
            if vn is None or zn is None: continue
            rows.append((vn, x['z0'] - zn, v0, x['z0'] - LNE(x['r']))); break
    if not rows: continue
    a_ = np.array(rows, float); vn, di, v0, es = a_.T; big = abs(di) >= 150
    print(f'  ±{D} h : {len(a_)} heures (dont {int(big.sum())} où l’iso 0 bouge d’au moins 150 m) ; pente Δlimite / Δiso 0 : {np.polyfit(di, v0 - vn, 1)[0]:.2f}')
    for nom, p_ in [(f'voisine + {al:.2f} x Δiso 0', vn + al * di) for al in (0, .25, .5, .75, 1)] + [('iso 0 − 300 / 375 m', es)]:
        e = p_ - v0; print(f'    {nom:24s} écart absolu médian {np.median(abs(e)):4.0f} m, moyen {np.mean(abs(e)):4.0f} m, biais {np.median(e):+5.0f} m'
                          + (f' | iso 0 qui bouge : médian {np.median(abs(e[big])):4.0f} m, biais {np.median(e[big]):+5.0f} m' if big.any() else ''))

A = [x for x in X if x['R'] and not x['R'].get('pi') and x['R']['d'] == 0 and x.get('z0') is not None]
if A:
    g = np.array([x['z0'] - (x['nb']['0'] if x['nb'].get('0') is not None else x['R']['v']) for x in A]); hu = np.array([x['hu'] for x in A]); r = np.array([x['r'] for x in A])
    print('\nécart iso 0 − limite brute d’AROME à la même heure (n =', len(A), ') : médiane', int(np.median(g)))
    for nom, m in (('humidité >= 70 % et pluie < 4 mm/h', (hu >= 70) & (r < 4)), ('humidité < 70 % ou pluie >= 4 mm/h', (hu < 70) | (r >= 4))):
        if m.sum(): v = g[m]; print(f'  {nom:36s} n={m.sum():5d}  médiane {int(np.median(v)):4d}  p95 {int(np.percentile(v, 95)):4d}  p99 {int(np.percentile(v, 99)):4d}')
