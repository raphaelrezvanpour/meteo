"""Range les villages et lieux-dits habités (sortie de outils/hameaux.py) dans des fichiers À PART, que le site ne lit qu'à la demande (décision de
Raph, 17/12 : ne pas alourdir le site ; communes.json et les fichiers lus au démarrage ne changent pas).

Prévision de chaque lieu (le fond de la question : Chinaillon, 1 300 m, n'a pas la météo du Grand-Bornand, 950 m) :
  - un lieu reçoit SA PROPRE LIGNE de prévision (calculée par collecte.py à sa position et ramenée à son altitude, comme une commune : gradient
    local d'AROME, part de neige refaite à l'altitude du lieu) quand aucun point déjà calculé n'est assez proche de lui ;
  - sinon il prend la prévision du point le plus proche « équivalent » : à moins de R km ET à moins de DZ m d'altitude (commune, localité, ou
    lieu-dit qui a déjà sa ligne). Par défaut R = 2,5 km (deux mailles d'AROME) et DZ = 100 m (0,65 °C avec le gradient moyen) : l'écart de
    prévision est alors du même ordre que l'erreur de la prévision elle-même ;
  - garde-fou de coût (HAMEAUX_MAX, 30 000 lignes par défaut, ~+37 % de points pour la collecte) : au-delà, R et DZ sont élargis pas à pas
    (journal), jamais au-delà de 5 km / 250 m.
  Les villages (sorte « village » ou importance IGN la plus forte) passent en premier : ils deviennent les points de référence de leurs hameaux.

Fichiers écrits :
  site/complements/hameaux.json            {"c": lieux qui ont leur propre ligne, au format des communes : [nom, id, fichier, lat, lon, 0, altitude,
                                           [], [], commune]} ; lu par collecte.complements() (après Belgique, Suisse, Luxembourg), JAMAIS par le site.
                                           Fichier de prévisions : <dép>.h, <dép>.h2… (France), CH-VS.h… (500 lieux au plus par fichier, comme
                                           voisins_integrer.py) -> d/c/74.h.webp, d/m/74.h.json
  site/complements/hameaux/index.json      liste des morceaux de l'index de recherche (préfixes), lue à l'ouverture de la recherche (~5 ko)
  site/complements/hameaux/<préfixe>.json  index de recherche d'un préfixe du nom sans article (« chi », « lach », « saint-h ») : 600 lieux au plus,
                                           [nom, id sans « c », lat, lon, altitude, commune sans « c », prévision, département]
                                           prévision : « 74.h:12 » (fichier:ligne) ou « c74136 » (commune ou localité dont il prend la prévision,
                                           retrouvée par le site comme n'importe quelle commune : jamais désaccordée si communes.json change)
Ensuite : python outils/seo_lieux.py (adresses /<nom>-<code postal>, seo/lieux/h-*.json, seo/ids/h-*.json, plan du site).

  python outils/hameaux_integrer.py                       # sortie/hameaux/hameaux.json -> site/ (vraies données, workflow « Hameaux »)
  python outils/hameaux_integrer.py --echantillon F --site /tmp/copie/site    # ÉCHANTILLON DE TEST, seulement dans une copie du site
"""
import json, math, os, re, sys, unicodedata
from collections import Counter, defaultdict

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
arg = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
SITE = os.path.abspath(arg('--site', os.path.join(RACINE, 'site')))
ECH = arg('--echantillon')
TAILLE = int(os.environ.get('HAMEAUX_TAILLE', 500))        # lieux par fichier de prévisions
MAXB = int(os.environ.get('HAMEAUX_MORCEAU', 600))         # lieux par morceau de l'index de recherche
MAXP = int(os.environ.get('HAMEAUX_MAX', 30000))           # lignes de prévision propres, au plus
PAS = [(2.5, 100), (3, 150), (4, 200), (5, 250)]           # (R km, DZ m) essayés dans l'ordre


def slug_site(s):
    """Même règle que slug() de site/app.js (ligne 12) : accents retirés (U+0300 à U+036F), minuscules, tout le reste -> « - »."""
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not 0x300 <= ord(c) <= 0x36F).lower()
    return re.sub(r'[^a-z0-9]+', '-', s)


def cle(nom):
    """Clé de l'index de recherche : nom sans article (« Le Chinaillon » -> « chinaillon ») ; même règle que hCle() dans app.js."""
    return re.sub(r'^(?:le|la|les|l)-', '', slug_site(nom).strip('-'))


def km(a, b, c, d):
    return 6371 * math.hypot(math.radians(d - b) * math.cos(math.radians((a + c) / 2)), math.radians(c - a))


def morceaux_recherche(H):
    """Préfixes de 3 lettres, recoupés d'une lettre tant qu'un morceau dépasse MAXB lieux -> {préfixe: [lieux]}."""
    out = {}
    def coupe(L, n):
        G = defaultdict(list)
        for x in L: G[x['k'][:n]].append(x)
        for p, M in G.items():
            if len(M) <= MAXB or n >= 12: out[p] = M; continue
            court = [x for x in M if len(x['k']) <= n]       # clé entière déjà atteinte : reste dans le morceau « p »
            if court: out[p] = court
            coupe([x for x in M if len(x['k']) > n], n + 1)
    coupe([x for x in H if x['k']], 3)
    return out


def main():
    if ECH:
        if SITE == os.path.abspath(os.path.join(RACINE, 'site')) or not os.path.isdir(SITE):
            sys.exit("échantillon de test : seulement dans une copie du site (--site /tmp/…/site), jamais dans site/ du dépôt")
        E = json.load(open(ECH, encoding='utf-8'))
        if not E.get('ECHANTILLON_DE_TEST_NE_PAS_PUBLIER'): sys.exit('fichier d\'échantillon sans sa marque')
        BRUT = E['hameaux']; print('ÉCHANTILLON DE TEST (à ne jamais publier) :', len(BRUT), 'lieux')
    else:
        BRUT = json.load(open(os.path.join(arg('--source', os.path.join(RACINE, 'sortie')), 'hameaux', 'hameaux.json'), encoding='utf-8'))
    C = json.load(open(os.path.join(SITE, 'communes.json'), encoding='utf-8'))
    # points qui ont déjà une prévision (fichiers d/c) : communes françaises, communes et localités de Belgique, de Suisse, du Luxembourg
    P = [dict(la=c[3], lo=c[4], z=c[6] if len(c) > 6 else None, ref='c' + c[1]) for c in C]
    noms_par = {c[1]: c[0] for c in C}
    for p in ('be', 'ch', 'lu'):
        f = os.path.join(SITE, 'complements', p + '.json')
        if os.path.exists(f):
            for c in json.load(open(f, encoding='utf-8'))['c']:
                P.append(dict(la=c[3], lo=c[4], z=c[6] if len(c) > 6 else None, ref='c' + c[1])); noms_par[c[1]] = c[0]
    ids = set(); H = []
    for x in BRUT:
        nom, i, dep, la, lo, z, par, sorte = x[:8]
        if i in ids: sys.exit('identifiant en double ' + i)
        if par not in noms_par: print('commune inconnue, laissé de côté :', nom, i, par); continue
        if not re.fullmatch(r'(\d[\dAB]\d{3}[ho]\d+|(BE|CH|LU)H\d+)', i): sys.exit('identifiant inattendu ' + i)
        ids.add(i); H.append(dict(nom=nom, id=i, dep=dep, la=la, lo=lo, z=z, par=par, sorte=sorte or '', k=cle(nom)))
    # ordre : villages d'abord (points de référence de leurs hameaux), puis le reste ; ordre stable
    H.sort(key=lambda h: (0 if h['sorte'].lower() in ('village', 'bourg') else 1, h['dep'], h['k'], h['id']))

    def eclaircit(R, DZ):
        G = defaultdict(list)
        def pose(p): G[(int(p['la'] * 20), int(p['lo'] * 20))].append(p)
        for p in P: pose(p)
        propres, part = [], {}
        for h in H:
            best = None
            if h['z'] is not None:
                a, b = int(h['la'] * 20), int(h['lo'] * 20); r = int(R / 3.5) + 1
                for u in range(a - r, a + r + 1):
                    for v in range(b - r, b + r + 1):
                        for p in G.get((u, v), ()):
                            if p['z'] is None: continue
                            dz = abs(p['z'] - h['z'])
                            if dz > DZ: continue
                            d = km(h['la'], h['lo'], p['la'], p['lo'])
                            if d > R: continue
                            c = dz / DZ + d / R
                            if best is None or c < best[0]: best = (c, p, d, dz)
            if best: part[h['id']] = best
            else:
                propres.append(h); pose(dict(la=h['la'], lo=h['lo'], z=h['z'], ref=h))   # devient un point de référence
        return propres, part

    for R, DZ in PAS:
        propres, part = eclaircit(R, DZ)
        print(f'R = {R} km, DZ = {DZ} m : {len(propres)} lieux avec leur propre ligne de prévision, {len(part)} prennent celle d\'un point équivalent')
        if len(propres) <= MAXP: break
        print(f'  plus de {MAXP} lignes : on élargit')
    # fichiers de prévisions des lieux qui ont leur ligne
    G = defaultdict(list)
    for h in propres: G[h['dep']].append(h)
    lignes = []
    for d in sorted(G):
        for j, h in enumerate(sorted(G[d], key=lambda h: (h['k'], h['id']))):
            n = j // TAILLE; h['fichier'] = f'{d}.h' + (str(n + 1) if n else ''); h['row'] = j % TAILLE
            lignes.append([h['nom'], h['id'], h['fichier'], h['la'], h['lo'], 0, h['z'], [], [], h['par']])
    for h in H:
        if 'fichier' in h: h['src'] = f'{h["fichier"]}:{h["row"]}'
        else:
            p = part[h['id']][1]['ref']
            h['src'] = p if isinstance(p, str) else f'{p["fichier"]}:{p["row"]}'
    # écart entre chaque lieu et le point dont il prend la prévision
    E = [part[h['id']] for h in H if h['id'] in part]
    if E:
        dzs = sorted(e[3] for e in E); ds = sorted(e[2] for e in E)
        print(f'lieux qui prennent une prévision voisine : écart d\'altitude médian {dzs[len(dzs) // 2]:.0f} m (max {dzs[-1]:.0f}), distance médiane {ds[len(ds) // 2]:.1f} km (max {ds[-1]:.1f})')
    sans_alt = [h for h in H if h['z'] is None]
    if sans_alt: print(len(sans_alt), 'lieux sans altitude : prévision de leur commune', [h['nom'] for h in sans_alt[:10]])
    for h in sans_alt:
        if 'fichier' not in h: h['src'] = 'c' + h['par']
    os.makedirs(os.path.join(SITE, 'complements'), exist_ok=True)
    json.dump({'c': lignes}, open(os.path.join(SITE, 'complements', 'hameaux.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # vrais villages (sorte « village ») : liste pour seo_lieux.py (seuls indexés par Google)
    os.makedirs(os.path.join(SITE, 'complements', 'hameaux'), exist_ok=True)
    json.dump([[h['nom'], h['id']] for h in H if h['sorte'].lower() in ('village', 'bourg')], open(os.path.join(SITE, 'complements', 'hameaux', 'villages.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('vrais villages (indexés) :', sum(1 for h in H if h['sorte'].lower() in ('village', 'bourg')))
    # index de recherche, par préfixe
    D = os.path.join(SITE, 'complements', 'hameaux'); os.makedirs(D, exist_ok=True)
    for f in os.listdir(D):
        if f.endswith('.json'): os.remove(os.path.join(D, f))
    M = morceaux_recherche(H)
    r3 = lambda v: round(v, 3)
    for p, L in M.items():
        L.sort(key=lambda h: (h['k'], h['id']))
        json.dump({'h': [[h['nom'], h['id'], r3(h['la']), r3(h['lo']), h['z'], h['par'], h['src'], h['dep']] for h in L]},
                  open(os.path.join(D, p + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump({'v': 1, 'n': len(H), 'b': sorted(M)}, open(os.path.join(D, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    import gzip
    tz = lambda f: len(gzip.compress(open(f, 'rb').read(), 9))
    tailles = sorted(tz(os.path.join(D, p + '.json')) for p in M)
    pays = Counter('FR' if not h['dep'][:2].isalpha() else h['dep'][:2] for h in H); pp = Counter('FR' if not h['dep'][:2].isalpha() else h['dep'][:2] for h in propres)
    print(f'{len(H)} lieux cherchables {dict(pays)} ; {len(propres)} avec leur propre ligne de prévision {dict(pp)} en {len({h["fichier"] for h in propres})} fichiers')
    print(f'index de recherche : {len(M)} morceaux, compressés : médiane {tailles[len(tailles) // 2] / 1e3:.1f} ko, max {tailles[-1] / 1e3:.1f} ko ; '
          f'index.json {tz(os.path.join(D, "index.json")) / 1e3:.1f} ko ; site/complements/hameaux.json (collecte) {os.path.getsize(os.path.join(SITE, "complements", "hameaux.json")) / 1e6:.2f} Mo')
    for n in ('Chinaillon', 'Lachenal', 'Saint-Hugues', 'Arolla', 'Ovifat'):
        print(' ', n, [[h['nom'], h['id'], h['dep'], h['z'], noms_par.get(h['par']), h['src']] for h in H if h['k'] == cle(n)][:6])


if __name__ == '__main__':
    main()
