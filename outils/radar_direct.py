"""Circuit radar direct : l'image radar de Météo-France sur Cloudflare R2 moins d'une minute après sa sortie, quoi que fasse le reste.

Lancé par .github/workflows/radar-direct.yml (job longue durée, à part de radar.yml). Trois commandes :

  python outils/radar_direct.py boucle    la boucle (≈ 5 h 30, puis relais par un nouveau run) ;
  python outils/radar_direct.py garde     faut-il lancer une boucle ? (job « garde » du workflow, et radar.yml) -> lancer=1|0 dans $GITHUB_OUTPUT ;
  python outils/radar_direct.py etat      la boucle est-elle vivante et à jour ? (radar.yml : s'il faut faire le radar lui-même) -> vivant=1|0, lancer=1|0.

Boucle :
- reprend l'état (images des 4 dernières heures) depuis la branche radar (étape du workflow) et le radar.json de R2, comble les trous avec le paquet ;
- demande la dernière lame d'eau à Météo-France (API Ciblée Radar, la même que radar.py) seulement quand une image peut être sortie :
  à partir de « heure de l'image suivante + délai de publication le plus court observé - 20 s », toutes les 10 s jusqu'à ce qu'elle arrive ;
  au-delà de 5 min de retard sur le délai habituel, toutes les 30 s ; avant, aucune requête (≈ 4 à 6 requêtes par image, 1 200 à 1 800 par jour) ;
- nouvelle image : radar.py (image, radar.json avec le mouvement, pluie dans l'heure) en ne refaisant que le nouveau (index de la grille
  gardé en mémoire, mouvement en cache) ; radar.json part vers R2 pendant que la pluie dans l'heure se calcule, puis pluie1h.json ;
  envoi avec la garde de outils/r2.py (jamais plus vieux que ce qui est en ligne) ;
- ensuite, sans retenir l'image : branche radar (fichiers du radar seulement, outils/branche_radar.py), puis les alertes (alertes.yml) ;
- journal : pour chaque image, heure de l'image, sortie chez Météo-France (entre deux essais), détection, arrivée sur R2, retards ;
  alerte (::warning::) si une image manque, si Météo-France est en retard, ou si une image arrive sur R2 plus d'une minute après sa sortie ;
- bail dans R2 (_r2/radar-direct.json, lisible en public) : run, début, battement (≤ 30 s), dernière image, dernier envoi.
  Le plus récent des runs vivants garde la main : un run plus ancien qui voit un bail plus récent s'arrête (relais, doublon) ;
- relais : à 5 h 30, lance le run suivant (gh workflow run … -f relais=<run>) et continue jusqu'à ce qu'il prenne la main (2 à 3 min) ;
  à 5 h 48 au plus tard, s'arrête de lui-même (la limite de GitHub est 6 h).

Variables : METEOFRANCE_CLE ; R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (R2_ENDPOINT pour les essais) ; R2_DOMAINE (lecture
publique du bail) ; RADAR_DIR (défaut radar) ; GH_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID ; réglages et essais : RD_* (voir REGLAGES)."""
import collections, datetime as dt, gzip, io, json, os, shutil, statistics, subprocess, sys, threading, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

E = os.environ.get
REGLAGES = dict(
    PERIODE=float(E('RD_PERIODE', 300)),            # une image toutes les 5 min
    POLL_RAPIDE=float(E('RD_POLL_RAPIDE', 10)),     # pendant la fenêtre où l'image peut sortir
    POLL_LENT=float(E('RD_POLL_LENT', 30)),         # Météo-France en retard
    AVANCE=float(E('RD_AVANCE', 20)),               # on commence à regarder 20 s avant le délai le plus court observé
    DELAI_DEFAUT=float(E('RD_DELAI_DEFAUT', 150)),  # délai de publication supposé tant qu'on n'en a pas mesuré (2 min 30)
    BATTEMENT=float(E('RD_BATTEMENT', 30)),         # bail réécrit au moins toutes les 30 s
    MORT=float(E('RD_MORT', 150)),                  # bail plus vieux : boucle considérée arrêtée
    RELAIS=float(E('RD_RELAIS_S', 5.5 * 3600)),     # relais lancé au bout de 5 h 30
    DUREE_MAX=float(E('RD_DUREE_MAX_S', 5.8 * 3600)),  # arrêt au plus tard à 5 h 48 (timeout du job : 355 min)
    RESERVE=float(E('RD_RESERVE_S', 480)),          # lancement réservé par un garde : pas d'autre lancement pendant 8 min
)
G = lambda k: REGLAGES[k]
MF = E('RD_MF_BASE', 'https://public-api.meteofrance.fr/public')
BAIL, RESERVE = '_r2/radar-direct.json', '_r2/radar-direct-reserve.json'
RUN = E('GITHUB_RUN_ID') or f'local-{os.getpid()}'
iso = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
hms = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime('%H:%M:%S')
hm = lambda t: dt.datetime.fromtimestamp(t, dt.timezone.utc).strftime('%H:%M')
def de_iso(s):
    try: return dt.datetime.fromisoformat(str(s).replace('Z', '+00:00')).timestamp()
    except Exception: return 0.
def log(*a): print(time.strftime('%H:%M:%S', time.gmtime()), *a, flush=True)

# ---------- bail (qui fait tourner le circuit) ----------
def r2_actif(): return all(E(k) for k in ('R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY')) and (E('R2_ACCOUNT_ID') or E('R2_ENDPOINT'))

def lit_s3(s3, B, k):
    try: return json.loads(s3.get_object(Bucket=B, Key=k)['Body'].read())
    except Exception: return None

def ecrit_s3(s3, B, k, o):
    s3.put_object(Bucket=B, Key=k, Body=json.dumps(o, separators=(',', ':')).encode(), ContentType='application/json', CacheControl='no-store')

def lit_public(k):
    """lecture par l'adresse publique, sans cache (paramètre qui change), sans dépendance (garde de radar.yml)."""
    import urllib.request
    d = (E('R2_DOMAINE') or 'https://donnees.embelliemeteo.com').rstrip('/')
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(f'{d}/{k}?r={time.time():.0f}', headers={'Cache-Control': 'no-cache'}), timeout=10).read())
    except Exception: return None

def decision(bail, reserve, now, relais=''):
    """-> (lancer ?, raison). bail : celui de la boucle en cours ; reserve : dernier lancement décidé par un garde."""
    if relais: return True, f'relais demandé par le run {relais}'
    if bail and now - de_iso(bail.get('battement')) < G('MORT'):
        age = now - de_iso(bail.get('debut'))
        if bail.get('relais') and now - de_iso(bail['relais']) < 900: return False, f"relais en cours (run {bail.get('run')}, relais lancé à {bail['relais']})"
        if age > G('RELAIS') + 600: return True, f"boucle {bail.get('run')} en fin de course ({age / 3600:.1f} h) sans relais"
        im, mf = now - de_iso(bail.get('image')), now - de_iso(bail.get('mf_ok'))
        if age > 1800 and im > 1800 and mf < 600: return True, f"boucle {bail.get('run')} bloquée : Météo-France répond mais dernière image il y a {im / 60:.0f} min"
        return False, f"boucle vivante (run {bail.get('run')}, battement il y a {now - de_iso(bail['battement']):.0f} s, image {bail.get('image')})"
    if reserve and now - de_iso(reserve.get('t')) < G('RESERVE'): return False, f"lancement déjà décidé il y a {now - de_iso(reserve['t']):.0f} s (run {reserve.get('run')})"
    return True, 'pas de boucle vivante' + (f" (dernier battement {bail.get('battement')})" if bail else '')

def sortie(**kv):
    f = E('GITHUB_OUTPUT')
    if f:
        with open(f, 'a') as o: o.write(''.join(f'{k}={v}\n' for k, v in kv.items()))

def garde(reserver):
    """job garde de radar-direct.yml. Sans --reserver : coup d'œil par l'adresse publique (pas de dépendance).
    Avec --reserver (boto3 et clés) : relit bail et réservation dans R2 et, s'il faut lancer, écrit la réservation (les gardes passent
    un par un : groupe de concurrence radar-direct-garde), ce qui évite deux lancements pour la même panne."""
    now = time.time(); relais = E('RD_RELAIS_DE', '')
    if not r2_actif() and reserver: log('R2 non réglé : pas de circuit radar direct (radar.yml fait le radar comme avant)'); sortie(lancer=0); return 0
    if reserver:
        import r2; s3 = r2.client(); B = E('R2_BUCKET') or 'embellie'
        ok, raison = decision(lit_s3(s3, B, BAIL), lit_s3(s3, B, RESERVE), now, relais)
        if ok: ecrit_s3(s3, B, RESERVE, {'run': RUN, 't': iso(now), 'raison': raison})
    else: ok, raison = decision(lit_public(BAIL), lit_public(RESERVE), now, relais)
    log('garde :', 'LANCER' if ok else 'rien à faire', '-', raison); sortie(lancer=int(ok), raison=raison.replace('\n', ' ')); return 0

def etat():
    """radar.yml : vivant=1 si la boucle bat et a une image de moins de 20 min (alors radar.yml ne fait pas le radar) ; lancer=1 s'il faut en lancer une."""
    now = time.time(); b = lit_public(BAIL)
    vivant = bool(b) and now - de_iso(b.get('battement')) < G('MORT') and now - de_iso(b.get('image')) < 1200
    ok, raison = decision(b, lit_public(RESERVE), now)
    log('circuit radar direct :', 'vivant' if vivant else 'arrêté ou en retard', '-', raison, '-', 'à lancer' if ok else 'rien à lancer')
    sortie(vivant=int(vivant), lancer=int(ok)); return 0

# ---------- la boucle ----------
class Boucle:
    def __init__(self):
        os.environ.setdefault('RADAR_DIR', 'radar')
        import radar as R, r2, branche_radar, requests
        self.R, self.r2, self.br = R, r2, branche_radar
        self.D = R.D; self.s3 = r2.client(read_timeout=20, essais=3); self.B = E('R2_BUCKET') or 'embellie'   # chemin rapide : pas d'attente de 60 s
        self.http = requests.Session(); self.cle = E('METEOFRANCE_CLE', '')
        self.t0 = time.time(); self.debut = iso(self.t0)
        self.delais = collections.deque(maxlen=24); self.lm = self.etag = None
        self.dernier_essai = 0.; self.essai_sans = 0.; self.pause = 0.; self.erreurs = 0; self.mf_ok = 0.
        self.retard_signale = set(); self.bail_ecrit = 0.; self.relais = 0.; self.relais_essai = 0.
        self.stats = []; self.branche_flag = threading.Event(); self.fin = False; self.rattrapage = 0.; self.verrou = threading.Lock(); self.publication = False
        self.journal = E('RD_JOURNAL')
        self._pluie1h = R.pluie1h
        self.th_branche = threading.Thread(target=self._branche, daemon=True); self.th_branche.start()
        self.bat = threading.Event(); self.relais_en_cours = False

    # -- images sur disque --
    def images(self):
        import glob
        return sorted(os.path.basename(f)[:12] for f in glob.glob(f'{self.D}/2*.webp'))
    def derniere(self):
        L = self.images(); return dt.datetime.strptime(L[-1], '%Y%m%d%H%M').replace(tzinfo=dt.timezone.utc).timestamp() if L else 0.
    def heure_h5(self, b):
        import h5py
        with h5py.File(io.BytesIO(b)) as f:
            w = f['dataset1/what'].attrs
            T = dt.datetime.strptime((w['enddate'] + w['endtime']).decode(), '%Y%m%d%H%M%S').replace(tzinfo=dt.timezone.utc).timestamp()
            return T // 60 * 60          # à la minute, comme les noms des images (AAAAMMJJhhmm.webp)
    def ajoute(self, b):
        """écrit l'image (webp) si elle n'est pas déjà là ; -> heure de l'image."""
        T = self.heure_h5(b); f = f'{self.D}/{dt.datetime.fromtimestamp(T, dt.timezone.utc):%Y%m%d%H%M}.webp'
        if not os.path.exists(f):
            t, w, part = self.R.image(b); open(f + '.tmp', 'wb').write(w); os.replace(f + '.tmp', f)
        return T

    def construit(self):
        """radar.py (main) sur les images du disque, sans rien télécharger : radar.json (+ mouvement) ; la pluie dans l'heure est mise de côté
        pour être calculée pendant l'envoi de radar.json. -> liste des images pour pluie1h."""
        R = self.R; att = []
        R.paquet = lambda: {}; R.dernier = lambda: {}; R.pluie1h = lambda L, *a, **k: att.append(L)
        try: R.main()
        finally: R.pluie1h = self._pluie1h
        return att[0] if att else None

    def envoie(self, p, f):
        """envoi gardé vers R2 (jamais plus vieux que l'en ligne) -> (envoyé ?, heure d'arrivée)."""
        b = open(f, 'rb').read()
        for k in range(3):
            try:
                e, tl, t = self.r2.envoie_si_plus_recent(self.s3, self.B, p, b); return e, time.time(), tl
            except Exception as x:
                log(f'::warning::R2 : {p} : {repr(x)[:200]} (essai {k + 1}/3)'); time.sleep(1 + k)
        return False, time.time(), None

    def separees(self):
        """radar image par image (1/1/2027, demande de Raph : le radar en 4G faible) : les images des 2 dernières heures une par une (d/radar_i_HMM.webp),
        le mouvement (d/radar_fl_HMM.webp), puis l'index d/radar_i.json, écrit en dernier (le site lit l'index). H = heure UTC modulo 4 : 48 noms, réécrits
        toutes les 4 h. Seulement ce qui n'est pas déjà en ligne. Sur R2 seulement ; absent ou en retard, le site reprend radar.json."""
        try:
            t0 = time.time(); import base64
            o = json.load(open(f'{self.D}/radar.json')); n = min(len(o['t']), o.get('obs', len(o['t']))); a = max(0, n - 25); T = o['t'][a:n]; k = 0
            nom = lambda t: f'{int(t[11:13]) % 4}{t[14:16]}'; fait = self.__dict__.setdefault('_sep', {})
            if not T: return
            def met(c, b): self.s3.put_object(Bucket=self.B, Key=c, Body=b, ContentType='image/webp', CacheControl='public, max-age=10')
            for t, i in reversed(list(zip(T, o['i'][a:n]))):
                if fait.get(nom(t)) != t: met(f'd/radar_i_{nom(t)}.webp', base64.b64decode(i)); fait[nom(t)] = t; k += 1
            if o.get('fl'): met(f'd/radar_fl_{nom(T[-1])}.webp', base64.b64decode(o['fl']))
            I = dict(emp=o.get('emp'), t=T, obs=len(T), dec=a)
            self.s3.put_object(Bucket=self.B, Key='d/radar_i.json', Body=json.dumps(I, separators=(',', ':')).encode(), ContentType='application/json', CacheControl='public, max-age=0, s-maxage=10, must-revalidate')
            log(f'images séparées : {k} envoyée(s), index {T[-1]}, en {time.time() - t0:.1f} s')
        except Exception as e: log('::warning::images séparées : pas envoyées', repr(e)[:150])

    # -- Météo-France --
    def interroge(self):
        """dernière lame d'eau : -> (octets, heure, taille) ; 'meme' si Météo-France n'a rien de neuf (304) ; None en cas d'erreur.
        Requête conditionnelle si Météo-France donne Last-Modified / ETag."""
        now = time.time(); self.dernier_essai = now
        h = {'apikey': self.cle}
        if self.lm: h['If-Modified-Since'] = self.lm
        if self.etag: h['If-None-Match'] = self.etag
        try:
            r = self.http.get(f'{MF}/DPRadar/v1/mosaiques/METROPOLE/observations/LAME_D_EAU/produit', params={'maille': 500}, headers=h, timeout=(5, 25))
            if E('RD_DEBUG'): log(f'requête {hms(now)} : HTTP {r.status_code} en {time.time() - now:.1f} s, {len(r.content)} octets')
        except Exception as e:
            self.erreurs += 1; log(f'Météo-France : pas de réponse ({repr(e)[:100]}), erreur n° {self.erreurs}'); return None
        if r.status_code == 304: self.mf_ok = time.time(); self.erreurs = 0; return 'meme'
        if r.status_code == 429:
            self.erreurs += 1; self.pause = time.time() + min(120, 15 * self.erreurs); log(f'::warning::Météo-France : trop de requêtes (429), pause {min(120, 15 * self.erreurs)} s'); return None
        if r.status_code != 200:
            self.erreurs += 1; log(f'Météo-France : HTTP {r.status_code}, erreur n° {self.erreurs}')
            if self.erreurs in (10, 30, 90): log(f'::error::Météo-France : {self.erreurs} erreurs de suite (HTTP {r.status_code})')
            return None
        self.erreurs = 0; self.mf_ok = time.time()
        if not hasattr(self, '_entetes_vus'):
            self._entetes_vus = 1; log('Météo-France : en-têtes de la réponse :', {k: v for k, v in r.headers.items() if k.lower() in ('content-length', 'content-type', 'last-modified', 'etag', 'content-disposition', 'cache-control', 'date')})
        b = r.content
        if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
        if b[:4] != b'\x89HDF': log(f'Météo-France : format inattendu {b[:8]!r}'); return None
        try: T = self.heure_h5(b)
        except Exception as e: log('Météo-France : image illisible', repr(e)[:100]); return None
        self.lm, self.etag = r.headers.get('Last-Modified'), r.headers.get('ETag')
        return b, T, len(r.content)

    def paquet(self):
        """images du paquet (dernier quart d'heure) : comble les trous, hors du chemin rapide."""
        try:
            r = self.http.get(f'{MF}/DPPaquetRadar/v1/mosaique/paquet', headers={'apikey': self.cle}, timeout=(5, 90)); r.raise_for_status()
            import tarfile
            t = tarfile.open(fileobj=io.BytesIO(gzip.decompress(r.content)))      # comme radar.paquet(), en un seul essai (hors du chemin rapide)
            P = {os.path.basename(m.name): t.extractfile(m).read() for m in t.getmembers() if m.isfile() and 'IPRN20' in m.name}
            n = 0; L = set(self.images())
            for nom, b in sorted(P.items()):
                T = self.heure_h5(b)
                if dt.datetime.fromtimestamp(T, dt.timezone.utc).strftime('%Y%m%d%H%M') not in L: self.ajoute(b); n += 1
            if n: log(f'paquet : {n} image(s) manquante(s) ajoutée(s)')
            return n
        except Exception as e: log('paquet : indisponible', repr(e)[:150]); return 0

    # -- prochaine requête --
    def prochaine(self, now):
        """heure de la prochaine requête à Météo-France : rien avant « image suivante + délai le plus court observé - 20 s », puis toutes
        les 10 s jusqu'à ce qu'elle arrive ; si elle a plus de 5 min de retard sur le délai habituel (image sautée, panne), toutes les 30 s."""
        if now < self.pause: return self.pause
        P, last = G('PERIODE'), self.derniere()
        if not last: return max(now, self.dernier_essai + G('POLL_RAPIDE'))
        dmin = min(self.delais) if self.delais else G('DELAI_DEFAUT') - 30
        dtyp = statistics.median(self.delais) if self.delais else G('DELAI_DEFAUT')
        a = last + P + max(0, dmin - G('AVANCE'))
        if now < a: return a
        if now - (last + P + dtyp) > 300:
            if int(last) not in self.retard_signale:
                self.retard_signale.add(int(last)); log(f'::warning::Météo-France en retard : pas d’image après celle de {hm(last)} UTC depuis {(now - last) / 60:.0f} min')
            return max(now, self.dernier_essai + G('POLL_LENT'))
        return max(now, self.dernier_essai + G('POLL_RAPIDE'))

    # -- une nouvelle image --
    def traite(self, b, T, taille):
        td = time.time(); avant = self.derniere(); P = G('PERIODE')
        manquent = [avant + k * P for k in range(1, int(round((T - avant) / P)))] if avant else []
        if manquent: log(f'::warning::Image(s) radar manquante(s) : {", ".join(hm(x) for x in manquent)} UTC (pas vue(s) chez Météo-France ; le paquet comblera si elle(s) y est/sont)')
        self.verrou.acquire()
        try: self._traite(b, T, taille, td, avant, manquent)
        finally: self.verrou.release()
        self.branche_flag.set()           # branche radar et alertes : en arrière-plan (la boucle continue)
        # trous dans la dernière heure : le paquet (hors du chemin rapide, l'image suivante est loin)
        L = self.images()[-12:]
        if len(L) >= 2 and time.time() - self.rattrapage > P:
            tt = [dt.datetime.strptime(s, '%Y%m%d%H%M').replace(tzinfo=dt.timezone.utc).timestamp() for s in L]
            if any(b_ - a_ > P + 1 for a_, b_ in zip(tt, tt[1:])): self.rattrapage = time.time(); self.paquet()

    def _traite(self, b, T, taille, td, avant, manquent):
        self.ajoute(b); L = self.construit(); tj = time.time()
        res = {}
        th = threading.Thread(target=lambda: res.__setitem__('radar', self.envoie('d/radar.json', f'{self.D}/radar.json'))); th.start(); ts = threading.Thread(target=self.separees, daemon=True); ts.start()
        try:
            if L: self._pluie1h(L)
        except Exception as e: log('pluie dans l’heure : échec', repr(e)[:200])
        tp = time.time(); th.join(); ts.join(20)
        e1, t1, tl = res.get('radar', (False, time.time(), None))
        e2, t2, _ = self.envoie('d/pluie1h.json', f'{self.D}/pluie1h.json') if os.path.exists(f'{self.D}/pluie1h.json') else (False, time.time(), None)
        sortie_min, sortie_max = max(self.essai_sans, T), td
        self.delais.append(td - T)
        x = dict(image=iso(T), sortie_entre=[iso(sortie_min), iso(sortie_max)], detection=iso(td), radar_json=round(tj - td, 1), r2_radar=iso(t1), r2_pluie1h=iso(t2),
                 envoye=e1, retard_max_apres_sortie=round(t1 - sortie_min, 1), retard_min_apres_sortie=round(t1 - sortie_max, 1), retard_total=round(t1 - T, 1),
                 pluie1h=round(tp - tj, 1), taille_mf=taille, manquantes=[iso(m) for m in manquent], run=RUN)
        self.stats.append(x)
        msg = (f'image {hm(T)} | sortie MF entre {hms(sortie_min)} et {hms(sortie_max)} | détectée {hms(td)} (+{(td - T) / 60:.1f} min) | '
               f'radar.json prêt en {tj - td:.1f} s | sur R2 {hms(t1)}' + ('' if e1 else f' (pas envoyé : en ligne {tl})') + f', pluie1h {hms(t2)} | '
               f'retard après sortie {t1 - sortie_max:.0f} à {t1 - sortie_min:.0f} s | depuis l’heure de l’image {(t1 - T) / 60:.1f} min')
        log(msg)
        if e1 and t1 - sortie_min > 60: log(f'::warning::image {hm(T)} : peut-être plus d’une minute entre sa sortie et R2 (entre {t1 - sortie_max:.0f} et {t1 - sortie_min:.0f} s)')
        if self.journal:
            with open(self.journal, 'a') as o: o.write(json.dumps(x) + '\n')
        self.bat.set()        # bail réécrit tout de suite (fil du battement)
        threading.Thread(target=self._fine, args=(b, T), daemon=True).start()      # après tout le reste : ne retarde ni l'image habituelle ni les alertes

    def _fine(self, b, T):
        """image fine (500 m, radar.fine) de la dernière mesure, pour le zoom du site : d/radar_fin_MM.webp. Sur R2 seulement (pas la branche radar) ;
        absente ou en retard, le site garde l'image habituelle. Le site vérifie l'heure d'envoi (Last-Modified >= heure de l'image)."""
        if not hasattr(self.R, 'fine'): return
        try:
            t = time.time(); n, w = self.R.fine(b)
            self.s3.put_object(Bucket=self.B, Key='d/' + n, Body=w, ContentType='image/webp', CacheControl='public, max-age=10')
            log(f'image fine {hm(T)} : {n}, {len(w) // 1000} ko, sur R2 en {time.time() - t:.1f} s')
        except Exception as e: log('image fine : pas envoyée', repr(e)[:150]); return
        # carte de pluie des widgets Android (outils/widget_carte.py, branche essai) : les tuiles d'abord, l'index en dernier (le téléphone lit l'index)
        try:
            import widget_carte
            t = time.time(); F, I = widget_carte.tuiles(w, T)
            for n, x in F.items(): self.s3.put_object(Bucket=self.B, Key='d/' + n, Body=x, ContentType='image/webp', CacheControl='public, max-age=10')
            self.s3.put_object(Bucket=self.B, Key='d/w/radar.json', Body=json.dumps(I, separators=(',', ':')).encode(), ContentType='application/json', CacheControl='public, max-age=10')
            log(f'carte des widgets {hm(T)} : {len(F)} tuiles, {sum(map(len, F.values())) // 1000} ko, en {time.time() - t:.1f} s')
        except ImportError: pass
        except Exception as e: log('carte des widgets : pas envoyée', repr(e)[:150])

    def instantane(self):
        S = self.D.rstrip('/') + '_branche'; T = S + '.tmp'; shutil.rmtree(T, ignore_errors=True); os.makedirs(T)
        for n in os.listdir(self.D):
            if self.br.est_radar(n): shutil.copy2(os.path.join(self.D, n), os.path.join(T, n))
        shutil.rmtree(S, ignore_errors=True); os.replace(T, S)

    def _branche(self):
        while True:
            self.branche_flag.wait(); self.branche_flag.clear(); self.publication = True
            S = self.D.rstrip('/') + '_branche'
            try:
                with self.verrou: self.instantane()
                t = time.time(); ok, txt = self.br.publie(S, 'radar', E('RD_DISTANT') or None)
                log(f'branche radar : {"publiée" if ok else "pas publiée"} ({txt}) en {time.time() - t:.0f} s')
                c = E('RD_ALERTES_CMD', f"gh workflow run alertes.yml --ref main --repo {E('GITHUB_REPOSITORY', '')}")
                if ok and c:
                    r = subprocess.run(c, shell=True, capture_output=True, text=True, timeout=60)
                    log('alertes :', 'lancées' if r.returncode == 0 else f'échec {r.stderr.strip()[:150]}')
            except Exception as e: log(f'::warning::branche radar : {repr(e)[:200]}')
            finally: self.publication = False

    # -- bail --
    def ecrit_bail(self, force=False):
        now = time.time()
        if not force and now - self.bail_ecrit < G('BATTEMENT'): return True
        b = lit_s3(self.s3, self.B, BAIL)
        if b and b.get('run') != RUN and now - de_iso(b.get('battement')) < G('MORT') and (b.get('debut') or '', str(b.get('run'))) > (self.debut, RUN):
            if not self.fin: log(f"relais : le run {b.get('run')} (lancé à {b.get('debut')}) a pris la main, on s'arrête")
            self.fin = True; return False
        d = self.derniere(); s = self.stats[-1] if self.stats else {}
        try:
            ecrit_s3(self.s3, self.B, BAIL, {'run': RUN, 'debut': self.debut, 'battement': iso(now), 'image': iso(d) if d else None,
                     'r2': s.get('r2_radar'), 'retard_apres_sortie_max': s.get('retard_max_apres_sortie'), 'mf_ok': iso(self.mf_ok) if self.mf_ok else None,
                     'relais': iso(self.relais) if self.relais else None})
            self.bail_ecrit = now
        except Exception as e: log(f'bail : pas écrit ({repr(e)[:120]})')
        return True

    def _battement(self):
        while not self.fin:
            self.bat.wait(G('BATTEMENT')); f = self.bat.is_set(); self.bat.clear()
            try: self.ecrit_bail(force=f)
            except Exception as e: log(f'bail : {repr(e)[:120]}')

    def lance_relais(self):
        """dans un fil à part : gh workflow run peut prendre quelques secondes (ou rester pendu) sans retenir la boucle."""
        if self.relais_en_cours: return
        self.relais_en_cours = True; self.relais_essai = time.time()
        def f():
            try: self._lance_relais()
            except Exception as e: log(f'::warning::relais : {repr(e)[:200]}')
            finally: self.relais_en_cours = False
        threading.Thread(target=f, daemon=True).start()

    def _lance_relais(self):
        c = E('RD_RELAIS_CMD', f"gh workflow run radar-direct.yml --ref main -f relais={RUN} --repo {E('GITHUB_REPOSITORY', '')}")
        r = subprocess.run(c, shell=True, capture_output=True, text=True, timeout=60)
        if r.returncode == 0: self.relais = time.time(); log(f'relais : run suivant lancé ({(self.relais - self.t0) / 3600:.2f} h de boucle)'); self.bat.set()
        else: log(f'::warning::relais : lancement refusé ({r.stderr.strip()[:200]}), nouvel essai dans 1 min')

    # -- démarrage --
    def demarre(self):
        R = self.R
        # 1. radar.json de R2 (48 images) : complète ce que la branche radar a donné (branche en retard, ou absente)
        try:
            o = json.loads(self.s3.get_object(Bucket=self.B, Key='d/radar.json')['Body'].read()); n = 0; L = set(self.images())
            import base64
            for t, i in zip(o['t'][:o.get('obs', len(o['t']))], o['i']):
                k = dt.datetime.fromisoformat(t.replace('Z', '+00:00')).strftime('%Y%m%d%H%M')
                if k in L: continue
                b = base64.b64decode(i); em = getattr(R, 'emprise', None)      # emprise des cartes changée depuis (essai, emprise.json) : image remise à l'échelle
                if em and not em.meme(o): b = em.reprojette_webp(b, o.get('emp'))
                open(f'{self.D}/{k}.webp', 'wb').write(b); n += 1
            log(f'démarrage : {n} image(s) reprise(s) du radar.json de R2 ({o["t"][min(len(o["t"]), o.get("obs", 99)) - 1]})')
        except Exception as e: log('démarrage : radar.json de R2 illisible', repr(e)[:120])
        # 2. paquet et dernière image
        self.paquet()
        x = self.interroge()
        if isinstance(x, tuple): self.ajoute(x[0])
        log(f'démarrage : {len(self.images())} images, dernière {hm(self.derniere()) if self.derniere() else "aucune"} UTC')
        L = self.construit()
        if L: self._pluie1h(L)
        for p, f in (('d/radar.json', 'radar.json'), ('d/pluie1h.json', 'pluie1h.json')):
            if os.path.exists(f'{self.D}/{f}'): e, t, tl = self.envoie(p, f'{self.D}/{f}'); log(f'démarrage : {p}', 'envoyé' if e else f'pas envoyé (en ligne {tl})')
        self.separees()
        self.branche_flag.set()
        self.essai_sans = time.time()

    def tourne(self):
        self.demarre()
        if not self.ecrit_bail(force=True): return 0
        log(f'boucle : run {RUN}, relais à {G("RELAIS") / 3600:.2f} h, arrêt au plus tard à {G("DUREE_MAX") / 3600:.2f} h')
        threading.Thread(target=self._battement, daemon=True).start()
        try: self._tourne()
        except KeyboardInterrupt: log('arrêt demandé (run annulé ?)')
        self.fin = True
        return self.bilan()

    def _tourne(self):
        while True:
            now = time.time(); age = now - self.t0
            if age > G('DUREE_MAX'):
                log('fin : durée maximale atteinte sans que le run suivant ait pris la main : nouveau lancement, puis arrêt')
                self.relais_en_cours = False; self._lance_relais(); break
            if age > G('RELAIS') and not self.relais and now - self.relais_essai > 60: self.lance_relais()
            # run suivant pas là au bout de 5 min (lancement perdu : garde remplacé dans la file de radar-direct-garde, runner introuvable…) : on relance
            if self.relais and now - self.relais > 300 and now - self.relais_essai > 300:
                log('::warning::relais : le run suivant n’a pas pris la main en 5 min, nouveau lancement'); self.lance_relais()
            if self.fin: break
            q = self.prochaine(now)
            if q > now: time.sleep(min(q - now, 5)); continue
            x = self.interroge()
            if isinstance(x, tuple) and x[1] > self.derniere(): self.traite(*x)
            elif x is not None: self.essai_sans = self.dernier_essai          # Météo-France a répondu : pas encore d'image plus récente

    def bilan(self):
        if self.stats:
            r = [s['retard_max_apres_sortie'] for s in self.stats if s['envoye']]
            m = f'circuit radar direct : {len(self.stats)} images, retard après sortie (borne haute) médian {statistics.median(r) if r else "-"} s, max {max(r) if r else "-"} s'
            log(m)
            if E('GITHUB_STEP_SUMMARY'): open(E('GITHUB_STEP_SUMMARY'), 'a').write(m + '\n')
        t = time.time()
        while (self.branche_flag.is_set() or self.publication) and time.time() - t < 60: time.sleep(1)   # dernière publication de la branche
        return 0

if __name__ == '__main__':
    c = sys.argv[1] if len(sys.argv) > 1 else ''
    if c == 'garde': sys.exit(garde('--reserver' in sys.argv))
    if c == 'etat': sys.exit(etat())
    if c == 'boucle':
        try: sys.exit(Boucle().tourne())
        except KeyboardInterrupt: log('arrêt demandé'); sys.exit(0)
    print(__doc__); sys.exit(2)
