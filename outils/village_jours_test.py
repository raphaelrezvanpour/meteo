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

# ---------------- variantes de réglage (vérifications du 18/12 au soir), refaites hors du mélange à partir du relevé (parts_lieu), mêmes températures
ipf = {int(x): j for j, x in enumerate(Jap['pas'])}; kk = [ipf[int(x)] for x in pasO]; iLa = np.array(iL)
ZF = M(Jap, 'z0mv')[iLa][:, kk].T; SH = np.where(np.isfinite(ZF) & np.isfinite(RL['z0']), ZF - RL['z0'], 0.)
TL_ = Tap[iLa][:, kk].T; Z0L_ = M(Jap, 'z0')[iLa][:, kk].T; HL_ = M(Jap, 'h')[iLa][:, kk].T; RL_ = Rap[iLa][:, kk].T; ZLl = ZT[iLa][None, :]
moy2 = lambda X: np.concatenate([(X[:-1] + np.where(np.isfinite(X[1:]), X[1:], X[:-1])) / 2, X[-1:]], 0)
TM_, HM_ = moy2(TL_), moy2(HL_)   # température et humidité représentatives du pas (moyenne début / fin), comme le mélange
def variante(cal=(.03, .97), ech=(1 / 3., 3.), est=None, tw=False, debut=False):
    Tb, Hb = (TL_, HL_) if debut else (TM_, HM_)
    MO.CAL_PART, MO.ECH_NEIGE, MO.EST_DZ = cal, ech, est
    P_ = MO.parts_lieu(RL, SH); pn = P_['pn']; l7 = P_['l7'].astype('f8')
    if tw:
        pn = MO.borne_tw(pn, Tb, Hb); tw70 = float(np.interp(-.7, [-x for x in MO.TW_NEIGE[1]], MO.TW_NEIGE[0]))
        with np.errstate(invalid='ignore'): zmin = ZLl + (MO.tw_stull(Tb, Hb) - tw70) / MO.GS
        zmin = np.where(np.isfinite(Z0L_), np.minimum(zmin, Z0L_ - MO.LNI_P), zmin); l7 = np.where(np.isfinite(l7) & np.isfinite(zmin) & (zmin > l7), zmin, l7)
    MO.CAL_PART, MO.ECH_NEIGE, MO.EST_DZ = (.03, .97), (1 / 3., 3.), 200.
    return dict(pn=100 * pn, l7=l7, pk=P_['pk'])
VAR = dict(V0=dict(), V1=dict(est=200.), V2=dict(est=200., tw=True, debut=True), V2m=dict(est=200., tw=True), V3=dict(est=200., tw=True, ech=(1 / 3., 1.5)), V4=dict(est=200., tw=True, cal=(.1, .9)),
           V5=dict(est=200., tw=True, ech=(1 / 3., 1.5), cal=(.1, .9)))
NV = dict(V0='version précédente (part brute, ARPEGE estimé compté)', V1='+ iso 0 estimé : part au relief si proche, sinon hors neige', V2='V1 + plafond large, température du début du pas',
          V2m='V2, température moyenne du pas, plafond large (Tw 1,5 / 2 / 2,5 / 3 °C : 100 / 70 / 30 / 0 %, retenue)',
          V3='V2m + échelle <= 1,5', V4='V2m + échelle seulement si part au relief 10-90 %', V5='V2m + échelle <= 1,5 et part 10-90 %')
RV = {k: variante(**v) for k, v in VAR.items()}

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
        if 'tlieu' in RL:   # contrôle : température affichée contre mélange des températures des modèles au lieu (mêmes poids)
            sw = sum(float(RL['w'][k][jo, q]) for k in RL['tlieu']); st = sum(float(RL['w'][k][jo, q]) * float(np.nan_to_num(RL['tlieu'][k][jo, q])) for k in RL['tlieu'])
            print(f'   contrôle   : mélange des modèles au lieu {st / max(sw, 1e-9):.2f} °C (poids {sw:.2f}) ; affichée {Tap[p, j]:.2f} = jours au relief AROME {M(Jap, "t")[p, j]:.2f} (avant correction maxi / mini {M(Jav, "t")[p, j]:.2f} dans le calcul d\'avant) + {.0065 * np.clip(za[p] - zv[p], -800, 800):.2f} + dtv {np.nan_to_num(M(Jap, "dtv")[p, j]):.2f}')
    pn = M(Jap, 'pn')[p, j]; l7 = M(Jap, 'l7')[p, j]; z0 = M(Jap, 'z0')[p, j]
    print(f'   MÉLANGE    : T {Tap[p, j]:.1f} °C (affichée ; moyenne du pas {(Tap[p, j] + Tap[p, j + 1]) / 2:.1f} °C, thermomètre mouillé {float(MO.tw_stull((Tap[p, j] + Tap[p, j + 1]) / 2, (M(Jap, "h")[p, j] + M(Jap, "h")[p, j + 1]) / 2)):.1f} °C ; correction air saturé {np.nan_to_num(M(Jap, "dtv")[p, j]):+.2f}) ; iso 0 {z0:.0f} m ; part de neige {pn:.0f} % ; limite des 70 % {l7:.0f} m ;',
          f'lieu {"au-dessus de" if ZT[p] >= l7 else "sous"} la limite -> {TXT[int(TYap[p, j])]}' + (f', {r:.1f} mm d\'eau' if r >= .05 else ''))
    if jo is not None: print('   variantes  : ' + ' ; '.join(f'{k} {RV[k]["pn"][jo, q]:.0f} %' for k in RV) + f' (V0 = version précédente ; retenue : V2m)')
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
if MODE == 'communes':
    # pas « visibles » (au-delà d'AROME, jusqu'à 168 h), communes seulement, aux pas d'origine
    visO = np.array([(RI + dt.timedelta(hours=float(x))) > now + dt.timedelta(hours=42) and x <= 168 for x in pasO]); cm_ = np.array([i >= nV for i in iL])
    pl_ = (np.nan_to_num(RL_) >= .1) & visO[:, None] & cm_[None, :]; tyA = TYav[iLa][:, kk].T; Tw_ = MO.tw_stull(TL_, HL_)
    def ty_(pn): t = np.where(pn >= 70, 2, np.where(pn >= 30, 1, 0)); return np.where(TL_ <= -5, 2, np.where(TL_ >= 8, 0, t))
    print('\n===== variantes (communes, pas pluvieux visibles :', int(pl_.sum()), ')')
    for k, R_ in RV.items():
        t = ty_(R_['pn']); m = pl_ & np.isfinite(R_['pn'])
        inc = m & (((ZLl >= R_['l7']) & (R_['pn'] < 70)) | ((ZLl < R_['l7']) & (R_['pn'] >= 70)))
        print(f'{k} {NV[k]} : pluie / mêlée / neige {[int((m & (t == x)).sum()) for x in range(3)]} ; neige à +2 °C ou plus {int((m & (t == 2) & (TL_ >= 2)).sum())} (moyenne du pas >= 2 °C : {int((m & (t == 2) & (TM_ >= 2)).sum())}) ; '
              f'neige par Tw (moyenne du pas) > 2 °C {int((m & (t == 2) & (MO.tw_stull(TM_, HM_) > 2)).sum())}, entre 1,5 et 2 °C {int((m & (t == 2) & (MO.tw_stull(TM_, HM_) > 1.5) & (MO.tw_stull(TM_, HM_) <= 2)).sum())} ; '
              f'pluie -> mêlée {int((m & (tyA == 0) & (t == 1)).sum())}, pluie -> neige {int((m & (tyA == 0) & (t == 2)).sum())} ; incohérences limite / part {int(inc.sum())}')
    # 1) neige à +2 °C ou plus, version précédente (V0)
    R0 = RV['V0']; t0_ = ty_(R0['pn']); A1 = pl_ & (t0_ == 2) & (TL_ >= 2)
    def q(x): x = x[np.isfinite(x)]; return np.round(np.percentile(x, [10, 50, 90]), 1) if x.size else '-'
    print(f'\n[1] neige à +2 °C ou plus (V0) : {int(A1.sum())} cas ; T {q(TL_[A1])} ; humidité {q(HL_[A1])} ; thermomètre mouillé {q(Tw_[A1])} ; '
          f'dont Tw <= 1 °C (air sec : physique) {int((A1 & (Tw_ <= 1)).sum())}, Tw >= 1,5 °C {int((A1 & (Tw_ >= 1.5)).sum())}')
    z0m = M(Jap, 'z0')[iLa][:, kk].T; print(f'    iso 0 − lieu {q((z0m - ZLl)[A1])} m ; lieu − limite {q((ZLl - R0["l7"])[A1])} m ; part {q(R0["pn"][A1])} % ; altitude du lieu {q(np.broadcast_to(ZLl, A1.shape)[A1])} m')
    def porteur(R_, m):   # modèle qui apporte le plus d'eau de neige (eau x poids de la pluie x part au lieu)
        ks = list(R_['pk']); X = np.array([np.nan_to_num(RL['wp'][k] * np.clip(np.nan_to_num(RL['pe'][k]), 0, None) * R_['pk'][k] / 100 * 100) for k in ks])
        i = np.argmax(X, 0); return {NOMS[k]: int((m & (i == j)).sum()) for j, k in enumerate(ks)}
    print('    modèle qui porte le plus de neige :', porteur(R0, A1))
    dep = np.array([CO[i - nV][2] if i >= nV else 'ville' for i in iL]); u, c = np.unique(np.broadcast_to(dep[None, :], A1.shape)[A1], return_counts=True)
    print('    départements :', ', '.join(f'{a} {b}' for a, b in sorted(zip(u, c), key=lambda x: -x[1])[:10]))
    # 2) pluie -> mêlée (V0)
    A2 = pl_ & (tyA == 0) & (t0_ == 1)
    print(f'\n[2] pluie -> mêlée (V0) : {int(A2.sum())} cas ; part {q(R0["pn"][A2])} % (30-40 % : {int((A2 & (R0["pn"] < 40)).sum())}) ; T {q(TL_[A2])} (2 à 4 °C : {int((A2 & (TL_ >= 2) & (TL_ <= 4)).sum())}) ; Tw {q(Tw_[A2])}')
    print('    modèle qui porte le plus de neige :', porteur(R0, A2))
    if 'ifs' in RL['iso']:
        zi = RL['iso']['ifs'].astype('f8') + SH; _, e = MO.part_au_lieu(zi - ZLl, RL['pr']['ifs'], zi - RL['oro']['ifs'][None, :], RL['oro']['ifs'][None, :] < ZLl)
        print(f'    échelle de la courbe d\'IFS dans ces cas {q(e[A2])} ; > 1,5 : {int((A2 & (e > 1.5)).sum())} ; IFS part au lieu {q(R0["pk"]["ifs"][A2] * 100)} % contre ICON-EU {q(R0["pk"]["icon"][A2] * 100) if "icon" in R0["pk"] else "-"} %')
    # 3) ARPEGE (iso 0 estimé)
    if 'arp' in RL['iso']:
        loin = MO.est_loin(RL['est']['arp'], RL['oro']['arp'], ZT[iLa]); eA = pl_ & (np.nan_to_num(RL['pe']['arp']) >= .1)
        print(f'\n[3] ARPEGE : pas pluvieux où il fait tomber de l\'eau {int(eA.sum())} ; iso 0 estimé et relief à plus de 200 m du lieu (hors neige) {int((eA & loin).sum())} ; relief proche (sa part au relief) {int((eA & ~loin).sum())}')
print('\nfini en', round(time.time() - t0), 's', flush=True)
