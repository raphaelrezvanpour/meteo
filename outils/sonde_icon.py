# Sonde d'ICON-EU (DWD, opendata.dwd.de) depuis une machine GitHub (19/12 : partie icon arrêtée par son budget de 9 min à 03 h 37 et 15 h 22 UTC,
# sans une ligne au journal : bloquée dans la première étape, température / pluie / vent, ~520 fichiers ; d'habitude 10 à 90 s). Ne publie rien.
# Lancer : workflow « Essai brouillard et soleil (agent) », script=sonde_icon.py ; args (facultatif, plusieurs possibles) :
#   heures   heure de dépôt (Last-Modified) de CHAQUE fichier lu par la collecte, pour les 3 derniers runs complets : les champs arrivent-ils après T_2M +120 h ?
#   vitesse  première étape de la collecte refaite sur le dernier run complet (mêmes fichiers, 12 fils, session gardée), avec la progression et les fichiers lents
#   om       copie d'ICON-EU dans les fichiers ouverts d'Open-Meteo sur AWS (bucket « openmeteo ») : existe-t-elle, quel run, à quelle heure ?
#   vitesse:N  la même avec N fils (ex. vitesse:32) : le débit est-il limité par connexion ?
#   attente  attend le prochain run (T_2M +120 h publié, 50 min au plus) puis refait aussitôt « vitesse » : le cas des pannes du 19/12
# Sans argument : heures vitesse om.
import sys, time, datetime as dt, re, requests
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
UTC = dt.timezone.utc
DW = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p'   # = modeles.DW
PAS = list(range(1, 79)) + list(range(81, 121, 3))           # = modeles.icon_eu
FICHIERS = ([(p, 0) for p in ('T_2M', 'CLAT', 'CLON', 'HSURF')] + [(p, h) for h in PAS for p in ('T_2M', 'TOT_PREC', 'VMAX_10M', 'U_10M', 'V_10M')]
            + [(p, h) for h in PAS if h <= 72 for p in ('CLCL', 'CLCM', 'CLCH')] + [('HZEROCL', h) for h in PAS if h >= 24]
            + [(p, h) for h in PAS if h >= 6 for p in ('SNOW_GSP', 'SNOW_CON')])
S = requests.Session(); S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=8, pool_maxsize=48))
log = lambda *a: print(*a, flush=True)
u = lambda r, p, h: f'{DW}/{p}/r/{r:%Y-%m-%dT%H}:00/s/PT{h:03d}H00M.grib2'
hm = lambda t: '—' if t is None else f'{t:%d/%m %H:%M:%S}'

def tete(url):
    try:
        q = S.head(url, timeout=(15, 30)); lm = q.headers.get('Last-Modified')
        return q.status_code, (parsedate_to_datetime(lm) if lm else None), int(q.headers.get('Content-Length') or 0)
    except Exception as e: return repr(e)[:60], None, 0
def runs(n=6):
    now = dt.datetime.now(UTC); r = now.replace(hour=now.hour // 6 * 6, minute=0, second=0, microsecond=0)
    return [r - dt.timedelta(hours=6 * k) for k in range(n)]
def complets(n=3):
    L = []
    for r in runs(8):
        s, lm, _ = tete(u(r, 'T_2M', 120))
        log(f'run {r:%d/%m %H} UTC : T_2M +120 h -> {s}, déposé {hm(lm)}')
        if s == 200: L.append((r, lm))
        if len(L) >= n: break
    return L

def heures():
    log('\n== heures de dépôt de chaque fichier lu par la collecte')
    for r, lm0 in complets(3):
        t = time.time()
        with ThreadPoolExecutor(16) as ex: R = list(ex.map(lambda f: (f, tete(u(r, *f))), FICHIERS))
        log(f'\nrun {r:%d/%m %H} UTC : {len(R)} fichiers en {time.time() - t:.0f} s ; T_2M +120 h déposé {hm(lm0)}')
        par = {}
        for (p, h), (s, lm, n) in R: par.setdefault(p, []).append((h, s, lm, n))
        tard = []
        for p, L in par.items():
            ok = [x for x in L if x[1] == 200]; lms = [x[2] for x in ok if x[2]]
            apres = [x for x in ok if x[2] and lm0 and x[2] > lm0]
            tard += [(p, x[0], x[2]) for x in apres]
            mo = sum(x[3] for x in ok) / max(1, len(ok)) / 1e6
            log(f'  {p:9s} {len(ok):3d}/{len(L):3d} présents ; dépôt {hm(min(lms) if lms else None)} -> {hm(max(lms) if lms else None)} ; '
                f'{len(apres)} après T_2M +120 h' + (f' (jusqu’à +{(max(x[2] for x in apres) - lm0).total_seconds() / 60:.0f} min)' if apres else '') +
                f' ; {mo:.1f} Mo en moyenne' + ('' if len(ok) == len(L) else f' ; absents : {[(x[0], x[1]) for x in L if x[1] != 200][:6]}'))
        if tard:
            tard.sort(key=lambda x: x[2]); log(f'  -> {len(tard)} fichiers déposés APRÈS T_2M +120 h ; les derniers : {[(p, h, f"{t:%H:%M:%S}") for p, h, t in tard[-8:]]}')
        tous = sorted(lm for _, (s, lm, _) in R if lm)
        if tous: log(f'  fenêtre de dépôt du run (fichiers lus) : {hm(tous[0])} -> {hm(tous[-1])} ({(tous[-1] - tous[0]).total_seconds() / 60:.0f} min)')

def vitesse(r=None, fils=12):
    if r is None:
        L = complets(1)
        if not L: log('aucun run complet'); return
        r = L[0][0]
    F = [('T_2M', 0), ('CLAT', 0), ('CLON', 0)] + [(p, h) for h in PAS for p in ('T_2M', 'TOT_PREC', 'VMAX_10M', 'U_10M', 'V_10M')]
    log(f'\n== première étape de la collecte, run {r:%d/%m %H} UTC : {len(F)} fichiers, {fils} fils, session gardée (12 : comme modeles.icon_eu)')
    t0 = time.time(); fait = [0]; octets = [0]; D = []
    def un(f):
        t = time.time()
        try: q = S.get(u(r, *f), timeout=(15, 60)); s = q.status_code; n = len(q.content)
        except Exception as e: s, n = repr(e)[:60], 0
        d = time.time() - t; D.append((d, f, s, n)); fait[0] += 1; octets[0] += n
        if fait[0] % 52 == 0: log(f'  {fait[0]}/{len(F)} fichiers en {time.time() - t0:.0f} s, {octets[0] / 1e6:.0f} Mo ({octets[0] / 1e6 / (time.time() - t0):.1f} Mo/s)')
    with ThreadPoolExecutor(fils) as ex: list(ex.map(un, F))
    T = time.time() - t0; D.sort(key=lambda x: -x[0]); err = {}
    for d, f, s, n in D:
        if s != 200: err[str(s)] = err.get(str(s), 0) + 1
    log(f'  total : {T:.0f} s, {octets[0] / 1e6:.0f} Mo ({octets[0] / 1e6 / T:.1f} Mo/s) ; erreurs : {err or "aucune"}')
    log(f'  fichiers les plus lents : {[(p, h, round(d, 1), s) for d, (p, h), s, _ in D[:10]]}')
    med = sorted(d for d, *_ in D)[len(D) // 2]; log(f'  durée médiane d’un fichier : {med:.2f} s')

def om():
    log('\n== copie d’ICON-EU chez Open-Meteo (AWS, bucket « openmeteo », fichiers ouverts)')
    B = 'https://openmeteo.s3.amazonaws.com'
    def liste(prefix):
        q = requests.get(B, params={'list-type': '2', 'prefix': prefix, 'delimiter': '/'}, timeout=30)
        return q.status_code, re.findall(r'<Prefix>([^<]+)</Prefix>', q.text)[1:], re.findall(r'<Key>([^<]+)</Key>.*?<LastModified>([^<]+)</LastModified>', q.text)
    try:
        for m in ('dwd_icon_eu', 'dwd_icon_d2', 'dwd_icon'):
            now = dt.datetime.now(UTC); vu = False
            for k in range(2):
                d = now - dt.timedelta(days=k); s, P, _ = liste(f'data_run/{m}/{d:%Y/%m/%d}/')
                if P:
                    vu = True; log(f'  {m} : {s}, runs du {d:%d/%m} : {[x.rstrip("/").split("/")[-1] for x in P]}')
                    s2, _, K = liste(P[-1]); log(f'    {P[-1]} : {len(K)} fichiers ; {[(k.split("/")[-1], t[11:19]) for k, t in K[:12]]}')
                    break
            if not vu: log(f'  {m} : rien sous data_run/ ({s})')
    except Exception as e: log('  Open-Meteo :', repr(e)[:150])

def attente():
    L = complets(1); r0 = L[0][0] if L else None; nouv = r0 + dt.timedelta(hours=6) if r0 else None
    log(f'\n== attente du run {hm(nouv)} UTC (50 min au plus)'); t = time.time()
    while time.time() - t < 3000:
        s, lm, _ = tete(u(nouv, 'T_2M', 120))
        if s == 200: log(f'  T_2M +120 h publié (déposé {hm(lm)}, vu à {dt.datetime.now(UTC):%H:%M:%S})'); vitesse(nouv); vitesse(nouv); return
        time.sleep(30)
    log('  pas encore publié : fin de l’attente')

log('Sonde ICON-EU', f'{dt.datetime.now(UTC):%Y-%m-%d %H:%M}', 'UTC')
for a in (sys.argv[1:] or ['heures', 'vitesse', 'om']):
    if a.startswith('vitesse:'): vitesse(fils=int(a.split(':')[1]))
    else: dict(heures=heures, vitesse=vitesse, om=om, attente=attente)[a]()
