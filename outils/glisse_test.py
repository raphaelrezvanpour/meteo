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
        wx, wn, wr = MO.poids_ens3((dt.date.fromisoformat(D_) - RI.date()).days)   # poids propres au maxi, au mini et à la pluie (réglage du 16/12)
        if w <= 0: av.append(np.abs(T[it] - T2[it]).max()); continue
        e_x.append(np.abs(T[it].max(0) - ((1 - wx) * T2[it].max(0) + wx * mx[k])).max())
        e_n.append(np.abs(T[it].min(0) - ((1 - wn) * T2[it].min(0) + wn * mn[k])).max())
        e_r.append(np.abs(P[ip].sum(0) - ((1 - wr) * P2[ip].sum(0) + wr * rr[k])).max())
    av_tot = max(av or [0]); k4 = [d for d, w in zip(G['dates'], G['w']) if (dt.date.fromisoformat(d) - RI.date()).days <= 4]
    verif(av_tot < 1e-9 and all(w == 0 for d, w in zip(G['dates'], G['w']) if d in k4) and len(k4) >= 4, f'jours jusqu\'à J+4 ({k4[-1]}) : poids nul, températures intactes à tous les pas (écart max {av_tot:.2g} °C)')
    verif(len(e_x) >= 4, f'{len(e_x)} jours glissés')
    verif(max(e_r) < 1e-6, f'pluie du jour à la cible (écart max {max(e_r):.2g} mm)')
    print(f'       maxi du jour : écart à la cible au plus {max(e_x):.2f} °C ; mini : {max(e_n):.2f} °C (au pas posé exactement, un voisin peut dépasser un peu)')
    verif(max(e_x) < .6 and max(e_n) < .6, 'maxi et mini du jour à moins de 0,6 °C de la cible')
    dD = np.abs(np.diff(T - T2, axis=0)).max()
    verif(dD < 2.1, f'décalage continu d\'un pas au suivant (saut max {dD:.2f} °C ; décalage du maxi {2 * .5:.1f} °C, du mini {1.5 * .5:.2f} °C au plus)')
    verif((P >= -1e-9).all(), 'pluie jamais négative')
    # iso 0 et limite pluie-neige : elles suivent le glissement (suit_glisse), sinon la température glissée les contredit
    if J.get('z0'):
        DG = T - T2; Z0 = np.array([[np.nan if x is None else x for x in r] for r in J['z0']], 'f8').T; Zg = np.maximum(0, MO.suit_glisse(Z0, DG))
        vu = np.isfinite(Z0) & (pas[:, None] >= 120)
        c1 = lambda t, z: int((vu & (np.round(t) >= 1) & (z < 50)).sum())   # « au moins 1 °C mais iso 0 au sol » (le site affiche alors « – »)
        ec = lambda t, z: MO.GR * z - t   # écart au profil standard (lieu au niveau de la mer) : une inversion le fait grandir
        a0, a1, a2 = c1(T2, Z0), c1(T, Z0), c1(T, Zg); e1 = np.nanmax(np.abs(ec(T, Z0) - ec(T2, Z0))[vu]); e2 = np.nanmax(np.abs(ec(T, Zg) - ec(T2, Z0))[vu & (Zg > 0)])
        print(f'       villes, dès J+5, médiane simulée : « ≥ 1 °C, iso 0 au sol » {a0} avant, {a1} après glissement sans suivi, {a2} avec ; écart au profil standard changé de {e1:.1f} °C au plus sans suivi, {e2:.2g} avec')
        verif(a2 <= a0 and e2 < 1e-6, 'iso 0 qui suit le glissement : pas de nouveau « ≥ 1 °C, iso 0 au sol », pas d\'inversion fabriquée ni effacée')
        verif(np.allclose(np.where(np.isfinite(Z0), MO.suit_glisse(Z0, DG) - Z0, 0), np.where(np.isfinite(Z0), DG / MO.GR, 0)) and (np.abs(Zg - Z0)[(pas[:, None] < 120) & np.isfinite(Z0)] < 1e-9).all(),
              'iso 0 déplacée de ΔT / 0,0065 m, intacte jusqu\'à J+4')
    # jour sec dans le mélange : la pluie va là où la forme la met
    h = np.array([3., 6, 9, 12, 15, 18, 21, 24, 27]); T1 = np.tile(np.array([2., 1, 3, 6, 7, 5, 3, 2, 1])[:, None], (1, 2)); P1 = np.zeros((9, 2))
    Fo = np.zeros((9, 2)); Fo[4, 0] = 3.
    _, Pn = MO.glisse(h, T1, P1, [(0., 24., .5, np.array([9., 9.]), np.array([0., 0.]), np.array([4., 4.]))], forme=Fo)
    verif(abs(Pn[:8, 0].sum() - 2) < 1e-9 and abs(Pn[4, 0] - 2) < 1e-9 and abs(Pn[:8, 1].sum() - 2) < 1e-9 and np.ptp(Pn[:8, 1]) < 1e-9,
          'jour sec : 2 mm placés au pas de la forme (point 1), à parts égales sans forme (point 2)')

# ---------- 1 bis. suit_glisse : l'iso 0 (et la limite pluie-neige) bouge avec la température glissée
Z = np.array([[1200., np.nan, -300.], [800., 2000., 0.]]); dT = np.array([[0., 1., -1.3], [np.nan, -2., .65]])
Zs = MO.suit_glisse(Z, dT)
verif(Zs[0, 0] == 1200 and np.isnan(Zs[0, 1]) and abs(Zs[0, 2] - (-300 - 200)) < 1e-6 and Zs[1, 0] == 800 and abs(Zs[1, 1] - (2000 - 2 / .0065)) < 1e-6 and abs(Zs[1, 2] - 100) < 1e-6,
      'suit_glisse : 0 °C -> rien ; −1,3 °C -> −200 m (iso 0 virtuelle, sous le relief) ; +0,65 °C -> +100 m ; NaN gardés')
# profil standard (−0,65 °C / 100 m) au lieu z : t = GR (z0 − z) ; après glissement de ΔT, t + ΔT et l'iso 0 suivie restent dans le même profil
z = np.array([300., 891., 1500.]); z0 = np.array([1200., 1050., 2200.]); t = MO.GR * (z0 - z); d = np.array([2.1, -1.4, .8])
verif(np.allclose(t + d, MO.GR * (MO.suit_glisse(z0, d) - z)), 'profil standard : température glissée et iso 0 suivie restent cohérentes')

# ---------- 1 ter. melange de bout en bout (IFS seul, synthétique, rien de téléchargé) : la température glisse, l'iso 0 et la limite pluie-neige suivent
import tempfile, io, contextlib
def melange_synth(glisse_on):
    os.environ['GLISSE_ENS'] = '1' if glisse_on else '0'
    RIs = '2026-12-16T00:00:00Z'; pas_ = list(range(3, 145, 3)) + list(range(150, 241, 6)); n = 2; RIq = MO.heure(RIs)
    t = np.array([[2 + 3 * np.sin(2 * np.pi * (s - 9) / 24) for s in pas_]] * n); z0v = np.array([[900. + 100 * np.cos(s / 30) for s in pas_], [1500.] * len(pas_)])
    jours = dict(run=RIs, pas=pas_, t=t.tolist(), tp=np.cumsum(np.full((n, len(pas_)), .4), 1).tolist(), w=np.full((n, len(pas_)), 10.).tolist(), g=np.full((n, len(pas_)), 20.).tolist(),
                 c=np.full((n, len(pas_)), 80.).tolist(), z0=z0v.round().astype(int).tolist(), z0v=z0v.round().astype(int).tolist(), l7=(z0v - 150).round().astype(int).tolist())
    S = {k: [np.zeros(n, 'f4') for _ in range(2)] for k in ('t', 'r', 'n', 'w', 'g', 'cl', 'cm', 'ch')}
    dates = [(RIq + dt.timedelta(days=k)).date().isoformat() for k in range(1, 10)]
    med = dict(dates=dates, tx=np.full((9, n), 9.), tn=np.full((9, n), -4.), rr=np.full((9, n), 1.), zg=np.zeros(n), run=dt.datetime(2026, 12, 16, 6, tzinfo=UTC))
    info = dict(za=np.zeros(n), arp=None, icon=None, gfs=None, gefs=None, gsp=None, zi=None, ens=dict(med=med))
    d0 = os.getcwd(); os.chdir(tempfile.mkdtemp())   # ni biais ni poids appris : poids fixes, pas de correction des biais
    try:
        with contextlib.redirect_stdout(io.StringIO()) as o: MO.melange('2026-12-16T12:00:00Z', 2, S, jours, np.array([45.3, 45.2]), np.array([5.8, 5.7]), info=info)
    finally: os.chdir(d0); os.environ.pop('GLISSE_ENS', None)
    A = lambda k: np.array([[np.nan if x is None else x for x in r] for r in jours[k]], 'f8')
    return A('t'), A('z0'), A('l7'), np.array(pas_), o.getvalue()
t0_, z0_, l0_, pas_, _ = melange_synth(False); t1_, z1_, l1_, _, log1 = melange_synth(True)
dT_ = t1_ - t0_; loin = pas_ >= 120; pres = pas_ < 96
verif(np.abs(dT_[:, loin]).max() > .5 and np.abs(dT_[:, pres]).max() < 1e-6, f'melange : la température glisse au-delà de J+4 (jusqu\'à {np.abs(dT_).max():.1f} °C), rien avant')
verif(np.allclose((z1_ - z0_)[:, loin], (dT_ / MO.GR)[:, loin], atol=16) and np.abs((z1_ - z0_)[:, pres]).max() < 1e-6, f'melange : iso 0 déplacée de ΔT / 0,0065 (à 16 m près : températures publiées au dixième ; écart max {np.abs((z1_ - z0_) - dT_ / MO.GR)[:, loin].max():.0f} m), intacte avant J+4')
verif(np.allclose(l1_ - l0_, z1_ - z0_, atol=1.01), 'melange : limite pluie-neige (l7) déplacée comme l\'iso 0')
verif('déplacées avec le glissement' in log1, 'melange : le journal le dit')

# ---------- 2. poids_maxi
PJ = MO.POIDS_FIXES['j_t']
P0, P1, Ph = MO.poids_maxi(PJ, MO.part_apres_midi(dt.datetime(2026, 1, 1, 3, tzinfo=UTC))), MO.poids_maxi(PJ, MO.part_apres_midi(dt.datetime(2026, 1, 1, 12, tzinfo=UTC))), MO.poids_maxi(PJ, .5)
verif(all(abs(P0[m] - PJ[m]) < 1e-12 for m in PJ), 'la nuit (3 h UTC) : poids inchangés')
verif(abs(P1['icon'] - max(PJ['icon'], MO.ICON_MAXI)) < 1e-12 and abs(sum(P1.values()) - 1) < 1e-12, f"12 h UTC : ICON-EU {P1['icon']:.2f}, somme {sum(P1.values()):.3f}")
verif(abs(P1['ifs'] / P1['gfs'] - PJ['ifs'] / PJ['gfs']) < 1e-9, 'les autres modèles gardent leurs proportions')
verif(abs(Ph['icon'] - (PJ['icon'] + MO.ICON_MAXI) / 2) < 1e-12, 'à mi-chemin (9 h ou 18 h UTC) : moitié du changement')
verif(MO.poids_ens3(4) == (0., 0., 0.) and MO.poids_ens3(5) == (0., .2, .6) and MO.poids_ens3(6) == (.3, .2, .6) and abs(MO.poids_ens3(8)[0] - .4) < 1e-12 and MO.poids_ens3(9) == (.5, .2, .7),
      'poids de la médiane (maxi, mini, pluie) : J+4 0/0/0, J+5 0/0,2/0,6, J+6 0,3/0,2/0,6, J+8 0,4, J+9 0,5/0,2/0,7')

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
