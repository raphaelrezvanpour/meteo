"""Étude (18/12, demande de Raph : « quand on sort la mise à jour, on sort avec tous les modèles actualisés ») : à quelle heure chaque run
de chaque modèle est-il publié en entier ? Lit la date de dépôt (Last-Modified) des fichiers des derniers runs chez chaque fournisseur, sans rien
télécharger de gros. Ne publie rien.

  python outils/fraicheur_mesure.py heures        heures de publication (début / fin) des runs des ~2 derniers jours, modèle par modèle
  python outils/fraicheur_mesure.py stac          exploration de la collection ICON-CH2 de MeteoSwiss (STAC data.geo.admin.ch) : licence, éléments, fichiers
  python outils/fraicheur_mesure.py vitesse       vitesse de téléchargement d'ICON-EU chez le DWD (requêtes séparées / session gardée)
"""
import sys, json, time, datetime as dt, re
from concurrent.futures import ThreadPoolExecutor
import requests
UTC = dt.timezone.utc
log = lambda *a: print(*a, flush=True)
S = requests.Session(); S.mount('https://', requests.adapters.HTTPAdapter(pool_maxsize=32))

def lm(u, get=False):
    """Date de dépôt d'un fichier (Last-Modified) ou None s'il n'existe pas."""
    try:
        r = S.get(u, headers={'Range': 'bytes=0-3'}, timeout=20) if get else S.head(u, timeout=20, allow_redirects=True)
        if r.status_code not in (200, 206): return None
        v = r.headers.get('Last-Modified'); return dt.datetime.strptime(v, '%a, %d %b %Y %H:%M:%S GMT').replace(tzinfo=UTC) if v else None
    except requests.RequestException: return None
def hm(r, t): return '—' if t is None else f"{t:%H:%M}" + ('' if t.date() == r.date() else f" (J+{(t.date() - r.date()).days})") + f"  [+{(t - r).total_seconds() / 3600:.1f} h]"

MF = 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt'
def runs(cyc=6, jours=2.5):
    now = dt.datetime.now(UTC); r = now.replace(hour=now.hour // cyc * cyc, minute=0, second=0, microsecond=0); L = []
    while r > now - dt.timedelta(days=jours): L.append(r); r -= dt.timedelta(hours=cyc)
    return L
I = lambda r: r.strftime('%Y-%m-%dT%H:00:00Z')

def heures():
    T = {}
    def arpege(r):
        g = ['000H012H', '037H048H', '085H096H', '097H102H']
        return {x: lm(f'{MF}/{I(r)}/arpege/01/SP1/arpege__01__SP1__{x}__{I(r)}.grib2', get=True) for x in g}
    def arome(r):
        return {h: lm(f'{MF}/{I(r)}/arome/001/SP1/arome__001__SP1__{h:02d}H__{I(r)}.grib2', get=True) for h in (1, 36, 42, 51)}
    DW = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p'
    def icon(r):
        R = f'{r:%Y-%m-%dT%H}%3A00'
        return {f'{p} {h}h': lm(f'{DW}/{p}/r/{R}/s/PT{h:03d}H00M.grib2') for p, h in (('T_2M', 0), ('T_2M', 78), ('T_2M', 120), ('TOT_PREC', 120), ('HZEROCL', 120), ('SNOW_GSP', 120), ('CLCL', 72))}
    G = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'; GE = 'https://noaa-gefs-pds.s3.amazonaws.com'
    def gfs(r):
        return {f'f{s}': lm(f'{G}/gfs.{r:%Y%m%d}/{r:%H}/atmos/gfs.t{r:%H}z.pgrb2.0p50.f{s:03d}.idx') for s in (0, 120, 240, 384)}
    def gefs(r):
        return {k: lm(f'{GE}/gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2ap5/{m}.t{r:%H}z.pgrb2a.0p50.f{s:03d}.idx') for k, m, s in (('gec00 f384', 'gec00', 384), ('gespr f204', 'gespr', 204))}
    E = 'https://data.ecmwf.int/forecasts'
    def ifs(r):
        u = lambda s: f'{E}/{r:%Y%m%d}/{r:%H}z/ifs/0p25/oper/{r:%Y%m%d%H}0000-{s}h-oper-fc.index'
        st = 'oper' if r.hour in (0, 12) else 'scda'
        u = lambda s: f'{E}/{r:%Y%m%d}/{r:%H}z/ifs/0p25/{st}/{r:%Y%m%d%H}0000-{s}h-{st}-fc.index'
        return {f'{s}h': lm(u(s)) for s in (0, 90, 144, 216, 240, 360)}
    OM = 'https://openmeteo.s3.amazonaws.com'
    def ch2_om(r):
        p = f'data_run/meteoswiss_icon_ch2/{r:%Y/%m/%d/%H%M}Z'
        return {f: lm(f'{OM}/{p}/{f}') for f in ('temperature_2m.om', 'precipitation.om', 'meta.json')}
    for nom, f, cyc in (('AROME 0,01° (SP1)', arome, 3), ('ARPEGE 0,1° (SP1)', arpege, 6), ('ICON-EU', icon, 6), ('GFS 0,5°', gfs, 6), ('GEFS', gefs, 6),
                        ('IFS (index)', ifs, 6), ('ICON-CH2 copie Open-Meteo', ch2_om, 6)):
        log(f'\n===== {nom}')
        L = runs(cyc)
        with ThreadPoolExecutor(8) as ex: R = list(ex.map(f, L))
        for r, d in zip(L, R):
            log(f'  run {r:%d/%m %H} UTC : ' + ' | '.join(f'{k} {hm(r, v)}' for k, v in d.items()))
    log('\n===== ICON-CH2 chez MeteoSwiss (STAC)'); stac_heures()

STAC = 'https://data.geo.admin.ch/api/stac/v1'
COL = 'ch.meteoschweiz.ogd-forecasting-icon-ch2'
def cherche(**q):
    r = S.post(f'{STAC}/search', json={'collections': [COL], 'limit': 200, **q}, timeout=30); r.raise_for_status(); return r.json()
def stac_heures():
    """Pour chaque run des 2 derniers jours : date de création des éléments T_2M à +0 h et +120 h (membre de contrôle)."""
    for r in runs(6, 1.5):
        out = []
        for h in (0, 60, 120):
            try:
                J = cherche(**{'forecast:reference_datetime': I(r), 'forecast:variable': 'T_2M', 'forecast:horizon': f'P{h // 24}DT{h % 24:02d}H00M00S', 'forecast:perturbed': False})
                F = J.get('features') or []
                out.append(f"{h}h " + (', '.join(hm(r, dt.datetime.fromisoformat(x['properties'].get('created', '').replace('Z', '+00:00'))) for x in F[:1]) if F else '—'))
            except Exception as e: out.append(f'{h}h erreur {repr(e)[:80]}')
        log(f'  run {r:%d/%m %H} UTC : ' + ' | '.join(out))

def stac():
    c = S.get(f'{STAC}/collections/{COL}', timeout=30).json()
    log('collection :', json.dumps({k: c.get(k) for k in ('title', 'license', 'providers', 'summaries')}, ensure_ascii=False)[:3000])
    log('liens :', [(l.get('rel'), l.get('href')) for l in c.get('links', [])][:20])
    log('fichiers de la collection :', json.dumps(c.get('assets'), ensure_ascii=False)[:2500])
    try:
        q = S.get(f'{STAC}/collections/{COL}/queryables', timeout=30); log('queryables :', q.status_code, q.text[:2000])
    except Exception as e: log('queryables :', repr(e))
    it = S.get(f'{STAC}/collections/{COL}/items?limit=5', timeout=30).json()
    for x in it.get('features', [])[:5]:
        log('élément :', x['id'], json.dumps(x.get('properties'), ensure_ascii=False)[:600]); log('   fichiers :', json.dumps(x.get('assets'), ensure_ascii=False)[:600])
    log('liens de la page :', [(l.get('rel'), l.get('href'), l.get('body')) for l in it.get('links', [])][:5])
    # dernier run : recherche T_2M, contrôle, toutes échéances
    now = dt.datetime.now(UTC)
    for r in runs(6, 1)[:4]:
        try:
            J = cherche(**{'forecast:reference_datetime': I(r), 'forecast:variable': 'T_2M', 'forecast:perturbed': False})
            F = J.get('features') or []; log(f'run {I(r)} : T_2M contrôle : {len(F)} éléments', [x['properties'].get('forecast:horizon') for x in F][:5], '…', [x['properties'].get('forecast:horizon') for x in F][-3:],
                                              'liens', [(l.get('rel')) for l in J.get('links', [])])
            if F:
                x = F[-1]; a = next(iter(x['assets'].values())); log('   exemple :', x['id'], json.dumps(x['properties'], ensure_ascii=False)[:500], a)
                t = S.head(a['href'], timeout=30); log('   taille', t.headers.get('Content-Length'), 'dépôt', t.headers.get('Last-Modified'))
                break
        except Exception as e: log('recherche', I(r), repr(e)[:300])
    for v in ('TOT_PREC', 'HZEROCL', 'SNOW_GSP', 'SNOW_CON', 'W_SNOW', 'PRR_GSP', 'TOT_SNOW', 'SNOWLMT', 'T_2M', 'HSURF', 'RAIN_GSP'):
        try:
            J = cherche(**{'forecast:variable': v, 'forecast:perturbed': False, 'limit': 2}); F = J.get('features') or []
            log(f'variable {v} :', len(F), 'éléments', F[0]['id'] if F else '')
        except Exception as e: log(f'variable {v} : erreur', repr(e)[:200])

def vitesse():
    """Même lecture qu'ICON-EU (fichiers entiers chez le DWD, 10 fils) : 120 fichiers, requêtes séparées puis session gardée."""
    DW = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p'; now = dt.datetime.now(UTC)
    for i in range(1, 6):
        d = now - dt.timedelta(hours=6 * i - 2); z = d.hour // 6 * 6; run = f'{d:%Y-%m-%d}T{z:02d}:00'
        if requests.head(f'{DW}/T_2M/r/{run}/s/PT120H00M.grib2', timeout=30).status_code == 200: break
    U = [f'{DW}/{p}/r/{run}/s/PT{h:03d}H00M.grib2' for p in ('T_2M', 'TOT_PREC') for h in range(1, 61)]
    for nom, get in (('requêtes séparées', lambda u: requests.get(u, timeout=90)), ('session gardée', lambda u: S.get(u, timeout=90))):
        t0 = time.time(); n = 0
        with ThreadPoolExecutor(10) as ex:
            for q in ex.map(get, U): n += len(q.content)
        log(f'ICON-EU {run} : {len(U)} fichiers, {n / 1e6:.0f} Mo, {nom} : {time.time() - t0:.1f} s')


def grib_infos(u, n=12):
    """Messages d'un fichier GRIB (shortName, nombre de valeurs, type de grille…) : téléchargé en entier."""
    import eccodes as ec, tempfile
    t0 = time.time(); q = S.get(u, timeout=120); q.raise_for_status(); f = tempfile.mktemp(suffix='.grib2'); open(f, 'wb').write(q.content)
    log(f'   {len(q.content) / 1e6:.2f} Mo en {time.time() - t0:.1f} s')
    with open(f, 'rb') as o:
        for k in range(400):
            g = ec.codes_grib_new_from_file(o)
            if g is None: break
            if k < n or k % 20 == 0:
                d = {}
                for c in ('shortName', 'name', 'units', 'numberOfValues', 'gridType', 'typeOfLevel', 'level', 'perturbationNumber', 'stepRange', 'dataDate', 'dataTime', 'typeOfFirstFixedSurface', 'numberOfGridUsed', 'numberOfGridInReference', 'uuidOfHGrid'):
                    try: d[c] = ec.codes_get(g, c)
                    except Exception: pass
                try: v = ec.codes_get_values(g); d['min/max'] = (float(v.min()), float(v.max()))
                except Exception: pass
                log('   message', k, d)
            ec.codes_release(g)
        log('   messages :', k)
def stac2():
    c = S.get(f'{STAC}/collections/{COL}', timeout=30).json()
    for nom, a in (c.get('assets') or {}).items():
        if nom.endswith('.grib2'): log('constantes :', nom); grib_infos(a['href'], 40)
        else: log(nom, ':'); log(S.get(a['href'], timeout=30).text[:4000])
    for v in ('T_2M', 'TOT_PREC', 'HZEROCL', 'SNOW_GSP'):
        for r in runs(6, 1):
            J = cherche(**{'forecast:reference_datetime': I(r), 'forecast:variable': v, 'forecast:perturbed': False, 'forecast:horizon': 'P2DT01H00M00S'}); F = J.get('features') or []
            if F:
                x = F[0]; a = next(iter(x['assets'].values())); log(v, x['id'], 'fichiers :', list(x['assets']), a.get('type')); grib_infos(a['href'], 3); break
    # page suivante d'une recherche (POST avec corps) et nombre d'éléments par variable pour le run complet le plus récent
    for r in runs(6, 1):
        J = cherche(**{'forecast:reference_datetime': I(r), 'forecast:variable': 'T_2M', 'forecast:perturbed': False}); n = len(J.get('features') or [])
        if not n: continue
        nxt = [l for l in J.get('links', []) if l.get('rel') == 'next']; log('page suivante :', json.dumps(nxt)[:600])
        while nxt:
            l = nxt[0]; q = S.request(l.get('method', 'GET'), l['href'], json=l.get('body'), timeout=30).json(); n += len(q.get('features') or []); nxt = [l for l in q.get('links', []) if l.get('rel') == 'next']
        log(f'run {I(r)} : T_2M contrôle, {n} échéances'); break
if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    for a in sys.argv[1:]: {'heures': heures, 'stac': stac, 'stac2': stac2, 'vitesse': vitesse}[a]()
