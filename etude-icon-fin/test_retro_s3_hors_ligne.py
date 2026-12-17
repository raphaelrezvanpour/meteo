"""Essai hors ligne de retro_s3.py : faux dépôt local au format data_run d'Open-Meteo (.om écrits avec omfiles, meta.json), petites grilles,
lecture par fsspec comme sur S3 ; vérifie le choix du run, le point de grille, la correction d'altitude, la pluie (sans premier pas) et J+2."""
import os, sys, json, tempfile, datetime as dt, numpy as np, omfiles, fsspec
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import retro_s3 as S
T = tempfile.mkdtemp(); ok = []
def verifie(c, m): ok.append(bool(c)); print('  ok ' if c else '  ÉCHEC ', m)
S.GRILLES = {'fin': (40, 30, 44., 4., .1, .1), 'tourne': ('rot', 60, 50, -4.06, -6.46, .2, .2, 43., 190.)}
S.MOD_S3 = {'aro': 'fin', 'ch2': 'tourne'}
st = [dict(id='38442008', lat=45.3418, lon=5.816, alt=945.), dict(id='hors', lat=50., lon=-10., alt=0.)]
j0, j1 = dt.date(2026, 12, 10), dt.date(2026, 12, 12)
def ecrit(p, A, chunks):
    os.makedirs(os.path.dirname(p), exist_ok=True); w = omfiles.OmFileWriter(p)
    v = w.write_array(np.ascontiguousarray(A, 'f4'), chunks=chunks, scale_factor=100., compression='pfor_delta_2d'); w.close(v)
for m in ('fin', 'tourne'):
    g = S.GRILLES[m]; nx, ny = (g[1], g[2]) if g[0] == 'rot' else (g[0], g[1]); H = 51 if m == 'fin' else 120
    ecrit(f'{T}/data/{m}/static/HSURF.om', np.full((ny, nx), 745.), [ny, nx])   # modèle 200 m sous la station -> -1,3 °C
    d = j0 - dt.timedelta(days=3)
    while d <= j1:
        for hh in (6, 12):
            r = dt.datetime.combine(d, dt.time(hh), dt.timezone.utc); tt = [r + dt.timedelta(hours=i) for i in range(H + 1)]; h = np.array([t.hour for t in tt])
            dos = f'{T}/data_run/{m}/{d:%Y/%m/%d}/{hh:02d}00Z'; os.makedirs(dos, exist_ok=True)
            json.dump({'reference_time': r.isoformat(), 'valid_times': [t.strftime('%Y-%m-%dT%H:%MZ') for t in tt]}, open(dos + '/meta.json', 'w'))
            dec = 1. if hh == 12 else 5.   # le run de 12 UTC est plus chaud de 1 °C : vérifie que c'est bien lui qui est pris
            temp = np.broadcast_to(4 + dec + 4 * np.sin((h - 9) / 24 * 2 * np.pi), (ny, nx, len(tt)))
            pl = np.broadcast_to(np.where(h[1:] == 18, 2., 0.), (ny, nx, len(tt) - 1))   # pluie : pas de premier pas
            ecrit(dos + '/temperature_2m.om', temp, [8, 8, len(tt)]); ecrit(dos + '/precipitation.om', pl, [8, 8, len(tt) - 1])
        d += dt.timedelta(days=1)
def init(s, base=None): s.fs = fsspec.filesystem('file'); s.base = T + '/'; s.cache = {}
S.Depot.__init__ = init
F = S.previsions_s3(st, j0, j1)
verifie('38442008' in F.get(('aro', 1), {}) and 'hors' not in F.get(('aro', 1), {}), 'station dans le domaine, l\'autre écartée')
Sx = F[('aro', 1)]['38442008']; tx = max(v for t, v in Sx.t.items() if t.date() == j0)
verifie(abs(tx - (9 - 1.3)) < .05, f'run de 12 UTC de la veille, altitude corrigée : maxi 7,7 attendu, lu {tx:.2f}')
J = Sx.jour(j0); verifie(J and abs(J[2] - 2.) < .01, f'pluie du jour 2 mm (18 h UTC), alignée malgré l\'absence de premier pas : {J and J[2]}')
verifie(('aro', 2) not in F or not F[('aro', 2)], 'AROME (51 h) sans J+2')
J2 = F[('ch2', 2)]['38442008'].jour(j1); verifie(J2 is not None and J2[1] == 8, f'grille tournée, J+2 (run de l\'avant-veille) : maxi {J2 and J2[1]}')
print('tout est bon' if all(ok) else 'ÉCHECS', f'({sum(ok)}/{len(ok)})'); sys.exit(0 if all(ok) else 1)
