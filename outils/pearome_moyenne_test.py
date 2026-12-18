"""Essai hors ligne du risque de pluie des heures AROME = moyenne de PE-AROME et de la part des modèles sur la même fenêtre de 3 h (p3).
1. modeles.melange de bout en bout (AROME, ARPEGE, ICON-EU synthétiques, rien de téléchargé) : S['p3'] = part des modèles qui font tomber au moins
   0,2 mm sur les lignes i − 1, i, i + 1 (heure d'avant, l'heure, la suivante : fenêtre [t − 1 h, t + 2 h] du risque PE-AROME lu par le site) ;
   pq (±2 h) inchangé ; archive : mix_p3.
2. collecte : colonne cles2 « p3 » (octet2), relue comme le site (DEC2.p3 : octet / 2,5).
3. (si on donne une copie de la branche historique) la mesure sur les relevés : python3 outils/pearome_moyenne_test.py [<historique extrait>]
   (<historique>/prev/*.npz et <historique>/obs/*.json.gz) : outils/pearome_mesure.py, la moyenne doit battre PE-AROME seul.
Lancer depuis la racine du dépôt."""
import os, sys, io, json, tempfile, contextlib, subprocess, datetime as dt
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); RAC = os.path.dirname(ICI); sys.path.insert(0, RAC)
import modeles as MO, collecte as C
ok = []
def verif(c, m): ok.append(bool(c)); print('  ok ' if c else '  ÉCHEC ', m, flush=True)

print('1. melange de bout en bout : p3')
UTC = dt.timezone.utc; RUN = '2026-12-18T00:00:00Z'; R0 = MO.heure(RUN); n, NH = 3, 12
# pluie de l'heure (ligne i = heure qui finit à R0 + i + 1)
RA = np.zeros((NH, n), 'f4'); RA[5, 0] = 1.; RA[4, 2] = RA[5, 2] = .15                  # AROME : point 0, 1 mm ligne 5 ; point 2, 2 x 0,15 mm (0,3 mm sur 3 h)
RP = np.zeros((NH, n)); RP[5, 0] = 1.; RP[9, 1] = .5                                     # ARPEGE : point 0 comme AROME ; point 1, 0,5 mm ligne 9
RI = np.zeros((NH, n)); RI[9, 1] = .5                                                    # ICON-EU : point 1, 0,5 mm ligne 9
def src(R):
    h = list(range(0, NH + 2)); cum = np.vstack([np.zeros(n), np.cumsum(R, 0), np.tile(np.cumsum(R, 0)[-1], (1, 1))])
    return dict(run=R0, oro=np.zeros(n), h=h, t={k: np.full(n, 3.) for k in h}, tp={k: cum[min(k, NH)] for k in h}, w={k: np.full(n, 10.) for k in h},
                g={k: np.full(n, 20.) for k in h}, c={k: np.full(n, 80.) for k in h}, a={k: np.full(n, 200.) for k in h})
S = {k: [np.zeros(n, 'f4') for _ in range(NH)] for k in ('t', 'n', 'w', 'g', 'cl', 'cm', 'ch')}
S['t'] = [np.full(n, 3., 'f4') for _ in range(NH)]; S['r'] = [RA[i].copy() for i in range(NH)]
info = dict(za=np.zeros(n), arp=src(RP), icon=src(RI), gfs=None, gefs=None, gsp=None, zi=None, ens=None)
d0 = os.getcwd(); tmp = tempfile.mkdtemp(); os.chdir(tmp)
try:
    with contextlib.redirect_stdout(io.StringIO()) as o: MO.melange(RUN, NH, S, None, np.array([45.3, 45.2, 45.1]), np.array([5.8, 5.7, 5.6]), nA=n, archive='archive/x.npz', info=info)
    A = dict(np.load('archive/x.npz')) if os.path.exists('archive/x.npz') else {}
finally: os.chdir(d0)
P3 = np.array(S.get('p3', []), 'f8'); PQ = np.array(S['pq'], 'f8')
att = np.zeros((NH, n)); att[4:7, 0] = 67; att[8:11, 1] = 67; att[4:6, 2] = 33   # à la main (voir l'en-tête)
verif(P3.shape == (NH, n), f'S["p3"] publié : {P3.shape} (heures x points)')
if P3.shape == (NH, n):
    verif(np.array_equal(P3, att), f'p3 = part des 3 modèles à >= 0,2 mm sur [i − 1, i + 1] -> point 0 {P3[:, 0].astype(int).tolist()}, point 1 {P3[:, 1].astype(int).tolist()}, point 2 {P3[:, 2].astype(int).tolist()}')
verif(PQ[3, 0] == 67 and PQ[7, 0] == 67 and PQ[3, 2] == 33 and PQ[7, 2] == 0, f'pq inchangé (±2 h, plus large que p3) : point 0 {PQ[:, 0].astype(int).tolist()}')
verif('mix_p3' in A and np.array_equal(A['mix_p3'].astype('f8'), att), 'archive : mix_p3 (villes) = p3')

print('2. collecte : colonne cles2 p3, relue comme le site')
verif('p3' in C.CC2, f'cles2 = {C.CC2}')
b = C.octet2('p3', np.array([0, 33, 50, 67, 100, np.nan], 'f4')); lu = [None if x >= 255 else round(x / 2.5) for x in b.tolist()]
verif(lu == [0, 33, 50, 67, 100, None], f'octet -> site (DEC2.p3) : {b.tolist()} -> {lu}')

if len(sys.argv) > 1:
    print('3. mesure sur les relevés (historique extrait :', sys.argv[1] + ')')
    r = subprocess.run([sys.executable, '-I', os.path.join(ICI, 'pearome_mesure.py'), sys.argv[1], os.path.join(tmp, 'cas.npz'), '--json'], capture_output=True, text=True)
    print(r.stdout[-3000:], r.stderr[-1500:])
    try: M = json.loads(r.stdout.strip().splitlines()[-1])
    except Exception: M = None
    verif(M is not None and M['brier']['moyenne'] < M['brier']['pe'] - .005, f"Brier (pluie >= 0,2 mm en 3 h) : PE-AROME {M and M['brier']['pe']:.4f}, moyenne {M and M['brier']['moyenne']:.4f}" if M else 'mesure illisible')
    verif(M is not None and abs(M['fiab']['moyenne_sec'] - M['fiab']['reel_sec']) < abs(M['fiab']['pe_sec'] - M['fiab']['reel_sec']),
          f"créneaux secs (< 0,2 mm) : affiché {M and M['fiab']['pe_sec']:.1f} % (PE-AROME) -> {M and M['fiab']['moyenne_sec']:.1f} %, réel {M and M['fiab']['reel_sec']:.1f} %" if M else 'mesure illisible')
print('tout est bon' if all(ok) else f'{ok.count(False)} ÉCHEC(S)', f'({sum(ok)}/{len(ok)})'); sys.exit(0 if all(ok) else 1)
