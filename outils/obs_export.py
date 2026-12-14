"""Dernier relevé de température de chaque station Météo-France -> sortie/obs.json (page d'essai).
Format : {"t": iso du relevé le plus récent, "s": [[nom, lat, lon, alt, t °C, iso du relevé, (visibilité m, humidité %, vent m/s)], ...]} (seulement si la station les mesure ; visibilité null si seule l'humidité est mesurée)
Ne fait jamais échouer le workflow : en cas de souci, on reprend le fichier précédent."""
import csv, datetime as dt, gzip, io, json, os, re, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nomsta

OUT, PREC = 'sortie', 'precedent'
PETITS = {'de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'aux', 'au', 'lès', 'les'}

def joli(n):
    """« NANTES-BOUGUENAIS » -> « Nantes-Bouguenais », « ST GIRONS » -> « Saint-Girons », « L'HOSPITALET » -> « L'Hospitalet »."""
    n = re.sub(r'\s+', ' ', n.strip().lower())
    n = re.sub(r"\bste\b\.?", 'sainte', n); n = re.sub(r"\bst\b\.?", 'saint', n)
    parts = re.split(r"([\s\-])", n); out = []
    for i, w in enumerate(parts):
        if w in (' ', '-', ''): out.append(w); continue
        if i and w in PETITS: out.append(w); continue
        m = re.match(r"^([ld]')(.+)$", w)
        out.append((m.group(1) + m.group(2).capitalize()) if m and i else (m.group(1).upper() + m.group(2).capitalize()) if m else w.capitalize())
    s = ''.join(out)
    s = re.sub(r'\b(Saint|Sainte) (\w)', lambda m: m.group(1) + '-' + m.group(2).upper(), s)
    return s[:1].upper() + s[1:]

def stations():
    """Nom et altitude par identifiant de station (liste DPObs, ou la copie gardée au run précédent)."""
    if not os.path.exists('obs/stations.csv') and os.environ.get('METEOFRANCE_CLE'):   # la liste n'a pas pu être lue pendant la collecte : on réessaie
        import requests, time
        for essai in range(3):
            try:
                r = requests.get('https://public-api.meteofrance.fr/public/DPObs/v2/liste-stations', headers={'apikey': os.environ['METEOFRANCE_CLE'], 'accept': '*/*'}, timeout=60)
                if r.ok and len(r.content) > 1000: os.makedirs('obs', exist_ok=True); open('obs/stations.csv', 'wb').write(r.content); break
            except Exception: pass
            time.sleep(15)
    for f in ('obs/stations.csv', f'{PREC}/stations.csv'):
        if not os.path.exists(f) or os.path.getsize(f) < 1000: continue
        txt = open(f, 'rb').read().decode('utf-8', 'replace')
        r = list(csv.reader(io.StringIO(txt), delimiter=';'))
        if len(r) < 100: continue
        os.makedirs(OUT, exist_ok=True)
        if f != f'{OUT}/stations.csv': shutil.copy(f, f'{OUT}/stations.csv')   # gardée pour le prochain run
        S = {}
        for x in r[1:]:
            if len(x) < 6: continue
            try: S[x[0].strip()] = (x[2], float(x[5]) if x[5].strip() else None)
            except ValueError: pass
        return S
    return {}

def communes(): return nomsta.communes()


def plus(x):
    """Valeurs facultatives d'un relevé, pour le brouillard : [visibilité m, humidité %, vent moyen m/s], sans les dernières absentes
    (une station sans rien de tout ça garde 6 valeurs, comme avant ; visibilité absente mais humidité présente : null à sa place)."""
    def num(k, f):
        try: return None if x.get(k) is None else f(float(x[k]))
        except (TypeError, ValueError): return None
    v = [num('vv', int), num('u', lambda a: int(round(a))), num('ff', lambda a: round(a, 1))]
    while v and v[-1] is None: v.pop()
    return v

def main():
    now = dt.datetime.now(dt.timezone.utc)
    L = json.load(gzip.open('obs/dernieres.json.gz', 'rt'))
    der = {}
    for x in L:
        if x.get('t') is None or x.get('lat') is None or not x.get('validity_time'): continue
        k = str(x['geo_id_insee'])
        if k not in der or x['validity_time'] > der[k]['validity_time']: der[k] = x
    S, C = stations(), communes()
    out, tmax = [], None
    for k, x in der.items():
        v = dt.datetime.fromisoformat(x['validity_time'].replace('Z', '+00:00'))
        if (now - v).total_seconds() > 3 * 3600: continue
        brut, alt = S.get(k, (None, None))
        if nomsta.exclue(brut): continue
        nom = nomsta.nom_station(brut, k, C) if brut else nomsta.commune_de(k, C)   # l'identifiant commence par le code INSEE de la commune
        if not nom: continue
        out.append([nom, round(float(x['lat']), 4), round(float(x['lon']), 4), None if alt is None else round(alt), round(float(x['t']) - 273.15, 1), v.strftime('%Y-%m-%dT%H:%MZ')] + plus(x))   # 7e à 9e valeurs : visibilité (m), humidité (%), vent moyen (m/s), si la station les mesure (brouillard)
        tmax = max(tmax or v, v)
    if len(out) < 50: raise RuntimeError(f'trop peu de stations récentes ({len(out)})')
    out.sort(key=lambda s: s[0])
    os.makedirs(OUT, exist_ok=True)
    json.dump({'t': tmax.strftime('%Y-%m-%dT%H:%MZ'), 's': out}, open(f'{OUT}/obs.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('relevés exportés :', len(out), 'stations,', sum(s[3] is not None for s in out), 'avec altitude, dernier', tmax)

if __name__ == '__main__':
    try: main()
    except Exception as e:
        print('relevés non exportés :', repr(e)[:200])
        for f in ('obs.json', 'stations.csv'):
            if os.path.exists(f'{PREC}/{f}') and not os.path.exists(f'{OUT}/{f}'):
                os.makedirs(OUT, exist_ok=True); shutil.copy(f'{PREC}/{f}', f'{OUT}/{f}'); print('repris du run précédent :', f)
    sys.exit(0)
