"""Essais hors ligne du circuit radar direct (outils/radar_direct.py) : faux Météo-France (outils/faux_meteofrance.py), faux R2 (moto),
branche radar dans un dépôt git local. Ne touche à rien en ligne.

  python outils/radar_direct_test.py --essai <copie de la branche essai> unitaires
  python outils/radar_direct_test.py --essai <copie de la branche essai> scenario <nom> [minutes]
      nom : charge (ancien circuit qui envoie 63 Mo vers R2 en boucle avec un radar plus vieux, et publie la branche radar),
            pannes (Météo-France : 500, 429, réponse qui traîne, image en retard, image manquante),
            relais (run suivant lancé au bout de 240 s, qui démarre 40 s plus tard comme un nouveau runner ; arrêt forcé à 600 s),
            reel (cadence réelle : une image toutes les 5 min, délai 2 à 3 min 20 : nombre de requêtes par image),
            relais_perdu (relais « lancé » à 60 s mais aucun run ne vient : relance au bout de 5 min, arrêt propre à 480 s).
Dépendances : numpy h5py pyproj pillow opencv-python-headless requests boto3 "moto[server]".
Mesure : pour chaque image, heure de sortie chez le faux Météo-France (connue exactement) -> première fois vue sur le faux R2 (lu toutes les 0,25 s)."""
import json, os, random, shutil, signal, subprocess, sys, tempfile, threading, time
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
PY = sys.executable

def arg(n, d=None):
    return sys.argv[sys.argv.index(n) + 1] if n in sys.argv else d
ESSAI = arg('--essai', os.environ.get('ESSAI_DIR', ''))

def moto():
    from moto.server import ThreadedMotoServer
    import socket
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    m = ThreadedMotoServer(port=port, verbose=False); m.start()
    os.environ.update(AWS_ACCESS_KEY_ID='essai', AWS_SECRET_ACCESS_KEY='essai')
    env = dict(R2_ENDPOINT=f'http://127.0.0.1:{port}', R2_ACCESS_KEY_ID='essai', R2_SECRET_ACCESS_KEY='essai', R2_BUCKET='embellie', R2_ACCOUNT_ID='essai')
    os.environ.update(env)
    import boto3, r2
    boto3.client('s3', endpoint_url=env['R2_ENDPOINT'], region_name='us-east-1').create_bucket(Bucket='embellie'); c = r2.client()
    return m, c, env

# ---------------------------------------------------------------- unitaires
def unitaires():
    import r2, radar_direct as RD
    ok = lambda c, m: print(('ok   ' if c else 'ÉCHEC ') + m) or c
    res = []
    m, c, env = moto(); B = 'embellie'
    rad = lambda t: json.dumps({'t': [f'2026-12-18T15:{x:02d}Z' for x in range(0, t + 1, 5)], 'obs': t // 5 + 1, 'i': ['x'] * (t // 5 + 1)}).encode()
    res.append(ok(r2.t_donnee(rad(35)) == '2026-12-18T15:35Z', 't_donnee radar.json : dernière image observée'))
    res.append(ok(r2.t_donnee(b'{"t":"2026-12-18T15:35Z","pas":5}') == '2026-12-18T15:35Z', 't_donnee pluie1h.json'))
    res.append(ok(r2.envoie_si_plus_recent(c, B, 'd/radar.json', rad(35))[0], 'premier envoi (absent en ligne : If-None-Match *)'))
    res.append(ok(not r2.envoie_si_plus_recent(c, B, 'd/radar.json', rad(30))[0], 'plus vieux que l’en ligne : pas envoyé'))
    res.append(ok(not r2.envoie_si_plus_recent(c, B, 'd/radar.json', rad(35))[0], 'même heure : pas envoyé'))
    res.append(ok(r2.envoie_si_plus_recent(c, B, 'd/radar.json', rad(40))[0], 'plus récent : envoyé'))
    h = c.head_object(Bucket=B, Key='d/radar.json')
    res.append(ok(h['CacheControl'] == r2.CACHE_PROTEGES and h['Metadata'].get('t') == '2026-12-18T15:40Z', f'en-têtes : {h["CacheControl"]}, t={h["Metadata"].get("t")}'))
    # objet ancien sans métadonnée : heure lue dans les 4 premiers ko
    c.put_object(Bucket=B, Key='d/pluie1h.json', Body=b'{"t":"2026-12-18T15:45Z","pas":5,"b64":"' + b'A' * 20000 + b'"}')
    res.append(ok(not r2.envoie_si_plus_recent(c, B, 'd/pluie1h.json', b'{"t":"2026-12-18T15:40Z"}')[0], 'sans métadonnée : début du fichier lu, plus vieux pas envoyé'))
    # course : l'autre circuit écrit entre notre lecture et notre envoi -> 412, on recompare et on n'écrase pas plus récent
    vrai = r2.en_ligne; n = {'k': 0}
    def en_ligne_puis_course(s3, Bk, p):
        r = vrai(s3, Bk, p)
        if n['k'] == 0: n['k'] = 1; s3.put_object(Bucket=Bk, Key=p, Body=rad(55), Metadata={'t': '2026-12-18T15:55Z'})
        return r
    r2.en_ligne = en_ligne_puis_course
    e = r2.envoie_si_plus_recent(c, B, 'd/radar.json', rad(50)); r2.en_ligne = vrai
    res.append(ok(not e[0] and r2.t_donnee(c.get_object(Bucket=B, Key='d/radar.json')['Body'].read()) == '2026-12-18T15:55Z',
                  'course avec l’autre circuit : 412, recomparé, le plus récent (15:55) reste en ligne'))
    # r2.py public (ancien circuit) avec un radar plus vieux : tout part sauf radar/pluie1h
    d = tempfile.mkdtemp(); os.makedirs(f'{d}/d')
    for f, b in (('index.html', b'<div id="app"></div>'), ('app.js', b'1'), ('preact.js', b'1'), ('carte.js', b'1'), ('site.css', b'1'),
                 ('d/previsions.json', b'{}'), ('d/radar.json', rad(45)), ('d/pluie1h.json', b'{"t":"2026-12-18T15:20Z"}'), ('d/obs.json', b'{"t":"x"}')):
        open(f'{d}/{f}', 'wb').write(b)
    r = subprocess.run([PY, f'{ICI}/r2.py', d], capture_output=True, text=True, env={**os.environ, **env})
    res.append(ok(r.returncode == 0 and 'd/radar.json pas envoyé' in r.stdout and r2.t_donnee(c.get_object(Bucket=B, Key='d/radar.json')['Body'].read()) == '2026-12-18T15:55Z'
                  and c.head_object(Bucket=B, Key='d/obs.json')['ContentLength'] == 9, 'r2.py public : radar plus vieux gardé hors ligne, le reste envoyé'))
    open(f'{d}/d/radar.json', 'wb').write(rad(55).replace(b'15:55', b'16:00') + b' ')
    r = subprocess.run([PY, f'{ICI}/r2.py', 'fichiers', d, 'd/radar.json'], capture_output=True, text=True, env={**os.environ, **env})
    res.append(ok('envoyé' in r.stdout and r2.t_donnee(c.get_object(Bucket=B, Key='d/radar.json')['Body'].read()) == '2026-12-18T16:00Z', 'r2.py fichiers : plus récent envoyé'))
    # décisions du garde
    now = time.time(); I = RD.iso
    D = RD.decision
    res.append(ok(D(None, None, now)[0], 'garde : pas de bail -> lancer'))
    res.append(ok(not D({'run': 1, 'debut': I(now - 600), 'battement': I(now - 20), 'image': I(now - 200), 'mf_ok': I(now - 10)}, None, now)[0], 'garde : boucle vivante -> rien'))
    res.append(ok(D({'run': 1, 'debut': I(now - 600), 'battement': I(now - 400)}, None, now)[0], 'garde : battement vieux de 400 s -> lancer'))
    res.append(ok(not D({'run': 1, 'battement': I(now - 400)}, {'run': 2, 't': I(now - 60)}, now)[0], 'garde : lancement réservé il y a 60 s -> rien (pas de doublon)'))
    res.append(ok(D({'run': 1, 'debut': I(now - 5.8 * 3600), 'battement': I(now - 5)}, None, now)[0], 'garde : boucle à 5 h 48 sans relais -> lancer'))
    res.append(ok(not D({'run': 1, 'debut': I(now - 5.6 * 3600), 'battement': I(now - 5), 'relais': I(now - 120)}, None, now)[0], 'garde : relais lancé il y a 2 min -> rien'))
    res.append(ok(D({'run': 1, 'debut': I(now - 7200), 'battement': I(now - 5), 'image': I(now - 3600), 'mf_ok': I(now - 30)}, None, now)[0], 'garde : boucle bloquée (Météo-France répond, image d’il y a 1 h) -> lancer'))
    res.append(ok(not D({'run': 1, 'debut': I(now - 7200), 'battement': I(now - 5), 'image': I(now - 3600), 'mf_ok': I(now - 3000)}, None, now)[0], 'garde : Météo-France muet depuis 50 min -> rien (une autre boucle n’y changerait rien)'))
    res.append(ok(D(None, None, now, relais='123')[0], 'garde : relais demandé -> lancer'))
    # etat (radar.yml) et garde par l'adresse publique : petit serveur qui sert le bail
    import http.server
    bail = {'run': 1, 'debut': I(now - 600), 'battement': I(now - 10), 'image': I(now - 240), 'mf_ok': I(now - 10)}
    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_GET(self):
            b = json.dumps(bail).encode() if self.path.startswith('/_r2/radar-direct.json?r=') else b''
            self.send_response(200 if b else 404); self.end_headers(); self.wfile.write(b)
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=s.serve_forever, daemon=True).start()
    out = tempfile.mktemp(); e2 = {**os.environ, 'R2_DOMAINE': f'http://127.0.0.1:{s.server_address[1]}', 'GITHUB_OUTPUT': out}
    subprocess.run([PY, f'{ICI}/radar_direct.py', 'etat'], env=e2, capture_output=True); o = open(out).read()
    res.append(ok('vivant=1' in o and 'lancer=0' in o, f'etat (radar.yml), boucle vivante : {o.split()}'))
    bail['image'] = I(now - 1500); os.remove(out)
    subprocess.run([PY, f'{ICI}/radar_direct.py', 'etat'], env=e2, capture_output=True); o = open(out).read()
    res.append(ok('vivant=0' in o, f'etat, dernière image de 25 min : radar.yml refait le radar ({o.split()})'))
    bail['battement'] = I(now - 1000); os.remove(out)
    subprocess.run([PY, f'{ICI}/radar_direct.py', 'garde'], env=e2, capture_output=True); o = open(out).read()
    res.append(ok('lancer=1' in o, 'garde public, boucle arrêtée -> lancer'))
    os.remove(out); subprocess.run([PY, f'{ICI}/radar_direct.py', 'garde', '--reserver'], env={**e2, **env, 'GITHUB_RUN_ID': '77'}, capture_output=True)
    os.remove(out); r = subprocess.run([PY, f'{ICI}/radar_direct.py', 'garde', '--reserver'], env={**e2, **env, 'GITHUB_RUN_ID': '78'}, capture_output=True, text=True); o = open(out).read()
    res.append(ok('lancer=0' in o, 'deux gardes de suite, rien qui tourne : un seul lancement (réservation)'))
    m.stop(); s.shutdown()
    print(f'{sum(res)}/{len(res)} essais unitaires réussis'); return all(res)

# ---------------------------------------------------------------- scénarios
LANCE = r'''
import os, sys, time
sys.path.insert(0, os.path.join(os.getcwd(), 'outils'))
import r2, radar_direct
DEBIT = float(os.environ.get('ESSAI_DEBIT', '3e6'))      # R2 « lent » : 3 Mo/s, et radar.json compté pour 8 Mo comme en vrai
_c = r2.client
def client(*a, **k):
    c = _c(*a, **k); put = c.put_object
    def lent(**k):
        n = len(k.get('Body') or b''); n = max(n, 8e6) if k.get('Key') == 'd/radar.json' else n
        time.sleep(n / DEBIT); return put(**k)
    c.put_object = lent; return c
r2.client = client
sys.exit(radar_direct.Boucle().tourne())
'''
RELAIS = r'''
import os, subprocess, sys, time
W = sys.argv[1]; n = sys.argv[2]
# nouveau runner : ~40 s de mise en route, état repris de la branche radar (git archive), comme radar-direct.yml
pid = os.fork()
if pid: sys.exit(0)
os.setsid(); n0 = os.open(os.devnull, os.O_RDWR); [os.dup2(n0, k) for k in (0, 1, 2)]; time.sleep(40)
d = f'{W}/run{n}'; os.makedirs(f'{d}/radar', exist_ok=True)
subprocess.run(f'git init -q {d} && cd {d} && ln -s {W}/outils outils && ln -s {W}/site site && git --git-dir={W}/distant.git archive radar | tar -x -C {d}/radar', shell=True)
env = {**os.environ, 'GITHUB_RUN_ID': f'run{n}', 'RADAR_DIR': f'{d}/radar', 'RD_RELAIS_S': '99999', 'RD_DUREE_MAX_S': '99999'}
o = open(f'{W}/boucle_run{n}.log', 'w')
subprocess.Popen([sys.executable, f'{W}/lance.py'], cwd=d, env=env, stdout=o, stderr=subprocess.STDOUT)
'''

def scenario(nom, minutes):
    import faux_meteofrance as F, r2
    P = 300 if nom == 'reel' else 120
    W = tempfile.mkdtemp(prefix=f'rd-{nom}-'); print('dossier', W, flush=True)
    os.makedirs(f'{W}/outils'); os.makedirs(f'{W}/site'); os.makedirs(f'{W}/radar')
    for f in ('radar_direct.py', 'r2.py', 'branche_radar.py', 'faux_meteofrance.py'): shutil.copy(f'{ICI}/{f}', f'{W}/outils/')
    for f in ('radar.py', 'mouvement.py'): shutil.copy(f'{ESSAI}/outils/{f}', f'{W}/outils/')
    shutil.copy(f'{ESSAI}/site/communes.json', f'{W}/site/'); open(f'{W}/lance.py', 'w').write(LANCE); open(f'{W}/relais.py', 'w').write(RELAIS)
    subprocess.run(f'git init -q {W} && git init -q --bare {W}/distant.git', shell=True)
    m, c, env = moto()
    rnd = random.Random(nom)
    t0 = time.time()
    if nom == 'reel': delai = lambda T: 120 + (int(T) * 7919 % 80)               # 2 min à 3 min 20
    else: delai = lambda T: 30 + (int(T) * 7919 % 31)                             # 30 à 60 s
    manquantes, pannes = set(), []
    if nom == 'pannes':
        base = int(t0 // P) * P; tard, tard2, manq = base + 3 * P, base + 8 * P, base + 5 * P; manquantes = {manq}
        d0 = delai; delai = lambda T: 110 if T == tard else 200 if T == tard2 else d0(T)   # une image en retard (1 min 50), une très en retard (3 min 20, après la suivante)
        pannes = [(t0 + 150, t0 + 210, 500), (t0 + 400, t0 + 430, 429), (t0 + 640, t0 + 642, 'lent'), (t0 + 900, t0 + 940, 500)]
        print(f'images en retard {time.strftime("%H:%M", time.gmtime(tard))} et {time.strftime("%H:%M", time.gmtime(tard2))}, manquante {time.strftime("%H:%M", time.gmtime(manq))}', flush=True)
    cal = F.Calendrier(P, delai, manquantes, pannes); S = F.Serveur(cal, gz=(nom == 'pannes'), conditionnel=(nom != 'pannes'))
    # historique (12 images) : ce que la branche radar donnerait au démarrage
    sys.path.insert(0, f'{W}/outils'); os.environ['RADAR_DIR'] = f'{W}/radar'
    import importlib, radar as R; importlib.reload(R)
    pub = cal.publiees_a(time.time())
    for T in pub[-13:-1]:
        t, w, _ = R.image(cal.octets(T)); open(f'{W}/radar/{t:%Y%m%d%H%M}.webp', 'wb').write(w)
    # R2 de départ : un radar.json plus vieux (ce que l'ancien circuit avait mis)
    vieux = json.dumps({'t': ['2026-01-01T00:00Z'], 'obs': 1, 'i': []}).encode(); r2.envoie_si_plus_recent(c, 'embellie', 'd/radar.json', vieux)
    E = {**os.environ, **env, 'RD_MF_BASE': S.base, 'METEOFRANCE_CLE': 'cle-essai', 'RADAR_DIR': f'{W}/radar', 'RD_DISTANT': f'{W}/distant.git',
         'RD_ALERTES_CMD': f'echo alertes >> {W}/alertes.txt', 'RD_JOURNAL': f'{W}/journal.jsonl', 'RD_PERIODE': str(P),
         'RD_DELAI_DEFAUT': '150' if nom == 'reel' else '45', 'GITHUB_RUN_ID': 'run1', 'PYTHONUNBUFFERED': '1', 'RD_DEBUG': '1'}
    if nom == 'relais_perdu': E.update(RD_RELAIS_S='60', RD_DUREE_MAX_S='480', RD_RELAIS_CMD=f'echo relais >> {W}/relais.txt')   # lancement « réussi » mais aucun run ne vient
    if nom == 'relais': E.update(RD_RELAIS_S='240', RD_DUREE_MAX_S='600', RD_RELAIS_CMD=f'{PY} {W}/relais.py {W} 2')
    # suivi de R2 : première fois que chaque image est en ligne ; jamais de retour en arrière
    vu, recul, bails, arret = {}, [], [], threading.Event()
    def suivi():
        der = ''; br = None
        while not arret.is_set():
            try:
                t = c.head_object(Bucket='embellie', Key='d/radar.json')['Metadata'].get('t', '')
                if t < der: recul.append((time.time(), der, t))
                der = max(der, t); vu.setdefault(t, time.time())
                b = json.loads(c.get_object(Bucket='embellie', Key='_r2/radar-direct.json')['Body'].read())['run']
                if b != br: bails.append((time.time(), b)); br = b
            except Exception: pass
            time.sleep(.25)
    threading.Thread(target=suivi, daemon=True).start()
    # ancien circuit chargé : 63 Mo vers R2 à chaque passage (fichiers changés), radar plus vieux, et la branche radar (fichiers « autres »)
    anc = []
    def ancien():
        A = f'{W}/ancien'; os.makedirs(f'{A}/public/d/gros', exist_ok=True); os.makedirs(f'{A}/obs', exist_ok=True)
        for f, b in (('index.html', b'<div id="app"></div>'), ('app.js', b'1'), ('preact.js', b'1'), ('carte.js', b'1'), ('site.css', b'1'), ('d/previsions.json', b'{}')):
            open(f'{A}/public/{f}', 'wb').write(b)
        subprocess.run(f'git init -q {A}/depot', shell=True); k = 0
        while not arret.is_set():
            k += 1
            for i in range(63): open(f'{A}/public/d/gros/{i}.bin', 'wb').write(os.urandom(1_000_000))
            vieux_r = cal.publiees_a(time.time() - 600)[-1]   # radar de l'ancien circuit : 10 min de retard
            open(f'{A}/public/d/radar.json', 'w').write(json.dumps({'t': [time.strftime('%Y-%m-%dT%H:%MZ', time.gmtime(vieux_r))], 'obs': 1, 'i': ['x']}))
            open(f'{A}/public/d/pluie1h.json', 'w').write(json.dumps({'t': time.strftime('%Y-%m-%dT%H:%MZ', time.gmtime(vieux_r)), 'b64': ''}))
            open(f'{A}/obs/obs.json', 'w').write(json.dumps({'t': k}))
            a = time.time(); r = subprocess.run([PY, f'{W}/outils/r2.py', f'{A}/public'], capture_output=True, text=True, env=E)
            b = subprocess.run([PY, f'{W}/outils/branche_radar.py', f'{A}/obs', 'autres', f'{W}/distant.git'], capture_output=True, text=True, cwd=f'{A}/depot')
            anc.append((a, time.time(), r.stdout.strip().splitlines()[-1:] + [l for l in r.stdout.splitlines() if 'radar.json' in l], b.stdout.strip()))
            arret.wait(15)      # un passage toutes les ~20 s (en vrai : toutes les 5 min) : 15 fois plus chargé que la réalité
    if nom == 'charge': threading.Thread(target=ancien, daemon=True).start()
    debut = time.time(); o = open(f'{W}/boucle_run1.log', 'w')
    p = subprocess.Popen([PY, f'{W}/lance.py'], cwd=W, env=E, stdout=o, stderr=subprocess.STDOUT)
    time.sleep(minutes * 60)
    arret.set(); p.send_signal(signal.SIGINT); subprocess.run(f'pkill -INT -f "{W}/lance.py" || true', shell=True); time.sleep(3); S.arrete()
    json.dump(S.journal, open(f'{W}/journal_mf.json', 'w'))
    # ---- bilan
    J = [json.loads(l) for l in open(f'{W}/journal.jsonl')] if os.path.exists(f'{W}/journal.jsonl') else []
    print(f'\n=== scénario {nom} : {minutes} min, période {P} s ===')
    pret = min((j for j in [bails[0][0]] if bails), default=debut + 60)
    lignes, R_ = [], []
    for T in sorted(cal.publiees):
        pt = cal.publiees[T]
        if pt < pret or T in manquantes: continue
        k = time.strftime('%Y-%m-%dT%H:%MZ', time.gmtime(T)); v = vu.get(k)
        for a_, b_, c_ in cal.pannes:          # Météo-France en panne quand l'image sort (ou moins de 10 s après, un pas d'essai) et pas vue avant : disponible à la fin
            if a_ - 10 <= pt < b_ and (v is None or v > a_): pt = b_
        if v is None: lignes.append(f'  image {k[11:16]} sortie {time.strftime("%H:%M:%S", time.gmtime(pt))} : jamais vue seule sur R2 (une plus récente l’a suivie de près ?)'); continue
        R_.append(v - pt); lignes.append(f'  image {k[11:16]} sortie {time.strftime("%H:%M:%S", time.gmtime(pt))} -> R2 {time.strftime("%H:%M:%S", time.gmtime(v))} : {v - pt:5.1f} s')
    print('\n'.join(lignes))
    if R_: print(f'retard sortie -> R2 : médian {sorted(R_)[len(R_) // 2]:.1f} s, max {max(R_):.1f} s, {sum(r < 60 for r in R_)}/{len(R_)} sous 1 min')
    req = [x for x in S.journal if x[1].endswith('/produit') and x[0] >= pret]
    n_im = max(1, len([T for T in cal.publiees if cal.publiees[T] >= pret]))
    print(f'requêtes « dernière image » : {len(req)} pour {n_im} images ({len(req) / n_im:.1f} par image ; codes {sorted(set(x[2] for x in req))}) ; paquets : {sum(x[1].endswith("/paquet") for x in S.journal)}')
    print(f'retours en arrière sur R2 : {len(recul)} {recul[:3]}')
    print('bail :', [(time.strftime('%H:%M:%S', time.gmtime(t)), b) for t, b in bails])
    if anc: print(f'ancien circuit : {len(anc)} passages ; ex. : {anc[-1][2]} ; branche : {anc[-1][3]}')
    lst = subprocess.run(f'git --git-dir={W}/distant.git ls-tree --name-only radar', shell=True, capture_output=True, text=True).stdout.split()
    print(f'branche radar : {sum(x.endswith(".webp") for x in lst)} images, ' + ', '.join(x for x in lst if not x.endswith('.webp')))
    if os.path.exists(f'{W}/relais.txt'): print('relais lancés :', len(open(f'{W}/relais.txt').read().split()))
    print('alertes lancées :', len(open(f'{W}/alertes.txt').read().split()) if os.path.exists(f'{W}/alertes.txt') else 0)
    for f in sorted(x for x in os.listdir(W) if x.startswith('boucle_')):
        L = [l for l in open(f'{W}/{f}').read().splitlines() if ' requête ' not in l]
        print(f'--- {f} : lignes marquantes'); print('\n'.join('  ' + l for l in L if any(k in l for k in ('::warning', '::error', 'relais', 'manquante', 'retard', 'démarrage', 'arrêt', 'fin :', 'circuit radar direct :', 'Traceback', 'Error')))[:6000])
    m.stop()
    ok = not recul and R_ and max(R_) < 60
    print('RÉSULTAT :', 'OK' if ok else 'À REVOIR'); return ok

if __name__ == '__main__':
    if not ESSAI or not os.path.exists(f'{ESSAI}/outils/radar.py'): sys.exit('--essai <copie de la branche essai> (outils/radar.py, site/communes.json) manquant')
    sys.path.insert(0, f'{ESSAI}/outils')
    if 'unitaires' in sys.argv: sys.exit(0 if unitaires() else 1)
    if 'scenario' in sys.argv:
        i = sys.argv.index('scenario'); nom = sys.argv[i + 1]; mn = float(sys.argv[i + 2]) if len(sys.argv) > i + 2 and sys.argv[i + 2][0].isdigit() else 12
        sys.exit(0 if scenario(nom, mn) else 1)
    print(__doc__)
