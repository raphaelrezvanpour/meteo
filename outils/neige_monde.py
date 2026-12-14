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


def _get(url, log, timeout=90, essais=3, **kw):
    import requests
    err = None
    for i in range(essais):
        try:
            r = requests.get(url, timeout=timeout, headers=UA, **kw)
            if r.status_code == 200: return r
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
