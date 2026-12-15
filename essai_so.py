"""Essai jetable : carte du soleil en montagne (neige_monde.soleil_montagne) avec les vraies données du jour."""
import sys, json, os, time
sys.path.insert(0, 'outils'); import neige_monde as NM
log = lambda *a: print(*a, flush=True)
ST = json.load(open('stations3d.json')); t = time.time(); D = {}
o = NM.soleil_montagne('sortie', 'cache', log, ST, diag=D)
log('durée', round(time.time() - t), 's')
if o:
    f = o.pop('fichiers'); J = json.load(open('jour_neige.json')); J['carte_fr']['soleil'] = o
    json.dump(J, open('sortie/jour.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(o, open('sortie/soleil.json', 'w'), ensure_ascii=False, indent=1)
    for s in ST[:43]: log(f"{s['n']:24s} haut {s['h']} bas {s['b']} :", ' '.join(f"{a:.1f}/{b:.1f}" for a, b in o['stations'].get(s['id'], [])))
# comparaison : les mêmes jours avec IFS seul (réglage vérifié sur 150 stations dans collecte.py) et ICON-EU seul
for nom, F in (('ifs', {k: ['ifs'] for k in range(1, 5)}), ('eu', {1: ['icon-eu']})):
    os.makedirs(f'sortie/{nom}', exist_ok=True); oo = NM.soleil_montagne(f'sortie/{nom}', 'cache', log, ST, force=F)
    for f in os.listdir(f'sortie/{nom}'): os.remove(os.path.join(f'sortie/{nom}', f))
    if not oo or not o: continue
    import numpy as np
    for k in range(1, 5):
        a = np.array([o['stations'][s['id']][k - 1] for s in ST if s['id'] in o['stations']]); b = np.array([oo['stations'][s['id']][k - 1] for s in ST if s['id'] in oo['stations']])
        if len(a) != len(b) or k > len(oo['jours']): continue
        log(f"COMPARAISON jour {k} {o['jours'][k-1]['src']} contre {nom} : haut moy. {a[:,0].mean():.1f} h contre {b[:,0].mean():.1f} h, écart moyen {np.abs(a[:,0]-b[:,0]).mean():.1f} h, corrélation {np.corrcoef(a[:,0], b[:,0])[0,1]:.2f} ; bas {a[:,1].mean():.1f} contre {b[:,1].mean():.1f}")
# aujourd'hui (essai de la mer de nuages : ICON-D2 en voit une ce matin)
os.makedirs('sortie/auj', exist_ok=True); D0 = {}
o0 = NM.soleil_montagne('sortie/auj', 'cache', log, ST, diag=D0, debut=0)
with open('sortie/profils.txt', 'w') as fh:
    for nom, DD in (('à partir de demain', D), ("à partir d'aujourd'hui", D0)):
        fh.write(f'==== {nom}\n')
        for j, M in DD.items():
            for m, P in M.items(): fh.write(f"{j} {m:15s} " + ' '.join(f'{z}:{f:.2f}' for z, f, n in P if n >= 30) + '\n')
for f in os.listdir('sortie/auj'):
    if f.endswith('_zoom.webp') or (f.startswith('FR_so_J') and f not in ('FR_so_J1.webp', 'FR_so_J2.webp')): os.remove(os.path.join('sortie/auj', f))
