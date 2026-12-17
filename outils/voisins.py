"""Belgique, Suisse, Luxembourg : communes, localités, sommets, cols et stations de ski -> sortie/voisins/ (à lancer sur une machine
GitHub Actions, workflow « Voisins (Belgique, Suisse, Luxembourg) » de la branche main ; ce poste n'a pas accès à ces sources).

Sources (licences relevées le 17/12/2026) :
  Belgique   communes : Statbel, population par commune (fichier TF_SOC_POP_STRUCT_<année>, licence Open Data de Statbel, mention de la source)
             si le site de Statbel ne répond pas (il protège ses fichiers par un test anti-robot) : Wikidata (CC0), dont les chiffres viennent de Statbel ;
             coordonnées, codes postaux, noms français, néerlandais et allemand : Wikidata (CC0), par le code INS (P1567)
  Suisse     communes, NPA, localités et leurs coordonnées : swisstopo, Répertoire officiel des localités (« Open use. Must provide the source »,
             source : Office fédéral de topographie swisstopo) ; population : swisstopo swissBOUNDARIES3D (même licence, chiffres de l'OFS),
             à défaut Wikidata (CC0) ; noms français des communes (Bâle, Zurich, Coire…) : Wikidata (CC0), par le numéro OFS (P771)
  Luxembourg communes et population : Registre national des personnes physiques, population par commune (CTIE, data.public.lu, CC0) ;
             coordonnées et codes postaux : Wikidata (CC0)
  Localités  Suisse : swisstopo (ci-dessus) ; Belgique, Luxembourg et compléments suisses : OpenStreetMap (ODbL), lieux « town », « village »
             et « hamlet » (villages et lieux-dits habités) ; jamais les quartiers (suburb, quarter, neighbourhood, ni une localité collée à une ville)
  Montagne   sommets, cols, stations de ski : OpenStreetMap (ODbL), mêmes règles que outils/sommets.py
  Overpass   outils/overpass_cache.py : réponses vides ou tronquées refusées ; en cas de panne, dernière copie gardée de la même requête
             (dossier cache_overpass/ de la branche voisins-donnees), avec un avertissement dans sources.json ; échec seulement sans copie
  Altitude   tuiles de relief Terrarium (Mapzen, AWS Open Data), comme outils/altitudes.py (communes) et outils/sommets.py (sommets)

Règles :
  - rien n'est inventé : une commune sans coordonnées dans aucune source est laissée de côté (et comptée dans le journal) ;
  - grille de prévision inchangée (collecte.py : longitude -12,6 à 9,9°, latitude jusqu'à 51,5°) : un lieu hors de la grille n'est pas gardé ;
  - format de communes.json : [nom, identifiant, « département », lat, lon, population, altitude, [autres noms], [codes postaux], parent]
      identifiant : code pays + code officiel (BE92094 = Namur, code INS ; CH6621 = Genève, numéro OFS ; LU + nom) ; localités : BEN<n° OSM>,
      CHL<NPA><chiffre complémentaire>, LUN<n° OSM> — jamais de collision avec un code INSEE (qui commence toujours par un chiffre) ;
      « département » : BE-xxx (province, code ISO 3166-2), CH-xx (canton), LU ; parent : identifiant de la commune d'une localité (sinon absent) ;
  - format de sommets.json : celui de sommets.py, avec le canton ou la province en 6e valeur.

Sorties (sortie/voisins/) :
  communes_voisins.json  communes puis localités, dans l'ordre où elles seront ajoutées à la fin de site/communes.json
  sommets_voisins.json   sommets, cols, stations à ajouter à la fin de site/sommets.json (sans ceux qui y sont déjà)
  deja_en_france.json    lieux de site/sommets.json qui sont en fait en Belgique, en Suisse ou au Luxembourg (rangés dans un département français
                         par la règle des 9 km de l'ancien sommets.py) : outils/voisins_integrer.py les déplace (bon canton), ancienne adresse redirigée
  sources.json           sources, licences, dates, comptes et avertissements
"""
import csv, io, json, math, os, re, sys, time, unicodedata, zipfile
from collections import defaultdict, Counter
import numpy as np, requests

OUT = os.path.join('sortie', 'voisins'); os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'EmbellieMeteo/1.0 (donnees ouvertes ; github.com)'}
JOURNAL = {'sources': {}, 'avertissements': [], 'comptes': {}}
ANNEE = time.gmtime().tm_year
SEUIL_SOMMET = 1000   # sommets d'au moins 1 000 m (décision de Raph, 17/12 ; avant 1 500 m), comme outils/sommets.py
# Belgique et Luxembourg : aucun sommet n'atteint 1 000 m ; à partir de 550 m, leurs points culminants (signal de Botrange 694 m, Kneiff 560 m)
# et les autres sommets de l'Ardenne et des Hautes Fagnes sont cherchables (relevé sur le premier téléchargement du 17/12 : « Botrange » ne donnait rien)
SEUIL_PAYS = {'BE': 550, 'LU': 550}
# population totale vraisemblable des communes gardées (relevé du 17/12/2026 : Belgique 11,87 millions, Suisse 9,11 millions sans les 14 communes de
# l'Engadine hors de la grille, Luxembourg 0,70 million) ; en dehors : avertissement (mode complet), populations non remplacées (mode population).
# Aurait arrêté l'erreur du premier téléchargement (une seule colonne du fichier RNPP : 0,28 million pour le Luxembourg).
POP_PLAUSIBLE = {'BE': (10.5e6, 13.5e6), 'CH': (8e6, 10.5e6), 'LU': (.55e6, .95e6)}
# grille de prévision de collecte.py (W, H = 2250, 1406, 100 pixels par degré, Mercator) : 2 pixels de marge
LON_MAX, LAT_MAX = -12.6 + 2250 / 100 - .02, 51.5 - .02


def dit(*a):
    print(*a, flush=True)


def avert(m):
    dit('ATTENTION :', m); JOURNAL['avertissements'].append(m)


def source(cle, **kw):
    JOURNAL['sources'][cle] = kw; dit('source', cle, ':', kw.get('nom'), '|', kw.get('url', ''), '|', kw.get('licence', ''))


def get(url, essais=4, **kw):
    kw.setdefault('timeout', 120); kw.setdefault('headers', UA)
    for k in range(essais):
        try:
            r = requests.get(url, **kw); r.raise_for_status(); return r
        except Exception as e:
            dit('  essai', k + 1, url[:120], repr(e)[:160]); time.sleep(5 * (k + 1))
    raise RuntimeError('injoignable : ' + url)


def slug(s):
    s = s.replace('œ', 'oe').replace('Œ', 'Oe').replace('æ', 'ae').replace('ß', 'ss')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c)).lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def km(a, b, c, d):
    return 6371 * math.hypot(math.radians(d - b) * math.cos(math.radians((a + c) / 2)), math.radians(c - a))


def dans_grille(la, lo):
    return la is not None and lo is not None and 37.6 < la < LAT_MAX and -12.5 < lo < LON_MAX


# ------------------------------------------------------------------ Wikidata (CC0)
def sparql(q, nom):
    for k in range(5):
        try:
            r = requests.post('https://query.wikidata.org/sparql', data={'query': q}, headers={**UA, 'Accept': 'application/sparql-results+json'}, timeout=300)
            r.raise_for_status(); L = r.json()['results']['bindings']; dit('wikidata', nom, ':', len(L), 'lignes'); return L
        except Exception as e:
            dit('  wikidata', nom, 'essai', k + 1, repr(e)[:160]); time.sleep(20 * (k + 1))
    avert(f'Wikidata injoignable ({nom})'); return []


def v(b, k):
    x = b.get(k); return x['value'] if x else None


def point(wkt):
    m = re.match(r'Point\(([-\d.eE]+) ([-\d.eE]+)\)', wkt or '')
    return (float(m.group(2)), float(m.group(1))) if m else (None, None)


def wikidata_communes(prop, code_ok, langues, classe=None, pays=None):
    """Communes de Wikidata par leur code officiel (prop) : {code: {labels, coord, pop, date_pop, cps}} ; communes dissoutes (P576) exclues."""
    lab = ' '.join(f'OPTIONAL {{ ?item rdfs:label ?l_{l} FILTER(lang(?l_{l}) = "{l}") }}' for l in langues)
    filtre = (f'?item wdt:P31 wd:{classe} .' if classe else '') + (f'?item wdt:P17 wd:{pays} .' if pays else '')
    base = sparql(f'''SELECT ?item ?code ?coord {' '.join('?l_' + l for l in langues)} WHERE {{
      ?item wdt:{prop} ?code . {filtre} FILTER NOT EXISTS {{ ?item wdt:P576 ?fin }}
      OPTIONAL {{ ?item wdt:P625 ?coord }} {lab} }}''', prop + ' base')
    D = {}
    for b in base:
        c = v(b, 'code')
        if not c or not code_ok(c): continue
        e = D.setdefault(c, {'item': v(b, 'item'), 'labels': {}, 'coord': None, 'pop': None, 'date_pop': '', 'cps': set()})
        for l in langues:
            if v(b, 'l_' + l): e['labels'][l] = v(b, 'l_' + l)
        if not e['coord'] and v(b, 'coord'): e['coord'] = point(v(b, 'coord'))
    pops = sparql(f'''SELECT ?code ?pop ?date WHERE {{ ?item wdt:{prop} ?code . {filtre} FILTER NOT EXISTS {{ ?item wdt:P576 ?fin }}
      ?item p:P1082 ?s . ?s ps:P1082 ?pop . OPTIONAL {{ ?s pq:P585 ?date }} }}''', prop + ' population')
    for b in pops:
        e = D.get(v(b, 'code'))
        if not e: continue
        d = v(b, 'date') or ''
        if e['pop'] is None or d > e['date_pop']: e['pop'], e['date_pop'] = int(float(v(b, 'pop'))), d
    cps = sparql(f'''SELECT ?code ?cp WHERE {{ ?item wdt:{prop} ?code . {filtre} FILTER NOT EXISTS {{ ?item wdt:P576 ?fin }} ?item wdt:P281 ?cp }}''', prop + ' codes postaux')
    for b in cps:
        e = D.get(v(b, 'code'))
        if e:
            for x in re.findall(r'\b\d{4}\b', v(b, 'cp') or ''): e['cps'].add(x)
    return D


# ------------------------------------------------------------------ Belgique
PROV_BE = [('21', 'BE-BRU'), ('23', 'BE-VBR'), ('24', 'BE-VBR'), ('25', 'BE-WBR'), ('1', 'BE-VAN'), ('3', 'BE-VWV'), ('4', 'BE-VOV'), ('5', 'BE-WHT'),
           ('6', 'BE-WLG'), ('7', 'BE-VLI'), ('8', 'BE-WLX'), ('9', 'BE-WNA')]


def prov_be(nis):
    """Province d'après le code INS de la commune (structure officielle de la REFNIS : arrondissement = 2 premiers chiffres)."""
    for p, d in PROV_BE:
        if nis.startswith(p): return d
    return None


def statbel_population():
    """{code INS: (population, nom FR, nom NL)} d'après le fichier officiel de Statbel, ou {} s'il est injoignable."""
    dossier = 'bevolking%20naar%20woonplaats%2C%20nationaliteit%20burgelijke%20staat%20%2C%20leeftijd%20en%20geslacht'
    for a in range(ANNEE, ANNEE - 4, -1):
        for u in (f'https://statbel.fgov.be/sites/default/files/files/opendata/{dossier}/TF_SOC_POP_STRUCT_{a}.zip',
                  f'https://statbel.fgov.be/sites/default/files/files/opendata/bevolking/TF_SOC_POP_STRUCT_{a}.zip'):
            try:
                r = requests.get(u, headers=UA, timeout=120)
                if r.status_code != 200 or r.content[:2] != b'PK': dit('statbel', a, r.status_code, r.headers.get('content-type'), '(pas un fichier zip)'); continue
                z = zipfile.ZipFile(io.BytesIO(r.content)); f = next(n for n in z.namelist() if n.lower().endswith(('.txt', '.csv')))
                t = z.read(f).decode('utf-8-sig', errors='replace'); sep = '|' if t.count('|') > t.count(';') else ';'
                R = csv.DictReader(io.StringIO(t), delimiter=sep); P = {}
                for row in R:
                    row = {k.strip().upper(): (x or '').strip() for k, x in row.items() if k}
                    c = row.get('CD_REFNIS'); n = row.get('MS_POPULATION') or row.get('MS_POP')
                    if not c or not n: continue
                    p = P.setdefault(c.zfill(5), [0, row.get('TX_DESCR_FR') or row.get('TX_DESCR_FR_FR'), row.get('TX_DESCR_NL')]); p[0] += int(float(n))
                if len(P) > 500:
                    source('be_population', nom=f'Statbel, population par lieu de résidence au 1er janvier {a} (TF_SOC_POP_STRUCT_{a})', url=u,
                           licence='Licence Open Data de Statbel (réutilisation libre, mention de la source : Statbel)', communes=len(P))
                    return {k: tuple(x) for k, x in P.items()}
                dit('statbel', a, 'fichier lu mais', len(P), 'communes seulement')
            except Exception as e:
                dit('statbel', a, repr(e)[:160])
    avert('Statbel injoignable (test anti-robot ?) : population des communes belges reprise de Wikidata (chiffres de Statbel, datés dans sources.json)')
    return {}


def code_commune_be(c):
    # codes INS des communes : 5 chiffres ; arrondissements (xx000), provinces (10000, 20001…) et régions exclus
    return re.fullmatch(r'\d{5}', c) is not None and not c.endswith('000') and c not in ('20001', '20002')


def wikidata_classe(prop, ok, langues, classe, mini):
    """Communes de la classe officielle (municipality of Belgium, of Switzerland) ; s'il en manque, complétées sans le filtre de classe."""
    W = wikidata_communes(prop, ok, langues, classe=classe)
    if len(W) < mini:
        avert(f'Wikidata {prop} : {len(W)} communes avec la classe {classe} seulement, complétées sans ce filtre')
        for k, x in wikidata_communes(prop, ok, langues).items(): W.setdefault(k, x)
    return W


def belgique():
    W = wikidata_classe('P1567', code_commune_be, ['fr', 'nl', 'de'], 'Q493522', 550)
    source('be_wikidata', nom='Wikidata, communes de Belgique (code INS P1567) : coordonnées, codes postaux, noms fr/nl/de, population de repli',
           url='https://query.wikidata.org/', licence='CC0 1.0', communes=len(W))
    S = statbel_population()
    codes = sorted(set(S) | set(W)) if S else sorted(W)
    if S:
        manque = sorted(set(S) - set(W))
        if manque: avert(f'{len(manque)} communes de Statbel absentes de Wikidata (sans coordonnées, laissées de côté) : {manque[:20]}')
        codes = sorted(S)
    L, sans = [], []
    for c in codes:
        w = W.get(c) or {'labels': {}, 'coord': None, 'pop': None, 'cps': set(), 'date_pop': ''}
        la, lo = w['coord'] or (None, None)
        if la is None: sans.append(c); continue
        fr = (S.get(c) or (0, None, None))[1] or w['labels'].get('fr') or w['labels'].get('nl') or w['labels'].get('de')
        nl = (S.get(c) or (0, None, None))[2] or w['labels'].get('nl')
        autres = [x for x in dict.fromkeys([nl, w['labels'].get('de'), w['labels'].get('fr')]) if x and x != fr]
        pop = (S.get(c) or (None,))[0] if S else w['pop']
        cps = sorted(w['cps'])
        L.append(dict(nom=fr, id='BE' + c, dep=prov_be(c), la=la, lo=lo, pop=pop or 0, autres=autres, cps=cps, date_pop=w.get('date_pop', '')))
    if sans: avert(f'Belgique : {len(sans)} communes sans coordonnées, laissées de côté : {sans[:20]}')
    if not S and L:
        ds = Counter((x['date_pop'] or '')[:4] for x in L); JOURNAL['comptes']['be_population_annees_wikidata'] = dict(ds)
    sans_cp = [x['nom'] for x in L if not x['cps']]
    if sans_cp: avert(f'Belgique : {len(sans_cp)} communes sans code postal dans Wikidata (adresse sans code) : {sans_cp[:15]}')
    return L


# ------------------------------------------------------------------ Suisse
def lit_csv_zip(b):
    z = zipfile.ZipFile(io.BytesIO(b)); f = next(n for n in z.namelist() if n.lower().endswith('.csv'))
    t = z.read(f)
    for enc in ('utf-8-sig', 'latin-1'):
        try: t = t.decode(enc); break
        except UnicodeDecodeError: pass
    sep = ';' if t[:2000].count(';') > t[:2000].count(',') else ','
    return list(csv.DictReader(io.StringIO(t), delimiter=sep)), f


def col(row, *noms):
    """Valeur d'une colonne cherchée par plusieurs noms possibles (casse et accents ignorés)."""
    k = {slug(x): x for x in row}
    for n in noms:
        if slug(n) in k: return (row[k[slug(n)]] or '').strip()
    return None


def suisse_population():
    """{numéro OFS: habitants} d'après swissBOUNDARIES3D (swisstopo), ou {}."""
    try:
        import dbfread
        it = get('https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissboundaries3d/items?limit=100').json().get('features', [])
        it.sort(key=lambda f: f.get('properties', {}).get('datetime') or f.get('id', ''), reverse=True)
        for f in it:
            a = [x['href'] for x in f.get('assets', {}).values() if x.get('href', '').endswith('.shp.zip')]
            if not a: continue
            u = a[0]; dit('swissBOUNDARIES3D :', u); b = get(u, timeout=600).content; z = zipfile.ZipFile(io.BytesIO(b))
            n = next((x for x in z.namelist() if re.search(r'HOHEITSGEBIET\.dbf$', x, re.I)), None)
            if not n: continue
            os.makedirs('tmp_sb3d', exist_ok=True); p = z.extract(n, 'tmp_sb3d'); P = {}
            for r in dbfread.DBF(p, encoding='utf-8', char_decode_errors='replace'):
                r = {k.upper(): x for k, x in r.items()}
                bfs, h = r.get('BFS_NUMMER'), r.get('EINWOHNERZ')
                if bfs and h: P[str(int(bfs))] = P.get(str(int(bfs)), 0) + int(h)
            if len(P) > 1500:
                source('ch_population', nom='swisstopo swissBOUNDARIES3D (habitants par commune, chiffres de l\'OFS), ' + f.get('id', ''), url=u,
                       licence='Open use. Must provide the source (Office fédéral de topographie swisstopo)', communes=len(P)); return P
    except Exception as e:
        dit('swissBOUNDARIES3D :', repr(e)[:200])
    avert('swissBOUNDARIES3D illisible : population des communes suisses reprise de Wikidata')
    return {}


def suisse():
    u = 'https://data.geo.admin.ch/ch.swisstopo-vd.ortschaftenverzeichnis_plz/ortschaftenverzeichnis_plz/ortschaftenverzeichnis_plz_4326.csv.zip'
    R, f = lit_csv_zip(get(u, timeout=300).content)
    dit('répertoire des localités :', f, len(R), 'lignes ; colonnes', list(R[0].keys()) if R else [])
    source('ch_localites', nom='swisstopo, Répertoire officiel des localités avec NPA (WGS 84), ' + f, url=u,
           licence='Open use. Must provide the source (Office fédéral de topographie swisstopo)', lignes=len(R))
    O = []
    for r in R:
        try:
            O.append(dict(loc=re.sub(r'\s+[A-Z]{2}$', '', col(r, 'Ortschaftsname', 'Localite', 'Ortschaft')), npa=col(r, 'PLZ4', 'PLZ', 'NPA'), zz=col(r, 'Zusatzziffer', 'Chiffre complementaire') or '0',
                          com=col(r, 'Gemeindename', 'Commune'), bfs=str(int(float(col(r, 'BFS-Nr', 'BFS_NR', 'No OFS')))), kt=col(r, 'Kantonskürzel', 'Kantonskuerzel', 'Canton'),
                          lo=float(col(r, 'E', 'Longitude').replace(',', '.')), la=float(col(r, 'N', 'Latitude').replace(',', '.')),
                          part=float((col(r, 'Adressenanteil', 'Part d adresses') or '100').rstrip('%').replace(',', '.') or 0)))
        except Exception:
            continue
    # Liechtenstein : présent dans le répertoire suisse des localités, sans canton (« CH- » au premier téléchargement) ; hors du périmètre
    li = {o['com'] for o in O if not o['kt'] or o['kt'] == 'FL'}
    if li: dit('Liechtenstein laissé de côté :', len(li), 'communes', sorted(li)[:12])
    O = [o for o in O if o['kt'] and o['kt'] != 'FL']
    if len(O) < 3000: raise SystemExit(f'répertoire des localités suisses : {len(O)} lignes lues seulement, colonnes {list(R[0].keys()) if R else []}')
    if O and abs(O[0]['la']) > 90: raise SystemExit('coordonnées suisses en LV95, pas en degrés : mauvais fichier')
    W = wikidata_classe('P771', lambda c: re.fullmatch(r'\d{1,4}', c) is not None, ['fr', 'de', 'it', 'rm'], 'Q70208', 2000)
    source('ch_wikidata', nom='Wikidata, communes suisses (numéro OFS P771) : noms français, point du centre, population de repli',
           url='https://query.wikidata.org/', licence='CC0 1.0', communes=len(W))
    P = suisse_population()
    G = defaultdict(list)
    for o in O: G[o['bfs']].append(o)
    C = []; repli = []; repli_id = set()
    for bfs, L in G.items():
        nom = L[0]['com']; kt = Counter(o['kt'] for o in L).most_common(1)[0][0]; w = W.get(bfs, {'labels': {}, 'coord': None, 'pop': None})
        meme = [o for o in L if slug(o['loc']) == slug(re.sub(r'\s*\(.*\)$', '', nom))]
        if w.get('coord') and w['coord'][0] is not None and min(km(*w['coord'], o['la'], o['lo']) for o in L) < 8: la, lo = w['coord']   # centre (Wikidata), s'il est bien dans la commune
        else:
            o = max(meme or L, key=lambda o: o['part']); la, lo = o['la'], o['lo']
            if not meme: repli.append(nom); repli_id.add('CH' + bfs)
        cps = sorted({o['npa'] for o in (meme or L)}); cps += sorted({o['npa'] for o in L} - set(cps))
        fr = w['labels'].get('fr')
        aff = nom
        # nom français (Bâle, Zurich, Coire, Soleure…) : celui de Wikidata quand il diffère du nom officiel, sans parenthèses ni barre
        if fr and fr != nom and '(' not in nom and '(' not in fr and '/' not in fr and re.fullmatch(r"[\w\s'’.-]+", fr): aff = fr
        autres = [x for x in dict.fromkeys([nom] + [w['labels'].get(l) for l in ('de', 'it', 'rm', 'fr')] + nom.split('/')) if x and x.strip() and x.strip() != aff]
        pop = P.get(bfs) if P else None
        if pop is None: pop = w.get('pop')
        C.append(dict(nom=aff, id='CH' + bfs, dep='CH-' + kt, la=la, lo=lo, pop=pop or 0, autres=[x.strip() for x in autres], cps=cps))
    # localités qui ne portent pas le nom de leur commune (Verbier, Gstaad, Wengen…) : un lieu à part, à leur position (point officiel du répertoire)
    LOC = defaultdict(list)
    for o in O: LOC[(o['loc'], o['npa'], o['zz'])].append(o)
    nomc = {c['id'][2:]: c for c in C}; Lx = []
    for (loc, npa, zz), L in LOC.items():
        o = max(L, key=lambda o: o['part']); c = nomc.get(o['bfs'])
        if not c or slug(re.sub(r'\s*\(.*\)$', '', loc)) in {slug(re.sub(r'\s*\(.*\)$', '', x)) for x in [c['nom']] + c['autres']}: continue
        if re.search(r'\d', loc): continue   # « Lausanne 25 », cases postales
        if urbain(o['la'], o['lo'], C): continue   # quartiers de ville (Breganzona, Viganello à Lugano)
        Lx.append(dict(nom=loc, id=f'CHL{npa}{int(zz):02d}', dep=c['dep'], la=o['la'], lo=o['lo'], pop=0, autres=[], cps=[npa], parent=c['id']))
    if repli: avert(f'Suisse : {len(repli)} communes placées sur une de leurs localités (ni centre dans Wikidata, ni localité du même nom) : {repli[:30]}')
    # territoires sans commune (forêt domaniale « Staatswald Galm », territoire commun « Comunanza Cadenazzo/Monteceneri ») : un numéro OFS,
    # mais ni habitants, ni localité du même nom, ni centre dans Wikidata ; ce ne sont pas des lieux où l'on cherche la météo
    faux = {c['id'] for c in C if not c['pop'] and c['id'] in repli_id}
    if faux:
        avert(f'Suisse : {len(faux)} territoires sans habitants ni localité laissés de côté : {[c["nom"] for c in C if c["id"] in faux]}')
        C = [c for c in C if c['id'] not in faux]
        for x in Lx:   # localités rattachées à un de ces territoires : commune la plus proche
            if x['parent'] in faux:
                p = min(C, key=lambda c: km(x['la'], x['lo'], c['la'], c['lo'])); x['parent'], x['dep'] = p['id'], p['dep']
    sans_pop = sum(1 for c in C if not c['pop'])
    if sans_pop: avert(f'Suisse : {sans_pop} communes sans population')
    return C, Lx


# ------------------------------------------------------------------ Luxembourg
def luxembourg():
    api = 'https://data.public.lu/api/1/datasets/registre-national-des-personnes-physiques-rnpp-population-par-commune-population-per-municipality/'
    d = get(api).json(); res = [r for r in d.get('resources', []) if (r.get('format') or '').lower() == 'csv']
    res.sort(key=lambda r: r.get('last_modified') or r.get('created_at') or '', reverse=True)
    if not res: raise SystemExit('Luxembourg : aucun fichier CSV dans le jeu de données RNPP')
    u = res[0]['url']; t = get(u).content
    for enc in ('utf-8-sig', 'latin-1'):
        try: t = t.decode(enc); break
        except UnicodeDecodeError: pass
    sep = ';' if t.count(';') > t.count(',') else ','
    R = list(csv.reader(io.StringIO(t), delimiter=sep)); h = R[0]; dit('RNPP :', u, '; colonnes', h, '; exemple', R[1:3])
    # colonne du nom : la plus « texte » ; colonne de la population : celle dont la somme est la plus grande (total plutôt qu'hommes ou femmes)
    def num(x):
        try: return float(str(x).replace(' ', '').replace('\u202f', '').replace(',', '.'))
        except Exception: return None
    corps = [r for r in R[1:] if len(r) == len(h)]
    texte = max(range(len(h)), key=lambda j: sum(1 for r in corps if num(r[j]) is None and re.search('[A-Za-z]', r[j])))
    nums = [j for j in range(len(h)) if sum(1 for r in corps if num(r[j]) is not None) > .9 * len(corps) and not re.search(r'(?i)code|^id|numero', h[j])]
    # fichier de 2026 : COMMUNE_CODE, COMMUNE_NOM, FEMMES_MINEURES, HOMMES_MINEURS, FEMMES_MAJEURES, HOMMES_MAJEURS : la population est leur SOMME
    # (au premier téléchargement du 17/12, la plus grande colonne seule avait été prise : les femmes majeures, 57 315 habitants pour Luxembourg-Ville)
    parts = [j for j in nums if re.search(r'(?i)femme|homme|female|male|frau|mann|mineur|majeur', h[j])]
    tot = [j for j in nums if re.search(r'(?i)total|population|habitants|einwohner', h[j])]
    cols = tot[:1] if tot else parts if len(parts) >= 2 else [max(nums, key=lambda j: sum(num(r[j]) or 0 for r in corps))] if nums else []
    P = {}
    for r in corps:
        n = r[texte].strip()
        if not n or re.match(r'(?i)total|grand-duch', n): continue
        vals = [num(r[j]) for j in cols]
        P[n] = int(sum(vals)) if vals and None not in vals else None
    if not 90 <= len(P) <= 110: avert(f'Luxembourg : {len(P)} communes lues dans le RNPP (attendu : 100)')
    source('lu_population', nom='Registre national des personnes physiques (CTIE), population par commune', url=u, licence='CC0 1.0 (data.public.lu)',
           communes=len(P), colonnes=h, colonne_nom=h[texte], colonnes_population=[h[j] for j in cols])
    q = sparql('''SELECT ?item ?coord ?fr ?lb ?de ?cp WHERE { ?item wdt:P17 wd:Q32 ; wdt:P31 ?c . ?c wdt:P279* wd:Q15284 .
      FILTER NOT EXISTS { ?item wdt:P576 ?fin } OPTIONAL { ?item wdt:P625 ?coord } OPTIONAL { ?item wdt:P281 ?cp }
      OPTIONAL { ?item rdfs:label ?fr FILTER(lang(?fr) = "fr") } OPTIONAL { ?item rdfs:label ?lb FILTER(lang(?lb) = "lb") }
      OPTIONAL { ?item rdfs:label ?de FILTER(lang(?de) = "de") } }''', 'communes du Luxembourg')
    W = {}
    for b in q:
        e = W.setdefault(v(b, 'item'), {'labels': {}, 'coord': None, 'cps': set()})
        for l in ('fr', 'lb', 'de'):
            if v(b, l): e['labels'][l] = v(b, l)
        if not e['coord'] and v(b, 'coord'): e['coord'] = point(v(b, 'coord'))
        for x in re.findall(r'\b\d{4}\b', v(b, 'cp') or ''): e['cps'].add(x)
    par_nom = defaultdict(list)
    for e in W.values():
        for x in e['labels'].values(): par_nom[slug(x)].append(e)
    source('lu_wikidata', nom='Wikidata, communes du Luxembourg (rapprochées par le nom) : coordonnées, codes postaux, noms luxembourgeois et allemands',
           url='https://query.wikidata.org/', licence='CC0 1.0', objets=len(W))
    L, sans = [], []
    for n, pop in sorted(P.items(), key=lambda x: -(x[1] or 0)):
        nom = n.strip().title() if n.isupper() else n.strip()
        # nom officiel avec une barre (« Redange/Attert », non retrouvée au premier téléchargement) : « Redange-sur-Attert », puis « Redange »
        var = list(dict.fromkeys([slug(nom), slug(nom.replace('/', ' sur ')), slug(nom.split('/')[0])]))
        es = []
        for k in var:
            es = [e for e in par_nom.get(k, []) if e['coord'] and e['coord'][0] and 49.4 < e['coord'][0] < 50.2 and 5.7 < e['coord'][1] < 6.6]
            if es: break
        if not es: sans.append(nom); continue
        e = max(es, key=lambda e: len(e['cps']))
        if e['labels'].get('fr') and slug(e['labels']['fr']) in var: nom = e['labels']['fr']   # « ESCH-SUR-ALZETTE » -> « Esch-sur-Alzette », « Redange/Attert » -> « Redange-sur-Attert »
        autres = [x for x in dict.fromkeys([e['labels'].get('lb'), e['labels'].get('de'), n.strip() if '/' in n else None]) if x and x != nom]
        L.append(dict(nom=nom, id='LU' + slug(nom).replace('-', '').upper(), dep='LU', la=e['coord'][0], lo=e['coord'][1], pop=pop or 0, autres=autres, cps=sorted(e['cps'])))
    if sans: avert(f'Luxembourg : {len(sans)} communes non retrouvées dans Wikidata (laissées de côté, à rapprocher à la main) : {sans}')
    return L


# ------------------------------------------------------------------ OpenStreetMap (ODbL) : Overpass
def overpass(q, nom, requis=True, mini=0):
    """Overpass via outils/overpass_cache.py : réponses vides ou tronquées refusées, délais adaptés, serveur qui marche en tête ; en cas de panne,
    dernière copie gardée (branche voisins-donnees, dossier cache_overpass/), avec un avertissement ; échec seulement sans copie (si requis)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import overpass_cache
    E = overpass_cache.requete(q, nom, requis=requis, mini=mini, avert=avert)
    c = overpass_cache.lire_copie(q, nom)
    JOURNAL.setdefault('overpass', {})[nom] = {'elements': len(E), 'date_reponse': c and c.get('date'), 'base_osm': c and c.get('osm_base')}   # date de la copie si Overpass n'a pas répondu
    return E


ZONE = {'BE': 'area["ISO3166-1"="BE"][admin_level=2]->.a;', 'CH': 'area["ISO3166-1"="CH"][admin_level=2]->.a;', 'LU': 'area["ISO3166-1"="LU"][admin_level=2]->.a;'}


def urbain(la, lo, C):
    """Quartier ou section urbaine (Jambes à Namur, Breganzona à Lugano) : à moins de 4 km du centre d'une commune de 30 000 habitants ou plus,
    ou à moins de 1,2 km du centre de n'importe quelle commune. Décision de Raph (17/12) : des villages et lieux-dits habités, pas de quartiers."""
    return any(km(la, lo, c['la'], c['lo']) < (4 if (c['pop'] or 0) >= 3e4 else 1.2) for c in C if abs(c['la'] - la) < .05 and abs(c['lo'] - lo) < .07)


def localites_osm(pays, communes, deja=()):
    """Villes, villages et hameaux habités (place=town|village|hamlet) d'OpenStreetMap qui ne sont ni une commune, ni une localité déjà connue
    (deja : localités officielles de swisstopo), ni un quartier (place=suburb|quarter|neighbourhood : jamais demandés ; voir aussi urbain())."""
    E = overpass(ZONE[pays] + 'node["place"~"^(town|village)$"]["name"](area.a);out body;', f'localités {pays}', mini=100)   # CH 3 669, BE 3 350, LU 473 le 17/12
    C = [c for c in communes if c['id'].startswith(pays)]; out = []; cla, clo = np.array([c['la'] for c in C]), np.array([c['lo'] for c in C])
    noms = defaultdict(list)
    for c in list(C) + list(deja):
        for x in [c['nom']] + c['autres']: noms[slug(x)].append(c)
    for e in E:
        t = e.get('tags', {}); n = t.get('name:fr') if pays == 'BE' and t.get('name:fr') else t.get('name')
        if not n or not dans_grille(e['lat'], e['lon']): continue
        n = n.split(' - ')[0].strip() if ' - ' in n and pays == 'BE' else n
        proche = C[int(np.argmin((cla - e['lat']) ** 2 + ((clo - e['lon']) * math.cos(math.radians(e['lat']))) ** 2))]
        if any(km(e['lat'], e['lon'], c['la'], c['lo']) < 6 for c in noms.get(slug(n), [])): continue   # c'est la commune (ou la localité) elle-même
        if urbain(e['lat'], e['lon'], C): continue
        autres = [x for x in dict.fromkeys([t.get('name'), t.get('name:nl'), t.get('name:de'), t.get('name:lb')]) if x and x != n and ' - ' not in x]
        cp = [x for x in re.findall(r'\b\d{4}\b', t.get('postal_code') or t.get('addr:postcode') or '')][:1]
        out.append(dict(nom=n, id=f'{pays}N{e["id"]}', dep=proche['dep'], la=round(e['lat'], 4), lo=round(e['lon'], 4), pop=0, autres=autres, cps=cp, parent=proche['id']))
    source(f'{pays.lower()}_localites_osm', nom=f'OpenStreetMap, villes, villages et hameaux ({pays})', url='https://www.openstreetmap.org/copyright',
           licence='ODbL 1.0 (© les contributeurs d\'OpenStreetMap)', objets=len(E), gardes=len(out))
    return out


# ------------------------------------------------------------------ relief (Terrarium, comme altitudes.py et sommets.py)
from PIL import Image
T = {}


def tuile(Z, x, y):
    if (Z, x, y) not in T:
        for k in range(3):
            try:
                b = requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', timeout=60).content
                a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), 'f4'); T[(Z, x, y)] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768; break
            except Exception: time.sleep(2)
        else: T[(Z, x, y)] = None
    return T[(Z, x, y)]


def px(Z, la, lo):
    n = 2 ** Z * 256; return (lo + 180) / 360 * n, (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * n


def alt(la, lo, Z=11):
    X, Y = px(Z, la, lo); a = tuile(Z, int(X) // 256, int(Y) // 256)
    return None if a is None else float(a[int(Y) % 256, int(X) % 256])


def bloc(Z, la, lo, R):
    X, Y = px(Z, la, lo); x0, y0 = int(X) - R, int(Y) - R; out = np.zeros((2 * R + 1, 2 * R + 1), 'f4')
    for ty in range(y0 // 256, (y0 + 2 * R) // 256 + 1):
        for tx in range(x0 // 256, (x0 + 2 * R) // 256 + 1):
            a = tuile(Z, tx, ty)
            if a is None: continue
            ys, xs = max(y0, ty * 256), max(x0, tx * 256); ye, xe = min(y0 + 2 * R + 1, ty * 256 + 256), min(x0 + 2 * R + 1, tx * 256 + 256)
            out[ys - y0:ye - y0, xs - x0:xe - x0] = a[ys - ty * 256:ye - ty * 256, xs - tx * 256:xe - tx * 256]
    return out


def altitudes(L):
    from concurrent.futures import ThreadPoolExecutor
    besoin = {(int(px(11, x['la'], x['lo'])[0]) // 256, int(px(11, x['la'], x['lo'])[1]) // 256) for x in L}
    with ThreadPoolExecutor(16) as ex: list(ex.map(lambda t: tuile(11, *t), besoin))
    n = 0
    for x in L:
        z = alt(x['la'], x['lo']); x['alt'] = None if z is None else int(round(z)); n += z is not None
    dit(n, 'altitudes sur', len(L))


# ------------------------------------------------------------------ sommets, cols, stations (mêmes règles que sommets.py)
def sommets(pays, communes):
    from scipy.ndimage import gaussian_filter
    E = []
    for q in ['node["natural"~"^(peak|volcano)$"]["name"]["ele"](area.a);', 'node["mountain_pass"="yes"]["name"](area.a);', 'node["natural"="saddle"]["name"]["ele"](area.a);',
              'way["landuse"="winter_sports"]["name"](area.a);relation["landuse"="winter_sports"]["name"](area.a);']:
        E += [dict(e, pays=pays) for e in overpass(ZONE[pays] + f'({q});out center tags;', f'{q[:30]} {pays}', requis=pays == 'CH', mini=1000 if pays == 'CH' and 'peak' in q else 0)]   # Belgique, Luxembourg : peu ou pas de cols, une panne d'Overpass n'arrête pas tout
    def num(s):
        try: return float(str(s).replace(',', '.').split()[0].rstrip('m'))
        except Exception: return None
    C = [c for c in communes if c['id'].startswith(pays) and not c.get('parent')]
    cla, clo = np.array([c['la'] for c in C]), np.array([c['lo'] for c in C])
    P = []
    for e in E:
        t = e.get('tags', {}); la, lo = (e['lat'], e['lon']) if 'lat' in e else (e['center']['lat'], e['center']['lon'])
        if not dans_grille(la, lo): continue
        ty = 'station' if t.get('landuse') == 'winter_sports' or t.get('tourism') == 'ski_resort' else 'col' if t.get('mountain_pass') == 'yes' or t.get('natural') == 'saddle' else 'sommet'
        z = num(t.get('ele'))
        if ty == 'sommet' and (z is None or z < SEUIL_PAYS.get(pays, SEUIL_SOMMET)): continue
        if ty == 'col' and z is not None and z < 300: continue
        nom = t['name']; fr = t.get('name:fr')
        if fr and fr != nom and fr not in nom: nom = f'{fr} / {nom}'   # Cervin / Matterhorn : le nom français d'abord, le nom local reste cherchable
        dd = (cla - la) ** 2 + ((clo - lo) * math.cos(math.radians(la))) ** 2
        P.append([nom, ty, z, round(la, 4), round(lo, 4), C[int(np.argmin(dd))]['dep']])
    S = []; t0 = time.time()
    for i, (nom, ty, z, la, lo, d) in enumerate(P):
        m = 40075016 * math.cos(math.radians(la)) / 2 ** 10 / 256
        b = bloc(10, la, lo, int(1600 / m) + 2); c = b.shape[0] // 2; z0 = float(b[c, c]); k = gaussian_filter(b, 1300 / 2.2 / m)[c, c]
        S.append([nom, ty, int(round(z if z is not None else z0)), la, lo, d, int(round(k)), None])
        if i % 2000 == 0: dit(i, len(P), round(time.time() - t0), 's')
    for s in S:
        m = 40075016 * math.cos(math.radians(s[3])) / 2 ** 7 / 256; b = bloc(7, s[3], s[4], int(15000 / m) + 2); c = b.shape[0] // 2
        s[7] = int(round(gaussian_filter(b, 15000 / 2.2 / m)[c, c]))
    source(f'{pays.lower()}_montagne', nom=f'OpenStreetMap, sommets (≥ {SEUIL_PAYS.get(pays, SEUIL_SOMMET)} m), cols et stations de ski ({pays})', url='https://www.openstreetmap.org/copyright',
           licence='ODbL 1.0 (© les contributeurs d\'OpenStreetMap)', objets=len(E), gardes=len(S))
    return S


def main():
    t0 = time.time()
    BE = belgique(); CHc, CHl = suisse(); LU = luxembourg()
    COM = [x for x in BE + CHc + LU]
    hors = [x for x in COM if not dans_grille(x['la'], x['lo'])]
    if hors: avert(f'{len(hors)} communes hors de la grille de prévision (non gardées) : {[x["nom"] for x in hors][:40]}')
    COM = [x for x in COM if dans_grille(x['la'], x['lo'])]
    for p, (a, b) in POP_PLAUSIBLE.items():
        t = sum(x['pop'] or 0 for x in COM if x['id'].startswith(p))
        if not a <= t <= b: avert(f'{p} : population totale {t} invraisemblable (attendu entre {a:.0f} et {b:.0f}) : source à vérifier')
    CHl = [x for x in CHl if dans_grille(x['la'], x['lo'])]
    LOC = CHl + localites_osm('CH', COM, CHl) + localites_osm('BE', COM) + localites_osm('LU', COM)
    ids = set()
    for x in COM + LOC:
        if x['id'] in ids: avert('identifiant en double : ' + x['id'])
        ids.add(x['id'])
    altitudes(COM + LOC)
    COM.sort(key=lambda x: (-(x['pop'] or 0), x['nom'])); LOC.sort(key=lambda x: (x['dep'], x['nom']))
    def ligne(x):
        r = [x['nom'], x['id'], x['dep'], round(x['la'], 4), round(x['lo'], 4), int(x['pop'] or 0), x.get('alt'), x.get('autres') or [], x.get('cps') or []]
        return r + [x['parent']] if x.get('parent') else r
    json.dump([ligne(x) for x in COM + LOC], open(f'{OUT}/communes_voisins.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    JOURNAL['comptes'].update({'communes': dict(Counter(x['id'][:2] for x in COM)), 'localites': dict(Counter(x['id'][:2] for x in LOC)),
                               'departements': dict(Counter(x['dep'] for x in COM + LOC))})
    # sommets
    try: FR = json.load(open('site/sommets.json'))
    except Exception: FR = []
    S = sommets('CH', COM) + sommets('BE', COM) + sommets('LU', COM)
    deja, garde = [], []
    for s in S:
        f = [p for p in FR if p[1] == s[1] and abs(p[3] - s[3]) < .01 and abs(p[4] - s[4]) < .014 and km(p[3], p[4], s[3], s[4]) < (1 if slug(p[0]) == slug(s[0]) else .15)]
        if f: deja.append({'sommets_json': f[0], 'dep': s[5]}); continue   # déjà dans sommets.json, rangé par erreur dans un département français : à déplacer
        garde.append(s)
    garde.sort(key=lambda s: ({'station': 0, 'sommet': 1, 'col': 2}[s[1]], -s[2])); V = []
    pos = {(f'{p[3]:.4f}', f'{p[4]:.4f}') for p in FR}   # même position (4 décimales) = même identifiant « p… » sur le site : un seul lieu gardé
    for s in garde:
        if any(x[0] == s[0] and x[1] == s[1] and abs(x[3] - s[3]) < .01 and abs(x[4] - s[4]) < .014 for x in V[-400:]): continue
        k = (f'{s[3]:.4f}', f'{s[4]:.4f}')
        if k in pos: continue
        pos.add(k); V.append(s)
    json.dump(V, open(f'{OUT}/sommets_voisins.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(deja, open(f'{OUT}/deja_en_france.json', 'w'), ensure_ascii=False, indent=0)
    JOURNAL['comptes'].update({'sommets': dict(Counter(s[1] for s in V)), 'sommets_par_pays': dict(Counter(s[5][:2] for s in V)), 'deja_dans_sommets_json': len(deja)})
    JOURNAL['date'] = time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime()); JOURNAL['duree_s'] = round(time.time() - t0)
    json.dump(JOURNAL, open(f'{OUT}/sources.json', 'w'), ensure_ascii=False, indent=1)
    dit(json.dumps(JOURNAL['comptes'], ensure_ascii=False))
    for n in ('Namur', 'Liège', 'Anvers', 'Bruxelles', 'Genève', 'Zermatt', 'Bâle', 'Zurich', 'Luxembourg', 'Verbier', 'Jambes'):
        dit(' ', n, [ligne(x) for x in COM + LOC if x['nom'] == n][:2])
    for n in ('Col du Grand-Saint-Bernard', 'Col de la Forclaz', 'Cervin / Matterhorn', 'Verbier'):
        dit(' ', n, [s for s in V if s[0].startswith(n)][:3])
    dit('fini en', round(time.time() - t0), 's ;', len(JOURNAL['avertissements']), 'avertissements')


if __name__ == '__main__':
    main()
