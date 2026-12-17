"""Ajoute les lieux de Belgique, de Suisse et du Luxembourg (sortie de outils/voisins.py) à la fin de site/communes.json et site/sommets.json.

  python outils/voisins_integrer.py                      # sortie/voisins/ -> site/ (vraies données, dans le workflow « Voisins »)
  python outils/voisins_integrer.py --source DOSSIER     # autre dossier de sortie de voisins.py
  python outils/voisins_integrer.py --echantillon /chemin/hors/du/depot/echantillon.json --site /tmp/copie/site
                                                         # ÉCHANTILLON DE TEST (gardé hors du dépôt, jamais committé),
                                                         # seulement dans une copie du site : site/ du dépôt refusé

Règles :
  - les lieux français ne bougent pas : mêmes lignes, même ordre (les rangs servent aux fichiers d/c/<dép>.webp, d/s/<dép>.webp et pluie1h) ;
  - les lieux étrangers déjà présents (« département » qui commence par une lettre : BE-…, CH-…, LU) sont remplacés en entier ;
  - contrôles : identifiants uniques, provinces et cantons connus d'app.js (DEPE), lieux dans la grille de prévision, échantillon jamais publié.
Ensuite : python outils/seo_lieux.py (adresses, plans du site, fichiers du serveur).
"""
import json, os, re, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
arg = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
SITE = os.path.abspath(arg('--site', os.path.join(RACINE, 'site')))
ECH = arg('--echantillon')
etranger = lambda d: bool(re.match(r'[A-Z]{2}', str(d)))
LON_MAX, LAT_MAX = -12.6 + 2250 / 100 - .02, 51.5 - .02


def depe():
    s = open(os.path.join(RACINE, 'site', 'app.js'), encoding='utf-8').read()
    m = re.search(r'const DEPE = (\{.*?\});', s)
    if not m: sys.exit('const DEPE introuvable dans site/app.js')
    return json.loads(m.group(1))


def main():
    if ECH:
        if SITE == os.path.abspath(os.path.join(RACINE, 'site')) or not os.path.isdir(SITE):
            sys.exit("échantillon de test : seulement dans une copie du site (--site /tmp/…/site), jamais dans site/ du dépôt")
        E = json.load(open(ECH, encoding='utf-8'))
        if not E.get('ECHANTILLON_DE_TEST_NE_PAS_PUBLIER'): sys.exit('fichier d\'échantillon sans sa marque')
        CV, SV = E['communes'], E['sommets']
        print('ÉCHANTILLON DE TEST (à ne jamais publier) :', len(CV), 'communes,', len(SV), 'sommets')
    else:
        src = arg('--source', os.path.join(RACINE, 'sortie', 'voisins'))
        CV = json.load(open(os.path.join(src, 'communes_voisins.json'), encoding='utf-8'))
        SV = json.load(open(os.path.join(src, 'sommets_voisins.json'), encoding='utf-8'))
        if any('ECHANTILLON' in json.dumps(x) for x in CV[:50]): sys.exit('ces fichiers ressemblent à l\'échantillon de test')
    D = depe()
    fc, fs = os.path.join(SITE, 'communes.json'), os.path.join(SITE, 'sommets.json')
    C, S = json.load(open(fc, encoding='utf-8')), json.load(open(fs, encoding='utf-8'))
    CF, SF = [c for c in C if not etranger(c[2])], [s for s in S if not etranger(s[5])]
    if any(etranger(c[2]) for c in C[:len(CF)]) or any(etranger(s[5]) for s in S[:len(SF)]):
        sys.exit('lieux étrangers mêlés aux lieux français (ils doivent être à la fin) : rangs des fichiers de prévision en jeu')
    ids = {c[1] for c in CF}; err = []
    for c in CV:
        if c[1] in ids: err.append('identifiant en double ' + c[1])
        ids.add(c[1])
        if c[2] not in D: err.append(f'province ou canton inconnu {c[2]} ({c[0]})')
        if not (37.6 < c[3] < LAT_MAX and -12.5 < c[4] < LON_MAX): err.append(f'hors de la grille {c[0]} {c[3]} {c[4]}')
        if not re.fullmatch(r'(BE|CH|LU)\w+', c[1]): err.append('identifiant inattendu ' + c[1])
        if len(c) < 9 or not isinstance(c[7], list) or not isinstance(c[8], list): err.append('format ' + c[0])
    for s in SV:
        if s[5] not in D: err.append(f'province ou canton inconnu {s[5]} ({s[0]})')
        if not (37.6 < s[3] < LAT_MAX and -12.5 < s[4] < LON_MAX): err.append(f'hors de la grille {s[0]}')
    if err: sys.exit('\n'.join(err[:40]))
    json.dump(CF + CV, open(fc, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(SF + SV, open(fs, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'communes.json : {len(CF)} françaises + {len(CV)} lieux étrangers ; sommets.json : {len(SF)} + {len(SV)}')
    print(f'tailles : communes.json {os.path.getsize(fc) / 1e6:.2f} Mo, sommets.json {os.path.getsize(fs) / 1e6:.2f} Mo')


if __name__ == '__main__':
    main()
