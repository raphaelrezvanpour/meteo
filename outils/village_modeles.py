"""Étude jetable (18/12, demande de Raph) : ce que voit chaque modèle, au village de Saint-Pierre-de-Chartreuse (891 m), le jour JOUR.

Lance la même lecture que la collecte (modeles.py, collecte.py, ich2.py) pour UN point, et écrit dans le journal, pas par pas (heure de Paris) :
relief du modèle au point, température au relief du modèle, température ramenée au village (−0,65 °C / 100 m, même règle que la collecte),
iso 0 du modèle, précipitations du pas et neige du pas quand le modèle la donne. Ne publie rien.
Usage : python outils/village_modeles.py <modele>   (icon, gfs, arpege, ifs, ch2)
"""
import sys, os, subprocess, datetime as dt, traceback
sys.path.insert(0, '.')
import numpy as np
from zoneinfo import ZoneInfo

LA, LO, ZV = 45.3418, 5.816, 891.
JOUR = os.environ.get('JOUR', '2026-12-22')
GR = .0065
PZ, UTC = ZoneInfo('Europe/Paris'), dt.timezone.utc
la, lo = np.array([LA]), np.array([LO])


def v0(x):
    """Valeur scalaire du point (tableau d'un point, liste, ou nombre)."""
    if x is None: return float('nan')
    a = np.asarray(x, 'f8').ravel()
    return float(a[0]) if a.size else float('nan')


def run_dt(r):
    if isinstance(r, dt.datetime): return r if r.tzinfo else r.replace(tzinfo=UTC)
    return dt.datetime.fromisoformat(str(r).replace('Z', '+00:00'))


def tableau(nom, run, oro, T, TP, Z0=None, SN=None, extra=None):
    """T, TP (cumul), Z0, SN (cumul) : dict heure d'échéance -> valeur. Écrit les pas du jour JOUR (et le pas qui y entre)."""
    run = run_dt(run); oro = v0(oro)
    print(f'\n=== {nom} : run du {run:%d/%m %H} UTC ; relief du modèle au point {oro:.0f} m (village {ZV:.0f} m)', flush=True)
    print('heure (Paris) | T relief | T village | iso 0 | précip. du pas | dont neige' + (' | ' + ' | '.join(extra) if extra else ''))
    hs = sorted(T); tot = tot_n = 0.
    for i, h in enumerate(hs):
        t = (run + dt.timedelta(hours=h)).astimezone(PZ)
        if t.date().isoformat() != JOUR: continue
        tr = v0(T[h]); tv = tr + GR * (oro - ZV) if np.isfinite(oro) else float('nan')
        hp = max([x for x in (TP or {}) if x < h], default=None)
        p = v0(TP[h]) - v0(TP[hp]) if TP and h in TP and hp is not None else float('nan')
        s = v0(SN[h]) - v0(SN[hp]) if SN and h in SN and hp in SN else float('nan')
        z = v0(Z0.get(h)) if Z0 and h in Z0 else float('nan')
        if np.isfinite(p): tot += p
        if np.isfinite(s): tot_n += s
        pas = f'{h - hp} h' if hp is not None else ''
        ex = (' | ' + ' | '.join(f'{v0(e[h]) if h in e else float("nan"):.1f}' for e in extra.values())) if extra else ''
        print(f'{t:%H} h | {tr:5.1f} °C | {tv:5.1f} °C | {z:5.0f} m | {p:5.1f} mm ({pas}) | {s:5.1f} mm{ex}', flush=True)
    print(f'total du jour : {tot:.1f} mm' + (f', dont neige {tot_n:.1f} mm' if SN else ''), flush=True)


def icon():
    import modeles as MO
    r = MO.icon_eu(la, lo)
    tableau('ICON-EU (DWD)', r['run'], r['oro'], r['t'], r['tp'], r.get('z0'), r.get('sn'))


def gfs():
    import modeles as MO
    r = MO.gfs(la, lo)
    fz = r.get('fz') or {}; print('GFS : part gelée (CPOFP) lue sur', len(fz), 'pas', flush=True)
    tableau('GFS (NOAA)', r['run'], r['oro'], r['t'], r['tp'], r.get('z0'), r.get('sn'), extra={'part gelée %': {h: 100 * v0(x) for h, x in fz.items()}} if fz else None)


def arpege():
    import modeles as MO
    r = MO.arpege(la, lo)
    print('ARPEGE : clés', sorted(r.keys()), flush=True)
    tableau('ARPEGE (Météo-France)', r['run'], r['oro'], r['t'], r['tp'], r.get('z0'), r.get('sn'))


def ifs():
    import collecte as C, modeles as MO
    J = C.semaine(la, lo, np.array([ZV]))
    print('IFS : clés', sorted(J.keys()), flush=True)
    run = run_dt(J['run']); pas = J['pas']
    try: zi = v0(MO.relief_ifs(J['run'], la, lo))
    except Exception as e: print('relief IFS indisponible', repr(e)[:150]); zi = float('nan')
    def d(k):   # colonnes de la collecte : une liste par point (pas), ou par pas (points) ; ramené à {pas : valeur}
        if J.get(k) is None: return None
        a = np.asarray(J[k], 'f8')
        if a.ndim == 2 and a.shape[0] == 1: a = a[0]
        elif a.ndim == 2 and a.shape[1] == 1: a = a[:, 0]
        return {h: a[i] for i, h in enumerate(pas) if i < len(a)}
    ex = {k: d(k) for k in ('tl', 'l7') if J.get(k) is not None}
    tableau('IFS (CEPMMT)', run, zi, d('t'), d('tp'), d('z0'), d('sf'), extra=ex or None)
    if ex: print('(tl : température de l’air libre d’IFS à 891 m, lue dans son profil ; l7 : limite des 70 % de neige d’après son profil)')


def ch2():
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'omfiles', 's3fs'], check=False)
    import ich2
    r = ich2.lire(la, lo)
    Z0 = {}
    try:
        D = ich2.Depot(); R = ich2.dernier_run(D); rr, dos, M = R
        ix, iy, dedans, _ = ich2.points(la, lo); y, x = int(iy[0]), int(ix[0])
        L = D.lecteur(f'{dos}/freezing_level_height.om'); nt = L.shape[-1]; Ts = ich2.instants(M, rr, nt)
        B = ich2.bloc(L, y, y + 1, x, x + 1, 0, nt)
        Z0 = {int(round((T - rr).total_seconds() / 3600)): float(B[0, 0, k]) for k, T in enumerate(Ts)}
        print('ICON-CH2 : iso 0 lu (freezing_level_height),', len(Z0), 'pas', flush=True)
    except Exception as e: print('ICON-CH2 : iso 0 illisible', repr(e)[:200], flush=True)
    tableau('ICON-CH2 (MeteoSwiss)', r['run'], r['oro'], r['t'], r['tp'], Z0, r.get('sn'))


def liste():
    """Runs ICON-CH2 présents dans le dépôt Open-Meteo (S3) et dans la collection STAC de MeteoSwiss (source d'origine)."""
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'omfiles', 's3fs'], check=False)
    import ich2, requests
    D = ich2.Depot(); now = dt.datetime.now(UTC); print('maintenant', now.isoformat())
    for k in range(2):
        d = (now - dt.timedelta(days=k)).date(); dos = f'data_run/{ich2.MODELE}/{d:%Y/%m/%d}'
        for x in D.ls(dos):
            fs = D.ls(f'{dos}/{x}'); M = D.json(f'{dos}/{x}/meta.json') if 'meta.json' in fs else None
            vt = (M or {}).get('valid_times') or []
            print(f'Open-Meteo {dos}/{x} : {len(fs)} fichiers, meta {"oui" if M else "non"}, créé {(M or {}).get("created_at")}, {len(vt)} pas', flush=True)
    try:
        r = requests.post('https://data.geo.admin.ch/api/stac/v1/search', json={'collections': ['ch.meteoschweiz.ogd-forecasting-icon-ch2'], 'limit': 200}, timeout=60).json()
        ref = sorted({f.get('properties', {}).get('forecast:reference_datetime') for f in r.get('features', [])} - {None})
        print('MeteoSwiss STAC : runs vus', ref[-6:])
    except Exception as e: print('STAC illisible', repr(e)[:200])

if __name__ == '__main__':
    for m in (sys.argv[1:] or ['ch2', 'gfs', 'arpege', 'icon', 'ifs']):
        try: globals()[m]()
        except Exception: print(f'\n=== {m} : ÉCHEC'); traceback.print_exc()
