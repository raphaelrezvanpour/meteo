"""Villages et lieux-dits habités qui ne sont pas des communes (Chinaillon au Grand-Bornand, Lachenal, Saint-Hugues…) -> sortie/hameaux/
(à lancer sur une machine GitHub Actions, workflow « Hameaux » de la branche main ; ce poste n'a pas accès à ces sources).

Décisions de Raph (17/12) : villages et lieux-dits habités oui, quartiers de ville non ; ne pas alourdir le chargement du site ; France, Belgique,
Suisse, Luxembourg.

Sources (licences relevées le 18/12/2026) :
  France     IGN, BD TOPO, classe « zone_d_habitation » (zones d'habitation nommées : villages, hameaux, lieux-dits habités), service WFS de la
             Géoplateforme (data.geopf.fr) — Licence Ouverte 2.0 (Etalab) : réutilisation libre, commerciale comprise, mention « IGN – BD TOPO »
             et date. Seule la nature « Lieu-dit habité » est gardée : jamais « Quartier », « Château », « Grange », « Moulin », « Ruines ».
             Commune de chaque lieu : contours des communes (geo.api.gouv.fr, Admin Express de l'IGN, Licence Ouverte 2.0).
             Repli si le WFS de l'IGN ne répond pas (FR_SOURCE=osm, ou automatique) : OpenStreetMap place=village|hamlet (ODbL).
             Comparaison (FR_COMPARE=1, par défaut) : les mêmes lieux d'OpenStreetMap sont aussi lus pour compter ce que chaque source a en plus
             (journal et sources.json ; rien n'est gardé d'OpenStreetMap pour la France quand l'IGN a répondu).
  Belgique,  OpenStreetMap place=hamlet (ODbL 1.0, « © les contributeurs d'OpenStreetMap ») : les villes et villages (town, village) et, en Suisse,
  Suisse,    les localités de swisstopo sont déjà dans site/complements/be|ch|lu.json (outils/voisins.py) ; ici seulement les hameaux qui manquaient
  Luxembourg (la requête de voisins.py ne demandait que town|village alors que son en-tête parlait aussi de hameaux).
  Altitude   tuiles de relief Terrarium (Mapzen, AWS Open Data), comme les communes et les sommets.

Règles (rien n'est inventé ; tout ce qui est écarté est compté dans sources.json) :
  - quartiers : nature « Quartier » (IGN) jamais demandée ; place=suburb|quarter|neighbourhood (OSM) jamais demandés ; et, comme urbain() de
    voisins.py, aucun lieu à moins de 4 km du centre d'une commune de 30 000 habitants (6 km dès 150 000, 8 km dès 500 000), à moins de 2 km d'une
    commune de 10 000 habitants, ni à moins de 600 m du centre d'une commune (c'est le bourg lui-même) ;
  - noms génériques du bourg (« Chef-Lieu », « le Bourg », « le Village », « Centre ») : écartés ;
  - un lieu qui porte le nom d'une commune (ou d'une localité déjà connue) à moins de 6 km : c'est elle, écarté ;
  - doublons (même nom à moins de 1 km) : un seul gardé ; hors de France, pas de nom avec des chiffres (cases postales) ; grille de prévision de collecte.py : un lieu hors grille n'est pas gardé.

Sortie (sortie/hameaux/) :
  hameaux.json   [nom, identifiant, « département », lat, lon, altitude, commune (identifiant sans « c »), sorte]
                 identifiant : France « <INSEE de la commune>h<n° IGN> » (74136h12345678 ; OSM en repli : 74136o<n° OSM>),
                 Belgique, Suisse, Luxembourg « BEH<n° OSM> », « CHH… », « LUH… » ; « département » : 74, 2A, BE-WLX, CH-VS, LU ;
                 sorte : nature détaillée de l'IGN, ou place d'OSM (village, hamlet)
  sources.json   sources, licences, dates, comptes, écartés par règle, lieux témoins (Chinaillon, Lachenal…), comparaison IGN / OSM
Ensuite : python outils/hameaux_integrer.py (fichiers du site), python outils/seo_lieux.py (adresses).
"""
import json, math, os, re, sys, time
from collections import Counter, defaultdict
import numpy as np, requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voisins as VZ   # mêmes outils : slug, km, Overpass, relief, grille

OUT = os.path.join('sortie', 'hameaux'); os.makedirs(OUT, exist_ok=True)
UA = VZ.UA
J = {'sources': {}, 'avertissements': [], 'comptes': {}, 'ecartes': {}, 'temoins': {}, 'comparaison': {}}
TEMOINS = ['Chinaillon', 'Le Chinaillon', 'Lachenal', 'Saint-Hugues', 'Saint-Hilaire', 'Pralognan', 'Les Boucharels', 'Le Sappey', 'La Grave',
           'Les Hières', 'Le Casset', 'Le Monêtier', 'Fréjus', 'Barèges', 'Super-Bagnères', 'Bagnères', 'Gavarnie', 'Orcières', 'Prapoutel',
           'Chamrousse', 'Arolla', 'La Fouly', 'Ferpècle', 'La Sage', 'Villa', 'Les Haudères', 'Champex', 'Tohogne', 'Ovifat', 'Mont-Rigi']


def dit(*a):
    print(*a, flush=True)


def avert(m):
    dit('ATTENTION :', m); J['avertissements'].append(m)


def ecarte(regle, n=1):
    J['ecartes'][regle] = J['ecartes'].get(regle, 0) + n


GENERIQUES = re.compile(r'^(?:(?:le|la|les|l)[- ]?)?(?:bourg|chef[- ]lieu|village|centre|centre[- ]bourg|centre[- ]ville|ville)$', re.I)


def joli(n):
    """Nom de l'IGN (« le Chinaillon », « les Contamines ») -> « Le Chinaillon » : seule la première lettre change."""
    n = re.sub(r'\s+', ' ', (n or '').strip())
    return n[:1].upper() + n[1:] if n else n


def sans_article(s):
    return re.sub(r'^(?:le|la|les|l)-', '', s)


# ------------------------------------------------------------------ communes françaises : centres (site/communes.json) et contours (Admin Express)
def communes_fr():
    C = json.load(open('site/communes.json', encoding='utf-8'))   # [nom, insee, dép., lat, lon, pop, alt]
    return [dict(nom=c[0], id=c[1], dep=c[2], la=c[3], lo=c[4], pop=c[5] or 0, alt=c[6] if len(c) > 6 else None) for c in C]


def contours_fr(deps):
    """Contours des communes, département par département (geo.api.gouv.fr, Admin Express de l'IGN, Licence Ouverte 2.0) -> STRtree."""
    from shapely.geometry import shape
    from shapely.strtree import STRtree
    G, codes = [], []
    for d in sorted(deps):
        try:
            r = VZ.get(f'https://geo.api.gouv.fr/departements/{d}/communes', params={'format': 'geojson', 'geometry': 'contour', 'fields': 'code,nom'}, timeout=300)
            for f in r.json().get('features', []):
                try:
                    g = shape(f['geometry'])
                    if not g.is_valid: g = g.buffer(0)
                    G.append(g); codes.append(f['properties']['code'])
                except Exception: continue
        except Exception as e:
            avert(f'contours des communes du {d} illisibles ({repr(e)[:80]}) : commune la plus proche pour ses lieux')
    VZ.source('fr_contours', nom='Contours des communes (geo.api.gouv.fr, Admin Express, IGN)', url='https://geo.api.gouv.fr/', licence='Licence Ouverte 2.0 (Etalab)', communes=len(G))
    J['sources']['fr_contours'] = VZ.JOURNAL['sources']['fr_contours']
    return (STRtree(G), G, codes) if G else None


def commune_de(T, la, lo):
    from shapely.geometry import Point
    if not T: return None
    tree, G, codes = T; p = Point(lo, la)
    for i in tree.query(p):
        if G[int(i)].contains(p): return codes[int(i)]
    return None


# ------------------------------------------------------------------ IGN, BD TOPO (WFS de la Géoplateforme)
WFS = 'https://data.geopf.fr/wfs/ows'
TYPE_IGN = os.environ.get('IGN_TYPE', 'BDTOPO_V3:zone_d_habitation')
# natures détaillées d'un bâtiment seul (une ferme, une maison) : ce ne sont pas des villages ni des hameaux ; réglable (HAMEAUX_SEULS_EXCLUS)
SEULS = {x.strip().lower() for x in os.environ.get('HAMEAUX_SEULS_EXCLUS', 'maison,maison forestière,ferme,bergerie,cabane,refuge,chalet,abri,habitation,'
                                                   'quartier,lotissement,cité,camp,camping,zone d\'activité').split(',') if x.strip()}


def wfs(params, essais=5):
    base = {'SERVICE': 'WFS', 'VERSION': '2.0.0', 'REQUEST': 'GetFeature', 'TYPENAMES': TYPE_IGN, 'OUTPUTFORMAT': 'application/json', 'SRSNAME': 'CRS:84'}
    for k in range(essais):
        try:
            r = requests.get(WFS, params={**base, **params}, headers=UA, timeout=300); r.raise_for_status(); return r.json()
        except Exception as e:
            dit('  wfs essai', k + 1, repr(e)[:200]); time.sleep(10 * (k + 1))
    raise RuntimeError('WFS IGN injoignable')


def centre(g):
    """Point d'une géométrie GeoJSON (polygone : centre de la surface, toujours à l'intérieur ; point : lui-même) -> (lat, lon)."""
    from shapely.geometry import shape
    s = shape(g)
    p = s if s.geom_type == 'Point' else s.representative_point()
    return p.y, p.x


def ign():
    """Lieux-dits habités de la BD TOPO, tuile par tuile (1° x 1°) : [(nom, n° IGN, lat, lon, nature détaillée, importance)]."""
    t0 = time.time()
    essai = wfs({'COUNT': 1})
    f0 = (essai.get('features') or [None])[0]
    if not f0: raise RuntimeError('WFS IGN : aucune zone d\'habitation renvoyée')
    props = f0.get('properties', {}); geo = f0.get('geometry_name') or 'geometrie'
    dit('IGN : champs', sorted(props), '; géométrie', geo, '; exemple', {k: props[k] for k in list(props)[:12]})
    J['comptes']['ign_champs'] = sorted(props)
    k_nom = next((k for k in ('toponyme', 'nom', 'graphie_du_toponyme') if k in props), None)
    k_nat = next((k for k in ('nature',) if k in props), None)
    k_det = next((k for k in ('nature_detaillee', 'nature_detaillee_') if k in props), None)
    k_imp = next((k for k in ('importance',) if k in props), None)
    k_id = next((k for k in ('cleabs', 'id') if k in props), None)
    if not k_nom or not k_nat: raise RuntimeError(f'WFS IGN : champs inattendus {sorted(props)}')
    filtre = os.environ.get('IGN_FILTRE', f"{k_nat}='Lieu-dit habité' AND {k_nom} IS NOT NULL")
    L, vus, natures, importances = [], set(), Counter(), Counter()
    # forme du filtre d'emprise acceptée par le serveur (ordre des axes) : essayée sur une tuile des Alpes (Chartreuse, Grand-Bornand), qui en a forcément
    formes = [lambda x, y: f"BBOX({geo},{x},{y},{x + 1},{y + 1},'EPSG:4326')", lambda x, y: f"BBOX({geo},{x},{y},{x + 1},{y + 1},'CRS:84')",
              lambda x, y: f"BBOX({geo},{y},{x},{y + 1},{x + 1})"]
    bb = None
    for fo in formes:
        try:
            n = len(wfs({'COUNT': 50, 'CQL_FILTER': f'{filtre} AND {fo(5, 45)}'}, essais=2).get('features') or [])
            dit('  filtre d\'emprise', fo(5, 45), ':', n, 'lieux')
            if n: bb = fo; break
        except Exception as e: dit('  filtre d\'emprise refusé', fo(5, 45), repr(e)[:120])
    def lit(cql, nom):
        debut = 0
        while True:
            q = wfs({'COUNT': 5000, 'STARTINDEX': debut, 'SORTBY': k_id or k_nom, 'CQL_FILTER': cql})
            F = q.get('features') or []
            for f in F:
                p = f.get('properties') or {}; i = str(p.get(k_id) or f.get('id'))
                if i in vus: continue
                vus.add(i)
                try: la, lo = centre(f['geometry'])
                except Exception: ecarte('ign_geometrie_illisible'); continue
                if la < 30 and lo > 30: la, lo = lo, la   # ordre des axes inversé par le serveur
                natures[(p.get(k_nat), p.get(k_det) if k_det else None)] += 1; importances[str(p.get(k_imp)) if k_imp else '-'] += 1
                L.append((joli(p.get(k_nom)), re.sub(r'\D', '', i).lstrip('0') or i, la, lo, (p.get(k_det) or '') if k_det else '', str(p.get(k_imp) or '') if k_imp else ''))
            debut += len(F)
            if len(F) < 5000: break
        dit(f'  {nom} : {len(L)} lieux au total ({round(time.time() - t0)} s)')
    if bb:   # France métropolitaine et Corse (grille de prévision de collecte.py), tuile par tuile : pas de pagination profonde
        for x in range(-5, 10):
            for y in range(41, 52): lit(f'{filtre} AND {bb(x, y)}', f'tuile {x},{y}')
    else:
        avert('WFS IGN : aucun filtre d\'emprise accepté, lecture de toute la France page par page (plus lent)'); lit(filtre, 'France')
    J['comptes']['ign_natures'] = {f'{a} / {b}': n for (a, b), n in natures.most_common(60)}
    J['comptes']['ign_importances'] = dict(importances.most_common())
    VZ.source('fr_ign', nom=f'IGN, BD TOPO, {TYPE_IGN} (WFS Géoplateforme), filtre : {filtre}', url=WFS, licence='Licence Ouverte 2.0 (Etalab) — mention « IGN – BD TOPO »', objets=len(L))
    J['sources']['fr_ign'] = VZ.JOURNAL['sources']['fr_ign']
    dit('IGN :', len(L), 'lieux-dits habités en', round(time.time() - t0), 's ; natures détaillées', natures.most_common(20), '; importances', importances.most_common())
    return L


def osm_fr():
    """Villages et hameaux d'OpenStreetMap en France (repli et comparaison), en 6 morceaux : [(nom, n° OSM, lat, lon, place, '')]."""
    L = []
    for (a, b, c, d) in [(41, -5.5, 44.5, 3), (41, 3, 44.5, 10), (44.5, -5.5, 47.5, 3), (44.5, 3, 47.5, 10), (47.5, -5.5, 51.6, 3), (47.5, 3, 51.6, 10)]:
        E = VZ.overpass(f'area["ISO3166-1"="FR"][admin_level=2]->.a;node["place"~"^(village|hamlet)$"]["name"](area.a)({a},{b},{c},{d});out body;', f'France {a},{b}', requis=False)
        L += [(e['tags'].get('name'), str(e['id']), e['lat'], e['lon'], e['tags'].get('place'), '') for e in E if e.get('tags', {}).get('name')]
    L = list({x[1]: x for x in L}.values())
    VZ.source('fr_osm', nom='OpenStreetMap, villages et hameaux (place=village|hamlet), France', url='https://www.openstreetmap.org/copyright',
              licence='ODbL 1.0 (© les contributeurs d\'OpenStreetMap)', objets=len(L))
    J['sources']['fr_osm'] = VZ.JOURNAL['sources']['fr_osm']
    return L


# ------------------------------------------------------------------ règles communes
def rayon_urbain(pop):
    return 8 if pop >= 5e5 else 6 if pop >= 1.5e5 else 4 if pop >= 3e4 else 2 if pop >= 1e4 else .6


class Grille:
    """Recherche rapide des communes proches (cases de 0,1°)."""
    def __init__(s, C):
        s.g = defaultdict(list)
        for c in C: s.g[(int(c['la'] * 10), int(c['lo'] * 10))].append(c)
    def autour(s, la, lo, r=1):
        a, b = int(la * 10), int(lo * 10)
        for i in range(a - r, a + r + 1):
            for j in range(b - r, b + r + 1): yield from s.g.get((i, j), ())


def filtre(L, C, deja_noms, pays, T=None, parent_par_proche=True):
    """L : [(nom, n°, lat, lon, sorte, importance)] -> lieux gardés (dict), d'après les règles de l'en-tête."""
    G = Grille(C); noms = defaultdict(list)
    for c in deja_noms:
        noms[VZ.slug(c['nom'])].append(c)
        noms[sans_article(VZ.slug(c['nom']))].append(c)
    out, vus = [], defaultdict(list)
    for (n, i, la, lo, sorte, imp) in L:
        if not n or not VZ.dans_grille(la, lo): ecarte(f'{pays}_hors_grille'); continue
        if pays != 'fr' and re.search(r'\d', n) or re.fullmatch(r'[\d\s]+', n): ecarte(f'{pays}_nom_avec_chiffres'); continue   # France : « Courchevel 1850 », « Pra-Loup 1600 » gardés
        if GENERIQUES.match(n.strip()): ecarte(f'{pays}_nom_generique_du_bourg'); continue
        if sorte and sorte.strip().lower() in SEULS: ecarte(f'{pays}_batiment_seul_{sorte.strip().lower()}'); continue
        s = VZ.slug(n)
        if any(VZ.km(la, lo, c['la'], c['lo']) < 6 for c in noms.get(s, []) + noms.get(sans_article(s), [])): ecarte(f'{pays}_meme_nom_qu_une_commune'); continue
        proches = [(VZ.km(la, lo, c['la'], c['lo']), c) for c in G.autour(la, lo)]
        if any(d < rayon_urbain(c['pop'] or 0) for d, c in proches): ecarte(f'{pays}_quartier_ou_bourg'); continue
        if any(VZ.km(la, lo, a, b) < 1 for (a, b) in vus[sans_article(s)]): ecarte(f'{pays}_doublon'); continue
        par = commune_de(T, la, lo) if T else None
        if not par:
            if not parent_par_proche: ecarte(f'{pays}_sans_commune'); continue
            ext = [(d, c) for d, c in proches] or [(VZ.km(la, lo, c['la'], c['lo']), c) for c in G.autour(la, lo, 3)]
            if not ext: ecarte(f'{pays}_sans_commune'); continue
            par = min(ext, key=lambda x: x[0])[1]['id']
        vus[sans_article(s)].append((la, lo))
        out.append(dict(nom=n, n=i, la=round(la, 4), lo=round(lo, 4), sorte=sorte, imp=imp, par=par))
    return out


# ------------------------------------------------------------------ comparaison IGN / OSM (France)
def compare(A, B, nomA, nomB):
    """Lieux de A sans équivalent dans B (même nom sans article à moins de 1,5 km), et réciproquement."""
    def idx(L):
        g = defaultdict(list)
        for x in L: g[sans_article(VZ.slug(x['nom']))].append(x)
        return g
    IA, IB = idx(A), idx(B)
    seul = lambda L, I: [x for x in L if not any(VZ.km(x['la'], x['lo'], y['la'], y['lo']) < 1.5 for y in I.get(sans_article(VZ.slug(x['nom'])), []))]
    a, b = seul(A, IB), seul(B, IA)
    J['comparaison'] = {nomA: len(A), nomB: len(B), f'{nomA}_seulement': len(a), f'{nomB}_seulement': len(b),
                        f'exemples_{nomA}_seulement': [x['nom'] for x in a[:40]], f'exemples_{nomB}_seulement': [x['nom'] for x in b[:40]]}
    dit('comparaison :', json.dumps(J['comparaison'], ensure_ascii=False)[:1500])


def main():
    t0 = time.time()
    CF = communes_fr()
    T = contours_fr({c['dep'] for c in CF if not c['dep'].startswith('97')})
    src = os.environ.get('FR_SOURCE', 'ign').lower(); FR_osm = None
    try:
        if src != 'ign': raise RuntimeError('FR_SOURCE=' + src)
        brut = ign(); prefixe = 'h'
    except Exception as e:
        avert(f'IGN indisponible ou écarté ({repr(e)[:160]}) : OpenStreetMap pour la France')
        brut = osm_fr(); prefixe = 'o'; FR_osm = brut
    FR = filtre(brut, CF, CF, 'fr', T)
    for x in FR: x['id'] = f'{x["par"]}{prefixe}{x["n"]}'
    depc = {c['id']: c['dep'] for c in CF}
    FR = [dict(x, dep=depc.get(x['par'])) for x in FR if depc.get(x['par'])]
    if os.environ.get('FR_COMPARE', '1') == '1' and prefixe == 'h':
        try:
            O = filtre(osm_fr(), CF, CF, 'osm_fr_comparaison', T); compare(FR, O, 'ign', 'osm')
            # vrais villages : lieu-dit de l'IGN qui est un « village » d'OpenStreetMap (même nom sans article à moins de 1,5 km). Ils servent de
            # points de référence (leur propre prévision, hameaux_integrer.py) et sont les seuls indexés par Google (seo_lieux.py) : le Chinaillon
            # prenait la prévision de La Bouvardière et n'était pas indexé (18/12)
            V = defaultdict(list)
            for y in O:
                if (y.get('sorte') or '').lower() == 'village': V[sans_article(VZ.slug(y['nom']))].append(y)
            nv = 0
            for x in FR:
                if any(VZ.km(x['la'], x['lo'], y['la'], y['lo']) < 1.5 for y in V.get(sans_article(VZ.slug(x['nom'])), [])):
                    x['sorte'] = 'village'; nv += 1
            J['comptes']['fr_villages_osm'] = nv; dit(f'vrais villages (village d\'OpenStreetMap) : {nv} lieux-dits de l\'IGN sur {len(FR)}')
        except Exception as e: avert('comparaison IGN / OSM impossible : ' + repr(e)[:160])
    # Belgique, Suisse, Luxembourg : hameaux d'OpenStreetMap ; communes et localités déjà connues (site/complements/<pays>.json)
    ETR = []
    for pays in ('BE', 'CH', 'LU'):
        f = f'site/complements/{pays.lower()}.json'
        if not os.path.exists(f): avert(f'{f} absent : pas de hameaux pour {pays}'); continue
        X = json.load(open(f, encoding='utf-8'))['c']
        CX = [dict(nom=c[0], id=c[1], dep=c[2].split('.')[0], la=c[3], lo=c[4], pop=c[5] or 0, alt=c[6] if len(c) > 6 else None) for c in X if not (len(c) > 9 and c[9])]
        LX = [dict(nom=c[0], la=c[3], lo=c[4]) for c in X] + [dict(nom=a, la=c[3], lo=c[4]) for c in X for a in (c[7] if len(c) > 7 else [])]
        E = VZ.overpass(VZ.ZONE[pays] + 'node["place"="hamlet"]["name"](area.a);out body;', f'hameaux {pays}', requis=False)
        L = []
        for e in E:
            t = e.get('tags', {}); n = t.get('name:fr') if pays == 'BE' and t.get('name:fr') else t.get('name')
            if n and ' - ' in n and pays == 'BE': n = n.split(' - ')[0].strip()
            L.append((n, str(e['id']), e['lat'], e['lon'], 'hamlet', ''))
        G = filtre(L, CX, CX + LX, pays.lower())
        depx = {c['id']: c['dep'] for c in CX}
        ETR += [dict(x, id=f'{pays}H{x["n"]}', dep=depx[x['par']]) for x in G]
        VZ.source(f'{pays.lower()}_hameaux', nom=f'OpenStreetMap, hameaux (place=hamlet), {pays}', url='https://www.openstreetmap.org/copyright',
                  licence='ODbL 1.0 (© les contributeurs d\'OpenStreetMap)', objets=len(E), gardes=len(G))
        J['sources'][f'{pays.lower()}_hameaux'] = VZ.JOURNAL['sources'][f'{pays.lower()}_hameaux']
    TOUS = FR + ETR
    VZ.altitudes(TOUS)
    sans_alt = [x for x in TOUS if x.get('alt') is None]
    if sans_alt: avert(f'{len(sans_alt)} lieux sans altitude (tuile de relief illisible) : {[x["nom"] for x in sans_alt[:10]]}')
    TOUS.sort(key=lambda x: (x['dep'] or '', VZ.slug(x['nom'])))
    json.dump([[x['nom'], x['id'], x['dep'], x['la'], x['lo'], x.get('alt'), x['par'], x['sorte']] for x in TOUS], open(f'{OUT}/hameaux.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    J['comptes'].update({'gardes': dict(Counter(('FR' if not x['dep'][:2].isalpha() else x['dep'][:2]) for x in TOUS)), 'source_france': 'IGN' if prefixe == 'h' else 'OpenStreetMap',
                         'par_departement': dict(Counter(x['dep'] for x in TOUS).most_common())})
    for n in TEMOINS:
        s = sans_article(VZ.slug(n))
        J['temoins'][n] = [[x['nom'], x['id'], x['dep'], x['la'], x['lo'], x.get('alt'), x['par'], x['sorte']] for x in TOUS if sans_article(VZ.slug(x['nom'])) == s][:12]
    J['date'] = time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime()); J['duree_s'] = round(time.time() - t0)
    json.dump(J, open(f'{OUT}/sources.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    dit(json.dumps({k: J[k] for k in ('comptes', 'ecartes')}, ensure_ascii=False)[:4000])
    for n in ('Chinaillon', 'Lachenal', 'Saint-Hugues', 'Arolla', 'Ovifat'): dit(' témoin', n, J['temoins'].get(n))
    dit('fini en', round(time.time() - t0), 's ;', len(J['avertissements']), 'avertissements')


if __name__ == '__main__':
    main()
