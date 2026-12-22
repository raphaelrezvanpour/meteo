import requests, hashlib, subprocess, json
B = 'https://donnees.embelliemeteo.com/d/'
subprocess.run(['git', 'fetch', '-q', '--depth', '1', 'origin', 'donnees-essai'])
for f in ['previsions.json', 'c/38.webp', 'm/38.json', 'lpn.json', 'pluie1h.json', 'obs.json']:
    r = requests.get(B + f + '?x=1', timeout=60); h = hashlib.sha256(r.content).hexdigest()[:12]
    try: g = subprocess.check_output(['git', 'show', f'FETCH_HEAD:{f}']); hg = hashlib.sha256(g).hexdigest()[:12]
    except Exception: hg = '-'
    ex = ''
    if f == 'previsions.json':
        try: P = json.loads(r.content); ex = (P.get('run'), P.get('maj') or P.get('t'), (P.get('jours') or {}).get('run'))
        except Exception as e: ex = repr(e)[:80]
    print('CMP', f, r.status_code, len(r.content), h, 'branche', hg, r.headers.get('last-modified'), ex)
