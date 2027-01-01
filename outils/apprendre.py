"""Apprend les erreurs habituelles des modèles (biais de température) station par station, petit à petit.

- Anciennes prévisions : Open-Meteo « Previous Runs » (prévisions faites 1 à 5 jours avant, ramenées à l'altitude de la station).
- Mesures : fichiers horaires de Météo-France sur data.gouv (Licence Ouverte) ; stations des pays voisins (MétéoSuisse, IRM, MeteoLux) : relevés horaires
  des 32 dernières heures préparés à chaque passage par outils/voisins_prep.py (obs/voisins_horaires.json.gz), gardés jour après jour dans le cache :
  leurs biais apparaissent d'eux-mêmes après quelques jours (8 cas par délai et tranche de 3 h au moins, soit ~3 jours de relevés,
  les jours étant pris jusqu'à la veille), avec un poids qui grandit avec le nombre de cas (rétréci vers 0 au début).
- Cache : appr/<station>.npz (gardé dans la branche historique ; la prévision y est déjà mélangée, une série par délai) ; à chaque passage on ne demande que les jours manquants,
  par petits paquets, avec un temps maximal : ce qui n'est pas fini reprend au passage suivant.
- Résultat : biais/biais.json = pour chaque station, l'écart moyen mesure - prévision du mélange Embellie,
  par délai de prévision (1 à 5 jours) et par tranche de 3 h (heure UTC), rétréci vers 0 quand il y a peu de cas.
  Si rien d'utilisable n'est appris, l'ancien biais.json est gardé tel quel.
"""
import csv, datetime as dt, gzip, io, json, os, re, sys, time
import numpy as np
import requests

JOURS = int(os.environ.get('JOURS_APPRENTISSAGE', 60)); MAXST = int(os.environ.get('STATIONS_APPRENTISSAGE', 300))
BUDGET = float(os.environ.get('APPR_MAX_MIN', 16)) * 60          # temps maximal d'un passage (s)
PAQ_ST, PAQ_J = int(os.environ.get('APPR_PAQUET_STATIONS', 5)), int(os.environ.get('APPR_PAQUET_JOURS', 7))
CACHE = os.environ.get('APPR_CACHE', 'appr')
MOD = {'aro': 'meteofrance_arome_france_hd', 'arp': 'meteofrance_arpege_europe', 'icon': 'icon_eu', 'ifs': 'ecmwf_ifs025', 'gfs': 'gfs_global'}
SER = [(k, d) for k in MOD for d in range(1, 6)]                # 25 séries : modèle × délai
# poids du mélange Embellie selon le délai : jour 1 horaire AROME/ARPEGE/ICON, ensuite IFS/ARPEGE/ICON/GFS. Délai 2 (24 à 47 h) : Open-Meteo n'a pas
# AROME à cette échéance (previous_day2) ; avec AROME à 50 %, les autres ne faisaient que 50 % (< 60 % demandés) et le délai 2 n'était JAMAIS appris
# (biais 0 entre deux délais corrigés). Depuis le 17/12 : sans AROME, poids des jours de modeles.py (POIDS_FIXES['j_t'], ICON-EU en tête comme l'après-midi
# des heures 24 à 47), et les jours déjà en cache sans délai 2 sont redemandés une fois (voir RATTR_D2).
POIDS = {1: dict(aro=.5, arp=.25, icon=.25), 2: dict(ifs=.3, arp=.15, icon=.4, gfs=.15), 3: dict(ifs=.35, arp=.2, icon=.2, gfs=.25), 4: dict(ifs=.35, arp=.2, icon=.2, gfs=.25), 5: dict(ifs=.35, arp=.2, icon=.2, gfs=.25)}
# rattrapage du délai 2 : jours les plus récents (au plus RATTR_D2) déjà en cache sans délai 2, redemandés une seule fois par station (appr/_rattrapage_d2.json),
# au plus RATTR_MAX requêtes par passage, après les jours manquants (coût Open-Meteo : 14 jours = 2 requêtes par paquet de 5 stations, ~200 en tout)
RATTR_D2 = int(os.environ.get('APPR_RATTRAPAGE_D2', 14)); RATTR_MAX = int(os.environ.get('APPR_RATTRAPAGE_MAX', 40))
VIDE = -32768
LECT = float(os.environ.get('APPR_DELAI_LECTURE', 100))   # délai de lecture d'une réponse (s)
T0 = time.time()
reste = lambda: BUDGET - (time.time() - T0)
log = lambda *a: print(*a, flush=True)

# ---------- cache par station : jours de prévisions (pj, pv) et de mesures (mj, mv), en dixièmes de degré ----------
MAXSTV = int(os.environ.get('STATIONS_APPRENTISSAGE_VOISINS', 250))
fic = lambda sid: os.path.join(CACHE, f"{str(sid).replace(':', '_')}.npz")   # « ch:GVE » -> appr/ch_GVE.npz (pas de « : » dans un nom de fichier : artefacts GitHub)
def lit(sid):
    f = fic(sid)
    if os.path.exists(f):
        try:
            z = np.load(f); return {k: z[k] for k in ('pj', 'pv', 'mj', 'mv')}
        except Exception as e: log('cache illisible', sid, repr(e)[:80])
    return {'pj': np.zeros(0, np.int32), 'pv': np.zeros((0, 5, 24), np.int16), 'mj': np.zeros(0, np.int32), 'mv': np.zeros((0, 24), np.int16)}

def ecrit(sid, c, garder):
    for j, v in (('pj', 'pv'), ('mj', 'mv')):
        k = c[j] >= garder; c[j], c[v] = c[j][k], c[v][k]
    os.makedirs(CACHE, exist_ok=True); np.savez_compressed(fic(sid), **c)

def ajoute(c, j, v, jour, val):
    """Ajoute ou remplace un jour ; val : tableau int16 déjà au bon format."""
    i = np.where(c[j] == jour)[0]
    if len(i): c[v][i[0]] = np.where(val != VIDE, val, c[v][i[0]])
    else: c[j] = np.append(c[j], np.int32(jour)); c[v] = np.concatenate([c[v], val[None]])

# ---------- stations ----------
def stations():
    f = os.path.join(CACHE, '_stations.json')
    try:
        alt, pack = {}, {}
        for r in csv.reader(open('obs/stations.csv', encoding='latin-1'), delimiter=';'):
            try: alt[r[0]] = (float(r[3]), float(r[4]), float(r[5])); pack[r[0]] = r[7]
            except (ValueError, IndexError): pass
        vues = {x['geo_id_insee'] for x in json.load(gzip.open('obs/dernieres.json.gz', 'rt')) if x.get('t') is not None}
        S = [(k, *alt[k]) for k in vues if k in alt and 41 < alt[k][0] < 51.5 and -5.5 < alt[k][1] < 10]
        if len(S) < 50: raise ValueError(f'trop peu de stations lues ({len(S)})')
    except Exception as e:
        if os.path.exists(f): log('liste des stations reprise du cache :', repr(e)[:100]); return [tuple(s) for s in json.load(open(f))]
        raise
    Z = [d for d in os.environ.get('OBS_DEPS', '').split(',') if d]
    if Z: S = [s for s in S if s[0][:2] in Z]
    S.sort(key=lambda s: (pack.get(s[0]) != 'RADOME', s[0])); choix, cases = [], set()   # une station par case de ~35 km, réseau principal d'abord
    for s in S:
        c = (round(s[1] / .32), round(s[2] / .45))
        if c not in cases: cases.add(c); choix.append(s)
    choix = choix[:MAXST]; os.makedirs(CACHE, exist_ok=True); json.dump(choix, open(f, 'w'))
    log('stations retenues :', len(choix), 'sur', len(S)); return choix

def stations_voisines():
    """Stations des pays voisins (liste stable obs/voisins_stations.json) : toutes, au plus MAXSTV (environ 180 aujourd'hui : leurs mesures sont déjà là,
    seules les anciennes prévisions sont demandées à Open-Meteo, une requête par paquet de 5 stations et par jour nouveau) ; la sélection française ne change pas."""
    f = os.path.join(CACHE, '_stations_voisins.json')
    try:
        L = (json.load(open('obs/voisins_stations.json', encoding='utf-8')) or {}).get('st') or {}
        S = sorted((k, float(x[0]), float(x[1]), float(x[2])) for k, x in L.items() if ':' in k and not k.startswith('ic:') and len(x) >= 3 and None not in x[:3] and 41 < x[0] < 52 and -5.5 < x[1] < 11)
        if not S: raise ValueError('liste vide')
    except Exception as e:
        if os.path.exists(f): log('stations voisines : liste reprise du cache :', repr(e)[:100]); return [tuple(s) for s in json.load(open(f))]
        return []
    choix = S[:MAXSTV]; os.makedirs(CACHE, exist_ok=True); json.dump(choix, open(f, 'w'))
    log('stations des pays voisins retenues :', len(choix), 'sur', len(S)); return choix

def mesures_voisines(st, C, f='obs/voisins_horaires.json.gz'):
    """Relevés horaires des stations des pays voisins (32 dernières heures, préparés par outils/voisins_prep.py) -> cache mj/mv (dixièmes de degré)."""
    if not st: return
    if not os.path.exists(f): log('mesures des pays voisins : pas de relevés frais ce passage'); return
    H = (json.load(gzip.open(f, 'rt', encoding='utf-8')) or {}).get('h') or {}; nh = 0
    for s in st:
        J = {}
        for h, x in (H.get(s[0]) or {}).items():
            if not x or x[0] is None: continue
            J.setdefault(int(h[:10].replace('-', '')), np.full(24, VIDE, np.int16))[int(h[11:13])] = round(float(x[0]) * 10)
        for jour, v in J.items(): ajoute(C[s[0]], 'mj', 'mv', jour, v); nh += int((v != VIDE).sum())
    log(f'mesures des pays voisins : {nh} heures lues (cache complété)')

def get(u, essais=3, **kw):
    """GET avec délai long, reprises et attente croissante ; None si échec."""
    for k in range(essais):
        if reste() < 30: return None
        try:
            r = requests.get(u, timeout=(20, min(LECT, max(30, reste() - 10))), **kw)
            if r.status_code == 429: log('  trop de demandes, pause 70 s'); time.sleep(min(70, max(0, reste() - 20))); continue
            if r.status_code >= 500: raise IOError(f'HTTP {r.status_code}')
            return r
        except Exception as e:
            p = 15 * 2 ** k; log(f'  échec ({repr(e)[:90]}), nouvel essai dans {p} s'); time.sleep(min(p, max(0, reste() - 20)))
    return None

# ---------- mesures (data.gouv), une fois par jour et par département au plus ----------
def mesures(st, C, jours, budget):
    etat_f = os.path.join(CACHE, '_mesures.json'); etat = json.load(open(etat_f)) if os.path.exists(etat_f) else {}
    now = time.time(); fin_m = now + budget
    besoin = {}
    for s in st:
        if set(jours) - set(C[s[0]]['mj'].tolist()): besoin.setdefault(s[0][:2], []).append(s[0])
    deps = [d for d in sorted(besoin) if now - etat.get(d, 0) > 20 * 3600]
    if not deps: log('mesures : rien à télécharger'); return
    q = get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/')
    if q is None or not q.ok: log('mesures : liste data.gouv indisponible'); return
    R = q.json()['resources']; d0, d1 = str(jours[0]), str(jours[-1]); nf = nh = 0
    for dep in deps:
        if time.time() > fin_m or reste() < 60: log('mesures : temps écoulé, la suite au prochain passage'); break
        rs = sorted([x for x in R if x['title'].startswith(f'HOR_departement_{dep}_periode_')], key=lambda x: x['title'])
        an = [int(re.search(r'periode_(\d{4})', x['title']).group(1)) if re.search(r'periode_(\d{4})', x['title']) else 0 for x in rs]
        if not rs: continue
        rs = [rs[-1]] + ([rs[-2]] if len(rs) > 1 and int(d0[:4]) < an[-1] else [])   # la période la plus récente, et la précédente seulement si nos jours débordent dessus
        ids = set(besoin[dep]); ok = True
        for x in rs:
            r = get(x['url'])
            if r is None or not r.ok: ok = False; continue
            b = r.content; nf += 1
            f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)) if b[:2] == b'\x1f\x8b' else io.BytesIO(b), encoding='latin-1'); rd = csv.reader(f, delimiter=';'); h = next(rd); iN, iD, iT = h.index('NUM_POSTE'), h.index('AAAAMMJJHH'), h.index('T')
            M = {}
            for row in rd:
                if row[iN] in ids and d0 <= row[iD][:8] <= d1 and row[iT]:
                    try: M.setdefault(row[iN], {}).setdefault(int(row[iD][:8]), np.full(24, VIDE, np.int16))[int(row[iD][8:10])] = round(float(row[iT].replace(',', '.')) * 10)
                    except ValueError: pass
            for sid, J in M.items():
                for jour, v in J.items(): ajoute(C[sid], 'mj', 'mv', jour, v); nh += int((v != VIDE).sum())
        if ok: etat[dep] = now
    json.dump(etat, open(etat_f, 'w')); log(f'mesures : {nf} fichiers, {nh} heures ajoutées')

# ---------- anciennes prévisions (Open-Meteo Previous Runs), par petits paquets ----------
def sans_d2(c, J):
    """Jours du cache (parmi J) dont la prévision du délai 2 est entièrement vide."""
    return {int(j) for i, j in enumerate(c['pj']) if int(j) in J and (c['pv'][i, 1] == VIDE).all()}

def previsions(st, C, jours):
    u = 'https://previous-runs-api.open-meteo.com/v1/forecast'; V = [f'temperature_2m_previous_day{d}' for d in range(1, 6)]
    tous = set(jours); a_faire = []; rattr = []
    fr = os.path.join(CACHE, '_rattrapage_d2.json')
    try: deja = {k: set(v) for k, v in (json.load(open(fr)) if os.path.exists(fr) else {}).items()}
    except Exception as e: log('rattrapage du délai 2 : état illisible, repris à zéro', repr(e)[:80]); deja = {}
    recents = set(sorted(tous)[-RATTR_D2:]) if RATTR_D2 > 0 else set()
    def tranches(L):   # tranches de jours consécutifs, PAQ_J jours au plus
        k, out = 0, []
        while k < len(L):
            j0 = L[k]; j1 = j0; k += 1
            while k < len(L) and (dt.datetime.strptime(str(L[k]), '%Y%m%d') - dt.datetime.strptime(str(j0), '%Y%m%d')).days < PAQ_J: j1 = L[k]; k += 1
            out.append((j0, j1))
        return out
    for i in range(0, len(st), PAQ_ST):
        lot = st[i:i + PAQ_ST]; manque = sorted(set().union(*[tous - set(C[s[0]]['pj'].tolist()) for s in lot]))
        a_faire += [(lot, j0, j1, False) for j0, j1 in tranches(manque)]
        r = sorted(set().union(*[(sans_d2(C[s[0]], recents) - deja.get(s[0], set())) for s in lot]) - set(manque))
        rattr += [(lot, j0, j1, True) for j0, j1 in tranches(r)]
    if rattr: log(f'rattrapage du délai 2 : {len(rattr)} requêtes en attente, {min(len(rattr), RATTR_MAX)} au plus ce passage (jours récents déjà en cache, une seule fois chacun)')
    a_faire += rattr[:RATTR_MAX]
    log(f'prévisions : {len(a_faire)} requêtes à faire ({PAQ_ST} stations × {PAQ_J} jours au plus chacune)')
    faites = rates = suite = 0; dur = []; nd2 = 0
    for lot, j0, j1, est_r in a_faire:
        if reste() < 60: log('prévisions : temps écoulé, la suite au prochain passage'); break
        if suite >= 3: log('prévisions : Open-Meteo ne répond plus, on s\'arrête pour ce passage'); break
        f = lambda j: f'{str(j)[:4]}-{str(j)[4:6]}-{str(j)[6:]}'
        p = dict(latitude=','.join(f'{s[1]:.4f}' for s in lot), longitude=','.join(f'{s[2]:.4f}' for s in lot), elevation=','.join(f'{s[3]:.0f}' for s in lot),
                 hourly=','.join(V), models=','.join(MOD.values()), start_date=f(j0), end_date=f(j1), timezone='GMT')
        t1 = time.time(); r = get(u, params=p); dur.append(time.time() - t1)
        if r is None or not r.ok:
            rates += 1; suite += 1; log('  Open-Meteo', None if r is None else r.status_code, '' if r is None else r.text[:120]); continue
        suite = 0; faites += 1
        J = r.json(); J = J if isinstance(J, list) else [J]
        for s, j in zip(lot, J):
            hh = j['hourly']['time']; par = {}
            for n, (k, d) in enumerate(SER):
                v = j['hourly'].get(f'temperature_2m_previous_day{d}_{MOD[k]}') or []
                for t, x in zip(hh, v):
                    if x is None: continue
                    jr = int(t[:10].replace('-', '')); par.setdefault(jr, np.full((len(SER), 24), VIDE, np.int16))[n, int(t[11:13])] = round(x * 10)
            for jr in range(j0, j1 + 1):
                if jr not in par: continue
                x = par[jr].astype(float); x[x == VIDE] = np.nan; mel = np.full((5, 24), VIDE, np.int16)
                for d in range(1, 6):   # prévision du mélange Embellie pour ce délai, si assez de modèles sont là
                    w = np.array([POIDS[d].get(k, 0) if k in POIDS[d] else 0 for k, dd in SER if dd == d]); v = np.array([x[n] for n, (k, dd) in enumerate(SER) if dd == d])
                    ok = ~np.isnan(v); sw = (w[:, None] * ok).sum(0); m = (np.nan_to_num(v) * w[:, None]).sum(0) / np.where(sw > 0, sw, 1)
                    mel[d - 1] = np.where(sw >= .6, np.round(m), VIDE).astype(np.int16)
                ajoute(C[s[0]], 'pj', 'pv', jr, mel); nd2 += int((mel[1] != VIDE).any())
            if est_r:   # rattrapage : jours redemandés une fois, qu'Open-Meteo ait donné le délai 2 ou non (pas de boucle sans fin)
                deja.setdefault(s[0], set()).update(j for j in range(j0, j1 + 1) if j in tous)
        time.sleep(min(6, max(0, reste() - 60)))   # reste bien sous la limite gratuite de 600 appels par minute
    log(f'prévisions : {faites} requêtes réussies, {rates} échouées, {len(a_faire) - faites - rates} remises au prochain passage' + (f' ; {np.median(dur):.0f} s par requête en médiane' if dur else '')
        + f' ; {nd2} jours x stations reçus avec le délai 2')
    if rattr or deja:
        try:
            j_min = min(tous) if tous else 0; os.makedirs(CACHE, exist_ok=True)
            json.dump({k: sorted(j for j in v if j >= j_min) for k, v in deja.items() if any(j >= j_min for j in v)}, open(fr, 'w'), separators=(',', ':'))
        except Exception as e: log('rattrapage du délai 2 : état non écrit', repr(e)[:80])
    return len(a_faire) - faites

# ---------- calcul du biais à partir du cache ----------
def calcule(st, C, jours):
    J = set(jours); B, N, Lst, avant, apres = [], [], [], [], []
    for s in st:
        c = C[s[0]]
        if not len(c['pj']) or not len(c['mj']): continue
        P = {int(j): c['pv'][i] for i, j in enumerate(c['pj']) if int(j) in J}; M = {int(j): c['mv'][i] for i, j in enumerate(c['mj']) if int(j) in J}
        b = np.zeros((5, 8)); n = np.zeros((5, 8))
        for d in range(1, 6):
            for k in range(8):
                e = []
                for jr in sorted(set(P) & set(M)):
                    for h in range(3 * k, 3 * k + 3):
                        t, f = M[jr][h], P[jr][d - 1, h]
                        if t != VIDE and f != VIDE: e.append((t - f) / 10)
                if len(e) >= 8:
                    e = np.array(e); n[d - 1, k] = len(e); b[d - 1, k] = np.median(e) * len(e) / (len(e) + 15)   # rétréci vers 0 si peu de cas
                    # contrôle : erreur moyenne sur la seconde moitié de la période, corrigée avec le biais appris sur la première
                    h1 = len(e) // 2; bb = np.median(e[:h1]) * h1 / (h1 + 15); avant.append(np.mean(np.abs(e[h1:]))); apres.append(np.mean(np.abs(e[h1:] - bb)))
        if n.sum(): B.append(np.round(b, 2).tolist()); N.append(n.astype(int).tolist()); Lst.append([s[1], s[2], s[3]])
    return B, N, Lst, avant, apres

def voisines(j0):
    """Apprentissage pour les stations des pays voisins : mesures du cache complétées par les relevés frais, anciennes prévisions (Open-Meteo, comme
    pour la France) seulement pour les jours qui ont des mesures, avec le temps qui reste ; renvoie calcule(...) pour ces stations."""
    stv = stations_voisines()
    if not stv: log('stations des pays voisins : aucune (liste absente)'); return [], [], [], [], []
    hier = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=1); d0 = dt.datetime.strptime(str(j0), '%Y%m%d').replace(tzinfo=dt.timezone.utc)
    jv = [int((d0 + dt.timedelta(days=i)).strftime('%Y%m%d')) for i in range((hier - d0).days + 1)]
    CV = {s[0]: lit(s[0]) for s in stv}
    mesures_voisines(stv, CV)
    avec = sorted(set(jv) & set().union(*[set(CV[s[0]]['mj'].tolist()) for s in stv]))
    if avec and reste() > 90:
        try: previsions(stv, CV, avec)
        except Exception as e: log('prévisions des pays voisins : erreur', repr(e)[:150])
    garder = int((d0 - dt.timedelta(days=5)).strftime('%Y%m%d'))
    for s in stv: ecrit(s[0], CV[s[0]], garder)
    nm = sum(len(set(CV[s[0]]['mj'].tolist()) & set(jv)) for s in stv); npv = sum(len(set(CV[s[0]]['pj'].tolist()) & set(jv)) for s in stv)
    log(f'stations des pays voisins : {len(stv)} stations, {nm} jours de mesures et {npv} jours de prévisions en cache (sur {len(jv) * len(stv)} visés)')
    return calcule(stv, CV, jv)

def main():
    fin = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=2); deb = fin - dt.timedelta(days=JOURS)
    jours = [int((deb + dt.timedelta(days=i)).strftime('%Y%m%d')) for i in range(JOURS + 1)]
    try: st = stations()
    except Exception as e: log('pas de liste de stations, biais inchangé :', repr(e)[:120]); return
    C = {s[0]: lit(s[0]) for s in st}
    log(f'cache : {sum(len(set(c["pj"].tolist()) & set(jours)) for c in C.values())} jours de prévisions et {sum(len(set(c["mj"].tolist()) & set(jours)) for c in C.values())} jours de mesures déjà là (sur {len(jours) * len(st)} visés)')
    try: mesures(st, C, jours, BUDGET * .4)
    except Exception as e: log('mesures : erreur', repr(e)[:150])
    restant = None
    try: restant = previsions(st, C, jours)
    except Exception as e: log('prévisions : erreur', repr(e)[:150])
    garder = int((deb - dt.timedelta(days=5)).strftime('%Y%m%d'))
    for s in st: ecrit(s[0], C[s[0]], garder)
    np_ok = sum(len(set(C[s[0]]['pj'].tolist()) & set(jours)) for s in st); nm_ok = sum(len(set(C[s[0]]['mj'].tolist()) & set(jours)) for s in st)
    log(f'cache après ce passage : {np_ok} jours de prévisions, {nm_ok} jours de mesures (sur {len(jours) * len(st)} visés)' + (f' ; {restant} requêtes restent à faire' if restant else ''))
    B, N, Lst, avant, apres = calcule(st, C, jours)
    vieux = os.path.exists('biais/biais.json') and os.path.getsize('biais/biais.json') > 10
    if len(B) < 20 and vieux: log(f'seulement {len(B)} stations exploitables : ancien biais.json gardé'); return
    # stations des pays voisins : à la suite, après les françaises (jamais à leur place), jours jusqu'à la veille (relevés frais, pas le délai de data.gouv)
    nf = len(B)
    try:
        BV, NV, LV, av_v, ap_v = voisines(jours[0])
        if BV:
            B, N, Lst = B + BV, N + NV, Lst + LV
            log(f'biais appris pour {len(BV)} stations des pays voisins' + (f' ; erreur moyenne {np.mean(av_v):.2f} °C -> {np.mean(ap_v):.2f} °C après correction' if av_v else ''))
    except Exception as e: log('stations des pays voisins : erreur, biais français seuls', repr(e)[:150])
    if not B: log('aucun biais appris (pas encore assez de données en cache)'); return
    os.makedirs('biais', exist_ok=True); tmp = 'biais/biais.json.tmp'
    json.dump(dict(fait=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), jours=JOURS, stations=Lst, biais=B, n=N), open(tmp, 'w'), separators=(',', ':')); os.replace(tmp, 'biais/biais.json')
    log(f'biais appris pour {nf} stations sur {len(st)} ; erreur moyenne (seconde moitié de la période) {np.mean(avant):.2f} °C -> {np.mean(apres):.2f} °C après correction'
        if avant else f'biais écrit pour {nf} stations')
    log(f'durée : {(time.time() - T0) / 60:.1f} min')

if __name__ == '__main__':
    main()
    try:   # poids des modèles appris sur l'historique d'Embellie (biais/poids.json, lu par modeles.py) : voir outils/poids.py
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import poids; poids.main()
    except Exception as e: log('poids des modèles : erreur, poids fixes gardés', repr(e)[:200])
