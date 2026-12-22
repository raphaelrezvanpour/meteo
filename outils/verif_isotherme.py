"""Sous le terrain du modèle, quand il précipite près de 0 °C, la température réelle suit-elle le gradient standard (0,65 °C/100 m) ou reste-t-elle près de
celle du terrain du modèle (couche isotherme de fonte) ? ICON-CH2 (anciens runs, copie Open-Meteo, relief HSURF) contre les stations françaises (archive
historique obs/), 10 au 20 décembre 2026, échéances 3 à 27 h."""
import os, sys, io, re, json, gzip, subprocess, datetime as dt, time
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'omfiles', 's3fs'], check=False)
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ['ICH2_MAX_MO'] = '6000'
import numpy as np, ich2
UTC = dt.timezone.utc
sh = lambda *a: subprocess.check_output(a)
sh('git', 'fetch', '-q', '--depth', '1', 'origin', 'historique')
noms = sh('git', 'ls-tree', '--name-only', 'FETCH_HEAD', 'obs/').decode().split()
OB = {}
for f in noms:
    if not re.match(r'obs/\d{10}\.json\.gz$', f): continue
    L = json.loads(gzip.decompress(sh('git', 'show', f'FETCH_HEAD:{f}')))
    if isinstance(L, dict): L = next((v for v in L.values() if isinstance(v, list)), [])
    for e in L:
        if isinstance(e, dict) and e.get('t') is not None: OB[(e['geo_id_insee'], e['validity_time'][:13])] = (e['t'] - 273.15, e.get('rr1'))
ST = [l.split(';') for l in sh('git', 'show', 'FETCH_HEAD:obs/stations.csv').decode().splitlines()[1:]]
ST = [(s[0], float(s[3]), float(s[4]), float(s[5])) for s in ST if len(s) > 5 and s[3] and s[5]]
la = np.array([s[1] for s in ST]); lo = np.array([s[2] for s in ST]); zs = np.array([s[3] for s in ST])
ix, iy, dedans, bord = ich2.points(la, lo); ok = dedans & (bord > 15) & (lo >= 4.8) & (la >= 43.8) & (la <= 47.7) & (zs >= 150)   # Alpes, Jura, Préalpes
print('obs', len(OB), 'stations dans ICON-CH2', int(ok.sum()), flush=True)
D = ich2.Depot(); M_ = ich2.MODELE
HR = D.lecteur(f'data/{M_}/static/HSURF.om'); nx, ny = ich2.GRILLE[0], ich2.GRILLE[1]
Z = np.asarray(HR[tuple(slice(None) for _ in HR.shape)], 'f4').reshape(ny, nx); ZM = Z[iy[ok], ix[ok]]
I = np.where(ok)[0]; y0, y1, x0, x1 = int(iy[I].min()), int(iy[I].max()) + 1, int(ix[I].min()), int(ix[I].max()) + 1
P = []; DEB = time.time()
for j in [9, 10, 8, 7, 6, 5, 4, 3, 2, 1, 0]:
    d = dt.date(2026, 12, 10) + dt.timedelta(days=j)
    for hh in (0, 12):
        dos = f'data_run/{M_}/{d:%Y/%m/%d}/{hh:02d}00Z'; fs = D.ls(dos)
        if 'temperature_2m.om' not in fs: print('absent', dos, flush=True); continue
        t0 = time.time(); r = dt.datetime(d.year, d.month, d.day, hh, tzinfo=UTC); Mt = D.json(dos + '/meta.json') or {}
        print('taille', round((D.taille(f'{dos}/temperature_2m.om') or 0) / 1e6), 'Mo', flush=True)
        R = D.lecteur(f'{dos}/temperature_2m.om', entier=True); nt = R.shape[-1]; T_ = ich2.instants(Mt, r, nt)
        ks = [k for k, t in enumerate(T_) if 3 <= (t - r).total_seconds() / 3600 <= 27]
        B = ich2.bloc(R, y0, y1, x0, x1, ks[0], ks[-1] + 1)
        for q, k in enumerate(range(ks[0], ks[-1] + 1)):
            cle = T_[k].strftime('%Y-%m-%dT%H'); v = B[iy[I] - y0, ix[I] - x0, q]
            for n, i in enumerate(I):
                o = OB.get((ST[i][0], cle))
                if o is None or not np.isfinite(v[n]) or abs(v[n]) > 60: continue
                P.append((zs[i], ZM[n], v[n], o[0], np.nan if o[1] is None else o[1], i))
        print('run', dos, len(ks), 'h', round(time.time() - t0), 's ; paires', len(P), flush=True)
        try: os.remove(R.path) if hasattr(R, 'path') else None
        except Exception: pass
        if time.time() - DEB > 45 * 60: break
    if time.time() - DEB > 45 * 60: print('arrêt : temps', flush=True); break
def bilan():
  A = np.array(P, 'f8'); z, zm, tm, to, rr, si = A.T; dz = zm - z; d = to - tm
  def tab(nom, m):
      print(f'\n### {nom} : {int(m.sum())} heures, {len(set(si[m].astype(int)))} stations', flush=True)
      for a, b in [(-400, -150), (-150, -50), (-50, 50), (50, 150), (150, 250), (250, 400), (400, 700)]:
          k = m & (dz >= a) & (dz < b)
          if k.sum() < 30: print(f'  station de {a} à {b} m sous le terrain du modèle : trop peu ({int(k.sum())} h)'); continue
          md = np.median(dz[k]); g = np.median(d[k]) / md * 100 if abs(md) > 40 else np.nan
          print(f'  station de {a:4d} à {b:4d} m sous le terrain : {int(k.sum()):5d} h, {len(set(si[k].astype(int))):3d} st., écart médian {md:5.0f} m | mesure - modèle à son terrain : médiane {np.median(d[k]):+.2f} °C '
                f'(quartiles {np.percentile(d[k], 25):+.1f} / {np.percentile(d[k], 75):+.1f}) | soit {g:+.2f} °C/100 m ; standard {0.65 * md / 100:+.2f} °C')
  pr = np.nan_to_num(rr, nan=-1)
  tab('Il précipite (au moins 0,5 mm/h mesuré), modèle à 1 °C ou moins à son terrain', (pr >= .5) & (tm <= 1))
  tab('Il précipite fort (au moins 1,5 mm/h), modèle à 1 °C ou moins', (pr >= 1.5) & (tm <= 1))
  tab('Il précipite, modèle entre 1 et 3 °C', (pr >= .5) & (tm > 1) & (tm <= 3))
  tab('Témoin : sec, de jour comme de nuit, modèle à 3 °C ou moins', (pr == 0) & (tm <= 3))

bilan()
