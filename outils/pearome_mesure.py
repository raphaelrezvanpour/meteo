"""Mesure : que tombe-t-il vraiment quand PE-AROME annonce >= 50 % mais que notre quantité du créneau est < 0,2 mm ?
Entrées (copie de la branche historique) : H/prev/AAAAMMJJHH.npz (archive de la collecte : st_pea, st_*_r, pea_v, *_r aux villes),
H/obs/*.json.gz (relevés horaires Météo-France, rr1 = pluie de l'heure qui finit à validity_time), H/obs/stations.csv.
Unité : un lieu x un créneau de 3 h (a, a + 3] aligné sur la grille PE-AROME (fenêtres non recouvrantes, valeur exacte de st_pea),
prévu par une collecte de run R0 <= a. Sortie : cas.npz (une ligne par lieu x créneau x collecte).
Puis résumé : fréquences réelles (cas a / b / PE < 30 %), et score de Brier de PE-AROME seul et de la moyenne PE-AROME / part des modèles sur le créneau
(règle du site depuis le 18/12, voir s.pr dans site/app.js et p3 dans modeles.melange). --json : dernière ligne en JSON (outils/pearome_moyenne_test.py).
Stations au pluviomètre douteux (rr1 négatif) écartées (NEG=ramene pour les garder, ramenées à 0).
Usage : python3 -I outils/pearome_mesure.py <historique extrait> sortie.npz [--json]"""
import sys, glob, gzip, json, os, datetime as dt, numpy as np
H, OUT = sys.argv[1], sys.argv[2]
UTC = dt.timezone.utc
P = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
hnum = lambda d: int(d.timestamp() // 3600)   # heure absolue

# --- relevés : rr1 par (station, heure de fin)
RR, POS = {}, {}
for f in sorted(glob.glob(f'{H}/obs/2026*.json.gz')):
    for r in json.load(gzip.open(f, 'rt')):
        if r.get('rr1') is None: continue
        RR[(r['geo_id_insee'], hnum(P(r['validity_time'])))] = float(r['rr1']); POS[r['geo_id_insee']] = (r['lat'], r['lon'])
NEG = {k[0] for k, v in RR.items() if v < 0}
if os.environ.get('NEG', 'ecarte') == 'ecarte': RR = {k: v for k, v in RR.items() if k[0] not in NEG}
else: RR = {k: max(0., v) for k, v in RR.items()}
print('stations à rr1 négatif :', len(NEG), '(', os.environ.get('NEG', 'ecarte'), ')', flush=True)
hmax = max(h for _, h in RR); print('relevés :', len(RR), 'valeurs, jusqu’à', dt.datetime.fromtimestamp(hmax * 3600, UTC), flush=True)
def obs3(sid, a):   # pluie observée sur (a, a+3] ; None si une heure manque
    v = [RR.get((sid, a + k)) for k in (1, 2, 3)]
    return None if any(x is None for x in v) else sum(v)

# --- villes : relevé le plus proche (<= 10 km)
V = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'villes.json')))
ids = np.array(list(POS)); xy = np.array([POS[i] for i in ids])
def proche(la, lo):
    d = np.hypot((xy[:, 0] - la) * 111, (xy[:, 1] - lo) * 111 * np.cos(np.radians(la))); k = int(np.argmin(d)); return ids[k], float(d[k])
VP = [proche(v['la'], v['lo']) for v in V]

L = []   # lignes
for f in sorted(glob.glob(f'{H}/prev/20*.npz')):
    A = np.load(f)
    if 'st_pea' not in A.files: continue
    R0 = hnum(P(str(A['run']))); t0 = hnum(P(str(A['pea_t0']))); prun = hnum(P(str(A['pea_run']))); gh = A['pea_gh']
    for lieu in ('st', 'v'):
        if lieu == 'st':
            if 'st_mix_r' not in A.files: print(f, ': pas de st_mix_r, ignorée', flush=True); break
            sid = [str(s) for s in A['st_id']]; dist = [0.] * len(sid); PE = A['st_pea'].astype('f4')
            M = {m: A[f'st_{m}_r'].astype('f4') for m in ('mix', 'aro', 'arp', 'icon')}; PQ = A['st_mix_pq'].astype('f4') if 'st_mix_pq' in A.files else None
        else:
            if 'mix_r' not in A.files: break
            sid = [p[0] for p in VP]; dist = [p[1] for p in VP]; PE = A['pea_g'].astype('f4')
            M = {m: A[f'{m}_r'].astype('f4') for m in ('mix', 'aro', 'arp', 'icon') if f'{m}_r' in A.files}; PQ = A['mix_pq'].astype('f4') if 'mix_pq' in A.files else None
        nH = M['mix'].shape[0]
        for g, i in enumerate(gh):
            a = t0 + int(i) - 3   # fenêtre (a, a+3]
            if a < R0 or a + 3 > hmax: continue
            j = a - R0   # ligne de l'heure (a, a+1] dans les tableaux horaires (ligne i = heure qui finit à R0 + i + 1)
            if j + 3 > nH: continue
            for s in range(len(sid)):
                if lieu == 'v' and dist[s] > 10: continue
                o = obs3(sid[s], a)
                if o is None: continue
                q = {m: float(np.nansum(X[j:j + 3, s])) for m, X in M.items()}
                lo_, hi_ = max(0, j - 3), min(nH, j + 6)
                aut = {m: float(np.nansum(X[lo_:hi_, s])) for m, X in M.items()}   # (a-3, a+6]
                # pluie dans les 3 h avant ou après : sur (a-3, a] ou (a+3, a+6], par modèle
                av = {m: float(np.nansum(X[lo_:j, s])) for m, X in M.items()}; ap = {m: float(np.nansum(X[j + 3:hi_, s])) for m, X in M.items()}
                L.append(dict(f=os.path.basename(f), lieu=lieu, sid=sid[s], d=dist[s], a=a, R0=R0, prun=prun, ech=a - R0, pea=float(PE[g, s]), obs=o,
                              q=q['mix'], qa=q.get('aro', np.nan), qp=q.get('arp', np.nan), qi=q.get('icon', np.nan),
                              m3=max(aut.values()), mav=max(max(av.values()), max(ap.values())), nmod=sum(q[m] >= .2 for m in ('aro', 'arp', 'icon') if m in q),
                              pq=float(np.nanmax(PQ[j:j + 3, s])) if PQ is not None else np.nan, part=(j - lo_ < 3) or (hi_ - j - 3 < 3),
                              pqm=float(PQ[j + 1, s]) if PQ is not None else np.nan,
                              pq0=bool(PQ is not None and j >= 1 and j + 4 <= nH and np.nanmax(PQ[j - 1:j + 4, s]) == 0),
                              mav0=max(av.values()), map0=max(ap.values()), q9=aut['mix'],
                              z3=bool(j >= 2 and j + 6 <= nH and all(max(float(np.nansum(X[t - 1:t + 2, s])) for t in range(j - 2, j + 5)) < .2 for m_, X in M.items() if m_ != 'mix')),
                              p3m=float(np.mean([np.nansum(X[j:j + 3, s]) >= .2 for m_, X in M.items() if m_ != 'mix'])) * 100))
K = list(L[0]); np.savez_compressed(OUT, **{k: np.array([l[k] for l in L]) for k in K})
print(len(L), 'lignes ->', OUT, flush=True)

# ---------------------------------------------------------------- résumé
C = {k: np.array([l[k] for l in L]) for k in K}
def recent(lieu):
    best = {}
    for i in np.where(C['lieu'] == lieu)[0]:
        k = (C['sid'][i], C['a'][i])
        if k not in best or C['R0'][i] > C['R0'][best[k]]: best[k] = i
    r = np.zeros(len(L), bool); r[list(best.values())] = True; return r
ST, TS = recent('st'), C['lieu'] == 'st'
PE, q, o = C['pea'].astype('f8'), C['q'], C['obs']; MOY = (PE + C['p3m']) / 2; sec, mod = q < .2, C['m3'] >= .2
def fr(m): return dict(n=int(m.sum()), r02=round(100 * float((o[m] >= .2).mean()), 1) if m.any() else None, r1=round(100 * float((o[m] >= 1).mean()), 1) if m.any() else None, pe=round(float(PE[m].mean()), 1) if m.any() else None)
R = dict(stations=len(set(C['sid'][TS])), creneaux=len(set(C['a'][TS])), periode=[str(dt.datetime.fromtimestamp(int(C['a'].min()) * 3600, UTC)), str(dt.datetime.fromtimestamp((int(C['a'].max()) + 3) * 3600, UTC))],
         a=fr(ST & (PE >= 50) & sec & mod), b=fr(ST & (PE >= 50) & sec & ~mod), tous_50_sec=fr(ST & (PE >= 50) & sec), bas=fr(ST & (PE < 30)), bas_sec=fr(ST & (PE < 30) & sec),
         brier=dict(pe=round(float(np.mean((PE[TS] / 100 - (o[TS] >= .2)) ** 2)), 4), moyenne=round(float(np.mean((MOY[TS] / 100 - (o[TS] >= .2)) ** 2)), 4)),
         fiab=dict(pe_sec=round(float(PE[TS & sec].mean()), 1), moyenne_sec=round(float(MOY[TS & sec].mean()), 1), reel_sec=round(100 * float((o[TS & sec] >= .2).mean()), 1),
                   pe_mouille=round(float(PE[TS & ~sec].mean()), 1), moyenne_mouille=round(float(MOY[TS & ~sec].mean()), 1), reel_mouille=round(100 * float((o[TS & ~sec] >= .2).mean()), 1)),
         sec70=dict(pe=int((TS & sec & (PE >= 70)).sum()), moyenne=int((TS & sec & (MOY >= 70)).sum())), sec50=dict(pe=int((TS & sec & (PE >= 50)).sum()), moyenne=int((TS & sec & (MOY >= 50)).sum())))
for k in ('a', 'b', 'tous_50_sec', 'bas', 'bas_sec'): print(f"{k:12s} n={R[k]['n']:4d}  il a plu >= 0,2 mm : {R[k]['r02']} %  >= 1 mm : {R[k]['r1']} %  (PE-AROME moyen {R[k]['pe']} %)")
print('Brier (>= 0,2 mm, stations, toutes collectes) :', R['brier'], '; créneaux secs / pluvieux :', R['fiab'], '; secs à >= 70 % :', R['sec70'], '; >= 50 % :', R['sec50'])
if '--json' in sys.argv: print(json.dumps(R, ensure_ascii=False))
