"""Résumé lisible d'un audit (sortie de audit.js) : python3 rapport.py <audit.json> [--md]
Pour chaque contrôle : nombre de cas, part des créneaux (heures AROME, créneaux des jours ou jours), répartition par horizon et source, 3 exemples."""
import json, sys
d = json.load(open(sys.argv[1]))
T = d['tot']
print(f"Prévision : AROME {d['run']} ; mélange des jours {d['jours_run']} ; collecte {d['collecte']} ; vue à {d['maintenant']}")
print(f"Lieux : {T['lieux']} ; heures AROME : {T['heures']} (dont {T['heuresP']} avec >= 0,1 mm) ; créneaux des jours : {T['creneaux']} "
      f"(dont {T['creneauxP']} avec >= 0,2 mm) ; jours : {T['jours']} ; erreurs : {T['erreurs']}")
if d.get('erreurs'): print('  erreurs :', d['erreurs'])
base = {'H': ('heures', T['heures'], T['heuresP']), 'J': ('créneaux', T['creneaux'], T['creneauxP']), 'D': ('jours', T['jours'], None)}
for k, v in d['cas'].items():
    nb, tout, pluie = base[k[0]]
    p = f"{100 * v['n'] / tout:.2f} % des {nb}" + (f", {100 * v['n'] / pluie:.2f} % des {nb} pluvieux" if pluie and any(w in k for w in ('neige', 'pluie', 'mêlée', 'mm', 'limite', 'picto')) else '')
    print(f"\n{v['n']:>7}  {k}  ({p})")
    print('         répartition :', ', '.join(f"{a} {b}" for a, b in sorted(v.get('par', {}).items(), key=lambda x: -x[1])))
    for e in v['ex']: print('         ex.', json.dumps(e, ensure_ascii=False))
