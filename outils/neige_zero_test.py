"""Essai (20/12) : carte de l'épaisseur des massifs (page Montagne et ski) avec et sans l'écart des 0 cm non crédibles. Ne publie rien."""
import os, sys, io, base64, tempfile, datetime as dt, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, neige_monde as NM
from PIL import Image
C = tempfile.mkdtemp(); log = lambda *a: print(*a, flush=True)
M = NM.montagnes(C, log, dt.date.today())
P = [('Saint-Pierre-de-Chartreuse 891 m', 45.3418, 5.816), ('Les Essarts 1000 m', 45.333, 5.836), ('Saint-Hugues 900 m', 45.3157, 5.8331), ('Col de Porte 1326 m', 45.2945, 5.7665),
     ('Le Sappey 1000 m', 45.262, 5.775), ('Chamechaude 2082 m', 45.2875, 5.7885), ('Grand Som 2026 m', 45.3815, 5.7912), ('Petites Roches 1000 m', 45.30, 5.88)]
o, s, e, n = NM.FR_BOX
for flag in ('0', '1'):
    os.environ['NEIGE_ZERO'] = flag; S = tempfile.mkdtemp(); FR = NM.carte_france(S, C, log, M['stations'])
    v = np.asarray(Image.open(os.path.join(S, 'FR_ep_fin.webp')).convert('L')).astype('f4'); H, W = v.shape
    cm = np.where(v >= 255, np.nan, (v / 12) ** 2)
    px = lambda la, lo: (int((NM._my(n) - NM._my(la)) / (NM._my(n) - NM._my(s)) * H), int((lo - o) / (e - o) * W))
    print(f'\n### {"AVANT" if flag == "0" else "APRÈS"} (écartés : {(FR or {}).get("bra", {}).get("ecartes")})')
    for nom, la, lo in P:
        r, c = px(la, lo); print(f'  {nom:28s} {cm[r, c]:6.1f} cm')
    r0, c0 = px(45.50, 5.55); r1, c1 = px(45.15, 6.05); crop = v[r0:r1, c0:c1].astype('u1')
    b = io.BytesIO(); Image.fromarray(crop, 'L').save(b, 'PNG'); print('CROP', flag, base64.b64encode(b.getvalue()).decode())
