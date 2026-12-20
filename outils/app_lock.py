"""Met à jour app/package-lock.json (branche app) avec @revenuecat/purchases-capacitor, sans rien publier : imprime le résultat en morceaux base64."""
import subprocess, json, base64, os, zlib
subprocess.run(['git', 'fetch', '-q', '--depth', '1', 'origin', 'app'], check=True)
os.makedirs('/tmp/app', exist_ok=True)
for f in ('package.json', 'package-lock.json'):
    open('/tmp/app/' + f, 'wb').write(subprocess.run(['git', 'show', 'origin/app:app/' + f], capture_output=True, check=True).stdout)
p = json.load(open('/tmp/app/package.json'))
p['dependencies']['@revenuecat/purchases-capacitor'] = '^12.1.1'
p['dependencies'] = dict(sorted(p['dependencies'].items()))
open('/tmp/app/package.json', 'w').write(json.dumps(p, indent=2, ensure_ascii=False) + '\n')
r = subprocess.run(['npm', 'install', '--package-lock-only', '--no-audit', '--no-fund'], cwd='/tmp/app', capture_output=True, text=True)
print(r.stdout[-2000:], r.stderr[-2000:])
lk = json.load(open('/tmp/app/package-lock.json'))
print('VERSION', lk['packages'].get('node_modules/@revenuecat/purchases-capacitor', {}).get('version'), lk['packages'].get('node_modules/@capacitor/core', {}).get('version'))
for f in ('package.json', 'package-lock.json'):
    b = base64.b64encode(zlib.compress(open('/tmp/app/' + f, 'rb').read(), 9)).decode()
    for i in range(0, len(b), 3000): print('CAP', f, '%04d' % (i // 3000), b[i:i + 3000])
