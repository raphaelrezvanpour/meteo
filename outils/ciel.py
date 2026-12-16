"""Le ciel de nuit : calculs astronomiques pour la France (skyfield + éphémérides JPL DE421),
passages de la Station spatiale (TLE CelesTrak), étoiles (Hipparcos), nuages prévus (Open-Meteo).

Sortie : sortie_ciel/jour.json, ciel.webp (ciel du soir vers le sud), nuages.webp (nuages de la nuit sur la France),
cache/ gardé d'un jour à l'autre sur la branche ciel.
"""
import datetime as dt, json, math, os, re, sys, time, traceback
from zoneinfo import ZoneInfo
import numpy as np
import requests
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from skyfield.api import Loader, wgs84, Star, EarthSatellite
from skyfield import almanac, eclipselib
from skyfield.magnitudelib import planetary_magnitude

OUT = os.environ.get('CIEL_SORTIE', 'sortie_ciel')
CACHE = os.path.join(OUT, 'cache'); os.makedirs(CACHE, exist_ok=True)
DATA = os.environ.get('CIEL_DATA', 'donnees_ciel'); os.makedirs(DATA, exist_ok=True)
PARIS = ZoneInfo('Europe/Paris')
UA = {'User-Agent': 'Embellie meteo (github.com/raphaelrezvanpour/meteo)'}
def log(*a): print('[ciel]', *a, flush=True)

ld = Loader(DATA)
ts = ld.timescale(builtin=True)
def ephem():
    try:   # paquet skyfield-data : DE421 sans téléchargement
        import skyfield_data
        return Loader(os.path.join(os.path.dirname(skyfield_data.__file__), 'data'))('de421.bsp')
    except Exception as e: log('skyfield-data :', e)
    return ld('de421.bsp')
eph = ephem()
SOL, TERRE, LUNE = eph['sun'], eph['earth'], eph['moon']
PLANETES = [('Mercure', 'mercury'), ('Vénus', 'venus'), ('Mars', 'mars'), ('Jupiter', 'jupiter barycenter'), ('Saturne', 'saturn barycenter')]

# villes (noms accentués lus dans site/app.js : la liste V du site)
def villes():
    try:
        s = open(os.path.join(os.path.dirname(__file__), '..', 'site', 'app.js'), encoding='utf-8').read()
        m = re.search(r'const V = \[(.*?)\];', s, re.S)
        L = re.findall(r"\['([^']+)',(-?[\d.]+),(-?[\d.]+)", m.group(1))
        return [dict(nom=n, lo=float(lo), la=float(la)) for n, lo, la in L]
    except Exception as e:
        log('villes du site illisibles :', e)
        v = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'villes.json')))
        return [dict(nom=x['id'].replace('-', ' ').title(), lo=x['lo'], la=x['la']) for x in v]

JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
def loc(t): return t.utc_datetime().astimezone(PARIS)
def iso(t): return loc(t).isoformat(timespec='minutes') if t is not None else None
def hm_dt(d): return f'{d.hour} h {d.minute:02d}'
def hm(t): return hm_dt(loc(t))
def date_txt(d, auj):
    n = (d - auj).days
    if n == 0: return 'aujourd’hui'
    if n == 1: return 'demain'
    if 1 < n < 7: return JOURS[d.weekday()]
    return f'{JOURS[d.weekday()]} {d.day}{"er" if d.day == 1 else ""} {MOIS[d.month - 1]}' + (f' {d.year}' if d.year != auj.year else '')
def fr1(x, n=1): return f'{x:.{n}f}'.replace('.', ',')
def de_dir(n): return ('de l’' if n[0] in 'eo' else 'du ') + n
def vers_dir(n): return ('vers l’' if n[0] in 'eo' else 'vers le ') + n
def boussole(az):
    noms = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest']
    return noms[int((az % 360 + 22.5) // 45) % 8]

# ---------------------------------------------------------------- Soleil, Lune
def soleil_nuit(lieu, auj):
    d0 = ts.from_datetime(dt.datetime(auj.year, auj.month, auj.day, 12, tzinfo=PARIS))
    d1 = ts.from_datetime(dt.datetime(auj.year, auj.month, auj.day, 12, tzinfo=PARIS) + dt.timedelta(days=1))
    f = almanac.dark_twilight_day(eph, lieu)
    t, e = almanac.find_discrete(d0, d1, f)
    r = dict(coucher=None, nuit_noire=None, fin_nuit_noire=None, lever=None)
    prev = f(d0).item()
    for ti, ei in zip(t, e):
        ei = int(ei)
        if prev == 4 and ei == 3: r['coucher'] = ti
        if prev == 1 and ei == 0: r['nuit_noire'] = ti
        if prev == 0 and ei == 1: r['fin_nuit_noire'] = ti
        if prev == 3 and ei == 4: r['lever'] = ti
        prev = ei
    return r

PHASES = ['Nouvelle lune', 'Premier quartier', 'Pleine lune', 'Dernier quartier']
def lune(lieu, auj, t_soir):
    e = TERRE.at(t_soir)
    ill = float(almanac.fraction_illuminated(eph, 'moon', t_soir))
    ph = float(almanac.moon_phase(eph, t_soir).degrees)
    if ph < 10 or ph > 350: nom = 'Nouvelle lune'
    elif ph < 80: nom = 'Premier croissant'
    elif ph < 100: nom = 'Premier quartier'
    elif ph < 170: nom = 'Lune gibbeuse croissante'
    elif ph < 190: nom = 'Pleine lune'
    elif ph < 260: nom = 'Lune gibbeuse décroissante'
    elif ph < 280: nom = 'Dernier quartier'
    else: nom = 'Dernier croissant'
    d0 = ts.from_datetime(dt.datetime(auj.year, auj.month, auj.day, 0, tzinfo=PARIS))
    t, y = almanac.find_risings(TERRE + lieu, LUNE, d0, d0 + 2)
    lev = next((ti for ti, yi in zip(t, y) if yi), None)
    t, y = almanac.find_settings(TERRE + lieu, LUNE, d0, d0 + 2)
    cou = next((ti for ti, yi in zip(t, y) if yi), None)
    tp, yp = almanac.find_discrete(d0, d0 + 45, almanac.moon_phases(eph))
    proch = [dict(nom=PHASES[int(yi)], h=iso(ti)) for ti, yi in zip(tp, yp)][:4]
    dist = float((LUNE - TERRE).at(t_soir).distance().km)
    return dict(phase=nom, illum=round(ill, 3), angle=round(ph, 1), lever=iso(lev), coucher=iso(cou), prochaines=proch, distance_km=round(dist))

# ---------------------------------------------------------------- planètes ce soir
def planetes(lieu, s, auj):
    obs = TERRE + lieu
    a = s['coucher'] if s['coucher'] is not None else ts.from_datetime(dt.datetime(auj.year, auj.month, auj.day, 17, tzinfo=PARIS))
    b = s['lever'] if s['lever'] is not None else a + 0.6
    T = ts.tt_jd(np.arange(a.tt, b.tt, 10 / 1440))
    sun_alt = obs.at(T).observe(SOL).apparent().altaz()[0].degrees
    nuit = sun_alt < -8
    cmap = None
    try:
        from skyfield.api import load_constellation_map
        cmap = load_constellation_map()
    except Exception as e: log('carte des constellations :', e)
    out = []
    for nom, cle in PLANETES:
        try:
            ap = obs.at(T).observe(eph[cle]).apparent()
            alt, az, _ = ap.altaz()
            alt, az = alt.degrees, az.degrees
            ok = nuit & (alt > 8)
            if not ok.any():
                out.append(dict(nom=nom, visible=False)); continue
            k = int(np.argmax(np.where(ok, alt, -99)))
            idx = np.where(ok)[0]
            d1, d2 = loc(T[int(idx[0])]), loc(T[int(idx[-1])])
            ok_i = np.where(nuit)[0]
            debut_nuit, fin_nuit = (ok_i[0], ok_i[-1]) if len(ok_i) else (0, len(T) - 1)
            des_le_soir = idx[0] - debut_nuit <= 6        # visible dans l'heure qui suit la tombée de la nuit
            jusqu_aube = fin_nuit - idx[-1] <= 6
            if des_le_soir and jusqu_aube: quand = 'toute la nuit'
            elif des_le_soir: quand = 'en soirée' if d2.hour >= 15 or d2.hour < 1 else 'en première partie de nuit'
            elif jusqu_aube: quand = 'avant l’aube' if (idx[-1] - idx[0]) * 10 / 60 < 3 else 'en seconde partie de nuit'
            else: quand = 'au milieu de la nuit'
            try: mag = float(planetary_magnitude(TERRE.at(T[k]).observe(eph[cle])))
            except Exception: mag = None
            cons = None
            if cmap:
                try:
                    cons = CONST_FR.get(cmap(ap[k]), cmap(ap[k]))
                except Exception: pass
            elong = float(TERRE.at(T[k]).observe(eph[cle]).apparent().separation_from(TERRE.at(T[k]).observe(SOL).apparent()).degrees)
            out.append(dict(nom=nom, visible=True, quand=quand, debut=d1.isoformat(timespec='minutes'), fin=d2.isoformat(timespec='minutes'),
                            meilleur=loc(T[k]).isoformat(timespec='minutes'), haut=round(float(alt[k])), dir=boussole(az[k]), az=round(float(az[k])),
                            mag=None if mag is None or not np.isfinite(mag) else round(mag, 1), constellation=cons, elong=round(elong)))
        except Exception as e:
            log('planète', nom, e); out.append(dict(nom=nom, visible=None))
    return out

CONST_FR = {'And': 'Andromède', 'Aqr': 'Verseau', 'Aql': 'Aigle', 'Ari': 'Bélier', 'Aur': 'Cocher', 'Boo': 'Bouvier', 'Cnc': 'Cancer', 'CMa': 'Grand Chien',
            'CMi': 'Petit Chien', 'Cap': 'Capricorne', 'Cas': 'Cassiopée', 'Cep': 'Céphée', 'Cet': 'Baleine', 'Cyg': 'Cygne', 'Gem': 'Gémeaux', 'Her': 'Hercule',
            'Leo': 'Lion', 'Lib': 'Balance', 'Lyr': 'Lyre', 'Oph': 'Ophiuchus', 'Ori': 'Orion', 'Peg': 'Pégase', 'Per': 'Persée', 'Psc': 'Poissons',
            'Sgr': 'Sagittaire', 'Sco': 'Scorpion', 'Tau': 'Taureau', 'UMa': 'Grande Ourse', 'UMi': 'Petite Ourse', 'Vir': 'Vierge', 'Lep': 'Lièvre',
            'Crv': 'Corbeau', 'Hya': 'Hydre', 'Sex': 'Sextant', 'Crt': 'Coupe', 'Eri': 'Éridan', 'PsA': 'Poisson austral', 'Sct': 'Écu', 'Ser': 'Serpent'}

# ---------------------------------------------------------------- étoiles filantes (calendrier IMO, dates de pic approchées)
ESSAIMS = [  # nom, début (mois, jour), pic (mois, jour), fin, THZ, radiant (constellation)
    ('Quadrantides', (12, 28), (1, 3), (1, 12), 80, 'Bouvier'),
    ('Lyrides', (4, 14), (4, 22), (4, 30), 18, 'Lyre'),
    ('Êta Aquarides', (4, 19), (5, 6), (5, 28), 50, 'Verseau'),
    ('Delta Aquarides du Sud', (7, 12), (7, 30), (8, 23), 25, 'Verseau'),
    ('Perséides', (7, 17), (8, 12), (8, 24), 100, 'Persée'),
    ('Draconides', (10, 6), (10, 8), (10, 10), 10, 'Dragon'),
    ('Orionides', (10, 2), (10, 21), (11, 7), 20, 'Orion'),
    ('Léonides', (11, 6), (11, 17), (11, 30), 15, 'Lion'),
    ('Géminides', (12, 4), (12, 14), (12, 20), 150, 'Gémeaux'),
    ('Ursides', (12, 17), (12, 22), (12, 26), 10, 'Petite Ourse'),
]
def essaims(auj):
    out = []
    for nom, deb, pic, fin, thz, rad in ESSAIMS:
        for an in (auj.year - 1, auj.year, auj.year + 1):
            p = dt.date(an, *pic)
            d = dt.date(an - (1 if deb[0] > pic[0] else 0), *deb)
            f = dt.date(an + (1 if fin[0] < pic[0] else 0), *fin)
            if f < auj or (p - auj).days > 60: continue
            tp = ts.from_datetime(dt.datetime(p.year, p.month, p.day, 3, tzinfo=PARIS))
            ill = float(almanac.fraction_illuminated(eph, 'moon', tp))
            lune_txt = 'Lune absente ou fine : bonnes conditions' if ill < 0.35 else ('Lune assez brillante : seules les plus vives se verront' if ill < 0.75 else 'Pleine lune ou presque : elle gênera beaucoup')
            out.append(dict(nom=nom, debut=d.isoformat(), pic=p.isoformat(), fin=f.isoformat(), thz=thz, radiant=rad, actif=d <= auj <= f,
                            jours_avant_pic=(p - auj).days, lune_pic=round(ill, 2), conseil=lune_txt))
    out.sort(key=lambda x: x['pic'])
    return out

# ---------------------------------------------------------------- éclipses visibles depuis Paris (3 ans)
def eclipses(lieu, auj):
    obs = TERRE + lieu
    t0 = ts.from_datetime(dt.datetime(auj.year, auj.month, auj.day, tzinfo=PARIS)); t1 = t0 + 3 * 365.25
    out = []
    # Lune
    try:
        t, y, det = eclipselib.lunar_eclipses(t0, t1, eph)
        for ti, yi in zip(t, y):
            alt = obs.at(ti).observe(LUNE).apparent().altaz()[0].degrees
            typ = eclipselib.LUNAR_ECLIPSES[int(yi)]
            typ_fr = {'Penumbral': 'pénombrale', 'Partial': 'partielle', 'Total': 'totale'}.get(typ, typ)
            if typ == 'Penumbral': continue
            out.append(dict(type=f'Éclipse de Lune {typ_fr}', corps='lune', h=iso(ti), visible_france=bool(alt > 0), hauteur=round(float(alt))))
    except Exception as e: log('éclipses de Lune :', e)
    # Soleil : à chaque nouvelle lune, séparation topocentrique Soleil–Lune vue de Paris
    try:
        tp, yp = almanac.find_discrete(t0, t1, almanac.moon_phases(eph))
        for ti, yi in zip(tp, yp):
            if int(yi) != 0: continue
            T = ts.tt_jd(np.arange(ti.tt - 0.25, ti.tt + 0.25, 1 / 1440))
            a = obs.at(T)
            s_ = a.observe(SOL).apparent(); m_ = a.observe(LUNE).apparent()
            sep = s_.separation_from(m_).degrees
            rs = np.degrees(np.arcsin(696000 / s_.distance().km)); rm = np.degrees(np.arcsin(1737.4 / m_.distance().km))
            alt = s_.altaz()[0].degrees
            ok = (sep < rs + rm) & (alt > -0.5)
            if not ok.any(): continue
            k = int(np.argmin(np.where(ok, sep, 99)))
            mag = float((rs[k] + rm[k] - sep[k]) / (2 * rs[k]))
            # fraction du disque solaire cachée (aire)
            R, r, d = rs[k], rm[k], sep[k]
            if d <= abs(R - r): obsc = min(1.0, (r / R) ** 2)
            else:
                c1 = (d * d + R * R - r * r) / (2 * d * R); c2 = (d * d + r * r - R * R) / (2 * d * r)
                A = R * R * math.acos(max(-1, min(1, c1))) + r * r * math.acos(max(-1, min(1, c2))) - 0.5 * math.sqrt(max(0, (-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R)))
                obsc = A / (math.pi * R * R)
            idx = np.where(ok)[0]
            out.append(dict(type='Éclipse de Soleil partielle à Paris' if obsc < 0.999 else 'Éclipse totale de Soleil à Paris', corps='soleil', h=iso(T[k]),
                            debut=iso(T[int(idx[0])]), fin=iso(T[int(idx[-1])]), visible_france=True, magnitude=round(mag, 2), obscuration=round(obsc, 2),
                            hauteur=round(float(alt[k]))))
    except Exception as e: log('éclipses de Soleil :', e)
    # remarques connues (totalité proche de la France)
    NOTES = {'2026-08-12': 'Totale en Espagne, au Groenland et en Islande ; très forte éclipse partielle en France, au coucher du soleil.',
             '2027-08-02': 'Totale dans le sud de l’Espagne, au Maroc et en Égypte ; partielle en France.'}
    for e in out:
        n = NOTES.get((e['h'] or '')[:10])
        if n: e['note'] = n
    out.sort(key=lambda e: e['h'])
    return out

# ---------------------------------------------------------------- Station spatiale internationale
def iss(lieu, auj):
    f = os.path.join(CACHE, 'iss.tle')
    tle = None
    for url in ('https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE', 'https://celestrak.com/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE'):
        try:
            r = requests.get(url, headers=UA, timeout=40); r.raise_for_status()
            L = [x.strip() for x in r.text.strip().splitlines() if x.strip()]
            if len(L) >= 3 and L[1].startswith('1 ') and L[2].startswith('2 '):
                tle = L[:3]; open(f, 'w').write('\n'.join(tle)); break
        except Exception as e: log('TLE', url, e)
    if tle is None and os.path.exists(f):
        tle = open(f).read().splitlines(); log('TLE : version en cache')
    if tle is None: return None
    sat = EarthSatellite(tle[1], tle[2], tle[0], ts)
    global ISS_SAT
    obs = TERRE + lieu
    t0 = ts.from_datetime(dt.datetime.now(dt.timezone.utc)); t1 = t0 + 5
    ISS_SAT = (sat, t0)   # repris par astres() : trace de la Station pour la page (passages vus de la ville choisie)
    t, ev = sat.find_events(lieu, t0, t1, altitude_degrees=10.0)
    passes, cur = [], {}
    for ti, ei in zip(t, ev):
        cur[int(ei)] = ti
        if int(ei) == 2 and 0 in cur and 1 in cur:
            tm = cur[1]
            sun_alt = obs.at(tm).observe(SOL).apparent().altaz()[0].degrees
            eclaire = bool(sat.at(tm).is_sunlit(eph))
            if sun_alt < -6 and eclaire and cur[1] is not None:
                topo = (sat - lieu)
                alt_m, az_m, dist = topo.at(tm).altaz()
                _, az_d, _ = topo.at(cur[0]).altaz(); _, az_f, _ = topo.at(ti).altaz()
                # magnitude approchée (formule usuelle, magnitude standard −1,8 à 1 000 km, phase ignorée)
                mag = -1.8 + 5 * math.log10(dist.km / 1000)
                passes.append(dict(debut=iso(cur[0]), max=iso(tm), fin=iso(ti), haut=round(float(alt_m.degrees)), de=boussole(az_d.degrees), vers=boussole(az_f.degrees),
                                   mag=round(mag, 1), duree_min=round((ti.tt - cur[0].tt) * 1440)))
            cur = {}
    return dict(tle_epoque=sat.epoch.utc_iso(), passages=passes[:8])

# ---------------------------------------------------------------- nuages de la nuit (Open-Meteo)
def open_meteo(points, heures=48):
    """nuages horaires, par paquets de 100 points (l'offre gratuite compte un appel par point : ≤ 600 par minute)"""
    out = []
    for i in range(0, len(points), 100):
        P = points[i:i + 100]
        for essai in range(4):
            try:
                r = requests.get('https://api.open-meteo.com/v1/forecast', params=dict(latitude=','.join(f'{p[0]:.3f}' for p in P), longitude=','.join(f'{p[1]:.3f}' for p in P),
                                 hourly='cloud_cover', forecast_days=2, timezone='UTC'), headers=UA, timeout=60)
                if r.status_code == 429:
                    log('Open-Meteo : trop de demandes, attente 65 s'); time.sleep(65); continue
                r.raise_for_status(); j = r.json(); out += j if isinstance(j, list) else [j]; break
            except Exception as e:
                log('Open-Meteo', i, essai, str(e)[:120]); time.sleep(10 * (essai + 1))
        else: out += [None] * len(P)
        time.sleep(12)
    return out

def nuit_moyenne(x, a_unix, b_unix):
    if not x: return None, None
    tt = np.array([dt.datetime.fromisoformat(s).replace(tzinfo=dt.timezone.utc).timestamp() for s in x['hourly']['time']])
    c = np.array([np.nan if v is None else v for v in x['hourly']['cloud_cover']], float)
    m = (tt >= a_unix) & (tt <= b_unix)
    if not m.any() or not np.isfinite(c[m]).any(): return None, None
    k = int(np.nanargmin(np.where(m, c, np.nan)))
    return float(np.nanmean(c[m])), (float(tt[k]), float(c[k]))

def verdict(c):
    if c is None: return None
    return 'dégagé' if c < 25 else ('quelques nuages' if c < 50 else ('nuageux' if c < 80 else 'couvert'))

# ---------------------------------------------------------------- pour la page : nuages heure par heure, Station spatiale, éclipses de Soleil, étoiles
def nuit_horaire(s, vil, ov, grille, og):
    """nuit.json : nébulosité Open-Meteo heure par heure (%, entiers, null si inconnue), de l'heure pleine avant le coucher du Soleil à celle après son lever
    (Paris), aux villes et aux points de la grille : les mêmes séries que la carte et le tableau des villes. La page prend la série de la ville choisie
    si elle est dans la liste, sinon l'interpole entre les 4 points de grille voisins."""
    if s['coucher'] is None or s['lever'] is None: return None
    h0 = int(loc(s['coucher']).timestamp() // 3600) * 3600; h1 = int(loc(s['lever']).timestamp() // 3600) * 3600 + 3600
    heures = list(range(h0, h1 + 1, 3600))
    def ser(x):
        if not x or 'hourly' not in x: return None
        tt = [int(dt.datetime.fromisoformat(t).replace(tzinfo=dt.timezone.utc).timestamp()) for t in x['hourly']['time']]
        c = dict(zip(tt, x['hourly']['cloud_cover']))
        v = [c.get(t) for t in heures]
        return None if all(a is None for a in v) else [None if a is None else int(round(float(a))) for a in v]
    las = sorted({g[0] for g in grille}); los = sorted({g[1] for g in grille}); idx = {g: i for i, g in enumerate(grille)}
    C = [[ser(og[idx[(la, lo)]]) if (la, lo) in idx else None for lo in los] for la in reversed(las)]   # lignes du nord au sud, colonnes d'ouest en est
    out = dict(source='Open-Meteo', heures=[dt.datetime.fromtimestamp(t, PARIS).isoformat(timespec='minutes') for t in heures],
               villes=[dict(nom=v['nom'], la=v['la'], lo=v['lo'], c=ser(x)) for v, x in zip(vil, ov)],
               grille=dict(la_nord=las[-1], lo_ouest=los[0], pas=round(las[1] - las[0], 4) if len(las) > 1 else 0.75, ny=len(las), nx=len(los), c=C))
    n = sum(v['c'] is not None for v in out['villes'])
    if not n: return None
    json.dump(out, open(os.path.join(OUT, 'nuit.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    log(f'nuit.json : {len(heures)} heures, {n} villes')
    return dict(fichier='nuit.json', heures=len(heures), debut=out['heures'][0], fin=out['heures'][-1])

def astres(auj):
    """astres.json : ce qu'il faut à la page pour recalculer, à la position de la ville choisie,
    - les passages de la Station spatiale : sa position (SGP4 de skyfield, orbite CelesTrak) toutes les 20 s, repère terrestre (km), là où elle peut être
      à plus de 10° au-dessus de l'horizon quelque part en France (point sous la Station à moins de 1 700 km du cadre de la carte), avec « éclairée par le Soleil » ;
    - les éclipses de Soleil des 3 prochaines années : Soleil et Lune géocentriques (ascension droite et déclinaison apparentes du jour, distance) toutes les 10 min (la page interpole),
      ±6 h autour de chaque nouvelle lune où ils passent à moins de 1,7° l'un de l'autre (éclipse visible quelque part sur Terre) ;
    - les étoiles (Hipparcos, magnitude < 4,6, J2000) et les lignes des constellations (Stellarium) de la carte du ciel."""
    out = dict(v=1)
    if ISS_SAT is not None:
        from skyfield.framelib import itrs
        sat, t0 = ISS_SAT; pas = 20
        T = ts.tt_jd(t0.tt + np.arange(0, 5 * 86400, pas) / 86400)
        g = sat.at(T); X = g.frame_xyz(itrs).km; lit = g.is_sunlit(eph)
        la = np.degrees(np.arctan2(X[2], np.hypot(X[0], X[1]))); lo = np.degrees(np.arctan2(X[1], X[0]))
        lo0, la0, lo1, la1 = BBOX
        cla, clo = np.clip(la, la0, la1), np.clip(lo, lo0, lo1)
        d = 6371 * np.arccos(np.clip(np.sin(np.radians(la)) * np.sin(np.radians(cla)) + np.cos(np.radians(la)) * np.cos(np.radians(cla)) * np.cos(np.radians(lo - clo)), -1, 1))
        k = d < 1700; k = k | np.roll(k, 1) | np.roll(k, -1)   # un échantillon de marge de chaque côté
        segs, i = [], 0
        while i < len(k):
            if not k[i]: i += 1; continue
            j = i
            while j < len(k) and k[j]: j += 1
            segs.append(dict(t=round(float(t0.utc_datetime().timestamp()) + i * pas, 1), p=[int(round(v * 10)) for q in range(i, j) for v in X[:, q]], e=''.join('1' if lit[q] else '0' for q in range(i, j))))
            i = j
        out['iss'] = dict(t0=t0.utc_iso(), pas=pas, unite='km/10, repère terrestre ITRS', segments=segs, tle_epoque=sat.epoch.utc_iso())
        log(f'astres : Station spatiale, {len(segs)} survols, {sum(len(x["e"]) for x in segs)} positions')
    try:
        t0 = ts.from_datetime(dt.datetime(auj.year, auj.month, auj.day, tzinfo=PARIS)); t1 = t0 + 3 * 365.25
        tp, yp = almanac.find_discrete(t0, t1, almanac.moon_phases(eph)); W = []
        for ti, yi in zip(tp, yp):
            if int(yi) != 0: continue
            T = ts.tt_jd(ti.tt + np.arange(-6 * 60, 6 * 60 + 1, 10) / 1440)
            e = TERRE.at(T); so = e.observe(SOL).apparent(); mo = e.observe(LUNE).apparent()
            if so.separation_from(mo).degrees.min() > 1.7: continue
            ra_s, de_s, di_s = so.radec(epoch='date'); ra_m, de_m, di_m = mo.radec(epoch='date')
            W.append(dict(t=round(float(T[0].utc_datetime().timestamp()), 1), pas=600,
                          s=[[round(float(a), 5), round(float(b), 5), round(float(c))] for a, b, c in zip(ra_s._degrees, de_s.degrees, di_s.km)],
                          l=[[round(float(a), 5), round(float(b), 5), round(float(c), 1)] for a, b, c in zip(ra_m._degrees, de_m.degrees, di_m.km)]))
        out['eclipses_soleil'] = W
        log(f'astres : {len(W)} éclipses de Soleil possibles en 3 ans')
    except Exception as e: log('astres, éclipses :', e)
    df = etoiles()
    if df is not None:
        out['etoiles'] = [[int(h), round(float(r), 4), round(float(d), 4), round(float(m), 2)] for h, r, d, m in zip(df.index, df['ra_degrees'], df['dec_degrees'], df['magnitude'])]
        L = lignes_constellations()
        if L: out['lignes'] = [[int(a), int(b)] for _, segs in L for a, b in segs if a in df.index and b in df.index]
    json.dump(out, open(os.path.join(OUT, 'astres.json'), 'w', encoding='utf-8'), separators=(',', ':'))
    return dict(fichier='astres.json', iss=('iss' in out), eclipses=len(out.get('eclipses_soleil') or []), etoiles=len(out.get('etoiles') or []))

# ---------------------------------------------------------------- rendus
def police(t, gras=False):
    for f in (['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'] if gras else ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']):
        try: return ImageFont.truetype(f, t)
        except Exception: pass
    return ImageFont.load_default()

ISS_SAT, MEMO = None, {}
def etoiles():
    """étoiles jusqu'à la magnitude 4,6 : catalogue Hipparcos (I/239) interrogé sur VizieR (CDS Strasbourg, miroir Harvard) ; lu une seule fois"""
    if 'etoiles' not in MEMO: MEMO['etoiles'] = etoiles_()
    return MEMO['etoiles']
def etoiles_():
    import pandas as pd
    f = os.path.join(DATA, 'hip_brillantes.tsv')
    if not os.path.exists(f):
        q = '-source=I/239/hip_main&-out=HIP&-out=RAICRS&-out=DEICRS&-out=Vmag&Vmag=%3C4.6&-out.max=5000'
        for base in ('https://vizier.cds.unistra.fr/viz-bin/asu-tsv', 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv', 'https://vizier.u-strasbg.fr/viz-bin/asu-tsv'):
            try:
                r = requests.get(f'{base}?{q}', headers=UA, timeout=120); r.raise_for_status()
                if r.text.count('\n') < 500: raise ValueError('réponse trop courte')
                open(f, 'w').write(r.text); log('étoiles : VizieR', base); break
            except Exception as e: log('VizieR', base, str(e)[:100])
    try:
        L = []
        for ligne in open(f):
            if not ligne.strip() or ligne.startswith('#'): continue
            p = ligne.rstrip('\n').split('\t')
            if len(p) < 4: continue
            try: L.append((int(p[0]), float(p[1]), float(p[2]), float(p[3])))
            except ValueError: continue
        df = pd.DataFrame(L, columns=['hip', 'ra_degrees', 'dec_degrees', 'magnitude']).set_index('hip')
        df['ra_hours'] = df['ra_degrees'] / 15.0
        for c_ in ('ra_mas_per_year', 'dec_mas_per_year', 'parallax_mas', 'radial_km_per_s'): df[c_] = 0.0
        df['epoch_year'] = 1991.25
        log('étoiles :', len(df))
        return df
    except Exception as e:
        log('étoiles indisponibles :', e); return None

def lignes_constellations():
    if 'lignes' not in MEMO: MEMO['lignes'] = lignes_constellations_()
    return MEMO['lignes']
def lignes_constellations_():
    for url in ('https://raw.githubusercontent.com/Stellarium/stellarium/v0.22.2/skycultures/western/constellationship.fab',
                'https://raw.githubusercontent.com/Stellarium/stellarium/v0.20.4/skycultures/western/constellationship.fab'):
        try:
            r = requests.get(url, headers=UA, timeout=40); r.raise_for_status()
            from skyfield.data import stellarium
            import io
            return stellarium.parse_constellations(io.BytesIO(r.content))
        except Exception as e: log('lignes', url, e)
    return None

def carte_ciel(lieu, t, pl, lun):
    """ciel vu vers le sud (azimut 90° à 270°, hauteur 0° à 75°), projection cylindrique simple"""
    W, H, S = 1600, 760, 2
    AZ0, AZ1, ALT1 = 90.0, 270.0, 75.0
    sol = 70   # hauteur du sol (px)
    def xy(az, alt): return ((az - AZ0) / (AZ1 - AZ0) * W * S, (H - sol) * S - alt / ALT1 * (H - sol) * S)
    im = Image.new('RGB', (W * S, H * S), (17, 26, 56)); d = ImageDraw.Draw(im)
    obs = (TERRE + lieu).at(t)
    df = etoiles()
    pos = {}
    if df is not None:
        st = Star.from_dataframe(df)
        alt, az, _ = obs.observe(st).apparent().altaz()
        alt, az = alt.degrees, az.degrees
        for hip, a, z, mg in zip(df.index, alt, az, df['magnitude']):
            pos[int(hip)] = (z, a)
        L = lignes_constellations()
        if L:
            for nom, segs in L:
                for h1, h2 in segs:
                    if h1 in pos and h2 in pos:
                        (z1, a1), (z2, a2) = pos[h1], pos[h2]
                        if a1 < 0 or a2 < 0 or not (AZ0 - 10 < z1 < AZ1 + 10 and AZ0 - 10 < z2 < AZ1 + 10) or abs(z1 - z2) > 60: continue
                        d.line([xy(z1, a1), xy(z2, a2)], fill=(70, 88, 140), width=2)
        for (z, a), mg in zip(zip(az, alt), df['magnitude'].values):
            if a < 0 or not (AZ0 <= z <= AZ1): continue
            x, y = xy(z, a); r = max(1.2, (5.2 - mg) * 1.25) * S / 2
            c = int(max(120, min(255, 300 - mg * 35)))
            d.ellipse([x - r, y - r, x + r, y + r], fill=(c, c, min(255, c + 10)))
    lab = []
    # planètes
    for p in pl:
        if not p.get('visible'): continue
        cle = dict(PLANETES)[p['nom']]
        a_, z_, _ = obs.observe(eph[cle]).apparent().altaz()
        a_, z_ = a_.degrees, z_.degrees
        if a_ < 0 or not (AZ0 <= z_ <= AZ1): continue
        x, y = xy(z_, a_); r = 7 * S
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 214, 120))
        lab.append(dict(nom=p['nom'], x=round(x / S / W, 4), y=round(y / S / H, 4), type='planete'))
    # Lune (phase dessinée)
    a_, z_, _ = obs.observe(LUNE).apparent().altaz()
    if a_.degrees > 0 and AZ0 <= z_.degrees <= AZ1:
        x, y = xy(z_.degrees, a_.degrees); R = 22 * S
        d.ellipse([x - R, y - R, x + R, y + R], fill=(52, 62, 96))
        k = math.cos(math.radians(lun['angle']))   # 1 nouvelle, −1 pleine
        croissante = lun['angle'] < 180
        pts = []
        for i in range(0, 181, 6):
            th = math.radians(i - 90); yy = y + R * math.sin(th)
            xb = x + (R * math.cos(th) if croissante else -R * math.cos(th))
            xt = x + (k * R * math.cos(th) if croissante else -k * R * math.cos(th))
            pts.append((xb, yy, xt))
        poly = [(p[0], p[1]) for p in pts] + [(p[2], p[1]) for p in reversed(pts)]
        d.polygon(poly, fill=(246, 240, 214))
        lab.append(dict(nom='Lune', x=round(x / S / W, 4), y=round(y / S / H, 4), type='lune'))
    # sol et repères
    y0 = (H - sol) * S
    pts = [(0, y0)] + [(x * S, y0 - (12 + 9 * math.sin(x / 37) + 6 * math.sin(x / 13)) * S) for x in range(0, W + 1, 20)] + [(W * S, H * S), (0, H * S)]
    d.polygon(pts, fill=(12, 18, 36))
    f = police(15 * S, True)
    for az, n in ((90, 'Est'), (135, 'Sud-Est'), (180, 'Sud'), (225, 'Sud-Ouest'), (270, 'Ouest')):
        x, _ = xy(az, 0); w = d.textlength(n, font=f)
        x = min(max(x - w / 2, 8 * S), W * S - w - 8 * S)
        d.text((x, (H - 34) * S), n, fill=(201, 210, 224), font=f)
    im = im.resize((W, H), Image.LANCZOS)
    im.save(os.path.join(OUT, 'ciel.webp'), quality=82)
    return dict(fichier='ciel.webp', heure=iso(t), taille=[W, H], azimut=[AZ0, AZ1], hauteur_max=ALT1, sol_px=sol, etiquettes=lab)

BBOX = [-5.5, 41.0, 10.0, 51.5]
# grille des nuages heure par heure (nuit.json, carte de la page) : plus large que la carte d'image (toute la vue de la page, voisins compris),
# même pas de 0,75° et mêmes points que l'ancienne grille dans BBOX (ils servent aussi à l'image moyenne nuages.webp) ; 936 points (offre gratuite
# d'Open-Meteo : 600 appels par minute, 5 000 par heure, un appel par point)
BBOX_H = [-10.0, 37.25, 16.25, 56.0]; PAS_H = 0.75
def carte_nuages(grille, valeurs, vil):
    lo0, la0, lo1, la1 = BBOX
    W = 900; H = int(W * (la1 - la0) / ((lo1 - lo0) * math.cos(math.radians(46.3))))
    nx = len(sorted({g[1] for g in grille})); ny = len(sorted({g[0] for g in grille}))
    A = np.full((ny, nx), np.nan)
    los = sorted({g[1] for g in grille}); las = sorted({g[0] for g in grille})
    for (la, lo), v in zip(grille, valeurs):
        if v is not None: A[las.index(la), los.index(lo)] = v
    if np.isnan(A).all(): return None
    A = np.where(np.isnan(A), np.nanmean(A), A)
    nuage = np.array(Image.fromarray(A[::-1].astype(np.float32), mode='F').resize((W, H), Image.BICUBIC))
    nuage = np.clip(nuage, 0, 100) / 100
    try:
        from global_land_mask import globe
        LON = np.linspace(lo0, lo1, W); LAT = np.linspace(la1, la0, H)
        LO, LA = np.meshgrid(LON, LAT)
        terre = globe.is_land(LA, LO)
    except Exception as e:
        log('masque terre/mer :', e); terre = np.ones((H, W), bool)
    mer = np.array([12, 22, 46], float); sol = np.array([44, 60, 96], float); blanc = np.array([236, 240, 248], float)
    base = np.where(terre[..., None], sol, mer)
    a = (np.clip((nuage - 0.12) / 0.8, 0, 1) ** 1.2 * 0.82)[..., None]
    img = base * (1 - a) + blanc * a
    im = Image.fromarray(img.astype(np.uint8)); d = ImageDraw.Draw(im)
    # contour des côtes
    t8 = terre.astype(np.uint8)
    bord = (t8 != np.roll(t8, 1, 0)) | (t8 != np.roll(t8, 1, 1))
    arr = np.array(im); arr[bord] = [255, 200, 90]; im = Image.fromarray(arr); d = ImageDraw.Draw(im)
    f = police(13, True)
    lab = []
    for v in vil:
        if not (lo0 < v['lo'] < lo1 and la0 < v['la'] < la1): continue
        x = (v['lo'] - lo0) / (lo1 - lo0) * W; y = (la1 - v['la']) / (la1 - la0) * H
        lab.append(dict(nom=v['nom'], x=round(x / W, 4), y=round(y / H, 4), verdict=v.get('verdict'), nuages=v.get('nuages')))
    im.save(os.path.join(OUT, 'nuages.webp'), quality=82)
    # voile des nuages seul (blanc, opacité = part de nuages) : la page dessine elle-même la mer, les terres et les côtes en vectoriel, nettes à tous les zooms,
    # puis pose ce voile par-dessus (le champ des nuages est lisse : l'agrandir ne le rend pas flou)
    voile = np.dstack([np.broadcast_to(blanc.astype(np.uint8), (H, W, 3)), (a[..., 0] * 255).round().clip(0, 255).astype(np.uint8)])
    Image.fromarray(np.ascontiguousarray(voile), 'RGBA').save(os.path.join(OUT, 'nuages_voile.webp'), quality=85)
    return dict(fichier='nuages.webp', voile='nuages_voile.webp', bbox=BBOX, taille=[W, H], etiquettes=lab, couleurs=dict(mer='#0C162E', terre='#2C3C60', cote='#FFC85A'))

# ---------------------------------------------------------------- programme
def main():
    now = dt.datetime.now(dt.timezone.utc)
    loc_now = now.astimezone(PARIS)
    auj = (loc_now - dt.timedelta(hours=6)).date()   # après minuit, on parle encore de la nuit en cours
    paris = wgs84.latlon(48.857, 2.352, elevation_m=35)
    res = dict(date=auj.isoformat(), maj=now.strftime('%Y-%m-%dT%H:%MZ'), ville_ref='Paris')
    s = soleil_nuit(paris, auj)
    res['soleil'] = {k: iso(v) for k, v in s.items()}
    soir = dt.datetime(auj.year, auj.month, auj.day, 21, tzinfo=PARIS)
    if s['nuit_noire'] is not None and loc(s['nuit_noire']) > soir: soir = loc(s['nuit_noire'])
    t_soir = ts.from_datetime(soir)
    try: res['lune'] = lune(paris, auj, t_soir)
    except Exception as e: log('Lune :', e); traceback.print_exc(); res['lune'] = None
    try: res['planetes'] = planetes(paris, s, auj)
    except Exception as e: log('planètes :', e); traceback.print_exc(); res['planetes'] = None
    try: res['essaims'] = essaims(auj)
    except Exception as e: log('essaims :', e); res['essaims'] = None
    try: res['eclipses'] = eclipses(paris, auj)
    except Exception as e: log('éclipses :', e); traceback.print_exc(); res['eclipses'] = None
    try: res['iss'] = iss(paris, auj)
    except Exception as e: log('ISS :', e); traceback.print_exc(); res['iss'] = None
    # conjonctions Lune–planètes ce soir
    conj = []
    try:
        o = (TERRE + paris).at(t_soir); mo = o.observe(LUNE).apparent()
        for nom, cle in PLANETES:
            sep = float(mo.separation_from(o.observe(eph[cle]).apparent()).degrees)
            if sep < 6: conj.append(dict(planete=nom, sep=round(sep, 1)))
    except Exception as e: log('conjonctions :', e)
    res['conjonctions'] = conj
    # nuages : villes et grille France, moyenne de la nuit (coucher + 1 h → 5 h)
    vil = villes()
    a_unix = (loc(s['nuit_noire']) if s['nuit_noire'] is not None else soir).timestamp(); b_unix = dt.datetime(auj.year, auj.month, auj.day, 5, tzinfo=PARIS).timestamp() + 86400
    lo0, la0, lo1, la1 = BBOX; g0, g1, g2, g3 = BBOX_H
    grille = [(round(la, 2), round(lo, 2)) for la in np.arange(g1, g3 + 0.01, PAS_H) for lo in np.arange(g0, g2 + 0.01, PAS_H)]
    om = open_meteo([(v['la'], v['lo']) for v in vil] + grille)
    ov, og = om[:len(vil)], om[len(vil):]
    for v, x in zip(vil, ov):
        c, best = nuit_moyenne(x, a_unix, b_unix)
        v['nuages'] = None if c is None else round(c)
        v['verdict'] = verdict(c)
        v['meilleure_heure'] = dt.datetime.fromtimestamp(best[0], PARIS).isoformat(timespec='minutes') if best else None
    res['villes'] = [dict(nom=v['nom'], la=v['la'], lo=v['lo'], nuages=v['nuages'], verdict=v['verdict'], meilleure_heure=v['meilleure_heure']) for v in vil]
    gv = [nuit_moyenne(x, a_unix, b_unix)[0] for x in og]
    dans = [(g, v) for g, v in zip(grille, gv) if lo0 - 1e-6 <= g[1] <= lo1 + 1e-6 and la0 - 1e-6 <= g[0] <= la1 + 1e-6]   # l'image moyenne garde sa fenêtre BBOX
    try: res['carte_nuages'] = carte_nuages([g for g, _ in dans], [v for _, v in dans], vil)
    except Exception as e: log('carte des nuages :', e); traceback.print_exc(); res['carte_nuages'] = None
    try: res['carte_ciel'] = carte_ciel(paris, t_soir, res['planetes'] or [], res['lune'] or dict(angle=0))
    except Exception as e: log('carte du ciel :', e); traceback.print_exc(); res['carte_ciel'] = None
    # pour la page : nuages heure par heure (villes et grille) et de quoi recalculer Station spatiale, éclipses de Soleil et carte du ciel pour la ville choisie
    try: res['nuit_h'] = nuit_horaire(s, vil, ov, grille, og)
    except Exception as e: log('nuages heure par heure :', e); traceback.print_exc(); res['nuit_h'] = None
    try: res['astres'] = astres(auj)
    except Exception as e: log('astres pour la page :', e); traceback.print_exc(); res['astres'] = None

    # ---------------------------------------------------------------- textes
    vis = [p for p in (res['planetes'] or []) if p.get('visible')]
    cl = [v for v in vil if v['nuages'] is not None]
    deg = sorted([v for v in cl if v['verdict'] == 'dégagé'], key=lambda v: v['nuages'])
    couv = [v for v in cl if v['verdict'] == 'couvert']
    L = res['lune'] or {}
    cands = []   # (priorité, titre, texte)
    for e in (res['eclipses'] or []):
        if not e.get('visible_france'): continue
        n = (dt.date.fromisoformat(e['h'][:10]) - auj).days
        if 0 <= n <= 3:
            cands.append((100, f'{e["type"].replace(" à Paris", "")} {date_txt(dt.date.fromisoformat(e["h"][:10]), auj)}',
                          f'Maximum vers {hm_dt(dt.datetime.fromisoformat(e["h"]))}' + (f', {round(100 * e["obscuration"])} % du Soleil caché à Paris' if e.get('obscuration') else '') + '.'))
    for sh in (res['essaims'] or []):
        if 0 <= sh['jours_avant_pic'] <= 2 and sh['thz'] >= 15:
            cands.append((90 if sh['thz'] >= 50 else 60, f'Étoiles filantes : les {sh["nom"]} {"culminent cette nuit" if sh["jours_avant_pic"] == 0 else "culminent " + date_txt(dt.date.fromisoformat(sh["pic"]), auj)}',
                          f'Jusqu’à {sh["thz"]} par heure sous un ciel parfait, venant de la constellation {"du " if sh["radiant"] in ("Bouvier", "Lion", "Verseau", "Dragon") else "de "}{sh["radiant"]}. {sh["conseil"]}.'))
    ip = (res['iss'] or {}).get('passages') or []
    ce_soir = [p for p in ip if dt.datetime.fromisoformat(p['max']).date() in (auj, auj + dt.timedelta(days=1)) and dt.datetime.fromisoformat(p['max']).hour >= 16 or dt.datetime.fromisoformat(p['max']).date() == auj + dt.timedelta(days=1) and dt.datetime.fromisoformat(p['max']).hour < 7]
    bons = [p for p in ce_soir if p['haut'] >= 40]
    if bons:
        p = bons[0]
        cands.append((70, f'La Station spatiale passe au-dessus de Paris à {hm_dt(dt.datetime.fromisoformat(p["max"]))}',
                      f'Un point brillant qui traverse le ciel en {p["duree_min"]} minutes, {de_dir(p["de"])} {vers_dir(p["vers"])}, jusqu’à {p["haut"]}° de hauteur.'))
    if L.get('phase') == 'Pleine lune' or (L.get('illum') or 0) > 0.985:
        sup = (L.get('distance_km') or 400000) < 362000
        cands.append((65, 'Super pleine lune ce soir' if sup else 'Pleine lune ce soir', f'Lever de la Lune à {hm_dt(dt.datetime.fromisoformat(L["lever"]))}.' if L.get('lever') else ''))
    for c in conj:
        if c['sep'] < 4:
            cands.append((55, f'La Lune frôle {c["planete"]} ce soir', f'Les deux astres sont à {fr1(c["sep"])}° l’un de l’autre, vers {hm_dt(soir)}.'))
    for p in vis:
        if p['nom'] in ('Jupiter', 'Saturne', 'Mars') and p.get('elong', 0) >= 175:
            cands.append((60, f'{p["nom"]} à l’opposition : au plus brillant de l’année', f'Visible toute la nuit, plein {p["dir"]} vers {hm_dt(dt.datetime.fromisoformat(p["meilleur"]))}.'))
    if cl:
        if len(deg) >= len(cl) * 0.5: cands.append((40, f'Belle nuit étoilée sur une grande partie de la France', f'Ciel dégagé à {", ".join(v["nom"] for v in deg[:3])}.'))
        elif len(couv) >= len(cl) * 0.7: cands.append((35, 'Nuit couverte presque partout', (f'Seule éclaircie : {", ".join(v["nom"] for v in deg[:2])}.' if deg else 'Pas d’éclaircie en vue cette nuit.')))
        else: cands.append((38, 'Ciel partagé cette nuit', (f'Les meilleures chances : {", ".join(v["nom"] for v in deg[:3])}.' if deg else 'Quelques trouées entre les nuages.')))
    if vis: cands.append((20, f'{vis[0]["nom"]} brille ce soir', f'Vers le {vis[0]["dir"]}, {vis[0]["quand"]}.'))
    cands.sort(key=lambda c: -c[0])
    res['titre'], res['texte'] = (cands[0][1], cands[0][2]) if cands else ('Le ciel de cette nuit', '')
    # phrase de la nuit
    ph = []
    if L.get('phase'): ph.append(f'Lune éclairée à {round(100 * L["illum"])} % ({L["phase"].lower()})')
    if vis: ph.append('à voir : ' + ', '.join(p['nom'] for p in vis[:4]))
    if s['nuit_noire'] is not None: ph.append(f'nuit noire dès {hm(s["nuit_noire"])}')
    res['phrase'] = (ph[0] + (', ' + ', '.join(ph[1:]) if len(ph) > 1 else '') + '.') if ph else None
    # quoi de neuf depuis hier
    fh = os.path.join(CACHE, 'hier.json'); mem = {}
    if os.path.exists(fh):
        try: mem = json.load(open(fh))
        except Exception: mem = {}
    hier = mem.get('prev') if mem.get('date') == auj.isoformat() else (mem if mem.get('date') else None)
    neuf = []
    if hier and hier.get('deg') is not None and cl:
        dd = len(deg) - hier['deg']
        if dd: neuf.append(dict(t=f'{"Plus" if dd > 0 else "Moins"} de ciels dégagés qu’hier soir', x=f'{len(deg)} villes dégagées sur {len(cl)}, contre {hier["deg"]} hier'))
    if L.get('prochaines'):
        p0 = L['prochaines'][0]; dp = dt.datetime.fromisoformat(p0['h'])
        neuf.append(dict(t=f'{p0["nom"]} {date_txt(dp.date(), auj)}', x=f'La Lune est éclairée à {round(100 * L["illum"])} % ce soir ({L["phase"].lower()})'))
    ipb = [p for p in ip if p['haut'] >= 25]
    if ipb:
        p = ipb[0]; dp = dt.datetime.fromisoformat(p['max'])
        neuf.append(dict(t=f'Prochain passage visible de la Station spatiale : {date_txt(dp.date(), auj)} à {hm_dt(dp)}', x=f'Jusqu’à {p["haut"]}° de hauteur, {de_dir(p["de"])} {vers_dir(p["vers"])}'))
    sh = next((x for x in (res['essaims'] or []) if x['jours_avant_pic'] >= 0 and x['thz'] >= 15), None)
    if sh and len(neuf) < 3:
        neuf.append(dict(t=f'Prochaine pluie d’étoiles filantes : {sh["nom"]}', x=f'Pic {date_txt(dt.date.fromisoformat(sh["pic"]), auj)}, jusqu’à {sh["thz"]} par heure. {sh["conseil"]}.'))
    res['neuf'] = neuf[:3]
    json.dump(dict(date=auj.isoformat(), deg=len(deg) if cl else None, prev=hier if mem.get('date') != auj.isoformat() else mem.get('prev')), open(fh, 'w'))
    res['sources'] = ('Calculs astronomiques Embellie : skyfield (B. Rhodes) et éphémérides JPL DE421 (NASA) ; étoiles : catalogue Hipparcos (ESA) ; '
                      'lignes des constellations : Stellarium ; Station spatiale : orbites CelesTrak ; étoiles filantes : calendrier de l’International Meteor Organization (dates de pic approchées) ; '
                      'nuages prévus : Open-Meteo. Heures pour Paris : quelques minutes d’écart ailleurs en France.')
    json.dump(res, open(os.path.join(OUT, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    log('jour.json écrit :', res['titre'], '|', res['texte'], '|', res['phrase'])

if __name__ == '__main__':
    main()
