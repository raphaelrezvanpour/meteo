"""Essai rapide (journal seulement) : l'API Bulletin de risque d'avalanche (DPBRA) répond-elle avec la clé ? Liste des massifs + bulletin Chartreuse."""
import os, re, requests
K = os.environ['METEOFRANCE_CLE']; B = 'https://public-api.meteofrance.fr/public/DPBRA/v1'
p2 = {'id-massif': 3, 'format': 'xml'}
for chemin in ('/liste-massifs', '/massif/BRA'):
    p = {} if chemin == '/liste-massifs' else p2
    try:
        r = requests.get(B + chemin, params=p, headers={'apikey': K}, timeout=60)
        t = r.text
        print(chemin, r.status_code, r.headers.get('content-type'), len(r.content), 'octets', flush=True)
        if chemin == '/liste-massifs':
            import json; j = r.json(); f = j.get('features') or []
            print('  massifs :', [(x.get('properties') or {}) .get('code') or (x.get('properties') or {}).get('id') for x in f][:3], 'propriétés :', list((f[0].get('properties') or {}).keys()) if f else t[:300], flush=True)
            ch = [x['properties'] for x in f if 'Chartreuse' in json.dumps(x.get('properties'), ensure_ascii=False)]; print('  Chartreuse :', ch[:1], flush=True)
            if ch: p2 = {'id-massif': ch[0].get('code') or ch[0].get('id'), 'format': 'xml'}
        else:
            print('XMLDEBUT'); print(t); print('XMLFIN', flush=True)
    except Exception as e: print(chemin, 'erreur', repr(e)[:200], flush=True)
