"""Première mesure RÉTROSPECTIVE (sans attendre 2 à 4 semaines de collecte) : prévisions passées d'AROME, ARPEGE, ICON-EU, ICON-D2, ICON-CH1 et
ICON-CH2 archivées par Open-Meteo (API « Previous Runs », mêmes paramètres que outils/apprendre.py), comparées aux mesures horaires
Météo-France de data.gouv.fr (mêmes fichiers que outils/apprendre.py), avec les mêmes scores que verif_fins.py.

À lancer dans GitHub Actions (Open-Meteo et data.gouv.fr ne sont pas joignables depuis l'espace de travail de Claude) :
  python retro_openmeteo.py --stations stations_etude.json --jours 45 --sortie retro [--zone ch|d2|toutes] [--max-stations 120]

Différences avec la vérification « maison » (verif_fins.py), à garder en tête en lisant les chiffres :
 - « previous_day1 » = valeur prévue 24 h avant l'heure visée (doc Open-Meteo) : échéance fixe d'environ 24 à 30 h selon la cadence du modèle,
   pas « la prévision émise la veille à 18 h » ; chaque heure du jour vient donc d'un run différent. Même règle pour tous les modèles : le
   classement entre modèles reste juste, les valeurs absolues ne sont pas celles de la page Vérification ;
 - point de grille et correction d'altitude faits par Open-Meteo (paramètre elevation = altitude de la station, comme apprendre.py) ;
 - AROME = « meteofrance_arome_france_hd » (1,3 km, comme apprendre.py) ; Embellie (mélange) n'existe pas dans cette archive ;
 - conditions d'Open-Meteo : l'API gratuite est réservée à un usage non commercial ; pour une étude ponctuelle d'un site commercial, passer
   --url avec l'adresse de l'offre payante et --cle (non vérifié ici), ou lire les fichiers ouverts du dépôt S3 « openmeteo » (CC BY 4.0).
Jour J+2 : seulement pour les modèles qui vont jusque-là (previous_day2 : ARPEGE, ICON-EU, ICON-CH2 ; ICON-D2 et ICON-CH1 s'arrêtent avant)."""
import argparse, csv, datetime as dt, gzip, io, json, os, re, sys, time
import numpy as np, requests
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
import verif_fins as V

UTC = dt.timezone.utc
log = lambda *a: print(*a, flush=True)
MOD = {'aro': 'meteofrance_arome_france_hd', 'arp': 'meteofrance_arpege_europe', 'icon': 'icon_eu', 'd2': 'icon_d2', 'ch1': 'meteoswiss_icon_ch1', 'ch2': 'meteoswiss_icon_ch2'}
NOMS = dict(V.NOMS)

def get(u, essais=4, **kw):
    for k in range(essais):
        try:
            r = requests.get(u, timeout=(20, 120), **kw)
            if r.status_code == 429: log('  trop de demandes, pause 70 s'); time.sleep(70); continue
            if r.status_code >= 500: raise IOError(f'HTTP {r.status_code}')
            return r
        except Exception as e: log(f'  échec ({repr(e)[:90]})'); time.sleep(15 * 2 ** k)
    return None

def previsions(st, j0, j1, url, cle, paq=5, delai=(1, 2)):
    """{(modèle, délai): {station: Serie}} ; une requête par paquet de 5 stations et par tranche de 14 jours, un seul modèle par requête
    (un modèle inconnu de l'archive ne fait échouer que sa requête)."""
    out = {}
    tr = []; d = j0
    while d <= j1: tr.append((d, min(j1, d + dt.timedelta(days=13)))); d += dt.timedelta(days=14)
    for k, m in MOD.items():
        hv = [f'{v}_previous_day{n}' for v in ('temperature_2m', 'precipitation') for n in delai]
        for i in range(0, len(st), paq):
            lot = st[i:i + paq]
            for a, b in tr:
                p = dict(latitude=','.join(f"{s['lat']:.4f}" for s in lot), longitude=','.join(f"{s['lon']:.4f}" for s in lot),
                         elevation=','.join(f"{s['alt']:.0f}" for s in lot), hourly=','.join(hv), models=m, start_date=str(a), end_date=str(b), timezone='GMT')
                if cle: p['apikey'] = cle
                r = get(url, params=p)
                if r is None or not r.ok: log('  Open-Meteo', m, None if r is None else r.status_code, '' if r is None else r.text[:150]); continue
                J = r.json(); J = J if isinstance(J, list) else [J]
                for s, x in zip(lot, J):
                    H = x.get('hourly') or {}; tt = [dt.datetime.fromisoformat(t + '+00:00') for t in H.get('time', [])]
                    for n in delai:
                        T = H.get(f'temperature_2m_previous_day{n}') or H.get(f'temperature_2m_previous_day{n}_{m}') or []
                        P = H.get(f'precipitation_previous_day{n}') or H.get(f'precipitation_previous_day{n}_{m}') or []
                        S = out.setdefault((k, n), {}).setdefault(s['id'], V.Serie())
                        for t, v in zip(tt, T):
                            if v is not None: S.t[t] = float(v)
                        for t, v in zip(tt, P):
                            if v is not None: S.r[t] = float(v)   # pluie de l'heure qui finit à t (convention Open-Meteo)
                time.sleep(1.5)
        log('prévisions', m, ':', {n: sum(len(x.t) > 0 for x in out.get((k, n), {}).values()) for n in delai}, 'stations avec des valeurs')
    return out

def mesures(st, j0, j1):
    """{station: {AAAA-MM-JJTHH (UTC): [t, rr1]}} d'après les fichiers horaires par département de data.gouv.fr (comme apprendre.py)."""
    q = get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/')
    if q is None or not q.ok: log('mesures : liste data.gouv indisponible'); return {}
    R = q.json()['resources']; ids = {s['id'] for s in st}; M = {}
    for dep in sorted({s['id'][:2] for s in st}):
        rs = sorted([x for x in R if x['title'].startswith(f'HOR_departement_{dep}_periode_')], key=lambda x: x['title'])
        if not rs: log('mesures : pas de fichier pour', dep); continue
        an = [int(re.search(r'periode_(\d{4})', x['title']).group(1)) if re.search(r'periode_(\d{4})', x['title']) else 0 for x in rs]
        rs = [rs[-1]] + ([rs[-2]] if len(rs) > 1 and j0.year < an[-1] else [])
        for x in rs:
            r = get(x['url'])
            if r is None or not r.ok: continue
            b = r.content
            f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)) if b[:2] == b'\x1f\x8b' else io.BytesIO(b), encoding='latin-1')
            rd = csv.reader(f, delimiter=';'); h = next(rd); iN, iD, iT, iR = h.index('NUM_POSTE'), h.index('AAAAMMJJHH'), h.index('T'), h.index('RR1')
            a, z = (j0 - dt.timedelta(days=1)).strftime('%Y%m%d'), (j1 + dt.timedelta(days=2)).strftime('%Y%m%d')
            for row in rd:
                if row[iN] in ids and a <= row[iD][:8] <= z:
                    k = f'{row[iD][:4]}-{row[iD][4:6]}-{row[iD][6:8]}T{row[iD][8:10]}'   # heures UTC en métropole (page data.gouv.fr)
                    num = lambda v: float(v.replace(',', '.')) if v not in ('', None) else None
                    try: M.setdefault(row[iN], {})[k] = [num(row[iT]), num(row[iR])]
                    except ValueError: pass
        log('mesures', dep, ':', sum(len(v) for s_, v in M.items() if s_[:2] == dep), 'heures')
    return M

def main():
    p = argparse.ArgumentParser(); p.add_argument('--stations', default=os.path.join(ICI, 'stations_etude.json')); p.add_argument('--sortie', default='retro')
    p.add_argument('--jours', type=int, default=45); p.add_argument('--fin', help='dernier jour (défaut : il y a 3 jours, délai de data.gouv)')
    p.add_argument('--zone', choices=('ch', 'd2', 'toutes'), default='ch'); p.add_argument('--max-stations', type=int, default=120)
    p.add_argument('--url', default='https://previous-runs-api.open-meteo.com/v1/forecast'); p.add_argument('--cle', default=os.environ.get('OPEN_METEO_CLE', ''))
    a = p.parse_args()
    st = json.load(open(a.stations, encoding='utf-8'))
    if a.zone == 'ch': st = [s for s in st if s['marge_ch_km'] > 30]
    elif a.zone == 'd2': st = [s for s in st if s['marge_d2_km'] > 30]
    st = sorted(st, key=lambda s: (not s.get('verif'), -s['alt']))[:a.max_stations]   # stations de la page Vérification d'abord, puis les plus hautes
    j1 = dt.date.fromisoformat(a.fin) if a.fin else dt.date.today() - dt.timedelta(days=3); j0 = j1 - dt.timedelta(days=a.jours - 1)
    log(len(st), 'stations,', j0, '->', j1); os.makedirs(a.sortie, exist_ok=True)
    M = mesures(st, j0, j1); json.dump(M, open(os.path.join(a.sortie, 'mesures.json'), 'w'), separators=(',', ':'))
    F = previsions(st, j0 - dt.timedelta(days=1), j1, a.url, a.cle)
    ST = {s['id']: s for s in st}; CAS = {1: [], 2: []}
    for ech in (1, 2):
        d = j0
        while d <= j1:
            for s in ST:
                ob = V.mesure_jour(M, s, d)
                if all(x is None for x in ob[:3]): continue
                P = {k: F[(k, ech)][s].jour(d) for k in MOD if (k, ech) in F and s in F[(k, ech)]}
                CAS[ech].append((s, str(d), ob, P))
            d += dt.timedelta(days=1)
    R = dict(fait=dt.datetime.now(UTC).strftime('%Y-%m-%dT%H:%MZ'), periode=[str(j0), str(j1)], source=globals().get('SOURCE', 'Open-Meteo Previous Runs (previous_day1 / day2) ; mesures data.gouv.fr'),
             stations=len(st), tableaux={})
    groupes = {'toutes': lambda s: True, 'Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74)': lambda s: s[:2] in V.ALPES,
               'montagne (>= 800 m)': lambda s: ST[s]['alt'] >= 800, 'plaine (< 400 m)': lambda s: ST[s]['alt'] < 400, 'Saint-Pierre-de-Chartreuse (38442008)': lambda s: s == '38442008'}
    combis = {1: [('aro', 'arp', 'icon', 'd2', 'ch1', 'ch2'), ('aro', 'arp', 'icon', 'd2'), ('aro', 'arp', 'icon', 'ch1'), ('aro', 'arp', 'icon', 'ch2')], 2: [('arp', 'icon', 'ch2')]}
    for ech in (1, 2):
        for g, fg in groupes.items():
            for cb in combis[ech]:
                cas = [c for c in CAS[ech] if fg(c[0])]
                if not cas: continue
                sc = V.scores(cas, list(cb))
                if all(sc[m]['maxi']['n'] == 0 and sc[m]['pluie_jour']['n'] == 0 for m in cb): continue
                R['tableaux'][f'J+{ech} (≈ {24 * ech} h avant) | {g} | {" + ".join(NOMS[m] for m in cb)}'] = {NOMS[m]: sc[m] for m in cb}
        if ech == 1:
            for g in ('toutes', 'Alpes et Préalpes (01, 04, 05, 06, 26, 38, 73, 74)', 'montagne (>= 800 m)'):
                D_ = V.duels([c for c in CAS[1] if groupes[g](c[0])], 'aro', ['d2', 'ch1', 'ch2'])
                if D_: R['tableaux'][f'Duels J+1 | {g} | référence AROME'] = {NOMS[m]: v for m, v in D_.items()}
            for n in ('d2', 'ch1', 'ch2'):
                for part in (.2, .35):
                    cas = []
                    for s, d, ob, P in CAS[1]:
                        b_ = V.melange(P, {'aro': .65, 'arp': .1, 'icon': .25}); p_ = V.melange(P, {'aro': .65 * (1 - part), 'arp': .1 * (1 - part), 'icon': .25 * (1 - part), n: part})
                        if b_ and p_: cas.append((s, d, ob, {'sans': b_, 'avec': p_}))
                    if cas:
                        sc = V.scores(cas, ['sans', 'avec']); R['tableaux'][f'J+1 | mélange simplifié sans / avec {NOMS[n]} à {int(part * 100)} %'] = {'sans': sc['sans'], f'avec {NOMS[n]}': sc['avec']}
    V.ecrit(R, a.sortie, f"Rétrospectif {j0} -> {j1}, {len(st)} stations ; source : {R['source']}. Échéance fixe d'environ 24 h (J+1) ou 48 h (J+2), voir l'en-tête de retro_openmeteo.py.")
    log('écrit :', os.path.join(a.sortie, 'resultats.md'))

if __name__ == '__main__': main()
