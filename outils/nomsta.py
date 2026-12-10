"""Noms lisibles des stations Météo-France pour la page d'accueil.
« LUXEMBOURG » -> « Paris (jardin du Luxembourg) », « GRENOBLE-CEA-RADOME » -> « Grenoble (CEA) »,
« GRENOBLE - LVD » -> « Grenoble », « BALAN_AERO » -> « Balan (aéroport) », « NANTES-BOUGUENAIS » -> « Nantes-Bouguenais »."""
import difflib, json, re, unicodedata

PETITS = {'de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'aux', 'au', 'lès', 'à'}
BRUIT = {'SAPC', 'DOUBLE', 'RADOME', 'RAD', 'SA', 'CTM', 'CLIM', 'LVD', 'STNA', 'NIVOSE', 'AUTO', 'AUT'}   # type de station, sans intérêt pour un lecteur
SIGLES = {'CEA', 'INRAE', 'INRA', 'CIRAD', 'ONERA', 'IRSN', 'EDF', 'CNES', 'IUT'}                       # gardés en capitales, entre parenthèses
QUALIF = {'AERO': 'aéroport', 'AEROPORT': 'aéroport', 'OBS': 'observatoire', 'GEND': 'gendarmerie', 'PORT': None}
ABREV = {'ST': 'SAINT', 'STE': 'SAINTE', 'PTE': 'POINTE', 'MT': 'MONT', 'GD': 'GRAND'}
ACC = {'TETE': 'TÊTE', 'EXUPERY': 'EXUPÉRY', 'ETANG': 'ÉTANG', 'ILE': 'ÎLE', 'CHATEAU': 'CHÂTEAU', 'RIVIERE': 'RIVIÈRE', 'EGLISE': 'ÉGLISE', 'ETIENNE': 'ÉTIENNE',
       'LEGER': 'LÉGER', 'MERE': 'MÈRE', 'CREPIN': 'CRÉPIN', 'PRE': 'PRÉ', 'PRES': 'PRÈS', 'FORET': 'FORÊT', 'ABBAYE': 'ABBAYE', 'AERODROME': 'AÉRODROME', 'EVEQUE': 'ÉVÊQUE'}
CONNUS = {'LUXEMBOURG': 'jardin du Luxembourg', 'MONTSOURIS': 'parc Montsouris'}
# arrondissements : le code INSEE de la station est celui de l'arrondissement
ARR = [(r'^751\d\d$', 'Paris'), (r'^6938\d$', 'Lyon'), (r'^132\d\d$', 'Marseille')]

EXCLUS = {'TOUR EIFFEL'}   # capteurs en hauteur : pas représentatifs du temps au sol

def exclue(brut): return any(e in (brut or '').upper().replace('_', ' ').replace('-', ' ') for e in EXCLUS)

def plat(s):
    return re.sub(r'[^a-z]', '', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode())

def casse(n):
    """« NANTES-BOUGUENAIS » -> « Nantes-Bouguenais », « SAINT GIRONS » -> « Saint-Girons »."""
    n = re.sub(r'\s+', ' ', n.strip().lower())
    parts = re.split(r"([\s\-])", n); out = []
    for i, w in enumerate(parts):
        if w in (' ', '-', ''): out.append(w); continue
        if i and w in PETITS: out.append(w); continue
        m = re.match(r"^([ld]')(.+)$", w)
        out.append((m.group(1) + m.group(2).capitalize()) if m and i else (m.group(1).upper() + m.group(2).capitalize()) if m else w.capitalize())
    s = ''.join(out)
    s = re.sub(r'\b(Saint|Sainte) (\w)', lambda m: m.group(1) + '-' + m.group(2).upper(), s)
    return s[:1].upper() + s[1:]

GRANDES = set()   # noms (aplatis) des communes de 50 000 habitants ou plus

def communes(f='site/communes.json'):
    """Code INSEE -> nom de la commune."""
    try: L = json.load(open(f, encoding='utf-8'))
    except Exception: return {}
    GRANDES.update(plat(c[0]) for c in L if len(c) > 5 and (c[5] or 0) >= 5e4)
    return {c[1]: c[0] for c in L}

def commune_de(ident, C):
    k = str(ident)[:5]
    for motif, nom in ARR:
        if re.match(motif, k): return nom
    return C.get(k)

def nom_station(brut, ident, C):
    """Nom lisible. brut : Nom_usuel de la liste DPObs ; ident : identifiant de station (commence par le code INSEE) ; C : communes()."""
    com = commune_de(ident, C)
    b = (brut or '').upper().replace('_', ' ').replace("’", "'")
    toks = [t for t in re.split(r'\s*[\s\-/]\s*', b) if t]
    seps = re.findall(r'\s*[\s\-/]\s*', b)
    garde, sig, qual, connu = [], [], [], None
    for i, t in enumerate(toks):
        t2 = t.rstrip('.')
        if t2 in BRUIT or re.fullmatch(r'\d', t2) and i == len(toks) - 1 and len(toks) > 1 and toks[i - 1] in BRUIT: continue
        if t2 in SIGLES: sig.append(t2); continue
        if t2 in QUALIF and QUALIF[t2]: qual.append(QUALIF[t2]); continue
        if t2 in CONNUS and len(toks) == 1: connu = CONNUS[t2]; continue
        t = ABREV.get(t2, t); garde.append(ACC.get(t.rstrip('.'), t) + ('.' if t.endswith('.') and t.rstrip('.') in ACC else ''))
    # recoller en gardant les tirets d'origine quand c'est possible
    base = ''
    for i, t in enumerate(garde):
        base += ('' if not i else '-' if '-' in b else ' ') + t
    lieu = casse(base) if base else ''
    if connu and com: return f'{com} ({connu})'
    if not lieu: lieu = com or casse(b) or '?'
    elif com and (plat(com) == plat(lieu) or difflib.SequenceMatcher(None, plat(com), plat(lieu)).ratio() >= .75 and len(plat(lieu)) >= 4 and abs(len(plat(com)) - len(plat(lieu))) <= 2
                  or '.' in lieu and plat(com).startswith(plat(lieu))):
        lieu = com                                     # même commune : on prend son nom officiel (accents, tirets)
    elif com and re.fullmatch(r"[^\s\-]+", lieu) and plat(lieu) in GRANDES:
        lieu = com                                     # « Grenoble » pour une station au Versoud : on donne la vraie commune
    elif com and plat(com) not in plat(lieu) and plat(lieu) not in plat(com):
        tete = plat(re.split(r'[\s\-]', lieu)[0])
        grande = any(plat(v) == tete for v in (C.values() if len(tete) > 3 else []))
        if not grande or '-' not in lieu: lieu = f'{com} ({lieu})'   # « Luxembourg » seul ne dit rien : on donne la commune
    if com and lieu != com:   # accents du nom officiel : « Bordeaux-Merignac » -> « Bordeaux-Mérignac »
        lieu = '-'.join(com if plat(x) == plat(com) else x for x in lieu.split('-'))
    ext = sig + qual
    if ext:
        lieu = lieu[:-1] + ', ' + ', '.join(ext) + ')' if lieu.endswith(')') else f"{lieu} ({', '.join(ext)})"
    return lieu
