"""Inventaire des sources pour la carte du soleil en montagne (essai jetable) : champs, échéances, poids, valeurs en quelques points."""
import re, sys, json, time, datetime as dt, numpy as np, requests
sys.path.insert(0, 'outils'); import neige_monde as NM
from urllib.parse import unquote
S = requests.Session(); S.headers['User-Agent'] = 'Embellie-soleil-essai'
log = lambda *a: print(*a, flush=True)
def g(u, **k):
    try: return S.get(u, timeout=90, **k)
    except Exception as e: print('  ERR', u, repr(e)[:100]); return None
def h(u):
    try: r = S.head(u, timeout=30, allow_redirects=True); return r.status_code, r.headers.get('Content-Length')
    except Exception as e: return 'ERR', repr(e)[:80]
def liste(u):
    r = g(u); return sorted(set(re.findall(r'href="([^"]+)"', r.text)) - {'../'}) if r is not None and r.ok else []
PTS = [('Grenoble', 45.19, 5.72), ('Chamrousse', 45.11, 5.88), ('Annecy', 45.90, 6.13), ('Genève', 46.20, 6.14), ('Chamonix', 45.92, 6.87), ('Aiguille du Midi', 45.88, 6.89),
       ('Lyon', 45.76, 4.84), ('Chambéry', 45.57, 5.92), ('Val Thorens', 45.30, 6.58), ('Moûtiers', 45.48, 6.53), ('Clermont', 45.78, 3.09), ('Sancy', 45.53, 2.81),
       ('Pau', 43.30, -0.37), ('Pic du Midi', 42.94, 0.14), ('Bâle', 47.56, 7.59), ('Feldberg', 47.87, 8.00), ('Zurich', 47.38, 8.54), ('Säntis', 47.25, 9.34)]
print('==== DWD v1 : paramètres')
for m in ('icon-d2', 'icon-eu', 'icon'):
    base = f'https://opendata.dwd.de/weather/nwp/v1/m/{m}/p'
    P = liste(base + '/')
    print(m, len(P), 'params')
    print('   tous :', ' '.join(p.strip('/') for p in P))
    for p in ('DURSUN/', 'SUNSHINE/', 'DURSUN_M/', 'CLCL/', 'CLCT/', 'ASWDIR_S/', 'ASWDIFD_S/', 'CEILING/', 'HBAS_SC/', 'HTOP_SC/', 'CLC/'):
        if p not in P: continue
        runs = liste(f'{base}/{p}r/')
        if not runs: continue
        run = runs[-1]; f = liste(f'{base}/{p}r/{run}s/')
        print('  ', p, 'runs', [unquote(r) for r in runs[-4:]], len(f), 'échéances', f[:2], f[-2:], 'poids', h(f'{base}/{p}r/{run}s/{f[-1]}') if f else None)
        for r_ in runs[-4:]:
            ff = liste(f'{base}/{p}r/{r_}s/'); print('     run', unquote(r_), 'max', ff[-1] if ff else None, len(ff))

print('==== ECMWF IFS données ouvertes')
U = 'https://data.ecmwf.int/forecasts'; now = dt.datetime.now(dt.timezone.utc)
for k in range(0, 4):
    d = now - dt.timedelta(hours=12 * k + 7); d = d.replace(hour=d.hour // 12 * 12, minute=0, second=0, microsecond=0)
    r = g(f'{U}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-240h-oper-fc.index')
    if r is not None and r.ok: break
print('run', d)
for s in (0, 24, 150, 240):
    r = g(f'{U}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.index')
    if r is None or not r.ok: print(s, 'absent'); continue
    X = [json.loads(l) for l in r.text.splitlines() if l.strip()]
    print(s, 'h :', sorted({(x.get('levtype'), x.get('param')) for x in X if x.get('levtype') != 'pl'}))
    print('    pl :', sorted({x.get('param') for x in X if x.get('levtype') == 'pl'}), sorted({x.get('levelist') for x in X if x.get('levtype') == 'pl'}, key=lambda v: -int(v)))

print('==== ICON-D2 : DURSUN / CLCL / HSURF en quelques points')
def lit(m, p, run, step):
    base = f'https://opendata.dwd.de/weather/nwp/v1/m/{m}/p'
    t = time.time(); r = g(f'{base}/{p}/r/{run}s/PT{step:03d}H00M.grib2')
    if r is None or not r.ok: print('   ', m, p, step, 'absent'); return None
    k = NM._grib_msgs(r.content)[0]; print(f'    {m} {p} {step} h : {len(r.content)/1e6:.1f} Mo, {k.get("gridType")}, {k.get("shortName")}, {time.time()-t:.1f} s, min {np.nanmin(k["v"]):.1f} max {np.nanmax(k["v"]):.1f}')
    return k
for m in ('icon-d2', 'icon-eu'):
    base = f'https://opendata.dwd.de/weather/nwp/v1/m/{m}/p'
    P = liste(base + '/')
    psun = next((p.strip('/') for p in ('DURSUN/', 'SUNSHINE/') if p in P), None)
    runs = liste(f'{base}/CLCL/r/')
    run = None
    for r_ in runs[::-1]:
        if len(liste(f'{base}/CLCL/r/{r_}s/')) > 40: run = r_; break
    if not run: continue
    print(m, 'run', unquote(run), 'soleil :', psun)
    LA = lit(m, 'CLAT', run, 0); LO = lit(m, 'CLON', run, 0); Z = lit(m, 'HSURF', run, 0)
    if LA is None or Z is None: continue
    la, lo = LA['v'], LO['v']
    if np.nanmax(np.abs(la)) < 3.2: la, lo = np.degrees(la), np.degrees(lo)
    from scipy.spatial import cKDTree
    T = cKDTree(NM._xyz(la, lo)); _, ii = T.query(NM._xyz(np.array([p[1] for p in PTS]), np.array([p[2] for p in PTS])))
    F = {}
    for p, st in ((psun, 12), (psun, 24), (psun, 36), ('CLCL', 12), ('CLCT', 12), ('CLCM', 12), ('CLCH', 12), ('ASWDIR_S', 12), ('ASWDIR_S', 13)):
        if p is None: continue
        k = lit(m, p, run, st)
        if k is not None: F[(p, st)] = k['v']
    for n, (nom, a, b) in enumerate(PTS):
        i = ii[n]; print(f'   {nom:18s} cellule {la[i]:.2f},{lo[i]:.2f} z {Z["v"][i]:5.0f} m :', ' '.join(f'{p}{st}={v[i]:.0f}' for (p, st), v in F.items()))
    # relief comme sonde : nuages bas selon l'altitude des cellules dans un carré autour de Grenoble / Genève / Bâle
    for nom, a, b in (('Grenoble', 45.2, 5.8), ('Léman', 46.3, 6.4), ('Bâle-Forêt-Noire', 47.7, 7.8), ('Tarentaise', 45.45, 6.6)):
        m_ = (np.abs(la - a) < .3) & (np.abs(lo - b) < .4)
        if ('CLCL', 12) not in F: break
        zz = Z['v'][m_]; cl = F[('CLCL', 12)][m_]; ss = F.get((psun, 24), np.full(len(la), np.nan))[m_] - (F.get((psun, 12), np.zeros(len(la)))[m_] if (psun, 12) in F else 0)
        bins = np.arange(0, 3600, 300); q = np.digitize(zz, bins)
        print('   profil', nom, ' '.join(f'{bins[k-1]}:{cl[q==k].mean():.0f}%/{np.nanmean(ss[q==k])/3600:.1f}h(n{(q==k).sum()})' for k in np.unique(q)))
