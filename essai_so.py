"""Essai jetable : carte du soleil en montagne (neige_monde.soleil_montagne) avec les vraies données du jour."""
import sys, json, os, time
sys.path.insert(0, 'outils'); import neige_monde as NM
log = lambda *a: print(*a, flush=True)
ST = json.load(open('stations3d.json')); t = time.time()
o = NM.soleil_montagne('sortie', 'cache', log, ST)
log('durée', round(time.time() - t), 's')
if o:
    f = o.pop('fichiers'); J = json.load(open('jour_neige.json')); J['carte_fr']['soleil'] = o
    json.dump(J, open('sortie/jour.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(o, open('sortie/soleil.json', 'w'), ensure_ascii=False, indent=1)
    for s in ST[:43]: log(f"{s['n']:24s} haut {s['h']} bas {s['b']} :", ' '.join(f"{a:.1f}/{b:.1f}" for a, b in o['stations'].get(s['id'], [])))
