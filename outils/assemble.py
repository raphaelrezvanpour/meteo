"""Assemble le site et les dernières données dans public/."""
import base64, collections, datetime as dt, glob, json, os, shutil
shutil.copytree('site', 'public', dirs_exist_ok=True); os.makedirs('public/d', exist_ok=True)
# vitesse : scripts et feuille de style minifiés à la publication (esbuild, environ -20 % une fois compressés ; noms globaux partagés entre scripts gardés).
# Un seul appel pour tous les fichiers ; au moindre échec (esbuild absent, erreur, fichier vide ou trop court), les fichiers d'origine restent tels quels.
# sw.js (service worker) et preact.js (déjà minifié) ne sont pas touchés ; la copie brute du dépôt (secours de la page) reste la version lisible.
def minifie():
    import subprocess, tempfile
    L = sorted(f for f in glob.glob('public/*.js') + glob.glob('public/pages/*.js') if os.path.basename(f) not in ('sw.js', 'preact.js')) + ['public/site.css']
    o = tempfile.mkdtemp()
    try:
        r = subprocess.run(['npx', '--yes', 'esbuild@0.24.2', *L, '--minify', '--log-level=error', '--outbase=public', '--outdir=' + o], capture_output=True, text=True, timeout=300)
        if r.returncode: print('minification : esbuild en échec, fichiers gardés tels quels :', (r.stderr or r.stdout)[:300]); return
        M = [(f, os.path.join(o, os.path.relpath(f, 'public'))) for f in L]
        if not all(os.path.exists(m) and os.path.getsize(m) > 0.25 * os.path.getsize(f) for f, m in M): print('minification : sortie incomplète, fichiers gardés tels quels'); return
        av = sum(os.path.getsize(f) for f, _ in M)
        for f, m in M: shutil.copyfile(m, f)
        print(f'minification : {len(M)} fichiers, {av // 1024} -> {sum(os.path.getsize(f) for f, _ in M) // 1024} Ko')
    except Exception as e: print('minification impossible, fichiers gardés tels quels :', e)
    finally: shutil.rmtree(o, ignore_errors=True)
# la voie rapide (outils/site_direct.py, main) reprend ce fichier jusqu'à la ligne suivante : garder « minifie() » seul sur sa ligne
minifie()
m = json.load(open('sortie/previsions.json')); now = dt.datetime.now(dt.timezone.utc); m['fait'] = now.strftime('%Y%m%d%H%M'); json.dump(m, open('public/d/previsions.json', 'w'), separators=(',', ':')); shutil.copy('sortie/flux.webp', 'public/d')
if os.path.exists('sortie/vigilance.json'): shutil.copy('sortie/vigilance.json', 'public/d')
for f in ('obs.json', 'plus.json', 'air.json', 'fetes.json', 'stmod.json', 'lpn.json', 'skiradar.json', 'tempete.json'):   # relevés des stations, UV et qualité de l'air, fête du jour (version d'essai)
    if os.path.exists(f'sortie/{f}'): shutil.copy(f'sortie/{f}', 'public/d')
if os.path.isdir('sortie/c'): shutil.copytree('sortie/c', 'public/d/c', dirs_exist_ok=True)
if os.path.isdir('sortie/s'): shutil.copytree('sortie/s', 'public/d/s', dirs_exist_ok=True)
if os.path.isdir('sortie/m'): shutil.copytree('sortie/m', 'public/d/m', dirs_exist_ok=True)   # ce que voit chaque modèle, par département (fenêtre Scénarios, fiabilité des jours)
if os.path.isdir('sortie/evt'): shutil.copytree('sortie/evt', 'public/d/evt', dirs_exist_ok=True, ignore=shutil.ignore_patterns('*.npz'))   # épisode suivi (evenement.py, page /tempete-eric)
if os.path.isdir('sortie/ski'): shutil.copytree('sortie/ski', 'public/d/ski', dirs_exist_ok=True)   # stations de ski en plus des 43 (montagne.py), par carreau d'un demi-degré
if os.path.exists('sortie/montagne.json'): shutil.copy('sortie/montagne.json', 'public/d')
else:     # en cas de panne, on garde la dernière prévision de neige publiée
    import requests; q = requests.get('https://raphaelrezvanpour.github.io/meteo/d/montagne.json', timeout=60)
    try: json.loads(q.content); q.ok and len(q.content) > 1000 and open('public/d/montagne.json', 'wb').write(q.content)   # jamais de copie vide (GitHub Pages en sert parfois juste après une publication)
    except ValueError: print('montagne.json : copie en ligne illisible, pas reprise')
off = max(1, int((now - dt.datetime.fromisoformat(m['run'].replace('Z', '+00:00'))).total_seconds() // 3600)); off = min(off, m['heures'] - 18)
# paquets de 6 heures des cartes animées, en deux formats (mêmes images WebP, mêmes octets) :
# - d/<couche>-NN.bin (lu en priorité par site/carte.js) : « EMB1 », longueur de l'en-tête (4 octets, petit-boutiste), en-tête JSON
#   {"v": version du calcul, comme ?v= de la page, "h": [[heure, longueur], …]}, puis les images WebP bout à bout, dans l'ordre de h.
#   Pas de base64 : rien à décoder (le site découpe le fichier sans le copier), 25 % de moins à télécharger quand le serveur ne compresse pas le JSON
#   (à peu près autant quand il le compresse : gzip rattrape le base64, mais le navigateur doit alors le décompresser) ; taille totale exacte = fichier entier.
# - d/<couche>-NN.json (ancien format, images en base64) : gardé pour les pages déjà ouvertes ou en cache avec l'ancien carte.js,
#   le secours du site (carte.js y revient si le .bin manque ou est douteux) et outils/cumul_pluie.py
import re, struct
VPQ = re.sub(r'\W', '', m.get('collecte') or m.get('fait') or m['run'], flags=re.ASCII)   # même calcul que VQ dans site/app.js
for k in ('pluie', 'nuages', 'temp', 'vent'):
    c = collections.defaultdict(dict)
    for f in sorted(glob.glob(f'sortie/{k}/*.webp')):
        n = int(f[-7:-5]); i = (n - 1) // 6
        if n and i >= (off - 1) // 6: c[i][n] = open(f, 'rb').read()
    for i, o in c.items():
        json.dump({h: base64.b64encode(b).decode() for h, b in o.items()}, open(f'public/d/{k}-{i:02d}.json', 'w'), separators=(',', ':'))
        H = sorted(o); t = json.dumps({'v': VPQ, 'h': [[h, len(o[h])] for h in H]}, separators=(',', ':')).encode()
        open(f'public/d/{k}-{i:02d}.bin', 'wb').write(b'EMB1' + struct.pack('<I', len(t)) + t + b''.join(o[h] for h in H))
# aperçu de la carte (pages ville) : mêmes paquets, images deux fois moins larges et moins hautes, 4 fois moins lourdes (d/<couche>-mNN.bin, 27/12 : sur une 4G faible, l'aperçu
# restait figé 40 s, le temps de télécharger les paquets de la grande carte). Réduction exacte par 2 : les panneaux empilés gardent leur place.
# Jamais bloquant : sans ces fichiers, le site reprend les paquets complets
def reduit_(f):
    import io
    from PIL import Image
    # température : moins compressée (1/1/2027 : ses carrés faisaient des blocs de pluie dans la neige, la carte en tire pluie ou neige)
    q = io.BytesIO(); Image.open(f).convert('RGB').reduce(2).save(q, 'webp', quality=88 if '/temp/' in f else 70, method=4); return q.getvalue()
try:
    from concurrent.futures import ProcessPoolExecutor
    F_ = [(k, int(f[-7:-5]), f) for k in ('pluie', 'nuages', 'temp') for f in sorted(glob.glob(f'sortie/{k}/*.webp'))]
    F_ = [x for x in F_ if x[1] and (x[1] - 1) // 6 >= (off - 1) // 6]; T_ = dt.datetime.now()
    with ProcessPoolExecutor() as X_: R_ = list(X_.map(reduit_, [x[2] for x in F_], chunksize=4, timeout=90))
    M_ = collections.defaultdict(list)
    for (k, n, _), b in zip(F_, R_): M_[k, (n - 1) // 6].append((n, b))
    for (k, i), L in M_.items():
        L.sort(); t = json.dumps({'v': VPQ, 'h': [[n, len(b)] for n, b in L]}, separators=(',', ':')).encode()
        open(f'public/d/{k}-m{i:02d}.bin', 'wb').write(b'EMB1' + struct.pack('<I', len(t)) + t + b''.join(b for _, b in L))
    print(f'aperçu léger : {len(R_)} images, {sum(map(len, R_)) // 1000} Ko, {(dt.datetime.now() - T_).total_seconds():.0f} s')
except Exception as e:
    print('aperçu léger : pas de paquets réduits (' + repr(e)[:150] + ')')
    for f in glob.glob('public/d/*-m[0-9][0-9].bin'): os.remove(f)
# températures des océans : branche « oceans », mise à jour une fois par jour par le workflow Océans (outils/oceans.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        T_ = tempfile.mkdtemp(); U_ = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        r_ = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'oceans', U_, T_ + '/o'], capture_output=True, timeout=180)
        age_ = 99
        if r_.returncode == 0 and os.path.exists(T_ + '/o/jour.json'):
            os.makedirs('public/d/oceans', exist_ok=True)
            for f_ in os.listdir(T_ + '/o'):
                if f_ == 'jour.json' or f_.endswith('.webp'): shutil.copy(f'{T_}/o/{f_}', 'public/d/oceans/')
            maj_ = json.load(open(T_ + '/o/jour.json', encoding='utf-8')).get('maj', '')
            age_ = (now - dt.datetime.strptime(maj_, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'océans : données du {maj_} ({age_:.0f} h)')
        else: print('océans : pas encore de données')
        # les tâches programmées de GitHub ne partent presque jamais : on relance le calcul quand il a plus de 20 h (pas plus d'une fois toutes les 3 h)
        if age_ > 20:
            q_ = subprocess.run(['gh', 'run', 'list', '--workflow', 'oceans.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            L_ = json.loads(q_.stdout or '[]') if q_.returncode == 0 else None
            recent_ = L_ and (L_[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(L_[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 3 * 3600)
            if L_ is not None and not recent_:
                g_ = subprocess.run(['gh', 'workflow', 'run', 'oceans.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('océans : calcul relancé' if g_.returncode == 0 else 'océans : relance impossible ' + g_.stderr[:200])
    except Exception as e_: print('océans :', e_)
# banquise (Arctique et Antarctique) : branche « banquise », mise à jour une fois par jour par le workflow Banquise (outils/banquise.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tb = tempfile.mkdtemp(); Ub = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rb = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'banquise', Ub, Tb + '/b'], capture_output=True, timeout=180)
        ageb = 99
        if rb.returncode == 0 and os.path.exists(Tb + '/b/jour.json'):
            os.makedirs('public/d/banquise', exist_ok=True)
            for fb in os.listdir(Tb + '/b'):
                if fb == 'jour.json' or fb.endswith('.webp'): shutil.copy(f'{Tb}/b/{fb}', 'public/d/banquise/')
            majb = json.load(open(Tb + '/b/jour.json', encoding='utf-8')).get('maj', '')
            ageb = (now - dt.datetime.strptime(majb, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'banquise : données du {majb} ({ageb:.0f} h)')
        else: print('banquise : pas encore de données')
        # même relance que pour les océans : calcul de plus de 20 h, pas plus d'une fois toutes les 3 h
        if ageb > 20:
            qb = subprocess.run(['gh', 'run', 'list', '--workflow', 'banquise.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lb = json.loads(qb.stdout or '[]') if qb.returncode == 0 else None
            recb = Lb and (Lb[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lb[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 3 * 3600)
            if Lb is not None and not recb:
                gb = subprocess.run(['gh', 'workflow', 'run', 'banquise.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('banquise : calcul relancé' if gb.returncode == 0 else 'banquise : relance impossible ' + gb.stderr[:200])
    except Exception as eb: print('banquise :', eb)
# sable du Sahara : branche « sable », mise à jour toutes les 6 h par le workflow Sable (outils/sable.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Ts = tempfile.mkdtemp(); Us = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rs = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'sable', Us, Ts + '/s'], capture_output=True, timeout=180)
        ages = 99
        if rs.returncode == 0 and os.path.exists(Ts + '/s/jour.json'):
            os.makedirs('public/d/sable', exist_ok=True)
            for fs in os.listdir(Ts + '/s'):
                # jour.json et cartes ; bilan.json (365 jours par région), grille.png et pluie.json (ville choisie) : lus par la seule page Sable
                if fs in ('jour.json', 'bilan.json', 'grille.png', 'pluie.json') or fs.endswith('.webp'): shutil.copy(f'{Ts}/s/{fs}', 'public/d/sable/')
            majs = json.load(open(Ts + '/s/jour.json', encoding='utf-8')).get('maj', '')
            ages = (now - dt.datetime.strptime(majs, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'sable : données du {majs} ({ages:.0f} h)')
        else: print('sable : pas encore de données')
        # prévision CAMS renouvelée deux fois par jour : on relance quand le calcul a plus de 8 h (pas plus d'une fois toutes les 2 h)
        if ages > 8:
            qs = subprocess.run(['gh', 'run', 'list', '--workflow', 'sable.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Ls = json.loads(qs.stdout or '[]') if qs.returncode == 0 else None
            recs = Ls and (Ls[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Ls[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 2 * 3600)
            if Ls is not None and not recs:
                gs = subprocess.run(['gh', 'workflow', 'run', 'sable.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('sable : calcul relancé' if gs.returncode == 0 else 'sable : relance impossible ' + gs.stderr[:200])
    except Exception as es: print('sable :', es)
# aurores et tempêtes solaires : branche « aurores », mise à jour toutes les heures par le workflow Aurores (outils/aurores.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Ta = tempfile.mkdtemp(); Ua = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        ra = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'aurores', Ua, Ta + '/a'], capture_output=True, timeout=180)
        agea = 99
        if ra.returncode == 0 and os.path.exists(Ta + '/a/jour.json'):
            os.makedirs('public/d/aurores', exist_ok=True)
            for fa in os.listdir(Ta + '/a'):
                if fa == 'jour.json' or fa.endswith('.webp'): shutil.copy(f'{Ta}/a/{fa}', 'public/d/aurores/')
            maja = json.load(open(Ta + '/a/jour.json', encoding='utf-8')).get('maj', '')
            agea = (now - dt.datetime.strptime(maja, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'aurores : données du {maja} ({agea:.1f} h)')
        else: print('aurores : pas encore de données')
        # calcul de plus de 2 h : on le relance (pas plus d'une fois par heure)
        if agea > 2:
            qa = subprocess.run(['gh', 'run', 'list', '--workflow', 'aurores.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            La = json.loads(qa.stdout or '[]') if qa.returncode == 0 else None
            reca = La and (La[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(La[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 3600)
            if La is not None and not reca:
                ga = subprocess.run(['gh', 'workflow', 'run', 'aurores.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('aurores : calcul relancé' if ga.returncode == 0 else 'aurores : relance impossible ' + ga.stderr[:200])
    except Exception as ea: print('aurores :', ea)
# vagues et houle : branche « vagues », mise à jour toutes les 6 h par le workflow Vagues (outils/vagues.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tv = tempfile.mkdtemp(); Uv = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rv = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'vagues', Uv, Tv + '/v'], capture_output=True, timeout=180)
        agev = 99
        if rv.returncode == 0 and os.path.exists(Tv + '/v/jour.json'):
            os.makedirs('public/d/vagues', exist_ok=True)
            for fv in os.listdir(Tv + '/v'):
                if fv.endswith(('.json', '.webp')): shutil.copy(f'{Tv}/v/{fv}', 'public/d/vagues/')   # jour.json, spots.json (prévisions des spots), fleches_<zone>.json, cartes
            majv = json.load(open(Tv + '/v/jour.json', encoding='utf-8')).get('maj', '')
            agev = (now - dt.datetime.strptime(majv, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'vagues : données du {majv} ({agev:.0f} h)')
        else: print('vagues : pas encore de données')
        # nouveau run GFS-Wave toutes les 6 h : on relance quand le calcul a plus de 7 h (pas plus d'une fois toutes les 2 h)
        if agev > 7:
            qv = subprocess.run(['gh', 'run', 'list', '--workflow', 'vagues.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lv = json.loads(qv.stdout or '[]') if qv.returncode == 0 else None
            recv = Lv and (Lv[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lv[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 2 * 3600)
            if Lv is not None and not recv:
                gv = subprocess.run(['gh', 'workflow', 'run', 'vagues.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('vagues : calcul relancé' if gv.returncode == 0 else 'vagues : relance impossible ' + gv.stderr[:200])
    except Exception as ev: print('vagues :', ev)
# enneigement de l'hémisphère Nord : branche « neige », mise à jour une fois par jour par le workflow Neige (outils/neige.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tn = tempfile.mkdtemp(); Un = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rn = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'neige', Un, Tn + '/n'], capture_output=True, timeout=180)
        agen = 99
        if rn.returncode == 0 and os.path.exists(Tn + '/n/jour.json'):
            os.makedirs('public/d/neige', exist_ok=True)
            for fn in os.listdir(Tn + '/n'):
                if fn in ('jour.json', 'montagnes.json') or fn.endswith('.webp') or (fn.startswith('FR_') and fn.endswith('.png')): shutil.copy(f'{Tn}/n/{fn}', 'public/d/neige/')   # montagnes.json : stations et grille, lues par la seule page Enneigement ; FR_*.png : valeurs du survol de la carte Montagne (épaisseur, neige à venir, soleil, altitude), jusqu'ici jamais copiées
            majn = json.load(open(Tn + '/n/jour.json', encoding='utf-8')).get('maj', '')
            agen = (now - dt.datetime.strptime(majn, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'neige : données du {majn} ({agen:.0f} h)')
        else: print('neige : pas encore de données')
        # quatre calculs par jour (28/12, Raph) : vers 5 h, 11 h, 17 h et 22 h, heure de Paris. Les tâches programmées de GitHub partent avec des heures de retard :
        # c'est ce passage (toutes les 5 à 10 min) qui lance le calcul dès qu'un créneau est passé et que les données datent d'avant. Un calcul en cours, ou lancé
        # depuis le créneau il y a moins d'1 h 30 (échec, publication en route) : on attend.
        import zoneinfo
        PARn = zoneinfo.ZoneInfo('Europe/Paris'); loc = now.astimezone(PARn)
        creneau = max(c for c in (dt.datetime.combine(loc.date() - dt.timedelta(days=j), dt.time(h), PARn) for j in (0, 1) for h in (5, 11, 17, 22)) if c <= loc)
        if agen * 3600 > (now - creneau).total_seconds():
            qn = subprocess.run(['gh', 'run', 'list', '--workflow', 'neige.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Ln = json.loads(qn.stdout or '[]') if qn.returncode == 0 else None
            crn = dt.datetime.fromisoformat(Ln[0]['createdAt'].replace('Z', '+00:00')) if Ln else None
            recn = Ln and (Ln[0]['status'] in ('queued', 'in_progress', 'waiting') or (crn >= creneau and (now - crn).total_seconds() < 5400))
            if Ln is not None and not recn:
                gn = subprocess.run(['gh', 'workflow', 'run', 'neige.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print(f'neige : calcul de {creneau:%H} h lancé' if gn.returncode == 0 else 'neige : relance impossible ' + gn.stderr[:200])
    except Exception as en: print('neige :', en)
# neige à Noël et au Nouvel An : branche « noel », mise à jour deux fois par jour en saison par le workflow Noël (outils/noel.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tno = tempfile.mkdtemp(); Uno = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rno = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'noel', Uno, Tno + '/n'], capture_output=True, timeout=180)
        ageno = 99
        if rno.returncode == 0 and os.path.exists(Tno + '/n/jour.json'):
            os.makedirs('public/d/noel', exist_ok=True)
            for fno in os.listdir(Tno + '/n'):
                if fno in ('jour.json', 'v.json', 'traits.json') or fno.endswith('.webp'): shutil.copy(f'{Tno}/n/{fno}', 'public/d/noel/')
            if os.path.isdir(Tno + '/n/h'): shutil.copytree(Tno + '/n/h', 'public/d/noel/h', dirs_exist_ok=True)   # évolution par département
            majno = json.load(open(Tno + '/n/jour.json', encoding='utf-8')).get('maj', '')
            ageno = (now - dt.datetime.strptime(majno, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'noel : données du {majno} ({ageno:.0f} h)')
        else: print('noel : pas encore de données')
        # en saison seulement (15 novembre - 2 janvier) : calcul de plus de 14 h, pas plus d'une fois toutes les 3 h
        saison_no = (now.month == 11 and now.day >= 15) or now.month == 12 or (now.month == 1 and now.day <= 2)
        if saison_no and ageno > 14:
            qno = subprocess.run(['gh', 'run', 'list', '--workflow', 'noel.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lno = json.loads(qno.stdout or '[]') if qno.returncode == 0 else None
            recno = Lno and (Lno[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lno[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 3 * 3600)
            if Lno is not None and not recno:
                gno = subprocess.run(['gh', 'workflow', 'run', 'noel.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('noel : calcul relancé' if gno.returncode == 0 else 'noel : relance impossible ' + gno.stderr[:200])
    except Exception as eno: print('noel :', eno)
# rivières, crues et sécheresse : branche « crues », mise à jour toutes les 3 h par le workflow Crues (outils/crues.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tc = tempfile.mkdtemp(); Uc = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rc = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'crues', Uc, Tc + '/c'], capture_output=True, timeout=180)
        agec = 99
        if rc.returncode == 0 and os.path.exists(Tc + '/c/jour.json'):
            os.makedirs('public/d/crues', exist_ok=True)
            for fc in os.listdir(Tc + '/c'):
                if fc == 'jour.json' or fc.endswith('.webp'): shutil.copy(f'{Tc}/c/{fc}', 'public/d/crues/')
            if os.path.isdir(Tc + '/c/st'): shutil.copytree(Tc + '/c/st', 'public/d/crues/st', dirs_exist_ok=True)   # tuiles des stations (focus sur la zone de la ville)
            majc = json.load(open(Tc + '/c/jour.json', encoding='utf-8')).get('maj', '')
            agec = (now - dt.datetime.strptime(majc, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'crues : données du {majc} ({agec:.1f} h)')
        else: print('crues : pas encore de données')
        # calcul de plus de 3 h : on le relance (pas plus d'une fois toutes les 2 h)
        if agec > 3:
            qc = subprocess.run(['gh', 'run', 'list', '--workflow', 'crues.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lc = json.loads(qc.stdout or '[]') if qc.returncode == 0 else None
            recc = Lc and (Lc[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lc[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 2 * 3600)
            if Lc is not None and not recc:
                gc = subprocess.run(['gh', 'workflow', 'run', 'crues.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('crues : calcul relancé' if gc.returncode == 0 else 'crues : relance impossible ' + gc.stderr[:200])
    except Exception as ec: print('crues :', ec)
# pollens : branche « pollens », mise à jour toutes les 6 h par le workflow Pollens (outils/pollens.py) : jour.json, grille.json et les cartes
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tp = tempfile.mkdtemp(); Up = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rp = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'pollens', Up, Tp + '/p'], capture_output=True, timeout=180)
        agep = 99
        if rp.returncode == 0 and os.path.exists(Tp + '/p/jour.json'):
            os.makedirs('public/d/pollens', exist_ok=True)
            for fp in os.listdir(Tp + '/p'):
                if fp in ('jour.json', 'grille.json') or fp.endswith('.webp'): shutil.copy(f'{Tp}/p/{fp}', 'public/d/pollens/')   # grille.json : niveaux autour de la ville choisie
            majp = json.load(open(Tp + '/p/jour.json', encoding='utf-8')).get('maj', '')
            agep = (now - dt.datetime.strptime(majp, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'pollens : données du {majp} ({agep:.0f} h)')
        else: print('pollens : pas encore de données')
        # prévision CAMS renouvelée chaque jour : on relance quand le calcul a plus de 8 h (pas plus d'une fois toutes les 2 h)
        if agep > 8:
            qp = subprocess.run(['gh', 'run', 'list', '--workflow', 'pollens.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lp = json.loads(qp.stdout or '[]') if qp.returncode == 0 else None
            recp = Lp and (Lp[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lp[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 2 * 3600)
            if Lp is not None and not recp:
                gp = subprocess.run(['gh', 'workflow', 'run', 'pollens.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('pollens : calcul relancé' if gp.returncode == 0 else 'pollens : relance impossible ' + gp.stderr[:200])
    except Exception as ep: print('pollens :', ep)
# température de la planète (air, CO₂) : branche « planete », mise à jour une fois par jour par le workflow Planète (outils/planete.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tp = tempfile.mkdtemp(); Up = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rp = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'planete', Up, Tp + '/p'], capture_output=True, timeout=180)
        agep = 99
        if rp.returncode == 0 and os.path.exists(Tp + '/p/jour.json'):
            os.makedirs('public/d/planete', exist_ok=True)
            for fp in os.listdir(Tp + '/p'):
                if fp in ('jour.json', 'grille.json', 'villes.json') or fp.endswith('.webp'): shutil.copy(f'{Tp}/p/{fp}', 'public/d/planete/')   # grille.json, villes.json : écart près de la ville choisie, ERA5 près de chez toi
            majp = json.load(open(Tp + '/p/jour.json', encoding='utf-8')).get('maj', '')
            agep = (now - dt.datetime.strptime(majp, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'planète : données du {majp} ({agep:.0f} h)')
        else: print('planète : pas encore de données')
        # même relance que pour les océans : calcul de plus de 20 h, pas plus d'une fois toutes les 3 h
        if agep > 20:
            qp = subprocess.run(['gh', 'run', 'list', '--workflow', 'planete.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lp = json.loads(qp.stdout or '[]') if qp.returncode == 0 else None
            recp = Lp and (Lp[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lp[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 3 * 3600)
            if Lp is not None and not recp:
                gp = subprocess.run(['gh', 'workflow', 'run', 'planete.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('planète : calcul relancé' if gp.returncode == 0 else 'planète : relance impossible ' + gp.stderr[:200])
    except Exception as ep: print('planète :', ep)
# séismes et volcans : branche « seismes », mise à jour toutes les heures par le workflow Séismes (outils/seismes.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tq = tempfile.mkdtemp(); Uq = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rq = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'seismes', Uq, Tq + '/q'], capture_output=True, timeout=180)
        ageq = 99
        if rq.returncode == 0 and os.path.exists(Tq + '/q/jour.json'):
            os.makedirs('public/d/seismes', exist_ok=True)
            for fq in os.listdir(Tq + '/q'):
                if fq.endswith(('.json', '.webp')): shutil.copy(f'{Tq}/q/{fq}', 'public/d/seismes/')   # jour.json, detail.json et notables.json (page seule), cartes
            majq = json.load(open(Tq + '/q/jour.json', encoding='utf-8')).get('maj', '')
            ageq = (now - dt.datetime.strptime(majq, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'séismes : données du {majq} ({ageq:.1f} h)')
        else: print('séismes : pas encore de données')
        # calcul de plus de 2 h : on le relance (pas plus d'une fois par heure)
        if ageq > 2:
            qq = subprocess.run(['gh', 'run', 'list', '--workflow', 'seismes.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lq = json.loads(qq.stdout or '[]') if qq.returncode == 0 else None
            recq = Lq and (Lq[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lq[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 3600)
            if Lq is not None and not recq:
                gq = subprocess.run(['gh', 'workflow', 'run', 'seismes.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('séismes : calcul relancé' if gq.returncode == 0 else 'séismes : relance impossible ' + gq.stderr[:200])
    except Exception as eq: print('séismes :', eq)
# cyclones tropicaux : branche « cyclones », mise à jour toutes les 3 h par le workflow Cyclones (outils/cyclones.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tcy = tempfile.mkdtemp(); Ucy = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rcy = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'cyclones', Ucy, Tcy + '/c'], capture_output=True, timeout=180)
        agecy = 99
        if rcy.returncode == 0 and os.path.exists(Tcy + '/c/jour.json'):
            os.makedirs('public/d/cyclones', exist_ok=True)
            for fcy in os.listdir(Tcy + '/c'):
                if fcy == 'jour.json' or fcy.endswith('.webp'): shutil.copy(f'{Tcy}/c/{fcy}', 'public/d/cyclones/')
            majcy = json.load(open(Tcy + '/c/jour.json', encoding='utf-8')).get('maj', '')
            agecy = (now - dt.datetime.strptime(majcy, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'cyclones : données du {majcy} ({agecy:.1f} h)')
        else: print('cyclones : pas encore de données')
        # calcul de plus de 6 h : on le relance (pas plus d'une fois toutes les 2 h)
        if agecy > 6:
            qcy = subprocess.run(['gh', 'run', 'list', '--workflow', 'cyclones.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lcy = json.loads(qcy.stdout or '[]') if qcy.returncode == 0 else None
            reccy = Lcy and (Lcy[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lcy[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 2 * 3600)
            if Lcy is not None and not reccy:
                gcy = subprocess.run(['gh', 'workflow', 'run', 'cyclones.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('cyclones : calcul relancé' if gcy.returncode == 0 else 'cyclones : relance impossible ' + gcy.stderr[:200])
    except Exception as ecy: print('cyclones :', ecy)
# feux de forêt : branche « feux », mise à jour toutes les 6 h par le workflow Feux (outils/feux.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    try:
        Tf = tempfile.mkdtemp(); Uf = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
        rf_ = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', 'feux', Uf, Tf + '/f'], capture_output=True, timeout=180)
        agef = 99
        if rf_.returncode == 0 and os.path.exists(Tf + '/f/jour.json'):
            os.makedirs('public/d/feux', exist_ok=True)
            for ff in os.listdir(Tf + '/f'):
                if ff.endswith(('.json', '.webp')): shutil.copy(f'{Tf}/f/{ff}', 'public/d/feux/')   # jour.json, zone_danger.json, cartes
            shutil.rmtree('public/d/feux/zones', ignore_errors=True)
            if os.path.isdir(Tf + '/f/zones'): shutil.copytree(Tf + '/f/zones', 'public/d/feux/zones')   # points chauds par case de 5° (feux près de la ville)
            majf = json.load(open(Tf + '/f/jour.json', encoding='utf-8')).get('maj', '')
            agef = (now - dt.datetime.strptime(majf, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
            print(f'feux : données du {majf} ({agef:.0f} h)')
        else: print('feux : pas encore de données')
        # calcul de plus de 8 h (prévu toutes les 6 h) : on le relance, pas plus d'une fois toutes les 3 h
        if agef > 8:
            qf = subprocess.run(['gh', 'run', 'list', '--workflow', 'feux.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lf = json.loads(qf.stdout or '[]') if qf.returncode == 0 else None
            recf = Lf and (Lf[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lf[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 3 * 3600)
            if Lf is not None and not recf:
                gf = subprocess.run(['gh', 'workflow', 'run', 'feux.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('feux : calcul relancé' if gf.returncode == 0 else 'feux : relance impossible ' + gf.stderr[:200])
    except Exception as ef: print('feux :', ef)
# marées et ciel de nuit : branches « marees » et « ciel », mises à jour une fois par jour par le workflow Marées et ciel de nuit (outils/marees.py, outils/ciel.py)
if os.environ.get('GH_TOKEN') and os.environ.get('GITHUB_REPOSITORY'):
    import subprocess, tempfile
    agemc = 0
    for bmc in ('marees', 'ciel'):
        try:
            Tmc = tempfile.mkdtemp(); Umc = f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}"
            rmc = subprocess.run(['git', 'clone', '-q', '--depth', '1', '-b', bmc, Umc, Tmc + '/m'], capture_output=True, timeout=180)
            a_ = 99
            if rmc.returncode == 0 and os.path.exists(Tmc + '/m/jour.json'):
                os.makedirs(f'public/d/{bmc}', exist_ok=True)
                for fmc in os.listdir(Tmc + '/m'):
                    if fmc in ('jour.json', 'nuit.json', 'astres.json') or fmc.endswith('.webp'): shutil.copy(f'{Tmc}/m/{fmc}', f'public/d/{bmc}/')   # nuit.json, astres.json : nuages heure par heure, Station spatiale, éclipses et étoiles du Ciel de nuit (calculs pour la ville choisie)
                if bmc == 'marees' and os.path.isdir(Tmc + '/m/ports'): shutil.copytree(Tmc + '/m/ports', 'public/d/marees/ports', dirs_exist_ok=True)   # marées : détail de chaque port (8 jours), lu par la page à la demande
                majmc = json.load(open(Tmc + '/m/jour.json', encoding='utf-8')).get('maj', '')
                a_ = (now - dt.datetime.strptime(majmc, '%Y-%m-%dT%H:%MZ').replace(tzinfo=dt.timezone.utc)).total_seconds() / 3600
                print(f'{bmc} : données du {majmc} ({a_:.0f} h)')
            else: print(f'{bmc} : pas encore de données')
            agemc = max(agemc, a_)
        except Exception as emc: print(bmc, ':', emc)
    try:
        # calcul de plus de 20 h : on le relance (pas plus d'une fois toutes les 3 h)
        if agemc > 20:
            qmc = subprocess.run(['gh', 'run', 'list', '--workflow', 'marees-ciel.yml', '--limit', '1', '--json', 'status,createdAt', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
            Lmc = json.loads(qmc.stdout or '[]') if qmc.returncode == 0 else None
            recmc = Lmc and (Lmc[0]['status'] in ('queued', 'in_progress', 'waiting') or (now - dt.datetime.fromisoformat(Lmc[0]['createdAt'].replace('Z', '+00:00'))).total_seconds() < 3 * 3600)
            if Lmc is not None and not recmc:
                gmc = subprocess.run(['gh', 'workflow', 'run', 'marees-ciel.yml', '--ref', 'main', '--repo', os.environ['GITHUB_REPOSITORY']], capture_output=True, text=True, timeout=60)
                print('marées et ciel : calcul relancé' if gmc.returncode == 0 else 'marées et ciel : relance impossible ' + gmc.stderr[:200])
    except Exception as emc: print('marées et ciel :', emc)
print('site assemblé', len(os.listdir('public/d')), 'fichiers de données')
