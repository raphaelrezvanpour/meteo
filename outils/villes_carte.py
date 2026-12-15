"""Villes repères des cartes animées, tirées de site/communes.json : plus on zoome, plus il y en a. Deux fichiers, lus seulement au zoom :
site/img/villes-carte-1.json (niveaux 0 à 2, ~1 000 villes) et site/img/villes-carte-2.json (niveaux 3 et 4).
Chaque ligne : [nom, insee, lat, lon, niveau] (le département est le début du code insee ; insee : ouvrir la commune au toucher).
Niveau = zoom à partir duquel la ville peut s'afficher (app.js, VCN) : 0 préfectures ; 1 ≥ 20 000 hab. ; 2 ≥ 10 000 ; 3 ≥ 5 000 ;
4 ≥ 3 000, ou bourg d'au moins 600 hab. qui est la plus grande commune à 8 km à la ronde (repères des campagnes et des montagnes).
Ordre : niveau, puis population décroissante (ordre de priorité des étiquettes). À relancer seulement si communes.json change."""
import json, math, os
ICI = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.join(ICI, '..', 'site')
PREF = {'01': 'Bourg-en-Bresse', '02': 'Laon', '03': 'Moulins', '04': 'Digne-les-Bains', '05': 'Gap', '06': 'Nice', '07': 'Privas', '08': 'Charleville-Mézières',
  '09': 'Foix', '10': 'Troyes', '11': 'Carcassonne', '12': 'Rodez', '13': 'Marseille', '14': 'Caen', '15': 'Aurillac', '16': 'Angoulême', '17': 'La Rochelle',
  '18': 'Bourges', '19': 'Tulle', '2A': 'Ajaccio', '2B': 'Bastia', '21': 'Dijon', '22': 'Saint-Brieuc', '23': 'Guéret', '24': 'Périgueux', '25': 'Besançon',
  '26': 'Valence', '27': 'Évreux', '28': 'Chartres', '29': 'Quimper', '30': 'Nîmes', '31': 'Toulouse', '32': 'Auch', '33': 'Bordeaux', '34': 'Montpellier',
  '35': 'Rennes', '36': 'Châteauroux', '37': 'Tours', '38': 'Grenoble', '39': 'Lons-le-Saunier', '40': 'Mont-de-Marsan', '41': 'Blois', '42': 'Saint-Étienne',
  '43': 'Le Puy-en-Velay', '44': 'Nantes', '45': 'Orléans', '46': 'Cahors', '47': 'Agen', '48': 'Mende', '49': 'Angers', '50': 'Saint-Lô', '51': 'Châlons-en-Champagne',
  '52': 'Chaumont', '53': 'Laval', '54': 'Nancy', '55': 'Bar-le-Duc', '56': 'Vannes', '57': 'Metz', '58': 'Nevers', '59': 'Lille', '60': 'Beauvais', '61': 'Alençon',
  '62': 'Arras', '63': 'Clermont-Ferrand', '64': 'Pau', '65': 'Tarbes', '66': 'Perpignan', '67': 'Strasbourg', '68': 'Colmar', '69': 'Lyon', '70': 'Vesoul',
  '71': 'Mâcon', '72': 'Le Mans', '73': 'Chambéry', '74': 'Annecy', '75': 'Paris', '76': 'Rouen', '77': 'Melun', '78': 'Versailles', '79': 'Niort', '80': 'Amiens',
  '81': 'Albi', '82': 'Montauban', '83': 'Toulon', '84': 'Avignon', '85': 'La Roche-sur-Yon', '86': 'Poitiers', '87': 'Limoges', '88': 'Épinal', '89': 'Auxerre',
  '90': 'Belfort', '91': 'Évry-Courcouronnes', '92': 'Nanterre', '93': 'Bobigny', '94': 'Créteil', '95': 'Cergy'}
C = json.load(open(os.path.join(SITE, 'communes.json'), encoding='utf-8'))
pref = {(c[2], c[0]) for c in C} & {(d, n) for d, n in PREF.items()}
manque = sorted(set(PREF.items()) - pref)
if manque: raise SystemExit('préfectures introuvables dans communes.json : ' + repr(manque))
# bourgs : la plus grande commune dans un rayon de 8 km (grille de cases de 0,1° pour aller vite)
km = lambda a, b: math.hypot((a[4] - b[4]) * 111.32 * math.cos(math.radians((a[3] + b[3]) / 2)), (a[3] - b[3]) * 110.57)
G = {}
for c in C: G.setdefault((int(c[3] * 10), int(c[4] * 10)), []).append(c)
def chef(c):
    i, j = int(c[3] * 10), int(c[4] * 10)
    return all(not (o[5] > c[5] and km(o, c) < 8) for di in (-1, 0, 1) for dj in (-2, -1, 0, 1, 2) for o in G.get((i + di, j + dj), ()))
def niveau(c):
    if (c[2], c[0]) in pref: return 0
    p = c[5]
    return 1 if p >= 2e4 else 2 if p >= 1e4 else 3 if p >= 5e3 else 4 if p >= 3e3 or (p >= 600 and chef(c)) else None
L = sorted(((n, c) for c in C if (n := niveau(c)) is not None), key=lambda x: (x[0], -x[1][5]))
for f, nv in (('villes-carte-1.json', (0, 1, 2)), ('villes-carte-2.json', (3, 4))):
    json.dump([[c[0], c[1], round(c[3], 3), round(c[4], 3), n] for n, c in L if n in nv], open(os.path.join(SITE, 'img', f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(L), 'villes :', {k: sum(1 for n, c in L if n == k) for k in range(5)})
