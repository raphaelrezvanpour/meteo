#!/usr/bin/env python3
"""Recalage de la fiabilité du jour (ens.py) pour 133 scénarios (GEFS + IFS ENS + AIFS ENS) au lieu de l'écart des seuls 31 scénarios GEFS.

Usage : python outils/ens_fiab_recalage.py <dossier verif> [sortie.json]
  <dossier verif> : prévisions passées des trois ensembles aux 54 stations (prev-*.npz, stations.json : branche essai-ens-ecmwf-resultats, verif/),
  mesures horaires Météo-France (data.gouv, comme outils/essai_ens_verif.py).
Pour chaque run (12 UTC), station et jour UTC J+1 à J+8 :
  - note actuelle : ens.note(pe = part des membres IFS ENS > 1 mm, pa = part GEFS, st = écart type de T 2 m entre les 31 membres GEFS, échéance) ;
  - notes candidates : même barème avec la part des 133 membres, le désaccord GEFS / CEPMMT et l'écart type entre les 133 membres,
    le poids de l'écart de température (a) et un décalage (c) variant ;
  - réussite de la prévision du jour (proxy de notre prévision : le modèle déterministe IFS = contrôle d'IFS ENS ; contrôle : médiane des 133) :
    erreur moyenne de température sur les 4 instants du jour <= 2 °C, et pluie du bon côté (sec / plus de 1 mm, à 1 mm près).
Choix : le barème qui garde les mêmes parts de jours « fiables » (>= 75) et « incertains » (< 50) qu'aujourd'hui, puis qui sépare le mieux
les jours réussis des jours ratés (AUC : chance qu'un jour réussi ait une meilleure note qu'un jour raté).
"""
import csv, collections, datetime as dt, glob, gzip, io, json, os, sys, time
import numpy as np, requests

GR = .0065
def log(*a): print(*a, flush=True)

def mesures_datagouv(ids, d0, d1):
    r = requests.get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/', timeout=60)
    R = r.json()['resources']; M = collections.defaultdict(dict)
    for dep in sorted({i[:2] for i in ids}):
        rs = sorted([x for x in R if x['title'].startswith(f'HOR_departement_{dep}_periode_')], key=lambda x: x['title'])
        if not rs: continue
        x = rs[-1]
        for e in range(4):
            try: b = requests.get(x['url'], timeout=300).content; break
            except requests.RequestException: time.sleep(5)
        else: continue
        f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)) if b[:2] == b'\x1f\x8b' else io.BytesIO(b), encoding='latin-1')
        rd = csv.reader(f, delimiter=';'); h = next(rd); iN, iD, iT = h.index('NUM_POSTE'), h.index('AAAAMMJJHH'), h.index('T')
        iR = h.index('RR1') if 'RR1' in h else None
        a_, b_ = f'{d0:%Y%m%d}', f'{d1 + dt.timedelta(days=1):%Y%m%d}'
        num = lambda s: float(s.replace(',', '.')) if s else None
        for row in rd:
            if row[iN] in ids and a_ <= row[iD][:8] <= b_:
                try: M[row[iN]][f'{row[iD][:4]}-{row[iD][4:6]}-{row[iD][6:8]}T{row[iD][8:10]}'] = (num(row[iT]), num(row[iR]) if iR is not None else None)
                except ValueError: pass
    return M

def note_actuelle(pe, pa, st, ech):   # = ens.note (avant)
    p = (pe * 51 + pa * 31) / 82; dp = np.abs(pe - pa)
    return np.clip(100 - 10 * st - 30 * 4 * p * (1 - p) - 20 * dp - 1.5 * ech, 15, 97)
def note_133(pu, pg, pec, st, ech, a, c):
    return np.clip(100 - a * st - 30 * 4 * pu * (1 - pu) - 20 * np.abs(pg - pec) - 1.5 * ech + c, 15, 97)

def auc(n, ok):
    n, ok = np.asarray(n, float), np.asarray(ok, bool); a, b = n[ok], n[~ok]
    if not len(a) or not len(b): return np.nan
    r = np.argsort(np.argsort(np.r_[a, b], kind='mergesort'), kind='mergesort') + 1.   # rangs (égalités : ordre, suffisant ici, beaucoup de valeurs distinctes)
    return (r[:len(a)].sum() - len(a) * (len(a) + 1) / 2) / (len(a) * len(b))

def main():
    V = sys.argv[1]; F = sorted(glob.glob(os.path.join(V, '**', 'prev-*.npz'), recursive=True)); D = [dict(np.load(f)) for f in F]
    ids = [str(x) for x in D[0]['ids']]; zst = D[0]['z']; runs = [dt.datetime.strptime(str(d['run']), '%Y%m%d%H') for d in D]
    log('runs :', len(D), '; stations :', len(ids))
    M = mesures_datagouv(set(ids), min(runs).date(), max(runs).date() + dt.timedelta(days=10))
    log('mesures :', sum(len(v) for v in M.values()), 'heures')
    obs = lambda s, t, c: (M.get(s, {}).get(t.strftime('%Y-%m-%dT%H')) or (None, None))[c]
    L = collections.defaultdict(list)
    for d, run in zip(D, runs):
        if not all(f'{m}_t' in d for m in ('gefs', 'ifs', 'aifs')): continue
        sT = list(range(6, 217, 6)); sP = [s for s in sT if (run + dt.timedelta(hours=s)).hour == 0]
        T = {m: d[f'{m}_t'] - 273.15 + GR * (np.nan_to_num(d[f'{m}_z'], nan=0) - zst) * np.isfinite(d[f'{m}_z']) for m in ('gefs', 'ifs', 'aifs')}
        Pc = {m: d[f'{m}_tp'] * (1. if np.nanmax(d[f'{m}_tp']) > 2 else 1000.) for m in ('gefs', 'ifs', 'aifs')}
        for j in range(1, 9):
            Dj = run.date() + dt.timedelta(days=j); ks = [k for k, s in enumerate(sT) if (run + dt.timedelta(hours=s - 1)).date() == Dj]
            if len(ks) != 4 or j >= len(sP): continue
            R = {m: np.clip(Pc[m][:, j] - Pc[m][:, j - 1], 0, None) for m in Pc}   # pluie du jour Dj (00-24 UTC) de chaque membre
            Tj = {m: T[m][:, ks] for m in T}   # [membre][4][station]
            yT = np.array([[obs(i, run + dt.timedelta(hours=sT[k]), 0) if obs(i, run + dt.timedelta(hours=sT[k]), 0) is not None else np.nan for i in ids] for k in ks])
            yR = []
            for i in ids:
                x = [obs(i, dt.datetime.combine(Dj, dt.time()) + dt.timedelta(hours=h), 1) for h in range(1, 25)]; x = [v for v in x if v is not None]
                yR.append(sum(x) if len(x) >= 22 else np.nan)
            yR = np.array(yR)
            pg, pe, pa_ = [(R[m] >= 1).mean(0) for m in ('gefs', 'ifs', 'aifs')]
            Ru = np.concatenate([R[m] for m in R]); Tu = np.concatenate([Tj[m] for m in Tj])
            pu = (Ru >= 1).mean(0); pec = np.concatenate([R['ifs'], R['aifs']]) >= 1; pec = pec.mean(0)
            stg = Tj['gefs'].std(0).mean(0); stu = Tu.std(0).mean(0); ech = j - 1 / 3
            for nom, fT, fR in (('IFS', Tj['ifs'][0], R['ifs'][0]), ('médiane', np.median(Tu, 0), np.median(Ru, 0))):
                eT = np.nanmean(np.abs(fT - yT), 0); okR = ((fR >= 1) == (yR >= 1)) | (np.abs(fR - yR) < 1)
                ok = np.isfinite(eT) & np.isfinite(yR) & (np.isfinite(yT).sum(0) >= 3)
                for s in np.where(ok)[0]:
                    L[nom].append((j, pe[s], pg[s], pu[s], pec[s], stg[s], stu[s], ech, eT[s], bool(eT[s] <= 2 and okR[s])))
    out = {}
    for nom, X in L.items():
        A = np.array(X, float); j, pe, pg, pu, pec, stg, stu, ech, eT, ok = A.T; ok = ok.astype(bool)
        n0 = note_actuelle(pe, pg, stg, ech)
        part = lambda n: (float((n >= 75).mean()), float((n < 50).mean()))
        reus = lambda n: [float(ok[(n >= 75)].mean()) if (n >= 75).any() else None, float(ok[(n >= 50) & (n < 75)].mean()) if ((n >= 50) & (n < 75)).any() else None, float(ok[n < 50].mean()) if (n < 50).any() else None]
        f0, i0 = part(n0); C = []
        for a in (10, 9, 8, 7, 6, 5, 4):
            for c in range(0, 11):
                n = note_133(pu, pg, pec, stu, ech, a, c); f, i = part(n)
                C.append(dict(a=a, c=c, ecart_parts=abs(f - f0) + abs(i - i0), auc=auc(n, ok), moy=float(n.mean()), parts=(f, i), reussite=reus(n), spearman_err=float(np.corrcoef(np.argsort(np.argsort(n)), np.argsort(np.argsort(eT)))[0, 1])))
        brut = next(x for x in C if x['a'] == 10 and x['c'] == 0)
        proches = [x for x in C if x['ecart_parts'] <= min(y['ecart_parts'] for y in C) + .02]
        choix = max(proches, key=lambda x: (round(x['auc'], 3), -x['ecart_parts']))
        out[nom] = dict(cas=len(A), reussis=float(ok.mean()), actuelle=dict(moy=float(n0.mean()), parts=(f0, i0), auc=auc(n0, ok), reussite=reus(n0),
                        spearman_err=float(np.corrcoef(np.argsort(np.argsort(n0)), np.argsort(np.argsort(eT)))[0, 1])), brut_133=brut, choix=choix,
                        par_jour={int(k): dict(actuelle=float(n0[j == k].mean()), brut=float(note_133(pu, pg, pec, stu, ech, 10, 0)[j == k].mean()),
                                               choix=float(note_133(pu, pg, pec, stu, ech, choix['a'], choix['c'])[j == k].mean()), reussis=float(ok[j == k].mean())) for k in range(1, 9)},
                        ecart_type=dict(gefs=float(stg.mean()), tous=float(stu.mean())), candidats=sorted(C, key=lambda x: (x['ecart_parts'], -x['auc']))[:12])
        o = out[nom]
        log(f'\n=== proxy de notre prévision : {nom} ; {o["cas"]} cas, {o["reussis"]:.0%} de jours réussis ; écart type moyen de T : GEFS {stg.mean():.2f} °C, 133 membres {stu.mean():.2f} °C')
        fm = lambda x: ' / '.join('-' if v is None else f'{v:.0%}' for v in x)
        log(f'  actuelle      : note moyenne {o["actuelle"]["moy"]:.1f} ; parts fiable / incertain {f0:.0%} / {i0:.0%} ; AUC {o["actuelle"]["auc"]:.3f} ; réussite fiable / moyen / incertain {fm(o["actuelle"]["reussite"])}')
        for t, x in (('133 sans recalage', brut), ('133 recalée', choix)):
            log(f'  {t:13s} : a = {x["a"]}, c = +{x["c"]} ; note moyenne {x["moy"]:.1f} ; parts {x["parts"][0]:.0%} / {x["parts"][1]:.0%} ; AUC {x["auc"]:.3f} ; réussite {fm(x["reussite"])}')
        log('  par jour (actuelle -> 133 brute -> 133 recalée ; part réussie) : ' + ' | '.join(f'J+{k} {v["actuelle"]:.0f}->{v["brut"]:.0f}->{v["choix"]:.0f} ({v["reussis"]:.0%})' for k, v in o['par_jour'].items()))
        log('  meilleurs candidats : ' + ' ; '.join(f'a={x["a"]} c=+{x["c"]} écart parts {x["ecart_parts"]:.3f} AUC {x["auc"]:.3f}' for x in o['candidats'][:8]))
    if len(sys.argv) > 2: json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1, default=float)

if __name__ == '__main__':
    main()
