"""Poids des modèles appris sur l'historique d'Embellie (type MOS « léger ») -> biais/poids.json, lu par modeles.py.

Données : les prévisions archivées à chaque passage (branche historique, prev/AAAAMMJJHH.npz : chaque modèle séparément aux villes,
et depuis le 13/12 aux ~200 stations archivées) comparées aux mesures horaires des stations Météo-France (obs/AAAAMMJJHH.json.gz).
- Villes : comparées à la station la plus proche (< 15 km, altitude à moins de 150 m), prévision ramenée à l'altitude de la station.
- Stations archivées : comparées à leur propre mesure, prévision ramenée de l'altitude AROME à celle de la station.

Méthode, pour chaque partie ('horaire' : AROME, ARPEGE, ICON-EU ; 'jours' : IFS, ARPEGE, ICON-EU, GFS), paramètre et tranche d'échéance :
1. poids optimaux = ceux qui minimisent l'erreur quadratique de la moyenne pondérée (recherche sur une grille de pas 0,05,
   chaque modèle gardant entre 5 % et 80 %) ;
2. prudence : on n'avance des poids fixes vers ces poids optimaux que de nj / (nj + N0), nj = nombre de jours mesurés (N0 = 20 par défaut :
   avec 20 jours, moitié chemin) ; moins de MIN_JOURS jours : poids fixes ;
3. contrôle honnête par jours (validation croisée : on apprend sans un jour, on mesure ce jour-là, et ainsi de suite) : si les poids appris
   ne font pas mieux que les poids fixes sur les jours mis de côté, on garde les poids fixes pour cette tranche ;
4. zones d'altitude (plaine < 500 m, collines, montagne >= 1200 m) : seulement avec assez de jours et de points, rapprochées des poids nationaux.
Les poids sont recalculés à chaque passage : ils suivent d'eux-mêmes l'allongement de l'historique.

Usage : python outils/poids.py  (appelé aussi à la fin de outils/apprendre.py). Variables : POIDS_PREV, POIDS_OBS (dossiers ; à défaut,
lus dans FETCH_HEAD = la branche historique), POIDS_SORTIE (biais/poids.json), POIDS_N0 (20), POIDS_MIN_JOURS (7), POIDS_JOURS (45 : fenêtre)."""
import csv, datetime as dt, glob, gzip, itertools, json, os, re, subprocess, sys, tempfile, time
import numpy as np

GR = .0065
N0 = float(os.environ.get('POIDS_N0', 20)); MIN_J = int(os.environ.get('POIDS_MIN_JOURS', 7)); FEN = int(os.environ.get('POIDS_JOURS', 45))
WMIN, WMAX, PAS = .05, .8, .05
ZONES = dict(limites=[500, 1200], noms=['plaine', 'collines', 'montagne'])
FIXES = {('horaire', 't'): dict(aro=.65, arp=.1, icon=.25), ('horaire', 'w'): dict(aro=.5, arp=.25, icon=.25), ('jours', 't'): dict(ifs=.3, arp=.15, icon=.4, gfs=.15)}   # = modeles.POIDS_FIXES
def fixes(partie, param, a2):
    """Poids de départ de la tranche qui finit à a2 h (température heure par heure : AROME 65 % jusqu'à 24 h, puis 50/10/40)."""
    return dict(aro=.5, arp=.1, icon=.4) if (partie, param) == ('horaire', 't') and a2 > 24 else FIXES[partie, param]
ECH = {'horaire': [[0, 6], [6, 12], [12, 24], [24, 36], [36, 60]], 'jours': [[0, 48], [48, 72], [72, 96], [96, 144], [144, 240]]}
log = lambda *a: print('poids :', *a, flush=True)
km = lambda la1, lo1, la2, lo2: np.hypot((np.asarray(la2) - la1) * 111.2, (np.asarray(lo2) - lo1) * 111.2 * np.cos(np.radians(46.5)))

# ---------------- lecture des données
def depuis_historique(chemins, dest):
    """Extrait des fichiers de FETCH_HEAD (branche historique déjà récupérée par le workflow)."""
    if not chemins: return
    p = subprocess.run(['git', 'archive', 'FETCH_HEAD', *chemins], capture_output=True, check=True)
    subprocess.run(['tar', '-x', '-C', dest], input=p.stdout, check=True)

def liste_historique(dossier):
    try: return subprocess.run(['git', 'ls-tree', '--name-only', f'FETCH_HEAD:{dossier}'], capture_output=True, text=True, check=True).stdout.split()
    except Exception: return []

def fichiers(tmp):
    """Renvoie (fichiers prev, fichiers obs à lire), en prenant les dossiers locaux s'ils existent, sinon la branche historique."""
    lim = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=FEN + 10)).strftime('%Y%m%d%H')
    dp = os.environ.get('POIDS_PREV') or ('prev' if os.path.isdir('prev') else None)
    # prévisions seulement (AAAAMMJJHH.npz) : prev/ contient aussi fiab-*.npz et gefs-*.npz (fiabilité, ensemble GEFS, sans 'run'), qui passaient le filtre
    # de date (« fiab-20261 » >= « 2026… ») et faisaient tomber tout l'apprentissage (KeyError('run is not a file in the archive'), poids fixes gardés)
    prevu = lambda n: re.fullmatch(r'\d{10}\.npz', os.path.basename(n)) is not None
    if dp: P = sorted(f for f in glob.glob(f'{dp}/20*.npz') if prevu(f))
    else:
        noms = [f'prev/{n}' for n in liste_historique('prev') if prevu(n) and n[:10] >= lim]; depuis_historique(noms, tmp); P = sorted(f'{tmp}/{n}' for n in noms)
    P = [f for f in P if os.path.basename(f)[:10] >= lim]
    # observations : chaque fichier contient les 24 h précédentes ; on en lit juste assez pour couvrir toutes les heures
    loc = {os.path.basename(f): f for f in glob.glob(f"{os.environ.get('POIDS_OBS', 'obs')}/20*.json.gz")}
    his = {n: None for n in liste_historique('obs') if n.startswith('20') and n.endswith('.json.gz')} if not os.environ.get('POIDS_OBS') else {}
    tous = sorted(set(loc) | set(his)); tous = [n for n in tous if n[:10] >= lim]
    hh = lambda n: dt.datetime.strptime(n[:10], '%Y%m%d%H')
    ok = []   # couverture gloutonne : du plus ancien au plus récent, à chaque fois le fichier le plus récent à moins de 22 h du précédent
    for n in tous:
        if not ok: ok.append(n); continue
        if (hh(n) - hh(ok[-1])).total_seconds() > 22 * 3600:
            pont = [m for m in tous if hh(ok[-1]) < hh(m) < hh(n)]
            if pont and pont[-1] != ok[-1]: ok.append(pont[-1])
            if (hh(n) - hh(ok[-1])).total_seconds() > 22 * 3600: ok.append(n)
    if tous and tous[-1] not in ok: ok.append(tous[-1])
    a_extraire = [f'obs/{n}' for n in ok if n not in loc]; depuis_historique(a_extraire, tmp)
    O = [loc.get(n) or f'{tmp}/obs/{n}' for n in ok]
    sta = next((f for f in (f"{os.environ.get('POIDS_OBS', 'obs')}/stations.csv", 'obs/stations.csv') if os.path.exists(f)), None)
    if sta is None and 'stations.csv' in liste_historique('obs'): depuis_historique(['obs/stations.csv'], tmp); sta = f'{tmp}/obs/stations.csv'
    return P, O, sta

def mesures(O, voulues):
    """{(station, 'AAAA-MM-JJTHH'): (t °C, rr1 mm, ff km/h)} pour les stations voulues."""
    M = {}
    for f in O:
        try:
            for x in json.load(gzip.open(f, 'rt')):
                s = x.get('geo_id_insee')
                if s in voulues:
                    g = lambda k, a=1., b=0.: np.nan if x.get(k) is None else float(x[k]) * a + b
                    M[s, x['validity_time'][:13]] = (g('t', 1, -273.15), g('rr1'), g('ff', 3.6))
        except Exception as e: log('mesures illisibles', os.path.basename(f), repr(e)[:80])
    return M

# ---------------- paires prévision / mesure
def paires(P, O, sta, racine='.'):
    alt = {}
    for r in csv.reader(open(sta, encoding='latin-1'), delimiter=';'):
        try: alt[r[0]] = (float(r[3]), float(r[4]), float(r[5]))
        except (ValueError, IndexError): pass
    V = json.load(open(f'{racine}/villes.json')); CO = json.load(open(f'{racine}/site/communes.json'))
    ca = np.array([[c[3], c[4]] for c in CO]); cz = np.array([c[6] if len(c) > 6 and c[6] is not None else np.nan for c in CO], float)
    zc = np.array([cz[np.argmin(km(v['la'], v['lo'], ca[:, 0], ca[:, 1]))] for v in V])   # altitude de la commune (si le relief AROME n'est pas archivé)
    ids = np.array(list(alt)); A = np.array([alt[s] for s in ids])
    cand = [[(d, s) for d, s in sorted(zip(km(v['la'], v['lo'], A[:, 0], A[:, 1]), ids)) if d < 15][:6] for v in V]
    st_arch = set()
    for f in P[-40:]:
        try: z = np.load(f); st_arch |= set(z['st_id'].tolist()) if 'st_id' in z.files else set()
        except Exception: pass
    M = mesures(O, {s for c in cand for _, s in c} | st_arch)
    nT = {}
    for (s, _), v in M.items(): nT[s] = nT.get(s, 0) + np.isfinite(v[0])
    MAXT = max((dt.datetime.strptime(k[1], '%Y-%m-%dT%H').replace(tzinfo=dt.timezone.utc) for k in M), default=dt.datetime(2000, 1, 1, tzinfo=dt.timezone.utc))
    choix = []
    for i, c in enumerate(cand):
        ok = [s for d, s in c if nT.get(s, 0) > 24 and abs(alt[s][2] - zc[i]) < 150]; choix.append(ok[0] if ok else None)
    R = {('horaire', 't'): [], ('horaire', 'w'): [], ('jours', 't'): []}   # lignes : [jour, échéance, point, altitude, mesure, modèles...]
    cle = lambda T: T.strftime('%Y-%m-%dT%H')
    for f in P:
        try: z = np.load(f)
        except Exception as e: log('archive illisible', f, repr(e)[:80]); continue
        if 'run' not in z.files or 'aro_t' not in z.files: log('archive sans prévision horaire, laissée de côté', os.path.basename(f)); continue
        r0 = dt.datetime.fromisoformat(str(z['run']).replace('Z', '+00:00')); nh = z['aro_t'].shape[0]
        za = z['za'] if 'za' in z.files else zc
        pts = [(i, choix[i], za[i], alt[choix[i]][2], f'v{i}') for i in range(len(V)) if choix[i]]   # (indice, station, altitude prévision, altitude station, nom)
        sources = [('', pts)]
        if 'st_id' in z.files: sources.append(('st_', [(k, s, float(z['st_za'][k]), float(z['st_z'][k]), s) for k, s in enumerate(z['st_id'].tolist())]))
        for pre, L in sources:
            g = lambda k: z[pre + k] if pre + k in z.files else None
            idx = np.array([x[0] for x in L], int); sid = [x[1] for x in L]; zf = np.array([x[2] for x in L], float); zs = np.array([x[3] for x in L], float)
            pid = np.array([hash(x[4]) % 10 ** 8 for x in L], float); np_ = len(L)
            if not np_: continue
            def obs(TT):   # mesures (heures x points x [t, rr1, ff])
                return np.array([[M.get((s, cle(T)), (np.nan,) * 3) for s in sid] for T in TT], float)
            def ajoute(cle_r, Y, mesure, X, corr):   # Y : heures x points (jour, échéance) ; X : liste de tableaux heures x points
                ok = np.isfinite(mesure) & np.isfinite(np.stack(X, -1)).all(-1) & (np.abs(zf - zs) < 400)[None, :]
                if not ok.any(): return
                cols = [Y[0], Y[1], np.broadcast_to(pid, ok.shape), np.broadcast_to(zs, ok.shape), mesure] + [x + corr for x in X]
                R[cle_r].append(np.stack([np.broadcast_to(c, ok.shape)[ok] for c in cols], -1))
            TT = [r0 + dt.timedelta(hours=h + 1) for h in range(nh)]; Ob = obs(TT)
            Y = (np.array([int(T.strftime('%Y%m%d')) for T in TT], float)[:, None] * np.ones(np_), np.arange(1, nh + 1, dtype=float)[:, None] * np.ones(np_))
            v = [g(f'{m}_t') for m in ('aro', 'arp', 'icon')]
            if all(x is not None for x in v): ajoute(('horaire', 't'), Y, Ob[..., 0], [np.asarray(x, float)[:, idx] for x in v], GR * (zf - zs)[None, :])
            v = [g(f'{m}_w') for m in ('aro', 'arp', 'icon')]
            if all(x is not None for x in v): ajoute(('horaire', 'w'), Y, Ob[..., 2], [np.asarray(x, float)[:, idx] for x in v], 0.)
            # jours (échéances IFS), comptées depuis le run IFS
            if 'j_pas' not in z.files: continue
            rj = dt.datetime.fromisoformat(str(z['j_run']).replace('Z', '+00:00'))
            nomj = (lambda k: f'j_{k}') if pre == '' else (lambda k: f'j_st_{k}')
            v = [z[nomj(f'{m}_t')] if nomj(f'{m}_t') in z.files else None for m in ('ifs', 'arp', 'icon', 'gfs')]
            if any(x is None for x in v): continue
            pas = [int(p) for p in z['j_pas']]; TJ = [rj + dt.timedelta(hours=p) for p in pas]
            garde = [k for k, T in enumerate(TJ) if T <= MAXT]
            if not garde: continue
            TJ = [TJ[k] for k in garde]; Oj = obs(TJ)
            Yj = (np.array([int(T.strftime('%Y%m%d')) for T in TJ], float)[:, None] * np.ones(np_), np.array([pas[k] for k in garde], float)[:, None] * np.ones(np_))
            ajoute(('jours', 't'), Yj, Oj[..., 0], [np.asarray(x, float)[garde][:, idx] for x in v], GR * (zf - zs)[None, :])
    return {k: (np.concatenate(v) if v else np.zeros((0, 8))) for k, v in R.items()}, sum(c is not None for c in choix), len(st_arch)

# ---------------- apprentissage
def grille(K):
    n = int(round(1 / PAS)); G = [c for c in itertools.product(range(n + 1), repeat=K - 1) if sum(c) <= n]
    G = np.array([[*c, n - sum(c)] for c in G], float) / n
    return G[(G >= WMIN - 1e-9).all(1) & (G <= WMAX + 1e-9).all(1)]

def optimum(E, G):
    """E : erreurs de chaque modèle (n x K). Poids de la grille G qui minimisent l'erreur quadratique moyenne de la moyenne pondérée."""
    S = E.T @ E / len(E); return G[np.argmin(np.einsum('gi,ij,gj->g', G, S, G))]

def appris(E, jours, w0, G, wref=None):
    """Poids prudents : wref (poids fixes, ou nationaux pour une zone) avancés vers l'optimum de nj / (nj + N0)."""
    wref = w0 if wref is None else wref; nj = len(set(jours.tolist()))
    if nj < MIN_J: return wref
    return wref + nj / (nj + N0) * (optimum(E, G) - wref)

def controle(E, jours, w0, G, wref=None):
    """Validation croisée par jours : chaque jour est prévu avec des poids appris sans lui. Renvoie (EAM fixes, EAM appris) sur ces jours."""
    a = b = 0.; n = 0
    for d in sorted(set(jours.tolist())):
        t = jours == d; w = appris(E[~t], jours[~t], w0, G, wref)
        a += np.abs(E[t] @ (w0 if wref is None else wref)).sum(); b += np.abs(E[t] @ w).sum(); n += t.sum()
    return a / n, b / n

def apprend(R):
    out = {}; tab = []
    for (partie, param), X in R.items():
        w0d = FIXES[partie, param]; mods = list(w0d); w0 = np.array([w0d[m] for m in mods]); K = len(mods); G = grille(K)
        q = dict(modeles=mods, echeances=ECH[partie], fixes=w0.tolist(), poids={'tous': [None] * len(ECH[partie])}, controle=[None] * len(ECH[partie]))
        if not len(X): out.setdefault(partie, {})[param] = q; continue
        for b, (a1, a2) in enumerate(ECH[partie]):
            w0 = np.array([fixes(partie, param, a2)[m] for m in mods])
            s = (X[:, 1] > a1) & (X[:, 1] <= a2) & np.isfinite(X[:, 5:]).all(1) & np.isfinite(X[:, 4])
            Y = X[s]; E = Y[:, 5:] - Y[:, 4:5]; jr = Y[:, 0].astype(int); nj = len(set(jr.tolist()))
            info = dict(n=int(s.sum()), jours=nj, points=len(set(Y[:, 2].tolist())))
            if not len(Y): q['controle'][b] = info; continue
            info.update(eam_modeles={m: round(float(np.mean(np.abs(E[:, k]))), 3) for k, m in enumerate(mods)}, biais_modeles={m: round(float(np.mean(E[:, k])), 3) for k, m in enumerate(mods)},
                        eam_fixes=round(float(np.mean(np.abs(E @ w0))), 3))
            if nj >= MIN_J:
                w = appris(E, jr, w0, G); cf, ca = controle(E, jr, w0, G)
                info.update(optimum=[round(float(x), 2) for x in optimum(E, G)], propose=[round(float(x), 3) for x in w], cv_fixes=round(float(cf), 3), cv_appris=round(float(ca), 3), retenu=bool(ca < cf))
                if ca < cf: q['poids']['tous'][b] = [round(float(x), 3) for x in w]
                # zones d'altitude, rapprochées des poids nationaux (ou fixes s'ils n'ont pas été retenus)
                wn = np.array(q['poids']['tous'][b]) if q['poids']['tous'][b] is not None else w0; iz = np.digitize(Y[:, 3], ZONES['limites'])
                for z, nom in enumerate(ZONES['noms']):
                    t = iz == z; nz = len(set(jr[t].tolist()))
                    if nz < MIN_J or len(set(Y[t, 2].tolist())) < 5: continue
                    wz = appris(E[t], jr[t], w0, G, wn); cf_, ca_ = controle(E[t], jr[t], w0, G, wn)
                    info.setdefault('zones', {})[nom] = dict(n=int(t.sum()), jours=nz, propose=[round(float(x), 3) for x in wz], cv_national=round(float(cf_), 3), cv_zone=round(float(ca_), 3), retenu=bool(ca_ < cf_))
                    if ca_ < cf_: q['poids'].setdefault(nom, [None] * len(ECH[partie]))[b] = [round(float(x), 3) for x in wz]
            q['controle'][b] = info
            tab.append((partie, param, f'{a1}-{a2} h', info))
        out.setdefault(partie, {})[param] = q
    return out, tab

def main():
    t0 = time.time(); sortie = os.environ.get('POIDS_SORTIE', 'biais/poids.json')
    with tempfile.TemporaryDirectory() as tmp:
        P, O, sta = fichiers(tmp)
        log(f'{len(P)} prévisions archivées, {len(O)} fichiers de mesures lus')
        if not P or not O or not sta: log('pas assez de données : poids fixes'); return
        R, nv, ns = paires(P, O, sta)
    log(f'{nv} villes appariées à une station, {ns} stations archivées ; paires :', {f'{a}/{b}': len(v) for (a, b), v in R.items()})
    out, tab = apprend(R)
    for partie, param, e, i in tab:
        m = ' '.join(f'{k} {v:.2f}' for k, v in i.get('eam_modeles', {}).items())
        log(f'{partie:7s} {param} {e:>9s} : {i["jours"]:3d} j, {i["n"]:6d} cas | EAM {m} | fixes {i.get("eam_fixes", float("nan")):.2f}'
            + (f' | contrôle par jours : fixes {i["cv_fixes"]:.3f} -> appris {i["cv_appris"]:.3f} {"(retenu)" if i["retenu"] else "(non retenu)"}' if 'cv_fixes' in i else f' | moins de {MIN_J} jours : poids fixes'))
    os.makedirs(os.path.dirname(sortie) or '.', exist_ok=True)
    json.dump(dict(fait=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), n0_jours=N0, min_jours=MIN_J, zones=ZONES, **out), open(sortie + '.tmp', 'w'), separators=(',', ':'))
    os.replace(sortie + '.tmp', sortie); log(f'écrit {sortie} en {time.time() - t0:.0f} s')

if __name__ == '__main__': main()
