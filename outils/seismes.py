"""Séismes et volcans : données de la page « Suivi des séismes et des volcans » d'Embellie.

Sources (sans clé) :
- monde : USGS (flux GeoJSON, séismes de magnitude 4,5 et plus des 30 derniers jours ; API « count » pour « d'habitude ») ;
- France métropolitaine : RéNaSS / BCSF (FDSN, api.franceseisme.fr), complété par l'EMSC (seismicportal.eu, FDSN) pour les pays voisins,
  les Antilles et La Réunion ;
- volcans : Smithsonian Global Volcanism Program (services WFS et rapport hebdomadaire RSS) ;
- limites des plaques : PB2002 (Bird, 2003), version GeoJSON de github.com/fraxen/tectonicplates (gardée en cache).

Entrées : le dossier de cache (branche « seismes » reprise par le workflow) ; sortie : jour.json + cartes .webp + cache mis à jour,
et pour la seule page : detail.json (séismes des 30 jours pour la carte, monde et pays francophones ; l'année en courbe) et notables.json (M4+ depuis 1990).
Usage : python outils/seismes.py [--synthetique]   (le mode synthétique fabrique de fausses données pour tester sans réseau)
Variables : SEISMES_SORTIE (défaut sortie_seismes), SEISMES_CACHE (défaut <sortie>/cache), SEISMES_MAINTENANT (ISO UTC, pour forcer l'heure).
"""
import datetime as dt, io, json, math, os, re, sys, time, traceback, urllib.parse
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo
import numpy as np
from PIL import Image, ImageDraw

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('SEISMES_SORTIE', 'sortie_seismes')
CACHE = os.environ.get('SEISMES_CACHE', os.path.join(SORTIE, 'cache'))
os.makedirs(SORTIE, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

PARIS = ZoneInfo('Europe/Paris')
UTC = dt.timezone.utc
NOW = dt.datetime.fromisoformat(os.environ['SEISMES_MAINTENANT'].replace('Z', '+00:00')) if os.environ.get('SEISMES_MAINTENANT') else \
    (dt.datetime(2026, 12, 12, 7, 40, tzinfo=UTC) if SYNTH else dt.datetime.now(UTC))
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
NB = ' '
def fr(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def r2(v, n=2): return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
def jm(d): return f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'
def maj1(s): return s[:1].upper() + s[1:] if s else s

def lit_json(f, defaut):
    try: return json.load(open(os.path.join(CACHE, f), encoding='utf-8'))
    except Exception: return defaut
def ecrit_json(f, o):
    json.dump(o, open(os.path.join(CACHE, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ====================================================================== accès au réseau
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-seismes (github.com/raphaelrezvanpour/meteo)'
def _get(url, timeout=90, essais=3, ok204=False):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout)
            if r.status_code == 200: return r
            if r.status_code == 204 and ok204: return r     # FDSN : 204 = aucun séisme
            err = f'HTTP {r.status_code} {r.text[:300]!r}'
            if r.status_code in (400, 404): break
        except Exception as e: err = repr(e)[:300]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url[:180]} : {err}')

# ====================================================================== lieux
# pays et régions (texte anglais des catalogues → français, avec l'article pour « au Japon », « au large du Japon »)
PAYS = {   # clé en minuscules : (nom, article)  article : le, la, l, les, '' (sans article : « à Cuba »)
    'japan': ('Japon', 'le'), 'indonesia': ('Indonésie', 'l'), 'chile': ('Chili', 'le'), 'peru': ('Pérou', 'le'), 'mexico': ('Mexique', 'le'),
    'philippines': ('Philippines', 'les'), 'papua new guinea': ('Papouasie-Nouvelle-Guinée', 'la'), 'tonga': ('Tonga', 'les'),
    'fiji': ('Fidji', 'les'), 'vanuatu': ('Vanuatu', 'le'), 'solomon islands': ('îles Salomon', 'les'), 'new zealand': ('Nouvelle-Zélande', 'la'),
    'russia': ('Russie', 'la'), 'china': ('Chine', 'la'), 'taiwan': ('Taïwan', ''), 'turkey': ('Turquie', 'la'), 'türkiye': ('Turquie', 'la'),
    'turkiye': ('Turquie', 'la'), 'iran': ('Iran', 'l'), 'afghanistan': ('Afghanistan', 'l'), 'pakistan': ('Pakistan', 'le'), 'india': ('Inde', 'l'),
    'nepal': ('Népal', 'le'), 'myanmar': ('Birmanie', 'la'), 'burma': ('Birmanie', 'la'), 'greece': ('Grèce', 'la'), 'italy': ('Italie', 'l'),
    'argentina': ('Argentine', 'l'), 'bolivia': ('Bolivie', 'la'), 'ecuador': ('Équateur', 'l'), 'colombia': ('Colombie', 'la'),
    'guatemala': ('Guatemala', 'le'), 'el salvador': ('Salvador', 'le'), 'nicaragua': ('Nicaragua', 'le'), 'costa rica': ('Costa Rica', 'le'),
    'panama': ('Panama', 'le'), 'honduras': ('Honduras', 'le'), 'puerto rico': ('Porto Rico', ''), 'dominican republic': ('République dominicaine', 'la'),
    'haiti': ('Haïti', ''), 'cuba': ('Cuba', ''), 'jamaica': ('Jamaïque', 'la'), 'venezuela': ('Venezuela', 'le'),
    'new caledonia': ('Nouvelle-Calédonie', 'la'), 'wallis and futuna': ('Wallis-et-Futuna', ''), 'french polynesia': ('Polynésie française', 'la'),
    'northern mariana islands': ('îles Mariannes du Nord', 'les'), 'guam': ('Guam', ''), 'micronesia': ('Micronésie', 'la'),
    'marshall islands': ('îles Marshall', 'les'), 'american samoa': ('Samoa américaines', 'les'), 'samoa': ('Samoa', 'les'),
    'kyrgyzstan': ('Kirghizistan', 'le'), 'tajikistan': ('Tadjikistan', 'le'), 'kazakhstan': ('Kazakhstan', 'le'), 'uzbekistan': ('Ouzbékistan', 'l'),
    'mongolia': ('Mongolie', 'la'), 'algeria': ('Algérie', 'l'), 'morocco': ('Maroc', 'le'), 'tunisia': ('Tunisie', 'la'), 'egypt': ('Égypte', 'l'),
    'ethiopia': ('Éthiopie', 'l'), 'kenya': ('Kenya', 'le'), 'tanzania': ('Tanzanie', 'la'), 'mozambique': ('Mozambique', 'le'),
    'malawi': ('Malawi', 'le'), 'democratic republic of the congo': ('République démocratique du Congo', 'la'), 'congo': ('Congo', 'le'),
    'south africa': ('Afrique du Sud', 'l'), 'iceland': ('Islande', 'l'), 'portugal': ('Portugal', 'le'), 'spain': ('Espagne', 'l'),
    'albania': ('Albanie', 'l'), 'croatia': ('Croatie', 'la'), 'bosnia and herzegovina': ('Bosnie-Herzégovine', 'la'), 'romania': ('Roumanie', 'la'),
    'cyprus': ('Chypre', ''), 'lebanon': ('Liban', 'le'), 'syria': ('Syrie', 'la'), 'israel': ('Israël', ''), 'iraq': ('Irak', 'l'),
    'saudi arabia': ('Arabie saoudite', 'l'), 'yemen': ('Yémen', 'le'), 'oman': ('Oman', ''), 'djibouti': ('Djibouti', ''), 'eritrea': ('Érythrée', 'l'),
    'somalia': ('Somalie', 'la'), 'bangladesh': ('Bangladesh', 'le'), 'bhutan': ('Bhoutan', 'le'), 'sri lanka': ('Sri Lanka', 'le'),
    'thailand': ('Thaïlande', 'la'), 'vietnam': ('Viêt Nam', 'le'), 'laos': ('Laos', 'le'), 'malaysia': ('Malaisie', 'la'),
    'timor leste': ('Timor oriental', 'le'), 'timor-leste': ('Timor oriental', 'le'), 'east timor': ('Timor oriental', 'le'),
    'australia': ('Australie', 'l'), 'antarctica': ('Antarctique', 'l'), 'canada': ('Canada', 'le'), 'united states': ('États-Unis', 'les'),
    'france': ('France', 'la'), 'switzerland': ('Suisse', 'la'), 'germany': ('Allemagne', 'l'), 'austria': ('Autriche', 'l'), 'slovenia': ('Slovénie', 'la'),
    'serbia': ('Serbie', 'la'), 'montenegro': ('Monténégro', 'le'), 'north macedonia': ('Macédoine du Nord', 'la'), 'bulgaria': ('Bulgarie', 'la'),
    'georgia': ('Géorgie', 'la'), 'armenia': ('Arménie', 'l'), 'azerbaijan': ('Azerbaïdjan', 'l'), 'south korea': ('Corée du Sud', 'la'),
    'north korea': ('Corée du Nord', 'la'), 'brunei': ('Brunei', 'le'), 'cameroon': ('Cameroun', 'le'), 'uganda': ('Ouganda', 'l'),
    'rwanda': ('Rwanda', 'le'), 'burundi': ('Burundi', 'le'), 'zambia': ('Zambie', 'la'), 'madagascar': ('Madagascar', ''),
    'comoros': ('Comores', 'les'), 'mayotte': ('Mayotte', ''), 'reunion': ('La Réunion', ''), 'réunion': ('La Réunion', ''),
    'guadeloupe': ('Guadeloupe', 'la'), 'martinique': ('Martinique', 'la'), 'saint lucia': ('Sainte-Lucie', ''), 'dominica': ('Dominique', 'la'),
    'montserrat': ('Montserrat', ''), 'trinidad and tobago': ('Trinité-et-Tobago', ''), 'barbados': ('Barbade', 'la'),
    'saint vincent and the grenadines': ('Saint-Vincent-et-les-Grenadines', ''), 'grenada': ('Grenade', 'la'), 'bermuda': ('Bermudes', 'les'),
    'norway': ('Norvège', 'la'), 'svalbard': ('Svalbard', 'le'), 'jan mayen': ('Jan Mayen', ''), 'greenland': ('Groenland', 'le'),
    'kuwait': ('Koweït', 'le'), 'united kingdom': ('Royaume-Uni', 'le'), 'ireland': ('Irlande', 'l'), 'belgium': ('Belgique', 'la'),
    'netherlands': ('Pays-Bas', 'les'), 'luxembourg': ('Luxembourg', 'le'), 'monaco': ('Monaco', ''), 'andorra': ('Andorre', ''),
    'slovakia': ('Slovaquie', 'la'), 'czechia': ('Tchéquie', 'la'), 'hungary': ('Hongrie', 'la'), 'poland': ('Pologne', 'la'),
    'ukraine': ('Ukraine', 'l'), 'moldova': ('Moldavie', 'la'), 'libya': ('Libye', 'la'), 'sudan': ('Soudan', 'le'), 'south sudan': ('Soudan du Sud', 'le'),
}
# états des États-Unis et régions sans pays (océans, dorsales, archipels) : (lieu, article, « en mer » forcé ?)
REGIONS = {
    'alaska': ('Alaska', 'l', None), 'aleutian islands': ('îles Aléoutiennes (Alaska)', 'les', True), 'hawaii': ('Hawaï', '', None),
    'california': ('Californie', 'la', None), 'oregon': ('Oregon', 'l', None), 'washington': ('État de Washington', 'l', None),
    'nevada': ('Nevada', 'le', None), 'idaho': ('Idaho', 'l', None), 'montana': ('Montana', 'le', None), 'utah': ('Utah', 'l', None),
    'wyoming': ('Wyoming', 'le', None), 'oklahoma': ('Oklahoma', 'l', None), 'texas': ('Texas', 'le', None), 'new mexico': ('Nouveau-Mexique', 'le', None),
    'mid-atlantic ridge': ('dorsale médio-atlantique', 'la', True), 'northern mid-atlantic ridge': ('dorsale médio-atlantique', 'la', True),
    'southern mid-atlantic ridge': ('dorsale médio-atlantique', 'la', True), 'central mid-atlantic ridge': ('dorsale médio-atlantique', 'la', True),
    'reykjanes ridge': ('dorsale de Reykjanes, au sud de l’Islande', 'la', True), 'south sandwich islands': ('îles Sandwich du Sud', 'les', True),
    'south georgia': ('Géorgie du Sud', 'la', True), 'kuril islands': ('îles Kouriles', 'les', True), 'kuril\'sk': ('îles Kouriles', 'les', True),
    'east pacific rise': ('dorsale du Pacifique Est', 'la', True), 'pacific-antarctic ridge': ('dorsale Pacifique-Antarctique', 'la', True),
    'southwest indian ridge': ('dorsale sud-ouest indienne', 'la', True), 'southeast indian ridge': ('dorsale sud-est indienne', 'la', True),
    'western indian-antarctic ridge': ('dorsale Indien-Antarctique, au sud de l’Australie', 'la', True), 'eastern indian-antarctic ridge': ('dorsale Indien-Antarctique', 'la', True),
    'indian-antarctic ridge': ('dorsale Indien-Antarctique', 'la', True), 'mid-indian ridge': ('dorsale centrale indienne', 'la', True),
    'south of australia': ('au sud de l’Australie', None, True), 'west of australia': ('à l’ouest de l’Australie', None, True), 'south of africa': ('au sud de l’Afrique', None, True),
    'south of panama': ('au sud du Panama', None, True), 'off the coast of central america': ('au large de l’Amérique centrale', None, True),
    'southern east pacific rise': ('dorsale du Pacifique Est', 'la', True), 'northern east pacific rise': ('dorsale du Pacifique Est', 'la', True),
    'chile rise': ('dorsale du Chili', 'la', True), 'galapagos triple junction': ('jonction des Galápagos', 'la', True), 'galapagos islands': ('îles Galápagos (Équateur)', 'les', None),
    'mid-atlantic ridge': ('dorsale médio-atlantique', 'la', True), 'atlantic-indian ridge': ('dorsale Atlantique-Indien', 'la', True), 'knipovich ridge': ('dorsale de Knipovitch, à l’ouest du Svalbard', 'la', True),
    'jan mayen island': ('île Jan Mayen (Norvège)', 'l', None), 'greenland sea': ('mer du Groenland', 'la', True), 'norwegian sea': ('mer de Norvège', 'la', True),
    'ligurian sea': ('mer Ligure', 'la', True), 'tyrrhenian sea': ('mer Tyrrhénienne', 'la', True), 'adriatic sea': ('mer Adriatique', 'la', True),
    'ionian sea': ('mer Ionienne', 'la', True), 'aegean sea': ('mer Égée', 'la', True), 'alboran sea': ('mer d’Alboran', 'la', True), 'balearic islands': ('îles Baléares (Espagne)', 'les', None),
    'bay of biscay': ('golfe de Gascogne', 'le', True), 'english channel': ('Manche', 'la', True), 'north sea': ('mer du Nord', 'la', True),
    'central indian ridge': ('dorsale centrale indienne', 'la', True), 'carlsberg ridge': ('dorsale de Carlsberg', 'la', True),
    'owen fracture zone': ('zone de fracture d’Owen', 'la', True), 'easter island': ('île de Pâques', 'l', True), 'macquarie island': ('île Macquarie', 'l', True),
    'balleny islands': ('îles Balleny', 'les', True), 'prince edward islands': ('îles du Prince-Édouard', 'les', True), 'kermadec islands': ('îles Kermadec', 'les', True),
    'south of the fiji islands': ('au sud des îles Fidji', None, True), 'fiji islands': ('Fidji', 'les', None), 'tonga islands': ('Tonga', 'les', None),
    'banda sea': ('mer de Banda (Indonésie)', 'la', True), 'molucca sea': ('mer des Moluques (Indonésie)', 'la', True), 'ceram sea': ('mer de Seram (Indonésie)', 'la', True),
    'celebes sea': ('mer de Célèbes', 'la', True), 'bonin islands': ('îles Bonin (Japon)', 'les', True), 'izu islands': ('îles Izu (Japon)', 'les', True),
    'ryukyu islands': ('îles Ryūkyū (Japon)', 'les', True), 'volcano islands': ('îles Volcano (Japon)', 'les', True), 'santa cruz islands': ('îles Santa Cruz (Salomon)', 'les', None),
    'loyalty islands': ('îles Loyauté (Nouvelle-Calédonie)', 'les', None), 'mariana islands': ('îles Mariannes', 'les', None), 'kamchatka': ('Kamtchatka (Russie)', 'le', None),
    'sea of okhotsk': ('mer d’Okhotsk', 'la', True), 'philippine islands region': ('Philippines', 'les', None), 'mindanao': ('Mindanao (Philippines)', '', None),
    'sumatra': ('Sumatra (Indonésie)', '', None), 'java': ('Java (Indonésie)', '', None), 'bali': ('Bali (Indonésie)', '', None), 'sulawesi': ('Célèbes (Indonésie)', '', None),
    'new britain': ('Nouvelle-Bretagne (Papouasie-Nouvelle-Guinée)', 'la', None), 'new ireland': ('Nouvelle-Irlande (Papouasie-Nouvelle-Guinée)', 'la', None),
    'bougainville': ('Bougainville (Papouasie-Nouvelle-Guinée)', '', None), 'hokkaido': ('Hokkaidō (Japon)', '', None), 'honshu': ('Honshū (Japon)', '', None),
    'kyushu': ('Kyūshū (Japon)', '', None), 'crete': ('Crète (Grèce)', 'la', None), 'dodecanese islands': ('Dodécanèse (Grèce)', 'le', None),
    'azores': ('Açores (Portugal)', 'les', None), 'canary islands': ('Canaries (Espagne)', 'les', None), 'gulf of california': ('golfe de Californie', 'le', True),
    'gulf of alaska': ('golfe d’Alaska', 'le', True), 'gulf of aden': ('golfe d’Aden', 'le', True), 'red sea': ('mer Rouge', 'la', True),
    'caribbean sea': ('mer des Caraïbes', 'la', True), 'leeward islands': ('Petites Antilles', 'les', None), 'windward islands': ('Petites Antilles', 'les', None),
    'drake passage': ('passage de Drake', 'le', True), 'scotia sea': ('mer de Scotia', 'la', True), 'bismarck sea': ('mer de Bismarck', 'la', True),
    'solomon sea': ('mer des Salomon', 'la', True), 'tasman sea': ('mer de Tasman', 'la', True), 'timor sea': ('mer de Timor', 'la', True),
    'andaman islands': ('îles Andaman (Inde)', 'les', None), 'nicobar islands': ('îles Nicobar (Inde)', 'les', None), 'xizang': ('Tibet (Chine)', 'le', None),
    'tibet': ('Tibet (Chine)', 'le', None), 'xinjiang': ('Xinjiang (Chine)', 'le', None), 'hindu kush': ('Hindou Kouch (Afghanistan)', 'l', None),
}
def _cle(t): return t.lower().replace('’', "'").strip()
def _art_dans(nom, art):
    if art == 'le': return 'au ' + nom
    if art == 'les': return 'aux ' + nom
    if art in ('la', 'l'): return 'en ' + nom
    return 'à ' + nom
def _art_de(nom, art):
    if art == 'le': return 'du ' + nom
    if art == 'les': return 'des ' + nom
    if art == 'la': return 'de la ' + nom
    if art == 'l': return 'de l’' + nom
    return ('d’' if nom[:1].lower() in 'aeiouyéèêâîôûh' else 'de ') + nom
def ocean(la, lo):
    if la < -55: return 'dans l’océan Austral'
    if 42.4 < la < 44.5 and 6.9 < lo < 10.0: return 'dans la mer Ligure'
    if 42.2 < la < 43.6 and 3.0 < lo < 5.3: return 'dans le golfe du Lion'
    if 30 < la < 46 and -5.6 < lo < 36.5 and not (la > 41 and lo > 27 and lo < 30): return 'en Méditerranée'
    if 51 < la < 61 and -4 < lo < 9: return 'dans la mer du Nord'
    if 48.5 < la < 51 and -6 < lo < 2: return 'dans la Manche'
    if 20 < lo < 147 and la < 25 and not (100 < lo and la > -10): return 'dans l’océan Indien'
    if -70 < lo < 20 and la > -55: return 'dans l’Atlantique'
    if lo <= -70 and la > 8 and lo > -100: return 'dans l’Atlantique'
    return 'dans le Pacifique'
def lieu_monde(place, la, lo, mer):
    """« au large du Japon » / « au Chili » / « aux îles Kouriles » ; et un nom court pour les listes"""
    p = _cle(place or '')
    for k in sorted(REGIONS, key=len, reverse=True):
        if k in p:
            nom, art, force = REGIONS[k]; mer_ = mer if force is None else force
            if art is None: return nom, maj1(nom.replace('au sud des ', ''))
            if k == 'alaska' and 'aleutian' in p: continue
            if nom.startswith(('dorsale', 'zone')): return 'sur la ' + nom, maj1(nom)
            if nom.startswith(('mer ', 'golfe', 'passage', 'Manche')): return ('dans la ' if art == 'la' else 'dans le ') + nom, maj1(nom)
            if nom.startswith('Méditerranée'): return 'en ' + nom, maj1(nom)
            return ('au large ' + _art_de(nom, art)) if mer_ else _art_dans(nom, art), maj1(nom)
    pays = p.split(',')[-1].strip() if ',' in p else p
    pays = re.sub(r'^\d+\s*km\s+[nsew]+\s+of\s+', '', pays).strip()
    for k in sorted(PAYS, key=len, reverse=True):
        if pays == k or pays.endswith(' ' + k) or (len(k) > 4 and re.search(r'(?<![a-z])' + re.escape(k) + r'(?![a-z])', p)):
            nom, art = PAYS[k]
            if 'ridge' in p or 'rise' in p: break      # dorsale non répertoriée : pas « au large de » un pays
            return ('au large ' + _art_de(nom, art)) if mer else _art_dans(nom, art), nom
    if not mer:
        v = voisin(la, lo)
        if v: return _art_dans(*v), v[0]
    o = ocean(la, lo)
    court = o.replace('dans l’', '').replace('dans le ', '').replace('dans la ', '').replace('en Méditerranée', 'Méditerranée')
    return (o if mer else 'loin des villes, ' + o.replace('dans le ', 'près du ').replace('dans ', 'près de ').replace('en Méditerranée', 'près de la Méditerranée')), maj1(court)

# pays voisins de la France, par boîtes simples (l'ordre compte) : (nom, article)
VOISINS = [((42.42, 42.66, 1.40, 1.79), ('Andorre', 'l')), ((43.72, 43.76, 7.40, 7.44), ('Monaco', '')),
           ((49.44, 50.19, 5.73, 6.53), ('Luxembourg', 'le')), ((45.80, 47.82, 5.95, 10.50), ('Suisse', 'la')),
           ((36.0, 43.8, -9.5, 3.35), ('Espagne', 'l')), ((36.0, 47.1, 6.6, 18.6), ('Italie', 'l')),
           ((47.27, 55.1, 6.0, 15.1), ('Allemagne', 'l')), ((49.49, 51.51, 2.5, 6.41), ('Belgique', 'la')),
           ((49.9, 59.0, -8.2, 1.8), ('Royaume-Uni', 'le'))]
def voisin(la, lo):
    for (a, b, c, d), v in VOISINS:
        if a <= la <= b and c <= lo <= d: return v
    return None

# communes françaises (pour « près de Barcelonnette (Alpes-de-Haute-Provence) »)
DEPN = dict((x[:2], x[2:]) for x in '01Ain,02Aisne,03Allier,04Alpes-de-Haute-Provence,05Hautes-Alpes,06Alpes-Maritimes,07Ardèche,08Ardennes,09Ariège,10Aube,11Aude,12Aveyron,13Bouches-du-Rhône,14Calvados,15Cantal,16Charente,17Charente-Maritime,18Cher,19Corrèze,2ACorse-du-Sud,2BHaute-Corse,21Côte-d’Or,22Côtes-d’Armor,23Creuse,24Dordogne,25Doubs,26Drôme,27Eure,28Eure-et-Loir,29Finistère,30Gard,31Haute-Garonne,32Gers,33Gironde,34Hérault,35Ille-et-Vilaine,36Indre,37Indre-et-Loire,38Isère,39Jura,40Landes,41Loir-et-Cher,42Loire,43Haute-Loire,44Loire-Atlantique,45Loiret,46Lot,47Lot-et-Garonne,48Lozère,49Maine-et-Loire,50Manche,51Marne,52Haute-Marne,53Mayenne,54Meurthe-et-Moselle,55Meuse,56Morbihan,57Moselle,58Nièvre,59Nord,60Oise,61Orne,62Pas-de-Calais,63Puy-de-Dôme,64Pyrénées-Atlantiques,65Hautes-Pyrénées,66Pyrénées-Orientales,67Bas-Rhin,68Haut-Rhin,69Rhône,70Haute-Saône,71Saône-et-Loire,72Sarthe,73Savoie,74Haute-Savoie,75Paris,76Seine-Maritime,77Seine-et-Marne,78Yvelines,79Deux-Sèvres,80Somme,81Tarn,82Tarn-et-Garonne,83Var,84Vaucluse,85Vendée,86Vienne,87Haute-Vienne,88Vosges,89Yonne,90Territoire de Belfort,91Essonne,92Hauts-de-Seine,93Seine-Saint-Denis,94Val-de-Marne,95Val-d’Oise'.split(','))
COMM = None
def communes():
    global COMM
    if COMM is None:
        try:
            c = json.load(open('site/communes.json', encoding='utf-8'))
            COMM = (np.array([x[3] for x in c]), np.array([x[4] for x in c]), np.array([x[5] or 0 for x in c]), [x[0] for x in c], [x[2] for x in c])
        except Exception as e:
            log('communes.json illisible :', e); COMM = False
    return COMM
def km(la1, lo1, la2, lo2):
    la1, lo1, la2, lo2 = map(np.radians, (la1, lo1, la2, lo2))
    a = np.sin((la2 - la1) / 2) ** 2 + np.cos(la1) * np.cos(la2) * np.sin((lo2 - lo1) / 2) ** 2
    return 6371 * 2 * np.arcsin(np.sqrt(np.minimum(1, a)))
def lieu_france(la, lo):
    """(phrase, nom court, distance) : la ville la plus parlante près de l'épicentre, ou None hors de France"""
    C = communes()
    if not C: return None
    LA, LO, POP, NOM, DEP = C
    d = km(la, lo, LA, LO); i0 = int(np.argmin(d))
    if d[i0] > 40: return None      # loin de toute commune : pas en France (ou en mer au large)
    # la commune la plus peuplée à moins de 12 km, sinon la plus proche de plus de 1 000 habitants à moins de 25 km, sinon la plus proche
    cand = np.where((d < 12) & (POP >= 1000))[0]
    if len(cand): i = int(cand[np.argmax(POP[cand])])
    else:
        cand = np.where((d < 25) & (POP >= 1000))[0]
        i = int(cand[np.argmin(d[cand])]) if len(cand) else i0
    dist = float(d[i]); dep = DEPN.get(DEP[i], DEP[i])
    nom = NOM[i]
    pres = f'à {nom}' if dist < 4 else 'près ' + de_ville(nom) if dist < 15 else f'à {int(round(dist / 5) * 5)}{NB}km ' + de_ville(nom)
    return f'{pres} ({dep})', nom, dist, float(d[i0])     # d[i0] : distance à la commune la plus proche
def de_ville(n):
    """« de Grenoble », « d’Annecy », « du Teil », « des Saintes-Maries »"""
    if n.startswith('Le '): return 'du ' + n[3:]
    if n.startswith('Les '): return 'des ' + n[4:]
    return ('d’' if n[:1].lower() in 'aeiouyéèêâîôûœh' and not n.lower().startswith(('hau', 'hon', 'hou', 'héricourt', 'hy')) else 'de ') + n

ILES = {'antilles': [('Guadeloupe', 'la', 16.25, -61.58), ('Basse-Terre', '', 16.03, -61.68), ('Grande-Terre', '', 16.32, -61.4), ('Marie-Galante', '', 15.93, -61.27),
                    ('Les Saintes', '', 15.86, -61.6), ('La Désirade', '', 16.32, -61.07), ('Martinique', 'la', 14.65, -61.02), ('Dominique', 'la', 15.42, -61.35),
                    ('Montserrat', '', 16.72, -62.19), ('Antigua', '', 17.08, -61.8), ('Sainte-Lucie', '', 13.91, -60.98), ('Saint-Barthélemy', '', 17.9, -62.83),
                    ('Saint-Martin', '', 18.07, -63.06), ('Barbuda', '', 17.63, -61.8), ('Nevis', '', 17.15, -62.58)],
        'reunion': [('La Réunion', '', -21.12, 55.53)]}
def lieu_ile(la, lo, mer, carte):
    if carte == 'reunion' and km(la, lo, -21.244, 55.708) < 7: return 'sous le Piton de la Fournaise', 'Piton de la Fournaise'
    if carte == 'reunion' and km(la, lo, -21.09, 55.48) < 9: return 'sous le Piton des Neiges', 'Piton des Neiges'
    if carte == 'antilles' and km(la, lo, 16.044, -61.664) < 5: return 'sous la Soufrière de Guadeloupe', 'Soufrière'
    if carte == 'antilles' and km(la, lo, 14.81, -61.165) < 5: return 'sous la montagne Pelée', 'Pelée'
    if carte == 'reunion': return ('au large de La Réunion' if mer else 'à La Réunion'), 'La Réunion'
    d = [(float(km(la, lo, a, b)), n, art) for n, art, a, b in ILES[carte]]; dist, n, art = min(d)
    if not mer and dist < 25: return _art_dans(n, art) if art else ('à ' + n if not n.startswith('Les ') else 'aux ' + n[4:]), n
    de = _art_de(n, art) if art else ('des ' + n[4:] if n.startswith('Les ') else _art_de(n, ''))
    return (f'au large {de}' if dist < 45 else f'à {int(round(dist / 5) * 5)}{NB}km {de}'), n

# ====================================================================== textes simples
MAGS = [(2.5, 'micro-séisme', 'en général pas ressenti'), (3.5, 'faible', 'ressenti près de l’épicentre'), (4.5, 'léger', 'bien ressenti, sans dégâts en général'),
        (5.5, 'modéré', 'petits dégâts possibles près de l’épicentre'), (6.5, 'fort', 'dégâts possibles sur une zone étendue'),
        (7.5, 'majeur', 'dégâts importants près de l’épicentre'), (99, 'très grand séisme', 'dégâts sur de vastes régions')]
def _mag(m): return next(x for x in MAGS if m < x[0])
def mot_mag(m): _, a, e = _mag(m); return f'{a} : {e}'
def phrase_mag(m):
    _, a, e = _mag(m)
    return f'{maj1(a)}, {e}.' if a.endswith('séisme') else f'Séisme {a}, {e}.'
def mot_prof(p):
    if p is None: return None
    if p < 20: return 'très superficiel'
    if p < 70: return 'superficiel'
    if p < 300: return 'intermédiaire'
    return 'profond'
def quand(t):
    """« ce matin à 6 h 12 », « hier à 23 h 05 », « lundi à 14 h 30 », « le 3 décembre »"""
    l = t.astimezone(PARIS); n = NOW.astimezone(PARIS); h = f'{l.hour}{NB}h{NB}{l.minute:02d}'
    dj = (n.date() - l.date()).days
    if dj == 0:
        mom = 'cette nuit' if l.hour < 6 else 'ce matin' if l.hour < 12 else 'cet après-midi' if l.hour < 18 else 'ce soir'
        return f'{mom} à {h}'
    if dj == 1: return f'hier à {h}' if l.hour >= 6 else f'dans la nuit d’hier à {h}'
    if dj < 7: return f'{JOURS[l.weekday()]} à {h}'
    return f'le {jm(l.date())}'
def age_cat(t):
    h = (NOW - t).total_seconds() / 3600
    return 0 if h < 24 else 1 if h < 72 else 2 if h < 168 else 3

# ====================================================================== lecture des catalogues
def fdsn_texte(txt, src):
    """format texte FDSN : #EventID|Time|Latitude|Longitude|Depth/km|Author|Catalog|Contributor|ContributorID|MagType|Magnitude|MagAuthor|EventLocationName[|EventType]"""
    out = []
    lignes = [l for l in txt.splitlines() if l.strip()]
    if not lignes: return out
    tete = [h.strip().lstrip('#').strip().lower() for h in lignes[0].split('|')] if lignes[0].startswith('#') else \
        ['eventid', 'time', 'latitude', 'longitude', 'depth/km', 'author', 'catalog', 'contributor', 'contributorid', 'magtype', 'magnitude', 'magauthor', 'eventlocationname', 'eventtype']
    ix = {k: i for i, k in enumerate(tete)}
    for l in lignes:
        if l.startswith('#'): continue
        c = l.split('|')
        try:
            t = dt.datetime.fromisoformat(c[ix['time']].strip().replace('Z', '')[:26]).replace(tzinfo=UTC)
            m = float(c[ix['magnitude']]) if c[ix['magnitude']].strip() else None
            if m is None: continue
            ty = c[ix['eventtype']].strip().lower() if 'eventtype' in ix and len(c) > ix['eventtype'] else ''
            if ty and ty not in ('earthquake', 'tremblement de terre', 'séisme', 'seisme', 'ke', 'induced or triggered event', 'induced earthquake'):
                continue   # tirs de carrière, explosions…
            out.append(dict(id=c[ix['eventid']].strip(), t=t, la=float(c[ix['latitude']]), lo=float(c[ix['longitude']]),
                            prof=float(c[ix['depth/km']]) if c[ix['depth/km']].strip() else None, m=round(m, 1),
                            mt=c[ix.get('magtype', ix.get('magnitudetype', -1))].strip() if ('magtype' in ix or 'magnitudetype' in ix) else '', nom=c[ix['eventlocationname']].strip() if 'eventlocationname' in ix else '',
                            src=src))
        except Exception:
            continue
    return out
def fdsn_json(js, src):
    out = []
    for f in js.get('features', []):
        p = f.get('properties', {}); g = f.get('geometry') or {}
        try:
            co = g.get('coordinates') or [p.get('lon'), p.get('lat'), p.get('depth')]
            t = p.get('time')
            t = dt.datetime.fromtimestamp(t / 1000, UTC) if isinstance(t, (int, float)) else dt.datetime.fromisoformat(str(t).replace('Z', '')[:26]).replace(tzinfo=UTC)
            m = p.get('mag')
            if m is None: continue
            ty = str(p.get('type') or p.get('evtype') or 'earthquake').lower()
            if ty not in ('earthquake', 'ke', ''): continue
            out.append(dict(id=str(f.get('id') or p.get('unid') or p.get('source_id')), t=t, la=float(p.get('lat', co[1])), lo=float(p.get('lon', co[0])),
                            prof=float(co[2]) if len(co) > 2 and co[2] is not None else (float(p['depth']) if p.get('depth') is not None else None),
                            m=round(float(m), 1), mt=str(p.get('magType') or p.get('magtype') or ''), nom=str(p.get('place') or p.get('flynn_region') or ''),
                            src=src, felt=p.get('felt'), tsunami=bool(p.get('tsunami')), url=p.get('url'), alert=p.get('alert'), sig=p.get('sig')))
        except Exception:
            continue
    return out
def fdsn(base, src, t0, t1=None, minmag=None, box=None, limite=4000):
    q = {'starttime': t0.strftime('%Y-%m-%dT%H:%M:%S'), 'orderby': 'time', 'limit': str(limite)}
    if t1: q['endtime'] = t1.strftime('%Y-%m-%dT%H:%M:%S')
    if minmag is not None: q['minmagnitude'] = str(minmag)
    if box: q.update(minlatitude=str(box[1]), maxlatitude=str(box[3]), minlongitude=str(box[0]), maxlongitude=str(box[2]))
    err = None; vide = False
    for fmt in ('text', 'json'):
        try:
            u = f'{base}/fdsnws/event/1/query?' + urllib.parse.urlencode({**q, 'format': fmt})
            r = _get(u, timeout=120, ok204=True)
            if r.status_code == 204 or not r.text.strip(): vide = True; continue
            t = r.text.lstrip()
            ev = fdsn_json(r.json(), src) if t.startswith('{') else fdsn_texte(r.text, src)
            if not ev: log(f'  {src} ({fmt}) : réponse sans séisme lisible, début : {t[:300]!r}'); vide = True; continue
            return ev
        except Exception as e:
            log(f'  {src} ({fmt}) :', str(e)[:300]); err = e
    if vide or err is None: return []
    raise err
def renass(t0, t1=None, minmag=None, limite=4000):
    """catalogue BCSF-RéNaSS : on essaie les deux adresses connues de son service FDSN"""
    global RENASS
    for b in [RENASS] + [x for x in RENASS_BASES if x != RENASS]:
        try:
            ev = fdsn(b, 'RéNaSS', t0, t1, minmag=minmag, box=BOX_FR, limite=limite)
            if ev: RENASS = b; return ev
            log(f'  RéNaSS : rien à {b}')
        except Exception as e: log(f'  RéNaSS {b} :', str(e)[:300])
    return []

USGS = 'https://earthquake.usgs.gov'
RENASS_BASES = ['https://api.franceseisme.fr', 'https://renass.unistra.fr']
RENASS = RENASS_BASES[0]
EMSC = 'https://www.seismicportal.eu'
BOX_FR = [-5.8, 41.0, 10.2, 51.6]        # France métropolitaine et ses voisins (carte « France »)
BOX_ANT = [-63.6, 14.0, -60.4, 18.6]     # Guadeloupe, Martinique et alentours
BOX_REU = [54.6, -22.2, 56.6, -20.2]     # La Réunion

# ---------------------------------------------------------------------- données synthétiques (tests hors ligne)
def synth_monde():
    R = np.random.default_rng(int(NOW.timestamp()) // 3600)
    zones = [(38, 142, 'near the east coast of Honshu, Japan'), (-6, 130, 'Banda Sea'), (-20, -175, 'Tonga'), (-33, -72, 'offshore Valparaíso, Chile'),
             (52, 178, 'Rat Islands, Aleutian Islands, Alaska'), (-6, 147, 'Papua New Guinea'), (13, 121, 'Philippines'), (36, 70, 'Hindu Kush region, Afghanistan'),
             (-57, -26, 'South Sandwich Islands region'), (0, -18, 'central Mid-Atlantic Ridge'), (-18, 168, 'Vanuatu'), (37, 28, 'western Turkey'),
             (15, -94, 'offshore Chiapas, Mexico'), (-4, 102, 'southern Sumatra, Indonesia')]
    ev = []
    for k in range(560):
        la0, lo0, pl = zones[R.integers(len(zones))]
        t = NOW - dt.timedelta(hours=float(R.uniform(0, 30 * 24)))
        m = 4.5 + R.exponential(.45); m = min(m, 7.4)
        ev.append(dict(id=f'us{k}', t=t, la=la0 + R.normal(0, 1.5), lo=lo0 + R.normal(0, 1.5), prof=float(abs(R.normal(30, 60))), m=round(m, 1), mt='mb',
                       nom=f'{int(R.uniform(5, 200))} km NE of {pl}', src='USGS', felt=None, tsunami=False, url=None, alert=None, sig=None))
    ev.append(dict(id='usbig', t=NOW - dt.timedelta(hours=5.3), la=38.4, lo=142.9, prof=24., m=6.8, mt='Mww', nom='87 km E of Ishinomaki, Japan',
                   src='USGS', felt=340, tsunami=True, url='https://earthquake.usgs.gov/earthquakes/eventpage/usbig', alert='yellow', sig=900))
    return ev
def synth_fr(box, n, src):
    R = np.random.default_rng(int(NOW.timestamp()) // 3600 + n)
    nids = [(44.4, 6.6), (45.9, 6.9), (43.1, -0.4), (42.8, 2.0), (47.9, 7.3), (44.1, 7.2), (45.5, 3.0), (43.8, 4.6), (46.3, -1.3), (48.5, -3.5)]
    if box is BOX_ANT: nids = [(16.3, -61.4), (14.7, -61.0), (16.8, -62.2), (15.5, -61.2)]
    if box is BOX_REU: nids = [(-21.24, 55.71), (-21.1, 55.5)]
    ev = []
    for k in range(n):
        la0, lo0 = nids[R.integers(len(nids))]
        t = NOW - dt.timedelta(hours=float(R.uniform(0, 30 * 24)))
        ev.append(dict(id=f'{src}{n}_{k}', t=t, la=la0 + R.normal(0, .15), lo=lo0 + R.normal(0, .15), prof=float(abs(R.normal(8, 5))),
                       m=round(float(1.0 + R.exponential(.6)), 1), mt='ML', nom='', src=src))
    if box is BOX_FR:
        ev.append(dict(id='fr_ressenti', t=NOW - dt.timedelta(hours=9.2), la=44.42, lo=6.65, prof=6., m=3.6, mt='ML', nom='', src=src))
    return ev

# ====================================================================== 1. collecte
avert = []
def essai(nom, f, *a, **k):
    try:
        r = f(*a, **k); log(f'{nom} : {len(r) if hasattr(r, "__len__") else r}'); return r
    except Exception as e:
        log(f'{nom} : ÉCHEC', str(e)[:400]); avert.append(nom); return None

def usgs_mois():
    if SYNTH: return synth_monde()
    r = _get(f'{USGS}/earthquakes/feed/v1.0/summary/4.5_month.geojson', timeout=120)
    return fdsn_json(r.json(), 'USGS')
def usgs_count(t0, t1, minmag):
    if SYNTH: return {4.5: 15.6, 6: .38, 7: .042}[minmag] * (t1 - t0).days
    r = _get(f'{USGS}/fdsnws/event/1/count?' + urllib.parse.urlencode({'starttime': t0.isoformat(), 'endtime': t1.isoformat(), 'minmagnitude': minmag}), timeout=120)
    return int(r.text.strip().split()[0])

MONDE = essai('USGS 30 jours (M4,5+)', usgs_mois)
# état de chaque source : une source en panne ne doit jamais donner un faux « aucun séisme » (la page dit « données indisponibles »)
ETAT = {'usgs': 'ok' if MONDE is not None else 'panne'}
MONDE = MONDE or []
t30 = NOW - dt.timedelta(days=30)
if SYNTH:
    FR = synth_fr(BOX_FR, 420, 'RéNaSS'); VOIS = synth_fr(BOX_FR, 60, 'EMSC'); ANT = synth_fr(BOX_ANT, 70, 'EMSC'); REU = synth_fr(BOX_REU, 40, 'EMSC')
    ETAT.update(renass='ok', emsc='ok')
else:
    FR = essai('RéNaSS 30 jours', renass, t30)
    VOIS = essai('EMSC 30 jours (France et voisins, M2+)', fdsn, EMSC, 'EMSC', t30, minmag=2.0, box=BOX_FR)
    ETAT['renass'] = 'ok' if FR else 'panne'      # le RéNaSS enregistre toujours des séismes en 30 jours : une liste vide = source muette
    ETAT['emsc'] = 'ok' if VOIS is not None else 'panne'
    if FR is None: FR = []
    if VOIS is None: VOIS = []
    ANT = essai('EMSC 30 jours (Antilles)', fdsn, EMSC, 'EMSC', t30, box=BOX_ANT)
    REU = essai('EMSC 30 jours (La Réunion)', fdsn, EMSC, 'EMSC', t30, box=BOX_REU)
    if ANT is None or REU is None: ETAT['emsc'] = 'panne'
    ANT = ANT or []; REU = REU or []

def fusion(a, b):
    """réunit deux catalogues sans doublons (même instant à 40 s près et à moins de 40 km) ; le premier gagne"""
    out = list(a)
    for e in b:
        if any(abs((e['t'] - f['t']).total_seconds()) < 40 and km(e['la'], e['lo'], f['la'], f['lo']) < 40 for f in out
               if abs((e['t'] - f['t']).total_seconds()) < 40): continue
        out.append(e)
    return out
# RéNaSS d'abord (référence en France) ; l'EMSC seulement hors du territoire (pays voisins, en mer), ou partout si le RéNaSS est en panne
from global_land_mask import globe
def en_mer(la, lo):
    try: return not bool(globe.is_land(la, lo))
    except Exception: return False

def dans_france(la, lo):
    # France = à terre tout près d'une commune française (moins de 6 km de son centre), ou en mer à moins de ~25 km des côtes
    l = lieu_france(la, lo)
    if not l: return False
    return l[3] <= (25 if en_mer(la, lo) else 6)
def _hors_fr(e):
    # l'EMSC ne sert pas sur le territoire français (le RéNaSS y fait foi), mais il complète en mer, eaux françaises comprises
    return en_mer(e['la'], e['lo']) or not dans_france(e['la'], e['lo'])
FRV = fusion(FR, [e for e in VOIS if _hors_fr(e)] if FR else VOIS)

# ====================================================================== 2. « d'habitude »
HAB = lit_json('habitude.json', {})
if not HAB.get('fait') or (NOW - dt.datetime.fromisoformat(HAB['fait'])).days > 30 or not HAB.get('fr_m2_semaine') or SYNTH:
    try:
        a0, a1 = dt.date(2001, 1, 1), dt.date(2026, 1, 1); nj = (a1 - a0).days; na = 25
        h = {'fait': NOW.isoformat(timespec='minutes')}
        h['m45_jour'] = r2(usgs_count(a0, a1, 4.5) / nj, 1)
        h['m6_an'] = r2(usgs_count(a0, a1, 6) / na, 1); h['m7_an'] = r2(usgs_count(a0, a1, 7) / na, 1)
        log('habitude monde :', h)
        # France : séismes de magnitude 2 et plus par semaine, sur les trois dernières années (RéNaSS)
        if SYNTH: n3 = 3 * 52 * 9.5; n3_3 = 3 * 52 * .9; src3 = 'RéNaSS'
        else:
            a3, b3 = dt.datetime(NOW.year - 3, NOW.month, 1, tzinfo=UTC), dt.datetime(NOW.year, NOW.month, 1, tzinfo=UTC)
            e3 = renass(a3, b3, minmag=2.0, limite=20000); src3 = 'RéNaSS'
            if not e3: e3 = fdsn(EMSC, 'EMSC', a3, b3, minmag=2.0, box=BOX_FR, limite=20000); src3 = 'EMSC'
            e3 = [e for e in e3 if dans_france(e['la'], e['lo'])]
            n3 = len(e3); n3_3 = len([e for e in e3 if e['m'] >= 3])
        if n3 > 0: h['fr_m2_semaine'] = r2(n3 / (3 * 52.18), 1); h['fr_m3_an'] = r2(n3_3 / 3, 1); h['fr_src'] = src3
        HAB = h; ecrit_json('habitude.json', HAB)
    except Exception as e:
        log('habitude :', e); traceback.print_exc(); avert.append('habitude')
log('habitude :', HAB)
ANNEE = lit_json('annee.json', {})
if ANNEE.get('jour') != NOW.date().isoformat() or ANNEE.get('fr3') in (None, 0) or SYNTH:
    try:
        a0 = dt.date(NOW.year, 1, 1); a1 = NOW.date() + dt.timedelta(days=1)
        ANNEE = {'jour': NOW.date().isoformat(), 'm6': usgs_count(a0, a1, 6), 'm7': usgs_count(a0, a1, 7)}
        if SYNTH: ANNEE['fr3'] = 11
        else:
            ef = renass(dt.datetime(NOW.year, 1, 1, tzinfo=UTC), minmag=3.0, limite=2000) or \
                fdsn(EMSC, 'EMSC', dt.datetime(NOW.year, 1, 1, tzinfo=UTC), minmag=3.0, box=BOX_FR, limite=2000)
            ANNEE['fr3'] = len([e for e in ef if dans_france(e['la'], e['lo'])]) if ef else None
        ecrit_json('annee.json', ANNEE)
    except Exception as e:
        log('année :', e); avert.append('année')
log('année :', ANNEE)

# ====================================================================== 3. séismes : mise en forme
def bboxxy(bbox, la, lo):
    lo0, la0, lo1, la1 = bbox
    return r2((lo - lo0) / (lo1 - lo0), 4), r2((la1 - la) / (la1 - la0), 4)

def objet(e, carte, bbox):
    mer = en_mer(e['la'], e['lo'])
    fr_ = lieu_france(e['la'], e['lo']) if carte in ('france', 'antilles', 'reunion') else None
    if fr_ and carte != 'france' and fr_[2] > 25: fr_ = None
    dans_fr = bool(fr_ and fr_[3] <= (25 if mer else 6))
    vois = voisin(e['la'], e['lo']) if (fr_ and not mer and not dans_fr) else None
    if fr_ and vois:
        lieu = f"{_art_dans(*vois)}, {fr_[0]}"
        court = vois[0]; pays = vois[0]
    elif fr_:
        lieu = fr_[0] if (dans_fr or mer) else 'hors de France, ' + fr_[0]
        if mer: lieu = ('en mer, au large ' + de_ville(fr_[1]) + fr_[0][len('à ' + fr_[1]):]) if fr_[0].startswith('à ' + fr_[1]) else 'en mer, ' + fr_[0]
        court = fr_[1]; pays = 'France' if dans_fr else None
    elif carte in ('antilles', 'reunion'):
        lieu, court = lieu_ile(e['la'], e['lo'], mer, carte); pays = None
    else:
        lieu, court = lieu_monde(e.get('nom'), e['la'], e['lo'], mer); pays = None
    x, y = bboxxy(bbox, e['la'], e['lo'])
    o = {'id': e['id'], 't': e['t'].strftime('%Y-%m-%dT%H:%M:%SZ'), 'quand': quand(e['t']), 'm': e['m'], 'mt': e.get('mt') or None,
         'la': r2(e['la'], 3), 'lo': r2(e['lo'], 3), 'prof': r2(e['prof'], 0) if e.get('prof') is not None else None, 'prof_mot': mot_prof(e.get('prof')),
         'lieu': lieu, 'court': court, 'mer': mer, 'mot': mot_mag(e['m']), 'age': age_cat(e['t']), 'x': x, 'y': y, 'src': e['src']}
    if e.get('felt'): o['temoins'] = int(e['felt'])
    if e.get('tsunami'): o['tsunami'] = True
    if e.get('url'): o['url'] = e['url']
    if carte == 'france': o['en_france'] = dans_fr and not vois
    return o

BBOX = {'monde': [-180, -66, 180, 82], 'france': BOX_FR, 'antilles': BOX_ANT, 'reunion': BOX_REU}
m7 = NOW - dt.timedelta(days=7); h24 = NOW - dt.timedelta(hours=24); h48 = NOW - dt.timedelta(hours=48)
MONDE.sort(key=lambda e: e['t'], reverse=True)
mo7 = [e for e in MONDE if e['t'] >= m7]
SM = [objet(e, 'monde', BBOX['monde']) for e in mo7[:400]]
SM_MAX7 = max(mo7, key=lambda e: e['m'], default=None)
SM_J = [e for e in MONDE if e['t'] >= h24]; SM_H = [e for e in MONDE if h48 <= e['t'] < h24]
SM_MAXJ = max(SM_J, key=lambda e: e['m'], default=None)

def jours30(ev, n=30):
    out = []
    for k in range(n - 1, -1, -1):
        d = (NOW.astimezone(PARIS) - dt.timedelta(days=k)).date()
        L = [e['m'] for e in ev if e['t'].astimezone(PARIS).date() == d]
        out.append({'d': d.isoformat(), 'n': len(L), 'max': max(L) if L else None})
    return out

# France : on garde les séismes en France (ou tout près) et chez les voisins immédiats, magnitude 2 et plus (1,5 et plus dans les 24 h)
FRV.sort(key=lambda e: e['t'], reverse=True)
def garde_fr(e): return e['m'] >= 2 or (e['t'] >= h24 and e['m'] >= 1.5)
fr7 = [e for e in FRV if e['t'] >= m7 and garde_fr(e)]
SF = [objet(e, 'france', BOX_FR) for e in fr7[:400]]
SF_IN = [s for s in SF if s.get('en_france')]
def est_fr(e): return dans_france(e['la'], e['lo'])
fr30_in = [e for e in FRV if e['m'] >= 2 and est_fr(e)]
SF_J = [s for s in SF_IN if s['age'] == 0]
SF_MAX7 = max(SF_IN, key=lambda s: s['m'], default=None)
SF_MAXJ = max(SF_J, key=lambda s: s['m'], default=None)
# ressentis : RéNaSS/BCSF ne donne pas de témoignages dans le flux ; on dit « probablement ressenti » à partir de 3 (2,7 si très superficiel)
for s in SF:
    s['ressenti'] = bool(s['m'] >= 3 or (s['m'] >= 2.7 and (s['prof'] or 10) < 5))
RESS = [s for s in SF_IN if s['ressenti']]
SA = [objet(e, 'antilles', BOX_ANT) for e in sorted(ANT, key=lambda e: e['t'], reverse=True) if e['t'] >= m7 and e['m'] >= 2][:200]
SR = [objet(e, 'reunion', BOX_REU) for e in sorted(REU, key=lambda e: e['t'], reverse=True) if e['t'] >= m7 and e['m'] >= 1][:200]
for L in (SA, SR):
    for s in L: s['ressenti'] = bool(s['m'] >= 3.5 or (s['m'] >= 3 and (s['prof'] or 30) < 20))

# ====================================================================== 4. volcans (Smithsonian GVP)
GVP_WFS = 'https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows'
GVP_RSS = 'https://volcano.si.edu/news/WeeklyVolcanoRSS.xml'
VOLC_FR = {'Piton de la Fournaise': 'La Réunion', 'Soufrière Guadeloupe': 'Guadeloupe', 'Pelée': 'Martinique', 'Karthala': 'Comores, près de Mayotte',
           'Fani Maoré': 'Mayotte'}
import unicodedata
def norm(n): return ''.join(c for c in unicodedata.normalize('NFD', (n or '').lower()) if unicodedata.category(c) != 'Mn').replace('-', ' ').strip()
VOLC_FR_N = {norm(k): (k, v) for k, v in VOLC_FR.items()}
def vfr(nom): return VOLC_FR_N.get(norm(nom)) or (VOLC_FR_N.get('piton de la fournaise') if 'fournaise' in norm(nom) else None)
def wfs(couche, filtre=None, n=5000):
    q = {'service': 'WFS', 'version': '1.0.0', 'request': 'GetFeature', 'typeName': f'GVP-VOTW:{couche}', 'outputFormat': 'application/json', 'maxFeatures': str(n)}
    if filtre: q['CQL_FILTER'] = filtre
    return _get(GVP_WFS + '?' + urllib.parse.urlencode(q), timeout=120).json().get('features', [])
def _champ(p, *noms):
    for k in p:
        if k.lower() in [n.lower() for n in noms]: return p[k]
    return None
def volcans():
    if SYNTH:
        return {'eruptions': [('Etna', 'Italy', 37.75, 15.0, '2025-02-10'), ('Kīlauea', 'United States', 19.42, -155.29, '2024-12-23'),
                              ('Piton de la Fournaise', 'France', -21.24, 55.71, '2026-12-08'), ('Sakurajima', 'Japan', 31.59, 130.66, '1955-10-13'),
                              ('Popocatépetl', 'Mexico', 19.02, -98.62, '2005-01-09'), ('Merapi', 'Indonesia', -7.54, 110.45, '1768-01-01'),
                              ('Fuego', 'Guatemala', 14.47, -90.88, '2002-01-04'), ('Reykjanes', 'Iceland', 63.85, -22.57, '2023-12-18')],
                'semaine': {'Piton de la Fournaise': 'nouvelle', 'Etna': 'suite', 'Kīlauea': 'suite', 'Sakurajima': 'suite'},
                'info': {}, 'hist': {}, 'liens': {}}

    # référence des volcans (nom, pays) : catalogue des volcans de l'Holocène, gardé en cache
    REF = lit_json('volcans_ref.json', None)
    if not REF:
        REF = {}
        for f in wfs('Smithsonian_VOTW_Holocene_Volcanoes', n=3000):
            p = f.get('properties', {}); g = (f.get('geometry') or {}).get('coordinates') or [None, None]
            vn = _champ(p, 'Volcano_Number', 'VolcanoNumber')
            if vn is None: continue
            REF[str(vn)] = [_champ(p, 'Volcano_Name', 'VolcanoName'), _champ(p, 'Country') or '', _champ(p, 'Latitude') or g[1], _champ(p, 'Longitude') or g[0]]
        log('  GVP volcans de référence :', len(REF))
        if REF: ecrit_json('volcans_ref.json', REF)
    # fiche détaillée (page Volcans) : type et altitude de chaque volcan (catalogue de l'Holocène), gardés en cache 30 jours
    INFO = lit_json('volcans_info.json', {})
    if not INFO.get('fait') or (NOW - dt.datetime.fromisoformat(INFO['fait'])).days > 30:
        try:
            iv = {}
            for f in wfs('Smithsonian_VOTW_Holocene_Volcanoes', n=3000):
                p = f.get('properties', {}); vn = _champ(p, 'Volcano_Number', 'VolcanoNumber')
                if vn is None: continue
                el = _champ(p, 'Elevation', 'Elevation_m', 'ElevationMeters')
                try: el = int(round(float(el))) if el not in (None, '') else None
                except Exception: el = None
                iv[str(vn)] = [_champ(p, 'Primary_Volcano_Type', 'PrimaryVolcanoType', 'Volcano_Type') or '', el]
            if iv: INFO = {'fait': NOW.isoformat(timespec='minutes'), 'v': iv}; ecrit_json('volcans_info.json', INFO)
            log('  GVP types et altitudes :', len(iv))
        except Exception as e: log('  GVP types et altitudes :', e)
    # éruptions en cours : catalogue des éruptions depuis 1960, drapeau « ContinuingEruption »
    feats = wfs('E3WebApp_Eruptions1960', n=20000)
    if feats: log('  GVP champs des éruptions :', sorted(feats[0].get('properties', {}).keys())[:40])
    # historique par volcan (fiche) : éruptions depuis 1960, début, fin, VEI
    def _date(p, q):
        y, m_, d_ = _champ(p, q + 'Year'), _champ(p, q + 'Month'), _champ(p, q + 'Day')
        try: return f'{int(y):04d}-{int(m_ or 1):02d}-{int(d_ or 1):02d}' if y not in (None, '') and int(y) > 0 else None
        except Exception: return None
    def _datep(p, q):   # avec la précision connue : « 2024-10-19 », « 2018-07 » ou « 1270 »
        y, m_, d_ = _champ(p, q + 'Year'), _champ(p, q + 'Month'), _champ(p, q + 'Day')
        try:
            if y in (None, '') or int(y) <= 0: return None
            return f'{int(y):04d}' + (f'-{int(m_):02d}' + (f'-{int(d_):02d}' if d_ not in (None, '') and int(d_) else '') if m_ not in (None, '') and int(m_) else '')
        except Exception: return None
    hist, histc = {}, {}   # histc : historique complet (volcans.json, page Éruptions)
    for f in feats:
        p = f.get('properties', {}); vn = str(_champ(p, 'VolcanoNumber', 'Volcano_Number'))
        vei = _champ(p, 'ExplosivityIndexMax', 'VEI', 'ExplosivityIndex')
        try: vei = int(vei) if vei not in (None, '') else None
        except Exception: vei = None
        cont = str(_champ(p, 'ContinuingEruption')).strip().lower() in ('true', '1', 'yes', 'y', 'continuing')
        d0 = _date(p, 'StartDate')
        if d0: hist.setdefault(vn, []).append([d0, None if cont else _date(p, 'EndDate'), vei, 1 if cont else 0])
        if d0: histc.setdefault(vn, []).append([_datep(p, 'StartDate'), None if cont else _datep(p, 'EndDate'), vei, 1 if cont else 0])
    for vn in hist: hist[vn] = sorted(hist[vn], key=lambda h: h[0], reverse=True)[:6]
    vals = {}
    for f in feats: c_ = str(f.get('properties', {}).get('ContinuingEruption')); vals[c_] = vals.get(c_, 0) + 1
    log('  GVP éruptions :', len(feats), '; ContinuingEruption :', vals)
    erup = {}
    for f in feats:
        p = f.get('properties', {})
        cont = str(_champ(p, 'ContinuingEruption')).strip().lower()
        if cont not in ('true', '1', 'yes', 'y', 'continuing'): continue
        vn = str(_champ(p, 'VolcanoNumber', 'Volcano_Number')); ref = REF.get(vn) or [None, '', None, None]
        nom = _champ(p, 'VolcanoName') or ref[0]
        la = _champ(p, 'LatitudeDecimal') or ref[2]; lo = _champ(p, 'LongitudeDecimal') or ref[3]
        y, m_, d_ = _champ(p, 'StartDateYear'), _champ(p, 'StartDateMonth'), _champ(p, 'StartDateDay')
        try: deb = f'{int(y):04d}-{int(m_ or 1):02d}-{int(d_ or 1):02d}' if y not in (None, '') and int(y) > 0 else None
        except Exception: deb = None
        if nom and la is not None and (nom not in erup or (deb or '') > (erup[nom][4] or '')):
            erup[nom] = (nom, ref[1], float(la), float(lo), deb, vn)
    # cette semaine : flux RSS du rapport hebdomadaire (titre « Nom (Pays) - Report for … - New Eruptive Activity | New Activity/Unrest | Continuing Activity »)
    sem = {}; liens = {}
    if True:
        try:
            x = ET.fromstring(_get(GVP_RSS, timeout=60).content)
            items = list(x.iter('item'))
            parnom = {norm(v[0]): vn for vn, v in REF.items() if v[0]}
            for it in items:
                ti = (it.findtext('title') or '').strip(); de = (it.findtext('description') or '')
                cat = ' '.join(c.text or '' for c in it.findall('category'))
                nom = re.sub(r'\s*\(.*', '', ti).strip(); vn = parnom.get(norm(nom))
                fin_ = None
                mm = re.search(r'report for .*?-\s*(\d{1,2})\s+([a-z]+)\s+(\d{4})', ti.lower())
                if mm:
                    try: fin_ = dt.datetime.strptime(f'{mm.group(1)} {mm.group(2)} {mm.group(3)}', '%d %B %Y').date().isoformat()
                    except Exception: fin_ = None
                if vn: sem[vn] = ('nouvelle' if re.search(r'-\s*new\b', ti.lower()) or 'new activity' in cat.lower() else 'suite', fin_)
                if vn and (it.findtext('link') or '').startswith('http'): liens[vn] = it.findtext('link').strip()
            log('  GVP RSS :', len(items), 'éléments,', len(sem), 'volcans reconnus,', sum(v == 'nouvelle' for v in sem.values()), 'nouveaux')
        except Exception as e: log('  GVP RSS :', e)
    semn = {}
    for vn, st in sem.items():
        r_ = REF.get(vn)
        if r_: semn[r_[0]] = st
    # les volcans du rapport absents des éruptions en cours (regain d'activité) : ajoutés depuis la référence
    for vn, st in sem.items():
        r_ = REF.get(vn)
        if r_ and r_[0] not in erup and r_[2] is not None: erup[r_[0]] = (r_[0], r_[1], float(r_[2]), float(r_[3]), None, vn, True)
    return {'eruptions': list(erup.values()), 'semaine': semn, 'info': INFO.get('v', {}), 'hist': hist, 'histc': histc, 'ref': REF, 'liens': liens,
            'vn_nom': {v[0]: vn for vn, v in REF.items() if v[0]}}
VOLC = essai('volcans (GVP)', volcans)
ETAT['gvp'] = 'ok' if VOLC is not None else 'panne'
def pays_fr(p):
    k = _cle(p.split(',')[0].split('-')[0] if p else '')
    return PAYS.get(k, (p, ''))[0] if p else None
# fiche détaillée d'un volcan (page Volcans) : numéro GVP (lien vers sa fiche), type en français, altitude, VEI de l'éruption en cours,
# dernières éruptions depuis 1960 [début, fin ou None, VEI, en cours 0/1], lien vers son paragraphe du rapport hebdomadaire
TYPE_FR = [('stratovolcano', 'stratovolcan'), ('shield', 'volcan bouclier'), ('caldera', 'caldeira'), ('complex', 'volcan complexe'),
           ('submarine', 'volcan sous-marin'), ('lava dome', 'dôme de lave'), ('volcanic field', 'champ volcanique'), ('pyroclastic cone', 'cône pyroclastique'),
           ('fissure', 'fissures éruptives'), ('maar', 'maar'), ('tuff cone', 'cône de tuf'), ('lava cone', 'cône de lave'), ('compound', 'volcan composé'), ('cone', 'cône volcanique')]
def type_fr(t):
    t = (t or '').lower()
    for k, v in TYPE_FR:
        if k in t: return v
    return t or None
def fiche_v(o, vn, nom):
    if not VOLC: return
    vn = str(vn) if vn not in (None, 'None') else VOLC.get('vn_nom', {}).get(nom)
    if not vn: return
    o['vn'] = vn
    inf = VOLC.get('info', {}).get(vn)
    if inf:
        if type_fr(inf[0]): o['type'] = type_fr(inf[0])
        if inf[1] is not None: o['alt'] = inf[1]
    h = VOLC.get('hist', {}).get(vn)
    if h:
        o['hist'] = h
        enc = [x for x in h if x[3]]
        if enc and enc[0][2] is not None: o['vei'] = enc[0][2]
    if VOLC.get('liens', {}).get(vn):   # le lien du flux mène à la page du rapport ; l'ancre #vn_ va au paragraphe du volcan
        l_ = VOLC['liens'][vn]; o['lien'] = l_ if '#' in l_ or 'vn=' in l_ else l_.split('?')[0] + '#vn_' + vn
VL = []
if VOLC:
    sem = VOLC['semaine']
    for e_ in VOLC['eruptions']:
        nom, pays, la, lo, deb = e_[:5]; agit = len(e_) > 6
        x, y = bboxxy(BBOX['monde'], la, lo)
        etat = sem.get(nom); rap = None
        if isinstance(etat, (tuple, list)): etat, rap = etat
        f_ = vfr(nom)
        o = {'nom': f_[0] if f_ else nom, 'pays': f_[1] if f_ else pays_fr(pays), 'la': r2(la, 3), 'lo': r2(lo, 3), 'x': x, 'y': y, 'depuis': deb,
             'nouveau': etat == 'nouvelle', 'semaine': etat is not None, 'fr': bool(f_), 'rapport': rap}
        if agit: o['agitation'] = True
        o['etat'] = 'en agitation' if agit else 'en éruption'
        fiche_v(o, e_[5] if len(e_) > 5 else None, nom)
        VL.append(o)
    VL.sort(key=lambda v: (not v['fr'], not v['nouveau'], not v['semaine'], v['nom']))
VFR = [{'nom': n, 'ou': ou, 'etat': ('en éruption' if any(v['nom'] == n and not v.get('agitation') for v in VL) else
                                     'en agitation' if any(v['nom'] == n for v in VL) else 'calme')} for n, ou in VOLC_FR.items() if n in ('Piton de la Fournaise', 'Soufrière Guadeloupe', 'Pelée', 'Fani Maoré')]
for o_ in VFR:   # fiche des volcans français, même au calme (nom GVP : « Soufriere Guadeloupe », « Pelee », « Fani Maore »)
    vnn = VOLC.get('vn_nom', {}) if VOLC else {}
    alias = {'piton de la fournaise': 'fournaise, piton de la'}
    nn = next((k for k in vnn if norm(k) in (norm(o_['nom']), alias.get(norm(o_['nom']), '-'))), None)
    if nn: fiche_v(o_, vnn[nn], nn)

# ====================================================================== 5. cartes
FOND, TERRE, COTE, PLAQUE, TERRE_FR = (19, 33, 61), (43, 58, 92), (112, 128, 160), (231, 182, 99), (60, 78, 118)
AGE_C = [(255, 90, 54), (246, 162, 60), (242, 217, 166), (154, 167, 192)]
def plaques():
    P = lit_json('plaques.json', None)
    if P is None and not SYNTH:
        try:
            js = _get('https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_boundaries.json', timeout=120).json()
            P = []
            for f in js.get('features', []):
                g = f.get('geometry') or {}
                parts = g['coordinates'] if g.get('type') == 'MultiLineString' else [g.get('coordinates', [])]
                for c in parts: P.append([[round(a, 2), round(b, 2)] for a, b in c])
            ecrit_json('plaques.json', P); log('plaques : ', len(P), 'lignes')
        except Exception as e: log('plaques :', e); P = []
    return P or []
PLAQ = plaques()
def frontieres():
    """contours des pays (Natural Earth 1:50 m) près de la France et des Antilles, gardés en cache"""
    F = lit_json('frontieres.json', None)
    if F is None and not SYNTH:
        try:
            js = _get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson', timeout=180).json()
            F = []
            for f in js.get('features', []):
                p = f.get('properties', {}); g = f.get('geometry') or {}
                iso = p.get('ADM0_A3') or p.get('ISO_A3') or p.get('adm0_a3') or ''
                polys = g['coordinates'] if g.get('type') == 'MultiPolygon' else [g.get('coordinates', [])]
                for poly in polys:
                    for ring in poly[:1]:
                        xs = [a for a, b in ring]; ys = [b for a, b in ring]
                        for bx in (BOX_FR, BOX_ANT, BOX_REU):
                            if max(xs) >= bx[0] and min(xs) <= bx[2] and max(ys) >= bx[1] and min(ys) <= bx[3]:
                                F.append([iso, [[round(a, 3), round(b, 3)] for a, b in ring]]); break
            ecrit_json('frontieres.json', F); log('frontières :', len(F), 'contours')
        except Exception as e: log('frontières :', e); F = []
    return F or []
FRONT = frontieres()

def fond(bbox, W, H, s=2):
    lo0, la0, lo1, la1 = bbox
    Ws, Hs = W * s, H * s
    LO = lo0 + (np.arange(Ws) + .5) / Ws * (lo1 - lo0); LA = la1 - (np.arange(Hs) + .5) / Hs * (la1 - la0)
    LA2, LO2 = np.meshgrid(LA, LO, indexing='ij')
    terre = globe.is_land(np.clip(LA2, -89.99, 89.99), (LO2 + 180) % 360 - 180)
    img = np.empty((Hs, Ws, 3), np.uint8); img[:] = FOND; img[terre] = TERRE
    from scipy import ndimage
    cote = terre & ndimage.binary_dilation(~terre, iterations=max(1, s // 2))
    img[cote] = COTE
    return Image.fromarray(img)
def dessine(nom, bbox, W, ev, rayon, plaq=True, villes=None, q=84, front=False):
    lo0, la0, lo1, la1 = bbox
    k = math.cos(math.radians((la0 + la1) / 2)) if (lo1 - lo0) < 120 else 1
    H = int(round(W * (la1 - la0) / ((lo1 - lo0) * k)))
    s = 2; im = fond(bbox, W, H, s).convert('RGBA'); dr = ImageDraw.Draw(im, 'RGBA')
    X = lambda lo: (lo - lo0) / (lo1 - lo0) * W * s; Y = lambda la: (la1 - la) / (la1 - la0) * H * s
    if front:   # la France un peu plus claire, et les frontières
        Ws, Hs = im.size; calque = Image.new('L', (Ws, Hs), 0); dc = ImageDraw.Draw(calque)
        for iso, ring in FRONT:
            if iso == 'FRA' and len(ring) > 2: dc.polygon([(X(a), Y(b)) for a, b in ring], fill=255)
        terre_ = np.asarray(im)[..., :3]; est_terre = np.all(terre_ == TERRE, -1)
        cal = (np.asarray(calque) > 0) & est_terre
        arr = np.asarray(im).copy(); arr[cal, :3] = TERRE_FR; im = Image.fromarray(arr); dr = ImageDraw.Draw(im, 'RGBA')
        traits = Image.new('L', (Ws, Hs), 0); dt_ = ImageDraw.Draw(traits)
        for iso, ring in FRONT:   # frontières terrestres seulement : les traits sur la côte sont effacés
            if len(ring) > 2: dt_.line([(X(a), Y(b)) for a, b in ring] + [(X(ring[0][0]), Y(ring[0][1]))], fill=255, width=max(1, int(.9 * s)))
        from scipy import ndimage
        dedans = ndimage.binary_erosion(np.all(arr[..., :3] == TERRE, -1) | np.all(arr[..., :3] == TERRE_FR, -1), iterations=3 * s)
        tr = (np.asarray(traits) > 0) & dedans
        arr = np.asarray(im).copy(); arr[tr, :3] = (128, 145, 182); im = Image.fromarray(arr); dr = ImageDraw.Draw(im, 'RGBA')
    if plaq:
        for L in PLAQ:
            pts = [(X(a), Y(b)) for a, b in L]
            seg = [pts[0]]
            for p in pts[1:]:      # coupe les lignes qui traversent la ligne de changement de date
                if abs(p[0] - seg[-1][0]) > W * s * .5:
                    if len(seg) > 1: dr.line(seg, fill=PLAQUE + (95,), width=max(1, int(1.2 * s)))
                    seg = [p]
                else: seg.append(p)
            if len(seg) > 1: dr.line(seg, fill=PLAQUE + (95,), width=max(1, int(1.2 * s)))
    if villes:
        for n, la, lo in villes:
            x, y = X(lo), Y(la); r = 2.2 * s
            dr.ellipse([x - r, y - r, x + r, y + r], fill=(232, 236, 245, 220))
    for e in sorted(ev, key=lambda e: (-age_cat(e['t']), -e['m'])):   # les plus vieux d'abord, les plus récents par-dessus
        a = age_cat(e['t']); c = AGE_C[a]; r = rayon(e['m']) * s
        x, y = X(e['lo']), Y(e['la'])
        dr.ellipse([x - r, y - r, x + r, y + r], fill=c + (200 if a == 0 else 170,), outline=(255, 255, 255, 230) if a < 2 else (40, 52, 82, 200), width=max(1, int(.8 * s)))
    im = im.convert('RGB').resize((W, H), Image.LANCZOS)
    im.save(os.path.join(SORTIE, nom), 'WEBP', quality=q, method=5); log(f'  carte {nom} {W}×{H}')
    return [W, H]
rm = lambda m: 2.0 + 2.3 * 1.75 ** (m - 4.5)
rf = lambda m: 2.0 + 2.4 * 1.8 ** (max(m, 1) - 2)
VILLES = [('Paris', 48.857, 2.352), ('Lyon', 45.764, 4.836), ('Marseille', 43.296, 5.37), ('Nice', 43.71, 7.262), ('Toulouse', 43.605, 1.444),
          ('Bordeaux', 44.838, -.579), ('Nantes', 47.218, -1.554), ('Strasbourg', 48.573, 7.752), ('Lille', 50.629, 3.057), ('Brest', 48.39, -4.486),
          ('Grenoble', 45.188, 5.725), ('Clermont-Ferrand', 45.778, 3.087), ('Montpellier', 43.611, 3.877), ('Pau', 43.295, -.37), ('Perpignan', 42.699, 2.895),
          ('Rennes', 48.117, -1.678), ('Dijon', 47.322, 5.041), ('Ajaccio', 41.919, 8.739), ('Bastia', 42.697, 9.451), ('Mulhouse', 47.75, 7.336)]
TAILLES = {}
mo_carte = [e for e in MONDE if e['t'] >= m7]
fr_carte = [e for e in FRV if e['t'] >= t30 and garde_fr(e)]
for nom, args in [('monde', ('monde.webp', BBOX['monde'], 1860, mo_carte, rm)), ('monde_hd', ('monde_hd.webp', BBOX['monde'], 2800, mo_carte, lambda m: rm(m) * 1.5)),
                  ('france', ('france.webp', BOX_FR, 1200, fr_carte, rf, True, VILLES, 84, True)), ('france_hd', ('france_hd.webp', BOX_FR, 2200, fr_carte, lambda m: rf(m) * 1.8, True, VILLES, 80, True)),
                  ('antilles', ('antilles.webp', BOX_ANT, 900, [e for e in ANT if e['t'] >= t30 and e['m'] >= 1.5], rf, False, None, 84, True)),
                  ('reunion', ('reunion.webp', BOX_REU, 800, [e for e in REU if e['t'] >= t30 and e['m'] >= 1], rf, False))]:
    try: TAILLES[nom] = dessine(*args)
    except Exception as e: log('carte', nom, ':', e); traceback.print_exc(); avert.append('carte ' + nom)

# ====================================================================== 6. historique (s'accumule chaque jour sur la branche)
HIST = lit_json('historique.json', {})
jl = NOW.astimezone(PARIS).date()
for k in range(1, 30):   # jours complets connus (le flux couvre 30 jours) : monde M4,5+ et France M2+
    d = (jl - dt.timedelta(days=k)).isoformat()
    nm = [e['m'] for e in MONDE if e['t'].astimezone(PARIS).date().isoformat() == d]
    nf = [e['m'] for e in fr30_in if e['t'].astimezone(PARIS).date().isoformat() == d]
    if MONDE: HIST.setdefault(d, {})['monde'] = [len(nm), max(nm) if nm else None]
    if FRV: HIST.setdefault(d, {})['france'] = [len(nf), max(nf) if nf else None]
HIST = dict(sorted(HIST.items())[-800:])
ecrit_json('historique.json', HIST)

# ====================================================================== 7. textes du jour
hab = HAB.get('m45_jour'); hab_s = (hab or 0) * 7
nj, nh = len(SM_J), len(SM_H)
def compare(n, h, fem=False):
    if not h: return None
    r = n / h
    return 'beaucoup plus que d’habitude' if r > 1.6 else 'plus que d’habitude' if r > 1.2 else 'beaucoup moins que d’habitude' if r < .5 else 'moins que d’habitude' if r < .8 else 'comme d’habitude'
def fm(m): return fr(m, 1)
def phrase_q(s, fem_lieu=True):
    return f'magnitude {fm(s["m"])} {s["lieu"]}'
une = None; neuf = []
SMJ = sorted([objet(e, 'monde', BBOX['monde']) for e in SM_J], key=lambda s: -s['m'])
grand = SMJ[0] if SMJ and SMJ[0]['m'] >= 6.5 else None
fr_fort = max([s for s in SF_IN if s['age'] == 0 and s['ressenti']], key=lambda s: s['m'], default=None)
dom_fort = max([s for s in SA + SR if s['age'] == 0 and s['ressenti']], key=lambda s: s['m'], default=None)
vnouv = [v for v in VL if v['nouveau']]
def recent(v, j=4):   # rapport hebdomadaire de moins de j jours (il paraît le mercredi pour la semaine finie la veille)
    try: return (NOW.date() - dt.date.fromisoformat(v['rapport'])).days <= j
    except Exception: return SYNTH
if grand:
    une = {'titre': f'Fort séisme de magnitude {fm(grand["m"])} {grand["lieu"]}',
           'texte': f'Il s’est produit {grand["quand"]} (heure de Paris), à {int(grand["prof"] or 0)}{NB}km de profondeur. {phrase_mag(grand["m"])}' +
                    (' Séisme fort en mer : le centre d’alerte aux tsunamis publie des informations (tsunami.gov) ; suivez les consignes des autorités locales.' if grand.get('tsunami') else '') +
                    (f' Plus de {grand["temoins"]} personnes ont dit l’avoir ressenti.' if grand.get('temoins', 0) >= 50 else ''),
           'carte': 'monde', 'x': grand['x'], 'y': grand['y'], 'note': 'Le séisme du jour', 'id': grand['id']}
elif fr_fort:
    une = {'titre': f'Un séisme de magnitude {fm(fr_fort["m"])} ressenti {fr_fort["lieu"]}',
           'texte': f'Il s’est produit {fr_fort["quand"]}, à {int(fr_fort["prof"] or 0)}{NB}km de profondeur. {phrase_mag(fr_fort["m"])}',
           'carte': 'france', 'x': fr_fort['x'], 'y': fr_fort['y'], 'note': 'Ressenti aujourd’hui', 'id': fr_fort['id']}
elif dom_fort:
    une = {'titre': f'Un séisme de magnitude {fm(dom_fort["m"])} {dom_fort["lieu"]}', 'texte': f'Il s’est produit {dom_fort["quand"]} (heure de Paris). {phrase_mag(dom_fort["m"])}',
           'carte': 'antilles' if dom_fort in SA else 'reunion', 'x': dom_fort['x'], 'y': dom_fort['y'], 'note': 'Ressenti aujourd’hui', 'id': dom_fort['id']}
elif [v for v in vnouv if recent(v) or v['fr']]:
    v = [v for v in vnouv if recent(v) or v['fr']][0]
    une = {'titre': f'{v["nom"]} : nouvelle activité volcanique' + (f' ({v["pays"]})' if v.get('pays') else ''),
           'texte': 'Le rapport hebdomadaire des volcanologues signale une nouvelle éruption ou un regain d’activité cette semaine.',
           'carte': 'monde', 'x': v['x'], 'y': v['y'], 'note': 'Volcan à suivre'}
elif SMJ:
    s = SMJ[0]; cmp_ = compare(nj, hab)
    une = {'titre': f'Le plus fort séisme du jour : magnitude {fm(s["m"])} {s["lieu"]}',
           'texte': f'{maj1(s["quand"])} (heure de Paris). {phrase_mag(s["m"])} En 24 heures, {nj} séismes de magnitude 4,5 ou plus dans le monde' +
                    (f', {cmp_} ({fr(hab, 0)} en moyenne).' if cmp_ else '.'),
           'carte': 'monde', 'x': s['x'], 'y': s['y'], 'note': 'Le plus fort du jour', 'id': s['id']}

# Quoi de neuf depuis hier
if SMJ:
    s = SMJ[0]; neuf.append({'t': f'Monde : magnitude {fm(s["m"])} {s["lieu"]}', 'x': f'{maj1(s["quand"])}, à {int(s["prof"] or 0)}{NB}km de profondeur', 'm': s['m']})
if hab and ETAT['usgs'] == 'ok':
    neuf.append({'t': f'{nj} séismes forts dans le monde en 24 h', 'x': f'{compare(nj, hab) or ""} : {fr(hab, 0)} par jour en moyenne ; hier {nh}', 'm': None})
FR_OK = ETAT.get('renass') == 'ok' or ETAT.get('emsc') == 'ok'   # France : au moins un des deux catalogues a répondu
if not FR_OK:
    neuf.append({'t': 'France : séismes indisponibles pour l’instant', 'x': 'les catalogues RéNaSS et EMSC n’ont pas répondu', 'm': None})
elif SF_J:
    s = max(SF_J, key=lambda s: s['m'])
    neuf.append({'t': f'France : {len(SF_J)} séisme{"s" if len(SF_J) > 1 else ""} en 24 h, le plus fort {s["lieu"]}', 'x': f'magnitude {fm(s["m"])}, {s["quand"]}' +
                 (' ; probablement ressenti' if s['ressenti'] else ' ; sans doute pas ressenti'), 'm': s['m']})
else:
    neuf.append({'t': 'France : aucun séisme de magnitude 2 ou plus en 24 h', 'x': 'les petits séismes de magnitude 1 à 2 ne se sentent pas', 'm': None})
for v in vnouv[:2]:
    neuf.append({'t': f'{v["nom"]} : nouvelle activité volcanique', 'x': f'{v.get("pays") or ""} — signalée dans le dernier rapport hebdomadaire du Smithsonian'.strip(' —'), 'm': None})
if grand and grand.get('tsunami'):
    # le drapeau « tsunami » de l'USGS dit seulement que le séisme est fort et en mer, et que le centre d'alerte publie des informations : pas qu'une alerte est en cours
    neuf.insert(1, {'t': 'Séisme fort en mer : informations tsunami publiées', 'x': 'suivez les consignes des autorités locales', 'm': None})
neuf = neuf[:4]

def phrase_monde():
    if not hab: return None
    sem = len(mo7); c = compare(sem, hab_s)
    return f'{sem} séismes de magnitude 4,5 ou plus cette semaine dans le monde, {c} ({fr(hab_s, 0)} en moyenne). La plupart suivent les limites des plaques, autour du Pacifique.'
def phrase_france():
    hs = HAB.get('fr_m2_semaine'); n = len([s for s in SF_IN if s['m'] >= 2])
    base = f'{n} séisme{"s" if n > 1 else ""} de magnitude 2 ou plus en France cette semaine'
    if hs: base += f', {compare(n, hs) or "comme d’habitude"} ({fr(hs, 0)} en moyenne)'
    return base + '. Les Alpes, les Pyrénées et l’Ouest sont les régions les plus actives.'

# ====================================================================== 8. contenus fixes : histoire et explications
HISTOIRE = [
    {'date': '1909-06-11', 'lieu': 'Lambesc (Bouches-du-Rhône)', 'm': 6.0, 'txt': 'Le plus meurtrier du XXᵉ siècle en métropole : 46 morts, villages de Provence détruits.'},
    {'date': '1887-02-23', 'lieu': 'mer Ligure, au large de Nice', 'm': 6.5, 'txt': 'Dégâts et victimes sur la Côte d’Azur et la Riviera italienne ; un petit tsunami.'},
    {'date': '1967-08-13', 'lieu': 'Arette (Pyrénées-Atlantiques)', 'm': 5.3, 'txt': 'Village en grande partie détruit, une victime.'},
    {'date': '2019-11-11', 'lieu': 'Le Teil (Ardèche)', 'm': 4.9, 'txt': 'Séisme très superficiel : plus de 900 bâtiments endommagés.'},
    {'date': '1660-06-21', 'lieu': 'Bigorre (Hautes-Pyrénées)', 'm': 6.0, 'txt': 'Le plus fort connu dans les Pyrénées françaises.'},
    {'date': '1843-02-08', 'lieu': 'Guadeloupe (Pointe-à-Pitre)', 'm': 8.0, 'txt': 'Le plus destructeur de l’histoire française : Pointe-à-Pitre rasée, environ 1 500 morts.'},
    {'date': '2007-11-29', 'lieu': 'au large de la Martinique', 'm': 7.4, 'txt': 'Très profond (150 km) : ressenti dans toutes les Antilles, dégâts limités.'},
    {'date': '2004-11-21', 'lieu': 'Les Saintes (Guadeloupe)', 'm': 6.3, 'txt': 'Dégâts importants à Terre-de-Haut, une victime.'},
    {'date': '2018-05-15', 'lieu': 'au large de Mayotte', 'm': 5.9, 'txt': 'Début d’une crise sismique liée à la naissance d’un volcan sous-marin, Fani Maoré.'},
]
PEDAGO = {
    'magnitude': 'La magnitude mesure l’énergie libérée par le séisme. Chaque point en plus, c’est environ 32 fois plus d’énergie : un séisme de magnitude 6 libère environ 1 000 fois plus d’énergie qu’un séisme de magnitude 4.',
    'profondeur': 'Plus un séisme est proche de la surface, plus il se fait sentir près de l’épicentre. Superficiel : moins de 70 km ; intermédiaire : 70 à 300 km ; profond : plus de 300 km.',
    'ressenti': 'En France, on ressent en général les séismes à partir de la magnitude 3, parfois un peu moins quand ils sont très proches de la surface.',
    'echelle': [{'m': 2, 'mot': mot_mag(2)}, {'m': 3, 'mot': mot_mag(3)}, {'m': 4, 'mot': mot_mag(4)}, {'m': 5, 'mot': mot_mag(5)}, {'m': 6, 'mot': mot_mag(6)},
                {'m': 7, 'mot': mot_mag(7)}, {'m': 8, 'mot': mot_mag(8)}],
    'couleurs': [{'age': 0, 'mot': 'dernières 24 h', 'c': '#FF5A36'}, {'age': 1, 'mot': '1 à 3 jours', 'c': '#F6A23C'}, {'age': 2, 'mot': '3 à 7 jours', 'c': '#F2D9A6'},
                 {'age': 3, 'mot': 'plus de 7 jours', 'c': '#9AA7C0'}],
}
def vtxt():
    if not VL: return None
    n = len([v for v in VL if not v.get('agitation')]); na = len(VL) - n
    t = f'{n} volcans en éruption dans le monde en ce moment'
    nv = len([v for v in vnouv if not v.get('agitation')])
    if nv: t += f', dont {nv} avec une activité nouvelle dans le dernier rapport hebdomadaire'
    t += '.'
    if na: t += f' {na} autre{"s" if na > 1 else ""} volcan{"s" if na > 1 else ""} {"sont" if na > 1 else "est"} en agitation (regain d’activité signalé cette semaine, sans éruption en cours) : ils sont sur la carte, mais pas comptés parmi les éruptions.'
    return t + ' Une éruption peut durer des jours… ou des décennies, comme au Stromboli.'

# ====================================================================== 8 bis. pays francophones : séismes plus petits autour de chez soi, année en courbe, séismes notables d'autrefois
# La page « Séismes et volcans » s'adresse à toute la francophonie : autour de la ville choisie, elle cherche les séismes proches dans ces zones,
# où l'EMSC (et le RéNaSS en France) donne aussi les petits séismes ; ailleurs, seuls ceux de magnitude 4,5 et plus (USGS) sont connus.
# (clé, nom, boîte [lon_min, lat_min, lon_max, lat_max], magnitude minimale gardée)
ZONES = [('europe', 'France, Belgique, Suisse, Luxembourg, Monaco et alentours', [-6.0, 41.0, 10.6, 52.0], 1.5),
         ('maghreb', 'Maroc, Algérie, Tunisie', [-17.5, 20.0, 12.0, 38.0], 2.0),
         ('antilles', 'Antilles et Haïti', [-75.0, 12.5, -59.0, 20.5], 2.0),
         ('ocean_indien', 'La Réunion, Maurice, Mayotte, Comores, Madagascar', [42.0, -27.0, 58.5, -10.0], 2.0),
         ('quebec', 'Québec et est du Canada', [-80.0, 44.0, -56.0, 53.0], 2.0),
         ('afrique', 'Afrique de l’Ouest et centrale', [-18.0, -12.0, 32.0, 20.0], 3.0),
         ('pacifique', 'Nouvelle-Calédonie, Vanuatu, Wallis-et-Futuna', [160.0, -25.0, 180.0, -10.0], 3.5),
         ('polynesie', 'Polynésie française', [-155.0, -28.0, -134.0, -7.0], 3.0)]
def dans_boite(b, la, lo): return b[0] <= lo <= b[2] and b[1] <= la <= b[3]
REG = []          # petits séismes des zones francophones, 30 jours
for k, nom, b, mmin in ZONES:
    if SYNTH: ev = synth_fr(BOX_FR, 300, 'RéNaSS') if k == 'europe' else ANT if k == 'antilles' else REU if k == 'ocean_indien' else []
    elif k == 'europe':
        # RéNaSS (France et voisins immédiats) d'abord, puis l'EMSC pour le reste de la boîte (est de la Suisse, Belgique, Luxembourg)
        ex = essai('EMSC 30 jours (Europe francophone, M2+)', fdsn, EMSC, 'EMSC', t30, minmag=2.0, box=b)
        if ex is None: ETAT['emsc'] = 'panne'
        ev = fusion(FRV, [e for e in (ex or []) if not dans_boite(BOX_FR, e['la'], e['lo'])])
    else:
        ev = essai(f'EMSC 30 jours ({nom}, M{mmin}+)', fdsn, EMSC, 'EMSC', t30, minmag=mmin, box=b)
        if ev is None: ETAT['emsc'] = 'panne'; ev = []
    REG += [dict(e, zone=k) for e in ev if e['m'] >= mmin and e['t'] >= t30 and dans_boite(b, e['la'], e['lo'])]

def lieu_ev(e):
    """(lieu, nom court) pour la liste de la page : en France et chez ses voisins comme sur la carte « France », aux Antilles et à La Réunion par île, ailleurs comme dans le monde"""
    if dans_boite(BOX_FR, e['la'], e['lo']): o = objet(e, 'france', BOX_FR)
    elif dans_boite(BOX_ANT, e['la'], e['lo']): o = objet(e, 'antilles', BOX_ANT)
    elif dans_boite(BOX_REU, e['la'], e['lo']): o = objet(e, 'reunion', BOX_REU)
    else: o = objet(e, 'monde', BBOX['monde'])
    return o['lieu'], o['court'], o['mer']
SRC = {'USGS': 'U', 'RéNaSS': 'R', 'EMSC': 'E'}
def compact(e):
    """[id, minutes depuis 1970 (UTC), lat, lon, profondeur km, magnitude, source U/R/E, lieu, nom court, en mer 0/1, témoins, tsunami 0/1]"""
    lieu, court, mer = lieu_ev(e)
    return [e['id'], int(e['t'].timestamp() // 60), r2(e['la'], 3), r2(e['lo'], 3), r2(e['prof'], 0) if e.get('prof') is not None else None, e['m'],
            SRC.get(e['src'], e['src']), lieu, court, int(bool(mer)), int(e.get('felt') or 0), int(bool(e.get('tsunami')))]
# la liste de la carte : monde (M4,5+, USGS) et zones francophones ; un même séisme n'apparaît qu'une fois (RéNaSS, puis USGS, puis EMSC)
reg_fr = [e for e in REG if e['src'] == 'RéNaSS']
TOUS = fusion(fusion(reg_fr, [e for e in MONDE if e['t'] >= t30]), [e for e in REG if e['src'] != 'RéNaSS'])
TOUS.sort(key=lambda e: e['t'], reverse=True)
EV = [compact(e) for e in TOUS]
log('liste de la carte :', len(EV), 'séismes (monde M4,5+ :', len([e for e in TOUS if e['src'] == 'USGS']), ')')

# --- l'année : nombre de séismes de magnitude 6 et plus, cumulé jour après jour, face aux années 2001-2025 (USGS)
def usgs_liste(t0, t1, minmag, box=None, limite=20000):
    if SYNTH:
        R = np.random.default_rng(int(t0.timestamp()) % 9999); n = int((t1 - t0).days * {6: .4, 4: .05}.get(int(minmag), .4))
        return [dict(id=f's{k}', t=t0 + dt.timedelta(days=float(R.uniform(0, (t1 - t0).days))), la=float(R.uniform(-50, 60)), lo=float(R.uniform(-180, 180)),
                     prof=10., m=round(float(minmag + R.exponential(.4)), 1), mt='mww', nom='Japan', src='USGS') for k in range(n)]
    return fdsn(USGS, 'USGS', t0, t1, minmag=minmag, box=box, limite=limite)
M6 = lit_json('m6.json', {})
an0 = NOW.year
if not M6.get('fait') or (NOW - dt.datetime.fromisoformat(M6['fait'])).days > 30 or M6.get('jusqu') != an0 - 1 or SYNTH:
    try:
        L6 = usgs_liste(dt.datetime(2001, 1, 1, tzinfo=UTC), dt.datetime(an0, 1, 1, tzinfo=UTC), 6)
        if len(L6) > 1000:     # environ 150 par an : une liste plus courte est une réponse tronquée
            M6 = {'fait': NOW.isoformat(timespec='minutes'), 'jusqu': an0 - 1, 'ev': sorted([[e['t'].strftime('%Y-%m-%d'), e['m']] for e in L6])}
            ecrit_json('m6.json', M6)
    except Exception as e: log('séismes M6+ 2001-2025 :', e); avert.append('année (archives)')
AN6 = essai('USGS séismes M6+ de l’année', usgs_liste, dt.datetime(an0, 1, 1, tzinfo=UTC), NOW + dt.timedelta(hours=1), 6)
def doy(d): return min(364, (d - dt.date(d.year, 1, 1)).days)
def cumul(dates, jusqu=364):
    c = [0] * 365
    for d in dates: c[doy(d)] += 1
    out, s_ = [], 0
    for k in range(jusqu + 1): s_ += c[k]; out.append(s_)
    return out
ANNEE6 = None
if M6.get('ev') and AN6 is not None:
    par_an = {}
    for d, m in M6['ev']: par_an.setdefault(int(d[:4]), []).append(dt.date.fromisoformat(d))
    ans = {y: cumul(v) for y, v in sorted(par_an.items()) if 2001 <= y < an0}
    clim = [r2(sum(a[k] for a in ans.values()) / len(ans), 1) for k in range(365)] if ans else None
    jn = doy(NOW.astimezone(PARIS).date())
    y_ = cumul([e['t'].date() for e in AN6], jn)
    top = sorted(AN6, key=lambda e: (-e['m'], e['t']))[:6]
    PAS = 3     # les années passées, un point tous les 3 jours (fichier plus léger)
    ANNEE6 = {'an': an0, 'seuil': 6, 'clim': clim, 'y': y_, 'pas': PAS, 'ans': {str(y): a[::PAS] + ([a[-1]] if (len(a) - 1) % PAS else []) for y, a in ans.items()},
              'n': len(AN6), 'n7': len([e for e in AN6 if e['m'] >= 7]), 'hab_date': clim[jn] if clim else None,
              'rang': None, 'top': [objet(e, 'monde', BBOX['monde']) for e in top]}
    # rang de l'année en cours à la même date, parmi 2001-2025 (1 = la plus active)
    v_ = [a[jn] for a in ans.values()] + [y_[-1]]
    ANNEE6['rang'] = [1 + sum(1 for x in v_[:-1] if x > y_[-1]), len(v_)]
    for t_ in ANNEE6['top']:
        t_['date'] = dt.datetime.fromisoformat(t_['t'].replace('Z', '+00:00')).astimezone(PARIS).date().isoformat()
    log('année :', ANNEE6['n'], 'séismes M6+ ;', ANNEE6['hab_date'], 'd’habitude à cette date ; rang', ANNEE6['rang'])

# --- séismes notables d'autrefois (magnitude 4 et plus depuis 1990, zones francophones) : pour « le dernier séisme notable de la région »
# refait tous les 30 jours ; complété chaque heure par les séismes de 30 jours ; on garde le plus récent par case de 0,5° (environ 50 km : fichier léger,
# la page cherche le plus récent à moins de 300 km de la ville, l'erreur au bord du cercle reste petite)
NOT = lit_json('notables.json', {})
if not NOT.get('fait') or (NOW - dt.datetime.fromisoformat(NOT['fait'])).days > 30 or SYNTH:
    try:
        tout_ = []
        for k, nom, b, mmin in ZONES:
            L = usgs_liste(dt.datetime(1990, 1, 1, tzinfo=UTC), NOW, 4, box=b)
            if k == 'europe' and not SYNTH:   # en France et chez ses voisins, la magnitude du RéNaSS fait foi
                Lr = []
                for r_ in ((1990, 2005), (2005, 2015), (2015, an0 + 1)):
                    try: Lr += renass(dt.datetime(r_[0], 1, 1, tzinfo=UTC), min(NOW, dt.datetime(r_[1], 1, 1, tzinfo=UTC)), minmag=3.8, limite=5000) or []
                    except Exception as e: log('  notables RéNaSS :', e)
                L = fusion([e for e in Lr if e['m'] >= 4], L)
            log(f'  notables {k} :', len(L)); tout_ += L
        NOT = {'fait': NOW.isoformat(timespec='minutes'), 'ev': [[e['t'].strftime('%Y-%m-%dT%H:%MZ'), r2(e['la'], 3), r2(e['lo'], 3), e['m'], e['src'], e.get('nom') or '', r2(e.get('prof'), 0)] for e in tout_]}
        ecrit_json('notables.json', NOT)
    except Exception as e: log('notables :', e); traceback.print_exc(); avert.append('séismes notables')
def notables():
    """les séismes M4+ connus (archives + 30 derniers jours), le plus récent par case de 0,5°, avec un nom court du lieu"""
    L = [dict(t=dt.datetime.fromisoformat(x[0].replace('Z', '+00:00')), la=x[1], lo=x[2], m=x[3], src=x[4], nom=x[5], prof=x[6] if len(x) > 6 else None, id='')
         for x in NOT.get('ev', [])]
    L += [e for e in TOUS if e['m'] >= 4 and any(dans_boite(b, e['la'], e['lo']) for _, _, b, _ in ZONES)]
    case = {}
    for e in sorted(L, key=lambda e: e['t'], reverse=True):
        c = (math.floor(e['la'] * 2), math.floor(e['lo'] * 2))
        if c not in case: case[c] = e
    out = []
    for e in sorted(case.values(), key=lambda e: e['t'], reverse=True):
        lieu, court, mer = lieu_ev(e)
        out.append([e['t'].strftime('%Y-%m-%d'), r2(e['la'], 2), r2(e['lo'], 2), e['m'], court, SRC.get(e['src'], e['src'])])
    return out
NOTABLES = notables() if NOT.get('ev') else None
if NOTABLES is not None: log('notables :', len(NOTABLES), 'cases')

# ====================================================================== 9. écriture de jour.json
def etiq_villes(bbox):
    return [{'nom': n, 'x': bboxxy(bbox, la, lo)[0], 'y': bboxxy(bbox, la, lo)[1]} for n, la, lo in VILLES]
J = {
    'date': NOW.astimezone(PARIS).date().isoformat(), 'maj': NOW.strftime('%Y-%m-%dT%H:%MZ'), 'une': une,
    'monde': {'carte': 'monde.webp' if 'monde' in TAILLES else None, 'carte_hd': 'monde_hd.webp' if 'monde_hd' in TAILLES else None,
              'taille': TAILLES.get('monde'), 'taille_hd': TAILLES.get('monde_hd'), 'bbox': BBOX['monde'],
              # USGS en panne : pas de nombres (null), jamais « 0 séisme »
              'jour': {'n': nj, 'hier': nh, 'hab': hab, 'mot': compare(nj, hab)} if ETAT['usgs'] == 'ok' else None,
              'semaine': {'n': len(mo7), 'hab': r2(hab_s, 0) if hab else None, 'mot': compare(len(mo7), hab_s)} if ETAT['usgs'] == 'ok' else None,
              'plus_fort_jour': SMJ[0] if SMJ else None, 'plus_fort_semaine': objet(SM_MAX7, 'monde', BBOX['monde']) if SM_MAX7 else None,
              'phrase': phrase_monde() if ETAT['usgs'] == 'ok' else None, 'seismes': SM if ETAT['usgs'] == 'ok' else None, 'jours30': jours30(MONDE) if MONDE else None,
              'annee': {'m6': ANNEE.get('m6'), 'm6_hab': HAB.get('m6_an'), 'm7': ANNEE.get('m7'), 'm7_hab': HAB.get('m7_an'),
                        'jour_annee': NOW.timetuple().tm_yday} if ANNEE else None,
              'neuf': neuf},
    'france': {'carte': 'france.webp' if 'france' in TAILLES else None, 'carte_hd': 'france_hd.webp' if 'france_hd' in TAILLES else None,
               'taille': TAILLES.get('france'), 'taille_hd': TAILLES.get('france_hd'), 'bbox': BOX_FR, 'etiq': etiq_villes(BOX_FR),
               'jour': {'n': len(SF_J)} if FR_OK else None, 'semaine': {'n': len([s for s in SF_IN if s['m'] >= 2]), 'hab': HAB.get('fr_m2_semaine')} if FR_OK else None,
               'plus_fort_jour': SF_MAXJ, 'plus_fort_semaine': SF_MAX7, 'ressentis': RESS if FR_OK else None, 'phrase': phrase_france() if FR_OK else None,
               'seismes': SF, 'jours30': jours30([e for e in FRV if e['m'] >= 2 and est_fr(e)]) if FRV else None,
               'annee': {'m3': ANNEE.get('fr3'), 'm3_hab': HAB.get('fr_m3_an')} if ANNEE else None,
               'outremer': {'antilles': {'nom': 'Antilles', 'carte': 'antilles.webp' if 'antilles' in TAILLES else None, 'taille': TAILLES.get('antilles'), 'bbox': BOX_ANT,
                                         'seismes': SA, 'ressentis': [s for s in SA if s['ressenti']]},
                            'reunion': {'nom': 'La Réunion', 'carte': 'reunion.webp' if 'reunion' in TAILLES else None, 'taille': TAILLES.get('reunion'), 'bbox': BOX_REU,
                                        'seismes': SR, 'ressentis': [s for s in SR if s['ressenti']]}}},
    'volcans': {'txt': vtxt(), 'liste': VL, 'france': VFR, 'n_eruption': len([v for v in VL if not v.get('agitation')]), 'n_agitation': len([v for v in VL if v.get('agitation')])} if VOLC is not None else None,
    'histoire': HISTOIRE, 'pedago': dict(PEDAGO, mags=[[m_, a_, e_] for m_, a_, e_ in MAGS[:-1]] + [[None, MAGS[-1][1], MAGS[-1][2]]]),
    # état des sources (ok | panne) et zones francophones suivies en détail (petits séismes) ; la page en tire « données indisponibles »
    'etat_sources': ETAT, 'zones': [{'k': k, 'nom': n_, 'boite': b, 'm': m_} for k, n_, b, m_ in ZONES],
    'detail': 'detail.json', 'notables': 'notables.json' if NOTABLES is not None else None,
    'sources': 'Séismes dans le monde : USGS (Institut d’études géologiques des États-Unis, domaine public), magnitude 4,5 et plus. France et pays voisins : BCSF-RéNaSS '
               '(Réseau national de surveillance sismique, EOST, Université de Strasbourg / CNRS, CC BY 4.0). Autres pays francophones (Belgique, Suisse, Maghreb, Antilles, '
               'océan Indien, Québec, Afrique, Pacifique) : EMSC-CSEM SeismicPortal (Centre sismologique euro-méditerranéen, CC BY 4.0). Volcans : Global Volcanism Program, '
               'Smithsonian Institution (éruptions en cours et rapport hebdomadaire, CC0). Fond de carte : Natural Earth (domaine public). Limites des plaques : PB2002 (Bird, 2003), '
               'Hugo Ahlenius et Nordpil (ODC-By 1.0). « D’habitude » : moyenne 2001-2025 dans le monde, moyenne des trois dernières années en France. Données mises à jour '
               'toutes les heures ; les magnitudes des premières heures peuvent encore être corrigées.',
    'avertissements': avert or None,
}
# source des volcans en panne : le dernier bulletin connu reste affiché (avec sa date), 15 jours au plus
if J['volcans'] is None:
    try:
        pv = json.load(open(os.path.join(SORTIE, 'jour.json'), encoding='utf-8')).get('volcans') or {}
        rp = max((v.get('rapport') or '' for v in pv.get('liste', [])), default='')
        if rp and (NOW.date() - dt.date.fromisoformat(rp)).days <= 15: J['volcans'] = {**pv, 'repris': True}; log('volcans : bulletin du', rp, 'repris du passage précédent')
    except Exception as e: log('volcans : rien à reprendre', e)
json.dump(J, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
# page Éruptions, à la demande (fiche, loupe) : historique complet des volcans suivis, et catalogue de l'Holocène [numéro, nom, pays, lat, lon, type, altitude]
def volcans_plus():
    suivis = {str(v['vn']) for v in VL + VFR if v.get('vn')}; info = VOLC.get('info', {}); cat = []
    for vn, r in VOLC.get('ref', {}).items():
        if not r[0] or r[2] is None or r[3] is None or 'unnamed' in r[0].lower(): continue
        i = info.get(vn) or ['', None]; cat.append([vn, r[0], pays_fr(r[1] or '') or '', r2(float(r[2]), 3), r2(float(r[3]), 3), type_fr(i[0]) or '', i[1]])
    h = {vn: sorted((x for x in L if x[0]), key=lambda x: x[0], reverse=True) for vn, L in VOLC.get('histc', {}).items() if vn in suivis or any(x[3] for x in L)}
    return {'maj': J['maj'], 'hist': h, 'cat': sorted(cat, key=lambda c: c[1])}
if VOLC:
    try:
        VP = volcans_plus()
        if VP['cat'] or VP['hist']: json.dump(VP, open(os.path.join(SORTIE, 'volcans.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); log('volcans.json :', len(VP['cat']), 'volcans au catalogue,', len(VP['hist']), 'historiques,', os.path.getsize(os.path.join(SORTIE, 'volcans.json')) // 1024, 'ko')
    except Exception as e: log('volcans.json :', e)
# fichiers lus par la seule page « Séismes et volcans » (pas par l'accueil) : la liste de la carte et l'année ; les séismes notables d'autrefois (avec une ville choisie)
json.dump({'maj': J['maj'], 'etat_sources': ETAT, 'ev': EV, 'annee': ANNEE6}, open(os.path.join(SORTIE, 'detail.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
if NOTABLES is not None:
    json.dump({'maj': J['maj'], 'depuis': 1990, 'ev': NOTABLES}, open(os.path.join(SORTIE, 'notables.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
log('detail.json :', os.path.getsize(os.path.join(SORTIE, 'detail.json')) // 1024, 'ko ; état des sources :', ETAT)
log('jour.json écrit ;', 'titre :', (une or {}).get('titre'), '; avertissements :', avert)
if not MONDE and not FRV:
    log('aucune donnée de séisme : échec'); sys.exit(1)
