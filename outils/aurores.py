"""Météo des aurores et tempêtes solaires : données pour la page « Aurores » d'Embellie.

Sources (sans clé) :
  NOAA SWPC (services.swpc.noaa.gov) : indice Kp observé et prévu, modèle OVATION (probabilité d'aurore), vent solaire (sonde DSCOVR/ACE),
    échelles G/S/R, alertes, éruptions (rayons X GOES), cycle solaire (taches) ;
  GFZ Potsdam : indice Kp depuis 1932 (historique des tempêtes, CC BY 4.0) ;
  Open-Meteo : nébulosité prévue sur les villes de France (CC BY 4.0).
Entrées : le dossier de sortie, repris de la branche « aurores » (cache, images de l'animation) ; sortie : jour.json + cartes .webp.
Usage : python outils/aurores.py [--synthetique]   (le mode synthétique fabrique de fausses données pour tester sans réseau)
Variables : AURORES_SORTIE (défaut sortie_aurores), AURORES_MAINTENANT (ISO UTC, pour forcer l'heure en test).
"""
import datetime as dt, glob, json, math, os, re, sys, time, traceback
import numpy as np
from scipy import ndimage
from PIL import Image

SYNTH = '--synthetique' in sys.argv
SORTIE = os.environ.get('AURORES_SORTIE', 'sortie_aurores')
CACHE = os.path.join(SORTIE, 'cache')
os.makedirs(SORTIE, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)
UTC = dt.timezone.utc
NOW = dt.datetime.fromisoformat(os.environ['AURORES_MAINTENANT'].replace('Z', '+00:00')) if os.environ.get('AURORES_MAINTENANT') else dt.datetime.now(UTC)
NB = ' '
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
def fr(v, n=1): return f'{v:.{n}f}'.replace('.', ',').replace('-', '−')
def r2(v, n=2): return None if v is None or not np.isfinite(v) else round(float(v), n) + 0.0
def jm(d): return f'{d.day if d.day > 1 else "1er"} {MOIS[d.month - 1]}'

# heure de Paris (règles de l'heure d'été européenne, sans dépendre des fuseaux du système)
def paris(t):
    y = t.year
    deb = dt.datetime(y, 3, 31, 1, tzinfo=UTC); deb -= dt.timedelta(days=(deb.weekday() + 1) % 7)
    fin = dt.datetime(y, 10, 31, 1, tzinfo=UTC); fin -= dt.timedelta(days=(fin.weekday() + 1) % 7)
    return (t + dt.timedelta(hours=2 if deb <= t < fin else 1)).replace(tzinfo=None)
def heure_txt(t): p = paris(t); return f'{p.hour}{NB}h' if p.minute < 30 else f'{p.hour}{NB}h{NB}30'
def jour_txt(t): p = paris(t); return f'{JOURS[p.weekday()]} {jm(p)}'

# ====================================================================== accès aux données
import requests
SES = requests.Session(); SES.headers['User-Agent'] = 'Embellie-aurores (github.com/raphaelrezvanpour/meteo)'
SWPC = 'https://services.swpc.noaa.gov'
def get(url, timeout=60, essais=3, texte=False):
    err = None
    for i in range(essais):
        try:
            r = SES.get(url, timeout=timeout)
            if r.status_code == 200: return r.text if texte else r.json()
            err = f'HTTP {r.status_code}'
            if r.status_code in (400, 403, 404): break
        except Exception as e: err = repr(e)[:200]
        time.sleep(3 * (i + 1))
    raise RuntimeError(f'{url[:140]} : {err}')

def lignes(obj):
    """les produits SWPC sont soit une liste de listes avec une ligne d'en-tête, soit une liste de dictionnaires"""
    if not obj: return []
    if isinstance(obj[0], list):
        tete = [str(h) for h in obj[0]]; return [dict(zip(tete, l)) for l in obj[1:]]
    return obj
def t_utc(s):
    s = str(s).replace('Z', '').replace('T', ' ')[:19]
    for f in ('%Y-%m-%d %H:%M:%S', '%Y-%m-%d %H:%M', '%Y-%m-%d'):
        try: return dt.datetime.strptime(s, f).replace(tzinfo=UTC)
        except ValueError: pass
    raise ValueError(s)
def num(v):
    try: v = float(v); return v if np.isfinite(v) else None
    except (TypeError, ValueError): return None
def lit_json(f, defaut):
    try: return json.load(open(os.path.join(CACHE, f), encoding='utf-8'))
    except Exception: return defaut
def ecrit_json(f, o): json.dump(o, open(os.path.join(CACHE, f), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------------------------------------------------------------------- données synthétiques (tests sans réseau)
RS = np.random.default_rng(int(NOW.timestamp()) // 3600)
def synth(nom):
    h0 = NOW.replace(minute=0, second=0, microsecond=0)
    if nom == 'kp_obs':
        return [{'time_tag': (h0 - dt.timedelta(hours=3 * k)).strftime('%Y-%m-%dT%H:%M:%S'), 'Kp': round(float(np.clip(2.3 + 2.4 * math.sin(k / 4) + RS.normal(0, .5), 0, 9)) * 3) / 3} for k in range(56, -1, -1)]
    if nom == 'kp_prev':
        b = (h0 - dt.timedelta(hours=h0.hour % 3))
        out = [['time_tag', 'kp', 'observed', 'noaa_scale']]
        for k in range(-8, 24):
            kp = round(float(np.clip(3 + 2.7 * math.exp(-((k - 5) / 3) ** 2) + RS.normal(0, .3), 0, 9)) * 3) / 3
            out.append([(b + dt.timedelta(hours=3 * k)).strftime('%Y-%m-%d %H:%M:%S'), kp, 'observed' if k < 0 else 'predicted', f'G{int(kp + .34) - 4}' if kp >= 4.67 else None])
        return out
    if nom == 'ovation':
        lo = np.arange(360); la = np.arange(-90, 91)
        LO, LA = np.meshgrid(lo, la)
        mlt = (LO / 15 + NOW.hour) % 24; nuit = np.cos((mlt - 0) / 24 * 2 * np.pi)
        c = []
        for sgn in (1, -1):
            ova = 67 - 3 * nuit + 2 * np.sin(np.radians(LO * 2))
            p = 55 * np.exp(-((sgn * LA - ova) / 3.2) ** 2) * (0.6 + .4 * nuit)
            c.append(np.where(sgn * LA > 0, p, 0))
        P = np.clip(c[0] + c[1] + RS.normal(0, 1, LA.shape), 0, 100).round()
        return {'Observation Time': (NOW - dt.timedelta(minutes=20)).strftime('%Y-%m-%dT%H:%M:%SZ'), 'Forecast Time': (NOW + dt.timedelta(minutes=40)).strftime('%Y-%m-%dT%H:%M:%SZ'),
                'Data Format': '[Longitude, Latitude, Aurora]', 'coordinates': [[int(a), int(b), int(v)] for a, b, v in zip(LO.ravel(), LA.ravel(), P.ravel())]}
    if nom in ('plasma', 'mag'):
        t = [NOW - dt.timedelta(minutes=m) for m in range(1440, 0, -1)]
        if nom == 'plasma': return [['time_tag', 'density', 'speed', 'temperature']] + [[x.strftime('%Y-%m-%d %H:%M:%S.000'), f'{4 + RS.normal(0, 1):.2f}', f'{430 + 120 * k / 1440 + RS.normal(0, 8):.1f}', '90000'] for k, x in enumerate(t)]
        return [['time_tag', 'bx_gsm', 'by_gsm', 'bz_gsm', 'lon_gsm', 'lat_gsm', 'bt']] + [[x.strftime('%Y-%m-%d %H:%M:%S.000'), '1', '2', f'{-2 - 4 * math.sin(k / 200) + RS.normal(0, 1):.2f}', '0', '0', '7.5'] for k, x in enumerate(t)]
    if nom == 'echelles':
        d = {str(k): {'DateStamp': (NOW + dt.timedelta(days=max(k, 0))).strftime('%Y-%m-%d'), 'TimeStamp': '00:00:00', 'R': {'Scale': '0', 'Text': 'none', 'MinorProb': '25', 'MajorProb': '5'}, 'S': {'Scale': '0', 'Text': 'none', 'Prob': '1'}, 'G': {'Scale': '1' if k == 1 else '0', 'Text': 'minor' if k == 1 else 'none'}} for k in (-1, 0, 1, 2, 3)}
        return d
    if nom == 'alertes':
        return [{'product_id': 'K05W', 'issue_datetime': (NOW - dt.timedelta(hours=5)).strftime('%Y-%m-%d %H:%M:%S.000'), 'message': 'Space Weather Message Code: WARK05\r\nSerial Number: 1234\r\nIssue Time: x\r\n\r\nWARNING: Geomagnetic K-index of 5 expected\r\nValid From: x'},
                {'product_id': 'XM5A', 'issue_datetime': (NOW - dt.timedelta(hours=30)).strftime('%Y-%m-%d %H:%M:%S.000'), 'message': 'Space Weather Message Code: ALTXMF\r\n\r\nALERT: X-Ray Flux exceeded M5\r\n'}]
    if nom == 'eruptions':
        return [{'begin_time': (NOW - dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M:%SZ'), 'max_time': (NOW - dt.timedelta(hours=h - .3)).strftime('%Y-%m-%dT%H:%M:%SZ'), 'end_time': None, 'max_class': c} for h, c in ((20, 'M1.4'), (50, 'C7.2'), (90, 'X1.1'))]
    if nom == 'cycle':
        out = []
        for k in range(12 * 30):
            y, m = 1996 + k // 12, k % 12 + 1
            if dt.date(y, m, 1) > NOW.date(): break
            ph = (y + m / 12 - 1996.5) / 11.1 * 2 * np.pi
            out.append({'time-tag': f'{y}-{m:02d}', 'ssn': max(0, 90 - 85 * math.cos(ph) + RS.normal(0, 15)), 'smoothed_ssn': max(0, 90 - 85 * math.cos(ph))})
        return out
    if nom == 'cycle_prev':
        return [{'time-tag': f'{NOW.year + k // 12}-{k % 12 + 1:02d}', 'predicted_ssn': max(0, 110 - 4 * k), 'high_ssn': 130 - 4 * k, 'low_ssn': max(0, 90 - 4 * k)} for k in range(24)]
    if nom == 'gfz':
        L = ['# YYY MM DD days days_m Bsr dB Kp1 Kp2 Kp3 Kp4 Kp5 Kp6 Kp7 Kp8 ap1 ap2 ap3 ap4 ap5 ap6 ap7 ap8 Ap SN F10.7obs F10.7adj D']
        d = dt.date(1990, 1, 1); g = np.random.default_rng(3)
        while d < NOW.date() - dt.timedelta(days=1):
            ph = (d.year + d.timetuple().tm_yday / 365 - 1996.5) / 11.1 * 2 * np.pi; act = 1.3 - math.cos(ph)
            kp = np.clip(g.gamma(2, 0.8 + .6 * act, 8), 0, 9); kp = np.round(kp * 3) / 3
            sn = max(0, 90 - 85 * math.cos(ph) + g.normal(0, 30))
            L.append(f'{d.year} {d.month:02d} {d.day:02d} 0 0 0 0 ' + ' '.join(f'{k:.3f}' for k in kp) + ' 0' * 8 + f' 10 {sn:.0f} 100 100 1')
            d += dt.timedelta(days=1)
        return '\n'.join(L)
    if nom == 'nuages':
        return None   # remplacé plus bas
    raise KeyError(nom)

BRUT = os.environ.get('AURORES_BRUT') == '1'   # essai (workflow lancé hors de main) : on garde les réponses brutes des sources dans brut/
def source(nom, url, texte=False, timeout=60, essais=3):
    if SYNTH: return synth(nom)
    r = get(url, timeout=timeout, texte=texte, essais=essais)
    if BRUT:
        try:
            os.makedirs(os.path.join(SORTIE, 'brut'), exist_ok=True)
            with open(os.path.join(SORTIE, 'brut', nom + ('.txt' if texte else '.json')), 'w', encoding='utf-8') as f:
                f.write(r if texte else json.dumps(r, ensure_ascii=False)[:3_000_000])
        except Exception as e: log('brut', nom, e)
    return r

ETAT = {}   # ce qui a marché, pour le journal et jour.json
def essai(nom, f):
    try:
        v = f(); ETAT[nom] = 'ok'; return v
    except Exception as e:
        ETAT[nom] = str(e)[:200]; log(f'{nom} : ÉCHEC', e); traceback.print_exc(); return None

# ====================================================================== 1. indice Kp observé et prévu
def g_de_kp(kp):
    if kp is None: return 0
    return int(min(5, max(0, math.floor(kp + 0.34) - 4)))   # Kp 5− (4,67) compte déjà pour G1, comme à la NOAA
G_TXT = {0: 'aucune', 1: 'faible', 2: 'modérée', 3: 'forte', 4: 'sévère', 5: 'extrême'}
def kp_txt(kp):
    if kp is None: return None
    return 'calme' if kp < 3 else 'un peu agité' if kp < 4 else 'agité' if kp < 4.67 else f'tempête {G_TXT[g_de_kp(kp)]}'
def kp_affiche(kp):
    """notation usuelle : 4,33 → 4+, 4,67 → 5−"""
    if kp is None: return None
    n = round(kp * 3); b, r = divmod(n, 3)
    return f'{b}' if r == 0 else f'{b}+' if r == 1 else f'{b + 1}−'

def charge_kp():
    obs = []
    for l in lignes(source('kp_obs', f'{SWPC}/products/noaa-planetary-k-index.json')):
        kp = num(l.get('Kp', l.get('kp_index', l.get('kp'))))
        if kp is not None: obs.append((t_utc(l['time_tag']), kp))
    prev = []
    for l in lignes(source('kp_prev', f'{SWPC}/products/noaa-planetary-k-index-forecast.json')):
        kp = num(l.get('kp', l.get('Kp')))
        if kp is not None: prev.append((t_utc(l['time_tag']), kp, str(l.get('observed', '')).lower()))
    return sorted(obs), sorted(prev)
KP = essai('kp', charge_kp)
KP_OBS, KP_PREV = KP if KP else ([], [])
# Kp « du moment » (estimation 1 min, plus fraîche que les tranches de 3 h)
def charge_kp1m():
    if SYNTH: return KP_OBS[-1][1] if KP_OBS else None
    L = source('kp_1min', f'{SWPC}/json/planetary_k_index_1m.json')
    v = [(t_utc(l['time_tag']), num(l.get('estimated_kp', l.get('kp_index')))) for l in L[-400:] if l.get('time_tag')]; v = [x for x in v if x[1] is not None]
    if not v: return None
    # l'estimation repart de 0 au début de chaque tranche de 3 h et monte à mesure que la tranche avance (vu le 14/12/2026 : 0 de 9 h 00 à 9 h 10 UTC, 0,67 à 10 h 10,
    # « Kp 0 » affiché alors que la tranche précédente valait 2+) : on garde la plus forte valeur entre l'estimation en cours et la dernière de la tranche précédente
    t1 = v[-1][0]; deb = t1.replace(hour=t1.hour - t1.hour % 3, minute=0, second=0, microsecond=0)
    av = [x for x in v if deb - dt.timedelta(hours=3) <= x[0] < deb]
    if av and av[-1][1] > v[-1][1]: log('Kp 1 min : tranche commencée, on garde', av[-1][1], '(fin de la tranche précédente) au lieu de', v[-1][1]); return av[-1][1]
    return v[-1][1]

KP1M = essai('kp_1min', charge_kp1m)
KP_NOW = KP1M if KP1M is not None else (KP_OBS[-1][1] if KP_OBS else None)
log('Kp : maintenant', KP_NOW, '| observés', len(KP_OBS), '| prévus', len([p for p in KP_PREV if p[2] == 'predicted']))

# ====================================================================== 2. vent solaire
def premier(nom, urls):
    err = None
    for u in urls:
        try: return lignes(source(nom, u))
        except Exception as e: err = e; log(f'{nom} :', e)
    raise RuntimeError(err)
def charge_vent():
    # la NOAA a déplacé ces fichiers : on essaie l'ancien chemin puis le flux « temps réel » (RTSW, une mesure par minute, 7 jours)
    pl = premier('plasma', [f'{SWPC}/products/solar-wind/plasma-1-day.json', f'{SWPC}/json/rtsw/rtsw_wind_1m.json'])
    mg = premier('mag', [f'{SWPC}/products/solar-wind/mag-1-day.json', f'{SWPC}/json/rtsw/rtsw_mag_1m.json'])
    lim = NOW - dt.timedelta(hours=25)
    P = [(t, num(l.get('speed', l.get('proton_speed'))), num(l.get('density', l.get('proton_density')))) for l in pl if (t := t_utc(l['time_tag'])) > lim]
    M = [(t, num(l.get('bz_gsm')), num(l.get('bt'))) for l in mg if (t := t_utc(l['time_tag'])) > lim]
    if not P and not M: raise RuntimeError('vent solaire : aucune mesure récente')
    return P, M
VENT = essai('vent_solaire', charge_vent)
def moy_fenetre(serie, i, t1, minutes):
    v = [x[i] for x in serie if x[i] is not None and t1 - dt.timedelta(minutes=minutes) < x[0] <= t1]
    return float(np.mean(v)) if v else None
VENT_J = None
if VENT:
    P, M = VENT
    tP = max((x[0] for x in P if x[1] is not None), default=None); tM = max((x[0] for x in M if x[1] is not None), default=None)
    v = moy_fenetre(P, 1, tP, 20) if tP else None; n = moy_fenetre(P, 2, tP, 20) if tP else None
    bz = moy_fenetre(M, 1, tM, 20) if tM else None; bt = moy_fenetre(M, 2, tM, 20) if tM else None
    serie = []
    for k in range(48):   # 24 dernières heures, par pas de 30 min
        t1 = NOW.replace(second=0, microsecond=0) - dt.timedelta(minutes=30 * (47 - k))
        serie.append({'t': t1.strftime('%Y-%m-%dT%H:%MZ'), 'v': r2(moy_fenetre(P, 1, t1, 30), 0), 'bz': r2(moy_fenetre(M, 1, t1, 30), 1)})
    vtxt = None if v is None else 'lent' if v < 380 else 'normal' if v < 500 else 'rapide' if v < 650 else 'très rapide'
    bztxt = None if bz is None else ('tourné vers le sud : très favorable aux aurores' if bz <= -10 else 'tourné vers le sud : favorable aux aurores' if bz <= -3
                                     else 'neutre' if bz < 3 else 'tourné vers le nord : peu favorable aux aurores')
    ph = None
    if v is not None and bz is not None:
        ph = f'Le vent solaire souffle à {fr(v, 0)}{NB}km/s ({vtxt}). ' + (
            'Son champ magnétique pointe nettement vers le sud : il ouvre grand la porte aux particules, les aurores s’allument.' if bz <= -10 else
            'Son champ magnétique pointe vers le sud : il entrouvre la porte aux particules, c’est bon pour les aurores.' if bz <= -3 else
            'Son champ magnétique est neutre : rien de spécial pour les aurores.' if bz < 3 else
            'Son champ magnétique pointe vers le nord : la porte reste fermée, peu d’aurores.')
    VENT_J = {'vitesse': r2(v, 0), 'vitesse_txt': vtxt, 'densite': r2(n, 1), 'bz': r2(bz, 1), 'bz_txt': bztxt, 'bt': r2(bt, 1),
              'maj': (max(filter(None, [tP, tM])).strftime('%Y-%m-%dT%H:%MZ') if (tP or tM) else None), 'serie': serie, 'phrase': ph}
    log('vent solaire :', VENT_J['vitesse'], 'km/s, Bz', VENT_J['bz'])

# ====================================================================== 3. échelles NOAA, alertes, éruptions
def charge_echelles():
    E = source('echelles', f'{SWPC}/products/noaa-scales.json')
    out = {}
    for k in sorted(E, key=lambda s: int(s)):
        e = E[k]
        if not isinstance(e, dict): continue
        sc = lambda x: int(num((e.get(x) or {}).get('Scale')) or 0)
        out[k] = {'jour': e.get('DateStamp'), 'G': sc('G'), 'S': sc('S'), 'R': sc('R'),
                  'R_mineure': num((e.get('R') or {}).get('MinorProb')), 'R_majeure': num((e.get('R') or {}).get('MajorProb')), 'S_prob': num((e.get('S') or {}).get('Prob'))}
    return out
ECH = essai('echelles', charge_echelles) or {}
S_TXT = {0: 'aucune', 1: 'faible', 2: 'modérée', 3: 'forte', 4: 'sévère', 5: 'extrême'}

# messages de la NOAA (SWPC) en français simple : motifs connus d'abord, puis résumé générique par thème ; jamais d'anglais dans « titre »
KP_MOT = {4: 'agitation nette', 5: 'tempête faible (G1)', 6: 'tempête modérée (G2)', 7: 'forte tempête (G3)', 8: 'tempête sévère (G4)', 9: 'tempête extrême (G5)'}
def _kpm(k): k = int(k); return KP_MOT.get(k, 'agitation')
TRAD = [(r'Geomagnetic K-index of (\d)(?: or greater)? expected', lambda m: f'Champ magnétique : Kp {m.group(1)} attendu dans les heures qui viennent, {_kpm(m.group(1))}'),
        (r'Geomagnetic K-index of (\d)(?: or greater)?(?: \w+)?$', lambda m: f'Champ magnétique : Kp {m.group(1)} atteint, {_kpm(m.group(1))}'),
        (r'Geomagnetic Storm Category G(\d) Predicted', lambda m: f'Tempête magnétique G{m.group(1)} ({G_TXT[int(m.group(1))]}) annoncée pour les prochains jours'),
        (r'Geomagnetic Storm Category G(\d)', lambda m: f'Tempête magnétique G{m.group(1)} ({G_TXT[int(m.group(1))]})'),
        (r'Geomagnetic Sudden Impulse expected', lambda m: 'Choc attendu dans le vent solaire : une bouffée de particules du Soleil doit arriver'),
        (r'Geomagnetic Sudden Impulse', lambda m: 'Choc dans le vent solaire : une bouffée de particules du Soleil est arrivée'),
        (r'X-?Ray (?:Flux|Event) exceeded (M\d+|X\d*)', lambda m: f'Forte éruption sur le Soleil (rayons X au-delà de la classe {m.group(1)}) : coupures radio possibles côté jour'),
        (r'Radio Blackout|R\d - ', lambda m: 'Coupures radio (ondes courtes) côté jour, à cause d’une éruption du Soleil'),
        (r'Type II Radio Emission', lambda m: 'Émission radio de type II, souvent signe d’une éjection de matière du Soleil (CME)'),
        (r'Type IV Radio Emission', lambda m: 'Émission radio de type IV, signe d’une éruption importante'),
        (r'(?:245 ?MHz|10 ?cm) Radio Burst', lambda m: 'Sursaut radio du Soleil, lié à une éruption'),
        (r'Electron 2 ?MeV Integral Flux', lambda m: 'Beaucoup d’électrons très énergétiques autour de la Terre (gênant pour les satellites, sans effet au sol)'),
        (r'Proton (?:Event )?100 ?MeV', lambda m: 'Tempête de protons très énergétiques venus du Soleil (risque pour les satellites et les vols polaires)'),
        (r'Proton (?:Event )?10 ?MeV Integral Flux (?:above \S+ )?expected', lambda m: 'Tempête de protons attendue : particules rapides venues du Soleil'),
        (r'Proton (?:Event )?10 ?MeV', lambda m: 'Tempête de protons : particules rapides venues du Soleil'),
        (r'Coronal Mass Ejection|\bCME\b', lambda m: 'Éjection de matière du Soleil (CME)')]
GENERIQUE = [(r'Geomagnetic', 'Annonce sur le champ magnétique de la Terre'), (r'Proton|Radiation', 'Annonce sur les particules rapides venues du Soleil'),
             (r'Electron', 'Annonce sur les électrons autour de la Terre'), (r'X-?Ray|Flare|Radio', 'Annonce sur une éruption du Soleil'),
             (r'CME|Coronal|Solar Wind', 'Annonce sur le vent solaire')]
def traduit(titre):
    for motif, f in TRAD:
        m = re.search(motif, titre, re.I)
        if m: return f(m)
    for motif, t in GENERIQUE:
        if re.search(motif, titre, re.I): return t + ' (message de la NOAA)'
    return 'Message de la NOAA sur la météo de l’espace'
def charge_alertes():
    out = []
    for a in source('alertes', f'{SWPC}/products/alerts.json'):
        t = t_utc(a.get('issue_datetime'))
        if NOW - t > dt.timedelta(hours=48): continue
        msg = a.get('message', '')
        m = re.search(r'^(ALERT|WARNING|WATCH|SUMMARY|EXTENDED WARNING|CONTINUED ALERT|CANCEL[A-Z ]*):\s*(.+)$', msg, re.M)
        if not m: continue
        typ = {'ALERT': 'alerte', 'WARNING': 'avertissement', 'WATCH': 'veille', 'SUMMARY': 'bilan', 'EXTENDED WARNING': 'avertissement prolongé', 'CONTINUED ALERT': 'alerte prolongée'}.get(m.group(1), 'annulation')
        ech = re.search(r'NOAA Scale:\s*([GSR]\d)', msg)
        tr = traduit(m.group(2).strip())
        if typ == 'annulation': tr = 'Annulé : ' + tr[:1].lower() + tr[1:]
        out.append({'t': t.strftime('%Y-%m-%dT%H:%MZ'), 'type': typ, 'titre': tr, 'titre_en': m.group(2).strip()[:120], 'code': a.get('product_id'), 'echelle': ech.group(1) if ech else None})
    out.sort(key=lambda a: a['t'], reverse=True)
    vu, res = set(), []
    for a in out:   # une seule fois chaque message
        if (a['type'], a['titre']) in vu: continue
        vu.add((a['type'], a['titre'])); res.append(a)
    return res[:8]
ALERTES = essai('alertes', charge_alertes)

def classe_val(c):
    try: return {'A': 1e-8, 'B': 1e-7, 'C': 1e-6, 'M': 1e-5, 'X': 1e-4}[c[0].upper()] * float(c[1:] or 1)
    except Exception: return 0
def force_erup(c):
    return 'extrême' if classe_val(c) >= 1e-3 else 'très forte' if classe_val(c) >= 1e-4 else 'forte' if classe_val(c) >= 5e-5 else 'moyenne'
def charge_eruptions():
    L = source('eruptions', f'{SWPC}/json/goes/primary/xray-flares-7-day.json')
    out = []
    for f in L:
        c = f.get('max_class') or ''
        if not c or classe_val(c) < 1e-5: continue
        t = t_utc(f.get('max_time') or f.get('begin_time'))
        out.append({'t': t.strftime('%Y-%m-%dT%H:%MZ'), 'classe': c, 'force': force_erup(c), 'jour': jour_txt(t), 'heure': heure_txt(t)})
    out.sort(key=lambda e: e['t'], reverse=True)
    return out
ERUP = essai('eruptions', charge_eruptions)
if ERUP is not None: log('éruptions M/X sur 7 jours :', len(ERUP))

# éjections de masse coronale (CME) des 7 derniers jours et arrivée prévue sur Terre : NASA CCMC, base DONKI (sans clé), modèle WSA-ENLIL
DONKI = 'https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get'
def charge_cme():
    if SYNTH:
        L = [{'activityID': 'x', 'startTime': (NOW - dt.timedelta(hours=30)).strftime('%Y-%m-%dT%H:%MZ'), 'sourceLocation': 'N10W05',
              'cmeAnalyses': [{'isMostAccurate': True, 'speed': 820, 'type': 'C', 'halfAngle': 40,
                               'enlilList': [{'estimatedShockArrivalTime': (NOW + dt.timedelta(hours=20)).strftime('%Y-%m-%dT%H:%MZ'), 'isEarthGB': False, 'kp_90': 5, 'kp_135': 6, 'kp_180': 7, 'kp_18': 4}]}]}]
    else:
        # au plus une demande toutes les 3 h (la clé de démonstration d'api.nasa.gov est limitée) ; sinon le dernier résultat gardé en cache
        ca = lit_json('cme.json', None)
        if ca and NOW - t_utc(ca['t']) < dt.timedelta(hours=3): L = ca['L']; log('CME : cache du', ca['t'])
        else:
            d0, d1 = (NOW - dt.timedelta(days=7)).date(), NOW.date(); L, err = None, None
            for u in (f'{DONKI}/CME?startDate={d0}&endDate={d1}', f'https://api.nasa.gov/DONKI/CME?startDate={d0}&endDate={d1}&api_key=DEMO_KEY'):
                try: L = source('cme', u, timeout=15, essais=1) or []; break
                except Exception as e: err = e; log('CME :', str(e)[:160])
            if L is None:
                if ca and NOW - t_utc(ca['t']) < dt.timedelta(hours=12): L = ca['L']; log('CME : sources injoignables, cache du', ca['t'])
                else: raise RuntimeError(f'DONKI injoignable : {err}')
            else: ecrit_json('cme.json', {'t': NOW.strftime('%Y-%m-%dT%H:%MZ'), 'L': L})
    out = []
    for c in L:
        if not isinstance(c, dict) or not c.get('startTime'): continue
        an = [a for a in (c.get('cmeAnalyses') or []) if isinstance(a, dict)]
        a = next((x for x in an if x.get('isMostAccurate')), an[-1] if an else {})
        # arrivée sur Terre : la dernière simulation ENLIL qui donne une heure d'arrivée (choc) ; frôlement = isEarthGB
        arr, gb, kps = None, None, []
        for e in (a.get('enlilList') or []):
            if not isinstance(e, dict) or not e.get('estimatedShockArrivalTime'): continue
            arr, gb = t_utc(e['estimatedShockArrivalTime']), bool(e.get('isEarthGB'))
            kps = [num(e.get(k)) for k in ('kp_18', 'kp_90', 'kp_135', 'kp_180')]; kps = [k for k in kps if k is not None]
        t = t_utc(c['startTime']); v = num(a.get('speed'))
        out.append({'t': t.strftime('%Y-%m-%dT%H:%MZ'), 'jour': jour_txt(t), 'heure': heure_txt(t), 'vitesse': r2(v, 0), 'type': a.get('type'),
                    'vers_terre': arr is not None, 'frolement': gb, 'arrivee': arr.strftime('%Y-%m-%dT%H:%MZ') if arr else None,
                    'arrivee_txt': f'{jour_txt(arr)} vers {heure_txt(arr)}' if arr else None, 'kp_prevu': [r2(min(kps), 1), r2(max(kps), 1)] if kps else None})
    out.sort(key=lambda x: x['t'], reverse=True)
    return out
CME = essai('cme', charge_cme)
if CME is not None: log('CME sur 7 jours :', len(CME), '| vers la Terre :', sum(c['vers_terre'] for c in CME))

# ====================================================================== 4. OVATION : probabilité d'aurore et cartes polaires
def charge_ovation():
    O = source('ovation', f'{SWPC}/json/ovation_aurora_latest.json', timeout=90)
    A = np.zeros((181, 360))
    for lo, la, v in O['coordinates']:
        A[int(round(la)) + 90, int(round(lo)) % 360] = v
    return A, t_utc(O.get('Observation Time')), t_utc(O.get('Forecast Time'))
OVA = essai('ovation', charge_ovation)

def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
MER_N, MER_J, TER_N, TER_J, COTE, GRAT = hexrgb('#091530'), hexrgb('#1B3260'), hexrgb('#26355A'), hexrgb('#3E5280'), hexrgb('#6A7DA3'), hexrgb('#1F3157')
AUR = [(2, '#0E5A45', 0.0), (6, '#139E6E', .55), (15, '#2FE08E', .8), (35, '#B8F25A', .92), (60, '#FFD23F', .96), (90, '#FF6B3D', 1.0)]
LAT_MIN = 40
def soleil(t):
    """latitude et longitude du point subsolaire"""
    j = (t - dt.datetime(t.year, 1, 1, tzinfo=UTC)).total_seconds() / 86400
    g = 2 * math.pi / 365 * (j - 1 + (t.hour - 12) / 24)
    decl = 0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g) + 0.000907 * math.sin(2 * g) - 0.002697 * math.cos(3 * g) + 0.00148 * math.sin(3 * g)
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    mn = t.hour * 60 + t.minute + t.second / 60
    return math.degrees(decl), -(mn + eqt - 720) / 4
def proj(sud, la, lo):
    """projection azimutale équidistante centrée sur le pôle ; l'Europe (0°) en bas au nord, en haut au sud. Renvoie x, y dans [-1, 1]"""
    r = (90 - abs(la)) / (90 - LAT_MIN); a = np.radians(lo)
    return r * np.sin(a), (r * np.cos(a) if not sud else -r * np.cos(a))
def xy_frac(sud, la, lo):
    x, y = proj(sud, la, lo); return r2((x + 1) / 2, 4), r2((y + 1) / 2, 4)
def peint_pole(A, t, sud, W):
    yy, xx = np.mgrid[0:W, 0:W]; u = (xx + .5) / W * 2 - 1; v = (yy + .5) / W * 2 - 1; rr = np.hypot(u, v)
    LA = (90 - rr * (90 - LAT_MIN)) * (-1 if sud else 1); LO = np.degrees(np.arctan2(u, v if not sud else -v))
    try:
        from global_land_mask import globe
        terre = globe.is_land(np.clip(LA, -89.99, 89.99), (LO + 180) % 360 - 180)
    except Exception: terre = np.zeros_like(LA, bool)
    if sud: terre |= LA < -78   # plateformes de glace de l'Antarctique
    dla, dlo = soleil(t)
    cz = np.sin(np.radians(LA)) * math.sin(math.radians(dla)) + np.cos(np.radians(LA)) * math.cos(math.radians(dla)) * np.cos(np.radians(LO - dlo))
    jour = np.clip((cz + 0.10) / 0.12, 0, 1)[..., None]   # 0 = nuit noire (soleil à plus de 6° sous l'horizon), 1 = plein jour
    mer = MER_N * (1 - jour) + MER_J * jour; ter = TER_N * (1 - jour) + TER_J * jour
    rgb = np.where(terre[..., None], ter, mer)
    cote = terre & ndimage.binary_dilation(~terre); rgb[cote] = COTE
    for lc in range(50, 90, 10):   # parallèles
        g_ = np.abs(abs(LA) - lc) < (90 - LAT_MIN) / W * 1.1; rgb[g_ & ~terre] = GRAT
    for lm in range(0, 360, 30):   # méridiens
        d_ = rr * np.radians(np.abs(((LO - lm + 180) % 360) - 180)) * W / 2; rgb[(d_ < .55 * W / 760) & ~terre & (rr > .06)] = GRAT
    if A is not None:
        p = ndimage.map_coordinates(A, [LA + 90, LO % 360], order=1, mode='wrap')
        p = ndimage.gaussian_filter(p, W / 760 * 1.2)
        xs = [a[0] for a in AUR]; cs = np.array([hexrgb(a[1]) for a in AUR]); al = np.interp(p, xs, [a[2] for a in AUR])[..., None]
        col = np.stack([np.interp(p, xs, cs[:, i]) for i in range(3)], -1)
        rgb = rgb * (1 - al * (1 - .55 * jour)) + col * al * (1 - .55 * jour)
    rgb = np.where((rr <= 1)[..., None], rgb, hexrgb('#0A1428'))
    alpha = np.clip((1 - rr) * W / 2, 0, 1) * 255   # bord du disque adouci
    img = np.dstack([(np.clip(rgb, 0, 1) * 255).astype(np.uint8), alpha.astype(np.uint8)])
    return img
def ecrit_webp(img, nom, q=82):
    Image.fromarray(img, 'RGBA').save(os.path.join(SORTIE, nom), 'WEBP', quality=q, method=5)
    log(f'  carte {nom} {img.shape[1]}×{img.shape[0]} {os.path.getsize(os.path.join(SORTIE, nom)) // 1024} Ko')

LIEUX = {'nord': [('Paris', 48.86, 2.35, 'ville'), ('Islande', 64.9, -18.5, 'terre'), ('Tromsø', 69.65, 18.96, 'ville'), ('Laponie', 67.5, 26, 'terre'), ('Écosse', 57.2, -4.4, 'terre'),
                  ('Groenland', 72, -40, 'terre'), ('Canada', 58, -100, 'terre'), ('Alaska', 64.5, -152, 'terre'), ('Sibérie', 66, 100, 'terre'), ('Pôle Nord', 90, 0, 'pole')],
         'sud': [('Tasmanie', -42, 146.6, 'terre'), ('Nouvelle-Zélande', -44.5, 170, 'terre'), ('Patagonie', -48, -70, 'terre'), ('Antarctique', -80, 60, 'terre'), ('Pôle Sud', -90, 0, 'pole')]}
CARTES = {}
if OVA:
    A, t_obs, t_prev = OVA
    for nom, sud in (('nord', False), ('sud', True)):
        try:
            ecrit_webp(peint_pole(A, t_prev, sud, 760), f'{nom}.webp')
            ecrit_webp(peint_pole(A, t_prev, sud, 2800), f'{nom}_hd.webp', 78)   # 2800 px : côtes nettes au zoom (la page limite le zoom à 1,25 px d'écran par px de l'image)
            # animation : une petite carte par heure, gardées 12 h sur la branche
            hh = t_prev.strftime('%Y%m%d%H')
            if not os.path.exists(os.path.join(SORTIE, f'{nom}_{hh}.webp')): ecrit_webp(peint_pole(A, t_prev, sud, 760), f'{nom}_{hh}.webp', 74)   # 760 px : nette à la taille de la carte de l'animation (520 px, plein écran)
            for f in glob.glob(os.path.join(SORTIE, f'{nom}_20*.webp')):
                m = re.search(r'_(\d{10})\.webp$', f)
                if m and NOW - dt.datetime.strptime(m.group(1), '%Y%m%d%H').replace(tzinfo=UTC) > dt.timedelta(hours=12, minutes=30): os.remove(f)
            anim = sorted(os.path.basename(f) for f in glob.glob(os.path.join(SORTIE, f'{nom}_20*.webp')))
            # intensité de l'ovale : puissance (en GW) n'est pas dans ce fichier ; on donne le maximum de probabilité et la latitude la plus basse de l'ovale côté nuit
            hemi = A[91:] if not sud else A[:90]
            CARTES[nom] = {'carte': f'{nom}.webp', 'carte_hd': f'{nom}_hd.webp', 'anim': anim, 'taille': [760, 760], 'taille_hd': [2800, 2800], 'proj': 'polaire', 'lat_min': LAT_MIN,
                           'obs': t_obs.strftime('%Y-%m-%dT%H:%MZ'), 'prevu': t_prev.strftime('%Y-%m-%dT%H:%MZ'), 'p_max': int(hemi.max()),
                           'etiq': [dict(zip(('x', 'y'), xy_frac(sud, la, lo)), nom=n, type=ty) for n, la, lo, ty in LIEUX[nom]]}
        except Exception as e: log(f'carte {nom} :', e); traceback.print_exc()

def bord_ovale(A, lons, seuil=10):
    """latitude la plus basse (hémisphère nord) où la probabilité d'aurore atteint le seuil, pour chaque longitude"""
    out = []
    for lo in lons:
        col = A[90:, int(lo) % 360]; i = np.nonzero(col >= seuil)[0]
        out.append(float(i.min()) if len(i) else None)
    return out
BORD_EUROPE = None
if OVA:
    b = [x for x in bord_ovale(OVA[0], range(-10, 31)) if x is not None]
    BORD_EUROPE = r2(min(b), 1) if b else None
    log('bord de l’ovale au-dessus de l’Europe :', BORD_EUROPE)

# ====================================================================== 5. ce soir en France : chance d'aurore et nébulosité
OU = {'nord': 'dans le nord de la France', 'bretagne': 'en Bretagne', 'centre': 'dans le centre et l’est', 'sud': 'dans le sud'}
REGIONS = [('nord', 'Nord, Normandie et Île-de-France', 6.33), ('bretagne', 'Bretagne et Pays de la Loire', 6.67), ('centre', 'Centre et Est', 7.33), ('sud', 'Sud', 8.33)]
def region_de(v):
    la, lo = v['la'], v['lo']
    if la >= 49.2 or (la >= 48.3 and lo >= -0.5): return 'nord'
    if lo < -1.0 and la > 46.8: return 'bretagne'
    if la >= 45.3: return 'centre'
    return 'sud'
VILLES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'villes.json'), encoding='utf-8'))
VILLES = [v for v in VILLES if 41 < v['la'] < 51.5 and -5.5 < v['lo'] < 10]
# la nuit qui vient : de 18 h à 7 h (heure de Paris) ; avant 7 h du matin, c'est la nuit en cours
p_now = paris(NOW)
deb_nuit = (p_now - dt.timedelta(days=1 if p_now.hour < 7 else 0)).replace(hour=18, minute=0, second=0, microsecond=0)
off_p = paris(NOW) - NOW.replace(tzinfo=None)
NUIT = (deb_nuit - off_p, deb_nuit - off_p + dt.timedelta(hours=13))   # en UTC (naïf)
NUIT = (NUIT[0].replace(tzinfo=UTC), NUIT[1].replace(tzinfo=UTC))
nuit_txt = (f'cette nuit' if p_now.hour >= 18 or p_now.hour < 7 else 'ce soir')
NUIT_NOM = f'nuit du {JOURS[deb_nuit.weekday()]} {jm(deb_nuit)} au {JOURS[(deb_nuit + dt.timedelta(days=1)).weekday()]} {jm(deb_nuit + dt.timedelta(days=1))}'

def charge_nuages():
    if SYNTH:
        H = [NUIT[0] + dt.timedelta(hours=h) for h in range(-12, 40)]
        return {v['id']: [(t, float(np.clip(60 + 40 * math.sin(v['la'] + k / 5) + RS.normal(0, 10), 0, 100))) for k, t in enumerate(H)] for v in VILLES}
    url = ('https://api.open-meteo.com/v1/forecast?latitude=' + ','.join(f"{v['la']:.3f}" for v in VILLES) + '&longitude=' + ','.join(f"{v['lo']:.3f}" for v in VILLES)
           + '&hourly=cloud_cover&forecast_days=3&past_days=1&timezone=UTC')
    R = get(url, timeout=60)
    if isinstance(R, dict): R = [R]
    out = {}
    for v, r in zip(VILLES, R):
        h = r.get('hourly', {}); out[v['id']] = [(t_utc(t), num(c)) for t, c in zip(h.get('time', []), h.get('cloud_cover', []))]
    return out
NUAGES = essai('nuages', charge_nuages)

def kp_nuit():
    """Kp prévu (ou observé) par tranche de 3 h pendant la nuit qui vient"""
    deb = max(NUIT[0] - dt.timedelta(hours=1), NOW - dt.timedelta(hours=3))   # tranches de 3 h : on garde celle en cours
    pts = [(t, kp) for t, kp, _ in KP_PREV if deb <= t < NUIT[1]]
    if not pts and KP_NOW is not None: pts = [(NOW, KP_NOW)]
    return pts
KPN = kp_nuit()
KPN_MAX = max((kp for _, kp in KPN), default=None)
CHANCE_TXT = ['nulle', 'très faible', 'faible', 'possible', 'bonne']
def ciel_txt(c):
    return None if c is None else 'dégagé' if c < 25 else 'quelques nuages' if c < 50 else 'nuageux' if c < 75 else 'très nuageux' if c < 90 else 'couvert'
CE_SOIR = None
try:
    regs = []
    for rid, rnom, kreq in REGIONS:
        ids = [v['id'] for v in VILLES if region_de(v) == rid]
        nu = None; best = None
        if NUAGES:
            # nébulosité moyenne de la région pour chaque heure de la nuit
            par_h = {}
            for i in ids:
                for t, c in NUAGES.get(i, []):
                    if max(NUIT[0], NOW - dt.timedelta(hours=1)) <= t < NUIT[1] and c is not None: par_h.setdefault(t, []).append(c)
            if par_h:
                hm = {t: float(np.mean(c)) for t, c in par_h.items()}
                coeur = [c for t, c in hm.items() if 20 <= paris(t).hour or paris(t).hour < 3]   # le cœur de la nuit compte le plus
                nu = float(np.mean(coeur or list(hm.values())))
                best = min(hm, key=lambda t: hm[t] + 8 * abs(((paris(t).hour + 1) % 24) - 0) / 12)   # le moins nuageux, vers minuit de préférence
        ch_aur = None
        if KPN_MAX is not None:
            d = KPN_MAX - kreq
            ch_aur = 4 if d >= 1 else 3 if d >= 0 else 2 if d >= -1 else 1 if d >= -2.3 else 0
        ch = ch_aur
        if ch is not None and nu is not None and ch > 0: ch = max(0 if ch_aur <= 1 else 1, ch - (2 if nu >= 85 else 1 if nu >= 65 else 0))
        regs.append({'id': rid, 'nom': rnom, 'kp_requis': kreq, 'kp_requis_txt': kp_affiche(kreq), 'chance_aurore': ch_aur, 'chance': ch, 'chance_txt': CHANCE_TXT[ch] if ch is not None else None,
                     'nuages': r2(nu, 0), 'ciel_txt': ciel_txt(nu), 'heure_claire': heure_txt(best) if best else None, 'villes': len(ids)})
    # meilleure heure côté aurore : tranche de 3 h au Kp le plus fort pendant la nuit (à égalité, la plus proche de minuit)
    mh = None
    if KPN:
        t_b = max(KPN, key=lambda x: (round(x[1] * 3), -abs(((paris(x[0] + dt.timedelta(hours=1.5)).hour + 12) % 24) - 12)))[0]
        mh = f'entre {heure_txt(t_b)} et {heure_txt(t_b + dt.timedelta(hours=3))}'
    best_r = max(regs, key=lambda r: (r['chance'] or 0))
    if KPN_MAX is None: ph = None
    elif (best_r['chance'] or 0) >= 3:
        ph = f'Des aurores sont {"probables" if best_r["chance"] == 4 else "possibles"} {nuit_txt} {OU[best_r["id"]]}, surtout {mh}, si le ciel le permet ({best_r["ciel_txt"]}).'
    elif (best_r['chance_aurore'] or 0) >= 3:
        ph = f'L’activité permettrait de voir des aurores {OU[best_r["id"]]}, mais les nuages risquent de les cacher ({best_r["ciel_txt"]}).'
    elif KPN_MAX >= 4.67:
        ph = f'Une tempête magnétique est en cours ou attendue (Kp {kp_affiche(KPN_MAX)}), mais elle ne suffira pas pour voir des aurores en France : il faudrait un Kp de {kp_affiche(6.33)} au moins. Elles seront belles en Scandinavie et en Écosse.'
    else:
        ph = f'Pas d’aurore en vue en France {nuit_txt} : le champ magnétique de la Terre reste {kp_txt(KPN_MAX)} (Kp {kp_affiche(KPN_MAX)} au plus). Il faut en général un Kp de 7 pour en voir depuis le nord de la France.'
    # cohérence : si le Kp estimé en ce moment dépasse déjà le maximum prévu pour la nuit, on le dit au lieu d'afficher deux chiffres contradictoires
    depasse = KP_NOW is not None and KPN_MAX is not None and KP_NOW > KPN_MAX + .1
    note_kp = (f'Le Kp mesuré en ce moment ({kp_affiche(KP_NOW)}) dépasse la prévision pour {nuit_txt} ({kp_affiche(KPN_MAX)} au plus) : '
               f'le champ magnétique est plus agité que prévu, la nuit pourrait l’être aussi.') if depasse else None
    if depasse and KP_NOW < 6.33: ph = note_kp + f' Pas assez, toutefois, pour des aurores en France : il faut un Kp de {kp_affiche(6.33)} au moins.'
    elif depasse and KPN_MAX < 6.33: ph = note_kp + ' À ce niveau, des aurores sont possibles dans le nord de la France si le ciel est dégagé : regardez vers l’horizon nord.'
    elif depasse: ph = note_kp + ' ' + ph
    CE_SOIR = {'nuit': NUIT_NOM, 'quand': nuit_txt, 'kp_max': r2(KPN_MAX, 2), 'kp_max_txt': kp_affiche(KPN_MAX), 'g': g_de_kp(KPN_MAX) if KPN_MAX is not None else None,
               'kp_mesure': r2(KP_NOW, 2), 'kp_mesure_txt': kp_affiche(KP_NOW), 'mesure_depasse_prevision': bool(depasse), 'note_kp': note_kp,
               'meilleure_heure': mh, 'regions': regs, 'phrase': ph, 'bord_ovale_europe': BORD_EUROPE}
    log('ce soir :', [(r['id'], r['chance_txt'], r['nuages']) for r in regs])
except Exception as e: log('ce soir :', e); traceback.print_exc()

# ====================================================================== 6. historique (GFZ depuis 1932) et cycle solaire
def charge_gfz():
    c = lit_json('gfz.json', None)
    if c and NOW - t_utc(c['t']) < dt.timedelta(hours=20) and not SYNTH: log('historique Kp : cache du', c['t']); return c
    txt = None
    for u in ('https://kp.gfz-potsdam.de/app/files/Kp_ap_Ap_SN_F107_since_1932.txt', 'https://kp.gfz.de/app/files/Kp_ap_Ap_SN_F107_since_1932.txt',
              'https://www-app3.gfz-potsdam.de/kp_index/Kp_ap_Ap_SN_F107_since_1932.txt'):
        try: txt = source('gfz', u, texte=True, timeout=120); break
        except Exception as e: log('GFZ :', e)
    if txt is None:
        if c: log('historique Kp : on garde le cache du', c['t']); return c
        raise RuntimeError('GFZ injoignable')
    jours = {}
    for l in txt.splitlines():
        if not l.strip() or l.startswith('#'): continue
        p = l.split()
        if len(p) < 25: continue
        kps = [float(x) for x in p[7:15]]; kps = [k for k in kps if k >= 0]
        if not kps: continue
        jours[f'{p[0]}-{int(p[1]):02d}-{int(p[2]):02d}'] = [round(max(kps), 3), float(p[24]) if float(p[24]) >= 0 else None]
    c = {'t': NOW.strftime('%Y-%m-%dT%H:%MZ'), 'jours': jours}
    ecrit_json('gfz.json', c); log('historique Kp :', len(jours), 'jours depuis', min(jours))
    return c
GFZ = essai('historique_kp', charge_gfz)
HIST = None
try:
    if GFZ:
        J = GFZ['jours']
        # on complète les derniers jours (le fichier GFZ a 1 ou 2 jours de retard) avec les Kp observés de la NOAA
        for t, kp in KP_OBS:
            k = t.strftime('%Y-%m-%d')
            if k not in J: J[k] = [kp, None]
            elif t.date() > (NOW.date() - dt.timedelta(days=3)): J[k][0] = max(J[k][0], kp)
        an = NOW.year; doy = NOW.timetuple().tm_yday
        par_an = {}
        for k, (kmax, _) in J.items():
            y = int(k[:4]); d = dt.date.fromisoformat(k); jj = d.timetuple().tm_yday
            o = par_an.setdefault(y, [0, 0, 0, 0, 0])
            o[0] += kmax >= 4.67; o[1] += kmax >= 6.67; o[2] += 1
            if jj <= doy: o[3] += kmax >= 4.67; o[4] += kmax >= 6.67
        annees = [{'an': y, 'tempete': o[0], 'forte': o[1], 'tempete_a_date': o[3], 'forte_a_date': o[4], 'complet': o[2] >= 360} for y, o in sorted(par_an.items())]
        cur = par_an.get(an, [0] * 5)
        prec = [a for a in annees if a['an'] < an and a['complet']]
        rang = 1 + sum(a['tempete_a_date'] > cur[3] for a in prec)
        moy = float(np.mean([a['tempete_a_date'] for a in prec if 1991 <= a['an'] <= 2020])) if prec else None
        grandes = sorted([(k, v[0]) for k, v in J.items() if v[0] >= 7.67], reverse=True)
        der_g = grandes[0] if grandes else None
        g_an = [(k, v[0]) for k, v in J.items() if k.startswith(str(an)) and v[0] >= 6.67]
        kp30 = [{'j': (NOW.date() - dt.timedelta(days=29 - i)).isoformat(), 'kp': r2(J.get((NOW.date() - dt.timedelta(days=29 - i)).isoformat(), [None])[0], 2)} for i in range(30)]
        for o in kp30: o['g'] = g_de_kp(o['kp']) if o['kp'] is not None else None
        ph = (f'Depuis le 1er janvier, la Terre a connu {cur[3]} jour{"s" if cur[3] > 1 else ""} de tempête magnétique, dont {cur[4]} de forte{"s" if cur[4] > 1 else ""} (G3 ou plus). '
              + (f'C’est {"plus" if cur[3] > moy else "moins"} que d’habitude à cette date ({fr(moy, 0)} en moyenne de 1991 à 2020).' if moy else ''))
        HIST = {'annee': an, 'jours_tempete': cur[3], 'jours_forte': cur[4], 'rang_a_date': [rang, len(prec) + 1], 'moyenne_a_date': r2(moy, 1),
                'annees': [a for a in annees if a['an'] >= 1932], 'derniere_grande': {'date': der_g[0], 'kp': der_g[1], 'kp_txt': kp_affiche(der_g[1]), 'g': g_de_kp(der_g[1])} if der_g else None,
                'fortes_annee': [{'date': k, 'kp': v, 'kp_txt': kp_affiche(v), 'g': g_de_kp(v)} for k, v in sorted(g_an)], 'kp30': kp30, 'phrase': ph}
        log('historique :', cur[3], 'jours de tempête en', an, '| rang', rang)
except Exception as e: log('historique :', e); traceback.print_exc()

def charge_cycle():
    obs = source('cycle', f'{SWPC}/json/solar-cycle/observed-solar-cycle-indices.json')
    prv = source('cycle_prev', f'{SWPC}/json/solar-cycle/predicted-solar-cycle.json')
    mois, ssn, lis = [], [], []
    for o in obs:
        tt = o.get('time-tag', '')
        if tt < '1996-01': continue
        mois.append(tt[:7]); ssn.append(r2(num(o.get('ssn')), 1)); s = num(o.get('smoothed_ssn')); lis.append(r2(s, 1) if s is not None and s >= 0 else None)
    pm = [{'mois': p.get('time-tag', '')[:7], 'ssn': r2(num(p.get('predicted_ssn')), 1), 'haut': r2(num(p.get('high_ssn')), 1), 'bas': r2(num(p.get('low_ssn')), 1)} for p in prv if p.get('time-tag', '') > (mois[-1] if mois else '')][:36]
    i_max = int(np.nanargmax([x if x is not None else np.nan for x in lis])) if any(x is not None for x in lis[-200:]) else None
    # dernier maximum lissé du cycle en cours (après 2019-12, minimum du cycle 25)
    c25 = [(m, x) for m, x in zip(mois, lis) if m >= '2019-12' and x is not None]
    pic = max(c25, key=lambda z: z[1]) if c25 else None
    return {'mois': mois, 'taches': ssn, 'lisse': lis, 'prevu': pm, 'cycle': 25, 'pic_cycle': {'mois': pic[0], 'taches': pic[1]} if pic else None,
            'phrase': 'Le Soleil suit un cycle d’environ 11 ans. Le cycle 25 a culminé fin 2024 : les taches et les éruptions diminuent peu à peu, mais les grosses tempêtes restent fréquentes pendant la descente.'}
CYCLE = essai('cycle_solaire', charge_cycle)

# ====================================================================== 7. Kp : séries pour les barres
def barre(t, kp, typ):
    return {'t': t.strftime('%Y-%m-%dT%H:%MZ'), 'jour': jour_txt(t), 'heure': heure_txt(t), 'kp': r2(kp, 2), 'kp_txt': kp_affiche(kp), 'g': g_de_kp(kp), 'type': typ}
KP_J = None
try:
    obs3 = [barre(t, kp, 'observé') for t, kp in KP_OBS if NOW - t <= dt.timedelta(hours=72)]
    prev3 = [barre(t, kp, 'prévu' if 'pred' in o else 'estimé') for t, kp, o in KP_PREV if t > (KP_OBS[-1][0] if KP_OBS else NOW - dt.timedelta(hours=3)) and t - NOW <= dt.timedelta(days=3)]
    max24 = max((kp for t, kp in KP_OBS if NOW - t <= dt.timedelta(hours=24)), default=None)
    max_prev = max((p['kp'] for p in prev3 if p['type'] == 'prévu'), default=None)
    pmax = max((p for p in prev3 if p['type'] == 'prévu'), key=lambda p: p['kp'], default=None)
    KP_J = {'actuel': r2(KP_NOW, 2), 'actuel_txt': kp_affiche(KP_NOW), 'etat': kp_txt(KP_NOW), 'g': g_de_kp(KP_NOW), 'max24': r2(max24, 2), 'max24_txt': kp_affiche(max24),
            'prevu_max': r2(max_prev, 2), 'prevu_max_txt': kp_affiche(max_prev), 'prevu_max_quand': f'{pmax["jour"]} vers {pmax["heure"]}' if pmax else None,
            'obs': obs3, 'prev': prev3,
            'note': (CE_SOIR or {}).get('note_kp') or (f'Le Kp mesuré en ce moment ({kp_affiche(KP_NOW)}) dépasse le maximum prévu pour les 3 prochains jours ({kp_affiche(max_prev)}).'
                     if KP_NOW is not None and max_prev is not None and KP_NOW > max_prev + .1 else None),
            'explication': 'L’indice Kp mesure l’agitation du champ magnétique de la Terre toutes les 3 heures, de 0 (calme plat) à 9 (tempête extrême). À partir de 5, on parle de tempête magnétique. Il suffit d’un Kp de 4 environ pour voir des aurores à Québec, de 6 ou 7 en Belgique et dans le nord de la France.'}
except Exception as e: log('Kp :', e); traceback.print_exc()

ECH_J = None
try:
    if ECH:
        cur = ECH.get('0', {}); jours = [ECH[k] for k in ('1', '2', '3') if k in ECH]
        gmax = max([KP_J['g'] if KP_J else 0] + [j['G'] for j in jours])
        ECH_J = {'G': {'niveau': cur.get('G', 0), 'txt': G_TXT[cur.get('G', 0)], 'nom': 'Tempête magnétique', 'explication': 'perturbe le champ magnétique de la Terre ; c’est elle qui fait les aurores'},
                 'S': {'niveau': cur.get('S', 0), 'txt': S_TXT[cur.get('S', 0)], 'nom': 'Tempête de particules', 'explication': 'des protons rapides venus du Soleil ; gênants pour les satellites et les vols polaires'},
                 'R': {'niveau': cur.get('R', 0), 'txt': S_TXT[cur.get('R', 0)], 'nom': 'Coupure radio', 'explication': 'les éruptions brouillent les ondes radio côté jour'},
                 'jours': [{'jour': j['jour'], 'jour_txt': jour_txt(dt.datetime.fromisoformat(j['jour']).replace(tzinfo=UTC, hour=12)) if j.get('jour') else None, 'G': j['G'], 'G_txt': G_TXT[j['G']],
                            'eruption_moyenne': j.get('R_mineure'), 'eruption_forte': j.get('R_majeure'), 'particules': j.get('S_prob')} for j in jours]}
except Exception as e: log('échelles :', e); traceback.print_exc()

# ====================================================================== 8. textes du jour : titre, note sur la carte, quoi de neuf
HISTO = lit_json('etat.json', {})   # résumé de chaque journée, pour comparer à hier
auj = paris(NOW).date().isoformat(); hier = (paris(NOW).date() - dt.timedelta(days=1)).isoformat()
max24 = KP_J['max24'] if KP_J else None
erup24 = [e for e in (ERUP or []) if NOW - t_utc(e['t']) <= dt.timedelta(hours=24)]
erupX24 = [e for e in erup24 if e['classe'][0] == 'X']
gprev = max([j['G'] for j in (ECH_J or {}).get('jours', [])] + [0])
alerte_g = next((a for a in (ALERTES or []) if 'Tempête magnétique G' in a['titre'] and a['type'] in ('veille', 'avertissement')), None)
choc = next((a for a in (ALERTES or []) if a['titre'].startswith('Choc dans') and NOW - t_utc(a['t']) < dt.timedelta(hours=12)), None)
# où une aurore peut se voir dans les 24 h : même méthode que la page (site/pages/aurores.js) — latitude magnétique du dipôle (pôle 80,9° N 72,8° O, WDC Kyoto),
# bord de l'ovale selon le Kp (table NOAA), visible bas sur l'horizon quand l'ovale passe à 3° au nord ; lieux de la francophonie
POLE_G = (80.9, -72.8); BORD_KP = [66.5, 64.5, 62.4, 60.4, 58.3, 56.3, 54.2, 52.2, 50.1, 48.1]
def kp_requis(la, lo):
    s_ = math.sin(math.radians(la)) * math.sin(math.radians(POLE_G[0])) + math.cos(math.radians(la)) * math.cos(math.radians(POLE_G[0])) * math.cos(math.radians(lo - POLE_G[1]))
    c = abs(math.degrees(math.asin(max(-1, min(1, s_))))) + 3
    if c >= BORD_KP[0]: return 0.0
    if c < BORD_KP[9]: return 9.5
    for i in range(9):
        if c >= BORD_KP[i + 1]: return round((i + (BORD_KP[i] - c) / (BORD_KP[i] - BORD_KP[i + 1])) * 3) / 3
LIEUX_F = [('Sept-Îles', 50.21, -66.38, 'jusqu’à la Côte-Nord', 'am'), ('Saguenay', 48.43, -71.07, 'jusqu’au Saguenay', 'am'), ('Québec', 46.81, -71.21, 'jusqu’à Québec', 'am'),
           ('Montréal', 45.50, -73.57, 'jusqu’à Montréal', 'am'), ('Bruxelles', 50.85, 4.35, 'jusqu’en Belgique', 'eu'), ('Paris', 48.86, 2.35, 'jusqu’à Paris', 'eu'),
           ('Strasbourg', 48.57, 7.75, 'jusqu’en Alsace', 'eu'), ('Genève', 46.20, 6.15, 'jusqu’en Suisse', 'eu'), ('Lyon', 45.76, 4.84, 'jusqu’à Lyon', 'eu'), ('Marseille', 43.30, 5.37, 'jusqu’au sud de la France', 'eu')]
K24 = max([kp for t, kp, _ in KP_PREV if NOW - dt.timedelta(hours=3) <= t < NOW + dt.timedelta(hours=24)] + ([KP_NOW] if KP_NOW is not None else []), default=None)
def jusqua(g):
    """le lieu le plus au sud (le plus exigeant) atteint dans les 24 h, pour un groupe (am : Amérique, eu : Europe)"""
    if K24 is None: return None
    L = [l for l in LIEUX_F if l[4] == g and kp_requis(l[1], l[2]) <= K24 + 1e-6]
    return max(L, key=lambda l: kp_requis(l[1], l[2])) if L else None
AM, EU = jusqua('am'), jusqua('eu')
def ou_phrase():
    if K24 is None: return ''
    if EU: return f'Avec un Kp prévu jusqu’à {kp_affiche(K24)} dans les 24 heures, une aurore peut se voir bas sur l’horizon nord {EU[3]}, et dans tout le Québec, si le ciel est dégagé.'
    if AM: return f'Avec un Kp prévu jusqu’à {kp_affiche(K24)} dans les 24 heures, une aurore peut se voir bas sur l’horizon nord {AM[3]}, loin des lumières ; pas en Europe, où il faudrait un Kp de {kp_affiche(kp_requis(50.85, 4.35))} au moins (Belgique, nord de la France).'
    return f'Le champ magnétique de la Terre reste {kp_txt(K24)} (Kp {kp_affiche(K24)} au plus dans les 24 heures) : les aurores restent près des pôles, en Laponie, en Islande ou au Nunavik.'
OU_TXT = ou_phrase()

titre = texte = None; note = None
g_now = KP_J['g'] if KP_J else 0
try:
    if EU:
        titre = f'Aurores possibles {EU[3]} {nuit_txt}'
        texte = OU_TXT
    elif g_now >= 3 or (max24 or 0) >= 6.67:
        titre = f'Tempête magnétique {G_TXT[g_de_kp(max(max24 or 0, KP_NOW or 0))]} en cours'
        texte = f'L’indice Kp a atteint {kp_affiche(max24)} ces dernières 24 heures. ' + OU_TXT
    elif erupX24:
        e = erupX24[0]; titre = f'Puissante éruption sur le Soleil ({e["classe"]})'
        texte = f'Une éruption de classe {e["classe"]} a eu lieu {e["jour"]} vers {e["heure"]} (heure de Paris). Si elle a projeté de la matière vers la Terre, une tempête magnétique pourrait suivre dans 1 à 3 jours.'
    elif gprev >= 1 or alerte_g:
        jg = next((j for j in ECH_J['jours'] if j['G'] == gprev), None) if ECH_J else None
        titre = f'Tempête magnétique {G_TXT[max(gprev, 1)]} attendue' + (f' {jg["jour_txt"]}' if jg and jg.get('jour_txt') else '')
        texte = 'La NOAA annonce une agitation du champ magnétique. ' + OU_TXT
    elif AM and kp_requis(AM[1], AM[2]) >= 3:
        titre = f'Aurores possibles {AM[3]} {nuit_txt}'
        texte = OU_TXT
    elif (max24 or 0) >= 4.67:
        titre = 'Petite tempête magnétique ces dernières heures'
        texte = f'L’indice Kp est monté jusqu’à {kp_affiche(max24)}. Des aurores ont dansé au-dessus de la Scandinavie et du Canada. ' + OU_TXT
    elif erup24:
        e = erup24[0]; titre = f'Le Soleil s’agite : éruption {e["force"]} ({e["classe"]})'
        texte = f'Une éruption de classe {e["classe"]} a eu lieu {e["jour"]} vers {e["heure"]} (heure de Paris). Pas de tempête annoncée pour l’instant. ' + OU_TXT
    elif KP_NOW is not None:
        titre = 'Activité calme : aurores seulement près des pôles'
        texte = OU_TXT or f'Le champ magnétique de la Terre est {kp_txt(KP_NOW)} (Kp {kp_affiche(KP_NOW)}).'
    log('une :', titre, '| Kp 24 h', K24, '| Amérique', AM and AM[0], '| Europe', EU and EU[0])
    # la note jaune de la carte : là où l'ovale descend le plus bas côté Europe, ou sur la France
    if OVA and 'nord' in CARTES:
        if BORD_EUROPE is not None and BORD_EUROPE < 62:
            x, y = xy_frac(False, BORD_EUROPE, 10); note = {'carte': 'nord', 'txt': f'L’ovale descend jusqu’à {fr(BORD_EUROPE, 0)}° de latitude', 'x': x, 'y': y}
        else:
            hemi = OVA[0][90:]; i, j = np.unravel_index(np.argmax(hemi), hemi.shape); x, y = xy_frac(False, float(i), float(j))
            note = {'carte': 'nord', 'txt': 'Là où les aurores sont les plus fortes en ce moment', 'x': x, 'y': y}
except Exception as e: log('titre :', e); traceback.print_exc()

NEUF = []
try:
    H = HISTO.get(hier)
    if H and max24 is not None and H.get('max24') is not None:
        if g_de_kp(max24) > g_de_kp(H['max24']): NEUF.append({'t': f'Tempête magnétique {G_TXT[g_de_kp(max24)]}', 'x': f'Kp {kp_affiche(max24)} au plus fort, contre {kp_affiche(H["max24"])} la veille', 'c': '#2FE08E'})
        elif max24 < 4.67 <= H['max24']: NEUF.append({'t': 'La tempête magnétique est finie', 'x': f'Kp {kp_affiche(max24)} au plus fort sur 24 h', 'c': '#6EA6E8'})
    for e in erup24[:2]:
        NEUF.append({'t': f'Éruption {e["force"]} de classe {e["classe"]}', 'x': f'{e["jour"][0].upper() + e["jour"][1:]} vers {e["heure"]}', 'c': '#FFD23F' if e['classe'][0] == 'M' else '#FF6B3D'})
    if choc: NEUF.append({'t': 'Choc dans le vent solaire', 'x': 'Une bouffée de particules vient d’atteindre la Terre : l’agitation peut monter dans les heures qui suivent', 'c': '#FF6B3D'})
    if alerte_g and len(NEUF) < 3: NEUF.append({'t': alerte_g['titre'], 'x': f'Annonce de la NOAA, {jour_txt(t_utc(alerte_g["t"]))}', 'c': '#2FE08E'})
    if VENT_J and VENT_J['vitesse'] and H and H.get('vent') and abs(VENT_J['vitesse'] - H['vent']) >= 120 and len(NEUF) < 3:
        NEUF.append({'t': f'Le vent solaire {"accélère" if VENT_J["vitesse"] > H["vent"] else "ralentit"}', 'x': f'{fr(VENT_J["vitesse"], 0)} km/s, contre {fr(H["vent"], 0)} km/s hier', 'c': '#B8F25A'})
    if not NEUF and KP_J:
        NEUF.append({'t': 'Rien de neuf : le Soleil est calme', 'x': f'Kp {kp_affiche(max24)} au plus fort ces dernières 24 h' if max24 is not None else 'Pas de tempête ni d’éruption notable', 'c': '#9AA3B5'})
    NEUF = NEUF[:3]
    # on garde le résumé du jour (le dernier calcul de la journée l'emporte), 10 jours au plus
    HISTO[auj] = {'max24': max24, 'vent': VENT_J['vitesse'] if VENT_J else None, 'erup': len(erup24), 'g': g_now}
    ecrit_json('etat.json', {k: HISTO[k] for k in sorted(HISTO)[-10:]})
except Exception as e: log('quoi de neuf :', e); traceback.print_exc()

# ====================================================================== 9. jour.json
SOURCES = ('Indice Kp, modèle d’aurores OVATION, vent solaire, échelles, alertes, éruptions et cycle solaire : NOAA Space Weather Prediction Center (domaine public). '
           'Éjections de masse coronale et arrivée prévue (modèle WSA-ENLIL) : NASA CCMC, base DONKI. Historique de l’indice Kp depuis 1932 : GFZ Potsdam (Matzka et al., 2021, CC BY 4.0). Nébulosité : Open-Meteo.com (CC BY 4.0). '
           'Chance d’aurore en France : estimation d’Embellie à partir du Kp prévu et des nuages ; une aurore faible se voit souvent mieux en photo qu’à l’œil nu.')
J = {'date': auj, 'maj': NOW.strftime('%Y-%m-%dT%H:%MZ'), 'maj_txt': f'{jour_txt(NOW)} à {heure_txt(NOW)}',
     'une': {'titre': titre, 'texte': texte, 'note': note}, 'ce_soir': CE_SOIR, 'kp': KP_J, 'vent': VENT_J, 'echelles': ECH_J, 'alertes': ALERTES,
     'eruptions': {'liste': ERUP[:10], 'n24': len(erup24), 'n7': len(ERUP), 'explication': 'Les éruptions sont classées selon leur éclat en rayons X : C (petite), M (moyenne, 10 fois plus), X (forte, 100 fois plus).'} if ERUP is not None else None,
     'cme': {'liste': CME[:8], 'n7': len(CME), 'vers_terre': [c for c in CME if c['vers_terre'] and c['arrivee'] and t_utc(c['arrivee']) > NOW - dt.timedelta(hours=24)][:4],
             'explication': 'Une éjection de masse coronale (CME) est un nuage de matière lancé par le Soleil. Si elle vise la Terre, elle arrive en 1 à 4 jours et peut déclencher une tempête magnétique, donc des aurores.'} if CME is not None else None,
     'cartes': CARTES or None, 'historique': HIST, 'cycle': CYCLE, 'neuf': NEUF, 'etat_sources': ETAT, 'sources': SOURCES}
json.dump(J, open(os.path.join(SORTIE, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
taille = sum(os.path.getsize(f) for f in glob.glob(os.path.join(SORTIE, '*')) if os.path.isfile(f))
log(f'jour.json écrit : « {titre} » ; dossier {taille // 1024} Ko ; sources :', ETAT)
if not any(v == 'ok' for k, v in ETAT.items() if k in ('kp', 'ovation')): sys.exit(1)   # rien d'utile : on ne publie pas
