"""Essai (jetable) : quelles sources ouvertes donnent une carte d'épaisseur de neige, et que valent-elles en montagne ?
Pour chaque modèle : paramètres disponibles, épaisseur (cm) et relief du modèle aux stations (Météo-France via bra.json, SLF via montagnes.json)
et dans les massifs des bulletins d'avalanche (niveaux 1 000 / 1 500 / 2 000 / 2 500 m). Sortie : essai_epaisseur/ (resume.json, journal, aperçus).
Ne publie rien sur le site."""
import bz2, datetime as dt, io, json, math, os, re, sys, time, traceback
import numpy as np, requests
import eccodes as ec

O = 'essai_epaisseur'; os.makedirs(O, exist_ok=True)
S = requests.Session(); S.headers['User-Agent'] = 'Embellie-essai (github.com/raphaelrezvanpour/meteo)'
J = []; RES = {}
def log(*a): s = ' '.join(map(str, a)); print(s, flush=True); J.append(s)
def get(u, t=120, **kw):
    for i in range(3):
        try:
            r = S.get(u, timeout=t, **kw)
            if r.status_code in (200, 206): return r
            log('  ', u[:150], r.status_code)
            if r.status_code in (403, 404): return None
        except Exception as e: log('  ', u[:150], repr(e)[:120])
        time.sleep(3 + 3 * i)
    return None
def messages(b):
    """messages GRIB d'un contenu : [(shortName, name, level, typeOfLevel, step, (lats, lons) régulière ?, valeurs)]"""
    import tempfile
    tf = tempfile.NamedTemporaryFile(delete=False, suffix='.grib2'); tf.write(b); tf.close()
    out = []; f = open(tf.name, 'rb')
    while True:
        g = ec.codes_new_from_file(f, ec.CODES_PRODUCT_GRIB)
        if g is None: break
        try:
            k = {x: (ec.codes_get(g, x) if ec.codes_is_defined(g, x) else None) for x in ('shortName', 'name', 'level', 'typeOfLevel', 'stepRange', 'gridType', 'Ni', 'Nj',
                 'latitudeOfFirstGridPointInDegrees', 'longitudeOfFirstGridPointInDegrees', 'latitudeOfLastGridPointInDegrees', 'longitudeOfLastGridPointInDegrees', 'iDirectionIncrementInDegrees', 'jDirectionIncrementInDegrees', 'units')}
            k['v'] = ec.codes_get_values(g) if k['gridType'] == 'regular_ll' else None
            out.append(k)
        finally: ec.codes_release(g)
    f.close(); os.remove(tf.name)
    return out
def grille(k):
    """(valeurs 2D, fonction (lat, lon) -> indices fractionnaires)"""
    ni, nj = k['Ni'], k['Nj']; la0, lo0, la1, lo1 = k['latitudeOfFirstGridPointInDegrees'], k['longitudeOfFirstGridPointInDegrees'], k['latitudeOfLastGridPointInDegrees'], k['longitudeOfLastGridPointInDegrees']
    dla = (la1 - la0) / (nj - 1); dlo = k['iDirectionIncrementInDegrees']
    V = np.asarray(k['v'], float).reshape(nj, ni); V[(V > 9e20) | (V == 9999)] = np.nan
    glob = abs(ni * dlo - 360) < 1e-3
    def ix(la, lo):
        lo = np.asarray(lo, float)
        if glob: lo = (lo - lo0) % 360 + lo0
        return (np.asarray(la) - la0) / dla, (lo - lo0) / dlo
    return V, ix, glob
def bil(V, r, c, glob):
    from scipy.ndimage import map_coordinates
    return map_coordinates(V, [np.atleast_1d(r), np.atleast_1d(c)], order=1, mode='grid-wrap' if glob else 'nearest', cval=np.nan)

# ---------------- références : stations et bulletins
B = get('https://raw.githubusercontent.com/raphaelrezvanpour/meteo/satpi/bra.json').json()
MO = get('https://raw.githubusercontent.com/raphaelrezvanpour/meteo/neige/montagnes.json')
MO = MO.json() if MO is not None else {}
ST = []
for x in B.get('mesures') or []:
    if x[4] is not None: ST.append(dict(n=x[0], la=x[1], lo=x[2], z=x[3], hs=x[4], src='mf'))
for s in ((MO.get('montagnes') or {}).get('stations') or []):
    if s['src'] == 'slf' and s.get('z') and s.get('hs') is not None and s['h'] and s['h'][-1] is not None: ST.append(dict(n=s['n'], la=s['la'], lo=s['lo'], z=s['z'], hs=s['hs'], src='slf'))
    if s['src'] == 'eccc' and s.get('z') is not None and s.get('hs') is not None and s.get('t', '') >= (dt.date.today() - dt.timedelta(days=2)).isoformat(): ST.append(dict(n=s['n'], la=s['la'], lo=s['lo'], z=s['z'], hs=s['hs'], src='eccc'))
log('références :', len(ST), 'stations', {k: sum(1 for s in ST if s['src'] == k) for k in ('mf', 'slf', 'eccc')}, ';', len(B['massifs']), 'massifs')
SLA = np.array([s['la'] for s in ST]); SLO = np.array([s['lo'] for s in ST]); SZ = np.array([s['z'] for s in ST], float); SH = np.array([s['hs'] for s in ST], float)

def dans_poly(lo, la, P):
    P = np.array(P); x, y = P[:, 0], P[:, 1]; ins = np.zeros(lo.shape, bool)
    for i in range(len(P) - 1):
        ins ^= ((y[i] > la) != (y[i + 1] > la)) & (lo < (x[i + 1] - x[i]) * (la - y[i]) / (y[i + 1] - y[i] + 1e-12) + x[i])
    return ins

def evalue(nom, D, Z, ix, glob, la_ax=None, lo_ax=None, ech=None, cellules=None):
    """D : épaisseur (cm) 2D ; Z : relief du modèle (m) 2D ou None ; ech = (d, z) déjà échantillonnés aux stations ; cellules = (lat, lon, d, z) pour une grille non régulière"""
    if ech is not None: d, z = ech
    else:
        r, c = ix(SLA, SLO); d = bil(np.nan_to_num(D, nan=np.nan), r, c, glob); z = bil(Z, r, c, glob) if Z is not None else np.full(len(ST), np.nan)
    ok = np.isfinite(d)
    out = dict(n=int(ok.sum()))
    def st(m):
        m = m & ok
        if m.sum() < 3: return None
        e = d[m] - SH[m]
        return dict(n=int(m.sum()), biais=round(float(e.mean()), 1), ecart_moyen=round(float(np.abs(e).mean()), 1), obs_moy=round(float(SH[m].mean()), 1), mod_moy=round(float(d[m].mean()), 1),
                    dz_moy=round(float(np.nanmean(z[m] - SZ[m])), 0) if np.isfinite(z[m]).any() else None, neige_vue=round(float(((d[m] >= 1) == (SH[m] >= 1)).mean() * 100), 0))
    for src in ('mf', 'slf', 'eccc'):
        msk = np.array([s['src'] == src for s in ST])
        out[src] = {b: st(msk & (SZ >= lo) & (SZ < hi)) for b, (lo, hi) in {'tout': (-1e9, 1e9), '<1000': (-1e9, 1000), '1000-2000': (1000, 2000), '>=2000': (2000, 1e9)}.items()}
    # quelques stations en exemple (Chartreuse, Chamrousse, Davos…)
    ex = []
    for i, s in enumerate(ST):
        if any(k in s['n'] for k in ('Chamrousse', 'Col-de-Porte', 'Petites-Roches', 'Weissfluhjoch', 'Davos', 'Tignes', 'Markstein', 'Rochejean', 'Chamonix', 'Mont-Tremblant')) and ok[i]:
            ex.append([s['n'], s['z'], s['hs'], round(float(d[i]), 1), round(float(z[i])) if np.isfinite(z[i]) else None])
    out['exemples'] = ex[:14]
    # massifs : cellules du modèle dans le contour, à ±250 m de chaque niveau du bulletin
    if cellules is not None:
        CLA, CLO, CD, CZ = cellules; ms = []
        for m in B['massifs']:
            e = m.get('enn')
            if not e or not m.get('p'): continue
            P = m['p'][0]; ax = np.array(P); sel = (CLO >= ax[:, 0].min()) & (CLO <= ax[:, 0].max()) & (CLA >= ax[:, 1].min()) & (CLA <= ax[:, 1].max())
            if not sel.any(): continue
            la_, lo_, dd, zz = CLA[sel], CLO[sel], CD[sel], CZ[sel]; inn = dans_poly(lo_, la_, P)
            for zn, n_, s_ in e['niv']:
                if zn is None or n_ is None or s_ is None: continue
                k = inn & (np.abs(zz - zn) <= 250) & np.isfinite(dd)
                ms.append([m['n'], zn, (n_ + s_) / 2, round(float(dd[k].mean()), 1) if k.sum() >= 2 else None, int(k.sum()), round(float(np.nanmax(zz[inn])) if inn.any() else 0)])
        v = [x for x in ms if x[3] is not None]
        out['massifs'] = dict(niveaux=len(ms), niveaux_couverts=len(v), biais=round(float(np.mean([x[3] - x[2] for x in v])), 1) if v else None,
                              ecart_moyen=round(float(np.mean([abs(x[3] - x[2]) for x in v])), 1) if v else None, exemples=[x for x in ms if x[0] in ('Chartreuse', 'Vercors', 'Mont-Blanc', 'Vanoise', 'Aspe Ossau', 'Haute-Bigorre', 'Belledonne')])
    elif Z is not None and la_ax is not None:
        ms = []
        for m in B['massifs']:
            e = m.get('enn')
            if not e or not m.get('p'): continue
            P = m['p'][0]; ax = np.array(P); lo0, lo1, la0, la1 = ax[:, 0].min(), ax[:, 0].max(), ax[:, 1].min(), ax[:, 1].max()
            ri = np.where((la_ax >= la0) & (la_ax <= la1))[0]; ci = np.where((lo_ax >= lo0) & (lo_ax <= lo1))[0]
            if not len(ri) or not len(ci): continue
            LO, LA = np.meshgrid(lo_ax[ci], la_ax[ri]); dd = D[np.ix_(ri, ci)]; zz = Z[np.ix_(ri, ci)]; inn = dans_poly(LO, LA, P)
            for zn, n_, s_ in e['niv']:
                if zn is None or n_ is None or s_ is None: continue
                k = inn & (np.abs(zz - zn) <= 250) & np.isfinite(dd)
                ms.append([m['n'], zn, (n_ + s_) / 2, round(float(dd[k].mean()), 1) if k.sum() >= 2 else None, int(k.sum()), round(float(np.nanmax(zz[inn])) if inn.any() else 0)])
        v = [x for x in ms if x[3] is not None]
        out['massifs'] = dict(niveaux=len(ms), niveaux_couverts=len(v), biais=round(float(np.mean([x[3] - x[2] for x in v])), 1) if v else None,
                              ecart_moyen=round(float(np.mean([abs(x[3] - x[2]) for x in v])), 1) if v else None, exemples=[x for x in ms if x[0] in ('Chartreuse', 'Vercors', 'Mont-Blanc', 'Vanoise', 'Aspe Ossau', 'Haute-Bigorre', 'Belledonne')])
    RES[nom] = {**RES.get(nom, {}), 'verif': out}
    log(nom, 'vérif :', json.dumps(out, ensure_ascii=False)[:1500])

def apercu(nom, D, ix, glob, box=(42, 48.5, -2, 12)):
    try:
        from PIL import Image
        la = np.linspace(box[1], box[0], 520); lo = np.linspace(box[2], box[3], 800); LO, LA = np.meshgrid(lo, la); r, c = ix(LA.ravel(), LO.ravel())
        v = bil(D, r, c, glob).reshape(LA.shape); t = np.clip(np.log1p(np.nan_to_num(v)) / np.log1p(300), 0, 1)
        im = np.stack([30 + 225 * t, 50 + 205 * t, 90 + 165 * t], -1); im[np.isnan(v)] = 0; im[np.nan_to_num(v) < 1] = [60, 70, 90]
        Image.fromarray(im.astype(np.uint8)).save(f'{O}/{nom}_alpes.png')
    except Exception as e: log('aperçu', nom, e)

# ---------------- ECMWF IFS 0,25° (données ouvertes, CC BY 4.0)
try:
    U = 'https://data.ecmwf.int/forecasts'; now = dt.datetime.utcnow(); run = None
    for k in range(0, 6):
        d = (now - dt.timedelta(hours=12 * k + 8)); d = d.replace(hour=d.hour // 12 * 12, minute=0, second=0, microsecond=0)
        u = lambda s, e, d=d: f'{U}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d}{d:%H}0000-{s}h-oper-fc.{e}'
        r = get(u(0, 'index'), 60)
        if r is not None: run = d; break
    idx = [json.loads(l) for l in r.text.splitlines() if l.strip()]
    P = sorted({x['param'] for x in idx if x['levtype'] == 'sfc'}); log('IFS', run, 'paramètres de surface :', P)
    RES['ifs'] = dict(run=f'{run:%Y-%m-%dT%HZ}', params=P)
    def champ(s, p):
        r = get(u(s, 'index'), 60); x = [json.loads(l) for l in r.text.splitlines() if l.strip()]; x = [y for y in x if y['levtype'] == 'sfc' and y['param'] == p]
        if not x: return None
        x = x[0]; q = get(u(s, 'grib2'), 120, headers={'Range': f"bytes={x['_offset']}-{x['_offset'] + x['_length'] - 1}"})
        return messages(q.content)[0] if q is not None else None
    sd = champ(0, 'sd'); rsn = champ(0, 'rsn'); zz = champ(0, 'z') or champ(0, 'orog')
    log('IFS sd', sd and (sd['name'], sd['units']), 'rsn', rsn and (rsn['name'], rsn['units']), 'relief', zz and zz['shortName'])
    if sd is not None:
        Vsd, ix, glob = grille(sd)
        if rsn is not None: Vr, _, _ = grille(rsn); D = Vsd * 1000 / np.clip(Vr, 50, 600) * 100   # m d'eau → m de neige → cm
        else: D = Vsd * 1000 / 250 * 100; log('IFS : pas de densité, 250 kg/m³ supposé')
        Z = grille(zz)[0] / (9.80665 if zz['shortName'] == 'z' else 1) if zz is not None else None
        la_ax = sd['latitudeOfFirstGridPointInDegrees'] + np.arange(sd['Nj']) * (sd['latitudeOfLastGridPointInDegrees'] - sd['latitudeOfFirstGridPointInDegrees']) / (sd['Nj'] - 1)
        lo_ax = sd['longitudeOfFirstGridPointInDegrees'] + np.arange(sd['Ni']) * sd['iDirectionIncrementInDegrees']; lo_ax = (lo_ax + 180) % 360 - 180
        RES['ifs']['pas'] = sorted({int(re.sub(r'\D.*', '', str(x['step']))) for x in idx if x['param'] == 'sd'}) if any(x['param'] == 'sd' for x in idx) else None
        evalue('ifs', D, Z, ix, glob, la_ax, lo_ax); apercu('ifs', D, ix, glob)
        # surface enneigée et épaisseur moyenne dans l'hémisphère Sud (hors Antarctique)
        la2 = la_ax[:, None] * np.ones((1, D.shape[1])); m = (la2 < 0) & (la2 > -60) & (np.nan_to_num(D) >= 1)
        RES['ifs']['sud'] = dict(cases_enneigees=int(m.sum()), max_cm=round(float(np.nanmax(np.where(m, D, np.nan))), 0) if m.any() else 0)
        r = get(u(240, 'index'), 60); RES['ifs']['echeance_240'] = bool(r is not None and '"sd"' in r.text)
except Exception as e: log('IFS : échec', repr(e)[:300]); traceback.print_exc()

# ---------------- DWD : diagnostic des dossiers
for u in ('https://opendata.dwd.de/', 'https://opendata.dwd.de/weather/', 'https://opendata.dwd.de/weather/nwp/', 'https://opendata.dwd.de/weather/nwp/icon-eu/', 'https://opendata.dwd.de/weather/nwp/icon-eu/grib/'):
    try:
        r = S.get(u, timeout=60); log('DWD', u, r.status_code, sorted(set(re.findall(r'href="([^"]+)"', r.text)))[:40] if r.status_code == 200 else r.text[:200])
    except Exception as e: log('DWD', u, repr(e)[:150])
def liste(u):
    try:
        r = S.get(u, timeout=60); return sorted(set(re.findall(r'href="([^"]+)"', r.text)) - {'../'}) if r.status_code == 200 else None
    except Exception: return None
DWDV1 = {}
for mod in ('icon-eu', 'icon-d2', 'icon'):
    u0 = f'https://opendata.dwd.de/weather/nwp/v1/m/{mod}/p/'; L = liste(u0) or []; log('DWD', u0, len(L), [x for x in L if re.search('snow|hsurf|fis', x, re.I)], L[:8])
    for a_ in [x for x in L if re.search(r'h_snow|hsurf', x, re.I)][:2]:
        L2 = liste(u0 + a_) or []; log('DWD', u0 + a_, L2[:12])
        for b_ in L2[:1]:
            if b_.endswith('/'):
                L3 = liste(u0 + a_ + b_) or []; log('DWD', u0 + a_ + b_, L3[:12])
                for c_ in L3[-1:]:
                    if c_.endswith('/'): L4 = liste(u0 + a_ + b_ + c_) or []; log('DWD', u0 + a_ + b_ + c_, L4[:12], '…', L4[-3:]); DWDV1[(mod, a_)] = (u0 + a_ + b_ + c_, L4)
d0 = dt.datetime.utcnow() - dt.timedelta(hours=8); d0 = d0.replace(hour=d0.hour // 6 * 6)
for u in (f'https://opendata.dwd.de/weather/nwp/icon-eu/grib/{d0:%H}/h_snow/icon-eu_europe_regular-lat-lon_single-level_{d0:%Y%m%d%H}_000_H_SNOW.grib2.bz2',):
    try: r = S.head(u, timeout=60); log('DWD fichier direct', u, r.status_code)
    except Exception as e: log('DWD fichier direct', repr(e)[:150])
# ---------------- DWD ICON-EU (6,5 km) et ICON-D2 (2,2 km), données ouvertes (CC BY 4.0)
def descend(u, prof=5):
    """suit le premier dossier (ou le dernier pour les runs) jusqu'aux fichiers ; renvoie (dossier, fichiers)"""
    for _ in range(prof):
        L = liste(u) or []
        f = [x for x in L if not x.endswith('/')]
        if f: return u, f
        d = [x for x in L if x.endswith('/')]
        if not d: return u, []
        u = u + d[0]
    return u, []
def lit_dwd(u):
    q = get(u, 300)
    if q is None: return None
    b = q.content
    if u.endswith('.bz2'): b = bz2.decompress(b)
    L = messages(b); return L
for modele in ('icon-eu', 'icon-d2', 'icon'):
    try:
        u0 = f'https://opendata.dwd.de/weather/nwp/v1/m/{modele}/p/H_SNOW/r/'; runs = liste(u0) or []
        if not runs: log(modele, ': aucun run'); continue
        run = runs[-1]; d_, f_ = descend(u0 + run + 's/'); log(modele, 'run', run, 'dossier', d_, 'fichiers', f_[:6], len(f_))
        pas = liste(u0 + run + 's/') or []; log(modele, 'échéances', len(pas), pas[:3], '…', pas[-2:])
        L = lit_dwd(d_ + f_[0]) if f_ else None
        if not L: log(modele, ': fichier illisible'); continue
        k = L[0]; log(modele, 'H_SNOW', k['shortName'], k['name'], k['units'], k['gridType'], k['Ni'], k['Nj'], k['latitudeOfFirstGridPointInDegrees'], k['longitudeOfFirstGridPointInDegrees'], k['latitudeOfLastGridPointInDegrees'], k['longitudeOfLastGridPointInDegrees'], k['iDirectionIncrementInDegrees'])
        if k['gridType'] != 'regular_ll':
            # grille icosaédrique : coordonnées des cellules (CLAT, CLON) et relief (HSURF) du même run
            from scipy.spatial import cKDTree
            V = np.asarray(lit_dwd(d_ + f_[0]) and k['v'] if k['v'] is not None else None) if False else None
            def champ_u(par):
                dd, ff = descend(f'https://opendata.dwd.de/weather/nwp/v1/m/{modele}/p/{par}/r/' + run + 's/')
                if not ff: log(modele, par, ': absent'); return None
                q = get(dd + ff[0], 300); import tempfile
                tf = tempfile.NamedTemporaryFile(delete=False); tf.write(q.content); tf.close(); fh = open(tf.name, 'rb'); g = ec.codes_new_from_file(fh, ec.CODES_PRODUCT_GRIB)
                v = ec.codes_get_values(g); ec.codes_release(g); fh.close(); os.remove(tf.name); return np.asarray(v, float)
            Hs = champ_u('H_SNOW'); CLA = champ_u('CLAT'); CLO = champ_u('CLON'); HZ = champ_u('HSURF')
            log(modele, 'cellules', None if Hs is None else len(Hs), 'CLAT', None if CLA is None else (len(CLA), float(np.nanmin(CLA)), float(np.nanmax(CLA))), 'CLON', None if CLO is None else (float(np.nanmin(CLO)), float(np.nanmax(CLO))))
            if Hs is None or CLA is None or CLO is None or len(CLA) != len(Hs): RES[modele] = dict(run=run, grille=k['gridType'], echeances=len(pas)); continue
            if np.nanmax(np.abs(CLA)) < 3.2: CLA, CLO = np.degrees(CLA), np.degrees(CLO)
            Hs[(Hs > 9e20) | (Hs >= 9999) | (Hs < 0)] = np.nan; CD = Hs * 100; CZ = HZ if HZ is not None and len(HZ) == len(Hs) else np.full(len(Hs), np.nan)
            R = np.radians; xyz = lambda la, lo: np.c_[np.cos(R(la)) * np.cos(R(lo)), np.cos(R(la)) * np.sin(R(lo)), np.sin(R(la))]
            T = cKDTree(xyz(CLA, CLO)); dist, ii = T.query(xyz(SLA, SLO)); loin = dist * 6371 > 15
            dS = CD[ii].copy(); zS = CZ[ii].copy(); dS[loin] = np.nan; zS[loin] = np.nan
            RES[modele] = dict(run=run, echeances=len(pas), derniere=pas[-1] if pas else None, grille='icosaédrique', cellules=len(Hs), domaine=[float(CLA.min()), float(CLA.max()), float(CLO.min()), float(CLO.max())])
            evalue(modele, None, None, None, None, ech=(dS, zS), cellules=(CLA, CLO, CD, CZ))
            try:
                from PIL import Image
                la = np.linspace(48.5, 42, 520); lo = np.linspace(-2, 12, 800); LO, LA = np.meshgrid(lo, la); _, j2 = T.query(xyz(LA.ravel(), LO.ravel())); v = CD[j2].reshape(LA.shape)
                t = np.clip(np.log1p(np.nan_to_num(v)) / np.log1p(300), 0, 1); im = np.stack([30 + 225 * t, 50 + 205 * t, 90 + 165 * t], -1); im[np.nan_to_num(v) < 1] = [60, 70, 90]
                Image.fromarray(im.astype(np.uint8)).save(f'{O}/{modele}_alpes.png')
            except Exception as e2: log('aperçu', modele, e2)
            continue
        dz_, fz_ = descend(f'https://opendata.dwd.de/weather/nwp/v1/m/{modele}/p/HSURF/r/' + run + 's/')
        Lz = lit_dwd(dz_ + fz_[0]) if fz_ else None; kz = Lz[0] if Lz else None
        V, ix, glob = grille(k); D = V * 100; Z = grille(kz)[0] if kz is not None and kz['gridType'] == 'regular_ll' else None
        la_ax = k['latitudeOfFirstGridPointInDegrees'] + np.arange(k['Nj']) * (k['latitudeOfLastGridPointInDegrees'] - k['latitudeOfFirstGridPointInDegrees']) / (k['Nj'] - 1)
        lo_ax = k['longitudeOfFirstGridPointInDegrees'] + np.arange(k['Ni']) * k['iDirectionIncrementInDegrees']
        RES[modele] = dict(run=run, echeances=len(pas), derniere=pas[-1] if pas else None, fichier=d_ + f_[0], domaine=[k['latitudeOfFirstGridPointInDegrees'], k['latitudeOfLastGridPointInDegrees'], k['longitudeOfFirstGridPointInDegrees'], k['longitudeOfLastGridPointInDegrees']], pas_grille=k['iDirectionIncrementInDegrees'])
        evalue(modele, D, Z, ix, glob, la_ax, lo_ax); apercu(modele, D, ix, glob)
    except Exception as e: log(modele, ': échec', repr(e)[:300]); traceback.print_exc()

# ---------------- Météo-France AROME / ARPÈGE (données ouvertes, Licence Ouverte) : y a-t-il une épaisseur de neige ?
try:
    BASE = 'https://files.data.gouv.fr/meteofrance-pnt/pnt'; now = dt.datetime.utcnow(); trouve = {}
    for k in range(1, 6):
        d = now - dt.timedelta(hours=3 * k); d = d.replace(hour=d.hour // 3 * 3, minute=0, second=0, microsecond=0); run = f'{d:%Y-%m-%dT%H:00:00Z}'
        if requests.head(f'{BASE}/{run}/arome/0025/SP2/arome__0025__SP2__00H06H__{run}.grib2', timeout=30).status_code == 200: break
    log('AROME run', run)
    for chemin in (f'arome/0025/SP1/arome__0025__SP1__00H06H__{run}.grib2', f'arome/0025/SP2/arome__0025__SP2__00H06H__{run}.grib2', f'arome/0025/SP3/arome__0025__SP3__00H06H__{run}.grib2',
                   f'arome/001/SP1/arome__001__SP1__01H__{run}.grib2', f'arome/001/SP2/arome__001__SP2__01H__{run}.grib2', f'arome/001/SP3/arome__001__SP3__01H__{run}.grib2', f'arome/001/HP1/arome__001__HP1__01H__{run}.grib2'):
        q = get(f'{BASE}/{run}/{chemin}', 300)
        if q is None: continue
        L = messages(q.content); noms = sorted({(m['shortName'], m['name']) for m in L}); trouve[chemin.split('/')[1] + '/' + chemin.split('/')[2]] = noms
        log('AROME', chemin.split('/')[1], chemin.split('/')[2], ':', noms)
    RES['arome'] = dict(run=run, champs=trouve, neige_sol=[n for v in trouve.values() for n in v if re.search(r'snow depth|sd\b|sde|hauteur de neige|snow cover|weasd', ' '.join(n), re.I)])
    # ARPÈGE 0,1° Europe
    for k in range(0, 8):
        d = now - dt.timedelta(hours=6 * k + 4); d = d.replace(hour=d.hour // 6 * 6, minute=0, second=0, microsecond=0); run2 = f'{d:%Y-%m-%dT%H:00:00Z}'
        q = get(f'{BASE}/{run2}/arpege/01/SP2/arpege__01__SP2__000H012H__{run2}.grib2', 300)
        if q is not None:
            L = messages(q.content); noms = sorted({(m['shortName'], m['name']) for m in L}); log('ARPEGE 01 SP2 :', noms); RES['arpege'] = dict(run=run2, champs=noms); break
except Exception as e: log('Météo-France : échec', repr(e)[:300]); traceback.print_exc()

# ---------------- NOAA GFS 0,25° (domaine public) : SNOD
try:
    for k in range(0, 4):
        d = dt.datetime.utcnow() - dt.timedelta(hours=6 * k + 5); d = d.replace(hour=d.hour // 6 * 6, minute=0, second=0, microsecond=0)
        q = get(f'https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p25.pl?dir=%2Fgfs.{d:%Y%m%d}%2F{d:%H}%2Fatmos&file=gfs.t{d:%H}z.pgrb2.0p25.f000&var_SNOD=on&var_HGT=on&lev_surface=on', 180)
        if q is not None and len(q.content) > 1000: break
    L = messages(q.content); k = [m for m in L if m['shortName'] == 'sde'] or [m for m in L if 'snow' in (m['name'] or '').lower()]; kz = [m for m in L if m['shortName'] in ('orog', 'h', 'gh')]
    log('GFS', d, [(m['shortName'], m['name']) for m in L])
    V, ix, glob = grille(k[0]); D = V * 100; Z = grille(kz[0])[0] if kz else None
    la_ax = k[0]['latitudeOfFirstGridPointInDegrees'] + np.arange(k[0]['Nj']) * (k[0]['latitudeOfLastGridPointInDegrees'] - k[0]['latitudeOfFirstGridPointInDegrees']) / (k[0]['Nj'] - 1)
    lo_ax = (k[0]['longitudeOfFirstGridPointInDegrees'] + np.arange(k[0]['Ni']) * k[0]['iDirectionIncrementInDegrees'] + 180) % 360 - 180
    RES['gfs'] = dict(run=f'{d:%Y-%m-%dT%HZ}')
    evalue('gfs', D, Z, ix, glob, la_ax, lo_ax); apercu('gfs', D, ix, glob)
except Exception as e: log('GFS : échec', repr(e)[:300]); traceback.print_exc()

json.dump(RES, open(f'{O}/resume.json', 'w'), ensure_ascii=False, indent=1, default=str)
open(f'{O}/journal.txt', 'w').write('\n'.join(J))
log('fin')
