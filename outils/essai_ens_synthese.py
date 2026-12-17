#!/usr/bin/env python3
"""ESSAI (jetable) : synthèse des sorties de essai_ens_ecmwf.py (gefs, ifs, aifs) sur le même run.
python outils/essai_ens_synthese.py <dossier res> <app.js de la branche essai>
- coût (mesure.json de chaque modèle) ;
- cartes de probabilité de pluie > 1 mm / 24 h à J+3 et J+6 : GEFS, IFS ENS, AIFS ENS, GEFS + IFS, les trois (images PNG) ;
- par ville et par jour : probabilité de pluie, maxi / mini (médiane et fourchette 10-90 %), écart type de la température ;
- scénarios « N scénarios › » : la vraie fonction scenarios() du site, sur chaque ensemble et leurs réunions (node) ;
- fiabilité du jour (barème de ens.py) : avec GEFS seul pour la température (actuel) ou avec les ensembles du CEPMMT.
"""
import json, os, sys, subprocess, datetime as dt, numpy as np
from math import radians, degrees, log, tan, atan, exp, pi
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates
RES, APP = sys.argv[1], sys.argv[2]; ICI = os.path.dirname(os.path.abspath(__file__))
MODS = [m for m in ('gefs', 'ifs', 'aifs') if os.path.exists(f'{RES}/{m}/villes.npz')]
NOM = {'gefs': 'GEFS (31)', 'ifs': 'IFS ENS (51)', 'aifs': 'AIFS ENS (51)', 'gefs+ifs': 'GEFS + IFS (82)', 'ifs+aifs': 'IFS + AIFS (102)', 'tous': 'les 3 (133)'}
COMB = {'gefs': ['gefs'], 'ifs': ['ifs'], 'aifs': ['aifs'], 'gefs+ifs': ['gefs', 'ifs'], 'ifs+aifs': ['ifs', 'aifs'], 'tous': ['gefs', 'ifs', 'aifs']}
COMB = {k: v for k, v in COMB.items() if all(m in MODS for m in v)}
print('modèles présents :', MODS)

# ---------------- coût
print('\n=== COÛT (un run complet, 6 à 360 h toutes les 6 h)')
for m in MODS:
    M = json.load(open(f'{RES}/{m}/mesure.json'))
    print(f"{m:5s} run {M['run']} : {M['octets_recus_Mo']:.0f} Mo reçus en {M['requetes']} requêtes, {M['duree_telechargement_s']} s ; décodage {M['decodage_cpu_s']} s CPU ;"
          f" par champ {M['volume_messages_Mo']} ; 503 : {M['reponses_503']}, autres erreurs : {M['autres_erreurs']} ; miroirs {M['miroirs']} ; manquants {M['manquants']}")

# ---------------- séries aux villes
V = {m: dict(np.load(f'{RES}/{m}/villes.npz')) for m in MODS}
# garde-fou d'unités : la pluie d'AIFS ENS est publiée en kg/m² (mm) et non en m (premier essai : ×1000 à tort) -> corrigée si absurde
MMFAC = {}
for m in MODS:
    pl = np.concatenate([v.ravel() for k, v in V[m].items() if k.endswith('__pluie6h')])
    MMFAC[m] = 1e-3 if np.nanmax(pl) > 2000 else 1.
    if MMFAC[m] != 1: print(f'{m} : pluie en mm et non en m dans les données brutes -> divisée par 1000 (pluie de 6 h maximale {np.nanmax(pl):.0f} -> {np.nanmax(pl) / 1000:.1f} mm)')
    for k in V[m]:
        if k.endswith('__pluie6h'): V[m][k] = V[m][k] * MMFAC[m]
run = dt.datetime.strptime(str(V[MODS[0]]['run']), '%Y%m%d%H'); PAS = [int(x) for x in V[MODS[0]]['pas']]
for m in MODS: assert str(V[m]['run']) == str(V[MODS[0]]['run']), f'runs différents : {m} {V[m]["run"]}'
VILLES = sorted({k.split('__')[0] for k in V[MODS[0]] if '__' in k})
T = [run + dt.timedelta(hours=s) for s in PAS]
def serie(m, v, c): return V[m][f'{v}__{c}']
def reunion(ms, v, c): return np.concatenate([serie(m, v, c) for m in ms])
def jour_local(t): return (t + dt.timedelta(hours=1)).date()   # heure de Paris en hiver (UTC+1)
jours = sorted({jour_local(t) for t in T})[1:11]
JN = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
def stats_jour(ms, v, d):
    t2 = reunion(ms, v, 't2m'); p6 = reunion(ms, v, 'pluie6h')
    kt = [k for k, t in enumerate(T) if jour_local(t) == d]                                  # instants du jour (heure de Paris)
    kp = [k for k, t in enumerate(T) if jour_local(t - dt.timedelta(hours=3)) == d]          # tranches de 6 h dont le milieu tombe dans le jour
    if len(kt) < 3 or len(kp) < 3: return None
    hi = t2[:, kt].max(1); lo = t2[:, kt].min(1); P = np.nansum(p6[:, kp], 1)
    return dict(n=len(hi), p1=float((P >= 1).mean()), p10=float((P >= 10).mean()), Pmed=float(np.median(P)), P90=float(np.quantile(P, .9)),
                hi=float(np.median(hi)), hi10=float(np.quantile(hi, .1)), hi90=float(np.quantile(hi, .9)), lo=float(np.median(lo)), lo10=float(np.quantile(lo, .1)), lo90=float(np.quantile(lo, .9)),
                sdT=float(t2[:, kt].std(0).mean()))
TAB = {}
print('\n=== PAR VILLE ET PAR JOUR : P(pluie ≥ 1 mm) | maxi médian [10-90 %] | écart type T')
for v in VILLES:
    print(f'\n-- {v}')
    for d in jours:
        L = []
        for c, ms in COMB.items():
            s = stats_jour(ms, v, d)
            if s: TAB[(v, str(d), c)] = s; L.append(f"{c}: {s['p1'] * 100:3.0f} % {s['hi']:+5.1f} [{s['hi10']:+.1f};{s['hi90']:+.1f}] σ{s['sdT']:.1f}")
        print(f'  {JN[d.weekday()][:3]} {d:%d/%m} : ' + ' | '.join(L))

# ---------------- scénarios : vraie fonction du site
cas = []
T0 = int((run + dt.timedelta(hours=1)).replace(tzinfo=dt.timezone.utc).timestamp() * 1000)
Tms = [int(t.replace(tzinfo=dt.timezone.utc).timestamp() * 1000) for t in T]
d0 = jour_local(run + dt.timedelta(hours=1))
for v in VILLES:
    for d in jours:
        ref = TAB.get((v, str(d), 'tous')) or TAB.get((v, str(d), MODS[0]))
        if not ref: continue
        i = (d - d0).days - 1
        if i < 0: continue
        dd = dict(hi=round(ref['hi']), lo=round(ref['lo']), rn=ref['Pmed'], sn=0, p=dict(j=JN[d.weekday()], d=d.day))   # « notre prévision » : la même pour toutes les variantes
        for c, ms in COMB.items():
            nan2 = lambda a: [[None if not np.isfinite(x) else round(float(x), 2) for x in r] for r in a]
            cas.append(dict(id=f'{v}|{d}|{c}', T0=T0, run=Tms[0] - 6 * 3600000, T=Tms, M=int(sum(serie(m, v, 't2m').shape[0] for m in ms)),
                            t2=nan2(reunion(ms, v, 't2m')), t850=nan2(reunion(ms, v, 't850')), p6=nan2(reunion(ms, v, 'pluie6h')), d=dd, i=i))
json.dump(cas, open('/tmp/cas.json', 'w'))
SC = {}
try:
    subprocess.run(['node', os.path.join(ICI, 'essai_ens_scenarios.js'), APP, '/tmp/cas.json', '/tmp/sc.json'], check=True, timeout=900)
    for x in json.load(open('/tmp/sc.json')): SC[x['id']] = x
except Exception as e: print('scénarios : échec', repr(e)[:200])
print('\n=== SCÉNARIOS (fonction scenarios() du site) : nombre de scénarios et leur part')
chg = {c: 0 for c in COMB}; nb = {c: [] for c in COMB}
for v in VILLES:
    print(f'\n-- {v}')
    for d in jours:
        L = []; base = SC.get(f'{v}|{d}|gefs')
        for c in COMB:
            x = SC.get(f'{v}|{d}|{c}')
            if not x or x['err'] or x['n'] is None: continue
            nb[c].append(x['n'])
            if base and base['n'] is not None and [s['k'] for s in x['S']] != [s['k'] for s in base['S']]: chg[c] += 1
            L.append(f"{c}: " + ' / '.join(f"{s['t']} {s['pc']} %" + (f" ({s['mm']})" if s['mm'] else '') for s in x['S']))
        print(f'  {JN[d.weekday()][:3]} {d:%d/%m} : ' + ' || '.join(L))
print('\nnombre moyen de scénarios par jour :', {c: round(float(np.mean(n)), 2) for c, n in nb.items() if n},
      '; jours où la liste des types de temps change par rapport à GEFS seul :', chg, 'sur', len(nb.get('gefs', [])))
print('part des jours avec 2 scénarios ou plus :', {c: f"{100 * np.mean(np.array(n) >= 2):.0f} %" for c, n in nb.items() if n})

# ---------------- fiabilité (barème de ens.py, note())
def note(pe, pa, st, ech):
    w = (0 if np.isnan(pe) else 51) + (0 if np.isnan(pa) else 31)
    p = ((0 if np.isnan(pe) else pe * 51) + (0 if np.isnan(pa) else pa * 31)) / max(w, 1)
    dp = 0 if np.isnan(pe) or np.isnan(pa) else abs(pe - pa)
    return float(np.clip(100 - 10 * st - 30 * 4 * p * (1 - p) - 20 * dp - 1.5 * ech, 15, 97))
print('\n=== FIABILITÉ DU JOUR (%) : actuelle (pluie IFS ENS + GEFS, écart de température GEFS) -> avec l’écart de température GEFS + IFS -> les trois ensembles')
FI = []
for v in VILLES:
    L = []
    for d in jours:
        g, e, a = (TAB.get((v, str(d), c)) for c in ('gefs', 'ifs', 'aifs'))
        if not (g and e): continue
        ech = (dt.datetime(d.year, d.month, d.day, 12) - run).total_seconds() / 86400
        f0 = note(e['p1'], g['p1'], g['sdT'], ech)
        st2 = TAB[(v, str(d), 'gefs+ifs')]['sdT'] if (v, str(d), 'gefs+ifs') in TAB else np.nan
        f1 = note(e['p1'], g['p1'], st2, ech)
        f2 = None
        if a:
            pe = (e['p1'] * 51 + a['p1'] * 51) / 102; f2 = note(pe, g['p1'], TAB[(v, str(d), 'tous')]['sdT'], ech)
        FI.append((f0, f1, f2)); L.append(f"{d:%d/%m} {f0:.0f}→{f1:.0f}" + (f"→{f2:.0f}" if f2 is not None else ''))
    print(f'  {v:24s} ' + '  '.join(L))
FI = np.array([[x if x is not None else np.nan for x in r] for r in FI])
print('écart moyen absolu avec la note actuelle :', [round(float(np.nanmean(np.abs(FI[:, k] - FI[:, 0]))), 1) for k in (1, 2)])

# ---------------- cartes de probabilité de pluie > 1 mm / 24 h (J+3, J+6)
PPAL = [(10, (47, 94, 170)), (20, (46, 132, 214)), (30, (47, 178, 222)), (40, (60, 204, 170)), (50, (110, 214, 100)), (60, (196, 222, 76)),
        (70, (246, 208, 70)), (80, (246, 156, 60)), (90, (236, 88, 60)), (100, (200, 40, 110))]
LO0, LO1, LA0, LA1 = -7.8, 12.2, 38.4, 54.8
my = lambda la: degrees(log(tan(pi / 4 + radians(la) / 2))); iy = lambda y: degrees(2 * atan(exp(radians(y))) - pi / 2)
W = 1620; SCL = W / (LO1 - LO0); H = int(round((my(LA1) - my(LA0)) * SCL)); WI = 540; HI = int(round(WI * H / W))
Tm = np.asarray(Image.open(os.path.join(ICI, 'cartes_modeles_terre.png')).convert('L').resize((WI, HI), Image.BILINEAR), np.float32)[..., None] / 255
FOND = np.array([27, 43, 56], np.float32) * Tm + np.array([9, 22, 33], np.float32) * (1 - Tm)
lon = LO0 + (np.arange(WI) + .5) / SCL * W / WI; lat = np.array([iy(my(LA1) - (i + .5) / SCL * H / HI) for i in range(HI)])
P24 = {m: dict(np.load(f'{RES}/{m}/pluie24.npz')) for m in MODS}
for m in MODS: P24[m]['p'] = P24[m]['p'].astype('f4') * MMFAC[m]
BLA, BLO = P24[MODS[0]]['lat'], P24[MODS[0]]['lon']
seuils = np.array([p for p, _ in PPAL], np.float32); cols = np.array([c for _, c in PPAL], np.float32)
def image(Pr):
    I, J = np.meshgrid((BLA[0] - lat) / .25, (lon - BLO[0]) / .25, indexing='ij')
    hors = (I < 0) | (J < 0) | (I > len(BLA) - 1) | (J > len(BLO) - 1)
    F = map_coordinates(np.nan_to_num(Pr), [I, J], order=1, mode='nearest'); F[hors] = np.nan
    c = np.clip(np.searchsorted(seuils, F, side='right') - 1, -1, len(PPAL) - 1); a = ((c >= 0) & ~np.isnan(F)).astype(np.float32)[..., None] * .86
    return np.clip(FOND * (1 - a) + cols[np.clip(c, 0, None)] * a, 0, 255).astype(np.uint8)
os.makedirs(f'{RES}/cartes', exist_ok=True)
J = [str(x) for x in P24[MODS[0]]['jours']]
for k in (3, 6):
    dj = (run.date() + dt.timedelta(days=k)).isoformat()
    if dj not in J: print('jour', dj, 'absent'); continue
    pan = []; titres = []
    for c, ms in COMB.items():
        X = np.concatenate([P24[m]['p'][:, [str(x) for x in P24[m]['jours']].index(dj)].astype('f4') for m in ms])
        Pr = (X >= 1).mean(0) * 100; pan.append(image(Pr)); titres.append(f'{NOM[c]} - J+{k} ({dj})')
        # désaccord entre ensembles : écart moyen de probabilité sur la France (points terre de la boîte)
    im = Image.new('RGB', (WI * 3, (HI + 22) * ((len(pan) + 2) // 3)), (255, 255, 255)); dr = ImageDraw.Draw(im)
    for n, (p, t) in enumerate(zip(pan, titres)):
        x, y = (n % 3) * WI, (n // 3) * (HI + 22); im.paste(Image.fromarray(p), (x, y + 22)); dr.text((x + 6, y + 5), t, fill=(0, 0, 0))
    # légende
    for n, (s, col) in enumerate(PPAL): dr.rectangle([WI * 2 + 20 + n * 48, im.height - 30, WI * 2 + 66 + n * 48, im.height - 14], fill=col); dr.text((WI * 2 + 22 + n * 48, im.height - 44), f'{s}%', fill=(0, 0, 0))
    im.save(f'{RES}/cartes/proba_pluie1mm_J{k}.png', optimize=True)
    # écarts chiffrés entre ensembles (points de la boîte France)
    Pm = {}
    for m in MODS: Pm[m] = (P24[m]['p'][:, [str(x) for x in P24[m]['jours']].index(dj)].astype('f4') >= 1).mean(0) * 100
    for a_, b_ in (('gefs', 'ifs'), ('gefs', 'aifs'), ('ifs', 'aifs')):
        if a_ in Pm and b_ in Pm: print(f'J+{k} ({dj}) : écart moyen de probabilité {a_}/{b_} : {np.abs(Pm[a_] - Pm[b_]).mean():.0f} points ; >30 points sur {100 * (np.abs(Pm[a_] - Pm[b_]) > 30).mean():.0f} % de la boîte')
print('cartes :', sorted(os.listdir(f'{RES}/cartes')))
json.dump(dict(run=f'{run:%Y-%m-%dT%H}', tab={'|'.join(k): v for k, v in TAB.items()}, scenarios=SC), open(f'{RES}/synthese.json', 'w'), ensure_ascii=False)
