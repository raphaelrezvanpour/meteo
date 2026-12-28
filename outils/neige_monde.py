"""Compléments de la page Enneigement, appelés par outils/neige.py (chacun facultatif : une source en panne n'empêche rien d'autre).

  - sud(...)        : hémisphère Sud d'après NOAA GMASI (Global Multisensor Automated Snow/Ice, 2 km, quotidien, satellites AVHRR et
                      micro-ondes ; domaine public), carte polaire et surface enneigée des terres hors Antarctique ;
  - montagnes(...)  : hauteurs de neige mesurées en montagne : Météo-France (bra.json : bulletins d'avalanche par massif et stations,
                      repris de la branche satpi), SLF (stations IMIS et parcelles d'observation en Suisse, CC BY 4.0),
                      Environnement et Changement climatique Canada (relevés climatologiques quotidiens du Québec et du Nouveau-Brunswick,
                      Licence du gouvernement ouvert – Canada). Pour Météo-France, le calcul garde chaque jour une copie (cache/hist_*.json)
                      pour l'évolution sur 7 jours ;
  - grille(...)     : la carte IMS du jour autour des pays francophones (Europe de l'Ouest, Québec et Acadie, Maghreb), case par case,
                      pour dire « neige au sol ou non » autour de la ville choisie.
Rien n'est inventé : une valeur absente reste absente (null) et l'erreur est notée dans `erreurs`."""
import base64, datetime as dt, glob, json, math, os, time, traceback
import numpy as np

UA = {'User-Agent': 'Embellie-neige (github.com/raphaelrezvanpour/meteo)'}


_ECMWF = ['https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com', 'https://data.ecmwf.int/forecasts']   # IFS ouvert : copie AWS d'abord, puis ECMWF
_LIMITE = [None]   # heure (time.time()) au-delà de laquelle on ne télécharge plus rien (neige fraîche : temps maximal, pour ne jamais bloquer le reste du calcul)
def _get(url, log, timeout=90, essais=3, **kw):
    import requests
    err = None
    if _LIMITE[0] and time.time() > _LIMITE[0]: return None
    if _LIMITE[0]: timeout = max(5, min(timeout, _LIMITE[0] - time.time() + 5))
    for i in range(essais):
        if i and _LIMITE[0] and time.time() > _LIMITE[0]: break
        try:
            h = {**UA, **(kw.get('headers') or {})}; k2 = {k: v for k, v in kw.items() if k != 'headers'}
            r = requests.get(url, timeout=timeout, headers=h, **k2)
            if r.status_code in (200, 206): return r
            err = f'HTTP {r.status_code}'
            if r.status_code in (400, 403, 404): break
        except Exception as e: err = repr(e)[:200]
        time.sleep(2 + 3 * i)
    log('  ', url[:140], ':', err)
    return None


# ====================================================================== montagnes : hauteurs de neige mesurées
def _hist(path, cle, valeur, garde=10):
    """historique {jour: valeur} gardé dans le cache (garde jours)"""
    H = {}
    if os.path.exists(path):
        try: H = json.load(open(path))
        except Exception: H = {}
    if valeur is not None: H[cle] = valeur
    for k in sorted(H)[:-garde]: del H[k]
    json.dump(H, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))
    return H


def montagnes(CACHE, log, aujourdhui):
    o = dict(maj=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), stations=[], massifs=[], erreurs=[], sources={})
    jours = [(aujourdhui - dt.timedelta(days=k)).isoformat() for k in range(7, -1, -1)]   # 8 jours, du plus ancien à aujourd'hui
    # ---- Météo-France : bulletins d'avalanche (enneigement par massif) et stations (hauteur de neige horaire), via bra.json de la branche satpi
    try:
        r = _get('https://raw.githubusercontent.com/raphaelrezvanpour/meteo/satpi/bra.json', log, 60)
        B = r.json() if r is not None else None
        if not B or not isinstance(B.get('massifs'), list): raise RuntimeError('bra.json illisible')
        _D2C['bra'] = B   # repris par carte_france (épaisseur calée sur l'enneigement des bulletins, massif par massif)
        t = B.get('t'); log('Météo-France (bra.json) :', t, len(B['massifs']), 'massifs,', len(B.get('mesures') or []), 'stations')
        # massifs : enneigement du dernier bulletin, gardé par date du bulletin (évolution sur 7 jours)
        HB = _hist(os.path.join(CACHE, 'hist_bra.json'), None, None)
        for m in B['massifs']:
            e = m.get('enn')
            if not e or not e.get('date'): continue
            HB.setdefault(e['date'][:10], {})[str(m['c'])] = [e.get('nord'), e.get('sud'), e.get('niv')]
        for k in sorted(HB)[:-10]: del HB[k]
        json.dump(HB, open(os.path.join(CACHE, 'hist_bra.json'), 'w'), separators=(',', ':'))
        for m in B['massifs']:
            c = str(m['c']); h = [[d] + HB[d][c] for d in sorted(HB) if c in HB[d]]
            o['massifs'].append(dict(c=m['c'], n=m.get('n'), reg=m.get('reg'), la=m.get('la'), lo=m.get('lo'), h=h[-8:]))
        # stations : dernière mesure (moins de 6 h dans bra.json) et celle de 24 h avant ; une copie par jour pour la série de 7 jours
        HM = _hist(os.path.join(CACHE, 'hist_mf.json'), aujourdhui.isoformat(), {x[0]: x[4] for x in (B.get('mesures') or []) if x[4] is not None})
        hier = (aujourdhui - dt.timedelta(days=1)).isoformat()
        for x in B.get('mesures') or []:
            nom, la, lo, z, cm, iso, cm24 = x[:7]
            if cm is None: continue
            serie = [HM.get(d, {}).get(nom) for d in jours]
            if serie[-2] is None and cm24 is not None: serie[-2] = cm24   # la veille : mesure de 24 h avant, donnée par bra.json
            o['stations'].append(dict(n=nom, la=la, lo=lo, z=z, p='FR', src='mf', t=iso, hs=cm, h=serie))
        o['sources']['mf'] = t
    except Exception as e: o['erreurs'].append('mf'); log('Météo-France : échec', repr(e)[:200])
    # ---- SLF (Suisse) : stations automatiques IMIS et parcelles d'observation, hauteur de neige journalière sur 7 jours
    try:
        A = 'https://measurement-api.slf.ch/public/api'
        r = _get(f'{A}/imis/stations', log, 60); S = {x['code']: x for x in (r.json() if r is not None else [])}
        r = _get(f'{A}/imis/daily-snow', log, 120, params={'period_in_days': 7}); D = r.json() if r is not None else []
        log('SLF IMIS :', len(S), 'stations,', len(D), 'mesures journalières ; exemple', D[:1], list(S.values())[:1])
        par = {}
        for x in D:
            if x.get('HS') is None or not x.get('measure_date'): continue
            par.setdefault(x['station_code'], {})[x['measure_date'][:10]] = (x['HS'], x.get('HN_1D'), x['measure_date'])
        n0 = len(o['stations'])
        for k, v in par.items():
            s = S.get(k)
            if not s or s.get('lat') is None or 'test' in (s.get('label') or '').lower(): continue
            last = max(v); serie = [round(v[d][0]) if d in v and v[d][0] is not None else None for d in jours]
            o['stations'].append(dict(n=s.get('label') or k, la=round(s['lat'], 4), lo=round(s['lon'], 4), z=s.get('elevation'), p=s.get('country_code') or 'CH', src='slf',
                                      t=v[last][2], hs=round(v[last][0]), hn=v[last][1], h=serie))
        # parcelles d'observation (relevé manuel chaque matin, souvent dans les villages) : 7 jours par station
        r = _get(f'{A}/study-plot/stations', log, 60); P = r.json() if r is not None else []
        nb = 0
        for s in P:
            if s.get('lat') is None: continue
            r = _get(f"{A}/study-plot/station/{s['code']}/measurements", log, 60, essais=1, params={'period_in_days': 7})
            time.sleep(.25)
            if r is None: continue
            v = {}
            for x in r.json():
                if x.get('HS') is not None and x.get('measure_date'): v[x['measure_date'][:10]] = (x['HS'], x.get('HN_1D'), x['measure_date'])
            if not v: continue
            last = max(v); nb += 1
            o['stations'].append(dict(n=s.get('label') or s['code'], la=round(s['lat'], 4), lo=round(s['lon'], 4), z=s.get('elevation'), p=s.get('country_code') or 'CH', src='slf', man=1,
                                      t=v[last][2], hs=round(v[last][0]), hn=v[last][1], h=[round(v[d][0]) if d in v and v[d][0] is not None else None for d in jours]))
        log('SLF :', len(o['stations']) - n0, 'stations gardées (dont', nb, 'parcelles d’observation)')
        if len(o['stations']) == n0: raise RuntimeError('aucune mesure')
        o['sources']['slf'] = o['maj']
    except Exception as e: o['erreurs'].append('slf'); log('SLF : échec', repr(e)[:200])
    # ---- Environnement et Changement climatique Canada : neige au sol des relevés quotidiens (Québec, Nouveau-Brunswick)
    try:
        A = 'https://api.weather.gc.ca/collections'
        Z = {}
        # altitude des stations : collection climate-stations, filtrée par rectangle (Québec et Nouveau-Brunswick)
        r = _get(f'{A}/climate-stations/items', log, 120, params={'f': 'json', 'bbox': '-80,44,-57,63', 'limit': 10000})
        F0 = (r.json().get('features') or []) if r is not None else []
        if F0: log('ECCC stations : exemple de propriétés', sorted((F0[0].get('properties') or {}).keys())[:40])
        for f in F0:
            p = f.get('properties') or {}
            k = p.get('CLIMATE_IDENTIFIER') or p.get('CLIMATE_ID')
            if k: Z[k] = p.get('ELEVATION') if p.get('ELEVATION') not in (None, '') else p.get('ELEVATION_M')
        log('ECCC : altitude connue pour', sum(v not in (None, '') for v in Z.values()), 'stations sur', len(Z))
        n0 = len(o['stations']); par = {}
        for pr in ('QC', 'NB'):
            r = _get(f'{A}/climate-daily/items', log, 180, params={'f': 'json', 'PROVINCE_CODE': pr, 'datetime': f'{jours[0]}/{jours[-1]}', 'limit': 10000,
                                                                   'properties': 'STATION_NAME,CLIMATE_IDENTIFIER,LOCAL_DATE,SNOW_ON_GROUND'})
            F = (r.json().get('features') or []) if r is not None else []
            log('ECCC', pr, ':', len(F), 'relevés ; exemple', F[:1])
            for f in F:
                p = f.get('properties') or {}; g = (f.get('geometry') or {}).get('coordinates')
                if p.get('SNOW_ON_GROUND') is None or not g: continue
                q = par.setdefault(p['CLIMATE_IDENTIFIER'], dict(n=p.get('STATION_NAME'), la=g[1], lo=g[0], v={}))
                q['v'][str(p['LOCAL_DATE'])[:10]] = p['SNOW_ON_GROUND']
        for k, q in par.items():
            last = max(q['v']); z = Z.get(k)
            o['stations'].append(dict(n=(q['n'] or k).title(), la=round(q['la'], 4), lo=round(q['lo'], 4), z=round(float(z)) if z not in (None, '') else None, p='CA', src='eccc',
                                      t=last, hs=round(q['v'][last]), h=[round(q['v'][d]) if d in q['v'] else None for d in jours]))
        log('ECCC :', len(o['stations']) - n0, 'stations avec la neige au sol')
        if len(o['stations']) == n0: raise RuntimeError('aucune mesure')
        o['sources']['eccc'] = o['maj']
    except Exception as e: o['erreurs'].append('eccc'); log('ECCC : échec', repr(e)[:200])
    o['jours'] = jours
    return o


# ====================================================================== grille IMS autour des pays francophones (ville choisie)
BOITES = [('europe', 35.0, 56.0, -6.0, 17.5), ('quebec', 42.5, 60.0, -80.0, -57.0), ('maghreb', 27.5, 38.0, -10.0, 12.0)]


def grille(G, a0, FREQ, CACHE, d0, fwd, log):
    """pour chaque boîte : cases IMS [r0, r1) × [c0, c1) ; un octet par case = classe IMS du jour (0 hors zone, 1 mer, 2 terre, 3 glace de mer, 4 neige)
    + 8 × nombre de jours enneigés sur les 7 derniers (0-7) + 64 si la case est d'habitude enneigée ce jour-là (au moins une année sur deux, 1998 → an dernier)"""
    masques = []
    for k in range(7):
        p = os.path.join(CACHE, 'masques', f'{d0 - dt.timedelta(days=k):%Y%m%d}.npz')
        if os.path.exists(p):
            z = np.load(p); masques.append(np.unpackbits(z['b'])[:a0.size].reshape(a0.shape).astype(np.uint8))
    nj = np.sum(masques, axis=0).astype(np.uint8) if masques else np.zeros(a0.shape, np.uint8)
    hab = (FREQ >= .5).astype(np.uint8) if FREQ is not None else np.zeros(a0.shape, np.uint8)
    o = dict(grille=G.d(), jours=len(masques), boites=[])
    for nom, la0, la1, lo0, lo1 in BOITES:
        la, lo = np.meshgrid(np.linspace(la0, la1, 60), np.linspace(lo0, lo1, 60))
        r, c = G.rc(*fwd(la, lo, G.lon0))
        r0, r1 = max(0, int(np.floor(r.min())) - 1), min(a0.shape[0], int(np.ceil(r.max())) + 2)
        c0, c1 = max(0, int(np.floor(c.min())) - 1), min(a0.shape[1], int(np.ceil(c.max())) + 2)
        b = (a0[r0:r1, c0:c1].astype(np.uint8) | (nj[r0:r1, c0:c1] << 3) | (hab[r0:r1, c0:c1] << 6)).astype(np.uint8)
        o['boites'].append(dict(id=nom, r0=r0, c0=c0, nr=r1 - r0, nc=c1 - c0, b=base64.b64encode(b.tobytes()).decode()))
    log('grille IMS :', [(x['id'], x['nr'], x['nc']) for x in o['boites']], '; masques', len(masques), 'jours')
    return o


# ====================================================================== hémisphère Sud : NOAA GMASI 2 km
GMASI = 'https://coastwatch.noaa.gov/pub/smcd/emb/snow/gmasi_enterprise_2km_operational'
REG_SUD = [('andes', 'Andes et Patagonie', -60, -10, -82, -34), ('afrique', 'Afrique australe', -36, -15, 10, 42),
           ('australie', 'Australie', -45, -10, 112, 155), ('nz', 'Nouvelle-Zélande', -48, -33, 165, 179.99)]
# carte polaire du Sud : l'Australie en haut, l'Afrique à gauche, l'Amérique du Sud en bas (loin du titre posé en haut à gauche) ; bord du carré à l'équateur au milieu des côtés (neiges des Andes du Pérou et de l'Équateur comprises)
LON_SUD, BORD_SUD = 120.0, 0.5
R_T, LATS = 6371.228, math.radians(60.0)
def _rho(lat): return R_T * (1 + math.sin(LATS)) * np.tan(np.pi / 4 - np.radians(np.abs(lat)) / 2)
def _lat(rho): return -np.degrees(np.pi / 2 - 2 * np.arctan(rho / (R_T * (1 + math.sin(LATS)))))
def pos_sud(la, lo):
    """position (en % de l'image carrée) d'un point de l'hémisphère Sud"""
    hs = _rho(BORD_SUD); r = _rho(la); t = np.radians(lo - LON_SUD)
    return round(float((r * np.sin(t) + hs) / (2 * hs) * 100), 1), round(float((hs - r * np.cos(t)) / (2 * hs) * 100), 1)
ETIQ_SUD = {'Antarctique': (-80, 40, 'terre'), 'Andes': (-30, -70, 'terre'), 'Pérou': (-10, -75.5, 'terre'), 'Patagonie': (-47, -70, 'terre'), 'Afrique australe': (-27, 26, 'terre'),
            'Madagascar': (-19, 46.5, 'terre'), 'La Réunion': (-21.1, 55.5, 'terre'), 'Kerguelen': (-49.3, 69.5, 'terre'), 'Australie': (-25, 134, 'terre'),
            'Nouvelle-Zélande': (-43.5, 171, 'terre'), 'Nouvelle-Calédonie': (-21.3, 165.5, 'terre'), 'Pôle Sud': (-90, 0, 'pole')}
def rendu_sud(n, A, neige, glace, eau):
    from PIL import Image, ImageDraw
    hs = _rho(BORD_SUD); t = (np.arange(n) + .5) / n * 2 * hs - hs; X, Y = np.meshgrid(t, -t)
    la = _lat(np.hypot(X, Y)); lo = (LON_SUD + np.degrees(np.arctan2(X, Y)) + 180) % 360 - 180
    N, M = A.shape; ri = np.clip(((90 - la) / (180.0 / N)).astype(int), 0, N - 1); ci = np.clip(((lo + 180) / (360.0 / M)).astype(int), 0, M - 1)
    v = A[ri, ci]
    rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
    img = np.empty((n, n, 3)); img[:] = rgb('#33415C')
    img[np.isin(v, eau)] = rgb('#0F2342')
    img[np.isin(v, glace)] = rgb('#0F2342') * .55 + rgb('#7F9BC2') * .45
    img[np.isin(v, neige)] = rgb('#F4F8FC')
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).convert('RGBA')
    ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); dg = ImageDraw.Draw(ov); sc = n / (2 * hs); m = n / 2; wl = max(1, round(n / 700)); col = (200, 214, 235, 46)
    for L in (15, 30, 45, 60, 75):
        rr = float(_rho(L)) * sc; dg.ellipse([m - rr, m - rr, m + rr, m + rr], outline=col, width=wl)
    for M_ in range(0, 360, 30):
        a = math.radians(M_ - LON_SUD); r1, r2 = float(_rho(84)) * sc, float(_rho(5)) * sc
        dg.line([(m + r1 * math.sin(a), m - r1 * math.cos(a)), (m + r2 * math.sin(a), m - r2 * math.cos(a))], fill=col, width=wl)
    return Image.alpha_composite(im, ov).convert('RGB')


def _gmasi_jour(d, log):
    import re
    base = f'{GMASI}/{d.year}/'
    if not hasattr(_gmasi_jour, 'L'): _gmasi_jour.L = {}
    if base not in _gmasi_jour.L:
        r = _get(base, log, 90)
        _gmasi_jour.L[base] = sorted(set(re.findall(r'href="(GMASI-Snowice-2km_[^"]+\.nc)"', r.text))) if r is not None else []
    c = [f for f in _gmasi_jour.L[base] if f'_s{d:%Y%m%d}0000' in f]
    if not c: return None
    c.sort(key=lambda f: f.split('_c')[-1])
    return base + c[-1]


def _gmasi_lit(url, CACHE, log):
    import h5py
    p = os.path.join('/tmp', os.path.basename(url))
    if not os.path.exists(p):
        r = _get(url, log, 300)
        if r is None: return None
        open(p, 'wb').write(r.content)
    f = h5py.File(p, 'r'); info = {}
    def vu(nom, obj):
        if isinstance(obj, h5py.Dataset): info[nom] = (obj.shape, str(obj.dtype), {k: (v.decode() if isinstance(v, bytes) else (v.tolist() if hasattr(v, 'tolist') else v)) for k, v in obj.attrs.items() if k not in ('DIMENSION_LIST', 'REFERENCE_LIST')})
    f.visititems(vu)
    if not hasattr(_gmasi_lit, 'dit'):
        _gmasi_lit.dit = 1
        for k, v in info.items(): log('  GMASI', k, v[0], v[1], str(v[2])[:400])
    return f, info


def sud(SORTIE, CACHE, log, aujourdhui):
    f = url = d = None
    for k in range(0, 8):
        d = aujourdhui - dt.timedelta(days=k)
        try: url = _gmasi_jour(d, log)
        except Exception as e: log('GMASI liste :', repr(e)[:150]); url = None
        if url: break
    if not url: log('GMASI : aucun fichier sur 8 jours'); return None
    log('GMASI :', d, url.rsplit('/', 1)[-1])
    lu = _gmasi_lit(url, CACHE, log)
    if lu is None: return None
    f, info = lu
    # la grille de classes : le plus grand tableau 2D entier (9000 × 18000) ; ses attributs disent quelle valeur est la neige
    cand = [k for k, v in info.items() if len(v[0]) >= 2 and v[0][-2] >= 4000 and v[0][-1] >= 8000 and 'int' in v[1]]
    if not cand: log('GMASI : pas de grille reconnue', list(info)); return None
    k = sorted(cand, key=lambda k: ('snow' not in k.lower() and 'cover' not in k.lower(), k))[0]
    A = np.asarray(f[k]); A = A.reshape(A.shape[-2:])
    att = info[k][2]; log('GMASI grille :', k, A.shape, 'valeurs', {int(a): int(b) for a, b in zip(*np.unique(A[::7, ::7], return_counts=True))}, 'attributs', str(att)[:500])
    fv, fm = att.get('flag_values'), att.get('flag_meanings')
    if fv is None or not fm: log('GMASI : pas de légende (flag_values / flag_meanings)'); return None
    fv = list(np.atleast_1d(fv)); fm = fm.split() if isinstance(fm, str) else list(fm)
    leg = {int(v): m.lower() for v, m in zip(fv, fm)}
    # Snow_cover_on_land = neige ; Ice_on_water = glace de mer ; Open_water et Undetermined_over_water = eau ; Land-no_snow = terre sans neige ;
    # Undetermined_over_land : état inconnu (laissé en terre sans neige sur la carte, jamais compté comme neige)
    neige = [v for v, m in leg.items() if 'snow' in m and 'no_snow' not in m and 'undetermined' not in m]
    glace = [v for v, m in leg.items() if 'ice' in m and 'water' in m and 'snow' not in m]
    eau = [v for v, m in leg.items() if 'water' in m and v not in glace]
    log('GMASI légende :', leg, '→ neige', neige, 'glace', glace, 'eau', eau)
    if not neige: return None
    n, m_ = A.shape
    # latitude de chaque ligne : 1re ligne au nord (90 → -90) sauf si les tableaux lat disent l'inverse
    lat_k = [x for x in info if x.lower().split('/')[-1] in ('lat', 'latitude')]
    lats = np.asarray(f[lat_k[0]]).ravel() if lat_k else None
    nord_en_haut = True if lats is None or lats.size < 2 else bool(lats[0] > lats[-1])
    log('GMASI : nord en haut' if nord_en_haut else 'GMASI : sud en haut', lats[:2] if lats is not None else '')
    if not nord_en_haut: A = A[::-1]
    pas = 180.0 / n
    lat_l = 90 - (np.arange(n) + .5) * pas; lon_c = -180 + (np.arange(m_) + .5) * (360.0 / m_)
    sud_ = lat_l < -0.0; A_s = A[sud_]; la_s = lat_l[sud_]
    aire_l = (6371.0 * math.radians(pas)) * (6371.0 * math.radians(360.0 / m_)) * np.cos(np.radians(la_s))
    est_neige = np.isin(A_s, neige)
    hors_ant = la_s > -60
    tot = float((est_neige[hors_ant] * aire_l[hors_ant, None]).sum())
    regs = []
    for rid, nom, la0, la1, lo0, lo1 in REG_SUD:
        rr = (la_s > la0) & (la_s < la1); cc = (lon_c > lo0) & (lon_c < lo1)
        regs.append(dict(id=rid, nom=nom, v=round(float((est_neige[rr][:, cc] * aire_l[rr, None]).sum()))))
    # série gardée (évolution depuis hier et sur 7 jours)
    def av(k): x = H.get((d - dt.timedelta(days=k)).isoformat()); return x['v'] if x else None
    # surfaces publiées dans le fichier par la NOAA (km²) : on les garde telles quelles
    off = {}
    for cle, nom in (('SnowAreaExtentSouthernHemisphere', 'sh'), ('SnowAreaExtentSouthAmerica', 'am_sud'), ('SnowAreaExtentSouthernAfrica', 'afrique'), ('SnowAreaExtentAustraliaNZ', 'australie_nz'), ('SnowAreaExtentNorthernHemisphere', 'nh')):
        if cle in f:
            try:
                x = float(np.asarray(f[cle]).ravel()[0])
                if np.isfinite(x) and x >= 0: off[nom] = round(x)
            except Exception: pass
    log('GMASI surfaces publiées :', off, '; calcul Embellie hors Antarctique', round(tot), 'régions', regs)
    # chiffres affichés : ceux publiés par la NOAA dans le fichier (hémisphère Sud hors Antarctique, par continent) ; à défaut, le calcul Embellie sur la carte
    if 'sh' in off:
        regs_o = [dict(id=k, nom=n, v=off[k]) for k, n in (('am_sud', 'Amérique du Sud'), ('afrique', 'Afrique australe'), ('australie_nz', 'Australie et Nouvelle-Zélande')) if k in off]
        v_aff, src_v = off['sh'], 'noaa'
    else: regs_o, v_aff, src_v = regs, round(tot), 'embellie'
    H = _hist(os.path.join(CACHE, 'serie_sud.json'), d.isoformat(), dict(v=v_aff, r={r['id']: r['v'] for r in regs_o}, calc=round(tot)), garde=400)
    o = dict(nom='Hémisphère Sud', date=d.isoformat(), v=v_aff, unite='km²', base='terres hors Antarctique', calcul=src_v,
             d=round(v_aff - av(1)) if av(1) is not None else None, s=round(v_aff - av(7)) if av(7) is not None else None,
             regions=regs_o, calc_embellie=dict(v=round(tot), regions=regs), src='NOAA GMASI 2 km', fichier=url.rsplit('/', 1)[-1])
    try:
        im = rendu_sud(1400, A, neige, glace, eau)
        im.save(os.path.join(SORTIE, 'S_hd.webp'), 'WEBP', quality=80, method=6)
        im.resize((760, 760)).save(os.path.join(SORTIE, 'S.webp'), 'WEBP', quality=84, method=6)
        o['carte'], o['carte_hd'] = 'S.webp', 'S_hd.webp'
    except Exception as e: log('GMASI carte : échec', e); traceback.print_exc()
    o['etiq'] = [dict(nom=k, x=pos_sud(la, lo)[0], y=pos_sud(la, lo)[1], type=t) for k, (la, lo, t) in ETIQ_SUD.items()]
    log('hémisphère Sud :', {k: v for k, v in o.items() if k != 'etiq'})
    return o


# ====================================================================== épaisseur de neige (modèles) : couche colorée de la carte
# Sources retenues après essai (outils/neige_epaisseur_test.py, comparaison aux stations et aux bulletins d'avalanche) :
#   - partout, hémisphères Nord et Sud : ECMWF IFS 0,25° (données ouvertes, CC BY 4.0), champs sd (équivalent en eau, m) et rsn (densité, kg/m³) :
#     épaisseur = sd × 1000 / rsn ; analyse (échéance 0) puis prévision jour par jour jusqu'à +10 jours ;
#   - en détail sur les Alpes, le Jura, les Vosges, les Ardennes et le Massif central : DWD ICON-D2 2,2 km (données ouvertes, CC BY 4.0), champ H_SNOW
#     (m), grille icosaédrique (cellules CLAT / CLON).
# Ce sont des estimations de modèles, pas des mesures : la page le dit. Rien n'est extrapolé : hors du domaine d'ICON-D2, l'image détaillée est transparente.
EP_STOPS = [(1, '#2B6CB8'), (2, '#2E74D0'), (5, '#3A6CEC'), (10, '#4A62E8'), (20, '#5A5CEA'), (30, '#6E5AE8'), (40, '#8556E2'), (50, '#9C54D8'), (60, '#B356C8'), (75, '#C860B4'), (100, '#DB729F'), (125, '#EA8C8C'), (150, '#F3A982'), (200, '#F8CC9E'), (250, '#FCE6C8'), (300, '#FFFFFF')]   # cm → couleur, en classes franches (palette « A » choisie par Raph : couleurs de « Neige au sol » des Cartes des modèles, neige mince en bleus francs, jamais plus claire que les classes du milieu ; même échelle dans montagne.js et neige.js)
def _hex(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
def couleur_ep(cm):
    """épaisseur (cm, tableau) → couleurs RGB, une couleur par classe (de sa valeur à la suivante) ; sous 1 cm : couleur de la 1re classe (la page masque)"""
    vs = np.array([s[0] for s in EP_STOPS], float); C = np.array([_hex(s[1]) for s in EP_STOPS])
    i = np.clip(np.searchsorted(vs, np.nan_to_num(np.asarray(cm, float), nan=0.0), side='right') - 1, 0, len(vs) - 1)
    return C[i]

_D2C = {}   # ICON-D2 lu par epaisseur(), repris par carte_france()
R_T2, LATS2 = 6371.228, math.radians(60.0)
def _rho2(lat): return R_T2 * (1 + math.sin(LATS2)) * np.tan(np.pi / 4 - np.radians(np.abs(lat)) / 2)
def _lat2(rho): return np.degrees(np.pi / 2 - 2 * np.arctan(rho / (R_T2 * (1 + math.sin(LATS2)))))
def vue_polaire(h, n, box=(0, 0, 1, 1), nx=None, ny=None):
    """latitudes et longitudes des pixels d'une image polaire (mêmes projections que N.webp et S.webp) ; box = fractions [x0, y0, x1, y1] du carré"""
    nx = nx or n; ny = ny or n
    hs = _rho2(20.0) if h == 'N' else _rho2(BORD_SUD)
    fx = box[0] + (np.arange(nx) + .5) / nx * (box[2] - box[0]); fy = box[1] + (np.arange(ny) + .5) / ny * (box[3] - box[1])
    X, Y = np.meshgrid(fx * 2 * hs - hs, hs - fy * 2 * hs)
    r = np.hypot(X, Y)
    if h == 'N': la = _lat2(r); lo = 10.0 + np.degrees(np.arctan2(X, -Y))
    else: la = -_lat2(r); lo = LON_SUD + np.degrees(np.arctan2(X, Y))
    return la, (lo + 180) % 360 - 180
def frac_polaire(h, la, lo):
    hs = _rho2(20.0) if h == 'N' else _rho2(BORD_SUD); r = _rho2(np.asarray(la)); lo = np.asarray(lo, float)
    if h == 'N': t = np.radians(lo - 10.0); return (r * np.sin(t) + hs) / (2 * hs), (hs + r * np.cos(t)) / (2 * hs)
    t = np.radians(lo - LON_SUD); return (r * np.sin(t) + hs) / (2 * hs), (hs - r * np.cos(t)) / (2 * hs)

def _grib_msgs(b):
    import tempfile, eccodes as ec
    tf = tempfile.NamedTemporaryFile(delete=False, suffix='.grib2'); tf.write(b); tf.close(); out = []
    with open(tf.name, 'rb') as fh:
        while True:
            g = ec.codes_new_from_file(fh, ec.CODES_PRODUCT_GRIB)
            if g is None: break
            try:
                k = {x: (ec.codes_get(g, x) if ec.codes_is_defined(g, x) else None) for x in ('shortName', 'gridType', 'Ni', 'Nj', 'latitudeOfFirstGridPointInDegrees', 'longitudeOfFirstGridPointInDegrees',
                     'latitudeOfLastGridPointInDegrees', 'iDirectionIncrementInDegrees', 'missingValue', 'bitmapPresent')}
                v = np.asarray(ec.codes_get_values(g), float)
                if k.get('bitmapPresent') and k.get('missingValue') is not None: v[v == k['missingValue']] = np.nan
                v[np.abs(v) > 1e20] = np.nan; k['v'] = v; out.append(k)
            finally: ec.codes_release(g)
    os.remove(tf.name); return out

def _ifs(log, pas):
    """épaisseur IFS (cm) aux échéances demandées : (run, {h: (champ 2D, la0, lo0, dla, dlo)})"""
    import requests
    U = 'https://data.ecmwf.int/forecasts'; now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    for k in range(0, 6):
        d = now - dt.timedelta(hours=12 * k + 7); d = d.replace(hour=d.hour // 12 * 12, minute=0, second=0, microsecond=0)
        u = lambda s, e, d=d: f'{U}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.{e}'
        r = _get(u(max(pas), 'index'), log, 60, essais=1)
        if r is not None: break
    else: log('IFS : aucun run complet'); return None, {}
    log('IFS : run', d)
    def un(s):
        r = _get(u(s, 'index'), log, 60)
        if r is None: return s, None
        idx = [json.loads(l) for l in r.text.splitlines() if l.strip()]; F = {}
        for p in ('sd', 'rsn'):
            x = [y for y in idx if y.get('levtype') == 'sfc' and y.get('param') == p]
            if not x: continue
            x = x[0]; q = _get(u(s, 'grib2'), log, 120, headers={'Range': f"bytes={x['_offset']}-{x['_offset'] + x['_length'] - 1}"})
            if q is not None: F[p] = _grib_msgs(q.content)[0]
        if 'sd' not in F: return s, None
        k = F['sd']; V = k['v'].reshape(k['Nj'], k['Ni'])
        rho = F['rsn']['v'].reshape(V.shape) if 'rsn' in F else np.full(V.shape, 250.0)
        cm = V * 1000 / np.clip(rho, 50, 600) * 100
        dla = (k['latitudeOfLastGridPointInDegrees'] - k['latitudeOfFirstGridPointInDegrees']) / (k['Nj'] - 1)
        # calottes et glaciers (Groenland, Antarctique…) : le modèle y plafonne le manteau à 10 m d'équivalent en eau ; ce n'est pas de la neige saisonnière
        cm[V >= 9.0] = -1.0
        return s, (cm, k['latitudeOfFirstGridPointInDegrees'], k['longitudeOfFirstGridPointInDegrees'], dla, k['iDirectionIncrementInDegrees'])
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(6) as ex: R = dict(ex.map(un, pas))
    return d, {s: v for s, v in R.items() if v is not None}

def _echant_ifs(f, la, lo):
    from scipy.ndimage import map_coordinates
    cm, la0, lo0, dla, dlo = f
    r = (la - la0) / dla; c = ((lo - lo0) % 360) / dlo
    v = map_coordinates(np.nan_to_num(np.maximum(cm, 0)), [r, c], order=1, mode='grid-wrap')
    g = map_coordinates((cm < 0).astype(np.float32), [r, c], order=1, mode='grid-wrap') > .5
    v[g] = -1.0   # -1 : calotte ou glacier
    return v

def _ep_val(cm, terre, SORTIE, nom, dedans=None):
    """épaisseur en valeurs (image sans perte) pour la carte nette au zoom de la page Enneigement : v = 12 √cm (1-254), 0 sans neige ou en mer, 255 calottes
    et glaciers (cm < 0) ; dedans (facultatif) : canal alpha, 0 hors du domaine du modèle"""
    from PIL import Image
    c = np.nan_to_num(np.asarray(cm, float), nan=0.0); v = np.where(c >= .01, np.clip(np.round(12 * np.sqrt(np.maximum(c, 0))), 1, 254), 0)
    v = np.where(terre & (c < 0), 255, np.where(terre, v, 0)).astype(np.uint8)
    if dedans is None: Image.fromarray(v, 'L').save(os.path.join(SORTIE, nom), 'WEBP', lossless=True, quality=80, method=4)
    else: Image.fromarray(np.dstack([v, v, v, np.where(dedans, 255, 0).astype(np.uint8)]), 'RGBA').save(os.path.join(SORTIE, nom), 'WEBP', lossless=True, quality=80, method=4)
    return nom

def _image_ep(cm, terre, mer_glace=None):
    from PIL import Image
    img = np.empty(cm.shape + (3,)); img[:] = _hex('#0F2342'); img[terre] = _hex('#33415C')
    s = terre & (cm >= 1); img[s] = couleur_ep(cm[s]); img[terre & (cm < 0)] = _hex('#8E9DB4')   # calottes et glaciers : gris bleuté, hors échelle
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

def _graticule(im, h):
    from PIL import Image, ImageDraw
    n = im.size[0]; ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); dg = ImageDraw.Draw(ov); hs = _rho2(20.0) if h == 'N' else _rho2(BORD_SUD); sc = n / (2 * hs); m = n / 2
    wl = max(1, round(n / 700)); col = (200, 214, 235, 46)
    for L in ((30, 45, 60, 75) if h == 'N' else (15, 30, 45, 60, 75)):
        rr = float(_rho2(L)) * sc; dg.ellipse([m - rr, m - rr, m + rr, m + rr], outline=col, width=wl)
    return Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB')

def _icon_d2(log):
    """ICON-D2 : (run, lat, lon, épaisseur cm, relief m) des cellules, ou None"""
    import re
    base = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-d2/p'
    def liste(u):
        r = _get(u, log, 60); return sorted(set(re.findall(r'href="([^"]+)"', r.text)) - {'../'}) if r is not None else []
    runs = liste(f'{base}/H_SNOW/r/')
    for run in runs[::-1][:3]:
        f = liste(f'{base}/H_SNOW/r/{run}s/')
        if 'PT000H00M.grib2' not in f: continue
        def champ(p):
            r = _get(f'{base}/{p}/r/{run}s/PT000H00M.grib2', log, 300)
            return _grib_msgs(r.content)[0]['v'] if r is not None else None
        H, LA, LO, Z = champ('H_SNOW'), champ('CLAT'), champ('CLON'), champ('HSURF')
        if H is None or LA is None or LO is None or len(LA) != len(H): continue
        if np.nanmax(np.abs(LA)) < 3.2: LA, LO = np.degrees(LA), np.degrees(LO)
        H[(H < 0) | (H >= 9999)] = np.nan
        from urllib.parse import unquote
        return unquote(run).strip('/'), LA, LO, H * 100, Z
    return None

def _xyz(la, lo):
    R = np.radians; return np.c_[np.cos(R(la)) * np.cos(R(lo)), np.cos(R(la)) * np.sin(R(lo)), np.sin(R(la))]

def _verif(st, cm, z=None):
    """écarts modèle - mesure aux stations, par tranche d'altitude"""
    o = {}
    for nom, lo_, hi_ in (('tout', -1e9, 1e9), ('moins de 1 000 m', -1e9, 1000), ('1 000 à 2 000 m', 1000, 2000), ('2 000 m et plus', 2000, 1e9)):
        m = np.array([lo_ <= (s['z'] if s.get('z') is not None else -1e9) < hi_ for s in st]) & np.isfinite(cm)
        if m.sum() < 5: continue
        obs = np.array([s['hs'] for s in st], float)[m]; e = cm[m] - obs
        o[nom] = dict(n=int(m.sum()), ecart_moyen=round(float(np.abs(e).mean()), 0), biais=round(float(e.mean()), 0), obs_moy=round(float(obs.mean()), 0), mod_moy=round(float(cm[m].mean()), 0))
    return o

def epaisseur(SORTIE, log, stations, garde_d2=True):
    """images de la couche « Épaisseur » (EN*, ES*) et leur description ; stations : mesures du jour pour la comparaison"""
    from global_land_mask import globe
    pas = list(range(0, 241, 24))
    run, F = _ifs(log, pas)
    if 0 not in F: log('épaisseur : IFS indisponible'); return None
    _D2C['ifs'] = F[0]   # repli de la carte des massifs (carte_france) là où ni ICON-D2 ni ICON-EU ne couvrent
    o = dict(src='ECMWF IFS 0,25°', run=f'{run:%Y-%m-%dT%HZ}', N={}, S={}, verif={}, detail=None)
    ST = [s for s in (stations or []) if s.get('hs') is not None and s.get('la') is not None and (s['src'] != 'eccc' or s.get('t', '') >= (run - dt.timedelta(days=2)).strftime('%Y-%m-%d'))]
    if ST:
        la = np.array([s['la'] for s in ST]); lo = np.array([s['lo'] for s in ST])
        v0 = _echant_ifs(F[0], la, lo); v0[v0 < 0] = np.nan; o['verif']['ifs'] = _verif(ST, v0)
    for h in ('N', 'S'):
        # vue d'ensemble 1 400 px et image agrandie 2 800 px (chargée seulement au zoom), puis une image par jour de prévision (1 400 px, comme la vue d'ensemble :
        # la page les mêle en continu pendant l'animation, sans perdre en netteté)
        for nom, n in (('hd', 1400), ('zoom', 2800)):
            la, lo = vue_polaire(h, n); terre = globe.is_land(np.clip(la, -89.9, 89.9), lo)
            im = _graticule(_image_ep(_echant_ifs(F[0], la, lo), terre), h); f_ = f'E{h}_{nom}.webp'; im.save(os.path.join(SORTIE, f_), 'WEBP', quality=82 if nom == 'hd' else 78, method=6); o[h]['carte_' + nom] = f_
        # valeurs de l'analyse pour la carte nette au zoom (page Enneigement, hémisphère Nord) : épaisseur codée v = 12 √cm (1-254), 0 sans neige ou en mer,
        # 255 calottes et glaciers ; 2 000 px (≈ 5,5 km par pixel, plus fin qu'IFS à 0,25°), image sans perte
        if h == 'N':
            try:
                from PIL import Image
                la, lo = vue_polaire(h, 2000); terre = globe.is_land(np.clip(la, -89.9, 89.9), lo); o[h]['val'] = _ep_val(_echant_ifs(F[0], la, lo), terre, SORTIE, 'EN_val.webp')
            except Exception as e: log('épaisseur : valeurs pour le zoom, échec', repr(e)[:200])
        la, lo = vue_polaire(h, 1400); terre = globe.is_land(np.clip(la, -89.9, 89.9), lo); o[h]['anim'] = []
        for s in pas:
            if s not in F: continue
            f_ = f'E{h}_p{s:03d}.webp'; _graticule(_image_ep(_echant_ifs(F[s], la, lo), terre), h).save(os.path.join(SORTIE, f_), 'WEBP', quality=70, method=6)
            o[h]['anim'].append(dict(f=f_, h=s, t=f'{run + dt.timedelta(hours=s):%Y-%m-%dT%HZ}'))
        o[h]['carte'] = o[h]['anim'][0]['f'] if o[h]['anim'] else None
    log('épaisseur : IFS', o['run'], len(o['N']['anim']), 'jours ; vérif', o['verif'].get('ifs'))
    # détail ICON-D2 sur les Alpes et alentours : image polaire d'une partie du carré Nord, à environ 1,5 km par pixel ; transparente hors du domaine
    if garde_d2:
        try:
            D2 = _icon_d2(log); _D2C['d2'] = D2   # gardé pour la carte des massifs (carte_france), qui le réutilise sans le retélécharger
            if D2:
                run2, CLA, CLO, CM, Z = D2; from scipy.spatial import cKDTree; from PIL import Image
                T = cKDTree(_xyz(CLA, CLO))
                bla, blo = np.meshgrid(np.linspace(CLA.min(), CLA.max(), 30), np.linspace(CLO.min(), CLO.max(), 30)); fx, fy = frac_polaire('N', bla.ravel(), blo.ravel())
                box = [float(fx.min()), float(fy.min()), float(fx.max()), float(fy.max())]; EQ = 11200
                nx, ny = int((box[2] - box[0]) * EQ), int((box[3] - box[1]) * EQ)
                la, lo = vue_polaire('N', 0, box, nx, ny); dist, ii = T.query(_xyz(la.ravel(), lo.ravel())); dist = dist.reshape(la.shape) * 6371; ii = ii.reshape(la.shape)
                cm = CM[ii]; terre = globe.is_land(la, lo); dedans = dist < 2.5
                img = np.zeros(la.shape + (4,)); img[..., :3] = _hex('#0F2342'); img[terre, :3] = _hex('#33415C'); s = terre & (np.nan_to_num(cm) >= 1); img[s, :3] = couleur_ep(cm[s])
                img[..., 3] = np.where(dedans, 255, 0); img[terre & np.isnan(cm), 3] = 0   # hors du domaine ou sans valeur : transparent (l'image IFS reste dessous)
                Image.fromarray(img.astype(np.uint8), 'RGBA').save(os.path.join(SORTIE, 'EN_d2.webp'), 'WEBP', quality=80, method=6)
                o['detail'] = dict(src='DWD ICON-D2 2,2 km', run=run2, carte='EN_d2.webp', box=[round(b, 5) for b in box], taille=[nx, ny])
                try: o['detail']['val'] = _ep_val(np.where(terre, cm, 0), terre, SORTIE, 'EN_d2_val.webp', dedans & ~(terre & np.isnan(cm)))
                except Exception as e: log('épaisseur : valeurs ICON-D2 pour le zoom, échec', repr(e)[:200])
                if ST:
                    dS, jS = T.query(_xyz(np.array([s['la'] for s in ST]), np.array([s['lo'] for s in ST]))); v = CM[jS].copy(); v[dS * 6371 > 3] = np.nan
                    o['verif']['icon_d2'] = _verif(ST, v)
                log('épaisseur : ICON-D2', run2, nx, 'x', ny, 'px ; vérif', o['verif'].get('icon_d2'))
        except Exception as e: log('épaisseur : ICON-D2 échec', repr(e)[:200]); traceback.print_exc()
    o['fichiers'] = sorted({v for h in ('N', 'S') for k, v in o[h].items() if (k.startswith('carte') or k == 'val') and v} | {a['f'] for h in ('N', 'S') for a in o[h].get('anim', [])}
                           | ({o['detail']['carte']} if o['detail'] else set()) | ({o['detail']['val']} if o['detail'] and o['detail'].get('val') else set()))
    return o


# ====================================================================== carte des massifs français (page Montagne et ski)
# Épaisseur de neige estimée par les modèles, sur un relief ombré, en projection de Mercator (comme les autres cartes du site) :
#   - DWD ICON-D2 2,2 km (CC BY 4.0) là où il couvre (Alpes, Jura, Vosges, Massif central, Alpes du Sud) ;
#   - DWD ICON-EU 6,5 km (CC BY 4.0) ailleurs (Pyrénées, Corse, bords du cadre) : moins fin, il lisse les sommets ;
#   - relief : Terrain Tiles (Mapzen / AWS, zoom 9), calculé une fois puis gardé dans cache/relief_fr.png.
# Ce sont des estimations de modèles, pas des mesures : la page le dit, et montre à côté les hauteurs mesurées et déclarées.
FR_BOX = (-2.1, 41.3, 9.9, 49.0)   # ouest, sud, est, nord (degrés) ; même Mercator que img/contours.json (long. -12,6 à 9,9, haut 51,5)
FR_W = (1400, 2800)                # largeur de la vue d'ensemble et de l'image agrandie (chargée au zoom)
def _my(la): return np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
def _iy(m): return np.degrees(2 * np.arctan(np.exp(np.radians(m))) - np.pi / 2)
def fr_taille(w):
    o, s, e, n = FR_BOX; return w, int(round(w * (_my(n) - _my(s)) / (e - o)))
def fr_grille(w):
    """latitudes et longitudes des centres de pixels de l'image de largeur w"""
    o, s, e, n = FR_BOX; W, H = fr_taille(w)
    lo = o + (np.arange(W) + .5) / W * (e - o); la = _iy(_my(n) - (np.arange(H) + .5) / H * (_my(n) - _my(s)))
    return np.meshgrid(la, lo, indexing='ij')
def _relief_fr(CACHE, log):
    """ombrage (0-255, 128 = plat) et altitude grossière, à la taille de l'image agrandie ; calculés une fois (cache/relief_fr.png)"""
    from PIL import Image
    f = os.path.join(CACHE, 'relief_fr.png'); W, H = fr_taille(FR_W[1])
    if os.path.exists(f):
        a = np.asarray(Image.open(f)); 
        if a.shape[:2] == (H, W): return a
    import io
    Z = 9; N = 2 ** Z; o, s, e, n = FR_BOX
    tx = lambda lo: (lo + 180) / 360 * N
    ty = lambda la: (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * N
    x0, x1, y0, y1 = int(tx(o)), int(tx(e)), int(ty(n)), int(ty(s))
    M = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), 'f4'); manque = 0
    from concurrent.futures import ThreadPoolExecutor
    def tuile(xy):
        x, y = xy; r = _get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', log, 60)
        return xy, (np.asarray(Image.open(io.BytesIO(r.content)).convert('RGB'), 'f4') if r is not None else None)
    with ThreadPoolExecutor(8) as ex:
        for (x, y), a in ex.map(tuile, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]):
            if a is None: manque += 1; continue
            M[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    if manque: log('relief France : tuiles manquantes', manque); return None
    ox, oy = (tx(o) - x0) * 256, (ty(n) - y0) * 256; ex_ = (tx(e) - tx(o)) * 256 / W
    z = np.asarray(Image.fromarray(M).transform((W, H), Image.AFFINE, (ex_, 0, ox, 0, ex_, oy), resample=Image.BILINEAR), 'f4')
    # ombrage : lumière venant du nord-ouest, pente exagérée ; mètres par pixel d'après la latitude
    la, _ = fr_grille(FR_W[1]); px = (e - o) / W * 111320 * np.cos(np.radians(la))
    gy, gx = np.gradient(np.maximum(z, 0)); gx /= px; gy /= px
    az, alt = math.radians(315), math.radians(42); k = 2.2
    sl = np.arctan(k * np.hypot(gx, gy)); asp = np.arctan2(-gx, gy)
    sh = np.sin(alt) * np.cos(sl) + np.cos(alt) * np.sin(sl) * np.cos(az - asp)
    sh = np.clip((sh / math.sin(alt)) * 128, 0, 255)
    alt_g = np.clip(z / 20, 0, 255)   # altitude / 20 m (0-255 : jusqu'à 5 100 m), sert seulement à distinguer terre et mer
    out = np.stack([sh, alt_g, (z > 0.5).astype('f4') * 255], -1).astype(np.uint8)
    Image.fromarray(out, 'RGB').save(f, optimize=True); log('relief France : calculé', W, 'x', H); return out
def _icon_eu(log):
    """ICON-EU 6,5 km, H_SNOW à l'échéance 0 : ('reg', run, champ cm, la0, lo0, dla, dlo) sur grille régulière, ou ('ico', run, lat, lon, cm) sur la grille
    icosaédrique ; d'abord l'arborescence v1 de opendata.dwd.de (comme ICON-D2), puis l'ancienne (grib/HH/h_snow, fichiers .bz2) ; None si rien"""
    import re, bz2
    from urllib.parse import unquote
    def liste(u):
        r = _get(u, log, 60, essais=2); return sorted(set(re.findall(r'href="([^"]+)"', r.text)) - {'../'}) if r is not None else []
    base = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p'
    for run in liste(f'{base}/H_SNOW/r/')[::-1][:3]:
        f = liste(f'{base}/H_SNOW/r/{run}s/')
        if 'PT000H00M.grib2' not in f: continue
        r = _get(f'{base}/H_SNOW/r/{run}s/PT000H00M.grib2', log, 300)
        if r is None: continue
        k = _grib_msgs(r.content)[0]; v = k['v']; v[(v < 0) | (v >= 9999)] = np.nan; rn = unquote(run).strip('/')
        if k.get('gridType') == 'regular_ll':
            dla = (k['latitudeOfLastGridPointInDegrees'] - k['latitudeOfFirstGridPointInDegrees']) / (k['Nj'] - 1)
            return ('reg', rn, v.reshape(k['Nj'], k['Ni']) * 100, k['latitudeOfFirstGridPointInDegrees'], k['longitudeOfFirstGridPointInDegrees'], dla, k['iDirectionIncrementInDegrees'])
        def champ(p_):
            q = _get(f'{base}/{p_}/r/{run}s/PT000H00M.grib2', log, 300); return _grib_msgs(q.content)[0]['v'] if q is not None else None
        LA, LO = champ('CLAT'), champ('CLON')
        if LA is None or LO is None or len(LA) != len(v): continue
        if np.nanmax(np.abs(LA)) < 3.2: LA, LO = np.degrees(LA), np.degrees(LO)
        return ('ico', rn, LA, LO, v * 100)
    old = 'https://opendata.dwd.de/weather/nwp/icon-eu/grib'; best = None
    for hh in ('00', '06', '12', '18'):
        r = _get(f'{old}/{hh}/h_snow/', log, 60, essais=1)
        if r is None: continue
        for f in re.findall(r'href="(icon-eu_europe_regular-lat-lon_single-level_(\d{10})_000_H_SNOW\.grib2\.bz2)"', r.text):
            if not best or f[1] > best[1]: best = (f'{old}/{hh}/h_snow/{f[0]}', f[1])
    if not best: return None
    r = _get(best[0], log, 300)
    if r is None: return None
    k = _grib_msgs(bz2.decompress(r.content))[0]; V = k['v'].reshape(k['Nj'], k['Ni']); V[(V < 0) | (V >= 9999)] = np.nan
    dla = (k['latitudeOfLastGridPointInDegrees'] - k['latitudeOfFirstGridPointInDegrees']) / (k['Nj'] - 1); b = best[1]
    return ('reg', f'{b[:4]}-{b[4:6]}-{b[6:8]}T{b[8:]}:00', V * 100, k['latitudeOfFirstGridPointInDegrees'], k['longitudeOfFirstGridPointInDegrees'], dla, k['iDirectionIncrementInDegrees'])
# ---- épaisseur calée sur les bulletins d'avalanche Météo-France (BRA) et sur les hauteurs mesurées
# Les modèles du DWD (ICON-D2 2,2 km, ICON-EU 6,5 km) lissent le relief : dans un massif étroit et raide comme la Chartreuse, les cellules du modèle sont
# 500 à 800 m plus basses que les crêtes, et la neige qu'il met au sol y est celle de 1 200 m, pas celle de 1 900 m. Dans chaque massif couvert par un
# bulletin (Alpes, Pyrénées, Corse), l'épaisseur vient donc du bulletin : hauteur de neige selon l'altitude (tranches de 500 m, versants nord et sud,
# limite de l'enneigement au nord et au sud), interpolée en altitude sur le relief fin de la carte (≈ 340 m), et versant nord ou sud selon l'exposition
# de la pente (pente faible : moyenne des deux). Raccord doux (≈ 3 km) au bord des massifs, avec le modèle au-delà ; le modèle garde la main là où il n'y
# a pas de bulletin (Jura, Vosges, Massif central, étranger). Enfin, les hauteurs mesurées (stations Météo-France et SLF de moins de 36 h) corrigent la carte
# autour d'elles (facteur de 0,5 à 2, sur ≈ 12 km et ± 500 m d'altitude).
BRA_FONDU_KM = 3.0
def _profil_bra(niv, lim, cote):
    """points (altitude, cm) d'un versant (cote 1 = nord, 2 = sud) d'après les tranches du bulletin et la limite de l'enneigement ; None si inutilisable"""
    P = sorted((float(r[0]), float(r[cote])) for r in niv if r and len(r) > cote and r[0] is not None and r[cote] is not None)
    if not P: return None
    if lim is not None:
        lim = float(lim); prem = next((a for a, v in P if v > 0), None)
        if prem is not None and lim < prem: P = [(a, v) for a, v in P if a < lim and v == 0] + [(lim, 0.)] + [(a, v) for a, v in P if a > lim]
    z = np.array([p[0] for p in P], 'f4'); v = np.array([p[1] for p in P], 'f4')
    if v[0] > 0: z = np.concatenate([[z[0] - 300], z]); v = np.concatenate([[0], v])   # sous la tranche la plus basse, déjà enneigée : à 0 cm 300 m plus bas
    return z, v
def _masque_poly(rings, W, H, box):
    """masque (H, W) d'un massif (anneaux [[lo, la], …]) dans la projection de la carte"""
    from PIL import Image, ImageDraw
    o, s, e, n = box; im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    for r in rings:
        if len(r) < 3: continue
        xy = [((lo - o) / (e - o) * W, (_my(n) - _my(la)) / (_my(n) - _my(s)) * H) for lo, la in r]
        d.polygon(xy, fill=1)
    return np.asarray(im, bool)
def caler_bra(cm, R, log, stations=None):
    """épaisseur du modèle (cm, NaN = sans donnée) → (épaisseur calée, part du bulletin 0-1, description) ; (cm, None, None) si pas de bulletin"""
    from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom as nzoom
    B = _D2C.get('bra')
    if B is None:
        try: r = _get('https://raw.githubusercontent.com/raphaelrezvanpour/meteo/satpi/bra.json', log, 60); B = r.json() if r is not None else None
        except Exception as e: log('carte France : bra.json illisible', repr(e)[:120]); B = None
    if not B or not isinstance(B.get('massifs'), list): return cm, None, None
    H, W = cm.shape; z = R[..., 1].astype('f4') * 20; terre = R[..., 2] > 0
    o, s, e, n = FR_BOX; km_px = (e - o) / W * 111.32 * math.cos(math.radians(45)); F = BRA_FONDU_KM / km_px
    # exposition : pente lissée (≈ 700 m) ; nord = la pente descend vers le nord ; part du versant nord 0-1 (pente faible → 0,5)
    zs = gaussian_filter(z, 2.0); gy, gx = np.gradient(zs); px_m = km_px * 1000; gx /= px_m; gy /= px_m
    pente = np.hypot(gx, gy); wN = .5 + .5 * np.clip(gy / np.maximum(pente, 1e-6), -1, 1) * np.clip(pente / .15, 0, 1); del zs, gx, gy, pente
    num = np.zeros((H, W), 'f4'); den = np.zeros((H, W), 'f4'); vus = []
    for m in B['massifs']:
        en = m.get('enn') or {}; niv = en.get('niv'); p = m.get('p')
        if not niv or not p: continue
        rings = p if isinstance(p[0][0], (list, tuple)) else [p]
        PN, PS = _profil_bra(niv, en.get('nord'), 1), _profil_bra(niv, en.get('sud'), 2)
        if PN is None and PS is None: continue
        PN = PN or PS; PS = PS or PN
        allp = np.array([q for r in rings for q in r], 'f4')
        x0 = int(max(0, (allp[:, 0].min() - o) / (e - o) * W - F - 4)); x1 = int(min(W, (allp[:, 0].max() - o) / (e - o) * W + F + 4))
        y0 = int(max(0, (_my(n) - _my(allp[:, 1].max())) / (_my(n) - _my(s)) * H - F - 4)); y1 = int(min(H, (_my(n) - _my(allp[:, 1].min())) / (_my(n) - _my(s)) * H + F + 4))
        if x1 <= x0 or y1 <= y0: continue
        M = _masque_poly(rings, W, H, FR_BOX)[y0:y1, x0:x1]
        if not M.any(): continue
        sd = distance_transform_edt(M) - distance_transform_edt(~M)   # distance signée au bord (px), > 0 dedans
        w = np.clip(.5 + sd / (2 * F), 0, 1).astype('f4')
        zz = z[y0:y1, x0:x1]; wn = wN[y0:y1, x0:x1]
        h = np.interp(zz, PN[0], PN[1]) * wn + np.interp(zz, PS[0], PS[1]) * (1 - wn)
        num[y0:y1, x0:x1] += w * h; den[y0:y1, x0:x1] += w; vus.append(m.get('n'))
    if not vus: log('carte France : aucun bulletin avec enneigement'); return cm, None, None
    a = np.minimum(den, 1); hb = num / np.maximum(den, 1e-6)
    mod = np.where(np.isfinite(cm), cm, hb)   # sans modèle : le bulletin seul
    out = np.where(den > 0, a * hb + (1 - a) * mod, cm).astype('f4')
    # ---- mesures : facteur de correction autour des stations (grille au quart, puis agrandie)
    info = dict(massifs=len(vus), date=max(((m.get('enn') or {}).get('date') or '')[:10] for m in B['massifs']) or None, mesures=0)
    if stations:
        now = dt.datetime.now(dt.timezone.utc); ST = []
        for x in stations:
            try:
                la, lo, zs_, hs = float(x['la']), float(x['lo']), float(x['z']), x.get('hs')
                t = dt.datetime.fromisoformat(str(x.get('t', '')).replace('Z', '+00:00'))
                if t.tzinfo is None: t = t.replace(tzinfo=dt.timezone.utc)
            except Exception: continue
            if hs is None or not (s <= la <= n and o <= lo <= e) or (now - t).total_seconds() > 36 * 3600: continue
            c = int((lo - o) / (e - o) * W); r_ = int((_my(n) - _my(la)) / (_my(n) - _my(s)) * H)
            if not (0 <= r_ < H and 0 <= c < W) or not terre[r_, c]: continue
            hv = (x.get('h') or [None, None])[-2] if isinstance(x.get('h'), list) and len(x.get('h')) >= 2 else None
            ST.append((la, lo, zs_, float(hs), r_, c, None if hv is None else float(hv), x.get('n')))
        if ST:
            # attendu : même calcul que la carte, à l'altitude de la station ; on le reprend sur la carte (pixel de la station) puis on corrige de l'écart d'altitude
            # par la pente locale du profil (dérivée de la carte selon l'altitude dans un voisinage de 3 km)
            Hc, Wc = H // 4, W // 4; zc = nzoom(z, (Hc / H, Wc / W), order=1)
            la_c = _iy(_my(n) - (np.arange(Hc) + .5) / Hc * (_my(n) - _my(s))); lo_c = o + (np.arange(Wc) + .5) / Wc * (e - o)
            LA_, LO_ = np.meshgrid(la_c, lo_c, indexing='ij'); S_ = np.zeros((Hc, Wc), 'f4'); Wt = np.zeros((Hc, Wc), 'f4'); n_ok = 0
            # 20/12 (Raph : Col de Porte à 0 cm le soir d'une chute de 10-15 cm) : un 0 cm qui ne bouge pas depuis la veille, alors que la carte attend
            # au moins 3 cm à cette altitude ET qu'une station à moins de 30 km a pris au moins 3 cm en 24 h, n'est pas crédible (capteur, neige soufflée) :
            # il ne fait plus baisser la carte (NEIGE_ZERO=0 : règle d'avant, pour les essais)
            gagne = [(la, lo) for la, lo, zs_, hs, r_, c, hv, nm in ST if hv is not None and hs - hv >= 3]
            ecartes = []
            for la, lo, zs_, hs, r_, c, hv, nm in ST:
                # valeur attendue à l'altitude de la station : pixels proches (± 1,5 km) d'altitude voisine (± 150 m), sinon le pixel même
                rr = slice(max(0, r_ - 5), r_ + 6); cc = slice(max(0, c - 5), c + 6); Z_ = z[rr, cc]; V_ = out[rr, cc]; ok_ = np.isfinite(V_) & (np.abs(Z_ - zs_) <= 150)
                att = float(np.median(V_[ok_])) if ok_.any() else float(out[r_, c]) if np.isfinite(out[r_, c]) else None
                if att is None: continue
                if hs < 1 and att < 3: continue   # pas de neige ni mesurée ni attendue : rien à corriger
                if (os.environ.get('NEIGE_ZERO', '1') != '0' and hs < 1 and (hv is None or hv < 1) and att >= 3
                        and any(((g[0] - la) * 111.32) ** 2 + ((g[1] - lo) * 111.32 * math.cos(math.radians(la))) ** 2 < 30 ** 2 for g in gagne)):
                    ecartes.append(nm); continue
                lr = math.log(min(2., max(.5, (hs + 5) / (att + 5))))
                d2 = ((LA_ - la) * 111.32) ** 2 + ((LO_ - lo) * 111.32 * math.cos(math.radians(la))) ** 2
                wk = np.exp(-d2 / 12 ** 2 - ((zc - zs_) / 500) ** 2) * (d2 < 30 ** 2)
                S_ += wk * lr; Wt += wk; n_ok += 1
            f = np.exp(S_ / (Wt + .5)).astype('f4'); f = nzoom(f, (H / Hc, W / Wc), order=1, grid_mode=True, mode='nearest')[:H, :W]
            if f.shape != out.shape: f = np.pad(f, ((0, H - f.shape[0]), (0, W - f.shape[1])), mode='edge')
            out = np.where(np.isfinite(out), out * f, out); info['mesures'] = n_ok
            if ecartes: log('carte France : 0 cm non crédibles écartés :', ecartes[:20]); info['ecartes'] = ecartes
    log('carte France : bulletins', len(vus), 'massifs (', info['date'], ') ; mesures', info['mesures'], '; part bulletin', round(float((a > .5).sum() / max(1, terre.sum())), 3))
    return out, a, info
def carte_france(SORTIE, CACHE, log, stations=None):
    """images FR_ep.webp (1 400 px) et FR_ep_zoom.webp (2 800 px) : épaisseur estimée sur relief ombré ; description, ou None"""
    from PIL import Image
    from scipy.ndimage import map_coordinates, zoom as nzoom
    R = _relief_fr(CACHE, log)
    if R is None: log('carte France : relief indisponible'); return None
    W, H = fr_taille(FR_W[1]); la, lo = fr_grille(FR_W[1])
    cm = np.full((H, W), np.nan, 'f4'); src = []
    D2 = _D2C.get('d2') if '_D2C' in globals() else None
    if D2 is None:
        try: D2 = _icon_d2(log)
        except Exception as e: log('carte France : ICON-D2 échec', repr(e)[:150]); D2 = None
    if D2:
        from scipy.spatial import cKDTree
        run2, CLA, CLO, CM, Z = D2; m = (CLA > FR_BOX[1] - 1) & (CLA < FR_BOX[3] + 1) & (CLO > FR_BOX[0] - 1) & (CLO < FR_BOX[2] + 1)
        T = cKDTree(_xyz(CLA[m], CLO[m])); v2 = CM[m]
        d, ii = T.query(_xyz(la.ravel(), lo.ravel()), k=3); d = d * 6371
        w = 1 / np.maximum(d, .3) ** 2; vv = v2[ii]; ok_ = np.isfinite(vv); w = np.where(ok_, w, 0)
        val = (np.nan_to_num(vv) * w).sum(1) / np.maximum(w.sum(1), 1e-9)
        val[(d[:, 0] > 2.5) | (w.sum(1) == 0)] = np.nan
        cm = val.reshape(H, W).astype('f4'); src.append(dict(nom='DWD ICON-D2 2,2 km', run=run2))
    try: EU = _icon_eu(log); _D2C['eu'] = EU   # gardé pour la neige fraîche (sa grille)
    except Exception as e: log('carte France : ICON-EU échec', repr(e)[:150]); EU = None
    trou = ~np.isfinite(cm)
    if EU and trou.any():
        if EU[0] == 'reg':
            _, run3, V, la0, lo0, dla, dlo = EU; r = (la - la0) / dla; c = ((lo - lo0) % 360) / dlo
            ve = map_coordinates(np.nan_to_num(V), [r, c], order=1, mode='nearest').astype('f4')
        else:
            from scipy.spatial import cKDTree
            _, run3, ELA, ELO, EV = EU; m = (ELA > FR_BOX[1] - 1) & (ELA < FR_BOX[3] + 1) & (ELO > FR_BOX[0] - 1) & (ELO < FR_BOX[2] + 1)
            T = cKDTree(_xyz(ELA[m], ELO[m])); d, ii = T.query(_xyz(la[trou], lo[trou]), k=3); w = 1 / np.maximum(d * 6371, 1) ** 2; vv = EV[m][ii]; w = np.where(np.isfinite(vv), w, 0)
            ve = np.full(la.shape, np.nan, 'f4'); ve[trou] = (np.nan_to_num(vv) * w).sum(1) / np.maximum(w.sum(1), 1e-9); ve[trou] = np.where((d[:, 0] * 6371 > 8) | (w.sum(1) == 0), np.nan, ve[trou])
        cm[trou] = ve[trou]; src.append(dict(nom='DWD ICON-EU 6,5 km', run=run3, ou='Pyrénées, Corse et bords de la carte' if D2 else 'toute la carte'))
    trou = ~np.isfinite(cm)
    if trou.any() and _D2C.get('ifs') is not None:
        cm[trou] = _echant_ifs(_D2C['ifs'], la[trou], lo[trou]); cm[cm < 0] = np.nan
        src.append(dict(nom='ECMWF IFS 25 km', ou='là où les modèles du DWD manquent (moins précis en montagne)'))
    if not np.isfinite(cm).any(): src = []
    if not src: log('carte France : aucun modèle'); return None
    sh = R[..., 0].astype('f4') / 128; terre = R[..., 2] > 0
    # calage sur les bulletins d'avalanche et les mesures (facultatif : sans bulletin, la carte du modèle reste telle quelle)
    part_bra = info_bra = None
    try: cm, part_bra, info_bra = caler_bra(cm, R, log, stations)
    except Exception as e: log('carte France : calage bulletins échec', repr(e)[:200]); traceback.print_exc()
    if info_bra: src.insert(0, dict(nom='Bulletins d’avalanche Météo-France (enneigement par massif)', run=info_bra['date'], ou='Alpes, Pyrénées et Corse', mesures=info_bra['mesures']))
    img = np.empty((H, W, 3), 'f4'); img[:] = _hex('#0F2342'); img[terre] = _hex('#3A475F')
    s_ = terre & (np.nan_to_num(cm) >= 1); img[s_] = couleur_ep(cm[s_])
    f = np.clip(.42 + .62 * sh, .3, 1.25)[..., None]; img = np.where(terre[..., None], img * f, img)
    vide = terre & ~np.isfinite(cm); yy, xx = np.mgrid[0:H, 0:W]; hach = vide & (((xx + yy) // 6) % 3 == 0); img[hach] = img[hach] * .55 + _hex('#8E9AB0') * .45   # aucun modèle : hachures (« pas de donnée »)
    o_vide = float(vide.sum() / max(1, terre.sum()))
    o = dict(src=src, box=list(FR_BOX), taille=[W, H], fichiers=[], sans_donnee=round(o_vide, 3))
    for nom, w in (('FR_ep.webp', FR_W[0]), ('FR_ep_zoom.webp', FR_W[1])):
        im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
        if w != W: im = im.resize(fr_taille(w), Image.LANCZOS)
        im.save(os.path.join(SORTIE, nom), 'WEBP', quality=80, method=6); o['fichiers'].append(nom)
    o['carte'], o['carte_zoom'] = o['fichiers']; o['taille_vue'] = list(fr_taille(FR_W[0]))
    # valeurs du survol : épaisseur (cm = (v / 12)², jusqu'à 450 cm ; 255 : sans donnée) et source (0 : mer, 1 : modèle, 2 : bulletin du massif)
    ev = np.where(np.isfinite(cm), np.clip(np.rint(np.sqrt(np.maximum(np.nan_to_num(cm), 0)) * 12), 0, 254), 255)
    nv, _ = valeurs_png(SORTIE, 'FR_ep_v.png', np.where(terre, ev, 0)); o['fichiers'].append(nv)
    # épaisseur fine pour la carte zoomable (page Montagne, relief par tuiles calculé dans le navigateur) : même codage que FR_ep_v.png
    # (cm = (v / 12)², 255 : sans donnée, 0 : mer) mais à la taille de l'image agrandie (≈ 340 m), sans perte, sans ombrage ni couleur
    Image.fromarray(np.where(terre, ev, 0).astype(np.uint8), 'L').save(os.path.join(SORTIE, 'FR_ep_fin.webp'), 'WEBP', lossless=True, quality=100, method=6)
    o['fichiers'].append('FR_ep_fin.webp'); o['fin'] = dict(ep='FR_ep_fin.webp', taille=[W, H])
    sv = np.where(terre, np.where(part_bra >= .5, 2, 1) if part_bra is not None else 1, 0)
    ns, _ = valeurs_png(SORTIE, 'FR_ep_s.png', sv); o['fichiers'].append(ns)
    na, _ = altitudes_png(SORTIE, R)
    if na not in o['fichiers']: o['fichiers'].append(na)
    o['valeurs'] = dict(ep=nv, src=ns, alt=na, taille=taille_val(), code='cm = (v / 12)² (255 : sans donnée) ; source : 1 modèle, 2 bulletin du massif ; altitude = v × 20 m (0 : mer)')
    if info_bra: o['bra'] = info_bra
    log('carte France :', W, 'x', H, '; sources', [x['nom'] for x in src], '; pixels enneigés', int(s_.sum()))
    return o


# ====================================================================== neige fraîche prévue (page Montagne et ski, couche « Neige à venir »)
# Neige fraîche CUMULÉE depuis maintenant jusqu'à la fin (minuit, heure de Paris) de chaque jour J+1 … J+7, en cm, sur le relief de la carte des massifs.
# Sources (données ouvertes, sans clé), la plus fine d'abord :
#   - jusqu'à +48 h, par tranches de 3 h : DWD ICON-D2 2,2 km (Alpes, Jura, Vosges, Massif central), DWD ICON-EU 6,5 km là où ICON-D2 ne couvre pas
#     (Pyrénées, Corse), avec un fondu sur 15 km au bord du domaine d'ICON-D2 ;
#   - ensuite, par tranches de 6 h : ECMWF IFS 0,25° (jusqu'à +240 h), le modèle que prennent aussi les prévisions des stations (montagne.py) après
#     AROME : les chiffres « +N cm » des stations et la carte restent du même ordre. Au-delà de 2 jours, la finesse d'ICON-EU n'apporte pas grand-chose
#     (les détails ne sont plus prévisibles) et IFS est en moyenne le meilleur modèle à ces échéances ; ICON-EU ne sert alors que si IFS manque.
#   Champs : précipitations cumulées (ICON TOT_PREC, IFS tp), limite pluie-neige (ICON SNOWLMT ; IFS : plus haute altitude où la température du
#   thermomètre mouillé dépasse 0,7 °C, profil 1000-500 hPa, même règle que les prévisions des stations, montagne.py) et isotherme 0 °C (ICON HZEROCL ;
#   IFS : profil de température).
# Ramené au relief (les grilles des modèles lissent les sommets : neige sous-estimée en altitude, mise à tort en plaine) : pour chaque pixel (≈ 340 m,
# altitude du relief de la carte), part de neige = 1 / (1 + exp(-(z - limite) / 70 m)), comme pour les stations ; épaisseur = eau × part de neige ×
# rapport cm/mm selon la température au pixel (isotherme 0 °C moins 6,5 °C par km) : 0,6 cm/mm à +1 °C, 0,75 à 0 °C, 1 (« ×10 ») à -3 °C, 1,25 à -8 °C,
# 1,5 à -15 °C (même table que montagne.py et le site, CMM). Pas de tassement ni de fonte : c'est la neige TOMBÉE, pas la hauteur au sol.
# Images : un fond (relief ombré sans neige) et, par jour, un calque transparent (neige fraîche colorée, ombrée) : FR_nf_fond*.webp, FR_nf_J<k>*.webp.
# Premier jour des cartes « Neige à venir » et « Soleil » (28/12, Raph : quatre calculs par jour au lieu de deux le soir) : AUJOURD'HUI pour un calcul fait
# avant 15 h (Paris), demain ensuite (la journée de montagne finit) ; toujours sept jours. Sans cela, le calcul du matin ferait disparaître la carte du jour.
def premier_jour(now, PAR): return int(os.environ['NEIGE_DEBUT']) if os.environ.get('NEIGE_DEBUT') else 0 if now.astimezone(PAR).hour < 15 else 1   # NEIGE_DEBUT : essais
NF_STOPS = [(1, '#6F5FC8'), (5, '#8E6BE3'), (10, '#B072E6'), (20, '#D27AD3'), (30, '#EC86B4'), (50, '#FBAE9F'), (80, '#FFE6CF')]   # cm → couleur (même échelle dans montagne.js, NFS)
_CMM_T, _CMM_V = [-15, -8, -3, 0, 1], [1.5, 1.25, 1.0, .75, .6]
def _tw(t, rh):   # température du thermomètre mouillé (Stull), comme montagne.py
    rh = np.clip(rh, 5, 100); return t * np.arctan(.151977 * np.sqrt(rh + 8.313659)) + np.arctan(t + rh) - np.arctan(rh - 1.676331) + .00391838 * rh ** 1.5 * np.arctan(.023101 * rh) - 4.686035
def _haut(X, G, seuil):
    """plus haute altitude où X (niveaux × points, du bas vers le haut) dépasse encore le seuil ; sous le premier niveau : extrapolé (6,5 °C/km)"""
    n = X.shape[0]; sup = X > seuil; out = np.empty(X.shape[1], 'f4')
    k = np.where(sup.any(0), n - 1 - np.argmax(sup[::-1], 0), -1)
    aucun = k < 0; out[aucun] = np.maximum(0, G[0, aucun] + (X[0, aucun] - seuil) / .0065)
    haut = k == n - 1; out[haut] = G[-1, haut]
    m = ~aucun & ~haut; j = np.where(m)[0]; kk = k[m]
    x0, x1, g0, g1 = X[kk, j], X[kk + 1, j], G[kk, j], G[kk + 1, j]
    out[m] = g0 + (x0 - seuil) / np.where(x0 - x1 == 0, 1e-6, x0 - x1) * (g1 - g0)
    return out

class _Grille:
    """passage d'un champ de modèle (grille régulière ou icosaédrique) à la grille grossière de la carte (quart de la taille de l'image agrandie)"""
    def __init__(s, la, lo, kind, geo):
        s.la, s.lo, s.kind = la, lo, kind
        if kind == 'ico':
            from scipy.spatial import cKDTree
            CLA, CLO = geo; o, so, e, n = FR_BOX; m = (CLA > so - 1.5) & (CLA < n + 1.5) & (CLO > o - 1.5) & (CLO < e + 1.5)
            s.idx = np.where(m)[0]; T = cKDTree(_xyz(CLA[m], CLO[m])); d, ii = T.query(_xyz(la.ravel(), lo.ravel()), k=4); d = d * 6371
            w = 1 / np.maximum(d, .5) ** 2; s.w = (w / w.sum(1, keepdims=True)).astype('f4'); s.ii = s.idx[ii]; s.dist = d[:, 0].reshape(la.shape)
        else:
            s.la0, s.lo0, s.dla, s.dlo = geo; s.dist = np.zeros(la.shape)
    def __call__(s, v):
        if s.kind == 'ico': return (v[s.ii] * s.w).sum(1).reshape(s.la.shape).astype('f4')
        from scipy.ndimage import map_coordinates
        r = (s.la - s.la0) / s.dla; c = ((s.lo - s.lo0) % 360) / s.dlo
        return map_coordinates(v, [r, c], order=1, mode='nearest').astype('f4')

def neige_fraiche(SORTIE, CACHE, log, points=None):
    """images de la neige fraîche cumulée J+1 … J+7 (FR_nf_*.webp) et leur description (jour.json → carte_fr.avenir), ou None.
    points : [(lat, lon, altitude m)] facultatif, pour comparer aux prévisions des stations (renvoyées dans o['_points'], à retirer avant d'écrire)."""
    import re, zoneinfo
    from urllib.parse import unquote
    from concurrent.futures import ThreadPoolExecutor
    from PIL import Image
    from scipy.ndimage import zoom as nzoom, distance_transform_edt, map_coordinates
    T0 = time.time(); R = _relief_fr(CACHE, log)
    if R is None: log('neige fraîche : relief indisponible'); return None
    W, H = fr_taille(FR_W[1]); Wc, Hc = W // 4, int(round(H / 4))
    o_, s_, e_, n_ = FR_BOX; loc = o_ + (np.arange(Wc) + .5) / Wc * (e_ - o_); lac = _iy(_my(n_) - (np.arange(Hc) + .5) / Hc * (_my(n_) - _my(s_)))
    LA, LO = np.meshgrid(lac, loc, indexing='ij')
    z = R[..., 1].astype('f4') * 20; terre = R[..., 2] > 0
    up = lambda a: nzoom(a, (H / Hc, W / Wc), order=1, grid_mode=True, mode='nearest', output=np.float32)
    PAR = zoneinfo.ZoneInfo('Europe/Paris'); now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    d0 = now.astimezone(PAR).date(); fins = [dt.datetime.combine(d0 + dt.timedelta(days=k + 1), dt.time(0), PAR).astimezone(dt.timezone.utc) for k in range(premier_jour(now, PAR), premier_jour(now, PAR) + 7)]
    # ---- sources : lecture d'un champ à une échéance (h entières), avec cache
    def liste(u):
        r = _get(u, log, 60, essais=2); return sorted(set(re.findall(r'href="([^"]+)"', r.text)) - {'../'}) if r is not None else []
    def dwd(mod, hmax, nb_runs=4):
        base = f'https://opendata.dwd.de/weather/nwp/v1/m/{mod}/p'
        for run in liste(f'{base}/TOT_PREC/r/')[::-1][:nb_runs]:
            fm = f'PT{hmax:03d}H00M.grib2'
            if all(fm in liste(f'{base}/{p}/r/{run}s/') for p in ('TOT_PREC', 'SNOWLMT', 'HZEROCL')):
                t = dt.datetime.fromisoformat(unquote(run).strip('/')).replace(tzinfo=dt.timezone.utc)
                return dict(nom=mod, base=base, run=run, t=t, hmax=hmax, pas=liste(f'{base}/TOT_PREC/r/{run}s/'))
        return None
    def dwd_lit(S, p, h):
        r = _get(f"{S['base']}/{p}/r/{S['run']}s/PT{h:03d}H00M.grib2", log, 120)
        if r is None: return None
        k = _grib_msgs(r.content)[0]; v = k['v'].astype('f4')
        if p != 'TOT_PREC': v[(v < -900) | (v > 20000)] = np.nan
        if 'grille' not in S:
            if k.get('gridType') == 'regular_ll':
                dla = (k['latitudeOfLastGridPointInDegrees'] - k['latitudeOfFirstGridPointInDegrees']) / (k['Nj'] - 1)
                S['shape'] = (k['Nj'], k['Ni']); S['grille'] = _Grille(LA, LO, 'reg', (k['latitudeOfFirstGridPointInDegrees'], k['longitudeOfFirstGridPointInDegrees'], dla, k['iDirectionIncrementInDegrees']))
            else:
                g = _D2C.get('d2') if S['nom'] == 'icon-d2' else _D2C.get('eu') if S['nom'] == 'icon-eu' else None
                if g is not None and S['nom'] == 'icon-eu': g = (None, g[2], g[3]) if g[0] == 'ico' else None   # carte_france : ('ico', run, lat, lon, cm)
                if g is not None and len(g[1]) == len(v): CLA, CLO = g[1], g[2]
                else:
                    def c(p_):
                        q = _get(f"{S['base']}/{p_}/r/{S['run']}s/PT000H00M.grib2", log, 300); return _grib_msgs(q.content)[0]['v'] if q is not None else None
                    CLA, CLO = c('CLAT'), c('CLON')
                    if np.nanmax(np.abs(CLA)) < 3.2: CLA, CLO = np.degrees(CLA), np.degrees(CLO)
                S['grille'] = _Grille(LA, LO, 'ico', (CLA, CLO))
        if 'shape' in S: v = v.reshape(S['shape'])
        return v
    def ifs():
        # copie d'AWS (Open Data, même arborescence) d'abord : le serveur d'ECMWF coupe souvent les connexions quand on lui demande beaucoup de morceaux
        # (16/12 : 14 échéances sur 24 perdues, donc 3 jours au lieu de 7) ; lui en secours, échéance par échéance
        for k in range(0, 6):
            d = now.replace(tzinfo=None) - dt.timedelta(hours=12 * k + 7); d = d.replace(hour=d.hour // 12 * 12)
            for b in _ECMWF:
                u = lambda s, e, d=d, b=b: f'{b}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.{e}'
                if _get(u(240, 'index'), log, 60, essais=2) is not None:
                    alt = [lambda s, e, d=d, c=c: f'{c}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.{e}' for c in _ECMWF if c != b]
                    return dict(nom='ifs', u=u, alt=alt, t=d.replace(tzinfo=dt.timezone.utc), hmax=240, pas=list(range(0, 241, 6)))
        return None
    NIV = ['1000', '925', '850', '700', '600']   # jusqu'à 4 200 m environ : au-dessus, la limite pluie-neige est posée à 4 200 m
    # IFS : la France seulement (lat 40-50, lon -4 à 12) découpée dans les champs mondiaux 0,25°
    IB = (slice(int((90 - 50.5) / .25), int((90 - 40.5) / .25) + 1), slice(int((180 - 4) / .25), int((180 + 12.5) / .25) + 1))
    def ifs_charge(S, hs):
        """échéances hs d'IFS : index puis champs ; {h: champs}.
        16/12 : la copie AWS répond « HTTP 503 » (ralentissement demandé) quand on lui envoie ~400 petites requêtes en parallèle ; avec trois essais
        de suite sur le même serveur, le temps de la neige fraîche (NEIGE_FRAICHE_MAX_S) s'épuisait et 7 échéances sur 24 étaient perdues sans bruit
        (5 jours au lieu de 7). Donc : morceaux voisins d'une même échéance regroupés en une seule requête (≈ 4 fois moins de requêtes),
        moins de requêtes à la fois, et à chaque échec on passe à l'autre serveur (AWS ↔ ECMWF) après une courte attente qui s'allonge."""
        import random
        SERV = [S['u']] + list(S.get('alt', []))
        coupe = [0]
        def essai_serveurs(h, e, timeout, **kw):
            for i in range(5):
                if _LIMITE[0] and time.time() > _LIMITE[0]: coupe[0] += 1; return None
                q = _get(SERV[i % len(SERV)](h, e), log, timeout, essais=1, **kw)
                if q is not None: return q
                time.sleep(min(12, 1.5 * 2 ** (i // len(SERV))) + random.random())
            return None
        with ThreadPoolExecutor(4) as ex: IX = dict(zip(hs, ex.map(lambda h: essai_serveurs(h, 'index', 60), hs)))
        T = []
        for h, r in IX.items():
            if r is None: continue
            for x in (json.loads(l) for l in r.text.splitlines() if l.strip()):
                if (x.get('levtype') == 'sfc' and x.get('param') == 'tp') or (x.get('levtype') == 'pl' and x.get('param') in ('t', 'r', 'gh') and x.get('levelist') in NIV):
                    T.append((h, x['param'] + x.get('levelist', ''), x['_offset'], x['_length']))
        # regroupement : par échéance, morceaux triés ; deux morceaux séparés de moins de 1,5 Mo vont dans la même requête (au plus 12 Mo par requête)
        G = []
        for h in sorted({t[0] for t in T}):
            L = sorted((t for t in T if t[0] == h), key=lambda t: t[2])
            for t in L:   # groupe : [échéance, début, fin, longueur, morceaux]
                if G and G[-1][0] == h and t[2] - G[-1][2] <= 1.5e6 and max(G[-1][2], t[2] + t[3]) - G[-1][1] <= 12e6:
                    G[-1][2] = max(G[-1][2], t[2] + t[3]); G[-1][3] = G[-1][2] - G[-1][1]; G[-1][4].append(t)
                else: G.append([h, t[2], t[2] + t[3], t[3], [t]])
        def un(g):
            h, a, _, n, L = g; q = essai_serveurs(h, 'grib2', 120, headers={'Range': f'bytes={a}-{a + n - 1}'})   # même run, même fichier : mêmes décalages sur les deux serveurs
            out = []
            for t in L:
                if q is None: out.append((t, None)); continue
                try:
                    b = q.content[t[2] - a: t[2] - a + t[3]]; k = _grib_msgs(b)[0]; v = k['v'].reshape(k['Nj'], k['Ni'])
                    if k['longitudeOfFirstGridPointInDegrees'] != -180 and k['longitudeOfFirstGridPointInDegrees'] < 1: v = np.roll(v, k['Ni'] // 2, 1)   # 0-360 → -180-180
                    out.append((t, v[IB].astype('f4')))
                except Exception as e: log('   ifs', h, t[1], repr(e)[:120]); out.append((t, None))
            return out
        log(f"   ifs : {len(T)} champs en {len(G)} requêtes")
        F = {h: {} for h in hs}
        with ThreadPoolExecutor(5) as ex:
            for R_ in ex.map(un, G):
                for (h, cle, _, _), v in R_:
                    if v is not None: F[h][cle] = v
        if coupe[0]: log(f"   ifs : {coupe[0]} requêtes abandonnées, temps de la neige fraîche épuisé (NEIGE_FRAICHE_MAX_S)")
        if 'grille' not in S: S['grille'] = _Grille(LA, LO, 'reg', (90 - IB[0].start * .25, -180 + IB[1].start * .25, -.25, .25))
        out = {}
        for h, f in F.items():
            if 'tp' not in f or not all('t' + n in f and 'gh' + n in f and 'r' + n in f for n in NIV): out[h] = None; continue
            Tt = np.stack([f['t' + n] for n in NIV]) - 273.15; G = np.stack([f['gh' + n] for n in NIV]); Rh = np.stack([f['r' + n] for n in NIV]); sh = Tt.shape[1:]; m = len(NIV)
            out[h] = dict(TOT_PREC=f['tp'] * 1000, SNOWLMT=_haut(_tw(Tt, Rh).reshape(m, -1), G.reshape(m, -1), .7).reshape(sh), HZEROCL=_haut(Tt.reshape(m, -1), G.reshape(m, -1), 0).reshape(sh))
        return out
    SRC = []
    try:
        D2 = dwd('icon-d2', 48)
        if D2: SRC.append(D2)
    except Exception as e: log('neige fraîche : ICON-D2 échec', repr(e)[:150])
    EU = None
    try:
        EU = dwd('icon-eu', 120, 6)
        if EU: SRC.append(EU)
    except Exception as e: log('neige fraîche : ICON-EU échec', repr(e)[:150])
    try:
        IF = ifs()
        if IF: SRC.append(IF)
    except Exception as e: log('neige fraîche : IFS échec', repr(e)[:150])
    if not SRC: log('neige fraîche : aucun modèle'); return None
    log('neige fraîche : runs', [(S['nom'], f"{S['t']:%Y-%m-%dT%HZ}") for S in SRC])
    # ---- échéances nécessaires par source, puis téléchargement en parallèle
    D2 = next((S for S in SRC if S['nom'] == 'icon-d2'), None); IF = next((S for S in SRC if S['nom'] == 'ifs'), None)
    court = D2['t'] + dt.timedelta(hours=48) if D2 else now + dt.timedelta(hours=48)   # fin du « court terme » (ICON-D2, sinon ICON-EU)
    b3 = {now + dt.timedelta(hours=3 * i) for i in range(0, 17)}; b3 = {b for b in b3 if b <= court}
    t6 = now.replace(hour=now.hour // 6 * 6); b6 = {t6 + dt.timedelta(hours=6 * i) for i in range(1, 40)}; b6 = {b for b in b6 if b > max(b3)}
    bornes = sorted(b for b in b3 | b6 | set(fins) if now <= b <= fins[-1])
    def pas_de(S, t):
        h = (t - S['t']).total_seconds() / 3600
        if S['nom'] == 'ifs': P_ = S['pas']
        else: P_ = sorted({int(m.group(1)) for f in S['pas'] for m in [re.match(r'PT(\d{3})H00M', f)] if m})
        if h < 0 or h > S['hmax'] or h > P_[-1]: return None
        a = max(p for p in P_ if p <= h); b = min(p for p in P_ if p >= h); return (a, b, 0. if b == a else (h - a) / (b - a))
    def couvre(S, a, b): return pas_de(S, a) is not None and pas_de(S, b) is not None
    # tranche [a, b] → sources : court terme, ICON-D2 (avec ICON-EU dessous pour ses bords, sinon IFS) ; ensuite IFS, sinon ICON-EU
    plan = []
    for a, b in zip(bornes[:-1], bornes[1:]):
        ok_ = {S['nom']: S for S in SRC if couvre(S, a, b)}
        if b <= court and 'icon-d2' in ok_: L = [ok_['icon-d2']] + [ok_[x] for x in ('icon-eu', 'ifs') if x in ok_][:1]
        elif b <= court and 'icon-eu' in ok_: L = [ok_['icon-eu']]
        else: L = [ok_[x] for x in ('ifs', 'icon-eu') if x in ok_][:1]
        alt = [ok_['icon-eu']] if L and L[0]['nom'] == 'ifs' and 'icon-eu' in ok_ else []   # secours : ICON-EU (jusqu'à +120 h) si une échéance d'IFS manque
        plan.append((a, b, L, alt))
    besoin = {}
    for a, b, L, _ in plan:
        for S in L:
            for t in (a, b):
                x = pas_de(S, t); besoin.setdefault(S['nom'], set()).update({x[0], x[1]})
    C = {}
    def charge(S, h):
        try:
            o = {p: dwd_lit(S, p, h) for p in ('TOT_PREC', 'SNOWLMT', 'HZEROCL')}
            return (S['nom'], h), (o if all(v is not None for v in o.values()) else None)
        except Exception as e: log('neige fraîche :', S['nom'], h, repr(e)[:150]); return (S['nom'], h), None
    for S in SRC:   # la grille d'abord (CLAT/CLON une seule fois), puis le reste en parallèle
        hs = sorted(besoin.get(S['nom'], ()))
        if not hs: continue
        if S['nom'] == 'ifs':
            try: C.update({(S['nom'], h): v for h, v in ifs_charge(S, hs).items()})
            except Exception as e: log('neige fraîche : IFS', repr(e)[:150])
            log(f"neige fraîche : ifs {sum(1 for h in hs if C.get(('ifs', h)) is not None)}/{len(hs)} échéances lues ({time.time() - T0:.0f} s)"); continue
        C.update([charge(S, hs[0])])
        if 'grille' in S: log(f"   {S['nom']} : grille {S['grille'].kind}")
        with ThreadPoolExecutor(8) as ex: C.update(ex.map(lambda h, S=S: charge(S, h), hs[1:]))
        n_ok = sum(1 for h in hs if C.get((S['nom'], h)) is not None)
        log(f"neige fraîche : {S['nom']} {n_ok}/{len(hs)} échéances lues ({time.time() - T0:.0f} s)")
    # secours : tranches d'IFS incomplètes → ICON-EU, s'il les couvre (échéances en plus, téléchargées seulement si besoin)
    def manque_(S, a, b): return any(C.get((S['nom'], h)) is None for t in (a, b) for h in pas_de(S, t)[:2])
    sec = {}
    for a, b, L, alt in plan:
        if alt and L and manque_(L[0], a, b):
            for t in (a, b): x = pas_de(alt[0], t); sec.setdefault(alt[0]['nom'], set()).update({x[0], x[1]})
    for S in SRC:
        hs = sorted(h for h in sec.get(S['nom'], ()) if (S['nom'], h) not in C)
        if not hs: continue
        with ThreadPoolExecutor(8) as ex: C.update(ex.map(lambda h, S=S: charge(S, h), hs))
        log(f"neige fraîche : secours {S['nom']} {sum(1 for h in hs if C.get((S['nom'], h)) is not None)}/{len(hs)} échéances ({time.time() - T0:.0f} s)")
    # diagnostic : valeurs absentes de la limite et de l'isotherme sur la France
    for S in SRC:
        x = next((C[(S['nom'], h)] for h in sorted(besoin.get(S['nom'], ())) if C.get((S['nom'], h))), None)
        if x is None: continue
        g = S['grille']; sl, hz = g(np.nan_to_num(x['SNOWLMT'], nan=-1e4)), g(np.nan_to_num(x['HZEROCL'], nan=-1e4))
        med = lambda a: round(float(np.median(a[a > -5000]))) if (a > -5000).any() else None
        log(f"   {S['nom']} : limite absente {float((sl < -5000).mean()):.0%} (médiane {med(sl)} m) ; 0 °C absent {float((hz < -5000).mean()):.0%} (médiane {med(hz)} m)")
    # ---- champs sur la grille grossière à un instant t (interpolés entre deux échéances)
    def champ(S, t, p):
        a, b, f = pas_de(S, t); A, B = C.get((S['nom'], a)), C.get((S['nom'], b))
        if A is None or B is None: return None
        def g(X):
            v = X[p]
            if p != 'TOT_PREC' and p != 'SF':
                v = v.copy()
                if p == 'SNOWLMT':   # limite absente : 300 m sous l'isotherme 0 °C ; tout absent (gel jusqu'au sol) : -500 m
                    hz = X['HZEROCL']; v = np.where(np.isfinite(v), v, np.where(np.isfinite(hz), hz - 300, -500))
                else: v = np.where(np.isfinite(v), v, 0)
            return S['grille'](np.nan_to_num(v).astype('f4'))
        return g(A) * (1 - f) + g(B) * f if f else g(A)
    # fondu au bord d'ICON-D2 : poids 0 hors domaine (cellule la plus proche à plus de 2,5 km), 1 à 15 km du bord
    wD2 = None
    if D2 and 'grille' in D2 and any(S is D2 for _, _, L, _ in plan for S in L):
        dedans = D2['grille'].dist < 2.5
        wD2 = np.clip(distance_transform_edt(dedans) * (e_ - o_) / Wc * 111 * math.cos(math.radians(45)) / 15, 0, 1).astype('f4')
    TAB = np.interp(np.arange(-160, 21) / 10, _CMM_T, _CMM_V).astype('f4')   # rapport cm/mm par dixième de degré, de -16 à +2 °C
    cmm = lambda T: TAB[np.clip(np.rint(np.asarray(T, 'f4') * 10).astype(np.int16) + 160, 0, 180)]
    # points de comparaison (stations) : indices sur la grille grossière
    if points:
        pla = np.array([p[0] for p in points]); plo = np.array([p[1] for p in points]); pz = np.array([p[2] for p in points], 'f4')
        pr = (_my(n_) - _my(pla)) / (_my(n_) - _my(s_)) * Hc - .5; pc = (plo - o_) / (e_ - o_) * Wc - .5; pcum = np.zeros(len(points), 'f4'); PJ = []
    acc = np.zeros((H, W), 'f4'); J = []; src_jour = [set() for _ in fins]; manque = 0; dur = {}; trou = False
    for a, b, L, alt in plan:
        tr = time.time(); parts = []
        for S in (L if not (alt and L and manque_(L[0], a, b)) else alt):
            Pa, Pb = champ(S, a, 'TOT_PREC'), champ(S, b, 'TOT_PREC')
            if Pa is None or Pb is None: continue
            P = np.maximum(Pb - Pa, 0); Lm = (champ(S, a, 'SNOWLMT') + champ(S, b, 'SNOWLMT')) / 2; Z0 = (champ(S, a, 'HZEROCL') + champ(S, b, 'HZEROCL')) / 2
            parts.append((S, P, Lm, Z0))
        if not parts: manque += 1; trou = True   # une tranche sans modèle : les jours suivants seraient sous-estimés, on ne les montre pas
        for i, f in enumerate(fins):
            if a < f: src_jour[i].update(S['nom'] for S, *_ in parts)
        for S_, *_ in parts: S_['fin'] = max(S_.get('fin', b), b)   # dernière heure où la source a servi
        if parts:
            # mélange ICON-D2 / ICON-EU au bord du domaine d'ICON-D2 (sur la grille grossière : le fondu est large)
            if len(parts) == 2 and parts[0][0]['nom'] == 'icon-d2' and wD2 is not None:
                w = wD2; (S1, P1, L1, Z1), (S2, P2, L2, Z2) = parts
                P, Lm, Z0 = P1 * w + P2 * (1 - w), L1 * w + L2 * (1 - w), Z1 * w + Z2 * (1 - w)
            else: _, P, Lm, Z0 = parts[0]
            if float(P.max()) > .05:
                Pf, Lf, Zf = up(P), up(Lm), up(Z0)
                Lf -= z; Lf *= 1 / 70; np.minimum(Lf, 60, out=Lf); np.exp(Lf, out=Lf); Lf += 1   # 1 / part de neige, sans tableau intermédiaire
                Zf -= z; Zf *= .0065; Pf *= cmm(Zf); Pf /= Lf; acc += Pf
            if points:
                q = lambda X: map_coordinates(X, [pr, pc], order=1, mode='nearest')
                pcum += q(P) * (1 / (1 + np.exp(-(pz - q(Lm)) / 70))) * cmm((q(Z0) - pz) * .0065)
        dur['tranches'] = dur.get('tranches', 0) + time.time() - tr
        for i, f in enumerate(fins):
            if b == f and not trou: J.append(acc.copy()); PJ.append(pcum.copy()) if points else None
    if manque: log('neige fraîche : tranches sans modèle', manque, '; jours gardés (complets) :', len(J))
    if not J: log('neige fraîche : aucun jour complet'); return None
    log(f"neige fraîche : cumul calculé ({dur.get('tranches', 0):.0f} s pour {len(plan)} tranches de 3 ou 6 h)")
    # ---- images : fond (relief ombré sans neige) et calques par jour
    sh = R[..., 0].astype('f4') / 128; ombre = np.clip(.42 + .62 * sh, .3, 1.25)[..., None]
    fond = np.empty((H, W, 3), 'f4'); fond[:] = _hex('#0F2342'); fond[terre] = _hex('#3A475F'); fond = np.where(terre[..., None], fond * ombre, fond)
    o = dict(t0=f'{now:%Y-%m-%dT%HZ}', src=[], fond='FR_nf_fond.webp', fond_zoom='FR_nf_fond_zoom.webp', jours=[], paliers=[s[0] for s in NF_STOPS], fichiers=[])
    NOMS = {'icon-d2': 'DWD ICON-D2 2,2 km', 'icon-eu': 'DWD ICON-EU 6,5 km', 'ifs': 'ECMWF IFS 0,25°'}
    for S in SRC:
        if any(S['nom'] in s for s in src_jour): o['src'].append(dict(nom=NOMS[S['nom']], run=f"{S['t']:%Y-%m-%dT%HZ}", jusqua=f"{S.get('fin', fins[-1]):%Y-%m-%dT%HZ}"))
    def sauve(img, nom, w, q, rgba=False):
        im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGBA' if rgba else 'RGB')
        if w != W: im = im.resize(fr_taille(w), Image.LANCZOS)
        kw = dict(quality=q, method=6)
        if rgba: kw['alpha_quality'] = 60
        im.save(os.path.join(SORTIE, nom), 'WEBP', **kw); o['fichiers'].append(nom); return os.path.getsize(os.path.join(SORTIE, nom))
    poids = sauve(fond, 'FR_nf_fond.webp', FR_W[0], 76) + sauve(fond, 'FR_nf_fond_zoom.webp', FR_W[1], 72)
    C_ = np.array([_hex(c) for _, c in NF_STOPS], 'f4'); bins = np.array([s[0] for s in NF_STOPS], 'f4')
    for k, cm in enumerate(J):
        cm = np.where(terre, cm, 0); cls = np.clip(np.searchsorted(bins, cm, side='right') - 1, 0, len(bins) - 1)
        img = np.zeros((H, W, 4), 'f4'); img[..., :3] = C_[cls] * np.clip(.62 + .45 * sh, .45, 1.15).astype('f4')[..., None]
        img[..., 3] = np.clip((cm - .7) / .5, 0, 1) * 255
        nom = f'FR_nf_J{k + 1}.webp'; nz_ = f'FR_nf_J{k + 1}_zoom.webp'
        poids += sauve(img, nom, FR_W[0], 72, True) + sauve(img, nz_, FR_W[1], 66, True)
        nv, pv = valeurs_png(SORTIE, f'FR_nf_v{k + 1}.png', np.clip(np.rint(np.sqrt(np.maximum(cm, 0)) * 16), 0, 255)); o['fichiers'].append(nv); poids += pv   # cm = (v / 16)²
        # grille fine (pleine taille, ≈ 340 m, sans perte) pour le relief net au zoom de la page Montagne : chargée seulement une fois zoomé, le jour affiché
        nfin = f'FR_nf_fin{k + 1}.webp'; Image.fromarray(np.clip(np.rint(np.sqrt(np.maximum(cm, 0)) * 16), 0, 254).astype(np.uint8), 'L').save(os.path.join(SORTIE, nfin), 'WEBP', lossless=True, quality=100, method=6)
        o['fichiers'].append(nfin); poids += os.path.getsize(os.path.join(SORTIE, nfin))
        dj = (fins[k] - dt.timedelta(hours=1)).astimezone(PAR).date()
        m = terre & (cm >= 1)
        o['jours'].append(dict(jour=dj.isoformat(), img=nom, zoom=nz_, val=nv, fin=nfin, max=int(round(float(cm.max()))), part=round(float(m.sum() / max(1, terre.sum())), 3),
                               src=[NOMS[x] for x in ('icon-d2', 'icon-eu', 'ifs') if x in src_jour[k]]))
    if points: o['_points'] = [[round(float(v), 1) for v in p] for p in PJ]
    na, pa = altitudes_png(SORTIE, R); o['fichiers'].append(na); poids += pa
    o['valeurs'] = dict(alt=na, taille=taille_val(), code='cm = (v / 16)² ; altitude = v × 20 m (0 : mer)')
    o['taille_vue'] = list(fr_taille(FR_W[0])); o['box'] = list(FR_BOX)
    log(f"neige fraîche : {len(J)} jours, max {[j['max'] for j in o['jours']]} cm, {poids / 1e3:.0f} Ko d'images, {time.time() - T0:.0f} s au total")
    return o


# ====================================================================== soleil en montagne (page Montagne et ski, couche « Soleil »)
# Heures de soleil de sept jours, d'aujourd'hui (calcul fait avant 15 h) ou de demain (jour de Paris), sur le relief de la carte des massifs (même cadrage et même relief que la neige fraîche).
# Sources (données ouvertes, sans clé) : il n'y a pas de durée d'ensoleillement dans les données ouvertes ICON, on la tire du rayonnement solaire reçu au sol,
# comme les prévisions des villes (collecte.py) :
#   - J+1 : DWD ICON-D2 2,2 km (rayonnement direct ASWDIR_S + diffus ASWDIFD_S, moyennes depuis le début du run), ICON-EU 6,5 km hors de son domaine
#     (Pyrénées, Corse), fondu sur 15 km au bord ;
#   - J+2 … J+4 : DWD ICON-EU 6,5 km (mêmes champs, jusqu'à +120 h) : sa grille fine voit encore les vallées des grands massifs ;
#   - J+5 … J+7 : ECMWF IFS 0,25° (rayonnement reçu ssrd, relief z), le meilleur modèle en moyenne à ces échéances, mais trop grossier pour bien voir une
#     mer de nuages.
#   Pour chaque tranche (1 h, puis 3 ou 6 h) : indice de ciel clair kc = rayonnement reçu / rayonnement par ciel clair (formule de Haurwitz, majorée de 6 % par km
#   d'altitude), part au soleil = (kc - 0,5) / 0,4 bornée à [0, 1] (réglage vérifié pour IFS sur 150 stations, collecte.py), fois la part de la tranche
#   où le soleil dépasse 4° de hauteur. La somme sur le jour donne les heures de soleil de chaque cellule du modèle, à l'altitude de la cellule.
# Ramené au relief (MER DE NUAGES) : le relief sert de sonde verticale, comme pour les stations (montagne.py) : autour de chaque point de la carte, les cellules
# du modèle à différentes altitudes donnent le soleil selon l'altitude (régression locale en x, y et altitude : 6 km et 150 m pour ICON-D2, 12 km et 200 m pour
# ICON-EU, 30 km et 250 m pour IFS) ; chaque pixel (≈ 340 m) prend la valeur de son altitude. Une vallée sous le stratus reste grise et les sommets qui dépassent
# sont au soleil ; l'altitude du sommet de la mer de nuages par massif est tirée du profil « soleil selon l'altitude » (mer_nuages ci-dessous).
# Images : une carte complète par jour (relief ombré, couleur = part du jour au soleil, du gris au doré) : FR_so_J<k>.webp et FR_so_J<k>_zoom.webp.
# ---- grilles de valeurs pour le survol de la carte (page Montagne et ski) : PNG en niveaux de gris 8 bits, sans perte, un pixel sur 4 de l'image agrandie
# (700 px de large, ≈ 1,4 km ; valeur et altitude au CENTRE du bloc, donc au même point), chargées par la page au premier survol seulement.
VAL_PAS = 4
def valeurs_png(SORTIE, nom, code):
    """écrit une grille de valeurs (uint8, taille de l'image agrandie) en PNG, un pixel sur VAL_PAS ; renvoie (nom, poids en octets)"""
    from PIL import Image
    a = np.asarray(code)[VAL_PAS // 2::VAL_PAS, VAL_PAS // 2::VAL_PAS]
    Image.fromarray(np.ascontiguousarray(a).astype(np.uint8), 'L').save(os.path.join(SORTIE, nom), 'PNG', optimize=True); return nom, os.path.getsize(os.path.join(SORTIE, nom))
def altitudes_png(SORTIE, R):
    """altitude des points des grilles de valeurs : 0 = mer, sinon altitude / 20 m (au moins 1) ; FR_alt_v.png"""
    return valeurs_png(SORTIE, 'FR_alt_v.png', np.where(R[..., 2] > 0, np.maximum(R[..., 1], 1), 0))
def taille_val(): W, H = fr_taille(FR_W[1]); return [len(range(VAL_PAS // 2, W, VAL_PAS)), len(range(VAL_PAS // 2, H, VAL_PAS))]

SOL_STOPS = [(0, '#4B5568'), (.2, '#737986'), (.4, '#A89E7E'), (.6, '#D8B85A'), (.8, '#F3C83F'), (1, '#FFE066')]   # part du jour au soleil → couleur (même échelle dans montagne.js, SOLS)
SOL_ZK = np.arange(0, 4801, 200).astype('f4')   # altitudes des tables de la régression (m)
SOL_MASSIFS = [('Alpes du Nord', 45.0, 46.45, 5.6, 7.2), ('Alpes du Sud', 43.75, 45.0, 5.6, 7.7), ('Pyrénées', 42.3, 43.25, -1.8, 3.2), ('Massif central', 44.6, 46.0, 2.2, 4.2),
               ('Jura', 46.2, 47.4, 5.6, 7.0), ('Vosges', 47.7, 48.5, 6.6, 7.4), ('Corse', 41.3, 43.05, 8.5, 9.6)]   # (nom, sud, nord, ouest, est)
SOL_TUILE = 24   # côté des tuiles de la régression, en pixels de l'image agrandie (≈ 8 km)

def _ciel_clair(la, lo, z, t0, t1, pas_min=10):
    """éclairement moyen par ciel clair (Haurwitz, majoré de 6 % par km d'altitude, W/m²) et part du temps où le soleil dépasse 4°, entre t0 et t1 (UTC)"""
    la_r = np.radians(np.asarray(la, 'f8')); lo = np.asarray(lo, 'f8'); n = max(1, int(round((t1 - t0).total_seconds() / 60 / pas_min)))
    G = np.zeros(la_r.shape); P = np.zeros(la_r.shape); s4 = math.sin(math.radians(4))
    for i in range(n):
        t = t0 + (t1 - t0) * ((i + .5) / n); j = t.timetuple().tm_yday; de = math.radians(-23.44 * math.cos(2 * math.pi * (j + 10) / 365))
        cz = np.sin(la_r) * math.sin(de) + np.cos(la_r) * math.cos(de) * np.cos(np.radians((t.hour + t.minute / 60 + t.second / 3600 - 12) * 15 + lo))
        G += np.where(cz > 0, 1098 * cz * np.exp(-.057 / np.maximum(cz, 1e-3)), 0); P += cz > s4
    return (G / n * (1 + .06 * np.maximum(np.asarray(z, 'f8'), 0) / 1000)).astype('f4'), (P / n).astype('f4')

def mer_nuages(z, f, n_min=40):
    """sommet d'une mer de nuages d'après le profil d'un massif : z altitudes des pixels (m), f part du jour au soleil (0-1).
    Mer de nuages si, sous une altitude Z, le soleil manque (part moyenne <= 0,35) et qu'au-dessus il domine (moyenne >= 0,65, aucune tranche de 100 m
    sous 0,45), avec au moins 10 % du relief de chaque côté et 0,35 d'écart. Renvoie (Z arrondi à 100 m, part en bas, part en haut) ou None."""
    ok = np.isfinite(f) & (z > 0); z, f = z[ok], f[ok]
    if len(z) < 500: return None
    q = (z // 100).astype(int); K = [k for k in np.unique(q) if (q == k).sum() >= n_min]
    if len(K) < 4: return None
    nb = np.array([(q == k).sum() for k in K], 'f8'); fb = np.array([f[q == k].mean() for k in K]); tot = nb.sum()
    for i in range(1, len(K)):
        b, h = slice(0, i), slice(i, None)
        if nb[b].sum() < .1 * tot or nb[h].sum() < .1 * tot: continue
        fbas, fhaut = (fb[b] * nb[b]).sum() / nb[b].sum(), (fb[h] * nb[h]).sum() / nb[h].sum()
        if fbas <= .35 and fhaut >= .65 and fb[h].min() >= .45 and fhaut - fbas >= .35:
            # sommet : là où le profil passe 0,5 entre la dernière tranche grise et la première ensoleillée
            j = i; a0, a1 = fb[j - 1], fb[j]; Z = K[j - 1] * 100 + 50 + (K[j] - K[j - 1]) * 100 * (.5 - a0) / max(a1 - a0, 1e-3) if a0 < .5 <= a1 else K[j] * 100
            return int(round(Z / 100) * 100), round(float(fbas), 2), round(float(fhaut), 2)
    return None

def soleil_montagne(SORTIE, CACHE, log, stations=None, diag=None, debut=None, force=None):
    """images des heures de soleil J+1 … J+7 (FR_so_*.webp) et leur description (jour.json → carte_fr.soleil), ou None.
    stations : [{'id', 'la', 'lo', 'h', 'b'}] (stations3d.json) : heures de soleil en haut et en bas de chaque station, par jour.
    diag : dict facultatif, rempli des profils « soleil selon l'altitude » de chaque massif ; debut : premier jour (1 = demain ; 0 = aujourd'hui ; None : selon l'heure, voir premier_jour) ;
    force : {jour: [sources]} pour imposer un modèle (essais)."""
    import re, zoneinfo
    from urllib.parse import unquote
    from concurrent.futures import ThreadPoolExecutor
    from PIL import Image
    from scipy.ndimage import map_coordinates, distance_transform_edt
    from scipy.spatial import cKDTree
    T0 = time.time(); R = _relief_fr(CACHE, log)
    if R is None: log('soleil : relief indisponible'); return None
    W, H = fr_taille(FR_W[1]); o_, s_, e_, n_ = FR_BOX
    z = R[..., 1].astype('f4') * 20; terre = R[..., 2] > 0; sh = R[..., 0].astype('f4') / 128
    # tuiles de la régression (centres), dans la même projection que l'image
    Wt, Ht = int(math.ceil(W / SOL_TUILE)), int(math.ceil(H / SOL_TUILE))
    tlo = o_ + ((np.arange(Wt) + .5) * SOL_TUILE) / W * (e_ - o_); tla = _iy(_my(n_) - ((np.arange(Ht) + .5) * SOL_TUILE) / H * (_my(n_) - _my(s_)))
    LAt, LOt = np.meshgrid(tla, tlo, indexing='ij'); km_t = SOL_TUILE * (e_ - o_) / W * 111.32 * math.cos(math.radians(45))
    PAR = zoneinfo.ZoneInfo('Europe/Paris'); now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0); d0 = now.astimezone(PAR).date()
    debut = premier_jour(now, PAR) if debut is None else debut
    JOURS = [d0 + dt.timedelta(days=k) for k in range(debut, debut + 7)]
    bornes = lambda d: (dt.datetime.combine(d, dt.time(0), PAR).astimezone(dt.timezone.utc), dt.datetime.combine(d + dt.timedelta(days=1), dt.time(0), PAR).astimezone(dt.timezone.utc))
    # ---- sources
    def liste(u):
        r = _get(u, log, 60, essais=2); return sorted(set(re.findall(r'href="([^"]+)"', r.text)) - {'../'}) if r is not None else []
    def dwd(mod, hmin, nb_runs=6, avant=None):
        base = f'https://opendata.dwd.de/weather/nwp/v1/m/{mod}/p'; t_ = lambda run: dt.datetime.fromisoformat(unquote(run).strip('/')).replace(tzinfo=dt.timezone.utc)
        for run in [x for x in liste(f'{base}/ASWDIR_S/r/')[::-1] if avant is None or t_(x) <= avant][:nb_runs]:
            pas = {int(m.group(1)) for f in liste(f'{base}/ASWDIR_S/r/{run}s/') for m in [re.match(r'PT(\d{3})H00M\.grib2', f)] if m}
            if pas and max(pas) >= hmin and f'PT{max(pas):03d}H00M.grib2' in liste(f'{base}/ASWDIFD_S/r/{run}s/'):
                return dict(nom=mod, base=base, run=run, t=t_(run), pas=sorted(pas))
        return None
    def dwd_champ(S, p, h):
        r = _get(f"{S['base']}/{p}/r/{S['run']}s/PT{h:03d}H00M.grib2", log, 120)
        return None if r is None else _grib_msgs(r.content)[0]['v'].astype('f4')
    def dwd_geo(S):
        """cellules du modèle autour de la France : lat, lon, altitude (ICON-D2 : grille déjà lue par epaisseur(), sinon CLAT, CLON, HSURF)"""
        g = _D2C.get('d2') if S['nom'] == 'icon-d2' else None
        if g is not None: CLA, CLO, Z = g[1], g[2], g[4]
        else:
            with ThreadPoolExecutor(3) as ex: CLA, CLO, Z = ex.map(lambda p: dwd_champ(S, p, 0), ('CLAT', 'CLON', 'HSURF'))
        if CLA is None or CLO is None or Z is None: return False
        if np.nanmax(np.abs(CLA)) < 3.2: CLA, CLO = np.degrees(CLA), np.degrees(CLO)
        S['m'] = np.where((CLA > s_ - 1.2) & (CLA < n_ + 1.2) & (CLO > o_ - 1.2) & (CLO < e_ + 1.2))[0]; S['la'], S['lo'], S['z'] = CLA[S['m']], CLO[S['m']], Z[S['m']].astype('f4'); return True
    def ifs():
        U = 'https://data.ecmwf.int/forecasts'
        for k in range(0, 6):
            d = now.replace(tzinfo=None) - dt.timedelta(hours=12 * k + 7); d = d.replace(hour=d.hour // 12 * 12)
            u = lambda s, e, d=d: f'{U}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.{e}'
            if _get(u(240, 'index'), log, 60, essais=1) is not None:
                return dict(nom='ifs', u=u, t=d.replace(tzinfo=dt.timezone.utc), pas=list(range(0, 145, 3)) + list(range(150, 241, 6)))
        return None
    IB = (slice(int((90 - 50.5) / .25), int((90 - 40.5) / .25) + 1), slice(int((180 - 4) / .25), int((180 + 12.5) / .25) + 1))
    def ifs_champ(S, h, p):
        r = _get(S['u'](h, 'index'), log, 60)
        if r is None: return None
        x = next((y for y in (json.loads(l) for l in r.text.splitlines() if l.strip()) if y.get('levtype') == 'sfc' and y.get('param') == p), None)
        if x is None: return None
        q = _get(S['u'](h, 'grib2'), log, 120, headers={'Range': f"bytes={x['_offset']}-{x['_offset'] + x['_length'] - 1}"})
        if q is None: return None
        k = _grib_msgs(q.content)[0]; v = k['v'].reshape(k['Nj'], k['Ni'])
        if k['longitudeOfFirstGridPointInDegrees'] != -180 and k['longitudeOfFirstGridPointInDegrees'] < 1: v = np.roll(v, k['Ni'] // 2, 1)
        return v[IB].astype('f4').ravel()
    SRC = {}
    for mod, hmin in (('icon-d2', 45), ('icon-eu', 100)):
        try:
            S = dwd(mod, hmin)
            if S and dwd_geo(S): SRC[mod] = S
        except Exception as e: log('soleil :', mod, 'échec', repr(e)[:150])
    try:
        S = ifs()
        if S:
            zz = ifs_champ(S, 0, 'z')
            if zz is not None:
                la_, lo_ = np.meshgrid(90 - np.arange(IB[0].start, IB[0].stop) * .25, -180 + np.arange(IB[1].start, IB[1].stop) * .25, indexing='ij')
                S.update(la=la_.ravel().astype('f4'), lo=lo_.ravel().astype('f4'), z=(zz / 9.80665).astype('f4'), m=None); SRC['ifs'] = S
    except Exception as e: log('soleil : IFS échec', repr(e)[:150])
    if not SRC: log('soleil : aucun modèle'); return None
    log('soleil : runs', [(k, f"{S['t']:%Y-%m-%dT%HZ}", len(S['la']), f"échéances {S['pas'][0]}…{S['pas'][-1]} ({len(S['pas'])})") for k, S in SRC.items()])
    # ---- tranches de chaque jour pour une source : entre deux échéances disponibles, celles qui touchent la journée (soleil levé quelque part sur la carte) ;
    # None si la source ne couvre pas toute la journée
    coins = (np.array([s_, s_, n_, n_, (s_ + n_) / 2]), np.array([o_, e_, o_, e_, (o_ + e_) / 2])); CJ = {}
    def journee(d):
        if d not in CJ:
            a, b = bornes(d); hs = [a + dt.timedelta(hours=i) for i in range(int(round((b - a).total_seconds() / 3600)))]
            lev = [t for t in hs if float(_ciel_clair(*coins, 0, t, t + dt.timedelta(hours=1), 10)[0].max()) > 1]
            CJ[d] = (lev[0], lev[-1] + dt.timedelta(hours=1))
        return CJ[d]
    def tranches(S, d):
        a, b = journee(d); P_ = S['pas']; out = []
        for h0, h1 in zip(P_[:-1], P_[1:]):
            t0, t1 = S['t'] + dt.timedelta(hours=h0), S['t'] + dt.timedelta(hours=h1)
            if t1 > a and t0 < b: out.append((h0, h1, t0, t1))
        return out if out and out[0][2] <= a and out[-1][3] >= b else None
    # aujourd'hui (calcul du matin ou de midi) : le run le plus récent parti avant le lever du soleil, pour compter la journée entière et pas seulement la fin
    if debut == 0:
        for mod, hmin in (('icon-d2', 45), ('icon-eu', 100)):
            S = SRC.get(mod)
            if S is None or tranches(S, JOURS[0]): continue
            try:
                S0 = dwd(mod, hmin, nb_runs=3, avant=journee(JOURS[0])[0])
                if S0: S0.update({c: S[c] for c in ('m', 'la', 'lo', 'z')}); SRC[mod + '@jour'] = S0; log('soleil :', mod, 'pour aujourd’hui, run', f"{S0['t']:%Y-%m-%dT%HZ}")
            except Exception as e: log('soleil :', mod, 'run du matin échec', repr(e)[:150])
    base_ = lambda nom: nom.split('@')[0]
    # ---- quel modèle pour quel jour
    plan = {}
    for k, d in enumerate(JOURS, 1):
        L = []; j_ = (d - d0).days
        for nom in ((('icon-d2', 'icon-d2@jour', 'icon-eu', 'icon-eu@jour') if j_ == 0 else ('icon-d2', 'icon-eu')) if j_ <= 1 else ('icon-eu',) if j_ <= 4 else ()) + ('ifs', 'icon-eu'):
            if nom in SRC and nom not in L and tranches(SRC[nom], d): L.append(nom)
        # J+1 : ICON-D2 et, hors de son domaine, ICON-EU (sinon IFS) ; les autres jours : la première source qui couvre
        plan[k] = L[:2] if L and base_(L[0]) == 'icon-d2' else L[:1]
        if force and k in force: plan[k] = [n for n in force[k] if n in SRC and tranches(SRC[n], d)]
    log('soleil : plan', {k: v for k, v in plan.items()}, '; jours couverts', {n: [k for k, d in enumerate(JOURS, 1) if tranches(S, d)] for n, S in SRC.items()})
    # ---- téléchargements (en parallèle) : énergie cumulée depuis le début du run à chaque échéance utile
    besoin = {}
    for k, L in plan.items():
        for nom in L:
            for h0, h1, *_ in tranches(SRC[nom], JOURS[k - 1]): besoin.setdefault(nom, set()).update({h0, h1})
    EN = {}
    def charge(cle):
        nom, h = cle; S = SRC[nom]
        try:
            if h == 0: return cle, np.zeros(len(S['la']), 'f4')
            if nom == 'ifs':
                v = ifs_champ(S, h, 'ssrd'); return cle, (None if v is None else v / 3600)   # J/m² → Wh/m²
            a, b = dwd_champ(S, 'ASWDIR_S', h), dwd_champ(S, 'ASWDIFD_S', h)
            if a is None or b is None: return cle, None
            return cle, ((a[S['m']] + b[S['m']]) * h).astype('f4')   # moyenne depuis le début (W/m²) × durée (h) = Wh/m²
        except Exception as e: log('soleil :', nom, h, repr(e)[:120]); return cle, None
    with ThreadPoolExecutor(12) as ex: EN.update(ex.map(charge, [(n, h) for n, hs in besoin.items() for h in sorted(hs)]))
    log(f"soleil : {sum(v is not None for v in EN.values())}/{len(EN)} échéances lues ({time.time() - T0:.0f} s), " + ', '.join(f'{n} {len(hs)}' for n, hs in besoin.items()))
    # ---- heures de soleil par cellule, puis régression vers les tuiles (table par altitude)
    REG = {'icon-d2': (6., 150., 100), 'icon-eu': (12., 200., 60), 'ifs': (30., 250., 30)}
    PT = _xyz(LAt.ravel(), LOt.ravel())
    def heures(nom, d):
        S = SRC[nom]; h_ = np.zeros(len(S['la']), 'f4')
        for h0, h1, t0, t1 in tranches(S, d):
            A, B = EN.get((nom, h0)), EN.get((nom, h1))
            if A is None or B is None: return None
            G = (B - A) / (h1 - h0); Gc, P = _ciel_clair(S['la'], S['lo'], S['z'], t0, t1)
            h_ += np.where(Gc > 5, (h1 - h0) * P * np.clip((G / np.maximum(Gc, 1e-3) - .5) / .4, 0, 1), 0)
        return h_
    def table(nom, v):
        S = SRC[nom]; Lh, sz, K = REG[base_(nom)]
        if 'arbre' not in S: S['arbre'] = cKDTree(_xyz(S['la'], S['lo']))
        out = np.empty((len(SOL_ZK), len(PT)), 'f4'); dist = np.empty(len(PT), 'f4')
        for a in range(0, len(PT), 2500):
            d_, ii = S['arbre'].query(PT[a:a + 2500], k=K); d_ = d_ * 6371; dist[a:a + 2500] = d_[:, 0]
            vv = v[ii]; bon = np.isfinite(vv); vv = np.where(bon, vv, 0)   # cellules sans valeur (bord du domaine) : écartées
            E = np.where(bon[:, None, :], (d_ / Lh)[:, None, :] ** 2 + ((S['z'][ii][:, None, :] - SOL_ZK[None, :, None]) / sz) ** 2, np.inf)
            mn = E.min(2, keepdims=True); w = np.exp(-(E - np.where(np.isfinite(mn), mn, 0)))
            with np.errstate(invalid='ignore', divide='ignore'): out[:, a:a + 2500] = ((w * vv[:, None, :]).sum(2) / w.sum(2)).T
        return out.reshape(len(SOL_ZK), Ht, Wt), dist.reshape(Ht, Wt)
    # pixels → coordonnées dans les tables (altitude, tuile)
    yy, xx = np.mgrid[0:H, 0:W].astype('f4'); cz_ = np.clip(z / 200, 0, len(SOL_ZK) - 1); cy_ = (yy + .5) / SOL_TUILE - .5; cx_ = (xx + .5) / SOL_TUILE - .5; del yy, xx
    def tuile_de(la, lo):
        return (_my(n_) - _my(np.asarray(la))) / (_my(n_) - _my(s_)) * H / SOL_TUILE - .5, (np.asarray(lo) - o_) / (e_ - o_) * W / SOL_TUILE - .5
    ST = [s for s in (stations or []) if s.get('la') is not None and o_ <= s['lo'] <= e_ and s_ <= s['la'] <= n_]
    if ST: sy, sx = tuile_de([s['la'] for s in ST], [s['lo'] for s in ST])
    o = dict(t0=f'{now:%Y-%m-%dT%HZ}', src=[], jours=[], paliers=[s[0] for s in SOL_STOPS], stations={s['id']: [] for s in ST}, fichiers=[])
    NOMS = {'icon-d2': 'DWD ICON-D2 2,2 km', 'icon-eu': 'DWD ICON-EU 6,5 km', 'ifs': 'ECMWF IFS 0,25°'}
    stops = np.array([s[0] for s in SOL_STOPS]); C_ = np.array([_hex(c) for _, c in SOL_STOPS], 'f4')
    fond = np.empty((H, W, 3), 'f4'); fond[:] = _hex('#0F2342'); ombre = np.clip(.5 + .58 * sh, .4, 1.22)[..., None]
    def sauve(img, nom, w, q):
        im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB')
        if w != W: im = im.resize(fr_taille(w), Image.LANCZOS)
        im.save(os.path.join(SORTIE, nom), 'WEBP', quality=q, method=6); o['fichiers'].append(nom); return os.path.getsize(os.path.join(SORTIE, nom))
    poids = 0; utilises = set(); dur = dict(heures=0., tables=0., pixels=0., images=0.)
    for k, d in enumerate(JOURS, 1):
        L = plan.get(k) or []; T3 = None; t1_ = time.time()
        HH = {nom: heures(nom, d) for nom in L}; L = [n for n in L if HH[n] is not None]; dur['heures'] += time.time() - t1_; t1_ = time.time()
        if not L:
            log('soleil : jour', d, 'sans modèle')
            if d == d0: continue   # aujourd'hui sans modèle complet : les jours suivants restent
            break
        T3, dist = table(L[0], HH[L[0]])
        if len(L) == 2:   # ICON-D2 dans son domaine (cellule la plus proche à moins de 3 km), ICON-EU dehors, fondu sur 15 km
            T3b, _ = table(L[1], HH[L[1]]); w = np.clip(distance_transform_edt(dist < 3) * km_t / 15, 0, 1).astype('f4')
            T3 = np.where((w > 0) & np.isfinite(T3), np.nan_to_num(T3) * w + T3b * (1 - w), T3b)
        dur['tables'] += time.time() - t1_; t1_ = time.time()
        utilises.update(L)
        # heures possibles (soleil au-dessus de 4°) de chaque tuile ce jour-là
        a, b = bornes(d); _, Pj = _ciel_clair(LAt.ravel(), LOt.ravel(), 0, a, b, 10); poss = (Pj * (b - a).total_seconds() / 3600).reshape(Ht, Wt)
        Hp = map_coordinates(T3, [cz_, cy_, cx_], order=1, mode='nearest'); Pp = map_coordinates(poss, [cy_, cx_], order=1, mode='nearest')
        fr_ = np.clip(Hp / np.maximum(Pp, .5), 0, 1); dur['pixels'] += time.time() - t1_; t1_ = time.time()
        if not np.isfinite(fr_[terre]).all(): log(f'soleil : {d} pixels sans valeur', int((~np.isfinite(fr_) & terre).sum()))
        # massifs : mer de nuages, part moyenne au-dessus de 1 000 m
        la_p = _iy(_my(n_) - (np.arange(0, H, 2) + .5) / H * (_my(n_) - _my(s_))); lo_p = o_ + (np.arange(0, W, 2) + .5) / W * (e_ - o_)
        zs, fs, ts = z[::2, ::2], fr_[::2, ::2], terre[::2, ::2]; mers = []; mas = []
        for nm, sud, nord, oue, est in SOL_MASSIFS:
            m = ts & (la_p[:, None] >= sud) & (la_p[:, None] <= nord) & (lo_p[None, :] >= oue) & (lo_p[None, :] <= est)
            r_ = mer_nuages(zs[m], fs[m])
            if diag is not None: q_ = (zs[m] // 200).astype(int); diag.setdefault(d.isoformat(), {})[nm] = [(int(k * 200), round(float(np.nanmean(fs[m][q_ == k])), 2), int((q_ == k).sum())) for k in np.unique(q_)]
            if r_: mers.append(dict(r=nm, z=r_[0], bas=r_[1], haut=r_[2]))
            mh = m & (zs >= 1000)
            if mh.sum() > 200: mas.append(dict(r=nm, h=round(float(np.mean(fs[mh] * Pp[::2, ::2][mh])), 1), p=round(float(np.mean(fs[mh])), 2)))
        # stations : heures de soleil en haut et en bas
        if ST:   # plafonnées à la durée du jour possible à la station (soleil au-dessus de 4°) : jamais plus d'heures que de jour
            _, Ps = _ciel_clair([s['la'] for s in ST], [s['lo'] for s in ST], 0, a, b, 10); Ps = Ps * (b - a).total_seconds() / 3600
            for zk in ('h', 'b'):
                zz = np.clip(np.array([s[zk] for s in ST], 'f4') / 200, 0, len(SOL_ZK) - 1); v = np.minimum(map_coordinates(T3, [zz, sy, sx], order=1, mode='nearest'), Ps)
                for s, x in zip(ST, v): (o['stations'][s['id']].append([round(float(x), 1)]) if zk == 'h' else o['stations'][s['id']][-1].append(round(float(x), 1)))
        # image : relief ombré, couleur selon la part du jour au soleil
        img = fond.copy(); col = np.stack([np.interp(np.nan_to_num(fr_, nan=.3), stops, C_[:, c]) for c in range(3)], -1).astype('f4')
        col[~np.isfinite(fr_)] = _hex('#3A475F'); img[terre] = (col * ombre)[terre]; nom, nz_ = f'FR_so_J{k}.webp', f'FR_so_J{k}_zoom.webp'
        pj = sauve(img, nom, FR_W[0], 74) + sauve(img, nz_, FR_W[1], 68)
        nv, pv = valeurs_png(SORTIE, f'FR_so_v{k}.png', np.where(np.isfinite(Hp), np.clip(np.rint(np.minimum(np.nan_to_num(Hp), Pp) * 16), 0, 254), 255)); o['fichiers'].append(nv)
        # grille fine (pleine taille, ≈ 340 m, sans perte) : part du jour au soleil × 250 par pas de 0,02 (255 : inconnu ou mer), pour le relief net au zoom
        sfin = f'FR_so_fin{k}.webp'; Image.fromarray(np.where(terre & np.isfinite(fr_), np.rint(np.nan_to_num(fr_) * 50) * 5, 255).astype(np.uint8), 'L').save(os.path.join(SORTIE, sfin), 'WEBP', lossless=True, quality=100, method=6)
        o['fichiers'].append(sfin); pj += os.path.getsize(os.path.join(SORTIE, sfin))
        pj += pv; poids += pj; dur['images'] += time.time() - t1_
        o['jours'].append(dict(jour=d.isoformat(), img=nom, zoom=nz_, val=nv, fin=sfin, src=list(dict.fromkeys(NOMS[base_(x)] for x in L)), mer=mers, massifs=mas, poss=round(float(np.median(poss)), 1)))
        log(f"soleil : {d} ({'+'.join(L)}) mer de nuages {[(x['r'], x['z']) for x in mers]} ; au-dessus de 1 000 m {[(x['r'], x['h']) for x in mas]} ; {pj / 1e3:.0f} Ko")
    if not o['jours']: return None
    for nom in ('icon-d2', 'icon-d2@jour', 'icon-eu', 'icon-eu@jour', 'ifs'):
        if nom in utilises and (nom == base_(nom) or base_(nom) not in utilises): S = SRC[nom]; o['src'].append(dict(nom=NOMS[base_(nom)], run=f"{S['t']:%Y-%m-%dT%HZ}"))
    na, pa = altitudes_png(SORTIE, R); o['fichiers'].append(na); poids += pa
    o['valeurs'] = dict(alt=na, taille=taille_val(), code='heures de soleil = v / 16 (255 : inconnu) ; altitude = v × 20 m (0 : mer)')
    o['taille_vue'] = list(fr_taille(FR_W[0])); o['box'] = list(FR_BOX)
    log(f"soleil : {len(o['jours'])} jours, {poids / 1e3:.0f} Ko d'images, {time.time() - T0:.0f} s au total ({', '.join(f'{k} {v:.0f} s' for k, v in dur.items())})")
    return o
