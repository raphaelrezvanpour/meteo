"""Stations officielles des pays voisins (MétéoSuisse, IRM, MeteoLux) pour affiner les prévisions, comme les stations Météo-France.
Lancé UNE fois par passage, dans la tâche de préparation de la collecte (collecte-parallele.yml, tâche prep, après outils/observations.py).

Entrée : obs_voisins_etat.json.gz de la branche radar (séries des 32 dernières heures de chaque station, au pas de 10 min pour la Suisse et les stations
automatiques belges, horaire pour les synoptiques belges, 30 min pour Findel ; écrit par outils/obs_voisins.py à chaque passage du radar).
À défaut (fichier absent ou illisible), obs.json de la branche radar (dernier relevé seulement, clé « voisins »).

Sorties, dans obs/ (le mélange les archive dans la branche historique avec les relevés Météo-France) :
  - obs/voisins_horaires.json.gz : valeurs à l'heure pile des 32 dernières heures, par station
      -> recalage des premières heures et prévision aux stations (collecte.stations_obs, au mélange)
      -> mesures de l'apprentissage des biais station par station (outils/apprendre.py, étape suivante de la même tâche)
  - obs/voisins_stations.json : liste STABLE des stations (identifiant, latitude, longitude, altitude, nom, dernier jour vu), complétée à chaque passage,
      une station n'en sort qu'après 30 jours sans relevé ; les tâches des modèles la lisent dans la branche historique (au passage suivant, toutes la même,
      dans le même état que obs/stations.csv) et calculent à ces points : même liste de points dans toutes les tâches, cache inchangé tant qu'elle ne bouge pas.
  - obs/voisins-AAAAMMJJ.json.gz : archive horaire, un fichier par jour UTC, complété à chaque passage (les séries couvrent 32 h, les passages ont lieu
      toutes les 3 h : aucune heure perdue) ; pour la vérification et pour réapprendre les biais de zéro si le cache appr/ était perdu.
Valeurs horaires : [t °C, humidité %, vent moyen m/s, direction °, rafale maxi de l'heure m/s, pluie de l'heure mm, pression mer hPa]
(t, humidité, vent, direction, pression : relevé de l'heure pile, sinon le plus proche à 15 min près ; rafale et pluie : seulement si l'heure est complète).
Ne fait jamais échouer la préparation. VOISINS_HISTORIQUE=0 (branche historique illisible) : relevés frais seulement, liste et archive non réécrites.
Usage : python outils/voisins_prep.py [etat.json.gz] [obs.json]     (test : VOISINS_MAINTENANT=<iso> fixe l'heure)"""
import datetime as dt, gzip, json, os, sys

UTC = dt.timezone.utc
CLES = ['t', 'u', 'ff', 'dd', 'g', 'rr1', 'p']
CADRE = (41., 52., -5.5, 11.)          # stations gardées : dans le domaine d'AROME, autour de la France (Suisse, Belgique, Luxembourg)
OUBLI_J = 30                           # une station sort de la liste après 30 jours sans relevé
FRAIS_H = 3                            # séries dont le dernier relevé a plus de 3 h : radar arrêté, rien de frais
DOS = os.environ.get('OBS_DIR', 'obs')
DI = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
iso = lambda d: d.strftime('%Y-%m-%dT%H:%MZ')
log = lambda *a: print(*a, flush=True)


def maintenant():
    m = os.environ.get('VOISINS_MAINTENANT')
    return DI(m) if m else dt.datetime.now(UTC)


def r1(x): return None if x is None else round(float(x), 1)


def horaires(V, r):
    """Série {iso: [t, u, ff, dd, g, rr, p]} d'une station -> {iso de l'heure pile: [t, u, ff, dd, g, rr1, p]} (heures avec une température)."""
    P = sorted((DI(q), x) for q, x in V.items() if isinstance(x, list))
    if not P: return {}
    H = {}
    h = P[0][0].replace(minute=0) + (dt.timedelta(hours=1) if P[0][0].minute else dt.timedelta(0))
    while h <= P[-1][0] + dt.timedelta(minutes=15):
        proche = [(abs((d - h).total_seconds()), d, x) for d, x in P if abs((d - h).total_seconds()) <= 15 * 60]
        if proche:
            _, d0, x0 = min(proche, key=lambda e: (e[0], e[1] < h))    # à égalité, le relevé d'après (fin de la période de 10 min qui contient l'heure)
            x0 = (x0 + [None] * 7)[:7]
            if x0[0] is not None:
                heure = [x for d, x in P if h - dt.timedelta(hours=1) < d <= h]
                g = rr = None
                if r and r <= 10 and len(heure) >= 6:   # heure complète au pas de 10 min : rafale maxi et cumul de pluie de l'heure
                    gs = [x[4] for x in heure if len(x) > 4 and x[4] is not None]; g = max(gs) if len(gs) >= 5 else None
                    rs = [x[5] for x in heure if len(x) > 5 and x[5] is not None]; rr = sum(rs) if len(rs) == len(heure) else None
                H[iso(h)] = [r1(x0[0]), None if x0[1] is None else int(round(x0[1])), r1(x0[2]), None if x0[3] is None else int(round(x0[3])) % 360, r1(g), r1(rr), r1(x0[6])]
        h += dt.timedelta(hours=1)
    return H


def lire_etat(f):
    """obs_voisins_etat.json.gz -> {id: [nom, la, lo, z]}, {id: {heure: valeurs}}."""
    E = json.load(gzip.open(f, 'rt', encoding='utf-8'))
    M, S = {}, {}
    for k, st in (E.get('st') or {}).items():
        if ':' not in k or st.get('la') is None or st.get('lo') is None or st.get('z') is None or st.get('ecarte'): continue   # « ecarte » : station Infoclimat en panne en ce moment
        H = horaires(st.get('v') or {}, st.get('r'))
        M[k] = [st.get('n') or k, round(float(st['la']), 4), round(float(st['lo']), 4), int(round(float(st['z'])))]
        if H: S[k] = H
    return M, S


def lire_obs(f):
    """Secours : obs.json de la branche radar (dernier relevé de chaque station étrangère, gardé seulement s'il tombe à l'heure pile)."""
    o = json.load(open(f, encoding='utf-8')); vo = o.get('voisins') or {}; s = o.get('s') or []
    M, S = {}, {}
    if not isinstance(vo.get('i0'), int): return M, S
    for k, x in zip(vo.get('id') or [], s[vo['i0']:]):
        if not x or len(x) < 6 or x[1] is None or x[3] is None or x[4] is None: continue
        M[k] = [x[0], round(float(x[1]), 4), round(float(x[2]), 4), int(x[3])]
        d = DI(x[5])
        if d.minute == 0: S[k] = {iso(d): [r1(x[4]), x[7] if len(x) > 7 else None, r1(x[8]) if len(x) > 8 else None, x[9] if len(x) > 9 else None, None, None, r1(x[12]) if len(x) > 12 else None]}
    return M, S


def ecrire_gz(f, o):
    with gzip.open(f + '.tmp', 'wt', encoding='utf-8') as g: json.dump(o, g, ensure_ascii=False, separators=(',', ':'))
    os.replace(f + '.tmp', f)


def main(fe, fo):
    now = maintenant(); M, S, src = {}, {}, None
    for f, lit, nom in ((fe, lire_etat, 'état des séries'), (fo, lire_obs, 'obs.json')):
        if not f or not os.path.exists(f) or os.path.getsize(f) < 10: continue
        try: M, S = lit(f); src = nom; break
        except Exception as e: log('stations voisines :', nom, 'illisible :', repr(e)[:150])
    if not M: log('stations voisines : aucun relevé (branche radar sans stations étrangères) ; liste et archive inchangées'); return
    M = {k: m for k, m in M.items() if CADRE[0] < m[1] < CADRE[1] and CADRE[2] < m[2] < CADRE[3]}
    S = {k: H for k, H in S.items() if k in M}
    der = max((DI(h) for H in S.values() for h in H), default=None)
    if der is None or (now - der).total_seconds() > FRAIS_H * 3600:
        log('stations voisines : dernier relevé', der and iso(der), '- trop ancien (radar arrêté ?) : pas de relevés frais ; liste et archive inchangées'); return
    os.makedirs(DOS, exist_ok=True)
    # 1) relevés horaires frais (recalage, apprentissage des biais)
    ecrire_gz(f'{DOS}/voisins_horaires.json.gz', dict(fait=iso(now), source=src, cles=CLES, st={k: M[k] for k in sorted(S)}, h={k: S[k] for k in sorted(S)}))
    if os.environ.get('VOISINS_HISTORIQUE', '1') == '0':   # ancienne liste et archive du jour illisibles : ne pas les remplacer par des fichiers partiels
        log(f'stations voisines ({src}) : {len(S)} stations avec relevés horaires, dernière heure {iso(der)} ; branche historique illisible : liste et archive inchangées'); return
    # 2) liste stable des stations : complétée, jamais vidée d'un coup (une station disparaît après OUBLI_J jours sans relevé)
    fl = f'{DOS}/voisins_stations.json'; L = {}
    try: L = (json.load(open(fl, encoding='utf-8')) or {}).get('st') or {}
    except Exception: L = {}
    jour = now.strftime('%Y-%m-%d'); av = dict(L)
    for k in S:
        n, la, lo, z = M[k]; a = L.get(k)
        L[k] = [la, lo, z, n, jour] if not a or a[:3] != [la, lo, z] else a[:3] + [n, max(jour, a[4] if len(a) > 4 else jour)]
    lim = (now - dt.timedelta(days=OUBLI_J)).strftime('%Y-%m-%d')
    L = {k: a for k, a in L.items() if len(a) > 4 and a[4] >= lim}
    nouv, parti = sorted(set(L) - set(av)), sorted(set(av) - set(L)); bouge = [k for k in L if k in av and av[k][:3] != L[k][:3]]
    json.dump(dict(fait=iso(now), note='stations des pays voisins (MétéoSuisse, IRM, MeteoLux) calculées par toutes les tâches de la collecte : [lat, lon, altitude, nom, dernier jour vu]',
                   st={k: L[k] for k in sorted(L)}), open(fl + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    os.replace(fl + '.tmp', fl)
    # 3) archive horaire, un fichier par jour UTC, complété (la valeur nouvelle l'emporte, une valeur absente ne vide jamais l'ancienne)
    jours = {}
    for k, H in S.items():
        for h, x in H.items(): jours.setdefault(h[:10].replace('-', ''), {}).setdefault(k, {})[h[11:13]] = x
    na = 0
    for j, D in sorted(jours.items()):
        fa = f'{DOS}/voisins-{j}.json.gz'; A = {'cles': CLES, 'st': {}, 'h': {}}
        try: A = json.load(gzip.open(fa, 'rt', encoding='utf-8')) if os.path.exists(fa) else A
        except Exception as e: log('archive', fa, 'illisible, refaite :', repr(e)[:100])
        for k, Hk in D.items():
            A['st'][k] = M[k]; B = A['h'].setdefault(k, {})
            for hh, x in Hk.items():
                o = B.get(hh) or [None] * 7; B[hh] = [x[i] if x[i] is not None else o[i] for i in range(7)]; na += 1
        A['st'] = {k: A['st'][k] for k in sorted(A['st'])}; A['h'] = {k: A['h'][k] for k in sorted(A['h'])}
        ecrire_gz(fa, A)
    par = {}
    for k in S: par[k[:2]] = par.get(k[:2], 0) + 1
    log(f'stations voisines ({src}) : {len(S)} stations avec relevés horaires {par}, dernière heure {iso(der)} ; liste stable : {len(L)} stations'
        + (f', {len(nouv)} nouvelles' if nouv else '') + (f', {len(parti)} retirées' if parti else '') + (f', {len(bouge)} déplacées' if bouge else '')
        + f' ; archive : {na} heures-stations dans {len(jours)} fichier(s) par jour')


if __name__ == '__main__':
    a = sys.argv[1:]
    try: main(a[0] if a else 'voisins_src/etat.json.gz', a[1] if len(a) > 1 else 'voisins_src/obs.json')
    except Exception as e: log('stations voisines : préparation impossible :', repr(e)[:200])
    sys.exit(0)
