"""Archive pour étudier le brouillard de jour (demande de Raph, 15/12) : chaque heure de jour, les relevés des stations du site (d/obs.json)
et, à l'emplacement de chaque station, ce que voit le satellite (EUMETView, sans clé) : visible 0,6 µm, RGB « Fog / Low Clouds » (MTG et MSG),
masque nuageux, RGB couleurs naturelles. But : vérifier sur plusieurs jours si le satellite de jour reconnaît les vrais brouillards (visibilité
mesurée < 1 000 m) et les ciels clairs, avant de s'en servir sur le site. N'écrit que dans le dossier donné (défaut archive/) ; ne publie rien.
Usage : python outils/archive_brouillard.py [dossier]"""
import datetime as dt, gzip, io, json, os, sys, time
import numpy as np, requests
from PIL import Image

D = sys.argv[1] if len(sys.argv) > 1 else 'archive'; os.makedirs(D, exist_ok=True)
S = requests.Session(); S.headers['User-Agent'] = 'Embellie-meteo/1.0 (site meteo non commercial)'
URL = 'https://view.eumetsat.int/geoserver/wms'
BB = (41., -6., 51.6, 10.5); PAS = .01; W, H = round((BB[3] - BB[1]) / PAS), round((BB[2] - BB[0]) / PAS)   # 1650 x 1060, ~1 km
COUCHES = ['mtg_fd:vis06_hrfi', 'mtg_fd:rgb_fog', 'msg_fes:rgb_fog', 'msg_fes:clm', 'mtg_fd:rgb_geocolour']
log = lambda *a: print('archive brouillard :', *a, flush=True)

obs = None
for i in range(3):
    try:
        r = S.get(f'https://raphaelrezvanpour.github.io/meteo/d/obs.json?x={time.time():.0f}', timeout=40); r.raise_for_status(); obs = r.json(); break
    except Exception as e: log('obs', repr(e)[:150]); time.sleep(5)
if not obs: log('pas de relevés : rien archivé'); sys.exit(0)
st = [s for s in obs.get('s', []) if s and s[1] is not None and BB[0] <= s[1] <= BB[2] and BB[1] <= s[2] <= BB[3]]
yi = np.clip(((BB[2] - np.array([s[1] for s in st])) / PAS).astype(int), 1, H - 2)
xi = np.clip(((np.array([s[2] for s in st]) - BB[1]) / PAS).astype(int), 1, W - 2)

sat = {}
for c in COUCHES:
    p = dict(service='WMS', version='1.3.0', request='GetMap', layers=c, styles='', crs='EPSG:4326', bbox=','.join(map(str, BB)),
             width=W, height=H, format='image/png', transparent='true', interpolations='nearest neighbor')
    try:
        for essai in range(3):   # EUMETView coupe parfois le transfert en cours de route : on réessaie
            try: r = S.get(URL, params=p, timeout=90); r.content; break
            except requests.exceptions.RequestException as e:
                if essai == 2: raise
                log(c, 'nouvel essai', repr(e)[:80]); time.sleep(3)
        if r.status_code != 200 or not r.headers.get('content-type', '').startswith('image'): raise RuntimeError(f'HTTP {r.status_code} {r.text[:120]!r}')
        a = np.asarray(Image.open(io.BytesIO(r.content)).convert('RGBA')).astype('i2')
        # moyenne sur 3 × 3 pixels (~3 km) autour de chaque station : R, G, B, part de pixels valides (alpha > 0)
        v = np.stack([a[yi + dy, xi + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)])          # 9 x n x 4
        ok = v[..., 3] > 0; n = ok.sum(0); m = (v[..., :3] * ok[..., None]).sum(0) / np.maximum(n, 1)[:, None]
        sat[c] = {'t': r.headers.get('Date'), 'v': [[int(round(x)) for x in m[k]] + [int(n[k])] for k in range(len(st))]}
        log(c, 'ok')
    except Exception as e: log(c, repr(e)[:200])

t = dt.datetime.now(dt.timezone.utc)
out = dict(t=t.strftime('%Y-%m-%dT%H:%MZ'), obs_t=obs.get('t'), stations=st, sat=sat,
           note='sat[couche].v[k] = [R, G, B, pixels valides sur 9] à la station stations[k] (mêmes colonnes que d/obs.json)')
f = f'{D}/{t:%Y%m%d%H}.json.gz'
with gzip.open(f, 'wt') as g: json.dump(out, g, separators=(',', ':'))
log(f, len(st), 'stations,', len(sat), 'couches,', os.path.getsize(f) // 1024, 'Ko')
