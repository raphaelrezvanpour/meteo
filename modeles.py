"""Autres modèles, pour mélanger les prévisions aux points (villes, communes, sommets).
- ARPEGE 0,1° (Météo-France, Licence Ouverte 2.0) : horaire jusqu'à 96 h
- GFS 0,5° (NOAA, domaine public) : toutes les 3 h jusqu'à 240 h
- GEFS 0,5° moyenne et dispersion (NOAA, domaine public) : toutes les 6 h, pour les tendances jusqu'à 14 jours
- relief de chaque modèle, pour ramener les températures à la même altitude (celle d'AROME)
Chaque source est facultative : en cas d'échec elle renvoie None et le mélange se fait sans elle."""
import datetime as dt, io, json, os, time, numpy as np, requests, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates
import collecte as C

UTC = dt.timezone.utc
def heure(s): return dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
def iso(d): return d.strftime('%Y-%m-%dT%H:00:00Z')
def mondial(v, la, lo, pas):   # grille mondiale régulière, latitude 90 -> -90, longitude 0 -> 360
    return map_coordinates(np.nan_to_num(v), [(90 - la) / pas, (lo % 360) / pas], order=1, mode='grid-wrap')

# ---------------- AROME : relief du modèle
def relief_arome(run, la, lo):
    o = C.lire(C.telecharge(C.chemin(run, '0025', 'SP2', '00H06H')), {'h': 'oro'})
    return C.en(next(iter(o.values())), la, lo)

# ---------------- ARPEGE 0,1°
GA = ['000H012H', '013H024H', '025H036H', '037H048H', '049H060H', '061H072H', '073H084H', '085H096H']
def arpege(la, lo):
    t0 = time.time(); now = dt.datetime.now(UTC)
    for i in range(1, 6):
        d = now - dt.timedelta(hours=6 * i - 2); z = d.hour // 6 * 6; run = f'{d:%Y-%m-%d}T{z:02d}:00:00Z'
        if C.existe(f'{run}/arpege/01/SP1/arpege__01__SP1__{GA[3]}__{run}.grib2'): break
    else: print('ARPEGE : aucun run', flush=True); return None
    R0 = heure(run); out = {k: {} for k in ('t', 'tp', 'sn', 'g', 'w')}
    for gr in GA:
        p = f'{run}/arpege/01/SP1/arpege__01__SP1__{gr}__{run}.grib2'
        if not C.existe(p): break
        f = C.telecharge(p); o = C.lire(f, {'2t': 't', 'tp': 'tp', 'tsnowp': 'sn', 'max_i10fg': 'g', '10si': 'w'})
        for (k, h), v in o.items(): out[k][h] = C.en(v, la, lo)
        try: os.remove(f)
        except Exception: pass
    try:
        o = C.lire(C.telecharge(f'{run}/arpege/01/SP2/arpege__01__SP2__000H012H__{run}.grib2'), {'h': 'oro'}); oro = C.en(next(iter(o.values())), la, lo)
    except Exception as e: print('ARPEGE relief indisponible', repr(e)[:100], flush=True); oro = None
    H = sorted(out['t']); print('ARPEGE', run, 'jusqu’à', H[-1] if H else 0, 'h en', round(time.time() - t0), 's', flush=True)
    return dict(run=R0, oro=oro, h=H, t={h: out['t'][h] - 273.15 for h in H}, tp={h: out['tp'].get(h, 0) for h in H}, sn={h: out['sn'].get(h, 0) for h in H},
                g={h: out['g'].get(h, np.nan) * 3.6 for h in H}, w={h: out['w'].get(h, np.nan) * 3.6 for h in H})

# ---------------- NOAA : GFS et GEFS par morceaux (index .idx + requêtes partielles)
def morceaux(url, voulu):
    """voulu : {nom: fonction(ligne idx) -> bool}. Renvoie {nom: champ 2D}."""
    for essai in range(4):
        try:
            L = requests.get(url + '.idx', timeout=60).text.splitlines(); off = [int(l.split(':')[1]) for l in L]; o = {}
            for nom, f in voulu.items():
                i = next((i for i, l in enumerate(L) if f(l)), None)
                if i is None: continue
                a, b = off[i], (off[i + 1] - 1 if i + 1 < len(off) else '')
                q = requests.get(url, headers={'Range': f'bytes={a}-{b}'}, timeout=90); assert q.status_code == 206
                g = ec.codes_new_from_message(q.content); nj, ni = ec.codes_get(g, 'Nj'), ec.codes_get(g, 'Ni'); o[nom] = ec.codes_get_values(g).reshape(nj, ni); ec.codes_release(g)
            return o
        except Exception as e: err = e; time.sleep(4 * (essai + 1))
    raise RuntimeError(f'{url} {err!r}'[:200])

def gfs(la, lo, fin=240):
    t0 = time.time(); now = dt.datetime.now(UTC); B = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
    for i in range(6):
        d = now - dt.timedelta(hours=6 * i + 4); z = d.hour // 6 * 6; u = lambda s: f'{B}/gfs.{d:%Y%m%d}/{z:02d}/atmos/gfs.t{z:02d}z.pgrb2.0p50.f{s:03d}'
        if requests.head(u(fin) + '.idx', timeout=30).status_code == 200: break
    else: print('GFS : aucun run', flush=True); return None
    V = {'t': lambda l: ':TMP:2 m above ground:' in l and 'fcst' in l, 'p': lambda l: ':APCP:surface:' in l and 'hour acc' in l, 'g': lambda l: ':GUST:surface:' in l,
         'u': lambda l: ':UGRD:10 m above ground:' in l, 'v': lambda l: ':VGRD:10 m above ground:' in l, 'c': lambda l: ':TCDC:entire atmosphere:' in l}
    pas = list(range(3, fin + 1, 3))
    def un(s):
        o = morceaux(u(s), {**V, **({'z': lambda l: ':HGT:surface:' in l} if s == 3 else {})})
        return s, {k: mondial(v, la, lo, .5) for k, v in o.items()}
    with ThreadPoolExecutor(8) as ex: R = dict(ex.map(un, pas))
    # pluie : seaux de 3 h (échéances 3, 9, 15…) et de 6 h (6, 12, 18…) ; on ramène tout à des cumuls depuis le départ
    cum, c = {}, np.zeros(len(la))
    for s in pas:
        acc = R[s].get('p', 0); c = (c + acc) if s % 6 == 3 else (cum.get(s - 6, np.zeros(len(la))) + acc); cum[s] = c
    R0 = dt.datetime(d.year, d.month, d.day, z, tzinfo=UTC); print('GFS', iso(R0), 'jusqu’à', fin, 'h en', round(time.time() - t0), 's', flush=True)
    return dict(run=R0, oro=R[3].get('z'), h=pas, t={s: R[s]['t'] - 273.15 for s in pas}, tp=cum, g={s: R[s].get('g', np.nan) * 3.6 for s in pas},
                w={s: np.hypot(R[s]['u'], R[s]['v']) * 3.6 for s in pas}, c={s: R[s].get('c', np.nan) for s in pas})

def gefs(la, lo, de=216, fin=384):
    t0 = time.time(); now = dt.datetime.now(UTC); B = 'https://noaa-gefs-pds.s3.amazonaws.com'
    for i in range(6):
        d = now - dt.timedelta(hours=6 * i + 6); z = d.hour // 6 * 6; u = lambda k, s: f'{B}/gefs.{d:%Y%m%d}/{z:02d}/atmos/pgrb2ap5/{k}.t{z:02d}z.pgrb2a.0p50.f{s:03d}'
        if requests.head(u('geavg', fin) + '.idx', timeout=30).status_code == 200: break
    else: print('GEFS : aucun run', flush=True); return None
    pas = list(range(de, fin + 1, 6)); V = {'t': lambda l: ':TMP:2 m above ground:' in l, 'p': lambda l: ':APCP:surface:' in l}
    def un(s): return s, {k + q: mondial(v, la, lo, .5) for q, f in (('', 'geavg'), ('s', 'gespr')) for k, v in morceaux(u(f, s), V).items()}
    with ThreadPoolExecutor(8) as ex: R = dict(ex.map(un, pas))
    R0 = dt.datetime(d.year, d.month, d.day, z, tzinfo=UTC); print('GEFS', iso(R0), de, '->', fin, 'h en', round(time.time() - t0), 's', flush=True)
    return dict(run=R0, h=pas, t={s: R[s]['t'] - 273.15 for s in pas}, ts={s: R[s].get('ts', np.nan) for s in pas}, p={s: R[s].get('p', np.nan) for s in pas})

def relief_ifs(run_ifs, la, lo):
    d = heure(run_ifs); B = 'https://data.ecmwf.int/forecasts'; u = f'{B}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d%H}0000-0h-oper-fc'
    for l in requests.get(u + '.index', timeout=60).text.splitlines():
        e = json.loads(l)
        if e['param'] == 'z' and e['levtype'] == 'sfc':
            q = requests.get(u + '.grib2', headers={'Range': f"bytes={e['_offset']}-{e['_offset'] + e['_length'] - 1}"}, timeout=60)
            g = ec.codes_new_from_message(q.content); v = ec.codes_get_values(g).reshape(721, 1440) / 9.80665; ec.codes_release(g)
            return map_coordinates(v, [(90 - la) / .25, ((lo + 180) % 360) / .25], order=1, mode='grid-wrap')

# ---------------- le mélange
GR = .0065   # baisse de température avec l'altitude, °C par mètre
def melange(run, NH, S, jours, la, lo, ifs_ok=True):
    """Modifie S (horaire AROME) et jours (IFS) en place. Renvoie les tendances GEFS (ou None)."""
    t0 = time.time(); R0 = heure(run); zA = None; info = {}
    for nom, f in [('za', lambda: relief_arome(run, la, lo)), ('arp', lambda: arpege(la, lo)), ('gfs', lambda: gfs(la, lo)), ('gefs', lambda: gefs(la, lo)),
                   ('zi', lambda: relief_ifs(jours['run'], la, lo) if jours else None)]:
        try: info[nom] = f()
        except Exception as e: print(nom, 'indisponible :', repr(e)[:160], flush=True); info[nom] = None
    zA, A, G, E, zI = info['za'], info['arp'], info['gfs'], info['gefs'], info['zi']
    if zA is None: return None
    def vers(src, k, T, oro=None):   # valeur d'une source à l'instant T (heure entière UTC), ramenée à l'altitude AROME pour la température
        if src is None: return None
        h = int(round((T - src['run']).total_seconds() / 3600)); v = src[k].get(h)
        if v is None: return None
        return v + GR * (src['oro'] - zA) if (k == 't' and src.get('oro') is not None) else v
    def cumul(src, T):
        if src is None: return None
        h = int(round((T - src['run']).total_seconds() / 3600)); return src['tp'].get(h) if h > 0 else (np.zeros(len(la)) if h == 0 else None)
    # 1) heures AROME : 60 % AROME, 40 % ARPEGE (pluie 70 / 30)
    n = 0
    for i in range(len(S['t'])):
        T = R0 + dt.timedelta(hours=i + 1); ta = vers(A, 't', T)
        if ta is None: continue
        S['t'][i] = .6 * S['t'][i] + .4 * ta
        c1, c0 = cumul(A, T), cumul(A, T - dt.timedelta(hours=1))
        if c1 is not None and c0 is not None:
            ra = np.clip(c1 - c0, 0, None); fr = np.where(S['r'][i] > .05, np.clip(S['n'][i] / np.maximum(S['r'][i], 1e-3), 0, 1), np.clip((A['sn'].get(int((T - A['run']).total_seconds() // 3600), 0) - A['sn'].get(int((T - A['run']).total_seconds() // 3600) - 1, 0)) / np.maximum(ra, 1e-3), 0, 1))
            S['r'][i] = .7 * S['r'][i] + .3 * ra; S['n'][i] = S['r'][i] * fr
        for k in ('w', 'g'):
            v = vers(A, k, T)
            if v is not None: S[k][i] = .6 * S[k][i] + .4 * np.nan_to_num(v, nan=S[k][i])
        n += 1
    print('mélange horaire AROME + ARPEGE :', n, 'heures', flush=True)
    # 2) jours (échéances IFS) : IFS, ARPEGE et GFS, températures à l'altitude AROME, plus la dispersion entre modèles
    if jours:
        RI = heure(jours['run']); pas = jours['pas']; tI = np.array(jours['t'], 'f4').T; tpI = np.array(jours['tp'], 'f4').T; wI = np.array(jours['w'], 'f4').T; gI = np.array(jours['g'], 'f4').T; cI = np.array(jours['c'], 'f4').T
        if zI is not None: tI = tI + GR * (zI - zA)[None, :]
        T2, P2, W2, G2, C2, U2, MT, MP = [], [], [], [], [], [], [], []; prev = None
        for j, s in enumerate(pas):
            T = RI + dt.timedelta(hours=s); Tp = RI + dt.timedelta(hours=pas[j - 1] if j else 0)
            mt = {'ifs': tI[j]}; temps = [(.4 if A and vers(A, 't', T) is not None else .55, tI[j])]; pl = [(temps[0][0], tpI[j] - (tpI[j - 1] if j else 0))]; vw = [(temps[0][0], wI[j])]; vg = [(temps[0][0], gI[j])]; vc = [(.6, cI[j])]
            for src, wt in ((A, .3), (G, .3 if A and vers(A, 't', T) is not None else .45)):
                ts = vers(src, 't', T)
                if ts is None: continue
                temps.append((wt, ts)); mt['arp' if src is A else 'gfs'] = ts; c1, c0 = cumul(src, T), cumul(src, Tp)
                if c1 is not None and c0 is not None: pl.append((wt, np.clip(c1 - c0, 0, None)))
                for L, k in ((vw, 'w'), (vg, 'g')):
                    v = vers(src, k, T)
                    if v is not None: L.append((wt, np.nan_to_num(v, nan=0)))
                if src is G and vers(G, 'c', T) is not None: vc.append((.4, np.nan_to_num(G['c'][int(round((T - G['run']).total_seconds() / 3600))])))
            moy = lambda L: sum(w * v for w, v in L) / sum(w for w, _ in L)
            T2.append(moy(temps)); P2.append(moy(pl)); W2.append(moy(vw)); G2.append(moy(vg)); C2.append(moy(vc))
            # dispersion : écart entre modèles (température) et désaccord sur la pluie, ramenés à « degrés d'incertitude »
            MT.append(mt); MP.append(np.std([v for _, v in pl], axis=0) if len(pl) > 1 else np.zeros(len(la)))
        # incertitude : on retire d'abord l'écart constant de chaque modèle (relief, biais de résolution), puis on mesure ce qui varie d'un modèle à l'autre
        off = {}
        for k in ('ifs', 'arp', 'gfs'):
            d = [mt[k] - T2[j] for j, mt in enumerate(MT) if k in mt]
            if d: off[k] = np.mean(d, axis=0)
        for j, mt in enumerate(MT):
            v = [mt[k] - off[k] for k in mt]; ec_t = np.std(v, axis=0) if len(v) > 1 else np.zeros(len(la)); U2.append(ec_t + .5 * np.minimum(MP[j], 6))
        P2 = np.cumsum(np.array(P2), axis=0); col = lambda X, d=1: [[round(float(x), d) for x in r] for r in np.array(X).T]
        jours.update(t=col(T2), tp=col(P2), w=col(W2, 0), g=col(G2, 0), c=col(C2, 0), u=col(U2), source='Mélange IFS (CEPMMT, CC BY 4.0), ARPEGE (Météo-France), GFS (NOAA)')
        print('mélange des jours :', 'IFS', '+ ARPEGE' if A else '', '+ GFS' if G else '', flush=True)
    # 3) tendances GEFS au-delà
    tend = None
    if E is not None and G is not None and G.get('oro') is not None:
        tend = dict(run=iso(E['run']), pas=E['h'], t=[[round(float(x), 1) for x in r] for r in np.array([E['t'][s] + GR * (G['oro'] - zA) for s in E['h']]).T],
                    s=[[round(float(x), 1) for x in r] for r in np.array([E['ts'][s] for s in E['h']]).T], p=[[round(float(x), 1) for x in r] for r in np.array([np.nan_to_num(E['p'][s]) for s in E['h']]).T], source='NOAA, ensemble GEFS (moyenne et dispersion)')
    print('mélange en', round(time.time() - t0), 's', flush=True)
    return tend
