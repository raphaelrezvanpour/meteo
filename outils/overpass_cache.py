"""Requêtes Overpass (OpenStreetMap) robustes aux pannes, avec une copie gardée de chaque réponse réussie.

Utilisé par outils/sommets.py et outils/voisins.py (workflow « Voisins (Belgique, Suisse, Luxembourg) »).

  - une réponse n'est acceptée que si elle est complète : code HTTP 200, corps non vide, du JSON (pas la page HTML d'erreur d'Overpass),
    une liste « elements », et pas de « remark » (Overpass y signale « runtime error: Query timed out / ran out of memory » : réponse tronquée) ;
    au moins « mini » éléments ; et pas moins de la moitié de la dernière copie gardée (serveur dont la base de zones est incomplète) ;
  - délai entre essais : celui que demande le serveur (en-tête Retry-After, codes 429, 503, 504), sinon 60 s après un 429 et 20 s, 40 s, 60 s…
    après une autre erreur ; on ne patiente que si aucun autre serveur n'est libre (chaque serveur a son propre délai) ;
  - ordre des serveurs : celui qui vient de répondre passe en tête, pour les requêtes suivantes et pour le script suivant (fichier serveurs.json
    du dossier de copies) ;
  - chaque réponse réussie est gardée dans OVERPASS_CACHE (défaut : cache_overpass/), un fichier <nom>-<empreinte de la requête>.json.gz ;
    le workflow publie ce dossier sur la branche voisins-donnees et le récupère au début de l'exécution suivante ;
  - si tous les essais échouent : on reprend la dernière copie gardée de CETTE requête (avertissement dans le journal) ; sans copie, échec
    (requis=True) ou liste vide (requis=False) ;
  - quand une copie existe, on renonce plus vite (OVERPASS_ESSAIS_SI_COPIE essais, 4 par défaut, et OVERPASS_BUDGET_SI_COPIE secondes, 900 par
    défaut) : une panne d'Overpass ne fait plus durer l'exécution 2 heures.
"""
import gzip, hashlib, json, os, re, time, unicodedata

import requests

SERVEURS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
            'https://overpass.private.coffee/api/interpreter']
if os.environ.get('OVERPASS_SERVEURS'): SERVEURS = os.environ['OVERPASS_SERVEURS'].split()   # essais hors ligne : faux serveur local
UA = {'User-Agent': 'EmbellieMeteo/1.0 (donnees ouvertes ; github.com)'}
DOSSIER = os.environ.get('OVERPASS_CACHE', 'cache_overpass')
ESSAIS = int(os.environ.get('OVERPASS_ESSAIS', 9))
ESSAIS_SI_COPIE = int(os.environ.get('OVERPASS_ESSAIS_SI_COPIE', 4))
BUDGET_SI_COPIE = float(os.environ.get('OVERPASS_BUDGET_SI_COPIE', 900))
DELAI_MAX = 600
_dispo = {}   # serveur -> heure (time.monotonic) à partir de laquelle on peut le réessayer
_endormir = time.sleep   # remplacé dans les essais hors ligne


class ReponseInvalide(Exception):
    def __init__(self, msg, delai=None):
        super().__init__(msg); self.delai = delai


def _dit(*a):
    print(*a, flush=True)


def _slug(s):
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c)).lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:40] or 'requete'


def cle(q, nom):
    """Nom du fichier de copie : lisible (nom de la requête) + empreinte de la requête elle-même (une requête modifiée n'a pas de copie)."""
    return f'{_slug(nom)}-{hashlib.sha1(q.encode()).hexdigest()[:12]}'


def _chemin(k):
    return os.path.join(DOSSIER, k + '.json.gz')


def lire_copie(q, nom):
    f = _chemin(cle(q, nom))
    try:
        with gzip.open(f, 'rt', encoding='utf-8') as o: c = json.load(o)
        if c.get('requete') == q and isinstance(c.get('elements'), list): return c
    except FileNotFoundError: return None
    except Exception as e: _dit('copie Overpass illisible', f, repr(e)[:120])
    return None


def _ecrire_copie(q, nom, j, serveur):
    os.makedirs(DOSSIER, exist_ok=True)
    c = {'requete': q, 'nom': nom, 'date': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'serveur': serveur,
         'osm_base': (j.get('osm3s') or {}).get('timestamp_osm_base'), 'elements': j['elements']}
    f = _chemin(cle(q, nom)); t = f + '.tmp'
    with gzip.open(t, 'wt', encoding='utf-8', compresslevel=9) as o: json.dump(c, o, ensure_ascii=False, separators=(',', ':'))
    os.replace(t, f)


def _ordre():
    """Serveurs, celui qui a répondu en dernier (ce script ou le précédent) en tête."""
    try:
        d = json.load(open(os.path.join(DOSSIER, 'serveurs.json'), encoding='utf-8'))
        return [s for s in d.get('ordre', []) if s in SERVEURS] + [s for s in SERVEURS if s not in d.get('ordre', [])]
    except Exception:
        return list(SERVEURS)


def _a_marche(s):
    o = _ordre(); o.remove(s); o.insert(0, s)
    try:
        os.makedirs(DOSSIER, exist_ok=True)
        json.dump({'ordre': o, 'date': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}, open(os.path.join(DOSSIER, 'serveurs.json'), 'w', encoding='utf-8'))
    except Exception: pass


def _retry_after(r):
    v = (r.headers.get('Retry-After') or '').strip()
    if v.isdigit(): return min(int(v), DELAI_MAX)
    try:
        from email.utils import parsedate_to_datetime
        return max(0, min(DELAI_MAX, int(parsedate_to_datetime(v).timestamp() - time.time())))
    except Exception:
        return None


def verifier(r, mini=0, avant=None):
    """Contrôle d'une réponse HTTP d'Overpass : renvoie le JSON, ou lève ReponseInvalide (avec le délai demandé par le serveur)."""
    corps = r.content or b''
    if r.status_code in (429, 503, 504):
        ra = _retry_after(r)
        raise ReponseInvalide(f'HTTP {r.status_code} (serveur saturé)', ra if ra is not None else 60 if r.status_code == 429 else None)
    if r.status_code != 200:
        raise ReponseInvalide(f'HTTP {r.status_code} : {corps[:120]!r}')
    if not corps.strip(): raise ReponseInvalide('réponse vide')
    debut = corps.lstrip()[:1]
    if debut == b'<':
        m = re.search(rb'<strong[^>]*>(.*?)</strong>\s*(.*?)</p>', corps, re.S)
        raise ReponseInvalide('page HTML d\'erreur : ' + (b' '.join(m.groups()) if m else corps[:160]).decode('utf-8', 'replace').strip()[:200])
    try:
        j = json.loads(corps)
    except ValueError as e:
        raise ReponseInvalide(f'JSON illisible ou tronqué ({len(corps)} octets) : {e}')
    if not isinstance(j, dict) or not isinstance(j.get('elements'), list): raise ReponseInvalide('pas de liste « elements »')
    if j.get('remark'): raise ReponseInvalide('remarque d\'Overpass (réponse incomplète) : ' + str(j['remark'])[:200])
    n = len(j['elements'])
    if n < mini: raise ReponseInvalide(f'{n} éléments seulement (au moins {mini} attendus)')
    if avant is not None and avant >= 20 and n < avant / 2:
        raise ReponseInvalide(f'{n} éléments seulement, contre {avant} dans la dernière copie gardée (serveur incomplet ?)')
    return j


def requete(q, nom, requis=True, mini=0, timeout=600, avert=None, http=None):
    """Éléments de la requête Overpass q (sans l'en-tête [out:json]) : réponse fraîche, sinon dernière copie gardée.
    avert(message) : pour les avertissements du journal (sources.json de voisins.py). http : remplace requests.post (essais)."""
    avert = avert or (lambda m: _dit('ATTENTION :', m))
    http = http or requests.post
    copie = lire_copie(q, nom)
    avant = len(copie['elements']) if copie else None
    essais = min(ESSAIS, ESSAIS_SI_COPIE) if copie else ESSAIS
    t0 = time.monotonic(); dernier = ''
    for k in range(essais):
        if copie and k and time.monotonic() - t0 > BUDGET_SI_COPIE:
            _dit('overpass', nom, ': budget de temps dépassé, on reprend la copie gardée'); break
        ordre = _ordre(); now = time.monotonic()
        libres = [s for s in ordre if _dispo.get(s, 0) <= now]
        if not libres:
            s = min(ordre, key=lambda s: _dispo.get(s, 0)); attente = _dispo[s] - now
            _dit(f'overpass {nom} : tous les serveurs patientent, attente {attente:.0f} s'); _endormir(attente)
        else: s = libres[0]
        try:
            r = http(s, data={'data': f'[out:json][timeout:{timeout}];{q}'}, headers=UA, timeout=timeout + 200)
            j = verifier(r, mini, avant)
        except Exception as e:
            delai = e.delai if isinstance(e, ReponseInvalide) and e.delai is not None else 20 * (k // len(SERVEURS) + 1)
            _dispo[s] = time.monotonic() + delai; dernier = str(e)[:200]
            _dit('overpass', nom, 'essai', k + 1, s, dernier, f'(ce serveur attendra {delai:.0f} s)')
            continue
        _a_marche(s); _dispo.pop(s, None)
        try: _ecrire_copie(q, nom, j, s)
        except Exception as e: _dit('copie Overpass non écrite', nom, repr(e)[:120])
        _dit('overpass', nom, len(j['elements']), 'via', s); return j['elements']
    if copie:
        avert(f'Overpass injoignable ({nom} : {dernier}) : dernière copie gardée reprise, du {copie["date"]} ({len(copie["elements"])} éléments)')
        return copie['elements']
    if not requis:
        avert(f'Overpass injoignable, sans copie gardée : {nom} laissé vide'); return []
    raise SystemExit(f'Overpass injoignable et aucune copie gardée : {nom} ({dernier})')
