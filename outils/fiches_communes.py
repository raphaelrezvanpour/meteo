"""Communes françaises par département, pour l'ouverture du site : site/communes.json (1,8 Mo, 770 ko compressés) -> site/seo/com/<dép>.json (~10 ko compressés).
Une page de commune n'a besoin que de sa commune (31/12, Raph : le site met 3,7 s à s'afficher sur téléphone) ; la liste complète n'est lue que par la recherche, la
position GPS ou un sommet. Lu par fiches() (site/app.js) et demandé d'avance par site/index.html.
  <dép>.json    {"n": communes de communes.json, "c": [[rang dans communes.json, montagne 0/1, nom, insee, dép., lat, lon, pop, alt], …]}   ligne = ligne de d/c/<dép>.webp
  grandes.json  même format, communes de 50 000 habitants et plus (ville devinée par l'adresse IP), avec leur ligne dans leur département à la fin
montagne : une commune à 900 m ou plus à moins de 20 km (mont7, app.js), calculé d'ici.
  python outils/fiches_communes.py            écrit
  python outils/fiches_communes.py --verif    vérifie seulement (code 1 si désaccord)
À relancer quand communes.json change (outils/altitudes.py, outils/communes.py)."""
import json, math, os, sys
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); SITE = os.path.join(ICI, 'site'); DOS = os.path.join(SITE, 'seo', 'com')
C = json.load(open(os.path.join(SITE, 'communes.json'), encoding='utf-8'))
def dkm(a, b, c, d): x = (d - b) * math.cos((a + c) * math.pi / 360); return 111.2 * math.hypot(c - a, x)
H = [(c[3], c[4]) for c in C if len(c) > 6 and c[6] is not None and c[6] >= 900]
def mont(c): return int(any(abs(la - c[3]) < .2 and dkm(c[3], c[4], la, lo) < 20 for la, lo in H))
par, gr = {}, []
for i, c in enumerate(C):
    assert len(c) <= 7, c
    L = par.setdefault(c[2], []); e = [i, mont(c)] + c; L.append(e)
    if (c[5] or 0) >= 50000: gr.append(e + [None] * (9 - len(e)) + [len(L) - 1])
F = {d.lower(): {'n': len(C), 'c': L} for d, L in par.items()}; F['grandes'] = {'n': len(C), 'c': gr}
T = {k: json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in F.items()}
if '--verif' in sys.argv:
    ko = [k for k, t in T.items() if not os.path.exists(p := os.path.join(DOS, k + '.json')) or open(p, encoding='utf-8').read() != t] + [f for f in os.listdir(DOS) if f[:-5] not in T]
    print('à jour' if not ko else f'en désaccord : {ko}'); sys.exit(bool(ko))
os.makedirs(DOS, exist_ok=True)
for k, t in T.items(): open(os.path.join(DOS, k + '.json'), 'w', encoding='utf-8').write(t)
print(len(T), 'fichiers,', sum(map(len, T.values())) // 1024, 'ko')
