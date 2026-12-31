"""Archive de la limite pluie-neige de chaque modèle aux stations (31/12, Raph) : pour savoir si l'accord des modèles annonce mieux la neige que la seule part de
neige d'AROME (Saint-Pierre-de-Chartreuse, 31/12 à 19 h : les cinq limites étaient sous le village, le texte disait « pluie et neige »).
Lit les cartes qui viennent d'être calculées (cartes-modeles.yml, avant publication) et garde, aux stations de 100 à 2 500 m, jusqu'à +24 h : limite pluie-neige,
iso 0, température des isolignes, pluie, neige et grésil de l'heure (ou des 3 h). Un petit fichier par run et par modèle, branche « limites ». Rien d'autre ne le lit.
S'arrête tout seul le 25/01/2027 (FIN). Usage : python outils/limites_neige.py <dossier des modèles> <stations.csv> <sortie>"""
import datetime as dt, glob, json, os, re, sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
FIN = dt.date(2027, 1, 25)
MODS = ('arome', 'arpege', 'icon', 'ifs', 'gfs')

def stations(f):
    L = []
    for l in open(f, encoding='utf-8').read().splitlines()[1:]:
        c = l.split(';')
        try: L.append((c[0], float(c[3]), float(c[4]), float(c[5])))
        except (IndexError, ValueError): pass
    return [s for s in L if 41 < s[1] < 51.5 and -5.5 < s[2] < 9.8 and 100 <= s[3] <= 2500]

def modele(d, S):
    ix = json.load(open(f'{d}/index.json')); g = ix['iso']; la, lo = (np.array([s[k] for s in S]) for k in (1, 2)); LO0, LO1, LA0, LA1 = ix['fenetre']
    E = [h for h in ix['echeances'] if h <= 24]; o = {}
    R, C = (LA1 - la) / g['pas'], (lo - LO0) / g['pas']
    for n in ('lpn', 'iso0', 't2m'):
        f, dec = g['champs'][n]; A = np.full((len(E), len(S)), np.nan, 'f4')
        for k, h in enumerate(E):
            p = f'{d}/iso_{n}_h{h:02d}.bin'
            if os.path.exists(p): A[k] = map_coordinates(np.fromfile(p, '<i2').astype('f4').reshape(g['nlat'], g['nlon']) / f + dec, [R, C], order=1)
        o[n] = np.nan_to_num(np.round(A * (10 if n == 't2m' else 1)), nan=-32768).astype('i2')   # t2m : dixièmes ; -32768 : absent
    my = lambda l: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(l) / 2))); P = np.zeros((3, len(E), len(S)), 'f4') - 1
    for k, h in enumerate(E):
        p = f'{d}/pcum_h{h:02d}.webp'
        if not os.path.exists(p): continue
        v = (np.exp(np.asarray(Image.open(p)).astype('f4') / 255 * np.log(401)) - 1) / 4; H, W = v.shape[:2]
        y, x = (my(LA1) - my(la)) / (my(LA1) - my(LA0)) * H - .5, (lo - LO0) / (LO1 - LO0) * W - .5
        for c in range(3): P[c, k] = map_coordinates(v[..., c], [y, x], order=1)
    for c, n in enumerate(('pluie', 'neige', 'gresil')): o[n] = P[c].astype('f2')
    return ix['run'], dict(o, ech=np.array(E, 'i2'), st=np.array([s[0] for s in S]), z=np.array([s[3] for s in S], 'f4'))

def main(src, csv, out):
    if dt.datetime.now(dt.timezone.utc).date() > FIN: print('archive des limites : terminée'); return
    S = stations(csv); os.makedirs(out, exist_ok=True); print(len(S), 'stations')
    for m in MODS:
        if not os.path.exists(f'{src}/{m}/index.json'): continue
        try:
            run, o = modele(f'{src}/{m}', S); f = f"{out}/{re.sub(r'[^0-9]', '', run)[:10]}_{m}.npz"
            if os.path.exists(f): print(m, run, ': déjà gardé'); continue
            np.savez_compressed(f, **o); print(m, run, os.path.getsize(f) // 1000, 'ko')
        except Exception as e: print(m, ': pas archivé', repr(e)[:200])

if __name__ == '__main__': main(*sys.argv[1:4])
