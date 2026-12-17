"""Fichiers de configuration Firebase d'Embellie, récupérés au moment de la fabrication (jamais gardés dans le dépôt).

    python3 outils/firebase_config.py android   -> android/app/google-services.json
    python3 outils/firebase_config.py ios       -> ios/App/App/GoogleService-Info.plist

Ils viennent de l'API Firebase Management (projet embellie-60cfa), avec le compte de service Firebase donné en JSON
dans la variable d'environnement FIREBASE_SERVICE_ACCOUNT (secret GitHub, ou variable chiffrée Codemagic, du même nom ;
le même compte sert à envoyer les alertes par FCM HTTP v1).
Secret absent ou API en panne : message, AUCUN échec ; l'appli est alors fabriquée sans Firebase (donc sans notifications).
Aucune dépendance : Python standard + openssl (présent sur les machines de GitHub et de Codemagic) pour la signature RS256.
"""
import base64, json, os, subprocess, sys, tempfile, time, urllib.parse, urllib.request

PROJET = 'embellie-60cfa'
APPS = {
    'android': ('androidApps', '1:1060384939141:android:0bf89e79fb4f14d5f71dec', 'android/app/google-services.json'),
    'ios': ('iosApps', '1:1060384939141:ios:4207c2f8a612273bf71dec', 'ios/App/App/GoogleService-Info.plist'),
}
PAQUET = 'com.embelliemeteo.app'


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def jeton(compte):
    """jeton OAuth du compte de service (JWT signé RS256 par openssl, échangé chez Google)."""
    t = int(time.time())
    tete = b64u(json.dumps({'alg': 'RS256', 'typ': 'JWT'}).encode())
    corps = b64u(json.dumps({'iss': compte['client_email'], 'scope': 'https://www.googleapis.com/auth/firebase.readonly',
                             'aud': compte.get('token_uri') or 'https://oauth2.googleapis.com/token', 'iat': t, 'exp': t + 3600}).encode())
    with tempfile.NamedTemporaryFile('w', suffix='.pem', delete=False) as f:
        f.write(compte['private_key']); cle = f.name
    try:
        sig = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', cle], input=f'{tete}.{corps}'.encode(), capture_output=True, check=True).stdout
    finally:
        os.unlink(cle)
    d = urllib.parse.urlencode({'grant_type': 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion': f'{tete}.{corps}.{b64u(sig)}'}).encode()
    with urllib.request.urlopen(urllib.request.Request(compte.get('token_uri') or 'https://oauth2.googleapis.com/token', data=d), timeout=30) as r:
        return json.load(r)['access_token']


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in APPS:
        sys.exit('usage : firebase_config.py android|ios')
    genre, app, sortie = APPS[sys.argv[1]]
    brut = os.environ.get('FIREBASE_SERVICE_ACCOUNT', '').strip()
    if not brut:
        print(f'FIREBASE_SERVICE_ACCOUNT absent : {sortie} non créé, appli fabriquée sans Firebase (pas de notifications).')
        return
    try:
        compte = json.loads(brut if brut.startswith('{') else base64.b64decode(brut))
        url = os.environ.get('FIREBASE_API_BASE', 'https://firebase.googleapis.com') + f'/v1beta1/projects/{PROJET}/{genre}/{app}/config'
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': 'Bearer ' + jeton(compte)}), timeout=30) as r:
            contenu = base64.b64decode(json.load(r)['configFileContents'])
        if PAQUET.encode() not in contenu:
            raise ValueError(f'le fichier reçu ne cite pas {PAQUET}')
        os.makedirs(os.path.dirname(sortie), exist_ok=True)
        open(sortie, 'wb').write(contenu)
        print(f'{sortie} récupéré depuis Firebase ({len(contenu)} octets).')
    except Exception as e:
        # jamais le contenu du secret dans le journal : seulement le type d'erreur et un court message
        print(f'::warning::fichier Firebase non récupéré ({type(e).__name__}: {str(e)[:160]}) : appli fabriquée sans Firebase.')


if __name__ == '__main__':
    main()
