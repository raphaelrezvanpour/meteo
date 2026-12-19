"""Sondes légères (18/12) : dernier run COMPLET de chaque modèle chez son fournisseur, avec requests seulement (ni eccodes ni numpy) : utilisables
par la collecte (parallele.py sonde, modeles.arpege / icon_eu, ich2.py) ET par la boucle du radar (outils/relance_collecte.py), qui relance la
collecte dès qu'un modèle important a un run plus récent que celui utilisé.

Pourquoi (18/12, Raph : « quand on sort la mise à jour, on sort avec tous les modèles actualisés ») : la collecte de 15 h 48 UTC a pris AROME 12 UTC
mais ARPEGE et ICON-EU de 06 UTC, alors que leurs runs de 12 UTC étaient complets depuis 15 h 16 et 15 h 14 : modeles.arpege / icon_eu et leurs
sondes ne regardaient que les runs d'au moins 4 h (now − 4 h), donc jamais le run de 12 UTC avant 16 h. Ici : on part du cycle en cours et on
remonte, en ne retenant qu'un run COMPLET (dernier fichier de la portée lue par la collecte publié).

Heures de publication mesurées (outils/fraicheur_mesure.py heures, Last-Modified des fichiers, runs du 16 au 18/12) : voir DELAI ; elles servent
à la boucle du radar pour regrouper les modèles qui arrivent à quelques minutes d'écart (outils/relance_collecte.py)."""
import datetime as dt, json, os, re, time
import requests
UTC = dt.timezone.utc
MF = ['https://files.data.gouv.fr/meteofrance-pnt/pnt', 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt']   # mêmes miroirs que collecte.BASE
DW = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p'   # = modeles.DW
GFS = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
ECMWF = 'https://storage.googleapis.com/ecmwf-open-data'   # = collecte.MIROIRS_IFS[0] (copie Google depuis le 19/12)
GA_FIN = '085H096H'                                         # ARPEGE : dernier paquet lu par modeles.arpege (GA[-1]) ; la partie veut 96 h
CYCLE = dict(arome=3, arpege=6, icon=6, gfs=6, ifs=12, ch2=6)
# délai typique (h après l'heure du run) où le run est COMPLET pour la collecte, par heure du run ; mesuré du 16 au 18/12 (Last-Modified) :
#  AROME 0,01° 51 h (SP1) ; ARPEGE 0,1° paquet 085H096H ; ICON-EU T_2M +120 h (TOT_PREC, HZEROCL, SNOW_GSP à la même minute) ; GFS 0,5° f384 ;
#  IFS : index de toutes les échéances déposé d'un coup (07 h 34 / 19 h 34) ; ICON-CH2 : T_2M +120 h chez MeteoSwiss (STAC), copie Open-Meteo ~même heure
DELAI = dict(arome={0: 3.0, 3: 2.8, 6: 5.3, 9: 4.5, 12: 3.9, 15: 3.9, 18: 5.1, 21: 4.4}, arpege={0: 3.6, 6: 4.5, 12: 3.3, 18: 4.5},
             icon=3.2, gfs=5.3, ifs=7.6, ch2=3.2)
log = lambda *a: print(*a, flush=True)
_S = None
def session():
    """Session HTTP gardée (connexions réutilisées : chez le DWD, 120 fichiers en 2,2 s au lieu de 13,5 s, essai du 18/12)."""
    global _S
    if _S is None:
        _S = requests.Session(); _S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=8, pool_maxsize=32))
    return _S
def delai(m, r):
    d = DELAI[m]; return d.get(r.hour, max(d.values())) if isinstance(d, dict) else d
def cycles(m, now=None, n=5):
    """Runs candidats du modèle m, du cycle en cours au plus ancien (n runs)."""
    now = now or dt.datetime.now(UTC); c = CYCLE[m]; r = now.replace(hour=now.hour // c * c, minute=0, second=0, microsecond=0)
    return [r - dt.timedelta(hours=c * k) for k in range(n)]
I = lambda r: r.strftime('%Y-%m-%dT%H:00:00Z')

def existe_mf(p):
    """Fichier Météo-France publié en entier sur l'un des deux miroirs (4 premiers octets « GRIB ») : même test que collecte.existe."""
    for b in MF[::-1]:
        try:
            r = session().get(f'{b}/{p}', timeout=20, headers={'Range': 'bytes=0-3'})
            if r.status_code == 206 and r.content == b'GRIB': return True
        except requests.RequestException: pass
    return False
def la(u, t=20):
    try: return session().head(u, timeout=t).status_code == 200
    except requests.RequestException: return False

def arpege(now=None):
    """ARPEGE 0,1° : dernier run dont le paquet 085H096H (SP1) est publié (modeles.arpege lit jusqu'à 96 h ; la partie n'est complète qu'à 96 h)."""
    for r in cycles('arpege', now):
        if existe_mf(f'{I(r)}/arpege/01/SP1/arpege__01__SP1__{GA_FIN}__{I(r)}.grib2'): return r
    return None
def icon(now=None):
    """ICON-EU : dernier run dont T_2M à +120 h est publié (même test que modeles.icon_eu)."""
    for r in cycles('icon', now):
        if la(f'{DW}/T_2M/r/{r:%Y-%m-%dT%H}:00/s/PT120H00M.grib2'): return r
    return None
def gfs(now=None, fin=384):
    """GFS 0,5° : dernier run dont l'index de f384 est publié (même test que modeles.gfs)."""
    for r in cycles('gfs', now, 6):
        if la(f'{GFS}/gfs.{r:%Y%m%d}/{r:%H}/atmos/gfs.t{r:%H}z.pgrb2.0p50.f{fin:03d}.idx'): return r
    return None
def ifs(now=None, fin=216):
    """IFS : dernier run de 00 / 12 UTC dont le fichier de l'échéance 216 h est complet (index ET dernier octet lisible : même test que collecte.run_ifs)."""
    for r in cycles('ifs', now, 4):
        u = lambda e: f'{ECMWF}/{r:%Y%m%d}/{r:%H}z/ifs/0p25/oper/{r:%Y%m%d%H}0000-{fin}h-oper-fc.{e}'
        try:
            q = session().get(u('index'), timeout=20)
            if q.status_code != 200: continue
            f = max(json.loads(l)['_offset'] + json.loads(l)['_length'] for l in q.text.splitlines() if l.strip())
            if session().get(u('grib2'), headers={'Range': f'bytes={f - 4}-{f - 1}'}, timeout=20).content == b'7777': return r
        except (requests.RequestException, ValueError): pass
    return None
def arome_nouveau(R, now=None):
    """Run AROME plus récent que R (3, 6 ou 9 h après) déjà publié assez loin pour la collecte (même règle que l'ancien NOUVEAU de radar.yml :
    l'échéance min(51, heures écoulées depuis le run + 30) présente pour SP1, SP2, SP3 à 0,01°). Renvoie ce run ou None."""
    import math
    now = now or dt.datetime.now(UTC)
    for k in (3, 2, 1):
        d = R + dt.timedelta(hours=3 * k)
        if d > now: continue
        h = min(51, math.ceil((now - d).total_seconds() / 3600) + 30)
        if all(existe_mf(f'{I(d)}/arome/001/{q}/arome__001__{q}__{h:02d}H__{I(d)}.grib2') for q in ('SP1', 'SP2', 'SP3')): return d
    return None

# ---------------- ICON-CH2 : copie Open-Meteo (bucket public « openmeteo ») et MeteoSwiss (STAC data.geo.admin.ch)
OM = 'https://openmeteo.s3.amazonaws.com'
def ch2_openmeteo(now=None, pas_min=97):
    """Dernier run complet de la copie Open-Meteo (temperature_2m.om, precipitation.om et meta.json présents, >= pas_min instants), sans s3fs."""
    now = now or dt.datetime.now(UTC)
    for r in cycles('ch2', now, 8):
        p = f'data_run/meteoswiss_icon_ch2/{r:%Y/%m/%d/%H%M}Z'
        if not (la(f'{OM}/{p}/temperature_2m.om') and la(f'{OM}/{p}/precipitation.om')): continue
        try: M = session().get(f'{OM}/{p}/meta.json', timeout=20).json()
        except Exception: continue
        vt = M.get('valid_times') or M.get('time') or []
        if vt and len(vt) < pas_min: continue
        return r
    return None
STAC = 'https://data.geo.admin.ch/api/stac/v1'
COL_CH2 = 'ch.meteoschweiz.ogd-forecasting-icon-ch2'
def stac_cherche(**q):
    """Recherche STAC (POST /search) dans la collection ICON-CH2 ; renvoie le JSON (features, links)."""
    r = session().post(f'{STAC}/search', json={'collections': [COL_CH2], 'limit': 100, **q}, timeout=30); r.raise_for_status(); return r.json()
def horizon(h): return f'P{h // 24}DT{h % 24:02d}H00M00S'
def ch2_meteoswiss(now=None, fin=120, variables=('T_2M', 'TOT_PREC')):
    """Dernier run de MeteoSwiss dont le membre de contrôle est publié jusqu'à fin (h) pour chaque variable voulue."""
    for r in cycles('ch2', now, 4):
        try:
            if all(stac_cherche(**{'forecast:reference_datetime': I(r), 'forecast:variable': v, 'forecast:perturbed': False, 'forecast:horizon': horizon(fin)}).get('features') for v in variables): return r
        except Exception as e: log('ICON-CH2 MeteoSwiss : recherche impossible', I(r), repr(e)[:120])
    return None
def ch2(now=None):
    """Run qu'ich2.lire prendrait : le plus récent des deux (MeteoSwiss direct, sauf ICH2_SOURCE=openmeteo ; copie Open-Meteo, sauf ICH2_SOURCE=meteoswiss)."""
    src = os.environ.get('ICH2_SOURCE', '').strip().lower(); R = []
    if src != 'openmeteo': R.append(ch2_meteoswiss(now))
    if src != 'meteoswiss': R.append(ch2_openmeteo(now))
    R = [r for r in R if r]; return max(R) if R else None

SONDES = dict(arpege=arpege, icon=icon, gfs=gfs, ifs=ifs, ch2=ch2)
def toutes(now=None, noms=None):
    """Toutes les sondes en parallèle : {nom: run ou None} (une sonde en échec : None, jamais d'exception)."""
    from concurrent.futures import ThreadPoolExecutor
    noms = noms or list(SONDES)
    def un(m):
        t0 = time.time()
        try: r = SONDES[m](now)
        except Exception as e: log('sonde', m, 'en échec :', repr(e)[:150]); r = None
        return m, r, time.time() - t0
    with ThreadPoolExecutor(len(noms)) as ex: R = list(ex.map(un, noms))
    for m, r, t in R: log(f'  sonde {m} : {I(r) if r else "aucun run complet"} ({t:.1f} s)')
    return {m: r for m, r, _ in R}

if __name__ == '__main__':
    toutes()
