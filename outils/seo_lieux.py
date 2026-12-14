"""Référencement (SEO) : adresses des lieux d'Embellie -> site/seo/.

Une adresse par lieu, sur embelliemeteo.com (décision de Raph, 14/12/2026) :
  - commune : /<nom>-<code postal>          ex. /grenoble-38000, /saint-pierre-de-chartreuse-38380, /paris-75001, /ajaccio-20000
    code postal : base officielle de La Poste (outils/codes_postaux.json, voir --laposte) ; commune à plusieurs codes : le code
    « principal » = le plus petit des codes de la commune elle-même (lignes sans lieu-dit), sinon le plus petit ; les autres codes
    redirigent (301) vers l'adresse principale (/grenoble-38100 -> /grenoble-38000).
    deux communes de même nom avec le même code : /<nom>-<code postal>-<INSEE> (aucune aujourd'hui).
    les 49 grandes villes du site ont l'adresse de leur commune (grenoble -> grenoble-38000, cherbourg -> cherbourg-en-cotentin-50100).
  - sommet, col, station (ids « p… » de sommets.json, sans code postal) : /sommet/<nom>-<département>, /col/…, /station/…
    homonymes : <nom>-<altitude>-<département> (puis -2, -3… si l'altitude ne suffit pas)
  - fiche d'une station de ski (stations3d.json) : /montagne/<id>
  - détail d'un jour : /<adresse du lieu>/jour-<n> (n = 0 à 6) ; 10 jours : /<adresse du lieu>/10-jours
Les pages du site (/carte, /cyclones…) ne finissent jamais par 5 chiffres : un lieu se reconnaît à son code postal final.

Fichiers écrits (site/seo/) :
  lieux.json            tout, pour les outils et les autres agents : id interne -> [slug, nom, dép., alt, pop, lat, lon, type, codes postaux]
  lieux/<pré>.json      communes dont le code principal commence par <pré> (2 chiffres ; 3 pour l'outre-mer), noms des départements,
                        « alias » (autres codes -> adresse principale) : le serveur en lit UN par page (le préfixe se lit dans l'adresse)
  lieux/p-<dép>.json    sommets, cols, stations d'un département
  lieux/stations.json   fiches des stations de ski
  ids/<dép>.json        id d'une commune -> adresse, par département : lu par le site pour écrire l'adresse d'une commune
  index.json            petit index lu par le site : grandes villes, adresses de sommets/cols hors règle simple, départements, stations
  plan/*.xml, plan.json plans du site des lieux (≤ 10 000 adresses par fichier), servis par embelliemeteo.com/sitemaps/…
                        (plan.json « maj » : date du dernier commit qui a changé les fichiers d'entrée, pour les lastmod)
  dep/<dép>.json        page département /departement/<nom>-<n°> et prévisions lues par le serveur : toutes les communes dans l'ordre de
                        communes.json (c[i] = ligne i de d/c/<dép>.webp), sommets, cols et stations dans l'ordre de sommets.json avec
                        leur ligne de d/s/<dép>.webp, départements voisins
  deps.json             liste des départements (nom, adresse, région, nombre de communes, voisins) et des régions
  lieux/stations.json   fiches des stations de ski ; 7e valeur : adresse de la page /station/… de la même station (canonique -> fiche)

À relancer quand communes.json, sommets.json, stations3d.json ou la liste des grandes villes (app.js) changent :
  python outils/seo_lieux.py
Nouvelle version de la base des codes postaux (fichier CSV de data.gouv.fr, une fois par an environ) :
  python outils/seo_lieux.py --laposte laposte_hexasmal.csv
"""
import csv, json, math, os, re, sys, unicodedata
from collections import defaultdict

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(RACINE, 'site')
SORTIE = os.path.join(SITE, 'seo')
CP = os.path.join(RACINE, 'outils', 'codes_postaux.json')
DOMAINE = 'https://embelliemeteo.com'
PAR_PLAN = 10000
TYPES_P = ('sommet', 'col', 'station')


def slugify(s):
    """Même règle que ESLUG() dans site/app.js : minuscules, sans accents, mots séparés par « - »."""
    s = s.replace('œ', 'oe').replace('Œ', 'Oe').replace('æ', 'ae').replace('Æ', 'Ae').replace('ß', 'ss')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c)).lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def prefixe_cp(cp):
    """Fichier d'un code postal : 2 premiers chiffres (20 pour la Corse), 3 pour l'outre-mer (971…)."""
    return cp[:3] if cp[:2] in ('97', '98') else cp[:2]


def prefixe_dep(d):
    return '20' if d in ('2A', '2B') else d


def importe_laposte(f):
    """CSV de la base officielle des codes postaux (La Poste, data.gouv.fr) -> outils/codes_postaux.json."""
    brut = open(f, 'rb').read()
    try:
        t = brut.decode('utf-8')
    except UnicodeDecodeError:
        t = brut.decode('latin-1')
    R = list(csv.reader(t.splitlines(), delimiter=';'))[1:]
    m = defaultdict(lambda: [set(), set()])
    for r in R:
        if len(r) < 3 or not re.fullmatch(r'\d{5}', r[2]):
            continue
        m[r[0]][0].add(r[2])
        if len(r) < 5 or not r[4].strip():
            m[r[0]][1].add(r[2])
    # Paris, Marseille, Lyon : la base donne les arrondissements ; la commune reçoit tous leurs codes
    for com, pref in (('75056', '751'), ('13055', '132'), ('69123', '6938')):
        for k in [k for k in m if k.startswith(pref) and k != com]:
            m[com][0] |= m[k][0]; m[com][1] |= m[k][1]
    out = {}
    for k, (tous, commune) in sorted(m.items()):
        p = min(commune) if commune else min(tous)
        out[k] = [p] + sorted(tous - {p})
    json.dump({'source': 'Base officielle des codes postaux, La Poste (data.gouv.fr, https://www.data.gouv.fr/datasets/base-officielle-des-codes-postaux), Licence Ouverte v2.0 (Etalab)',
               'regle': 'code principal = le plus petit des codes de la commune elle-même (lignes sans lieu-dit, « Ligne_5 » vide), sinon le plus petit ; Paris, Marseille, Lyon : codes de leurs arrondissements',
               'codes': out}, open(CP, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(out), 'communes dans', CP)


def lit_app():
    """Grandes villes (const V) et noms des départements (const DEPN), lus dans app.js : une seule source."""
    s = open(os.path.join(SITE, 'app.js'), encoding='utf-8').read()
    m = re.search(r"const V = (\[\[.*?\]\])\s*\n", s, re.S)
    if not m:
        sys.exit('const V introuvable dans app.js')
    villes = json.loads(m.group(1).replace("'", '"').replace(',.', ',0.').replace(',-.', ',-0.'))
    m = re.search(r"const DEPN = Object\.fromEntries\('([^']*)'\.split", s)
    if not m:
        sys.exit('const DEPN introuvable dans app.js')
    return villes, {x[:2]: x[2:] for x in m.group(1).split(',')}


def dep_de_cp(cp):
    # même règle que DEP() dans app.js
    if cp.startswith('20'):
        return '2A' if int(cp) < 20200 else '2B'
    return cp[:2]


def km(a, b, c, d):
    return 6371 * math.hypot(math.radians(d - b) * math.cos(math.radians((a + c) / 2)), math.radians(c - a))


# régions de métropole (découpage de 2016) : départements -> région
REGIONS = {
    'Auvergne-Rhône-Alpes': '01 03 07 15 26 38 42 43 63 69 73 74',
    'Bourgogne-Franche-Comté': '21 25 39 58 70 71 89 90',
    'Bretagne': '22 29 35 56',
    'Centre-Val de Loire': '18 28 36 37 41 45',
    'Corse': '2A 2B',
    'Grand Est': '08 10 51 52 54 55 57 67 68 88',
    'Hauts-de-France': '02 59 60 62 80',
    'Île-de-France': '75 77 78 91 92 93 94 95',
    'Normandie': '14 27 50 61 76',
    'Nouvelle-Aquitaine': '16 17 19 23 24 33 40 47 64 79 86 87',
    'Occitanie': '09 11 12 30 31 32 34 46 48 65 66 81 82',
    'Pays de la Loire': '44 49 53 72 85',
    'Provence-Alpes-Côte d’Azur': '04 05 06 13 83 84',
}


def voisins_dep(C, rayon=10.0, mini=2):
    """Départements voisins : au moins « mini » paires de communes de part et d'autre à moins de « rayon » km (approximation de la
    frontière commune, faute de contours : vérifiée à la main sur une quinzaine de départements)."""
    cell = defaultdict(list)
    pts = []
    for c in C:
        x, y = math.radians(c[4]) * math.cos(math.radians(46.5)) * 6371, math.radians(c[3]) * 6371
        pts.append((x, y, c[2]))
        cell[(int(x // rayon), int(y // rayon))].append(len(pts) - 1)
    n = defaultdict(int)
    for i, (x, y, d) in enumerate(pts):
        cx, cy = int(x // rayon), int(y // rayon)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for j in cell.get((cx + dx, cy + dy), ()):
                    if j <= i:
                        continue
                    x2, y2, d2 = pts[j]
                    if d2 != d and math.hypot(x - x2, y - y2) < rayon:
                        n[tuple(sorted((d, d2)))] += 1
    V = defaultdict(set)
    for (a, b), k in n.items():
        if k >= mini:
            V[a].add(b); V[b].add(a)
    return V


def date_git(*chemins):
    """Date (AAAA-MM-JJ) du dernier commit qui a changé ces fichiers ; à défaut, aujourd'hui."""
    import subprocess, datetime as dt
    try:
        r = subprocess.run(['git', 'log', '-1', '--format=%cs', '--', *chemins], cwd=RACINE, capture_output=True, text=True, timeout=30)
        if r.returncode == 0 and re.fullmatch(r'\d{4}-\d{2}-\d{2}', r.stdout.strip()):
            return r.stdout.strip()
    except Exception:
        pass
    return dt.date.today().isoformat()


def nz(s):
    """Même règle que nz() dans site/app.js : sans accents, lettres et chiffres seulement."""
    return re.sub(r'[^a-z0-9]', '', ''.join(c for c in unicodedata.normalize('NFKD', s or '') if not unicodedata.combining(c)).lower())


def station_de_fiche(s, stations):
    """Page /station/… qui décrit la même station qu'une fiche /montagne/<id> : nom qui commence par celui de la fiche (après
    « Domaine skiable », « Station de ski de »…), à moins de 8 km ; la plus proche du nom exact, puis la plus proche. Sinon None."""
    f = nz(s['n'])
    C = []
    for e in stations:
        n = re.sub(r'^(domaineskiable|stationdeskide|stationde|stationdu|domainede|domainedu)', '', nz(e[1]))
        d = km(s['la'], s['lo'], e[5], e[6])
        if d < 8 and n.startswith(f):
            C.append((n != f, len(n), d, e[0]))
    return min(C)[3] if C else None


def main():
    if '--laposte' in sys.argv:
        importe_laposte(sys.argv[sys.argv.index('--laposte') + 1])
    C = json.load(open(os.path.join(SITE, 'communes.json'), encoding='utf-8'))      # [nom, insee, dép., lat, lon, pop, alt]
    P = json.load(open(os.path.join(SITE, 'sommets.json'), encoding='utf-8'))       # [nom, type, alt, lat, lon, dép., …]
    S = json.load(open(os.path.join(RACINE, 'stations3d.json'), encoding='utf-8'))  # [{id, n, m, la, lo, b, h…}]
    CPS = json.load(open(CP, encoding='utf-8'))['codes']
    V, DEPS = lit_app()
    manque = sorted({c[2] for c in C} - set(DEPS))
    if manque:
        print('départements sans nom (ajouter à DEPN dans app.js) :', manque)
    sans_cp = [c for c in C if c[1] not in CPS]
    if sans_cp:
        sys.exit(f'{len(sans_cp)} communes sans code postal (base La Poste à mettre à jour ?) : {[c[0] + " " + c[1] for c in sans_cp[:10]]}')

    # --- communes : nom + code postal principal ; même nom et même code : + INSEE
    lieux = {}       # id -> [slug, nom, dép., alt, pop, lat, lon, type, [codes postaux]]
    groupes = defaultdict(list)
    for c in C:
        groupes[(slugify(c[0]), CPS[c[1]][0])].append(c)
    for (s, cp), L in groupes.items():
        for c in L:
            sl = f'{s}-{cp}' if len(L) == 1 else f'{s}-{cp}-{c[1].lower()}'
            lieux['c' + c[1]] = [sl, c[0], c[2], c[6] if len(c) > 6 else None, c[5], c[3], c[4], 'c', CPS[c[1]]]
    # --- grandes villes : l'adresse de leur commune (même nom dans le département, comme enVille() dans app.js ; sinon la plus proche)
    villes_slug = {}
    id_ville = {}    # INSEE -> id des grandes villes (grenoble…), pour les fichiers par département
    for v in V:
        n, lo, la, cp = v[0], v[1], v[2], v[6]
        vid, d = slugify(n), dep_de_cp(cp)
        cands = [c for c in C if c[2] == d and slugify(c[0]) == vid]
        if not cands:
            cands = sorted((c for c in C if c[2] == d), key=lambda c: km(la, lo, c[3], c[4]))[:1]
            print(f'grande ville {n} : pas de commune du même nom, commune la plus proche : {cands[0][0]} ({km(la, lo, cands[0][3], cands[0][4]):.1f} km)')
        e = lieux.pop('c' + cands[0][1])
        id_ville[cands[0][1]] = vid
        e[7] = 'v'
        lieux[vid] = e
        villes_slug[vid] = e[0]
    # --- sommets, cols, stations (ids « p… », même calcul que lieu() dans app.js)
    def pid(p):
        return 'p' + f'{p[3]:.4f}'.replace('.', '') + re.sub(r'\.|-', '', f'{p[4]:.4f}')
    gp = defaultdict(list)
    for p in P:
        gp[(p[1], slugify(p[0]), p[5])].append(p)
    doublons_id = 0
    for (ty, s, d), L in gp.items():
        if ty not in TYPES_P:
            sys.exit(f'type de lieu inconnu dans sommets.json : {ty}')
        vus = defaultdict(int)
        for p in L:
            if len(L) == 1:
                sl = f'{ty}/{s}-{d.lower()}'
            else:
                z = int(round(p[2])) if p[2] is not None else 0
                k = f'{s}-{z}'; vus[k] += 1
                sl = f'{ty}/{k}-{d.lower()}' if vus[k] == 1 else f'{ty}/{k}-{vus[k]}-{d.lower()}'
            i = pid(p)
            if i in lieux:
                doublons_id += 1; continue
            cache = 1 if ty == 'station' and re.match(r'(?i)domaine skiable', p[0]) else 0
            lieux[i] = [sl, p[0], d, p[2], 0, p[3], p[4], ty, []] + ([1] if cache else [])
    if doublons_id:
        print(doublons_id, 'lieux de sommets.json au même id (mêmes coordonnées) ignorés')

    # --- unicité (adresses principales ET autres codes postaux)
    vu = {}
    for i, e in lieux.items():
        if e[0] in vu:
            sys.exit(f'adresse en double : /{e[0]} ({vu[e[0]]} et {i})')
        vu[e[0]] = i
    alias = {}       # adresse avec un autre code postal -> adresse principale
    for i, e in lieux.items():
        if e[7] in ('c', 'v'):
            base = e[0][:-len(e[8][0])] if e[0].endswith('-' + e[8][0]) else None
            for cp in e[8][1:]:
                a = (base or e[0].rsplit('-', 2)[0] + '-') + cp
                if a in vu or a in alias:
                    continue          # adresse déjà prise par une autre commune : pas de redirection
                alias[a] = e[0]
    st_ids = [s['id'] for s in S]
    if len(set(st_ids)) != len(st_ids):
        sys.exit('ids de stations en double dans stations3d.json')

    # --- adresses des sommets/cols/stations hors règle simple (calculée aussi par le site, ESLUG) : index.json
    exceptions = {i: e[0] for i, e in lieux.items() if e[7] in TYPES_P and e[0] != f'{e[7]}/{slugify(e[1])}-{e[2].lower()}'}

    os.makedirs(SORTIE, exist_ok=True)
    for dos in ('lieux', 'ids', 'plan'):
        d = os.path.join(SORTIE, dos)
        os.makedirs(d, exist_ok=True)
        for f in os.listdir(d):
            os.remove(os.path.join(d, f))
    dump = lambda o, f: json.dump(o, open(os.path.join(SORTIE, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    r4 = lambda x: round(x, 4)
    dump({'v': 2, 'url': DOMAINE, 'chemin': '/<slug>', 'champs': ['slug', 'nom', 'dep', 'alt', 'pop', 'lat', 'lon', 'type', 'codes_postaux'],
          'types': {'c': 'commune', 'v': 'grande ville du site (adresse de sa commune)', 'sommet': 'sommet', 'col': 'col', 'station': 'station (lieu de sommets.json)'},
          'image': '/og/<slug>.png (ex. /og/grenoble-38000.png ; sommets : /og/sommet/mont-aiguille-38.png)',
          'source_codes_postaux': json.load(open(CP, encoding='utf-8'))['source'],
          'deps': DEPS,
          'lieux': {i: e[:5] + [r4(e[5]), r4(e[6])] + e[7:] for i, e in lieux.items()},
          'alias': alias,
          'stations': {s['id']: {'nom': s['n'], 'massif': s.get('m'), 'bas': s.get('b'), 'haut': s.get('h'), 'lat': s['la'], 'lon': s['lo'], 'chemin': '/montagne/' + s['id']} for s in S}},
         'lieux.json')
    # communes par préfixe de code postal : c = [id, slug, nom, alt, pop, lat, lon, dép.] (plus peuplées d'abord) ; alias = autre code -> adresse
    par_cp = defaultdict(lambda: {'c': [], 'alias': {}})
    ids_dep = defaultdict(dict)
    par_dep_p = defaultdict(list)
    for i, e in lieux.items():
        if e[7] in ('c', 'v'):
            par_cp[prefixe_cp(e[8][0])]['c'].append([i, e[0], e[1], e[3], e[4], r4(e[5]), r4(e[6]), e[2]])
            ids_dep[e[2]][i] = e[0]
        else:
            par_dep_p[e[2]].append([i, e[0], e[1], e[3], e[7], r4(e[5]), r4(e[6])] + ([1] if len(e) > 9 else []))
    for a, s in alias.items():
        par_cp[prefixe_cp(a[-5:])]['alias'][a] = s
    tailles = {}
    for k, o in par_cp.items():
        o['c'].sort(key=lambda r: (-(r[4] or 0), r[1]))
        dump({'pre': k, 'deps': {d: DEPS.get(d, d) for d in sorted({r[7] for r in o['c']})}, 'c': o['c'], 'alias': o['alias']}, f'lieux/{k}.json')
        tailles[k] = os.path.getsize(os.path.join(SORTIE, 'lieux', k + '.json'))
    for d, L in par_dep_p.items():
        L.sort(key=lambda r: (-(r[3] or 0), r[1]))
        dump({'dep': d, 'nom': DEPS.get(d, d), 'p': L}, f'lieux/p-{d.lower()}.json')
    for d, o in ids_dep.items():
        dump(o, f'ids/{d.lower()}.json')
    # fiches des stations de ski ; 7e valeur : page /station/… de la même station (sa canonique mène à la fiche)
    st_p = [[i] + e for i, e in lieux.items() if e[7] == 'station']
    st_p = [[x[0], x[2], 0, 0, 0, x[6], x[7]] for x in st_p]   # [id, nom, -, -, -, lat, lon] (forme attendue par station_de_fiche)
    fiche_st = {}
    for s in S:
        i = station_de_fiche(s, st_p)
        if i and i not in fiche_st.values():
            fiche_st[s['id']] = i
    dump({s['id']: [s['n'], s.get('m'), s.get('b'), s.get('h'), s['la'], s['lo'], lieux[fiche_st[s['id']]][0] if s['id'] in fiche_st else None] for s in S}, 'lieux/stations.json')
    # --- départements : toutes les communes (ordre de communes.json = ligne de d/c/<dép>.webp), lieux de montagne (ordre de
    #     sommets.json = ligne de d/s/<dép>.webp, comme index() dans app.js), voisins ; deps.json : la liste, par région
    REG = {d: r for r, L in REGIONS.items() for d in L.split()}
    VOIS = voisins_dep(C)
    dep_c, dep_p, rang = defaultdict(list), defaultdict(list), defaultdict(int)
    for c in C:
        i = id_ville.get(c[1], 'c' + c[1])
        e = lieux[i]
        dep_c[c[2]].append([i, e[0], e[1], e[3], e[4], r4(e[5]), r4(e[6])])
    vus_p = set()
    for p in P:
        d = p[5]; row = rang[d]; rang[d] += 1
        i = pid(p)
        if i in vus_p or i not in lieux:
            continue
        vus_p.add(i); e = lieux[i]
        dep_p[d].append([i, e[0], e[1], e[3], e[7], r4(e[5]), r4(e[6]), row] + ([1] if len(e) > 9 else []))
    os.makedirs(os.path.join(SORTIE, 'dep'), exist_ok=True)
    for f in os.listdir(os.path.join(SORTIE, 'dep')):
        os.remove(os.path.join(SORTIE, 'dep', f))
    slug_dep = lambda d: f'{slugify(DEPS.get(d, d))}-{d.lower()}'
    liste = {}
    for d in sorted(dep_c, key=lambda d: (len(d) > 2, d.replace('2A', '20A').replace('2B', '20B'))):
        v = sorted(VOIS.get(d, ()), key=lambda x: x.replace('2A', '20A').replace('2B', '20B'))
        dump({'dep': d, 'nom': DEPS.get(d, d), 'slug': slug_dep(d), 'region': REG.get(d), 'voisins': v, 'c': dep_c[d], 'p': dep_p.get(d, [])}, f'dep/{d.lower()}.json')
        liste[d] = {'nom': DEPS.get(d, d), 'slug': slug_dep(d), 'region': REG.get(d), 'n': len(dep_c[d]), 'voisins': v}
    sans_region = [d for d in liste if not liste[d]['region']]
    if sans_region:
        print('départements sans région (ajouter à REGIONS) :', sans_region)
    dump({'v': 1, 'deps': liste, 'regions': {r: {'slug': slugify(r), 'deps': [d for d in L.split() if d in liste]} for r, L in REGIONS.items()}}, 'deps.json')
    dump({'v': 2, 'villes': villes_slug, 'exceptions': exceptions, 'deps': DEPS, 'stations': {s['id']: s['n'] for s in S}}, 'index.json')

    # plans du site : communes (par code postal), puis sommets/cols/stations (sans les « Domaine skiable » cachés)
    adr_c = [r[1] for k in sorted(par_cp) for r in par_cp[k]['c']]
    adr_p = [r[1] for d in sorted(par_dep_p, key=lambda d: (len(d) > 2, d)) for r in par_dep_p[d] if len(r) < 8]
    fichiers = []
    for nom, L in (('communes', adr_c), ('montagne', adr_p)):
        for k in range(0, len(L), PAR_PLAN):
            f = f'{nom}-{k // PAR_PLAN + 1}.xml'
            with open(os.path.join(SORTIE, 'plan', f), 'w', encoding='utf-8') as o:
                o.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
                for s in L[k:k + PAR_PLAN]:
                    o.write(f'<url><loc>{DOMAINE}/{s}</loc></url>\n')
                o.write('</urlset>\n')
            fichiers.append({'f': f, 'n': len(L[k:k + PAR_PLAN])})
    # maj : dernière vraie modification des données des lieux (fichiers d'entrée), pour les <lastmod> des plans du site
    maj = date_git('site/communes.json', 'site/sommets.json', 'stations3d.json', 'outils/codes_postaux.json', 'outils/seo_lieux.py')
    dump({'v': 2, 'maj': maj, 'plans': fichiers, 'stations': [s['id'] for s in S]}, 'plan.json')

    n_c = sum(1 for e in lieux.values() if e[7] in ('c', 'v')); n_p = len(lieux) - n_c
    print(f'{n_c} communes (dont {len(villes_slug)} grandes villes, {sum(1 for e in lieux.values() if len(e[8]) > 1)} à plusieurs codes postaux -> {len(alias)} redirections),'
          f' {n_p} sommets/cols/stations, {len(S)} fiches de stations de ski')
    print(f'adresses de sommets/cols hors règle simple : {len(exceptions)} ; plans : {[(x["f"], x["n"]) for x in fichiers]}')
    print(f'lieux.json : {os.path.getsize(os.path.join(SORTIE, "lieux.json")) / 1e6:.2f} Mo ; index.json : {os.path.getsize(os.path.join(SORTIE, "index.json")) / 1e3:.1f} ko ;'
          f' fichiers par code postal : {min(tailles.values()) / 1e3:.1f} à {max(tailles.values()) / 1e3:.0f} ko')
    for t in ('grenoble', 'paris', 'cherbourg', 'ajaccio', 'bastia', 'c38442'):
        print(' ', t, '->', '/' + lieux[t][0])


if __name__ == '__main__':
    main()
