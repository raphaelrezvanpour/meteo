"""Essai hors ligne (18/12) de la baisse du poids d'un modèle selon le retard de son run (modeles.RETARD_PENTE, retard_run, facteur_retard, poids_appris).
Lancer depuis la racine du dépôt : python outils/retard_test.py"""
import os, sys, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.pop('RETARD_PENTE', None)
import modeles as MO
ok = []
def verifie(c, m): ok.append(bool(c)); print('  ok ' if c else '  ÉCHEC ', m, flush=True)
T = lambda s: dt.datetime.fromisoformat(s + '+00:00')
# 1. retard : 0 en temps normal, un cycle manqué = 6 h (12 h pour IFS) ; heures typiques de sondes.DELAI
for m, run, now, att in (('ifs', '2026-12-18T00:00', '2026-12-18T17:30', 0), ('ifs', '2026-12-18T00:00', '2026-12-18T19:20', 0), ('ifs', '2026-12-18T00:00', '2026-12-18T20:00', 12),
                         ('arp', '2026-12-18T06:00', '2026-12-18T15:00', 0), ('arp', '2026-12-18T06:00', '2026-12-18T15:30', 6), ('icon', '2026-12-18T06:00', '2026-12-18T15:48', 6),
                         ('gfs', '2026-12-18T06:00', '2026-12-18T17:00', 0), ('gfs', '2026-12-18T06:00', '2026-12-18T17:30', 6), ('ch2', '2026-12-17T18:00', '2026-12-18T17:39', 18),
                         ('arp', '2026-12-18T12:00', '2026-12-18T15:30', 0)):
    verifie(MO.retard_run(m, T(run), T(now)) == att, f'retard {m} run {run} à {now} : {MO.retard_run(m, T(run), T(now))} h (attendu {att})')
# 2. facteur : 1 sans retard, décroît, plancher ; RETARD_PENTE = 0 : 1
f = [MO.facteur_retard(r) for r in (0, 6, 12, 24, 36, 200)]
verifie(f[0] == 1 and abs(f[1] - .5) < 1e-9 and abs(f[2] - .25) < 1e-9 and f[3] == f[2] == f[-1], f'facteurs 0/6/12/24/36/200 h : {[round(x, 2) for x in f]}')
p = MO.RETARD_PENTE; MO.RETARD_PENTE = 0; verifie(MO.facteur_retard(24) == 1, 'RETARD_PENTE=0 : poids d\'avant'); MO.RETARD_PENTE = p
# 3. poids des jours : IFS en retard de 12 h -> son poids x 0,25 (réglage de Raph du 18/12), les autres inchangés ; après normalisation, sa part baisse
MO.fixe_retards(dict(arp=T('2026-12-18T12:00'), icon=T('2026-12-18T12:00'), gfs=T('2026-12-18T12:00'), ifs=T('2026-12-18T00:00'), ch2=None), T('2026-12-18T20:00'))
w0 = dict(MO.POIDS_FIXES['j_t']); w = MO.poids_appris('jours', 't', 30, None, MO.POIDS_FIXES['j_t'], f='/inexistant.json')
verifie(abs(w['ifs'] - w0['ifs'] * MO.facteur_retard(12)) < 1e-9 and all(w[k] == w0[k] for k in ('arp', 'icon', 'gfs')), f'poids des jours : {w0} -> { {k: round(v, 3) for k, v in w.items()} }')
verifie(abs(w['ifs'] / sum(w.values()) - .3 * .25 / (1 - .3 + .3 * .25)) < .002, f"part d'IFS après normalisation : {w['ifs'] / sum(w.values()):.3f} (avant 0,30)")
verifie(MO.fa('ch2') == 1 and 'ch2' not in MO.AGE_F, 'modèle absent : facteur 1')
# 4. heures : ARPEGE en retard d'un cycle -> sa part baisse, AROME prend le reste (wa = 1 - somme des autres)
MO.fixe_retards(dict(arp=T('2026-12-18T06:00'), icon=T('2026-12-18T12:00')), T('2026-12-18T16:00'))
w = MO.poids_appris('horaire', 't', 3, None, MO.POIDS_FIXES['h_t'], f='/inexistant.json')
verifie(abs(w['arp'] - .1 * MO.facteur_retard(6)) < 1e-9 and w['icon'] == .25 and 1 - w['arp'] - w['icon'] > .65, f'heures : ARPEGE {w["arp"]:.3f}, ICON-EU {w["icon"]}, AROME (reste) {1 - w["arp"] - w["icon"]:.3f}')
MO.AGE_F.clear()
print(f'{sum(ok)}/{len(ok)} vérifications', 'ok' if all(ok) else 'ÉCHECS'); sys.exit(0 if all(ok) else 1)
