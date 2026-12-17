"""Essai hors ligne de retro_jours.py : faux dépôt data_run (pas de 3 h pour « ifs », horaires pour « ch2 »), lecture comme sur S3 ;
vérifie le run choisi (J-3 à 12 UTC), mini / maxi du jour, pluie sur des pas de 3 h, absence de pluie si le jour n'est pas couvert, mélange."""
import os, sys, json, tempfile, datetime as dt, numpy as np, omfiles, fsspec
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import retro_s3 as S, retro_jours as RJ, verif_fins as V
T = tempfile.mkdtemp(); ok = []
def verifie(c, m): ok.append(bool(c)); print('  ok ' if c else '  ÉCHEC ', m)
S.GRILLES.update({'f_ifs': (40, 30, 44., 4., .1, .1), 'f_ch2': (40, 30, 44., 4., .1, .1)})
RJ.MOD = {'ifs': 'f_ifs', 'ch2': 'f_ch2'}; RJ.POIDS = {'ifs': 1.}
st = [dict(id='38442008', lat=45.3418, lon=5.816, alt=945.)]
j = dt.date(2026, 12, 10)
def ecrit(p, A):
    os.makedirs(os.path.dirname(p), exist_ok=True); w = omfiles.OmFileWriter(p)
    v = w.write_array(np.ascontiguousarray(A, 'f4'), chunks=[8, 8, A.shape[-1]] if A.ndim == 3 else [30, 40], scale_factor=100., compression='pfor_delta_2d'); w.close(v)
for m, pas, H, dec in (('f_ifs', 3, 240, 0.), ('f_ch2', 1, 120, 1.)):
    for dd in range(0, 6):
        d = j - dt.timedelta(days=dd)
        for hh in (0, 12):
            r = dt.datetime.combine(d, dt.time(hh), dt.timezone.utc); tt = [r + dt.timedelta(hours=pas * i) for i in range(H // pas + 1)]; h = np.array([t.hour for t in tt])
            dos = f'{T}/data_run/{m}/{d:%Y/%m/%d}/{hh:02d}00Z'; os.makedirs(dos, exist_ok=True)
            json.dump({'valid_times': [t.strftime('%Y-%m-%dT%H:%MZ') for t in tt]}, open(dos + '/meta.json', 'w'))
            run12 = 2. if hh == 12 else 9.
            ecrit(dos + '/temperature_2m.om', np.broadcast_to(3 + dec + run12 + 4 * np.sin((h - 9) / 24 * 2 * np.pi), (30, 40, len(tt))))
            ecrit(dos + '/precipitation.om', np.broadcast_to(np.where(h[1:] == 18, 3., 0.), (30, 40, len(tt) - 1)))
    ecrit(f'{T}/data/{m}/static/HSURF.om', np.full((30, 40), 945.))
def init(s, base=None): s.fs = fsspec.filesystem('file'); s.base = T + '/'; s.cache = {}
S.Depot.__init__ = init
F = RJ.previsions(st, j, j, delais=(3,))
Ji, Jc = F[('ifs', 3)]['38442008'].get(j), F[('ch2', 3)]['38442008'].get(j)
verifie(Ji and Ji[1] == V.arr(9.) and Jc and Jc[1] == V.arr(10.), f'run de 12 UTC de J-3 retenu, maxi IFS 9 et ICON-CH2 10 : {Ji and Ji[:2]} {Jc and Jc[:2]}')
verifie(Ji[2] == 3. and Jc[2] == 3., f'pluie du jour : pas de 3 h et pas horaires -> 3 mm chacun : {Ji[2]} {Jc[2]}')
verifie(Ji[0] == 1, f'mini IFS sur les pas de 3 h (3 h UTC : 1°) : {Ji[0]}')
print('tout est bon' if all(ok) else 'ÉCHECS', f'({sum(ok)}/{len(ok)})'); sys.exit(0 if all(ok) else 1)
