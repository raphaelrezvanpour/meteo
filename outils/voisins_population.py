"""Mode « population seulement » du workflow « Voisins (Belgique, Suisse, Luxembourg) » : relit les populations officielles des communes
(Statbel, swisstopo swissBOUNDARIES3D, RNPP du Luxembourg ; Wikidata pour les coordonnées et les identifiants, comme outils/voisins.py) et les
remplace dans les dernières données intégrées, SANS rien retélécharger d'autre (ni Overpass, ni relief) :

  site/complements/be.json, ch.json, lu.json            population (5e valeur) des communes ; localités, sommets, ordre et fichiers de prévisions
  site/complements/recherche/be.json, ch.json, lu.json  (« dep » : BE-WNA.2…) inchangés, pour ne rien déplacer d'un fichier de prévisions à l'autre
  sortie/voisins/communes_voisins.json                  s'il est là (repris de la branche voisins-donnees) : mêmes corrections
  sortie/voisins/populations.json                       sources, avertissements, comptes et changements (pour relire le résultat)

Ensuite : python outils/seo_lieux.py (lieux.json et pages par code postal, qui portent la population).

Garde-fous, pays par pays : on ne remplace rien si moins de 90 % des communes du fichier sont retrouvées, si la population totale du pays sort
des bornes vraisemblables (POP_PLAUSIBLE de outils/voisins.py), ni si elle tombe sous la moitié de l'ancienne (c'est l'erreur qu'on corrige : une seule colonne du fichier RNPP au lieu de la somme). Une commune sans
population dans la nouvelle source garde l'ancienne. Échec si aucun pays n'a pu être mis à jour ; avertissement GitHub (::warning::) pour chaque pays laissé tel quel.

  python outils/voisins_population.py [--site DOSSIER_SITE] [--sortie DOSSIER_SORTIE] [--pays BE,CH,LU]
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
arg = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
SITE = os.path.abspath(arg('--site', os.path.join(RACINE, 'site')))
SORTIE = os.path.abspath(arg('--sortie', os.path.join(RACINE, 'sortie')))
PAYS = arg('--pays', 'BE,CH,LU').split(',')
COUVERTURE = .9

import voisins as V   # noqa: E402  (fonctions belgique(), suisse(), luxembourg() ; aucun appel à Overpass)


def relire():
    """{pays: {identifiant: population}} d'après les sources officielles ; un pays illisible est laissé de côté (avertissement)."""
    f = {'BE': V.belgique, 'CH': lambda: V.suisse()[0], 'LU': V.luxembourg}
    R = {}
    for p in PAYS:
        try:
            L = f[p]()
        except (Exception, SystemExit) as e:
            V.avert(f'{p} : populations non relues ({str(e)[:200]}) : anciennes gardées'); continue
        R[p] = {x['id']: int(x['pop'] or 0) for x in L}
        V.dit(p, ':', len(R[p]), 'communes relues,', sum(R[p].values()), 'habitants')
    return R


def lit(f):
    return json.load(open(f, encoding='utf-8'))


def ecrit(o, f):
    t = f + '.tmp'
    json.dump(o, open(t, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); os.replace(t, f)


def commune(c):
    return not (len(c) > 9 and c[9])   # une localité a sa commune en 10e valeur


def appliquer(R):
    """Remplace les populations ; renvoie le compte rendu par pays."""
    CR = {}
    for p, P in R.items():
        fc = os.path.join(SITE, 'complements', p.lower() + '.json')
        if not os.path.exists(fc): V.avert(f'{p} : {fc} absent, rien à corriger'); continue
        o = lit(fc); C = [c for c in o['c'] if commune(c)]
        trouve = [c for c in C if c[1] in P]
        avant = sum(c[5] or 0 for c in C)
        nouv = {c[1]: (P[c[1]] if P.get(c[1]) else c[5]) for c in C if c[1] in P}
        apres = sum(nouv.get(c[1], c[5]) or 0 for c in C)
        cr = {'communes': len(C), 'retrouvees': len(trouve), 'sans_population_gardees': sum(1 for c in trouve if not P[c[1]]),
              'absentes_de_la_source': sorted(c[0] for c in C if c[1] not in P)[:30], 'total_avant': avant, 'total_apres': apres}
        CR[p] = cr
        if not C or len(trouve) < COUVERTURE * len(C):
            V.avert(f'{p} : {len(trouve)} communes retrouvées sur {len(C)} : populations NON remplacées'); cr['applique'] = False; continue
        a, b = V.POP_PLAUSIBLE[p]
        if not a <= apres <= b:
            V.avert(f'{p} : population totale {apres} invraisemblable (attendu entre {a:.0f} et {b:.0f}) : populations NON remplacées'); cr['applique'] = False; continue
        if avant and apres < avant / 2:
            V.avert(f'{p} : population totale {avant} -> {apres}, moins de la moitié : populations NON remplacées (source à vérifier)'); cr['applique'] = False; continue
        chg = sorted(((c[0], c[5], nouv[c[1]]) for c in C if c[1] in nouv and nouv[c[1]] != c[5]), key=lambda x: -abs((x[2] or 0) - (x[1] or 0)))
        cr['changees'] = len(chg); cr['plus_grands_changements'] = chg[:15]; cr['applique'] = True
        for c in o['c']:
            if commune(c) and c[1] in nouv: c[5] = nouv[c[1]]
        ecrit(o, fc)
        fr = os.path.join(SITE, 'complements', 'recherche', p.lower() + '.json')
        if os.path.exists(fr):
            r = lit(fr)
            for c in r['c']:
                if commune(c) and c[1] in nouv: c[5] = nouv[c[1]]
            ecrit(r, fr)
        fv = os.path.join(SORTIE, 'voisins', 'communes_voisins.json')
        if os.path.exists(fv):
            cv = lit(fv)
            for c in cv:
                if commune(c) and c[1] in nouv: c[5] = nouv[c[1]]
            ecrit(cv, fv)
        V.dit(f'{p} : {len(chg)} populations changées sur {len(C)} communes ; total {avant} -> {apres} ; plus grands changements : {chg[:5]}')
    return CR


def main():
    R = relire()
    CR = appliquer(R)
    os.makedirs(os.path.join(SORTIE, 'voisins'), exist_ok=True)
    json.dump({'mode': 'population seulement', 'date': V.time.strftime('%Y-%m-%d %H:%M UTC', V.time.gmtime()), 'pays': CR, **V.JOURNAL},
              open(os.path.join(SORTIE, 'voisins', 'populations.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    idx = []
    for p in PAYS:
        fr = os.path.join(SITE, 'complements', 'recherche', p.lower() + '.json')
        if os.path.exists(fr): idx += lit(fr)['c']
    for n in ('Luxembourg', 'Esch-sur-Alzette', 'Genève', 'Zurich', 'Namur', 'Anvers'):
        V.dit(' ', n, [c[:6] for c in idx if c[0] == n][:1])
    if not any(x.get('applique') for x in CR.values()): sys.exit('aucune population remplacée (voir les avertissements)')
    non = [p for p in PAYS if not CR.get(p, {}).get('applique')]
    if non: print(f'::warning::Voisins, mode population : populations NON remplacées pour {", ".join(non)} (voir le journal)', flush=True)


if __name__ == '__main__':
    main()
