"""Sonde (22/12) : ajoute le plugin RevenueCat à l'appli (dossier app/ de la branche app) et donne package.json + package-lock.json (gzip, base64) ; rien n'est poussé."""
import subprocess, base64, gzip, os
def sh(c): print('$', c, flush=True); r = subprocess.run(c, shell=True, capture_output=True, text=True); print(r.stdout[-3000:], r.stderr[-3000:], flush=True); return r
sh('git fetch -q --depth 1 origin app && rm -rf /tmp/a && mkdir -p /tmp/a && git archive origin/app app | tar -x -C /tmp/a')
os.chdir('/tmp/a/app')
sh('npm view @revenuecat/purchases-capacitor version peerDependencies --json')
sh('npm ci --no-audit --no-fund >/dev/null 2>&1; npm install --no-audit --no-fund @revenuecat/purchases-capacitor@latest')
sh('ls node_modules/@revenuecat/purchases-capacitor; cat node_modules/@revenuecat/purchases-capacitor/package.json | grep -E \'"version"|"@capacitor/core"|purchases-hybrid\'; ls node_modules/@revenuecat/purchases-capacitor/*.swift node_modules/@revenuecat/purchases-capacitor/*.podspec 2>/dev/null')
sh('git diff --no-index --stat /dev/null /dev/null; grep -n revenuecat package.json')
for f in ('package.json', 'package-lock.json'):
    b = base64.b64encode(gzip.compress(open(f, 'rb').read(), 9)).decode()
    print('FICHIER', f, len(b)); [print('B64', b[i:i + 4000]) for i in range(0, len(b), 4000)]; print('FIN', f, flush=True)
