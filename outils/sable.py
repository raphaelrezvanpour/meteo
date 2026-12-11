"""Sable du Sahara : données de la page « Suivi du sable du Sahara » d'Embellie.

Source : prévisions CAMS (Copernicus, service de surveillance de l'atmosphère) servies par l'API Open-Meteo Air Quality, sans clé :
  - dust : poussières désertiques dans l'air au niveau du sol (µg/m³), horaire ;
  - aerosol_optical_depth : épaisseur optique des aérosols à 550 nm (sans unité), sert à dire si le ciel est voilé ou jaune.
Pluie (pour la « pluie de boue ») : API Open-Meteo Forecast.
Optionnel : si la variable CAMS_ADS_CLE existe (clé de l'Atmosphere Data Store), on télécharge en plus l'épaisseur optique des
poussières seules (duaod550) de CAMS global ; sinon on s'en passe.

Entrées : le dossier de cache (branche « sable » reprise par le workflow) ; sortie : jour.json + cartes .webp + cache mis à jour.
Usage : python outils/sable.py [--synthetique]   (le mode synthétique fabrique de fausses données pour tester sans réseau)
Variables : SABLE_SORTIE (défaut sortie_sable), SABLE_CACHE (défaut <sortie>/cache), SABLE_PAS (pas de la grille en degrés, défaut 1,5),
            SABLE_MAINTENANT (AAAA-MM-JJTHH, pour forcer l'heure « maintenant », en UTC).
"""
import datetime as dt, json, math, os, sys, time, traceback
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw
from zoneinfo import ZoneInfo

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('SABLE_SORTIE', 'sortie_sable')
CACHE = os.environ.get('SABLE_CACHE', os.path.join(SORTIE, 'cache'))
os.makedirs(SORTIE, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)
PARIS = ZoneInfo('Europe/Paris'); UTC = dt.timezone.utc
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
NB = ' '
def fr(v, n=0): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def r1(v, n=1): return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
def lit_json(f, defaut):
    try: return json.load(open(f, encoding='utf-8'))
    except Exception: return defaut
def ecrit_json(f, o): json.dump(o, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), allow_nan=False)

# ====================================================================== réglages
LON0, LON1, LAT0, LAT1 = -25.0, 45.0, 12.0, 62.0          # domaine de la carte : Afrique du Nord, Europe, Atlantique proche
PAS = float(os.environ.get('SABLE_PAS', '1.5'))
def xy(la, lo):   # position sur la carte (fractions 0–1 de l'image ; projection équirectangulaire)
    return round((lo - LON0) / (LON1 - LON0), 4), round((LAT1 - la) / (LAT1 - LAT0), 4)
JOURS_PREV = 5                                            # CAMS global va jusqu'à 5 jours
SEUIL_PEU, SEUIL_NET, SEUIL_FORT, SEUIL_TRES = 20, 50, 100, 200   # µg/m³ de poussières au sol, sur une heure
SEUIL_JOUR = 40      # « jour de sable » : au moins 10 % des villes (5 sur 49) dépassent 40 µg/m³ sur au moins une heure
NIVEAUX = [(SEUIL_TRES, 'épisode fort'), (SEUIL_FORT, 'épisode marqué'), (SEUIL_NET, 'sable bien présent'), (SEUIL_PEU, 'un peu de sable'), (-1, 'pas de sable')]
def niveau(v): return None if v is None or not np.isfinite(v) else next(t for s, t in NIVEAUX if v >= s)
def ciel(aod):   # épaisseur optique → aspect du ciel
    if aod is None or not np.isfinite(aod): return None
    return 'ciel jaune ou orangé' if aod >= 1 else 'ciel laiteux, un peu jaune' if aod >= .5 else 'ciel voilé' if aod >= .25 else 'ciel clair'

VILLES_NOMS = {'nantes': 'Nantes', 'paris': 'Paris', 'lyon': 'Lyon', 'brest': 'Brest', 'marseille': 'Marseille', 'rennes': 'Rennes', 'cherbourg': 'Cherbourg',
    'lille': 'Lille', 'strasbourg': 'Strasbourg', 'dijon': 'Dijon', 'limoges': 'Limoges', 'bordeaux': 'Bordeaux', 'toulouse': 'Toulouse', 'nice': 'Nice',
    'ajaccio': 'Ajaccio', 'angers': 'Angers', 'tours': 'Tours', 'le-mans': 'Le Mans', 'caen': 'Caen', 'rouen': 'Rouen', 'le-havre': 'Le Havre', 'amiens': 'Amiens',
    'reims': 'Reims', 'metz': 'Metz', 'nancy': 'Nancy', 'mulhouse': 'Mulhouse', 'besancon': 'Besançon', 'orleans': 'Orléans', 'bourges': 'Bourges',
    'poitiers': 'Poitiers', 'la-rochelle': 'La Rochelle', 'clermont-ferrand': 'Clermont-Ferrand', 'saint-etienne': 'Saint-Étienne', 'grenoble': 'Grenoble',
    'chambery': 'Chambéry', 'annecy': 'Annecy', 'valence': 'Valence', 'avignon': 'Avignon', 'nimes': 'Nîmes', 'montpellier': 'Montpellier',
    'perpignan': 'Perpignan', 'toulon': 'Toulon', 'pau': 'Pau', 'biarritz': 'Biarritz', 'vannes': 'Vannes', 'quimper': 'Quimper', 'saint-malo': 'Saint-Malo',
    'saint-nazaire': 'Saint-Nazaire', 'bastia': 'Bastia'}
# grands quarts de la France, pour dire « dans le Sud-Ouest » plutôt qu'une liste de villes
def quart(la, lo):
    if lo > 8: return 'en Corse'
    if la >= 48 and .5 <= lo < 4.5: return 'dans le Nord'
    if 45.6 <= la < 48 and .5 <= lo < 4: return 'dans le Centre'
    ns = 'Nord' if la >= 46.6 else 'Sud'
    eo = 'Ouest' if lo < 1.5 else 'Est'
    if ns == 'Sud' and eo == 'Est' and la < 44.2: return 'sur le pourtour méditerranéen'
    return {'NordOuest': 'dans le Nord-Ouest', 'NordEst': 'dans le Nord-Est', 'SudOuest': 'dans le Sud-Ouest', 'SudEst': 'dans le Sud-Est'}[ns + eo]
# ailleurs : moyennes de régions nommées (lat0, lat1, lon0, lon1)
AILLEURS = [('Sahara', 'au Sahara', (18, 30, -8, 25)), ('Maroc et Algérie', 'au Maroc et en Algérie', (30, 37, -10, 9)),
            ('Îles Canaries', 'aux Canaries', (27, 29.5, -18.5, -13)), ('Péninsule ibérique', 'en Espagne et au Portugal', (36, 43.8, -9.5, 3)),
            ('Italie', 'en Italie', (37, 46.5, 7, 18.5)), ('Grèce et Balkans', 'en Grèce et dans les Balkans', (36, 45, 19, 28)),
            ('Méditerranée', 'sur la Méditerranée', (34, 42, 0, 20)), ('Îles Britanniques', 'au Royaume-Uni et en Irlande', (50, 58.5, -10, 2)),
            ('Europe centrale', 'en Europe centrale', (46, 54, 8, 24)), ('Égypte et Libye', 'en Libye et en Égypte', (24, 32, 10, 33))]

# ====================================================================== accès aux données
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-sable (github.com/raphaelrezvanpour/meteo)'
AQ = 'https://air-quality-api.open-meteo.com/v1/air-quality'
FC = 'https://api.open-meteo.com/v1/forecast'
def _get(url, params, timeout=180, essais=5):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, params=params, timeout=timeout)
            if r.status_code == 200: return r.json()
            err = f'HTTP {r.status_code} {r.text[:300]!r}'
            if r.status_code == 429:
                if 'Daily' in r.text or 'daily' in r.text: break   # limite du jour atteinte : inutile d'insister
                log('  limite d’usage atteinte, pause 65 s'); time.sleep(65); continue
            if r.status_code == 400: break
        except Exception as e: err = repr(e)[:300]
        time.sleep(6 * (i + 1))
    raise RuntimeError(f'{url} : {err}')

def open_meteo(url, pts, hourly, extra, lot=100, pause=11):
    """pts : liste de (lat, lon) ; renvoie (heures UTC, tableau [point, heure, variable])"""
    out, heures = [], None
    for i in range(0, len(pts), lot):
        p = pts[i:i + lot]
        prm = {'latitude': ','.join(f'{a:.2f}' for a, b in p), 'longitude': ','.join(f'{b:.2f}' for a, b in p),
               'hourly': ','.join(hourly), 'timezone': 'GMT', **extra}
        j = _get(url, prm)
        j = j if isinstance(j, list) else [j]
        for e in j:
            h = e['hourly']
            if heures is None: heures = h['time']
            n = len(heures)
            out.append(np.array([[np.nan if v is None else v for v in (h.get(k) or [None] * n)[:n]] for k in hourly], float).T)
        log(f'  {url.split("/")[2]} : {min(i + lot, len(pts))}/{len(pts)} points')
        if i + lot < len(pts): time.sleep(pause)   # 600 appels/min au plus pour l'usage gratuit : un lot de 100 points ≈ 100 appels
    return [dt.datetime.fromisoformat(t).replace(tzinfo=UTC) for t in heures], np.stack(out)

# ====================================================================== 1. maintenant
MAINT = os.environ.get('SABLE_MAINTENANT')
NOW = dt.datetime.fromisoformat(MAINT).replace(tzinfo=UTC) if MAINT else dt.datetime.now(UTC)
NOW = NOW.replace(minute=0, second=0, microsecond=0)
log('maintenant (UTC) :', NOW.isoformat())

LATS = np.arange(LAT0, LAT1 + 1e-6, PAS); LONS = np.arange(LON0, LON1 + 1e-6, PAS)
GRILLE = [(a, b) for a in LATS for b in LONS]
VILLES = [v for v in lit_json('villes.json', []) if v.get('id') in VILLES_NOMS]
if not VILLES: VILLES = [{'id': k, 'la': 46.5, 'lo': 2.5} for k in list(VILLES_NOMS)[:3]]
log(f'grille {len(LATS)}×{len(LONS)} = {len(GRILLE)} points au pas de {PAS}° ; {len(VILLES)} villes')

def synth_champ(H, pts):
    """panache de poussière qui remonte du Sahara vers la France, plus un fond saharien"""
    pts = np.array(pts); la, lo = pts[:, 0], pts[:, 1]; out = np.zeros((len(pts), len(H), 2))
    for k, t in enumerate(H):
        h = (t - NOW).total_seconds() / 3600
        cla, clo = 33 + .12 * h, -4 + .05 * h            # le cœur du panache se déplace vers le nord-nord-est
        p = 380 * np.exp(-(((la - cla) / 4.5) ** 2 + ((lo - clo) / 7) ** 2)) * (1 + .25 * np.sin(h / 9))
        fond = 220 * np.clip((30 - la) / 12, 0, 1) * np.clip((lo + 10) / 15, 0, 1) * (lo < 32)
        d = p + fond + 3; out[:, k, 0] = d; out[:, k, 1] = .08 + d / 420
    return out

def pluie_embellie(H):
    """pluie horaire (mm) des villes d'après les prévisions d'Embellie (branche donnees : AROME heure par heure sur 48 h, puis IFS cumulé)"""
    f = os.environ.get('SABLE_PREVISIONS', 'previsions_meteo.json')
    m = lit_json(f, None)
    if not m: log('pluie : pas de prévisions Embellie'); return None
    try:
        idx = {v['id']: v for v in m.get('villes', [])}; j = m.get('jours') or {}
        r0 = dt.datetime.fromisoformat(m['run'].replace('Z', '+00:00')); j0 = dt.datetime.fromisoformat(j['run'].replace('Z', '+00:00')) if j.get('run') else None
        jid = [v['id'] for v in m.get('villes', [])]
        out = np.full((len(VILLES), len(H), 1), np.nan)
        for i, v in enumerate(VILLES):
            a = idx.get(v['id']); horaire = {}
            if j0 and v['id'] in jid and j.get('tp'):
                tp = np.array(j['tp'][jid.index(v['id'])], float); pas = [0] + list(j['pas']); cum = np.concatenate([[0], tp])
                for n in range(1, len(pas)):
                    q = max(0., cum[n] - cum[n - 1]) / (pas[n] - pas[n - 1])
                    for h in range(pas[n - 1], pas[n]): horaire[j0 + dt.timedelta(hours=h + 1)] = q
            if a and a.get('r'):
                for h, x in enumerate(a['r']): horaire[r0 + dt.timedelta(hours=h + 1)] = float(x)   # AROME prioritaire sur ses 48 h
            out[i, :, 0] = [horaire.get(t, np.nan) for t in H]
        log(f'pluie : prévisions Embellie (AROME {m["run"]}, IFS {j.get("run")}), {np.isfinite(out).mean() * 100:.0f} % des heures couvertes')
        return out
    except Exception as e: log('pluie Embellie :', e); return None

H, AQV, PLUIE = None, None, None
try:
    if SYNTH:
        H = [NOW.replace(hour=0) - dt.timedelta(days=1) + dt.timedelta(hours=i) for i in range(24 * (JOURS_PREV + 1))]
        G = synth_champ(H, GRILLE); V_ = synth_champ(H, [(v['la'], v['lo']) for v in VILLES])
        PL = np.zeros((len(VILLES), len(H), 1)); PL[:, 40:46, 0] = 1.2
    else:
        log('CAMS (Open-Meteo) : grille')
        H, G = open_meteo(AQ, GRILLE, ['dust', 'aerosol_optical_depth'], {'forecast_days': JOURS_PREV, 'past_days': 1, 'domains': 'cams_global'})
        log('CAMS (Open-Meteo) : villes')
        Hv, V_ = open_meteo(AQ, [(v['la'], v['lo']) for v in VILLES], ['dust', 'aerosol_optical_depth'], {'forecast_days': JOURS_PREV, 'past_days': 1, 'domains': 'cams_global'})
        assert Hv == H, 'heures différentes entre grille et villes'
        PL = pluie_embellie(H)
        if PL is None:
            try:
                log('pluie prévue (Open-Meteo Forecast, en secours) : villes')
                Hp, PL = open_meteo(FC, [(v['la'], v['lo']) for v in VILLES], ['precipitation'], {'forecast_days': JOURS_PREV, 'past_days': 1})
                ip = {t: i for i, t in enumerate(Hp)}; PL = np.stack([PL[:, ip[t], :] if t in ip else np.full((len(VILLES), 1), np.nan) for t in H], 1)
            except Exception as e: log('pluie :', e); PL = np.full((len(VILLES), len(H), 1), np.nan)
    H = np.array(H)
    DUST = G[..., 0].reshape(len(LATS), len(LONS), -1); AOD = G[..., 1].reshape(len(LATS), len(LONS), -1)
    VD, VA, VP = V_[..., 0], V_[..., 1], PL[..., 0]
    K0 = int(np.argmin([abs((t - NOW).total_seconds()) for t in H]))
    # dernière heure où CAMS a vraiment des valeurs (la fin de la prévision peut être vide)
    ok_h = np.where(np.isfinite(VD).any(0))[0]; KF = int(ok_h[-1]) if len(ok_h) else len(H) - 1
    log(f'cases sans valeur sur la grille : {np.mean(~np.isfinite(DUST)) * 100:.1f} %')
    log(f'{len(H)} heures, maintenant = {H[K0]:%d/%m %H h} UTC (indice {K0}), prévision utile jusqu’au {H[KF]:%d/%m %H h}')
except Exception as e:
    log('ÉCHEC des données CAMS :', e); traceback.print_exc(); sys.exit(1)

# ====================================================================== 2. clé CAMS (optionnelle) : épaisseur optique des poussières seules
DUAOD = None
if os.environ.get('CAMS_ADS_CLE') and not SYNTH:
    try:
        import cdsapi, tempfile
        from scipy.io import netcdf_file
        c = cdsapi.Client(url='https://ads.atmosphere.copernicus.eu/api', key=os.environ['CAMS_ADS_CLE'], quiet=True)
        f = tempfile.mktemp(suffix='.nc'); jour = (NOW - dt.timedelta(hours=12)).strftime('%Y-%m-%d')
        c.retrieve('cams-global-atmospheric-composition-forecasts', {'date': f'{jour}/{jour}', 'type': 'forecast', 'format': 'netcdf',
                   'variable': 'dust_aerosol_optical_depth_550nm', 'time': '00:00', 'leadtime_hour': [str(h) for h in range(0, 121, 3)],
                   'area': [LAT1, LON0, LAT0, LON1]}, f)
        nc = netcdf_file(f, mmap=False); DUAOD = {k: np.array(v.data) for k, v in nc.variables.items()}
        log('CAMS ADS : épaisseur optique des poussières récupérée', list(DUAOD))
    except Exception as e: log('CAMS ADS (optionnel) :', e)

# ====================================================================== 3. villes et France
def heure_txt(t, ref=NOW):
    """« ce soir », « demain matin », « samedi après-midi », « dans la nuit de samedi à dimanche »"""
    p = t.astimezone(PARIS); a = ref.astimezone(PARIS); h = p.hour
    quoi = 'nuit' if h < 6 else 'matin' if h < 12 else 'après-midi' if h < 18 else 'soir'
    dj = (p.date() - a.date()).days
    if dj == 0:
        if abs((t - ref).total_seconds()) < 5400: return 'en ce moment'
        return {'nuit': 'cette nuit', 'matin': 'ce matin', 'après-midi': 'cet après-midi', 'soir': 'ce soir'}[quoi]
    if dj == 1: return 'cette nuit' if quoi == 'nuit' else 'demain ' + quoi
    if quoi == 'nuit': return f'dans la nuit de {JOURS[(p - dt.timedelta(days=1)).weekday()]} à {JOURS[p.weekday()]}'
    return f'{JOURS[p.weekday()]} {quoi}'
def jour_txt(d):
    a = NOW.astimezone(PARIS).date(); dj = (d - a).days
    return "aujourd’hui" if dj == 0 else 'demain' if dj == 1 else 'hier' if dj == -1 else JOURS[d.weekday()] if 0 < dj < 7 else f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'

FUT = slice(K0, KF + 1)
villes = []
for i, v in enumerate(VILLES):
    d, a, pl = VD[i], VA[i], VP[i]
    o = {'id': v['id'], 'nom': VILLES_NOMS[v['id']], 'la': v['la'], 'lo': v['lo'], 'maintenant': r1(d[K0], 0), 'aod': r1(a[K0], 2),
         'niveau': niveau(d[K0]), 'ciel': ciel(a[K0]), 'pic': None, 'ciel_jaune': None, 'boue': None,
         's3h': [r1(x, 0) for x in d[K0:KF + 1:3]]}
    if np.isfinite(d[FUT]).any():
        kp = K0 + int(np.nanargmax(d[FUT])); o['pic'] = {'t': H[kp].strftime('%Y-%m-%dT%H:%MZ'), 'txt': heure_txt(H[kp]), 'v': r1(d[kp], 0), 'niveau': niveau(d[kp])}
    ja = np.where(np.nan_to_num(a[FUT]) >= .5)[0]
    if len(ja): kj = K0 + int(ja[0]); o['ciel_jaune'] = {'t': H[kj].strftime('%Y-%m-%dT%H:%MZ'), 'txt': heure_txt(H[kj]), 'aod': r1(np.nanmax(a[FUT]), 2)}
    # pluie de boue possible : pluie (≥ 0,5 mm/h) quand l'air est chargé en poussières (épaisseur optique ≥ 0,4 ou ≥ 30 µg/m³ au sol)
    bb = np.where((np.nan_to_num(pl[FUT]) >= .5) & ((np.nan_to_num(a[FUT]) >= .4) | (np.nan_to_num(d[FUT]) >= 30)))[0]
    if len(bb): kb = K0 + int(bb[0]); o['boue'] = {'t': H[kb].strftime('%Y-%m-%dT%H:%MZ'), 'txt': heure_txt(H[kb])}
    o['quart'] = quart(v['la'], v['lo'])
    villes.append(o)

def fr_heure(k): return np.nanmean(VD[:, k]), np.nanmax(VD[:, k]), int(np.sum(np.nan_to_num(VD[:, k]) >= SEUIL_NET))
moy0, max0, n0 = fr_heure(K0)
imax0 = int(np.nanargmax(np.nan_to_num(VD[:, K0])))
# courbe horaire France sur toute la période (hier → fin de prévision)
courbe = {'t0': H[0].strftime('%Y-%m-%dT%H:%MZ'), 'pas_h': 1, 'maintenant': K0,
          'moy': [r1(x, 0) for x in np.nanmean(VD[:, :KF + 1], 0)], 'max': [r1(x, 0) for x in np.nanmax(VD[:, :KF + 1], 0)],
          'villes_50': [int(x) for x in np.sum(np.nan_to_num(VD[:, :KF + 1]) >= SEUIL_NET, 0)]}
# pic France à venir
kmF = K0 + int(np.nanargmax(np.nanmax(VD[:, FUT], 0)))
picF = {'t': H[kmF].strftime('%Y-%m-%dT%H:%MZ'), 'txt': heure_txt(H[kmF]), 'v': r1(np.nanmax(VD[:, kmF]), 0),
        'ville': VILLES_NOMS[VILLES[int(np.nanargmax(np.nan_to_num(VD[:, kmF])))]['id']], 'villes_50': int(np.sum(np.nan_to_num(VD[:, kmF]) >= SEUIL_NET))}

# épisodes sur la France : heures où au moins 5 villes dépassent 50 µg/m³ (on recolle les trous de moins de 6 h)
act = np.sum(np.nan_to_num(VD[:, :KF + 1]) >= SEUIL_NET, 0) >= 5
act = ndimage.binary_closing(act, np.ones(7)) | act
lab, n_ep = ndimage.label(act)
episodes = []
for e in range(1, n_ep + 1):
    ks = np.where(lab == e)[0]; k0_, k1_ = int(ks[0]), int(ks[-1])
    if k1_ < K0 - 6: continue   # fini depuis plus de 6 h
    sub = VD[:, k0_:k1_ + 1]; touch = [i for i in range(len(VILLES)) if np.nanmax(sub[i]) >= SEUIL_NET]
    qs = {}   # quart → première heure où une de ses villes dépasse le seuil (la zone citée est celle où ça arrive d'abord)
    for i in touch:
        k1 = k0_ + int(np.argmax(np.nan_to_num(sub[i]) >= SEUIL_NET)); q = villes[i]['quart']; qs[q] = min(qs.get(q, 10 ** 6), k1)
    zone = min(qs, key=qs.get) if qs else None
    kp = k0_ + int(np.nanargmax(np.nanmax(sub, 0)))
    episodes.append({'debut': H[k0_].strftime('%Y-%m-%dT%H:%MZ'), 'fin': H[k1_].strftime('%Y-%m-%dT%H:%MZ'),
                     'debut_txt': heure_txt(H[k0_]), 'fin_txt': heure_txt(H[k1_]) if k1_ < KF else 'au-delà de la prévision',
                     'pic': r1(np.nanmax(sub), 0), 'pic_txt': heure_txt(H[kp]), 'zone': zone, 'zones': sorted(qs, key=qs.get),
                     'villes': [villes[i]['nom'] for i in sorted(touch, key=lambda i: -np.nanmax(sub[i]))][:8], 'n_villes': len(touch),
                     'etat': 'en cours' if k0_ <= K0 <= k1_ else 'à venir' if k0_ > K0 else 'terminé', 'niveau': niveau(np.nanmax(sub))})
log(f'France maintenant : moyenne {moy0:.0f}, max {max0:.0f} µg/m³ ({villes[imax0]["nom"]}), {n0} villes ≥ {SEUIL_NET} ; {len(episodes)} épisode(s)')

# ailleurs (maintenant et pic à venir)
ailleurs = []
for nom, ou, (a0, a1, b0, b1) in AILLEURS:
    mk = (LATS[:, None] >= a0) & (LATS[:, None] <= a1) & (LONS[None, :] >= b0) & (LONS[None, :] <= b1)
    if not mk.any(): continue
    s = np.nanmean(DUST[mk], 0)
    kp = K0 + int(np.nanargmax(s[FUT])) if np.isfinite(s[FUT]).any() else K0
    ailleurs.append({'nom': nom, 'ou': ou, 'maintenant': r1(s[K0], 0), 'niveau': niveau(s[K0]), 'pic': r1(s[kp], 0), 'pic_txt': heure_txt(H[kp]),
                     'aod': r1(np.nanmean(AOD[mk][:, K0]), 2), 'x': xy((a0 + a1) / 2, (b0 + b1) / 2)[0], 'y': xy((a0 + a1) / 2, (b0 + b1) / 2)[1]})

# ====================================================================== 4. historique (s'accumule jour après jour) et jours de sable de l'année
HIST_F = os.path.join(CACHE, 'historique.json')
hist = lit_json(HIST_F, {'jours': {}})
def maj_jour(dloc, ks):
    if not len(ks): return
    sub = np.nan_to_num(VD[:, ks]); m = np.nanmean(VD[:, ks]); mx = float(sub.max()); nv = int(np.sum(sub.max(1) >= SEUIL_JOUR))
    j = hist['jours'].get(dloc, {})
    # on garde la valeur la plus « observée » : celle calculée quand la journée est passée (heures déjà écoulées)
    hist['jours'][dloc] = {'moy': r1(m, 1), 'max': r1(mx, 0), 'villes_40': nv, 'sable': nv >= 5, 'aod': r1(np.nanmean(VA[:, ks]), 2), 'complet': len(ks) >= 24}
    if j.get('complet') and len(ks) < 24: hist['jours'][dloc] = j
loc = np.array([t.astimezone(PARIS).date() for t in H])
for dloc in sorted(set(loc[:K0 + 1])):
    ks = np.where((loc == dloc) & (np.arange(len(H)) <= K0))[0]
    maj_jour(dloc.isoformat(), ks)
# rattrapage de l'année en cours (une seule fois, villes seulement) : CAMS archive via Open-Meteo, du 1er janvier à hier
an = NOW.astimezone(PARIS).year
if not SYNTH and not hist.get(f'rattrapage_{an}'):
    try:
        log(f'rattrapage {an} : poussières horaires des villes depuis le 1er janvier')
        d0 = dt.date(an, 1, 1); d1 = NOW.astimezone(PARIS).date() - dt.timedelta(days=2)
        if d1 >= d0:
            Hr, R = open_meteo(AQ, [(v['la'], v['lo']) for v in VILLES], ['dust', 'aerosol_optical_depth'],
                               {'start_date': d0.isoformat(), 'end_date': d1.isoformat(), 'domains': 'cams_global'}, lot=7, pause=20)
            locr = np.array([t.astimezone(PARIS).date() for t in Hr])
            for dloc in sorted(set(locr)):
                ks = np.where(locr == dloc)[0]
                if dloc.isoformat() in hist['jours'] and hist['jours'][dloc.isoformat()].get('complet'): continue
                sub = np.nan_to_num(R[:, ks, 0]); nv = int(np.sum(sub.max(1) >= SEUIL_JOUR))
                if not np.isfinite(R[:, ks, 0]).any(): continue
                hist['jours'][dloc.isoformat()] = {'moy': r1(np.nanmean(R[:, ks, 0]), 1), 'max': r1(float(sub.max()), 0), 'villes_40': nv, 'sable': nv >= 5,
                                                   'aod': r1(np.nanmean(R[:, ks, 1]), 2), 'complet': len(ks) >= 23}
            hist[f'rattrapage_{an}'] = True
            log(f'  {len(set(locr))} jours rattrapés')
    except Exception as e: log('rattrapage :', e)
# on ne garde que 3 ans
lim = (NOW.date() - dt.timedelta(days=3 * 366)).isoformat()
hist['jours'] = {k: v for k, v in sorted(hist['jours'].items()) if k >= lim}
ecrit_json(HIST_F, hist)
jours_an = sorted(k for k, v in hist['jours'].items() if k.startswith(str(an)) and v.get('sable'))
jours_an_prec = sorted(k for k, v in hist['jours'].items() if k.startswith(str(an - 1)) and v.get('sable') and k[5:] <= NOW.astimezone(PARIS).strftime('%m-%d'))
n_jours_connus = sum(1 for k in hist['jours'] if k.startswith(str(an)))

# ====================================================================== 5. cartes
def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
MER, TERRE, FRONT = hexrgb('#CFDCE6'), hexrgb('#F3EEE3'), hexrgb('#9E927C')
# couleur des poussières (µg/m³) : de rien (transparent) au brun foncé ; opacité qui monte avec la concentration
SABLE_P = [(10, '#F7E3A1', 0), (25, '#F4D277', .35), (50, '#EFB54B', .6), (100, '#E08A2E', .75), (200, '#C25A22', .85), (400, '#8E3418', .9), (800, '#5A1E12', .93)]
def colorise_sable(v):
    lv = np.log10(np.clip(np.nan_to_num(v), 1, 2000)); xs = np.log10([p[0] for p in SABLE_P])
    cs = np.array([hexrgb(p[1]) for p in SABLE_P]); al = np.array([p[2] for p in SABLE_P])
    rgb = np.stack([np.interp(lv, xs, cs[:, i]) for i in range(3)], -1); a = np.interp(lv, xs, al)
    return rgb, a
TAILLE = None
W_CARTE = 1000
K_ASP = math.cos(math.radians((LAT0 + LAT1) / 2))
def taille(W): return W, int(round(W * (LAT1 - LAT0) / ((LON1 - LON0) * K_ASP)))
_FOND = {}
PAYS = None
def charge_pays():
    """frontières (Natural Earth 50 m), gardées en cache sur la branche"""
    global PAYS
    f = os.path.join(CACHE, 'pays.json')
    PAYS = lit_json(f, None)
    if PAYS is None and not SYNTH:
        try:
            r = SES.get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson', timeout=120)
            g = r.json(); PAYS = []
            for ft in g['features']:
                geo = ft['geometry']; polys = geo['coordinates'] if geo['type'] == 'MultiPolygon' else [geo['coordinates']]
                for poly in polys:
                    for ring in poly:
                        a = np.array(ring)
                        if a[:, 0].max() < LON0 - 5 or a[:, 0].min() > LON1 + 5 or a[:, 1].max() < LAT0 - 5 or a[:, 1].min() > LAT1 + 5: continue
                        PAYS.append([[round(x, 2), round(y, 2)] for x, y in a[::1]])
            ecrit_json(f, PAYS); log(f'frontières : {len(PAYS)} contours')
        except Exception as e: log('frontières :', e); PAYS = []
    PAYS = PAYS or []
def fond(W):
    if W in _FOND: return _FOND[W]
    W, Hh = taille(W)
    LO = LON0 + (np.arange(W) + .5) / W * (LON1 - LON0); LA = LAT1 - (np.arange(Hh) + .5) / Hh * (LAT1 - LAT0)
    LA, LO = np.meshgrid(LA, LO, indexing='ij')
    try:
        from global_land_mask import globe
        terre = globe.is_land(LA, LO)
    except Exception: terre = np.zeros(LA.shape, bool)
    rgb = np.where(terre[..., None], TERRE, MER)
    rel = ndimage.gaussian_filter(terre.astype(float), W / 500)
    rgb = np.where(terre[..., None], rgb * (1 - .05 * (1 - rel[..., None])), rgb)
    _FOND[W] = (rgb, LA, LO, terre); return _FOND[W]
def carte(champ, nom, W=W_CARTE, q=82, villes_=True):
    rgb, LA, LO, terre = fond(W); Hh = rgb.shape[0]
    yi = (LA - LATS[0]) / PAS; xi = (LO - LONS[0]) / PAS
    f = np.array(champ, float); trou = ~np.isfinite(f)
    if trou.all(): f = np.zeros_like(f)
    elif trou.any():   # cases sans valeur : on reprend la plus proche (sinon des « trous » blancs au milieu du nuage)
        f = f[tuple(ndimage.distance_transform_edt(trou, return_distances=False, return_indices=True))]
    f = ndimage.gaussian_filter(np.log1p(np.clip(f, 0, None)), .7)   # lissage léger, en logarithme pour garder les cœurs
    v = np.expm1(ndimage.map_coordinates(f, [yi, xi], order=1, mode='nearest'))
    c, a = colorise_sable(v)
    img = rgb * (1 - a[..., None]) + c * a[..., None]
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    dr = ImageDraw.Draw(im, 'RGBA'); ep = max(1, W // 900)
    for ring in PAYS:
        pts = [((x - LON0) / (LON1 - LON0) * W, (LAT1 - y) / (LAT1 - LAT0) * Hh) for x, y in ring]
        if len(pts) > 2: dr.line(pts + [pts[0]], fill=(110, 98, 78, 150), width=ep)
    if villes_:
        for vv in VILLES:
            x, y = xy(vv['la'], vv['lo']); x *= W; y *= Hh; r = max(1.5, W / 600)
            dr.ellipse([x - r, y - r, x + r, y + r], fill=(30, 42, 68, 170))
    im.save(os.path.join(SORTIE, nom), 'WEBP', quality=q, method=5)
    return W, Hh
CARTES = {}
try:
    charge_pays()
    CARTES['maintenant'] = carte(DUST[..., K0], 'maintenant.webp')
    CARTES['hd'] = carte(DUST[..., K0], 'maintenant_hd.webp', W=2000, q=78)
    log('cartes « maintenant » :', CARTES)
    # animation : toutes les 3 h de maintenant à la fin de la prévision (cartes légères)
    for f in os.listdir(SORTIE):
        if f.startswith('p_') and f.endswith('.webp'): os.remove(os.path.join(SORTIE, f))
    anim = []
    k = K0 - (H[K0].hour % 3)
    while k <= KF:
        if k >= 0:
            nom = f'p_{H[k]:%Y%m%d%H}.webp'; carte(DUST[..., k], nom, W=720, q=68, villes_=False)
            anim.append({'fichier': nom, 't': H[k].strftime('%Y-%m-%dT%H:%MZ'), 'txt': f'{JOURS[H[k].astimezone(PARIS).weekday()][:3]}. {H[k].astimezone(PARIS).hour}{NB}h'})
        k += 3
    log(f'animation : {len(anim)} images, {sum(os.path.getsize(os.path.join(SORTIE, a["fichier"])) for a in anim) / 1e6:.2f} Mo')
except Exception as e: log('cartes :', e); traceback.print_exc(); anim = []

# ====================================================================== 6. textes du jour
def liste(noms):
    noms = list(noms)
    return noms[0] if len(noms) == 1 else ', '.join(noms[:-1]) + ' et ' + noms[-1] if noms else ''
AIL_CITE = None
en_cours = [e for e in episodes if e['etat'] == 'en cours']; a_venir = [e for e in episodes if e['etat'] == 'à venir']
boue = [v for v in villes if v['boue']]; jaunes = [v for v in villes if v['ciel_jaune']]
top_ail = max(ailleurs, key=lambda a: (a['maintenant'] or 0) * (a['nom'] != 'Sahara')) if ailleurs else None
RES_F = os.path.join(CACHE, 'resumes.json'); resumes = lit_json(RES_F, [])
veille = None
for r_ in resumes:   # le résumé le plus proche de « il y a 24 h » (entre 18 et 30 h)
    age = (NOW - dt.datetime.fromisoformat(r_['t'])).total_seconds() / 3600
    if 18 <= age <= 30 and (veille is None or abs(age - 24) < abs((NOW - dt.datetime.fromisoformat(veille['t'])).total_seconds() / 3600 - 24)): veille = r_
if en_cours:
    e = en_cours[0]; etat = 'episode'
    titre = f'Le sable du Sahara est au-dessus de la France'
    texte = (f'Les poussières touchent surtout {", ".join(e["zones"][:2]).replace("dans le ", "le ").replace("sur le ", "le ")} : {fr(max0)}{NB}µg/m³ à {villes[imax0]["nom"]} en ce moment. '
             f'{"Ça dure jusqu’à " + e["fin_txt"] if e["fin_txt"] != "au-delà de la prévision" else "Pas de fin en vue dans les cinq jours"}.')
elif a_venir:
    e = a_venir[0]; etat = 'arrive'
    titre = f'Le sable du Sahara arrive {e["debut_txt"]} {e["zone"] or "sur la France"}'
    texte = f'Le pic est attendu {e["pic_txt"]}, jusqu’à {fr(e["pic"])}{NB}µg/m³ de poussières dans l’air{(" vers " + e["villes"][0]) if e["villes"] else ""}.'
    if e['n_villes'] >= 35: texte += ' Presque toute la France sera concernée.'
    elif e['n_villes'] > 1: texte += f' {e["n_villes"]} villes concernées, dont {liste(e["villes"][1:4])}.'
elif veille and veille.get('etat') == 'episode':
    etat = 'reparti'; titre = 'Le ciel se dégage : le sable du Sahara est reparti'; texte = 'Les poussières ont quitté la France. Rien de notable dans les cinq prochains jours.'
else:
    etat = 'calme'
    if picF['v'] is not None and picF['v'] >= SEUIL_PEU:
        titre = f'Un peu de sable du Sahara {picF["txt"]}'; texte = f'Rien de marqué : au plus {fr(picF["v"])}{NB}µg/m³ vers {picF["ville"]}.'
    else:
        titre = 'Pas de sable du Sahara en vue sur la France'; texte = 'L’air reste propre de poussières désertiques pour les cinq prochains jours.'
    AIL_CITE = top_ail if top_ail and (top_ail['maintenant'] or 0) >= SEUIL_NET else None
    if AIL_CITE: texte += f' Ailleurs, un nuage de poussière passe {top_ail["ou"]} ({fr(top_ail["maintenant"])}{NB}µg/m³ en moyenne).'
if boue and etat in ('episode', 'arrive'):
    b = sorted(boue, key=lambda v: v['boue']['t'])[0]
    texte += f' Pluie de boue possible {b["boue"]["txt"]} vers {liste([v["nom"] for v in boue[:3]])}.'
elif jaunes and etat in ('episode', 'arrive'):
    texte += f' Ciel jaune possible {sorted(jaunes, key=lambda v: v["ciel_jaune"]["t"])[0]["ciel_jaune"]["txt"]}.'
# note sur la carte : là où la poussière est la plus forte près de l'Europe (hors Sahara profond), sinon sur la France
mk = (LATS[:, None] >= 34) & (LONS[None, :] >= -12) & (LONS[None, :] <= 30)
if en_cours or a_venir:
    iv = imax0 if en_cours else int(np.nanargmax(np.nan_to_num(VD[:, kmF])))
    nx, ny = xy(villes[iv]['la'], villes[iv]['lo'])
    note = 'Le sable du jour' if en_cours else f'Arrive {a_venir[0]["debut_txt"]}'
elif AIL_CITE:
    nx, ny = AIL_CITE['x'], AIL_CITE['y']; note = f'Nuage de poussière {AIL_CITE["ou"]}'
else:
    dd = np.where(mk, np.nan_to_num(DUST[..., K0]), -1); ii = np.unravel_index(int(np.argmax(dd)), dd.shape)
    nx, ny = xy(LATS[ii[0]], LONS[ii[1]])
    note = 'Le nuage du jour' if dd[ii] >= SEUIL_NET else 'Le Sahara'
    if dd[ii] < SEUIL_NET:
        sh = np.nan_to_num(DUST[..., K0]); ii = np.unravel_index(int(np.argmax(sh)), sh.shape); nx, ny = xy(LATS[ii[0]], LONS[ii[1]])
une = {'titre': titre, 'texte': texte, 'note': note, 'x': nx, 'y': ny}
# phrase courte (pour une ligne)
phrase = {'episode': f'Sable du Sahara sur la France {"jusqu’à " + en_cours[0]["fin_txt"] if en_cours and en_cours[0]["fin_txt"] != "au-delà de la prévision" else ""}'.strip(),
          'arrive': f'Le sable arrive {a_venir[0]["debut_txt"] if a_venir else ""}', 'reparti': 'Le sable est reparti',
          'calme': 'Pas de sable en vue sur la France'}[etat]
# quoi de neuf depuis hier
neuf = []
if veille:
    dv = veille.get('max_fr');
    if etat != veille.get('etat'):
        neuf.append({'t': {'episode': 'L’épisode a commencé', 'arrive': 'Un épisode s’annonce', 'reparti': 'Fin de l’épisode', 'calme': 'Plus rien en vue'}[etat],
                     'x': titre, 'c': '#E08A2E' if etat in ('episode', 'arrive') else '#3BB273'})
    if dv is not None and max0 is not None and abs(max0 - dv) >= 15:
        neuf.append({'t': f'France : {"plus" if max0 > dv else "moins"} de poussières qu’hier', 'x': f'Au plus {fr(max0)}{NB}µg/m³ aujourd’hui, contre {fr(dv)} hier à la même heure', 'c': '#E08A2E' if max0 > dv else '#3BB273'})
    vp = veille.get('pic_fr')
    if vp and picF['v'] and abs(picF['v'] - vp) >= 25 and etat in ('arrive', 'episode'):
        neuf.append({'t': 'La prévision ' + ('se renforce' if picF['v'] > vp else 's’affaiblit'), 'x': f'Pic attendu à {fr(picF["v"])}{NB}µg/m³ (hier on annonçait {fr(vp)})', 'c': '#C25A22' if picF['v'] > vp else '#3BB273'})
    va = {a['nom']: a for a in veille.get('ailleurs', [])}
    for a in sorted(ailleurs, key=lambda a: -(a['maintenant'] or 0)):
        if a['nom'] == 'Sahara' or len(neuf) >= 3: continue
        b = va.get(a['nom'], {}).get('maintenant')
        if b is not None and a['maintenant'] is not None and a['maintenant'] >= SEUIL_NET and a['maintenant'] - b >= 25:
            neuf.append({'t': f'{a["nom"]} : le nuage de poussière arrive', 'x': f'{fr(a["maintenant"])}{NB}µg/m³ en moyenne, contre {fr(b)} hier', 'c': '#E08A2E'})
        elif b is not None and a['maintenant'] is not None and b >= SEUIL_NET and b - a['maintenant'] >= 25:
            neuf.append({'t': f'{a["nom"]} : le nuage s’en va', 'x': f'{fr(a["maintenant"])}{NB}µg/m³, contre {fr(b)} hier', 'c': '#3BB273'})
if not neuf:
    neuf.append({'t': 'Rien de neuf depuis hier' if veille else 'Premier jour de suivi', 'x': phrase, 'c': '#9AA3B5'})
neuf = neuf[:3]
# mémoire pour demain
resumes.append({'t': NOW.isoformat(), 'etat': etat, 'max_fr': r1(max0, 0), 'pic_fr': picF['v'], 'titre': titre,
                'ailleurs': [{'nom': a['nom'], 'maintenant': a['maintenant']} for a in ailleurs]})
resumes = [r_ for r_ in resumes if (NOW - dt.datetime.fromisoformat(r_['t'])).total_seconds() < 4 * 86400]
ecrit_json(RES_F, resumes)

# ====================================================================== 7. jour.json
classement = sorted([v for v in villes if v['pic'] and (v['pic']['v'] or 0) >= SEUIL_PEU], key=lambda v: -(v['pic']['v'] or 0))[:10]
hj = sorted(hist['jours'].items())[-365:]
jour = {
    'date': NOW.astimezone(PARIS).date().isoformat(), 'maj': dt.datetime.now(UTC).strftime('%Y-%m-%dT%H:%MZ'), 'maintenant': H[K0].strftime('%Y-%m-%dT%H:%MZ'),
    'prevision_fin': H[KF].strftime('%Y-%m-%dT%H:%MZ'), 'etat': etat, 'une': une, 'phrase': phrase, 'neuf': neuf,
    'france': {'maintenant': {'moy': r1(moy0, 0), 'max': r1(max0, 0), 'ville_max': villes[imax0]['nom'], 'villes_50': n0, 'niveau': niveau(max0),
                              'aod_moy': r1(np.nanmean(VA[:, K0]), 2), 'ciel': ciel(np.nanmean(VA[:, K0]))},
               'pic': picF, 'courbe': courbe,
               'jours_annee': {'an': an, 'n': len(jours_an), 'jours': jours_an, 'n_an_prec_meme_date': len(jours_an_prec) if any(k.startswith(str(an - 1)) for k in hist['jours']) else None,
                               'jours_connus': n_jours_connus}},
    'carte': {'fichier': 'maintenant.webp', 'hd': 'maintenant_hd.webp', 'bbox': [LON0, LAT0, LON1, LAT1], 'taille': CARTES.get('maintenant'),
              'taille_hd': CARTES.get('hd'), 'proj': 'equirectangulaire', 'unite': 'µg/m³',
              'legende': [{'v': p[0], 'c': p[1]} for p in SABLE_P[1:]]},
    'anim': anim,
    'villes': [{**{k: v[k] for k in ('id', 'nom', 'maintenant', 'aod', 'niveau', 'ciel', 'pic', 'ciel_jaune', 'boue', 'quart', 's3h')},
                'x': xy(v['la'], v['lo'])[0], 'y': xy(v['la'], v['lo'])[1]} for v in villes],
    'classement': [{'id': v['id'], 'nom': v['nom'], 'pic': v['pic']['v'], 'quand': v['pic']['txt'], 'niveau': v['pic']['niveau']} for v in classement],
    'episodes': episodes,
    'ailleurs': ailleurs,
    'historique': {'jours': [k for k, v in hj], 'moy': [v['moy'] for k, v in hj], 'max': [v['max'] for k, v in hj], 'villes_40': [v['villes_40'] for k, v in hj],
                   'sable': [v['sable'] for k, v in hj]},
    'seuils': {'peu': SEUIL_PEU, 'net': SEUIL_NET, 'fort': SEUIL_FORT, 'tres_fort': SEUIL_TRES, 'jour_de_sable': f'au moins 5 des {len(VILLES)} villes au-dessus de {SEUIL_JOUR} µg/m³ sur une heure'},
    'sources': ('Poussières désertiques et épaisseur optique des aérosols : prévisions CAMS (Copernicus Atmosphere Monitoring Service, ECMWF), '
                'servies par Open-Meteo (open-meteo.com, CC BY 4.0). Pluie : Open-Meteo. Frontières : Natural Earth. '
                'Les valeurs sont des prévisions de modèle, pas des mesures ; « jour de sable » : au moins 5 des 49 villes au-dessus de 40 µg/m³ sur une heure.'),
}
ecrit_json(os.path.join(SORTIE, 'jour.json'), jour)
log(f'jour.json écrit : « {titre} » — état {etat}, {len(anim)} images, {len(villes)} villes, {len(episodes)} épisode(s), jours de sable {an} : {len(jours_an)}')
log('fini en', round(time.time() - T0), 's')
