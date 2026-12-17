"""Envoie le site assemblé (public/) dans le stockage Cloudflare R2, servi par donnees.embelliemeteo.com derrière le cache de Cloudflare.

Usage : python outils/r2.py public
Variables : R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY (secrets GitHub), R2_BUCKET (défaut « embellie »),
            R2_ENDPOINT (essais en local seulement), R2_GARDE_H (heures avant d'effacer un fichier disparu du site, défaut 48).

Règles :
- jamais de fichier vide ni de JSON tronqué : un fichier douteux n'est pas envoyé, l'ancienne copie reste en ligne ;
  page, scripts, styles ou prévisions douteux -> rien n'est envoyé du tout (le site en ligne reste tel quel) ;
- chaque envoi est entier ou n'a pas lieu (R2 n'expose un fichier qu'une fois reçu en entier, et vérifie l'empreinte MD5 envoyée avec) ;
- seuls les fichiers changés partent (empreinte MD5 comparée à celle du stockage) ;
- ordre : images et fichiers de détail d'abord, puis scripts et styles, puis les fichiers qui les citent (JSON d'index, prévisions), la page en dernier :
  un visiteur ne reçoit jamais une page ou un index qui cite un fichier pas encore arrivé ;
- durée de cache (Cache-Control) selon le type : radar et données rapides 60 s, prévisions 5 min, page 60 s, scripts 5 min, images fixes 1 jour, polices 1 an ;
- un fichier qui a disparu du site n'est effacé qu'après R2_GARDE_H heures (une page déjà ouverte peut encore le demander),
  et jamais plus de 30 % du stockage d'un coup (assemblage incomplet = rien d'effacé).
"""
import base64, concurrent.futures as cf, datetime as dt, hashlib, json, mimetypes, os, re, sys, time

REGLES = 'r2-v1'          # à changer si les durées de cache ci-dessous changent : tout est alors renvoyé avec les nouvelles
ETAT = '_r2/etat.json'    # petit fichier d'état dans le stockage (version des règles, dernier envoi)

# ---------- durées de cache ----------
RAPIDE = re.compile(r'^d/(radar\.json|pluie1h\.json|obs\.json|obsc\.json|obsc_\w+\.webp|obsh\.json|skiradar\.json|sat\.json|sat\.webp|bra\.json|pearome\.json|pi\.json|(?:sat|satn|pi|suite)/.+)$')
FIXE = re.compile(r'^(img|st)/|^(communes|decors|sommets|littoral|fetes)\.json$|^favicon')
def cache(p):
    if p.startswith('fonts/'): return 'public, max-age=31536000, immutable'
    if RAPIDE.match(p): return 'public, max-age=30, s-maxage=60, stale-if-error=3600'
    if p.endswith('.html') or p in ('sw.js', 'manifest.webmanifest'): return 'public, max-age=60, stale-if-error=86400'
    if p.startswith('d/'): return 'public, max-age=300, stale-if-error=86400'
    if FIXE.search(p): return 'public, max-age=86400, stale-if-error=604800'
    if p.endswith(('.js', '.css')): return 'public, max-age=300, stale-if-error=86400'
    return 'public, max-age=3600, stale-if-error=86400'

TYPES = {'json': 'application/json', 'js': 'text/javascript; charset=utf-8', 'css': 'text/css; charset=utf-8', 'html': 'text/html; charset=utf-8',
         'webp': 'image/webp', 'png': 'image/png', 'jpg': 'image/jpeg', 'svg': 'image/svg+xml', 'csv': 'text/csv; charset=utf-8',
         'webmanifest': 'application/manifest+json', 'woff2': 'font/woff2', 'woff': 'font/woff', 'txt': 'text/plain; charset=utf-8',
         'bin': 'application/octet-stream', 'mp4': 'video/mp4', 'ico': 'image/x-icon'}
def type_de(p):
    x = p.rsplit('.', 1)[-1].lower()
    return TYPES.get(x) or mimetypes.guess_type(p)[0] or 'application/octet-stream'

# ---------- contrôle du contenu (comme la garde du site et outils/essai_site.sh) ----------
INDISPENSABLES = ('index.html', 'app.js', 'preact.js', 'carte.js', 'site.css', 'd/previsions.json')
def sain(p, b):
    if not b: return False
    if p.endswith('.json'):
        try: json.loads(b); return True
        except ValueError: return False
    if p.endswith('.html') and p == 'index.html': return b'id="app"' in b
    return True

# ordre d'envoi : 0 images et détails, 1 scripts/styles, 2 JSON dans des sous-dossiers, 3 JSON de premier niveau (index, prévisions), 4 la page
def rang(p):
    if p in ('index.html', 'sw.js', 'manifest.webmanifest'): return 4
    if p.endswith('.json') and (p.count('/') <= 1 or p.endswith('/index.json')): return 3
    if p.endswith('.json'): return 2
    if p.endswith(('.js', '.css', '.html')): return 1
    return 0

def client():
    import boto3
    from botocore.config import Config
    ep = os.environ.get('R2_ENDPOINT') or f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com"
    return boto3.client('s3', endpoint_url=ep, region_name='auto', aws_access_key_id=os.environ['R2_ACCESS_KEY_ID'],
                        aws_secret_access_key=os.environ['R2_SECRET_ACCESS_KEY'],
                        config=Config(retries={'max_attempts': 5, 'mode': 'standard'}, max_pool_connections=32, connect_timeout=10, read_timeout=60,
                                      request_checksum_calculation='when_required', response_checksum_validation='when_required'))

def liste(s3, B):
    D, tok = {}, None
    while True:
        a = {'Bucket': B, 'MaxKeys': 1000}
        if tok: a['ContinuationToken'] = tok
        r = s3.list_objects_v2(**a)
        for o in r.get('Contents', []): D[o['Key']] = (o['ETag'].strip('"'), o['Size'], o['LastModified'])
        if not r.get('IsTruncated'): return D
        tok = r['NextContinuationToken']

def envoie(s3, B, racine, p, md5):
    b = open(os.path.join(racine, p), 'rb').read()
    if hashlib.md5(b).hexdigest() != md5: raise RuntimeError(f'{p} a changé pendant l’envoi')
    for k in range(3):
        try:
            r = s3.put_object(Bucket=B, Key=p, Body=b, ContentType=type_de(p), CacheControl=cache(p), ContentMD5=base64.b64encode(bytes.fromhex(md5)).decode())
            if r['ETag'].strip('"') == md5: return len(b)
            print(f'::warning::{p} : empreinte reçue différente ({r["ETag"]}), nouvel essai')
        except Exception as e:
            if k == 2: raise
            print(f'{p} : {e} — nouvel essai'); time.sleep(2 * (k + 1))
    raise RuntimeError(f'{p} : envoi non vérifié')

def main(racine):
    t0 = time.time(); B = os.environ.get('R2_BUCKET') or 'embellie'; garde = float(os.environ.get('R2_GARDE_H', '48'))
    # 1. fichiers du site, contrôlés
    L, refus = {}, []
    for d, _, F in os.walk(racine):
        for f in F:
            q = os.path.join(d, f); p = os.path.relpath(q, racine).replace(os.sep, '/')
            if p.startswith('_r2/') or p.startswith('.'): continue
            b = open(q, 'rb').read()
            if not sain(p, b): refus.append(p); continue
            L[p] = hashlib.md5(b).hexdigest()
    manque = [p for p in INDISPENSABLES if p not in L]
    if manque:
        print('::error::R2 : fichiers indispensables absents, vides ou illisibles : ' + ', '.join(manque) + ' — rien n’est envoyé, le site en ligne reste tel quel'); return 1
    for p in refus: print(f'::warning::R2 : {p} vide ou illisible, pas envoyé (l’ancienne copie reste en ligne)')
    s3 = client()
    # 2. ce qui est déjà dans le stockage
    R = liste(s3, B)
    try: etat = json.loads(s3.get_object(Bucket=B, Key=ETAT)['Body'].read())
    except Exception: etat = {}
    tout = etat.get('regles') != REGLES
    if tout and R: print(f'R2 : règles de cache changées ({etat.get("regles")} -> {REGLES}) : tout est renvoyé')
    A = sorted((p for p, m in L.items() if tout or p not in R or R[p][0] != m), key=lambda p: (rang(p), p))
    # 3. envoi par groupes, dans l'ordre
    n = o = 0
    with cf.ThreadPoolExecutor(16) as ex:
        for g in range(5):
            G = [p for p in A if rang(p) == g]
            for p, f in [(p, ex.submit(envoie, s3, B, racine, p, L[p])) for p in G]:
                o += f.result(); n += 1
    # 4. fichiers disparus du site : effacés après R2_GARDE_H heures, jamais plus de 30 % d'un coup
    lim = dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=garde)
    vieux = [k for k, v in R.items() if k not in L and k not in refus and not k.startswith('_r2/') and v[2] < lim]
    eff = 0
    if vieux and len(vieux) > 0.3 * max(1, len(R)):
        print(f'::warning::R2 : {len(vieux)} fichiers à effacer sur {len(R)} : trop d’un coup (assemblage incomplet ?), rien n’est effacé')
    elif vieux:
        for i in range(0, len(vieux), 1000):
            s3.delete_objects(Bucket=B, Delete={'Objects': [{'Key': k} for k in vieux[i:i + 1000]], 'Quiet': True}); eff += len(vieux[i:i + 1000])
    # 5. état (envoyé en dernier : s'il manque, le prochain passage renvoie tout)
    s3.put_object(Bucket=B, Key=ETAT, Body=json.dumps({'regles': REGLES, 't': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                  'fichiers': len(L), 'envoyes': n}).encode(), ContentType='application/json', CacheControl='public, max-age=60')
    # 6. contrôle : les indispensables sont bien là, entiers
    for p in INDISPENSABLES:
        h = s3.head_object(Bucket=B, Key=p)
        if h['ETag'].strip('"') != L[p] or h['ContentLength'] != os.path.getsize(os.path.join(racine, p)):
            print(f'::error::R2 : {p} en ligne ne correspond pas au fichier envoyé'); return 1
    msg = f'R2 : {n} fichier(s) envoyé(s) ({o / 1e6:.1f} Mo), {len(L) - n} inchangé(s), {eff} effacé(s), {len(refus)} refusé(s), en {time.time() - t0:.0f} s'
    print(msg)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(msg + '\n')
    return 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else 'public'))
