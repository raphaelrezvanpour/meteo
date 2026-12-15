"""Essai jetable : neige fraîche (avec cumul aux stations) et soleil, grilles de valeurs du survol ; sortie pour les captures."""
import sys, json, os, time
sys.path.insert(0, 'outils'); import neige_monde as NM
log = lambda *a: print(*a, flush=True)
ST = json.load(open('stations3d.json')); J = json.load(open('jour_neige.json'))
t = time.time(); NF = NM.neige_fraiche('sortie', 'cache', log, [(s['la'], s['lo'], s['h']) for s in ST]); log('neige fraîche', round(time.time() - t), 's')
P = NF.pop('_points'); NF['stations'] = {s['id']: [p[i] for p in P] for i, s in enumerate(ST)}; NF.pop('fichiers')
t = time.time(); SO = NM.soleil_montagne('sortie', 'cache', log, ST); log('soleil', round(time.time() - t), 's'); SO.pop('fichiers')
J['carte_fr']['avenir'] = NF; J['carte_fr']['soleil'] = SO
json.dump(J, open('sortie/jour.json', 'w'), ensure_ascii=False, separators=(',', ':'))
log('jour.json', os.path.getsize('sortie/jour.json'), 'octets ; stations neige', len(json.dumps(NF['stations'], separators=(',', ':'))))
for f in sorted(os.listdir('sortie')):
    if f.endswith('.png'): log('  ', f, os.path.getsize('sortie/' + f))
log('Chamonix neige par jour', NF['stations']['chamonix'], 'Isola', NF['stations'].get('isola-2000') or NF['stations'].get('isola2000'))
