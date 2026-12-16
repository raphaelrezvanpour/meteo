"""Essai hors ligne des réglages du 16/12 (modeles.py : glisse / glisse_jours, poids_maxi ; ens.py : lecture par maille GEFS et médiane du jour).
Aucun téléchargement.

  python outils/glisse_test.py [previsions.json]

1. glisse_jours sur les jours d'un vrai previsions.json (villes), avec une « médiane GEFS » simulée (mélange décalé de +2 °C le jour, -1,5 °C la nuit,
   pluie x 0,5 + 1,5 mm) : jours avant J+4 intacts, maxi / mini / pluie du jour à la cible, pas de saut à minuit, rien de NaN.
2. poids_maxi : la nuit rien ne change, l'après-midi ICON-EU à ICON_MAXI, somme des poids gardée.
3. ens.fiabilite avec un faux GEFS (valeurs connues par maille, membre, échéance) : fiabilité identique à l'ancienne lecture point par point,
   médiane du jour exacte, en °C."""
import datetime as dt, json, os, sys, types
import numpy as np
sys.modules.setdefault('eccodes', types.ModuleType('eccodes')); sys.modules.setdefault('cv2', types.ModuleType('cv2'))
RAC = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, RAC)
import modeles as MO
UTC = dt.timezone.utc; ok = True
def verif(c, m):
    global ok
    print(('  ok  ' if c else '  ÉCHEC ') + m); ok &= bool(c)

# ---------- 1. glisse_jours sur un vrai previsions.json
f = sys.argv[1] if len(sys.argv) > 1 else None
if f:
    D = json.load(open(f)); J = D['jours']; RI = MO.heure(J['run']); pas = np.array(J['pas'], 'f8')
    T2 = np.array(J['t'], 'f8').T; tp = np.array(J['tp'], 'f8').T; P2 = np.diff(np.r_[np.zeros((1, tp.shape[1])), tp], axis=0)   # pas x villes
    n = T2.shape[1]; zA = np.zeros(n)
    dates = sorted({(RI + dt.timedelta(hours=float(h))).date().isoformat() for h in pas})[1:-1]
    def jr(D_):
        a = (dt.datetime.fromisoformat(D_).replace(tzinfo=UTC) - RI).total_seconds() / 3600; return a, a + 24
    mx, mn, rr = [], [], []
    for D_ in dates:
        a, b = jr(D_); it = (pas >= a) & (pas < b); ip = (pas > a) & (pas <= b)
        mx.append(T2[it].max(0) + 2); mn.append(T2[it].min(0) - 1.5); rr.append(P2[ip].sum(0) * .5 + 1.5)
    med = dict(dates=dates, tx=np.array(mx), tn=np.array(mn), rr=np.array(rr), zg=np.zeros(n))
    T, P, G = MO.glisse_jours(RI, list(pas), list(T2), P2, med, zA, forme=None); T = np.array(T)
    print('run IFS', J['run'], ';', len(pas), 'pas ;', n, 'villes ; poids par jour :', [f"{d[5:]}:{w:.2f}" for d, w in zip(G['dates'], G['w'])])
    verif(np.isfinite(T).all() and np.isfinite(P).all(), 'aucune valeur NaN')
    e_x, e_n, e_r, av = [], [], [], []
    for k, D_ in enumerate(dates):
        a, b = jr(D_); it = (pas >= a) & (pas < b); ip = (pas > a) & (pas <= b); w = G['w'][k]
        if w <= 0: av.append(np.abs(T[it] - T2[it]).max()); continue
        e_x.append(np.abs(T[it].max(0) - ((1 - w) * T2[it].max(0) + w * mx[k])).max())
        e_n.append(np.abs(T[it].min(0) - ((1 - w) * T2[it].min(0) + w * mn[k])).max())
        e_r.append(np.abs(P[ip].sum(0) - ((1 - w) * P2[ip].sum(0) + w * rr[k])).max())
    av_tot = max(av or [0]); k4 = [d for d, w in zip(G['dates'], G['w']) if (dt.date.fromisoformat(d) - RI.date()).days <= 4]
    verif(av_tot < 1e-9 and all(w == 0 for d, w in zip(G['dates'], G['w']) if d in k4) and len(k4) >= 4, f'jours jusqu\'à J+4 ({k4[-1]}) : poids nul, températures intactes à tous les pas (écart max {av_tot:.2g} °C)')
    verif(len(e_x) >= 4, f'{len(e_x)} jours glissés')
    verif(max(e_r) < 1e-6, f'pluie du jour à la cible (écart max {max(e_r):.2g} mm)')
    print(f'       maxi du jour : écart à la cible au plus {max(e_x):.2f} °C ; mini : {max(e_n):.2f} °C (au pas posé exactement, un voisin peut dépasser un peu)')
    verif(max(e_x) < .6 and max(e_n) < .6, 'maxi et mini du jour à moins de 0,6 °C de la cible')
    dD = np.abs(np.diff(T - T2, axis=0)).max()
    verif(dD < 2.1, f'décalage continu d\'un pas au suivant (saut max {dD:.2f} °C ; décalage du maxi {2 * .5:.1f} °C, du mini {1.5 * .5:.2f} °C au plus)')
    verif((P >= -1e-9).all(), 'pluie jamais négative')
    # jour sec dans le mélange : la pluie va là où la forme la met
    h = np.array([3., 6, 9, 12, 15, 18, 21, 24, 27]); T1 = np.tile(np.array([2., 1, 3, 6, 7, 5, 3, 2, 1])[:, None], (1, 2)); P1 = np.zeros((9, 2))
    Fo = np.zeros((9, 2)); Fo[4, 0] = 3.
    _, Pn = MO.glisse(h, T1, P1, [(0., 24., .5, np.array([9., 9.]), np.array([0., 0.]), np.array([4., 4.]))], forme=Fo)
    verif(abs(Pn[:8, 0].sum() - 2) < 1e-9 and abs(Pn[4, 0] - 2) < 1e-9 and abs(Pn[:8, 1].sum() - 2) < 1e-9 and np.ptp(Pn[:8, 1]) < 1e-9,
          'jour sec : 2 mm placés au pas de la forme (point 1), à parts égales sans forme (point 2)')

# ---------- 2. poids_maxi
PJ = MO.POIDS_FIXES['j_t']
P0, P1, Ph = MO.poids_maxi(PJ, MO.part_apres_midi(dt.datetime(2026, 1, 1, 3, tzinfo=UTC))), MO.poids_maxi(PJ, MO.part_apres_midi(dt.datetime(2026, 1, 1, 12, tzinfo=UTC))), MO.poids_maxi(PJ, .5)
verif(all(abs(P0[m] - PJ[m]) < 1e-12 for m in PJ), 'la nuit (3 h UTC) : poids inchangés')
verif(abs(P1['icon'] - max(PJ['icon'], MO.ICON_MAXI)) < 1e-12 and abs(sum(P1.values()) - 1) < 1e-12, f"12 h UTC : ICON-EU {P1['icon']:.2f}, somme {sum(P1.values()):.3f}")
verif(abs(P1['ifs'] / P1['gfs'] - PJ['ifs'] / PJ['gfs']) < 1e-9, 'les autres modèles gardent leurs proportions')
verif(abs(Ph['icon'] - (PJ['icon'] + MO.ICON_MAXI) / 2) < 1e-12, 'à mi-chemin (9 h ou 18 h UTC) : moitié du changement')
verif(MO.poids_ens3(4) == (0., 0., 0.) and MO.poids_ens3(5) == (0., .2, .6) and MO.poids_ens3(6) == (.5, .2, .6) and MO.poids_ens3(9) == (.5, .2, .7),
      'poids de la médiane (maxi, mini, pluie) : J+4 0/0/0, J+5 0/0,2/0,6, J+6 0,5/0,2/0,6, J+9 0,5/0,2/0,7')

# ---------- 3. ens.fiabilite avec un faux GEFS
import ens
rng = np.random.default_rng(1); rg = dt.datetime(2026, 12, 16, 6, tzinfo=UTC)
la = np.r_[rng.uniform(41.3, 51.2, 3000), 45.0, 45.0, 45.24]; lo = np.r_[rng.uniform(-5.2, 9.6, 3000), 5.0, 5.0, 5.24]   # deux points dans la même maille, un au bord
grille = {c: rng.normal(size=(361, 720)) for c in 'ptxn'}
class R:
    def __init__(s, text='', content=b''): s.text, s.content = text, content
champs = ('APCP:surface', 'TMP:2 m above ground', 'TMAX:2 m above ground', 'TMIN:2 m above ground')
def faux_get(u, a=None, b=None):
    if u.endswith('.idx'): return R(text='\n'.join(f'{i + 1}:{i * 100}:d=x:{c}:x' for i, c in enumerate(champs + ('HGT:surface',))))
    s = int(u.split('.f')[-1]); k = u.split('/')[-1].split('.')[0]; i = a // 100
    return R(content=json.dumps([k, s, i]).encode())
def faux_champ(b, la_, lo_):
    k, s, i = json.loads(b.decode()); m = ens.MEMBRES.index(k)
    j = np.clip(np.round((90 - la_) / .5).astype(int), 0, 360); ii = np.round((lo_ % 360) / .5).astype(int) % 720
    if i == 4: return (300 + 10 * grille['p'][j, ii]).astype('f4')   # relief
    c = 'ptxn'[i]; v = grille[c][j, ii] * (1 + .1 * m) + .05 * s
    return (np.abs(v) * 3 if c == 'p' else 273.15 + 5 + 3 * v + (3 if c == 'x' else -3 if c == 'n' else 0)).astype('f4')
ens.get, ens.champ, ens.runs = faux_get, faux_champ, lambda now=None: (None, rg)
nouveau = ens.fiabilite(la, lo, now=rg, ix_q=np.arange(3000, 3003))
import importlib.util, subprocess
src = subprocess.run(['git', '-C', RAC, 'show', 'origin/essai:ens.py'], capture_output=True, text=True).stdout
if src:
    sp = importlib.util.spec_from_loader('ens_avant', loader=None); ea = importlib.util.module_from_spec(sp); exec(src, ea.__dict__)
    ea.get, ea.champ, ea.runs = faux_get, faux_champ, lambda now=None: (None, rg)
    avant = ea.fiabilite(la, lo, now=rg)
    verif(avant['dates'] == nouveau['dates'] and all(np.allclose(avant[c], nouveau[c], equal_nan=True) for c in ('f', 'pa', 'st')),
          f"fiabilité identique à l'ancienne lecture point par point ({len(nouveau['dates'])} jours, {len(la)} points)")
M = nouveau['med']; d0 = dt.date.fromisoformat(M['dates'][2]); ss = [s for s in range(6, 361, 6) if (rg + dt.timedelta(hours=s - 1)).date() == d0]
X = np.array([np.max([faux_champ(json.dumps([k, s, 2]).encode(), la, lo) for s in ss], 0) for k in ens.MEMBRES]) - 273.15
Pp = np.array([np.sum([faux_champ(json.dumps([k, s, 0]).encode(), la, lo) for s in ss], 0) for k in ens.MEMBRES])
verif(np.allclose(M['tx'][2], np.median(X, 0), atol=1e-4) and np.allclose(M['rr'][2], np.median(Pp, 0), atol=1e-4), f"médiane du maxi et de la pluie du {d0} exacte à tous les points (°C, mm)")
verif(-30 < float(np.mean(M['tn'])) < 40 and M['tx'].shape == (len(M['dates']), len(la)), f"mini en °C (moyenne {np.mean(M['tn']):.1f}) ; {len(M['dates'])} jours jusqu'au {M['dates'][-1]} (TMAX / TMIN jusqu'à {ens.FIN_XN} h)")
verif(M['tx'][0, 3000] == M['tx'][0, 3001] and np.allclose(M['zg'], 300 + 10 * grille['p'][np.round((90 - la) / .5).astype(int), np.round((lo % 360) / .5).astype(int) % 720], atol=1e-3),
      'même maille, même valeur ; relief GEFS à tous les points')
gq = nouveau['gq']; verif(gq is not None and abs(gq['v'][2, 0, 3, 0] - M['tx'][2, 3000]) < 1e-4, 'archive de l\'étude (stations) : la médiane archivée est celle du mélange, en °C')
# ---------- 4. l'étude (outils/etude_ens.py) recopie les mêmes fonctions et réglages : ils doivent rester identiques
import ast
def corps(src, nom):
    for n in ast.walk(ast.parse(src)):
        if isinstance(n, (ast.FunctionDef, ast.Assign)) and (getattr(n, 'name', None) == nom or (isinstance(n, ast.Assign) and any(getattr(t, 'id', None) == nom for t in n.targets))):
            if isinstance(n, ast.FunctionDef) and n.body and isinstance(n.body[0], ast.Expr) and isinstance(getattr(n.body[0], 'value', None), ast.Constant): n.body = n.body[1:]   # sans la docstring
            return ast.dump(n)
fe = os.path.join(RAC, 'outils', 'etude_ens.py')
if os.path.exists(fe):
    sm, se = open(os.path.join(RAC, 'modeles.py')).read(), open(fe).read()
    dif = [x for x in ('GLISSE_ENS', 'ICON_MAXI', 'poids_ens', 'poids_ens3', 'part_apres_midi', 'poids_maxi', 'glisse') if corps(sm, x) != corps(se, x) or corps(sm, x) is None]
    verif(not dif, 'outils/etude_ens.py : mêmes réglages et mêmes fonctions que modeles.py' + (f' (différents : {dif})' if dif else ''))
print('tout est bon' if ok else 'ÉCHECS ci-dessus'); sys.exit(0 if ok else 1)
