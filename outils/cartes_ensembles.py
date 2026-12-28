#!/usr/bin/env python3
"""Cartes de probabilité et panaches de l'ensemble GEFS (NOAA, 31 membres, 0,5°, domaine public), seul (job gefs, dossier gefs/)
ou réuni avec les ensembles du CEPMMT IFS ENS et AIFS ENS (51 membres chacun, CC BY 4.0, outils/cartes_ensembles_ecmwf.py) : 133 membres
(job ens, dossier ens/), chaque membre comptant autant.

Usage : python outils/cartes_ensembles.py pub/gefs [--deja RUN] [--membres 31] [--max 384]
        python outils/cartes_ensembles.py pub/ens --familles gefs,ifs,aifs [--deja RUN]
Réunion (--familles) : même run de 00 ou 12 UTC pour les trois ensembles (le plus récent que les trois ont publié en entier, jusqu'à +360 h) ;
un ensemble du CEPMMT en panne (plus de 5 % de messages manquants) est laissé de côté et le journal le dit ; sans aucun des deux, rien n'est
écrit (le site garde alors GEFS seul, voir outils/essai_site.sh). Membres : GEFS 0-30 (contrôle 0), IFS ENS 31-81 (contrôle 31), AIFS ENS 82-132
(contrôle 82) ; AIFS ENS ne publie pas de rafales : la carte des rafales compte les membres qui en ont (GEFS et IFS ENS).
En plus (réunion seulement) : fiab.npz, ingrédients de la fiabilité de chaque jour UTC sur la boîte 0,5° (lus par ens.py de la collecte) :
  pg, pe : part des membres GEFS / du CEPMMT avec plus de 1 mm de pluie sur le jour (%) ; st : écart type de la température à 2 m entre
  tous les membres (moyenne des 4 instants du jour, 0,01 °C).

Source : https://noaa-gefs-pds.s3.amazonaws.com (gefs.AAAAMMJJ/HH/atmos/pgrb2ap5 et pgrb2bp5), lu message par message
(index .idx + requêtes HTTP Range) : seuls les champs utiles sont téléchargés.
  jusqu'à +240 h, toutes les 6 h : pluie (APCP 6 h), neige catégorielle (CSNOW), T 2 m, T 850 hPa, rafales (GUST, fichier b)
  de +246 à +384 h : T 2 m, T 850 hPa, pluie (panaches seulement)
Sorties (même géométrie que les autres cartes des modèles, voir cartes_modeles_rendu.py) :
  <carte><seuil>_hXX.webp : probabilité (en %) sur les 24 h qui finissent à l'échéance XX (24 à 240 h, toutes les 12 h)
      ppluie1/10/30 : plus de 1, 10, 30 mm ; pneige1/5/15 : plus de 1, 5, 15 cm de neige ; praf50/70/100 : rafales de plus de 50, 70, 100 km/h
  val_<carte>_hXX.bin : int16, grille 0,25° de la fenêtre ; champs [P seuil 1, P seuil 2, P seuil 3, moyenne, maximum des membres]
  panache/<i>_<j>.bin : int16 [4 champs][membres][échéances] au point de grille 0,5° (i depuis le nord, j depuis l'ouest),
      champs t850 et t2m en 0,1 °C, pluie des 6 h en 0,1 mm, neige des 6 h (équivalent en eau, 0,1 mm ; jusqu'à +240 h, manquant au-delà)
      membre 0 = contrôle (gec00). Neige : pluie des 6 h × part de neige du modèle lui-même : GEFS CSNOW (catégoriel, tel que publié), IFS ENS et
      AIFS ENS sf / tp (neige / précipitation des 6 h). Avant le 18/12 : 3 champs seulement (le site lit les deux formats)
  index.json
Rien n'est inventé : un message manquant (téléchargement raté) laisse le membre de côté pour cette échéance (compté dans « manquants »).
"""
import json, os, re, sys, time, datetime as dt, threading
from concurrent.futures import ThreadPoolExecutor
from math import radians, degrees, log, tan, atan, exp, pi
import numpy as np, requests, eccodes
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cartes_ensembles_ecmwf as EC
from PIL import Image
from scipy.ndimage import map_coordinates

ICI = os.path.dirname(os.path.abspath(__file__))
S3 = 'https://noaa-gefs-pds.s3.amazonaws.com'
args = sys.argv[1:]
def opt(nom, d):
    if nom in args: i = args.index(nom); v = args[i + 1]; del args[i:i + 2]; return v
    return d
FAM = [f for f in opt('--familles', 'gefs').split(',') if f]; UNION = FAM != ['gefs']
DEJA = opt('--deja', ''); NMEM = int(opt('--membres', '31')); HMAX = int(opt('--max', '360' if UNION else '384')); HPROB = 240
SORTIE = args[0] if args else ('pub/ens' if UNION else 'pub/gefs')
MEMBRES = ['gec00'] + [f'gep{k:02d}' for k in range(1, NMEM)]
NEC = 51 if UNION else 0   # membres de chaque ensemble du CEPMMT
NT = NMEM + NEC * len([f for f in FAM if f != 'gefs'])   # membres en tout (avant d'écarter un ensemble en panne)
PAS = list(range(6, HMAX + 1, 6))
# boîte extraite de la grille globale 0,5° (90 -> -90, 0 -> 359,5)
LAN, LAS, LOW, LOE = 57.0, 36.0, -10.0, 15.0
NY, NX = int((LAN - LAS) / .5) + 1, int((LOE - LOW) / .5) + 1
IY0 = int((90 - LAN) / .5); JX = [int(round(((LOW + .5 * j) % 360) / .5)) for j in range(NX)]
# panaches : France et Corse
PN, PS, PW, PE = 51.5, 41.0, -5.5, 10.0
T0 = time.time()
def log_(*a): print(f'[{time.time() - T0:6.1f} s]', *a, flush=True)

TLS = threading.local()
def ses():
    if not hasattr(TLS, 's'): TLS.s = requests.Session()
    return TLS.s
def get(url, rng=None, essais=4):
    for k in range(essais):
        try:
            r = ses().get(url, headers={'Range': f'bytes={rng[0]}-{rng[1]}'} if rng else {}, timeout=60)
            if r.status_code in (200, 206): return r.content
            if r.status_code in (403, 404): return None
        except requests.RequestException: pass
        time.sleep(1.5 * (k + 1))
    return None

def existe(url):
    try: return requests.head(url, timeout=20).status_code == 200
    except requests.RequestException: return False

def dernier_run():
    """GEFS seul : le run le plus récent (toutes les 6 h) complet jusqu'à HMAX. Réunion : le run de 00 ou 12 UTC le plus récent que GEFS
    et les deux ensembles du CEPMMT ont publié en entier (le CEPMMT finit ~7 h 50 après l'heure du run, GEFS ~6 h 30, AIFS ENS ~6 h)."""
    t = dt.datetime.utcnow().replace(minute=0, second=0, microsecond=0)
    cyc = 12 if UNION else 6; t -= dt.timedelta(hours=t.hour % cyc)
    for k in range(10 if cyc == 6 else 6):
        r = t - dt.timedelta(hours=cyc * k)
        if existe(f'{S3}/gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2ap5/gep{NMEM - 1:02d}.t{r:%H}z.pgrb2a.0p50.f{HMAX:03d}.idx') and (not UNION or EC.run_complet(r, HMAX)): return r
    return None

def idx(url):
    b = get(url + '.idx')
    if not b: return None
    L = [l.split(':') for l in b.decode().strip().splitlines()]
    return [(int(l[1]), ':'.join(l[3:5]), l[5], (int(L[i + 1][1]) - 1) if i + 1 < len(L) else '') for i, l in enumerate(L)]

def champ(url, I, clef):
    for o, k, quand, fin in I:
        if k == clef:
            b = get(url, (o, fin) if fin != '' else (o, o + 30_000_000))
            if not b: return None, quand
            with DEC:   # décodage GRIB à un seul fil à la fois (sûreté d'eccodes)
                g = eccodes.codes_new_from_message(b)
                try:
                    ni, nj = eccodes.codes_get(g, 'Ni'), eccodes.codes_get(g, 'Nj')
                    v = eccodes.codes_get_values(g).reshape(nj, ni)
                finally: eccodes.codes_release(g)
            return v[IY0:IY0 + NY][:, JX].astype(np.float32), quand
    return None, None

# tableau des données : [membre][échéance][champ] ; champs : apcp (cumul tel que publié), csnow, t2m, t850, gust
CH = ['apcp', 'csnow', 't2m', 't850', 'gust']
D = np.full((NT, len(PAS), len(CH), NY, NX), np.nan, np.float32)
ACC = {}   # (membre, échéance) -> début du cumul de APCP (h)
QUAND = {}   # champ -> descriptions de l'intervalle telles que publiées (« 120-126 hour ave fcst » ou « 126 hour fcst ») : CSNOW moyenné ou instantané ?
INV = {}     # inventaire des champs publiés (un fichier a et b du membre 0 à +24 h), écrit dans le journal
VOL = [0, 0]; VL = threading.Lock(); DEC = threading.Lock()

def tache(r, m, k):
    s = PAS[k]; base = f'{S3}/gefs.{r:%Y%m%d}/{r:%H}/atmos'
    ua = f'{base}/pgrb2ap5/{MEMBRES[m]}.t{r:%H}z.pgrb2a.0p50.f{s:03d}'
    I = idx(ua); n = 0
    if I and m == 0 and s == 24: INV['pgrb2a'] = sorted({f'{k}:{q}' for _, k, q, _ in I})
    if I:
        voulus = [('apcp', 'APCP:surface'), ('t2m', 'TMP:2 m above ground'), ('t850', 'TMP:850 mb')] + ([('csnow', 'CSNOW:surface')] if s <= HPROB else [])
        for c, cl in voulus:
            v, quand = champ(ua, I, cl)
            if v is None: continue
            D[m, k, CH.index(c)] = v; n += 1
            if c == 'csnow': QUAND.setdefault(c, set()).add(re.sub(r'\d+', 'N', quand or ''))
            if c == 'apcp':
                q = re.match(r'(\d+)-(\d+) hour acc', quand or '')
                ACC[(m, k)] = int(q.group(1)) if q else s - 6
    if s <= HPROB:
        ub = f'{base}/pgrb2bp5/{MEMBRES[m]}.t{r:%H}z.pgrb2b.0p50.f{s:03d}'
        Ib = idx(ub)
        if Ib and m == 0 and s == 24: INV['pgrb2b'] = sorted({f'{k}:{q}' for _, k, q, _ in Ib})
        if Ib:
            v, _ = champ(ub, Ib, 'GUST:surface')
            if v is not None: D[m, k, CH.index('gust')] = v; n += 1
    return n

def main():
    r = dernier_run()
    if r is None: log_('aucun run complet trouvé' + (' (GEFS et CEPMMT, 00 ou 12 UTC)' if UNION else ' (GEFS)')); open('ens_rien', 'w').close(); sys.exit(0 if UNION else 1)
    run = r.strftime('%Y-%m-%dT%H:00:00Z')
    if run == DEJA:
        log_('rien de neuf', run); open('ens_rien', 'w').close(); return
    ecm = [f for f in FAM if f != 'gefs']
    log_('run', run, f'GEFS {NMEM} membres' + ''.join(f' + {EC.FAMILLES[f]} {NEC} membres' for f in ecm), f', +6 à +{HMAX} h')
    # CEPMMT : processus fils lancés d'abord (avant les fils de GEFS), téléchargements en même temps que ceux de GEFS
    LE = EC.lance(ecm, r, PAS, HPROB, LAN - .5 * np.arange(NY), LOW + .5 * np.arange(NX)) if ecm else None
    # volume : compté sur les réponses
    global get
    get0 = get
    def get(url, rng=None, essais=4):
        b = get0(url, rng, essais)
        if b:
            with VL: VOL[0] += len(b); VOL[1] += 1
        return b
    with ThreadPoolExecutor(48) as ex:
        n = sum(ex.map(lambda t: tache(r, *t), [(m, k) for k in range(len(PAS)) for m in range(NMEM)]))
    tdl = time.time() - T0
    log_(f'GEFS téléchargé : {n} champs, {VOL[1]} requêtes, {VOL[0] / 1e6:.0f} Mo en {tdl:.0f} s')
    log_('GEFS CSNOW publié comme :', sorted(QUAND.get('csnow', [])))
    for f_, L_ in INV.items(): log_(f'GEFS {f_} +24 h, champs publiés ({len(L_)}) :', ' ; '.join(L_))

    # pluie des 6 h à partir des cumuls publiés (6 h en général ; un cumul plus long est différencié)
    P6 = np.full((NT, len(PAS), NY, NX), np.nan, np.float32)
    for m in range(NMEM):
        C = {0: np.zeros((NY, NX), np.float32)}
        for k, s in enumerate(PAS):
            v = D[m, k, 0]; a = ACC.get((m, k))
            if a is not None and a in C and not np.isnan(v).all(): C[s] = C[a] + v
            if s in C and (s - 6) in C: P6[m, k] = np.maximum(0, C[s] - C[s - 6])
    fams = [dict(id='gefs', nom='GEFS', centre='NOAA', n=NMEM, debut=0)]
    vol = {'gefs': round(VOL[0] / 1e6)}
    if LE:
        R = EC.recolte(LE, log=log_); tdl = time.time() - T0; m0 = NMEM; garde = [*range(NMEM)]
        for f in ecm:
            X = R[f]; mq = X['manquants']; tot = NEC * len(PAS)
            if max(mq['t2m'], mq['t850'], mq['tp']) > .05 * tot:
                log_(f'::warning::{EC.FAMILLES[f]} laissé de côté : trop de messages manquants {mq}'); continue
            sl = slice(m0, m0 + NEC)
            D[sl, :, CH.index('t2m')] = X['t2m'] + 273.15; D[sl, :, CH.index('t850')] = X['t850'] + 273.15
            D[sl, :, CH.index('csnow')] = X['snow']; D[sl, :, CH.index('gust')] = X['gust']; P6[sl] = X['p6']
            fams.append(dict(id=f, nom=EC.FAMILLES[f], centre='ECMWF', n=NEC, debut=m0)); garde += [*range(m0, m0 + NEC)]
            vol[f] = round(X['stats']['octets'] / 1e6); m0 += NEC
        if len(fams) == 1:
            log_('::warning::aucun ensemble du CEPMMT utilisable : rien n\'est écrit (le site garde GEFS seul)'); open('ens_rien', 'w').close(); return
        # un ensemble écarté : ses membres sont retirés (les suivants remontent), les numéros de début suivent
        if len(garde) < NT:
            ig = np.array(garde); globals()['D'] = D[ig]; P6 = P6[ig]; d0 = 0
            for F_ in fams: F_['debut'] = d0; d0 += F_['n']
        log_(f'téléchargé en tout : {sum(vol.values())} Mo en {tdl:.0f} s ; par ensemble (Mo) {vol}')
    NM_ = D.shape[0]
    manq = {c: int(np.isnan(D[:, :len([s for s in PAS if s <= (HPROB if c in ('csnow', 'gust') else HMAX)]), i, 0, 0]).sum()) for i, c in enumerate(CH)}
    if UNION:
        manq['apcp'] = int(np.isnan(P6[:, :, 0, 0]).sum())   # CEPMMT : pluie des 6 h calculée directement (pas de cumul brut dans D)
        manq['gust'] -= sum(F_['n'] for F_ in fams if F_['id'] == 'aifs') * len([s for s in PAS if s <= HPROB])   # AIFS ENS ne publie pas de rafales
    log_('manquants (membre × échéance) :', manq, f'; {NM_} membres')

    os.makedirs(os.path.join(SORTIE, 'panache'), exist_ok=True)
    rendu(run, P6, manq, tdl, fams, vol)
    if UNION: fiab(r, P6, fams)
    if UNION:
        try: jours133(r, P6, fams)
        except Exception as e: log_('::warning::jours133.npz non écrit (la prévision des jours lointains garde alors le mélange des modèles) :', repr(e)[:200])

def jours133(r, P6, fams, de=96, a=294):
    """Les 133 scénarios, un par un, pour la prévision des jours lointains (branche essai, ens133.py ; Raph, 28/12) : température (0,1 °C), pluie des 6 h et part
    tombée en neige (0,1 mm) aux points de 0,5° de la France, de +96 à +294 h, et le relief de chaque ensemble (outils/relief_ens.json) pour ramener au lieu.
    Neige : connue jusqu'à +240 h (HPROB), « manquant » au-delà (le thermomètre mouillé au lieu décide seul)."""
    i0, i1 = int((LAN - PN) / .5), int((LAN - PS) / .5) + 1; j0, j1 = int((PW - LOW) / .5), int((PE - LOW) / .5) + 1
    ks = [k for k, s in enumerate(PAS) if de <= s <= a]; c = lambda X: np.where(np.isfinite(X), np.round(np.nan_to_num(X) * 10), -32768).astype('<i2')
    P = P6[:, ks][:, :, i0:i1, j0:j1]; T = D[:, ks, CH.index('t2m')][:, :, i0:i1, j0:j1] - 273.15; N = P * np.clip(D[:, ks, CH.index('csnow')][:, :, i0:i1, j0:j1], 0, 1)
    Z = json.load(open(os.path.join(ICI, 'relief_ens.json'))); fam = [F_['id'] for F_ in fams for _ in range(F_['n'])]
    np.savez_compressed(os.path.join(SORTIE, 'jours133.npz'), run=r.strftime('%Y-%m-%dT%H:00:00Z'), ech=np.array([PAS[k] for k in ks]), t=c(T), p=c(P), s=c(N), fam=np.array(fam),
                        relief=np.array([Z[x] for x in sorted(set(fam))], 'f4'), relief_fam=np.array(sorted(set(fam))), grille=np.array([PN, PW, .5, i1 - i0, j1 - j0], np.float64))
    log_(f'jours lointains : {len(fam)} scénarios, {len(ks)} échéances, jours133.npz', round(os.path.getsize(os.path.join(SORTIE, 'jours133.npz')) / 1e6, 1), 'Mo')

def fiab(r, P6, fams):
    """Ingrédients de la fiabilité de chaque jour UTC complet (4 pas de 6 h dont la fin tombe dans ]J 00 h, J+1 00 h]), sur la boîte 0,5° :
    part des membres GEFS (pg) et du CEPMMT (pe) avec plus de 1 mm, écart type de T 2 m entre tous les membres (st, moyenne des 4 instants)."""
    g = [F_ for F_ in fams if F_['id'] == 'gefs']; e = [F_ for F_ in fams if F_['id'] != 'gefs']
    ig = np.r_[[*range(g[0]['debut'], g[0]['debut'] + g[0]['n'])]] if g else np.array([], int)
    ie = np.r_[[i for F_ in e for i in range(F_['debut'], F_['debut'] + F_['n'])]]
    jours = sorted({(r + dt.timedelta(hours=s - 1)).date() for s in PAS}); out = dict(dates=[], pg=[], pe=[], st=[])
    for J in jours:
        ks = [k for k, s in enumerate(PAS) if (r + dt.timedelta(hours=s - 1)).date() == J]
        if len(ks) < 4: continue
        P = P6[:, ks].sum(1); okp = ~np.isnan(P6[:, ks]).any(1); T = D[:, ks, CH.index('t2m')]
        pr = lambda I: np.where(okp[I].sum(0) > 0, (np.where(okp[I], P[I] >= 1, False)).sum(0) / np.maximum(okp[I].sum(0), 1) * 100, 255) if len(I) else np.full((NY, NX), 255.)
        st = np.nanstd(T, axis=0).mean(0)
        out['dates'].append(J.isoformat()); out['pg'].append(np.round(pr(ig)).astype(np.uint8)); out['pe'].append(np.round(pr(ie)).astype(np.uint8))
        out['st'].append(np.round(np.nan_to_num(st, nan=655.35) * 100).clip(0, 65535).astype(np.uint16))
    np.savez_compressed(os.path.join(SORTIE, 'fiab.npz'), run=r.strftime('%Y-%m-%dT%H:00:00Z'), dates=np.array(out['dates']), pg=np.array(out['pg']), pe=np.array(out['pe']),
                        st=np.array(out['st']), grille=np.array([LAN, LOW, .5, NY, NX], np.float64), n=np.array([g[0]['n'] if g else 0, sum(F_['n'] for F_ in e)]))
    log_(f'fiabilité : {len(out["dates"])} jours ({out["dates"][0] if out["dates"] else "-"} au {out["dates"][-1] if out["dates"] else "-"}), fiab.npz')

# ---------------- rendu (géométrie de cartes_modeles_rendu.py) ----------------
LO0, LO1, LA0, LA1 = -7.8, 12.2, 38.4, 54.8
my = lambda la: degrees(log(tan(pi / 4 + radians(la) / 2)))
iy = lambda y: degrees(2 * atan(exp(radians(y))) - pi / 2)
W = 1620; SC = W / (LO1 - LO0); H = int(round((my(LA1) - my(LA0)) * SC)); WI, HI = 1080, 1303
CMM = lambda t: np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1, .75, .6])   # cm de neige par mm d'eau selon T 2 m
# probabilité : paliers de 10 % (transparent sous 10 %), même palette pour les trois cartes
PPAL = [(10, (47, 94, 170)), (20, (46, 132, 214)), (30, (47, 178, 222)), (40, (60, 204, 170)), (50, (110, 214, 100)), (60, (196, 222, 76)),
        (70, (246, 208, 70)), (80, (246, 156, 60)), (90, (236, 88, 60)), (100, (200, 40, 110))]
CARTES = {'pluie': ('ppluie', [1, 10, 30]), 'neige': ('pneige', [1, 5, 15]), 'rafales': ('praf', [50, 70, 100])}

def fond():
    T = np.asarray(Image.open(os.path.join(ICI, 'cartes_modeles_terre.png')).convert('L').resize((WI, HI), Image.BILINEAR), np.float32) / 255
    T = T[..., None]; return np.array([27, 43, 56], np.float32) * T + np.array([9, 22, 33], np.float32) * (1 - T)

def axes():
    lon = LO0 + (np.arange(WI) + .5) / SC * W / WI
    lat = np.array([iy(my(LA1) - (i + .5) / SC * H / HI) for i in range(HI)])
    return lon, lat

def interp(Z, lon, lat):
    """Z sur la boîte 0,5° (nord en haut) -> valeurs aux longitudes lon et latitudes lat (grille), bilinéaire."""
    jj = (np.asarray(lon) - LOW) / .5; ii = (LAN - np.asarray(lat)) / .5
    I, J = np.meshgrid(ii, jj, indexing='ij')
    return map_coordinates(np.nan_to_num(Z), [I, J], order=1, mode='nearest')

def rendu(run, P6, manq, tdl, fams=None, vol=None):
    t1 = time.time(); FOND = fond(); lon, lat = axes()
    LV = np.arange(LA1, LA0 - 1e-6, -.25); OV = np.arange(LO0, LO1 + 1e-6, .25)
    ECH = list(range(24, min(HPROB, HMAX) + 1, 12))
    kk = lambda s: PAS.index(s)
    seuils = np.array([p for p, _ in PPAL], np.float32); cols = np.array([c for _, c in PPAL], np.float32)
    cartes = []
    for nom, (pre, S) in CARTES.items():
        for s in S: cartes.append(f'{pre}{s}')
    for T in ECH:
        ks = [kk(s) for s in range(T - 18, T + 1, 6)]
        pl = P6[:, ks]                                                # [m][4][y][x] mm
        pluie = np.nansum(pl, 1)
        ok_p = ~np.isnan(pl).any(1)
        cs = D[:, ks, 1]; t2 = D[:, ks, 2] - 273.15
        nei = np.nansum(pl * np.clip(cs, 0, 1) * CMM(t2), 1)   # cm : pluie des 6 h × part de neige (CSNOW) × rapport neige/eau selon T 2 m
        ok_n = ok_p & ~np.isnan(cs).any(1) & ~np.isnan(t2).any(1)
        g = D[:, ks, 4] * 3.6; raf = np.nanmax(np.where(np.isnan(g), -1, g), 1)
        ok_g = ~np.isnan(g).all(1)
        for nom, (X, ok) in {'pluie': (pluie, ok_p), 'neige': (nei, ok_n), 'rafales': (raf, ok_g)}.items():
            pre, S = CARTES[nom]; nok = ok.sum(0).astype(np.float32)
            Pr = [np.where(nok > 0, (np.where(ok, X >= s, False).sum(0)) / np.maximum(nok, 1) * 100, np.nan) for s in S]
            Xm = np.where(ok, X, np.nan)
            moy = np.nanmean(Xm, 0); mx = np.nanmax(Xm, 0)
            fac = 1 if nom == 'rafales' else 10
            st = [interp(z, OV, LV) for z in Pr] + [interp(moy, OV, LV) * fac, interp(mx, OV, LV) * fac]
            np.stack([np.round(z) for z in st]).astype('<i2').tofile(os.path.join(SORTIE, f'val_{pre}_h{T:02d}.bin'))
            for s, z in zip(S, Pr):
                F = interp(z, lon, lat)
                c = np.clip(np.searchsorted(seuils, F, side='right') - 1, -1, len(PPAL) - 1)
                a = (c >= 0).astype(np.float32)[..., None] * .86
                rgb = cols[np.clip(c, 0, None)]
                img = FOND * (1 - a) + rgb * a
                Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(os.path.join(SORTIE, f'{pre}{s}_h{T:02d}.webp'), 'WEBP', quality=74, method=6)
    log_(f'cartes : {len(cartes)} × {len(ECH)} images')
    # panaches
    i0, i1 = int((LAN - PN) / .5), int((LAN - PS) / .5); j0, j1 = int((PW - LOW) / .5), int((PE - LOW) / .5)
    T85 = np.round((D[:, :, 3] - 273.15) * 10); T2 = np.round((D[:, :, 2] - 273.15) * 10); PP = np.round(P6 * 10)
    SN = np.round(P6 * np.clip(D[:, :, 1], 0, 1) * 10)   # neige des 6 h (NaN au-delà de +240 h ou sans CSNOW / sf : « manquant »)
    MQ = -32768
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            a = np.stack([T85[:, :, i, j], T2[:, :, i, j], PP[:, :, i, j], SN[:, :, i, j]])
            np.where(np.isnan(a), MQ, a).astype('<i2').tofile(os.path.join(SORTIE, 'panache', f'{i - i0}_{j - j0}.bin'))
    npts = (i1 - i0 + 1) * (j1 - j0 + 1)
    log_(f'panaches : {npts} points')
    NM_ = D.shape[0]; fams = fams or [dict(id='gefs', nom='GEFS', centre='NOAA', n=NM_, debut=0)]
    ix = {'modele': ' + '.join(F_['nom'] for F_ in fams) + f', {NM_} membres' if UNION else f'GEFS {NM_} membres', 'mod': 'ens' if UNION else 'gefs', 'run': run, 'echeances': ECH, 'pas': [24] * len(ECH), 'cartes': cartes,
          'W': W, 'H': H, 'image': [WI, HI], 'fenetre': [LO0, LO1, LA0, LA1],
          'valeurs': {'pas': .25, 'nlat': len(LV), 'nlon': len(OV)},
          'ens': {'membres': NM_, 'fenetre_h': 24,
                  # membres comptés par carte (AIFS ENS n'a pas de rafales) ; familles : ensembles réunis, dans l'ordre des membres (chacun commence par son contrôle)
                  'membres_carte': {k: sum(F_['n'] for F_ in fams if k != 'rafales' or F_['id'] != 'aifs') for k in CARTES},
                  'familles': fams, 'seuils': {k: v[1] for k, v in CARTES.items()}, 'prefixes': {k: v[0] for k, v in CARTES.items()},
                  'paliers': [p for p, _ in PPAL], 'couleurs': ['#%02X%02X%02X' % c for _, c in PPAL], 'manquants': manq,
                  'champs_val': ['P seuil 1 (%)', 'P seuil 2 (%)', 'P seuil 3 (%)', 'moyenne', 'maximum'], 'val_fac': {'pluie': 10, 'neige': 10, 'rafales': 1}},
          'panache': {'pas': .5, 'nord': PN, 'ouest': PW, 'ny': i1 - i0 + 1, 'nx': j1 - j0 + 1, 'echeances': PAS, 'membres': NM_, 'controle': 0, 'controles': [F_['debut'] for F_ in fams],
                      'champs': ['t850', 't2m', 'pluie6h', 'neige6h'], 'echelle': .1, 'manquant': MQ,
                      'neige6h': {F_['id']: ('CSNOW ' + '/'.join(sorted(QUAND.get('csnow', []))) if F_['id'] == 'gefs' else 'sf/tp') for F_ in fams}},
          'source': 'NOAA/NCEP GEFS (ensemble du GFS), 31 membres, 0,5°' + ('' if len(fams) == 1 else ' ; ' + ' et '.join(f"CEPMMT (ECMWF) {F_['nom']}, {F_['n']} membres, 0,25° (pris tous les 0,5°)" for F_ in fams[1:])),
          'licence': 'Domaine public (NOAA)' + ('' if len(fams) == 1 else ' ; CC BY 4.0, source : ECMWF, données modifiées'), 'res': '0,5° (≈ 50 km)',
          'duree': {'telechargement_s': round(tdl), 'calcul_s': round(time.time() - t1)}, **({'volume_mo': vol} if vol else {})}
    json.dump(ix, open(os.path.join(SORTIE, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    tot = sum(os.path.getsize(os.path.join(d, f)) for d, _, F in os.walk(SORTIE) for f in F)
    log_(f'rendu en {time.time() - t1:.0f} s ; sortie {tot / 1e6:.1f} Mo')

if __name__ == '__main__':
    main()
