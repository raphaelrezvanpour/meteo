"""Essai rapide : carte « type de précipitation partout » (theta'w au terrain) pour le dernier run AROME-PI, sans attendre le prochain.
Écrit type_essai.webp et type_essai.json (heure du run) ; le workflow les pousse sur une branche jetable."""
import os, sys, io, json, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import aromepi as A
from PIL import Image
run = A.dernier_complet(None); print('run', A.iso(run), flush=True)
Zc = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'relief_carte.npz'))['e'].astype('f4')
fr, vg, _ = A.type_partout(run, 0, Zc)
a = np.zeros(fr.shape + (3,), 'uint8'); a[..., 1] = np.round(fr * 255); a[..., 2] = np.round(vg * 255)
Image.fromarray(a).save('type_essai.webp', 'webp', lossless=True, method=4); json.dump({'t': A.iso(run)}, open('type_essai.json', 'w'))
print('neige > 50 % sur', round(100 * float((fr > .5).mean()), 1), '% de la carte ; verglas possible sur', round(100 * float(vg.mean()), 2), '%', flush=True)
