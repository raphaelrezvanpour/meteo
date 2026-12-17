"""Sable du Sahara : données de la page « Suivi du sable du Sahara » d'Embellie (toute la francophonie : Europe, Maghreb,
Afrique de l'Ouest et centrale, Antilles, Guyane, Haïti, Égypte et Liban).

Source : prévisions CAMS (Copernicus, service de surveillance de l'atmosphère) servies par l'API Open-Meteo Air Quality, sans clé :
  - dust : poussières désertiques dans l'air au niveau du sol (µg/m³), horaire ;
  - aerosol_optical_depth : épaisseur optique des aérosols à 550 nm (sans unité), sert à dire si le ciel est voilé ou jaune.
Pluie (pour la « pluie de boue ») : API Open-Meteo Forecast.
Optionnel : si la variable CAMS_ADS_CLE existe (clé de l'Atmosphere Data Store), on télécharge en plus l'épaisseur optique des
poussières seules (duaod550) de CAMS global ; sinon on s'en passe.

Entrées : le dossier de cache (branche « sable » reprise par le workflow) ; sortie : jour.json, bilan.json, grille.png, pluie.json,
fond de carte, calques de l'animation (.webp) et cache mis à jour (voir outils/sable_contrat.md).
Usage : python outils/sable.py [--synthetique]   (le mode synthétique fabrique de fausses données pour tester sans réseau)
Variables : SABLE_SORTIE (défaut sortie_sable), SABLE_CACHE (défaut <sortie>/cache), SABLE_PAS (pas de la grille en degrés, défaut 1,5),
            SABLE_MAINTENANT (AAAA-MM-JJTHH, pour forcer l'heure « maintenant », en UTC),
            SABLE_PAYS_GEOJSON (fichier Natural Earth local, pour un essai sans réseau).
"""
import datetime as dt, json, math, os, sys, time, traceback, warnings
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw
from zoneinfo import ZoneInfo

warnings.filterwarnings('ignore', message='(Mean of empty slice|All-NaN slice encountered)')   # heures sans valeur en fin de prévision : NaN voulus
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
# domaine de la carte : de la Caraïbe (Haïti, Antilles, Guyane) au Proche-Orient, du golfe de Guinée à la Scandinavie du Sud.
# Avant le 14/12/2026 : -25 → 45° de longitude et 12 → 62° de latitude, ce qui coupait Dakar, Bamako, Niamey, N'Djamena à la marge
# et laissait de côté le golfe de Guinée, l'Afrique centrale, les Antilles, la Guyane et Haïti, pourtant touchés par les poussières du Sahara.
LON0, LON1, LAT0, LAT1 = -80.0, 45.0, -2.0, 62.0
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
# ailleurs : moyennes de régions nommées (lat0, lat1, lon0, lon1) ; gardé pour l'ancienne page (« Autour de la France »)
AILLEURS = [('Sahara', 'au Sahara', (18, 30, -8, 25)), ('Maroc et Algérie', 'au Maroc et en Algérie', (30, 37, -10, 9)),
            ('Îles Canaries', 'aux Canaries', (27, 29.5, -18.5, -13)), ('Péninsule ibérique', 'en Espagne et au Portugal', (36, 43.8, -9.5, 3)),
            ('Italie', 'en Italie', (37, 46.5, 7, 18.5)), ('Grèce et Balkans', 'en Grèce et dans les Balkans', (36, 45, 19, 28)),
            ('Méditerranée', 'sur la Méditerranée', (34, 42, 0, 20)), ('Îles Britanniques', 'au Royaume-Uni et en Irlande', (50, 58.5, -10, 2)),
            ('Europe centrale', 'en Europe centrale', (46, 54, 8, 24)), ('Égypte et Libye', 'en Libye et en Égypte', (24, 32, 10, 33))]

# villes repères de la francophonie hors de France (la France garde ses 49 villes) : id, nom, pays, région, latitude, longitude
REPERES = [('bruxelles', 'Bruxelles', 'Belgique', 'bls', 50.85, 4.35), ('liege', 'Liège', 'Belgique', 'bls', 50.63, 5.57),
           ('luxembourg', 'Luxembourg', 'Luxembourg', 'bls', 49.61, 6.13), ('geneve', 'Genève', 'Suisse', 'bls', 46.20, 6.14),
           ('lausanne', 'Lausanne', 'Suisse', 'bls', 46.52, 6.63),
           ('casablanca', 'Casablanca', 'Maroc', 'maghreb', 33.57, -7.59), ('rabat', 'Rabat', 'Maroc', 'maghreb', 34.02, -6.84),
           ('marrakech', 'Marrakech', 'Maroc', 'maghreb', 31.63, -8.01), ('alger', 'Alger', 'Algérie', 'maghreb', 36.75, 3.06),
           ('oran', 'Oran', 'Algérie', 'maghreb', 35.70, -0.63), ('tunis', 'Tunis', 'Tunisie', 'maghreb', 36.81, 10.18),
           ('nouakchott', 'Nouakchott', 'Mauritanie', 'sahel', 18.09, -15.98), ('dakar', 'Dakar', 'Sénégal', 'sahel', 14.72, -17.47),
           ('bamako', 'Bamako', 'Mali', 'sahel', 12.64, -8.00), ('ouagadougou', 'Ouagadougou', 'Burkina Faso', 'sahel', 12.37, -1.52),
           ('niamey', 'Niamey', 'Niger', 'sahel', 13.51, 2.11), ('ndjamena', 'N’Djamena', 'Tchad', 'sahel', 12.13, 15.06),
           ('conakry', 'Conakry', 'Guinée', 'guinee', 9.64, -13.58), ('abidjan', 'Abidjan', 'Côte d’Ivoire', 'guinee', 5.36, -4.01),
           ('lome', 'Lomé', 'Togo', 'guinee', 6.13, 1.22), ('cotonou', 'Cotonou', 'Bénin', 'guinee', 6.37, 2.39),
           ('douala', 'Douala', 'Cameroun', 'guinee', 4.05, 9.70), ('yaounde', 'Yaoundé', 'Cameroun', 'guinee', 3.85, 11.50),
           ('bangui', 'Bangui', 'Centrafrique', 'guinee', 4.39, 18.56), ('libreville', 'Libreville', 'Gabon', 'guinee', 0.39, 9.45),
           ('port-au-prince', 'Port-au-Prince', 'Haïti', 'antilles', 18.54, -72.34), ('pointe-a-pitre', 'Pointe-à-Pitre', 'Guadeloupe', 'antilles', 16.24, -61.53),
           ('fort-de-france', 'Fort-de-France', 'Martinique', 'antilles', 14.60, -61.07), ('cayenne', 'Cayenne', 'Guyane', 'antilles', 4.92, -52.31),
           ('le-caire', 'Le Caire', 'Égypte', 'orient', 30.04, 31.24), ('beyrouth', 'Beyrouth', 'Liban', 'orient', 33.89, 35.50)]
# régions suivies : id, nom, « où », seuil d'épisode et de « jour de sable » (µg/m³ sur une heure, dans au moins une ville repère de la région).
# Près du désert l'air est chargé presque tous les jours : seuils réglés sur les données CAMS de 2026 (1er janvier – 13 décembre, maximum du jour
# des villes repères) pour qu'un jour de sable soit, comme en France (36 jours sur 348), un des 10 % de jours les plus chargés environ :
# Sahel 1 000 (39 jours ; 305 jours au-dessus de 200), Maghreb 300 (29), Égypte et Liban 300 (40), golfe de Guinée 200 (25), Antilles 70 (~35),
# Belgique, Luxembourg, Suisse 40 (27). La France garde sa règle (au moins 5 de ses 49 villes au-dessus de 40, épisode : 5 villes au-dessus de 50).
REGIONS = [('france', 'France', 'en France', 50, 40), ('bls', 'Belgique, Luxembourg, Suisse', 'en Belgique, au Luxembourg et en Suisse', 50, 40),
           ('maghreb', 'Maghreb', 'au Maghreb', 300, 300), ('sahel', 'Sahel', 'au Sahel', 1000, 1000),
           ('guinee', 'Golfe de Guinée et Afrique centrale', 'sur le golfe de Guinée et en Afrique centrale', 200, 200),
           ('antilles', 'Antilles, Guyane, Haïti', 'aux Antilles, en Guyane et en Haïti', 70, 70), ('orient', 'Égypte et Liban', 'en Égypte et au Liban', 300, 300)]
REG = {r[0]: r for r in REGIONS}
# pluie (pour « pluies salissantes ») : grille de 3° là où la pluie de boue est un sujet (Europe, Maghreb ; Antilles et Guyane)
PLUIE_ZONES = [(29.0, 62.0, -12.0, 30.0), (2.0, 20.0, -75.0, -50.0)]
PLUIE_PAS = 3.0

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

APPELS = [0.0]   # appels comptés par Open-Meteo dans ce passage (un point = un appel, plus pour une longue période ou beaucoup de variables)
def poids(hourly, extra):
    if extra.get('start_date'): nj = (dt.date.fromisoformat(extra['end_date']) - dt.date.fromisoformat(extra['start_date'])).days + 1
    else: nj = extra.get('forecast_days', 7) + extra.get('past_days', 0)
    return max(1, nj / 14) * max(1, len(hourly) / 10)
def open_meteo(url, pts, hourly, extra, lot=100, pause=11):
    """pts : liste de (lat, lon) ; renvoie (heures UTC, tableau [point, heure, variable])"""
    out, heures = [], None; APPELS[0] += len(pts) * poids(hourly, extra)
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
RP = [{'id': r[0], 'nom': r[1], 'pays': r[2], 'region': r[3], 'la': r[4], 'lo': r[5]} for r in REPERES]
# grille de pluie (3°) : centres des cases dans les zones de PLUIE_ZONES
PLA = np.arange(-1.0, 62.0, PLUIE_PAS); PLO = np.arange(-79.0, 45.0, PLUIE_PAS)
PGR = [(a, b) for a in PLA for b in PLO if any(z[0] <= a <= z[1] and z[2] <= b <= z[3] for z in PLUIE_ZONES)]
log(f'grille {len(LATS)}×{len(LONS)} = {len(GRILLE)} points au pas de {PAS}° ; {len(VILLES)} villes de France, {len(RP)} villes repères ; pluie : {len(PGR)} points au pas de {PLUIE_PAS}°')

def synth_champ(H, pts):
    """panache de poussière qui remonte du Sahara vers la France, plus un fond saharien"""
    pts = np.array(pts); la, lo = pts[:, 0], pts[:, 1]; out = np.zeros((len(pts), len(H), 2))
    for k, t in enumerate(H):
        h = (t - NOW).total_seconds() / 3600
        cla, clo = 33 + .12 * h, -4 + .05 * h            # le cœur du panache se déplace vers le nord-nord-est
        p = 380 * np.exp(-(((la - cla) / 4.5) ** 2 + ((lo - clo) / 7) ** 2)) * (1 + .25 * np.sin(h / 9))
        fond = 220 * np.clip((30 - la) / 12, 0, 1) * np.clip((lo + 10) / 15, 0, 1) * (lo < 32) * np.clip((la - 3) / 6, 0, 1)
        atl = 90 * np.exp(-(((la - 16) / 4) ** 2)) * np.clip((lo + 70 + .2 * h) / 40, 0, 1) * (lo < -15)   # panache qui traverse l'Atlantique
        d = p + fond + atl + 3; out[:, k, 0] = d; out[:, k, 1] = .08 + d / 420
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

ERREURS = []   # sources qui n'ont pas répondu : la page dit « indisponible » plutôt que « rien à signaler »
CAMS_P = {'forecast_days': JOURS_PREV, 'past_days': 1, 'domains': 'cams_global'}
AQ_V = ['dust', 'aerosol_optical_depth']
GC_F = os.path.join(CACHE, 'grille.npz')
# points témoins de la grille : s'ils n'ont pas changé, la prévision CAMS non plus (elle ne change que deux fois par jour) et on reprend
# la grille gardée en cache, au lieu de relire ses ~3 600 points à chaque passage (limite d'usage d'Open-Meteo : 10 000 appels par jour)
SENT = sorted({int(np.argmin([(a - la) ** 2 + (b - lo) ** 2 for a, b in GRILLE])) for la, lo in
               [(16, -20), (20, 0), (14, 15), (30, 30), (35, -5), (45, 5), (10, -40), (15, -60), (5, 0), (50, 10), (25, -15), (40, 20)]})
def heures_ts(H): return np.array([t.timestamp() for t in H])
def grille_cams():
    c = None
    try:
        z = np.load(GC_F); c = {k: z[k] for k in z.files}
        if c['lats'].shape != LATS.shape or c['lons'].shape != LONS.shape or not (np.allclose(c['lats'], LATS) and np.allclose(c['lons'], LONS)): c = None
    except Exception: c = None
    if c is not None and NOW.timestamp() - float(c['t_lu']) < 13 * 3600:
        try:
            Ht, T = open_meteo(AQ, [GRILLE[i] for i in SENT], AQ_V, CAMS_P)
            Hc = [dt.datetime.fromtimestamp(float(x), UTC) for x in c['h']]; ic = {t: i for i, t in enumerate(Hc)}
            cm = [(k, ic[t]) for k, t in enumerate(Ht) if t in ic]
            if len(cm) >= 72:
                a = T[:, [k for k, _ in cm], 0]; b = c['dust'][SENT][:, [j for _, j in cm]].astype(float)
                fa, fb = np.isfinite(a), np.isfinite(b)
                if (fa == fb).all() and (np.abs(a[fa] - b[fb]) <= .5 + .01 * np.abs(a[fa])).all():
                    log(f'grille : prévision CAMS inchangée (12 points témoins), reprise de la grille lue il y a {(NOW.timestamp() - float(c["t_lu"])) / 3600:.1f} h')
                    return Hc, np.stack([c['dust'].astype(float), c['aod'].astype(float)], -1)
            log('grille : nouvelle prévision CAMS, on relit toute la grille')
        except Exception as e: log('points témoins :', e)
    Ht, G = open_meteo(AQ, GRILLE, AQ_V, CAMS_P)
    np.savez_compressed(GC_F, h=heures_ts(Ht), dust=G[..., 0].astype(np.float16), aod=G[..., 1].astype(np.float16), lats=LATS, lons=LONS, t_lu=NOW.timestamp())
    return Ht, G
def aligne(Hs, A, H):
    """remet le tableau A [point, heure, …] (heures Hs) sur les heures H ; NaN là où il n'y a rien"""
    ix = {t: i for i, t in enumerate(Hs)}; out = np.full((A.shape[0], len(H)) + A.shape[2:], np.nan)
    for k, t in enumerate(H):
        if t in ix: out[:, k] = A[:, ix[t]]
    return out

H = None
try:
    if SYNTH:
        H = [NOW.replace(hour=0) - dt.timedelta(days=1) + dt.timedelta(hours=i) for i in range(24 * (JOURS_PREV + 1))]
        G = synth_champ(H, GRILLE); V_ = synth_champ(H, [(v['la'], v['lo']) for v in VILLES]); R_ = synth_champ(H, [(v['la'], v['lo']) for v in RP])
        PL = np.zeros((len(VILLES), len(H), 1)); PL[:, 40:46, 0] = 1.2
        PG = np.zeros((len(PGR), len(H), 1)); PG[[i for i, (a, b) in enumerate(PGR) if 42 <= a <= 50 and -2 <= b <= 8], 40:46, 0] = 1.5
        PR = np.zeros((len(RP), len(H), 1))
    else:
        log('CAMS (Open-Meteo) : villes de France et villes repères')
        H, VR = open_meteo(AQ, [(v['la'], v['lo']) for v in VILLES] + [(v['la'], v['lo']) for v in RP], AQ_V, CAMS_P)
        V_, R_ = VR[:len(VILLES)], VR[len(VILLES):]
        log('CAMS (Open-Meteo) : grille')
        Hg, G = grille_cams(); G = aligne(Hg, G, H)
        PL = pluie_embellie(H)
        if PL is None:
            try:
                log('pluie prévue (Open-Meteo Forecast, en secours) : villes')
                Hp, PL = open_meteo(FC, [(v['la'], v['lo']) for v in VILLES], ['precipitation'], {'forecast_days': JOURS_PREV, 'past_days': 1})
                PL = aligne(Hp, PL, H)
            except Exception as e: log('pluie :', e); PL = np.full((len(VILLES), len(H), 1), np.nan); ERREURS.append('pluie_villes')
        try:
            log('pluie prévue (Open-Meteo Forecast) : grille de pluie et villes repères')
            Hp, PGR_ = open_meteo(FC, PGR + [(v['la'], v['lo']) for v in RP], ['precipitation'], {'forecast_days': JOURS_PREV, 'past_days': 1})
            PGR_ = aligne(Hp, PGR_, H); PG, PR = PGR_[:len(PGR)], PGR_[len(PGR):]
        except Exception as e:
            log('pluie (grille) :', e); ERREURS.append('pluie'); PG = np.full((len(PGR), len(H), 1), np.nan); PR = np.full((len(RP), len(H), 1), np.nan)
    H = np.array(H)
    DUST = G[..., 0].reshape(len(LATS), len(LONS), -1); AOD = G[..., 1].reshape(len(LATS), len(LONS), -1)
    VD, VA, VP = V_[..., 0], V_[..., 1], PL[..., 0]
    RD, RA, RPL = R_[..., 0], R_[..., 1], PR[..., 0]
    K0 = int(np.argmin([abs((t - NOW).total_seconds()) for t in H]))
    # dernière heure où CAMS a vraiment des valeurs (la fin de la prévision peut être vide) : aux villes, et sur la grille (reprise du cache : peut finir plus tôt)
    ok_h = np.where(np.isfinite(VD).any(0))[0]; KF = int(ok_h[-1]) if len(ok_h) else len(H) - 1
    ok_g = np.where(np.isfinite(DUST).mean((0, 1)) > .5)[0]; KG = min(KF, int(ok_g[-1])) if len(ok_g) else K0
    log(f'cases sans valeur sur la grille (maintenant) : {np.mean(~np.isfinite(DUST[..., K0])) * 100:.1f} %')
    log(f'{len(H)} heures, maintenant = {H[K0]:%d/%m %H h} UTC (indice {K0}), prévision utile jusqu’au {H[KF]:%d/%m %H h} (grille : {H[KG]:%d/%m %H h})')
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
def heure_txt(t, ref=NOW, tz=PARIS):
    """« ce soir », « demain matin », « samedi après-midi », « dans la nuit de samedi à dimanche » (à l'heure du lieu, tz)"""
    p = t.astimezone(tz); a = ref.astimezone(tz); h = p.hour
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

# ====================================================================== 3 bis. villes repères et régions de la francophonie
# fuseau de chaque ville repère (« ce soir », « jeudi » à l'heure du lieu) et de chaque région (textes des épisodes)
TZ_REP = {'casablanca': 'Africa/Casablanca', 'rabat': 'Africa/Casablanca', 'marrakech': 'Africa/Casablanca', 'alger': 'Africa/Algiers', 'oran': 'Africa/Algiers',
          'tunis': 'Africa/Tunis', 'nouakchott': 'Africa/Nouakchott', 'dakar': 'Africa/Dakar', 'bamako': 'Africa/Bamako', 'ouagadougou': 'Africa/Ouagadougou',
          'niamey': 'Africa/Niamey', 'ndjamena': 'Africa/Ndjamena', 'conakry': 'Africa/Conakry', 'abidjan': 'Africa/Abidjan', 'lome': 'Africa/Lome',
          'cotonou': 'Africa/Porto-Novo', 'douala': 'Africa/Douala', 'yaounde': 'Africa/Douala', 'bangui': 'Africa/Bangui', 'libreville': 'Africa/Libreville',
          'port-au-prince': 'America/Port-au-Prince', 'pointe-a-pitre': 'America/Guadeloupe', 'fort-de-france': 'America/Martinique', 'cayenne': 'America/Cayenne',
          'le-caire': 'Africa/Cairo', 'beyrouth': 'Asia/Beirut'}
TZ_REG = {'france': 'Europe/Paris', 'bls': 'Europe/Brussels', 'maghreb': 'Africa/Algiers', 'sahel': 'Africa/Bamako', 'guinee': 'Africa/Abidjan',
          'antilles': 'America/Martinique', 'orient': 'Africa/Cairo'}
def tz_de(rid=None, vid=None): return ZoneInfo(TZ_REP.get(vid) or TZ_REG.get(rid) or 'Europe/Paris')
def iso(t): return t.strftime('%Y-%m-%dT%H:%MZ')
# pas de 3 h de l'animation, de la grille (grille.png) et des séries des villes repères : de l'heure ronde (multiple de 3 h) qui précède maintenant à la fin de la prévision
KA0 = max(0, K0 - (H[K0].hour % 3)); K3 = list(range(KA0, KF + 1, 3)); KG3 = [k for k in K3 if k <= KG]
reperes = []
for i, v in enumerate(RP):
    d, a, pl = RD[i], RA[i], RPL[i]; tz = tz_de(v['region'], v['id']); X, Y = xy(v['la'], v['lo'])
    o = {'id': v['id'], 'nom': v['nom'], 'pays': v['pays'], 'region': v['region'], 'la': v['la'], 'lo': v['lo'], 'x': X, 'y': Y,
         'maintenant': r1(d[K0], 0), 'aod': r1(a[K0], 2), 'niveau': niveau(d[K0]), 'ciel': ciel(a[K0]), 'pic': None, 'boue': None,
         's3h': [r1(d[k], 0) for k in K3]}
    if np.isfinite(d[FUT]).any():
        kp = K0 + int(np.nanargmax(d[FUT])); o['pic'] = {'t': iso(H[kp]), 'txt': heure_txt(H[kp], tz=tz), 'v': r1(d[kp], 0), 'niveau': niveau(d[kp])}
    if np.isfinite(pl[FUT]).any():
        bb = np.where((np.nan_to_num(pl[FUT]) >= .5) & ((np.nan_to_num(a[FUT]) >= .4) | (np.nan_to_num(d[FUT]) >= 30)))[0]
        if len(bb): kb = K0 + int(bb[0]); o['boue'] = {'t': iso(H[kb]), 'txt': heure_txt(H[kb], tz=tz)}
    else: o['boue_inconnue'] = True
    reperes.append(o)

def episodes_de(act, serie, villes_s, noms, tz):
    """épisodes d'une région : heures actives (trous de moins de 6 h recollés), du passé récent à la fin de la prévision"""
    act = ndimage.binary_closing(act, np.ones(7)) | act
    lab, n = ndimage.label(act); out = []
    for e in range(1, n + 1):
        ks = np.where(lab == e)[0]; k0_, k1_ = int(ks[0]), int(ks[-1])
        if k1_ < K0 - 6: continue
        kp = k0_ + int(np.nanargmax(serie[k0_:k1_ + 1])); ip = int(np.nanargmax(np.nan_to_num(villes_s[:, kp])))
        out.append({'debut': iso(H[k0_]), 'fin': iso(H[k1_]), 'debut_txt': heure_txt(H[k0_], tz=tz), 'fin_txt': heure_txt(H[k1_], tz=tz) if k1_ < KF else 'au-delà de la prévision',
                    'pic': r1(serie[kp], 0), 'pic_txt': heure_txt(H[kp], tz=tz), 'pic_ville': noms[ip], 'niveau': niveau(serie[kp]),
                    'etat': 'en cours' if k0_ <= K0 <= k1_ else 'à venir' if k0_ > K0 else 'terminé'})
    return out
regions = []
for rid, nom, ou, s_ep, s_j in REGIONS:
    tz = tz_de(rid)
    if rid == 'france':
        Vs, noms = VD[:, :KF + 1], [v['nom'] for v in villes]
        eps = [{k: e[k] for k in ('debut', 'fin', 'debut_txt', 'fin_txt', 'pic', 'pic_txt', 'niveau', 'etat')} | {'pic_ville': e['villes'][0] if e['villes'] else None, 'zone': e['zone'], 'n_villes': e['n_villes']} for e in episodes]
    else:
        idx = [i for i, v in enumerate(RP) if v['region'] == rid]; Vs, noms = RD[idx, :KF + 1], [RP[i]['nom'] for i in idx]
        serie = np.nanmax(Vs, 0); eps = episodes_de(np.nan_to_num(serie) >= s_ep, serie, Vs, noms, tz)
    serie = np.nanmax(Vs, 0); im = int(np.nanargmax(np.nan_to_num(Vs[:, K0])))
    kp = K0 + int(np.nanargmax(serie[K0:KF + 1])) if np.isfinite(serie[K0:KF + 1]).any() else K0; ip = int(np.nanargmax(np.nan_to_num(Vs[:, kp])))
    etat = 'en cours' if any(e['etat'] == 'en cours' for e in eps) else 'à venir' if any(e['etat'] == 'à venir' for e in eps) else 'calme'
    regions.append({'id': rid, 'nom': nom, 'ou': ou, 'seuil': s_ep, 'seuil_jour': s_j, 'etat': etat, 'episodes': eps,
                    'maintenant': {'v': r1(serie[K0], 0), 'ville': noms[im], 'niveau': niveau(serie[K0])},
                    'pic': {'v': r1(serie[kp], 0), 't': iso(H[kp]), 'txt': heure_txt(H[kp], tz=tz), 'ville': noms[ip], 'niveau': niveau(serie[kp])}})
    log(f'  {nom} : maintenant {serie[K0]:.0f} µg/m³ ({noms[im]}), pic à venir {serie[kp]:.0f} ({noms[ip]}, {heure_txt(H[kp], tz=tz)}), {etat}')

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
an = NOW.astimezone(PARIS).year
# villes repères : maximum de chaque jour (jour UTC), gardé jour après jour comme pour la France
REP_F = os.path.join(CACHE, 'reperes.json')
rh = lit_json(REP_F, {'jours': {}})
locu = np.array([t.date() for t in H])
for i, v in enumerate(RP):
    J_ = rh['jours'].setdefault(v['id'], {})
    for d_ in sorted(set(locu[:K0 + 1])):
        ks = np.where((locu == d_) & (np.arange(len(H)) <= K0))[0]; x = RD[i, ks]
        if not np.isfinite(x).any(): continue
        av = J_.get(d_.isoformat())
        if av and av[1] and len(ks) < 24: continue   # une journée complète déjà gardée l'emporte sur une journée partielle
        J_[d_.isoformat()] = [int(round(float(np.nanmax(x)))), 1 if len(ks) >= 24 else 0]
# rattrapages (une seule fois chacun) : CAMS archive via Open-Meteo, jour par jour ; un passage n'en fait que ce que permet la limite d'usage
# (5 000 appels par heure : quand la grille entière vient d'être relue, on attend le passage suivant)
def rattrape_france(a0):
    d0 = dt.date(a0, 1, 1); d1 = min(dt.date(a0, 12, 31), NOW.astimezone(PARIS).date() - dt.timedelta(days=2))
    if d1 < d0: return 0
    Hr, R = open_meteo(AQ, [(v['la'], v['lo']) for v in VILLES], AQ_V, {'start_date': d0.isoformat(), 'end_date': d1.isoformat(), 'domains': 'cams_global'}, lot=7, pause=20)
    locr = np.array([t.astimezone(PARIS).date() for t in Hr]); n = 0
    for dloc in sorted(set(locr)):
        ks = np.where(locr == dloc)[0]
        if dloc.isoformat() in hist['jours'] and hist['jours'][dloc.isoformat()].get('complet'): continue
        if not np.isfinite(R[:, ks, 0]).any(): continue
        sub = np.nan_to_num(R[:, ks, 0]); nv = int(np.sum(sub.max(1) >= SEUIL_JOUR)); n += 1
        hist['jours'][dloc.isoformat()] = {'moy': r1(np.nanmean(R[:, ks, 0]), 1), 'max': r1(float(sub.max()), 0), 'villes_40': nv, 'sable': nv >= 5,
                                           'aod': r1(np.nanmean(R[:, ks, 1]), 2), 'complet': len(ks) >= 23}
    return n
def rattrape_reperes(a0):
    d0 = dt.date(a0, 1, 1); d1 = min(dt.date(a0, 12, 31), NOW.date() - dt.timedelta(days=2))
    if d1 < d0: return 0
    Hr, R = open_meteo(AQ, [(v['la'], v['lo']) for v in RP], ['dust'], {'start_date': d0.isoformat(), 'end_date': d1.isoformat(), 'domains': 'cams_global'}, lot=7, pause=20)
    locr = np.array([t.date() for t in Hr]); n = 0
    for d_ in sorted(set(locr)):
        ks = np.where(locr == d_)[0]
        for i, v in enumerate(RP):
            J_ = rh['jours'].setdefault(v['id'], {}); av = J_.get(d_.isoformat())
            if (av and av[1]) or not np.isfinite(R[i, ks, 0]).any(): continue
            J_[d_.isoformat()] = [int(round(float(np.nanmax(R[i, ks, 0])))), 1 if len(ks) >= 23 else 0]; n += 1
    return n
TACHES = [(hist, f'rattrapage_{an}', rattrape_france, an, len(VILLES)), (rh, f'rattrapage_{an}', rattrape_reperes, an, len(RP)),
          (hist, f'rattrapage_{an - 1}', rattrape_france, an - 1, len(VILLES)), (rh, f'rattrapage_{an - 1}', rattrape_reperes, an - 1, len(RP))]
if not SYNTH:
    for mem, cle, f, a0, npts in TACHES:
        if mem.get(cle): continue
        cout = npts * max(1, 366 / 14)
        if APPELS[0] + cout > 4200: log(f'{cle} ({f.__name__}) : remis au prochain passage ({APPELS[0]:.0f} appels déjà faits, ~{cout:.0f} nécessaires)'); continue
        try:
            log(f'{cle} : {f.__name__} depuis le 1er janvier {a0}'); n = f(a0); mem[cle] = True; log(f'  {n} jours rattrapés')
        except Exception as e: log(f'{cle} :', e)
for v in rh['jours'].values():
    for k in [k for k in v if k < (NOW.date() - dt.timedelta(days=3 * 366)).isoformat()]: del v[k]
ecrit_json(REP_F, rh)
# France : on ne garde que 3 ans
lim = (NOW.date() - dt.timedelta(days=3 * 366)).isoformat()
hist['jours'] = {k: v for k, v in sorted(hist['jours'].items()) if k >= lim}
ecrit_json(HIST_F, hist)
jours_an = sorted(k for k, v in hist['jours'].items() if k.startswith(str(an)) and v.get('sable'))
jours_an_prec = sorted(k for k, v in hist['jours'].items() if k.startswith(str(an - 1)) and v.get('sable') and k[5:] <= NOW.astimezone(PARIS).strftime('%m-%d'))
n_jours_connus = sum(1 for k in hist['jours'] if k.startswith(str(an)))

# bilan par région : 365 derniers jours (pour la page, dans bilan.json) et chiffres de l'année (dans jour.json)
# jour de sable : France, sa règle (5 villes sur 49 au-dessus de 40 µg/m³) ; ailleurs, au moins une ville repère au-dessus du seuil de la région
J365 = [(NOW.astimezone(PARIS).date() - dt.timedelta(days=k)).isoformat() for k in range(364, -1, -1)]
mmdd = NOW.astimezone(PARIS).strftime('%m-%d')
def jours_region(rid):
    """{date: (max µg/m³, ville, jour de sable)} pour tous les jours connus"""
    if rid == 'france': return {k: (v.get('max'), None, bool(v.get('sable'))) for k, v in hist['jours'].items() if v.get('max') is not None}
    ids = [v['id'] for v in RP if v['region'] == rid]; s_j = REG[rid][4]; out = {}
    for d_ in set().union(*[rh['jours'].get(i, {}).keys() for i in ids]):
        vals = [(rh['jours'].get(i, {}).get(d_, [None])[0], i) for i in ids]; vals = [x for x in vals if x[0] is not None]
        if not vals: continue
        m, i = max(vals); out[d_] = (m, next(v['nom'] for v in RP if v['id'] == i), m >= s_j)
    return out
bilan = {'an': an, 'jours': J365, 'regions': {}}
for r in regions:
    jr = jours_region(r['id']); rid = r['id']
    bilan['regions'][rid] = {'max': [jr[d_][0] if d_ in jr else None for d_ in J365], 'ville': [jr[d_][1] if d_ in jr else None for d_ in J365],
                             'sable': [jr[d_][2] if d_ in jr else None for d_ in J365]}
    dan = sorted(d_ for d_ in jr if d_.startswith(str(an))); dpr = sorted(d_ for d_ in jr if d_.startswith(str(an - 1)) and d_[5:] <= mmdd)
    sab = [d_ for d_ in dan if jr[d_][2]]; top = max(dan, key=lambda d_: jr[d_][0]) if dan else None
    attendu_prec = (dt.date(an - 1, int(mmdd[:2]), min(int(mmdd[3:]), 28)) - dt.date(an - 1, 1, 1)).days
    r['an'] = {'an': an, 'jours': len(sab), 'connus': len(dan), 'dernier': sab[-1] if sab else None,
               'prec': sum(1 for d_ in dpr if jr[d_][2]) if len(dpr) >= .9 * attendu_prec else None,
               'record': {'v': jr[top][0], 'date': top, 'ville': jr[top][1]} if top else None}
    if rid != 'france' and dan:
        log(f'  {r["nom"]} {an} : {len(sab)} jours de sable sur {len(dan)} connus (seuil {r["seuil_jour"]}) ; jours au-dessus de 50 / 100 / 200 / 300 µg/m³ : '
            + ' / '.join(str(sum(1 for d_ in dan if jr[d_][0] >= x)) for x in (50, 100, 200, 300)))

# ====================================================================== 5. cartes
def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
MER, TERRE, FRONT = hexrgb('#CFDCE6'), hexrgb('#F3EEE3'), hexrgb('#9E927C')
# couleur des poussières (µg/m³) : de rien (transparent) au brun foncé ; opacité qui monte avec la concentration
SABLE_P = [(10, '#F7E3A1', 0), (25, '#F4D277', .35), (50, '#EFB54B', .6), (100, '#E08A2E', .75), (200, '#C25A22', .85), (400, '#8E3418', .9), (800, '#5A1E12', .93)]
# page refondue : fond sombre comme la page Cyclones (mer bleue, terres bleu nuit), poussières en couleurs chaudes et vives, lisibles sur ce fond
SABLE_S = [(10, '#F7E08F', 0), (25, '#F6D06A', .45), (50, '#F2AE45', .7), (100, '#EA8231', .82), (200, '#D9542A', .88), (400, '#B8322E', .92), (800, '#8A1E3C', .95)]
MER_S, TERRE_S = hexrgb('#1E426F'), hexrgb('#22324F')
def colorise_sable(v, P=SABLE_P):
    lv = np.log10(np.clip(np.nan_to_num(v), 1, 2000)); xs = np.log10([p[0] for p in P])
    cs = np.array([hexrgb(p[1]) for p in P]); al = np.array([p[2] for p in P])
    rgb = np.stack([np.interp(lv, xs, cs[:, i]) for i in range(3)], -1); a = np.interp(lv, xs, al)
    return rgb, a
W_CARTE = 1000
K_ASP = math.cos(math.radians((LAT0 + LAT1) / 2))
def taille(W): return W, int(round(W * (LAT1 - LAT0) / ((LON1 - LON0) * K_ASP)))
_FOND = {}
PAYS = None
def charge_pays():
    """frontières et côtes (Natural Earth 50 m), gardées en cache sur la branche (relues si le domaine change)"""
    global PAYS
    f = os.path.join(CACHE, 'pays.json'); c = lit_json(f, None)
    PAYS = c['contours'] if isinstance(c, dict) and c.get('bbox') == [LON0, LAT0, LON1, LAT1] else None
    if PAYS is None:
        try:
            loc = os.environ.get('SABLE_PAYS_GEOJSON')
            if loc: g = json.load(open(loc, encoding='utf-8'))
            elif SYNTH: g = {'features': []}
            else: g = SES.get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson', timeout=120).json()
            PAYS = []
            for ft in g['features']:
                geo = ft['geometry']; polys = geo['coordinates'] if geo['type'] == 'MultiPolygon' else [geo['coordinates']]
                for poly in polys:
                    for ring in poly:
                        a = np.array(ring)
                        if a[:, 0].max() < LON0 - 5 or a[:, 0].min() > LON1 + 5 or a[:, 1].max() < LAT0 - 5 or a[:, 1].min() > LAT1 + 5: continue
                        PAYS.append([[round(x, 2), round(y, 2)] for x, y in a])
            if PAYS: ecrit_json(f, {'bbox': [LON0, LAT0, LON1, LAT1], 'contours': PAYS}); log(f'frontières : {len(PAYS)} contours')
        except Exception as e: log('frontières :', e); PAYS = []; ERREURS.append('frontieres')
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
def traits(im, W, Hh, ep, coul=(110, 98, 78, 150)):
    dr = ImageDraw.Draw(im, 'RGBA')
    for ring in PAYS:
        pts = [((x - LON0) / (LON1 - LON0) * W, (LAT1 - y) / (LAT1 - LAT0) * Hh) for x, y in ring]
        if len(pts) > 2: dr.line(pts + [pts[0]], fill=coul, width=ep)
    return dr
def champ_img(champ, LA, LO):
    """champ de la grille (lat × lon) interpolé aux pixels (LA, LO) ; trous comblés par la case voisine"""
    yi = (LA - LATS[0]) / PAS; xi = (LO - LONS[0]) / PAS
    f = np.array(champ, float); trou = ~np.isfinite(f)
    if trou.all(): return None
    if trou.any(): f = f[tuple(ndimage.distance_transform_edt(trou, return_distances=False, return_indices=True))]   # sinon des « trous » blancs dans le nuage
    f = ndimage.gaussian_filter(np.log1p(np.clip(f, 0, None)), .7)   # lissage léger, en logarithme pour garder les cœurs
    return np.expm1(ndimage.map_coordinates(f, [yi, xi], order=1, mode='nearest'))
def carte(champ, nom, W=W_CARTE, q=82, villes_=True):
    """carte toute faite (fond + poussières + frontières) : vignettes de l'accueil et des pages villes, ancienne page"""
    rgb, LA, LO, terre = fond(W); Hh = rgb.shape[0]
    v = champ_img(champ, LA, LO); v = np.zeros(LA.shape) if v is None else v
    c, a = colorise_sable(v)
    img = rgb * (1 - a[..., None]) + c * a[..., None]
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    dr = traits(im, W, Hh, max(1, W // 900))
    if villes_:
        for vv in VILLES:
            x, y = xy(vv['la'], vv['lo']); x *= W; y *= Hh; r = max(1.5, W / 600)
            dr.ellipse([x - r, y - r, x + r, y + r], fill=(30, 42, 68, 170))
    im.save(os.path.join(SORTIE, nom), 'WEBP', quality=q, method=5)
    return W, Hh
W_FOND, W_CALQUE = 3000, 750
def fond_carte():
    """fond de la page (terre, mer, frontières), net jusqu'au zoom ×4 ; les poussières sont des calques transparents posés dessus"""
    _, LA, LO, terre = fond(W_FOND); Hh = terre.shape[0]
    rel = ndimage.gaussian_filter(terre.astype(float), W_FOND / 400)   # léger relief au bord des côtes
    rgb = np.where(terre[..., None], TERRE_S * (1 + .06 * (1 - rel[..., None])), MER_S * (1 - .05 * rel[..., None]))
    im = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)); traits(im, W_FOND, Hh, 2, (176, 196, 224, 120))
    im.save(os.path.join(SORTIE, 'fond.webp'), 'WEBP', quality=80, method=5); return W_FOND, Hh
def calque(champ, nom):
    """poussières seules, en transparence (750 px : le champ CAMS est lisse, le navigateur l'agrandit sans marches)"""
    _, LA, LO, _ = fond(W_CALQUE)
    v = champ_img(champ, LA, LO)
    if v is None: return False
    c, a = colorise_sable(v, SABLE_S)
    Image.fromarray(np.dstack([np.clip(c, 0, 1) * 255, np.clip(a, 0, 1) * 255]).astype(np.uint8), 'RGBA').save(os.path.join(SORTIE, nom), 'WEBP', quality=72, method=5)
    return True
CARTES = {}; anim = []; calques = []; FOND = None
try:
    charge_pays()
    CARTES['maintenant'] = carte(DUST[..., K0], 'maintenant.webp')
    CARTES['hd'] = carte(DUST[..., K0], 'maintenant_hd.webp', W=2000, q=78)
    FOND = fond_carte()
    log('cartes « maintenant » et fond :', CARTES, FOND)
    for f in os.listdir(SORTIE):
        if (f.startswith('p_') or f.startswith('c_')) and f.endswith('.webp'): os.remove(os.path.join(SORTIE, f))
    # calques de l'animation : toutes les 3 h, de l'heure ronde qui précède maintenant à la fin de la grille
    for k in KG3:
        nom = f'c_{H[k]:%Y%m%d%H}.webp'
        if calque(DUST[..., k], nom): calques.append({'fichier': nom, 't': iso(H[k])})
    log(f'calques : {len(calques)} images, {sum(os.path.getsize(os.path.join(SORTIE, a["fichier"])) for a in calques) / 1e6:.2f} Mo')
    # ancienne animation (cartes toutes faites, 720 px) : gardée tant que la page principale du site n'a pas la nouvelle page
    for k in KG3:
        nom = f'p_{H[k]:%Y%m%d%H}.webp'; carte(DUST[..., k], nom, W=720, q=68, villes_=False)
        anim.append({'fichier': nom, 't': iso(H[k]), 'txt': f'{JOURS[H[k].astimezone(PARIS).weekday()][:3]}. {H[k].astimezone(PARIS).hour}{NB}h'})
except Exception as e: log('cartes :', e); traceback.print_exc(); ERREURS.append('cartes')

# grille.png : poussières et épaisseur optique aux points de la grille, toutes les 3 h (pour la ville choisie sur la page, n'importe où dans le domaine)
# une ligne par point (ligne = i_lat × nb_lon + i_lon, latitudes croissantes), une colonne par pas de 3 h (mêmes heures que les calques) ;
# rouge : poussières, code c = 32 × log2(1 + v / 5) (v = 5 × (2^(c/32) − 1) µg/m³, de 0 à ~1 200) ; vert : épaisseur optique × 100 ; 255 = pas de valeur
GRI = None
try:
    if KG3:
        dd = DUST.reshape(-1, DUST.shape[-1])[:, KG3]; aa = AOD.reshape(-1, AOD.shape[-1])[:, KG3]
        cr = np.where(np.isfinite(dd), np.clip(np.round(32 * np.log2(1 + np.clip(np.nan_to_num(dd), 0, None) / 5)), 0, 254), 255)
        cg = np.where(np.isfinite(aa), np.clip(np.round(np.nan_to_num(aa) * 100), 0, 254), 255)
        Image.fromarray(np.dstack([cr, cg, np.zeros_like(cr)]).astype(np.uint8), 'RGB').save(os.path.join(SORTIE, 'grille.png'), optimize=True)
        GRI = {'fichier': 'grille.png', 'lat0': float(LATS[0]), 'lon0': float(LONS[0]), 'pas': PAS, 'n_lat': len(LATS), 'n_lon': len(LONS),
               't0': iso(H[KG3[0]]), 'pas_h': 3, 'n_t': len(KG3), 'code': 'rouge : v = 5 × (2^(c/32) − 1) µg/m³ ; vert : épaisseur optique × 100 ; 255 : pas de valeur'}
        log(f'grille.png : {len(KG3)} × {dd.shape[0]}, {os.path.getsize(os.path.join(SORTIE, "grille.png")) / 1e3:.0f} ko')
except Exception as e: log('grille.png :', e); ERREURS.append('grille')
# pluie.json : pluie prévue sur 3 h (heure d'avant, l'heure, heure d'après), en dixièmes de mm, aux points de la grille de pluie, aux mêmes heures
PLU = None
try:
    if KG3 and 'pluie' not in ERREURS:
        P3 = [[None if not np.isfinite(PG[i, max(0, k - 1):k + 2, 0]).any() else int(round(10 * float(np.nansum(PG[i, max(0, k - 1):k + 2, 0])))) for k in KG3] for i in range(len(PGR))]
        ecrit_json(os.path.join(SORTIE, 'pluie.json'), {'t0': iso(H[KG3[0]]), 'pas_h': 3, 'pas': PLUIE_PAS, 'points': [[a, b] for a, b in PGR], 'r': P3, 'unite': 'dixièmes de mm sur 3 h'})
        PLU = {'fichier': 'pluie.json', 'zones': PLUIE_ZONES, 'pas': PLUIE_PAS}
except Exception as e: log('pluie.json :', e); ERREURS.append('pluie')

# ====================================================================== 6. textes du jour
def liste(noms):
    noms = list(noms)
    return noms[0] if len(noms) == 1 else ', '.join(noms[:-1]) + ' et ' + noms[-1] if noms else ''
AIL_CITE = None; RR = None; RR_V = None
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
             f'{"Ça dure jusqu’à " + e["fin_txt"] if e["fin_txt"] != "au-delà de la prévision" else "Pas de fin en vue d’ici la fin de la prévision"}.')
elif a_venir:
    e = a_venir[0]; etat = 'arrive'
    titre = f'Le sable du Sahara arrive {e["debut_txt"]} {e["zone"] or "sur la France"}'
    texte = f'Le pic est attendu {e["pic_txt"]}, jusqu’à {fr(e["pic"])}{NB}µg/m³ de poussières dans l’air{(" vers " + e["villes"][0]) if e["villes"] else ""}.'
    if e['n_villes'] >= 35: texte += ' Presque toute la France sera concernée.'
    elif e['n_villes'] > 1: texte += f' {e["n_villes"]} villes concernées, dont {liste(e["villes"][1:4])}.'
elif veille and veille.get('etat') == 'episode':
    etat = 'reparti'; titre = 'Le ciel se dégage : le sable du Sahara est reparti'; texte = 'Les poussières ont quitté la France. Rien de notable ces prochains jours.'
else:
    etat = 'calme'
    if picF['v'] is not None and picF['v'] >= SEUIL_PEU:
        titre = f'Un peu de sable du Sahara {picF["txt"]}'; texte = f'Rien de marqué : au plus {fr(picF["v"])}{NB}µg/m³ vers {picF["ville"]}.'
    else:
        titre = 'Pas de sable du Sahara en vue sur la France'; texte = 'L’air reste propre de poussières désertiques ces prochains jours.'
    # rien en France : la une parle du reste de la francophonie quand une région a un épisode en cours ou à venir (les régions où c'est plus rare d'abord)
    # la région la plus marquante : un épisode en cours avant un épisode à venir, puis le pic le plus fort par rapport au seuil de la région
    def poids_r(r):
        e = next(e for e in r['episodes'] if e['etat'] in ('en cours', 'à venir'))
        return (e['etat'] == 'en cours', (e['pic'] or 0) / r['seuil'])
    RR = max((r for r in regions if r['id'] != 'france' and r['etat'] != 'calme'), key=poids_r, default=None)
    if RR:
        e = next(e for e in RR['episodes'] if e['etat'] in ('en cours', 'à venir'))
        if e['etat'] == 'en cours':
            titre = f'Épisode de poussières {RR["ou"]}' + (f' jusqu’à {e["fin_txt"]}' if e['fin_txt'] != 'au-delà de la prévision' else f', jusqu’à {fr(e["pic"])}{NB}µg/m³ {e["pic_txt"]}')
        else: titre = f'Poussières du Sahara attendues {RR["ou"]} {e["debut_txt"]}'
        texte = f'Jusqu’à {fr(e["pic"])}{NB}µg/m³ {e["pic_txt"]} à {e["pic_ville"]}. ' + ('En France, un peu de sable seulement.' if picF['v'] is not None and picF['v'] >= SEUIL_PEU else 'Rien en vue en France ces prochains jours.')
        RR_V = next((v for v in reperes if v['nom'] == e['pic_ville']), None)
    else:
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
elif RR_V:
    nx, ny = RR_V['x'], RR_V['y']; note = f'Poussières {RR["ou"]}'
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
    'villes': [{**{k: v[k] for k in ('id', 'nom', 'la', 'lo', 'maintenant', 'aod', 'niveau', 'ciel', 'pic', 'ciel_jaune', 'boue', 'quart', 's3h')},
                'x': xy(v['la'], v['lo'])[0], 'y': xy(v['la'], v['lo'])[1]} for v in villes],
    'classement': [{'id': v['id'], 'nom': v['nom'], 'pic': v['pic']['v'], 'quand': v['pic']['txt'], 'niveau': v['pic']['niveau']} for v in classement],
    'episodes': episodes,
    'ailleurs': ailleurs,
    # page refondue (14/12/2026) : toute la francophonie
    'zone': {'bbox': [LON0, LAT0, LON1, LAT1], 'fond': 'fond.webp' if FOND else None, 'taille_fond': FOND, 'calques': calques,
             'k_maintenant': next((k for k, c in enumerate(calques) if c['t'] == iso(H[KA0 + 3 * round((K0 - KA0) / 3)])), 0) if calques else None,
             'legende': [{'v': p[0], 'c': p[1]} for p in SABLE_S[1:]], 'grille': GRI, 'pluie': PLU, 'pas3': {'t0': iso(H[KA0]), 'pas_h': 3, 'n': len(K3)}},
    'regions': regions,
    'reperes': reperes,
    'erreurs': ERREURS,
    'historique': {'jours': [k for k, v in hj], 'moy': [v['moy'] for k, v in hj], 'max': [v['max'] for k, v in hj], 'villes_40': [v['villes_40'] for k, v in hj],
                   'sable': [v['sable'] for k, v in hj]},
    'seuils': {'peu': SEUIL_PEU, 'net': SEUIL_NET, 'fort': SEUIL_FORT, 'tres_fort': SEUIL_TRES, 'jour_de_sable': f'au moins 5 des {len(VILLES)} villes au-dessus de {SEUIL_JOUR} µg/m³ sur une heure'},
    'sources': (f'Poussières désertiques et épaisseur optique des aérosols : prévisions CAMS (Copernicus Atmosphere Monitoring Service, ECMWF), '
                f'servies par Open-Meteo (open-meteo.com, CC BY 4.0) ; contient des informations modifiées du service Copernicus de surveillance de l’atmosphère ({an}). '
                'Pluie : prévisions d’Embellie (Météo-France AROME, IFS (ECMWF)) pour les villes de France, Open-Meteo ailleurs. Frontières : Natural Earth. '
                'Les valeurs sont des prévisions de modèle, pas des mesures ; « jour de sable » : en France, au moins 5 des 49 villes au-dessus de 40 µg/m³ sur une heure ; '
                'ailleurs, au moins une ville repère au-dessus du seuil de sa région.'),
}
ecrit_json(os.path.join(SORTIE, 'jour.json'), jour)
ecrit_json(os.path.join(SORTIE, 'bilan.json'), bilan)   # 365 derniers jours par région : lu par la seule page Sable (jour.json reste léger pour l'accueil)
log(f'jour.json écrit : « {titre} » — état {etat}, {len(calques)} calques, {len(reperes)} villes repères, erreurs {ERREURS}, appels Open-Meteo ≈ {APPELS[0]:.0f}, {len(villes)} villes, {len(episodes)} épisode(s), jours de sable {an} : {len(jours_an)}')
log('fini en', round(time.time() - T0), 's')
