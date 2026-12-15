"""Cyclones tropicaux : données pour la page « Suivi des cyclones » d'Embellie.

Sources (sans clé) :
- systèmes actifs : GDACS (tous les bassins ; fichier « datareport » de chaque épisode : positions passées et prévues avec leur vent, d'après le JTWC
  ou le centre régional), NHC (CurrentStorms.json : Atlantique et Pacifique nord-est, prévision officielle et cône) et JTWC (avis « FINAL WARNING ») ;
- un système n'est plus « actif » quand la source le clôt (GDACS iscurrent=false, dernier avis JTWC, plus dans la liste du NHC, devenu post-tropical)
  ou quand son dernier avis a plus de SILENCE_H heures : il passe alors dans « récemment terminés » pendant RECENT_J jours ;
- historique et saison en cours : IBTrACS v04r01 (NOAA NCEI) : fichier « since1980 » résumé une fois par semaine (cache), « last3years » et « ACTIVE » à chaque passage ;
- énergie cumulée (ACE) : somme des carrés des vents maximaux (nœuds, 1 min) toutes les 6 h tant que le système est tropical et ≥ 35 nœuds, × 10⁻⁴.

Entrées : dossier de cache (branche « cyclones » reprise par le workflow) ; sortie : jour.json + cartes .webp + cache mis à jour.
Usage : python outils/cyclones.py [--synthetique]   (le mode synthétique fabrique de fausses données pour tester sans réseau)
Variables : CYCLONES_SORTIE (défaut sortie_cyclones), CYCLONES_CACHE (défaut <sortie>/cache), CYCLONES_MAINTENANT (ISO UTC, pour forcer l'heure).
"""
import datetime as dt, io, json, math, os, re, sys, time, traceback, zipfile
import numpy as np
from PIL import Image, ImageDraw

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('CYCLONES_SORTIE', 'sortie_cyclones')
CACHE = os.environ.get('CYCLONES_CACHE', os.path.join(SORTIE, 'cache'))
os.makedirs(SORTIE, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)
UTC = dt.timezone.utc
MAINT = dt.datetime.fromisoformat(os.environ['CYCLONES_MAINTENANT'].replace('Z', '+00:00')) if os.environ.get('CYCLONES_MAINTENANT') else \
    (dt.datetime(2026, 12, 12, 6, tzinfo=UTC) if SYNTH else dt.datetime.now(UTC))
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
NB = ' '
def fr(v, n=0): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def r2(v, n=2): return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
def jm(d): return f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'
def kmh(kt): return None if kt is None else int(round(kt * 1.852 / 5) * 5)
def lit_json(f, defaut):
    try: return json.load(open(os.path.join(CACHE, f), encoding='utf-8'))
    except Exception: return defaut
def ecrit_json(f, o): json.dump(o, open(os.path.join(CACHE, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-cyclones (github.com/raphaelrezvanpour/meteo)'
def _get(url, timeout=120, essais=3, stream=False):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout, stream=stream)
            if r.status_code == 200: return r
            err = f'HTTP {r.status_code} {r.text[:300]!r}'
            if r.status_code in (400, 403, 404): break
        except Exception as e: err = repr(e)[:300]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url[:160]} : {err}')

# ====================================================================== bassins, saisons, catégories
# bbox = [lon_min, lat_min, lon_max, lat_max] (équirectangulaire ; lon_max > 180 pour le Pacifique sud)
BASSINS = {
    'atl_nord': dict(nom='Atlantique Nord', sous='Caraïbes, golfe du Mexique, États-Unis', centre='NHC (Miami)', sud=False, type='ouragan', types='ouragans', periode='du 1er juin au 30 novembre', mois=range(6, 12), bbox=[-100, 5, -10, 50]),
    'pac_ne': dict(nom='Pacifique Nord-Est', sous='Mexique, Amérique centrale, Hawaï', centre='NHC (Miami) et CPHC (Honolulu)', sud=False, type='ouragan', types='ouragans', periode='du 15 mai au 30 novembre', mois=range(5, 12), bbox=[-165, 0, -80, 35]),
    'pac_no': dict(nom='Pacifique Nord-Ouest', sous='Philippines, Chine, Japon, Viêt Nam', centre='JMA (Tokyo)', sud=False, type='typhon', types='typhons', periode='toute l’année, surtout de juillet à octobre', mois=range(1, 13), bbox=[100, 0, 180, 45]),
    'indien_nord': dict(nom='Océan Indien Nord', sous='Inde, Bangladesh, Birmanie, Oman', centre='IMD (New Delhi)', sud=False, type='cyclone', types='cyclones', periode='d’avril à juin et d’octobre à décembre', mois=[4, 5, 6, 10, 11, 12], bbox=[40, 0, 100, 30]),
    'indien_so': dict(nom='Sud-Ouest de l’océan Indien', sous='Madagascar, Mozambique, Mascareignes', centre='Météo-France La Réunion', sud=True, type='cyclone', types='cyclones', periode='du 15 novembre au 30 avril', mois=[11, 12, 1, 2, 3, 4], bbox=[25, -40, 95, 0]),
    'australie': dict(nom='Région australienne', sous='Australie, Indonésie, Timor', centre='Bureau of Meteorology (Australie)', sud=True, type='cyclone', types='cyclones', periode='de novembre à avril', mois=[11, 12, 1, 2, 3, 4], bbox=[90, -40, 165, 0]),
    'pac_sud': dict(nom='Pacifique Sud', sous='Fidji, Vanuatu, Tonga, Nouvelle-Calédonie, Polynésie', centre='FMS (Nadi, Fidji)', sud=True, type='cyclone', types='cyclones', periode='de novembre à avril', mois=[11, 12, 1, 2, 3, 4], bbox=[150, -40, 235, 0]),
}
BBOX_MONDE = [-180, -50, 180, 55]
# règle « sans nouvelles » : les centres publient un avis toutes les 6 h (toutes les 12 h pour le JTWC dans l'hémisphère sud), GDACS le reprend
# 1 à 3 h plus tard. Au-delà de 24 h sans nouvel avis (au moins un avis de 12 h manqué), le système n'est plus présenté comme actif.
SILENCE_H = 24
RECENT_J = 4   # « récemment terminés » : gardés 4 jours après leur dernier avis

def bassin_de(la, lo, ib=None):
    """bassin d'un point (ib = code bassin IBTrACS quand on l'a : sépare bien Atlantique et Pacifique de part et d'autre de l'Amérique centrale)"""
    lo = (lo + 180) % 360 - 180
    if la >= 0:
        if ib == 'NA': return 'atl_nord'
        if ib == 'EP': return 'pac_ne'
        if -100 <= lo <= -10 and (lo > -80 or (lo > -98 and la > 17) or (lo > -84 and la > 9) or (lo > -88 and la > 14)): return 'atl_nord'
        if lo < -10 and (lo >= -180 and lo < -75): return 'pac_ne'
        if 100 <= lo <= 180: return 'pac_no'
        if 30 <= lo < 100: return 'indien_nord'
        return 'atl_nord' if -10 <= lo < 30 else 'pac_ne'
    if 15 <= lo < 90: return 'indien_so'
    if 90 <= lo < 160: return 'australie'
    if lo >= 160 or lo <= -110: return 'pac_sud'
    return None   # Atlantique Sud (très rare) : pas suivi

def saison_de(t, sud):
    """année de début de saison et indice du jour dans la saison (0-364)"""
    if sud:
        y = t.year if t.month >= 7 else t.year - 1; d0 = dt.date(y, 7, 1)
    else:
        y = t.year; d0 = dt.date(y, 1, 1)
    return y, min(364, (t.date() if isinstance(t, dt.datetime) else t) .toordinal() - d0.toordinal())
def nom_saison(y, sud): return f'{y}-{y + 1}' if sud else str(y)
def debut_saison(y, sud): return dt.date(y, 7, 1) if sud else dt.date(y, 1, 1)

def categorie(kt):
    """-1 dépression, 0 tempête tropicale, 1 à 5 : échelle de Saffir-Simpson (vent soutenu sur 1 min, en nœuds)"""
    if kt is None: return None
    return -1 if kt < 34 else 0 if kt < 64 else 1 if kt < 83 else 2 if kt < 96 else 3 if kt < 113 else 4 if kt < 137 else 5
CAT_COUL = {-1: '#8FB8E8', 0: '#58C4A4', 1: '#F6D06A', 2: '#F6A54C', 3: '#E5612A', 4: '#C3262F', 5: '#8E1B6E'}
CAT_FORCE = {-1: 'faible', 0: 'modérée', 1: 'forte', 2: 'forte', 3: 'très forte', 4: 'très forte', 5: 'extrême'}
def nom_complet(nom, kt, b):
    c = categorie(kt); ty = BASSINS.get(b, {}).get('type', 'cyclone')
    if c is None or c == -1: base = 'Dépression tropicale'
    elif c == 0: base = 'Tempête tropicale'
    else: base = ty.capitalize()
    return f'{base} {nom}' if nom else base
def cat_txt(kt, b):
    c = categorie(kt); ty = BASSINS.get(b, {}).get('type', 'cyclone')
    if c is None: return None
    if c == -1: return 'dépression tropicale'
    if c == 0: return 'tempête tropicale'
    return f'{ty} de catégorie {c} sur 5' + (' (majeur)' if c >= 3 and ty == 'ouragan' else ' (intense)' if c >= 3 and ty == 'cyclone' else ' (super-typhon)' if c >= 4 and ty == 'typhon' else '')
def le_type(kt, b, article=True):
    """« le cyclone », « la tempête tropicale », « l’ouragan »…"""
    c = categorie(kt); ty = BASSINS.get(b, {}).get('type', 'cyclone')
    m = 'dépression tropicale' if c is None or c < 0 else 'tempête tropicale' if c == 0 else ty
    if not article: return m
    return ('l’' if m[0] in 'oaeiu' else 'la ' if m in ('dépression tropicale', 'tempête tropicale') else 'le ') + m

PAYS = {'Mauritius': 'Maurice', 'Reunion': 'La Réunion', 'Réunion': 'La Réunion', 'Australia': 'Australie', 'Japan': 'Japon', 'China': 'Chine', 'Viet Nam': 'Viêt Nam', 'Vietnam': 'Viêt Nam',
        'India': 'Inde', 'Mexico': 'Mexique', 'United States': 'États-Unis', 'Fiji': 'Fidji', 'New Caledonia': 'Nouvelle-Calédonie', 'French Polynesia': 'Polynésie française',
        'Comoros': 'Comores', 'Haiti': 'Haïti', 'Dominican Republic': 'République dominicaine', 'Jamaica': 'Jamaïque', 'Puerto Rico': 'Porto Rico', 'Korea, Republic of': 'Corée du Sud',
        'South Korea': 'Corée du Sud', 'Taiwan, Province of China': 'Taïwan', 'Taiwan': 'Taïwan', 'Mozambique': 'Mozambique', 'Indonesia': 'Indonésie', 'Malaysia': 'Malaisie',
        'Thailand': 'Thaïlande', 'Cambodia': 'Cambodge', 'Bahamas': 'Bahamas', 'Cuba': 'Cuba', 'Northern Mariana Islands': 'Mariannes du Nord', 'Guam': 'Guam',
        'Solomon Islands': 'Îles Salomon', 'Papua New Guinea': 'Papouasie-Nouvelle-Guinée', 'Wallis and Futuna': 'Wallis-et-Futuna', 'Seychelles': 'Seychelles',
        'Somalia': 'Somalie', 'Yemen': 'Yémen', 'Pakistan': 'Pakistan', 'Sri Lanka': 'Sri Lanka', 'Myanmar': 'Birmanie', 'Bangladesh': 'Bangladesh', 'Oman': 'Oman',
        'Saint Martin': 'Saint-Martin', 'Saint Barthelemy': 'Saint-Barthélemy', 'Saint Pierre and Miquelon': 'Saint-Pierre-et-Miquelon', 'Canada': 'Canada', 'Bermuda': 'Bermudes',
        'Honduras': 'Honduras', 'Nicaragua': 'Nicaragua', 'Guatemala': 'Guatemala', 'Belize': 'Belize', 'Philippines': 'Philippines', 'Madagascar': 'Madagascar', 'Vanuatu': 'Vanuatu',
        'Tonga': 'Tonga', 'Samoa': 'Samoa', 'Cook Islands': 'Îles Cook', 'Niue': 'Niue', 'Hong Kong': 'Hong Kong', 'Macao': 'Macao', 'Lao People\'s Democratic Republic': 'Laos'}
def pays_fr(s):
    if not s: return None
    return ', '.join(PAYS.get(x.strip(), x.strip()) for x in re.split(r'[,;]', str(s)) if x.strip())
def vers(d): return ('l’' if d[0] in 'eo' else 'le ') + d
def loin(d, de=None): return ('tout près' + (f' de {de}' if de else '')) if d < 50 else (f'à environ {fr(d)}{NB}km' + (f' de {de}' if de else ''))
DIRS = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest', 'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest']
DIRS8 = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest']
def cap(la1, lo1, la2, lo2):
    p1, p2 = math.radians(la1), math.radians(la2); dl = math.radians(lo2 - lo1)
    return (math.degrees(math.atan2(math.sin(dl) * math.cos(p2), math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl))) + 360) % 360
def dist_km(la1, lo1, la2, lo2):
    p1, p2 = math.radians(la1), math.radians(la2); dp = p2 - p1; dl = math.radians(lo2 - lo1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371 * 2 * math.asin(min(1, math.sqrt(a)))

# ====================================================================== 1. historique IBTrACS
IB = 'https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/'
COLS = ['SID', 'SEASON', 'BASIN', 'NAME', 'ISO_TIME', 'NATURE', 'LAT', 'LON', 'WMO_WIND', 'WMO_PRES', 'TRACK_TYPE', 'USA_WIND', 'USA_PRES']

def lit_ibtracs(fichier):
    """télécharge un fichier IBTrACS (CSV) et renvoie un DataFrame réduit"""
    import pandas as pd
    if SYNTH: return synth_ibtracs(fichier)
    t = time.time(); r = _get(IB + fichier, 600, stream=True)
    tmp = os.path.join(CACHE, '_ib.csv')
    with open(tmp, 'wb') as f:
        for ch in r.iter_content(1 << 20): f.write(ch)
    df = pd.read_csv(tmp, usecols=COLS, skiprows=[1], keep_default_na=False, na_values=[' ', ''], low_memory=False)
    os.remove(tmp)
    log(f'IBTrACS {fichier} : {len(df)} lignes en {time.time() - t:.0f} s, dernière date {df["ISO_TIME"].max()}')
    return df

def tempetes_de(df):
    """une entrée par tempête : points toutes les 6 h (vent en nœuds, 1 min), bassin et saison du premier passage à 34 nœuds"""
    import pandas as pd
    df = df[(df['TRACK_TYPE'].astype(str).str.startswith('main')) | (df['TRACK_TYPE'].astype(str).str.upper() == 'PROVISIONAL')].copy()
    df['t'] = pd.to_datetime(df['ISO_TIME'], utc=True, errors='coerce')
    df = df[df['t'].notna()]
    usa = pd.to_numeric(df['USA_WIND'], errors='coerce'); wmo = pd.to_numeric(df['WMO_WIND'], errors='coerce')
    df['v'] = usa.fillna(wmo * 1.12)   # vent sur 10 min (agences hors États-Unis) → 1 min, approximatif
    df['p'] = pd.to_numeric(df['USA_PRES'], errors='coerce').fillna(pd.to_numeric(df['WMO_PRES'], errors='coerce'))
    df['la'] = pd.to_numeric(df['LAT'], errors='coerce'); df['lo'] = pd.to_numeric(df['LON'], errors='coerce')
    df['trop'] = df['NATURE'].astype(str).isin(['TS', 'SS', 'MX', 'NR'])
    out = {}
    for sid, g in df.groupby('SID', sort=False):
        g = g.sort_values('t')
        pts = []
        for t, v, p, la, lo, trop, b in zip(g['t'], g['v'], g['p'], g['la'], g['lo'], g['trop'], g['BASIN']):
            if not np.isfinite(la) or not np.isfinite(lo): continue
            pts.append((t.to_pydatetime(), None if not np.isfinite(v) else float(v), None if not np.isfinite(p) else float(p), float(la), float(lo), bool(trop), str(b)))
        if not pts: continue
        nom = str(g['NAME'].iloc[0]).strip().upper()
        out[sid] = dict(nom=None if nom in ('NOT_NAMED', 'UNNAMED', 'NAN', '') else nom, pts=pts)
    return out

def resume(T):
    """pour chaque tempête : bassin, saison, jour du premier passage à 34 nœuds, vent max ; et l'ACE de chaque point synoptique par bassin/saison/jour"""
    tempetes, ace = [], []
    for sid, s in T.items():
        nomme = None; vmax = 0; b0 = None
        for t, v, p, la, lo, trop, ib in s['pts']:
            if v is None or not trop: continue
            if v >= 34 and nomme is None:
                b0 = bassin_de(la, lo, ib); nomme = t
            if v > vmax: vmax = v
            if v >= 35 and t.minute == 0 and t.hour % 6 == 0:
                b = bassin_de(la, lo, ib)
                if b: ace.append((b, t, v * v * 1e-4))
        if nomme is not None and b0:
            y, j = saison_de(nomme, BASSINS[b0]['sud'])
            tempetes.append(dict(sid=sid, nom=s['nom'], b=b0, y=y, j=j, an=nomme.year, ja=nomme.timetuple().tm_yday - 1, v=vmax))
    return tempetes, ace

def cumuls(ace, ans_par_bassin):
    """ACE cumulée jour par jour (365 valeurs) pour chaque bassin et saison, et pour le monde par année civile"""
    C = {}
    for b, t, a in ace:
        y, j = saison_de(t, BASSINS[b]['sud'])
        C.setdefault((b, y), np.zeros(365))[j] += a
        ym = t.year; jm_ = min(364, t.timetuple().tm_yday - 1)
        C.setdefault(('monde', ym), np.zeros(365))[jm_] += a
    return {k: np.cumsum(v) for k, v in C.items()}

def historique():
    """résumé des saisons passées (fichier since1980, gardé en cache une semaine)"""
    h = lit_json('hist.json', None)
    if h and h.get('v') == 2 and (MAINT - dt.datetime.fromisoformat(h['fait'])).days < 7:
        log(f'historique IBTrACS : cache du {h["fait"][:10]} ({len(h["tempetes"])} tempêtes)'); return h
    df = lit_ibtracs('ibtracs.since1980.list.v04r01.csv')
    T = tempetes_de(df); tp, ace = resume(T)
    C = cumuls(ace, None)
    fin = str(df['ISO_TIME'].max())[:10]
    h = dict(v=2, fait=MAINT.isoformat(), fin=fin, tempetes=tp, ace={f'{b}|{y}': [round(float(x), 1) for x in v] for (b, y), v in C.items()})
    ecrit_json('hist.json', h); log(f'historique IBTrACS recalculé : {len(tp)} tempêtes, données jusqu’au {fin}')
    return h

# ====================================================================== 2. systèmes actifs
GDACS = 'https://www.gdacs.org/gdacsapi/api/'
NOMBRES = {w: i + 1 for i, w in enumerate('ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE THIRTEEN FOURTEEN FIFTEEN SIXTEEN SEVENTEEN EIGHTEEN NINETEEN TWENTY'.split())}
NOMBRES.update({f'TWENTY-{w}': 21 + i for i, w in enumerate('ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE'.split())})
def parse_t(s):
    if s is None: return None
    s = str(s).strip().replace('Z', '+00:00')
    for f in (None, '%d/%m/%Y %H:%M:%S', '%d/%b/%Y %H:%M:%S', '%Y-%m-%dT%H:%M:%S', '%d %b %Y %H:%M:%S'):
        try:
            t = dt.datetime.fromisoformat(s) if f is None else dt.datetime.strptime(s[:20], f)
            return t if t.tzinfo else t.replace(tzinfo=UTC)
        except Exception: pass
    return None

def _num(x):
    try:
        v = float(str(x).replace(',', '.').split()[0]); return v if np.isfinite(v) else None
    except Exception: return None

def nom_gdacs(p):
    """« BERTRAND-27 » → « Bertrand » ; « SEVEN-26 » → « n° 7 »"""
    nom = str(p.get('eventname') or p.get('name') or '').strip()
    nom = re.sub(r'-\d{2}$', '', nom).strip().title() or None
    if nom and nom.upper() in NOMBRES: nom = f'n° {NOMBRES[nom.upper()]}'
    return nom

def gdacs_actifs():
    """cyclones vus par GDACS sur 12 jours : ceux en cours et ceux terminés depuis moins de RECENT_J jours (avec leur raison),
    trajectoire passée et prévue avec le vent de chaque point (fichier « datareport » de l'épisode ; à défaut, géométrie sans vents)"""
    if os.environ.get('CYCLONES_PANNE_GDACS'): raise RuntimeError('panne simulée (CYCLONES_PANNE_GDACS)')   # essai du repli
    if SYNTH: return synth_actifs()
    d1 =MAINT.date() + dt.timedelta(days=1); d0 = d1 - dt.timedelta(days=12)
    url = f'{GDACS}events/geteventlist/SEARCH?eventlist=TC&fromDate={d0}&toDate={d1}&alertlevel=Green;Orange;Red'
    J = _get(url, 90).json(); feats = J.get('features', [])
    log(f'GDACS : {len(feats)} événements cyclones sur 12 jours')
    out = []
    for f in feats:
        p = f.get('properties', {})
        try:
            cur = str(p.get('iscurrent', '')).lower() == 'true'
            fin = parse_t(p.get('todate'))
            if not fin or (MAINT - fin).total_seconds() > RECENT_J * 86400: continue
            co = (f.get('geometry') or {}).get('coordinates') or [None, None]
            nom = nom_gdacs(p)
            a = dict(src='GDACS', id=f'gdacs{p.get("eventid")}', eid=p.get('eventid'), ep=p.get('episodeid'), nom=nom, nom_src=re.sub(r'-\d{2}$', '', str(p.get('eventname') or '')).strip().upper(),
                     vkt=None, p=None, la=_num(co[1]), lo=_num(co[0]), t=fin, alerte=p.get('alertlevel'), pays=pays_fr(p.get('country')),
                     source=p.get('source'), url=(p.get('url') or {}).get('report'), passe=[], prevu=[], cone=None, statut=None, vents=False,
                     clos=not cur)
            ok_ = False
            try:   # fichier de l'épisode : vents passés, actuel et prévus
                gdacs_datareport(a, _get(f'https://www.gdacs.org/datareport/resources/TC/{a["eid"]}/geojson_{a["eid"]}_{a["ep"]}.geojson', 60, 2).json()); ok_ = True
            except Exception as e: log('  datareport GDACS', a['nom'], ':', str(e)[:200])
            geo = (p.get('url') or {}).get('geometry')
            if not ok_ and geo:
                try: gdacs_geometrie(a, _get(geo, 60, 2).json())
                except Exception as e: log('  géométrie GDACS', a['nom'], ':', str(e)[:200])
            out.append(a)
        except Exception as e: log('GDACS événement ignoré :', str(e)[:200])
    return out

STATUTS = [(r'post-?tropical|extra-?tropical', 'post-tropical'), (r'subtropical', 'subtropical'), (r'remnant|dissipat', 'dissipé')]
def nature(st):
    st = str(st or '').lower()
    return next((v for k, v in STATUTS if re.search(k, st)), None)

def gdacs_datareport(a, G):
    """fichier datareport d'un épisode GDACS : points « Point_n » (trackdate, windspeed km/h, pressure, stormstatus) et centroïde (vent actuel)"""
    pts, cones, cen = [], [], {}
    for f in G.get('features', []):
        g = f.get('geometry') or {}; pr = f.get('properties') or {}; cls = str(pr.get('Class', ''))
        if cls == 'Point_Centroid': cen = pr
        elif g.get('type') == 'Point' and re.fullmatch(r'Point_\d+', cls):
            t = parse_t(pr.get('trackdate')); v = _num(pr.get('windspeed')); pz = _num(pr.get('pressure'))
            la, lo = _num(pr.get('latitude')), _num(pr.get('longitude'))
            if la is None or lo is None: lo, la = g['coordinates'][:2]
            if t is not None: pts.append(dict(t=t, la=float(la), lo=float(lo), v=None if not v else v / 1.852, p=pz if pz and pz > 800 else None, statut=pr.get('stormstatus'), prevu=None))
        elif g.get('type') in ('Polygon', 'MultiPolygon') and 'cone' in cls.lower(): cones.append(g)
    if not pts: raise RuntimeError('aucun point daté')
    tcur = parse_t(cen.get('todate')) or a['t']
    pts.sort(key=lambda x: x['t'])
    for x in pts: x['prevu'] = x['t'] > tcur + dt.timedelta(minutes=30)
    a['t'] = tcur
    a['passe'] = [x for x in pts if not x['prevu']]; a['prevu'] = [x for x in pts if x['prevu']]
    if a['passe']:
        c = a['passe'][-1]; a['la'], a['lo'] = c['la'], c['lo']; a['p'] = c.get('p'); a['statut'] = c.get('statut')
    vc = _num(cen.get('current_windspeed'))
    a['vkt'] = vc / 1.852 if vc else (a['passe'][-1]['v'] if a['passe'] else None)
    if a['passe'] and a['vkt'] is not None: a['passe'][-1]['v'] = a['vkt']
    a['statut'] = cen.get('current_stormstatus') or a['statut']
    a['vents'] = any(x.get('v') for x in a['prevu'])
    if cones: a['cone'] = cones[0]
    log(f'  {a["nom"]} : {len(a["passe"])} points passés, {len(a["prevu"])} prévus ({sum(1 for x in a["prevu"] if x.get("v"))} avec vent), cône {"oui" if cones else "non"}, '
        f'vent actuel {kmh(a["vkt"])} km/h ({a["statut"]}), à jour du {tcur}{" — clos par GDACS" if a.get("clos") else ""}')

def jtwc_finals():
    """noms des systèmes dont le JTWC vient de publier le dernier avis (« FINAL WARNING ») ; None si le JTWC ne répond pas"""
    if SYNTH: return set()
    r = _get('https://www.metoc.navy.mil/jtwc/rss/jtwc.rss', 40, 2); out = set(); n = 0
    for u in sorted(set(re.findall(r'https?://[^"<>\s\']+?web\.txt', r.text))):
        if re.search(r'/ab\w+web\.txt$', u): continue   # bulletins généraux (pas un système)
        try:
            tx = _get(u, 30, 2).text; n += 1
            m = re.search(r'TROPICAL (?:CYCLONE|STORM|DEPRESSION)\s+\w+\s+\(([\w-]+)\)', tx)
            if m and re.search(r'FINAL WARNING', tx): out.add(m.group(1).upper())
        except Exception as e: log('  JTWC', u[-16:], ':', str(e)[:120])
    log(f'JTWC : {n} avis lus, dernier avis pour : {", ".join(sorted(out)) or "aucun"}')
    return out

_GDACS_LOG = [0]
def gdacs_geometrie(a, G):
    """trajectoire : points datés (passés) et prévus ; cône éventuel (polygone d'incertitude)"""
    pts, cones = [], []
    feats = G.get('features', [])
    if _GDACS_LOG[0] < 1:   # diagnostic : à quoi ressemblent les objets de la géométrie
        _GDACS_LOG[0] += 1
        commun = {'eventtype', 'eventid', 'episodeid', 'eventname', 'glide', 'name', 'description', 'htmldescription', 'icon', 'iconoverall', 'url', 'alertlevel', 'alertscore',
                  'episodealertlevel', 'episodealertscore', 'istemporary', 'iscurrent', 'country', 'fromdate', 'todate', 'datemodified', 'iso3', 'source', 'sourceid', 'polygonlabel',
                  'affectedcountries', 'severitydata'}
        classes = {}
        for f in feats: classes.setdefault(((f.get('geometry') or {}).get('type'), (f.get('properties') or {}).get('Class')), []).append(f)
        cl2 = {}
        for (ty, c), v in classes.items(): cl2[(ty, re.sub(r'_\d+$', '_n', str(c)))] = cl2.get((ty, re.sub(r'_\d+$', '_n', str(c))), 0) + len(v)
        log('  GDACS géométrie : ' + ', '.join(f'{k[0]}/{k[1]}×{n}' for k, n in cl2.items()))
    tcur = None
    for f in feats:
        g = f.get('geometry') or {}; pr = f.get('properties') or {}
        cls = str(pr.get('Class', ''))
        if pr.get('polygondate') and tcur is None: tcur = parse_t(pr.get('polygondate'))
        if cls.startswith('Point_Polygon_Point') and g.get('type') == 'Polygon':
            # petit cercle autour d'un point de la trajectoire ; « key » = MMJJHHMM
            ring = g['coordinates'][0][:-1] or g['coordinates'][0]
            lo = float(np.mean([c[0] for c in ring])); la = float(np.mean([c[1] for c in ring]))
            if max(c[0] for c in ring) - min(c[0] for c in ring) > 180: lo = float(np.mean([c[0] % 360 for c in ring])); lo = lo - 360 if lo > 180 else lo
            k = str(pr.get('key', ''))
            t = None
            if re.fullmatch(r'\d{8}', k):
                mo, jo, hh, mi = int(k[:2]), int(k[2:4]), int(k[4:6]), int(k[6:8]); y = MAINT.year
                if mo > MAINT.month + 1: y -= 1
                if mo < MAINT.month - 10: y += 1
                try: t = dt.datetime(y, mo, jo, hh, mi, tzinfo=UTC)
                except ValueError: t = None
            if t is not None: pts.append(dict(t=t, la=la, lo=lo, v=None, prevu=None))
        elif g.get('type') == 'Point' and cls != 'Point_Centroid':
            lo, la = g['coordinates'][:2]; t = parse_t(pr.get('trackdate') or pr.get('polygondate'))
            v = _num(pr.get('windspeed'))
            if t is not None: pts.append(dict(t=t, la=float(la), lo=float(lo), v=None if v is None else v / 1.852, prevu=None))
        elif g.get('type') in ('Polygon', 'MultiPolygon') and 'cone' in cls.lower():
            cones.append(g)
    tcur = tcur or a['t']
    for x in pts: x['prevu'] = x['t'] > tcur + dt.timedelta(minutes=30)
    pts.sort(key=lambda x: x['t'])
    a['t'] = tcur
    a['passe'] = [x for x in pts if not x['prevu']]; a['prevu'] = [x for x in pts if x['prevu']]
    if a['passe']: a['la'], a['lo'] = a['passe'][-1]['la'], a['passe'][-1]['lo']
    if cones: a['cone'] = cones[0]
    log(f'  {a["nom"]} : {len(a["passe"])} points passés, {len(a["prevu"])} prévus, cône {"oui" if cones else "non"}, à jour du {tcur}')

def vents_ibtracs(a):
    """vents de la trajectoire passée (GDACS ne les donne pas dans sa géométrie) : IBTrACS ACTIVE/last3years, puis nos propres relevés"""
    if not a.get('nom'): return
    nomu = a['nom'].upper(); cand = []
    for sid, s in T3.items():
        if s['nom'] == nomu and (MAINT - s['pts'][-1][0]).days < 10: cand.append(s)
    vt = {}
    for s in cand:
        for t, v, p, la, lo, trop, ib in s['pts']:
            if v is not None and (dist_km(la, lo, a['la'], a['lo']) < 3000): vt[t] = v
    pi = PISTES.get(a['id'], {}).get('pts', {})
    for k, (la, lo, v) in pi.items(): vt.setdefault(dt.datetime.strptime(k, '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC), v)
    if not vt: return
    ts = sorted(vt)
    for x in a['passe']:
        if x.get('v') is None:
            t = min(ts, key=lambda u: abs((u - x['t']).total_seconds()))
            if abs((t - x['t']).total_seconds()) <= 4 * 3600: x['v'] = vt[t]
    if a['passe'] and a['passe'][-1].get('v') is None and a.get('vkt'): a['passe'][-1]['v'] = a['vkt']

def nhc_actifs():
    """NHC (Atlantique et Pacifique nord-est) : valeurs officielles, prévision et cône"""
    if SYNTH: return []
    J = _get('https://www.nhc.noaa.gov/CurrentStorms.json', 60).json(); out = []
    for s in J.get('activeStorms', []):
        try:
            a = dict(src='NHC', id=s.get('id'), nom=(s.get('name') or '').title() or None, vkt=_num(s.get('intensity')), p=_num(s.get('pressure')),
                     la=_num(s.get('latitudeNumeric')), lo=_num(s.get('longitudeNumeric')), t=parse_t(s.get('lastUpdate')) or MAINT,
                     classe=s.get('classification'), statut=s.get('classification'), clos=False, source='NHC', dep=(s.get('movementDir'), s.get('movementSpeed')), passe=[], prevu=[], cone=None, alerte=None, pays=None,
                     url=(s.get('publicAdvisory') or {}).get('url'))
            ft = (s.get('forecastTrack') or {}).get('zipFile'); tc = (s.get('trackCone') or {}).get('zipFile')
            bt = (s.get('bestTrack') or {}).get('zipFile') if isinstance(s.get('bestTrack'), dict) else None
            if ft:
                try: a['prevu'] = [x for x in shp_points(_get(ft, 60, 2).content) if x['t'] is not None and x['t'] > a['t'] + dt.timedelta(hours=1)]
                except Exception as e: log('  prévision NHC', a['nom'], ':', str(e)[:200])
            if tc:
                try: a['cone'] = shp_polygone(_get(tc, 60, 2).content)
                except Exception as e: log('  cône NHC', a['nom'], ':', str(e)[:200])
            if bt:
                try: a['passe'] = shp_points(_get(bt, 60, 2).content)
                except Exception as e: log('  trajectoire NHC', a['nom'], ':', str(e)[:200])
            out.append(a)
        except Exception as e: log('NHC système ignoré :', str(e)[:200])
    log(f'NHC : {len(out)} systèmes actifs')
    return out

def _shp(b):
    import shapefile
    z = zipfile.ZipFile(io.BytesIO(b)); n = z.namelist()
    def un(ext, motif=''):
        c = [x for x in n if x.lower().endswith(ext) and motif in x.lower()]
        return io.BytesIO(z.read(c[0])) if c else None
    return shapefile, un
def shp_points(b):
    shapefile, un = _shp(b)
    pts = []
    for motif in ('_pts', 'pts', ''):
        shp, dbf = un('.shp', motif), un('.dbf', motif)
        if shp is None: continue
        r = shapefile.Reader(shp=shp, dbf=dbf); champs = [f[0].upper() for f in r.fields[1:]]
        for sr in r.iterShapeRecords():
            if sr.shape.shapeType not in (1, 11, 21): continue
            d = dict(zip(champs, sr.record)); lo, la = sr.shape.points[0][:2]
            v = _num(d.get('MAXWIND') or d.get('INTENSITY') or d.get('WIND'))
            t = None
            if d.get('VALIDTIME'):   # « 19/1500 » = jour/heure du mois de l'avis
                m = re.match(r'(\d{2})/(\d{2})(\d{2})', str(d['VALIDTIME']))
                if m:
                    jd, hh = int(m.group(1)), int(m.group(2)); t = MAINT.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
                    mo = MAINT.month + (1 if jd < MAINT.day - 20 else 0)
                    t = dt.datetime(MAINT.year + (mo > 12), (mo - 1) % 12 + 1, jd, hh, tzinfo=UTC)
            if t is None and d.get('DTG'): t = parse_t(str(d['DTG']))
            if t is None and d.get('YEAR') and d.get('MONTH') and d.get('DAY'):
                try: t = dt.datetime(int(d['YEAR']), int(d['MONTH']), int(d['DAY']), int(str(d.get('HHMM', '0000'))[:2] or 0), tzinfo=UTC)
                except Exception: t = None
            pts.append(dict(t=t, la=float(la), lo=float(lo), v=v, prevu=True))
        if pts: break
    pts.sort(key=lambda x: (x['t'] is None, x['t'] or MAINT))
    return pts
def shp_polygone(b):
    shapefile, un = _shp(b)
    shp, dbf = un('.shp'), un('.dbf')
    r = shapefile.Reader(shp=shp, dbf=dbf)
    for s in r.shapes():
        if s.shapeType in (5, 15, 25): return {'type': 'Polygon', 'coordinates': [[list(p[:2]) for p in s.points]]}
    return None

def fusionne(nhc, gd):
    """NHC prioritaire pour ses bassins ; GDACS pour les autres (et pour compléter)"""
    out = list(nhc)
    for g in gd:
        dup = next((n for n in nhc if g['la'] is not None and n['la'] is not None and dist_km(g['la'], g['lo'], n['la'], n['lo']) < 300), None)
        if dup:
            if not dup['passe']: dup['passe'] = g['passe']
            if not dup['prevu']: dup['prevu'] = g['prevu']
            if not dup['cone']: dup['cone'] = g['cone']
            dup['alerte'] = g['alerte']; dup['pays'] = g['pays']; dup['eid'] = g.get('eid')
        else: out.append(g)
    for a in out:
        if a['la'] is None and a['passe']: a['la'], a['lo'] = a['passe'][-1]['la'], a['passe'][-1]['lo']
        if a['vkt'] is None and a['passe'] and a['passe'][-1]['v']: a['vkt'] = a['passe'][-1]['v']
        a['b'] = bassin_de(a['la'], a['lo'], 'NA' if str(a.get('id', '')).lower().startswith('al') else 'EP' if str(a.get('id', '')).lower()[:2] in ('ep', 'cp') else None) if a['la'] is not None else None
    return [a for a in out if a['la'] is not None]

# ---------------------------------------------------------------------- données synthétiques (tests hors ligne)
def synth_ibtracs(fichier):
    import pandas as pd
    R = np.random.default_rng(7 if 'since' in fichier else 9)
    rows = []
    ans = range(1980, 2026) if 'since' in fichier else range(2024, 2027)
    for y in ans:
        for b, (la0, lo0, n, mois) in {'NA': (15, -45, 14, (6, 11)), 'EP': (14, -105, 16, (5, 11)), 'WP': (14, 140, 25, (5, 12)), 'NI': (14, 87, 5, (4, 12)),
                                       'SI': (-14, 65, 12, (11, 16)), 'SP': (-15, 170, 8, (11, 16))}.items():
            nn = R.poisson(n * (1 + .01 * (y - 2000)))
            for k in range(nn):
                m = R.integers(*mois); yy = y + (m > 12); m = (m - 1) % 12 + 1
                t0 = dt.datetime(yy, m, int(R.integers(1, 28)), tzinfo=UTC)
                if t0 > MAINT: continue
                la, lo = la0 + R.normal(0, 4), lo0 + R.normal(0, 15); v = 25.0; dv = R.normal(4, 3)
                sid = f'{yy}{k:03d}{b}'
                for h in range(0, int(R.integers(48, 300)), 3):
                    t = t0 + dt.timedelta(hours=h)
                    if t > MAINT - dt.timedelta(days=5): break
                    v = max(15, min(165, v + dv * 3 / 6 + R.normal(0, 1))); dv -= .25
                    la += (.12 if la > 0 else -.12) + R.normal(0, .05); lo += (-.25 if abs(la) < 22 else .3)
                    rows.append(dict(SID=sid, SEASON=yy, BASIN=b, NAME=f'X{k}', ISO_TIME=t.strftime('%Y-%m-%d %H:%M:%S'), NATURE='TS', LAT=la, LON=lo,
                                     WMO_WIND='', WMO_PRES='', TRACK_TYPE='main', USA_WIND=round(v), USA_PRES=1010 - v * .9))
    return pd.DataFrame(rows)
def synth_actifs():
    t = MAINT
    def piste(la, lo, dla, dlo, v0, dv, n, prevu):
        return [dict(t=t + dt.timedelta(hours=(h if prevu else -h)), la=la + dla * h / 6, lo=lo + dlo * h / 6, v=max(20, v0 + dv * h / 6), prevu=prevu) for h in (range(6, n, 6) if prevu else range(n, -1, -6))]
    a = dict(src='GDACS', source='JTWC', clos=False, statut=None, nom_src='BELNA', id='gdacs1001', eid=1001, nom='Belna', vkt=95, p=965, la=-16.5, lo=60.0, t=t, alerte='Orange', pays='Réunion, Maurice', passe=piste(-16.5, 60.0, .35, .9, 95, -4, 96, False),
             prevu=piste(-16.5, 60.0, -.55, -.55, 95, 3, 120, True), cone=None, url=None)
    a['passe'].sort(key=lambda x: x['t'])
    b = dict(src='GDACS', source='JTWC', clos=False, statut=None, nom_src='HAGUPIT', id='gdacs1002', eid=1002, nom='Hagupit', vkt=140, p=915, la=13.0, lo=131.0, t=t, alerte='Red', pays='Philippines', passe=piste(13.0, 131.0, -.1, .8, 140, -5, 120, False),
             prevu=piste(13.0, 131.0, .15, -.8, 140, -4, 96, True), cone=None, url=None)
    b['passe'].sort(key=lambda x: x['t'])
    return [a, b]

# ---------------------------------------------------------------------- essai : réponses brutes des sources (CYCLONES_BRUT=1, jamais en production)
def garde_brut():
    """copie dans <sortie>/brut/ ce que répondent les sources (GDACS, JTWC, NHC, IBTrACS ACTIVE) : pour vérifier le calcul hors de GitHub"""
    D = os.path.join(SORTIE, 'brut'); os.makedirs(D, exist_ok=True)
    def sauve(nom, url, timeout=60):
        try:
            r = SES.get(url, timeout=timeout); open(os.path.join(D, nom), 'wb').write(r.content); log(f'  brut {nom} : HTTP {r.status_code}, {len(r.content)} o'); return r
        except Exception as e: log(f'  brut {nom} : {str(e)[:200]}'); return None
    d1 = MAINT.date() + dt.timedelta(days=1); d0 = d1 - dt.timedelta(days=12)
    r = sauve('gdacs_liste.json', f'{GDACS}events/geteventlist/SEARCH?eventlist=TC&fromDate={d0}&toDate={d1}&alertlevel=Green;Orange;Red', 90)
    try:
        for f in r.json().get('features', []):
            p = f.get('properties', {}); e, ep = p.get('eventid'), p.get('episodeid')
            geo = (p.get('url') or {}).get('geometry')
            if geo: sauve(f'gdacs_geo_{e}_{ep}.json', geo)
            sauve(f'gdacs_trk_{e}_{ep}.geojson', f'https://www.gdacs.org/datareport/resources/TC/{e}/geojson_{e}_{ep}.geojson')
    except Exception as ex: log('  brut GDACS :', str(ex)[:200])
    r = sauve('jtwc_rss.xml', 'https://www.metoc.navy.mil/jtwc/rss/jtwc.rss')
    try:
        for u in sorted(set(re.findall(r'https?://[^"<>\s]+?web\.txt', r.text if r is not None else ''))): sauve('jtwc_' + u.rsplit('/', 1)[-1], u)
    except Exception as ex: log('  brut JTWC :', str(ex)[:200])
    sauve('nhc_CurrentStorms.json', 'https://www.nhc.noaa.gov/CurrentStorms.json')
    sauve('ibtracs_ACTIVE.csv', IB + 'ibtracs.ACTIVE.list.v04r01.csv', 120)
if os.environ.get('CYCLONES_BRUT') and not SYNTH:
    try: garde_brut()
    except Exception as e: log('brut :', e)

# ====================================================================== 3. calculs
JOUR = dict(date=MAINT.date().isoformat(), maj=MAINT.strftime('%Y-%m-%dT%H:%MZ'))
H = None; ACT = []; FINIS = []; TOUS = []; FIN_JTWC = None; COUR = {}; TEMP = []; ERREURS = []
RAISONS = {'source': 'suivi clos par la source (GDACS)', 'final': 'dernier avis publié par le JTWC', 'plus_tropical': 'n’est plus un système tropical',
           'silence': f'aucun nouvel avis depuis plus de {SILENCE_H}{NB}h', 'liste': 'n’est plus dans la liste des systèmes en cours'}
def raison_fin(a):
    """pourquoi un système n'est plus actif (None s'il l'est) : clos par la source, dernier avis JTWC, devenu post-tropical, ou plus de SILENCE_H h sans avis"""
    if a.get('clos'): return 'source'
    if FIN_JTWC and a.get('nom_src') and a['nom_src'] in FIN_JTWC: return 'final'
    if nature(a.get('statut')) in ('post-tropical', 'dissipé'): return 'plus_tropical'
    if (MAINT - a['t']).total_seconds() > SILENCE_H * 3600: return 'silence'
    return None
try: H = historique()
except Exception as e: log('historique :', e); traceback.print_exc(); ERREURS.append('historique')

# saison en cours : last3years + ACTIVE (IBTrACS), puis complétée par nos propres relevés des systèmes actifs
IB_FIN = None
try:
    import pandas as pd
    frames = [lit_ibtracs('ibtracs.last3years.list.v04r01.csv')]
    try: frames.append(lit_ibtracs('ibtracs.ACTIVE.list.v04r01.csv'))
    except Exception as e: log('IBTrACS ACTIVE :', str(e)[:200])
    df3 = pd.concat(frames).drop_duplicates(['SID', 'ISO_TIME'])
    IB_FIN = pd.to_datetime(df3['ISO_TIME'], utc=True, errors='coerce').max().to_pydatetime()
    T3 = tempetes_de(df3); TEMP3, ACE3 = resume(T3); COUR = cumuls(ACE3, None)
    IB_DEB = pd.to_datetime(df3['ISO_TIME'], utc=True, errors='coerce').min().to_pydatetime()
except Exception as e:
    log('IBTrACS récent :', e); traceback.print_exc(); T3, TEMP3, ACE3, IB_DEB = {}, [], [], None; ERREURS.append('ibtracs_recent')

try:
    nhc = []
    try: nhc = nhc_actifs()
    except Exception as e: log('NHC :', str(e)[:300]); ERREURS.append('nhc')
    gd = []
    try: gd = gdacs_actifs()
    except Exception as e: log('GDACS :', str(e)[:300]); ERREURS.append('gdacs')
    try: FIN_JTWC = jtwc_finals()
    except Exception as e: log('JTWC :', str(e)[:200])
    TOUS = fusionne(nhc, gd)
    FINIS_C = lit_json('finis.json', {})   # systèmes déjà déclarés terminés par leur source : ils le restent tant qu'aucun avis plus récent n'arrive
    for a in TOUS:
        r = raison_fin(a); c = FINIS_C.get(a['id']); tt = a['t'].strftime('%Y-%m-%dT%H:%MZ')
        if r is None and c and c[1] >= tt: r = c[0]
        if r in ('source', 'final', 'plus_tropical'): FINIS_C[a['id']] = [r, tt]
        a['fini'] = r
    ecrit_json('finis.json', {k: v for k, v in FINIS_C.items() if (MAINT - dt.datetime.strptime(v[1], '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC)).days < 30})
    ACT = [a for a in TOUS if not a['fini']]; FINIS = [a for a in TOUS if a['fini']]
    log(f'systèmes actifs : {len(ACT)} — ' + ', '.join(f'{a["nom"]} ({a["b"]}, {a["vkt"] and round(a["vkt"])} kt)' for a in ACT))
    log(f'récemment terminés : {len(FINIS)} — ' + ', '.join(f'{a["nom"]} ({a["fini"]}, dernier avis {a["t"]:%d/%m %H:%M} UTC)' for a in FINIS))
except Exception as e: log('actifs :', e); traceback.print_exc(); ERREURS.append('actifs')

# GDACS (tous les bassins) injoignable : on ne publie pas « aucun cyclone ». Si la publication précédente a moins de 24 h,
# on la garde telle quelle (page et une restent d'accord, à l'heure de leurs positions) : rien n'est encore écrit dans la sortie.
# Le 13/12 à 18 h, GDACS ne répondait pas : 0 système publié et « Aucun cyclone en cours » alors que Bertrand (cat. 4) soufflait.
ACT_INCONNUS = 'gdacs' in ERREURS or 'actifs' in ERREURS
if ACT_INCONNUS:
    try:
        PREC = json.load(open(os.path.join(SORTIE, 'jour.json'), encoding='utf-8'))
        age_prec = (MAINT - dt.datetime.strptime(PREC['maj'], '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC)).total_seconds() / 3600
    except Exception: PREC, age_prec = None, None
    if PREC is not None and age_prec is not None and age_prec < 24:
        log(f'systèmes actifs inconnus (GDACS indisponible) : on garde la publication précédente ({PREC["maj"]}, {age_prec:.1f} h, {len(PREC.get("actifs") or [])} systèmes)')
        sys.exit(0)
    log('systèmes actifs inconnus et pas de publication récente : on publie, sans dire « aucun cyclone »')

# relevés maison : chaque système actif, gardé 400 jours (complète IBTrACS, mis à jour avec retard)
PISTES = lit_json('pistes.json', {})
for a in TOUS:
    try: vents_ibtracs(a)
    except Exception as e: log('vents', a.get('nom'), ':', e)
for a in TOUS:
    p = PISTES.setdefault(a['id'], dict(nom=a['nom'], b=a['b'], pts={}))
    p['nom'] = a['nom'] or p['nom']; p['b'] = a['b'] or p['b']
    for x in a['passe'] + ([dict(t=a['t'], la=a['la'], lo=a['lo'], v=a['vkt'])] if a['vkt'] is not None else []):
        if x.get('t') and x.get('v') is not None and x['t'] <= MAINT + dt.timedelta(hours=1):
            p['pts'][x['t'].strftime('%Y-%m-%dT%H:%MZ')] = [round(x['la'], 2), round(x['lo'], 2), round(x['v'], 1)]
PISTES = {k: v for k, v in PISTES.items() if v['pts'] and (MAINT - dt.datetime.strptime(max(v['pts']), '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC)).days < 400}
ecrit_json('pistes.json', PISTES)

def complete_saison():
    """ajoute à la saison IBTrACS les points plus récents que sa dernière date (systèmes suivis par nous)"""
    noms = {(t['b'], t['y'], (t['nom'] or '').upper()): t for t in TEMP3}
    fin_par_nom = {}
    for sid, s in T3.items():
        if s['nom']: fin_par_nom[s['nom']] = max(x[0] for x in s['pts'])
    ajout = 0
    for k, p in PISTES.items():
        pts = sorted((dt.datetime.strptime(t, '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC), la, lo, v) for t, (la, lo, v) in p['pts'].items())
        nomu = (p['nom'] or '').upper(); lim = fin_par_nom.get(nomu, IB_FIN or dt.datetime(1970, 1, 1, tzinfo=UTC))
        vus = set(); nommee = None; vmax = 0
        for t, la, lo, v in pts:
            if v >= 34 and nommee is None: nommee = (t, bassin_de(la, lo))
            vmax = max(vmax, v)
            ts = t.replace(minute=0, second=0, microsecond=0); ts = ts - dt.timedelta(hours=ts.hour % 6) if abs((t - ts).total_seconds()) < 5400 else None
            if ts is None or ts <= lim or ts in vus or v < 35: continue
            vus.add(ts); b = bassin_de(la, lo)
            if b:
                y, j = saison_de(ts, BASSINS[b]['sud']); COUR.setdefault((b, y), np.zeros(365))
                COUR[(b, y)][j:] += v * v * 1e-4
                COUR.setdefault(('monde', ts.year), np.zeros(365))[min(364, ts.timetuple().tm_yday - 1):] += v * v * 1e-4; ajout += 1
        if nommee and nommee[1]:
            y, j = saison_de(nommee[0], BASSINS[nommee[1]]['sud'])
            if (nommee[1], y, nomu) not in noms and not any(t['b'] == nommee[1] and t['y'] == y and t['nom'] and t['nom'] == nomu for t in TEMP3):
                TEMP3.append(dict(sid=k, nom=nomu or None, b=nommee[1], y=y, j=j, an=nommee[0].year, ja=nommee[0].timetuple().tm_yday - 1, v=vmax)); noms[(nommee[1], y, nomu)] = 1
            else:
                for t in TEMP3:
                    if t['b'] == nommee[1] and t['y'] == y and t['nom'] == nomu: t['v'] = max(t['v'], vmax)
    log(f'saison complétée par nos relevés : {ajout} points synoptiques après IBTrACS ({IB_FIN})')
try: complete_saison()
except Exception as e: log('complément saison :', e); traceback.print_exc()

# toutes les saisons : passées (since1980) + récentes (last3years + nos relevés) ; une saison est prise dans le fichier récent si elle y est entière
SAISONS = {}; LISTE = []
try:
    for k, v in (H['ace'] if H else {}).items():
        b, y = k.split('|'); SAISONS[(b, int(y))] = np.array(v)
    LISTE = [t for t in (H['tempetes'] if H else [])]
    for (b, y), v in COUR.items():
        sud = BASSINS[b]['sud'] if b != 'monde' else False
        d0 = debut_saison(y, sud)
        if IB_DEB is None or d0 >= IB_DEB.date() - dt.timedelta(days=1) or (b, y) not in SAISONS:
            SAISONS[(b, y)] = v
            LISTE = [t for t in LISTE if not (t['b'] == b and t['y'] == y)] + [t for t in TEMP3 if t['b'] == b and t['y'] == y] if b != 'monde' else LISTE
except Exception as e: log('saisons :', e); traceback.print_exc()

def courant(b):
    sud = BASSINS[b]['sud'] if b != 'monde' else False
    return saison_de(MAINT, sud)

def stats_bassin(b):
    y, j = courant(b); sud = BASSINS[b]['sud'] if b != 'monde' else False
    def compte(yy, jj=364):
        L = [t for t in LISTE if (t['b'] == b if b != 'monde' else True) and ((t['y'] == yy and t['j'] <= jj) if b != 'monde' else (t['an'] == yy and t['ja'] <= jj))]
        return dict(tempetes=len(L), forts=sum(1 for t in L if t['v'] >= 64), majeurs=sum(1 for t in L if t['v'] >= 96))
    ans = sorted(yy for (bb, yy) in SAISONS if bb == b and yy < y and yy >= 1980)
    clim = [yy for yy in ans if 1991 <= yy <= 2020]
    cur = SAISONS.get((b, y), np.zeros(365))
    def moy(f):
        v = [f(yy) for yy in clim]; return r2(float(np.mean(v)), 1) if v else None
    norm_date = dict(tempetes=moy(lambda yy: compte(yy, j)['tempetes']), forts=moy(lambda yy: compte(yy, j)['forts']), majeurs=moy(lambda yy: compte(yy, j)['majeurs']),
                     ace=moy(lambda yy: SAISONS[(b, yy)][j]))
    norm_saison = dict(tempetes=moy(lambda yy: compte(yy)['tempetes']), forts=moy(lambda yy: compte(yy)['forts']), majeurs=moy(lambda yy: compte(yy)['majeurs']),
                       ace=moy(lambda yy: SAISONS[(b, yy)][364]))
    c = compte(y, j); c['ace'] = r2(float(cur[j]), 1)
    vals = sorted([float(SAISONS[(b, yy)][j]) for yy in ans] + [float(cur[j])], reverse=True)
    rang = [vals.index(float(cur[j])) + 1, len(vals)] if ans else None
    rec = max(ans, key=lambda yy: SAISONS[(b, yy)][364]) if ans else None
    recn = max(ans, key=lambda yy: compte(yy)['tempetes']) if ans else None
    pas = 3
    courbe = dict(debut='07-01' if sud else '01-01', pas=pas, clim=[r2(float(np.mean([SAISONS[(b, yy)][k] for yy in clim])), 1) for k in range(365)] if clim else None,
                  y=[r2(float(x), 1) for x in cur[:j + 1]], ans={str(yy): [r2(float(x), 1) for x in SAISONS[(b, yy)][::pas]] for yy in ans},
                  record=[rec, r2(float(SAISONS[(b, rec)][364]), 1)] if rec else None)
    precedente = None
    if (b, y - 1) in SAISONS:
        p = compte(y - 1); p['ace'] = r2(float(SAISONS[(b, y - 1)][364]), 1); p['saison'] = nom_saison(y - 1, sud); precedente = p
    return dict(saison=nom_saison(y, sud), y=y, jour=j, compte=c, normale_a_date=norm_date, normale_saison=norm_saison, rang_ace=rang, courbe=courbe,
                records=dict(ace=[nom_saison(rec, sud), r2(float(SAISONS[(b, rec)][364]), 1)] if rec else None,
                             tempetes=[nom_saison(recn, sud), compte(recn)['tempetes']] if recn else None), precedente=precedente)

STATS = {}
for b in list(BASSINS) + ['monde']:
    try: STATS[b] = stats_bassin(b)
    except Exception as e: log('statistiques', b, ':', e); traceback.print_exc()

# ---------------------------------------------------------------------- déplacement et évolution prévue de l'intensité
def echeances(a, hs=(12, 24, 36, 48, 72, 96, 120)):
    """intensité prévue par la source à +h heures de l'avis (point prévu à moins de 3 h de l'échéance, avec un vent) ; rien n'est interpolé"""
    out = []
    for h in hs:
        cible = a['t'] + dt.timedelta(hours=h)
        c = [x for x in a['prevu'] if x.get('v') and x.get('t') and abs((x['t'] - cible).total_seconds()) <= 3 * 3600]
        if c:
            x = min(c, key=lambda x: abs((x['t'] - cible).total_seconds()))
            if not out or out[-1][1] is not x: out.append((h, x))
    return out

for a in ACT + FINIS:
    a['evol'] = echeances(a) if a in ACT else []
    try:   # déplacement : NHC le donne ; sinon les deux derniers points connus
        if a.get('dep') and a['dep'][0] is not None:
            a['dep_txt'] = (DIRS[int((float(a['dep'][0]) + 11.25) // 22.5) % 16], kmh(_num(a['dep'][1])))
        else:
            P = [x for x in a['passe'] if x.get('t')] + [dict(t=a['t'], la=a['la'], lo=a['lo'])]
            P = [x for x in P if x['t'] >= a['t'] - dt.timedelta(hours=13)]
            if len(P) >= 2 and (P[-1]['t'] - P[0]['t']).total_seconds() > 3600:
                c = cap(P[0]['la'], P[0]['lo'], P[-1]['la'], P[-1]['lo']); v = dist_km(P[0]['la'], P[0]['lo'], P[-1]['la'], P[-1]['lo']) / ((P[-1]['t'] - P[0]['t']).total_seconds() / 3600)
                a['dep_txt'] = (DIRS[int((c + 11.25) // 22.5) % 16], int(round(v)))
            elif a['prevu']:
                q = a['prevu'][0]; h_ = max(1, (q['t'] - a['t']).total_seconds() / 3600) if q.get('t') else 6
                a['dep_txt'] = (DIRS[int((cap(a['la'], a['lo'], q['la'], q['lo']) + 11.25) // 22.5) % 16], int(round(dist_km(a['la'], a['lo'], q['la'], q['lo']) / h_)))
            else: a['dep_txt'] = None
    except Exception: a['dep_txt'] = None
    a['vmax_prevu'] = max([x['v'] for x in a['prevu'] if x.get('v')] or [None]) if any(x.get('v') for x in a['prevu']) else None

# ====================================================================== 4. cartes
def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
MER, MER_TROP, TERRE, COTE, GRAT = hexrgb('#1F416E'), hexrgb('#265387'), hexrgb('#1E2A44'), hexrgb('#8A97AE'), hexrgb('#2F5A8C')
def fond(bbox, W, aspect=True):
    lo0, la0, lo1, la1 = bbox
    k = math.cos(math.radians((la0 + la1) / 2)) if aspect else 1
    Hh = int(round(W * (la1 - la0) / ((lo1 - lo0) * k)))
    LO = lo0 + (np.arange(W) + .5) / W * (lo1 - lo0); LA = la1 - (np.arange(Hh) + .5) / Hh * (la1 - la0)
    LA, LO = np.meshgrid(LA, LO, indexing='ij')
    rgb = np.broadcast_to(MER, LA.shape + (3,)).copy()   # mer en aplat (pas de dégradé : il ferait des bandes)
    try:
        from global_land_mask import globe
        terre = globe.is_land(np.clip(LA, -89.99, 89.99), (LO + 180) % 360 - 180)
    except Exception: terre = np.zeros(LA.shape, bool)
    from scipy import ndimage
    dist = ndimage.gaussian_filter(terre.astype(float), 2.5)
    rgb = np.where(terre[..., None], TERRE[None, None] * (1 + .22 * (1 - dist[..., None])), rgb)
    rgb[terre & ndimage.binary_dilation(~terre)] = COTE
    pas = 10 if (lo1 - lo0) <= 120 else 20   # graticule discret
    gx = np.isclose(((LO + 1e-9) % pas), 0, atol=(lo1 - lo0) / W * .6) | np.isclose(((LA + 1e-9) % pas), 0, atol=(la1 - la0) / Hh * .6)
    rgb[gx & ~terre] = rgb[gx & ~terre] * .75 + GRAT * .25
    eq = np.abs(LA) < (la1 - la0) / Hh * .7; rgb[eq & ~terre] = rgb[eq & ~terre] * .6 + hexrgb('#4F7DB3') * .4
    return (np.clip(rgb, 0, 1) * 255).astype(np.uint8), Hh

def projette(bbox, W, Hh):
    lo0, la0, lo1, la1 = bbox
    def f(la, lo):
        if lo1 > 180 and lo < lo0 - 1: lo += 360
        if lo0 < -170 and lo > 175: lo -= 360
        return (lo - lo0) / (lo1 - lo0) * W, (la1 - la) / (la1 - la0) * Hh
    return f

def dessine(nom, bbox, W, aspect=True, q=84, ss=2):
    img, Hh = fond(bbox, W, aspect)
    big = Image.fromarray(img).resize((W * ss, Hh * ss), Image.BILINEAR)
    cal = Image.new('RGBA', big.size, (0, 0, 0, 0)); d = ImageDraw.Draw(cal)
    P = projette(bbox, W * ss, Hh * ss); e = ss * (1.6 if W > 1500 else 1.3)
    for a in ACT:
        try:
            if a.get('cone'):
                ring = a['cone']['coordinates'][0] if a['cone']['type'] == 'Polygon' else a['cone']['coordinates'][0][0]
                pts = [P(y, x) for x, y in ring]
                d.polygon(pts, fill=(255, 255, 255, 46), outline=(255, 255, 255, 150))
            passe = [x for x in a['passe'] if x.get('la') is not None] + [dict(la=a['la'], lo=a['lo'], v=a['vkt'])]
            for p, q_ in zip(passe, passe[1:]):
                c = CAT_COUL[categorie(q_['v'])] if q_.get('v') is not None else '#B8C4D6'   # vent inconnu : gris bleuté
                d.line([P(p['la'], p['lo']), P(q_['la'], q_['lo'])], fill=c, width=int(3 * e))
            for x in passe[:-1:2]:
                xx, yy = P(x['la'], x['lo']); r = 2.2 * e
                d.ellipse([xx - r, yy - r, xx + r, yy + r], fill=CAT_COUL[categorie(x['v'])] if x.get('v') is not None else '#B8C4D6')
            prev = [dict(la=a['la'], lo=a['lo'])] + [x for x in a['prevu'] if x.get('la') is not None]
            for p, q_ in zip(prev, prev[1:]):   # trait blanc en pointillés
                x0, y0 = P(p['la'], p['lo']); x1, y1 = P(q_['la'], q_['lo']); L = math.hypot(x1 - x0, y1 - y0); n = max(1, int(L / (7 * e)))
                for k in range(0, n, 2):
                    d.line([(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n), (x0 + (x1 - x0) * min(n, k + 1) / n, y0 + (y1 - y0) * min(n, k + 1) / n)], fill=(255, 255, 255, 230), width=int(2 * e))
            for x in prev[1:]:   # points prévus : couleur et taille selon l'intensité prévue par la source (cercle vide si elle ne la donne pas)
                xx, yy = P(x['la'], x['lo'])
                if x.get('v') is not None:
                    k = categorie(x['v']); r = (2.4 + .5 * (k + 1)) * e
                    d.ellipse([xx - r, yy - r, xx + r, yy + r], fill=CAT_COUL[k], outline=(255, 255, 255, 235), width=max(1, int(.9 * e)))
                else:
                    r = 2.6 * e; d.ellipse([xx - r, yy - r, xx + r, yy + r], fill=(255, 255, 255, 0), outline=(255, 255, 255, 230), width=int(1.2 * e))
            xx, yy = P(a['la'], a['lo']); r = 7 * e; c = CAT_COUL[categorie(a['vkt']) if a['vkt'] is not None else 0]
            d.ellipse([xx - r * 1.9, yy - r * 1.9, xx + r * 1.9, yy + r * 1.9], fill=(255, 255, 255, 40))
            d.ellipse([xx - r, yy - r, xx + r, yy + r], fill=c, outline=(255, 255, 255, 255), width=int(1.6 * e))
            sens = 1 if a['la'] < 0 else -1   # symbole de cyclone : deux bras enroulés qui traînent derrière la rotation (au nord, rotation inverse des aiguilles d'une montre : en s'éloignant du centre, le bras tourne dans le sens des aiguilles)
            for s_ in (0, 180):
                pts = []
                for k in range(12):
                    ang = math.radians(s_ + sens * k * 9); rr = r * (1 + k * .09)
                    pts.append((xx + rr * math.cos(ang), yy - rr * math.sin(ang)))
                d.line(pts, fill=c, width=int(2.2 * e))
        except Exception as ex: log('  dessin', a.get('nom'), ':', ex)
    big = Image.alpha_composite(big.convert('RGBA'), cal).resize((W, Hh), Image.LANCZOS).convert('RGB')
    big.save(os.path.join(SORTIE, nom), 'WEBP', quality=q, method=5); log(f'  carte {nom} {W}×{Hh}')
    return [W, Hh]

def xy(bbox, la, lo):
    lo0, la0, lo1, la1 = bbox
    if lo1 > 180 and lo < lo0 - 1: lo += 360
    if lo0 < -170 and lo > 175: lo -= 360
    x, y = (lo - lo0) / (lo1 - lo0), (la1 - la) / (la1 - la0)
    return (r2(x, 4), r2(y, 4)) if 0 <= x <= 1 and 0 <= y <= 1 else (None, None)

TAILLES = {}
try:
    TAILLES['monde'] = dessine('monde.webp', BBOX_MONDE, 1860, aspect=False)
    TAILLES['monde_hd'] = dessine('monde_hd.webp', BBOX_MONDE, 2800, aspect=False, q=80)
    for b, B in BASSINS.items(): TAILLES[b] = dessine(f'{b}.webp', B['bbox'], 1200)
except Exception as e: log('cartes :', e); traceback.print_exc(); ERREURS.append('cartes')
# carte du monde sans trajectoires ni symboles (fond seul) : la page dessine elle-même trajectoires et symboles qui tournent, nets à tous les zooms ;
# deux tailles (2 800 px, et 5 600 px chargée seulement quand on zoome) ; aplats et traits fins : WebP sans perte, plus léger et sans bavures
try:
    for nom, W_ in (('monde_nu.webp', 2800), ('monde_nu_z.webp', 5600)):
        img, Hh = fond(BBOX_MONDE, W_, aspect=False)
        Image.fromarray(img).save(os.path.join(SORTIE, nom), 'WEBP', lossless=True, method=4); TAILLES[nom] = [W_, Hh]; log(f'  carte {nom} {W_}×{Hh}')
except Exception as e: log('cartes nues :', e); traceback.print_exc()

# cartes zoomées : une par système en cours, fond seul (mer, terres, graticule), large autour de la trajectoire ;
# la page y découpe sa fenêtre et dessine elle-même trajectoires, intensité prévue, cône et noms (nets à toutes les tailles)
def cadre_zoom(a):
    lo_c = a['lo']; ramene = lambda lo: lo_c + ((lo - lo_c + 180) % 360 - 180)   # continuité autour de 180°
    pts = [(x['la'], x['lo']) for x in a['passe'] if x.get('la') is not None and (not x.get('t') or x['t'] >= a['t'] - dt.timedelta(hours=84))]
    pts += [(a['la'], a['lo'])] + [(x['la'], x['lo']) for x in a['prevu'] if x.get('la') is not None]
    las = [p[0] for p in pts]; los = [ramene(p[1]) for p in pts]
    cx, cy = (min(los) + max(los)) / 2, (min(las) + max(las)) / 2
    dlo, dla = max(56, max(los) - min(los) + 34), max(36, max(las) - min(las) + 24)
    la0 = max(-72, cy - dla / 2); la1 = min(72, la0 + dla); la0 = la1 - dla
    return [r2(cx - dlo / 2, 2), r2(la0, 2), r2(cx + dlo / 2, 2), r2(la1, 2)]
def cone_geo(a, n_max=90):
    g = a.get('cone')
    if not g: return None
    ring = g['coordinates'][0] if g['type'] == 'Polygon' else max((p[0] for p in g['coordinates']), key=len)
    pas = max(1, math.ceil(len(ring) / n_max))
    return [[r2(y, 2), r2(x, 2)] for x, y in ring[::pas]]
ZOOMS = {}
for f_ in os.listdir(SORTIE):   # la sortie reprend la branche précédente : on retire les cartes zoomées des systèmes d'avant
    if f_.startswith('z_') and f_.endswith('.webp'):
        try: os.remove(os.path.join(SORTIE, f_))
        except OSError: pass
for a in ACT:
    try:
        bb = cadre_zoom(a); W_ = 3600; img, Hh = fond(bb, W_)   # 3 600 px (avant 1 800) : la page zoome net jusqu'à ×2,5 environ ; sans perte (aplats et traits fins)
        f_ = 'z_' + re.sub(r'[^A-Za-z0-9_-]', '', str(a['id'])) + '.webp'
        Image.fromarray(img).save(os.path.join(SORTIE, f_), 'WEBP', lossless=True, method=4)
        ZOOMS[a['id']] = dict(carte=f_, bbox=bb, taille=[W_, Hh]); log(f'  carte zoomée {f_} {W_}×{Hh}')
    except Exception as e: log('  zoom', a.get('nom'), ':', e)

# ====================================================================== 5. état d'hier, quoi de neuf, textes
ETATS = lit_json('etats.json', [])
etat = dict(t=JOUR['maj'], w=2, actifs={a['id']: dict(nom=a['nom'], b=a['b'], v=a['vkt'], cat=categorie(a['vkt'])) for a in ACT},
            comptes={b: (STATS[b]['compte']['tempetes'] if b in STATS else None) for b in BASSINS})
ETATS = [e for e in ETATS if (MAINT - dt.datetime.strptime(e['t'], '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC)).total_seconds() < 72 * 3600 and e['t'] != etat['t']] + [etat]
ecrit_json('etats.json', ETATS)
def etat_hier():
    cible = MAINT - dt.timedelta(hours=24); anciens = [e for e in ETATS[:-1] if dt.datetime.strptime(e['t'], '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC) <= MAINT - dt.timedelta(hours=12)]
    if not anciens: return None
    return min(anciens, key=lambda e: abs((dt.datetime.strptime(e['t'], '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC) - cible).total_seconds()))
HIER = etat_hier()

DANS = {'atl_nord': 'dans l’Atlantique Nord', 'pac_ne': 'dans le Pacifique Nord-Est', 'pac_no': 'dans le Pacifique Nord-Ouest', 'indien_nord': 'dans l’océan Indien Nord',
        'indien_so': 'dans le Sud-Ouest de l’océan Indien', 'australie': 'dans la région australienne', 'pac_sud': 'dans le Pacifique Sud'}
def nom_court(a): return a['nom'] or 'Un système sans nom'
def ou(a): return DANS.get(a.get('b'), '')

def tendance(a):
    """évolution prévue de l'intensité, d'après les vents prévus par la source (rien si elle n'en donne pas)"""
    E = [(h, x) for h, x in a.get('evol', []) if h in (24, 48, 72)][:2]
    if not E or a['vkt'] is None: return ''
    d = E[-1][1]['v'] - a['vkt']
    t = 'Il devrait se renforcer' if d >= 10 else 'Il devrait faiblir' if d <= -10 else 'Intensité à peu près stable prévue'
    t += ' : ' + ', '.join(f'{kmh(x["v"])}{NB}km/h dans {h}{NB}h' for h, x in E)
    n = nature(E[-1][1].get('statut'))
    if n == 'post-tropical': t += ' (il ne sera alors plus tropical)'
    return t + '.'

def phrase_systeme(a):
    v = kmh(a['vkt']); dep = a.get('dep_txt'); c = categorie(a['vkt'])
    s = f'{nom_complet(a["nom"], a["vkt"], a["b"])} souffle à {v}{NB}km/h' if v is not None else f'Le système {a["nom"] or "sans nom"} est en cours'
    if dep and dep[1]: s += f' et se déplace vers {vers(dep[0])} à {dep[1]}{NB}km/h'
    s += '.'
    t = tendance(a)
    if t: s += ' ' + t
    if a.get('pays'): s += f' Terres concernées selon GDACS : {a["pays"]}.'
    return s.replace(' Il devrait', ' Elle devrait').replace('(il ne', '(elle ne') if c is not None and c <= 0 else s

NEUF = []
try:
    if HIER is not None:
        h = HIER['actifs']; fiable = HIER.get('w') == 2   # avant le 14/12, le vent gardé était le maximum de toute la vie du système (GDACS) : pas de comparaison
        for a in ACT:
            o = h.get(a['id']); c = categorie(a['vkt'])
            if o is None:
                NEUF.append(dict(t=f'{nom_court(a)} : {"nouvelle " + le_type(a["vkt"], a["b"], False) if c is not None and c <= 0 else "nouveau " + le_type(a["vkt"], a["b"], False)}', x=f'Formé{"e" if c is not None and c <= 0 else ""} {ou(a)}', c=CAT_COUL[c if c is not None else 0], id=a['id']))
            elif fiable and o.get('cat') is not None and c is not None and c > o['cat']:
                NEUF.append(dict(t=f'{nom_court(a)} se renforce', x=f'{cat_txt(o["v"], a["b"]).capitalize()} hier, {cat_txt(a["vkt"], a["b"])} aujourd’hui ({kmh(a["vkt"])}{NB}km/h)', c=CAT_COUL[c], id=a['id']))
            elif fiable and o.get('cat') is not None and c is not None and c < o['cat']:
                NEUF.append(dict(t=f'{nom_court(a)} faiblit', x=f'{cat_txt(a["vkt"], a["b"]).capitalize()}, {kmh(a["vkt"])}{NB}km/h (contre {kmh(o["v"])}{NB}km/h hier)', c=CAT_COUL[c], id=a['id']))
        fins = {a['id']: a for a in FINIS}
        for k, o in h.items():
            if k not in {a['id'] for a in ACT} and not ACT_INCONNUS:
                f_ = fins.get(k)
                NEUF.append(dict(t=f'{o["nom"] or "Un système"} n’est plus actif', x=(RAISONS[f_['fini']] if f_ else RAISONS['liste']).capitalize(), c='#8FB8E8', id=k))
        for b, n in etat['comptes'].items():
            n0 = HIER.get('comptes', {}).get(b)
            if n is not None and n0 is not None and n > n0 and not any(x for x in NEUF if 'nouveau' in x['t'] or 'nouvelle' in x['t']):
                NEUF.append(dict(t=f'{BASSINS[b]["nom"]} : {n}{"ᵉ" if n > 1 else "ʳᵉ"} tempête nommée de la saison', x=f'Saison {STATS[b]["saison"]}', c='#58C4A4'))
except Exception as e: log('quoi de neuf :', e); traceback.print_exc()

# récemment terminés : systèmes de GDACS/NHC qui ne sont plus actifs, et nos relevés d'un système disparu des listes (NHC), depuis moins de RECENT_J jours
def recents():
    out = []
    for a in FINIS:
        vs = [x['v'] for x in a['passe'] if x.get('v') is not None]
        out.append(dict(id=a['id'], nom=a['nom'], b=a['b'], t=a['t'], la=a['la'], lo=a['lo'], vkt=a['vkt'], vmax=max(vs) if vs else None, raison=a['fini'], pays=a.get('pays'), source=a.get('source')))
    if ACT_INCONNUS or 'nhc' in ERREURS: return sorted(out, key=lambda r: r['t'], reverse=True)   # une source muette ne veut pas dire « terminé »
    vus = {a['id'] for a in TOUS}
    for k, p in PISTES.items():
        if k in vus or not p.get('pts'): continue
        tk = max(p['pts']); t = dt.datetime.strptime(tk, '%Y-%m-%dT%H:%MZ').replace(tzinfo=UTC)
        if (MAINT - t).total_seconds() > RECENT_J * 86400 or not p.get('nom'): continue
        la, lo, v = p['pts'][tk]
        out.append(dict(id=k, nom=p['nom'], b=p['b'], t=t, la=la, lo=lo, vkt=v, vmax=max(x[2] for x in p['pts'].values()), raison='liste', pays=None, source=None))
    return sorted(out, key=lambda r: r['t'], reverse=True)
RECENTS = []
try: RECENTS = recents()
except Exception as e: log('récemment terminés :', e); traceback.print_exc()

def compare(n, m):
    if m is None: return ''
    if n >= m * 1.25 + .5: return 'plus que d’habitude'
    if n <= m * .8 - .5: return 'moins que d’habitude'
    return 'comme d’habitude'

def note_ace(S, fin=False):
    r = S.get('rang_ace'); q = 'sur une saison' if fin else 'à cette date'
    if not r or S['compte']['ace'] is None or S['compte']['ace'] < 1: return ''
    if r[0] == 1: return f' Énergie cumulée record {q} depuis 1980.' if fin else ' Énergie cumulée record pour cette date depuis 1980.'
    if r[0] <= 3: return f' Énergie cumulée parmi les 3 plus fortes depuis 1980 {q}.'
    if r[0] >= r[1] - 2: return f' Énergie cumulée parmi les 3 plus faibles depuis 1980 {q}.'
    return ''
def phrase_bassin(b):
    S = STATS.get(b)
    if not S: return None
    en = MAINT.month in BASSINS[b]['mois']
    return _phrase_bassin(b, S) + (note_ace(S, not en) if en or S['compte']['tempetes'] else '')
def _phrase_bassin(b, S):
    B = BASSINS[b]; c = S['compte']; n = c['tempetes']; nd = S['normale_a_date']; ns = S['normale_saison']
    pl = lambda k, s_, p_: f'{fr(k)} {s_ if k <= 1 else p_}'
    moy_ = lambda m: fr(m, 1 if m < 10 else 0)
    if MAINT.month in B['mois']:
        s_ = f'Saison {S["saison"]} : {pl(n, "tempête nommée", "tempêtes nommées")}'
        if c['forts']: s_ += f', dont {pl(c["forts"], B["type"], B["types"])}'
        if nd['tempetes'] is not None: s_ += f', {compare(n, nd["tempetes"])} à cette date ({moy_(nd["tempetes"])} en moyenne)'
        return s_ + '.'
    if n:
        s_ = f'Saison {S["saison"]} terminée : {pl(n, "tempête nommée", "tempêtes nommées")}'
        if c['forts']: s_ += f', dont {pl(c["forts"], B["type"], B["types"])}'
        if ns['tempetes'] is not None: s_ += f', {compare(n, ns["tempetes"])} ({moy_(ns["tempetes"])} sur une saison en moyenne)'
        return s_ + '.'
    p = S.get('precedente')
    s_ = f'Hors saison : elle va {B["periode"]}.'
    if p:
        s_ += f' La saison {p["saison"]} a compté {pl(p["tempetes"], "tempête nommée", "tempêtes nommées")}, dont {pl(p["forts"], B["type"], B["types"])}'
        s_ += f', {compare(p["tempetes"], ns["tempetes"])}.' if ns['tempetes'] is not None else '.'
    return s_

def une():
    """la nouvelle du jour (page et accueil) : le monde entier, le système le plus intense d'abord"""
    forts = sorted(ACT, key=lambda a: -(a['vkt'] or 0)); n = len(ACT)
    autres = f' {n - 1} autre{"s" if n > 2 else ""} système{"s" if n > 2 else ""} actif{"s" if n > 2 else ""} dans le monde.' if n > 1 else ''
    if forts and forts[0]['vkt'] is not None and categorie(forts[0]['vkt']) >= 1:
        a = forts[0]; art = le_type(a['vkt'], a['b'])
        titre = f'{art[0].upper() + art[1:]} {a["nom"] or ""}, catégorie {categorie(a["vkt"])}, {ou(a)}'.replace('  ', ' ')
        return dict(titre=titre, texte=phrase_systeme(a) + autres, id=a['id'])
    nouveaux = [x for x in NEUF if x.get('id') and x['t'].split(' : ')[-1].startswith(('nouveau', 'nouvelle'))]
    if nouveaux:
        a = next(a for a in ACT if a['id'] == nouveaux[0]['id'])
        return dict(titre=f'Une nouvelle {le_type(a["vkt"], a["b"], False)} est née : {a["nom"] or "sans nom"}' if (categorie(a['vkt']) or 0) <= 0 else f'Un nouveau {le_type(a["vkt"], a["b"], False)} : {a["nom"]}',
                    texte=phrase_systeme(a) + autres, id=a['id'])
    if ACT:   # tous les systèmes en cours comptent, même sans vent connu
        a = forts[0]
        return dict(titre=f'{n} système{"s" if n > 1 else ""} tropica{"ux" if n > 1 else "l"} actif{"s" if n > 1 else ""} dans le monde', texte=phrase_systeme(a) + autres, id=a['id'])
    if ACT_INCONNUS:   # source des systèmes en panne : on ne sait pas, on ne dit pas « aucun »
        return dict(titre='Cyclones : données momentanément indisponibles', texte='La liste des systèmes en cours n’a pas pu être mise à jour. Nouvel essai dans quelques heures.', id=None)
    en = [b for b in BASSINS if MAINT.month in BASSINS[b]['mois']]
    texte = ''
    if RECENTS:
        r = RECENTS[0]; texte = f'Dernier système suivi : {nom_complet(r["nom"], r["vkt"], r["b"])} {DANS.get(r["b"], "")}, {RAISONS[r["raison"]]} (dernier avis le {jm(r["t"])}). '
    if en: texte += 'Saison en cours : ' + ', '.join(BASSINS[b]['nom'] for b in en) + '.'
    b = (RECENTS[0]['b'] if RECENTS and RECENTS[0]['b'] in BASSINS else None) or (max(en, key=lambda b: (STATS.get(b) or {}).get('compte', {}).get('ace') or 0) if en else None)
    return dict(titre='Aucun cyclone actif dans le monde', texte=texte.strip() or 'Les tropiques sont calmes aujourd’hui.', id=None, bassin=b)

UNE = None
try:
    UNE = une()
    a = next((a for a in ACT if a['id'] == UNE.get('id')), None)
    if a:
        UNE['note'] = 'Le cyclone du jour' if categorie(a['vkt']) and categorie(a['vkt']) >= 1 else 'Le système du jour'
        UNE['la'], UNE['lo'] = r2(a['la'], 2), r2(a['lo'], 2); UNE['x'], UNE['y'] = xy(BBOX_MONDE, a['la'], a['lo']); UNE['bassin'] = a['b']
        if a['b'] in BASSINS: UNE['xb'], UNE['yb'] = xy(BASSINS[a['b']]['bbox'], a['la'], a['lo'])
    log('une :', UNE['titre'], '—', UNE['texte'])
except Exception as e: log('une :', e); traceback.print_exc()

# ====================================================================== 6. jour.json
def centre(a):
    """qui a fait l'avis : le JTWC, le NHC ou le centre régional du bassin (GDACS « RSMC »)"""
    s_ = str(a.get('source') or a.get('src') or '').upper()
    if a.get('src') == 'NHC' or s_ in ('NHC', 'NOAA'): return 'NHC (États-Unis)'
    if s_ == 'JTWC': return 'JTWC (États-Unis)'
    if s_ == 'RSMC': return BASSINS.get(a.get('b'), {}).get('centre') or 'centre régional'
    return s_ or None

def sortie_systeme(a):
    c = categorie(a['vkt'])
    f = lambda L: [[r2(x['la'], 2), r2(x['lo'], 2), kmh(x.get('v')), categorie(x.get('v')), x['t'].strftime('%Y-%m-%dT%H:%MZ') if x.get('t') else None, nature(x.get('statut'))] for x in L]
    o = dict(id=a['id'], nom=a['nom'], nom_complet=nom_complet(a['nom'], a['vkt'], a['b']), type=le_type(a['vkt'], a['b'], False), bassin=a['b'], cat=c, cat_txt=cat_txt(a['vkt'], a['b']),
             force=CAT_FORCE.get(c), couleur=CAT_COUL.get(c if c is not None else 0), vent_kmh=kmh(a['vkt']), vent_kt=r2(a['vkt'], 0), pression=r2(a.get('p'), 0),
             vent_max_prevu_kmh=kmh(a.get('vmax_prevu')), la=r2(a['la'], 2), lo=r2(a['lo'], 2), maj=a['t'].strftime('%Y-%m-%dT%H:%MZ'),
             dep=dict(vers=a['dep_txt'][0], kmh=a['dep_txt'][1]) if a.get('dep_txt') else None,
             passe=f(a['passe']), prevu=f(a['prevu']), cone=a.get('cone') is not None, phrase=phrase_systeme(a),
             evol=[dict(h=0, t=a['t'].strftime('%Y-%m-%dT%H:%MZ'), kmh=kmh(a['vkt']), cat=c, nature=nature(a.get('statut')))] + [dict(h=h, t=x['t'].strftime('%Y-%m-%dT%H:%MZ'), kmh=kmh(x['v']), cat=categorie(x['v']), nature=nature(x.get('statut'))) for h, x in a.get('evol', [])] if a.get('evol') and a['vkt'] is not None else [],
             tendance=tendance(a) or None, nature=nature(a.get('statut')),
             alerte={'Green': 'verte', 'Orange': 'orange', 'Red': 'rouge'}.get(a.get('alerte')), pays=a.get('pays'), source=a['src'], centre=centre(a), lien=a.get('url'))
    o['x'], o['y'] = xy(BBOX_MONDE, a['la'], a['lo'])
    if a['b'] in BASSINS: o['xb'], o['yb'] = xy(BASSINS[a['b']]['bbox'], a['la'], a['lo'])
    try: o['cone_geo'] = cone_geo(a)
    except Exception as e: log('cône', a.get('nom'), ':', e); o['cone_geo'] = None
    o['zoom'] = ZOOMS.get(a['id'])
    return o

def sur(f):
    try: return f()
    except Exception as e: log(f.__name__, ':', e); return None

def sortie_recent(r):
    o = dict(id=r['id'], nom=r['nom'], nom_complet=nom_complet(r['nom'], r['vkt'], r['b']), bassin=r['b'], fin=r['t'].strftime('%Y-%m-%dT%H:%MZ'), raison=r['raison'], raison_txt=RAISONS[r['raison']],
             cat=categorie(r['vkt']), vent_kmh=kmh(r['vkt']), cat_max=categorie(r['vmax']), vent_max_kmh=kmh(r['vmax']), la=r2(r['la'], 2), lo=r2(r['lo'], 2), pays=r.get('pays'))
    o['x'], o['y'] = xy(BBOX_MONDE, r['la'], r['lo'])
    return o

def dernier_systeme():
    """le dernier système terminé (récemment terminés, nos relevés, sinon la saison IBTrACS) : pour la page quand tout est calme"""
    if RECENTS:
        r = RECENTS[0]; return dict(nom=r['nom'], nom_complet=nom_complet(r['nom'], r['vkt'], r['b']), bassin=r['b'], fin=r['t'].strftime('%Y-%m-%dT%H:%MZ'), cat=categorie(r['vmax']), vent_kmh=kmh(r['vmax']))
    act = {a['id'] for a in ACT}; best = None
    for k, p in PISTES.items():
        if k in act or not p.get('pts'): continue
        t = max(p['pts']); v = max(x[2] for x in p['pts'].values())
        if best is None or t > best['fin']: best = dict(nom=p['nom'], bassin=p['b'], fin=t, vkt=v)
    noms_act = {(a['nom'] or '').upper() for a in ACT}; fini = [t for t in TEMP3 if t['nom'] and t['nom'].upper() not in noms_act]
    if best is None and fini:
        t = max(fini, key=lambda t: (t['an'], t['ja']))
        best = dict(nom=(t['nom'] or '').title() or None, bassin=t['b'], fin=None, vkt=t['v'])
    if not best or not best['nom']: return None
    return dict(nom=best['nom'], nom_complet=nom_complet(best['nom'], best['vkt'], best['bassin']), bassin=best['bassin'], fin=best['fin'], cat=categorie(best['vkt']), vent_kmh=kmh(best['vkt']))

def sortie_bassin(b):
    B = BASSINS[b]; S = STATS.get(b, {})
    o = dict(nom=B['nom'], sous=B['sous'], centre=B['centre'], periode=B['periode'], en_saison=MAINT.month in B['mois'], carte=f'{b}.webp', bbox=B['bbox'], lon360=B['bbox'][2] > 180, taille=TAILLES.get(b),
             actifs=[a['id'] for a in ACT if a['b'] == b], phrase=phrase_bassin(b), mot=B['type'], mots=B['types'])
    for k in ('saison', 'compte', 'normale_a_date', 'normale_saison', 'rang_ace', 'courbe', 'records', 'precedente'): o[k] = S.get(k)
    return o

# ====================================================================== zones où un cyclone tropical pourrait se former (la page les montre en gris, discrètes)
# NHC (Atlantique, Pacifique nord-est) : Tropical Weather Outlook, fichiers SIG publics (domaine public) : zones et probabilité de formation à 2 et 7 jours.
# JTWC (Pacifique ouest et sud, océan Indien) : avis ABPW et ABIO (domaine public) : perturbations suivies (« invest ») et leur potentiel sur 24 h (faible, moyen, élevé), sans pourcentage.
# Rien d'inventé : une source qui ne répond pas ne donne rien ; une perturbation déjà suivie comme système en cours (à moins de 300 km) n'est pas répétée.
POT = {'LOW': 'faible', 'MEDIUM': 'moyen', 'HIGH': 'élevé'}
def jtwc_zones(txt):
    out = []
    for bloc in re.findall(r'B\.\s*TROPICAL DISTURBANCE SUMMARY:(.*?)(?=C\.\s*SUBTROPICAL|//|$)', txt, re.S):
        if re.match(r'\s*NONE', bloc): continue
        for it in re.split(r'\n\s*\(\d+\)\s*', '\n' + bloc)[1:]:
            t = ' '.join(it.split())
            if re.search(r'HAS DISSIPATED|NO LONGER SUSPECT|NO LONGER (?:BEING )?MONITORED|CANCELL?ED|NO OTHER SUSPECT', t): continue
            m = re.search(r'NOW LOCATED NEAR\s+(\d{1,2}\.\d)([NS])\s*(\d{1,3}\.\d)([EW])', t) or re.search(r'(\d{1,2}\.\d)([NS])\s*(\d{1,3}\.\d)([EW])', t)
            pots = re.findall(r'\b(?:IS|REMAINS|TO)\s+(LOW|MEDIUM|HIGH)\b', t)
            if not m or not pots: continue
            i = re.search(r'INVEST\s+(\d{2}[A-Z])', t)
            out.append(dict(src='JTWC', id=i.group(1) if i else None, la=float(m.group(1)) * (-1 if m.group(2) == 'S' else 1), lo=float(m.group(3)) * (-1 if m.group(4) == 'W' else 1), pot=POT[pots[-1]], h=24))
    return out
def nhc_zones():
    shapefile, un = _shp(_get('https://www.nhc.noaa.gov/xgtwo/gtwo_shapefiles.zip', 60, 2).content); out = []
    shp, dbf = un('.shp', 'area'), un('.dbf', 'area')
    if shp is None: return out
    r = shapefile.Reader(shp=shp, dbf=dbf); ch = [f[0].upper() for f in r.fields[1:]]
    for sr in r.iterShapeRecords():
        d = dict(zip(ch, sr.record)); pc = lambda k: _num(str(d.get(k) or '').replace('%', '').strip())
        pts = [[round(p[1], 2), round(p[0], 2)] for p in sr.shape.points]
        if len(pts) < 3: continue
        la, lo = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        out.append(dict(src='NHC', la=round(la, 2), lo=round(lo, 2), p2=pc('PROB2DAY'), p7=pc('PROB7DAY'), poly=pts[::max(1, len(pts) // 80)]))
    return out
FORM = []
if not SYNTH:
    try: z = nhc_zones(); FORM += z; log(f'NHC : {len(z)} zones de formation possible')
    except Exception as e: log('zones NHC :', str(e)[:200])
    try:
        r = _get('https://www.metoc.navy.mil/jtwc/rss/jtwc.rss', 40, 2); n0 = len(FORM)
        for u in sorted(set(re.findall(r'https?://[^"<>\s\']+?/ab(?:io|pw)web\.txt', r.text))): FORM += jtwc_zones(_get(u, 30, 2).text)
        log(f'JTWC : {len(FORM) - n0} perturbations suivies')
    except Exception as e: log('zones JTWC :', str(e)[:200])
FORM = [z for z in FORM if not any(a.get('la') is not None and dist_km(z['la'], z['lo'], a['la'], a['lo']) < 300 for a in ACT)]
for z in FORM: z['x'], z['y'] = xy(BBOX_MONDE, z['la'], z['lo'])

try:
    Sm = STATS.get('monde', {})
    JOUR.update(
        une=UNE,
        actifs=[sortie_systeme(a) for a in sorted(ACT, key=lambda a: -(a['vkt'] or 0))],
        recents=[sortie_recent(r) for r in RECENTS],
        regles=dict(silence_h=SILENCE_H, recents_j=RECENT_J),
        bassins={b: sortie_bassin(b) for b in BASSINS},
        monde=dict(carte='monde.webp', carte_hd='monde_hd.webp', bbox=BBOX_MONDE, taille=TAILLES.get('monde'), taille_hd=TAILLES.get('monde_hd'),
                   **(dict(carte_nu='monde_nu.webp', taille_nu=TAILLES['monde_nu.webp'], carte_nu_z='monde_nu_z.webp', taille_nu_z=TAILLES['monde_nu_z.webp']) if 'monde_nu.webp' in TAILLES and 'monde_nu_z.webp' in TAILLES else {}),
                   annee=Sm.get('saison'), compte=Sm.get('compte'), normale_a_date=Sm.get('normale_a_date'), normale_saison=Sm.get('normale_saison'),
                   rang_ace=Sm.get('rang_ace'), courbe=Sm.get('courbe'), records=Sm.get('records'),
                   phrase=(f'Depuis le 1er janvier : {fr(Sm["compte"]["tempetes"])} tempêtes nommées dans le monde, {compare(Sm["compte"]["tempetes"], Sm["normale_a_date"]["tempetes"])} '
                           f'({fr(Sm["normale_a_date"]["tempetes"])} en moyenne à cette date).') if Sm.get('compte') and Sm['normale_a_date']['tempetes'] is not None else None),
        neuf=NEUF[:4],
        formation=FORM,
        dernier=sur(dernier_systeme),
        categories=[dict(cat=c, nom=n, couleur=CAT_COUL[c], kmh=k) for c, n, k in [(-1, 'Dépression tropicale', 'moins de 63'), (0, 'Tempête tropicale', '63 à 118'), (1, 'Catégorie 1', '119 à 153'),
                    (2, 'Catégorie 2', '154 à 177'), (3, 'Catégorie 3', '178 à 208'), (4, 'Catégorie 4', '209 à 251'), (5, 'Catégorie 5', '252 et plus')]],
        ibtracs_jusqua=IB_FIN.strftime('%Y-%m-%d') if IB_FIN else None, erreurs=ERREURS,
        sources=('Systèmes en cours, positions et intensité prévue : GDACS (Commission européenne et ONU), d’après les avis du JTWC (États-Unis) ou du centre météorologique '
                 'régional du bassin, et NHC (NOAA) pour l’Atlantique et le Pacifique nord-est ; derniers avis : JTWC. '
                 'Historique et saisons : IBTrACS v04r01 (NOAA NCEI), complété par nos relevés pour les derniers jours. Énergie cumulée (ACE) : somme des carrés des vents maximaux '
                 'toutes les 6 heures, en nœuds, × 10⁻⁴. Catégories : échelle de Saffir-Simpson. « D’habitude » = moyenne 1991-2020. '
                 'Pour les consignes de sécurité, seuls le service météorologique et les autorités du pays concerné font foi.'))
except Exception as e: log('jour.json :', e); traceback.print_exc()

json.dump(JOUR, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
log('jour.json :', os.path.getsize(os.path.join(SORTIE, 'jour.json')) // 1024, 'Ko', '— erreurs :', ERREURS or 'aucune')
if 'une' not in JOUR or JOUR.get('une') is None: sys.exit(1)
