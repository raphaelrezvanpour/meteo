"""Essai (agent nuages-obs, jetable) : données brutes EUMETView pour comparer les nuages observés à la prévision, hors ligne.
1. GetCapabilities du WMS global : couches dont le nom ou le titre parle de type de nuage, d'épaisseur optique, de phase, d'IR 12 µm... -> caps.txt
2. Pour une liste d'heures (jour et nuit) : masque nuageux, hauteur du sommet, RGB Night Microphysics (rouge = IR12,0 - IR10,8, bleu = IR10,8)
   sur la grille Mercator des cartes (750 x 469) et IR 10,5 µm MTG (1500 x 938), en PNG sans perte -> brut/<HHMM>_<couche>.png
3. Couches candidates trouvées en 1 : une image PNG brute à deux heures (jour, nuit) -> cand/.
Usage : python outils/nuages_obs_test.py [sortie]  (défaut essai_nuages_obs)"""
import datetime as dt, json, os, re, sys, time, traceback
import numpy as np
from PIL import Image
OUT = sys.argv[1] if len(sys.argv) > 1 else 'essai_nuages_obs'; os.makedirs(f'{OUT}/brut', exist_ok=True); os.makedirs(f'{OUT}/cand', exist_ok=True)
os.environ['SAT_DIR'] = f'{OUT}/_sat'; os.environ['SAT_LIMITE'] = '3000'; sys.argv = [sys.argv[0]]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import satellite as S
J = open(f'{OUT}/journal.txt', 'a')
def log(*a): m = ' '.join(str(x) for x in a); print(m, flush=True); J.write(m + '\n'); J.flush()
RAPIDE = os.environ.get('RAPIDE', '1') == '1'     # passage rapide : satellite.py complet (code de la branche) + bruts des 3 dernières heures
if RAPIDE:
    import subprocess, requests
    os.makedirs(f'{OUT}/sat', exist_ok=True)
    try:
        r = requests.get('https://raw.githubusercontent.com/raphaelrezvanpour/meteo/radar/radar.json', timeout=60); open(f'{OUT}/sat/radar.json', 'wb').write(r.content); log('radar.json', r.status_code, len(r.content))
    except Exception as e: log('radar.json', repr(e)[:150])
    t0 = time.time(); p = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'satellite.py'), f'{OUT}/sat'], capture_output=True, text=True, timeout=600, env={**os.environ, 'SAT_LIMITE': '105', 'SAT_DIR': f'{OUT}/sat'})
    log(f'satellite.py ({time.time() - t0:.0f} s, code {p.returncode})'); log(p.stdout[-6000:]); log(p.stderr[-3000:])
    for f in ('radar.json', 'sat_base.npz', 'satn_fl_cache.npz'):
        try: os.remove(f'{OUT}/sat/{f}')
        except OSError: pass
    fin = S.plus_recent('msg_fes:clm')[0]; H = [fin - dt.timedelta(minutes=15 * k) for k in range(4)]; L = []
# 1. GetCapabilities
try:
    if RAPIDE: raise RuntimeError('passage rapide')
    r = S.S.get(f'{S.URL}/wms', params=dict(service='WMS', version='1.3.0', request='GetCapabilities'), timeout=180); log('caps', r.status_code, len(r.text))
    L = re.findall(r'<Layer[^>]*>\s*<Name>([^<]+)</Name>\s*<Title>([^<]*)</Title>(?:\s*<Abstract>([^<]*)</Abstract>)?', r.text)
    with open(f'{OUT}/caps.txt', 'w') as f:
        for n, t, a in L: f.write(f'{n}\t{t}\t{(a or "")[:200]}\n'.replace('\n\t', ' ') if False else f'{n}\t{t}\t{" ".join((a or "").split())[:300]}\n')
    log('couches', len(L))
except Exception as e: log('caps erreur', repr(e)[:300]); L = []
motif = re.compile(r'cloud.?type|\bct\b|_ct$|ctype|optical|\bcot\b|_cot|thickness|phase|cirrus|ir_?12|ir120|ir123|split|nwc|cma|ctth|dust|24h|microphys', re.I)
cand = [n for n, t, a in L if motif.search(n) or motif.search(t)]
log('candidates :', len(cand)); [log('  ', n, '|', t) for n, t, a in L if n in cand]
for n, t, a in L:
    if n in cand or n in ('msg_fes:clm', 'msg_fes:cth', 'msg_fes:rgb_fog'):
        try: tt, pas = S.derniere(n); log('  date', n, S.iso(tt), pas)
        except Exception as e: log('  date', n, repr(e)[:120])
# étendue temporelle du masque nuageux
try:
    r = S.S.get(f'{S.URL}/msg_fes/clm/wms', params=dict(service='WMS', version='1.3.0', request='GetCapabilities'), timeout=60)
    m = re.search(r'<Dimension[^>]*name="time"[^>]*>([^<]+)</Dimension>', r.text); log('clm time', m.group(1)[:200], '...', m.group(1)[-200:])
except Exception as e: log('clm time', repr(e)[:200])
# 2. heures
if not RAPIDE:
  fin, _ = S.derniere('msg_fes:clm')
  H = sorted({fin - dt.timedelta(hours=k) for k in (0, 1, 2, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23)} | {fin.replace(hour=h, minute=0) - dt.timedelta(days=d) for d in (0, 1) for h in (2, 5, 20, 23)})
  H = [t for t in H if t <= fin and fin - t < dt.timedelta(hours=40)]
log('heures', [S.iso(t) for t in H])
def png(a, f): Image.fromarray(np.ascontiguousarray(a)).save(f)
for t in H:
    k = t.strftime('%d%H%M')
    for c in ('msg_fes:clm', 'msg_fes:cth', 'msg_fes:rgb_fog'):
        try: a, _ = S.getmap(c, t, S.GMERC); png(a, f'{OUT}/brut/{k}_{c.split(":")[1]}.png')
        except Exception as e: log(k, c, repr(e)[:200])
    try:
        tm = t - dt.timedelta(minutes=t.minute % 10); a = S.getmap(S.IR, tm, S.GMERC, S.STY_IR, S.FW, S.FH, lin=True)[0]; png(a, f'{OUT}/brut/{k}_ir.png')
    except Exception as e: log(k, 'ir', repr(e)[:200])
    log('fait', k, f'{time.time() - S.T0:.0f} s')
# 3. candidates : une image brute (jour / nuit) en 4326 sur la France
for n in cand[:40]:
    for t in (fin, min(H)):
        try:
            tt, pas = S.derniere(n); t2 = min(t, tt); t2 -= dt.timedelta(minutes=t2.minute % pas)
            p = dict(service='WMS', version='1.3.0', request='GetMap', layers=n, styles='', crs='EPSG:4326', bbox='41,-6,51.6,10.5', width=825, height=530,
                     format='image/png', transparent='true', time=S.iso(t2).replace('Z', ':00Z'))
            r = S.S.get(f'{S.URL}/wms', params=p, timeout=60)
            if r.headers.get('content-type', '').startswith('image'): open(f'{OUT}/cand/{n.replace(":", "_")}_{t2:%d%H%M}.png', 'wb').write(r.content)
            else: log('cand', n, r.status_code, r.text[:150])
        except Exception as e: log('cand', n, repr(e)[:150])
    try:   # légende
        r = S.S.get(f'{S.URL}/wms', params=dict(service='WMS', version='1.3.0', request='GetLegendGraphic', layer=n, format='image/png'), timeout=30)
        if r.headers.get('content-type', '').startswith('image'): open(f'{OUT}/cand/{n.replace(":", "_")}_legende.png', 'wb').write(r.content)
    except Exception as e: pass
log('fin', f'{time.time() - S.T0:.0f} s')
