"""Relevés frais (pas de 6 min) de toutes les stations Météo-France -> radar/obs.json, à chaque passage du radar.
Même format que outils/obs_export.py : {"t": iso du relevé le plus récent, "s": [[nom, lat, lon, alt, t °C, iso, (visibilité m, humidité %, vent m/s, direction °, rafale m/s, pluie mm, pression hPa)], ...]} (seulement si la station les mesure ; valeur null au milieu si une précédente manque).

Coût en requêtes (limite du portail : 100 par minute pour l'API Package Observations) :
- d'abord la route nationale « toutes les stations à une date » : 1 à 4 requêtes par passage ;
- si elle ne répond pas, la route par département (environ 100 requêtes, une toutes les 0,7 s),
  mais au plus une fois toutes les 25 min (un passage sur deux), pour ne pas charger le quota.
Ne fait jamais échouer le passage du radar : en cas de souci, l'ancien fichier reste."""
import csv, datetime as dt, io, json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nomsta

K = os.environ.get('METEOFRANCE_CLE', '')
H = {'apikey': K, 'accept': '*/*'}
B = 'https://public-api.meteofrance.fr/public/DPPaquetObs'
D = os.environ.get('RADAR_DIR', 'radar')
OUT = f'{D}/obs.json'
DEPS = [f'{i:02d}' for i in range(1, 96) if i != 20] + ['2A', '2B']
LOG = []

def get(route, params):
    import requests
    for v in ('v2', 'v1'):
        for essai in range(3):
            try: r = requests.get(f'{B}/{v}/{route}', params={**params, 'format': 'json'}, headers=H, timeout=40)
            except requests.RequestException: time.sleep(5); continue
            if r.status_code == 429: time.sleep(15); continue
            LOG.append(f'{v}/{route} {r.status_code}')
            if r.status_code == 200:
                try: return r.json()
                except ValueError: return None
            break
    return None

def national(now):
    """Toutes les stations à une date donnée (multiple de 6 min), en remontant jusqu'à 30 min en arrière."""
    m = now.replace(second=0, microsecond=0); m -= dt.timedelta(minutes=m.minute % 6)
    # plusieurs dates fusionnées : certaines stations (Dijon…) arrivent en retard et manquent dans le dernier paquet ;
    # on garde ensuite le relevé le plus récent de chaque station (au plus 3 paquets complets, soit les 18 dernières minutes)
    L, n = [], 0
    for k in range(1, 8):
        d = get('paquet/stations/infrahoraire-6m', {'date': (m - dt.timedelta(minutes=6 * k)).strftime('%Y-%m-%dT%H:%M:00Z')})
        if isinstance(d, list) and len(d) > 300:
            L += d; n += 1
            if n >= 3: break
    return L or None

def par_departement():
    L = []
    for dep in DEPS:
        d = get('paquet/infrahoraire-6m', {'id-departement': dep})
        if isinstance(d, list): L += d
        time.sleep(.7)   # 100 requêtes par minute au plus
    return L

def stations():
    for f in ('obs/stations.csv', f'{D}/stations.csv'):
        if os.path.exists(f) and os.path.getsize(f) > 1000:
            r = list(csv.reader(io.StringIO(open(f, 'rb').read().decode('utf-8', 'replace')), delimiter=';'))
            if len(r) < 100: continue
            if f != f'{D}/stations.csv': os.makedirs(D, exist_ok=True); open(f'{D}/stations.csv', 'w', encoding='utf-8').write(open(f, 'rb').read().decode('utf-8', 'replace'))
            S = {}
            for x in r[1:]:
                if len(x) < 6: continue
                try: S[x[0].strip()] = (x[2], float(x[5]) if x[5].strip() else None)
                except ValueError: pass
            return S
    return {}

def age_actuel(now):
    try: return (now - dt.datetime.fromisoformat(json.load(open(OUT))['t'].replace('Z', '+00:00'))).total_seconds()
    except Exception: return 1e9


def diagnostic(L, d):
    """Diagnostic écrit à chaque passage (RADAR_DIR/obs_champs.json) : pour chaque clé rencontrée dans la réponse de l'API, nombre de valeurs non nulles
    et un exemple ; dit quels champs le paquet 6 min remplit vraiment (rafale, direction du vent, pression…). Ne fait jamais échouer le script."""
    try:
        n, ex = {}, {}
        for x in L:
            if not isinstance(x, dict): continue
            for k, v in x.items():
                n.setdefault(k, 0)
                if v is not None and v != '': n[k] += 1; ex.setdefault(k, v)
        os.makedirs(D, exist_ok=True)
        json.dump({'t': d.strftime('%Y-%m-%dT%H:%MZ'), 'releves': len(L), 'champs': {k: [n[k], ex.get(k)] for k in sorted(n)}},
                  open(f'{D}/obs_champs.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), default=str)
    except Exception as e: print('relevés frais : diagnostic des champs non écrit', repr(e)[:80])

def plus(x):
    """Valeurs facultatives d'un relevé, pour le brouillard : [visibilité m, humidité %, vent moyen m/s], sans les dernières absentes
    (une station sans rien de tout ça garde 6 valeurs, comme avant ; visibilité absente mais humidité présente : null à sa place)."""
    def num(k, f):
        try: return None if x.get(k) is None else f(float(x[k]))
        except (TypeError, ValueError): return None
    v = [num('vv', int), num('u', lambda a: int(round(a))), num('ff', lambda a: round(a, 1))]
    # 10e à 13e valeurs (cartes observées, outils/obs_carte.py) : direction du vent (°, d'où il vient), rafale (m/s), pluie de la période (mm), pression au niveau de la mer (hPa).
    # Noms des champs du paquet 6 min à confirmer sur une vraie réponse de l'API (rafale : fxi10 d'après la documentation ; les autres noms sont essayés à la suite) :
    # un nom absent donne null, retiré en fin de liste, sans rien changer aux 9 premières valeurs (lues par le site pour le brouillard).
    def prem(ks, f):
        for k in ks:
            r = num(k, f)
            if r is not None: return r
        return None
    v += [prem(('dd',), lambda a: int(round(a)) % 360), prem(('fxi10', 'fxi', 'fxy', 'raf10', 'raf'), lambda a: round(a, 1)), prem(('rr_per', 'rr6', 'rr1'), lambda a: round(a, 1)),
          prem(('pmer',), lambda a: round(a / 100 if a > 2000 else a, 1))]
    while v and v[-1] is None: v.pop()
    return v

def horaires(der, S, C, now, out):
    """Ajoute à out le dernier relevé horaire (moins de 2 h) des stations absentes du paquet 6 min -> nombre de stations ajoutées."""
    h0 = now.replace(minute=0, second=0, microsecond=0); L = []
    for k in (0, 1):
        d = get('paquet/stations/horaire', {'date': (h0 - dt.timedelta(hours=k)).strftime('%Y-%m-%dT%H:%M:00Z')})
        if isinstance(d, list): L += d
        elif k == 0 and not any('stations/horaire 200' in x for x in LOG) and not any('stations/horaire 404' in x for x in LOG): break      # route refusée : pas de deuxième essai
    if not L:
        ids = [k for k, (n, a) in S.items() if k not in der and a is not None and a >= 800]; deps = {}
        for k in ids: deps[k[:2]] = deps.get(k[:2], 0) + 1
        for dep in sorted((x for x in deps if x in DEPS), key=lambda x: -deps[x])[:12]:
            d = get('paquet/horaire', {'id-departement': dep})
            if isinstance(d, list): L += d
            time.sleep(.7)
    H = {}
    for x in L:
        if x.get('t') is None or x.get('lat') is None or not x.get('validity_time'): continue
        k = str(x.get('geo_id_insee'))
        if k in der: continue
        if k not in H or x['validity_time'] > H[k]['validity_time']: H[k] = x
    n = 0
    for k, x in H.items():
        v = dt.datetime.fromisoformat(x['validity_time'].replace('Z', '+00:00'))
        if not -600 < (now - v).total_seconds() <= 2 * 3600: continue
        brut, alt = S.get(k, (None, None))
        if nomsta.exclue(brut): continue
        nom = nomsta.nom_station(brut, k, C) if brut else nomsta.commune_de(k, C)
        if not nom: continue
        out.append([nom, round(float(x['lat']), 4), round(float(x['lon']), 4), None if alt is None else round(alt), round(float(x['t']) - 273.15, 1), v.strftime('%Y-%m-%dT%H:%MZ')] + plus(x)); n += 1
    return n

def main():
    if not K: print('relevés frais : pas de clé'); return
    now = dt.datetime.now(dt.timezone.utc); t0 = time.time()
    L = national(now)
    if not L:
        if age_actuel(now) < 25 * 60: print('relevés frais : route nationale indisponible, fichier encore récent, on attend le prochain passage', LOG[-3:]); return
        L = par_departement()
    if not L: print('relevés frais : aucune donnée', sorted(set(LOG))[:6]); return
    diagnostic(L, now)
    der = {}
    for x in L:
        if x.get('t') is None or x.get('lat') is None or not x.get('validity_time'): continue
        k = str(x.get('geo_id_insee'))
        if k not in der or x['validity_time'] > der[k]['validity_time']: der[k] = x
    S, C = stations(), nomsta.communes()
    out, tmax = [], None
    for k, x in der.items():
        v = dt.datetime.fromisoformat(x['validity_time'].replace('Z', '+00:00'))
        if (now - v).total_seconds() > 3 * 3600: continue
        brut, alt = S.get(k, (None, None))
        if nomsta.exclue(brut): continue
        nom = nomsta.nom_station(brut, k, C) if brut else nomsta.commune_de(k, C)
        if not nom: continue
        out.append([nom, round(float(x['lat']), 4), round(float(x['lon']), 4), None if alt is None else round(alt), round(float(x['t']) - 273.15, 1), v.strftime('%Y-%m-%dT%H:%MZ')] + plus(x))   # 7e à 9e valeurs : visibilité (m), humidité (%), vent moyen (m/s), si la station les mesure (brouillard)
        tmax = max(tmax or v, v)
    # relevés de l'heure ronde (1/1/2027, Raph, Col de Porte : le relevé de 10 h n'était pas là à 10 h 26) : les stations horaires n'arrivaient qu'avec la collecte (toutes les 1 à 3 h) ;
    # maintenant demandés à chaque passage. Une requête ; si la route nationale ne répond pas, les départements de ces stations en montagne (12 au plus)
    try:
        nf = horaires(der, S, C, now, out)
        print('relevés frais : +', nf, 'relevés de l’heure ronde')
    except Exception as e: print('relevés frais : heure ronde non lue', repr(e)[:120])
    # stations qui ne donnent qu'un relevé par heure (stations de neige « Nivose » comme le Col de Porte…) : absentes du paquet 6 min, reprises du dernier export horaire
    try:
        vus = {(round(s[1], 2), round(s[2], 2)) for s in out}; nh = 0
        for s in json.load(open('obs/horaire.json', encoding='utf-8'))['s']:
            v = dt.datetime.fromisoformat(s[5].replace('Z', '+00:00'))
            if (now - v).total_seconds() <= 3 * 3600 and (round(s[1], 2), round(s[2], 2)) not in vus: out.append(s); nh += 1
        print('relevés frais : + ', nh, 'stations horaires')
    except Exception as e: print('relevés frais : pas de relevés horaires à ajouter', repr(e)[:80])
    if len(out) < 50: print('relevés frais : trop peu de stations', len(out), sorted(set(LOG))[:6]); return
    out.sort(key=lambda s: s[0]); os.makedirs(D, exist_ok=True)
    json.dump({'t': tmax.strftime('%Y-%m-%dT%H:%MZ'), 's': out}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('relevés frais :', len(out), 'stations, dernier', tmax, ', âge', round((now - tmax).total_seconds() / 60), 'min,', len(LOG), 'requêtes en', round(time.time() - t0), 's', sorted(set(LOG))[:4])

if __name__ == '__main__':
    try: main()
    except Exception as e: print('relevés frais non mis à jour :', repr(e)[:200])
    sys.exit(0)
