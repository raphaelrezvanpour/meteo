"""Range les lieux de Belgique, de Suisse et du Luxembourg (sortie de outils/voisins.py) et les sommets français de 1 000 à 1 500 m (sortie de
outils/sommets.py) dans des fichiers À PART, que le site ne lit qu'à la demande (décision de Raph, 17/12 : ne pas alourdir le site) :

  site/complements/be.json, ch.json, lu.json   {"c": communes puis localités, "s": sommets, cols et stations} d'un pays ; lus par le site quand
                                               l'adresse IP est dans ce pays, quand on ouvre un de ses lieux, ou quand une recherche trouve peu de
                                               choses en France
  site/complements/sommets-bas.json            sommets français de 1 000 à 1 500 m (même format que sommets.json) ; lus quand une recherche trouve peu
  site/complements/recherche/                  INDEX DE RECHERCHE, seuls fichiers de complements/ que lit le site (le reste sert à collecte.py et à
                                               outils/seo_lieux.py) : be.json, ch.json, lu.json {"pr": provinces ou cantons, "c": communes et localités}
                                               avec ce qu'il faut pour chercher et afficher un lieu (nom, autres noms, identifiant, fichier de prévisions,
                                               position arrondie au millième de degré, ~100 m, population, altitude, code postal principal, commune
                                               d'une localité ; sans les autres codes postaux, qui ne servent qu'aux redirections) ; montagne-fr.json
                                               (sommets de 1 000 à 1 500 m), montagne-be.json, montagne-ch.json, montagne-lu.json [nom, type,
                                               altitude, lat, lon, fichier] (sans les altitudes du relief des modèles, propres à collecte.py ; position
                                               au 1/10 000 de degré : elle fait l'identifiant « p… » du lieu). Lus par le site : les communes et
                                               localités à l'ouverture de la recherche (en arrière-plan) ou pour un lieu de ces pays ; la montagne
                                               seulement pour une recherche qui le demande (mot de montagne, ou aucun nom qui commence ainsi) ou un
                                               sommet de ces fichiers (outils/voisins_integrer.py, ~175 ko compressés pour les trois pays)
  site/complements/deplaces.json               lieux retirés de sommets.json parce qu'ils sont en Belgique, en Suisse ou au Luxembourg (col de la Forclaz
                                               suisse, La Dôle…) : ancienne adresse -> redirection (outils/seo_lieux.py) ; gardé d'une fois sur l'autre
  site/communes.json                           inchangé ; site/sommets.json : les mêmes lieux, sans ceux qui ont été déplacés

« Département » d'un lieu étranger : code pays + province ou canton (BE-WNA, CH-VS, LU, voir site/complements/provinces.json) ; d'un sommet
de 1 000 à 1 500 m : le département + « .b » (74.b). C'est aussi le nom de son fichier de prévisions (collecte.py : d/c/BE-WNA.webp, d/s/74.b.webp).
Au-delà de 500 lieux, un fichier est coupé en morceaux (CH-BE, CH-BE.2, CH-BE.3… ; 74.b, 74.b2) : un fichier de prévisions garde la taille de
celui d'un département français (~400 ko) et le visiteur d'un lieu ne télécharge que son morceau. Le site et outils/seo_lieux.py n'affichent que
la partie avant le point (CH-BE, 74).

  python outils/voisins_integrer.py                      # sortie/ -> site/ (vraies données, dans le workflow « Voisins »)
  python outils/voisins_integrer.py --source DOSSIER     # autre dossier de sortie (DOSSIER/voisins/…, DOSSIER/sommets_bas.json)
  python outils/voisins_integrer.py --echantillon /chemin/hors/du/depot/echantillon.json --site /tmp/copie/site
                                                         # ÉCHANTILLON DE TEST (gardé hors du dépôt, jamais committé),
                                                         # seulement dans une copie du site : site/ du dépôt refusé
Ensuite : python outils/seo_lieux.py (adresses, plans du site, fichiers du serveur).
"""
import json, os, re, sys
from collections import defaultdict

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
arg = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
SITE = os.path.abspath(arg('--site', os.path.join(RACINE, 'site')))
ECH = arg('--echantillon')
TAILLE = int(os.environ.get('VOISINS_TAILLE', 500))   # VOISINS_TAILLE : essais (morceaux plus petits)
LON_MAX, LAT_MAX = -12.6 + 2250 / 100 - .02, 51.5 - .02
etranger = lambda d: bool(re.match(r'[A-Z]{2}', str(d)))
base = lambda d: str(d).split('.')[0]
pid = lambda p: 'p' + f'{p[3]:.4f}'.replace('.', '') + re.sub(r'\.|-', '', f'{p[4]:.4f}')


def morceaux(L, k, suffixe):
    """Coupe chaque groupe (même département) en morceaux de TAILLE lieux, dans l'ordre : 1er morceau = suffixe(0)."""
    G = defaultdict(list)
    for x in L: G[base(x[k])].append(x)
    for d, M in G.items():
        for i, x in enumerate(M): x[k] = d + suffixe(i // TAILLE)
    return L


def main():
    P = json.load(open(os.path.join(RACINE, 'site', 'complements', 'provinces.json'), encoding='utf-8'))['provinces']
    if ECH:
        if SITE == os.path.abspath(os.path.join(RACINE, 'site')) or not os.path.isdir(SITE):
            sys.exit("échantillon de test : seulement dans une copie du site (--site /tmp/…/site), jamais dans site/ du dépôt")
        E = json.load(open(ECH, encoding='utf-8'))
        if not E.get('ECHANTILLON_DE_TEST_NE_PAS_PUBLIER'): sys.exit('fichier d\'échantillon sans sa marque')
        CV, SV, DEJA, BAS = E['communes'], E['sommets'], E.get('deja', []), E.get('sommets_bas', [])
        print('ÉCHANTILLON DE TEST (à ne jamais publier) :', len(CV), 'communes,', len(SV), 'sommets,', len(BAS), 'sommets de 1 000 à 1 500 m')
    else:
        src = arg('--source', os.path.join(RACINE, 'sortie'))
        CV = json.load(open(os.path.join(src, 'voisins', 'communes_voisins.json'), encoding='utf-8'))
        SV = json.load(open(os.path.join(src, 'voisins', 'sommets_voisins.json'), encoding='utf-8'))
        DEJA = json.load(open(os.path.join(src, 'voisins', 'deja_en_france.json'), encoding='utf-8'))
        fb = os.path.join(src, 'sommets_bas.json'); BAS = json.load(open(fb, encoding='utf-8')) if os.path.exists(fb) else []
        if not BAS: print('ATTENTION : pas de sommets de 1 000 à 1 500 m (sortie/sommets_bas.json absent ou vide)')
    fc, fs = os.path.join(SITE, 'communes.json'), os.path.join(SITE, 'sommets.json')
    C, S = json.load(open(fc, encoding='utf-8')), json.load(open(fs, encoding='utf-8'))
    if any(etranger(c[2]) for c in C) or any(etranger(s[5]) for s in S): sys.exit('communes.json ou sommets.json contient des lieux étrangers')
    # lieux de sommets.json qui sont en fait à l'étranger : retirés, rangés dans leur canton ; ancienne adresse gardée pour la redirection
    try: ANC = json.load(open(os.path.join(SITE, 'seo', 'lieux.json'), encoding='utf-8'))['lieux']
    except Exception: ANC = {}
    fd = os.path.join(SITE, 'complements', 'deplaces.json')
    DEP = {x['id']: x for x in (json.load(open(fd, encoding='utf-8')) if os.path.exists(fd) else [])}
    a_deplacer = {pid(x['sommets_json']): x['dep'] for x in DEJA}
    garde, deplaces = [], []
    for s in S:
        i = pid(s)
        if i in a_deplacer:
            n = list(s); n[5] = a_deplacer[i]; deplaces.append(n)
            DEP.setdefault(i, {'id': i, 'nom': s[0], 'type': s[1], 'alt': s[2], 'ancienne': (ANC.get(i) or [None])[0], 'ancien_dep': s[5], 'dep': n[5]})
        else: garde.append(s)
    # Liechtenstein (présent dans le répertoire suisse des localités, sans canton) : hors du périmètre (Belgique, Suisse, Luxembourg), laissé de côté
    hors = [x[0] for x in CV if base(x[2]) not in P] + [x[0] for x in SV if base(x[5]) not in P]
    if hors: print('laissés de côté (ni province, ni canton : Liechtenstein…) :', len(hors), hors[:20])
    CV[:] = [x for x in CV if base(x[2]) in P]; SV[:] = [x for x in SV if base(x[5]) in P]
    # territoires suisses sans habitants ni localité (« Staatswald Galm », « Comunanza Cadenazzo/Monteceneri » : premier téléchargement du 17/12,
    # outils/voisins.py les écarte désormais) : laissés de côté ; leurs localités (Valcolla) rattachées à la commune la plus proche
    faux = {c[1] for c in CV if c[1].startswith('CH') and (len(c) < 10 or not c[9]) and not c[5]}
    if faux:
        print('territoires sans habitants laissés de côté :', [c[0] for c in CV if c[1] in faux])
        CV[:] = [c for c in CV if c[1] not in faux]
        km2 = lambda a, b: (a[3] - b[3]) ** 2 + ((a[4] - b[4]) * .7) ** 2
        for c in CV:
            if len(c) > 9 and c[9] in faux: c[9] = min((x for x in CV if x[1][:2] == c[1][:2] and (len(x) < 10 or not x[9])), key=lambda x: km2(x, c))[1]
    ids, err = set(), []
    for c in CV:
        if c[1] in ids: err.append('identifiant en double ' + c[1])
        ids.add(c[1])
        if base(c[2]) not in P: err.append(f'province ou canton inconnu {c[2]} ({c[0]})')
        if not (37.6 < c[3] < LAT_MAX and -12.5 < c[4] < LON_MAX): err.append(f'hors de la grille {c[0]} {c[3]} {c[4]}')
        if not re.fullmatch(r'(BE|CH|LU)\w+', c[1]): err.append('identifiant inattendu ' + c[1])
        if len(c) < 9 or not isinstance(c[7], list) or not isinstance(c[8], list): err.append('format ' + c[0])
    for s in SV + deplaces:
        if base(s[5]) not in P: err.append(f'province ou canton inconnu {s[5]} ({s[0]})')
        if not (37.6 < s[3] < LAT_MAX and -12.5 < s[4] < LON_MAX): err.append(f'hors de la grille {s[0]}')
    if err: sys.exit('\n'.join(err[:40]))
    # sommets de 1 000 à 1 500 m : sans ceux déjà dans sommets.json (même type à moins de ~150 m)
    cel = defaultdict(list)
    for p in garde: cel[(round(p[3], 2), round(p[4], 2))].append(p)
    pres = lambda s: any(p[1] == s[1] and abs(p[3] - s[3]) < .0015 and abs(p[4] - s[4]) < .002
                         for a in (-.01, 0, .01) for b in (-.01, 0, .01) for p in cel.get((round(s[3] + a, 2), round(s[4] + b, 2)), ()))
    BAS = [list(s) for s in BAS if s[1] == 'sommet' and not pres(s)]
    for s in BAS: s[5] = base(s[5])
    # un seul lieu par position : même identifiant « p… » sur le site (Zalhagaina et Salhagaïna, Schonegg Pass et Sinsgäuer Schonegg) ; le premier
    # dans l'ordre de collecte.complements() (sommets de 1 000 à 1 500 m, puis Belgique, Suisse, Luxembourg) est gardé
    vus, dbl = {pid(p) for p in garde}, []
    def unique(L):
        out = []
        for x in L:
            if pid(x) in vus: dbl.append(x[0]); continue
            vus.add(pid(x)); out.append(x)
        return out
    BAS = unique(BAS); SVD = unique([s for s in SV + deplaces if s[5][:2] == 'BE']) + unique([s for s in SV + deplaces if s[5][:2] == 'CH']) + unique([s for s in SV + deplaces if s[5][:2] == 'LU'])
    if dbl: print('même position qu\'un autre lieu (laissés de côté) :', dbl)
    BAS.sort(key=lambda s: (s[5], -s[2]))
    morceaux(BAS, 5, lambda n: '.b' + (str(n + 1) if n else ''))
    os.makedirs(os.path.join(SITE, 'complements'), exist_ok=True)
    for f in os.listdir(os.path.join(SITE, 'complements')):
        if re.fullmatch(r'(be|ch|lu)\.json|sommets-bas\.json', f): os.remove(os.path.join(SITE, 'complements', f))
    dump = lambda o, f: json.dump(o, open(os.path.join(SITE, 'complements', f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    for pays in ('BE', 'CH', 'LU'):
        cp = [list(c) for c in CV if c[1].startswith(pays)]
        sp = [list(s) for s in SVD if s[5].startswith(pays)]
        for c in cp: c[2] = base(c[2])
        for s in sp: s[5] = base(s[5])
        cp.sort(key=lambda c: (len(c) > 9 and c[9] is not None, -(c[5] or 0)))   # communes avant localités : le 1er morceau a les communes
        morceaux(cp, 2, lambda n: '.' + str(n + 1) if n else ''); morceaux(sp, 5, lambda n: '.' + str(n + 1) if n else '')
        for c in cp:   # fin de ligne vide retirée (fichier lu par le site au premier usage de la recherche : le plus léger possible)
            while len(c) > 7 and (c[-1] is None or c[-1] == []): c.pop()
        if cp or sp: dump({'c': cp, 's': sp}, pays.lower() + '.json')
    if BAS: dump(BAS, 'sommets-bas.json')
    # index de recherche (le site ne lit que ceux-ci) : voir l'en-tête
    R = os.path.join(SITE, 'complements', 'recherche'); os.makedirs(R, exist_ok=True)
    for f in os.listdir(R): os.remove(os.path.join(R, f))
    dumpr = lambda o, f: json.dump(o, open(os.path.join(R, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    def leger(c):
        x = [c[0], c[1], c[2], round(c[3], 3), round(c[4], 3), c[5], c[6] if len(c) > 6 else None, c[7] if len(c) > 7 else [], (c[8] if len(c) > 8 else [])[:1], c[9] if len(c) > 9 else None]
        while len(x) > 7 and (x[-1] is None or x[-1] == []): x.pop()
        return x
    for pays in ('be', 'ch', 'lu'):
        f = os.path.join(SITE, 'complements', pays + '.json'); o = json.load(open(f, encoding='utf-8')) if os.path.exists(f) else {'c': [], 's': []}
        dumpr({'pr': {k: v for k, v in P.items() if k[:2] == pays.upper()}, 'c': [leger(c) for c in o['c']]}, pays + '.json')
        dumpr({'pr': {k: v for k, v in P.items() if k[:2] == pays.upper()}, 's': [s[:6] for s in o['s']]}, f'montagne-{pays}.json')
    dumpr({'s': [s[:6] for s in BAS]}, 'montagne-fr.json')
    json.dump(sorted(DEP.values(), key=lambda x: x['id']), open(fd, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    json.dump(garde, open(fs, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    import gzip
    t = lambda f: len(gzip.compress(open(os.path.join(SITE, 'complements', f), 'rb').read(), 9)) / 1e3 if os.path.exists(os.path.join(SITE, 'complements', f)) else 0
    print(f'communes.json inchangé ({len(C)}) ; sommets.json : {len(S)} -> {len(garde)} ({len(deplaces)} lieux déplacés dans leur pays)')
    print(f'fichiers complets (collecte.py, seo_lieux.py ; jamais lus par le site), compressés : Belgique {t("be.json"):.0f} ko, Suisse {t("ch.json"):.0f} ko, Luxembourg {t("lu.json"):.0f} ko, sommets de 1 000 à 1 500 m {t("sommets-bas.json"):.0f} ko ({len(BAS)})')
    r = {p: t('recherche/' + p + '.json') for p in ('be', 'ch', 'lu')}; m = {p: t(f'recherche/montagne-{p}.json') for p in ('fr', 'be', 'ch', 'lu')}
    print(f'index de recherche lus par le site, compressés : communes et localités Belgique {r["be"]:.0f} ko, Suisse {r["ch"]:.0f} ko, Luxembourg {r["lu"]:.0f} ko '
          f'(ensemble {sum(r.values()):.0f} ko, à l’ouverture de la recherche) ; montagne (seulement si la recherche le demande) : sommets français de 1 000 à 1 500 m '
          f'{m["fr"]:.0f} ko, Belgique {m["be"]:.0f} ko, Suisse {m["ch"]:.0f} ko, Luxembourg {m["lu"]:.0f} ko')


if __name__ == '__main__':
    main()
