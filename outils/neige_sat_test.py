"""Essai (journal + images sur une branche jetable) : quels « nuages sans altitude de sommet » retirer (sol enneigé pris pour un nuage) ?
Compare plusieurs règles sur des heures choisies (crépuscule, aube, matin) : surface retirée, par tranche d'altitude, et à quelques villes.
Règles : M0 tout retirer (ancien) ; M1 soleil < 6° et relief > 1 200 m (actuel) ; M2 neige au sol AROME-PI + relief > 1 000 m + infrarouge proche
de la température du sol (à 3 K près) ; M3 (jour) neige au sol + relief > 1 000 m + couleur « neige » (cyan) dans l'image couleurs naturelles."""
import os, sys, json, datetime as dt, numpy as np, cv2
sys.path.insert(0, os.path.dirname(__file__))
os.environ.setdefault('SAT_DIR', '/tmp/satessai'); os.makedirs('/tmp/satessai', exist_ok=True); sys.argv = sys.argv[:1]
import satellite as S, aromepi as A
from PIL import Image
g = S.GMERC; h, w = len(g.lat), len(g.lon)
Z = S.relief(g); LA = g.lat[:, None] + 0 * Z; LO = g.lon[None, :] + 0 * Z
VILLES = {'St-Pierre-de-Chartreuse': (45.34, 5.81), 'Grenoble': (45.19, 5.72), 'Chamonix': (45.92, 6.87), 'Annecy': (45.90, 6.13), 'Briançon': (44.90, 6.64), 'Lyon': (45.76, 4.84)}
def ij(la, lo): return int(np.abs(g.lat - la).argmin()), int(np.abs(g.lon - lo).argmin())
def pi_champ(nom, t):
    run = t.replace(minute=0, second=0, microsecond=0)
    for k in range(4):
        r = run - dt.timedelta(hours=k)
        try:
            v, *geo = A.grille(A.cid(nom, r), int((t - r).total_seconds() // 900 * 900))
            return cv2.resize(A.carte(np.nan_to_num(v, nan=np.nan).astype('f4'), *geo), (w, h), interpolation=cv2.INTER_AREA)
        except Exception as e: err = e
    raise err
os.makedirs('/tmp/out', exist_ok=True)
for ts in (os.environ.get('HEURES') or '2026-12-12T16:15Z,2026-12-13T06:45Z,2026-12-13T07:45Z,2026-12-13T09:00Z').split(','):
    t = dt.datetime.fromisoformat(ts.replace('Z', '+00:00')); print(f'\n== {ts}', flush=True)
    try:
        a, _ = S.getmap('msg_fes:clm', t, g); nuage, valide, mer = S.decode_clm(a)
        c, _ = S.getmap('msg_fes:cth', t, g); z = S.decode_cth(c)
    except Exception as e: print('  masque ou sommet indisponible', repr(e)[:150]); continue
    sans = nuage & np.isnan(z); sol = S.hauteur_soleil(t, LA, LO)
    try: ts_ = pi_champ('TEMPERATURE__GROUND_OR_WATER_SURFACE', t); ok_ts = True
    except Exception as e: print('  Tsol AROME-PI', repr(e)[:120]); ts_ = np.full_like(Z, np.nan); ok_ts = False
    try: sn = pi_champ('SNOW_SC__GROUND_OR_WATER_SURFACE', t); print(f'  neige au sol AROME-PI : max {np.nanmax(sn):.2f}, moyenne {np.nanmean(sn):.3f}')
    except Exception as e: print('  neige AROME-PI', repr(e)[:120]); sn = np.zeros_like(Z)
    try: bt = cv2.resize(S.ir_bt(t).astype('f4'), (w, h), interpolation=cv2.INTER_AREA)
    except Exception as e: print('  IR', repr(e)[:120]); bt = np.full_like(Z, np.nan)
    try:
        nat, _ = S.getmap('msg_fes:rgb_natural', t, g); R, G, B = [nat[..., k].astype('f4') for k in range(3)]
        cyan = (B > 90) & (R < .65 * B) & (nat[..., 3] > 0)
    except Exception as e: print('  couleurs naturelles', repr(e)[:120]); cyan = np.zeros_like(sans); nat = None
    neige = np.nan_to_num(sn) > (.5 if np.nanmax(sn) <= 1.5 else 50)   # fraction 0-1 ou pourcentage
    M = {'M0 tout': sans, 'M1 crépuscule': sans & (sol < 6) & (Z > 1200),
         'M2 IR + neige': sans & neige & (Z > 1000) & (np.abs(bt - ts_) <= 3),
         'M3 couleurs + neige (jour)': sans & neige & (Z > 1000) & cyan & (sol > 5)}
    M['M2/M3 combiné'] = np.where(sol > 5, M['M3 couleurs + neige (jour)'], M['M2 IR + neige'])
    nv = max(1, valide.sum())
    print(f'  nuageux {100 * nuage.sum() / nv:.1f} %, sans sommet {100 * sans.sum() / nv:.2f} % (dont < 1 000 m : {100 * (sans & (Z < 1000)).sum() / nv:.2f} %) ; soleil médian {np.median(sol):.0f}°', flush=True)
    for k, m in M.items():
        print(f'  {k:28s} retire {100 * m.sum() / nv:.2f} % de la carte (< 1 000 m : {100 * (m & (Z < 1000)).sum() / nv:.3f} %, ≥ 1 000 m : {100 * (m & (Z >= 1000)).sum() / nv:.2f} %)', flush=True)
    for n, (la, lo) in VILLES.items():
        j, i = ij(la, lo); s = f'    {n:24s} nuage {int(nuage[j, i])} sommet {"-" if np.isnan(z[j, i]) else int(z[j, i])} relief {int(Z[j, i])} m ; soleil {sol[j, i]:.0f}° ; BT-Tsol {bt[j, i] - ts_[j, i]:+.1f} ; neige {sn[j, i]:.2f} ; cyan {int(cyan[j, i])} ->'
        print(s, ' '.join(k[:2] for k, m in M.items() if m[j, i]) or 'gardé partout', flush=True)
    im = np.zeros((h, w, 3), 'uint8'); im[nuage & ~sans] = (170, 170, 170); im[sans] = (255, 160, 0); im[M['M2/M3 combiné']] = (0, 200, 255)
    for n, (la, lo) in VILLES.items(): j, i = ij(la, lo); im[max(0, j - 2):j + 3, max(0, i - 2):i + 3] = (255, 0, 0)
    Image.fromarray(im).save(f'/tmp/out/{t:%d%H%M}_regles.png')
    if nat is not None: Image.fromarray(nat[..., :3]).save(f'/tmp/out/{t:%d%H%M}_naturel.png')
