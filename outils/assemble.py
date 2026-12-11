"""Assemble le site et les dernières données dans public/."""
import base64, collections, datetime as dt, glob, json, os, shutil
shutil.copytree('site', 'public', dirs_exist_ok=True); os.makedirs('public/d', exist_ok=True)
m = json.load(open('sortie/previsions.json')); now = dt.datetime.now(dt.timezone.utc); m['fait'] = now.strftime('%Y%m%d%H%M'); json.dump(m, open('public/d/previsions.json', 'w'), separators=(',', ':')); shutil.copy('sortie/flux.webp', 'public/d')
if os.path.exists('sortie/vigilance.json'): shutil.copy('sortie/vigilance.json', 'public/d')
for f in ('obs.json', 'plus.json', 'fetes.json', 'stmod.json', 'lpn.json', 'skiradar.json'):   # relevés des stations, UV et qualité de l'air, fête du jour (version d'essai)
    if os.path.exists(f'sortie/{f}'): shutil.copy(f'sortie/{f}', 'public/d')
if os.path.isdir('sortie/c'): shutil.copytree('sortie/c', 'public/d/c', dirs_exist_ok=True)
if os.path.isdir('sortie/s'): shutil.copytree('sortie/s', 'public/d/s', dirs_exist_ok=True)
if os.path.exists('sortie/montagne.json'): shutil.copy('sortie/montagne.json', 'public/d')
else:     # en cas de panne, on garde la dernière prévision de neige publiée
    import requests; q = requests.get('https://raphaelrezvanpour.github.io/meteo/d/montagne.json', timeout=60); q.ok and open('public/d/montagne.json', 'wb').write(q.content)
off = max(1, int((now - dt.datetime.fromisoformat(m['run'].replace('Z', '+00:00'))).total_seconds() // 3600)); off = min(off, m['heures'] - 18)
for k in ('pluie', 'nuages', 'temp', 'vent'):
    c = collections.defaultdict(dict)
    for f in sorted(glob.glob(f'sortie/{k}/*.webp')):
        n = int(f[-7:-5]); i = (n - 1) // 6
        if n and i >= (off - 1) // 6: c[i][n] = base64.b64encode(open(f, 'rb').read()).decode()
    for i, o in c.items(): json.dump(o, open(f'public/d/{k}-{i:02d}.json', 'w'), separators=(',', ':'))
print('site assemblé', len(os.listdir('public/d')), 'fichiers de données')
