"""Stations de ski suivies en plus des 43 de stations3d.json (28/12, Raph) : toutes celles dont skiradar.fr donne l'altitude du bas et du haut des pistes.
Écrit stations_ski.json : [[identifiant skiradar, nom, latitude, longitude, bas, haut], …]. À relancer quand la liste de skiradar.fr change (nouvelle station,
altitude ajoutée) ; montagne.py calcule leurs prévisions, la page Montagne lit d/ski/<case>.json. Les 43 stations y sont aussi quand leur fiche skiradar porte un
autre identifiant ou une autre altitude (villages d'un même domaine).
Usage : python outils/stations_ski.py <skiradar.json> (racine du dépôt)"""
import json, sys
S = json.load(open(sys.argv[1], encoding='utf-8'))['s']
L = sorted([s['id'], s['n'], round(s['la'], 4), round(s['lo'], 4), int(s['ab']), int(s['as'])] for s in S
           if s.get('la') is not None and s.get('lo') is not None and s.get('ab') and s.get('as') and s['as'] - s['ab'] >= 30)
open('stations_ski.json', 'w', encoding='utf-8').write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in L) + '\n]\n')
print(len(L), 'stations sur', len(S))
