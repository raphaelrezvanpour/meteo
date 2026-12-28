"""Prévision de neige par station : AROME (1 km) sur 2 jours, IFS ensuite ; neige au sol vue par satellite (NASA VIIRS)."""
import io, json, math, time, datetime as dt, numpy as np, requests, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
ST = json.load(open('stations3d.json')); GR = json.load(open('grilles.json')); R = requests.Session()
NIV = lambda s: [s['h'], round((s['h'] + s['b']) / 2 / 50) * 50, s['b']]
# ---- stations de ski en plus (28/12, Raph : pas seulement 43) : stations_ski.json (outils/stations_ski.py), même calcul que les autres, en bas et en haut des pistes.
# Points AROME autour de chacune : grille de 0,01° (± 0,06° de latitude, ± 0,09° de longitude), altitude lue dans outils/relief_carte.npz (même relief que
# grilles.json, écart moyen de 5 à 25 m). Chaque heure est réduite tout de suite aux valeurs de la station (Arome.x) : presque rien en mémoire ni dans la partie AROME.
def plus():
    """[dict(id, n, la, lo, h, b, g : tableau (lat, lon, altitude))], ou [] (jamais bloquant)"""
    try:
        from scipy.ndimage import map_coordinates
        L = json.load(open('stations_ski.json', encoding='utf-8')); e = np.load('outils/relief_carte.npz')['e'].astype('f4'); my = lambda la: np.degrees(np.arcsinh(np.tan(np.radians(la)))); o = []
        for i, n, la, lo, b, h in L:
            A, O = [x.ravel() for x in np.meshgrid(round(la, 2) + np.arange(-6, 7) * .01, round(lo, 2) + np.arange(-9, 10) * .01, indexing='ij')]
            z = map_coordinates(e, [(my(51.5) - my(A)) * 100 - .5, (O + 12.6) * 100 - .5], order=1, mode='nearest'); m = z > 5
            if m.sum() >= 60: o.append(dict(id=i, n=n, la=la, lo=lo, h=h, b=b, g=np.stack([A[m], O[m], z[m]], 1)))
        return o
    except Exception as ex: print('stations en plus indisponibles :', repr(ex)[:150], flush=True); return []
PLUS = plus()
def tw(t, rh):   # température du thermomètre mouillé (Stull)
    rh = np.clip(rh, 5, 100); return t * np.arctan(.151977 * np.sqrt(rh + 8.313659)) + np.arctan(t + rh) - np.arctan(rh - 1.676331) + .00391838 * rh ** 1.5 * np.arctan(.023101 * rh) - 4.686035
class Arome:
    """Accumule, heure par heure, les valeurs d'AROME autour de chaque station, classées par altitude."""
    def __init__(s):
        s.p = {k: np.array(v) for k, v in GR.items()}; s.o = {k: [] for k in GR}; s.x = {q['id']: [] for q in PLUS}; s.d = 0.
        if PLUS: s.P = np.concatenate([q['g'] for q in PLUS]); s.c = np.cumsum([0] + [len(q['g']) for q in PLUS])
    def heure(s, champs, en):
        for k, p in s.p.items(): s.o[k].append({n: en(c, p[:, 0], p[:, 1]) for n, c in champs.items()})
        if not s.x: return
        t = time.time()
        try:
            O = {n: np.asarray(en(c, s.P[:, 0], s.P[:, 1]), 'f8') for n, c in champs.items()}; R_ = {}
            for q, a, b in zip(PLUS, s.c[:-1], s.c[1:]): R_[q['id']] = reduit(q['g'][:, 2], {n: v[a:b] for n, v in O.items()}, [q['h'], q['b']], borne=True)
            for i, v in R_.items(): s.x[i].append(v)
        except Exception as ex: print('stations en plus : abandonnées', repr(ex)[:150], flush=True); s.x = {}
        s.d += time.time() - t
    def __getstate__(s): return {k: v for k, v in s.__dict__.items() if k not in ('P', 'c')}   # partie AROME (parallele.py) : les points ne servent plus
def sol(jours=9):
    """Altitude de la limite de la neige au sol, d'après les images claires les plus récentes."""
    z = 8; n = 2 ** z * 256; px = lambda lo: (lo + 180) / 360 * n; py = lambda la: (1 - np.arcsinh(np.tan(np.radians(la))) / math.pi) / 2 * n; C = {}
    def tuile(d, x, y):
        for e in range(3):
            try:
                q = R.get(f'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_NDSI_Snow_Cover/default/{d}/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', timeout=40)
                return np.asarray(Image.open(io.BytesIO(q.content)).convert('RGBA')) if q.status_code == 200 else None
            except Exception: time.sleep(2)
    J = [(dt.datetime.now(dt.timezone.utc).date() - dt.timedelta(days=i)).isoformat() for i in range(1, jours + 1)]; T = sorted({(int(px(a)) // 256, int(py(b)) // 256) for p in GR.values() for b, a, _ in p})
    with ThreadPoolExecutor(6) as ex: I = dict(zip([(d, *t) for d in J for t in T], ex.map(lambda a: tuile(*a), [(d, *t) for d in J for t in T])))
    o = {}
    for k, p in GR.items():
        h, v, dd = [], [], []
        for la, lo, al in p:
            x, y = int(px(lo)), int(py(la))
            for d in J:
                m = I.get((d, x // 256, y // 256))
                if m is None: continue
                r, g, b, a = m[y % 256, x % 256].astype(int)
                if a > 0 and r > 200: s = 1. if g < 185 else .4 if g < 215 else .15
                elif (r, g, b) == (0, 255, 0): s = 0.
                else: continue
                h.append(al); v.append(s); dd.append(d); break
        if len(h) < 30: o[k] = None; continue
        h, v = np.array(h), np.array(v); Z = np.arange(400, 3600, 25); err = [((v - 1 / (1 + np.exp(-(h - q) / 120))) ** 2).sum() for q in Z]; o[k] = dict(z=int(Z[int(np.argmin(err))]), part=round(float(v.mean()), 2), date=max(set(dd), key=dd.count), min=int(h.min()), max=int(h.max()))
    return o
def ifs(la, lo, fin=144):
    """Profils verticaux IFS : 0 °C, limite pluie-neige, et surface."""
    B = 'https://storage.googleapis.com/ecmwf-open-data'; now = dt.datetime.now(dt.timezone.utc); pas = list(range(3, fin + 1, 3)); from scipy.ndimage import map_coordinates   # B : copie Google (19/12)
    for i in range(8):
        d = now - dt.timedelta(hours=6 * i); z = d.hour // 12 * 12; u = lambda s, e: f'{B}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/oper/{d:%Y%m%d}{z:02d}0000-{s}h-oper-fc.{e}'
        if R.get(u(pas[-1], 'index'), timeout=30).status_code == 200: break
    N = ['1000', '925', '850', '700', '600', '500']
    def un(s):
        for e in range(5):
            try:
                o = {}
                for q in map(json.loads, R.get(u(s, 'index'), timeout=60).text.splitlines()):
                    if (q['levtype'] == 'pl' and q['param'] in ('t', 'r', 'gh') and q['levelist'] in N) or (q['levtype'] == 'pl' and q['param'] in ('u', 'v') and q['levelist'] in ('850', '700')) or (q['levtype'] == 'sfc' and q['param'] in ('tp', 'tcc', '10fg', '10fg3', 'max_10fg3')):
                        b = R.get(u(s, 'grib2'), headers={'Range': f"bytes={q['_offset']}-{q['_offset'] + q['_length'] - 1}"}, timeout=60); assert b.status_code == 206; g = ec.codes_new_from_message(b.content); v = ec.codes_get_values(g).reshape(721, 1440); ec.codes_release(g); o[q['param'] + q.get('levelist', '')] = map_coordinates(v, [(90 - la) / .25, ((lo + 180) % 360) / .25], order=1, mode='grid-wrap')
                T, H, G = (np.array([o[k + n] for n in N]) for k in ('t', 'r', 'gh')); T = T - 273.15; W = tw(T, H)
                def haut(X, seuil):   # plus haute altitude où X dépasse encore le seuil
                    r = []
                    for j in range(X.shape[1]):
                        x, g = X[:, j], G[:, j]; k = np.where(x > seuil)[0]
                        if not len(k): r.append(max(0, g[0] + (x[0] - seuil) / .0065)); continue
                        k = k[-1]; r.append(g[k] if k == len(x) - 1 else g[k] + (x[k] - seuil) / (x[k] - x[k + 1]) * (g[k + 1] - g[k]))
                    return np.array(r)
                # vent (km/h) à l'altitude de la limite pluie-neige, entre 850 et 700 hPa : sert à juger si l'air refroidi par la fonte reste sur place
                vz = None
                if all(k in o for k in ('u850', 'v850', 'u700', 'v700')):
                    lim_ = haut(W, .7); a = np.clip((lim_ - G[2]) / np.maximum(G[3] - G[2], 1), 0, 1); vz = (np.hypot(o['u850'], o['v850']) * (1 - a) + np.hypot(o['u700'], o['v700']) * a) * 3.6
                return dict(iso=haut(T, 0), lim=haut(W, .7), T=T, G=G, tp=o['tp'] * 1000, c=o['tcc'], g=next((o[k] for k in ('10fg', '10fg3', 'max_10fg3') if k in o), np.zeros(len(la))) * 3.6, w7=None, vz=vz)
            except Exception as x: print('  IFS montagne', s, repr(x)[:80], flush=True); time.sleep(4 * (e + 1))
        raise RuntimeError('IFS')
    with ThreadPoolExecutor(5) as ex: return f'{d:%Y-%m-%d}T{z:02d}:00:00Z', pas, list(ex.map(un, pas))
def noyau(al, v, z, l=170): w = np.exp(-((al - z) / l) ** 2) + 1e-6; return float((w * v).sum() / w.sum())
def mer_nuages(al, l, lm, r=None):
    """Mer de nuages à une heure donnée, d'après les points AROME 1 km autour d'une station : le relief sert de sonde verticale.
    al : altitudes des points ; l : nuages bas (0-1, nuages de la colonne au-dessus du point) ; lm : nuages bas et moyens ; r : pluie (mm/h).
    Profil par tranches de 100 m (au moins 3 points) : la nappe part de la tranche la plus basse et monte tant que les nuages bas couvrent au moins
    la moitié des points ; son sommet est l'altitude où ils passent sous 50 %. Mer de nuages si la nappe couvre au moins 200 m de relief et
    10 points (nuages bas >= 60 % en moyenne), sans pluie, et si au-dessus les nuages bas tombent sous 20 % et le ciel est dégagé de nuages bas et moyens (<= 30 % en moyenne, <= 35 % dans les 400 m au-dessus du
    sommet, sur au moins 12 points). Les voiles d'altitude ne comptent pas : au-dessus de la nappe, c'est « soleil voilé ».
    Renvoie l'altitude du sommet (m, arrondie à 50) ou 0."""
    ok = np.isfinite(l) & np.isfinite(lm); al, l, lm = al[ok], l[ok], lm[ok]; r = (r[ok] if r is not None else np.zeros_like(l))
    if len(al) < 30: return 0
    q = (al // 100).astype(int); P = [(k, float(l[q == k].mean())) for k in np.unique(q) if (q == k).sum() >= 3]
    if len(P) < 4 or P[0][1] < .5: return 0
    n = 0
    while n + 1 < len(P) and P[n + 1][1] >= .5 and P[n + 1][0] == P[n][0] + 1: n += 1
    if n < 1 or n + 1 >= len(P): return 0
    (k0, a), (k1, b) = P[n], P[n + 1]; top = k0 * 100 + 50 + (k1 - k0) * 100 * (a - .5) / max(a - b, 1e-3)
    d, u, v = al < top, al >= top, (al >= top) & (al < top + 400)
    if d.sum() < 10 or u.sum() < 12 or r[d].mean() >= .1 or l[d].mean() < .6 or l[u].mean() > .2: return 0
    if lm[u].mean() <= .3 and lm[v].mean() <= .35: return int(round(top / 50) * 50)
    return 0
def reduit(al, o, Z, borne=False):
    """une heure d'AROME autour d'une station (al : altitudes des points ; o : champs aux points) → limite pluie-neige et valeurs aux altitudes Z.
    lim : None (pas assez de pluie), ('s', altitude la plus basse : tout en neige), ('p', la plus haute : tout en pluie) ou ('z', altitude où la neige fait la moitié).
    borne : altitude hors du relief des points (sommet d'un glacier, fond de vallée) : valeurs lues au bord du relief, température ramenée à 6,5 °C par km."""
    tot, nei = o['r'], o['n']; ok = tot >= .1; lim = None
    if ok.sum() >= 25:     # limite lue dans AROME : altitude où la neige fait la moitié des précipitations
        f = np.clip(nei[ok] / tot[ok], 0, 1); a = al[ok]; q = np.arange(200, 3800, 50); e = ((f[None] - 1 / (1 + np.exp(-(a[None] - q[:, None]) / 90))) ** 2).sum(1); z50 = float(q[int(np.argmin(e))])
        lim = ('s', float(a.min())) if f.mean() > .97 else ('p', float(a.max())) if f.mean() < .03 else ('z', z50)
    Y = [float(np.clip(z, np.sort(al)[3], np.sort(al)[-4])) if borne else z for z in Z]
    # nuages et humidité à chaque altitude (sommet, milieu, bas), et mer de nuages : relief = sonde verticale
    return dict(lim=lim, t=[noyau(al, o['t'], y) - .0065 * (z - y) for y, z in zip(Y, Z)], g=[noyau(al, o['g'], y) for y in Y], r=[noyau(al, tot, y, 260) for y in Y], c1=noyau(al, o['c'], sum(Y) / len(Y) if borne else Y[1]), cm=noyau(al, o['c'], sum(Y) / len(Y), 120) if borne else None,
                c=[noyau(al, o['c'], y, 120) for y in Y], h=[noyau(al, o['h'], y, 120) if 'h' in o else None for y in Y], mer=mer_nuages(al, o['l'], o['lm'], tot) if 'l' in o else 0)
cmmm = lambda t: float(np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1.0, .75, .6]))     # cm de neige par mm d'eau (même table sur le site : app.js, CMM)
# Abaissement de la limite pluie-neige sous de fortes précipitations par temps calme (« isothermie ») : la neige qui fond sous la limite prend sa
# chaleur à l'air, qui se refroidit vers 0 °C ; si le vent ne renouvelle pas cet air, la limite descend. AROME (1,3 km) le simule sur ses 48 h ;
# IFS (9 km, peu de niveaux) le lisse : au-delà, on estime la descente possible par un bilan d'énergie et on l'affiche comme une fourchette
# (« neige dès 1 200 m, jusqu'à 900 m sous les fortes chutes ») sans toucher aux cumuls.
#   chaleur prise par la fonte de P mm d'eau : Lf * P ; pour amener à 0 °C une couche de Δ m sous la limite (gradient Γ) : cp * ρ * Γ * Δ² / 2
#   -> Δ = EFF * sqrt(2 Lf P / (cp ρ Γ)), avec P = pluie tombée pendant le temps de séjour de l'air (L_ADV / vent, de 1 à 6 h).
# EFF (part de la fonte qui refroidit vraiment la couche) et L_ADV (taille d'un massif) sont des hypothèses, pas des valeurs mesurées : à recaler
# sur des cas réels (écart AROME - IFS dans les 48 h, ou limites observées). Seuils : au moins 1 mm/h, vent au plus 30 km/h, descente d'au moins 150 m.
ISO_LF, ISO_CP, ISO_RHO, ISO_G, ISO_EFF, ISO_LADV, ISO_MAX = 334e3, 1005., 1.15, .0065, .5, 30., 600.
def abaisse(tp, vz, lim, h0):
    """tp : pluie heure par heure (mm), vz : vent à la limite (km/h), lim : limite (m) ; heures >= h0 seulement. Renvoie la limite basse (m) ou -1."""
    lb = np.full(len(lim), -1.)
    for h in range(h0, len(lim)):
        if tp[h] < 1. or vz[h] > 30.: continue
        tau = float(np.clip(ISO_LADV / max(vz[h], 1.), 1, 6)); n = int(math.ceil(tau)); P = float(tp[max(0, h - n + 1):h + 1].sum()) * tau / n
        d = min(ISO_MAX, ISO_EFF * math.sqrt(2 * ISO_LF * P / (ISO_CP * ISO_RHO * ISO_G)))
        if d >= 150: lb[h] = max(0., lim[h] - d)
    return lb
def points(): return np.array([s['la'] for s in ST + PLUS]), np.array([s['lo'] for s in ST + PLUS])   # points des profils IFS : les 43 stations, puis celles en plus
def case(la, lo): return f'{math.floor(la * 2)}_{math.floor(lo * 2)}'   # fichier d'une station en plus : carreau d'un demi-degré (même règle dans site/pages/montagne.js)
def ecrit_plus(M, d):
    """stations en plus (M['plus'], retirées de M) → <d>/ski/<case>.json, lus par la page Montagne à la demande : {run, heures, arome, s: {id: …}}"""
    import os, shutil
    L = M.pop('plus', None) or []; shutil.rmtree(f'{d}/ski', ignore_errors=True)
    if not L: return 0
    F = {}; os.makedirs(f'{d}/ski')
    for x in L: F.setdefault(case(x['la'], x['lo']), {})[x['id']] = {k: v for k, v in x.items() if k not in ('id', 'la', 'lo')}
    for k, v in F.items(): json.dump(dict(run=M['run'], heures=M['heures'], arome=M['arome'], s=v), open(f'{d}/ski/{k}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    return len(L)
def calcule(run, NH, A, corr=None, four=None, pre=None):
    """pre : dict(ifs=résultat de ifs(), sol=résultat de sol()) déjà calculés à part (collecte en parallèle) ; sinon téléchargés ici."""
    la, lo = points(); ir, pas, I = pre['ifs'] if pre else ifs(la, lo); t0 = dt.datetime.fromisoformat(run.replace('Z', '+00:00')); i0 = dt.datetime.fromisoformat(ir.replace('Z', '+00:00')); X = [(i0 + dt.timedelta(hours=p) - t0).total_seconds() / 3600 for p in pas]
    H = list(range(1, int(X[-1]) + 1)); S = pre['sol'] if pre else sol(); out, sup = [], []
    # stations en plus : seulement si toutes les heures d'AROME sont là et si les profils IFS les contiennent (partie reprise d'un passage plus ancien : sans elles)
    x_ = getattr(A, 'x', None) or {}; en_plus = [q for q in PLUS if len(x_.get(q['id'], ())) >= NH] if len(I[0]['iso']) >= len(ST) + len(PLUS) else []
    if PLUS: print(f'stations en plus : {len(en_plus)} sur {len(PLUS)} (AROME : {getattr(A, "d", 0):.0f} s)', flush=True)
    iplus = {q['id']: len(ST) + k for k, q in enumerate(PLUS)}
    for j, s in [*enumerate(ST), *((iplus[q['id']], q) for q in en_plus)]:
        extra = j >= len(ST)
        ip = lambda f: np.interp(H, X, [f(r) for r in I]); iso, lim = ip(lambda r: r['iso'][j]), ip(lambda r: r['lim'][j]); tp = np.diff(np.r_[0, np.interp(H, X, [r['tp'][j] for r in I])]).clip(0); tp[0] = 0; cc = ip(lambda r: r['c'][j]); cc = cc / 100 if cc.max() > 1.5 else cc; al = None if extra else A.p[s['id']][:, 2]; Z = [s['h'], s['b']] if extra else NIV(s); lev = {k: [[] for _ in Z] for k in 'tgrch'}; src = []; mer = []; cm = []
        for h in H:
            if h <= NH:
                q = x_[s['id']][h - 1] if extra else reduit(al, A.o[s['id']][h - 1], Z)
                if q['lim']:
                    c_, v_ = q['lim']; lim[h - 1] = min(lim[h - 1], v_) if c_ == 's' else max(lim[h - 1], v_) if c_ == 'p' else v_; src.append(h)
                for i in range(len(Z)):
                    for k_ in 'tgrch': lev[k_][i].append(q[k_][i])
                cc[h - 1] = q['c1']; cm.append(q['c'][1] if not extra else q['cm']); mer.append(q['mer'])
            else:
                k = int(np.clip(np.searchsorted(X, h), 0, len(X) - 1)); r = I[k]
                for i, z in enumerate(Z): lev['t'][i].append(float(np.interp(z, r['G'][:, j], r['T'][:, j]))); lev['g'][i].append(float(r['g'][j] * ((1.7, 1.0) if extra else (1.7, 1.35, 1.0))[i])); lev['r'][i].append(float(tp[h - 1]))
        if corr:   # nuages : correction des autres modèles (ARPEGE, ICON-EU, GFS, IFS), voir collecte.py
            try: cc = np.clip(np.asarray(cc, 'f8') + corr(s['la'], s['lo'], H), 0, 1)
            except Exception: pass
        # nébulosité par altitude (heures d'AROME seulement ; au-delà, le site reprend « c ») : la correction des autres modèles (milieu) + l'écart
        # d'AROME entre les altitudes ; sous une mer de nuages, jamais moins que ce qu'AROME y met (un nuage bas ou un brouillard ne disparaît pas)
        cn = [[round(float(np.clip(cc[k] + lev['c'][i][k] - cm[k], 0, 1)), 2) for k in range(len(mer))] for i in range(len(Z))]
        for k, m in enumerate(mer):
            for i, z in enumerate(Z):
                if m and z < m: cn[i][k] = max(cn[i][k], round(lev['c'][i][k], 2))
        lm = np.convolve(np.pad(lim, 1, mode='edge'), [.25, .5, .25], 'valid')
        vz = ip(lambda r: r['vz'][j]) if all(r.get('vz') is not None for r in I) else None
        lb = abaisse(tp, vz, lm, NH) if vz is not None else np.full(len(H), -1.)
        n = [[round(lev['r'][i][k] * (1 / (1 + math.exp(-(z - lm[k]) / 70))) * cmmm(lev['t'][i][k]), 2) for k in range(len(H))] for i, z in enumerate(Z)]
        if extra:
            e_ = lambda x: int(x) if x == int(x) else x
            sup.append(dict(id=s['id'], la=s['la'], lo=s['lo'], z=Z, t=[[e_(round(x, 1)) for x in l] for l in lev['t']], g=[[int(round(x)) for x in l] for l in lev['g']], r=[[e_(round(x, 2)) for x in l] for l in lev['r']],
                            nei=[[e_(round(x, 2)) for x in l] for l in n], c=[e_(round(float(x), 2)) for x in cc], cn=[[e_(x) for x in l] for l in cn], hn=[[None if x is None else int(round(x)) for x in l] for l in lev['h']] if any(x is not None for x in lev['h'][0]) else None, mer=[int(m) for m in mer]))
            continue
        fj = None
        if four:   # fourchettes du jour (point le plus proche) : écarts de température (°C) et pluie basse / haute rapportée à la pluie retenue
            try:
                J4, F4 = four(s['la'], s['lo']); r1 = lambda x: None if not np.isfinite(x) else round(float(x), 1)
                fj = [[r1(f[0]), r1(f[1]), r1(f[2]), r1(f[3]), r1(f[5] / f[4]) if f[4] >= .5 else None, r1(f[6] / f[4]) if f[4] >= .5 else None, r1(f[6]), int(f[7]) if np.isfinite(f[7]) else 0] for f in F4]
            except Exception as e: print('  fourchettes', s['id'], repr(e)[:80], flush=True); fj = None
        out.append(dict(id=s['id'], f=fj, n=s['n'], m=s['m'], la=s['la'], lo=s['lo'], z=Z, iso=[int(round(x / 10) * 10) for x in iso], lim=[int(round(x / 10) * 10) for x in lm], lb=[int(round(x / 10) * 10) if x >= 0 else -1 for x in lb], r=[[round(x, 2) for x in l] for l in lev['r']], t=[[round(x, 1) for x in l] for l in lev['t']], g=[[int(round(x)) for x in l] for l in lev['g']], nei=n, c=[round(float(x), 2) for x in cc], cn=cn, hn=[[None if x is None else int(round(x)) for x in l] for l in lev['h']] if any(x is not None for x in lev['h'][0]) else None, mer=[int(m) for m in mer], sol=S.get(s['id']), lues=len(src)))
    J4 = None
    if four:
        try: J4 = four(ST[0]['la'], ST[0]['lo'])[0]
        except Exception: J4 = None
    return dict(run=run, ifs=ir, heures=len(H), arome=NH, fj=J4, stations=out, plus=sup)
if __name__ == '__main__':
    import collecte as C, os
    run, NH = C.dernier_run(); A = Arome(); prec = {}; t0 = time.time()
    with ThreadPoolExecutor(4) as ex:
        for h, fs in ex.map(lambda h: (h, [C.telecharge(C.chemin(run, '001', p, f'{h:02d}H')) for p in ('SP1', 'SP2')]), range(1, NH + 1)):
            c = {}
            for f in fs: c.update({k: v for (k, _), v in C.lire(f, C.NOMS).items()}); os.remove(f)
            tot = sum(c[k] for k in ('rain', 'snow', 'grau')); nei = c['snow'] + c['grau']; A.heure(dict(t=c['t'] - 273.15, r=np.clip(tot - prec.get('r', 0), 0, None), n=np.clip(nei - prec.get('n', 0), 0, None), g=np.hypot(c['gu'], c['gv']) * 3.6, c=(1 - (1 - c['l'] / 100) * (1 - c['m'] / 100) * (1 - .45 * c['h'] / 100)), l=c['l'] / 100, lm=1 - (1 - c['l'] / 100) * (1 - c['m'] / 100), **({'h': c['rh']} if 'rh' in c else {})), C.en); prec = dict(r=tot, n=nei)
    os.makedirs('sortie', exist_ok=True); M = calcule(run, NH, A); ecrit_plus(M, 'sortie'); json.dump(M, open('sortie/montagne.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('montagne en', round(time.time() - t0), 's')
    for s in M['stations']: print(s['n'], s['z'], 'neige 48 h', [round(sum(l[6:54])) for l in s['nei']], '5 j', [round(sum(l[6:126])) for l in s['nei']], 'limite', s['lim'][6:126:12], 'basse (fortes chutes)', [(i, x) for i, x in enumerate(s['lb']) if x >= 0][:6], 'iso', s['iso'][6:126:24], 'sol', s['sol'] and (s['sol']['z'], s['sol']['part'], s['sol']['date']), 'lues', s['lues'])
