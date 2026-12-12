"""ESSAI (ne publie rien) : lit la dernière mosaïque radar Météo-France brute (comme outils/radar.py) et décrit la quantification
de la lame d'eau 5 min et l'effet du seuil 0,1 mm/h et du flou (σ 0,8 px) sur la surface de pluie. Usage : python outils/radar_brut_test.py sortie.json"""
import gzip, io, json, sys, tarfile, os
import numpy as np, requests, h5py, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
r = requests.get('https://public-api.meteofrance.fr/public/DPPaquetRadar/v1/mosaique/paquet', headers={'apikey': os.environ['METEOFRANCE_CLE']}, timeout=120); r.raise_for_status()
t = tarfile.open(fileobj=io.BytesIO(gzip.decompress(r.content)))
M = [m for m in t.getmembers() if m.isfile()]; out = dict(fichiers=[m.name for m in M], images=[])
for m in M:
    if 'IPRN20' not in m.name: continue
    f = h5py.File(io.BytesIO(t.extractfile(m).read())); d = f['dataset1/data1/data'][()].astype('f4'); q = {k: (v.decode() if isinstance(v, bytes) else float(v) if np.ndim(v) == 0 else str(v)) for k, v in f['dataset1/data1/what'].attrs.items()}
    vide = d >= q['undetect']; hors = d == q['nodata']; mm = np.where(vide | hors, 0, d * q['gain'] + q['offset']) * 12
    val = mm[(mm > 0)]; u = np.unique(np.round(val, 4))
    x = cv2.GaussianBlur(mm, (0, 0), .8); cov = (~hors).sum()
    out['images'].append(dict(nom=m.name, attrs=q, plus_petites_valeurs_mm_h=u[:8].tolist(), part_pluie_brute=float((mm > 0).sum() / cov),
        part_brute_lt_0_1=float(((mm > 0) & (mm < .1)).sum() / cov), part_brute_0_1_0_2=float(((mm >= .1) & (mm < .2)).sum() / cov),
        part_floue_ge_0_1=float(((x >= .1) & ~hors).sum() / cov), part_floue_ge_0_05=float(((x >= .05) & ~hors).sum() / cov), part_brute_ge_0_1=float((mm >= .1).sum() / cov)))
json.dump(out, open(sys.argv[1], 'w'), indent=1); print(json.dumps(out, indent=1)[:3000])
