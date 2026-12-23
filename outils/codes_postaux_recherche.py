"""Recherche par code postal (Raph, 23/12) : outils/codes_postaux.json (La Poste) -> site/complements/postal/<2 premiers chiffres>.json.
Chaque fichier : {code postal: [INSEE, ...]}, communes de site/communes.json seulement, la plus peuplée d'abord. Lu par Find (app.js) dès 3 chiffres tapés.
  python outils/codes_postaux_recherche.py     à relancer quand communes.json ou codes_postaux.json change"""
import json, os
from collections import defaultdict
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
lit = lambda *f: json.load(open(os.path.join(R, *f), encoding='utf-8'))
CPS, pop = lit('outils', 'codes_postaux.json')['codes'], {c[1]: c[5] or 0 for c in lit('site', 'communes.json')}
F = defaultdict(lambda: defaultdict(list))
for insee in sorted((i for i in CPS if i in pop), key=lambda i: (-pop[i], i)):
    for cp in CPS[insee]:
        F[cp[:2]][cp].append(insee)
D = os.path.join(R, 'site', 'complements', 'postal')
os.makedirs(D, exist_ok=True)
for k, o in F.items():
    json.dump(dict(sorted(o.items())), open(os.path.join(D, k + '.json'), 'w', encoding='utf-8'), separators=(',', ':'))
print(len(F), 'fichiers,', sum(map(len, F.values())), 'codes postaux')
