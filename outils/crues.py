"""Suivi des rivières, des crues et de la sécheresse en France → dossier sortie_crues/ (jour.json + cartes webp).

Sources (sans clé) :
- Vigicrues (vigilance crues par tronçon) : www.vigicrues.gouv.fr/services
- Hub'Eau Hydrométrie (hauteurs et débits en temps réel, débits mensuels historiques) : hubeau.eaufrance.fr/api/v2/hydrometrie
- Hub'Eau Piézométrie (niveau des nappes, ADES/BRGM) : hubeau.eaufrance.fr/api/v1/niveaux_nappes
- VigiEau (restrictions d'eau en vigueur) : api.vigieau.gouv.fr, sinon jeu « Donnée sécheresse VigiEau » de data.gouv.fr
- Contours des départements : france-geojson (G. David, d'après IGN/Insee)
Le dossier de sortie garde un cache (cache/) : choix des stations, statistiques mensuelles, instantanés des jours précédents.
Variables : CRUES_SORTIE (dossier, défaut sortie_crues), CRUES_SYNTH=1 (données inventées, pour tester sans réseau).
"""
import datetime as dt, json, math, os, random, re, sys, time, traceback, unicodedata
import numpy as np
from PIL import Image, ImageDraw

OUT = os.environ.get('CRUES_SORTIE', 'sortie_crues')
CACHE = os.path.join(OUT, 'cache')
SYNTH = bool(os.environ.get('CRUES_SYNTH'))
os.makedirs(CACHE, exist_ok=True)
NOW = dt.datetime.now(dt.timezone.utc)
AUJ = NOW.astimezone(dt.timezone(dt.timedelta(hours=1))).date()   # jour à Paris (heure d'hiver suffit pour nommer le jour)
HUB = 'https://hubeau.eaufrance.fr/api'
NB = ' '
T0 = time.time()

def log(*a): print(*a, flush=True)
def fr(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def entier(v): return f'{int(round(v)):,}'.replace(',', NB)
def norm(s): return ''.join(c for c in unicodedata.normalize('NFD', str(s).lower()) if unicodedata.category(c) != 'Mn')
def lit(nom, defaut=None):
    try: return json.load(open(os.path.join(CACHE, nom), encoding='utf-8'))
    except Exception: return defaut
def ecrit(nom, obj, dossier=CACHE):
    json.dump(obj, open(os.path.join(dossier, nom), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------------------------------------------------------------- réseau
if not SYNTH:
    import requests
    SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie/1.0 (site meteo ; github.com/raphaelrezvanpour/meteo)'
def get(url, params=None, timeout=60, essais=3, quoi='json', bavard=False):
    """GET robuste : renvoie le JSON (ou le texte), None en cas d'échec ; 206 (page partielle Hub'Eau) accepté."""
    for i in range(essais):
        try:
            r = SES.get(url, params=params, timeout=(10, timeout))
            if r.status_code in (200, 206):
                return r.json() if quoi == 'json' else r.text
            if bavard or i == essais - 1: log(f'  {r.status_code} {r.url[:160]} {r.text[:160]!r}')
            if r.status_code in (400, 404): return None
        except Exception as e:
            if bavard or i == essais - 1: log(f'  échec {url[:120]} : {str(e)[:160]}')
        time.sleep(2 + 3 * i)
    return None

# ---------------------------------------------------------------- essai : extraits des réponses brutes des sources (CRUES_BRUT=1, jamais en production)
BRUT = bool(os.environ.get('CRUES_BRUT'))
def brut(nom, contenu):
    """garde un extrait d'une réponse brute dans sortie_crues/brut/ (essai seulement)"""
    if not BRUT: return
    os.makedirs(os.path.join(OUT, 'brut'), exist_ok=True)
    t = contenu if isinstance(contenu, str) else json.dumps(contenu, ensure_ascii=False)[:400000]
    open(os.path.join(OUT, 'brut', nom), 'w', encoding='utf-8').write(t[:400000])
def sonde(nom, url, params=None, methode='get', data=None, entetes=None):
    t = time.time()
    try:
        r = SES.request(methode, url, params=params, data=data, headers=entetes or {}, timeout=(10, 60))
        log(f'  sonde {nom} : {r.status_code} {len(r.content)} o en {time.time() - t:.1f} s ; {r.headers.get("content-type")} ; {r.url[:200]}')
        brut(nom, f'{r.status_code} {r.url}\n{dict(r.headers)}\n\n' + r.text[:400000])
        return r
    except Exception as e:
        log(f'  sonde {nom} : échec {str(e)[:200]} ({time.time() - t:.1f} s)'); brut(nom, f'échec {e}'); return None
def sondes():
    """vérifie à chaque essai les sources étudiées mais pas (encore) branchées : Wallonie, Flandre (KiWIS), Québec (MSC GeoMet)"""
    W = 'https://hydrometrie.wallonie.be/services/KiWIS/KiWIS'
    sonde('be_wal_ts', W, dict(request='getTimeseriesValues', format='json', datasource=0, timeseriesgroup_id='7255522', period='PT6H',
          metadata='true', md_returnfields='station_no,station_name,ts_id,ts_name'))
    F = 'https://download.waterinfo.be/tsmdownload/KiWIS/KiWIS'
    sonde('be_vl_ts', F, dict(request='getTimeseriesValues', format='json', datasource=1, timeseriesgroup_id='192785', period='PT6H',
          metadata='true', md_returnfields='station_no,station_name,ts_id,ts_name'))
    sonde('qc_geomet', 'https://api.weather.gc.ca/collections/hydrometric-realtime/items', dict(f='json', PROV_TERR_STATE_LOC='QC', limit=3))

# ---------------------------------------------------------------- géographie : France métropolitaine + Corse
LON0, LON1, LAT0, LAT1 = -5.4, 9.8, 41.2, 51.25
KX = math.cos(math.radians(46.3))
WU, HU = (LON1 - LON0) * KX, LAT1 - LAT0
def taille(w): return w, round(w * HU / WU)
def xy(lon, lat, w):
    W_, H_ = taille(w)
    return (lon - LON0) * KX / WU * W_, (LAT1 - lat) / HU * H_
def frac(lon, lat): x, y = xy(lon, lat, 1000); W_, H_ = taille(1000); return round(x / W_, 4), round(y / H_, 4)

def departements():
    g = lit('departements.geojson')
    if g: return g
    if SYNTH:
        p = '/tmp/crues_test/departements.geojson'
        if os.path.exists(p): g = json.load(open(p))
    else:
        g = get('https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements-version-simplifiee.geojson', timeout=90)
    if g: ecrit('departements.geojson', g)
    return g
def anneaux(geom):
    if not geom: return []
    if geom['type'] == 'Polygon': return [geom['coordinates']]
    if geom['type'] == 'MultiPolygon': return geom['coordinates']
    return []
def centre_dep(f):
    pts = [p for poly in anneaux(f.get('geometry')) for p in poly[0]]
    if not pts: return None
    a = np.array(pts); return float(a[:, 0].mean()), float(a[:, 1].mean())

# ---------------------------------------------------------------- rendu des cartes (fond bleu nuit, terres, départements)
FOND, TERRE, BORD = (13, 27, 46), (30, 42, 68), (52, 68, 102)
NIVC = {1: (76, 201, 136), 2: (246, 195, 90), 3: (240, 138, 60), 4: (217, 71, 43)}   # vert, jaune, orange, rouge (vert dessiné en vert, comme Vigicrues : la page le lit dans vigilance.vert)
def carte(w, deps, remplir=None, lignes=(), points=(), ss=3):
    W_, H_ = taille(w); im = Image.new('RGB', (W_ * ss, H_ * ss), FOND); d = ImageDraw.Draw(im)
    P = lambda lo, la: tuple(v * ss for v in xy(lo, la, w))
    for f in (deps or {}).get('features', []):
        c = (remplir or {}).get(f['properties'].get('code'), TERRE)
        for poly in anneaux(f.get('geometry')):
            d.polygon([P(*p) for p in poly[0]], fill=c, outline=BORD, width=max(1, round(.8 * ss * w / 900)))
    for pts, col, ep in lignes:
        if len(pts) > 1: d.line([P(*p) for p in pts], fill=col, width=max(1, round(ep * ss * w / 900)), joint='curve')
    for lo, la, col, r, bord in points:
        x, y = P(lo, la); R = r * ss * w / 900
        if bord: d.ellipse([x - R - 2 * ss, y - R - 2 * ss, x + R + 2 * ss, y + R + 2 * ss], fill=bord)
        d.ellipse([x - R, y - R, x + R, y + R], fill=col)
    return im.resize((W_, H_), Image.LANCZOS)
def sauve(im, nom, q=82): im.save(os.path.join(OUT, nom), 'WEBP', quality=q, method=5); return nom

# ---------------------------------------------------------------- 1. vigilance crues (Vigicrues)
def lignes_geom(g):
    if not g: return []
    t = g.get('type'); c = g.get('coordinates')
    if t == 'LineString': return [c]
    if t == 'MultiLineString': return c
    if t == 'GeometryCollection': return [l for x in g.get('geometries', []) for l in lignes_geom(x)]
    return []
def niveau_de(props):
    for k in ('NivInfViCr', 'NivSituVigiCruEnt', 'NivSituVigiCru', 'niveau', 'NivVigiCru', 'nivInfViCr'):
        v = props.get(k)
        if v not in (None, ''):
            try: return max(1, min(4, int(v)))
            except Exception:
                s = norm(v); return 4 if 'rouge' in s else 3 if 'orange' in s else 2 if 'jaune' in s else 1
    for k, v in props.items():
        if 'niv' in k.lower():
            try: return max(1, min(4, int(v)))
            except Exception: pass
    return None
def vigilance():
    if SYNTH:
        R = random.Random(3); T = []
        for nom, pts, niv in [('Seine moyenne-Yonne-Loing', [(2.3, 48.85), (2.6, 48.6), (3.0, 48.4), (3.4, 48.3)], 2), ('Oise aval', [(2.1, 49.0), (2.5, 49.3), (2.85, 49.42)], 3),
                              ('Loire tourangelle', [(0.2, 47.25), (0.7, 47.4), (1.3, 47.6), (1.9, 47.9)], 1), ('Garonne marmandaise', [(-0.3, 44.6), (0.17, 44.5), (0.6, 44.2)], 2),
                              ('Rhône aval', [(4.8, 45.75), (4.8, 45.0), (4.7, 44.2), (4.64, 43.8)], 1), ('Meuse ardennaise', [(4.7, 49.8), (4.9, 49.5), (5.3, 49.2)], 2)]:
            T.append(dict(nom=nom, niv=niv, lignes=[pts]))
        return T
    essais = ['https://www.vigicrues.gouv.fr/services/1/InfoVigiCru.geojson',
              'https://www.vigicrues.gouv.fr/services/1/InfoVigiCru.geojson/?TypEntVigiCru=8',
              'https://www.vigicrues.gouv.fr/services/v1.1/InfoVigiCru.geojson/?TypEntVigiCru=8']
    for u in essais:
        g = get(u, timeout=60, essais=1, bavard=True)
        if not g or not isinstance(g, dict) or not g.get('features'):
            log('  vigicrues : rien d’utilisable à', u, '→', (str(g)[:200] if g else g)); continue
        f0 = g['features'][0]; log('  vigicrues :', u, len(g['features']), 'objets ; propriétés :', list(f0.get('properties', {}).items())[:12], '; géométrie :', (f0.get('geometry') or {}).get('type'))
        T = []
        for f in g['features']:
            pr = f.get('properties') or {}; L = lignes_geom(f.get('geometry'))
            n = niveau_de(pr)
            if not L or n is None: continue
            nom = pr.get('lbentcru') or pr.get('LbEntCru') or pr.get('LbEntVigiCru') or pr.get('libelle') or pr.get('nom') or pr.get('LbTronVigiCru') or ''
            if n >= 2 and not any(t['niv'] >= 2 for t in T): log('  vigicrues : premier tronçon en couleur :', {k: v for k, v in pr.items()})
            T.append(dict(nom=nom, niv=n, lignes=L, code=pr.get('CdEntCru') or pr.get('CdEntVigiCru')))
        if T:
            ecrit('vigilance_ok.json', dict(le=NOW.isoformat(), T=T)); VIG_META.update(maj=NOW.strftime('%Y-%m-%dT%H:%MZ'), reprise=False)
            return T
        log('  vigicrues : pas de niveau lisible dans', u)
    # Vigicrues ne répond pas : on reprend la dernière vigilance lue si elle a moins de 6 h (sinon « indisponible », jamais « tout est vert »)
    c = lit('vigilance_ok.json')
    if c and (NOW - dt.datetime.fromisoformat(c['le'])).total_seconds() < 6 * 3600:
        le = dt.datetime.fromisoformat(c['le']); VIG_META.update(maj=le.strftime('%Y-%m-%dT%H:%MZ'), reprise=True)
        log(f'  vigicrues : muet, vigilance reprise du passage de {le:%d/%m %H:%M} UTC'); return c['T']
    return None
VIG_META = {}   # heure de la vigilance publiée, et si elle est reprise d'un passage précédent

# ---------------------------------------------------------------- 2. grandes rivières (Hub'Eau Hydrométrie)
# (id, rivière, article, ville, lon, lat, code connu ou None, grandes crues connues [(année, hauteur m)])
RIVIERES = [
    ('seine-paris', 'Seine', 'la', 'Paris', 2.366, 48.844, 'F700000103', [(1910, 8.62), (2016, 6.10), (2018, 5.88)]),
    ('marne-gournay', 'Marne', 'la', 'Gournay-sur-Marne', 2.58, 48.86, None, []),
    ('oise-compiegne', 'Oise', 'l’', 'Compiègne', 2.83, 49.42, None, []),
    ('somme-abbeville', 'Somme', 'la', 'Abbeville', 1.83, 50.10, None, []),
    ('meuse-charleville', 'Meuse', 'la', 'Charleville-Mézières', 4.72, 49.77, None, []),
    ('moselle-metz', 'Moselle', 'la', 'Metz', 6.18, 49.12, None, []),
    ('rhin-strasbourg', 'Rhin', 'le', 'Strasbourg', 7.80, 48.57, None, []),
    ('doubs-besancon', 'Doubs', 'le', 'Besançon', 6.02, 47.24, None, []),
    ('saone-macon', 'Saône', 'la', 'Mâcon', 4.83, 46.30, None, []),
    ('rhone-lyon', 'Rhône', 'le', 'Lyon', 4.83, 45.76, None, []),
    ('isere-grenoble', 'Isère', 'l’', 'Grenoble', 5.72, 45.19, None, []),
    ('rhone-beaucaire', 'Rhône', 'le', 'Beaucaire', 4.64, 43.81, None, []),
    ('aude-carcassonne', 'Aude', 'l’', 'Carcassonne', 2.35, 43.21, None, []),
    ('garonne-toulouse', 'Garonne', 'la', 'Toulouse', 1.43, 43.60, None, []),
    ('tarn-albi', 'Tarn', 'le', 'Albi', 2.15, 43.93, None, []),
    ('lot-cahors', 'Lot', 'le', 'Cahors', 1.44, 44.45, None, []),
    ('garonne-marmande', 'Garonne', 'la', 'Marmande', 0.17, 44.50, None, []),
    ('dordogne-bergerac', 'Dordogne', 'la', 'Bergerac', 0.48, 44.85, None, []),
    ('adour-dax', 'Adour', 'l’', 'Dax', -1.05, 43.71, None, []),
    ('charente-saintes', 'Charente', 'la', 'Saintes', -0.63, 45.75, None, []),
    ('vienne-chatellerault', 'Vienne', 'la', 'Châtellerault', 0.55, 46.82, None, []),
    ('allier-moulins', 'Allier', 'l’', 'Moulins', 3.33, 46.56, None, []),
    ('loire-orleans', 'Loire', 'la', 'Orléans', 1.905, 47.896, None, []),
    ('loire-tours', 'Loire', 'la', 'Tours', 0.69, 47.40, None, []),
    ('loire-saumur', 'Loire', 'la', 'Saumur', -0.07, 47.26, None, []),
    ('vilaine-rennes', 'Vilaine', 'la', 'Rennes', -1.68, 48.11, None, []),
    ('orne-caen', 'Orne', 'l’', 'Caen', -0.36, 49.18, None, []),
]
def cap(s): return s[:1].upper() + s[1:]
def de(art, nom): return f'{art}{nom}' if art.endswith('’') else f'{art} {nom}'
def du(art, nom): return f'de l’{nom}' if art.endswith('’') else ('du ' + nom if art == 'le' else f'de la {nom}')

def hub(chemin, params, ver='v2', **k):
    return get(f'{HUB}/{ver}/hydrometrie/{chemin}', params, **k)
def obs_tr(code, grandeur, jours=29):
    """séries temps réel (Hub'Eau v2, un mois au plus) : [(datetime, valeur)] triées, hauteur en m, débit en m³/s"""
    deb = (NOW - dt.timedelta(days=min(jours, 29))).strftime('%Y-%m-%dT%H:%M:%SZ')
    for pas in (60, None):
        p = dict(code_entite=code, grandeur_hydro=grandeur, date_debut_obs=deb, size=20000, fields='date_obs,resultat_obs')
        if pas: p['timestep'] = pas
        j = hub('observations_tr', p, timeout=90, essais=2, bavard=pas is None)
        if j and j.get('data'):
            out = []
            for o in j['data']:
                try: out.append((dt.datetime.fromisoformat(o['date_obs'].replace('Z', '+00:00')), float(o['resultat_obs']) / 1000.0))   # mm → m ; L/s → m³/s
                except Exception: pass
            out.sort(); return out
        if j is not None: return []   # réponse valide mais vide : la station ne mesure pas cette grandeur
    return []
def choisir_station(r):
    """code de station hydrométrique pour (rivière, ville) : code connu, sinon recherche dans un carré autour de la ville"""
    rid, riv, art, ville, lo, la, code, _ = r
    cache = {k: v for k, v in lit('stations.json', {}).items() if 'etiage' not in norm(v.get('nom', ''))}
    if rid in cache and (NOW - dt.datetime.fromisoformat(cache[rid]['le'])).days < 30: return cache[rid]
    cands = []
    if code: cands.append(dict(code=code, nom=f'{riv} à {ville}', lo=lo, la=la, d=0))
    for dd in (.12, .3):
        j = hub('referentiel/stations', dict(bbox=f'{lo - dd},{la - dd},{lo + dd},{la + dd}', size=200, format='json'), timeout=60, essais=2)
        for s in (j or {}).get('data', []):
            lib = s.get('libelle_station') or ''
            if norm(riv) not in norm(lib) and norm(riv) not in norm(s.get('libelle_cours_eau') or ''): continue
            if s.get('en_service') is False or 'etiage' in norm(lib): continue
            slo, sla = s.get('longitude_station'), s.get('latitude_station')
            if slo is None or sla is None: continue
            cands.append(dict(code=s['code_station'], nom=lib, lo=slo, la=sla, d=math.hypot((slo - lo) * KX, sla - la)))
        if len(cands) > (1 if code else 0): break
    vus = set(); cands = [c for c in sorted(cands, key=lambda c: c['d']) if not (c['code'] in vus or vus.add(c['code']))]
    for c in cands[:6]:
        h = obs_tr(c['code'], 'H', jours=3)
        if len(h) >= 3:
            c['le'] = NOW.isoformat(); cache[rid] = c; ecrit('stations.json', cache); log(f'  station {rid} : {c["code"]} {c["nom"]}'); return c
    log(f'  station {rid} : aucune station avec des hauteurs récentes ({len(cands)} candidates)')
    return None
def debit_habituel(code, mois):
    """médiane des débits moyens mensuels (Hub'Eau obs_elab QmM) pour ce mois, toutes années ; en m³/s ; mis en cache 30 j"""
    cache = lit('debits_mensuels.json', {})
    e = cache.get(code)
    if not e or (NOW - dt.datetime.fromisoformat(e['le'])).days > 30:
        vals = None
        for ent in (code, code[:8]):
            for ver in ('v2',):
                j = hub('obs_elab', dict(code_entite=ent, grandeur_hydro_elab='QmM', date_debut_obs_elab='1960-01-01', size=20000, fields='date_obs_elab,resultat_obs_elab'), ver=ver, timeout=90, essais=2)
                if j and j.get('data'):
                    vals = {}
                    for o in j['data']:
                        try: vals.setdefault(int(o['date_obs_elab'][5:7]), []).append(float(o['resultat_obs_elab']) / 1000)
                        except Exception: pass
                    break
            if vals: break
        e = dict(le=NOW.isoformat(), m={str(k): [round(float(np.median(v)), 3), len(v)] for k, v in (vals or {}).items()})
        cache[code] = e; ecrit('debits_mensuels.json', cache)
    m = e['m'].get(str(mois))
    return (m[0], m[1]) if m and m[1] >= 8 else (None, m[1] if m else 0)
def mot_debit(ratio):
    if ratio is None: return None
    return ('très peu d’eau pour la saison' if ratio < .35 else 'moins d’eau que d’habitude' if ratio < .75 else 'comme d’habitude' if ratio < 1.4
            else 'plus d’eau que d’habitude' if ratio < 2.5 else 'beaucoup plus d’eau que d’habitude')
def series_jour(s, f):
    """30 valeurs quotidiennes (heure de Paris) : f = max ou moyenne ; None pour un jour sans mesure"""
    par = {}
    for t, v in s: par.setdefault((t + dt.timedelta(hours=1)).date(), []).append(v)
    return [round(f(par[d]), 3) if d in par else None for d in (AUJ - dt.timedelta(days=29 - i) for i in range(30))]
def proche(s, t, tol=3 * 3600):
    best = None
    for tt, v in s:
        dd = abs((tt - t).total_seconds())
        if dd <= tol and (best is None or dd < best[0]): best = (dd, v)
    return best[1] if best else None
def rivieres(budget=300):
    out = []; t0 = time.time()
    for r in RIVIERES:
        rid, riv, art, ville, lo, la, code, crues = r
        if time.time() - t0 > budget: log('  rivières : temps écoulé, on s’arrête là'); break
        try:
            if SYNTH:
                R = random.Random(rid); base = R.uniform(1, 4); amp = R.uniform(.2, 1.5)
                h = [(NOW - dt.timedelta(hours=k), base + amp * math.sin(k / 50) + (.8 if rid == 'oise-compiegne' and k < 30 else 0)) for k in range(720, -1, -1)]
                q = [(t, 50 * v ** 1.8) for t, v in h]; st = dict(code='X' + rid[:9], nom=f'{riv} à {ville}', lo=lo, la=la); qh = (40 * base ** 1.8, 30)
            else:
                st = choisir_station(r)
                if not st: out.append(dict(id=rid, riviere=riv, art=art, ville=ville, x=frac(lo, la)[0], y=frac(lo, la)[1], h=None)); continue
                h = obs_tr(st['code'], 'H'); q = obs_tr(st['code'], 'Q')
                qh = debit_habituel(st['code'], AUJ.month)
            hn = h[-1][1] if h else None; tn = h[-1][0] if h else None
            h24 = proche(h, tn - dt.timedelta(hours=24)) if h else None
            qn = float(np.mean([v for t, v in q if t >= q[-1][0] - dt.timedelta(hours=24)])) if q else None
            q24 = proche(q, q[-1][0] - dt.timedelta(hours=24)) if q else None
            ratio = (qn / qh[0]) if (qn is not None and qh and qh[0]) else None
            x, y = frac(st.get('lo', lo), st.get('la', la))
            e = dict(id=rid, riviere=riv, art=art, ville=ville, station=st.get('nom'), code=st.get('code'), x=x, y=y,
                     h=round(hn, 2) if hn is not None else None, h24=round(hn - h24, 2) if (hn is not None and h24 is not None) else None,
                     q=round(qn, 1) if qn is not None else None, q24=round(100 * (q[-1][1] - q24) / q24) if (q and q24) else None,
                     q_hab=round(qh[0], 1) if qh and qh[0] else None, ans_hab=qh[1] if qh else 0,
                     ratio=round(ratio, 2) if ratio is not None else None, mot=mot_debit(ratio),
                     crues=[dict(an=a, h=v) for a, v in crues], s30=series_jour(h, max) if h else None, s30q=series_jour(q, lambda a: float(np.mean(a))) if q else None,
                     maj=tn.strftime('%Y-%m-%dT%H:%MZ') if tn else None)
            out.append(e)
            log(f'  {rid} : h {e["h"]} m ({e["h24"]} en 24 h), q {e["q"]} m³/s, habituel {e["q_hab"]} → {e["mot"]}')
        except Exception as ex:
            log(f'  {rid} : erreur {ex}'); traceback.print_exc()
    return out

# ---------------------------------------------------------------- 3. nappes (Hub'Eau Piézométrie, une station longue par département)
CLASSES = [('tres_bas', 'très bas', (196, 86, 31)), ('bas', 'bas', (246, 165, 76)), ('normal', 'comme d’habitude', (207, 227, 244)),
           ('haut', 'haut', (110, 166, 232)), ('tres_haut', 'très haut', (37, 99, 201))]
def classe(p): return 'tres_bas' if p < .1 else 'bas' if p < .25 else 'normal' if p <= .75 else 'haut' if p <= .9 else 'tres_haut'
def nappes(deps):
    NAP = f'{HUB}/v1/niveaux_nappes'; t0 = time.time()
    if SYNTH:
        R = random.Random(9); pts = []
        for f in deps['features']:
            c = centre_dep(f)
            if c: p = min(.99, max(.01, R.betavariate(2, 2.6))); pts.append(dict(dep=f['properties']['code'], lo=c[0], la=c[1], p=p, cl=classe(p)))
        return pts
    choix = lit('nappes_stations.json', {})
    if not choix.get('le') or (NOW - dt.datetime.fromisoformat(choix['le'])).days > 30: choix = dict(le=NOW.isoformat(), st={}, fait=[])
    reste = [f for f in deps['features'] if f['properties']['code'] not in choix.get('fait', [])]
    if reste:
        st = choix.setdefault('st', {}); fait = choix.setdefault('fait', [])
        for f in reste:
            if time.time() - t0 > 240: log('  nappes : choix des stations interrompu (temps), suite au prochain passage'); break
            cd = f['properties']['code']
            j = get(f'{NAP}/stations', dict(code_departement=cd, size=500, format='json', fields='code_bss,date_debut_mesure,date_fin_mesure,nb_mesures_piezo,x,y,libelle_pe'), timeout=60, essais=2)
            if j is None: continue
            best = None
            for s_ in j.get('data', []):
                try:
                    d0, d1 = s_.get('date_debut_mesure') or '9999', s_.get('date_fin_mesure') or '0000'
                    if d0 > '2000-01-01' or d1 < (NOW - dt.timedelta(days=75)).strftime('%Y-%m-%d'): continue
                    sc = (s_.get('nb_mesures_piezo') or 0)
                    if best is None or sc > best[0]: best = (sc, s_)
                except Exception: pass
            if best: st[cd] = dict(code=best[1]['code_bss'], lo=best[1].get('x'), la=best[1].get('y'), nom=best[1].get('libelle_pe'))
            fait.append(cd)
        ecrit('nappes_stations.json', choix)
        log(f'  nappes : {len(st)} stations choisies ({len(fait)} départements examinés sur {len(deps["features"])})')
    stats = lit('nappes_stats.json', {})
    pts = []
    for cd, s in (choix.get('st') or {}).items():
        if time.time() - t0 > 300: log('  nappes : temps écoulé'); break
        try:
            e = stats.get(s['code'])
            if not e or (NOW - dt.datetime.fromisoformat(e['le'])).days > 30:
                j = get(f'{NAP}/chroniques', dict(code_bss=s['code'], date_debut_mesure='1990-01-01', size=20000, fields='date_mesure,niveau_nappe_eau'), timeout=90, essais=2)
                mm = {}
                for o in (j or {}).get('data', []):
                    if o.get('niveau_nappe_eau') is None: continue
                    mm.setdefault(o['date_mesure'][:7], []).append(float(o['niveau_nappe_eau']))
                parmois = {}
                for k, v in mm.items(): parmois.setdefault(k[5:7], {})[k[:4]] = round(float(np.mean(v)), 3)
                e = dict(le=NOW.isoformat(), m=parmois); stats[s['code']] = e
            j = get(f'{NAP}/chroniques', dict(code_bss=s['code'], date_debut_mesure=(NOW - dt.timedelta(days=45)).strftime('%Y-%m-%d'), size=200, fields='date_mesure,niveau_nappe_eau'), timeout=60, essais=2)
            rec = [(o['date_mesure'], float(o['niveau_nappe_eau'])) for o in (j or {}).get('data', []) if o.get('niveau_nappe_eau') is not None]
            if not rec:
                j = get(f'{NAP}/chroniques_tr', dict(code_bss=s['code'], date_debut_mesure=(NOW - dt.timedelta(days=20)).strftime('%Y-%m-%d'), size=2000, fields='date_mesure,niveau_eau_ngf'), timeout=60, essais=1)
                rec = [(o['date_mesure'][:10], float(o['niveau_eau_ngf'])) for o in (j or {}).get('data', []) if o.get('niveau_eau_ngf') is not None]
            if not rec: continue
            rec.sort(); der = rec[-1][0]; recents = [v for d, v in rec if d >= (dt.date.fromisoformat(der[:10]) - dt.timedelta(days=15)).isoformat()]
            v = float(np.mean(recents)); mois = der[5:7]; ref = [x for an, x in (e['m'].get(mois) or {}).items() if an < der[:4]]
            if len(ref) < 10: continue
            p = float(np.mean(np.array(ref) < v))
            lo, la = s.get('lo'), s.get('la')
            if lo is None:
                f = next((f for f in deps['features'] if f['properties']['code'] == cd), None); c = centre_dep(f) if f else None
                if not c: continue
                lo, la = c
            pts.append(dict(dep=cd, code=s['code'], lo=float(lo), la=float(la), p=round(p, 2), cl=classe(p), der=der[:10], ans=len(ref)))
        except Exception as ex: log(f'  nappe {cd} : {ex}')
    ecrit('nappes_stats.json', stats)
    return pts

# ---------------------------------------------------------------- 4. restrictions d'eau (VigiEau)
NIVR = {'vigilance': 1, 'alerte': 2, 'alerte_renforcee': 3, 'alerte renforcée': 3, 'alerte_renforcée': 3, 'crise': 4}
NOMR = {1: 'vigilance', 2: 'alerte', 3: 'alerte renforcée', 4: 'crise'}
COLR = {1: (238, 222, 160), 2: (246, 195, 90), 3: (240, 138, 60), 4: (217, 71, 43)}
def niv_r(v):
    if v is None: return 0
    if isinstance(v, (int, float)): return int(v)
    return NIVR.get(norm(v).replace('-', '_').strip(), 0)
DETAIL_RST = {}   # {département: zones retenues, types de zone et niveaux, dates des arrêtés} (contrôles, journal)
RST_META = {}     # catégorie retenue, fiabilité, comptes du filtrage (écrits dans jour.json)
CAT_RST = 'eau potable et usages des particuliers'
def _js(v):
    if isinstance(v, str) and v[:1] in '[{':
        try: return json.loads(v)
        except Exception: return v
    return v
def _date(v):
    try: return dt.date.fromisoformat(str(v)[:10]) if v else None
    except Exception: return None
def restrictions():
    """{code département: niveau max 1-4} : arrêtés réellement en vigueur aujourd'hui (date de début passée, date de fin non dépassée),
    zones d'eau potable (AEP) ou restrictions qui concernent les particuliers. RST_META dit la catégorie et la fiabilité."""
    RST_META.clear(); RST_META['categorie'] = CAT_RST
    if SYNTH:
        RST_META.update(fiabilite='bonne', source='synthétique'); return {'13': 1, '83': 2, '66': 3, '11': 2, '34': 1, '2A': 1}
    # 1. zones et arrêtés en vigueur (GeoJSON VigiEau publié sur data.gouv.fr) : dates de début et de fin, type de zone, usages
    ds = get('https://www.data.gouv.fr/api/1/datasets/donnee-secheresse-vigieau/', timeout=60, essais=2, bavard=True)
    for res in (ds or {}).get('resources', []):
        t = norm(res.get('title', '')); u = res.get('url', '')
        if not ('zones' in t and 'vigueur' in t and u.split('?')[0].endswith('json')) or re.search(r'20\d\d', t): continue
        log('  vigieau (data.gouv) :', res.get('title'), u, 'modifié', res.get('last_modified'))
        g = get(u, timeout=180, essais=2)
        feats = (g or {}).get('features') or []
        if not feats: continue
        log('  vigieau : exemple de zone :', str({k: v for k, v in (feats[0].get('properties') or {}).items()})[:600])
        out, toutes, aep = {}, {}, {}
        c = dict(zones=len(feats), expirees=0, a_venir=0, sans_date=0, hors_categorie=0, retenues=0)
        for f in feats:
            pr = {k: _js(v) for k, v in (f.get('properties') or {}).items()}
            ar = pr.get('arreteRestriction') or pr.get('arrete') or {}
            if isinstance(ar, list): ar = ar[0] if ar else {}
            deb = _date(ar.get('dateDebut') or pr.get('dateDebut')); fin = _date(ar.get('dateFin') or pr.get('dateFin'))
            cd = pr.get('departement') or pr.get('code_departement') or pr.get('codeDepartement')
            if isinstance(cd, dict): cd = cd.get('code')                      # {'code': '91', 'nom': 'Essonne'}
            n = niv_r(pr.get('niveauGravite') or pr.get('niveau_gravite'))
            if not cd or not n: continue
            cd = str(cd).zfill(2) if str(cd).isdigit() else str(cd)
            if deb is None: c['sans_date'] += 1
            if deb and deb > AUJ: c['a_venir'] += 1; continue
            if fin and fin < AUJ: c['expirees'] += 1; continue
            toutes[cd] = max(toutes.get(cd, 0), n)
            rs = pr.get('restrictions') or []
            part = str(pr.get('type', '')).upper() == 'AEP' or any(isinstance(r, dict) and r.get('concerneParticulier') for r in rs)
            if not part: c['hors_categorie'] += 1; continue
            c['retenues'] += 1; out[cd] = max(out.get(cd, 0), n)
            if str(pr.get('type', '')).upper() == 'AEP': aep[cd] = max(aep.get(cd, 0), n)
            dd = DETAIL_RST.setdefault(cd, {'zones': 0, 'types': {}, 'fin': None, 'debut': None})
            dd['zones'] += 1; ty = f'{pr.get("type")}:{NOMR.get(n)}'; dd['types'][ty] = dd['types'].get(ty, 0) + 1
            if fin and (dd['fin'] is None or str(fin) > dd['fin']): dd['fin'] = str(fin)
            if deb and (dd['debut'] is None or str(deb) < dd['debut']): dd['debut'] = str(deb)
        bonne = c['sans_date'] <= .1 * c['zones']
        RST_META.update(source='VigiEau, zones et arrêtés en vigueur (data.gouv.fr)', mise_a_jour=res.get('last_modified'), comptes=c,
                        toutes_categories=len(toutes), eau_potable_seule={'departements': len(aep), 'crise': sum(1 for v in aep.values() if v == 4)},
                        fiabilite='bonne' if bonne else 'moyenne',
                        fiabilite_txt=None if bonne else f'{c["sans_date"]} zones sur {c["zones"]} n’ont pas de date d’arrêté : elles sont comptées comme en vigueur.')
        log('  restrictions : comptes', c, '; départements, toutes catégories :', len(toutes), '; particuliers / eau potable :', len(out))
        return out
    # 2. repli : l'API VigiEau par département (niveau maximal, sans dates ni détail des arrêtés : impossible d'écarter les arrêtés expirés)
    j = get('https://api.vigieau.gouv.fr/api/departements', timeout=60, essais=2, bavard=True)
    if isinstance(j, list) and j:
        log('  vigieau départements :', str(j[0])[:300])
        out = {}
        for d in j:
            cd = d.get('code') or d.get('codeDepartement') or d.get('departement')
            n = niv_r(d.get('niveauGraviteAepMax')) if 'niveauGraviteAepMax' in d else max([niv_r(d.get(k)) for k in ('niveauGraviteMax', 'niveauGravite') if k in d] or [0])
            if cd and n: out[str(cd).zfill(2) if str(cd).isdigit() else str(cd)] = n
        RST_META.update(source='API VigiEau par département', categorie='eau potable (niveau maximal des zones AEP)', fiabilite='faible',
                        fiabilite_txt='L’API VigiEau par département ne donne ni les dates des arrêtés ni le détail des usages : des arrêtés expirés peuvent être comptés.')
        return out
    log('  restrictions : aucune source lisible')
    return None

# ---------------------------------------------------------------- 5. tout le réseau : stations de France (Hub'Eau), de Suisse (OFEV) → tuiles st/<lat>_<lon>.json pour le « focus sur ma zone »
# Chaque passage lit seulement les mesures arrivées depuis le passage précédent (Hub'Eau temps réel, sans pas de temps : plusieurs stations par requête)
# et les ajoute aux séries horaires gardées en cache (50 heures). Une station sans mesure depuis 6 h est marquée « muette ».
NH = 50                                     # heures gardées par station
H0 = NOW.replace(minute=0, second=0, microsecond=0)   # heure pleine en cours (UTC) : dernière case des séries
def ih(t): return int((t - H0).total_seconds() // 3600) + NH - 1   # indice de l'heure de t dans une série qui finit à H0
def entite_fr(s):
    """article + nom de rivière : « l’Isère », « la Seine », « le Rhône » (d'après le libellé Hub'Eau « L'Isère à Grenoble »)"""
    m = re.match(r"^\s*(L[ae]s?\s|L['’]\s?)(.+?)\s+(?:à|au|aux|en|de)\s", s or '')
    return (m.group(1).strip().lower().replace("'", '’'), m.group(2).strip()) if m else (None, None)
def referentiel():
    """stations Hub'Eau en service (France, outre-mer compris) : {code: {n, r, l, la, lo, dep}} ; revu tous les 7 jours"""
    c = lit('reseau.json')
    if c and (NOW - dt.datetime.fromisoformat(c['le'])).days < 7 and len(c['st']) > 1000: return c['st']
    st = {}; page = 1
    while page <= 20:
        j = hub('referentiel/stations', dict(en_service='true', size=1000, page=page, format='json',
                fields='code_station,libelle_station,libelle_site,libelle_cours_eau,libelle_commune,code_departement,longitude_station,latitude_station,type_station'), timeout=90, essais=2, bavard=True)
        d = (j or {}).get('data') or []
        for s in d:
            lo, la = s.get('longitude_station'), s.get('latitude_station')
            if lo is None or la is None or 'etiage' in norm(s.get('libelle_station') or ''): continue
            st[s['code_station']] = dict(n=s.get('libelle_station') or s.get('libelle_site') or s['code_station'], r=s.get('libelle_cours_eau'),
                                         l=(s.get('libelle_commune') or '').title(), la=round(la, 5), lo=round(lo, 5), dep=s.get('code_departement'))
        if not j or not j.get('next') or not d: break
        page += 1
    log(f'  réseau : {len(st)} stations Hub’Eau en service')
    if len(st) > 1000: ecrit('reseau.json', dict(le=NOW.isoformat(), st=st))
    elif c: return c['st']
    return st
def series_cache():
    c = lit('series.json') or {}
    if not c.get('h0'): return dict(h0=H0.isoformat(), s={}, dern=None)
    dec = int((H0 - dt.datetime.fromisoformat(c['h0'])).total_seconds() // 3600)   # décaler les séries jusqu'à l'heure en cours
    if dec:
        for k, v in c['s'].items():
            for g in ('h', 'q'):
                a = v.get(g)
                if a: v[g] = (a[dec:] + [None] * min(dec, NH))[-NH:] if dec < NH else [None] * NH
        c['h0'] = H0.isoformat()
    return c
def obs_fenetre(grandeur, t0, t1, fin_budget):
    """toutes les mesures temps réel entre t0 et t1 (Hub'Eau observations_tr, sans pas de temps, pages suivies) : ({code: [(t, v)]}, complet)"""
    url = f'{HUB}/v2/hydrometrie/observations_tr'; out = {}
    p = dict(grandeur_hydro=grandeur, date_debut_obs=t0.strftime('%Y-%m-%dT%H:%M:%SZ'), date_fin_obs=t1.strftime('%Y-%m-%dT%H:%M:%SZ'), size=20000, fields='code_station,date_obs,resultat_obs')
    j = get(url, p, timeout=120, essais=2, bavard=True)
    if not j or 'data' not in j: return None, False
    while True:
        for o in j.get('data') or []:
            try: out.setdefault(o['code_station'], []).append((dt.datetime.fromisoformat(o['date_obs'].replace('Z', '+00:00')), float(o['resultat_obs']) / 1000.0))
            except Exception: pass
        nx = j.get('next')
        if not nx or not j.get('data'): return out, True
        if time.time() > fin_budget: return out, False
        j = get(nx, timeout=120, essais=2, bavard=True)
        if not j: return out, False
def obs_recentes(C, budget):
    """mesures H et Q des dernières heures, par fenêtres de 3 h lues en parallèle, des plus récentes aux plus anciennes ;
    une fenêtre lue en entier est notée (C['faites']) : les passages suivants complètent les trous jusqu'à 48 h"""
    from concurrent.futures import ThreadPoolExecutor
    fin = time.time() + budget; faites = set(C.get('faites') or [])
    h_fin = H0 + dt.timedelta(hours=1)
    fen = []
    for k in range(16):                                   # 16 fenêtres de 3 h = 48 h
        t1 = h_fin - dt.timedelta(hours=3 * k); t0 = t1 - dt.timedelta(hours=3)
        for g in ('H', 'Q'):
            cle = f'{g}{t0:%Y%m%d%H}'
            if k == 0 or cle not in faites: fen.append((g, t0, t1, cle))   # la fenêtre en cours est toujours relue
    res = {'H': {}, 'Q': {}}; lues = 0; ko = 0
    def tache(f):
        g, t0, t1, cle = f
        if time.time() > fin: return f, 'temps', False
        m, complet = obs_fenetre(g, t0, t1, fin)
        return f, m, complet
    with ThreadPoolExecutor(6) as ex:
        for f, m, complet in ex.map(tache, fen):
            g, t0, t1, cle = f
            if m == 'temps': continue
            if m is None: ko += 1; continue
            lues += 1
            for code, ms in m.items(): res[g].setdefault(code, []).extend(ms)
            if complet and t1 <= H0: faites.add(cle)
    lim = (H0 - dt.timedelta(hours=NH)).strftime('%Y%m%d%H')
    C['faites'] = sorted(c for c in faites if c[1:] >= lim)
    log(f'  observations : {lues} fenêtres de 3 h lues sur {len(fen)} ({ko} en échec), {sum(len(v) for v in res["H"].values())} hauteurs, {sum(len(v) for v in res["Q"].values())} débits, '
        f'{len(C["faites"])} fenêtres complètes en cache')
    return res if lues else None
def ajoute(series, code, g, mesures):
    """range des mesures dans la série horaire (moyenne par heure pleine, l'heure H contient les mesures de H à H+59 min)"""
    e = series.setdefault(code, {}); a = e.get(g) or [None] * NH
    par = {}
    for t, v in mesures:
        i = ih(t)
        if 0 <= i < NH: par.setdefault(i, []).append(v)
    for i, vs in par.items(): vs.sort(); a[i] = round(vs[len(vs) // 2], 3)   # médiane de l'heure : un relevé aberrant isolé ne fausse pas l'heure
    e[g] = a
    tm, vm = max(mesures)                       # dernière mesure (les mesures arrivent triées par heure)
    k = 't' if g == 'h' else 'tq'
    if not e.get(k) or tm.strftime('%Y-%m-%dT%H:%MZ') >= e[k]: e[k] = tm.strftime('%Y-%m-%dT%H:%MZ'); e[g + 'v'] = round(vm, 3)
def reseau_fr(budget):
    """séries horaires de toutes les stations Hub'Eau (cache mis à jour) ; None si Hub'Eau ne répond pas"""
    C = series_cache(); S = C['s']
    m = obs_recentes(C, budget); ok = m is not None
    for g in ('H', 'Q'):
        for code, ms in ((m or {}).get(g) or {}).items():
            if ms: ms.sort(); ajoute(S, code, g.lower(), ms)
    if ok: C['dern'] = NOW.isoformat()
    # stations sans mesure depuis 3 jours : on les oublie
    for k in [k for k, v in S.items() if (NOW - dt.datetime.fromisoformat(max(v.get('t') or '2000-01-01T00:00Z', v.get('tq') or '2000-01-01T00:00Z').replace('Z', '+00:00'))).days >= 3]: S.pop(k, None)
    ecrit('series.json', C)
    return S if ok else None

# ---- Vigicrues : fiche de chaque station (station de prévision ? crues historiques), revue tous les 30 jours, 400 stations par passage
def fiches_vigicrues(codes, budget, prioritaires=()):
    from concurrent.futures import ThreadPoolExecutor
    F = lit('vigicrues_stations.json', {}); fin = time.time() + budget; pri = set(prioritaires)
    a_voir = sorted([c for c in codes if c not in F or (NOW - dt.datetime.fromisoformat(F[c]['le'])).days > 30], key=lambda c: (c in F, c not in pri))[:900]
    def lire(c):
        if time.time() > fin: return c, 'temps'
        try:
            r = SES.get('https://www.vigicrues.gouv.fr/services/station.json/index.php', params=dict(CdStationHydro=c), timeout=(10, 20))
            return c, (r.json() if r.status_code == 200 else None)
        except Exception: return c, 'echec'
    n = ko = 0
    with ThreadPoolExecutor(4) as ex:
        for c, j in ex.map(lire, a_voir):
            if j in ('temps', 'echec'): ko += j == 'echec'; continue
            n += 1
            if not isinstance(j, dict) or j.get('error_msg') or not j.get('CdStationHydro'):
                F[c] = dict(le=NOW.isoformat(), vc=False); continue
            vc = j.get('VigilanceCrues') or {}
            ch = []
            for x in vc.get('CruesHistoriques') or []:
                try:
                    h = float(x.get('ValHauteur') or 0); q = float(x.get('ValDebit') or 0)
                    if h > 0 or q > 0: ch.append(dict(nom=x.get('LbUsuel'), h=round(h, 2) if h else None, q=round(q) if q else None))
                except Exception: pass
            F[c] = dict(le=NOW.isoformat(), vc=True, prev=bool(vc.get('StationPrevision')), ch=ch[:4], spc=(vc.get('PereBoitEntVigiCru') or {}).get('CdEntVigiCru'))
    log(f'  vigicrues : {n} fiches de stations lues ({ko} échecs réseau) ; en cache : {sum(1 for v in F.values() if v.get("vc"))} stations Vigicrues, {sum(1 for v in F.values() if v.get("prev"))} stations de prévision, {len(F)} stations vues')
    ecrit('vigicrues_stations.json', F)
    return F
def previsions(F, budget):
    """prévisions publiées par Vigicrues (stations de prévision seulement ; souvent vides hors épisode de crue) : {code: {h: [[t, min, moy, max]], prod}}"""
    out = {}; t0 = time.time(); vu = 0; ex = False
    for c, f in F.items():
        if not f.get('prev'): continue
        if time.time() - t0 > budget: log('  prévisions : temps écoulé'); break
        for g in ('H', 'Q'):
            j = get('https://www.vigicrues.gouv.fr/services/previsions.json/index.php', dict(CdStationHydro=c, GrdSimul=g, GrdSerie=g, FormatDate='iso'), timeout=20, essais=1)
            vu += 1
            sim = (j or {}).get('Simul') if isinstance(j, dict) else None
            pv = (sim or {}).get('Prevs') or []
            if not pv: continue
            if not ex: log('  prévisions : exemple', c, g, str(sim)[:600]); ex = True; brut('vc_prev_exemple', sim)
            L = []
            for x in pv:
                if not isinstance(x, dict): continue
                tk = next((k for k in x if k.lower().startswith('dt')), None)
                try:
                    t = dt.datetime.fromisoformat(str(x[tk]).replace('Z', '+00:00'))
                    if t.tzinfo is None: t = t.replace(tzinfo=dt.timezone.utc)
                except Exception: continue
                v = lambda m: next((float(x[k]) for k in x if m in k.lower() and x[k] not in (None, '')), None)
                L.append([t.strftime('%Y-%m-%dT%H:%MZ'), v('min'), v('moy'), v('max')])
            L = [l for l in sorted(L) if l[2] is not None or l[1] is not None]
            if L:
                p = out.setdefault(c, {}); p[g.lower()] = L[:60]
                dp = (sim or {}).get('DtProdSimul'); p['prod'] = dp if isinstance(dp, str) else (dp[0] if isinstance(dp, list) and dp and isinstance(dp[0], str) else None)
    log(f'  prévisions : {vu} demandes, {len(out)} stations avec une prévision publiée')
    return out

# ---- Suisse : Office fédéral de l'environnement (OFEV), données ouvertes LINDAS (dernière mesure de chaque station, degré de danger 1 à 5)
LINDAS = 'https://lindas.admin.ch/query'
def sparql(q, timeout=90):
    try:
        r = SES.post(LINDAS, data={'query': q}, headers={'Accept': 'application/sparql-results+json'}, timeout=(10, timeout))
        if r.status_code != 200: log(f'  lindas : {r.status_code} {r.text[:200]!r}'); return None
        return r.json()['results']['bindings']
    except Exception as e: log(f'  lindas : échec {str(e)[:200]}'); return None
def suisse():
    """{id: {n, r, l, la, lo, h (altitude du plan d'eau, m), q (m³/s), t, danger (1-5), lac}} ; None si aucune source ne répond.
    Valeurs et degré de danger : LINDAS (OFEV, officiel) ; si LINDAS ne répond pas : relais existenz.ch des mêmes mesures OFEV (sans degré de danger).
    Coordonnées et cours d'eau des stations : existenz.ch (métadonnées des stations OFEV), gardées 30 jours."""
    meta = lit('suisse_stations.json')
    if not meta or (NOW - dt.datetime.fromisoformat(meta['le'])).days > 30 or len(meta.get('st') or {}) < 100:
        ex = get('https://api.existenz.ch/apiv1/hydro/locations', timeout=60, essais=2) or {}
        M = {k: dict(_lat=(d.get('details') or {}).get('lat'), _lon=(d.get('details') or {}).get('lon'), _eau=(d.get('details') or {}).get('water-body-name'),
                     _lieu=(d.get('details') or {}).get('name'), _type=(d.get('details') or {}).get('water-body-type')) for k, d in (ex.get('payload') or {}).items()}
        if len(M) >= 100: meta = dict(le=NOW.isoformat(), st=M); ecrit('suisse_stations.json', meta)
    if not meta: log('  suisse : pas de liste des stations'); return None
    M = meta['st']; out = {}; src = 'OFEV (LINDAS)'
    def num(x):
        try: return float(x)
        except Exception: return None
    O = {}
    # requête ciblée sur les dimensions hydro (le filtre sur l'adresse de toutes les observations de LINDAS dépassait 90 s)
    obs = sparql('PREFIX h: <https://environment.ld.admin.ch/foen/hydro/dimension/> SELECT ?o ?station ?measurementTime ?waterLevel ?discharge ?dangerLevel WHERE { '
                 '?o h:station ?station ; h:measurementTime ?measurementTime . OPTIONAL { ?o h:waterLevel ?waterLevel } OPTIONAL { ?o h:discharge ?discharge } '
                 'OPTIONAL { ?o h:dangerLevel ?dangerLevel } }', 90)
    for b in obs or []:
        d = O.setdefault(b['o']['value'], {}); d['_lac'] = '/lake/' in b['o']['value']
        for k, v in b.items():
            if k != 'o': d[k] = v['value']
    if not O:
        j = get('https://api.existenz.ch/apiv1/hydro/latest', timeout=60, essais=2) or {}
        for x in j.get('payload') or []:
            d = O.setdefault('ex/' + str(x.get('loc')), {'station': str(x.get('loc'))})
            if x.get('par') == 'height': d['waterLevel'] = x.get('val')
            if x.get('par') == 'flow': d['discharge'] = x.get('val')
            if x.get('timestamp'): d['measurementTime'] = dt.datetime.fromtimestamp(int(x['timestamp']), dt.timezone.utc).isoformat()
        src = 'OFEV (relais existenz.ch)'
        if O: log(f'  suisse : LINDAS muet, {len(O)} stations lues sur le relais existenz.ch')
    for o, d in O.items():
        sid = (d.get('station') or '').rsplit('/', 1)[-1] or o.rsplit('/', 1)[-1]
        m = M.get(sid) or {}
        la, lo = num(m.get('_lat')), num(m.get('_lon'))
        if la is None or lo is None: continue
        try: t = dt.datetime.fromisoformat(str(d.get('measurementTime'))).astimezone(dt.timezone.utc)
        except Exception: continue
        e = out.setdefault('CH' + sid, dict(n=m.get('_lieu') or sid, r=m.get('_eau'), l=m.get('_lieu') or '', la=round(la, 5), lo=round(lo, 5), lac=d.get('_lac') or m.get('_type') == 'lake'))
        for k, cle in (('waterLevel', 'h'), ('discharge', 'q'), ('dangerLevel', 'danger')):
            v = num(d.get(k))
            if v is not None: e[cle] = int(v) if cle == 'danger' else round(v, 3)
        e['t'] = t
    SUISSE_SRC[0] = src
    log(f'  suisse : {len(out)} stations OFEV avec une mesure ({sum(1 for e in out.values() if e.get("danger", 0) >= 2)} en danger 2 ou plus) — {src}')
    return out or None
SUISSE_SRC = ['OFEV (LINDAS)']
def suisse_series(CH):
    """la source suisse ne donne que la dernière mesure : les séries sont faites des mesures gardées à chaque passage (environ toutes les 3 h)"""
    C = series_cache_ch = lit('series_ch.json') or {}
    S = C.setdefault('s', {})
    for k, e in CH.items():
        s = S.setdefault(k, {})
        for g in ('h', 'q'):
            if e.get(g) is None: continue
            pts = [p for p in s.get(g, []) if (NOW - dt.datetime.fromisoformat(p[0].replace('Z', '+00:00'))).total_seconds() < NH * 3600]
            tt = e['t'].strftime('%Y-%m-%dT%H:%MZ')
            if not pts or pts[-1][0] != tt: pts.append([tt, e[g]])
            s[g] = pts
    ecrit('series_ch.json', C)
    return S

# ---- rattachement de chaque station à un tronçon Vigicrues : la station est sur le tracé (moins de 1,5 km) ET le nom de sa rivière est dans le nom du tronçon
MOTS_VIDES = {'riviere', 'ruisseau', 'fleuve', 'canal', 'torrent', 'grand', 'grande', 'petit', 'petite', 'bras', 'rive', 'gauche', 'droite', 'amont', 'aval', 'moyenne', 'haute', 'basse', 'the'}
def mots_riviere(s):
    return {w for w in re.findall(r'[a-z]{3,}', norm(s or '')) if w not in MOTS_VIDES}
def rattache(stations, vig):
    """{code: code du tronçon} pour les stations françaises (et suisses en bord de tronçon)"""
    if not vig: return {}
    T = []
    for t in vig:
        segs = [np.array(l, dtype=float) for l in t['lignes'] if len(l) > 1]
        if not segs: continue
        a = np.concatenate(segs); T.append((t, segs, a[:, 0].min(), a[:, 0].max(), a[:, 1].min(), a[:, 1].max(), mots_riviere(t['nom'])))
    out = {}
    for code, s in stations.items():
        lo, la = s['lo'], s['la']; kx = math.cos(math.radians(la)); best = None
        for t, segs, x0, x1, y0, y1, mt in T:
            if lo < x0 - .03 or lo > x1 + .03 or la < y0 - .02 or la > y1 + .02: continue
            d = 1e9
            for g in segs:
                A = g[:-1]; B = g[1:]
                ax = (A[:, 0] - lo) * kx * 111.2; ay = (A[:, 1] - la) * 111.2; bx = (B[:, 0] - lo) * kx * 111.2; by = (B[:, 1] - la) * 111.2
                dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy + 1e-12
                u = np.clip(-(ax * dx + ay * dy) / L2, 0, 1); px, py = ax + u * dx, ay + u * dy
                d = min(d, float(np.sqrt(px * px + py * py).min()))
            nom_ok = bool(mots_riviere(s.get('r') or s.get('n')) & mt)
            if d <= 1.5 and nom_ok and (best is None or d < best[0]): best = (d, t.get('code') or t['nom'])
        if best: out[code] = best[1]
    log(f'  rattachement : {len(out)} stations sur un tronçon Vigicrues')
    return out

# ---- fond de carte des tuiles : départements, pays voisins, grandes rivières et lacs (Natural Earth, domaine public), simplifiés
def simplifie(pts, tol):
    """Douglas-Peucker sur une liste [[lon, lat]]"""
    if len(pts) < 3: return pts
    a = np.array(pts); keep = np.zeros(len(a), bool); keep[0] = keep[-1] = True; pile = [(0, len(a) - 1)]
    while pile:
        i, j = pile.pop()
        if j <= i + 1: continue
        p, q = a[i], a[j]; d = q - p; n = math.hypot(*d)
        if n < 1e-9: dist = np.hypot(a[i + 1:j, 0] - p[0], a[i + 1:j, 1] - p[1])   # anneau fermé (premier point = dernier) : distance au point
        else: dist = np.abs(d[0] * (a[i + 1:j, 1] - p[1]) - d[1] * (a[i + 1:j, 0] - p[0])) / n
        k = int(dist.argmax())
        if dist[k] > tol: keep[i + 1 + k] = True; pile += [(i, i + 1 + k), (i + 1 + k, j)]
    return [[round(x, 4), round(y, 4)] for x, y in a[keep].tolist()]
BOITE_FOND = (-6.5, 41.0, 11.0, 52.0)   # France métropolitaine et ses voisins
def ne(nom):
    """couche Natural Earth 10 m, découpée sur BOITE_FOND et simplifiée, gardée en cache"""
    c = lit(f'ne2_{nom}.json')
    if c is not None: return c
    if SYNTH: return []
    g = get(f'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_{nom}.geojson', timeout=240, essais=2, bavard=True)
    out = []
    x0, y0, x1, y1 = BOITE_FOND
    for f in (g or {}).get('features', []):
        geo = f.get('geometry') or {}; pr = f.get('properties') or {}
        t = geo.get('type'); cs = geo.get('coordinates') or []
        lignes = [cs] if t in ('LineString',) else cs if t == 'MultiLineString' else [r[0] for r in ([cs] if t == 'Polygon' else cs if t == 'MultiPolygon' else [])]
        for l in lignes:
            if not l: continue
            a = np.array(l)[:, :2]
            if a[:, 0].max() < x0 or a[:, 0].min() > x1 or a[:, 1].max() < y0 or a[:, 1].min() > y1: continue
            s = simplifie(a.tolist(), .004)
            if len(s) > 1: out.append(dict(n=pr.get('name_fr') or pr.get('name') or pr.get('NAME') or '', k=pr.get('ADM0_A3') or pr.get('featurecla') or '', p=s))
    if g is not None: ecrit(f'ne2_{nom}.json', out)
    log(f'  fond {nom} : {len(out)} tracés')
    return out
def coupe(lignes, b):
    """garde les tracés qui touchent la boîte b = (lo0, la0, lo1, la1)"""
    out = []
    for l in lignes:
        p = l['p'] if isinstance(l, dict) else l
        xs = [q[0] for q in p]; ys = [q[1] for q in p]
        if max(xs) >= b[0] and min(xs) <= b[2] and max(ys) >= b[1] and min(ys) <= b[3]: out.append(l)
    return out

def tendance(a, pas=6):
    """évolution sur les 6 dernières heures d'une série horaire (m) : dernière valeur connue moins la valeur 6 h avant"""
    idx = [i for i, v in enumerate(a or []) if v is not None]
    if not idx: return None
    i1 = idx[-1]; i0 = next((i for i in reversed(idx) if i <= i1 - pas), None)
    if i0 is None or i1 - i0 > pas + 3: return None
    return round(a[i1] - a[i0], 3)
def nettoie(a, der=None, saut=.5):
    """retire les pointes isolées d'une série horaire (relevé aberrant : un point loin de ses deux voisins, qui eux s'accordent) ;
    la dernière heure est comparée à la dernière mesure brute (der) ; renvoie une copie"""
    if not a: return a
    b = list(a); a = list(a); idx = [i for i, v in enumerate(b) if v is not None]
    for k in range(1, len(idx) - 1):
        p, i, n = b[idx[k - 1]], b[idx[k]], b[idx[k + 1]]
        if abs(i - p) > saut and abs(i - n) > saut and abs(p - n) < saut / 3: a[idx[k]] = None
    if len(idx) >= 2 and der is not None:
        i, p = idx[-1], b[idx[-2]]
        if abs(b[i] - p) > saut and abs(der - p) < saut / 3: a[i] = der
    return a
def oscillations(a, heures=24, bruit=.02):
    """nombre de demi-tours de la hauteur sur les dernières heures (marée, éclusées des barrages : 2 à 4 par jour ; vraie montée : 0 ou 1)"""
    v = [x for x in (a or [])[-heures:] if x is not None]
    d = [b - a_ for a_, b in zip(v, v[1:]) if abs(b - a_) > bruit]
    return sum(1 for x, y in zip(d, d[1:]) if (x > 0) != (y > 0))
MARIN = re.compile(r'oc[ée]an|\bmer\b|mar[ée]graphe|estuaire|gironde|\bport\b|pertuis|barrage de|retenue|\blac\b', re.I)   # marégraphes, retenues et lacs : hors du classement des montées
def mot_tendance(dh, dq_rel=None):
    if dh is None and dq_rel is None: return None
    if dh is not None:
        return 'monte' if dh >= .03 else 'baisse' if dh <= -.03 else 'stable'
    return 'monte' if dq_rel >= .05 else 'baisse' if dq_rel <= -.05 else 'stable'

def tuiles(ST, SER, CH, SCH, F, PREV, RAT, vig, deps):
    """écrit st/<lat>_<lon>.json (carré de 1° : stations, tronçons, fond de carte) ; renvoie la liste des stations (résumé) pour jour.json"""
    os.makedirs(os.path.join(OUT, 'st'), exist_ok=True)
    for f in os.listdir(os.path.join(OUT, 'st')): os.remove(os.path.join(OUT, 'st', f))
    niv_tr = {(t.get('code') or t['nom']): t for t in (vig or [])}
    par = {}; resume = []
    hq = lambda a: [None if v is None else round(v, 3) for v in a] if a else None
    for code, s in ST.items():
        e = SER.get(code)
        if not e or not (e.get('t') or e.get('tq')): continue
        tdern = max(e.get('t') or '', e.get('tq') or '')
        tm = dt.datetime.fromisoformat(tdern.replace('Z', '+00:00')); muet = (NOW - tm).total_seconds() > 6 * 3600
        h, q = nettoie(e.get('h'), e.get('hv')), nettoie(e.get('q'), e.get('qv'), saut=max(5, .5 * (e.get('qv') or 0)))
        dh6 = tendance(h); dh24 = tendance(h, 24)
        qs = [v for v in (q or []) if v is not None]; dq = tendance(q)
        dqr = (dq / qs[-1]) if (dq is not None and qs and qs[-1] > .05) else None
        f = F.get(code) or {}; tr = RAT.get(code); T = niv_tr.get(tr)
        x = dict(c=code, n=s['n'], r=s.get('r'), l=s.get('l'), la=s['la'], lo=s['lo'], p='FR', dep=s.get('dep'),
                 h=e.get('hv'), q=e.get('qv'), t=tdern, muet=muet or None,
                 dh6=dh6, dh24=dh24, ten=None if muet else mot_tendance(dh6, dqr), osc=oscillations(h) or None, marin=bool(MARIN.search(s['n'] or '')) or None,
                 hs=hq(h), qs=hq(q), tr=tr, niv=T['niv'] if T else None, vc=f.get('vc') or None, ch=f.get('ch') or None, prev=PREV.get(code))
        par.setdefault((math.floor(s['la']), math.floor(s['lo'])), []).append(x)
        if not muet and dh24 is not None: resume.append(x)
    for code, e in (CH or {}).items():
        s = SCH.get(code) or {}
        hh = [[p[0], p[1]] for p in s.get('h', [])]; qq = [[p[0], p[1]] for p in s.get('q', [])]
        muet = (NOW - e['t']).total_seconds() > 6 * 3600
        def dif(pts, heures):
            if len(pts) < 2: return None
            t1 = dt.datetime.fromisoformat(pts[-1][0].replace('Z', '+00:00'))
            av = [p for p in pts if (t1 - dt.datetime.fromisoformat(p[0].replace('Z', '+00:00'))).total_seconds() >= (heures - 1.5) * 3600]
            return round(pts[-1][1] - av[-1][1], 3) if av else None
        dh6 = dif(hh, 6); dh24 = dif(hh, 24)
        x = dict(c=code, n=e['n'], r=e.get('r'), l=e.get('l'), la=e['la'], lo=e['lo'], p='CH', lac=e.get('lac') or None,
                 h=e.get('h'), q=e.get('q'), t=e['t'].strftime('%Y-%m-%dT%H:%MZ'), muet=muet or None, alt=True,
                 dh6=dh6, dh24=dh24, ten=None if muet else mot_tendance(dh6), hp=hh or None, qp=qq or None, danger=e.get('danger'))
        par.setdefault((math.floor(e['la']), math.floor(e['lo'])), []).append(x)
    # fond de carte et tronçons, découpés sur la tuile élargie d'un demi-degré
    riv = ne('rivers_lake_centerlines') + ne('rivers_europe'); lacs = ne('lakes') + ne('lakes_europe'); pays = ne('admin_0_countries')
    depl = [dict(n=f['properties'].get('nom', ''), p=simplifie(poly[0], .003)) for f in (deps or {}).get('features', []) for poly in anneaux(f.get('geometry'))]
    trl = [dict(c=t.get('code') or t['nom'], n=t['nom'], v=t['niv'], p=simplifie(l, .002)) for t in (vig or []) for l in t['lignes'] if len(l) > 1]
    for (la0, lo0), L in par.items():
        b = (lo0 - .6, la0 - .45, lo0 + 1.6, la0 + 1.45)
        T = dict(maj=NOW.strftime('%Y-%m-%dT%H:%MZ'), h0=H0.strftime('%Y-%m-%dT%H:%MZ'), nh=NH, carre=[la0, lo0], s=L,
                 tr=coupe(trl, b), fond=dict(dep=coupe(depl, b), pays=coupe(pays, b), riv=coupe(riv, b), lacs=coupe(lacs, b)))
        ecrit(f'{la0}_{lo0}.json', T, os.path.join(OUT, 'st'))
    log(f'  tuiles : {len(par)} carrés, {sum(len(v) for v in par.values())} stations')
    return resume, sorted(f'{a}_{b}' for a, b in par)

# ---------------------------------------------------------------- textes
NIVN = {2: 'jaune', 3: 'orange', 4: 'rouge'}
def liste(xs):
    xs = list(dict.fromkeys(xs))
    return xs[0] if len(xs) == 1 else ', '.join(xs[:-1]) + ' et ' + xs[-1] if xs else ''
def textes(vig, riv, nap, rst, hier):
    une = None; neuf = []
    cpt = {n: sum(1 for t in (vig or []) if t['niv'] == n) for n in (1, 2, 3, 4)}
    fortes = sorted([t for t in (vig or []) if t['niv'] >= 3], key=lambda t: -t['niv'])
    def lieu_tr(t):
        pts = [p for l in t['lignes'] for p in l]; a = np.array(pts); return frac(float(a[:, 0].mean()), float(a[:, 1].mean()))
    montee = sorted([r for r in riv if r.get('h24') is not None], key=lambda r: -r['h24'])
    if fortes:
        n = fortes[0]['niv']; noms = [t['nom'] for t in fortes if t['niv'] == n]
        x, y = lieu_tr(fortes[0])
        une = dict(titre=f'Vigilance {NIVN[n]} crues : {liste(noms[:3])}' + (f' et {len(noms) - 3} autres tronçons' if len(noms) > 3 else ''),
                   texte=f'{len(noms)} tronçon{"s" if len(noms) > 1 else ""} de rivière en vigilance {NIVN[n]} en ce moment. ' + ('Des débordements importants sont possibles : suivez les consignes des autorités.' if n >= 3 else ''),
                   note=f'Vigilance {NIVN[n]}', x=x, y=y)
    elif montee and montee[0]['h24'] >= .5:
        r = montee[0]; une = dict(titre=f'{cap(de(r["art"], r["riviere"]))} monte de {fr(r["h24"])} m en 24 h à {r["ville"]}',
                                  texte=f'{cap(de(r["art"], r["riviere"]))} est à {fr(r["h"], 2)} m à {r["ville"]}' + (f', avec {r["mot"]} pour un mois de {MOIS[AUJ.month - 1]}.' if r.get('mot') else '.'),
                                  note=f'+{fr(r["h24"])} m en 24 h', x=r['x'], y=r['y'])
    if une is None and nap:
        bas = sum(1 for p in nap if p['cl'] in ('tres_bas', 'bas')); haut = sum(1 for p in nap if p['cl'] in ('haut', 'tres_haut')); n = len(nap)
        if bas / n >= .5: une = dict(titre=f'Plus de la moitié des nappes sont plus basses que d’habitude', texte=f'{bas} nappes suivies sur {n} sont basses ou très basses pour un mois de {MOIS[AUJ.month - 1]}.', note=None, x=None, y=None)
        elif haut / n >= .5: une = dict(titre=f'Les nappes sont bien remplies : {haut} sur {n} au-dessus d’habitude', texte='Les pluies des derniers mois ont rechargé les réserves souterraines.', note=None, x=None, y=None)
    if une is None:
        ja = cpt[2]
        une = dict(titre=('Rivières sous surveillance : ' + f'{ja} tronçon{"s" if ja > 1 else ""} en vigilance jaune') if ja else 'Rivières calmes : aucune vigilance crues en France' if vig is not None else 'Vigilance crues momentanément indisponible',
                   texte=(f'Les rivières à surveiller : {liste([t["nom"] for t in vig if t["niv"] == 2][:4])}.' if ja else 'Toutes les rivières suivies par Vigicrues sont en vert en ce moment.') if vig is not None else 'La carte de vigilance crues n’est pas disponible pour l’instant.',
                   note=None, x=None, y=None)
    # quoi de neuf depuis hier
    hv = {t['nom']: t['niv'] for t in ((hier or {}).get('vigilance') or {}).get('troncons', [])}
    for t in (sorted([t for t in (vig or []) if t['niv'] >= 2], key=lambda t: -t['niv']) if hier else []):
        av = hv.get(t['nom'], 1)
        if t['niv'] > av: neuf.append(dict(t=f'{t["nom"]} : passe en vigilance {NIVN[t["niv"]]}', x='Nouveau depuis hier', c='#%02X%02X%02X' % NIVC[t['niv']]))
    for nom, av in hv.items():
        if av >= 2 and nom not in {t['nom']: 1 for t in (vig or []) if t['niv'] >= 2} and vig is not None:
            neuf.append(dict(t=f'{nom} : retour au vert', x=f'Était en vigilance {NIVN[av]} hier', c='#3BB273'))
    for r in montee[:2]:
        if r['h24'] >= .3: neuf.append(dict(t=f'{cap(de(r["art"], r["riviere"]))} à {r["ville"]} : +{fr(r["h24"])} m en 24 h', x=f'{fr(r["h"], 2)} m en ce moment' + (f', {r["mot"]}' if r.get('mot') else ''), c='#2563C9'))
    baisse = sorted([r for r in riv if r.get('h24') is not None and r['h24'] <= -.3], key=lambda r: r['h24'])
    for r in baisse[:1]: neuf.append(dict(t=f'{cap(de(r["art"], r["riviere"]))} à {r["ville"]} : {fr(r["h24"])} m en 24 h', x='La décrue se poursuit', c='#3BB273'))
    hr = (hier or {}).get('restrictions') or {}
    if rst is not None and hr.get('departements') is not None:
        dn = len(rst) - hr['departements']
        if dn: neuf.append(dict(t=f'Restrictions d’eau : {len(rst)} départements' , x=f'{"+" if dn > 0 else "−"}{abs(dn)} depuis hier', c='#F08A3C' if dn > 0 else '#3BB273'))
    if not neuf: neuf.append(dict(t='Peu de changements depuis hier', x='Les rivières suivies évoluent peu', c='#9AA3B5'))
    return une, neuf[:4]
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

# ---------------------------------------------------------------- assemblage
def bloc(nom, f, *a):
    try: v = f(*a); log(f'{nom} : ok ({time.time() - T0:.0f} s)'); return v
    except Exception as e: log(f'{nom} : ERREUR {e}'); traceback.print_exc(); return None

def main():
    log('crues : début', NOW.isoformat(), '(synthétique)' if SYNTH else '')
    if BRUT and not SYNTH: bloc('sondes', sondes)
    deps = bloc('départements', departements)
    vig = bloc('vigilance crues', vigilance)
    # tout le réseau de mesure (focus sur la zone de la ville choisie)
    ST = bloc('réseau : stations', referentiel) or {}
    SER = bloc('réseau : mesures', reseau_fr, 330) if ST else None
    riv = bloc('rivières', rivieres, 240) or []
    RAT = bloc('rattachement aux tronçons', rattache, ST, vig) or {}
    F = bloc('vigicrues : fiches des stations', fiches_vigicrues, [c for c in (SER or {}) if c in ST], 100, RAT) or {}
    PREV = bloc('vigicrues : prévisions', previsions, F, 90) or {}
    CH = bloc('suisse', suisse)
    SCH = (bloc('suisse : séries', suisse_series, CH) or {}) if CH else {}
    nap = bloc('nappes', nappes, deps) if deps else None
    rst = bloc('restrictions', restrictions)
    res = bloc('tuiles', tuiles, ST, SER or {}, CH, SCH, F, PREV, RAT, vig, deps) or ([], [])
    jours = sorted(f for f in os.listdir(CACHE) if f.startswith('jour_') and f.endswith('.json'))
    hier_f = [f for f in jours if f < f'jour_{AUJ.isoformat()}.json']
    hier = lit(hier_f[-1]) if hier_f else None
    une, neuf = textes(vig, riv, nap, rst, hier)
    J = dict(date=AUJ.isoformat(), maj=NOW.strftime('%Y-%m-%dT%H:%MZ'), une=une, neuf=neuf, taille=list(taille(900)), taille_hd=list(taille(1800)), bbox=[LON0, LAT0, LON1, LAT1],
             proj='lon·cos(46,3°), lat (équirectangulaire corrigée)')
    # vigilance
    if vig is not None:
        cpt = {NOMV[n]: sum(1 for t in vig if t['niv'] == n) for n in (1, 2, 3, 4)}
        lig = sorted([(l, NIVC[t['niv']], 1.4 if t['niv'] == 1 else 3.4) for t in vig for l in t['lignes']], key=lambda z: z[2])
        pts = [(r_lo(r), r_la(r), (255, 255, 255), 4.2, (13, 27, 46)) for r in riv if r.get('h') is not None]
        for w, nom in ((900, 'vigilance.webp'), (1800, 'vigilance_hd.webp')):
            bloc('carte ' + nom, lambda: sauve(carte(w, deps, lignes=lig, points=pts), nom))
        # même carte sans les grandes stations : la page les redessine elle-même (en vecteur, nettes au zoom), seulement si on active les repères
        for w, nom in ((900, 'vigilance_nu.webp'), (1800, 'vigilance_nu_hd.webp')):
            bloc('carte ' + nom, lambda: sauve(carte(w, deps, lignes=lig), nom))
        maxn = max([t['niv'] for t in vig] or [1])
        J['vigilance'] = dict(carte='vigilance.webp', carte_hd='vigilance_hd.webp', carte_nu='vigilance_nu.webp', carte_nu_hd='vigilance_nu_hd.webp', compte=cpt, niveau_max=NOMV[maxn], vert='#%02X%02X%02X' % NIVC[1],
                              troncons=[dict(nom=t['nom'], niv=t['niv'], couleur=NOMV[t['niv']], x=centre_tr(t)[0], y=centre_tr(t)[1]) for t in sorted(vig, key=lambda t: -t['niv']) if t['niv'] >= 2],
                              phrase=phrase_vig(cpt), maj=VIG_META.get('maj'), reprise=VIG_META.get('reprise'))
        for t, d in zip([t for t in sorted(vig, key=lambda t: -t['niv']) if t['niv'] >= 2], J['vigilance']['troncons']): d['code'] = t.get('code')
    else: J['vigilance'] = None
    J['rivieres'] = riv or None
    # le réseau : rivières qui montent le plus (toutes stations françaises suivies), état des sources, zones couvertes
    resume, zones = res
    # stations qui montent le plus : sans les marégraphes ni les stations qui font des allers-retours (marée, éclusées des barrages) : au plus 1 demi-tour en 24 h
    fr_ = [x for x in resume if x['p'] == 'FR' and x.get('h') is not None and x.get('dh24') is not None and not x.get('marin') and (x.get('osc') or 0) <= 1 and (x.get('dh6') or 0) >= 0]
    def monte(cle):   # les 12 plus fortes hausses sur 24 h (dh24) ou sur 6 h (dh6), avec leur courbe de 50 h (hs, mêmes heures que les tuiles : h0)
        vus = set(); L = [x for x in sorted((x for x in fr_ if (x.get(cle) or 0) > 0 and LON0 <= x['lo'] <= LON1 and LAT0 <= x['la'] <= LAT1), key=lambda x: -x[cle])
                          if not ((x.get('r'), x.get('l')) in vus or vus.add((x.get('r'), x.get('l'))))]   # une station par rivière et par commune
        return [dict(c=x['c'], n=x['n'], r=x.get('r'), l=x.get('l'), la=x['la'], lo=x['lo'], x=frac(x['lo'], x['la'])[0], y=frac(x['lo'], x['la'])[1], h=x['h'], q=x.get('q'), t=x.get('t'),
                     dh24=x['dh24'], dh6=x.get('dh6'), ten=x.get('ten'), niv=x.get('niv'), dep=x.get('dep'), hs=x.get('hs')) for x in L[:12]]
    J['montees'] = monte('dh24') if fr_ else None
    J['montees6'] = monte('dh6') if fr_ else None
    # grandes rivières : position, tendance et variation sur 6 h de leur station (carte de France de la page)
    RES = {x['c']: x for x in resume}
    for r in riv or []:
        x = RES.get(r.get('code'))
        if x: r.update(la=x['la'], lo=x['lo'], dh6=x.get('dh6'), ten=x.get('ten'))
    nfr = sum(1 for v in (SER or {}).values() if v.get('t') or v.get('tq'))
    J['etat'] = dict(vigicrues=dict(ok=vig is not None, maj=VIG_META.get('maj'), reprise=VIG_META.get('reprise')),
                     hubeau=dict(ok=SER is not None, stations=nfr), ofev=dict(ok=CH is not None, stations=len(CH or {}), source=SUISSE_SRC[0] if CH else None),
                     previsions=dict(stations=len(PREV), stations_prevision=sum(1 for f in F.values() if f.get('prev'))))
    J['zones'] = zones
    J['couverture'] = dict(texte='Mesures des rivières : France métropolitaine, Corse et départements d’outre-mer (Hub’Eau), Suisse (OFEV). Vigilance crues : France métropolitaine et Corse (Vigicrues). '
                                 'Pas encore de données pour la Belgique, le Luxembourg, le Québec ni les autres pays francophones.',
                           pays=['France', 'Suisse'], vigilance=['France métropolitaine', 'Corse'])
    # nappes
    if nap:
        n = len(nap); parts = {k: sum(1 for p in nap if p['cl'] == k) for k, _, _ in CLASSES}
        pts = [(p['lo'], p['la'], dict((k, c) for k, _, c in CLASSES)[p['cl']], 7, (13, 27, 46)) for p in nap]
        for w, nom in ((900, 'nappes.webp'), (1800, 'nappes_hd.webp')): bloc('carte ' + nom, lambda: sauve(carte(w, deps, points=pts), nom))
        bas = parts['tres_bas'] + parts['bas']; haut = parts['haut'] + parts['tres_haut']
        J['nappes'] = dict(n=n, parts=parts, carte='nappes.webp', carte_hd='nappes_hd.webp', libelles={k: l for k, l, _ in CLASSES},
                           couleurs={k: '#%02X%02X%02X' % c for k, _, c in CLASSES},
                           points=[dict(dep=p['dep'], x=frac(p['lo'], p['la'])[0], y=frac(p['lo'], p['la'])[1], cl=p['cl'], p=p['p']) for p in nap],
                           phrase=(f'{bas} nappes sur {n} sont plus basses que d’habitude pour la saison, {haut} plus hautes.' if bas >= haut else f'{haut} nappes sur {n} sont plus hautes que d’habitude pour la saison, {bas} plus basses.'))
    else: J['nappes'] = None
    # restrictions
    if rst is not None:
        rem = {cd: COLR[n] for cd, n in rst.items() if n in COLR}
        for w, nom in ((900, 'restrictions.webp'), (1800, 'restrictions_hd.webp')): bloc('carte ' + nom, lambda: sauve(carte(w, deps, remplir=rem), nom))
        pn = {NOMR[k]: sum(1 for v in rst.values() if v == k) for k in (1, 2, 3, 4)}
        M = RST_META; cat = M.get('categorie', CAT_RST)
        ph = (f'{len(rst)} département{"s" if len(rst) > 1 else ""} {"ont" if len(rst) > 1 else "a"} des restrictions d’eau en vigueur aujourd’hui ({cat})' + (f', dont {pn["crise"]} en crise.' if pn['crise'] else '.')) if rst else f'Aucune restriction d’eau en vigueur aujourd’hui en France ({cat}).'
        if M.get('fiabilite') != 'bonne' and M.get('fiabilite_txt'): ph += ' Donnée approximative : ' + M['fiabilite_txt']
        # contrôle : départements avec restriction alors que la nappe suivie y est haute
        nh = sorted(p['dep'] for p in (nap or []) if p['cl'] in ('haut', 'tres_haut') and rst.get(p['dep'], 0) >= 3)
        if nh:
            nd = {f['properties']['code']: f['properties'].get('nom', f['properties']['code']) for f in (deps or {}).get('features', [])}
            ph += f' À noter : {liste([nd.get(c, c) for c in nh])} gard{"ent" if len(nh) > 1 else "e"} des arrêtés d’alerte renforcée ou de crise alors que la nappe suivie y est haute (les arrêtés couvrent aussi les rivières, et durent souvent jusqu’à leur date de fin).'
        J['restrictions'] = dict(departements=len(rst), par_niveau=pn, carte='restrictions.webp', carte_hd='restrictions_hd.webp', liste=rst,
                                 couleurs={NOMR[k]: '#%02X%02X%02X' % c for k, c in COLR.items()},
                                 categorie=cat, fiabilite=M.get('fiabilite'), fiabilite_txt=M.get('fiabilite_txt'), source=M.get('source'),
                                 mise_a_jour=M.get('mise_a_jour'), filtrage=M.get('comptes'), toutes_categories=M.get('toutes_categories'), eau_potable_seule=M.get('eau_potable_seule'),
                                 nappe_haute_et_restriction_forte=nh, phrase=ph)
        for cd in ('09', '49', '35', '75'):
            log(f'  contrôle {cd} : restriction {NOMR.get(rst.get(cd), "aucune")}, nappe', next((p['cl'] for p in (nap or []) if p['dep'] == cd), 'non suivie'), DETAIL_RST.get(cd))
    else: J['restrictions'] = None
    J['sources'] = ('Vigilance crues, prévisions et crues historiques : Vigicrues (ministère de la Transition écologique, SCHAPI). Hauteurs et débits : Hub’Eau Hydrométrie (SCHAPI, réseau des DREAL). '
                    'Suisse : Office fédéral de l’environnement OFEV (données hydrologiques, LINDAS). Fond des cartes de zone : Natural Earth. '
                    'Nappes : Hub’Eau Piézométrie (ADES, BRGM) — une station de longue durée par département, comparée aux mêmes mois depuis 1990. '
                    'Restrictions d’eau : VigiEau. Départements : france-geojson (IGN, Insee). « D’habitude » = médiane des débits mensuels connus pour ce mois.')
    ecrit('jour.json', J, OUT); ecrit(f'jour_{AUJ.isoformat()}.json', J)
    for f in jours[:-4]:
        try: os.remove(os.path.join(CACHE, f))
        except Exception: pass
    log('titre du jour :', une['titre'])
    log(f'crues : fini en {time.time() - T0:.0f} s')

NOMV = {1: 'vert', 2: 'jaune', 3: 'orange', 4: 'rouge'}
def r_lo(r): return LON0 + r['x'] * WU / KX
def r_la(r): return LAT1 - r['y'] * HU
def centre_tr(t):
    a = np.array([p for l in t['lignes'] for p in l]); return frac(float(a[:, 0].mean()), float(a[:, 1].mean()))
def phrase_vig(c):
    if c['rouge']: return f'{c["rouge"]} tronçon{"s" if c["rouge"] > 1 else ""} en vigilance rouge : danger de crue majeure.'
    if c['orange']: return f'{c["orange"]} tronçon{"s" if c["orange"] > 1 else ""} en vigilance orange, {c["jaune"]} en jaune.'
    if c['jaune']: return f'{c["jaune"]} tronçon{"s" if c["jaune"] > 1 else ""} en vigilance jaune, le reste en vert.'
    return 'Toutes les rivières suivies sont en vert.'

if __name__ == '__main__':
    main()
