"""PE-AROME (prévision d'ensemble AROME de Météo-France) -> probabilité de pluie par heure, pour les villes et sur une grille grossière.
Usage : python outils/pearome.py <dossier>   (écrit <dossier>/pearome.json ; clé : METEOFRANCE_CLE, en-tête apikey)
  Ne refait rien si <dossier>/pearome.json porte déjà le dernier run (sauf PEAROME_FORCE=1) : ~1 à 4 requêtes par passage, ~53 quand un run sort.

Ce qu'offre l'API (contexte /public/pearome/1.0, service MF-NWP-HIGHRES-PEAROME-0025-FRANCE-WCS, constaté le 13/12/2026) :
  uniquement des PROBABILITÉS déjà calculées par Météo-France sur l'ensemble (pas de membres) : 77 couvertures « N_PROBA_... » par run,
  grille 0,025° (1121 x 717), runs à 03, 09, 15 et 21 UTC (17 runs gardés, ~4 jours), échéances horaires +1 à +51 h (cumuls 3 h : +3 à +51 h).
  Le run de 09 UTC n'était pas encore publié à 12 h 02 UTC : délai de mise à disposition supérieur à 3 h (à mesurer). Une seule échéance par requête
  (un intervalle de temps dans subset est refusé), ~0,7 Mo de GRIB par échéance sur la France.
  Pluie : N_PROBA_PRECI{01,03,06,12,24}_{seuil}  « N hours liquid precipitation more than X mm probability », plus bas seuil 1 mm ;
  neige : N_PROBA_SOLID{01,03,...}_{seuil} (seuil 05 = 0,5). Pas de seuil 0,1-0,2 mm/h : on prend le plus proche qui ait un sens heure par heure,
  « au moins 1 mm en 3 h » (~0,3 mm/h en moyenne), fenêtres glissantes de 3 h (une par heure).

On publie   P = P(précipitations >= 1 mm en 3 h)   en % (N_PROBA_PRECI03_1), lissé ~5 km (gaussien, la maille de 2,5 km est bruitée).
  Vérifié à l'essai du 13/12/2026 (run 03 UTC) : malgré son nom (« liquid »), ce champ compte aussi la neige (79-85 % à Val Thorens, 2 300 m,
  limite pluie-neige ~1 500 m ce jour-là). Le champ neige N_PROBA_SOLID03_05 n'est PAS utilisé : il monte puis reste figé (Chamonix 100 % de +6 h à +48 h,
  Lyon ~35 % pendant 45 h alors que la pluie y retombe à 0) ; il se comporte comme un cumul depuis le début du run, pas comme une fenêtre de 3 h.

FORMAT (pearome.json) :
  { "v": 1 (version), "run": "2026-12-13T03:00Z", "fait": ISO,
    "t0": "2026-12-13T06:00Z",     fin de la première fenêtre ; la valeur i porte sur la fenêtre de 3 h qui FINIT à t0 + i h
    "n": 49, "fen": 3, "seuil": "...",
    "villes": {"grenoble": [p0, p1, ...], ...}   (villes de villes.json, % entiers, null si absent)
    grille (toutes les communes) : "la0", "lo0", "pas" (0,1°), "nj", "ni", "gh" (heures de la grille, indices i, une sur 3),
      "m" : base64 de len(gh) x nj x ni octets (ligne j = la0 - j * pas, colonne i = lo0 + i * pas), % 0-100, 255 = hors domaine
  }
Côté site : pour la colonne horaire qui commence à T, on prend la fenêtre [T-1 h, T+2 h], donc la valeur qui finit à T + 2 h."""
import base64, datetime as dt, json, os, re, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests

K_ = os.environ.get('METEOFRANCE_CLE', ''); HD = {'apikey': K_}
API = 'https://public-api.meteofrance.fr/public/pearome/1.0/wcs/MF-NWP-HIGHRES-PEAROME-0025-FRANCE-WCS'
PLUIE = 'N_PROBA_PRECI03_1__GROUND_OR_WATER_SURFACE'
EMPRISE = ('lat(41.2,51.3)', 'long(-5.3,9.8)')
GLA0, GLO0, GPAS, GNJ, GNI = 51.1, -5.1, .1, 99, 148   # même grille que pi/lpn.json (aromepi.py)
iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ')
ICI = os.path.dirname(os.path.abspath(__file__))

_verrou, _dernier, NREQ, ERR = threading.Lock(), [0.], [0], {}
ECART = float(os.environ.get('PEAROME_ECART', '1.2'))   # s entre deux requêtes : ~50 / min, la clé (100 / min) sert aussi au radar et à AROME-PI
def get(chemin, params, n=6):
    """Une requête WCS ; réessaie sur 429 (trop de requêtes) et 5xx."""
    for e in range(n):
        with _verrou:
            d = _dernier[0] + ECART - time.time()
            if d > 0: time.sleep(d)
            _dernier[0] = time.time(); NREQ[0] += 1
        try:
            r = requests.get(API + chemin, params=params, headers=HD, timeout=90)
            if r.status_code == 429 or r.status_code >= 500:
                ERR[r.status_code] = ERR.get(r.status_code, 0) + 1; time.sleep((10 if r.status_code == 429 else 3) * (e + 1)); continue
            return r
        except requests.RequestException as x: ERR['réseau'] = ERR.get('réseau', 0) + 1; print('  PE-AROME réseau :', repr(x)[:120], flush=True); time.sleep(3 + 3 * e)
    return None

cid = lambda champ, run: f'{champ}___{run:%Y-%m-%dT%H.%M.%SZ}'

def echeances(c):
    r = get('/DescribeCoverage', {'service': 'WCS', 'version': '2.0.1', 'coverageID': c}, n=2)
    if r is None or r.status_code != 200: return [], ''
    co = re.findall(r'<[\w:]*coefficients>([^<]+)</', r.text)
    de = re.findall(r'<(?:\w+:)?(?:description|Description)[^>]*>([^<]{2,200})<', r.text)
    try: return (sorted(int(float(x)) for x in co[0].split()) if co else []), (de[0] if de else '')
    except ValueError: return [], ''

def decode(contenu):
    """Messages GRIB -> liste de (valeurs (nj, ni) f4 avec nan, la0, lo0, dj signé, di, échéance en s ou None)."""
    import eccodes as ec
    out, pos = [], 0
    while True:
        i = contenu.find(b'GRIB', pos)
        if i < 0: break
        g = ec.codes_new_from_message(contenu[i:])
        try:
            k = lambda n: ec.codes_get(g, n); ln = k('totalLength'); ni, nj = k('Ni'), k('Nj')
            v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); mv = k('missingValue')
            la0, lo0, dj, di = k('latitudeOfFirstGridPointInDegrees'), k('longitudeOfFirstGridPointInDegrees'), k('jDirectionIncrementInDegrees'), k('iDirectionIncrementInDegrees')
            sj = 1 if k('jScansPositively') else -1
            try: ech = int(k('endStep')) * 3600 if k('stepUnits') == 1 else None
            except Exception: ech = None
        finally: ec.codes_release(g)
        v[(v >= mv - 1) | (v > 1000)] = np.nan; lo0 -= 360 * (lo0 > 180); out.append((v, la0, lo0, sj * dj, di, ech)); pos = i + ln
    return out

def champ(c, t):
    r = get('/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', c), ('format', 'application/wmo-grib'),
                             ('subset', f'time({t})'), *[('subset', x) for x in EMPRISE]])
    if r is None or r.status_code != 200 or r.content[:4] != b'GRIB': raise RuntimeError(f'{c} {t} : {getattr(r, "status_code", "?")} {getattr(r, "text", "")[:200]}')
    return decode(r.content)[0]

def lisse(v, s=2.):
    """Flou gaussien séparable (numpy seul) ; s en mailles (2 x 2,5 km). Les nan (hors domaine) restent nan."""
    m = np.isfinite(v); a = np.where(m, v, 0.).astype('f8'); w = m.astype('f8'); r = int(3 * s)
    k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    def cv(x):
        p = np.pad(x, ((0, 0), (r, r))); x = sum(k[i] * p[:, i:i + x.shape[1]] for i in range(2 * r + 1))
        p = np.pad(x, ((r, r), (0, 0))); return sum(k[i] * p[i:i + x.shape[0], :] for i in range(2 * r + 1))
    sa, sw = cv(a), cv(w)
    return np.where(m, sa / np.maximum(sw, 1e-6), np.nan).astype('f4')

def echant(v, la0, lo0, dj, di, la, lo):
    """Interpolation bilinéaire aux points (la, lo) ; nan hors grille."""
    y, x = (np.asarray(la) - la0) / dj, (np.asarray(lo) - lo0) / di
    j0, i0 = np.floor(y).astype(int), np.floor(x).astype(int); fy, fx = y - j0, x - i0
    ok = (j0 >= 0) & (i0 >= 0) & (j0 + 1 < v.shape[0]) & (i0 + 1 < v.shape[1]); j0, i0 = np.clip(j0, 0, v.shape[0] - 2), np.clip(i0, 0, v.shape[1] - 2)
    r = v[j0, i0] * (1 - fy) * (1 - fx) + v[j0, i0 + 1] * (1 - fy) * fx + v[j0 + 1, i0] * fy * (1 - fx) + v[j0 + 1, i0 + 1] * fy * fx
    return np.where(ok, r, np.nan)

def dernier_run():
    """Run le plus récent (03, 09, 15, 21 UTC ; on essaie aussi les autres heures multiples de 3) dont le champ a ses échéances (au moins 40)."""
    now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    for i in range(0, 30, 3):
        run = now - dt.timedelta(hours=now.hour % 3 + i)
        e1, d1 = echeances(cid(PLUIE, run))
        if not e1: print('PE-AROME', iso(run), ': pas publié', flush=True); continue
        print('PE-AROME', iso(run), ':', len(e1), 'échéances', f'({e1[0] // 3600}-{e1[-1] // 3600} h)', '«', d1, '»', flush=True)
        if len(e1) >= 40: return run, e1
    return None, []

# points de contrôle (journal) : quelques villes et des sommets, pour vérifier pluie et neige séparément
DPTS = [('Paris', 48.857, 2.352), ('Grenoble', 45.19, 5.72), ('Lyon', 45.764, 4.835), ('Strasbourg', 48.573, 7.75), ('Brest', 48.39, -4.486),
        ('Chamonix', 45.924, 6.87), ('Val Thorens', 45.298, 6.58), ('Le Lautaret', 45.035, 6.405), ('Pic du Midi', 42.936, 0.142), ('Grand Ballon', 47.901, 7.098)]
DLA, DLO, DIAG = np.array([x[1] for x in DPTS]), np.array([x[2] for x in DPTS]), {}

def main():
    D = sys.argv[1] if len(sys.argv) > 1 else 'pearome'; os.makedirs(D, exist_ok=True); t0 = time.time()
    run, e1 = dernier_run()
    if run is None: print('PE-AROME : aucun run complet'); sys.exit(1)
    try: avant = json.load(open(f'{D}/pearome.json')).get('run')
    except Exception: avant = None
    if avant == iso(run) and os.environ.get('PEAROME_FORCE') != '1': print('PE-AROME : rien de neuf, on garde le run', avant, flush=True); return
    V = json.load(open(os.path.join(ICI, '..', 'villes.json')))
    la, lo = np.array([v['la'] for v in V]), np.array([v['lo'] for v in V])
    gla, glo = np.meshgrid(GLA0 - GPAS * np.arange(GNJ), GLO0 + GPAS * np.arange(GNI), indexing='ij')
    ES = sorted(set(e1)); n = (ES[-1] - ES[0]) // 3600 + 1; T = [ES[0] + 3600 * i for i in range(n)]
    V_ = np.full((n, len(V)), np.nan, 'f4'); G = np.full((n, GNJ, GNI), np.nan, 'f4'); stats, unite = [], [None]
    def une(i):
        t = T[i]
        try: p, *g = champ(cid(PLUIE, run), t)
        except Exception as x: print('  pluie', t // 3600, 'h :', repr(x)[:200], flush=True); return
        s = lisse(p, 2.); DIAG[t] = (echant(p, *g[:4], DLA, DLO), echant(s, *g[:4], DLA, DLO))
        stats.append((t // 3600, float(np.nanmax(p)), float(np.nanmean(p > 0)))); V_[i] = echant(s, *g[:4], la, lo); G[i] = echant(s, *g[:4], gla, glo)
    with ThreadPoolExecutor(3) as ex: list(ex.map(une, range(n)))
    mx = max([s[1] for s in stats] + [0]); fac = 100. if 0 < mx <= 1.0001 else 1.   # unité : % (attendu) ou fraction
    print('PE-AROME : max des probabilités pluie lues', round(mx, 3), '->', 'fraction, x 100' if fac == 100 else 'en %', flush=True)
    for s in sorted(stats)[::6]: print(f'  +{s[0]} h : max {s[1]:.3g} %, part de la grille > 0 : {100 * s[2]:.1f} %', flush=True)
    manque = [T[i] // 3600 for i in range(n) if not np.isfinite(V_[i]).any()]
    if manque: print('  échéances manquantes (null dans le fichier) :', manque, flush=True)
    if len(manque) > n // 4: print('PE-AROME : trop d’échéances manquantes, on ne publie pas'); sys.exit(1)
    V_, G = V_ * fac, G * fac
    ent = lambda a: [None if not np.isfinite(x) else int(round(min(100, max(0, x)))) for x in a]
    gh = list(range(0, n, 3)); B = np.where(np.isfinite(G[gh]), np.clip(np.round(G[gh]), 0, 100), 255).astype('uint8')
    o = dict(v=1, run=iso(run), fait=iso(dt.datetime.now(dt.timezone.utc)), t0=iso(run + dt.timedelta(seconds=T[0])), n=n, fen=3,
             seuil='P(précipitations >= 1 mm en 3 h), N_PROBA_PRECI03_1 de PE-AROME (Météo-France), lissé ~5 km',
             villes={v['id']: ent(V_[:, k]) for k, v in enumerate(V)},
             la0=GLA0, lo0=GLO0, pas=GPAS, nj=GNJ, ni=GNI, gh=gh, m=base64.b64encode(B.tobytes()).decode())
    json.dump(o, open(f'{D}/pearome.json', 'w'), separators=(',', ':'))
    taille = os.path.getsize(f'{D}/pearome.json'); import gzip; gz = len(gzip.compress(open(f'{D}/pearome.json', 'rb').read()))
    print(f'PE-AROME publié : run {iso(run)}, {n} fenêtres de 3 h ({o["t0"]} ...), {len(V)} villes, grille {GNJ}x{GNI} x {len(gh)} ; '
          f'{taille // 1024} Ko ({gz // 1024} Ko compressé) ; {NREQ[0]} requêtes en {round(time.time() - t0)} s', flush=True)
    print('  erreurs (réessayées) :', ERR or 'aucune', flush=True)
    for k, (nom, _, _) in enumerate(DPTS):
        ts = sorted(DIAG); f = lambda a: '-' if a is None or not np.isfinite(a[k]) else str(int(round(a[k])))
        print(f'  contrôle {nom:13s} brut / lissé, une valeur sur 2 h : ' + ' '.join(f(DIAG[t][0]) + '/' + f(DIAG[t][1]) for t in ts[::2]), flush=True)
    for vid in ('paris', 'grenoble', 'brest', 'lyon', 'marseille', 'strasbourg'):
        if vid in o['villes']: print(' ', vid, o['villes'][vid], flush=True)

if __name__ == '__main__': main()
