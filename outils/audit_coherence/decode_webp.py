"""Décode les fichiers communes (c/<dép>.webp) des données publiées en octets bruts (canal rouge, comme le site : px[k*4]).
Usage : python3 -I decode_webp.py <dossier données> <dossier sortie>"""
import sys, os, json
from PIL import Image
import numpy as np
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
meta = {}
for f in sorted(os.listdir(os.path.join(src, 'c'))):
    if not f.endswith('.webp'): continue
    a = np.asarray(Image.open(os.path.join(src, 'c', f)).convert('RGB'))[:, :, 0].astype(np.uint8)
    dep = f[:-5]
    a.tofile(os.path.join(out, dep + '.bin'))
    meta[dep] = [int(a.shape[1]), int(a.shape[0])]
json.dump(meta, open(os.path.join(out, 'meta.json'), 'w'))
print(len(meta), 'fichiers décodés')
