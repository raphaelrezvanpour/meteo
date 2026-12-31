"""AROME-PI (prévision immédiate Météo-France, 0,01°, run horaire, 6 h au quart d'heure) -> pluie au quart d'heure pour la carte.
Appelé par radar.yml (branche main) à chaque passage : ne fait rien tant qu'aucun run plus récent que celui déjà publié n'est COMPLET
(24 échéances du cumul 15 min, 24 du grésil) ; sinon garde le précédent (fichiers repris de la branche radar). Clé : METEOFRANCE_CLE.

FORMAT PUBLIÉ (branche radar, copié par outils/essai_site.sh dans public/d/ ; le site en dépend) :
  pi.json = {
    "v": 2,                                   version du format (2 : pluie tirée du cumul 15 min ; le site ignore la version 1)
    "run": "2026-12-12T21:00Z",               heure nominale du run AROME-PI (UTC)
    "fait": "2026-12-12T21:52Z",              heure de fabrication
    "pas": 15,                                minutes entre deux images
    "t": ["2026-12-12T21:15Z", ...],          24 instants (UTC) : run + 15 min ... run + 6 h
    "i": ["pi/1221_2115.webp", ...],          une image par instant, chemin relatif à pi.json (nom = jour+heure du run _ HHMM de l'instant :
                                              unique par run, donc pas de souci de cache navigateur)
    "fl": "pi/1221_flux.webp",                mouvement de la pluie entre images consécutives (absent si le calcul a échoué)
    "or": true,                               false si le panneau orages n'a pas pu être calculé (il vaut alors 0 partout)
    "ne": true,                               true si le canal vert (part de neige) est rempli sur toutes les images
    "ty": [{"t": ISO, "i": "pi/<run>_type.webp"}]  cartes « type de précipitation partout » des derniers runs (une par run, à l'heure du run) :
                                              2250 x 1406, vert = part de neige, bleu = pluie verglaçante possible ; pour le mode Observé (radar)
  }
  Image i[k] : webp sans perte 2250 x 2812, canal rouge = EXACTEMENT le format des cartes pluie de la prévision (collecte.py,
    ecrire('pluie', ...)) et des images radar : Mercator, emprise des cartes (long. -12,6 -> 9,9 ; lat. 51,5 en haut), un pixel = 1/100 de
    degré de longitude. Lignes 0-1405 : intensité, octet = round(Z * 63) * 4 avec Z = clip(log(max(x, .01) / .06) / log(1000), 0, 1),
    x en mm/h (cumul AROME-PI du quart d'heure qui finit à l'instant x 4 ; pas l'intensité instantanée, qui surestime la pluie faible) ; retour en mm/h : x = .06 * 1000 ** (octet / 252) si octet > 0. Lignes 1406-2811 : risque d'orage 0-255,
    même calcul que la prévision (grésil dans un air instable). Hors du domaine AROME-PI (long. < -12) : 0.
    Lignes 0-1405, canal vert : part de neige 0-255 (neige / précipitation totale du quart d'heure qui finit à l'instant, champs AROME-PI ;
    sous 0,005 mm, codes du type de précipitation : 5 neige, 6 neige mouillée, 7 pluie et neige) ; canal bleu : 255 = pluie ou bruine verglaçante
    (codes 3 et 12). Le site décide pluie ou neige avec ce canal, pas avec les températures (inversions). Lignes 1406-2811 : vert = bleu = rouge.
  Mouvement fl : webp sans perte 224 x (70 * 23) ; tuile k (lignes 70k à 70k+69) = déplacement de l'image k à l'image k+1 (15 min),
    colonnes 0-111 = dx, 112-223 = dy, en pixels de la grille pleine résolution 2250 x 1406, codé round(v + 128). Même tuile que
    flux.webp de la prévision (moitié pluie) et que radar.json « fl » ; calcul : flot optique DIS, comme collecte.flux2().

Disponibilité : un run est complet ~35-45 min après son heure ; pi.json est alors remplacé au passage suivant de radar.yml (toutes les ~11 min).
  t[-1] = run + 6 h : au moment de la lecture, AROME-PI couvre donc de ~4 h à ~5 h 15 après maintenant (le site doit borner le raccord à t[-1]).
Unités vérifiées (mode PI_CONTROLE=1) : l'intensité du champ TOTAL_PRECIPITATION_RATE est en mm/h (comparée au cumul PT15M et au radar)."""
import base64, datetime as dt, glob, io, json, os, re, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, cv2
from PIL import Image
import emprise

K_ = os.environ.get('METEOFRANCE_CLE', ''); HD = {'apikey': K_}
API = 'https://public-api.meteofrance.fr/public/aromepi/1.0/wcs/MF-NWP-HIGHRES-AROMEPI-001-FRANCE-WCS'
PLUIE, GRESIL, CAPE = 'TOTAL_PRECIPITATION_RATE__GROUND_OR_WATER_SURFACE', 'GRAUPEL__GROUND_OR_WATER_SURFACE', 'CONVECTIVE_AVAILABLE_POTENTIAL_ENERGY__GROUND_OR_WATER_SURFACE'
CUMUL = 'TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE'
NEIGE, PTYPE = 'TOTAL_SNOW_PRECIPITATION__GROUND_OR_WATER_SURFACE', 'PRECIPITATION_TYPE_15_MIN__GROUND_OR_WATER_SURFACE'
# altitude (au-dessus de la mer) des surfaces theta'w = 0 °C et 1,5 °C (« CONDESATION » : orthographe du service Météo-France), thermomètre mouillé à 2 m
ISO0, ISO15, TW2 = 'TPW_27315_HEIGHT__LEVEL_OF_ADIABATIC_CONDESATION', 'TPW_27465_HEIGHT__LEVEL_OF_ADIABATIC_CONDESATION', 'WETB_TEMPERATURE__SPECIFIC_HEIGHT_LEVEL_ABOVE_GROUND'
NTY = 6   # cartes « type de précipitation partout » gardées (une par run) pour le mode Observé (4 h d'historique radar)
ECH = [900 * k for k in range(1, 25)]                                  # +15 min ... +6 h (secondes)
W, H = 2250, 1406; K = W / emprise.L; my = lambda la: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(la) / 2)))
_y = my(51.5) - (np.arange(H) + .5) / K; LAT = np.degrees(2 * np.arctan(np.exp(np.radians(_y))) - np.pi / 2); LON = -12.6 + (np.arange(W) + .5) / K
D = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else os.environ.get('RADAR_DIR', 'radar')
CONTROLE = os.environ.get('PI_CONTROLE') == '1'
iso = lambda t: t.strftime('%Y-%m-%dT%H:%MZ')

_verrou, _dernier = threading.Lock(), [0.]
def get(params, n=4):
    """Une requête WCS (au plus ~85 par minute : la limite de la clé est 100). None si échec."""
    for e in range(n):
        with _verrou:
            d = _dernier[0] + .7 - time.time()
            if d > 0: time.sleep(d)
            _dernier[0] = time.time()
        try:
            r = requests.get(API + params[0], params=params[1], headers=HD, timeout=60)
            if r.status_code == 429: time.sleep(10 + 10 * e); continue
            if r.status_code in (404, 400): return r
            if r.status_code >= 500: time.sleep(3 + 3 * e); continue
            return r
        except requests.RequestException as x: print('  AROME-PI réseau :', repr(x)[:120], flush=True); time.sleep(3 + 3 * e)
    return None

def cid(champ, run, acc=''): return f'{champ}___{run:%Y-%m-%dT%H.%M.%SZ}' + (f'_{acc}' if acc else '')
def grille2(c, t, extra):
    """Comme grille(), avec un découpage supplémentaire (ex. ('height(2)',))."""
    import eccodes as ec
    r = get(('/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', c), ('format', 'application/wmo-grib'),
                              ('subset', f'time({t})'), ('subset', 'lat(41.8,51.6)'), ('subset', 'long(-12,10)'), *[('subset', x) for x in extra]]))
    if r is None or r.status_code != 200 or r.content[:4] != b'GRIB': raise RuntimeError(f'{c} {t} : {getattr(r, "status_code", "?")}')
    with _verrou_ec:
        g = ec.codes_new_from_message(r.content)
        try:
            k = lambda n: ec.codes_get(g, n); ni, nj = k('Ni'), k('Nj')
            v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); mv = k('missingValue')
            la0, lo0, dj, di = k('latitudeOfFirstGridPointInDegrees'), k('longitudeOfFirstGridPointInDegrees'), k('jDirectionIncrementInDegrees'), k('iDirectionIncrementInDegrees')
            sj = 1 if k('jScansPositively') else -1
        finally: ec.codes_release(g)
    v[v >= mv - 1] = np.nan; lo0 -= 360 * (lo0 > 180)
    return v, la0, lo0, dj * sj, di

def echeances(c):
    """Échéances publiées (secondes) d'une couverture, ou [] si elle n'existe pas (encore)."""
    r = get(('/DescribeCoverage', {'service': 'WCS', 'version': '2.0.1', 'coverageID': c}), n=2)
    if r is None or r.status_code != 200: return []
    co = re.findall(r'<[\w:]*coefficients>([^<]+)</', r.text)
    try: return sorted(int(float(x)) for x in co[0].split()) if co else []
    except ValueError: return []

def grille(c, t):
    """Champ découpé sur l'emprise de la carte -> (valeurs (nj, ni) f4 avec nan, lat. 1re ligne, long. 1re colonne, pas lat (signé), pas long)."""
    import eccodes as ec
    r = get(('/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', c), ('format', 'application/wmo-grib'),
                              ('subset', f'time({t})'), ('subset', 'lat(41.8,51.6)'), ('subset', 'long(-12,10)')]))
    if r is None or r.status_code != 200 or r.content[:4] != b'GRIB': raise RuntimeError(f'{c} {t} : {getattr(r, "status_code", "?")}')
    with _verrou_ec:
        g = ec.codes_new_from_message(r.content)
        try:
            k = lambda n: ec.codes_get(g, n); ni, nj = k('Ni'), k('Nj')
            v = ec.codes_get_values(g).reshape(nj, ni).astype('f4'); mv = k('missingValue')
            la0, lo0, dj, di = k('latitudeOfFirstGridPointInDegrees'), k('longitudeOfFirstGridPointInDegrees'), k('jDirectionIncrementInDegrees'), k('iDirectionIncrementInDegrees')
            sj = 1 if k('jScansPositively') else -1
        finally: ec.codes_release(g)
    v[(v >= mv - 1) | (v > 9000)] = np.nan; lo0 -= 360 * (lo0 > 180)
    return v, la0, lo0, sj * dj, di

_verrou_ec, _MAP = threading.Lock(), {}
def carte(v, la0, lo0, dj, di):
    """Grille régulière lat/long -> carte Mercator 2250 x 1406 ; 0 hors du domaine."""
    cle = (v.shape, la0, lo0, dj, di)
    if cle not in _MAP:
        mx = np.broadcast_to(((LON - lo0) / di).astype('f4')[None, :], (H, W)).copy(); my_ = np.broadcast_to(((LAT - la0) / dj).astype('f4')[:, None], (H, W)).copy()
        _MAP[cle] = (mx, my_)
    mx, my_ = _MAP[cle]
    return cv2.remap(np.nan_to_num(v, nan=0.), mx, my_, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

R2Z = lambda x: np.clip(np.log(np.maximum(x, .01) / .06) / np.log(1000), 0, 1)
def png(a):
    o = io.BytesIO(); Image.fromarray(a).convert('RGB').save(o, 'webp', lossless=True, quality=70, method=4); return o.getvalue()

def flux2(a, b, grille=(112, 70)):
    """Copie de collecte.flux2 (sans lissage) : flot optique DIS à demi-résolution -> (70, 112, 2) en pixels pleine résolution."""
    w, h = W // 2, H // 2; qa, qb = [cv2.resize((np.clip(z, 0, 1) * 255).astype('uint8'), (w, h), interpolation=cv2.INTER_AREA) for z in (a, b)]
    f = cv2.resize(cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(qa, qb, None), (W // 4, H // 4), interpolation=cv2.INTER_AREA) * 2
    return cv2.resize(f, grille, interpolation=cv2.INTER_AREA)

def dernier_complet(apres):
    """Le run le plus récent (heure ronde, moins de 4 h) plus récent que `apres` dont l'intensité et le grésil sont complets."""
    now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    for i in range(4):
        run = now - dt.timedelta(hours=i)
        if apres and run <= apres: return None
        e = echeances(cid(CUMUL, run, 'PT15M'))
        if not e: print('AROME-PI', iso(run), ': pas encore publié', flush=True); continue
        if not set(ECH) <= set(e): print('AROME-PI', iso(run), ':', len(e), 'échéances du cumul 15 min sur 24, incomplet', flush=True); continue
        g = echeances(cid(GRESIL, run, 'PT15M'))
        if not set(ECH) <= set(g): print('AROME-PI', iso(run), ': grésil incomplet (', len(g), '), on attend', flush=True); continue
        return run
    return None

def fabrique(run, P0=None):
    t0 = time.time(); os.makedirs(f'{D}/pi', exist_ok=True); pre = f'pi/{run:%d%H}_'
    capes, orage, neig = {}, [True], [0]
    def cape(h):   # instabilité : une échéance par heure suffit (varie lentement)
        if h not in capes:
            try: capes[h] = grille(cid(CAPE, run), h * 3600)
            except Exception as e: print('  CAPE', h, 'h indisponible :', repr(e)[:100], flush=True); capes[h] = None
        return capes[h]
    with ThreadPoolExecutor(7) as ex: list(ex.map(cape, range(7)))
    TYP, VGH, GSH = {}, {}, {}
    try:   # type de précipitation partout (theta'w au niveau du terrain), une échéance par heure
        Zc = np.load(emprise.RELIEF)['e'].astype('f4')
        if Zc.shape != (H, len(LON)): raise RuntimeError(f'relief {Zc.shape} au lieu de {(H, len(LON))}')
        def typ(h):
            try: TYP[h] = type_partout(run, h * 3600, Zc)
            except Exception as e: print('  type partout', h, 'h :', repr(e)[:120], flush=True)
        with ThreadPoolExecutor(4) as ex: list(ex.map(typ, range(7)))
    except Exception as e: print('  type partout : indisponible', repr(e)[:150], flush=True)
    def une(k):
        # pluie = cumul du quart d'heure qui finit à t, ramené en mm/h (x 4) : c'est ce que montre Météo-France (et Météociel) ; le champ
        # « intensité instantanée » (TOTAL_PRECIPITATION_RATE) donnait 3 à 6 fois plus de pluie faible que le cumul et couvrait 4 à 7 fois plus de carte que le radar
        t = ECH[k]; v, *geo = grille(cid(CUMUL, run, 'PT15M'), t); x = carte(np.maximum(np.nan_to_num(v), 0) * 4, *geo)
        Z = R2Z(x); o = np.zeros_like(Z)
        try:   # risque d'orage comme la prévision : grésil (cumul horaire, ici 4 x le quart d'heure) dans un air instable (CAPE)
            gr, *gg = grille(cid(GRESIL, run, 'PT15M'), t); ca = cape(min(6, round(t / 3600)))
            if ca is None or ca[0].shape != gr.shape: raise RuntimeError('CAPE absente')
            orx = np.sqrt(np.clip(np.nan_to_num(gr) * 4 / .6, 0, 1) * np.clip((np.nan_to_num(ca[0]) - 150) / 500, 0, 1))
            o = np.clip(carte(orx, *gg), 0, 1)
        except Exception as e: orage[0] = False; print('  orage', t // 60, 'min :', repr(e)[:100], flush=True)
        a = np.vstack([np.round(Z * 63) * 4, np.round(o * 255)]).astype('uint8'); a3 = np.dstack([a, a, a])
        try:   # type de précipitation donné par AROME-PI lui-même (pas de température : il voit les inversions) : canal vert = part de neige
            ne, *gn = grille(cid(NEIGE, run, 'PT15M'), t); to, *gt = grille(cid(CUMUL, run, 'PT15M'), t)
            if ne.shape != to.shape: raise RuntimeError('grilles différentes')
            fr = np.where(np.nan_to_num(to) > .005, np.clip(np.nan_to_num(ne) / np.maximum(np.nan_to_num(to), 1e-6), 0, 1), 0.)
            try:   # là où il tombe trop peu pour le cumul : les codes neige du type de précipitation (5 neige, 6 neige mouillée, 7 pluie et neige)
                ty, *_ = grille(cid(PTYPE, run), t)
                if ty.shape == fr.shape: fr = np.where(np.nan_to_num(to) > .005, fr, np.select([ty == 5, ty == 6, ty == 7], [1., .8, .5], 0.)); vg = np.isin(ty, (3, 12)); gs = np.isin(ty, (8, 9))   # 8 : granules de glace, 9 : neige roulée (le « grésil »)
                else: vg = gs = None
            except Exception: vg = gs = None
            fm = np.clip(carte(fr.astype('f4'), *gn), 0, 1); vm = np.clip(carte(vg.astype('f4'), *gn), 0, 1) if vg is not None else np.zeros_like(fm)
            tp_ = TYP.get(min(6, round(t / 3600)))
            if tp_ is not None:   # hors des zones où AROME-PI fait tomber quelque chose : part de neige d'après theta'w au terrain
                pm = carte((np.nan_to_num(to) > .005).astype('f4'), *gt) > .5; fm = np.where(pm, fm, tp_[0]); vm = np.maximum(vm, tp_[1])
            a3[:H, :, 1] = np.round(fm * 255); a3[:H, :, 2] = np.round(vm * 255)   # vert : part de neige ; bleu : pluie verglaçante
            if t % 3600 == 0:
                VGH[t // 3600] = vm   # pour les villes (pi/lpn.json, plan « vg »)
                if gs is not None: GSH[t // 3600] = np.clip(carte(gs.astype('f4'), *gn), 0, 1)   # grésil (plan « gr », après les plans « vg »)
            neig[0] += 1
        except Exception as e: print('  neige', t // 60, 'min :', repr(e)[:100], flush=True)
        o_ = io.BytesIO(); Image.fromarray(a3).save(o_, 'webp', lossless=True, quality=70, method=4)
        open(f'{D}/{pre}{run + dt.timedelta(seconds=t):%H%M}.webp', 'wb').write(o_.getvalue())
        return Z, (float((x > .1).mean()), float(x.max()), float(o.max())), (x if CONTROLE else None)
    with ThreadPoolExecutor(6) as ex: R = list(ex.map(une, range(len(ECH))))
    Zs = [z for z, _, _ in R]; S = np.array([s for _, s, _ in R]); T = [run + dt.timedelta(seconds=t) for t in ECH]
    print('AROME-PI', iso(run), ':', len(Zs), 'images en', round(time.time() - t0), 's ; pluie > 0,1 mm/h sur', round(100 * S[:, 0].mean(), 1),
          '% de la carte en moyenne, max', round(S[:, 1].max(), 1), 'mm/h ; risque d\'orage max', round(S[:, 2].max(), 2), flush=True)
    o = dict(v=2, emp=emprise.L, run=iso(run), fait=iso(dt.datetime.now(dt.timezone.utc)), pas=15, t=[iso(t) for t in T], i=[f'{pre}{t:%H%M}.webp' for t in T], **{'or': orage[0]}, ne=neig[0] == len(ECH))
    try:
        t1 = time.time(); F = [flux2(Zs[k] * 1.4, Zs[k + 1] * 1.4) for k in range(len(Zs) - 1)]
        a = np.clip(np.round(np.vstack([np.hstack([f[..., 0], f[..., 1]]) for f in F]) + 128), 0, 255).astype('uint8')
        open(f'{D}/{pre}flux.webp', 'wb').write(png(a)); o['fl'] = f'{pre}flux.webp'
        v_ = np.hypot(*np.stack(F).reshape(-1, 2).T); print('  mouvement :', len(F), 'tuiles en', round(time.time() - t1, 1), 's ; déplacement moyen', round(float(v_.mean()), 1), 'px / 15 min, max', round(float(v_.max()), 1), flush=True)
    except Exception as e: print('  mouvement AROME-PI : échec', repr(e)[:200], flush=True)
    if TYP:   # pour les prévisions des villes : surfaces theta'w 0 et 1,5 °C, heure par heure (0 à 6 h)
        hs = sorted(TYP); b = np.concatenate([TYP[h][2].ravel() for h in hs]); ex = {}
        try:   # puis, à la suite (les anciennes versions du site lisent seulement le début), un plan par heure : part des alentours où la pluie peut geler
            vp = [vg_grille(VGH[h] if h in VGH else TYP[h][1]) for h in hs]; b = np.concatenate([b] + [v.ravel() for v in vp]); ex = dict(vg=True)
            print('  pluie verglaçante possible (villes) :', [int((v >= 128).sum()) for v in vp], 'cases de 0,1° par heure', flush=True)
            if any(h in GSH for h in hs):   # grésil (19/12, Raph) : un plan par heure de plus, à la suite des plans « vg » (rien à l'heure du run : pas d'image à +0)
                gp = [vg_grille(GSH[h] if h in GSH else np.zeros_like(np.asarray(TYP[h][1], 'f4'))) for h in hs]; b = np.concatenate([b] + [v.ravel() for v in gp]); ex['gr'] = True
                print('  grésil possible (villes) :', [int((v >= 128).sum()) for v in gp], 'cases de 0,1° par heure', flush=True)
        except Exception as e: print('  plan verglas des villes : échec', repr(e)[:150], flush=True)
        json.dump(dict(t0=iso(run), h=hs, la0=GLA0, lo0=GLO0, pas=GPAS, nj=GNJ, ni=GNI, code='(altitude + 1000 m) / 25 m ; plan 0 : theta\'w 0 °C, plan 1 : 1,5 °C, par heure de h'
                       + (' ; puis, si vg, un plan par heure de h : part (0-255) des alentours (~5 km) où la pluie peut geler (types 3 et 12, ou thermomètre mouillé < 0 °C sous une couche douce)' if ex else '')
                       + (' ; puis, si gr, un plan par heure de h : part (0-255) des alentours où AROME-PI fait tomber du grésil (types 8 et 9)' if ex.get('gr') else ''),
                       m=base64.b64encode(b.tobytes()).decode(), **ex), open(f'{D}/pi/lpn.json', 'w'), separators=(',', ':'))
    ty = [x for x in ((P0 or {}).get('ty') or []) if isinstance(x, dict) and x.get('t') != iso(run) and os.path.exists(f"{D}/{x.get('i')}")]
    if 0 in TYP:   # carte « type partout » à l'heure du run, pour colorer en neige les images radar (mode Observé)
        a3 = np.zeros((H, len(LON), 3), 'uint8'); a3[..., 1] = np.round(TYP[0][0] * 255); a3[..., 2] = np.round(TYP[0][1] * 255)
        o_ = io.BytesIO(); Image.fromarray(a3).save(o_, 'webp', lossless=True, method=4); open(f'{D}/{pre}type.webp', 'wb').write(o_.getvalue())
        ty.append({'t': iso(run), 'i': f'{pre}type.webp'})
    o['ty'] = sorted(ty, key=lambda x: x['t'])[-NTY:]
    json.dump(o, open(f'{D}/pi.json.tmp', 'w'), separators=(',', ':')); os.replace(f'{D}/pi.json.tmp', f'{D}/pi.json')
    garde = set(o['i']) | {o.get('fl')} | {x['i'] for x in o['ty']} | {'pi/lpn.json'}
    for f in glob.glob(f'{D}/pi/*'):
        if os.path.relpath(f, D) not in garde: os.remove(f)
    print('AROME-PI publié :', iso(run), len(T), 'images de', o['t'][0], 'à', o['t'][-1], 'en', round(time.time() - t0), 's', flush=True)
    if CONTROLE:
        try: controle(run, [(z, x) for z, _, x in R])
        except Exception as e: print('contrôle : échec', repr(e)[:300], flush=True)

def type_partout(run, t, Zc):
    """Part de neige (0-1) et pluie verglaçante possible (0/1) partout sur la carte, même sans pluie prévue, à l'échéance t :
    theta'w au niveau du terrain, interpolé entre les altitudes des surfaces 0 et 1,5 °C ; neige sous 0,5 °C, mélange jusqu'à 1,5 °C
    (règle des prévisionnistes : limite pluie-neige vers theta'w = 1 °C). Verglas possible : thermomètre mouillé < 0 °C au sol sous une couche douce."""
    i0, *g0 = grille(cid(ISO0, run), t); i15, *g15 = grille(cid(ISO15, run), t)
    a0, a15 = carte(np.nan_to_num(i0, nan=-500.), *g0), carte(np.nan_to_num(i15, nan=-800.), *g15)
    tp = 1.5 * (a0 - Zc) / np.maximum(a0 - a15, 50.)          # theta'w estimé au terrain (°C) ; > 1,5 sous la surface 1,5 °C, < 0 au-dessus de la surface 0 °C
    ok = carte(np.isfinite(i0).astype('f4'), *g0) > .5   # hors du domaine d'AROME-PI : rien
    fr = np.where(ok, np.clip(1.5 - tp, 0, 1), 0.)
    try:
        tw, *gw = grille2(cid(TW2, run), t, ('height(2)',)); tw = carte(np.nan_to_num(tw, nan=300.) - 273.15, *gw)
        vg = (tw < 0) & (tp > 1.5) & ok
    except Exception: vg = np.zeros_like(fr, bool)
    return fr.astype('f4'), vg, grille_lpn(i0, g0, i15, g15)

# grille des villes (comme lpn.py) : altitudes des surfaces theta'w 0 et 1,5 °C ; le site en tire la part de neige à l'altitude exacte du village
GLA0, GLO0, GPAS, GNJ, GNI = 51.1, -5.1, .1, 99, 148
def grille_lpn(i0, g0, i15, g15):
    import cv2
    def ech(v, la0, lo0, dj, di):
        v = cv2.GaussianBlur(np.nan_to_num(v, nan=-1000.).astype('f4'), (0, 0), 2.5)
        la, lo = GLA0 - GPAS * np.arange(GNJ), GLO0 + GPAS * np.arange(GNI)
        j = np.clip(np.round((la - la0) / dj).astype(int), 0, v.shape[0] - 1); i = np.clip(np.round((lo - lo0) / di).astype(int), 0, v.shape[1] - 1)
        return np.clip(np.round((v[j[:, None], i[None, :]] + 1000) / 25), 0, 255).astype('uint8')   # (altitude + 1000 m) / 25 m
    return np.stack([ech(i0, *g0), ech(i15, *g15)])

def vg_grille(vm):
    """Masque verglas (0-1) sur la carte Mercator 2250 x 1406 -> grille des villes (0,1°), moyenné sur ~5 km, en octets 0-255."""
    v = cv2.GaussianBlur(np.asarray(vm, 'f4'), (0, 0), 4)
    la, lo = GLA0 - GPAS * np.arange(GNJ), GLO0 + GPAS * np.arange(GNI)
    j = np.clip(((my(51.5) - my(la)) * K).astype(int), 0, H - 1); i = np.clip(((lo + 12.6) * K).astype(int), 0, W - 1)
    return np.clip(np.round(v[j[:, None], i[None, :]] * 255), 0, 255).astype('uint8')

def controle(run, R):
    """Vérifications (journal) : unités (intensité contre cumul PT15M) et accord avec le radar à la même heure."""
    print('\n== Contrôle', iso(run), flush=True)
    for t in (1800, 3600, 7200):
        v, *_ = grille(cid(PLUIE, run), t); v0, *_ = grille(cid(PLUIE, run), t - 900); c, *_ = grille(cid(CUMUL, run, 'PT15M'), t)
        m = np.isfinite(v) & np.isfinite(v0) & np.isfinite(c); i = (v0[m] + v[m]) / 2; c = c[m]; p = c > .05
        print(f'  +{t // 60} min : cumul 15 min / moyenne des intensités (t-15, t) : {c[p].sum() / max(i[p].sum(), 1e-6):.3f} (0,25 si mm/h) ; '
              f'corrélation {np.corrcoef(i, c)[0, 1]:.2f} ; max intensité {np.nanmax(v):.2f}, max cumul {c.max():.2f}', flush=True)
    try:   # calage : température du sol (contraste terre / mer) sur la grille de la carte, pour la superposer aux contours du site
        v, *geo = grille(cid('TEMPERATURE__GROUND_OR_WATER_SURFACE', run), 0); x = carte(v - 273.15, *geo)
        Image.fromarray(np.clip((x + 5) * 12, 0, 255).astype('uint8')).save(f'{D}/pi_controle_tsol.png'); print('  température du sol écrite (pi_controle_tsol.png)', flush=True)
    except Exception as e: print('  température du sol : échec', repr(e)[:150], flush=True)
    Z2R = lambda z: np.where(z > 0, .06 * 1000 ** z, 0.)
    L = {os.path.basename(f)[:12]: f for f in glob.glob(f'{D}/2*.webp')}
    for k, (Z, x) in enumerate(R):
        t = run + dt.timedelta(seconds=ECH[k]); f = L.get(f'{t:%Y%m%d%H%M}')
        if not f: continue
        r = Z2R(np.array(Image.open(f))[:H, :, 0].astype('f4') / 252)
        m = (LON > -5.5)[None, :] & (LON < 9.6)[None, :] & ((LAT > 42.3) & (LAT < 51.1))[:, None]   # cœur de la mosaïque radar
        out = []
        for s in (.1, 1, 5):
            a, b = (x > s) & m, (r > s) & m; out.append(f'> {s} mm/h : PI {a.mean() * 100:.1f} % radar {b.mean() * 100:.1f} % accord {(a & b).sum() / max(1, (a | b).sum()):.2f}')
        a, b = x[m & (x > .1)], r[m & (r > .1)]
        q = f'centiles 50/90/99 PI {np.percentile(a, [50, 90, 99]).round(2) if a.size else "-"} radar {np.percentile(b, [50, 90, 99]).round(2) if b.size else "-"}'
        print(f'  radar {iso(t)} (+{ECH[k] // 60} min) :', ' ; '.join(out), ';', q, flush=True)

def main():
    t0 = time.time()
    try: P = json.load(open(f'{D}/pi.json')); avant = dt.datetime.fromisoformat(P['run'].replace('Z', '+00:00'))
    except Exception: P, avant = None, None
    if P and not emprise.meme(P): print('AROME-PI : emprise des cartes changée, on refait', flush=True); P, avant = None, None
    if os.environ.get('PI_FORCE') == '1': avant = None
    if avant and P and not all(os.path.exists(f'{D}/{f}') for f in P.get('i', [])): print('AROME-PI : fichiers du run précédent incomplets, on refait', flush=True); avant = None
    run = dernier_complet(avant)
    if '--nouveau' in sys.argv:   # test rapide pour le workflow : code 0 s'il y a quelque chose à faire
        print('AROME-PI : nouveau run complet', iso(run) if run else 'aucun (on garde ' + (P or {}).get('run', 'rien') + ')', 'en', round(time.time() - t0, 1), 's', flush=True)
        sys.exit(0 if run else 1)
    if run is None: print('AROME-PI : rien de neuf, on garde', (P or {}).get('run', 'rien'), flush=True); return
    fabrique(run, P)

if __name__ == '__main__': main()
