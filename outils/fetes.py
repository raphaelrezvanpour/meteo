"""Fête du jour : calendrier des saints publié sur data.gouv.fr (Licence Ouverte).
Écrit sortie/fetes.json = {"MM-JJ": "Prénom"} ; en cas d'échec, reprend le fichier précédent. Ne fait jamais échouer le workflow."""
import csv, io, json, os, re, shutil, sys, time, unicodedata, zipfile
import requests
INSEE = 'https://www.insee.fr/fr/statistiques/fichier/8595130/prenoms-2025-nat_csv.zip'   # fichier des prénoms (Insee), pour choisir le prénom le plus porté du jour
sans = lambda s: unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().upper().strip()
def popularite():
    try:
        r = requests.get(INSEE, timeout=120); r.raise_for_status(); z = zipfile.ZipFile(io.BytesIO(r.content)); n = next(x for x in z.namelist() if x.lower().endswith('.csv'))
        rd = csv.reader(io.TextIOWrapper(z.open(n), encoding='utf-8', errors='replace'), delimiter=';'); h = [x.strip().lower() for x in next(rd)]
        ip = next(i for i, x in enumerate(h) if 'prenom' in x or 'preusuel' in x); iv = next(i for i, x in enumerate(h) if x in ('valeur', 'nombre') or 'nombre' in x); P = {}
        for l in rd:
            try: P[sans(l[ip])] = P.get(sans(l[ip]), 0) + float(l[iv])
            except (ValueError, IndexError): pass
        print(f'fêtes : popularité de {len(P)} prénoms (Insee)'); return P
    except Exception as e: print('fêtes : fichier Insee indisponible', e); return {}
COUPE = re.compile(r"\s(de|du|des|d'|le|la|l'|les|et|ou|aux?|en|mère|père|pape|abbé|évêque|martyr)\b|\s\(|\s\d|\s[IVX]+\b|\s1er\b", re.I)
def prenom(s):
    """« St-Daniel le Stylite » → « Daniel » ; « Ste-Jeanne-Françoise de Chantal » → « Jeanne-Françoise » ; None si ce n'est pas un saint."""
    m = re.search(r"(?:^|\s)(?:st|ste|saint|sainte|bx|bse|bienheureux|bienheureuse)[\s\-.]+(.+)$", s, re.I)
    if not m: return None
    n = COUPE.split(m[1])[0].strip().split(' ')[0].strip(" ,.-'")
    return n or None
FETES = [('noël', 'Noël'), ('nativité du christ', 'Noël'), ('assomption', 'Assomption'), ('toussaint', 'Toussaint'), ('tous les saints', 'Toussaint'), ('immaculée', None)]
def choix(liste, P):
    for x in liste:   # grandes fêtes : on affiche la fête elle-même
        for k, v in FETES:
            if v and k in x.lower(): return v
    c = [n for n in (prenom(x) for x in liste) if n]
    if not c: return None
    return max(c, key=lambda n: (P.get(sans(n), 0) or P.get(sans(n.split('-')[0]), 0) * .5, -c.index(n)))
URLS = ['https://www.data.gouv.fr/api/1/datasets/r/1ade6931-5792-4088-a9c1-9f2ba5f0bf68',
        'https://www.data.gouv.fr/api/1/datasets/r/f0ba6e7c-4f27-4e79-b12f-79f443ac77b3']
MOIS = {m: i + 1 for i, m in enumerate(['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'])}
os.makedirs('sortie', exist_ok=True)

def cle(v):
    """Une date sous n'importe quelle forme courante → « MM-JJ »."""
    if isinstance(v, dict):
        j = v.get('jour') or v.get('day') or v.get('j'); m = v.get('mois') or v.get('month') or v.get('m')
        if j and m:
            m = MOIS.get(str(m).lower().strip(), m)
            try: return f'{int(m):02d}-{int(j):02d}'
            except ValueError: return None
        for k in ('date', 'Date', 'jour_mois', 'day_month'):
            if k in v: return cle(v[k])
        return None
    s = str(v).strip().lower()
    if m := re.match(r'^(\d{4})-(\d{2})-(\d{2})', s): return f'{m[2]}-{m[3]}'
    if m := re.match(r'^(\d{1,2})-(\d{1,2})$', s): return f'{int(m[1]):02d}-{int(m[2]):02d}'   # MM-JJ
    if m := re.match(r'^(\d{1,2})[/.](\d{1,2})$', s): return f'{int(m[2]):02d}-{int(m[1]):02d}'   # JJ/MM
    if m := re.match(r'^(\d{1,2})(?:er)?\s+([a-zéû]+)', s):
        if m[2] in MOIS: return f'{MOIS[m[2]]:02d}-{int(m[1]):02d}'
    return None

def nom(v):
    if isinstance(v, str): return v
    if isinstance(v, list) and v: return nom(v[0])
    if isinstance(v, dict):
        for k in ('prenom', 'prénom', 'fete', 'fête', 'saint', 'nom', 'name', 'prenoms', 'saints'):
            if k in v: return nom(v[k])
    return None

def propre(n):
    n = re.sub(r'^(st|ste|saint|sainte|bienheureux|bienheureuse|bx|bse)\.?\s+', '', n.strip(), flags=re.I)
    return n.split(',')[0].split(' et ')[0].strip()

P = {}
def nom_jour(v):
    if isinstance(v, list) and v and all(isinstance(x, str) for x in v): return choix(v, P) or propre(v[0])
    return nom(v) and propre(nom(v))
def normalise(d):
    out = {}
    if isinstance(d, dict):
        for k, v in d.items():
            mo = MOIS.get(str(k).lower().strip()) or (int(k) if str(k).isdigit() and isinstance(v, (dict, list)) and 1 <= int(k) <= 12 else None)
            if mo and isinstance(v, dict) and all(str(x).isdigit() for x in v):
                out.update({f'{mo:02d}-{int(j):02d}': nom_jour(n) for j, n in v.items() if nom(n)}); continue
            if mo and isinstance(v, list) and len(v) >= 28:
                out.update({f'{mo:02d}-{j + 1:02d}': propre(nom(n)) for j, n in enumerate(v) if nom(n)}); continue
            c = cle(k)
            if c and nom(v): out[c] = propre(nom(v))
            elif isinstance(v, (dict, list)): out.update(normalise(v))
    elif isinstance(d, list):
        for e in d:
            if isinstance(e, dict) and cle(e) and nom({k: x for k, x in e.items() if k not in ('date', 'jour', 'mois', 'day', 'month')}):
                out[cle(e)] = propre(nom({k: x for k, x in e.items() if k not in ('date', 'jour', 'mois', 'day', 'month')}))
            elif isinstance(e, (dict, list)): out.update(normalise(e))
    return out

P.update(popularite())
for u in URLS:
    for essai in range(3):
        try:
            r = requests.get(u, timeout=60); r.raise_for_status(); brut = r.json()
            json.dump(brut, open('sortie/fetes_brut.json', 'w'), ensure_ascii=False)
            f = normalise(brut)
            if len(f) >= 300:
                json.dump(dict(sorted(f.items())), open('sortie/fetes.json', 'w'), ensure_ascii=False, separators=(',', ':'))
                print(f'fêtes : {len(f)} jours depuis {u} (ex. 01-01 {f.get("01-01")}, 12-10 {f.get("12-10")}, 12-11 {f.get("12-11")})'); sys.exit(0)
            print(f'fêtes : seulement {len(f)} jours reconnus dans {u}, structure : {str(brut)[:300]}')
            break
        except Exception as e:
            print('fêtes :', u, essai, e); time.sleep(5)
for p in ('precedent/fetes.json',):
    if os.path.exists(p): shutil.copy(p, 'sortie/fetes.json'); print('fêtes : fichier précédent repris'); break
