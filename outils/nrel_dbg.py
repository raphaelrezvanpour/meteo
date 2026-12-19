"""Essai NREL : détail au point (limite pluie-neige, relief, part de neige du modèle) (ne publie rien)."""
import subprocess, sys, os, json, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
O = os.path.dirname(os.path.abspath(__file__)); mod = sys.argv[1]; H = [48, 54, 60, 66, 72]
open(f'{O}/cartes_modeles_src_{mod}t.py', 'w').write(open(f'{O}/cartes_modeles_src_{mod}.py').read() + f"\n_e0 = echeances\ndef echeances(*a, **k): return [h for h in _e0(*a, **k) if h in {H}]\n")
subprocess.run([sys.executable, f'{O}/cartes_modeles_multi.py', mod + 't', '--sortie', 'champs'], check=True, capture_output=True)
M = json.load(open('champs/mesures.json')); G = M['grilles']['fin']; print(G)
HA = np.load(f'{O}/cartes_modeles_relief_h.npz')['h'].astype('f4'); HA[HA > 9000] = 0
rel = lambda la, lo: float(map_coordinates(HA, [[(55.4 - la) / .05], [(lo + 12) / .05]], order=1)[0])
P = {'Chamonix-pt': (45.8, 6.95), 'Le Puy-pt': (45.05, 3.95), 'Grenoble-pt': (45.3, 5.7), 'Mont-Dore-pt': (45.55, 2.7), 'Besse': (45.51, 2.93)}
for h in H[1:]:
    d = np.load(f'champs/h{h:02d}.npz'); print('---', h, sorted(d.keys()))
    for n, (la, lo) in P.items():
        j = round((G['la0'] - la) / G['dla']) if not G.get('jpos') else round((la - G['la0']) / G['dla']); i = round((lo - G['lo0']) / G['dlo'])
        g = lambda k: float(d[k][j, i]) if k in d else None
        print(f"  {n}: tp {g('htp')} sn {g('hsn')} gr {g('hgr')} lpn {g('lpn')} iso0 {g('iso0')} t2 {g('t2') and g('t2')/100} relief_pt {rel(la, lo):.0f} relief_lisse25km {float(gaussian_filter(HA, 2.5)[round((55.4 - la) / .05), round((lo + 12) / .05)]):.0f}")
