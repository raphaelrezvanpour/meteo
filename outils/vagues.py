"""Suivi des vagues : houle et mer du vent sur les côtes de la francophonie (page « Vagues et houle » d'Embellie).

Zones (cartes qu'on déplace et qu'on zoome sur la page) : Atlantique et Méditerranée (de la Manche au golfe de Guinée, du Québec et des Antilles
au Liban), océan Indien (La Réunion, Maurice, Madagascar, Mayotte, Comores, Djibouti), Pacifique Sud (Nouvelle-Calédonie, Vanuatu, Wallis-et-Futuna, Polynésie).

Source : NOAA GFS-Wave (WAVEWATCH III, grille mondiale 0,25°, prévisions toutes les 3 h sur 5 jours), miroir AWS du NOAA, sans clé.
  Domaine public (données du gouvernement des États-Unis) : usage commercial permis, attribution conseillée.
  On lit, pour chaque échéance : hauteur des vagues (HTSGW), période et direction principales (PERPW, DIRPW), vent (WIND, WDIR),
  houle principale (SWELL, SWPER, SWDIR « 1 in sequence ») et mer du vent (WVHGT).
  Les spots sont lus dans la même grille (case de mer la plus proche) : plus d'appel à l'API gratuite d'Open-Meteo, réservée à un usage non commercial.
« D'habitude » : réanalyse ERA5 (Copernicus, usage commercial permis avec attribution), maximum quotidien 1991-2020 pour les 7 côtes de France
  métropolitaine, déjà gardé dans le cache (normales.json) ; on n'en télécharge plus (l'accès passait par l'API gratuite d'Open-Meteo).
  Pour les autres côtes, pas de « d'habitude » : la page ne compare pas.
Sorties : jour.json (léger : lu aussi par l'accueil), spots.json (prévisions des spots toutes les 3 h), fleches_<zone>.json (sens de la houle),
  cartes .webp (maintenant, HD, animation) + cache (historique, titres, normales).
Usage : python outils/vagues.py [--synthetique]   (fausses données pour tester sans réseau)
Variables : VAGUES_SORTIE (défaut sortie_vagues), VAGUES_CACHE (défaut <sortie>/cache), VAGUES_RUN (AAAAMMJJHH, pour forcer le run GFS).
Contrat des fichiers : outils/vagues_contrat.md
"""
import concurrent.futures as cf, datetime as dt, glob, json, math, os, sys, time, traceback
from zoneinfo import ZoneInfo
import numpy as np
from scipy import ndimage
from PIL import Image

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('VAGUES_SORTIE', 'sortie_vagues')
CACHE = os.environ.get('VAGUES_CACHE', os.path.join(SORTIE, 'cache'))
os.makedirs(SORTIE, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)
PARIS = ZoneInfo('Europe/Paris'); UTC = dt.timezone.utc
NOW = dt.datetime.now(UTC)
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
NB = ' '
ERR = []   # blocs en panne pendant ce calcul : la page dit « données indisponibles » au lieu de « rien à signaler »
def fr(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def r2(v, n=2): return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
def ent(v): return None if v is None or not np.isfinite(v) else int(round(float(v)))
def iso(t): return t.astimezone(UTC).strftime('%Y-%m-%dT%H:%MZ')
def lit_json(f, defaut):
    try: return json.load(open(os.path.join(CACHE, f), encoding='utf-8'))
    except Exception: return defaut
def ecrit_json(f, o): json.dump(o, open(os.path.join(CACHE, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
def m(v): return f'{fr(v, 1 if v < 10 else 0)}{NB}m'.replace(',0' + NB, NB) if v is not None else '?'

def moment(t, tz=PARIS, court=False):
    """« ce soir », « demain matin », « samedi après-midi », « dans la nuit de samedi à dimanche » — à l'heure du lieu (tz)"""
    p = t.astimezone(tz); a = NOW.astimezone(tz).date(); h = p.hour
    quoi = 'nuit' if h < 6 else 'matin' if h < 12 else 'après-midi' if h < 18 else 'soir'
    if p.date() == a: return {'nuit': 'cette nuit', 'matin': 'ce matin', 'après-midi': 'cet après-midi', 'soir': 'ce soir'}[quoi]
    if p.date() == a + dt.timedelta(days=1): return 'cette nuit' if quoi == 'nuit' else 'demain ' + quoi
    j = JOURS[p.weekday()]
    if quoi == 'nuit': return j if court else f'dans la nuit de {JOURS[(p.weekday() - 1) % 7]} à {j}'
    return f'{j} {quoi}'
POINTS_CARD = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']
def dir_txt(d):
    if d is None or not np.isfinite(d): return None
    return POINTS_CARD[int(((d % 360) + 22.5) // 45) % 8]

# ====================================================================== lieux
# cartes : bbox [lon0, lat0, lon1, lat1] (lon1 peut dépasser 180 : Pacifique d'un seul tenant), équirectangulaire corrigée de cos(latitude moyenne)
ZONES = {'atlmed': {'nom': 'Atlantique et Méditerranée', 'bbox': [-82.0, -8.0, 42.0, 70.0], 'larg': 1600, 'larg_anim': 1100, 'pas_anim': 1},
         'indien': {'nom': 'Océan Indien', 'bbox': [30.0, -35.0, 80.0, 15.0], 'larg': 1200, 'larg_anim': 800, 'pas_anim': 2},
         'pacifique': {'nom': 'Pacifique Sud', 'bbox': [158.0, -32.0, 214.0, 0.0], 'larg': 1500, 'larg_anim': 1000, 'pas_anim': 2}}
GROUPES = [('europe', 'Manche, mer du Nord et Atlantique'), ('med', 'Méditerranée'), ('ameriques', 'Québec, Antilles et Guyane'),
           ('afrique', 'Maroc et Afrique de l’Ouest'), ('indien', 'Océan Indien'), ('pacifique', 'Pacifique')]
def zone_de(la, lo):
    for z, Z in ZONES.items():
        b = Z['bbox']; L = lo if lo >= b[0] else lo + 360
        if b[0] <= L <= b[2] and b[1] <= la <= b[3]: return z
    return None
# spots : id, nom, où, type (surf / plage / port), lat, lon (en mer, à quelques km de la côte), orientation de la côte (vers où elle regarde,
# en degrés, pour les spots de surf), groupe, fuseau horaire. Valeurs lues dans la case de mer GFS-Wave la plus proche (0,25°, ~25 km) :
# les baies abritées et les lagons ne sont pas représentés (on lit la mer au large).
P, Q = 'Europe/Paris', None
SPOTS = [
    ('dunkerque', 'Dunkerque', 'Nord', 'port', 51.10, 2.25, None), ('wissant', 'Wissant', 'Pas-de-Calais', 'surf', 50.92, 1.60, 315),
    ('le-touquet', 'Le Touquet', 'Pas-de-Calais', 'plage', 50.54, 1.48, None), ('dieppe', 'Dieppe', 'Seine-Maritime', 'port', 49.97, 1.03, None),
    ('etretat', 'Étretat', 'Seine-Maritime', 'plage', 49.73, 0.15, None), ('le-havre', 'Le Havre', 'Seine-Maritime', 'port', 49.50, -0.02, None),
    ('deauville', 'Deauville', 'Calvados', 'plage', 49.40, 0.02, None), ('cherbourg', 'Cherbourg', 'Manche', 'port', 49.70, -1.62, None),
    ('granville', 'Granville', 'Manche', 'port', 48.82, -1.65, None), ('saint-malo', 'Saint-Malo', 'Ille-et-Vilaine', 'port', 48.70, -2.07, None),
    ('perros-guirec', 'Perros-Guirec', 'Côtes-d’Armor', 'plage', 48.86, -3.48, None), ('ouessant', 'Ouessant', 'Finistère', 'port', 48.45, -5.20, None),
    ('pointe-du-raz', 'Pointe du Raz', 'Finistère', 'port', 48.03, -4.82, None), ('la-torche', 'La Torche', 'Finistère', 'surf', 47.83, -4.42, 250),
    ('lorient', 'Lorient', 'Morbihan', 'port', 47.66, -3.45, None), ('quiberon', 'Quiberon (côte sauvage)', 'Morbihan', 'surf', 47.48, -3.20, 245),
    ('la-baule', 'La Baule', 'Loire-Atlantique', 'plage', 47.24, -2.43, None), ('les-sables', 'Les Sables-d’Olonne', 'Vendée', 'surf', 46.47, -1.84, 225),
    ('ile-de-re', 'Île de Ré', 'Charente-Maritime', 'plage', 46.16, -1.58, None), ('la-rochelle', 'La Rochelle', 'Charente-Maritime', 'port', 46.12, -1.30, None),
    ('royan', 'Royan', 'Charente-Maritime', 'plage', 45.59, -1.12, None), ('lacanau', 'Lacanau', 'Gironde', 'surf', 45.00, -1.26, 270),
    ('cap-ferret', 'Cap-Ferret', 'Gironde', 'surf', 44.65, -1.30, 270), ('mimizan', 'Mimizan', 'Landes', 'surf', 44.21, -1.35, 270),
    ('hossegor', 'Hossegor', 'Landes', 'surf', 43.67, -1.48, 280), ('biarritz', 'Biarritz', 'Pays basque', 'surf', 43.49, -1.60, 300),
    ('saint-jean-de-luz', 'Saint-Jean-de-Luz', 'Pays basque', 'port', 43.42, -1.70, None), ('hendaye', 'Hendaye', 'Pays basque', 'surf', 43.40, -1.80, 340),
    ('collioure', 'Collioure', 'Pyrénées-Orientales', 'plage', 42.53, 3.15, None), ('leucate', 'Leucate', 'Aude', 'plage', 42.90, 3.10, None),
    ('sete', 'Sète', 'Hérault', 'port', 43.37, 3.72, None), ('la-grande-motte', 'La Grande-Motte', 'Hérault', 'plage', 43.52, 4.10, None),
    ('marseille', 'Marseille', 'Provence', 'port', 43.26, 5.30, None), ('cassis', 'Cassis', 'Provence', 'plage', 43.18, 5.53, None),
    ('toulon', 'Toulon', 'Var', 'port', 43.06, 5.93, None), ('hyeres', 'Hyères', 'Var', 'plage', 42.97, 6.20, None),
    ('saint-tropez', 'Saint-Tropez', 'Var', 'plage', 43.24, 6.72, None), ('cannes', 'Cannes', 'Côte d’Azur', 'plage', 43.51, 7.03, None),
    ('nice', 'Nice', 'Côte d’Azur', 'plage', 43.67, 7.28, None), ('menton', 'Menton', 'Côte d’Azur', 'plage', 43.75, 7.53, None),
    ('calvi', 'Calvi', 'Corse', 'plage', 42.59, 8.72, None), ('ajaccio', 'Ajaccio', 'Corse', 'port', 41.88, 8.66, None),
    ('bastia', 'Bastia', 'Corse', 'port', 42.70, 9.50, None), ('porto-vecchio', 'Porto-Vecchio', 'Corse', 'plage', 41.58, 9.38, None),
    ('bonifacio', 'Bonifacio', 'Corse', 'port', 41.35, 9.12, None)]
SPOTS = [s + ('med' if s[5] > 2.9 and s[4] < 43.8 else 'europe', P) for s in SPOTS] + [
    # Belgique, Monaco, Liban
    ('la-panne', 'La Panne', 'Belgique', 'plage', 51.15, 2.55, None, 'europe', 'Europe/Brussels'),
    ('ostende', 'Ostende', 'Belgique', 'plage', 51.27, 2.88, None, 'europe', 'Europe/Brussels'),
    ('knokke', 'Knokke', 'Belgique', 'plage', 51.38, 3.25, None, 'europe', 'Europe/Brussels'),
    ('monaco', 'Monaco', 'Monaco', 'port', 43.70, 7.45, None, 'med', 'Europe/Monaco'),
    ('beyrouth', 'Beyrouth', 'Liban', 'port', 33.92, 35.42, None, 'med', 'Asia/Beirut'),
    # Maghreb
    ('tanger', 'Tanger', 'Maroc', 'port', 35.82, -5.85, None, 'afrique', 'Africa/Casablanca'),
    ('rabat', 'Rabat', 'Maroc', 'surf', 34.05, -6.88, 315, 'afrique', 'Africa/Casablanca'),
    ('casablanca', 'Casablanca', 'Maroc', 'port', 33.65, -7.65, None, 'afrique', 'Africa/Casablanca'),
    ('essaouira', 'Essaouira', 'Maroc', 'plage', 31.50, -9.85, None, 'afrique', 'Africa/Casablanca'),
    ('taghazout', 'Taghazout', 'Maroc', 'surf', 30.55, -9.78, 270, 'afrique', 'Africa/Casablanca'),
    ('oran', 'Oran', 'Algérie', 'port', 35.78, -0.65, None, 'med', 'Africa/Algiers'),
    ('alger', 'Alger', 'Algérie', 'port', 36.82, 3.08, None, 'med', 'Africa/Algiers'),
    ('annaba', 'Annaba', 'Algérie', 'port', 36.95, 7.82, None, 'med', 'Africa/Algiers'),
    ('bizerte', 'Bizerte', 'Tunisie', 'port', 37.32, 9.90, None, 'med', 'Africa/Tunis'),
    ('tunis', 'Tunis (La Goulette)', 'Tunisie', 'port', 36.85, 10.38, None, 'med', 'Africa/Tunis'),
    ('hammamet', 'Hammamet', 'Tunisie', 'plage', 36.35, 10.65, None, 'med', 'Africa/Tunis'),
    ('djerba', 'Djerba', 'Tunisie', 'plage', 33.90, 11.10, None, 'med', 'Africa/Tunis'),
    # Afrique de l'Ouest et centrale
    ('nouakchott', 'Nouakchott', 'Mauritanie', 'port', 18.08, -16.10, None, 'afrique', 'Africa/Nouakchott'),
    ('saint-louis', 'Saint-Louis', 'Sénégal', 'port', 16.03, -16.56, None, 'afrique', 'Africa/Dakar'),
    ('dakar-ngor', 'Dakar (Ngor)', 'Sénégal', 'surf', 14.77, -17.55, 315, 'afrique', 'Africa/Dakar'),
    ('saly', 'Saly', 'Sénégal', 'plage', 14.40, -17.05, None, 'afrique', 'Africa/Dakar'),
    ('conakry', 'Conakry', 'Guinée', 'port', 9.45, -13.80, None, 'afrique', 'Africa/Conakry'),
    ('abidjan', 'Abidjan', 'Côte d’Ivoire', 'port', 5.18, -4.00, None, 'afrique', 'Africa/Abidjan'),
    ('grand-bassam', 'Grand-Bassam', 'Côte d’Ivoire', 'plage', 5.15, -3.73, None, 'afrique', 'Africa/Abidjan'),
    ('assinie', 'Assinie', 'Côte d’Ivoire', 'surf', 5.08, -3.30, 180, 'afrique', 'Africa/Abidjan'),
    ('lome', 'Lomé', 'Togo', 'port', 6.08, 1.25, None, 'afrique', 'Africa/Lome'),
    ('cotonou', 'Cotonou', 'Bénin', 'port', 6.30, 2.43, None, 'afrique', 'Africa/Porto-Novo'),
    ('kribi', 'Kribi', 'Cameroun', 'plage', 2.93, 9.82, None, 'afrique', 'Africa/Douala'),
    ('libreville', 'Libreville', 'Gabon', 'port', 0.40, 9.30, None, 'afrique', 'Africa/Libreville'),
    ('pointe-noire', 'Pointe-Noire', 'Congo', 'port', -4.82, 11.78, None, 'afrique', 'Africa/Brazzaville'),
    # Amériques
    ('sept-iles', 'Sept-Îles', 'Québec', 'port', 50.12, -66.35, None, 'ameriques', 'America/Toronto'),
    ('rimouski', 'Rimouski', 'Québec', 'port', 48.50, -68.45, None, 'ameriques', 'America/Toronto'),
    ('gaspe', 'Gaspé', 'Québec', 'port', 48.83, -64.30, None, 'ameriques', 'America/Toronto'),
    ('perce', 'Percé', 'Québec', 'plage', 48.50, -64.12, None, 'ameriques', 'America/Toronto'),
    ('iles-de-la-madeleine', 'Îles-de-la-Madeleine', 'Québec', 'plage', 47.35, -61.70, None, 'ameriques', 'America/Halifax'),
    ('saint-pierre-miquelon', 'Saint-Pierre', 'Saint-Pierre-et-Miquelon', 'port', 46.75, -56.10, None, 'ameriques', 'America/Miquelon'),
    ('saint-martin', 'Saint-Martin', 'Saint-Martin', 'plage', 18.05, -63.10, None, 'ameriques', 'America/Marigot'),
    ('saint-barth', 'Saint-Barthélemy', 'Saint-Barthélemy', 'plage', 17.92, -62.85, None, 'ameriques', 'America/St_Barthelemy'),
    ('le-moule', 'Le Moule', 'Guadeloupe', 'surf', 16.36, -61.32, 45, 'ameriques', 'America/Guadeloupe'),
    ('sainte-anne-gp', 'Sainte-Anne', 'Guadeloupe', 'plage', 16.20, -61.38, None, 'ameriques', 'America/Guadeloupe'),
    ('basse-terre', 'Basse-Terre', 'Guadeloupe', 'port', 15.98, -61.76, None, 'ameriques', 'America/Guadeloupe'),
    ('tartane', 'Tartane', 'Martinique', 'surf', 14.79, -60.87, 60, 'ameriques', 'America/Martinique'),
    ('fort-de-france', 'Fort-de-France', 'Martinique', 'port', 14.56, -61.12, None, 'ameriques', 'America/Martinique'),
    ('sainte-luce', 'Sainte-Luce', 'Martinique', 'plage', 14.44, -60.93, None, 'ameriques', 'America/Martinique'),
    ('port-au-prince', 'Port-au-Prince', 'Haïti', 'port', 18.62, -72.45, None, 'ameriques', 'America/Port-au-Prince'),
    ('jacmel', 'Jacmel', 'Haïti', 'plage', 18.18, -72.53, None, 'ameriques', 'America/Port-au-Prince'),
    ('cayenne', 'Cayenne', 'Guyane', 'port', 5.00, -52.28, None, 'ameriques', 'America/Cayenne'),
    ('kourou', 'Kourou', 'Guyane', 'plage', 5.20, -52.60, None, 'ameriques', 'America/Cayenne'),
    # océan Indien
    ('saint-denis-re', 'Saint-Denis', 'La Réunion', 'port', -20.85, 55.45, None, 'indien', 'Indian/Reunion'),
    ('saint-gilles', 'Saint-Gilles', 'La Réunion', 'plage', -21.05, 55.19, None, 'indien', 'Indian/Reunion'),
    ('saint-leu', 'Saint-Leu', 'La Réunion', 'surf', -21.17, 55.26, 260, 'indien', 'Indian/Reunion'),
    ('saint-pierre-re', 'Saint-Pierre', 'La Réunion', 'surf', -21.36, 55.47, 200, 'indien', 'Indian/Reunion'),
    ('sainte-rose-re', 'Sainte-Rose', 'La Réunion', 'port', -21.13, 55.83, None, 'indien', 'Indian/Reunion'),
    ('tamarin', 'Tamarin', 'Maurice', 'surf', -20.32, 57.33, 270, 'indien', 'Indian/Mauritius'),
    ('port-louis', 'Port-Louis', 'Maurice', 'port', -20.15, 57.45, None, 'indien', 'Indian/Mauritius'),
    ('toamasina', 'Toamasina', 'Madagascar', 'port', -18.15, 49.45, None, 'indien', 'Indian/Antananarivo'),
    ('fort-dauphin', 'Fort-Dauphin', 'Madagascar', 'surf', -25.07, 47.05, 150, 'indien', 'Indian/Antananarivo'),
    ('toliara', 'Toliara', 'Madagascar', 'port', -23.35, 43.55, None, 'indien', 'Indian/Antananarivo'),
    ('mahajanga', 'Mahajanga', 'Madagascar', 'port', -15.68, 46.25, None, 'indien', 'Indian/Antananarivo'),
    ('mamoudzou', 'Mamoudzou', 'Mayotte', 'port', -12.78, 45.35, None, 'indien', 'Indian/Mayotte'),
    ('moroni', 'Moroni', 'Comores', 'port', -11.70, 43.18, None, 'indien', 'Indian/Comoro'),
    ('mahe', 'Mahé', 'Seychelles', 'plage', -4.65, 55.40, None, 'indien', 'Indian/Mahe'),
    ('djibouti', 'Djibouti', 'Djibouti', 'port', 11.62, 43.15, None, 'indien', 'Africa/Djibouti'),
    # Pacifique
    ('noumea', 'Nouméa', 'Nouvelle-Calédonie', 'port', -22.40, 166.35, None, 'pacifique', 'Pacific/Noumea'),
    ('poe', 'Poé', 'Nouvelle-Calédonie', 'plage', -21.65, 165.35, None, 'pacifique', 'Pacific/Noumea'),
    ('lifou', 'Lifou', 'Nouvelle-Calédonie', 'plage', -20.90, 167.20, None, 'pacifique', 'Pacific/Noumea'),
    ('port-vila', 'Port-Vila', 'Vanuatu', 'port', -17.75, 168.25, None, 'pacifique', 'Pacific/Efate'),
    ('wallis', 'Mata-Utu', 'Wallis-et-Futuna', 'port', -13.30, -176.15, None, 'pacifique', 'Pacific/Wallis'),
    ('papeete', 'Papeete', 'Polynésie française', 'port', -17.50, -149.60, None, 'pacifique', 'Pacific/Tahiti'),
    ('teahupoo', 'Teahupo’o', 'Polynésie française', 'surf', -17.87, -149.27, 200, 'pacifique', 'Pacific/Tahiti'),
    ('moorea', 'Moorea', 'Polynésie française', 'plage', -17.50, -149.85, None, 'pacifique', 'Pacific/Tahiti'),
    ('bora-bora', 'Bora-Bora', 'Polynésie française', 'plage', -16.50, -151.78, None, 'pacifique', 'Pacific/Tahiti')]
# côtes suivies : id, nom, boîte [lat0, lat1, lon0, lon1] (cases de mer à moins de ~30 km de la côte), point de référence (« d'habitude », France seulement),
# groupe, fuseau. « D'habitude » n'existe que pour les 7 côtes de France métropolitaine (normales ERA5 déjà dans le cache).
REGIONS = [('belgique', 'Belgique et Côte d’Opale', [50.7, 51.6, 1.5, 3.6], None, 'europe', 'Europe/Brussels'),
           ('manche', 'Manche et mer du Nord', [48.6, 51.3, -4.2, 2.6], (49.9, -1.0), 'europe', P), ('bretagne', 'Bretagne', [46.9, 48.9, -5.4, -2.3], (48.1, -5.0), 'europe', P),
           ('gascogne', 'Vendée, Charentes et Gironde', [44.4, 46.9, -2.6, -1.0], (45.6, -1.6), 'europe', P), ('basque', 'Landes et Pays basque', [43.3, 44.4, -2.0, -1.2], (43.7, -1.7), 'europe', P),
           ('lion', 'Golfe du Lion', [42.3, 43.7, 2.9, 5.0], (42.9, 3.7), 'med', P), ('azur', 'Provence et Côte d’Azur', [42.8, 43.9, 5.0, 7.7], (43.0, 6.4), 'med', P),
           ('corse', 'Corse', [41.2, 43.2, 8.2, 9.8], (42.0, 8.4), 'med', P),
           ('maghreb', 'Algérie et Tunisie', [35.3, 37.6, -1.5, 11.3], None, 'med', 'Africa/Algiers'),
           ('maroc', 'Maroc (Atlantique)', [29.5, 35.9, -10.4, -5.8], None, 'afrique', 'Africa/Casablanca'),
           ('senegal', 'Sénégal', [12.4, 16.3, -17.7, -16.4], None, 'afrique', 'Africa/Dakar'),
           ('guinee', 'Golfe de Guinée (Côte d’Ivoire à Bénin)', [4.0, 6.6, -7.6, 2.8], None, 'afrique', 'Africa/Abidjan'),
           ('gabon', 'Cameroun, Gabon et Congo', [-5.2, 4.0, 8.5, 12.0], None, 'afrique', 'Africa/Libreville'),
           ('quebec', 'Golfe du Saint-Laurent', [46.0, 50.6, -68.8, -59.5], None, 'ameriques', 'America/Toronto'),
           ('guadeloupe', 'Guadeloupe', [15.8, 16.6, -61.9, -61.0], None, 'ameriques', 'America/Guadeloupe'),
           ('martinique', 'Martinique', [14.3, 14.95, -61.3, -60.75], None, 'ameriques', 'America/Martinique'),
           ('haiti', 'Haïti', [17.9, 20.1, -74.5, -71.6], None, 'ameriques', 'America/Port-au-Prince'),
           ('guyane', 'Guyane', [4.5, 6.0, -54.0, -51.5], None, 'ameriques', 'America/Cayenne'),
           ('reunion', 'La Réunion', [-21.5, -20.75, 55.1, 55.95], None, 'indien', 'Indian/Reunion'),
           ('maurice', 'Maurice', [-20.6, -19.9, 57.2, 57.9], None, 'indien', 'Indian/Mauritius'),
           ('mayotte', 'Mayotte et Comores', [-13.1, -11.2, 43.0, 45.5], None, 'indien', 'Indian/Mayotte'),
           ('caledonie', 'Nouvelle-Calédonie', [-22.9, -19.6, 163.5, 168.3], None, 'pacifique', 'Pacific/Noumea'),
           ('tahiti', 'Tahiti et Moorea', [-18.0, -17.4, -150.0, -149.1], None, 'pacifique', 'Pacific/Tahiti')]
# mers nommées pour situer les tempêtes : nom, lat, lon
MERS = [('au large de l’Irlande', 53, -15), ('au large de l’Islande', 62, -20), ('au sud du Groenland', 58, -42), ('au large de Terre-Neuve', 46, -48),
        ('en mer du Nord', 56.5, 3), ('au large de l’Écosse', 58.5, -8), ('en mer Celtique', 50, -8), ('dans le golfe de Gascogne', 45.5, -5),
        ('au large du Portugal', 40, -13), ('près des Açores', 38.5, -28), ('au large de la Bretagne', 48, -8.5), ('au milieu de l’Atlantique', 47, -33),
        ('au large des États-Unis', 38, -66), ('au large du Maroc', 32, -12), ('dans le golfe du Lion', 42.5, 4.5), ('aux Baléares', 39.5, 3),
        ('en mer Tyrrhénienne', 40, 12), ('en mer Ionienne', 37, 18.5), ('au large de l’Algérie', 37.5, 5), ('en mer Ligure', 43.6, 9),
        ('en mer de Norvège', 66, 4), ('en mer Égée', 38.5, 24.5), ('en Méditerranée orientale', 34, 29), ('au large de la Libye', 33.5, 19),
        ('près des Canaries', 28, -17), ('au large du Sénégal', 15, -22), ('dans le golfe de Guinée', 2, 3), ('au large du Brésil', -3, -32),
        ('au large des Antilles', 18, -56), ('dans la mer des Caraïbes', 15, -75), ('au large de la Floride', 28, -76), ('au large des Bermudes', 32, -64),
        ('dans le golfe du Saint-Laurent', 48, -62), ('en mer du Labrador', 57, -55), ('au large de la Nouvelle-Écosse', 42, -60),
        ('au sud de Madagascar', -30, 47), ('au large de La Réunion', -23, 57), ('dans le canal du Mozambique', -18, 41), ('dans le sud de l’océan Indien', -32, 68),
        ('au large de l’Afrique du Sud', -33, 33), ('au nord de Madagascar', -10, 52), ('en mer d’Arabie', 12, 62), ('au large de la Somalie', 5, 52),
        ('au large de la Nouvelle-Calédonie', -24, 166), ('en mer de Tasman', -28, 161), ('au large des Fidji', -18, 180), ('au sud de la Polynésie', -26, 210),
        ('près des Tuamotu', -17, 216), ('au large des Marquises', -8, 220), ('au large de Wallis-et-Futuna', -13, 184), ('au large du Vanuatu', -15, 172), ('au large de Maurice et Rodrigues', -20, 62), ('au nord de La Réunion et Maurice', -15, 56)]
def dlon(a, b): return ((a - b) + 180) % 360 - 180
def lieu(la, lo):
    """mer nommée la plus proche ; à plus de ~600 km de tout nom, un nom d'océan (pour ne pas dire « au large de La Réunion » à 1 300 km de l'île)"""
    d, n = min((((la - a) ** 2 + (dlon(lo, b) * math.cos(math.radians(la))) ** 2), n) for n, a, b in MERS)
    if d <= 5.5 ** 2: return n
    z = zone_de(la, lo)
    return 'dans l’océan Indien' if z == 'indien' else 'dans le Pacifique Sud' if z == 'pacifique' else 'en Méditerranée' if -6 < lo < 37 and 30 < la < 46 else 'en plein Atlantique'

def dist_km(la1, lo1, la2, lo2):
    p = math.radians; a = math.sin(p(la2 - la1) / 2) ** 2 + math.cos(p(la1)) * math.cos(p(la2)) * math.sin(p(dlon(lo2, lo1)) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(min(1, a)))

# ====================================================================== 1. GFS-Wave (WAVEWATCH III)
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-vagues (github.com/raphaelrezvanpour/meteo)'
S3 = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
NOMADS = 'https://nomads.ncep.noaa.gov/cgi-bin/filter_gfswave.pl'
# (variable, niveau) dans le fichier .idx → clé ; la houle principale est la 1ʳᵉ partition (« 1 in sequence »)
VARS = {('HTSGW', 'surface'): 'h', ('PERPW', 'surface'): 'p', ('DIRPW', 'surface'): 'd', ('WIND', 'surface'): 'v', ('WDIR', 'surface'): 'vd',
        ('SWELL', '1 in sequence'): 'sh', ('SWPER', '1 in sequence'): 'sp', ('SWDIR', '1 in sequence'): 'sd', ('WVHGT', 'surface'): 'wh'}
CLES = ['h', 'p', 'd', 'v', 'vd', 'sh', 'sp', 'sd', 'wh']
HEURES = list(range(0, 121, 3))   # 41 échéances
LAT0, LAT1 = -36.0, 71.0          # bande de latitudes gardée (toutes les longitudes, 0 à 359,75° comme dans le fichier)

def _get(url, timeout=120, essais=4, headers=None):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout, headers=headers or {})
            if r.status_code in (200, 206): return r
            err = f'HTTP {r.status_code} {r.text[:300]!r}'
            if r.status_code in (403, 404): break
        except Exception as e: err = repr(e)[:300]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url[:170]} : {err}')

def url_s3(run, fh, idx=False):
    return f'{S3}/gfs.{run:%Y%m%d}/{run:%H}/wave/gridded/gfswave.t{run:%H}z.global.0p25.f{fh:03d}.grib2' + ('.idx' if idx else '')

def dernier_run():
    if os.environ.get('VAGUES_RUN'): return dt.datetime.strptime(os.environ['VAGUES_RUN'], '%Y%m%d%H').replace(tzinfo=UTC)
    t = NOW.replace(minute=0, second=0, microsecond=0); t -= dt.timedelta(hours=t.hour % 6)
    for k in range(6):
        run = t - dt.timedelta(hours=6 * k)
        try:
            r = SES.head(url_s3(run, 120, True), timeout=30)
            if r.status_code == 200: return run
            log(f'  run {run:%Y-%m-%d %HZ} : pas encore complet ({r.status_code})')
        except Exception as e: log('  HEAD', e)
    raise RuntimeError('aucun run GFS-Wave complet sur les 36 dernières heures')

def decode(octets):
    """messages GRIB2 → liste de (nom court, champ (lat décroissante 90..-90, lon 0..359,75)), dans l'ordre du fichier"""
    import eccodes as ec
    out = []; i = 0
    while i < len(octets):
        j = octets.find(b'GRIB', i)
        if j < 0: break
        n = int.from_bytes(octets[j + 8:j + 16], 'big')
        g = ec.codes_new_from_message(octets[j:j + n])
        try:
            nom = ec.codes_get(g, 'shortName'); ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj')
            ec.codes_set(g, 'missingValue', 9999); v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); v[v >= 9990] = np.nan
            if ec.codes_get(g, 'jScansPositively'): v = v[::-1]
            out.append((ec.codes_get(g, 'parameterName') if nom == 'unknown' else nom, v))
        finally: ec.codes_release(g)
        i = j + n
    return out
NOMS_EC = {'swh': 'h', 'perpw': 'p', 'dirpw': 'd', 'ws': 'v', 'wind': 'v', 'wdir': 'vd'}   # repli sans .idx : les 5 champs de base seulement

LATS = 90 - .25 * np.arange(721); IY = (LATS <= LAT1 + 1e-6) & (LATS >= LAT0 - 1e-6)
def coupe(v): return v[IY]

def une_echeance(run, fh):
    """champs d'une échéance : par plages d'octets (.idx), dans l'ordre du fichier ; sinon fichier entier ; sinon NOMADS (champs de base)"""
    o = {}
    try:
        lignes = [l.split(':') for l in _get(url_s3(run, fh, True), 60).text.strip().split('\n')]
        voulus = []
        for k, l in enumerate(lignes):
            if len(l) > 4 and (l[3], l[4]) in VARS:
                deb = int(l[1]); fin = int(lignes[k + 1][1]) - 1 if k + 1 < len(lignes) else ''
                voulus.append((deb, fin, VARS[l[3], l[4]]))
        if not voulus: raise RuntimeError('idx sans les champs voulus')
        voulus.sort(key=lambda x: x[0]); grp = [[voulus[0][0], voulus[0][1]]]
        for a, b, _ in voulus[1:]:
            if grp[-1][1] != '' and a == grp[-1][1] + 1: grp[-1][1] = b
            else: grp.append([a, b])
        d = decode(b''.join(_get(url_s3(run, fh), 120, headers={'Range': f'bytes={a}-{b}'}).content for a, b in grp))
        if len(d) != len(voulus): raise RuntimeError(f'{len(d)} messages pour {len(voulus)} champs')
        for (_, _, cle), (_, v) in zip(voulus, d):
            if v.shape == (721, 1440): o[cle] = coupe(v)
        return o
    except Exception as e:
        log(f'  f{fh:03d} par plages impossible ({str(e)[:120]}) : fichier entier ou NOMADS (champs de base)')
    try: octets = _get(url_s3(run, fh), 300).content
    except Exception:
        q = '&'.join(f'var_{k}=on' for k in ('HTSGW', 'PERPW', 'DIRPW', 'WIND', 'WDIR')) + '&lev_surface=on'
        octets = _get(f'{NOMADS}?dir=%2Fgfs.{run:%Y%m%d}%2F{run:%H}%2Fwave%2Fgridded&file=gfswave.t{run:%H}z.global.0p25.f{fh:03d}.grib2&{q}', 180).content
    for k, v in decode(octets):
        n = NOMS_EC.get(k.lower())
        if n and n not in o and v.shape == (721, 1440): o[n] = coupe(v)
    return o

def gfs_wave():
    run = dernier_run(); log(f'GFS-Wave : run {run:%Y-%m-%d %HZ}')
    F = {}
    with cf.ThreadPoolExecutor(8) as ex:
        fut = {ex.submit(une_echeance, run, fh): fh for fh in HEURES}
        for f in cf.as_completed(fut):
            fh = fut[f]
            try: F[fh] = f.result()
            except Exception as e: log(f'  f{fh:03d} : {str(e)[:200]}')
    hs = [fh for fh in HEURES if fh in F and 'h' in F[fh]]
    log(f'  {len(hs)} échéances sur {len(HEURES)}')
    if len(hs) < 10: raise RuntimeError('trop peu d’échéances GFS-Wave')
    lat = LATS[IY]; lon = .25 * np.arange(1440)
    vide = np.full((len(lat), len(lon)), np.nan, 'f4')
    G = {k: np.stack([F[fh].get(k, vide) for fh in hs]) for k in CLES}
    manq = [k for k in CLES if all(k not in F[fh] for fh in hs)]
    if manq: log('  champs absents :', manq); ERR.append('houle') if 'sh' in manq else None
    G['v'] = G['v'] * 3.6   # m/s → km/h
    return run, [run + dt.timedelta(hours=fh) for fh in hs], lat, lon, G

def synth_wave():
    run = dt.datetime(2026, 12, 12, 0, tzinfo=UTC)
    T = [run + dt.timedelta(hours=fh) for fh in HEURES]
    lat = LATS[IY]; lon = .25 * np.arange(1440)
    LA, LO = np.meshgrid(lat, lon, indexing='ij'); LOs = (LO + 180) % 360 - 180
    from global_land_mask import globe
    terre = globe.is_land(LA, LOs)
    G = {k: [] for k in CLES}
    for k, t in enumerate(T):
        c_la, c_lo = 55 - .04 * k, -35 + .55 * k   # une dépression qui file vers l'est
        tempete = 10.5 * np.exp(-(((LA - c_la) / 6) ** 2 + ((LOs - c_lo) / 11) ** 2))
        sud = 7.5 * np.exp(-(((LA + 30) / 4) ** 2 + ((LOs - 50 - .3 * k) / 9) ** 2))   # creux au sud de Madagascar
        med = 2.8 * np.exp(-(((LA - 42) / 2) ** 2 + ((LOs - 5) / 4) ** 2)) * (k > 20)
        h = 1.2 + .6 * np.sin(LA / 7) + tempete + sud + med + .25 * np.sin(LOs / 5 + k / 4)
        h = np.where(terre, np.nan, h); dd = (np.degrees(np.arctan2(LOs - c_lo, LA - c_la)) + 180 + 270) % 360
        G['h'].append(h); G['p'].append(np.where(terre, np.nan, 7 + .9 * tempete + 2 * (LOs < -5)))
        G['d'].append(np.where(terre, np.nan, dd)); G['v'].append(np.where(terre, np.nan, 15 + 6 * tempete)); G['vd'].append(np.where(terre, np.nan, 250 + 0 * LA))
        G['sh'].append(h * .8); G['sp'].append(np.where(terre, np.nan, 11 + .5 * tempete)); G['sd'].append(np.where(terre, np.nan, (dd + 10) % 360)); G['wh'].append(h * .45)
    return run, T, lat, lon, {k: np.stack(v).astype('f4') for k, v in G.items()}

RUN = TT = LAT = LON = G = None
try:
    RUN, TT, LAT, LON, G = synth_wave() if SYNTH else gfs_wave()
    if SYNTH: NOW = dt.datetime(2026, 12, 12, 7, 30, tzinfo=UTC)
except Exception as e: log('GFS-Wave :', e); traceback.print_exc()
if G is None:
    log('pas de données GFS-Wave : on garde la publication précédente (la page dira « mise à jour en retard » au bout de 12 h)'); sys.exit(1)
K0 = int(np.argmin([abs((t - NOW).total_seconds()) for t in TT]))   # échéance la plus proche de maintenant
log(f'maintenant ≈ échéance {K0} ({TT[K0]:%d/%m %HZ})')
NY, NX = len(LAT), len(LON)

def echant(ch, la, lo, ordre=1):
    """valeur interpolée aux points (la, lo) ; les longitudes font le tour de la Terre"""
    la = np.asarray(la, float); lo = np.asarray(lo, float); sh = la.shape
    yi = np.clip((LAT[0] - la.ravel()) / .25, 0, NY - 1); xi = (lo.ravel() % 360) / .25
    chp = np.concatenate([ch, ch[:, :2]], axis=1)
    return ndimage.map_coordinates(chp, [yi, xi], order=ordre, mode='nearest').reshape(sh)
def comble(ch):
    """remplit la terre par la valeur de mer la plus proche (pour l'interpolation près des côtes)"""
    nan = ~np.isfinite(ch)
    if not nan.any(): return ch
    idx = ndimage.distance_transform_edt(nan, return_distances=False, return_indices=True)
    return ch[tuple(idx)]
def case_mer(la, lo, rmax=6):
    """case de mer la plus proche du point (la, lo) : (iy, ix, distance en km), ou None"""
    iy = int(round((LAT[0] - la) / .25)); ix = int(round((lo % 360) / .25)) % NX; ok = np.isfinite(G['h'][K0])
    best = None
    for dy in range(-rmax, rmax + 1):
        for dx in range(-rmax, rmax + 1):
            y, x = iy + dy, (ix + dx) % NX
            if 0 <= y < NY and ok[y, x]:
                d = dist_km(la, lo, LAT[y], LON[x])
                if best is None or d < best[2]: best = (y, x, d)
    return best

# ====================================================================== 2. « d'habitude » : ERA5 1991-2020 (maximum quotidien), déjà dans le cache
CLIM = lit_json('normales.json', {'ans': {}, 'v': 1})   # ans[str(année)][région] = 365 valeurs (max quotidien de la hauteur des vagues)
def j365(d):
    k = d.timetuple().tm_yday - 1
    if d.month > 2 and d.year % 4 == 0 and (d.year % 100 or d.year % 400 == 0): k -= 1
    return min(k, 364)
def normale(reg, d):
    """médiane et 90ᵉ centile du maximum quotidien, ±15 jours autour de la date, sur les années disponibles"""
    v = []
    for y, R in CLIM['ans'].items():
        a = R.get(reg)
        if not a: continue
        k = j365(d)
        v += [a[(k + i) % 365] for i in range(-15, 16) if a[(k + i) % 365] is not None]
    if len(v) < 120: return None, None, 0
    return float(np.median(v)), float(np.percentile(v, 90)), len({y for y, R in CLIM['ans'].items() if R.get(reg)})
if SYNTH and not CLIM['ans']:
    rng = np.random.default_rng(3)
    for y in range(1991, 2021):
        CLIM['ans'][str(y)] = {r[0]: [round(float(max(.2, (2.6 if r[3][1] < 0 else 1.1) * (1 + .4 * math.cos(2 * math.pi * k / 365)) * rng.lognormal(0, .35))), 2) for k in range(365)] for r in REGIONS if r[3]}

# ====================================================================== 3. analyses
HIST = lit_json('historique.json', {})    # date -> résumé du jour (régions, tempêtes, spots)
TITRES = lit_json('titres.json', [])
AUJ = NOW.astimezone(PARIS).date()
HIER = HIST.get((AUJ - dt.timedelta(days=1)).isoformat())
LA2, LO2 = np.meshgrid(LAT, LON, indexing='ij'); LO2s = (LO2 + 180) % 360 - 180
H = G['h']
FUT = [k for k, t in enumerate(TT) if t >= TT[K0]]
from global_land_mask import globe
TERRE = globe.is_land(LA2, LO2s) | ~np.isfinite(H[K0])
PRES = ndimage.binary_dilation(TERRE, iterations=3) & ~TERRE
def dans_boite(a0, a1, b0, b1):
    b0, b1 = b0 % 360, b1 % 360
    lo = (LA2 >= a0) & (LA2 <= a1)
    return lo & ((LO2 >= b0) & (LO2 <= b1) if b0 <= b1 else (LO2 >= b0) | (LO2 <= b1))

# côtes suivies : max de la hauteur sur les cases de mer proches de la côte, toutes les 3 h
REG = {}
try:
    for rid, nom, (a0, a1, b0, b1), ref, grp, tzn in REGIONS:
        tz = ZoneInfo(tzn); boite = dans_boite(a0, a1, b0, b1)
        msk = PRES & boite
        if msk.sum() < 3: msk = ~TERRE & boite
        if not msk.any(): log(f'  côte {rid} : aucune case de mer'); continue
        sub = H[:, msk]
        s = np.array([np.nanmax(x) if np.isfinite(x).any() else np.nan for x in sub])
        if not np.isfinite(s).any(): continue
        fut = [k for k in FUT if np.isfinite(s[k])]
        k5 = max(fut, key=lambda k: s[k]); k24 = max([k for k in fut if TT[k] <= TT[K0] + dt.timedelta(hours=24)] or [K0], key=lambda k: s[k])
        hm = np.where(msk, np.nan_to_num(H[k5], nan=-1), -1); iy, ix = np.unravel_index(np.argmax(hm), hm.shape)
        med, p90, n = normale(rid, AUJ) if ref else (None, None, 0)
        lo_ = float(LON[ix]); lo_ = lo_ - 360 if lo_ > 180 else lo_
        REG[rid] = {'id': rid, 'nom': nom, 'groupe': grp, 'tz': tzn, 'zone': zone_de(float(LAT[iy]), lo_),
                    'maintenant': r2(s[K0], 1), 'max24': r2(s[k24], 1), 't_max24': iso(TT[k24]), 'max5j': r2(s[k5], 1), 't_max': iso(TT[k5]), 'quand': moment(TT[k5], tz),
                    'quand24': moment(TT[k24], tz) if k24 != K0 else 'en ce moment',
                    'la': r2(LAT[iy], 2), 'lo': r2(lo_, 2), 'serie': [r2(x, 1) for x in s[K0:]],
                    'habitude': r2(med, 1), 'p90': r2(p90, 1), 'n_ans': n, 'rapport': r2(s[k24] / med, 2) if med else None}
    log('côtes :', ', '.join(f"{r['id']} {r['maintenant']}→{r['max5j']} m" for r in REG.values()))
except Exception as e: log('côtes :', e); traceback.print_exc(); ERR.append('cotes')

# tempêtes en mer : creux de Hs ≥ 7 m sur 5 jours dans les zones des cartes, séparés de ≥ 1200 km ou ≥ 36 h
TEMP = []
try:
    ZM = np.zeros_like(TERRE)
    for Z in ZONES.values(): b = Z['bbox']; ZM |= dans_boite(b[1], b[3], b[0], b[2])
    cand = []
    for k in FUT:
        h = np.where(ZM, np.nan_to_num(H[k]), 0); lab, n = ndimage.label(h >= 7)
        for i in range(1, n + 1):
            z = lab == i
            if z.sum() < 6: continue
            hz = np.where(z, h, 0); iy, ix = np.unravel_index(np.argmax(hz), hz.shape)
            cand.append((float(h[iy, ix]), k, float(LAT[iy]), float(LON[ix]), iy, ix))
    cand.sort(reverse=True)
    for hmax, k, la, lo, iy, ix in cand:
        lo = lo - 360 if lo > 180 else lo
        if any(dist_km(la, lo, t['la'], t['lo']) < 1200 and abs((TT[k] - dt.datetime.fromisoformat(t['t'].replace('Z', '+00:00'))).total_seconds()) < 36 * 3600 for t in TEMP): continue
        if any(t['ou'] == lieu(la, lo) for t in TEMP): continue
        TEMP.append({'ou': lieu(la, lo), 'hs': r2(hmax, 1), 'p': ent(G['p'][k][iy, ix]), 'dir': ent(G['d'][k][iy, ix]), 't': iso(TT[k]), 'quand': moment(TT[k]),
                     'la': r2(la, 2), 'lo': r2(lo, 2), 'zone': zone_de(la, lo), 'deja': k == K0})
        if len(TEMP) >= 6: break
except Exception as e: log('tempêtes :', e); traceback.print_exc(); ERR.append('tempetes'); TEMP = []
log('tempêtes :', '; '.join(f"{t['hs']} m {t['ou']} ({t['quand']})" for t in TEMP) or 'aucune')

# plus forte vague prévue près des côtes suivies
COTE = None
if REG:
    r = max(REG.values(), key=lambda r: r['max5j'] or 0)
    COTE = {'hs': r['max5j'], 'region': r['id'], 'nom': r['nom'], 't': r['t_max'], 'quand': r['quand'], 'la': r['la'], 'lo': r['lo'],
            'habitude': r['habitude'], 'rapport': r2(r['max5j'] / r['habitude'], 2) if r['habitude'] else None}

# ---------------------------------------------------------------------- spots : maintenant, note, meilleur moment, 5 jours
def note(h, v, p=None):
    if h is None or not np.isfinite(h): return None, None
    if h >= 4.5 or (v is not None and np.isfinite(v) and v >= 60): return 'dangereux', 3
    if h >= 2.5: return 'grosse mer', 2
    if h >= .6: return ('belle houle', 1) if p is None or not np.isfinite(p) or p >= 7 else ('mer agitée', 1)
    return 'calme', 0
def ecart_angle(a, b): return abs(((a - b) + 180) % 360 - 180)
def score_surf(h, p, v, vd, cote):
    if not all(np.isfinite(x) for x in (h, p)): return -1
    sh = math.exp(-((h - 1.6) / .9) ** 2) if h < 1.6 else math.exp(-((h - 1.6) / 1.4) ** 2)
    sp = min(1, max(0, (p - 6) / 7))
    if not np.isfinite(v): sv = .6
    elif v <= 8: sv = 1
    else:
        off = (cote + 180) % 360   # vent qui souffle de la terre vers la mer
        sv = max(0, 1 - v / 40) * (.55 + .45 * math.cos(math.radians(ecart_angle(vd, off)))) if np.isfinite(vd) else max(0, 1 - v / 40)
    return sh * (.35 + .65 * sp) * sv
SPOTS_J, SPOTS_P = [], {}
try:
    TF = [TT[k] for k in FUT]
    for sid, nom, ou, typ, la, lo, cote, grp, tzn in SPOTS:
        c = case_mer(la, lo)
        if not c or c[2] > 45: log(f'  spot {sid} : pas de case de mer à moins de 45 km'); continue
        iy, ix, dkm = c; tz = ZoneInfo(tzn)
        o = {k: G[k][FUT, iy, ix].astype(float) for k in CLES}
        g = lambda k, i, n=1: r2(o[k][i], n) if np.isfinite(o[k][i]) else None
        mn = {'t': iso(TF[0]), 'h': g('h', 0), 'p': g('p', 0, 0), 'dir': g('d', 0, 0), 'dir_txt': dir_txt(o['d'][0]),
              'houle_h': g('sh', 0), 'houle_p': g('sp', 0, 0), 'houle_dir': g('sd', 0, 0), 'houle_dir_txt': dir_txt(o['sd'][0]),
              'mer_vent_h': g('wh', 0), 'vent': g('v', 0, 0), 'vent_dir': g('vd', 0, 0), 'vent_dir_txt': dir_txt(o['vd'][0])}
        nt, nn = note(mn['h'], mn['vent'], mn['p'])
        # meilleur moment de jour (8 h - 18 h, heure du lieu), 3 jours
        jour = [i for i, t in enumerate(TF) if t <= NOW + dt.timedelta(hours=72) and 8 <= t.astimezone(tz).hour <= 18]
        best = None
        if jour:
            if typ == 'surf':
                sc = [score_surf(o['h'][i], o['p'][i], o['v'][i], o['vd'][i], cote) for i in jour]; bi = jour[int(np.argmax(sc))]
                if max(sc) > .15:
                    pq = 'vagues bien rangées' if o['p'][bi] >= 10 else 'houle courte'
                    pv = 'peu de vent' if np.isfinite(o['v'][bi]) and o['v'][bi] <= 12 else 'vent de terre' if np.isfinite(o['vd'][bi]) and ecart_angle(o['vd'][bi], (cote + 180) % 360) < 60 else 'un peu de vent'
                    best = {'t': iso(TF[bi]), 'txt': moment(TF[bi], tz), 'h': g('h', bi), 'p': g('p', bi, 0), 'pourquoi': f'{m(o["h"][bi])}, {pq}, {pv}', 'genre': 'surf'}
                else: best = {'t': None, 'txt': None, 'h': None, 'p': None, 'pourquoi': 'pas de bon créneau pour surfer', 'genre': 'surf'}
            else:
                sc = [o['h'][i] + (o['v'][i] / 40 if np.isfinite(o['v'][i]) else 0) if np.isfinite(o['h'][i]) else 99 for i in jour]; bi = jour[int(np.argmin(sc))]
                best = {'t': iso(TF[bi]), 'txt': moment(TF[bi], tz), 'h': g('h', bi), 'p': g('p', bi, 0), 'pourquoi': f'mer la plus calme : {m(o["h"][bi])}', 'genre': 'calme'}
        i24 = [i for i, t in enumerate(TF) if t <= TF[0] + dt.timedelta(hours=24)]
        f5 = np.where(np.isfinite(o['h']), o['h'], -1); i5 = int(np.argmax(f5))
        hmax24 = np.nanmax(o['h'][i24]) if np.isfinite(o['h'][i24]).any() else np.nan
        rid = min(REG.values(), key=lambda r: dist_km(la, lo, r['la'], r['lo']))['id'] if REG else None
        med = REG.get(rid, {}).get('habitude') if rid and dist_km(la, lo, REG[rid]['la'], REG[rid]['lo']) < 250 else None
        SPOTS_J.append({'id': sid, 'nom': nom, 'ou': ou, 'type': typ, 'groupe': grp, 'tz': tzn, 'zone': zone_de(la, lo), 'la': la, 'lo': lo, 'region': rid,
                        'case_km': int(dkm), 'maintenant': mn, 'note': nt, 'note_niv': nn, 'meilleur': best,
                        'max24': r2(hmax24, 1), 'max5j': r2(f5[i5], 1) if f5[i5] >= 0 else None, 't_max': iso(TF[i5]), 'quand_max': moment(TF[i5], tz),
                        'habitude': med, 'rapport': r2(hmax24 / med, 2) if med and np.isfinite(hmax24) else None})
        SPOTS_P[sid] = {'h': [r2(x, 1) for x in o['h']], 'p': [ent(x) for x in o['p']], 'd': [ent(x) for x in o['d']],
                        'sh': [r2(x, 1) for x in o['sh']], 'sp': [ent(x) for x in o['sp']], 'sd': [ent(x) for x in o['sd']],
                        'v': [ent(x) for x in o['v']], 'vd': [ent(x) for x in o['vd']]}
    log(f'spots : {len(SPOTS_J)} sur {len(SPOTS)}')
    if len(SPOTS_J) < len(SPOTS) // 2: ERR.append('spots')
except Exception as e: log('spots :', e); traceback.print_exc(); ERR.append('spots'); SPOTS_J, SPOTS_P = [], {}

# ====================================================================== 4. cartes (sans flèches : la page dessine le sens de la houle, net à tous les zooms)
PAL = [(0, '#EAF4F7'), (.5, '#C4E4EE'), (1, '#8DCDE0'), (1.5, '#55B2D3'), (2, '#3194C6'), (3, '#2F6EB4'), (4, '#F2C14E'), (5, '#F08A3C'),
       (6, '#E0533A'), (8, '#B3172F'), (10, '#7A0E3A'), (14, '#3D0626')]
def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
TERRE_C, COTE_C = hexrgb('#1E2A44'), hexrgb('#8A97AE')
def colorise(v):
    xs = [p[0] for p in PAL]; cs = np.array([hexrgb(p[1]) for p in PAL])
    v = np.clip(np.nan_to_num(v), xs[0], xs[-1]); return np.stack([np.interp(v, xs, cs[:, i]) for i in range(3)], -1)
_MASQUES = {}
def grille_carte(z, W):
    lo0, la0, lo1, la1 = ZONES[z]['bbox']; k = math.cos(math.radians((la0 + la1) / 2))
    Hh = int(round(W * (la1 - la0) / ((lo1 - lo0) * k)))
    LO = lo0 + (np.arange(W) + .5) / W * (lo1 - lo0); LA = la1 - (np.arange(Hh) + .5) / Hh * (la1 - la0)
    LA, LO = np.meshgrid(LA, LO, indexing='ij')
    if (z, W) not in _MASQUES:
        terre = globe.is_land(LA, (LO + 180) % 360 - 180); _MASQUES[z, W] = (terre, terre & ndimage.binary_dilation(~terre), ndimage.gaussian_filter(terre.astype(float), 2.5))
    return LA, LO, _MASQUES[z, W]
_COMBLE = {}
def hc(k):
    if k not in _COMBLE: _COMBLE.clear(); _COMBLE[k] = comble(H[k])
    return _COMBLE[k]
def carte(z, k, W, fichier, q=80):
    LA, LO, (terre, cote, flou) = grille_carte(z, W)
    rgb = colorise(echant(hc(k), LA, LO))
    land = TERRE_C[None, None] * (1 + .22 * (1 - flou[..., None]))
    rgb = np.where(terre[..., None], land, rgb); rgb[cote] = COTE_C
    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))
    img.save(os.path.join(SORTIE, fichier), 'WEBP', quality=q, method=5)
    return img.size
# sens de la houle : une grille de 1,5° par zone ; par image, une chaîne « d » (direction d'où vient la houle principale, par 10°, 0-9a-z ;
# « . » = terre ou vagues de moins de 30 cm) et une chaîne « p » (période en secondes, A = 0 s … Z = 25 s), ligne par ligne du nord au sud
PAS_F = 1.5; B36 = '0123456789abcdefghijklmnopqrstuvwxyz'
def fleches(z, ks):
    lo0, la0, lo1, la1 = ZONES[z]['bbox']; nx = int((lo1 - lo0) / PAS_F) + 1; ny = int((la1 - la0) / PAS_F) + 1
    la = la1 - PAS_F * np.arange(ny); lo = lo0 + PAS_F * np.arange(nx); LA, LO = np.meshgrid(la, lo, indexing='ij')
    terre = globe.is_land(LA, (LO + 180) % 360 - 180); D, Pp = [], []
    for k in ks:
        h = echant(np.nan_to_num(H[k], nan=0), LA, LO); d = echant(np.nan_to_num(G['d'][k], nan=-1), LA, LO, 0); p = echant(comble(G['p'][k]), LA, LO)
        ok = ~terre & (h >= .3) & (d >= 0)
        D.append(''.join(B36[int(round(x / 10)) % 36] if o else '.' for x, o in zip(d.ravel(), ok.ravel())))
        Pp.append(''.join(chr(65 + int(min(25, max(0, round(x))))) if np.isfinite(x) else 'A' for x in p.ravel()))
    return {'pas': PAS_F, 'lon0': lo0, 'lat0': la1, 'nx': nx, 'ny': ny, 't': [iso(TT[k]) for k in ks], 'd': D, 'p': Pp}
# valeurs au survol de la carte : une petite image sans perte par échéance (grille de 0,5° sur la zone, ligne par ligne du nord au sud) :
# rouge = hauteur des vagues (0-250 → 0 à 12,5 m, pas de 5 cm), vert = période principale (0-250 → 0 à 25 s), bleu = direction d'où vient la houle / 2 (0-179 → 0 à 358°) ;
# 255 = terre ou pas de donnée. La page ne charge que l'image de l'heure affichée, au premier survol (v_<zone>_<échéance>.webp, ≈ 20 à 40 Ko).
PAS_V = .5
def valeurs(z, k, fichier):
    lo0, la0, lo1, la1 = ZONES[z]['bbox']; nx = int(round((lo1 - lo0) / PAS_V)) + 1; ny = int(round((la1 - la0) / PAS_V)) + 1
    LA, LO = np.meshgrid(la1 - PAS_V * np.arange(ny), lo0 + PAS_V * np.arange(nx), indexing='ij')
    if (z, 'v') not in _MASQUES: _MASQUES[z, 'v'] = globe.is_land(LA, (LO + 180) % 360 - 180)
    terre = _MASQUES[z, 'v']
    h = echant(hc(k), LA, LO); p = echant(comble(G['p'][k]), LA, LO); d = echant(np.nan_to_num(G['d'][k], nan=-1), LA, LO, 0)
    vide = terre | ~np.isfinite(h)
    R = np.where(vide, 255, np.clip(np.round(np.nan_to_num(h) / .05), 0, 250)).astype(np.uint8)
    V = np.where(vide | ~np.isfinite(p), 255, np.clip(np.round(np.nan_to_num(p) * 10), 0, 250)).astype(np.uint8)
    B = np.where(vide | (d < 0), 255, np.clip(np.round((d % 360) / 2), 0, 179)).astype(np.uint8)
    Image.fromarray(np.dstack([R, V, B]), 'RGB').save(os.path.join(SORTIE, fichier), 'WEBP', lossless=True, quality=100, method=6)
    return {'f': fichier, 'pas': PAS_V, 'lon0': lo0, 'lat0': la1, 'nx': nx, 'ny': ny}
# champ des hauteurs pour la carte graphique de la page (carte nette à tous les zooms) : grille native de 0,25° sur la zone (nœuds du modèle, ligne par ligne
# du nord au sud ; terres comblées par la mer la plus proche, la page peint les terres vectorielles par-dessus) ; code 0-250 → 0 à 12,5 m (pas de 5 cm), sans perte.
# h_<zone>.webp : maintenant (rouge) ; hs_<zone>.webp : toutes les images de l'animation, 3 par case (rouge, vert, bleu), cases rangées en cols × rows.
PAS_C = .25
def champ_codes(z, k):
    lo0, la0, lo1, la1 = ZONES[z]['bbox']; nx = int(round((lo1 - lo0) / PAS_C)) + 1; ny = int(round((la1 - la0) / PAS_C)) + 1
    LA, LO = np.meshgrid(la1 - PAS_C * np.arange(ny), lo0 + PAS_C * np.arange(nx), indexing='ij')
    h = echant(hc(k), LA, LO)
    return np.where(np.isfinite(h), np.clip(np.round(np.nan_to_num(h) / .05), 0, 250), 255).astype(np.uint8)
def champ(z, cs):
    ny, nx = cs[0].shape; n = len(cs); nt = (n + 2) // 3; cols = int(math.ceil(math.sqrt(nt * ny / nx))); cols = max(1, min(nt, cols)); rows = (nt + cols - 1) // cols
    A = np.zeros((rows * ny, cols * nx, 3), np.uint8)
    for i, c in enumerate(cs): t = i // 3; A[(t // cols) * ny:(t // cols + 1) * ny, (t % cols) * nx:(t % cols + 1) * nx, i % 3] = c
    Image.fromarray(A, 'RGB').save(os.path.join(SORTIE, f'hs_{z}.webp'), 'WEBP', lossless=True, quality=100, method=6)
    Image.fromarray(np.dstack([cs[0]] * 3), 'RGB').save(os.path.join(SORTIE, f'h_{z}.webp'), 'WEBP', lossless=True, quality=100, method=6)
    lo0, la0, lo1, la1 = ZONES[z]['bbox']
    return {'pas': PAS_C, 'lon0': lo0, 'lat0': la1, 'nx': nx, 'ny': ny, 'min': 0, 'max': 12.5, 'f0': f'h_{z}.webp', 'atlas': f'hs_{z}.webp', 'cols': cols, 'rows': rows, 'n': n}
CARTES = {}
try:
    for f in glob.glob(os.path.join(SORTIE, '*.webp')) + glob.glob(os.path.join(SORTIE, 'fleches_*.json')): os.remove(f)   # la branche ne garde que le run du jour
    for z, Z in ZONES.items():
        W = Z['larg']; taille = carte(z, K0, W, f'{z}.webp'); carte(z, K0, W * 2, f'{z}_hd.webp', q=72)
        ks = FUT[::Z['pas_anim']]; anim = []; cs = []
        for k in ks:
            try: cs.append(champ_codes(z, k))
            except Exception as e: log('champ', z, k, ':', e)
            f = f'{z}_{(TT[k] - RUN).total_seconds() / 3600:03.0f}.webp'; carte(z, k, Z['larg_anim'], f, q=62); a_ = {'f': f, 't': iso(TT[k])}
            try: a_['v'] = valeurs(z, k, 'v_' + f)['f']
            except Exception as e: log('valeurs', z, f, ':', e)
            anim.append(a_)
        json.dump(fleches(z, ks), open(os.path.join(SORTIE, f'fleches_{z}.json'), 'w'), separators=(',', ':'))
        CARTES[z] = {'nom': Z['nom'], 'img': f'{z}.webp', 'hd': f'{z}_hd.webp', 'bbox': Z['bbox'], 'taille': list(taille), 'taille_hd': [taille[0] * 2, taille[1] * 2],
                     'anim': anim, 'fleches': f'fleches_{z}.json'}
        try:
            if cs and len(cs) == len(anim): CARTES[z]['champ'] = champ(z, cs)
        except Exception as e: log('champ', z, ':', e)
        try: CARTES[z]['val'] = valeurs(z, K0, f'v_{z}.webp'); CARTES[z]['val'].pop('f', None); CARTES[z]['val']['f0'] = f'v_{z}.webp'   # grille (pas, origine, taille) + l'image de « maintenant »
        except Exception as e: log('valeurs', z, ':', e)
        log(f'carte {z} {taille[0]}×{taille[1]}, animation {len(anim)} images')
    tot = sum(os.path.getsize(f) for f in glob.glob(os.path.join(SORTIE, '*.webp')))
    log(f'cartes : {tot // 1024} Ko au total')
except Exception as e: log('cartes :', e); traceback.print_exc(); ERR.append('cartes')

# ====================================================================== 5. textes (francophonie : jamais « nos côtes »)
def sur(rid):
    return {'manche': 'en Manche', 'bretagne': 'en Bretagne', 'gascogne': 'de la Vendée à la Gironde', 'basque': 'sur les Landes et le Pays basque',
            'lion': 'dans le golfe du Lion', 'azur': 'sur la Côte d’Azur', 'corse': 'autour de la Corse', 'belgique': 'sur la côte belge et la Côte d’Opale',
            'maghreb': 'sur les côtes d’Algérie et de Tunisie', 'maroc': 'sur la côte atlantique du Maroc', 'senegal': 'au Sénégal', 'guinee': 'dans le golfe de Guinée',
            'gabon': 'du Cameroun au Congo', 'quebec': 'dans le golfe du Saint-Laurent', 'guadeloupe': 'en Guadeloupe', 'martinique': 'en Martinique', 'haiti': 'en Haïti',
            'guyane': 'en Guyane', 'reunion': 'à La Réunion', 'maurice': 'à Maurice', 'mayotte': 'à Mayotte et aux Comores', 'caledonie': 'en Nouvelle-Calédonie',
            'tahiti': 'à Tahiti et Moorea'}.get(rid, rid)
cands = []   # (poids, clé, titre, texte, zone, la, lo, note)
for r in REG.values():   # a. mer forte près d'une côte d'ici demain
    if (r['max24'] or 0) >= 2.5:
        hab = f' C’est {fr(r["rapport"], 1)} fois plus que d’habitude à cette saison.' if r['rapport'] and r['rapport'] >= 1.5 else ''
        cands.append((72 + 10 * r['max24'] + (15 if r['rapport'] and r['rapport'] >= 1.8 else 0), f'fort-{r["id"]}-{AUJ}', f'Mer forte {sur(r["id"])} : jusqu’à {m(r["max24"])} {r["quand24"]}',
                      f'Les vagues les plus hautes des côtes suivies d’ici demain sont {sur(r["id"])}.{hab}', r['zone'], r['la'], r['lo'], f'{m(r["max24"])} {r["quand24"]}'))
if COTE and COTE['hs'] and COTE['hs'] >= 3:   # b. plus forte vague prévue près des côtes sur 5 jours
    rap = COTE['rapport']; jours_ = max(0, (dt.datetime.fromisoformat(COTE['t'].replace('Z', '+00:00')) - NOW).total_seconds() / 86400)
    hab = f' C’est {fr(rap, 1)} fois plus que d’habitude à cette saison.' if rap and rap >= 1.5 else ''
    cands.append((55 + 8 * COTE['hs'] - 3 * jours_ + (25 if rap and rap >= 1.8 else 0), f'cote-{COTE["region"]}-{round(COTE["hs"])}', f'Grosse mer {sur(COTE["region"])} : jusqu’à {m(COTE["hs"])} {COTE["quand"]}',
                  f'Les vagues les plus hautes des côtes suivies sont attendues {sur(COTE["region"])}, {COTE["quand"]}.{hab}', REG[COTE['region']]['zone'], COTE['la'], COTE['lo'], f'Jusqu’à {m(COTE["hs"])} {COTE["quand"]}'))
if TEMP:   # c. tempête au large
    T1 = TEMP[0]
    cands.append((40 + 3 * T1['hs'], f'tempete-{T1["ou"]}-{T1["t"][:10]}', f'Tempête {T1["ou"]} : des vagues de {m(T1["hs"])} {T1["quand"]}',
                  f'Le creux le plus fort de la semaine se forme {T1["ou"]}, {T1["quand"]} (heure de Paris).', T1['zone'], T1['la'], T1['lo'], f'{m(T1["hs"])} {T1["quand"]}'))
surf = [s for s in SPOTS_J if s['type'] == 'surf' and s['meilleur'] and s['meilleur']['t']]
if surf:   # d. belle houle pour surfer
    S1 = max(surf, key=lambda s: score_surf(s['meilleur']['h'] or 0, s['meilleur']['p'] or 0, 5, 0, 0))
    if S1['meilleur']['h'] and 1 <= S1['meilleur']['h'] <= 3 and (S1['meilleur']['p'] or 0) >= 10:
        cands.append((50, f'surf-{S1["id"]}-{S1["meilleur"]["t"][:10]}', f'Belle houle pour surfer à {S1["nom"]} {S1["meilleur"]["txt"]}',
                      f'{S1["meilleur"]["pourquoi"][:1].upper()}{S1["meilleur"]["pourquoi"][1:]}. Le meilleur créneau des trois prochains jours parmi les spots suivis.', S1['zone'], S1['la'], S1['lo'], f'{S1["nom"]} : {S1["meilleur"]["txt"]}'))
if REG and max((r['max24'] or 0) for r in REG.values()) < 1.2:   # e. calme plat
    cands.append((40, f'calme-{AUJ}', 'Mer calme sur toutes les côtes suivies', 'Moins d’un mètre de vagues partout d’ici demain.', 'atlmed', 46.5, -3, None))
if not cands and REG:
    r = max(REG.values(), key=lambda r: r['max5j'] or 0)
    cands.append((30, f'max-{r["id"]}', f'Les plus belles vagues {sur(r["id"])} {r["quand"]}', f'Jusqu’à {m(r["max5j"])} attendus {sur(r["id"])}.', r['zone'], r['la'], r['lo'], f'{m(r["max5j"])} {r["quand"]}'))
recents = {t['cle'] for t in [t for t in TITRES if t.get('date') != AUJ.isoformat()][-3:]}   # les titres des jours précédents (pas celui du run précédent du même jour)
cands = [(p - (35 if c in recents else 0), c, *rest) for p, c, *rest in cands]
cands.sort(key=lambda c: -c[0])
UNE = None
if cands:
    p, cle, titre, texte, zk, la, lo, nt = cands[0]
    UNE = {'titre': titre, 'texte': texte, 'carte': zk, 'la': r2(la, 2), 'lo': r2(lo, 2), 'note': nt or 'Le fait du jour', 'cle': cle}

def phrase():
    if not REG: return None
    r = max(REG.values(), key=lambda r: r['max24'] or 0); calmes = sum(1 for x in REG.values() if (x['max24'] or 0) < 1)
    return f'D’ici demain : jusqu’à {m(r["max24"])} {sur(r["id"])}, la côte la plus agitée ; mer calme (moins d’un mètre) sur {calmes} côte{"s" if calmes > 1 else ""} sur {len(REG)}.'

NEUF = []   # quoi de neuf depuis hier
try:
    if HIER:
        for r in REG.values():
            h = HIER.get('regions', {}).get(r['id'])
            if not h or r['max5j'] is None or h.get('max5j') is None: continue
            dlt = r['max5j'] - h['max5j']
            if dlt >= 1: NEUF.append((dlt, {'t': f'{r["nom"]} : la houle grossit', 'x': f'Jusqu’à {m(r["max5j"])} attendus {r["quand"]}, contre {m(h["max5j"])} annoncés hier', 'c': '#E0533A'}))
            elif dlt <= -1: NEUF.append((-dlt, {'t': f'{r["nom"]} : la mer se calme', 'x': f'Pas plus de {m(r["max5j"])} sur cinq jours, contre {m(h["max5j"])} annoncés hier', 'c': '#3194C6'}))
        ou_hier = {t['ou'] for t in HIER.get('tempetes', [])}
        for t in TEMP[:2]:
            if t['ou'] not in ou_hier: NEUF.append((t['hs'] / 3, {'t': f'Nouvelle tempête {t["ou"]}', 'x': f'Des vagues de {m(t["hs"])} {t["quand"]}', 'c': '#B3172F'}))
    if not NEUF and TEMP: NEUF.append((1, {'t': f'Tempête {TEMP[0]["ou"]}', 'x': f'Des vagues de {m(TEMP[0]["hs"])} {TEMP[0]["quand"]}', 'c': '#B3172F'}))
    NEUF = [n for _, n in sorted(NEUF, key=lambda x: -x[0])][:3]
except Exception as e: log('quoi de neuf :', e); traceback.print_exc(); NEUF = []

# ====================================================================== 6. fichiers publiés
une = {k: v for k, v in UNE.items() if k != 'cle'} if UNE else None
JOUR = {'version': 2, 'date': AUJ.isoformat(), 'jour': f'{JOURS[AUJ.weekday()]} {AUJ.day if AUJ.day > 1 else "1er"} {MOIS[AUJ.month - 1]} {AUJ.year}',
        'maj': NOW.strftime('%Y-%m-%dT%H:%MZ') if not SYNTH else dt.datetime.now(UTC).strftime('%Y-%m-%dT%H:%MZ'),
        'run': RUN.strftime('%Y-%m-%dT%HZ'), 'maintenant': iso(TT[K0]), 'erreurs': ERR,
        'une': une, 'phrase': phrase(), 'neuf': NEUF, 'zones': CARTES, 'groupes': [list(g) for g in GROUPES],
        'legende': {'unite': 'm', 'titre': 'Hauteur des vagues', 'palette': [[v, c] for v, c in PAL], 'fleches': 'Les flèches montrent vers où va la houle ; plus elles sont longues, plus elle est longue (période).'},
        'cote_max': COTE, 'tempetes': TEMP, 'regions': list(REG.values()), 'spots': SPOTS_J, 'spots_fichier': 'spots.json' if SPOTS_P else None, 'source_spots': 'gfs-wave',
        'sources': 'Cartes, côtes, spots et tempêtes : NOAA GFS-Wave (modèle WAVEWATCH III, grille mondiale 0,25°, prévisions toutes les 3 h sur 5 jours ; '
                   'données du gouvernement des États-Unis, domaine public). Les spots sont lus dans la case de mer la plus proche (environ 25 km) : '
                   'les baies abritées et les lagons ne sont pas représentés. « D’habitude » (France métropolitaine) : réanalyse ERA5 de l’ECMWF / Copernicus '
                   '(maximum quotidien 1991-2020), contient des informations modifiées du Copernicus Climate Change Service. '
                   'Hauteur des vagues = hauteur significative (moyenne du tiers des plus hautes) : certaines vagues isolées peuvent être presque deux fois plus hautes.'}
json.dump(JOUR, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), allow_nan=False)
if SPOTS_P: json.dump({'t': [iso(t) for t in TT[K0:]], 's': SPOTS_P}, open(os.path.join(SORTIE, 'spots.json'), 'w', encoding='utf-8'), separators=(',', ':'), allow_nan=False)
log('jour.json :', os.path.getsize(os.path.join(SORTIE, 'jour.json')) // 1024, 'Ko', '· spots.json :', os.path.getsize(os.path.join(SORTIE, 'spots.json')) // 1024 if SPOTS_P else 0, 'Ko', '· erreurs :', ERR or 'aucune')
if UNE: log('une :', UNE['titre'])

# ====================================================================== 7. cache
try:
    HIST[AUJ.isoformat()] = {'regions': {r['id']: {'maintenant': r['maintenant'], 'max24': r['max24'], 'max5j': r['max5j']} for r in REG.values()},
                             'tempetes': [{'ou': t['ou'], 'hs': t['hs'], 't': t['t']} for t in TEMP], 'spots': {s['id']: s['max24'] for s in SPOTS_J}, 'run': JOUR['run']}
    garde = sorted(HIST)[-400:]; ecrit_json('historique.json', {k: HIST[k] for k in garde})
    TITRES = [t for t in TITRES if t.get('date') != AUJ.isoformat()]
    if UNE: TITRES.append({'date': AUJ.isoformat(), 'cle': UNE['cle'], 'titre': UNE['titre']})
    ecrit_json('titres.json', TITRES[-20:]); ecrit_json('normales.json', CLIM)
except Exception as e: log('cache :', e); traceback.print_exc()
log('fini')
