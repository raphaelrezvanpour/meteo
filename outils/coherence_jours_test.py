"""Essai hors ligne (aucun téléchargement) des corrections de cohérence des jours du 18/12 (audit de la publication de 11 h 51) :
  1. risque de pluie (pq) calculé sur le pas seul (modeles.risque_pas), y compris sur les deux moitiés des pas ajoutés au-delà de 144 h (densifie3, pluies) ;
  2. iso 0 / limite pluie-neige des pas ajoutés : voir outils/iso3_test.py ;
  3. rafale jamais sous le vent moyen (densifie3, modeles.borne_rafales).

  python outils/coherence_jours_test.py                                  # données synthétiques
  python outils/coherence_jours_test.py <archive.npz> <previsions.json>  # en plus : les 49 villes d'une vraie publication (archive du même calcul,
                                                                         # branche historique, prev/AAAAMMJJHH.npz) : créneaux « risque >= 70 % mais sec » avant / après"""
import datetime as dt, json, os, sys, types
import numpy as np
os.environ.setdefault('RETARD_PENTE', '0')   # 18/12 : poids exacts attendus ; la baisse du poids selon le retard du run (modeles.RETARD_PENTE) est essayée à part (outils/retard_test.py)
sys.modules.setdefault('eccodes', types.ModuleType('eccodes')); sys.modules.setdefault('cv2', types.ModuleType('cv2'))
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import modeles as MO
ok = True
def verif(c, m):
    global ok
    print(('  ok  ' if c else '  ÉCHEC ') + m); ok &= bool(c)

# ---- 1) risque_pas
X = np.array([[0, .2, .5, np.nan], [0, .1, .5, np.nan], [0, .3, 0, 1.], [np.nan, 0, .2, np.nan]])   # modèles x points
verif(list(MO.risque_pas(X)) == [0, 50, 75, 100], f'risque_pas : part des modèles disponibles >= 0,2 mm sur le pas ({list(MO.risque_pas(X))})')

# ---- densifie3 synthétique : 3 points, pas de 6 h après 144 h
run = '2026-12-17T12:00:00Z'; RI = MO.heure(run); fin = 162; MO.fin_j7 = lambda r: fin
pas = list(range(3, 145, 3)) + [150, 156, 162, 168]; n = 3; ip = {s: j for j, s in enumerate(pas)}
def serie(f): return [[f(i, s) for s in pas] for i in range(n)]
# pluie de chaque modèle (IFS, GFS) sur le pas de 6 h 156 -> 162 : point 0 : 4 mm chacun, GFS la met toute dans la 2e moitié ;
# point 1 : 1 mm chacun, à parts égales ; point 2 : sec
PL = np.zeros((2, len(pas), n)); PL[:, ip[162], 0] = 4; PL[:, ip[162], 1] = 1
cum = lambda i, s: float(PL[0, :ip[s] + 1, i].sum()) if s in ip else None
jours = dict(run=run, pas=list(pas), t=serie(lambda i, s: 2.), tp=serie(cum), pq=serie(lambda i, s: 100 if (i < 2 and s == 162) else 0),
             w=serie(lambda i, s: {0: 10, 1: 30, 2: 5}[i] if s != 162 else {0: 10, 1: 40, 2: 5}[i]), g=serie(lambda i, s: {0: 25, 1: 36, 2: 12}[i]), c=serie(lambda i, s: 80),
             a=serie(lambda i, s: 200), z0=serie(lambda i, s: 1000), l7=serie(lambda i, s: 800))
def gtp(T):   # cumul de GFS : point 0 rien avant 159 h ; point 1 moitié-moitié
    s = int(round((T - RI).total_seconds() / 3600)); v = np.zeros(n)
    v[0] = 0 if s <= 159 else 4; v[1] = {156: 0, 159: .5}.get(s, 1 if s > 159 else 0); return v
def gg(T):   # rafales de GFS : souffle surtout dans la 1re moitié (la 2e reçoit peu : 4 km/h au point 0, sous le vent moyen)
    s = int(round((T - RI).total_seconds() / 3600)); return np.array([{156: 50, 159: 50, 162: 8}.get(s, 30)] * n, 'f8')
src = {'t': lambda T: np.full(n, 2.), 'tp': gtp, 'g': gg}
aj = MO.densifie3(jours, src, np.zeros(n) + 45, np.zeros(n) + 5.8, fin=fin, pluies=PL)
P = jours['pas']; k1, k2 = P.index(159), P.index(162)
q1, q2 = [r[k1] for r in jours['pq']], [r[k2] for r in jours['pq']]
tp = np.array(jours['tp'], 'f8'); R1, R2 = tp[:, k1] - tp[:, k1 - 1], tp[:, k2] - tp[:, k1]
print('  pas ajoutés', aj, '; pluie 156-159 h', list(R1), '159-162 h', list(R2), '; risque', q1, q2)
verif(q1[0] == 0 and q2[0] == 100 and R1[0] == 0 and R2[0] == 4, 'point 0 : moitié sèche -> risque 0 % (avant : 100 % recopié), moitié arrosée -> 100 %')
verif(q1[1] == 100 and q2[1] == 100 and abs(R1[1] - .5) < .01, 'point 1 : 0,5 mm dans chaque moitié -> 100 % et 100 %')
verif(q1[2] == 0 and q2[2] == 0, 'point 2 : sec -> 0 %')
G, W = np.array(jours['g'], 'f8'), np.array(jours['w'], 'f8')
verif(all(G[i, j] >= max(W[i, j], W[i, j - 1]) for i in range(n) for j in (k1, k2)), f'rafales des deux moitiés >= vent moyen à leurs bouts (rafales {G[:, k1].tolist()} / {G[:, k2].tolist()}, vent {W[:, k1 - 1].tolist()} -> {W[:, k2].tolist()})')
verif(G[0, k1] == 25 and G[1, k2] == 40, 'rafale de 6 h gardée sur sa moitié ; relevée au vent moyen (40) là où le partage la mettait dessous')
# sans pluies : comportement d'avant (risque de 6 h sur les deux moitiés)
j2 = json.loads(json.dumps({**jours, 'pas': pas, 'pas_gfs': None}))
j2 = dict(run=run, pas=list(pas), t=serie(lambda i, s: 2.), tp=serie(cum), pq=serie(lambda i, s: 100 if (i < 2 and s == 162) else 0))
MO.densifie3(j2, src, np.zeros(n) + 45, np.zeros(n) + 5.8, fin=fin)
verif([r[j2['pas'].index(159)] for r in j2['pq']] == [100, 100, 0], 'sans pluies des modèles : risque de 6 h recopié (comme avant)')

# ---- borne_rafales
J = dict(w=[[10, 20, 30, None]], g=[[12, 15, 35, 40]])
nb = MO.borne_rafales(J)
verif(J['g'] == [[12, 20, 35, 40]] and nb == 1, f'borne_rafales : rafale du pas >= vent au début et à la fin du pas ({J["g"]})')

# ---- melange de bout en bout (IFS + GFS synthétiques, rien de téléchargé) : part de GFS dans l'iso 0, risque des pas d'origine et des moitiés ajoutées
import tempfile, io, contextlib
UTC = dt.timezone.utc; RIs = '2026-12-16T00:00:00Z'; RIq = MO.heure(RIs); n = 2
pas_ = list(range(3, 145, 3)) + list(range(150, 241, 6)); MO.fin_j7 = lambda r: 216
pluieI = {s: (2. if s == 150 else .4 if s == 99 else 0.) for s in pas_}             # IFS : 2 mm de 144 à 150 h ; 0,4 mm de 96 à 99 h
cumI = np.cumsum([pluieI[s] for s in pas_])
hG = list(range(3, 241, 3)); pluieG = {s: (2. if s == 150 else 0.) for s in hG}       # GFS : ses 2 mm tous entre 147 et 150 h ; sec de 96 à 99 h
cumG = dict(zip(hG, np.cumsum([pluieG[s] for s in hG])))
G = dict(run=RIq, oro=np.zeros(n), h=hG, t={s: np.full(n, 2.) for s in hG}, tp={s: np.full(n, cumG[s]) for s in hG}, g={s: np.full(n, 20.) for s in hG},
         w={s: np.full(n, 10. if s != 147 else 30.) for s in hG}, c={s: np.full(n, 80.) for s in hG}, a={s: np.full(n, 200.) for s in hG},
         z0={s: np.full(n, 1300. if s == 147 else 1000.) for s in hG})   # pic de 300 m de l'iso 0 de GFS à 147 h
jours_ = dict(run=RIs, pas=list(pas_), t=np.full((n, len(pas_)), 2.).tolist(), tp=np.tile(cumI, (n, 1)).tolist(), w=np.full((n, len(pas_)), 10.).tolist(),
              g=np.full((n, len(pas_)), 20.).tolist(), c=np.full((n, len(pas_)), 80.).tolist(), a=np.full((n, len(pas_)), 200.).tolist(),
              z0=np.full((n, len(pas_)), 1000).tolist(), z0v=np.full((n, len(pas_)), 1000).tolist(), l7=np.full((n, len(pas_)), 800).tolist())
S_ = {k: [np.zeros(n, 'f4') for _ in range(2)] for k in ('t', 'r', 'n', 'w', 'g', 'cl', 'cm', 'ch')}
info = dict(za=np.zeros(n), arp=None, icon=None, gfs=G, gefs=None, gsp=None, zi=None, ens=None)
d0 = os.getcwd(); os.chdir(tempfile.mkdtemp())   # ni biais ni poids appris : poids fixes (IFS 0,30, GFS 0,15)
try:
    with contextlib.redirect_stdout(io.StringIO()) as o: MO.melange('2026-12-16T12:00:00Z', 2, S_, jours_, np.array([45.3, 45.2]), np.array([5.8, 5.7]), info=info)
finally: os.chdir(d0)
log = o.getvalue(); P_ = jours_['pas']; q = lambda k, s: jours_[k][0][P_.index(s)]
print('  melange :', [l for l in log.splitlines() if 'pas de 3 h' in l or 'rafales des jours' in l])
verif(147 in (jours_.get('pas_gfs') or []), 'melange : pas de 3 h ajoutés au-delà de 144 h')
verif(q('z0', 147) == 1100, f"melange : iso 0 à 147 h = 1 000 + 300 / 3 = 1 100 m (part de GFS 1/3 ; avant : 1 150 m, borne) -> {q('z0', 147)}")
verif(q('pq', 147) == 0 and q('pq', 150) == 100, f"melange : risque 144-147 h (sec) 0 %, 147-150 h (2 mm) 100 % (règle d'avant, PQ_PAS=0 : 100 % recopié sur les deux) -> {q('pq', 147)}, {q('pq', 150)}")
verif(q('pq', 99) == 50 and q('pq', 96) == 0 and q('pq', 102) == 0, f"melange : risque au pas seul (96-99 h : IFS seul 0,4 mm -> 50 % ; avant et après : 0 % ; règle d'avant : 50 % sur les 3 pas) -> {q('pq', 96)}, {q('pq', 99)}, {q('pq', 102)}")
verif(q('g', 147) >= max(q('w', 144), q('w', 147)) and q('g', 150) >= max(q('w', 147), q('w', 150)), f"melange : rafales des moitiés >= vent moyen (vent {q('w', 144)}, {q('w', 147)}, {q('w', 150)} ; rafales {q('g', 147)}, {q('g', 150)})")

# ---- vraie publication : les 49 villes (pluie de chaque modèle archivée)
if len(sys.argv) > 2:
    A = np.load(sys.argv[1]); D = json.load(open(sys.argv[2])); JP = D['jours']
    pasA = [int(x) for x in A['j_pas']]; aj0 = JP.get('pas_gfs') or []; nV = len(D['villes'])
    assert [s for s in JP['pas'] if s not in aj0] == pasA, 'archive et previsions.json : pas différents'
    Xm = np.array([A[f'j_{k}_p'] for k in ('ifs', 'arp', 'icon', 'gfs')], 'f8')   # modèles x pas x villes
    # risque aux pas d'origine : nouvelle règle (ICON-CH2 avec sa part là où il vote, comme melange)
    PQn = MO.risque_pas(Xm)
    Wc = np.array(A['j_ch2_wp'], 'f8'); Xc = np.array(A['j_ch2_p'], 'f8'); mk = Wc > 0
    if mk.any():
        Ds = ~np.isnan(Xm); nd = Ds.sum(0); wo = np.where(Ds, ((1 - Wc) / np.maximum(nd, 1))[None], 0.); dc = np.isfinite(Xc); wc = np.where(dc, Wc, 0.)
        with np.errstate(invalid='ignore'): pQ = ((wo * ((Xm >= .2) & Ds)).sum(0) + wc * ((Xc >= .2) & dc)) / np.maximum(wo.sum(0) + wc, 1e-9)
        PQn = np.where(mk, np.round(100 * pQ), PQn)
    # previsions.json « dé-densifié » (pas d'origine), pq remplacé, puis densifie3 avec un GFS qui partage la pluie comme dans la publication
    ii = [JP['pas'].index(s) for s in pasA]; J0 = {k: ([[r[j] for j in ii] for r in v] if isinstance(v, list) and len(v) == nV and isinstance(v[0], list) else v) for k, v in JP.items()}
    J0['pas'] = pasA; J0.pop('pas_gfs', None); J0['pq'] = PQn.T.astype(int).tolist()
    TPp = np.array(JP['tp'], 'f8'); PA = JP['pas']
    def ftp(T):   # « cumul de GFS » = cumul publié : densifie3 retrouve le partage de la publication (à l'arrondi près)
        return TPp[:, PA.index(int(round((T - MO.heure(JP['run'])).total_seconds() / 3600)))]
    MO.fin_j7 = lambda r: aj0[-1] + 3
    src = {'t': lambda T: np.zeros(nV), 'tp': ftp}
    ajr = MO.densifie3(J0, src, np.zeros(nV) + 45, np.zeros(nV) + 5, parts={}, pluies=Xm)
    verif(ajr == aj0, f'villes : mêmes pas ajoutés que la publication ({len(ajr)})')
    R0 = lambda J_: np.round(np.diff(np.array(J_['tp'], 'f8'), axis=1), 1)   # pluie de chaque pas (créneau i -> i + 1), comme le site
    Ra, Rb = R0(JP), R0(J0); Qa, Qb = np.array(JP['pq'], 'f8')[:, 1:], np.array(J0['pq'], 'f8')[:, 1:]
    verif(np.abs(Ra - Rb).max() <= .11, f'villes : mêmes quantités que la publication (écart max {np.abs(Ra - Rb).max():.2f} mm)')
    deb = MO.heure(JP['run']); hs = np.array(JP['pas'][:-1]); m47 = hs >= 47   # créneaux des jours du mélange (dès dimanche 20, 0 h)
    for nom, Q in (('avant', Qa), ('après', Qb)):
        c1 = int(((Q >= 70) & (Ra < .1))[:, m47].sum()); c2 = int(((Q >= 20) & (Ra < .2))[:, m47].sum()); c3 = int(((Q < 30) & (Ra >= .2))[:, m47].sum()); c4 = int(((Q <= 10) & (Ra >= 1))[:, m47].sum())
        print(f'  villes, {nom} : risque >= 70 % mais sec {c1} ; goutte « pas de pluie prévue » (>= 20 %, < 0,2 mm) {c2} ; pluie >= 0,2 mm à moins de 30 % {c3} ; >= 1 mm à 10 % ou moins {c4} (sur {int(m47.sum()) * nV} créneaux)')
    verif(int(((Qb >= 50) & (Ra < .1))[:, m47].sum()) <= int(((Qa >= 50) & (Ra < .1))[:, m47].sum()) // 5, 'villes : « risque >= 50 % mais sec » divisé par 5 au moins')
print('TOUT BON' if ok else 'IL Y A DES ÉCHECS'); sys.exit(0 if ok else 1)
