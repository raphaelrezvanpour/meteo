"""Alertes d'Embellie : qui prévenir, et quand (notifications push Web Push / VAPID).

Lancé par .github/workflows/alertes.yml (après chaque image radar, soit toutes les 5 min) :
  1. demande au service des alertes (embelliemeteo.com/api/alertes-envoi, projet Lovable) la liste des abonnements et la clé
     privée VAPID, en prouvant qui il est par un jeton OIDC signé par GitHub (aucun secret à recopier) ;
  2. lit les données déjà produites par les autres workflows : pluie dans l'heure (branche radar, pluie1h.json), neige à Noël (branche noel), prévisions
     (branche donnees-essai : previsions.json et images des communes c/<dép>.webp), liste des communes (site/communes.json, essai),
     vigilance Météo-France (API, clé METEOFRANCE_CLE) ;
  3. pour chaque abonné et chaque ville, décide s'il faut prévenir (seuils choisis sur le site), sans doublon (une alerte par épisode,
     état gardé avec l'abonnement), jamais entre 22 h et 7 h (heure de Paris) sauf vigilance rouge, 6 alertes par jour au plus
     (vigilance non comptée) ; le reste du temps, silence ;
  4. envoie (pywebpush, contenu chiffré), retire les abonnements morts (404/410) et renvoie l'état anti-doublons au service ;
     appli mobile Embellie (Android, iOS, dossier app/ de la branche app) : ses abonnements ont pour adresse « fcm:<jeton> » et partent
     par Firebase Cloud Messaging (API HTTP v1), avec le compte de service Firebase du secret FIREBASE_SERVICE_ACCOUNT ; sans ce
     secret, ils sont simplement laissés de côté (rien n'est envoyé, leur état ne bouge pas) ;
  5. alertes PAR EMAIL (abonnés actifs, listés sans leur adresse) : mêmes règles, au plus un email par jour et par alerte et par ville
     (une vigilance qui monte d'un cran repart), 4 emails par jour au plus (vigilance non comptée), les alertes d'un même passage
     regroupées en un seul email ; le service les met en file (emails-file) puis les envoie par Amazon SES, vigilances d'abord
     (emails-envoi, appelé jusqu'à ce que la file soit vide).

Essai en local, sans rien envoyer :
  python outils/alertes.py --donnees DOSSIER --abonnements abos.json [--emails emails.json] --maintenant 2026-12-14T07:30Z [--simuler | --push-local URL] [--fcm-local URL]
DOSSIER : previsions.json, pluie1h.json, communes.json, c/<dép>.webp, vigilance.json (facultatif)."""
import argparse, base64, datetime as dt, io, json, math, os, re, sys, time, unicodedata
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
import numpy as np, requests
from PIL import Image

PARIS = ZoneInfo('Europe/Paris')
DEPOT = os.environ.get('GITHUB_REPOSITORY', 'raphaelrezvanpour/meteo')
SERVICE = os.environ.get('ALERTES_SERVICE', 'https://embelliemeteo.com/api/alertes-envoi')
AUDIENCE = 'embellie-alertes'
CONTACT = 'mailto:contact@embelliemeteo.com'   # demandé par les services de notification (Apple, Google, Mozilla)
NUIT = (22, 7)          # heures calmes, heure de Paris
MAX_JOUR = 6            # alertes par jour et par abonné (vigilance non comptée)
MAX_JOUR_EMAIL = 4      # emails par jour et par abonné par email (vigilance non comptée)
SEUILS = {'pluie': {1: .2, 2: 4.}, 'neige': {1: .5, 2: 5.}, 'gel': {1: 0., 2: -5.}, 'vent': {1: 70, 2: 100}, 'vigi': {1: 3, 2: 2}}
PHEN = {1: 'vent violent', 2: 'pluie-inondation', 3: 'orages', 4: 'crues', 5: 'neige-verglas', 6: 'canicule', 7: 'grand froid', 8: 'avalanches', 9: 'vagues-submersion'}
COUL = ['', 'verte', 'jaune', 'orange', 'rouge']
DEPN = dict((x[:2], x[2:]) for x in '01Ain,02Aisne,03Allier,04Alpes-de-Haute-Provence,05Hautes-Alpes,06Alpes-Maritimes,07Ardèche,08Ardennes,09Ariège,10Aube,11Aude,12Aveyron,13Bouches-du-Rhône,14Calvados,15Cantal,16Charente,17Charente-Maritime,18Cher,19Corrèze,2ACorse-du-Sud,2BHaute-Corse,21Côte-d’Or,22Côtes-d’Armor,23Creuse,24Dordogne,25Doubs,26Drôme,27Eure,28Eure-et-Loir,29Finistère,30Gard,31Haute-Garonne,32Gers,33Gironde,34Hérault,35Ille-et-Vilaine,36Indre,37Indre-et-Loire,38Isère,39Jura,40Landes,41Loir-et-Cher,42Loire,43Haute-Loire,44Loire-Atlantique,45Loiret,46Lot,47Lot-et-Garonne,48Lozère,49Maine-et-Loire,50Manche,51Marne,52Haute-Marne,53Mayenne,54Meurthe-et-Moselle,55Meuse,56Morbihan,57Moselle,58Nièvre,59Nord,60Oise,61Orne,62Pas-de-Calais,63Puy-de-Dôme,64Pyrénées-Atlantiques,65Hautes-Pyrénées,66Pyrénées-Orientales,67Bas-Rhin,68Haut-Rhin,69Rhône,70Haute-Saône,71Saône-et-Loire,72Sarthe,73Savoie,74Haute-Savoie,75Paris,76Seine-Maritime,77Seine-et-Marne,78Yvelines,79Deux-Sèvres,80Somme,81Tarn,82Tarn-et-Garonne,83Var,84Vaucluse,85Vendée,86Vienne,87Haute-Vienne,88Vosges,89Yonne,90Territoire de Belfort,91Essonne,92Hauts-de-Seine,93Seine-Saint-Denis,94Val-de-Marne,95Val-d’Oise'.split(','))
NB = ' '

# ---------- temps ----------
def iso(t): return t.astimezone(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
def lit_t(s): return dt.datetime.fromisoformat(s.replace('Z', '+00:00')) if s else None
def loc(t): return t.astimezone(PARIS)
def heure(t):
    l = loc(t); return 'minuit' if l.hour == 0 and l.minute == 0 else f'{l.hour}{NB}h' + (f'{NB}{l.minute:02d}' if l.minute else '')
def moment(t, now):
    """« 15 h », « demain 6 h », « lundi 18 h » (comme le site)."""
    a, b = loc(now).date(), loc(t).date()
    if b == a: return heure(t)
    if b == a + dt.timedelta(days=1): return 'demain ' + heure(t)
    return ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][b.weekday()] + ' ' + heure(t)
def calme(now): h = loc(now).hour; return h >= NUIT[0] or h < NUIT[1]

# ---------- décodage (mêmes formules que site/app.js, DEC) ----------
DEC = {'t': lambda b: b / 3 - 40, 'r': lambda b: (math.exp(b / 255 * math.log(501)) - 1) / 10, 'tp': lambda b: (math.exp(b / 255 * math.log(2001)) - 1) / 10, 'g': lambda b: b}
DEC['n'] = DEC['gl'] = DEC['r']
INCONNU = 255   # octet « sans donnée » des images c/<dép>.webp (20/12 : lu comme 255 km/h de rafales, alertes absurdes envoyées à 20 h)
RAF_MAX, NEIGE_MAX, T_BORNES = 200, 100, (-40, 45)   # au-delà : valeur impossible, pas d'alerte (km/h, cm sur l'épisode, °C)
def CMM(t):   # cm de neige par mm d'eau selon la température (site : CMM)
    X, Y = [-15, -8, -3, 0, 1], [1.5, 1.25, 1, .75, .6]
    if t is None: return .75
    if t <= X[0]: return Y[0]
    if t >= X[-1]: return Y[-1]
    i = 1
    while t > X[i]: i += 1
    return Y[i - 1] + (Y[i] - Y[i - 1]) * (t - X[i - 1]) / (X[i] - X[i - 1])
def NEI(t): return min(1, max(0, (2.5 - t) / 3))   # part de neige selon la température au sol (site : NEI)
def slug(s): return re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).strip('-')

# ---------- données ----------
class Donnees:
    """Fichiers produits par les autres workflows : dossier local (essais) ou API GitHub (pas de cache CDN, contrairement à raw.githubusercontent.com)."""
    def __init__(self, dossier=None):
        self.dossier, self.cache, self.s = dossier, {}, requests.Session()
        tok = os.environ.get('GITHUB_TOKEN')
        if tok: self.s.headers['authorization'] = 'Bearer ' + tok
    def brut(self, branche, chemin, local):
        k = (branche, chemin)
        if k in self.cache: return self.cache[k]
        if self.dossier:
            p = os.path.join(self.dossier, local)
            b = open(p, 'rb').read() if os.path.exists(p) else None
        else:
            r = self.s.get(f'https://api.github.com/repos/{DEPOT}/contents/{chemin}', params={'ref': branche}, headers={'accept': 'application/vnd.github.raw+json'}, timeout=60)
            b = r.content if r.ok else None
            if not r.ok: print(f'  {branche}:{chemin} : {r.status_code}')
        self.cache[k] = b
        return b
    def json(self, branche, chemin, local=None):
        b = self.brut(branche, chemin, local or chemin.split('/')[-1])
        try: return json.loads(b) if b else None
        except ValueError: return None

class Meteo:
    def __init__(self, D):
        self.D = D
        self.P = D.json('donnees-essai', 'previsions.json')
        self.C = D.json('essai', 'site/communes.json', 'communes.json') or []
        q = D.json('radar', 'pluie1h.json')
        self.Q = None
        if q and q.get('b64'):
            q['u'] = np.frombuffer(base64.b64decode(q['b64']), dtype=np.uint8); self.Q = q
        # rang de chaque commune dans son département (ligne de l'image c/<dép>.webp) et dans le fichier (colonne de pluie1h)
        self.rang, rg = {}, {}
        for i, c in enumerate(self.C):
            r = rg[c[2]] = rg.get(c[2], -1) + 1
            self.rang['c' + c[1]] = (c[2], r, i)
        self.lalo = np.array([[c[3], c[4]] for c in self.C]) if self.C else np.zeros((0, 2))
        self.images, self.series = {}, {}
        self.vigi = None
    def proche(self, la, lo):
        if not len(self.lalo): return None
        d = (self.lalo[:, 0] - la) ** 2 + ((self.lalo[:, 1] - lo) * math.cos(math.radians(la))) ** 2
        return int(np.argmin(d))
    def commune(self, v):
        """indice dans communes.json : la commune elle-même, sinon même nom et même département, sinon la plus proche."""
        if v['id'] in self.rang: return self.rang[v['id']][2]
        s = slug(v['n'])
        for i, c in enumerate(self.C):
            if c[2] == v.get('dep') and slug(c[0]) == s: return i
        return self.proche(v['la'], v['lo'])
    def serie(self, v):
        """prévision de la ville : heures (r, n, g, t) et jours (t, tp, g), avec leurs dates."""
        if v['id'] in self.series: return self.series[v['id']]
        P, o = self.P, None
        if not P: return None
        run, NH = lit_t(P['run']), P['heures']
        J = P.get('jours') or {}
        idx = next((i for i, q in enumerate(P['villes']) if q['id'] == v['id']), None)
        if idx is not None:
            q = P['villes'][idx]
            o = {k: q.get(k) for k in ('r', 'n', 'g', 't')}
            o['j'] = {k: J[k][idx] for k in ('t', 'tp', 'g') if k in J and idx < len(J[k])}
        else:
            ic = self.commune(v)
            if ic is None: return None
            dep, row, _ = self.rang['c' + self.C[ic][1]]
            if dep not in self.images:
                b = self.D.brut('donnees-essai', f'c/{dep}.webp', f'c/{dep}.webp')
                self.images[dep] = np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))[:, :, 0] if b else None
            im = self.images[dep]
            if im is None or row >= im.shape[0]: return None
            if not self.signature_ok(dep, im): return None
            px, p, cm = im[row].astype(float), 0, P['communes']
            o = {'j': {}}
            for k in cm['cles']:
                if k in ('r', 'n', 'g', 't'): o[k] = [math.nan if b == INCONNU else DEC[k](b) for b in px[p:p + NH]]
                p += NH
            np_ = len(J.get('pas', []))
            for k in cm['jcles']:
                if k in ('t', 'tp', 'g'): o['j'][k] = [math.nan if b == INCONNU else DEC[k](b) for b in px[p:p + np_]]
                p += np_
        o['h0'] = run   # r, n, g : heure [h0+j, h0+j+1] ; t : instant h0+j+1
        o['jt'] = [lit_t(J['run']) + dt.timedelta(hours=h) for h in J.get('pas', [])] if J.get('run') else []
        self.series[v['id']] = o
        return o
    def signature_ok(self, dep, im):
        """20/12 : la dernière ligne de c/<dép>.webp (collecte.signature : « EMB1 », run AROME, heures, run et pas des jours, nombre de colonnes) doit
        correspondre à previsions.json, sinon on lirait les colonnes au mauvais endroit (prévision et images d'un autre calcul) : pas d'alerte pour ce département."""
        if not hasattr(self, 'sig'): self.sig = {}
        if dep in self.sig: return self.sig[dep]
        P, J, C = self.P, self.P.get('jours') or {}, self.P['communes']; r = im[-1].astype(int).tolist()
        t = lambda x: [int(x[2:4]), int(x[5:7]), int(x[8:10]), int(x[11:13])]
        ok = (r[:4] == [69, 77, 66, 49] and r[4:8] == t(P['run']) and r[8] == P['heures'] and (not J.get('run') or (r[10:14] == t(J['run']) and r[14] == len(J.get('pas', []))))
              and r[21] == len(C['cles']) and r[22] == (len(C['jcles']) if J else 0))
        if not ok: print(f'  c/{dep}.webp : signature différente de previsions.json (autre calcul) : pas d’alerte pour ce département', r[:22])
        self.sig[dep] = ok; return ok
    def pluie1h(self, v, now):
        """pluie dans l'heure (radar + prévision immédiate) : liste (instant, mm/h) à partir du pas en cours, ou None si trop vieux."""
        Q = self.Q
        if not Q: return None
        t0, pas, n = lit_t(Q['t']), Q.get('pas', 5), Q.get('n', 12)
        if not (dt.timedelta(minutes=-10) < now - t0 < dt.timedelta(minutes=25)): return None
        i = self.commune(v)
        if i is None or (i + 1) * n > len(Q['u']): return None
        d0 = t0 + dt.timedelta(minutes=Q.get('debut', 0))
        L = [(d0 + dt.timedelta(minutes=k * pas), Q['u'][i * n + k] / 10) for k in range(n)]
        return [x for x in L if x[0] >= now - dt.timedelta(minutes=pas / 2)]

# ---------- vigilance (même lecture que vigilance.py) ----------
def vigilance(D, now):
    if D.dossier:
        return D.json('-', 'vigilance.json')
    cle = os.environ.get('METEOFRANCE_CLE', '').strip()
    if not cle: print('vigilance : pas de clé'); return None
    for essai in range(3):
        try:
            r = requests.get('https://public-api.meteofrance.fr/public/DPVigilance/v1/cartevigilance/encours', headers={'apikey': cle, 'accept': 'application/json'}, timeout=30)
            if r.ok: break
            print('vigilance :', r.status_code)
        except requests.RequestException as e: print('vigilance :', repr(e)[:120])
        time.sleep(3 * (essai + 1))
    else: return None
    p = r.json(); p = p.get('product', p); dep = {}
    for per in p.get('periods', []):
        for d in per.get('timelaps', {}).get('domain_ids', []):
            did = str(d.get('domain_id', ''))
            if not (did.isdigit() or did in ('2A', '2B')) or len(did) > 3: continue
            for ph in d.get('phenomenon_items', []):
                for t in ph.get('timelaps_items', []):
                    c = int(t.get('color_id', 1))
                    if c >= 2: dep.setdefault(did, []).append([int(ph.get('phenomenon_id', 0)), c, t.get('begin_time'), t.get('end_time')])
    for k, L in dep.items():
        L.sort(); M = []
        for x in L:
            if M and M[-1][0] == x[0] and M[-1][1] == x[1] and M[-1][3] >= x[2]: M[-1][3] = max(M[-1][3], x[3])
            else: M.append(x)
        dep[k] = M
    return {'maj': p.get('update_time'), 'dep': dep}

# ---------- les règles ----------
def heures(S, now, fin):
    """(début de l'heure, pluie, neige, rafale, température en fin d'heure) des heures AROME entre maintenant et fin, puis les pas des jours au-delà."""
    L, h0 = [], S['h0']
    for j in range(len(S.get('r') or [])):
        a = h0 + dt.timedelta(hours=j)
        if a + dt.timedelta(hours=1) <= now or a >= fin: continue
        t = S['t'][j] if S.get('t') and j < len(S['t']) else None
        if t is not None and not (T_BORNES[0] <= t <= T_BORNES[1]): t = None   # inconnu ou impossible
        ok = lambda x: x if x is not None and math.isfinite(x) else 0.
        L.append((a, ok(S['r'][j]), ok(S['n'][j]) if S.get('n') else 0, ok(S['g'][j]) if S.get('g') else 0, t, 1))
    der = h0 + dt.timedelta(hours=len(S.get('r') or []))
    J = S.get('j') or {}
    for k, tk in enumerate(S.get('jt') or []):
        a = tk - dt.timedelta(hours=3)
        if tk <= max(now, der) or a >= fin or k >= len(J.get('t', [])): continue
        # tp est le CUMUL depuis le début des jours (comme le lit le site) : l'eau du pas est la différence avec le pas d'avant (20/12 : additionner
        # les cumuls gonflait la neige annoncée)
        T_ = J.get('tp') or []; c1 = T_[k] if k < len(T_) else math.nan; c0 = T_[k - 1] if 0 < k <= len(T_) else 0.
        tp = max(0., c1 - c0) if math.isfinite(c1) and math.isfinite(c0) else 0.
        t = J['t'][k]; t = t if t is not None and math.isfinite(t) and T_BORNES[0] <= t <= T_BORNES[1] else None
        g = (J.get('g') or [0] * (k + 1))[k]; g = g if g is not None and math.isfinite(g) else 0.
        L.append((a, tp, tp * NEI(t) if t is not None else 0., g, t, 3))
    return L

def regle_pluie(v, s, M, now, E):
    if calme(now): return None
    if E.get('pluie') and now - lit_t(E['pluie']) < dt.timedelta(minutes=90): return None
    L = M.pluie1h(v, now)
    if not L or len(L) < 4: return None
    seuil = SEUILS['pluie'][s]
    wet = [x[1] >= .2 for x in L]
    if True not in wet: return None
    a = wet.index(True)
    if a == 0: return None   # il pleut déjà : trop tard pour « juste avant l'averse »
    lead = L[a][0] - now
    if not (dt.timedelta(0) < lead <= dt.timedelta(minutes=40)): return None
    f = wet.index(False, a) if False in wet[a:] else None
    ep = [x[1] for x in L[a:f]]
    mx = sum(ep) / len(ep)
    if mx < seuil and max(ep) < seuil * 1.5: return None
    it = 'faible' if mx < 1 else 'modérée' if mx < 4 else 'forte'
    S = M.serie(v); ne = False
    if S and S.get('t'):
        j = int((L[a][0] - S['h0']).total_seconds() // 3600)
        if 0 <= j < len(S['r']): ne = (S['n'][j] or 0) > (S['r'][j] or 0) * .5 or (S['t'][max(0, j - 1)] or 9) <= .5
    mot = 'Neige' if ne else 'Pluie'
    mn = max(5, round(lead.total_seconds() / 300) * 5)
    suite = f'Jusqu’à {heure(L[f][0])} environ.' if f is not None else 'Elle devrait durer plus d’une heure.'
    return dict(titre=f'{mot} {it} dans {mn}{NB}min à {v["n"]}', texte=suite + (' Prends un parapluie si tu sors.' if not ne else ' Prudence sur la route.'),
                ttl=1800, urgence='high', etat=('pluie', iso(now)))

def regle_neige(v, s, M, now, E):
    l = loc(now)
    if calme(now): return None
    S = M.serie(v)
    if not S: return None
    if 18 <= l.hour < 22:   # la veille au soir : la nuit et la journée de demain
        cle = (l.date() + dt.timedelta(days=1)).isoformat()
        fin = dt.datetime.combine(l.date() + dt.timedelta(days=1), dt.time(21), PARIS)
    else:                   # rattrapage en journée (la prévision a changé) : les 12 prochaines heures, à partir d'une heure d'ici
        cle = l.date().isoformat()
        fin = now + dt.timedelta(hours=12)
    if E.get('neige') in (cle, (l.date() + dt.timedelta(days=1)).isoformat()): return None
    H = [x for x in heures(S, now, fin) if x[0] >= now - dt.timedelta(hours=1)]
    cm = [(x[0], x[2] * CMM(x[4])) for x in H]
    tot = sum(c for _, c in cm)
    if not math.isfinite(tot) or tot < SEUILS['neige'][s]: return None
    if tot > NEIGE_MAX: print(f'  neige {v["n"]} : {tot:.0f} cm, impossible : pas d’alerte'); return None
    deb = next(a for a, c in cm if c >= .1) if any(c >= .1 for _, c in cm) else cm[0][0]
    if not (18 <= l.hour < 22) and deb < now + dt.timedelta(hours=1): return None
    ld = loc(deb)
    quand = 'cette nuit' if ld.date() == l.date() and ld.hour >= 21 or ld.date() > l.date() and ld.hour < 6 else 'demain matin' if ld.date() > l.date() and ld.hour < 12 else 'demain' if ld.date() > l.date() else 'ce soir' if ld.hour >= 18 else 'cet après-midi' if ld.hour >= 12 else 'ce matin'
    q = 'quelques flocons' if tot < 1 else f'environ {round(tot)}{NB}cm'
    return dict(titre=f'Neige {quand} à {v["n"]}', texte=f'{q[0].upper() + q[1:]} à partir de {moment(deb, now)}. Prévois un peu plus de temps sur la route.',
                ttl=6 * 3600, urgence='normal', etat=('neige', cle))

def regle_gel(v, s, M, now, E):
    l = loc(now)
    if not (17 <= l.hour < 22): return None
    cle = (l.date() + dt.timedelta(days=1)).isoformat()
    if E.get('gel') == cle: return None
    S = M.serie(v)
    if not S: return None
    fin = dt.datetime.combine(l.date() + dt.timedelta(days=1), dt.time(10), PARIS)
    T = [(x[0] + dt.timedelta(hours=x[5]), x[4]) for x in heures(S, now, fin) if x[4] is not None]
    if not T: return None
    tm, tn = min(T, key=lambda x: x[1])
    if tn >= SEUILS['gel'][s]: return None
    n = round(tn)
    titre = f'{"Fortes gelées" if tn < -5 else "Gel"} cette nuit à {v["n"]}'
    return dict(titre=titre, texte=f'Jusqu’à {str(n).replace("-", "−")}° vers {heure(tm)}. Pense à gratter le pare-brise et à rentrer les plantes.',
                ttl=8 * 3600, urgence='normal', etat=('gel', cle))

def regle_vent(v, s, M, now, E):
    if calme(now): return None
    if E.get('vent') and now < lit_t(E['vent']) + dt.timedelta(hours=6): return None
    S = M.serie(v)
    if not S: return None
    seuil = SEUILS['vent'][s]
    H = [x for x in heures(S, now, now + dt.timedelta(hours=24)) if x[5] == 1]
    i = next((k for k, x in enumerate(H) if x[3] >= seuil), None)
    if i is None or H[i][0] > now + dt.timedelta(hours=12): return None
    # l'épisode : jusqu'à la dernière heure au-dessus du seuil (trous de 3 h au plus)
    f, k = i, i
    while k < len(H) and k - f <= 3:
        if H[k][3] >= seuil: f = k
        k += 1
    mx = max(x[3] for x in H[i:f + 1])
    if mx > RAF_MAX: print(f'  vent {v["n"]} : {mx:.0f} km/h, impossible : pas d’alerte'); return None
    fin = H[f][0] + dt.timedelta(hours=1)
    deb = H[i][0]
    quand = 'dès maintenant' if deb <= now + dt.timedelta(minutes=30) else 'à partir de ' + moment(deb, now)
    return dict(titre=f'Rafales jusqu’à {round(mx / 5) * 5}{NB}km/h à {v["n"]}', texte=f'{quand[0].upper() + quand[1:]}, jusqu’à {moment(fin, now)} environ. Rentre ce qui peut s’envoler sur le balcon.',
                ttl=6 * 3600, urgence='normal', etat=('vent', iso(fin)))

def regle_vigi(v, s, M, now, E):
    V = M.vigi
    if not V: return None
    dep = v.get('dep')
    if not dep:
        i = M.commune(v); dep = M.C[i][2] if i is not None else None
    L = [x for x in (V.get('dep') or {}).get(dep, []) if lit_t(x[3]) > now and x[1] >= SEUILS['vigi'][s]]
    deja = set(E.get('vigi') or [])
    N = [x for x in L if f'{x[0]}-{x[1]}-{x[2][:13]}' not in deja]
    if not N: return None
    rouge = any(x[1] == 4 for x in N)
    if calme(now) and not rouge: return None
    N.sort(key=lambda x: (-x[1], x[2]))
    x = N[0]
    ph = ' et '.join(dict.fromkeys(PHEN.get(y[0], 'phénomène') for y in N if y[1] == x[1]))
    debut = lit_t(x[2])
    q = ('à partir de ' + moment(debut, now) if debut > now else 'en cours') + ', jusqu’à ' + moment(lit_t(x[3]), now)
    cles = sorted(deja | {f'{y[0]}-{y[1]}-{y[2][:13]}' for y in L})[-30:]
    return dict(titre=f'Vigilance {COUL[x[1]]} {ph} – {DEPN.get(dep, dep)}', texte=f'{q[0].upper() + q[1:]}. Les détails sont sur le site de Météo-France.',
                ttl=12 * 3600, urgence='high' if rouge else 'normal', etat=('vigi', cles), vigi=True, niveau=x[1])

# ---------- neige à Noël et au Nouvel An (page #noel, branche noel) ----------
NOEL = {}
def noel_donnees(D):
    """jour.json et v.json de la branche noel (chances par point : communes de site/communes.json, puis villes voisines, puis stations)."""
    if 'x' not in NOEL:
        j, v = D.json('noel', 'jour.json'), D.json('noel', 'v.json')
        NOEL['x'] = (j, {k: np.frombuffer(base64.b64decode(x), dtype=np.uint8) for k, x in v.items() if isinstance(x, str) and k != 'maj'}, v) if j and v else None
    return NOEL['x']
def noel_point(v, M, brut):
    if v['id'].startswith('c') and v['id'][1:] in M.insee: return M.insee[v['id'][1:]]
    s = v['id'][2:] if v['id'].startswith('x-') else slug(v['n'])
    L = [slug(e[0]) for e in brut.get('etr', [])] + [slug(e[0]) for e in brut.get('st', [])]
    return brut['nc'] + L.index(s) if s in L else None
def regle_noel(v, s, M, now, E):
    """une notification quand la chance de neige (Noël ou Nouvel An) franchit le seuil choisi (30 % ou 60 %), une seule fois par fête,
    puis la veille si elle tient toujours ; en journée seulement (9 h - 21 h), jamais en climatologie seule (ce n'est pas une prévision)."""
    l = loc(now)
    if not (9 <= l.hour < 21): return None
    X = noel_donnees(M.D)
    if not X: return None
    J, V, brut = X
    if not hasattr(M, 'insee'): M.insee = {c[1]: i for i, c in enumerate(M.C)}
    i = noel_point(v, M, brut)
    if i is None: return None
    seuil, deja = (30 if s == 1 else 60), list(E.get('noel') or [])
    for k in ('noel', 'nouvelan'):
        ev = (J.get('evenements') or {}).get(k)
        if not ev or ev['phase'] == 'clim' or ev['avance_j'] < 0 or k not in V or i >= len(V[k]): continue
        p, c = int(V[k][i]), int(V[k + '_c'][i]) if k + '_c' in V else None
        nom, base = ('Noël' if k == 'noel' else 'le Nouvel An'), f"{k}{J.get('saison')}"
        if p >= seuil and base + f'-{seuil}' not in deja:
            hier = next((x['hier'] for x in ev.get('top_villes', []) + ev.get('grandes', []) if x['i'] == i and 'hier' in x), None)
            return dict(titre=f'Neige possible pour {nom} à {v["n"]} : {p}{NB}%', texte=(f'Hier {hier}{NB}%. ' if hier is not None else '') + (f'D’habitude {c}{NB}%. ' if c is not None else '') + 'Ça peut encore bouger : on te redit la veille.',
                        ttl=12 * 3600, urgence='normal', etat=('noel', (deja + [base + f'-{seuil}'])[-8:]), pct=p)
        if base + f'-{seuil}' in deja and ev['avance_j'] <= 1.5 and base + '-veille' not in deja:
            txt = f'{p}{NB}% de chances, ' + ('ça se confirme.' if p >= seuil else 'moins qu’annoncé.')
            cm = V.get(k + '_d'); cm = int(cm[i]) / 2 if cm is not None and i < len(cm) and cm[i] != 255 else None
            if cm and cm >= 1: txt += f' Environ {round(cm)}{NB}cm prévus.'
            return dict(titre=f'{nom[0].upper() + nom[1:]} à {v["n"]} : {"neige en vue" if p >= seuil else "neige moins probable"}', texte=txt, ttl=12 * 3600, urgence='normal', etat=('noel', (deja + [base + '-veille'])[-8:]), pct=p)
    return None

REGLES = [('vigi', regle_vigi), ('pluie', regle_pluie), ('vent', regle_vent), ('neige', regle_neige), ('gel', regle_gel), ('noel', regle_noel)]

def evalue(abo, M, now, email=False):
    """notifications à envoyer à cet abonné, et son nouvel état. email=True : abonné par email (un email par jour et par alerte et par
    ville, sauf vigilance qui monte d'un cran ; MAX_JOUR_EMAIL emails par jour, comptés par passage et non par alerte)."""
    E0 = abo.get('etat') or {}
    E = json.loads(json.dumps(E0))
    R, out = abo.get('reglages') or {}, []
    jour = loc(now).date().isoformat()
    cpt = E.get('j', {}).get('n', 0) if E.get('j', {}).get('d') == jour else 0
    plein = email and cpt >= MAX_JOUR_EMAIL
    for v in (abo.get('villes') or [])[:3]:
        Ev = E.setdefault(v['id'], {})
        for typ, f in REGLES:
            s = int(R.get(typ) or 0)
            if not s: continue
            # ville réservée à certaines alertes (t, ex. ['noel'] depuis la page #noel) ; l'alerte Noël ne vaut que pour une ville choisie pour elle
            if v.get('t') and typ not in v['t'] or typ == 'noel' and 'noel' not in (v.get('t') or []): continue
            try: n = f(v, s, M, now, Ev)
            except Exception as e: print(f'  règle {typ} {v["id"]} : {e!r}'[:200]); n = None
            if not n: continue
            if email:
                k, val = n.pop('etat'); Ev[k] = val   # l'épisode est noté même s'il ne part pas : pas de rattrapage le lendemain
                vu = (Ev.get('m') or {}).get(typ)
                if n.get('vigi'):
                    if vu and vu.split(':')[0] == jour and int(vu.split(':')[1]) >= n['niveau']: continue
                    Ev.setdefault('m', {})[typ] = f'{jour}:{n["niveau"]}'
                else:
                    if vu == jour or plein: continue
                    Ev.setdefault('m', {})[typ] = jour
                n.pop('vigi', None)
                out.append(dict(n, type=typ, ville=v['id'], nom=v['n'], t=iso(now)))
                continue
            if not n.get('vigi') and cpt >= MAX_JOUR: continue
            k, val = n.pop('etat'); Ev[k] = val
            if not n.pop('vigi', False): cpt += 1
            out.append(dict(n, type=typ, ville=v['id'], tag=f'{typ}-{v["id"]}', t=iso(now)))
    if email and any(n['type'] != 'vigi' for n in out): cpt += 1
    if out: E['j'] = {'d': jour, 'n': cpt}
    # villes plus suivies : leur état est oublié
    ids = {v['id'] for v in abo.get('villes') or []}
    for k in [k for k in E if k != 'j' and k not in ids]: del E[k]
    return out, (E if E != E0 else None)

# ---------- emails : priorité et date limite ----------
def priorite(n):
    """0 vigilance rouge, 1 orange, 2 pluie dans l'heure, 3 vent, neige, gel et vigilance jaune, 4 neige à Noël."""
    if n['type'] == 'vigi': return {4: 0, 3: 1}.get(n.get('niveau'), 3)
    return {'pluie': 2, 'noel': 4}.get(n['type'], 3)
def expire(n, now):
    """au-delà, l'alerte n'a plus de sens : sa durée de vie (pluie : 30 min), et jamais après 22 h (heures calmes) sauf vigilance rouge."""
    t = now + dt.timedelta(seconds=n['ttl'])
    if not (n['type'] == 'vigi' and n.get('niveau') == 4):
        l = loc(now)
        if l.hour < NUIT[0]: t = min(t, dt.datetime.combine(l.date(), dt.time(NUIT[0]), PARIS))
    return t
def envoi_email(abo, N, now):
    """un email (les alertes d'un même passage regroupées, la plus importante d'abord) pour la file d'attente du service."""
    N = sorted(N, key=priorite)
    A = [dict({k: n[k] for k in ('type', 'ville', 'nom', 'titre', 'texte') if k in n}, expire=iso(expire(n, now)), **({'niveau': n['niveau']} if 'niveau' in n else {}), **({'pct': n['pct']} if 'pct' in n else {})) for n in N]
    A = [a for a in A if lit_t(a['expire']) > now]
    if not A: return None
    return {'id': abo['id'], 'priorite': min(priorite(n) for n in N), 'expire': max(a['expire'] for a in A), 'alertes': A}

# ---------- envoi ----------
def envoie(abo, n, vapid, local=None):
    """True envoyé, False échec passager, 'mort' abonnement à retirer."""
    from pywebpush import webpush, WebPushException
    corps = json.dumps({k: n[k] for k in ('titre', 'texte', 'ville', 'type', 'tag', 't')}, ensure_ascii=False)
    sub = {'endpoint': local or abo['endpoint'], 'keys': {'p256dh': abo['p256dh'], 'auth': abo['auth']}}
    try:
        webpush(sub, corps, vapid_private_key=vapid, vapid_claims={'sub': CONTACT}, ttl=n['ttl'], headers={'Urgency': n['urgence'], 'Topic': re.sub(r'[^A-Za-z0-9_-]', '', n['tag'])[:32]}, timeout=20)
        return True
    except WebPushException as e:
        st = e.response.status_code if e.response is not None else None
        if st in (404, 410): return 'mort'
        print(f'  envoi refusé ({st}) : {str(e)[:160]}'); return False
    except Exception as e:
        print(f'  envoi impossible : {e!r}'[:200]); return False

# ---------- appli mobile : Firebase Cloud Messaging (API HTTP v1) ----------
class FCM:
    """envoi aux jetons de l'appli (abonnements « fcm:<jeton> ») avec le compte de service Firebase (JSON, ou JSON en base64).
    local : adresse d'essai qui reçoit les messages à la place de Firebase (sans compte de service)."""
    def __init__(self, brut=None, local=None):
        self.local, self.compte, self.jeton, self.fin = local, None, None, 0
        brut = (brut or '').strip()
        if brut and not local:
            self.compte = json.loads(brut if brut.startswith('{') else base64.b64decode(brut))
            self.url = f"https://fcm.googleapis.com/v1/projects/{self.compte['project_id']}/messages:send"
        self.s = requests.Session()
    @classmethod
    def depuis_env(cls, local=None):
        if local: return cls(local=local)
        brut = os.environ.get('FIREBASE_SERVICE_ACCOUNT')
        if not brut: return None
        try: return cls(brut)
        except Exception as e: print(f'FIREBASE_SERVICE_ACCOUNT illisible ({type(e).__name__}) : pas d’envoi vers l’appli'); return None
    def auth(self):
        if self.jeton and time.time() < self.fin - 300: return self.jeton
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import padding
        b = lambda x: base64.urlsafe_b64encode(x).rstrip(b'=').decode()
        t = int(time.time()); uri = self.compte.get('token_uri') or 'https://oauth2.googleapis.com/token'
        m = b(json.dumps({'alg': 'RS256', 'typ': 'JWT'}).encode()) + '.' + b(json.dumps({'iss': self.compte['client_email'], 'aud': uri, 'iat': t, 'exp': t + 3600,
            'scope': 'https://www.googleapis.com/auth/firebase.messaging'}).encode())
        cle = serialization.load_pem_private_key(self.compte['private_key'].encode(), password=None)
        r = self.s.post(uri, data={'grant_type': 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion': m + '.' + b(cle.sign(m.encode(), padding.PKCS1v15(), hashes.SHA256()))}, timeout=30)
        r.raise_for_status(); j = r.json()
        self.jeton, self.fin = j['access_token'], time.time() + int(j.get('expires_in', 3600))
        print('::add-mask::' + self.jeton)
        return self.jeton
    @staticmethod
    def message(jeton, n):
        """notification visible sur le téléphone ; data.ville : toucher la notification ouvre la ville (site/app.js, bloc NATIF)"""
        tag = re.sub(r'[^A-Za-z0-9_-]', '', n['tag'])[:60]
        haute = n.get('urgence') == 'high'
        return {'message': {'token': jeton,
            'notification': {'title': n['titre'], 'body': n['texte']},
            'data': {k: str(n[k]) for k in ('ville', 'type', 'tag', 't') if n.get(k) is not None},
            'android': {'priority': 'high' if haute else 'normal', 'ttl': f"{int(n['ttl'])}s", 'collapse_key': tag,
                        'notification': {'tag': tag, 'channel_id': 'alertes', 'icon': 'ic_stat_embellie', 'color': '#0B5CF0', 'sound': 'default'}},
            'apns': {'headers': {'apns-priority': '10' if haute else '5', 'apns-expiration': str(int(time.time()) + int(n['ttl'])), 'apns-collapse-id': tag},
                     'payload': {'aps': {'sound': 'default', 'thread-id': n.get('type') or 'alertes'}}}}}
    def envoie(self, abo, n):
        """True envoyé, False échec passager, 'mort' jeton à retirer."""
        corps = self.message(abo['endpoint'][4:], n)
        try:
            if self.local: r = self.s.post(self.local, json=corps, timeout=20)
            else: r = self.s.post(self.url, json=corps, headers={'authorization': 'Bearer ' + self.auth()}, timeout=20)
        except Exception as e:
            print(f'  appli : envoi impossible : {e!r}'[:200]); return False
        if r.ok: return True
        t = r.text[:300]
        if r.status_code == 404 or 'UNREGISTERED' in t or (r.status_code == 400 and 'registration token' in t.lower()): return 'mort'
        print(f'  appli : envoi refusé ({r.status_code}) : {t[:160]}'); return False

# ---------- le service des alertes (Lovable) ----------
def jeton_oidc():
    u, t = os.environ.get('ACTIONS_ID_TOKEN_REQUEST_URL'), os.environ.get('ACTIONS_ID_TOKEN_REQUEST_TOKEN')
    if not u or not t: raise SystemExit('pas de jeton OIDC (permissions: id-token: write ?)')
    r = requests.get(u + '&audience=' + AUDIENCE, headers={'authorization': 'bearer ' + t}, timeout=30); r.raise_for_status()
    return r.json()['value']
def service(jeton, corps):
    for essai in range(3):
        try:
            r = requests.post(SERVICE, json=corps, headers={'authorization': 'Bearer ' + jeton}, timeout=60)
            if r.status_code < 500 or r.status_code == 503: return r
        except requests.RequestException as e: print('service :', repr(e)[:120])
        time.sleep(4 * (essai + 1))
    return None

def emails(jeton, LE, M, now, a):
    """abonnés par email : calcul (mêmes règles), mise en file chez le service, puis envoi par lots jusqu'à ce que la file soit vide."""
    envois, etats = [], []
    for abo in LE:
        N, E = evalue(abo, M, now, email=True)
        x = envoi_email(abo, N, now) if N else None
        if x: envois.append(x)
        if E is not None: etats.append({'id': abo['id'], 'etat': E, 'envoye': bool(x)})
        if x or E is not None: abo['etat'] = E if E is not None else abo.get('etat')
    print(f'{len(envois)} email(s) d’alerte à envoyer')
    if a.simuler or a.emails:
        for x in envois:
            print(f'  [email {x["priorite"]}] ' + ' + '.join(f'{n["titre"]} — {n["texte"]}' for n in x['alertes']))
        if a.emails and not a.simuler:
            json.dump(LE, open(a.emails, 'w'), ensure_ascii=False, indent=1); print('état gardé dans', a.emails)
        return
    # mise en file : 40 emails et 40 états au plus par appel ; un échec laisse l'état tel quel (nouvel essai au prochain passage)
    ids = sorted({x['id'] for x in envois} | {e['id'] for e in etats})
    for i in range(0, len(ids), 40):
        G = set(ids[i:i + 40])
        r = service(jeton, {'action': 'emails-file', 'envois': [x for x in envois if x['id'] in G], 'etats': [e for e in etats if e['id'] in G]})
        if r is None or not r.ok: print('mise en file impossible :', r and r.status_code, r is not None and r.text[:160]); return
    # envoi : 20 par appel (vigilances d'abord), tant qu'il en reste et que ça avance
    for k in range(25):
        r = service(jeton, {'action': 'emails-envoi'})
        if r is None or not r.ok: print('envoi des emails impossible :', r and r.status_code, r is not None and r.text[:160]); return
        j = r.json()
        print(f'  emails : {j.get("envoyes")} envoyé(s), {j.get("echecs")} échec(s), {j.get("annules")} retiré(s), {j.get("restants")} en attente' + (' — quota SES du jour presque atteint : vigilances seulement' if j.get('serre') else ''))
        if k == 0 and j.get('quota'): print('  quota SES :', j['quota'])
        if not j.get('restants') or not j.get('envoyes'): break

# ---------- excuses du 20/12 (alertes « 255 km/h » et neige envoyées par erreur à 20 h 02) : lancement unique, à la main (--excuses) ----------
EXC_VILLES = {'Cozes', 'Bourcq', 'Veuxhaulles-sur-Aube', 'Houplines', 'Mouthiers-sur-Boëme', 'Évian-les-Bains', 'Estréelles', 'Montauban',
              'Saint-Martin-Lestra', 'Le Puy-en-Velay', 'Saint-Contest', 'Meaux', 'Souillac'}
EXC_TITRE = 'Désolé : fausse alerte ce soir'
EXC_PUSH = 'Vers 20 h, tu as reçu par erreur une alerte de vent (255 km/h) ou de neige. Un bug avait mal lu nos données : aucune tempête ni neige n’est prévue. C’est corrigé, désolé !'
EXC_MAIL = ('Vers 20 h, tu as reçu de la part d’Embellie une alerte annonçant des rafales jusqu’à 255 km/h et/ou de la neige. Cette alerte était fausse : aucune tempête '
            'ni chute de neige n’est prévue chez toi. Un bug a fait lire à notre outil des données mal assemblées ; nous l’avons corrigé dans la soirée et ajouté des '
            'vérifications : une valeur impossible ne peut plus déclencher d’alerte. Toutes nos excuses, et merci de ta confiance. Raph, Embellie')
def excuses(a):
    now = dt.datetime.now(dt.timezone.utc); jeton = jeton_oidc()
    r = service(jeton, {'action': 'liste'})
    if r is None or not r.ok: raise SystemExit(f'service : {r and r.status_code}')
    j = r.json(); L, vapid, LE = j['abonnements'], j['vapid']['private'], j.get('emails') or []; print('::add-mask::' + vapid)
    P, M_ = [], []
    for abo in L:   # notifications : une ville touchée à 20 h 02 dont l'état garde une alerte vent ou neige
        E = abo.get('etat') or {}
        v = next((v for v in abo.get('villes') or [] if v.get('n') in EXC_VILLES and any(k in (E.get(v['id']) or {}) for k in ('vent', 'neige'))), None)
        if v: P.append((abo, dict(titre=EXC_TITRE, texte=EXC_PUSH, ville=v['id'], type='info', tag='excuses-20dec', t=iso(now), ttl=12 * 3600, urgence='normal')))
    jour = '2026-12-20'
    for abo in LE:   # emails : une alerte vent ou neige envoyée aujourd'hui
        E = abo.get('etat') or {}
        for v in abo.get('villes') or []:
            m = (E.get(v['id']) or {}).get('m') or {}
            typ = next((k for k in ('vent', 'neige') if m.get(k) == jour), None)
            if typ:
                M_.append({'id': abo['id'], 'priorite': 3, 'expire': iso(now + dt.timedelta(hours=12)),
                           'alertes': [dict(type=os.environ.get('EXCUSES_TYPE', typ), ville=v['id'], nom=v['n'], titre=EXC_TITRE, texte=EXC_MAIL, expire=iso(now + dt.timedelta(hours=12)))]}); break
    print(f'excuses : {len(P)} notification(s), {len(M_)} email(s) ;', sorted({n["ville"] for _, n in P}), [x['alertes'][0]['nom'] for x in M_])
    if len(P) > 30 or len(M_) > 8: raise SystemExit('excuses : plus de destinataires que prévu, rien envoyé')
    fcm = FCM.depuis_env(None); ok = 0
    if os.environ.get('EXCUSES_EMAILS_SEULS'): P = []   # 2e essai : les notifications sont déjà parties
    for abo, n in P:
        fc = str(abo.get('endpoint', '')).startswith('fcm:')
        if fc and not fcm: print('  appli sans compte Firebase : laissée de côté'); continue
        res = fcm.envoie(abo, n) if fc else envoie(abo, n, vapid)
        print('  notification', '[appli]' if fc else '[web]', n['ville'], ':', res); ok += res is True
    if M_:
        r = service(jeton, {'action': 'emails-file', 'envois': M_, 'etats': []})
        print('  emails en file :', r and r.status_code, r is not None and r.text[:300], '; envoyés :', json.dumps(M_, ensure_ascii=False)[:300])
        for k in range(5):
            r = service(jeton, {'action': 'emails-envoi'})
            if r is None or not r.ok: print('  envoi des emails impossible :', r and r.status_code); break
            jj = r.json(); print(f'  emails : {jj.get("envoyes")} envoyé(s), {jj.get("echecs")} échec(s), {jj.get("restants")} en attente')
            if not jj.get('restants') or not jj.get('envoyes'): break
    print(f'excuses : {ok} notification(s) envoyée(s)')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--donnees'); ap.add_argument('--abonnements'); ap.add_argument('--emails'); ap.add_argument('--maintenant')
    ap.add_argument('--simuler', action='store_true'); ap.add_argument('--push-local'); ap.add_argument('--vapid')
    ap.add_argument('--fcm-local', help='essai : adresse qui reçoit les messages de l’appli (FCM) à la place de Firebase')
    ap.add_argument('--ses-domaine', choices=['etat', 'creer'], help='identité embelliemeteo.com dans Amazon SES : état, ou création, et enregistrements DKIM à ajouter')
    ap.add_argument('--excuses', action='store_true', help='excuses du 20/12 (une seule fois, à la main)')
    a = ap.parse_args()
    if a.excuses: excuses(a); return
    if a.ses_domaine:
        r = service(jeton_oidc(), {'action': 'ses-domaine', 'creer': a.ses_domaine == 'creer'})
        print('ses-domaine :', r and r.status_code); print(json.dumps(r.json() if r is not None and r.ok else (r and r.text[:400]), ensure_ascii=False, indent=1)); return
    now = lit_t(a.maintenant) if a.maintenant else dt.datetime.now(dt.timezone.utc)
    print('alertes :', iso(now), f'({loc(now):%H:%M} à Paris)', '— heures calmes' if calme(now) else '')
    jeton = None
    if a.abonnements or a.emails:
        L = json.load(open(a.abonnements)) if a.abonnements else []; vapid = a.vapid
        LE = json.load(open(a.emails)) if a.emails else []
    else:
        jeton = jeton_oidc()
        r = service(jeton, {'action': 'liste'})
        if r is None or r.status_code in (404, 503): print('service des alertes pas encore en ligne : rien à faire'); return
        if not r.ok: raise SystemExit(f'service : {r.status_code} {r.text[:200]}')
        j = r.json(); L, vapid, LE = j['abonnements'], j['vapid']['private'], j.get('emails') or []
        print('::add-mask::' + vapid)
    print(f'{len(L)} abonnement(s) aux notifications, {len(LE)} par email')
    actifs = lambda X: [x for x in X if x.get('villes') and any(int(v or 0) for v in (x.get('reglages') or {}).values())]
    L, LE = actifs(L), actifs(LE)
    # appli mobile (fcm:…) : sans compte de service Firebase, ses abonnements sont laissés de côté (état inchangé, rien d'envoyé)
    a.fcm = FCM.depuis_env(a.fcm_local)
    nf = sum(1 for x in L if str(x.get('endpoint', '')).startswith('fcm:'))
    if nf: print(f'{nf} abonnement(s) de l’appli mobile' + ('' if a.fcm or a.simuler else ' laissés de côté : secret FIREBASE_SERVICE_ACCOUNT absent'))
    if nf and not a.fcm and not a.simuler: L = [x for x in L if not str(x.get('endpoint', '')).startswith('fcm:')]
    if not L and not LE: return
    D = Donnees(a.donnees)
    M = Meteo(D)
    if any(int((x.get('reglages') or {}).get('vigi') or 0) for x in L + LE): M.vigi = vigilance(D, now)
    print('données :', 'prévisions', M.P and M.P['run'], '· pluie dans l’heure', M.Q and M.Q['t'], '· vigilance', M.vigi and M.vigi.get('maj'))
    if L: notifications(jeton, L, M, now, a, vapid)
    if LE: emails(jeton, LE, M, now, a)

def notifications(jeton, L, M, now, a, vapid):
    A, etats = [], []
    for abo in L:
        N, E = evalue(abo, M, now)
        for n in N: A.append((abo, n))
        if E is not None: etats.append([abo, E, bool(N)])
    print(f'{len(A)} notification(s) à envoyer')
    morts = set()
    if a.simuler:
        for abo, n in A: print(f'  [{n["type"]}]' + (' [appli]' if str(abo.get('endpoint', '')).startswith('fcm:') else '') + f' {n["titre"]} — {n["texte"]}')
    else:
        with ThreadPoolExecutor(16) as ex:
            res = list(ex.map(lambda x: a.fcm.envoie(x[0], x[1]) if str(x[0].get('endpoint', '')).startswith('fcm:') else envoie(x[0], x[1], vapid, a.push_local), A))
        for (abo, n), r in zip(A, res):
            print(f'  [{n["type"]}] {n["titre"]} : {"envoyée" if r is True else "abonnement disparu" if r == "mort" else "échec"}')
            if r == 'mort': morts.add(abo['id'])
            if r is False:   # échec passager : l'état de cette alerte n'est pas gardé, nouvel essai au prochain passage
                for e in etats:
                    if e[0] is abo: e[1][n['ville']].pop(n['type'], None)
    maj = [{'id': abo['id'], 'etat': E, 'envoye': s} for abo, E, s in etats if abo['id'] not in morts]
    if a.abonnements:
        for abo, E, _ in etats: abo['etat'] = E
        json.dump([x for x in L if x['id'] not in morts], open(a.abonnements, 'w'), ensure_ascii=False, indent=1)
        print('état gardé dans', a.abonnements)
        return
    if jeton is None: return
    for i in range(0, max(len(maj), 1), 40):
        r = service(jeton, {'action': 'maj', 'etats': maj[i:i + 40], 'supprimer': sorted(morts) if i == 0 else []})
        if r is None or not r.ok: print('mise à jour de l’état impossible :', r and r.status_code)
    print(f'état mis à jour : {len(maj)} · abonnements retirés : {len(morts)}')

if __name__ == '__main__':
    main()
