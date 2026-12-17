"""Essai hors ligne de retro_s3.py : faux dépôt local au même format (.om écrits avec omfiles, meta.json), petites grilles, lecture par fsspec
comme sur S3 ; vérifie le point de grille, les morceaux de temps, la correction d'altitude et la pluie, puis le passage dans les scores."""
import os, sys, json, tempfile, datetime as dt, numpy as np, omfiles
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import retro_s3 as S, verif_fins as V
T = tempfile.mkdtemp(); ok = []
def verifie(c, m): ok.append(bool(c)); print('  ok ' if c else '  ÉCHEC ', m)
S.GRILLES = {'fin': (40, 30, 44., 4., .1, .1), 'tourne': ('rot', 60, 50, -4.06, -6.46, .2, .2, 43., 190.)}
S.MOD_S3 = {'aro': 'fin', 'ch2': 'tourne'}
L, pas = 48, 3600
st = [dict(id='38442008', lat=45.3418, lon=5.816, alt=945.), dict(id='hors', lat=50., lon=-10., alt=0.)]
j0 = dt.date(2026, 12, 10); j1 = dt.date(2026, 12, 12)
a = int(dt.datetime(2026, 12, 9, tzinfo=dt.timezone.utc).timestamp()) // pas; b = int(dt.datetime(2026, 12, 14, tzinfo=dt.timezone.utc).timestamp()) // pas
def ecrit(p, A, chunks):
    os.makedirs(os.path.dirname(p), exist_ok=True); w = omfiles.OmFileWriter(p)
    v = w.write_array(np.ascontiguousarray(A, 'f4'), chunks=chunks, scale_factor=100., compression='pfor_delta_2d'); w.close(v)
for m, dims3 in (('fin', True), ('tourne', False)):
    g = S.GRILLES[m]; nx, ny = (g[1], g[2]) if g[0] == 'rot' else (g[0], g[1])
    json.dump(dict(temporal_resolution_seconds=pas, chunk_time_length=L), open(os.makedirs(f'{T}/data/{m}/static', exist_ok=True) or f'{T}/data/{m}/static/meta.json', 'w'))
    ecrit(f'{T}/data/{m}/static/HSURF.om', np.full((ny, nx), 745.), [ny, nx])   # modèle 200 m sous la station -> température -1,3 °C
    for c in range(a // L, b // L + 1):
        t = np.arange(c * L, (c + 1) * L) * pas; h = (t // 3600) % 24
        for n in (1, 2):
            temp = np.broadcast_to(5 + 4 * np.sin((h - 9) / 24 * 2 * np.pi) + (n - 1), (ny, nx, L)); pl = np.broadcast_to(np.where(h == 18, 2., 0.), (ny, nx, L))
            for var, A in (('temperature_2m', temp), ('precipitation', pl)):
                ecrit(f'{T}/data/{m}/{var}_previous_day{n}/chunk_{c}.om', A if dims3 else A.reshape(ny * nx, L), [8, 8, L] if dims3 else [64, L])
S.BASE = 'file://' + T + '/'
import fsspec; S.Depot.__init__ = lambda s, base=None: (setattr(s, 'fs', fsspec.filesystem('file')), setattr(s, 'base', T + '/'), setattr(s, 'cache', {}))[0]
F = S.previsions_s3(st, j0, j1)
verifie(('aro', 1) in F and '38442008' in F[('aro', 1)] and 'hors' not in F[('aro', 1)], f"station dans le domaine, l'autre écartée : {sorted(F.get(('aro', 1), {}))}")
J = F[('aro', 1)]['38442008'].jour(j0); tx = max(v for t, v in F[('aro', 1)]['38442008'].t.items() if t.date() == j0)
verifie(abs(tx - (9 - 1.3)) < .05 and J and J[:2] == [0, 8], f'maxi corrigé de l\'altitude 7,7 (lu {tx:.2f}) ; arrondis du score mini / maxi 0 / 8 : {J and J[:2]}')
verifie(J and abs(J[2] - 2.) < .01, f'pluie du jour 2 mm : {J and J[2]}')
J2 = F[('ch2', 2)]['38442008'].jour(j1); verifie(J2 and J2[1] == 9, f'grille tournée, dimensions [ny*nx, nt], délai 2 : maxi {J2 and J2[1]}')
verifie(all(F[('aro', 1)]['38442008'].jour(d) for d in (j0, j1)), 'jours à cheval sur deux morceaux lus en entier')
print('tout est bon' if all(ok) else 'ÉCHECS', f'({sum(ok)}/{len(ok)})'); sys.exit(0 if all(ok) else 1)
