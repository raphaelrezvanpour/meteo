"""Essai NREL : rendu des cartes GFS (et IFS) avec la part de neige au relief réel, comparé au rendu actuel (ne publie rien)."""
import subprocess, sys, os, json, struct, io, base64, time
import numpy as np
from PIL import Image
mod = sys.argv[1] if len(sys.argv) > 1 else 'gfs'; H = [48, 54, 60, 66, 72]; O = os.path.dirname(os.path.abspath(__file__))
src = open(f'{O}/cartes_modeles_src_{mod}.py').read() + f"\n_e0 = echeances\ndef echeances(*a, **k): return [h for h in _e0(*a, **k) if h in {H}]\n"
open(f'{O}/cartes_modeles_src_{mod}t.py', 'w').write(src)
t = time.time(); subprocess.run([sys.executable, f'{O}/cartes_modeles_multi.py', mod + 't', '--sortie', 'champs'], check=True); print('champs', round(time.time() - t), 's')
for v, s in (('A', 'cartes_modeles_rendu.py'), ('B', 'cartes_modeles_rendu_nrel.py')):
    t = time.time(); r = subprocess.run([sys.executable, f'{O}/{s}', 'champs', f'pub{v}'], capture_output=True, text=True); print(v, 'rendu', round(time.time() - t), 's', r.returncode, r.stderr[-1500:])
ix = json.load(open('pubA/index.json')); vv = ix['valeurs']; nl, no, pas = vv['nlat'], vv['nlon'], vv['pas']; lo0, lo1, la0, la1 = ix['fenetre']
V = {'Marseille': (43.30, 5.37), 'Lyon': (45.76, 4.84), 'Valence': (44.93, 4.89), 'Grenoble': (45.19, 5.72), 'Chamonix': (45.92, 6.87), 'Le Puy': (45.04, 3.88), 'Clermont': (45.78, 3.08), 'Besse (1000 m)': (45.51, 2.93), 'Mont-Dore (1050)': (45.58, 2.81), 'Font-Romeu': (42.50, 2.04), 'Dijon': (47.32, 5.04), 'Saint-Étienne': (45.44, 4.39)}
for h in H[1:]:
    print(f'--- +{h} h (pluie | neige mm, A = actuel, B = relief réel)')
    for n, (la, lo) in V.items():
        k = round((la1 - la) / pas) * no + round((lo - lo0) / pas); o = []
        for v in 'AB':
            P = np.fromfile(f'pub{v}/val_precip_h{h:02d}.bin', '<i2').reshape(4, -1); o.append(f'{P[0, k]/10:.1f} dont neige {P[1, k]/10:.1f}')
        print(f'  {n:18s} A {o[0]:22s} B {o[1]}')
    for v in 'AB':
        P = np.fromfile(f'pub{v}/val_precip_h{h:02d}.bin', '<i2').reshape(4, -1); print(f'  {v} : mailles avec neige >= 0,3 mm : {(P[1] >= 3).sum()}, neige totale {P[1].sum()/10:.0f}')
for v in 'AB':
    for nom in ('precip_h66', 'neige_h66'):
        b = io.BytesIO(); Image.open(f'pub{v}/{nom}.webp').convert('RGB').save(b, 'JPEG', quality=60); s = base64.b64encode(b.getvalue()).decode()
        for k in range(0, len(s), 3000): print(f'CAP {v}_{nom} {k // 3000:04d} {s[k:k + 3000]}', flush=True)
print('fichiers B', len(os.listdir('pubB')), 'A', len(os.listdir('pubA')), sorted(set(os.listdir('pubA')) ^ set(os.listdir('pubB')))[:10])
