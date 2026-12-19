"""Essai HORS LIGNE (19/12) de modeles.icon_eu face à un DWD lent : faux serveur et faux eccodes, rien n'est téléchargé ni publié.
  python outils/icon_lent_test.py      (depuis la racine du dépôt ; ~30 s)
Cas : serveur rapide (tout lu, mêmes clés qu'avant) ; serveur lent (arrêt propre avant ICON_LIMITE, message clair) ; un fichier qui traîne
(coupé à ICON_FICHIER_MAX puis relu) ; champs facultatifs trop lents (rendus vides, le reste gardé) ; fichier absent (erreur rapide, comme avant)."""
import sys, types, time, datetime as dt, re, threading
sys.path.insert(0, '.')
import numpy as np
N = 2000   # points de la fausse grille
ec = types.ModuleType('eccodes')
def _vals(g):
    p, h = g.split('|'); h = int(h)
    if p == 'CLAT': return np.linspace(41, 51, N)
    if p == 'CLON': return np.linspace(-5, 9, N)
    if p == 'T_2M': return np.full(N, 273.15 + h / 10)
    return np.full(N, float(h))
ec.codes_new_from_message = lambda b: b.decode().split('#')[0]
ec.codes_get_values = _vals
ec.codes_get = lambda g, k: 'unstructured_grid'
ec.codes_release = lambda g: None
sys.modules['eccodes'] = ec
import modeles as MO, sondes

class Rep:
    def __init__(s, p, h, cfg): s.p, s.h, s.cfg = p, h, cfg; s.status_code = 404 if (p, h) in cfg.get('absents', ()) else 200
    def __enter__(s): return s
    def __exit__(s, *a): return False
    def raise_for_status(s):
        if s.status_code != 200: raise RuntimeError(f'HTTP {s.status_code}')
    def iter_content(s, n):
        cfg = s.cfg; k = (s.p, s.h)
        with cfg['v']: cfg['n'][k] = cfg['n'].get(k, 0) + 1; essai = cfg['n'][k]
        d = cfg.get('lents', {}).get(s.p, cfg.get('delai', 0))
        if k in cfg.get('traine', ()) and essai == 1: d = 30   # premier essai : fichier qui traîne
        corps = f'{s.p}|{s.h}#'.encode() + b'x' * 4000
        for i in range(0, len(corps), 1000):
            time.sleep(d / 5); yield corps[i:i + 1000]
class Session:
    def __init__(s, cfg): s.cfg = cfg
    def get(s, url, timeout=None, stream=False):
        m = re.search(r'/p/([A-Z0-9_]+)/r/.*/PT(\d+)H', url); return Rep(m.group(1), int(m.group(2)), s.cfg)

def essai(nom, cfg, limite=470, fmax=45, budget=390, attendu=None):
    cfg.setdefault('n', {}); cfg['v'] = threading.Lock()
    sondes.icon = lambda now=None: dt.datetime(2026, 12, 19, 12, tzinfo=dt.timezone.utc); sondes.session = lambda: Session(cfg)
    MO.ICON_LIMITE, MO.ICON_FICHIER_MAX, MO.ICON_BUDGET = limite, fmax, budget
    la, lo = np.array([45., 48.8]), np.array([5.7, 2.35]); t = time.time()
    try: r = MO.icon_eu(la, lo); e = None
    except Exception as x: r, e = None, x
    d = time.time() - t; ok = attendu(r, e, d, cfg); print(f'{"OK " if ok else "ÉCHEC"} {nom} : {d:.1f} s ; ' + (f'erreur {type(e).__name__} : {e}' if e else f"{len(r['h'])} pas, nuages {len(r.get('cl') or {})}, iso 0 {len(r['z0'])}, neige {len(r.get('sn') or {})}, relief {'oui' if r['oro'] is not None else 'non'}"), flush=True)
    return ok

R = []
CLES = {'run', 'oro', 'h', 't', 'tp', 'g', 'w', 'z0', 'cl', 'cm', 'ch', 'sn'}
R.append(essai('serveur rapide', {}, attendu=lambda r, e, d, c: e is None and set(r) == CLES and len(r['h']) == 92 and len(r['cl']) == 72 and len(r['z0']) == 69
               and len(r['sn']) == 87 and abs(r['t'][120][0] - 12.0) < 1e-4 and r['oro'] is not None))
R.append(essai('serveur lent (limite 3 s)', {'delai': 0.25}, limite=3, attendu=lambda r, e, d, c: isinstance(e, MO.IconTropLent) and 'DWD trop lent' in str(e) and d < 5))
R.append(essai('un fichier traîne (coupé à 0,5 s, relu)', {'traine': {('U_10M', 40)}}, fmax=0.5,
               attendu=lambda r, e, d, c: e is None and len(r['h']) == 92 and c['n'][('U_10M', 40)] == 2))
R.append(essai('facultatifs trop lents (limite 4 s)', {'lents': {'CLCL': 0.5, 'CLCM': 0.5, 'CLCH': 0.5, 'HZEROCL': 0.5, 'SNOW_GSP': 0.5}}, limite=4,
               attendu=lambda r, e, d, c: e is None and len(r['h']) == 92 and not r.get('cl') and r['z0'] == {} and 'sn' not in r and r['oro'] is not None and d < 6))
R.append(essai('fichier absent (VMAX_10M 30 h)', {'absents': {('VMAX_10M', 30)}}, attendu=lambda r, e, d, c: isinstance(e, RuntimeError) and not isinstance(e, MO.IconTropLent) and 'VMAX_10M 30' in str(e) and d < 40))
print('tous les essais passent' if all(R) else f'{R.count(False)} essai(s) en échec'); sys.exit(0 if all(R) else 1)
