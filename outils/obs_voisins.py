"""Relevés des stations officielles des pays voisins couverts par la carte, ajoutés à RADAR_DIR/obs.json à chaque passage du radar (après obs_frais.py) :
  - Suisse : MétéoSuisse, réseau SwissMetNet (environ 160 stations automatiques), données ouvertes (« Open Government Data ») ;
    licence : réutilisation libre, y compris commerciale, source à citer (« Source : MétéoSuisse »), publiées sous CC BY 4.0 ;
    fichier de toutes les stations, valeurs des 10 dernières minutes : https://data.geo.admin.ch/ch.meteoschweiz.messwerte-aktuell/VQHA80.csv
    (mis à jour toutes les 10 min ; lu avec If-None-Match : rien n'est retéléchargé s'il n'a pas changé) ;
    liste des stations (nom, altitude, coordonnées) : https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv (relue une fois par jour) ;
    trous dans la journée (passage du radar manqué) : rebouchés avec le fichier de la station (ogd-smn_<abr>_t_now.csv, depuis la veille à 12 h UTC),
    au plus 20 stations par passage et une fois par heure et par station ;
  - Belgique : IRM (Institut royal météorologique), données ouvertes sous CC BY 4.0, l'IRM cité comme source des données brutes ;
    stations automatiques (AWS, une quinzaine, pas de 10 min) : service WFS https://opendata.meteo.be/service/aws/wfs, couches aws:aws_station et aws:aws_10min
    (une requête par passage, seulement les relevés qui manquent encore) ;
    stations synoptiques (29 dont 13 de l'IRM, relevé horaire) : https://opendata.meteo.be/service/synop/wfs, couches synop:synop_station et synop:synop_data,
    seulement celles qui ne sont pas déjà des stations automatiques (température, humidité, pression ; vent si son unité est donnée) ;
  - Luxembourg : MeteoLux, aéroport de Findel (seule station de MeteoLux), « temps présent » tiré du message METAR, CC0 (aucune condition) :
    https://data.public.lu/fr/datasets/r/a44e6901-d184-4314-a3c8-ecdd73cc285c (valeurs entières, toutes les 30 min environ).
    Le réseau agrométéo de l'ASTA (CC0, horaire, format INSPIRE GML) n'est pas encore lu : son format est seulement relevé dans le diagnostic (« asta »),
    une fois toutes les 6 h, pour pouvoir l'ajouter ensuite sans rien deviner.
  - France, réseau Infoclimat (1/1/2027, Raph) : environ 410 stations de passionnés et de collectivités sous licence réutilisable commercialement (Licence ouverte, CC BY),
    TEMPÉRATURE et HUMIDITÉ seulement (le vent, mesuré dans des jardins, vaut la moitié de celui des stations voisines). Clé INFOCLIMAT_CLE, acceptée d'une seule adresse : on passe par
    le relais https://releves.embelliemeteo.com (dépôt relais-releves). Une lecture toutes les 15 min au plus. Identifiant « ic:00042 », 14e valeur « ic » dans obs.json.
    Être différente de ses voisines n'écarte PAS une station (bord de mer, fond de vallée : voir la mesure du 1/1) ; seulement les pannes : valeur bloquée 6 h, saut de
    plus de 8 °C d'un relevé à l'autre, capteur chauffé par le soleil (ic_tri). Sans clé ou relais en panne : ces stations manquent, le reste ne change pas.
Aucune clé n'est nécessaire pour les autres. Ne fait jamais échouer le passage du radar : délais courts, budget de temps total, ancien fichier gardé en cas de souci.

Sorties (dans RADAR_DIR) :
  - obs.json : les stations étrangères sont ajoutées EN FIN de liste « s », au même format que celles de Météo-France
    [nom, lat, lon, alt, t °C, iso, visibilité m, humidité %, vent moyen m/s, direction °, rafale m/s, pluie de la période mm, pression au niveau de la mer hPa, (« ic »)]
    (valeurs facultatives en fin de liste, null au milieu si une précédente manque) ; les lecteurs existants (site, obs_carte.py) lisent des indices fixes
    et ne voient donc que des stations de plus. La clé « voisins » dit lesquelles : {"i0": indice de la première, "id": ["ch:GVE", "be:6447", "lu:06590", …]}
    (préfixe = pays : ch MétéoSuisse, be IRM, lu MeteoLux). Le champ « t » (relevé Météo-France le plus récent) n'est pas changé.
    Pas de obs.json (pas encore de relevés Météo-France) : rien n'est écrit.
  - obs_voisins_etat.json.gz : séries des 32 dernières heures par station (pour les mini, maxi, cumuls de pluie et rafales du jour de obs_carte.py,
    et la courbe de la fiche station), liste des stations, étiquettes des fichiers (ETag), dates des dernières lectures ;
  - obs_voisins_diag.json : diagnostic de chaque passage (stations par pays, âge du dernier relevé, codes HTTP, erreurs, champs vus).
Test sans réseau : OBS_VOISINS_EXEMPLES=<dossier de réponses d'exemple> (et OBS_VOISINS_MAINTENANT=<iso> pour fixer l'heure)."""
import csv, datetime as dt, gzip, io, json, math, os, re, sys, time

D = os.environ.get('RADAR_DIR', 'radar')
OUT, ETAT, DIAG = f'{D}/obs.json', f'{D}/obs_voisins_etat.json.gz', f'{D}/obs_voisins_diag.json'
EX = os.environ.get('OBS_VOISINS_EXEMPLES', '')
UA = {'User-Agent': 'releves-stations/1.0 (lecture des donnees ouvertes, une fois par passage)'}
BUDGET = 100                    # secondes au plus pour tout le script
GARDE_H = 32                    # heures de séries gardées (journée d'hier entière entre 0 h et 1 h, heure de Paris)
AGE_MAX = 90 * 60               # relevé ajouté à obs.json s'il a moins de 90 min
CH_META = 'https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv'
CH_VQHA = 'https://data.geo.admin.ch/ch.meteoschweiz.messwerte-aktuell/VQHA80.csv'
CH_TNOW = 'https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/{a}/ogd-smn_{a}_t_now.csv'
BE_AWS = 'https://opendata.meteo.be/service/aws/wfs'
BE_SYN = 'https://opendata.meteo.be/service/synop/wfs'
LU_URL = 'https://data.public.lu/fr/datasets/r/a44e6901-d184-4314-a3c8-ecdd73cc285c'
LU_ST = ('lu:06590', 'Luxembourg-Findel', 49.6261, 6.20347, 376)   # MeteoLux (jeu INSPIRE « location of weather station at Findel Airport », CC0)
ASTA_API = 'https://data.public.lu/api/1/datasets/inspire-annex-iii-meteorological-geographical-features-pointtimeseriesobservation-live-weather-measurements-of-latest-hour-of-asta-8/'
# fichiers d'exemple (test sans réseau) : clé de la requête -> nom du fichier dans OBS_VOISINS_EXEMPLES
FEX = {'ch_meta': 'ogd-smn_meta_stations.csv', 'ch_vqha': 'VQHA80.csv', 'be_aws_st': 'aws_station.json', 'be_aws': 'aws_10min.json',
       'be_syn_st': 'synop_station.json', 'be_syn': 'synop_data.json', 'lu': 'data-lux-actual.csv'}
# ordre des valeurs dans les séries : température °C, humidité %, vent moyen m/s, direction °, rafale m/s, pluie de la période mm, pression mer hPa
CH = ('t', 'u', 'ff', 'dd', 'g', 'rr', 'p')
BORNES = {'t': (-60, 50), 'u': (0, 100), 'ff': (0, 75), 'dd': (0, 360), 'g': (0, 110), 'rr': (0, 120), 'p': (850, 1090)}
T0 = time.time()
reste = lambda: BUDGET - (time.time() - T0)
iso = lambda d: d.strftime('%Y-%m-%dT%H:%MZ')
DI = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))

def maintenant():
    m = os.environ.get('OBS_VOISINS_MAINTENANT')
    return DI(m) if m else dt.datetime.now(dt.timezone.utc)

def paris(d):
    try:
        from zoneinfo import ZoneInfo; return d.astimezone(ZoneInfo('Europe/Paris'))
    except Exception: return d + dt.timedelta(hours=1)

def lit(url, cle, params=None, etag=None, timeout=20, maxo=8_000_000):
    """(code HTTP, contenu, ETag) ; (0, None, None) en cas de souci réseau. Mode exemple : fichier local, jamais le réseau."""
    if EX:
        f = os.path.join(EX, FEX.get(cle, cle))
        return (200, open(f, 'rb').read(), None) if os.path.exists(f) else (404, None, None)
    if reste() < 8: return (0, None, None)
    import requests
    h = dict(UA)
    if etag: h['If-None-Match'] = etag
    try:
        r = requests.get(url, params=params, headers=h, timeout=(8, min(timeout, max(5, reste() - 3))))
        if r.status_code == 200 and len(r.content) > maxo: return (413, None, None)
        return (r.status_code, r.content if r.status_code == 200 else None, r.headers.get('ETag'))
    except Exception as e:
        return (0, repr(e)[:120].encode(), None)

def num(x, f=float):
    if x is None: return None
    if isinstance(x, (int, float)): v = float(x)
    else:
        x = str(x).strip().replace(',', '.')
        if x in ('', '-', 'NA', 'NaN', 'nan', 'null', 'None'): return None
        try: v = float(x)
        except ValueError: return None
    if not math.isfinite(v) or v in (9999., 99999., -9999., -99999.): return None
    return f(v)

def borne(k, v):
    if v is None: return None
    a, b = BORNES[k]
    return v if a <= v <= b else None

def qff(p, z, t):
    """Pression ramenée au niveau de la mer (formule de l'atmosphère standard, température de la station) ; p en hPa à l'altitude z (m)."""
    if p is None or z is None: return None
    tk = (t if t is not None else 15 - .0065 * z) + 273.15
    return round(p * (1 - .0065 * z / (tk + .0065 * z)) ** -5.257, 1)

def joli(n):
    """Nom en capitales (« UCCLE », « SINT-KATELIJNE-WAVER ») -> « Uccle », « Sint-Katelijne-Waver » ; un nom déjà en minuscules est gardé."""
    n = re.sub(r'\s+', ' ', str(n or '')).strip()
    if not n or re.search(r'[a-zà-ÿ]', n): return n
    n = re.sub(r"(^|[\s\-'’/(])([^\s\-'’/(])", lambda m: m.group(1) + m.group(2).upper(), n.lower())
    return re.sub(r'([\s\-])(De|Du|Des|La|Le|Les|Sur|Sous|En|Et|Aux|Au)(?=[\s\-])', lambda m: m.group(1) + m.group(2).lower(), n)

def csv_lignes(b):
    for enc in ('utf-8-sig', 'cp1252'):
        try: s = b.decode(enc); break
        except UnicodeDecodeError: continue
    else: s = b.decode('utf-8', 'replace')
    return list(csv.reader(io.StringIO(s), delimiter=';'))

def horodate(s):
    """« 17.12.2026 09:00 » (OGD) ou « 202612170900 » (ancien format de VQHA80), heure UTC, fin de la période de 10 min."""
    s = (s or '').strip()
    for f in ('%d.%m.%Y %H:%M', '%Y%m%d%H%M', '%Y-%m-%dT%H:%M:%SZ', '%Y-%m-%dT%H:%MZ', '%Y-%m-%d %H:%M'):
        try: return dt.datetime.strptime(s, f).replace(tzinfo=dt.timezone.utc)
        except ValueError: pass
    return None

def ajoute(E, k, d, vals, now):
    """Range un relevé dans la série de la station k (clé = heure ISO) ; un relevé déjà là est complété, jamais effacé par un vide."""
    if d is None or d > now + dt.timedelta(minutes=15) or d < now - dt.timedelta(hours=GARDE_H): return False
    v = [borne(c, vals.get(c)) for c in CH]
    if all(x is None for x in v): return False
    S = E['st'][k].setdefault('v', {}); a = S.get(iso(d))
    S[iso(d)] = [x if x is not None else (a[i] if a and i < len(a) else None) for i, x in enumerate(v)]
    return True

def fenetre(now):
    """Début des séries utiles : minuit (heure de Paris) ; avant 2 h, la veille à minuit (journée d'hier entière, affichée entre 0 h et 1 h)."""
    p = paris(now); m = p.replace(hour=0, minute=0, second=0, microsecond=0)
    if p.hour < 2: m = paris(m - dt.timedelta(hours=12)).replace(hour=0, minute=0, second=0, microsecond=0)
    return m.astimezone(dt.timezone.utc)

# ------------------------------------------------------------------ Suisse
def ch_valeurs(hd, r):
    g = lambda c: r[hd[c]] if c in hd and hd[c] < len(r) else None
    kmh = lambda c: (lambda v: None if v is None else v / 3.6)(num(g(c)))
    t = num(g('tre200s0'))
    return dict(t=t, u=num(g('ure200s0')), ff=num(g('fkl010z0')) if 'fkl010z0' in hd else kmh('fu3010z0'), dd=num(g('dkl010z0')),
                g=num(g('fkl010z1')) if 'fkl010z1' in hd else kmh('fu3010z1'), rr=num(g('rre150z0')), p=num(g('pp0qffs0')))

def ch_table(b):
    """Lignes d'un CSV de MétéoSuisse -> (en-tête {nom: colonne}, lignes) ; l'en-tête est la première ligne qui contient « tre200s0 »."""
    L = csv_lignes(b)
    for i, r in enumerate(L):
        if 'tre200s0' in [c.strip() for c in r]:
            return {c.strip(): j for j, c in enumerate(r)}, [x for x in L[i + 1:] if len(x) > 2]
    return None, []

def suisse(E, now, dg):
    M = E['meta'].get('ch') or {}
    if not M.get('s') or (time.time() - M.get('lu', 0)) > 86400:
        c, b, _ = lit(CH_META, 'ch_meta')
        dg['meta_http'] = c
        if c == 200 and b:
            S = {}
            L = csv_lignes(b); hd = {x.strip(): j for j, x in enumerate(L[0])} if L else {}
            for r in L[1:]:
                try:
                    ab = r[hd['station_abbr']].strip().upper()
                    la, lo, z = float(r[hd['station_coordinates_wgs84_lat']]), float(r[hd['station_coordinates_wgs84_lon']]), float(r[hd['station_height_masl']])
                    S[ab] = [r[hd['station_name']].strip(), round(la, 4), round(lo, 4), round(z)]
                except (KeyError, ValueError, IndexError): continue
            if len(S) >= 20: E['meta']['ch'] = M = {'s': S, 'lu': time.time()}
            else: dg['erreurs'].append(f'liste des stations illisible ({len(S)} stations)')
    S = M.get('s') or {}
    if not S: dg['erreurs'].append('pas de liste des stations'); return
    for ab, m in S.items(): E['st'].setdefault('ch:' + ab, {}).update(n=m[0], la=m[1], lo=m[2], z=m[3], r=10)
    c, b, et = lit(CH_VQHA, 'ch_vqha', etag=E['etag'].get('ch'))
    dg['http'] = c
    if c == 304: dg['note'] = 'fichier inchangé depuis le passage précédent'
    elif c == 200 and b:
        hd, rows = ch_table(b)
        if not hd: dg['erreurs'].append('VQHA80.csv : en-tête introuvable ' + repr(b[:160])); return
        dg['champs'] = sorted(hd)[:40]; n = sm = 0; hors = []
        for r in rows:
            ab = r[0].strip().upper(); d = horodate(r[hd['Date']]) if 'Date' in hd else horodate(r[1])
            if ab not in S:
                if num(r[hd['tre200s0']]) is not None: hors.append(ab)
                continue
            v = ch_valeurs(hd, r)
            if v['p'] is None and 'prestas0' in hd: v['p'] = qff(num(r[hd['prestas0']]), S[ab][3], v['t'])
            n += ajoute(E, 'ch:' + ab, d, v, now)
        dg['lignes'] = len(rows); dg['ajoutes'] = n
        if hors: dg['sans_metadonnees'] = hors[:20]
        if et: E['etag']['ch'] = et
    else: dg['erreurs'].append(f'VQHA80.csv : HTTP {c}')
    # trous de la journée (passages manqués) : fichier « now » de la station, au plus 20 par passage, une fois par heure et par station
    if EX: return
    a = fenetre(now); att = lambda der: int((der - a).total_seconds() // 600)
    cand = []
    for ab in S:
        k = 'ch:' + ab; st = E['st'].get(k, {}); V = st.get('v') or {}
        if not V: continue
        der = max(DI(x) for x in V)
        if (now - der).total_seconds() > 3 * 3600: continue
        n = sum(1 for x in V if a < DI(x) <= der); manque = att(der) - n
        if manque > 0 and time.time() - st.get('rep', 0) > 3600: cand.append((-manque, ab))
    rep = 0
    for _, ab in sorted(cand)[:20]:
        if reste() < 25: break
        st = E['st']['ch:' + ab]; st['rep'] = time.time()
        c, b, _ = lit(CH_TNOW.format(a=ab.lower()), 'ch_tnow', timeout=15)
        if c != 200 or not b: dg['erreurs'].append(f'{ab} t_now : HTTP {c}'); continue
        hd, rows = ch_table(b)
        if not hd: continue
        cd = hd.get('reference_timestamp', 1)
        for r in rows:
            v = ch_valeurs(hd, r)
            if v['p'] is None and 'prestas0' in hd: v['p'] = qff(num(r[hd['prestas0']]), st['z'], v['t'])
            ajoute(E, 'ch:' + ab, horodate(r[cd]), v, now)
        rep += 1
    if cand: dg['trous'] = {'stations': len(cand), 'rebouchées': rep}

# ------------------------------------------------------------------ Belgique
def wfs(url, cle, couche, cql=None, champs=None):
    p = {'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': couche, 'outputFormat': 'application/json'}
    if cql: p['cql_filter'] = cql
    if champs: p['propertyName'] = ','.join(champs)
    c, b, _ = lit(url, cle, params=p, timeout=25)
    if c == 200 and b:
        try:
            j = json.loads(b)
            if isinstance(j, dict) and isinstance(j.get('features'), list): return c, j['features']
        except ValueError: pass
        return -1, None    # réponse lue mais pas du GeoJSON (message d'erreur du serveur)
    return c, None

def be_stations(E, url, cle, couche, dg, nom):
    M = E['meta'].get(nom) or {}
    if not M.get('s') or (time.time() - M.get('lu', 0)) > 86400:
        c, F = wfs(url, cle, couche)
        dg['stations_http'] = c
        if F:
            S = {}
            for f in F:
                p = f.get('properties') or {}; g = (f.get('geometry') or {}).get('coordinates') or []
                if p.get('date_end'): continue    # station fermée
                try: code = str(int(p['code']))
                except (KeyError, TypeError, ValueError): continue
                la, lo = (num(p.get('latitude')), num(p.get('longitude'))) if p.get('latitude') is not None else ((num(g[1]), num(g[0])) if len(g) >= 2 else (None, None))
                z = num(p.get('altitude'))
                if la is None or lo is None: continue
                if la < 20 < lo: la, lo = lo, la    # axes inversés (WFS 2.0 et EPSG:4326) : la Belgique est vers 50 N, 4 E
                S[code] = [joli(p.get('name') or code), round(la, 4), round(lo, 4), None if z is None else round(z)]
            if S: E['meta'][nom] = M = {'s': S, 'lu': time.time(), 'champs': sorted((F[0].get('properties') or {}).keys())[:30]}
    return M.get('s') or {}

def belgique(E, now, dg):
    da, ds = dg.setdefault('aws', {'erreurs': []}), dg.setdefault('synop', {'erreurs': []})
    SA = be_stations(E, BE_AWS, 'be_aws_st', 'aws:aws_station', da, 'be_aws')
    if not SA: da['erreurs'].append('pas de liste des stations')
    for c_, m in SA.items():
        if m[3] is None: continue
        E['st'].setdefault('be:' + c_, {}).update(n=m[0], la=m[1], lo=m[2], z=m[3], r=10)
    if SA:
        # seulement ce qui manque encore : depuis le relevé le plus ancien parmi les derniers de chaque station (moins de 3 h), 20 min de marge
        a = fenetre(now); ders = []
        for c_ in SA:
            V = E['st'].get('be:' + c_, {}).get('v') or {}
            if V:
                d = max(DI(x) for x in V)
                if (now - d).total_seconds() < 3 * 3600: ders.append(d)
        dep = max(a, min(ders) - dt.timedelta(minutes=20)) if ders else a
        CHP = ['code', 'timestamp', 'temp_dry_shelter_avg', 'humidity_rel_shelter_avg', 'wind_speed_10m', 'wind_direction', 'wind_gusts_speed', 'precip_quantity', 'pressure']
        cql = f"timestamp >= {dep.strftime('%Y-%m-%dT%H:%M:%SZ')}"   # même forme que la bibliothèque wetterdienst (testée sur ce service)
        c, F = wfs(BE_AWS, 'be_aws', 'aws:aws_10min', cql, CHP)
        if F is None: c, F = wfs(BE_AWS, 'be_aws', 'aws:aws_10min', cql)   # sans la liste des champs, au cas où un nom aurait changé
        da['http'] = c; da['depuis'] = iso(dep)
        if F is not None:
            n = 0
            for f in F:
                p = f.get('properties') or {}
                try: code = str(int(p['code']))
                except (KeyError, TypeError, ValueError): continue
                m = SA.get(code)
                if not m or m[3] is None: continue
                t = num(p.get('temp_dry_shelter_avg'))
                v = dict(t=t, u=num(p.get('humidity_rel_shelter_avg')), ff=num(p.get('wind_speed_10m')), dd=num(p.get('wind_direction')),
                         g=num(p.get('wind_gusts_speed')), rr=num(p.get('precip_quantity')), p=qff(num(p.get('pressure')), m[3], t))
                n += ajoute(E, 'be:' + code, horodate(str(p.get('timestamp', ''))[:19] + 'Z' if p.get('timestamp') else ''), v, now)
            da['releves'] = len(F); da['ajoutes'] = n
            # contrôle de la pression (« pressure » : à l'altitude de la station d'après la documentation) : valeurs brutes de quelques stations et leur altitude
            vus = {}
            for f in F:
                p = f.get('properties') or {}; c_ = str(p.get('code'))
                if c_ in SA and p.get('pressure') is not None: vus[c_] = [SA[c_][0], SA[c_][3], p.get('pressure')]
            da['pression_brute'] = sorted(vus.values(), key=lambda x: x[1] or 0)[::max(1, len(vus) // 5)][:6]
            if F: da['champs'] = sorted((F[0].get('properties') or {}).keys())[:30]
        else: da['erreurs'].append(f'aws_10min : HTTP {c}')
    # synoptiques (horaires) : une lecture toutes les 15 min au plus, seulement les stations qui ne sont pas des stations automatiques
    if time.time() - E['lu'].get('be_syn', 0) < 15 * 60 and not EX: ds['note'] = 'lu il y a moins de 15 min'; return
    E['lu']['be_syn'] = time.time()
    SS = be_stations(E, BE_SYN, 'be_syn_st', 'synop:synop_station', ds, 'be_syn')
    if not SS: ds['erreurs'].append('pas de liste des stations'); return
    proche = lambda la, lo: any(math.hypot((la - m[1]) * 111.2, (lo - m[2]) * 73) < 2 for m in SA.values())
    garde = {c_: m for c_, m in SS.items() if c_ not in SA and m[3] is not None and not proche(m[1], m[2])}
    ds['stations_gardees'] = len(garde); ds['sans_altitude'] = sum(1 for m in SS.values() if m[3] is None)
    for c_, m in garde.items(): E['st'].setdefault('be:' + c_, {}).update(n=m[0], la=m[1], lo=m[2], z=m[3], r=60)
    if not garde: return
    c, F = wfs(BE_SYN, 'be_syn', 'synop:synop_data', f"timestamp >= {(now - dt.timedelta(hours=4)).strftime('%Y-%m-%dT%H:%M:%SZ')}")
    ds['http'] = c
    if F is None: ds['erreurs'].append(f'synop_data : HTTP {c}'); return
    n, unites = 0, {}
    for f in F:
        p = f.get('properties') or {}
        try: code = str(int(p['code']))
        except (KeyError, TypeError, ValueError): continue
        if code not in garde: continue
        # vent : seulement si son unité est dite (code SYNOP iw : 0 ou 1 = m/s, 3 ou 4 = nœuds)
        u_ = str(p.get('wind_speed_unit', '')).strip().lower(); unites[u_] = unites.get(u_, 0) + 1
        fac = 1. if u_ in ('0', '1', '0.0', '1.0', 'm/s', 'mps') else .51444 if u_ in ('3', '4', '3.0', '4.0', 'kt', 'kts', 'knots') else None
        ff = num(p.get('wind_speed')); t = num(p.get('temp'))
        # « pressure » n'est prise pour la pression au niveau de la mer que si la pression à la station est donnée à part (sinon on ne sait pas laquelle c'est)
        pr = num(p.get('pressure')) if p.get('pressure_station_level') is not None else None
        v = dict(t=t, u=num(p.get('humidity_relative')), ff=None if fac is None or ff is None else ff * fac, dd=num(p.get('wind_direction')) if fac is not None else None,
                 p=pr if pr is not None and 900 < pr < 1100 else None)
        n += ajoute(E, 'be:' + code, horodate(str(p.get('timestamp', ''))[:19] + 'Z' if p.get('timestamp') else ''), v, now)
    ds['releves'] = len(F); ds['ajoutes'] = n; ds['unites_vent'] = unites
    if F: ds['champs'] = sorted((F[0].get('properties') or {}).keys())[:40]

# ------------------------------------------------------------------ Luxembourg
DIRS = {'n': 0, 'nne': 22.5, 'ne': 45, 'ene': 67.5, 'e': 90, 'ese': 112.5, 'se': 135, 'sse': 157.5, 's': 180, 'ssw': 202.5, 'sw': 225, 'wsw': 247.5,
        'w': 270, 'wnw': 292.5, 'nw': 315, 'nnw': 337.5}
def direction(txt):
    """Direction du vent écrite (« Sud-Ouest », « south-west », « Nordwest », « SW ») -> degrés ; « variable » ou inconnue -> None."""
    s = (txt or '').strip().lower()
    if not s or 'var' in s: return None
    for a, b in (('ouest', 'w'), ('west', 'w'), ('north', 'n'), ('nord', 'n'), ('south', 's'), ('süd', 's'), ('sud', 's'), ('east', 'e'), ('ost', 'e'), ('est', 'e'), ('o', 'w')):
        s = s.replace(a, b)
    s = re.sub(r'[^nesw]', '', s)
    return DIRS.get(s)

def luxembourg(E, now, dg):
    if time.time() - E['lu'].get('lu', 0) < 10 * 60 and not EX: dg['note'] = 'lu il y a moins de 10 min'; return
    E['lu']['lu'] = time.time()
    c, b, _ = lit(LU_URL, 'lu', timeout=15, maxo=200_000)
    dg['http'] = c
    if c != 200 or not b: dg['erreurs'].append(f'HTTP {c}'); return
    R = {}
    for r in csv_lignes(b):
        if len(r) >= 2 and r[0].strip(): R[r[0].strip().lower()] = (r[1].strip(), r[2].strip() if len(r) > 2 else '')
    dg['cles'] = sorted(R)[:30]
    cr = R.get('created', ('', ''))[0]; d = None
    for f in ('%d-%m-%Y %H:%M:%S', '%d-%m-%Y %H:%M', '%Y-%m-%d %H:%M:%S', '%d.%m.%Y %H:%M'):
        try: d = dt.datetime.strptime(cr, f); break
        except ValueError: pass
    if d is None: dg['erreurs'].append('heure illisible ' + repr(cr)[:40] + ' ; début du fichier : ' + repr(b[:300])); return
    try:
        from zoneinfo import ZoneInfo; d = d.replace(tzinfo=ZoneInfo('Europe/Luxembourg')).astimezone(dt.timezone.utc)
    except Exception: d = d.replace(tzinfo=dt.timezone.utc) - dt.timedelta(hours=1)
    d = d.replace(second=0, microsecond=0)
    val = lambda k: num(re.sub(r'[^\d.,\-]', '', R.get(k, ('', ''))[0]) or None)
    vis, vu = R.get('visibility', ('', ''))
    vv = None
    m = re.search(r'(\d+(?:[.,]\d+)?)', vis or '')
    if m:
        x = float(m.group(1).replace(',', '.')); un = (vu + ' ' + vis).lower()
        vv = int(round(x * 1000)) if 'km' in un else int(round(x)) if re.search(r'\bm\b', un) else None
    t = val('temp'); ff = val('wind_force'); g = val('wind_gusts')
    v = dict(t=t, u=val('humidity'), ff=None if ff is None else ff / 3.6, dd=direction(R.get('wind_direction_text', ('', ''))[0]) if ff and ff >= 2 else None,
             g=None if g is None else g / 3.6, p=val('pressure'))
    k, n_, la, lo, z = LU_ST
    E['st'].setdefault(k, {}).update(n=n_, la=la, lo=lo, z=z, r=30)
    ok = ajoute(E, k, d, v, now)
    if ok and vv is not None: E['st'][k].setdefault('vis', {})[iso(d)] = vv
    dg['releve'] = iso(d); dg['ajoute'] = ok

def asta(E, dg):
    """Réseau de l'ASTA (Luxembourg, CC0) : pas encore intégré ; toutes les 6 h, on relève seulement la forme du fichier GML pour l'intégrer plus tard."""
    if EX or time.time() - E['lu'].get('asta', 0) < 6 * 3600: return
    E['lu']['asta'] = time.time()
    c, b, _ = lit(ASTA_API, 'asta_api', timeout=15, maxo=500_000)
    dg['api_http'] = c
    try:
        j = json.loads(b); R = [r for r in j.get('resources', []) if 'gml' in (str(r.get('format', '')) + str(r.get('url', ''))).lower()]
        if not R: dg['note'] = 'pas de ressource GML'; return
        r = R[0]; dg['ressource'] = {k: r.get(k) for k in ('title', 'url', 'last_modified', 'filesize')}
        c, b, _ = lit(r['url'], 'asta_gml', timeout=20, maxo=3_000_000)
        dg['gml_http'] = c
        if c == 200 and b:
            s = b.decode('utf-8', 'replace'); dg['taille'] = len(b); dg['debut'] = s[:2500]
            dg['balises'] = {t: s.count('<' + t) for t in sorted(set(re.findall(r'<([A-Za-z0-9_]+:[A-Za-z0-9_]+)', s)))[:60]}
    except Exception as e: dg['erreur'] = repr(e)[:150]

# ------------------------------------------------------------------ Infoclimat (France)
IC_LISTE = 'https://www.data.gouv.fr/api/1/datasets/r/8a9e6a12-03f8-4056-861f-70b84136313e'   # liste publique des stations du réseau (GeoJSON : id, nom, altitude, licence)
IC_RELAIS = os.environ.get('INFOCLIMAT_RELAIS', 'https://releves.embelliemeteo.com/')
IC_PAS = 14 * 60                # secondes entre deux lectures

def ic_liste(E, dg):
    M = E['meta'].get('ic') or {}
    if not M.get('s') or time.time() - M.get('lu', 0) > 86400:
        c, b, _ = lit(IC_LISTE, 'ic_liste', timeout=30, maxo=20_000_000); dg['liste_http'] = c
        S = {}
        try: F = json.loads(b)['features'] if c == 200 and b else []
        except (ValueError, KeyError, TypeError): F = []
        act = [f['properties'].get('last_activity') or '' for f in F if isinstance(f.get('properties'), dict)]; der = max(act, default='')
        for f in F:
            try:
                q = f['properties']; lo, la = (float(x) for x in f['geometry']['coordinates'][:2]); z = num(q.get('elevation')); k = str(q['id'])
                if q.get('country') != 'FR' or q['license']['code'] not in (0, 1) or z is None or not (41 < la < 51.5 and -5.5 < lo < 10) or not re.fullmatch(r'[A-Za-z0-9_-]{2,20}', k): continue
                if (DI(der) - DI(q['last_activity'])).total_seconds() > 30 * 86400: continue
                S[k] = [re.sub(r'\s+', ' ', re.sub(r'^\[[^\]]*\][\s–-]*', '', str(q.get('name') or k))).strip(), round(la, 4), round(lo, 4), round(z)]
            except (KeyError, TypeError, ValueError): continue
        if len(S) >= 100: E['meta']['ic'] = M = {'s': S, 'lu': time.time()}
        else: dg['erreurs'].append(f'liste des stations illisible ({len(S)})')
    return M.get('s') or {}

def haut_soleil(la, lo, d):
    """Hauteur du soleil (degrés), à 1° près."""
    n = d.timetuple().tm_yday; h = d.hour + d.minute / 60 + lo / 15; de = math.radians(-23.44 * math.cos(2 * math.pi * (n + 10) / 365)); a = math.radians(la)
    return math.degrees(math.asin(math.sin(a) * math.sin(de) + math.cos(a) * math.cos(de) * math.cos(math.radians(15 * (h - 12)))))

def ic_tri(E, now, mf):
    """Pannes seulement. mf : relevés Météo-France du moment (obs.json). Écart aux stations voisines (3 au moins, 30 km, 300 m, 6,5 °C par km) :
    la nuit, il est mémorisé (moyenne mobile : l'effet du lieu) ; le jour, soleil à plus de 8°, un écart supérieur de 3 °C à celui de la nuit (5 °C si la nuit n'est pas encore connue) = abri chauffé."""
    F = [x for x in mf if x and len(x) > 5 and x[3] is not None and x[4] is not None and abs((now - DI(x[5])).total_seconds()) < 5400]; out = {}
    for k, st in E['st'].items():
        if not k.startswith('ic:'): continue
        st.pop('ecarte', None); V = {q: x for q, x in (st.get('v') or {}).items() if x and x[0] is not None}
        if not V: continue
        Q = sorted(V); q = Q[-1]; t = V[q][0]; d0 = DI(q)
        if (now - d0).total_seconds() > AGE_MAX: continue
        R = [x for x in Q if (d0 - DI(x)).total_seconds() <= 6 * 3600]
        if len(R) >= 8 and (d0 - DI(R[0])).total_seconds() >= 5.5 * 3600 and len({V[x][0] for x in R}) == 1: st['ecarte'] = 'bloquée'
        L = []
        for x in F:
            if abs(x[1] - st['la']) > .28 or abs(x[3] - st['z']) > 300: continue
            r = math.hypot((x[1] - st['la']) * 111.2, (x[2] - st['lo']) * 111.2 * math.cos(math.radians(st['la'])))
            if r < 30: L.append((1 / (3 + r + abs(x[3] - st['z']) / 20) ** 2, x[4] + .0065 * (x[3] - st['z']), x[7] if len(x) > 7 else None))
        if len(L) >= 3:
            e = t - sum(w * v for w, v, _ in L) / sum(w for w, _, _ in L); h = haut_soleil(st['la'], st['lo'], d0); n = st.get('en') or [0., 0]
            if h < -3: st['en'] = [round(n[0] + (e - n[0]) / min(n[1] + 1, 60), 2), n[1] + 1]
            elif h > 8 and e > (max(n[0], 0) + 3 if n[1] >= 6 else 5): st['ecarte'] = 'chauffée par le soleil'
            U = [u for _, _, u in L if u is not None]
            if len(U) >= 2 and V[q][1] is not None and min(abs(V[q][1] - u) for u in U) > 20 and abs(V[q][1] - sum(U) / len(U)) > 25: st['v'][q][1] = None   # hygromètre en panne (60 % quand toutes les voisines sont à 90)
        if st.get('ecarte'): out[st['n']] = st['ecarte']
    return out

def infoclimat(E, now, dg):
    cle = os.environ.get('INFOCLIMAT_CLE', '').strip()
    if not cle and not EX:
        dg['note'] = 'pas de clé'; return
    if time.time() - E['lu'].get('ic', 0) >= IC_PAS or EX:
        S = ic_liste(E, dg)
        if not S: return
        for k in [k for k in E['st'] if k.startswith('ic:') and k[3:] not in S]: del E['st'][k]
        for k, m in S.items(): E['st'].setdefault('ic:' + k, {}).update(n=m[0], la=m[1], lo=m[2], z=m[3], r=15)
        der = E['lu'].get('ic_ok', 0); dep = int(min(GARDE_H * 60, max(40, (time.time() - der) / 60 + 40))); ids = sorted(S); n = 0; dg['saut'] = 0
        a = (now - dt.timedelta(minutes=dep)); a = max(a, (now - dt.timedelta(days=1)).replace(hour=0, minute=0)); E['lu']['ic'] = time.time(); bon = 0
        import requests
        for i in range(0, len(ids), 50):
            if reste() < 20: dg['erreurs'].append('temps écoulé'); break
            try:
                if EX: c, j = 200, json.load(open(os.path.join(EX, 'ic.json')))
                else:
                    r = requests.post(IC_RELAIS, data={'cle': cle, 'stations': ','.join(ids[i:i + 50]), 'debut': f'{a:%Y-%m-%d}', 'fin': f'{now:%Y-%m-%d}', 'depuis': dep}, headers=UA, timeout=(8, 40)); c = r.status_code; j = r.json()
            except Exception as e: dg['erreurs'].append(type(e).__name__); c, j = 0, None    # jamais le texte de l'erreur : il pourrait contenir la demande
            if c != 200 or not isinstance((j or {}).get('h'), (dict, list)):
                dg['erreurs'].append(f'relais HTTP {c} ' + str((j or {}).get('erreur', ''))[:20])
                if len(dg['erreurs']) > 3: break
                continue
            bon += 1
            for k, L in (j['h'] if isinstance(j['h'], dict) else {}).items():
                st = E['st'].get('ic:' + k)
                if not st: continue
                for q in sorted(L):
                    try: d = dt.datetime.strptime(q[0][:16], '%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone.utc)
                    except ValueError: continue
                    V = st.get('v') or {}; p = [x for x in sorted(V)[-3:] if V[x][0] is not None and 0 < (d - DI(x)).total_seconds() <= 1800]
                    if q[1] is not None and p and abs(q[1] - V[p[-1]][0]) > 8: dg['saut'] += 1; continue
                    n += ajoute(E, 'ic:' + k, d, dict(t=q[1], u=q[2]), now)
            if not EX: time.sleep(.5)
        if bon: E['lu']['ic_ok'] = time.time()
        dg['ajoutes'] = n; dg['demandes'] = bon
    try: mf = json.load(open(OUT, encoding='utf-8')); vo = mf.get('voisins') or {}; mf = (mf.get('s') or [])[:vo.get('i0')]
    except Exception: mf = []
    dg['ecartees'] = ic_tri(E, now, mf)

# ------------------------------------------------------------------ assemblage
def releve_obs(k, st, now):
    """Dernier relevé d'une station au format de obs.json, s'il a moins de AGE_MAX."""
    V = st.get('v') or {}
    if not V or st.get('z') is None or st.get('la') is None or st.get('ecarte'): return None
    Q = [x for x in V if V[x] and V[x][0] is not None]
    if not Q: return None
    q = max(Q); d = DI(q)
    if (now - d).total_seconds() > AGE_MAX or d > now + dt.timedelta(minutes=15): return None
    t, u, ff, dd, g, rr, p = (V[q] + [None] * 7)[:7]
    if t is None: return None
    vis = (st.get('vis') or {}).get(q)
    r1 = lambda x: None if x is None else round(x, 1)
    x = [st['n'], st['la'], st['lo'], int(st['z']), round(t, 1), q, vis, None if u is None else int(round(u)), r1(ff),
         None if dd is None else int(round(dd)) % 360, r1(g), r1(rr), r1(p)]
    if k.startswith('ic:'): return x + ['ic']    # réseau Infoclimat : le site ne reprend sa température telle quelle qu'à altitude très proche
    while x[-1] is None: x.pop()
    return x

def main():
    now = maintenant().replace(second=0, microsecond=0)
    try: E = json.load(gzip.open(ETAT, 'rt', encoding='utf-8'))
    except Exception: E = {}
    for c in ('st', 'meta', 'etag', 'lu'): E.setdefault(c, {})
    dg = {'t': iso(now), 'exemples': bool(EX), 'ch': {'erreurs': []}, 'be': {}, 'lu': {'erreurs': []}, 'ic': {'erreurs': []}, 'asta': {}}
    for nom, f in (('ch', lambda: suisse(E, now, dg['ch'])), ('be', lambda: belgique(E, now, dg['be'])), ('lu', lambda: luxembourg(E, now, dg['lu'])), ('ic', lambda: infoclimat(E, now, dg['ic'])), ('asta', lambda: asta(E, dg['asta']))):
        try: f()
        except Exception as e: dg[nom].setdefault('erreurs', []).append('erreur : ' + repr(e)[:200])
    # ménage : séries de plus de GARDE_H heures, stations muettes depuis 3 jours
    lim = iso(now - dt.timedelta(hours=GARDE_H))
    for k in list(E['st']):
        st = E['st'][k]
        for c in ('v', 'vis'):
            if st.get(c): st[c] = {q: x for q, x in st[c].items() if q >= lim}
        if not st.get('v') and time.time() - st.get('vu', time.time()) > 3 * 86400: del E['st'][k]
        elif st.get('v'): st['vu'] = time.time()
    # obs.json : stations étrangères à jour, en fin de liste
    L, ids = [], []
    for k in sorted(E['st']):
        x = releve_obs(k, E['st'][k], now)
        if x: L.append(x); ids.append(k)
    par = {}
    for k in ids: par[k[:2]] = par.get(k[:2], 0) + 1
    dg['stations'] = par
    for p_ in ('ch', 'be', 'lu', 'ic'):
        der = [max(E['st'][k]['v']) for k in E['st'] if k.startswith(p_ + ':') and E['st'][k].get('v')]
        if der: dg[p_]['dernier'] = max(der); dg[p_]['age_min'] = round((now - DI(max(der))).total_seconds() / 60)
    try:
        o = json.load(open(OUT, encoding='utf-8'))
        s = o.get('s') or []; vo = o.get('voisins') or {}
        if isinstance(vo.get('i0'), int) and 0 <= vo['i0'] <= len(s): s = s[:vo['i0']]   # anciennes stations étrangères retirées
        o['s'] = s + L
        if L: o['voisins'] = {'i0': len(s), 'id': ids}
        else: o.pop('voisins', None)
        tmp = OUT + '.tmp'
        json.dump(o, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); os.replace(tmp, OUT)
        dg['obs_json'] = f'{len(s)} stations Météo-France + {len(L)} étrangères'
    except FileNotFoundError: dg['obs_json'] = 'pas de obs.json (relevés Météo-France absents) : rien ajouté'
    except Exception as e: dg['obs_json'] = 'non écrit : ' + repr(e)[:150]
    os.makedirs(D, exist_ok=True)
    with gzip.open(ETAT + '.tmp', 'wt', encoding='utf-8') as f: json.dump(E, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(ETAT + '.tmp', ETAT)
    dg['duree_s'] = round(time.time() - T0, 1)
    json.dump(dg, open(DIAG, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), default=str)
    err = {p_: (dg[p_].get('erreurs') or []) + (dg[p_].get('aws', {}).get('erreurs') or []) + (dg[p_].get('synop', {}).get('erreurs') or []) for p_ in ('ch', 'be', 'lu', 'ic')}
    print('stations voisines :', par or 'aucune', '|', dg['obs_json'], '|', {p_: dg[p_].get('age_min') for p_ in ('ch', 'be', 'lu', 'ic')}, 'min',
          '| erreurs :', {p_: e[:2] for p_, e in err.items() if e} or 'aucune', '|', dg['duree_s'], 's')

if __name__ == '__main__':
    try: main()
    except Exception as e: print('stations voisines non mises à jour :', repr(e)[:200])
    sys.exit(0)
