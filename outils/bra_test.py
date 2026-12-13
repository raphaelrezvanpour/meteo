"""Essai rapide (journal seulement) : l'API Bulletin de risque d'avalanche (DPBRA) répond-elle avec la clé ? Liste des massifs + bulletin Chartreuse."""
import os, re, requests
K = os.environ['METEOFRANCE_CLE']; B = 'https://public-api.meteofrance.fr/public/DPBRA/v1'
for chemin, p in (('/liste-massifs', {}), ('/massif/BRA', {'id-massif': 3, 'format': 'xml'})):
    try:
        r = requests.get(B + chemin, params=p, headers={'apikey': K}, timeout=60)
        t = r.text
        print(chemin, r.status_code, r.headers.get('content-type'), len(r.content), 'octets', flush=True)
        if chemin == '/liste-massifs': print('  massifs :', re.findall(r'"(?:title|nom|libelle)"\s*:\s*"([^"]+)"', t)[:40] or t[:400], flush=True)
        else: print('  extrait :', re.sub(r'\s+', ' ', t[:900]), flush=True)
    except Exception as e: print(chemin, 'erreur', repr(e)[:200], flush=True)
