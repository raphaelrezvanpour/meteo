"""Essai (18/12, demande de Raph) des jours « au lieu » (modeles.lieu_jours / parts_lieu) : ne publie rien.

Lit les modèles comme la collecte (IFS : collecte.semaine avec l'altitude des lieux ; ARPEGE, ICON-EU, GFS : modeles ; ICON-CH2 : ich2.lire ; relief AROME
du dernier run), puis lance le VRAI mélange des jours (modeles.melange) deux fois : calcul d'avant (LIEU_JOURS coupé) et nouveau calcul. Les heures AROME
sont remplacées par une heure vide (on ne regarde que les jours) ; gradient local d'AROME absent : la commune est ramenée au village avec −0,65 °C / 100 m
(comme communes() sans gradient), dans les deux calculs.

Usage : python outils/village_jours_test.py point      Saint-Pierre-de-Chartreuse (891 m), mardi 22/12 pas par pas (JOUR=AAAA-MM-JJ pour un autre jour)
        python outils/village_jours_test.py communes   + effet sur toutes les communes (pas et types changés, écarts, cohérence limite / part de neige)
"""
import sys, os, subprocess, copy, json, time, datetime as dt
sys.path.insert(0, '.')
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'omfiles', 's3fs'], check=False)
os.environ['LIEU_GARDE'] = '1'
import numpy as np
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor
import collecte as C, modeles as MO

PZ, UTC = ZoneInfo('Europe/Paris'), dt.timezone.utc
MODE = (sys.argv[1:] or ['point'])[0]; JOUR = os.environ.get('JOUR', '2026-12-22'); NOM = 'Saint-Pierre-de-Chartreuse'
NOMS = dict(ifs='IFS', arp='ARPEGE', icon='ICON-EU', gfs='GFS', ch2='ICON-CH2')
TXT = {-1: 'sec', 0: 'pluie', 1: 'pluie et neige mêlées', 2: 'neige'}

V = json.load(open('villes.json')); CO = json.load(open('site/communes.json'))
if MODE != 'communes': CO = [c for c in CO if c[0] == NOM]
nV, nC = len(V), len(CO); iS = nV + next(i for i, c in enumerate(CO) if c[0] == NOM)
la = np.array([v['la'] for v in V] + [c[3] for c in CO]); lo = np.array([v['lo'] for v in V] + [c[4] for c in CO]); n = len(la)
ZT = np.r_[C.altitude_villes(V), [c[6] if len(c) > 6 and c[6] is not None else np.nan for c in CO]].astype('f4')
print(MODE, ':', nV, 'villes,', nC, 'communes', flush=True)

t0 = time.time(); run, NH = C.dernier_run(); print('run AROME', run, flush=True)
def ifs():
    J = C.semaine(la, lo, ZT); return J, MO.relief_ifs(J['run'], la, lo)
taches = dict(za=lambda: MO.relief_arome(run, la, lo), arp=lambda: MO.arpege(la, lo), icon=lambda: MO.icon_eu(la, lo), gfs=lambda: MO.gfs(la, lo),
              ch2=lambda: __import__('ich2').lire(la, lo), ifs=ifs)
info = {}
with ThreadPoolExecutor(6) as ex:
    fut = {k: ex.submit(f) for k, f in taches.items()}
    for k, f in fut.items():
        try: info[k] = f.result()
        except Exception as e: print(k, 'indisponible :', repr(e)[:200], flush=True); info[k] = None
jours0, info['zi'] = info.pop('ifs'); info.update(gefs=None, gsp=None, ens=None)
print('modèles lus en', round(time.time() - t0), 's ; ICON-CH2 iso 0 :', bool(info['ch2'] and info['ch2'].get('z0')), flush=True)
zv = np.full(n, np.nan, 'f4'); zv[nV:] = ZT[nV:]; MO.ZV = zv; MO.ZL = ZT.copy()

def calcul(neuf):
    MO.LIEU_JOURS = neuf; MO.LIEU = None
    S = {k: [np.zeros(n, 'f4')] for k in ('t', 'r', 'n', 'w', 'g', 'cl', 'cm', 'ch')}
    J = copy.deepcopy(jours0); MO.melange(run, 1, S, J, la, lo, info=dict(info)); return J, MO.LIEU
Jav, _ = calcul(False); Jap, L = calcul(True)
if L is None or 'PLF' not in L: sys.exit('calcul « au lieu » absent : voir le journal')
RL, PLF, iL, pasO = L['RL'], L['PLF'], list(L['iL']), L['pas']

za = np.asarray(info['za'], 'f8'); RI = dt.datetime.fromisoformat(Jap['run'].replace('Z', '+00:00'))
def M(J, k): return np.array([[np.nan if x is None else x for x in r] for r in J[k]], 'f8') if J.get(k) else np.full((n, len(J['pas'])), np.nan)
def village(J, neuf):   # température affichée au village (communes() sans gradient AROME : −0,65 °C / 100 m), plus la correction en air saturé
    T = M(J, 't') + .0065 * np.nan_to_num(np.clip(za - zv, -800, 800))[:, None]
    return T + (np.nan_to_num(M(J, 'dtv')) if neuf else 0.)
def eau(J):
    tp = M(J, 'tp'); r = np.full_like(tp, np.nan); r[:, :-1] = np.maximum(tp[:, 1:] - tp[:, :-1], 0); return r
def type_avant(J, T, R):   # règle du site d'avant (modeles.type_precip, copie de typeP / bandeF / l7J), bornes lb / lh comprises
    du = np.diff(J['pas'] + [J['pas'][-1] + 3]).astype('f8')[None, :]
    bo = (np.nan_to_num(M(J, 'lb'), nan=-np.inf), np.nan_to_num(M(J, 'lh'), nan=np.inf))
    return MO.type_precip(np.nan_to_num(R), T, M(J, 'z0'), M(J, 'l7'), M(J, 'h'), zv[:, None], du, borne=bo)[0]
def type_neuf(PN, T, R):
    ty = np.where(PN >= 70, 2, np.where(PN >= 30, 1, 0)); ty = np.where(T <= -5, 2, np.where(T >= 8, 0, ty))
    return np.where(np.nan_to_num(R) >= .05, np.where(np.isfinite(PN), ty, -1), -1)

Tav, Tap = village(Jav, False), village(Jap, True); Rav, Rap = eau(Jav), eau(Jap)
TYav, TYap = type_avant(Jav, Tav, Rav), type_neuf(M(Jap, 'pn'), Tap, Rap)

# ---------------- Saint-Pierre-de-Chartreuse, pas par pas
p = iS; q = iL.index(p); ipo = {s: j for j, s in enumerate(pasO)}
print(f'\n===== {NOM} (village {ZT[p]:.0f} m, relief AROME {za[p]:.0f} m) ; jours du run IFS {Jap["run"]} ; {JOUR}, heure de Paris', flush=True)
print('Chaque ligne : instant de début du pas (le site lit la température, l\'iso 0, la limite et la part de neige au début du pas, pour l\'eau qui tombe jusqu\'au pas suivant)')
tot = {}; f1 = lambda x, d=1: '  –  ' if not np.isfinite(x) else f'{x:5.{d}f}'
for j, s in enumerate(Jap['pas'][:-1]):
    T_ = (RI + dt.timedelta(hours=s)).astimezone(PZ)
    if T_.date().isoformat() != JOUR: continue
    du = Jap['pas'][j + 1] - s; r = Rap[p, j]; print(f'\n--- {T_:%H} h (pas de {du} h, eau du mélange {r:.1f} mm)')
    jo = ipo.get(s); sh = 0.
    if jo is not None:
        sh = float(M(Jap, 'z0mv')[p, j] - RL['z0'][jo, q]) if np.isfinite(M(Jap, 'z0mv')[p, j]) else 0.
        if abs(sh) >= 1: print(f'   (colonne déplacée de {sh:+.0f} m par la correction du maxi / mini ou le glissement GEFS : iso 0 des modèles ci-dessous compris)')
        print('   modèle    | poids T | T au lieu | (0,5°×(iso0−lieu)) | iso 0 | eau du pas | poids pluie | neige au relief | relief | neige au lieu')
        for k in RL['iso']:
            if RL['w'][k][jo, q] <= 0 and RL['wp'][k][jo, q] <= 0: continue
            iso = float(RL['iso'][k][jo, q]) + sh; tl = float(RL['tlieu'][k][jo, q]) if k in RL.get('tlieu', {}) else np.nan
            print(f'   {NOMS[k]:9s} | {RL["w"][k][jo, q]:5.2f}   | {f1(tl)} °C  | {f1(MO.GS * (iso - ZT[p]))} °C          | {f1(iso, 0)} m | {f1(RL["pe"][k][jo, q])} mm   | {RL["wp"][k][jo, q]:5.2f}       | {f1(100 * RL["pr"][k][jo, q], 0)} %         | {RL["oro"][k][q]:5.0f} m | {f1(100 * PLF["pk"][k][jo, q], 0)} %')
    pn = M(Jap, 'pn')[p, j]; l7 = M(Jap, 'l7')[p, j]; z0 = M(Jap, 'z0')[p, j]
    print(f'   MÉLANGE    : T {Tap[p, j]:.1f} °C (correction air saturé {np.nan_to_num(M(Jap, "dtv")[p, j]):+.2f}) ; iso 0 {z0:.0f} m ; part de neige {pn:.0f} % ; limite des 70 % {l7:.0f} m ;',
          f'lieu {"au-dessus de" if ZT[p] >= l7 else "sous"} la limite -> {TXT[int(TYap[p, j])]}' + (f', {r:.1f} mm d\'eau' if r >= .05 else ''))
    print(f'   AVANT      : T {Tav[p, j]:.1f} °C ; iso 0 {M(Jav, "z0")[p, j]:.0f} m ; limite l7 {M(Jav, "l7")[p, j]:.0f} m, bornes {M(Jav, "lb")[p, j]:.0f} / {M(Jav, "lh")[p, j]:.0f} m -> {TXT[int(TYav[p, j])]}')
    if r >= .05: tot[int(TYap[p, j])] = tot.get(int(TYap[p, j]), 0) + r; tot[10 + int(TYav[p, j])] = tot.get(10 + int(TYav[p, j]), 0) + Rav[p, j]
print(f'\n{JOUR} au village : ' + ', '.join(f'{TXT[k]} {v:.1f} mm' for k, v in sorted(tot.items()) if k < 10) + ' (avant : ' + ', '.join(f'{TXT[k - 10]} {v:.1f} mm' for k, v in sorted(tot.items()) if k >= 10) + ')')

# ---------------- effet sur les communes
if MODE == 'communes':
    now = dt.datetime.now(UTC); P = np.array(Jap['pas']); vis = np.array([(RI + dt.timedelta(hours=float(s))) > now + dt.timedelta(hours=42) and s <= 168 for s in P])
    c = slice(nV, n); dT = (Tap - Tav)[c][:, vis]; pl = (np.nan_to_num(Rap) >= .1)[c][:, vis]
    print(f'\n===== effet sur {nC} communes, {int(vis.sum())} pas (au-delà d\'AROME, jusqu\'à 168 h) : {dT.size} pas x communes')
    with np.errstate(invalid='ignore'):
        for nom_, m_ in (('tous les pas', np.ones_like(pl)), ('pas pluvieux (>= 0,1 mm)', pl), ('pas secs', ~pl)):
            d = np.abs(dT[m_]); d = d[np.isfinite(d)]
            if d.size: print(f'température au village, {nom_} : {d.size} ; changée de 0,1 °C ou plus {int((d >= .1).sum())} ({100 * (d >= .1).mean():.1f} %), 0,5 °C ou plus {int((d >= .5).sum())}, 1 °C ou plus {int((d >= 1).sum())} ; écart moyen des changés {d[d >= .1].mean() if (d >= .1).any() else 0:.2f} °C, max {d.max():.1f} ; quantiles 50/90/99 % {np.round(np.percentile(d, [50, 90, 99]), 2)}')
        sg = dT[pl & np.isfinite(dT)]; print('  signe sur les pas pluvieux : plus froid', int((sg <= -.1).sum()), ', plus doux', int((sg >= .1).sum()))
        dz = (M(Jap, 'z0') - M(Jav, 'z0'))[c][:, vis]; dz = dz[np.isfinite(dz)]
        print(f'iso 0 : écart moyen {np.abs(dz).mean():.0f} m, quantiles 50/90/99 % {np.round(np.percentile(np.abs(dz), [50, 90, 99]))} m')
        A_, B_ = TYav[c][:, vis], TYap[c][:, vis]; m_ = (A_ >= 0) & (B_ >= 0)
        print('type des pas pluvieux (lignes : avant, colonnes : après ; pluie / mêlée / neige) :')
        for a in range(3): print('  ', TXT[a].ljust(22), [int(((A_ == a) & (B_ == b) & m_).sum()) for b in range(3)])
        print(f'  pas pluvieux dont le type change : {int((m_ & (A_ != B_)).sum())} sur {int(m_.sum())} ; communes touchées au moins une fois : {int((m_ & (A_ != B_)).any(1).sum())}')
        L7, PN = M(Jap, 'l7')[c][:, vis], M(Jap, 'pn')[c][:, vis]; zz = ZT[c][:, None]; mm = m_ & np.isfinite(L7) & np.isfinite(PN)
        a1, b1 = mm & (zz >= L7) & (PN < 70), mm & (zz < L7) & (PN >= 70)
        print(f'cohérence limite publiée / part de neige (pas pluvieux) : {int(mm.sum())} ; lieu au-dessus de la limite mais part < 70 % : {int(a1.sum())} ; sous la limite mais part >= 70 % : {int(b1.sum())}')
        if (a1 | b1).any():
            e = np.abs(zz - L7)[a1 | b1]; print(f'  distance du lieu à la limite dans ces cas : médiane {np.median(e):.0f} m, 90 % {np.percentile(e, 90):.0f} m ; part de neige médiane {np.median(PN[a1 | b1]):.0f} %')
        L7a, Z0n = M(Jav, 'l7')[c][:, vis], M(Jap, 'z0')[c][:, vis]
        print(f'limite au-dessus de l\'iso 0 (pas pluvieux) : avant {int((m_ & (L7a > M(Jav, "z0")[c][:, vis])).sum())}, après {int((m_ & (L7 > Z0n)).sum())}')
        # « neige à +2 °C ou plus » et « pluie à 0 °C ou moins » (pas pluvieux), avant / après
        for nom_, T_, Y_ in (('avant', Tav, A_), ('après', Tap, B_)):
            T2 = T_[c][:, vis]; print(f'  {nom_} : neige à +2 °C ou plus {int(((Y_ == 2) & (T2 >= 2)).sum())} ; pluie à 0 °C ou moins {int(((Y_ == 0) & (T2 <= 0)).sum())} ; mêlée {int((Y_ == 1).sum())}')
print('\nfini en', round(time.time() - t0), 's', flush=True)
