"""Publie pour tout le monde (piste « production », 100 %) une version déjà envoyée en test interne sur Google Play : c'est le même fichier que celui
testé, rien n'est refabriqué. Refuse si la version n'est pas dans le test interne, ou si la production a déjà une version aussi récente."""
import json, os, sys
import requests
from google.auth.transport.requests import Request
from google.oauth2 import service_account
code = sys.argv[1].strip(); assert code.isdigit(), 'code de version attendu'
c = service_account.Credentials.from_service_account_info(json.loads(os.environ['PLAY_SERVICE_ACCOUNT_JSON']), scopes=['https://www.googleapis.com/auth/androidpublisher']); c.refresh(Request())
U = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.embelliemeteo.app/edits'; S = requests.Session(); S.headers['Authorization'] = 'Bearer ' + c.token
def ap(m, u, **k):
    r = S.request(m, U + u, timeout=60, **k)
    if not r.ok: sys.exit(f'Google Play : {r.status_code} {r.text[:600]}')
    return r.json() if r.text else {}
e = ap('POST', '')['id']; piste = lambda n: ap('GET', f'/{e}/tracks/{n}').get('releases', [])
montre = lambda R: [(x.get('name'), x.get('status'), x.get('versionCodes'), x.get('userFraction')) for x in R]
I, P = piste('internal'), piste('production'); print('test interne :', montre(I)); print('production avant :', montre(P))
v = next((x for x in I if code in (x.get('versionCodes') or [])), None) or sys.exit('cette version n’est pas en test interne')
if any(int(k) >= int(code) for x in P for k in x.get('versionCodes') or []): sys.exit('la production a déjà cette version, ou une plus récente')
ap('PUT', f'/{e}/tracks/production', json={'track': 'production', 'releases': [{'name': v.get('name') or code, 'versionCodes': [code], 'status': 'completed'}]})
ap('POST', f'/{e}:commit'); e = ap('POST', '')['id']; print('production après :', montre(piste('production'))); ap('DELETE', f'/{e}')
