"""Deuxième bilan (demande de Raph du 17/12, 22 h 43) : ICON-CH2 (MeteoSwiss, 2 km, 120 h) de J+2 à J+4, là où AROME ne va plus,
face aux modèles du mélange des jours d'Embellie : IFS (ECMWF), ARPEGE, ICON-EU, GFS ; et mélange simplifié des jours sans / avec ICON-CH2.

Mêmes sources que retro_s3.py : runs complets du dépôt ouvert d'Open-Meteo (data_run/, licence CC BY 4.0), mesures data.gouv.fr.
Pour un jour J à l'échéance n (2, 3, 4) : run de 12 UTC du jour J - n (à défaut 6 ou 0 UTC). Mini / maxi : extrêmes des pas du modèle dans
la journée (heure de Paris) ; pluie : somme des pas qui finissent dans la journée (pluie absente si la journée n'est pas couverte en entier).
Les pas de 3 h ou 6 h d'IFS et de GFS au-delà de quelques jours ratent un peu les extrêmes : c'est aussi le cas dans notre mélange.

Mélange simplifié (poids des jours d'Embellie : IFS 30 %, ARPEGE 15 %, ICON-EU 40 %, GFS 15 % ; sans ARPEGE à J+4, sa portée s'arrêtant
avant) : moyenne pondérée, sans les corrections par les stations ni la médiane GEFS. Indicatif, comme dans retro_s3.py.

  python retro_jours.py --sonde
  python retro_jours.py --jours 45 --zone ch --sortie retro_jours"""
import argparse, datetime as dt, json, os, sys
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
import retro_s3 as S, retro_openmeteo as RO, verif_fins as V

S.GRILLES.update({'ecmwf_ifs025': (1440, 721, -90., -180., .25, .25), 'ncep_gfs025': (1440, 721, -90., -180., .25, .25)})
MOD = {'ifs': 'ecmwf_ifs025', 'arp': 'meteofrance_arpege_europe', 'icon': 'dwd_icon_eu', 'gfs': 'ncep_gfs025', 'ch2': 'meteoswiss_icon_ch2'}
S.PORTEE.update({'ifs': 240, 'gfs': 240}); S.HEURES.update({'ifs': (12, 6, 0), 'gfs': (12, 6, 0), 'arp': (12, 6, 0), 'icon': (12, 6, 0), 'ch2': (12, 6, 0)})
NOMS = {'ifs': 'IFS', 'arp': 'ARPEGE', 'icon': 'ICON-EU', 'gfs': 'GFS', 'ch2': 'ICON-CH2'}
POIDS = {'ifs': .30, 'arp': .15, 'icon': .40, 'gfs': .15}
log = RO.log

def jour_de(T, X, P, d):
    """[mini, maxi, pluie, [None]*8] du jour d (heure de Paris) d'après les pas T (températures X, pluies P du pas qui finit à t)."""
    H = V.heures_jour(d); a, b = H[0], H[24]
    tt = [x for t, x in zip(T, X) if a <= t < b and np.isfinite(x)]
    if len(tt) < 4: return None
    pl = None
    if P is not None and len(T) > 1:
        ins = [(t, p) for t, p in zip(T, P) if a < t <= b]
        prems = next((i for i, t in enumerate(T) if a < t), None)
        couvert = ins and prems and T[prems - 1] <= a and T[-1] >= b and all(np.isfinite(p) for _, p in ins)
        if couvert: pl = round(float(sum(max(0., p) for _, p in ins)), 1)
    return [V.arr(min(tt)), V.arr(max(tt)), pl, [None] * 8]

def previsions(st, j0, j1, delais=(2, 3, 4)):
    from concurrent.futures import ThreadPoolExecutor
    D0 = S.Depot(); out = {}
    for k, m in MOD.items():
        pts = {s_['id']: P for s_ in st if (P := S.point(m, s_['lat'], s_['lon']))}
        z = {sid: S.alt_modele(D0, m, *P) for sid, P in pts.items()}
        taches = []
        for n in delais:
            d = j0
            while d <= j1:
                R = S.run_pour(D0, k, m, d, n)
                if R: taches.append((n, d, R))
                d += dt.timedelta(days=1)
        log('modèle', m, ':', len(pts), 'stations ;', 'runs trouvés', {n: sum(t[0] == n for t in taches) for n in delais}, 'jours sur', (j1 - j0).days + 1)
        def fait(t):
            n, d, (r, dos) = t; D = S.Depot(); res = {}
            Rt, Rp = D.lecteur(f'{dos}/temperature_2m.om'), D.lecteur(f'{dos}/precipitation.om')
            if Rt is None: return n, d, res
            T, _ = S.temps_du_run(D, dos, r, Rt.shape[-1]); Tp = None
            if Rp is not None: Tp, _ = S.temps_du_run(D, dos, r, Rp.shape[-1] + 1); Tp = Tp[1:]
            for sid, (ix, iy, nx) in pts.items():
                x = D.point(f'{dos}/temperature_2m.om', ix, iy, nx)
                if x is None: continue
                corr = 0.0065 * (z[sid] - alt[sid]) if z.get(sid) is not None else 0.
                p = D.point(f'{dos}/precipitation.om', ix, iy, nx) if Rp is not None else None
                if p is not None and len(Tp) == len(p):   # pluie sur ses propres pas (sans le premier), températures sur les leurs
                    J = jour_de(T, x + corr, None, d); Jp = jour_de(Tp, np.zeros(len(Tp)), p, d)
                    if J: J[2] = Jp[2] if Jp else None
                else: J = jour_de(T, x + corr, None, d)
                if J: res[sid] = J
            D.oublie(f'{dos}/temperature_2m.om'); D.oublie(f'{dos}/precipitation.om')
            return n, d, res
        alt = {s_['id']: s_['alt'] for s_ in st}
        with ThreadPoolExecutor(8) as ex:
            for n, d, res in ex.map(fait, taches):
                for sid, J in res.items(): out.setdefault((k, n), {}).setdefault(sid, {})[d] = J
        log('  prévisions', m, ':', {n: sum(len(v) for v in out.get((k, n), {}).values()) for n in delais}, 'jours x stations')
    return out

def sonde():
    D = S.Depot(); d = dt.date.today() - dt.timedelta(days=3)
    for k, m in MOD.items():
        log(m, ': runs du', d, ':', D.ls(f'data_run/{m}/{d:%Y/%m/%d}'))
        R = S.run_pour(D, k, m, d + dt.timedelta(days=3), 3); log('  run choisi pour J+3 :', R)
        if not R: continue
        P = S.point(m, 45.3418, 5.816); L = D.lecteur(f'{R[1]}/temperature_2m.om'); log('  temperature_2m :', None if L is None else L.shape, 'Saint-Pierre', P)
        if L is not None and P:
            v = D.point(f'{R[1]}/temperature_2m.om', *P); T, M = S.temps_du_run(D, R[1], R[0], len(v)); log('   ', [(str(t)[5:16], round(float(x), 1)) for t, x in zip(T, v)][60:84])

def main():
    p = argparse.ArgumentParser(); p.add_argument('--stations', default=os.path.join(ICI, 'stations_etude.json')); p.add_argument('--sortie', default='retro_jours')
    p.add_argument('--jours', type=int, default=45); p.add_argument('--fin'); p.add_argument('--zone', choices=('ch', 'toutes'), default='ch'); p.add_argument('--max-stations', type=int, default=120)
    a = p.parse_args()
    st = json.load(open(a.stations, encoding='utf-8'))
    if a.zone == 'ch': st = [s for s in st if s['marge_ch_km'] > 30]
    st = sorted(st, key=lambda s: (not s.get('verif'), -s['alt']))[:a.max_stations]
    j1 = dt.date.fromisoformat(a.fin) if a.fin else dt.date.today() - dt.timedelta(days=3); j0 = j1 - dt.timedelta(days=a.jours - 1)
    log(len(st), 'stations,', j0, '->', j1); os.makedirs(a.sortie, exist_ok=True)
    M = RO.mesures(st, j0, j1); F = previsions(st, j0, j1)
    ST = {s['id']: s for s in st}
    R = dict(fait=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), periode=[str(j0), str(j1)], stations=len(st),
             source='fichiers ouverts Open-Meteo sur AWS (data_run, CC BY 4.0) ; mesures data.gouv.fr', tableaux={})
    groupes = {'toutes': lambda s: True, 'Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74)': lambda s: s[:2] in V.ALPES,
               'montagne (>= 800 m)': lambda s: ST[s]['alt'] >= 800, 'plaine (< 400 m)': lambda s: ST[s]['alt'] < 400, 'Saint-Pierre-de-Chartreuse (38442008)': lambda s: s == '38442008'}
    for n in (2, 3, 4):
        mods = [k for k in MOD if (k, n) in F and F[(k, n)]]
        cas = []
        d = j0
        while d <= j1:
            for s in ST:
                ob = V.mesure_jour(M, s, d)
                if all(x is None for x in ob[:3]): continue
                cas.append((s, str(d), ob, {k: F[(k, n)].get(s, {}).get(d) for k in mods}))
            d += dt.timedelta(days=1)
        for g, fg in groupes.items():
            c = [x for x in cas if fg(x[0])]
            if not c: continue
            sc = V.scores(c, mods); R['tableaux'][f'J+{n} | {g} | {" + ".join(NOMS[k] for k in mods)}'] = {NOMS[k]: sc[k] for k in mods}
            if 'ch2' in mods:
                for ref in [k for k in ('ifs', 'icon') if k in mods]:
                    D_ = V.duels(c, ref, ['ch2'])
                    if D_: R['tableaux'][f'Duels J+{n} | {g} | référence {NOMS[ref]}'] = {NOMS[m]: v for m, v in D_.items()}
        base = {k: w for k, w in POIDS.items() if k in mods}
        if 'ch2' in mods and len(base) >= 2:
            for part in (.2, .35):
                cm = []
                for s, d, ob, P in cas:
                    b_ = V.melange(P, base); p_ = V.melange(P, {**{k: w * (1 - part) for k, w in base.items()}, 'ch2': part})
                    if b_ and p_: cm.append((s, d, ob, {'sans': b_, 'avec': p_}))
                if cm:
                    for g in ('toutes', 'Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74)', 'montagne (>= 800 m)'):
                        c = [x for x in cm if groupes[g](x[0])]
                        if c: sc = V.scores(c, ['sans', 'avec']); R['tableaux'][f'J+{n} | {g} | mélange des jours sans / avec ICON-CH2 à {int(part * 100)} %'] = {'sans': sc['sans'], 'avec ICON-CH2': sc['avec']}
        if 'ch2' in mods and 'icon' in mods and len(base) >= 2:   # question de Raph du 18/12 : ICON-EU et ICON-CH2 trop proches = ICON compté deux fois ?
            R['tableaux'][f'J+{n} | ressemblance des erreurs (corrélation, même cas)'] = correlations(cas, mods)
            R['tableaux'][f'J+{n} | Alpes et Préalpes | ressemblance des erreurs'] = correlations([x for x in cas if groupes['Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74)'](x[0])], mods)
            autres = {k: w for k, w in base.items() if k != 'icon'}; sa = sum(autres.values())
            def mix(wi, wc):   # ICON-EU wi, ICON-CH2 wc, le reste partagé entre les autres modèles dans les proportions d'Embellie
                return {**{k: w / sa * (1 - wi - wc) for k, w in autres.items()}, 'icon': wi, 'ch2': wc}
            var = {'sans ICON-CH2': base, 'en ligne (30 %, pris sur tous)': {**{k: w * .7 for k, w in base.items()}, 'ch2': .3},
                   'ICON-CH2 30 % pris sur ICON seul': {**base, 'icon': max(0., base['icon'] - .3), 'ch2': .3}, 'ICON + ICON-CH2 = 40 % (20 + 20)': mix(.2, .2)}
            for wi in (0., .1, .2, .3, .4):
                for wc in (0., .1, .2, .3, .4):
                    if wi + wc <= .7: var[f'grille ICON {int(wi * 100)} / CH2 {int(wc * 100)}'] = mix(wi, wc)
            cv = []
            for s, d, ob, P in cas:
                Q = {nm: V.melange(P, {k: w for k, w in pw.items() if w > 0}) for nm, pw in var.items()}
                if all(Q.values()): cv.append((s, d, ob, Q))
            for g in ('toutes', 'Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74)'):
                c = [x for x in cv if groupes[g](x[0])]
                if c: R['tableaux'][f'J+{n} | {g} | parts ICON-EU / ICON-CH2'] = V.scores(c, list(var))

    V.ecrit(R, a.sortie, f"Bilan J+2 à J+4 {j0} -> {j1}, {len(st)} stations ; source : {R['source']}. Voir l'en-tête de retro_jours.py.")
    log('écrit :', os.path.join(a.sortie, 'resultats.md'))

def correlations(cas, mods):
    """Corrélation des erreurs (prévision - mesure) entre paires de modèles, sur les cas où tous ont une valeur : maxi, mini, pluie du jour.
    Proche de 1 : les deux se trompent ensemble (en compter deux revient à donner plus de poids à la même erreur)."""
    out = {}
    for nom, idx in (('maxi', 1), ('mini', 0), ('pluie_jour', 2)):
        C = [(ob, P) for _, _, ob, P in cas if ob[idx] is not None and all(P.get(m) is not None and P[m][idx] is not None for m in mods)]
        if len(C) < 30: continue
        E = {m: np.array([P[m][idx] - ob[idx] for ob, P in C], 'f8') for m in mods}
        out[nom] = {'n': len(C), **{f'{NOMS[a]} ~ {NOMS[b]}': round(float(np.corrcoef(E[a], E[b])[0, 1]), 2) for i, a in enumerate(mods) for b in mods[i + 1:]}}
    return out

if __name__ == '__main__':
    if '--sonde' in sys.argv: sonde(); sys.exit(0)
    main()
