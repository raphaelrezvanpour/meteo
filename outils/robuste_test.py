"""Essai hors ligne de la robustesse de la collecte (pannes partielles) : jamais de prévision « AROME seul » sans jours mélangés ni m/ publiée en silence.
  python3 outils/robuste_test.py <publication complète> <publication dégradée du 18/12 (run de 6 h)>
(deux copies de la branche donnees-essai : la complète de 10 h 21, la dégradée de 11 h 15). Aucun accès au réseau : les téléchargements sont remplacés.
Simule : relief absent (copie en cache, puis relief approché), AROME absent, une partie absente ou reprise, mélange qui lève une erreur, essai rapide."""
import datetime as dt, json, os, shutil, sys, tempfile
import numpy as np
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, RACINE)
COMPLETE, DEGRADEE = (os.path.abspath(x) for x in sys.argv[1:3])
TMP = tempfile.mkdtemp(prefix='robuste-'); os.chdir(TMP)
for e in ('ZONE', 'HEURES', 'CONTROLE_PUBLICATION', 'GITHUB_STEP_SUMMARY', 'GITHUB_ACTIONS'): os.environ.pop(e, None)
import collecte as C, parallele as PA, modeles as MO
UTC = dt.timezone.utc; OK = []
def verif(cond, quoi):
    print(('  ok    ' if cond else '  ÉCHEC ') + quoi, flush=True); OK.append(bool(cond))
def lien(src, dst):   # copie rapide (liens physiques ; garder_precedente recopie pour de bon)
    shutil.rmtree(dst, ignore_errors=True); shutil.copytree(src, dst, copy_function=os.link, ignore=shutil.ignore_patterns('.git'))
def prepare(sortie, precedent='COMPLETE', annexes=('obs.json', 'plus.json', 'skiradar.json')):
    for d in ('sortie', 'sortie_bloquee', 'precedent'): shutil.rmtree(d, ignore_errors=True)
    lien(COMPLETE, 'precedent') if precedent == 'COMPLETE' else (lien(precedent, 'precedent') if precedent else None)
    os.makedirs('sortie', exist_ok=True)
    if sortie == 'annexes':   # AROME absent : seules les annexes du jour (prep, annexes) sont là
        for f in annexes: shutil.copy2(f'{DEGRADEE}/{f}', f'sortie/{f}')
    else: lien(sortie, 'sortie')
    json.dump(list(annexes), open('annexes.json', 'w')); C.ALERTES.clear(); PA.PM.clear()
    for f in ('controle.json',):
        if os.path.exists(f): os.remove(f)
def parties(**chg):
    M = {n: dict(nom=n, source='calcul', run='2026-12-18T06:00:00Z', run_t='2026-12-18T06:00:00Z', duree=10) for n in PA.PARTIES}
    for n, v in chg.items():
        if v is None: M.pop(n)
        else: M[n].update(v)
    return M
P = lambda: json.load(open('sortie/previsions.json'))
MAINT = dt.datetime(2026, 12, 18, 11, 20, tzinfo=UTC)   # 1 h après la publication complète gardée (10 h 21)

print('1. Rejeu du 18/12 : sortie dégradée (AROME seul, jours IFS seul, ni m/ ni lpn.json) -> PUBLICATION BLOQUÉE')
prepare(DEGRADEE); C.alerte('bloquant', 'mélange des modèles impossible (RuntimeError) : heures AROME seul, jours non mélangés')
v = PA.controle(parties(), now=MAINT); c = json.load(open('controle.json'))
verif(v == 'bloquee', f'verdict {v}'); verif(any('non mélangés' in b for b in c['bloquants']), 'raison : jours non mélangés')
verif(any('m/' in b for b in c['bloquants']) and any('lpn.json' in b for b in c['bloquants']), 'raisons : m/ et lpn.json absents')
p = P(); q = json.load(open(f'{COMPLETE}/previsions.json'))
verif(p['run'] == q['run'] and p['jours']['source'].startswith('Mélange'), f"prévision gardée : run {p['run']}, jours mélangés")
verif(os.path.isdir('sortie/m') and len(os.listdir('sortie/m')) == len(os.listdir(f'{COMPLETE}/m')) and os.path.exists('sortie/lpn.json'), 'm/ et lpn.json de la publication complète')
verif(open('sortie/obs.json', 'rb').read() == open(f'{DEGRADEE}/obs.json', 'rb').read(), 'relevés (obs.json) frais gardés')
verif(p.get('etat', {}).get('mode') == 'garde' and p['etat']['prevision'] == q['collecte'], f"état publié : {p.get('etat')}")
verif(c['ligne'].startswith('PUBLICATION BLOQUÉE'), c['ligne'][:160])

print('2. Même sortie, mais prévision gardée depuis plus de 12 h -> publication forcée (MODE DÉGRADÉ), dite clairement')
prepare(DEGRADEE); v = PA.controle(parties(), now=MAINT + dt.timedelta(hours=13)); c = json.load(open('controle.json'))
verif(v == 'forcee' and c['ligne'].startswith('MODE DÉGRADÉ') and 'forcée' in c['ligne'], f'verdict {v} : ' + c['ligne'][:120])
verif(P()['run'] == json.load(open(f'{DEGRADEE}/previsions.json'))['run'], 'la nouvelle prévision (meilleur disponible) est publiée')

print('3. Publication complète (toutes les parties calculées) -> PUBLICATION COMPLÈTE, état normal')
prepare(COMPLETE, precedent='/home/claude/neige-mod-don' if os.path.isdir('/home/claude/neige-mod-don') else 'COMPLETE')
v = PA.controle(parties(), now=MAINT); p = P()
verif(v == 'complete', f'verdict {v} ' + json.load(open('controle.json'))['ligne'][:150]); verif(p['etat']['mode'] == 'normal' and p['etat']['complete'] == p['collecte'], f"état {p['etat']}")

print('4. Une partie absente (ARPEGE) et une reprise (IFS du run précédent) -> publiée, MODE DÉGRADÉ, état pour le site')
prepare(COMPLETE, precedent='/home/claude/neige-mod-don' if os.path.isdir('/home/claude/neige-mod-don') else 'COMPLETE')
v = PA.controle(parties(arpege=None, ifs=dict(source='repris', run='2026-12-17T12:00:00Z', run_t='2026-12-17T12:00:00Z')), now=MAINT); p = P()
verif(v == 'degrade', f'verdict {v}'); verif({'m': 'arpege', 's': 'absent'} in p['etat']['h'] and {'m': 'arpege', 's': 'absent'} in p['etat']['j'], f"état h {p['etat']['h']}")
verif(any(x['m'] == 'ifs' and x['s'] == 'ancien' for x in p['etat']['j']), f"état j {p['etat']['j']}")
verif('poids' not in json.dumps(p['etat']), 'rien de la recette (poids) dans l\'état publié')

print('5. AROME reprise du passage précédent -> état des heures « ancien » (message au-dessus de Heure par heure)')
prepare(COMPLETE, precedent='/home/claude/neige-mod-don' if os.path.isdir('/home/claude/neige-mod-don') else 'COMPLETE')
v = PA.controle(parties(arome=dict(source='repris', run='2026-12-18T00:00:00Z-51h', run_t='2026-12-18T00:00:00Z')), now=MAINT)
verif(P()['etat']['h'] == [{'m': 'arome', 's': 'ancien', 'run': '2026-12-18T00:00Z'}], f"état h {P()['etat']['h']}")
if os.environ.get('ETAT_SORTIE'): json.dump(P()['etat'], open(os.environ['ETAT_SORTIE'], 'w'))   # pour l'essai du site

print('6. AROME absent (ni calcul ni reprise) -> republication propre : précédente + annexes, jamais de mélange de fichiers')
prepare('annexes'); PA.republier({}, __import__('time').time())   # republier lance le contrôle (heure réelle : la publication gardée a moins de 12 h si l'essai tourne le 18/12)
c = json.load(open('controle.json')); verif(c['verdict'] in ('bloquee', 'forcee') and 'AROME absent' in ' '.join(c['bloquants']), f"verdict {c['verdict']} : {c['ligne'][:110]}")
if c['verdict'] == 'bloquee': verif(P()['run'] == q['run'] and os.path.isdir('sortie/m') and open('sortie/plus.json', 'rb').read() == open(f'{DEGRADEE}/plus.json', 'rb').read(), 'précédente gardée, UV (plus.json) frais')
prepare('annexes'); v = PA.controle({}, now=MAINT + dt.timedelta(hours=30))
verif(v == 'bloquee', f'AROME absent depuis 30 h : toujours bloquée ({v}) — rien de publiable (minimum vital : heures, communes, sommets)')

print('7. Le mélange lève une erreur mais les fichiers ont l\'air complets -> bloquée quand même (alerte du code)')
prepare(COMPLETE, precedent='/home/claude/neige-mod-don' if os.path.isdir('/home/claude/neige-mod-don') else 'COMPLETE'); C.alerte('bloquant', 'mélange des modèles impossible (ValueError)')
verif(PA.controle(parties(), now=MAINT) == 'bloquee', 'verdict bloquee')

print('8. Recul : run AROME plus ancien que celui déjà publié -> bloquée')
prepare('/home/claude/neige-mod-don' if os.path.isdir('/home/claude/neige-mod-don') else COMPLETE, precedent=DEGRADEE)
c_ = PA.controle(parties(), now=MAINT); verif(c_ == 'bloquee' and any('plus ancien' in b for b in json.load(open('controle.json'))['bloquants']), f'verdict {c_}')

print('9. Essai rapide (ZONE=38) : contrôle indicatif, rien n\'est bloqué')
prepare(DEGRADEE); os.environ['ZONE'] = '38'; v = PA.controle(parties(), now=MAINT); os.environ.pop('ZONE')
verif(v == 'degrade' and P()['run'] == json.load(open(f'{DEGRADEE}/previsions.json'))['run'], f'verdict {v}')

print('10. Relief AROME : fichier du run absent -> copie gardée en cache ; tout absent -> erreur claire ; relief approché plausible')
appels = []
def tele_ko(p): appels.append(p); raise RuntimeError('Téléchargement impossible : ' + p)
C.telecharge, C.existe = tele_ko, (lambda p: False)
C.GRILLE[(4, 5)] = (51.0, -5.0, .025, .025, -1); np.savez_compressed('relief_test.npz', h=np.arange(20, dtype='f4').reshape(4, 5), g=np.array(C.GRILLE[(4, 5)], 'f8')); C.GRILLE.clear()
C.RELIEF_FIXE = 'relief_test.npz'; h = C.oro_arome('2026-12-18T06:00:00Z')
verif(h.shape == (4, 5) and C.GRILLE.get((4, 5)) == (51.0, -5.0, .025, .025, -1) and len(appels) == 1, f'copie en cache reprise après 1 seul essai de téléchargement ({len(appels)}), grille rétablie')
C.RELIEF_FIXE = 'absent.npz'; appels.clear()
try: C.oro_arome('2026-12-18T06:00:00Z'); verif(False, 'erreur attendue')
except Exception as e: verif(len(appels) == 1, f'rien nulle part : erreur ({repr(e)[:60]}), runs précédents inexistants non retéléchargés')
la = np.array([45.188, 45.833, 43.30, 48.85]); lo = np.array([5.724, 6.865, 5.37, 2.35]); z = C.relief_approche(la, lo)
print('   relief approché : Grenoble, Mont Blanc, Marseille, Paris ->', np.round(z).astype(int).tolist())
verif(150 < z[0] < 900 and z[1] > 2500 and z[2] < 300 and z[3] < 200, 'relief approché plausible')

print('11. Mélange sans relief AROME : plus de « return None » silencieux, mélange fait avec le relief approché (MODE DÉGRADÉ)')
C.ALERTES.clear(); R0 = '2026-12-18T06:00:00Z'; n = 4; nH = 3; rng = np.random.default_rng(1)
S = {k: [rng.uniform(0, 1, n).astype('f4') for _ in range(nH)] for k in ('r', 'n', 'cl', 'cm', 'ch')}; S.update(t=[np.full(n, 3., 'f4') for _ in range(nH)], w=[np.full(n, 10., 'f4')] * nH, g=[np.full(n, 20., 'f4')] * nH)
src = lambda: dict(run=dt.datetime(2026, 12, 18, 6, tzinfo=UTC), oro=np.zeros(n, 'f4'), t={h: np.full(n, 5., 'f4') for h in range(0, 6)}, tp={h: np.full(n, .1 * h, 'f4') for h in range(0, 6)}, w={h: np.full(n, 12., 'f4') for h in range(6)}, g={h: np.full(n, 25., 'f4') for h in range(6)})
os.environ['ARCHIVE_STATIONS'] = '0'
try:
    MO.melange(R0, nH, S, None, la, lo, info=dict(za=None, arp=src(), icon=src(), gfs=None, gefs=None, gsp=None, zi=None, ens=None, ch2=None)); fait = True
except Exception as e: fait = repr(e)
verif(fait is True, f'mélange fait ({fait})'); verif(MO.ZA is not None and any('relief approché' in t for _, t in C.ALERTES), f'relief approché utilisé et signalé : {C.ALERTES}')
verif(abs(float(S['t'][0][0]) - 3.) > .01, f"heures mélangées avec ARPEGE / ICON (Grenoble 1re heure : {float(S['t'][0][0]):.2f} °C au lieu de 3,00 d'AROME seul)")

shutil.rmtree(TMP, ignore_errors=True)
print(f'\n{sum(OK)} / {len(OK)} vérifications réussies'); sys.exit(0 if all(OK) else 1)
