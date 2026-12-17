"""Vérification des modèles fins (ICON-D2, ICON-CH1, ICON-CH2 et leurs ensembles) contre AROME, ARPEGE, ICON-EU et le mélange d'Embellie,
aux stations Météo-France de l'étude, après 2 à 4 semaines de collecte (collecte_fins.py).

Mêmes conventions que outils/verif.py (branche essai) pour rester comparable à la page Vérification :
 - jour = journée de minuit à minuit, heure de Paris ; prévision émise la veille (J+1) ou l'avant-veille (J+2) ;
 - mini / maxi prévus = plus basse / plus haute des températures horaires arrondies au degré (comme l'affichage), journée couverte
   à 18 heures au moins ; mini / maxi mesurés = extrêmes des 24 valeurs horaires (20 au moins) ;
 - pluie du jour = somme des 24 heures (prévue : toutes les heures ; mesurée : 22 au moins) ; jour de pluie dès 1 mm ;
   tranche de 3 h pluvieuse dès 0,2 mm ;
 - températures ramenées à l'altitude de la station avec 0,0065 °C/m (comme verif.py : AROME, ARPEGE, ICON-EU archivés au relief d'AROME
   « st_za », puis + (st_za - st_z) x 0,0065 ; modèles fins : + (z_mod - alt) x 0,0065).
Sources :
 - AROME, ARPEGE, ICON-EU bruts et mélange « Embellie (archivé) » : prev/AAAAMMJJHH.npz de la branche historique (tableaux st_*, 200 stations),
   collecte affichée à 18 h : run 12 UTC (sinon 09, 15, 06 : même ordre que verif.choisit sans historique git) ;
 - modèles fins : ARCHIVE/<modèle>/<AAAAMMJJHH>.npz ; run retenu (--regle) : « disponible » = dernier run publié avant 17 h 10 UTC la veille
   (délais nominaux : ICON-D2 1 h 15, ICON-CH1 2 h, ICON-CH2 3 h 30, d'après MeteoSwiss et Open-Meteo), « run12 » = run de 12 UTC ;
 - mesures : obs/AAAAMMJJHH.json.gz de la branche historique, gardées dans ARCHIVE/mesures.json (la branche historique est réduite chaque semaine).
Échantillon commun : chaque tableau ne compte que les cas (station, jour) où TOUS les modèles du tableau ont une valeur (sinon un modèle
qui ne couvre que les Alpes serait comparé sur d'autres jours que les autres).

  python verif_fins.py --archive archive --depot /chemin/meteo --ref origin/historique [--debut 2026-12-20] [--fin 2027-01-15] [--regle disponible]
Sorties : ARCHIVE/resultats.json et ARCHIVE/resultats.md (tableaux lisibles)."""
import argparse, datetime as dt, gzip, io, json, math, os, re, subprocess, sys
from zoneinfo import ZoneInfo
import numpy as np

PARIS, UTC = ZoneInfo('Europe/Paris'), dt.timezone.utc
GR = .0065
arr = lambda x: math.floor(x + .5)
log = lambda *a: print(*a, flush=True)
DELAI = {'d2': 1.25, 'd2eps': 1.5, 'ch1': 2., 'ch1eps': 2., 'ch2': 3.5, 'ch2eps': 3.5}
NOMS = {'aro': 'AROME', 'arp': 'ARPEGE', 'icon': 'ICON-EU', 'mix': 'Embellie (archivé)', 'd2': 'ICON-D2', 'ch1': 'ICON-CH1', 'ch2': 'ICON-CH2',
        'd2eps': 'ICON-D2-EPS', 'ch1eps': 'ICON-CH1-EPS', 'ch2eps': 'ICON-CH2-EPS',
        'ifs_j': 'IFS (pas des jours)', 'arp_j': 'ARPEGE (pas des jours)', 'icon_j': 'ICON-EU (pas des jours)', 'mix_j': 'Embellie jours (archivé)',
        'd2_j': 'ICON-D2 (pas des jours)', 'ch1_j': 'ICON-CH1 (pas des jours)', 'ch2_j': 'ICON-CH2 (pas des jours)'}
ALPES = {'04', '05', '06', '38', '73', '74', '26', '01'}

class Depot:
    def __init__(s, c, ref): s.c, s.ref = c, ref
    def git(s, *a):
        r = subprocess.run(['git', '-C', s.c, *a], capture_output=True)
        if r.returncode: raise RuntimeError(r.stderr.decode()[:200])
        return r.stdout
    def ls(s, d): return [x for x in s.git('ls-tree', '--name-only', f'{s.ref}:{d}').decode().split('\n') if x]
    def lit(s, p): return s.git('show', f'{s.ref}:{p}')

# ------------------------------------------------------------------ mesures
def maj_mesures(H, f, garde_jours=150):
    """{station: {AAAA-MM-JJTHH (UTC): [t °C, rr1 mm]}} complété par les fichiers obs/ de la branche historique."""
    M = json.load(open(f)) if os.path.exists(f) else {}
    n = 0
    for x in sorted(y for y in H.ls('obs') if re.fullmatch(r'\d{10}\.json\.gz', y)):
        try: L = json.load(gzip.open(io.BytesIO(H.lit('obs/' + x))))
        except Exception as e: log('mesures illisibles', x, repr(e)[:80]); continue
        for r in L:
            s, k = r.get('geo_id_insee'), (r.get('validity_time') or '')[:13]
            if not s or not k: continue
            t = r.get('t'); o = M.setdefault(s, {}).get(k) or [None, None]
            v = [round(t - 273.15, 1) if t is not None else None, r.get('rr1')]
            M[s][k] = [a if a is not None else b for a, b in zip(v, o)]; n += 1
    lim = (dt.datetime.now(UTC) - dt.timedelta(days=garde_jours)).strftime('%Y-%m-%dT%H')
    M = {s: {k: v for k, v in X.items() if k >= lim} for s, X in M.items()}
    json.dump(M, open(f, 'w'), separators=(',', ':')); log('mesures :', n, 'valeurs lues,', len(M), 'stations')
    return M

def heures_jour(d):
    h0 = dt.datetime(d.year, d.month, d.day, tzinfo=PARIS)
    return [(h0 + dt.timedelta(hours=k)).astimezone(UTC) for k in range(25)]   # instants 0 h ... 24 h (heure de Paris)

def mesure_jour(M, s, d):
    """[mini, maxi, pluie du jour, [pluie des 8 tranches de 3 h]] mesurés (None si incomplet)."""
    X = M.get(s, {}); H = heures_jour(d); g = lambda t: X.get(t.strftime('%Y-%m-%dT%H'))
    T = [g(t)[0] for t in H[:24] if g(t) and g(t)[0] is not None]
    R = [g(t)[1] if g(t) and g(t)[1] is not None else None for t in H[1:25]]   # rr1 = pluie de l'heure qui finit à t
    rr = round(sum(x for x in R if x is not None), 1) if sum(x is not None for x in R) >= 22 else None
    b3 = [round(sum(R[3 * b:3 * b + 3]), 1) if all(x is not None for x in R[3 * b:3 * b + 3]) else None for b in range(8)]
    return [min(T) if len(T) >= 20 else None, max(T) if len(T) >= 20 else None, rr, b3]

def pluie_utc(M, s, t0, n=24):
    """Pluie mesurée des n heures après t0 (UTC), None si une heure manque (fenêtres des ensembles, en UTC)."""
    X = M.get(s, {}); v = [X.get((t0 + dt.timedelta(hours=k)).strftime('%Y-%m-%dT%H')) for k in range(1, n + 1)]
    return round(sum(x[1] for x in v), 1) if all(x and x[1] is not None for x in v) else None

# ------------------------------------------------------------------ prévisions : séries horaires {instant UTC: valeur} par station
class Serie:
    """t : {instant: °C} ; r : {instant de fin d'heure: mm}. pas=True : série des jours du mélange (pas de 3 ou 6 h, température seule) :
    mini / maxi = extrêmes des pas de la journée (mode « j » de verif.py, sans nombre minimal de pas)."""
    def __init__(s, pas=False): s.t, s.r, s.pas = {}, {}, pas
    def jour(s, d):
        H = heures_jour(d)
        if s.pas:
            T = [v for t, v in s.t.items() if H[0] < t < H[24] and np.isfinite(v)]   # pas de la journée (après minuit, comme it[1:] de verif.py)
            return [min(arr(x) for x in T), max(arr(x) for x in T), None, [None] * 8] if T else None
        T = [s.t.get(t) for t in H[:24]]; T = [x for x in T if x is not None and np.isfinite(x)]
        R = [s.r.get(t) for t in H[1:25]]; ok = all(x is not None and np.isfinite(x) for x in R)
        if len(T) < 18: return None
        b3 = [round(sum(max(0., R[3 * b + i]) for i in range(3)), 1) if all(R[3 * b + i] is not None and np.isfinite(R[3 * b + i]) for i in range(3)) else None for b in range(8)]
        return [min(arr(x) for x in T), max(arr(x) for x in T), round(sum(max(0., x) for x in R), 1) if ok else None, b3]

def series_prev(H, E, ids_voulus):
    """AROME, ARPEGE, ICON-EU, mélange : {modèle: {station: Serie}} d'après la collecte affichée à 18 h le jour E."""
    F = set(H.ls('prev'))
    for hh in ('12', '09', '15', '06'):
        f = f'{E:%Y%m%d}{hh}.npz'
        if f in F: break
    else: return None, None
    A = np.load(io.BytesIO(H.lit('prev/' + f)))
    if 'st_id' not in A.files: return None, f
    run = dt.datetime.fromisoformat(str(A['run']).replace('Z', '+00:00')); ids = [str(x) for x in A['st_id']]
    dz = (np.asarray(A['st_za'], 'f8') - np.asarray(A['st_z'], 'f8')) * GR
    out = {}
    for k in ('aro', 'arp', 'icon', 'mix'):
        if f'st_{k}_t' not in A.files: continue
        T = np.asarray(A[f'st_{k}_t'], 'f8'); R = np.asarray(A[f'st_{k}_r'], 'f8') if f'st_{k}_r' in A.files else None
        for j, sid in enumerate(ids):
            if sid not in ids_voulus: continue
            S = Serie()
            for i in range(T.shape[0]):
                t = run + dt.timedelta(hours=i + 1)   # indice i = run + (i + 1) h (verif.py)
                S.t[t] = T[i, j] + (dz[j] if np.isfinite(dz[j]) else 0.)
                if R is not None: S.r[t] = R[i, j]    # pluie de l'heure qui finit à run + (i + 1) h
            out.setdefault(k, {})[sid] = S
    # jours du mélange (pas de 3 ou 6 h, J+2 et au-delà) : IFS, ARPEGE, ICON-EU, mélange (version finale « mixf » si archivée)
    if 'j_run' in A.files and 'j_pas' in A.files:
        jrun = dt.datetime.fromisoformat(str(A['j_run']).replace('Z', '+00:00')); pas = [int(x) for x in A['j_pas']]
        for k, cle in (('ifs_j', 'j_st_ifs_t'), ('arp_j', 'j_st_arp_t'), ('icon_j', 'j_st_icon_t'), ('mix_j', 'j_st_mixf_t' if 'j_st_mixf_t' in A.files else 'j_st_mix_t')):
            if cle not in A.files: continue
            T = np.asarray(A[cle], 'f8')
            for j, sid in enumerate(ids):
                if sid not in ids_voulus: continue
                S = Serie(pas=True)
                for i, p_ in enumerate(pas): S.t[jrun + dt.timedelta(hours=p_)] = T[i, j] + (dz[j] if np.isfinite(dz[j]) else 0.)
                out.setdefault(k, {})[sid] = S
        out['_pas'] = [jrun + dt.timedelta(hours=p_) for p_ in pas]
    return out, f

def choisit_run(arch, nom, E, regle):
    d = os.path.join(arch, nom)
    if not os.path.isdir(d): return None
    runs = sorted(dt.datetime.strptime(x[:10], '%Y%m%d%H').replace(tzinfo=UTC) for x in os.listdir(d) if re.fullmatch(r'\d{10}\.npz', x))
    lim = dt.datetime(E.year, E.month, E.day, 17, 10, tzinfo=UTC)
    if regle == 'run12':
        c = [r for r in runs if r == dt.datetime(E.year, E.month, E.day, 12, tzinfo=UTC)]
    else:
        c = [r for r in runs if r + dt.timedelta(hours=DELAI[nom]) <= lim and r >= lim - dt.timedelta(hours=24)]
    return os.path.join(d, f'{c[-1]:%Y%m%d%H}.npz') if c else None

def series_fin(f):
    A = np.load(f); run = dt.datetime.fromisoformat(str(A['run']).replace('Z', '+00:00')); ids = [str(x) for x in A['ids']]
    hs = [int(x) for x in A['h']]; dz = (np.asarray(A['z_mod'], 'f8') - np.asarray(A['alt'], 'f8')) * GR
    T = np.asarray(A['t'], 'f8') if 't' in A.files else None; P = np.asarray(A['tp'], 'f8') if 'tp' in A.files else None
    cumul = 'tp_deb' not in A.files or np.nanmax(np.nan_to_num(np.asarray(A['tp_deb'], 'f8')[1:], nan=0)) < 1   # cumul depuis le run (sinon : pluie de chaque heure)
    out = {}
    for j, sid in enumerate(ids):
        S = Serie()
        for i, h in enumerate(hs):
            t = run + dt.timedelta(hours=h)
            if T is not None and np.isfinite(T[i, j]): S.t[t] = T[i, j] + (dz[j] if np.isfinite(dz[j]) else 0.)
            if P is not None and h >= 1 and i >= 1 and hs[i - 1] == h - 1:
                v = P[i, j] - P[i - 1, j] if cumul else P[i, j]
                if np.isfinite(v): S.r[t] = max(0., v)
        out[sid] = S
    return out, run

def probas_ens(f, E):
    """Chances de pluie (part des membres) sur la journée UTC du lendemain de E (00-24 UTC) : {station: (p >= 1 mm, [p tranche 3 h >= 0,2 mm] x 8)}."""
    A = np.load(f); run = dt.datetime.fromisoformat(str(A['run']).replace('Z', '+00:00')); ids = [str(x) for x in A['ids']]
    hs = [int(x) for x in A['h']]; TP = np.asarray(A['tp_m'], 'f8'); D = dt.datetime(E.year, E.month, E.day, tzinfo=UTC) + dt.timedelta(days=1)
    h0 = int((D - run).total_seconds() // 3600)
    if h0 not in hs or h0 + 24 not in hs: return {}
    i0, i24 = hs.index(h0), hs.index(h0 + 24); out = {}
    for j, sid in enumerate(ids):
        tot = TP[:, i24, j] - TP[:, i0, j]; ok = np.isfinite(tot)
        if ok.sum() < max(5, .8 * TP.shape[0]): continue
        b = []
        for k in range(8):
            a, c = hs.index(h0 + 3 * k) if h0 + 3 * k in hs else None, hs.index(h0 + 3 * k + 3) if h0 + 3 * k + 3 in hs else None
            if a is None or c is None: b.append(None); continue
            x = TP[:, c, j] - TP[:, a, j]; m = np.isfinite(x); b.append(float((x[m] >= .2).mean()) if m.sum() >= .8 * TP.shape[0] else None)
        out[sid] = (float((tot[ok] >= 1).mean()), b)
    return out

# ------------------------------------------------------------------ scores
def ets(h, f, m, n):
    T = h + f + m + n; r = (h + f) * (h + m) / T if T else 0
    return round((h - r) / (h + f + m - r), 3) if (h + f + m - r) > 0 else None
def scores(cas, modeles):
    """cas : [(station, jour, mesure, {modèle: prévision})] -> scores par modèle sur l'échantillon commun de chaque grandeur."""
    out = {m: {} for m in modeles}
    def commun(k):
        return [(s, d, ob, P) for s, d, ob, P in cas if k(ob) is not None and all(P.get(m) is not None and k(P[m]) is not None for m in modeles)]
    for nom, idx in (('maxi', 1), ('mini', 0)):
        C = commun(lambda x: x[idx])
        for m in modeles:
            e = [P[m][idx] - ob[idx] for _, _, ob, P in C]
            out[m][nom] = dict(n=len(e), eam=round(float(np.mean(np.abs(e))), 2) if e else None, biais=round(float(np.mean(e)), 2) if e else None,
                               a2=round(100 * float(np.mean(np.abs(e) <= 2)), 1) if e else None)
    C = commun(lambda x: x[2])
    for m in modeles:
        e = [P[m][2] - ob[2] for _, _, ob, P in C]; ok = [(P[m][2] >= 1) == (ob[2] >= 1) for _, _, ob, P in C]
        t = [0, 0, 0, 0]
        for _, _, ob, P in C:
            a, b = P[m][2] >= 1, ob[2] >= 1; t[0] += a and b; t[1] += a and not b; t[2] += b and not a; t[3] += not a and not b
        out[m]['pluie_jour'] = dict(n=len(e), eam_mm=round(float(np.mean(np.abs(e))), 2) if e else None, biais_mm=round(float(np.mean(e)), 2) if e else None,
                                    reussite_oui_non=round(100 * float(np.mean(ok)), 1) if ok else None, ets_1mm=ets(*t), reussis=t[0], fausses_alertes=t[1], rates=t[2])
    # tranches de 3 h : cas (station, jour, tranche) où la mesure et tous les modèles existent
    T3 = [(ob[3][b], {m: P[m][3][b] for m in modeles}) for _, _, ob, P in cas if ob[3] and all(P.get(m) and P[m][3] for m in modeles)
          for b in range(8) if ob[3][b] is not None and all(P[m][3][b] is not None for m in modeles)]
    for m in modeles:
        t = [0, 0, 0, 0]; ea = []
        for o, P in T3:
            a, b = P[m] >= .2, o >= .2; t[0] += a and b; t[1] += a and not b; t[2] += b and not a; t[3] += not a and not b; ea.append(abs(P[m] - o))
        out[m]['pluie_3h'] = dict(n=len(T3), eam_mm=round(float(np.mean(ea)), 3) if ea else None, reussite_oui_non=round(100 * (t[0] + t[3]) / len(T3), 1) if T3 else None,
                                  ets_02mm=ets(*t), reussis=t[0], fausses_alertes=t[1], rates=t[2])
    return out

def melange(P, poids):
    """Mélange simplifié (moyenne pondérée des températures arrondies et des pluies), pour estimer l'effet d'un modèle de plus. Indicatif."""
    if any(P.get(m) is None for m in poids): return None
    w = sum(poids.values()); f = lambda i: sum(poids[m] * P[m][i] for m in poids) / w if all(P[m][i] is not None for m in poids) else None
    b3 = [sum(poids[m] * P[m][3][b] for m in poids) / w if all(P[m][3][b] is not None for m in poids) else None for b in range(8)]
    return [f(0), f(1), round(f(2), 1) if f(2) is not None else None, b3]

def duels(cas, ref, mods, B=2000, graine=0):
    """Écart d'erreur absolue moyenne (modèle - référence, °C ou mm ; négatif = le modèle fait mieux) sur les mêmes cas, avec un intervalle
    à 90 % obtenu en tirant au hasard des JOURS entiers (les stations d'un même jour se trompent ensemble : tirer des cas isolés donnerait
    un intervalle trop étroit)."""
    rng = np.random.default_rng(graine); out = {}
    for m in mods:
        for nom, i in (('maxi', 1), ('mini', 0), ('pluie_jour', 2)):
            J = {}
            for s, d, ob, P in cas:
                if ob[i] is None or not P.get(m) or not P.get(ref) or P[m][i] is None or P[ref][i] is None: continue
                J.setdefault(d, []).append(abs(P[m][i] - ob[i]) - abs(P[ref][i] - ob[i]))
            if len(J) < 3: continue
            jours = list(J); tot = sum(len(v) for v in J.values()); moy = sum(sum(v) for v in J.values()) / tot
            bs = []
            for _ in range(B):
                t = [J[jours[k]] for k in rng.integers(0, len(jours), len(jours))]; n_ = sum(len(v) for v in t)
                bs.append(sum(sum(v) for v in t) / n_)
            out.setdefault(m, {})[nom] = dict(n=tot, jours=len(J), ecart=round(moy, 3), ic90=[round(float(np.quantile(bs, .05)), 3), round(float(np.quantile(bs, .95)), 3)])
    return out

def ecrit(R, dossier, entete):
    """resultats.json et resultats.md (tableaux lisibles) dans « dossier »."""
    json.dump(R, open(os.path.join(dossier, 'resultats.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1, default=lambda o: o.item() if hasattr(o, 'item') else str(o))
    md = [f"# Vérification des modèles fins — {R['fait']}", entete, '']
    for t, X in R['tableaux'].items():
        md.append(f'## {t}')
        if t.startswith('Duels'):
            md.append('| modèle | grandeur | n | jours | écart d’EAM (modèle - référence) | intervalle à 90 % |'); md.append('|---|---|---|---|---|---|')
            for m, G in X.items():
                for g, v in G.items(): md.append(f"| {m} | {g} | {v['n']} | {v['jours']} | {v['ecart']} | {v['ic90']} |")
            md.append(''); continue
        if 'Brier' in ' '.join(X.keys()):
            md += [f'- {k} : {v}' for k, v in X.items() if k != 'fiabilite'] + [f"- fiabilité : {json.dumps(X['fiabilite'], ensure_ascii=False)}", '']; continue
        md.append('| modèle | n maxi | EAM maxi | biais maxi | n mini | EAM mini | biais mini | n pluie | EAM pluie (mm) | réussite oui/non | ETS 1 mm | n 3 h | réussite 3 h | ETS 3 h |')
        md.append('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
        for m, v in X.items():
            md.append(f"| {m} | {v['maxi']['n']} | {v['maxi']['eam']} | {v['maxi']['biais']} | {v['mini']['n']} | {v['mini']['eam']} | {v['mini']['biais']} | {v['pluie_jour']['n']} | "
                      f"{v['pluie_jour']['eam_mm']} | {v['pluie_jour']['reussite_oui_non']} | {v['pluie_jour']['ets_1mm']} | {v['pluie_3h']['n']} | {v['pluie_3h']['reussite_oui_non']} | {v['pluie_3h']['ets_02mm']} |")
        md.append('')
    open(os.path.join(dossier, 'resultats.md'), 'w', encoding='utf-8').write('\n'.join(md))

def main():
    p = argparse.ArgumentParser(); p.add_argument('--archive', required=True); p.add_argument('--depot', required=True); p.add_argument('--ref', default='origin/historique')
    p.add_argument('--stations', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stations_etude.json'))
    p.add_argument('--debut'); p.add_argument('--fin'); p.add_argument('--regle', choices=('disponible', 'run12'), default='disponible')
    p.add_argument('--sans-maj-mesures', action='store_true'); a = p.parse_args()
    H = Depot(a.depot, a.ref); ST = {s['id']: s for s in json.load(open(a.stations, encoding='utf-8'))}
    fm = os.path.join(a.archive, 'mesures.json')
    M = json.load(open(fm)) if a.sans_maj_mesures and os.path.exists(fm) else maj_mesures(H, fm)
    auj = dt.datetime.now(PARIS).date()
    fins = [n for n in ('d2', 'ch1', 'ch2') if os.path.isdir(os.path.join(a.archive, n))]
    ens = [n for n in ('d2eps', 'ch1eps', 'ch2eps') if os.path.isdir(os.path.join(a.archive, n))]
    dates = sorted({dt.datetime.strptime(x[:8], '%Y%m%d').date() for n in fins + ens for x in os.listdir(os.path.join(a.archive, n)) if re.fullmatch(r'\d{10}\.npz', x)})
    d0 = dt.date.fromisoformat(a.debut) if a.debut else (dates[0] if dates else auj); d1 = dt.date.fromisoformat(a.fin) if a.fin else auj - dt.timedelta(days=2)
    CAS = {1: [], 2: []}; PROB = []; journal = []
    E = d0
    while E <= d1:
        try: prev, fprev = series_prev(H, E, set(ST))
        except Exception as e: prev, fprev = None, None; log(E, 'archive AROME illisible', repr(e)[:100])
        FS = {}
        for n in fins:
            f = choisit_run(a.archive, n, E, a.regle)
            if f: FS[n], _ = series_fin(f); journal.append((str(E), n, os.path.basename(f)))
        for ech in (1, 2):
            D = E + dt.timedelta(days=ech)
            if D >= auj: continue
            for s in ST:
                ob = mesure_jour(M, s, D)
                if all(x is None for x in ob[:3]): continue
                P = {}
                for k, X in (prev or {}).items():
                    if k != '_pas' and s in X: P[k] = X[s].jour(D)
                for n, X in FS.items():
                    if s in X:
                        P[n] = X[s].jour(D)
                        if prev and prev.get('_pas'):   # même modèle lu aux seuls pas du mélange des jours (comparaison équitable avec IFS, ARPEGE, ICON-EU)
                            J = Serie(pas=True); J.t = {t: X[s].t[t] for t in prev['_pas'] if t in X[s].t}; P[n + '_j'] = J.jour(D)
                CAS[ech].append((s, str(D), ob, P))
        for n in ens:
            f = choisit_run(a.archive, n, E, a.regle)
            if not f: continue
            D = E + dt.timedelta(days=1); t0 = dt.datetime(D.year, D.month, D.day, tzinfo=UTC)
            for s, (pj, pb) in probas_ens(f, E).items():
                o = pluie_utc(M, s, t0)
                if o is None: continue
                ob3 = [pluie_utc(M, s, t0 + dt.timedelta(hours=3 * k), 3) for k in range(8)]
                det = {}
                for k, X in list((prev or {}).items()) + list(FS.items()):
                    if k.endswith('_j') or k == '_pas': continue
                    if s in X:
                        R = [X[s].r.get(t0 + dt.timedelta(hours=h)) for h in range(1, 25)]
                        if all(r is not None and np.isfinite(r) for r in R): det[k] = float(sum(R) >= 1)
                PROB.append(dict(modele=n, station=s, jour=str(D), p=pj, o=float(o >= 1), pb=pb, ob3=ob3, det=det))
        E += dt.timedelta(days=1)
    log('cas J+1 :', len(CAS[1]), '; J+2 :', len(CAS[2]), '; probabilités :', len(PROB))
    R = dict(fait=dt.datetime.now(UTC).strftime('%Y-%m-%dT%H:%MZ'), periode=[str(d0), str(d1)], regle=a.regle, runs=journal[-60:], tableaux={})
    alt = lambda s: ST[s]['alt']; dep = lambda s: s[:2]
    groupes = {'toutes': lambda s: True, 'Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74)': lambda s: dep(s) in ALPES, 'montagne (>= 800 m)': lambda s: alt(s) >= 800,
               'plaine (< 400 m)': lambda s: alt(s) < 400, 'Saint-Pierre-de-Chartreuse (38442008)': lambda s: s == '38442008'}
    combis = {1: [('aro', 'arp', 'icon', 'mix') + tuple(fins)] + [('aro', 'arp', 'icon', 'mix', n) for n in fins],
              2: [('ifs_j', 'arp_j', 'icon_j', 'mix_j') + tuple(f'{n}_j' for n in fins if n != 'ch1') + tuple(n for n in fins if n != 'ch1')]}
    for ech in (1, 2):
        for g, fg in groupes.items():
            for cb in combis[ech]:
                cas = [c for c in CAS[ech] if fg(c[0])]
                if not cas: continue
                sc = scores(cas, list(cb))
                if all(sc[m]['maxi']['n'] == 0 and sc[m]['pluie_jour']['n'] == 0 for m in cb): continue
                R['tableaux'][f'J+{ech} | {g} | {" + ".join(NOMS[m] for m in cb)}'] = {NOMS[m]: sc[m] for m in cb}
        if ech == 1:
            for g in ('toutes', 'Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74)', 'montagne (>= 800 m)'):
                cas = [c for c in CAS[1] if groupes[g](c[0])]
                for ref in ('aro', 'mix'):
                    D_ = duels(cas, ref, list(fins))
                    if D_: R['tableaux'][f'Duels J+1 | {g} | référence {NOMS[ref]}'] = {NOMS[m]: v for m, v in D_.items()}
        # effet d'un modèle fin ajouté au mélange simplifié (poids horaires de modeles.py : AROME 0,65, ARPEGE 0,10, ICON-EU 0,25 ; pluie 0,6 / 0,2 / 0,2)
        for n in (fins if ech == 1 else []):
            for part in (.2, .35):
                cas = []
                for s, d, ob, P in CAS[ech]:
                    base = melange(P, {'aro': .65, 'arp': .1, 'icon': .25}); plus = melange(P, {'aro': .65 * (1 - part), 'arp': .1 * (1 - part), 'icon': .25 * (1 - part), n: part})
                    if base and plus: cas.append((s, d, ob, {'sans': base, 'avec': plus}))
                if cas:
                    sc = scores(cas, ['sans', 'avec'])
                    R['tableaux'][f'J+{ech} | mélange simplifié sans / avec {NOMS[n]} à {int(part * 100)} %'] = {'sans': sc['sans'], f'avec {NOMS[n]}': sc['avec']}
    # chances de pluie des ensembles : score de Brier (plus bas = mieux), comparé aux modèles déterministes (probabilité 0 ou 1) sur les mêmes cas
    for n in ens:
        L = [x for x in PROB if x['modele'] == n]
        if not L: continue
        cles = sorted({k for x in L for k in x['det']}); com = [x for x in L if all(k in x['det'] for k in cles)]
        bs = lambda v: round(float(np.mean([(p - o) ** 2 for p, o in v])), 4) if v else None
        o = {'n': len(com), f'Brier {NOMS[n]}': bs([(x['p'], x['o']) for x in com])}
        for k in cles: o[f'Brier {NOMS[k]} (oui/non)'] = bs([(x['det'][k], x['o']) for x in com])
        o['fiabilite'] = {}
        for lo_, hi_ in ((0, .1), (.1, .3), (.3, .5), (.5, .7), (.7, .9), (.9, 1.01)):
            v = [x['o'] for x in com if lo_ <= x['p'] < hi_]
            o['fiabilite'][f'{int(lo_ * 100)}-{min(100, int(hi_ * 100))} %'] = dict(n=len(v), frequence_observee=round(100 * float(np.mean(v)), 1) if v else None)
        R['tableaux'][f'J+1 | chances de pluie (jour UTC >= 1 mm) | {NOMS[n]}'] = o
    ecrit(R, a.archive, f"Période {d0} -> {d1}, règle de choix des runs : {a.regle}.")
    log('écrit :', os.path.join(a.archive, 'resultats.md'))

if __name__ == '__main__': main()
