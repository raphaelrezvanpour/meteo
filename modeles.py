"""Autres modèles, pour mélanger les prévisions aux points (villes, communes, sommets).
- ARPEGE 0,1° (Météo-France, Licence Ouverte 2.0) : horaire jusqu'à 96 h
- GFS 0,5° (NOAA, domaine public) : toutes les 3 h jusqu'à 240 h
- GEFS 0,5° moyenne et dispersion (NOAA, domaine public) : toutes les 6 h, pour les tendances jusqu'à 14 jours
- ICON-CH2 2 km (MeteoSwiss, via les données ouvertes d'Open-Meteo, CC BY 4.0) : mélange des jours de J+2 à J+4 (ich2.py ; ICH2=0 le coupe)
- relief de chaque modèle, pour ramener les températures à la même altitude (celle d'AROME)
Chaque source est facultative : en cas d'échec elle renvoie None et le mélange se fait sans elle."""
import datetime as dt, io, json, os, re, time, numpy as np, requests, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates
import collecte as C

UTC = dt.timezone.utc
# ---------- mémoire (19/12) : les jours sont des listes Python (lieux x pas), un réel y coûte 32 octets ; 93 311 lieux (villages et lieux-dits) x 68 pas
# x une vingtaine de champs = 4 à 6 Go, doublés le temps de densifie3 : le mélange était tué (code 143). Les valeurs égales (arrondies : peu de valeurs
# différentes) pointent vers un seul objet : 8 octets au lieu de 32, mêmes nombres, même JSON. 0.0 et -0.0, réels et entiers jamais confondus.
import math
_PF, _PI, _PMAX, _Z0, _ZN = {}, {}, 300000, 0.0, -0.0   # au-delà de _PMAX valeurs distinctes (champ non arrondi), on ne garde plus de nouvelles valeurs
def partage(v):
    t = type(v)
    if t is float:
        if v == 0.: return _Z0 if math.copysign(1., v) > 0 else _ZN
        r = _PF.get(v)
        if r is not None: return r
        if v == v and len(_PF) < _PMAX: _PF[v] = v
        return v
    if t is int:
        r = _PI.get(v)
        if r is not None: return r
        if len(_PI) < _PMAX: _PI[v] = v
        return v
    return v
def _partage_liste(L):   # en place, listes imbriquées
    for i, x in enumerate(L):
        t = type(x)
        if t is list: _partage_liste(x)
        elif t is float or t is int: L[i] = partage(x)
    return L
def compacte(jours):
    """Partage les valeurs égales de toutes les listes des jours (en place, mêmes nombres)."""
    if not jours: return jours
    for v in jours.values():
        if type(v) is list: _partage_liste(v)
    return jours
def en4(x):   # mémoire (19/12) : tableau réel en 8 octets -> 4 octets (le reste inchangé)
    return x.astype('f4') if isinstance(x, np.ndarray) and x.dtype == np.float64 else x
def memoire(etape):   # mémoire du processus au journal : maintenant et au plus haut depuis le départ (Go)
    try:
        st = open('/proc/self/status').read(); g = lambda k: round(int(st.split(k + ':')[1].split()[0]) / 1e6, 2)
        mi = open('/proc/meminfo').read(); d = lambda k: round(int(mi.split(k + ':')[1].split()[0]) / 1e6, 1)
        print(f'mémoire ({etape}) : {g("VmRSS")} Go, au plus haut {g("VmHWM")} Go ; machine : {d("MemAvailable")} Go libres, échange utilisé {round(d("SwapTotal") - d("SwapFree"), 1)} Go', flush=True)
    except Exception: pass
NEB_AROME = NEB_MIX = JN_IFS = JN_MIX = JN_T = REF = FOUR = None   # REF : indice du point de référence (Grenoble) pour le journal   # nuages aux points avant / après mélange (repris par la page montagne)
def heure(s): return dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
def iso(d): return d.strftime('%Y-%m-%dT%H:00:00Z')
def pct(v):   # nébulosité en % (certaines sources la donnent de 0 à 1)
    v = np.asarray(v, 'f4'); return np.clip(v * 100 if np.nanmax(v) <= 1.01 else v, 0, 100)
def wmed(V, W):
    """Médiane pondérée, point par point. V : modèles x points (NaN = pas de valeur), W : poids des modèles.
    Contrairement à une moyenne, elle ne fabrique pas un ciel « moyen » : elle retient l'avis de la majorité (pondérée) des modèles.
    Égalité parfaite (moitié contre moitié) : moyenne des deux avis du milieu."""
    V = np.asarray(V, 'f4'); W = np.where(np.isfinite(V), np.asarray(W, 'f4')[:, None], 0); o = np.argsort(np.where(np.isfinite(V), V, np.inf), axis=0)
    Vs, Ws = np.take_along_axis(V, o, 0), np.take_along_axis(W, o, 0); c = np.cumsum(Ws, 0); half = c[-1] / 2
    i = np.argmax(c >= half - 1e-6, axis=0); j = np.minimum(i + 1, len(V) - 1); a = Vs[i, np.arange(V.shape[1])]; b = Vs[j, np.arange(V.shape[1])]
    egal = (np.abs(c[i, np.arange(V.shape[1])] - half) < 1e-6) & np.isfinite(b)
    return np.where(c[-1] > 0, np.where(egal, (a + b) / 2, a), np.nan)
def avis(V, W, seuil=50, bas=.3, haut=.6):
    """Nébulosité retenue d'après les modèles. p = part (pondérée) des modèles qui voient des nuages (>= seuil %).
    Avis net (p < 0,3 ou p >= 0,6) : médiane pondérée, on suit le camp majoritaire. Avis partagé (entre les deux) : on ne tranche pas,
    on prend le milieu entre les deux camps (ex. 0 % et 85 % -> 42 %), soit des éclaircies : le risque de nuages est affiché."""
    V = np.asarray(V, 'f4'); W = np.asarray(W, 'f4'); ok = np.isfinite(V); Wm = np.where(ok, W[:, None], 0); vu = ok & (V >= seuil)
    p = (Wm * vu).sum(0) / np.maximum(Wm.sum(0), 1e-6); med = wmed(V, W)
    nu, cl_ = wmed(np.where(vu, V, np.nan), W), wmed(np.where(ok & ~vu, V, np.nan), W)
    return np.where((p >= bas) & (p < haut) & np.isfinite(nu) & np.isfinite(cl_), (nu + cl_) / 2, med)
def mondial(v, la, lo, pas):   # grille mondiale régulière, latitude 90 -> -90, longitude 0 -> 360
    return map_coordinates(np.nan_to_num(v), [(90 - la) / pas, (lo % 360) / pas], order=1, mode='grid-wrap')

# ---------------- AROME : relief du modèle
def relief_arome(run, la, lo):
    return C.en(C.oro_arome(run), la, lo)   # relief d'un run précédent si celui du run manque (voir collecte.oro_arome)

# ---------------- ARPEGE 0,1°
GA = ['000H012H', '013H024H', '025H036H', '037H048H', '049H060H', '061H072H', '073H084H', '085H096H']
def arpege(la, lo):
    # run : le plus récent COMPLET (paquet 085H096H publié), en partant du cycle en cours (sondes.arpege, 18/12). Avant : seulement les runs d'au moins
    # 4 h (now − 4 h) et complets jusqu'à 48 h : le run de 12 UTC, complet vers 15 h 16 UTC, n'était jamais pris avant 16 h (collecte de 15 h 48 du 18/12)
    import sondes
    t0 = time.time(); r = sondes.arpege()
    if r is None: print('ARPEGE : aucun run complet', flush=True); return None
    run = iso(r)
    R0 = heure(run); out = {k: {} for k in ('t', 'tp', 'sn', 'g', 'w', 'cl', 'cm', 'ch')}; NEB = {'lcc': 'cl', 'mcc': 'cm', 'hcc': 'ch'}; sp2 = False
    for gr in GA:
        p = f'{run}/arpege/01/SP1/arpege__01__SP1__{gr}__{run}.grib2'
        if not C.existe(p): break
        f = C.telecharge(p); o = C.lire(f, {'2t': 't', 'tp': 'tp', 'tsnowp': 'sn', 'max_i10fg': 'g', '10si': 'w', **NEB})
        for (k, h), v in o.items(): out[k][h] = C.en(v, la, lo)
        try: os.remove(f)
        except Exception: pass
        if gr == GA[0] and not out['cl']: sp2 = True   # nuages absents de SP1 : on les prend dans SP2
        if sp2:
            try:
                f = C.telecharge(f'{run}/arpege/01/SP2/arpege__01__SP2__{gr}__{run}.grib2')
                for (k, h), v in C.lire(f, NEB).items(): out[k][h] = C.en(v, la, lo)
                os.remove(f)
            except Exception as e: print('ARPEGE nuages', gr, 'indisponibles', repr(e)[:100], flush=True)
    try:
        o = C.lire(C.telecharge(f'{run}/arpege/01/SP2/arpege__01__SP2__000H012H__{run}.grib2'), {'h': 'oro'}); oro = C.en(next(iter(o.values())), la, lo)
    except Exception as e: print('ARPEGE relief indisponible', repr(e)[:100], flush=True); oro = None
    H = sorted(out['t']); print('ARPEGE', run, 'jusqu’à', H[-1] if H else 0, 'h en', round(time.time() - t0), 's', flush=True)
    neb = {k: {h: pct(v) for h, v in out[k].items()} for k in ('cl', 'cm', 'ch')}; print('ARPEGE nuages :', len(neb['cl']), 'heures', '(SP2)' if sp2 else '', flush=True)
    # sn : neige totale (tsnowp, cumul depuis le début du run, mm d'eau), lue dans SP1 depuis toujours ; absente : pas de clé (pas de « 0 » trompeur)
    return dict(run=R0, oro=oro, h=H, t={h: out['t'][h] - 273.15 for h in H}, tp={h: out['tp'].get(h, 0) for h in H}, **({'sn': {h: out['sn'].get(h, 0) for h in H}} if len(out['sn']) >= .9 * len(H) else {}),
                g={h: out['g'].get(h, np.nan) * 3.6 for h in H}, w={h: out['w'].get(h, np.nan) * 3.6 for h in H}, **neb)

# ---------------- NOAA : GFS et GEFS par morceaux (index .idx + requêtes partielles)
def morceaux(url, voulu):
    """voulu : {nom: fonction(ligne idx) -> bool}. Renvoie {nom: champ 2D}."""
    for essai in range(4):
        try:
            L = requests.get(url + '.idx', timeout=60).text.splitlines(); off = [int(l.split(':')[1]) for l in L]; o = {}
            for nom, f in voulu.items():
                i = next((i for i, l in enumerate(L) if f(l)), None)
                if i is None: continue
                a, b = off[i], (off[i + 1] - 1 if i + 1 < len(off) else '')
                q = requests.get(url, headers={'Range': f'bytes={a}-{b}'}, timeout=90); assert q.status_code == 206
                g = ec.codes_new_from_message(q.content); nj, ni = ec.codes_get(g, 'Nj'), ec.codes_get(g, 'Ni'); o[nom] = ec.codes_get_values(g).reshape(nj, ni); ec.codes_release(g)
                m = re.search(r'(\d+)-(\d+) hour acc', L[i]); o['_' + nom] = (int(m.group(1)), int(m.group(2))) if m else None
            return o
        except Exception as e: err = e; time.sleep(4 * (essai + 1))
    raise RuntimeError(f'{url} {err!r}'[:200])

def gfs(la, lo, fin=384):
    t0 = time.time(); now = dt.datetime.now(UTC); B = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
    for i in range(6):
        d = now - dt.timedelta(hours=6 * i + 4); z = d.hour // 6 * 6; u = lambda s: f'{B}/gfs.{d:%Y%m%d}/{z:02d}/atmos/gfs.t{z:02d}z.pgrb2.0p50.f{s:03d}'
        if requests.head(u(fin) + '.idx', timeout=30).status_code == 200: break
    else: print('GFS : aucun run', flush=True); return None
    V = {'t': lambda l: ':TMP:2 m above ground:' in l and 'fcst' in l, 'p': lambda l: ':APCP:surface:' in l and 'hour acc' in l, 'g': lambda l: ':GUST:surface:' in l,
         'u': lambda l: ':UGRD:10 m above ground:' in l, 'v': lambda l: ':VGRD:10 m above ground:' in l, 'c': lambda l: ':TCDC:entire atmosphere:' in l,
         'cl': lambda l: ':LCDC:low cloud layer:' in l, 'cm': lambda l: ':MCDC:middle cloud layer:' in l, 'ch': lambda l: ':HCDC:high cloud layer:' in l,
         'hz': lambda l: ':HGT:highest tropospheric freezing level:' in l,   # iso 0 de GFS (m, au-dessus de la mer) : même définition que le nôtre ; facultatif
         'fz': lambda l: ':CPOFP:surface:' in l}   # part de précipitation gelée (%, à l'échéance ; -50 sans précipitation) : neige de GFS (fenêtre Scénarios) ; facultatif
    pas = list(range(3, 241, 3)) + list(range(243 if requests.head(u(243) + '.idx', timeout=30).status_code == 200 else 252, fin + 1, 3 if requests.head(u(243) + '.idx', timeout=30).status_code == 200 else 12))
    print('GFS : pas de', pas[-1] - pas[-2], 'h après 10 jours', flush=True)
    # pression au niveau de la mer et humidité à 2 m : seulement entre 96 et 300 h, pour les heures intermédiaires des jours 6 à 10 (densifie3, 22/12) ; facultatives
    V2 = {'pm': lambda l: ':PRMSL:mean sea level:' in l, 'rh': lambda l: ':RH:2 m above ground:' in l}
    def un(s):
        o = morceaux(u(s), {**V, **(V2 if 96 <= s <= 300 else {}), **({'z': lambda l: ':HGT:surface:' in l} if s == 3 else {})})
        return s, {k: (mondial(v, la, lo, .5) if not k.startswith('_') else v) for k, v in o.items()}
    with ThreadPoolExecutor(8) as ex: R = dict(ex.map(un, pas))
    cum = {0: np.zeros(len(la))}
    for s in pas:   # chaque fichier donne un cumul sur [a, b] : cumul(b) = cumul(a) + ce cumul
        a = (R[s].get('_p') or (s - 3, s))[0]; cum[s] = cum.get(a, cum[max(k for k in cum if k <= a)]) + np.clip(R[s].get('p', 0), 0, None)
    R0 = dt.datetime(d.year, d.month, d.day, z, tzinfo=UTC); print('GFS', iso(R0), 'jusqu’à', fin, 'h en', round(time.time() - t0), 's', flush=True)
    return dict(run=R0, oro=R[3].get('z'), h=pas, t={s: R[s]['t'] - 273.15 for s in pas}, tp={s: cum[s] for s in pas}, g={s: R[s].get('g', np.nan) * 3.6 for s in pas},
                w={s: np.hypot(R[s]['u'], R[s]['v']) * 3.6 for s in pas}, c={s: R[s].get('c', np.nan) for s in pas}, z0={s: R[s]['hz'] for s in pas if 'hz' in R[s]},
                fz={s: np.where((R[s]['fz'] >= 0) & (R[s]['fz'] <= 100), R[s]['fz'], np.nan) / 100 for s in pas if 'fz' in R[s]},
                a={s: np.degrees(np.arctan2(-R[s]['u'], -R[s]['v'])) % 360 for s in pas},   # direction d'où vient le vent (°)
                pm={s: R[s]['pm'] / 100 for s in pas if 'pm' in R[s]}, rh={s: np.clip(R[s]['rh'], 1, 100) for s in pas if 'rh' in R[s]},
                **{k: {s: pct(R[s][k]) for s in pas if k in R[s]} for k in ('cl', 'cm', 'ch')})

def gefs(la, lo, de=210, fin=384):
    """Run de contrôle de l'ensemble GEFS (une vraie prévision, pas lissée) et dispersion de l'ensemble (pour la confiance)."""
    t0 = time.time(); now = dt.datetime.now(UTC); B = 'https://noaa-gefs-pds.s3.amazonaws.com'
    for i in range(6):
        d = now - dt.timedelta(hours=6 * i + 6); z = d.hour // 6 * 6; u = lambda k, s: f'{B}/gefs.{d:%Y%m%d}/{z:02d}/atmos/pgrb2ap5/{k}.t{z:02d}z.pgrb2a.0p50.f{s:03d}'
        if requests.head(u('gec00', fin) + '.idx', timeout=30).status_code == 200: break
    else: print('GEFS : aucun run', flush=True); return None
    pas = list(range(de, fin + 1, 6)); V = {'t': lambda l: ':TMP:2 m above ground:' in l, 'p': lambda l: ':APCP:surface:' in l}
    # tolérance (19/12) : un fichier d'échéance incomplet chez la NOAA (gespr f354 du 19/12 00 UTC : IndexError à la lecture) faisait tomber TOUT
    # le GEFS, donc les tendances au-delà de 10 jours (mode dégradé). Dispersion illisible : échéance gardée sans dispersion (comme sans 't') ;
    # run de contrôle illisible : échéance sautée ; plus de 3 échéances sautées : GEFS indisponible comme avant.
    manques = []
    def un(s):
        try: c = morceaux(u('gec00', s), V); assert 't' in c, 'pas de température'
        except Exception as e: manques.append(f'f{s:03d} contrôle ({repr(e)[:80]})'); return s, None
        try: sp = morceaux(u('gespr', s), {'t': V['t']})
        except Exception as e: sp = {}; manques.append(f'f{s:03d} dispersion ({repr(e)[:80]})')
        return s, dict(t=mondial(c['t'], la, lo, .5), p=mondial(c['p'], la, lo, .5) if 'p' in c else np.zeros(len(la)), ts=mondial(sp['t'], la, lo, .5) if 't' in sp else np.full(len(la), np.nan))
    with ThreadPoolExecutor(8) as ex: R = {s: r for s, r in ex.map(un, pas) if r is not None}
    if manques: print('GEFS : échéances incomplètes chez la NOAA :', '; '.join(sorted(manques)), flush=True)
    if len(pas) - len(R) > 3: raise RuntimeError(f'GEFS : {len(pas) - len(R)} échéances du run de contrôle illisibles')
    pas = [s for s in pas if s in R]
    R0 = dt.datetime(d.year, d.month, d.day, z, tzinfo=UTC); print('GEFS contrôle', iso(R0), de, '->', fin, 'h en', round(time.time() - t0), 's', flush=True)
    return dict(run=R0, h=pas, t={s: R[s]['t'] - 273.15 for s in pas}, ts={s: R[s]['ts'] for s in pas}, p={s: R[s]['p'] for s in pas})

def gefs_dispersion(la, lo, de=6, fin=204):
    """Dispersion de l'ensemble GEFS (écart type de la température à 2 m entre ses 31 membres), pour les fourchettes des premiers jours."""
    t0 = time.time(); now = dt.datetime.now(UTC); B = 'https://noaa-gefs-pds.s3.amazonaws.com'
    for i in range(6):
        d = now - dt.timedelta(hours=6 * i + 6); z = d.hour // 6 * 6; u = lambda k, s: f'{B}/gefs.{d:%Y%m%d}/{z:02d}/atmos/pgrb2ap5/{k}.t{z:02d}z.pgrb2a.0p50.f{s:03d}'
        if requests.head(u('gespr', fin) + '.idx', timeout=30).status_code == 200: break
    else: print('GEFS dispersion : aucun run', flush=True); return None
    pas = list(range(de, fin + 1, 6))
    def un(s):
        sp = morceaux(u('gespr', s), {'t': lambda l: ':TMP:2 m above ground:' in l}); return s, (mondial(sp['t'], la, lo, .5) if 't' in sp else None)
    with ThreadPoolExecutor(8) as ex: R = {s: v for s, v in ex.map(un, pas) if v is not None}
    R0 = dt.datetime(d.year, d.month, d.day, z, tzinfo=UTC); print('GEFS dispersion', iso(R0), de, '->', fin, 'h :', len(R), 'pas en', round(time.time() - t0), 's', flush=True)
    return dict(run=R0, T=[R0 + dt.timedelta(hours=s) for s in sorted(R)], ts=[R[s] for s in sorted(R)]) if R else None

# ---------------- ICON-EU (DWD, CC BY 4.0) : nouvelle arborescence v1, grille native (icosaèdre) -> point le plus proche
DW = 'https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p'
# ICON-EU, 18/12 : la partie a dépassé son budget de 9 min à 15 h 48 UTC (run de 06 UTC, ~1 000 fichiers entiers chez le DWD, une connexion TLS neuve
# par fichier, pendant que le DWD publiait le run de 12 UTC : 85 à 134 s d'habitude, 222 à 443 s certains passages, plus de 9 min ce jour-là). Essai du
# 18/12 (outils/fraicheur_mesure.py vitesse) : 120 fichiers en 13,5 s avec une connexion par fichier, 2,2 s avec une session gardée. Donc :
#  - session HTTP gardée (sondes.session : connexions réutilisées, 32 au plus) et délais plus courts (connexion 15 s, lecture 60 s) ;
#  - run : le plus récent COMPLET (T_2M à +120 h), en partant du cycle en cours (sondes.icon ; avant : runs d'au moins 4 h seulement) ;
#  - budget interne ICON_BUDGET (s, défaut 390) : les champs facultatifs (nuages, iso 0, neige) sont sautés s'il est dépassé, plutôt que de perdre
#    toute la partie (reprise du passage précédent, plus vieille) ; la partie est alors « incomplète » (pas gardée en cache) mais utilisée.
ICON_BUDGET = float(os.environ.get('ICON_BUDGET', 390))
# ICON-EU, 19/12 : partie arrêtée par son budget de 9 min à 03 h 37 et 15 h 22 UTC SANS UNE LIGNE au journal (bloquée dans la première étape :
# température, pluie, vent, 463 fichiers ~440 Mo ; d'habitude 10 à 90 s). Sonde du 19/12 à 16 h 28 UTC (outils/sonde_icon.py) : tous les champs du run
# sont déposés à la même minute que T_2M +120 h (la sonde de run n'est pas en cause), mais le DWD ne servait plus que 1,2 Mo/s (3,5 au début, en baisse
# continue ; fichier médian 4,9 s, le plus lent 76 s) : 378 s pour la seule première étape, 21 s à 15 h 58. Donc, sans changer les données lues :
#  - ICON_LIMITE (s, défaut 470, sous les 9 min de la tâche) : au-delà, la première étape s'arrête PROPREMENT (tâches en attente annulées, message
#    clair au journal : fichiers lus, débit), et les champs facultatifs en cours sont abandonnés au lieu de faire tuer toute la partie ;
#  - ICON_FICHIER_MAX (s, défaut 45) : un fichier qui traîne plus longtemps est coupé et redemandé sur une connexion neuve ;
#  - progression de la première étape au journal (tous les ~10 %), pour savoir où part le temps la prochaine fois ;
#  - ICON_FILS (défaut 12, comme avant) : nombre de téléchargements simultanés de la première étape.
ICON_LIMITE = float(os.environ.get('ICON_LIMITE', 470))
ICON_FICHIER_MAX = float(os.environ.get('ICON_FICHIER_MAX', 45))
ICON_FILS = int(os.environ.get('ICON_FILS', 12))
class IconTropLent(RuntimeError): pass
def icon_carte(f, L, fils, arret, suivi=None):
    """[f(x) for x in L] avec fils fils ; à la première erreur, les tâches pas commencées sont annulées et arret est posé (les fichiers en cours
    s'arrêtent au bloc suivant), puis l'erreur remonte. suivi(n) : appelé après chaque tâche finie (progression)."""
    import threading; ex = ThreadPoolExecutor(fils); n = [0]; v = threading.Lock()
    def g(x):
        r = f(x)
        with v: n[0] += 1; k = n[0]
        if suivi: suivi(k)
        return r
    F = [ex.submit(g, x) for x in L]
    try: R = [x.result() for x in F]
    except BaseException: arret.set(); ex.shutdown(wait=True, cancel_futures=True); raise
    ex.shutdown(); return R
def icon_eu(la, lo):
    t0 = time.time(); from scipy.spatial import cKDTree; import sondes, threading
    r0 = sondes.icon()
    if r0 is None: print('ICON-EU : aucun run complet', flush=True); return None
    run = f'{r0:%Y-%m-%dT%H}:00'; S_ = sondes.session(); reste = lambda: ICON_BUDGET - (time.time() - t0)
    limite = lambda: ICON_LIMITE - (time.time() - t0); lu = [0]; vl = threading.Lock(); A1 = threading.Event()   # A1 : arrêt de la première étape
    def champ(p, h, a=None):
        a = a or A1; err = None
        for essai in range(4):
            if a.is_set() or limite() <= 0: break
            try:
                t1 = time.time(); B = bytearray()
                with S_.get(f'{DW}/{p}/r/{run}/s/PT{h:03d}H00M.grib2', timeout=(15, 60), stream=True) as q:
                    q.raise_for_status()
                    for b in q.iter_content(1 << 16):
                        B += b
                        if a.is_set(): raise IconTropLent('arrêt demandé')
                        if time.time() - t1 > ICON_FICHIER_MAX: raise TimeoutError(f'fichier coupé après {ICON_FICHIER_MAX:.0f} s ({len(B) >> 10} Ko reçus)')
                with vl: lu[0] += len(B)
                g = ec.codes_new_from_message(bytes(B))
                v = ec.codes_get_values(g).astype('f4'); typ = ec.codes_get(g, 'gridType'); ec.codes_release(g); return v, typ
            except IconTropLent: break
            except Exception as e:
                err = e
                if a.wait(min(3 * (essai + 1), max(0., limite()))): break
        if a.is_set() or limite() <= 0: raise IconTropLent(f'ICON-EU {p} {h} : limite de {ICON_LIMITE:.0f} s atteinte' + (f' ({err!r})' if err else ''))
        raise RuntimeError(f'ICON-EU {p} {h} {err!r}'[:160])
    def facultatif(nom):   # assez de temps pour un champ facultatif ? (sinon : sauté, dit dans le journal)
        if reste() > 0: return True
        print(f'ICON-EU {nom} : sauté (budget interne de {ICON_BUDGET:.0f} s dépassé : {time.time() - t0:.0f} s)', flush=True); return False
    v, typ = champ('T_2M', 0)
    if typ == 'unstructured_grid':
        cla, _ = champ('CLAT', 0); clo, _ = champ('CLON', 0); cl = np.radians(cla)
        X = lambda a, o: np.c_[np.cos(np.radians(a)) * np.cos(np.radians(o)), np.cos(np.radians(a)) * np.sin(np.radians(o)), np.sin(np.radians(a))]
        _, idx = cKDTree(X(cla, clo)).query(X(la, lo)); pt = lambda v: v[idx]
    else: raise RuntimeError('ICON-EU grille ' + typ)
    pas = list(range(1, 79)) + list(range(81, 121, 3))
    if os.environ.get('HEURES'): pas = [h for h in pas if h <= int(os.environ['HEURES']) + 6]   # mode rapide
    try: oro = pt(champ('HSURF', 0)[0])   # relief : un fichier, lu avant les champs facultatifs (une limite atteinte là ne le fait plus perdre)
    except Exception: oro = None
    def un(h): return h, {k: pt(champ(p, h)[0]) for k, p in (('t', 'T_2M'), ('tp', 'TOT_PREC'), ('g', 'VMAX_10M'), ('u', 'U_10M'), ('v', 'V_10M'))}
    pal = sorted({max(1, round(len(pas) * i / 10)) for i in range(1, 10)})
    def suivi(k):
        if k in pal: d = time.time() - t0; print(f'ICON-EU {run} : {k}/{len(pas)} échéances en {d:.0f} s ({lu[0] / 1e6:.0f} Mo, {lu[0] / 1e6 / max(d, 1e-3):.1f} Mo/s)', flush=True)
    try: R = dict(icon_carte(un, pas, ICON_FILS, A1, suivi))
    except IconTropLent as e:
        d = time.time() - t0
        raise IconTropLent(f'ICON-EU {run} : DWD trop lent, première étape arrêtée à {d:.0f} s ({lu[0] / 1e6:.0f} Mo lus, {lu[0] / 1e6 / max(d, 1e-3):.1f} Mo/s) : {e}'[:300]) from None
    print('ICON-EU', run, ': température, pluie, vent en', round(time.time() - t0), 's', flush=True)
    neb = {'cl': {}, 'cm': {}, 'ch': {}}
    try:
        if not facultatif('nuages'): raise RuntimeError('budget')
        hn = [h for h in pas if h <= 72]; a = threading.Event()
        def nb(h): return h, {k: pct(pt(champ(p, h, a)[0])) for k, p in (('cl', 'CLCL'), ('cm', 'CLCM'), ('ch', 'CLCH'))}
        for h, d in icon_carte(nb, hn, 10, a):
            for k in d: neb[k][h] = d[k]
        print('ICON-EU nuages :', len(neb['cl']), 'heures', flush=True)
    except Exception as e: print('ICON-EU nuages indisponibles :', repr(e)[:150], flush=True); neb = {}
    z0 = {}   # iso 0 d'ICON-EU (HZEROCL, m au-dessus de la mer, cherché depuis le haut : même définition que le nôtre) ; facultatif ; « pas de 0 °C » -> NaN
    if os.environ.get('ISO0_MELANGE', '1') != '0' and facultatif('iso 0'):
        try:
            a = threading.Event()
            def hz(h): v = pt(champ('HZEROCL', h, a)[0]).astype('f4'); return h, np.where((v > -500) & (v < 9000), v, np.nan)
            z0 = dict(icon_carte(hz, [h for h in pas if h >= 24], 10, a))
            print('ICON-EU iso 0 :', len(z0), 'échéances', flush=True)
        except Exception as e: print('ICON-EU iso 0 indisponible :', repr(e)[:150], flush=True); z0 = {}
    sn = {}   # neige d'ICON-EU (SNOW_GSP + SNOW_CON : neige de grande échelle et convective, cumul depuis le début du run, mm d'eau), comme TOT_PREC ; facultatif
    if os.environ.get('NEIGE_ICON', '1') != '0' and facultatif('neige'):
        try:
            a = threading.Event()
            def nz(h): return h, pt(champ('SNOW_GSP', h, a)[0]) + pt(champ('SNOW_CON', h, a)[0])
            sn = dict(icon_carte(nz, [h for h in pas if h >= 6], 10, a))
            print('ICON-EU neige :', len(sn), 'échéances', flush=True)
        except Exception as e: print('ICON-EU neige indisponible :', repr(e)[:150], flush=True); sn = {}
    R0 = dt.datetime.fromisoformat(run + ':00+00:00'); print('ICON-EU', run, 'jusqu’à 120 h en', round(time.time() - t0), 's', f'({lu[0] / 1e6:.0f} Mo)', flush=True)
    return dict(run=R0, oro=oro, h=pas, t={h: R[h]['t'] - 273.15 for h in pas}, tp={h: R[h]['tp'] for h in pas}, g={h: R[h]['g'] * 3.6 for h in pas}, w={h: np.hypot(R[h]['u'], R[h]['v']) * 3.6 for h in pas}, z0=z0, **neb, **({'sn': sn} if sn else {}))

def relief_ifs(run_ifs, la, lo):
    d = heure(run_ifs); B = 'https://storage.googleapis.com/ecmwf-open-data';   # copie Google (19/12 : data.ecmwf.int coupe les machines GitHub)
    u = f'{B}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d%H}0000-0h-oper-fc'
    for l in requests.get(u + '.index', timeout=60).text.splitlines():
        e = json.loads(l)
        if e['param'] == 'z' and e['levtype'] == 'sfc':
            q = requests.get(u + '.grib2', headers={'Range': f"bytes={e['_offset']}-{e['_offset'] + e['_length'] - 1}"}, timeout=60)
            g = ec.codes_new_from_message(q.content); v = ec.codes_get_values(g).reshape(721, 1440) / 9.80665; ec.codes_release(g)
            return map_coordinates(v, [(90 - la) / .25, ((lo + 180) % 360) / .25], order=1, mode='grid-wrap')

# ---------------- le mélange
ZA = None
GR = .0065   # baisse de température avec l'altitude, °C par mètre (standard : secours, et pour passer d'un modèle à l'autre)
def gr(S, h, ix):
    """Gradient vertical local d'AROME (même convention que GR) à l'heure h (indice) pour les points ix ; GR à défaut."""
    G = S.get('gam') or []
    return -np.asarray(G[h], 'f8')[ix] if h < len(G) else GR
# poids de départ (étude sur 61 jours, 100 stations : ARPEGE trop froid d'environ 0,5 °C, AROME le meilleur jusqu'à 24 h, ICON ensuite) ; le vent garde les anciens poids
POIDS_FIXES = dict(h_t=dict(aro=.65, arp=.1, icon=.25), h_t2=dict(aro=.5, arp=.1, icon=.4), h_w=dict(aro=.5, arp=.25, icon=.25), j_t=dict(ifs=.3, arp=.15, icon=.4, gfs=.15))
# ---------------- réglages validés par Raph le 16/12 (étude ensembles : outils/etude_ens.py, branche etude-ens ; les fonctions ci-dessous y sont recopiées
# telles quelles pour la comparaison avant / après, à garder identiques)
# 1) la médiane des 31 scénarios GEFS (maxi, mini et pluie du jour) entre dans notre prévision des jours, selon l'échéance (J+k : jour UTC = date du run
#    du mélange + k jours, comme dans l'étude) : 0 jusqu'à J+4, 20 % à J+5, 40 % à J+6 et J+7, 50 % dès J+8. Médiane et non moyenne : la moyenne
#    étale la pluie (pluie oui / non moins juste), la médiane non. Données : ens.py (partie « ens », déjà téléchargée pour la fiabilité).
GLISSE_ENS = dict(tx=((5., 6., 7., 9.), (0., .3, .3, .5)), tn=((4., 5.), (0., .2)), rr=((4., 5., 6., 7.), (0., .6, .6, .7)))   # poids par grandeur (étude --nouveau du 16/12, validés jour par jour) : maxi 30 % à J+6-J+7, 40 % à J+8, 50 % dès J+9 (baissé le 16/12 au soir : après correction des biais, 50 % dégradait un peu le maxi à J+6-J+7), mini 20 % dès J+5, pluie 60 % à J+5-J+6 puis 70 % dès J+7
# 2) ICON-EU pèse plus sur la température de l'après-midi, donc sur le maxi (seul, il fait mieux que le mélange : 1,01 °C contre 1,16 à J+1 sur 30 jours) :
#    sa part passe à ICON_MAXI aux pas de 12 et 15 h UTC (moitié du changement à 9 et 18 h, rien la nuit : le mini ne bouge pas), les autres modèles
#    réduits d'autant ; jusqu'à 120 h, là où ICON-EU existe. La valeur sort de l'étude (tableau « Meilleur poids ICON-EU », validé jour par jour).
ICON_MAXI = .6   # étude --nouveau du 16/12 : gain net 0,03 à 0,06 °C sur le maxi jusqu'à J+4 (faible une fois les biais corrigés, mais jamais nuisible)
def poids_ens(l, g=None):
    """Poids (0-1) de la médiane GEFS à l'échéance l (jours) pour la grandeur g ('tx' maxi, 'tn' mini, 'rr' pluie) ; sans g : le plus grand des trois."""
    if g is None: return max(poids_ens(l, k) for k in ('tx', 'tn', 'rr'))
    e, w = GLISSE_ENS[g]
    return 0. if l <= e[0] else float(np.interp(l, e, w))
def poids_ens3(l):
    """(maxi, mini, pluie) : poids de la médiane GEFS à l'échéance l (jours), pour glisse."""
    return tuple(poids_ens(l, g) for g in ('tx', 'tn', 'rr'))
def part_apres_midi(T):
    """0 la nuit, 1 de 12 à 15 h UTC (le maxi), entre deux de 9 à 12 h et de 15 à 18 h ; T : instant (datetime UTC)."""
    return float(np.interp(T.hour + T.minute / 60, (6., 9., 12., 15., 18., 21.), (0., .5, 1., 1., .5, 0.)))
def poids_maxi(P, a, x=None):
    """Poids {modèle: poids} de la température pour un pas : ceux de P, avec la part d'ICON-EU portée à x (ICON_MAXI) en proportion de a (part_apres_midi)."""
    x = ICON_MAXI if x is None else x
    if not a or 'icon' not in P: return dict(P)
    pi = np.asarray(P['icon'], 'f8'); xi = np.maximum(pi, x); f = (1 - xi) / np.maximum(1 - pi, 1e-9)
    return {m: (1 - a) * np.asarray(v, 'f8') + a * (xi if m == 'icon' else np.asarray(v, 'f8') * f) for m, v in P.items()}
def glisse(h, T, P, J, forme=None):
    """Glissement de la prévision vers une cible journalière (médiane d'ensemble). h : heures des pas (croissantes, depuis le run) ; T : températures
    (pas x points) aux instants h ; P : pluie de chaque pas (pas x points, intervalle qui finit à h) ; J : liste de jours (a, b, w, tx, tn, rr) :
    jour [a, b[ en heures depuis le run, poids w, cibles aux points (NaN : rien pour ce point) ; forme : pluie (pas x points) qui dit où placer la pluie
    d'un jour sec dans le mélange (à défaut, à parts égales).
    Températures : le maxi du jour vise (1 - w) maxi + w tx, le mini (1 - w) mini + w tn ; décalage posé au pas du maxi et au pas du mini de chaque jour,
    puis interpolé dans le temps entre ces pas : courbe continue (pas de saut à minuit), forme de la journée gardée. Un jour à w = 0 reste tel quel
    (décalage nul à tous ses pas).
    Pluie du jour (intervalles qui finissent dans ]a, b]) : (1 - w) pluie + w rr, en gardant l'heure de la pluie du mélange (ou celle de forme s'il est sec).
    Renvoie (T, P) nouveaux (les entrées ne sont pas modifiées)."""
    h = np.asarray(h, 'f8'); T = np.array(T, 'f8'); P = np.array(P, 'f8'); ns, n = T.shape; col = np.arange(n); S = np.full((ns, n), np.nan)
    du = np.diff(np.r_[0., h])
    for a, b, w, tx, tn, rr in J:
        wx, wn, wr = (w, w, w) if np.isscalar(w) else w; w = max(wx, wn, wr)   # poids par grandeur (maxi, mini, pluie)
        it = np.where((h >= a) & (h < b))[0]; ip = np.where((h > a) & (h <= b))[0]
        if len(it) >= 4:
            Tj = T[it]; ok = np.isfinite(Tj).all(0); Tz = np.where(ok, Tj, 0)
            kx, kn = it[Tz.argmax(0)], it[Tz.argmin(0)]; mx, mn = Tz.max(0), Tz.min(0)
            with np.errstate(invalid='ignore'):
                dx = np.zeros(n) if wx <= 0 else wx * (np.asarray(tx, 'f8') - mx); dn = np.zeros(n) if wn <= 0 else wn * (np.asarray(tn, 'f8') - mn)
            if wx <= 0 and wn <= 0: S[it] = np.where(ok, 0., np.nan)   # jour sans ensemble : décalage nul à tous ses pas (le glissement ne commence qu'après)
            else:
                for k, d in ((kn, dn), (kx, dx)):
                    m = ok & np.isfinite(d); S[k[m], col[m]] = d[m]
        if wr > 0 and len(ip):
            Pj = P[ip]; r = np.asarray(rr, 'f8'); m = np.isfinite(r) & np.isfinite(Pj).all(0)
            if m.any():
                Rm = Pj.sum(0); Rc = (1 - wr) * Rm + wr * np.clip(r, 0, None)
                Fo = np.clip(np.nan_to_num(np.asarray(forme, 'f8')[ip]), 0, None) if forme is not None else np.zeros_like(Pj)
                sf = Fo.sum(0); eg = du[ip][:, None] / du[ip].sum()
                rep = np.where(sf >= .01, Fo / np.maximum(sf, 1e-9), eg)   # où placer la pluie d'un jour sec dans le mélange
                nv = np.where(Rm >= .05, Pj * (Rc / np.maximum(Rm, 1e-9)), rep * Rc)
                P[ip] = np.where(m, nv, Pj)
    # décalage entre les pas posés : interpolation linéaire dans le temps ; avant le premier et après le dernier, la valeur la plus proche ; aucun : 0
    has = np.isfinite(S); ix = np.arange(ns)[:, None]
    av = np.maximum.accumulate(np.where(has, ix, -1), axis=0); ap = np.minimum.accumulate(np.where(has, ix, ns)[::-1], axis=0)[::-1]
    Sz = np.where(has, S, 0); va = np.take_along_axis(Sz, np.clip(av, 0, ns - 1), 0); vp = np.take_along_axis(Sz, np.clip(ap, 0, ns - 1), 0)
    ha, hp = h[np.clip(av, 0, ns - 1)], h[np.clip(ap, 0, ns - 1)]
    f = np.where(hp > ha, (h[:, None] - ha) / np.maximum(hp - ha, 1e-9), 0)
    D = np.where((av >= 0) & (ap < ns), va + f * (vp - va), np.where(av >= 0, va, np.where(ap < ns, vp, 0)))
    return T + D, P
GLIS = None   # dernier glissement fait (dates UTC, poids, médianes aux points à l'altitude AROME) : repris par collecte.four_villes
def glisse_jours(RI, pas, T2, P2, med, zA, forme=None):
    """Mélange des jours (T2 : pas x points à l'altitude AROME zA ; P2 : pluie de chaque pas) glissé vers la médiane GEFS du jour (ens.py, med).
    Températures de la médiane ramenées du relief GEFS à zA (GR) ; sans relief GEFS, seule la pluie glisse. Renvoie (T2, P2, infos)."""
    zg = med.get('zg'); c = GR * (np.asarray(zg, 'f8') - np.asarray(zA, 'f8')) if zg is not None else np.full(len(zA), np.nan)
    J, W, W3 = [], [], []
    for d_, D in enumerate(med['dates']):
        d0 = dt.date.fromisoformat(D); a = (dt.datetime(d0.year, d0.month, d0.day, tzinfo=UTC) - RI).total_seconds() / 3600; w3 = poids_ens3((d0 - RI.date()).days); w = max(w3)
        J.append((a, a + 24, w3, np.asarray(med['tx'][d_], 'f8') + c, np.asarray(med['tn'][d_], 'f8') + c, med['rr'][d_])); W.append(w); W3.append(w3)
    T, P = glisse(pas, np.array(T2, 'f8'), np.array(P2, 'f8'), J, forme)
    return [x for x in T], P, dict(dates=list(med['dates']), w=W, w3=[list(map(float, x)) for x in W3], tx=np.array([j[3] for j in J], 'f4'), tn=np.array([j[4] for j in J], 'f4'), rr=np.asarray(med['rr'], 'f4'))
def suit_glisse(Z, dT):
    """Altitude (m) d'une limite liée à la température de l'air (iso 0 virtuelle, limite pluie-neige) déplacée comme le glissement des jours vers la
    médiane GEFS : dT (°C, pas x points) / GR. Le glissement corrige surtout la masse d'air (arrivée de l'air froid ou doux, plus juste dans l'ensemble au-delà
    de J+4) : toute la colonne bouge, donc le 0 °C aussi. Sans cela, la température glissée et l'iso 0 / la limite d'avant se contredisaient (simulation du
    16/12 sur les 34 746 communes, mêmes pas pluvieux dès J+5 : « neige à +2° ou plus » 990 -> 1 588 pas, « 1° ou plus, iso 0 sous le lieu » 76 -> 145 ;
    avec ce décalage 1 115 et 98). dT NaN : rien ; NaN de Z gardés."""
    return np.asarray(Z, 'f8') + np.nan_to_num(np.asarray(dT, 'f8')) / GR
# 3) réglage validé par Raph le 17/12 (étude du maxi / mini des jours, rejeu des archives du 10 au 16/12) : lus dans les pas de 3 h des jours, le maxi est
#    trop bas et le mini trop haut, même après la correction des biais des stations (mélange qui lisse la journée, pas de 3 h qui ratent le pic) :
#    maxi + 0,5 °C et mini - 0,2 °C pour les jours de Paris lus dans les jours (pas dans les heures AROME) jusqu'à J+5, là où la médiane GEFS ne pèse
#    pas encore sur le maxi (poids_ens('tx') == 0). Écart moyen du maxi, jeu élargi (~200 stations) : 1,32 -> 1,01 °C à J+2, 1,29 -> 1,00 à J+3,
#    1,23 -> 1,02 à J+4, 1,39 -> 1,03 à J+5. Décalage posé au pas du maxi et au pas du mini de chaque jour, interpolé entre les deux (comme glisse) :
#    courbe continue, jamais plus de 0,5 °C sur un pas ; iso 0 et limite pluie-neige suivent (suit_glisse, 77 m au plus).
CORR_EXT = (.5, -.2)   # (maxi, mini), °C
def corrige_extremes(jours, R0=None, NH=0, c=None):
    """Maxi + c[0] et mini + c[1] des jours de Paris (instants de [minuit, minuit[ heure de Paris) lus dans les pas des jours : jours dont l'échéance
    (jours depuis la date du run IFS, comme glisse_jours) a poids_ens(l, 'tx') == 0, après le jour du run AROME R0, et que les heures AROME (R0 + 1 à
    R0 + NH h) couvrent sur moins de 18 h (sinon le site et la vérification lisent ces heures-là, pas les jours : J+1 ne bouge pas).
    Modifie jours['t'] en place ; renvoie (décalage pas x points, dates corrigées) ou (None, [])."""
    from zoneinfo import ZoneInfo
    PZ = ZoneInfo('Europe/Paris'); cx, cn = CORR_EXT if c is None else c
    RI = heure(jours['run']); h = np.asarray(jours['pas'], 'f8'); T = np.array(jours['t'], 'f8').T; n = T.shape[1]   # pas x points
    cnt = {}
    for k in range(1, int(NH or 0) + 1):
        d_ = (R0 + dt.timedelta(hours=k)).astimezone(PZ).date(); cnt[d_] = cnt.get(d_, 0) + 1
    d0 = (R0 + dt.timedelta(hours=1)).astimezone(PZ).date() if R0 is not None else None
    J, faits = [], []
    for d in sorted({(RI + dt.timedelta(hours=float(s))).astimezone(PZ).date() for s in h}):
        m0 = dt.datetime(d.year, d.month, d.day, tzinfo=PZ); d1 = d + dt.timedelta(days=1); m1 = dt.datetime(d1.year, d1.month, d1.day, tzinfo=PZ)
        a, b = (m0 - RI).total_seconds() / 3600, (m1 - RI).total_seconds() / 3600; it = (h >= a) & (h < b)
        if poids_ens((d - RI.date()).days, 'tx') <= 0 and (d0 is None or d > d0) and cnt.get(d, 0) < 18 and it.sum() >= 4:
            with np.errstate(all='ignore'): mx, mn = np.nanmax(T[it], 0), np.nanmin(T[it], 0)
            J.append((a, b, (1., 1., 0.), mx + cx, mn + cn, np.full(n, np.nan))); faits.append(d.isoformat())
        else: J.append((a, b, (0., 0., 0.), np.full(n, np.nan), np.full(n, np.nan), np.full(n, np.nan)))   # décalage nul à tous ses pas
    if not faits: return None, []
    T2, _ = glisse(h, T, np.zeros_like(T), J)
    jours['t'] = [[partage(round(float(x), 1)) for x in r] for r in T2.T]   # valeurs partagées (mémoire, mêmes nombres)
    return np.array(jours['t'], 'f8').T - T, faits
def suit_jours(jours, D):
    """Iso 0 des jours (z0, et z0mv, iso 0 virtuel du mélange) et limite pluie-neige l7 déplacés de D / GR (D : décalage de température, pas x points ;
    voir suit_glisse), là où D n'est pas nul. Avec z0mv : z0 = max(0, z0mv) comme dans le mélange ; sans : « sol » (0) gardé. Renvoie le décalage maximal (m)."""
    D = np.nan_to_num(np.asarray(D, 'f8')); bouge = np.abs(D) > 1e-6
    if not bouge.any(): return 0.
    def lit(k):
        v = jours.get(k)
        if not v or len(v) != D.shape[1] or len(v[0]) != D.shape[0]: return None
        return np.array([[np.nan if x is None else x for x in r] for r in v], 'f8').T
    def ecrit(k, Z): jours[k] = [[None if not np.isfinite(x) else partage(int(round(float(x)))) for x in r] for r in Z.T]   # valeurs partagées (mémoire)
    Zv, Z0, L7 = lit('z0mv'), lit('z0'), lit('l7')
    if Zv is not None:
        Zv = np.where(bouge & np.isfinite(Zv), suit_glisse(Zv, D), Zv); ecrit('z0mv', Zv)
        if Z0 is not None: ecrit('z0', np.where(bouge & np.isfinite(Zv), np.maximum(0., np.round(Zv)), Z0))
    elif Z0 is not None: ecrit('z0', np.where(bouge & np.isfinite(Z0) & (Z0 > 0), np.maximum(0., suit_glisse(Z0, D)), Z0))
    if L7 is not None: ecrit('l7', np.where(bouge & np.isfinite(L7), np.maximum(0., suit_glisse(L7, D)), L7))
    for k in ('lb', 'lh'):   # bornes tirées des parts de neige des modèles : suivent comme l7
        B = lit(k)
        if B is not None: ecrit(k, np.where(bouge & np.isfinite(B), suit_glisse(B, D), B))
    return float(np.abs(D).max() / GR)
# 4) ICON-CH2 (MeteoSwiss, 2 km, 120 h ; ich2.py) dans le mélange des jours de J+2 à J+4 (étude du 17/12, branche etude-icon-fin : maxi J+4 1,63 -> 1,52 °C,
#    Alpes pluie oui / non 76,6 -> 80,1 % ; mieux à 35 % qu'à 20 %). Préparé à la demande de Raph, à lui montrer avant toute mise en ligne.
#  - jours J+2 à J+4 (heure de Paris, J = date du run AROME, comme la fenêtre Scénarios) : le lendemain reste aux modèles d'avant, rien au-delà de
#    J+4 (ni au-delà de la portée du run : 120 h) ;
#  - température : part ICH2_POIDS du mélange, prise en proportion sur les autres modèles (poids fixes ou appris, part d'ICON-EU l'après-midi comprise) ;
#    montée sur les 3 premières heures de J+2 et descente sur les 3 dernières de J+4 (pas de saut de la courbe à minuit) ;
#  - pluie : un modèle de plus dans le vote, avec la même part (voir melange) ;
#  - part ramenée linéairement à 0 entre 80 et 30 km du bord du domaine utile (mesuré dans la grille tournée, ich2.points / bord_utile), nulle hors domaine :
#    hors de la zone, tout reste exactement comme avant ;
#  - ICH2=0 (variable d'environnement, variable du dépôt ICH2 dans la collecte) : coupé, sans toucher au code ; ICH2=0.35 : autre part (entre 0 et 1).
ICH2_POIDS = .30
ICH2_BORD = (30., 80.)   # km : part nulle à 30 km du bord ou moins, pleine à 80 km ou plus
ICH2_JOURS = (2, 4)      # J+2 à J+4
ICH2_RAMPE = 3.          # h
def ich2_part():
    """Part d'ICON-CH2 au cœur de son domaine : ICH2_POIDS, 0 si ICH2=0 (ou non, off), la valeur donnée si ICH2 est un nombre entre 0 et 1 exclus."""
    v = os.environ.get('ICH2', '').strip().lower().replace(',', '.')
    if v in ('0', '0.0', 'non', 'off', 'false', 'aucun'): return 0.
    try: x = float(v)
    except ValueError: return ICH2_POIDS
    return x if 0 < x < 1 else ICH2_POIDS
def ich2_poids_points(src, part=None):
    """Part d'ICON-CH2 à chaque point (sans la fenêtre des jours) : part au cœur, ramenée à 0 entre 80 et 30 km du bord (src['bord'], km)."""
    part = ich2_part() if part is None else part; a, b = ICH2_BORD
    return part * np.clip((np.nan_to_num(np.asarray(src['bord'], 'f8'), nan=0.) - a) / (b - a), 0, 1)
def ich2_bornes(d0):
    """Début de J+2 et fin de J+4 (minuits de Paris, en UTC) ; d0 : date de Paris du run AROME."""
    from zoneinfo import ZoneInfo
    PZ = ZoneInfo('Europe/Paris'); a, b = d0 + dt.timedelta(days=ICH2_JOURS[0]), d0 + dt.timedelta(days=ICH2_JOURS[1] + 1)
    return dt.datetime(a.year, a.month, a.day, tzinfo=PZ).astimezone(UTC), dt.datetime(b.year, b.month, b.day, tzinfo=PZ).astimezone(UTC)
def ich2_fenetre(T, d0):
    """Température à l'instant T : 0 avant J+2 et après J+4, 1 dedans, montée sur les ICH2_RAMPE premières heures de J+2 et descente sur les dernières de J+4."""
    a, b = ich2_bornes(d0); x = min((T - a).total_seconds(), (b - T).total_seconds()) / 3600
    return float(np.clip(x / ICH2_RAMPE, 0, 1))
def ich2_jour(T, Tp, d0):
    """Pluie du pas ]Tp, T] : 1 si le milieu du pas tombe de J+2 à J+4 (heure de Paris, comme la pluie d'un jour dans par_modele), sinon 0."""
    a, b = ich2_bornes(d0); m = Tp + (T - Tp) / 2
    return 1. if a <= m < b else 0.
def wmedp(V, W):
    """Médiane pondérée le long du 1er axe avec des poids propres à chaque case (W de même forme que V, ou diffusable) ; NaN ou poids 0 = absent.
    Même règle que wmed (égalité parfaite : moyenne des deux avis du milieu)."""
    V = np.asarray(V, 'f8'); W = np.where(np.isfinite(V), np.broadcast_to(np.asarray(W, 'f8'), V.shape), 0.)
    o = np.argsort(np.where(np.isfinite(V) & (W > 0), V, np.inf), axis=0); Vs, Ws = np.take_along_axis(V, o, 0), np.take_along_axis(W, o, 0)
    c = np.cumsum(Ws, 0); half = c[-1] / 2; i = np.argmax(c >= half - 1e-9, axis=0)[None]; j = np.minimum(i + 1, len(V) - 1)
    a, b, ci = np.take_along_axis(Vs, i, 0)[0], np.take_along_axis(Vs, j, 0)[0], np.take_along_axis(c, i, 0)[0]
    bj = np.take_along_axis(Ws, j, 0)[0]
    egal = (np.abs(ci - half) < 1e-9) & np.isfinite(b) & (bj > 0) & (j[0] != i[0])
    return np.where(c[-1] > 0, np.where(egal, (a + b) / 2, a), np.nan)
# ---------------- poids d'un modèle selon le RETARD de son run (18/12, réglage de Raph)
# Avant : une partie reprise d'un passage précédent (modèle en panne ou trop lent, parallele.py) gardait tout son poids jusqu'à AGE_MAX (30 à 48 h),
# et un run en retard d'un cycle pesait autant qu'un run frais. Maintenant son poids est multiplié par
#     f = 0,5 ^ (retard / 6 h)   : 6 h de retard -> 0,5 ; 12 h -> 0,25 ; au-delà de RETARD_MAX = 12 h, le modèle est retiré (parallele.etat)
# où retard = écart (h) entre le run utilisé et le run le plus récent qui devrait être complet à cette heure (heures typiques mesurées, sondes.DELAI) :
# 0 en temps normal (l'IFS de 00 UTC utilisé à 17 h n'est PAS en retard : celui de 12 UTC n'est complet que vers 19 h 35), 6 h pour un cycle manqué
# d'ARPEGE / ICON-EU / GFS / ICON-CH2, 12 h pour un cycle manqué d'IFS (deux runs par jour en données ouvertes). Sa part revient aux autres
# (à AROME pour les heures : sa part est le reste).
# Décision de Raph du 18/12 : « le poids gardé doit diminuer beaucoup plus vite, et pas de run plus vieux de plus de 12 heures » (1re version : pente
# 0,10 par 12 h tirée de la croissance de l'erreur avec l'échéance, f = 0,91 à 6 h, 0,83 à 12 h, plancher 0,4). RETARD_PENTE=0 : comme avant le 18/12.
RETARD_PENTE = float(os.environ.get('RETARD_PENTE', '1') or 0)   # 0 : pas de baisse (comme avant) ; sinon facteur 0,5 par RETARD_DEMI heures
RETARD_DEMI = 6.
RETARD_MAX = 12.
RETARD_NOMS = dict(arp='arpege', icon='icon', gfs='gfs', ifs='ifs', ch2='ch2')
AGE_F = {}   # facteur par modèle (arp, icon, gfs, ifs, ch2) du mélange en cours (fixé au début de melange ; absent = 1)
def retard_run(m, run, now):
    """Retard (h) du run d'un modèle (nom de modeles : arp, icon…) : run le plus récent attendu complet à 'now' (sondes.DELAI) moins le run utilisé."""
    import sondes
    k = RETARD_NOMS[m]; run = heure(run) if isinstance(run, str) else run
    att = next((r for r in sondes.cycles(k, now, 8) if r + dt.timedelta(hours=sondes.delai(k, r)) <= now), None)
    return max(0., (att - run).total_seconds() / 3600) if att else 0.
def facteur_retard(rt):
    """Facteur du poids pour un retard rt (h) ; au-delà de RETARD_MAX, la partie est retirée avant le mélange (parallele.etat) : ici, le plus petit facteur."""
    return 1. if RETARD_PENTE <= 0 else .5 ** (min(rt, RETARD_MAX) / RETARD_DEMI)
def fa(m): return AGE_F.get(m, 1.)
def fixe_retards(runs, now):
    """runs : {modèle: heure du run ou None} -> AGE_F, et une ligne de journal."""
    AGE_F.clear(); L = []
    for m, r in runs.items():
        if r is None: continue
        try: rt = retard_run(m, r, now)
        except Exception as e: print('retard', m, 'incalculable :', repr(e)[:100], flush=True); continue
        AGE_F[m] = facteur_retard(rt); L.append(f'{m} {rt:.0f} h (x {AGE_F[m]:.2f})')
    print('retard des runs (poids multiplié, voir RETARD_PENTE) :', ' | '.join(L) or '-', flush=True)
_POIDS = {}
def poids_appris(partie, param, ech, zA, defaut, f=None):
    """Poids appris (_poids_appris), multipliés par le facteur de retard de chaque modèle (AGE_F, 18/12)."""
    w = _poids_appris(partie, param, ech, zA, defaut, f)
    return {m: (v * fa(m) if m in AGE_F else v) for m, v in w.items()}
def _poids_appris(partie, param, ech, zA, defaut, f=None):
    """Poids des modèles appris sur les archives par outils/poids.py (biais/poids.json), pour une partie ('horaire' : échéance comptée depuis le run AROME ;
    'jours' : depuis le run IFS), un paramètre et une échéance (h). Renvoie {modèle: poids}, un nombre ou un tableau par point
    (poids propres à une zone d'altitude, d'après le relief AROME zA, quand ils ont été appris). Sans fichier, ou échéance non apprise : les poids fixes 'defaut'."""
    f = f or os.environ.get('POIDS_MODELES', 'biais/poids.json')
    if f not in _POIDS:
        try: _POIDS[f] = json.load(open(f)) if os.path.exists(f) else None
        except Exception as e: print('poids des modèles illisibles :', repr(e)[:120], flush=True); _POIDS[f] = None
    P = _POIDS[f]; q = ((P or {}).get(partie) or {}).get(param)
    if not q or sorted(q.get('modeles', [])) != sorted(defaut): return dict(defaut)
    k = next((j for j, (a, b) in enumerate(q['echeances']) if a < ech <= b), None)
    if k is None: return dict(defaut)
    par = {z: v[k] for z, v in q['poids'].items() if v[k] is not None}   # zone -> poids (même ordre que q['modeles']) ; None : pas appris
    if 'tous' not in par: return dict(defaut)
    w = {m: float(par['tous'][j]) for j, m in enumerate(q['modeles'])}
    Z = P.get('zones') or {}; lim, noms = Z.get('limites') or [], Z.get('noms') or []
    if zA is not None and lim and len(noms) == len(lim) + 1 and any(n in par for n in noms):
        iz = np.digitize(np.nan_to_num(np.asarray(zA, 'f4')), lim)
        for j, m in enumerate(q['modeles']): w[m] = np.choose(iz, [par[n][j] if n in par else w[m] for n in noms]).astype('f4')
    return {m: w[m] for m in defaut}
def stations_archive(ob, n=200):
    """Stations dont on archive les prévisions de chaque modèle (en plus des villes) : une par case de ~35 km, réseau principal d'abord, au plus n.
    Stations Météo-France seulement (la vérification et l'apprentissage des poids les comparent aux relevés Météo-France) : pas celles des pays voisins (« ch:… »)."""
    if not ob or 'id' not in ob: return np.zeros(0, int)
    o = sorted((k for k in range(len(ob['id'])) if ':' not in str(ob['id'][k])), key=lambda k: (ob.get('pack', [''] * len(ob['id']))[k] != 'RADOME', ob['id'][k])); cases, choix = set(), []
    for k in o:
        c = (round(ob['la'][k] / .32), round(ob['lo'][k] / .45))
        if c not in cases: cases.add(c); choix.append(k)
    return np.array(sorted(choix[:n]), int)
def poids_stations(sla, slo, sz, la, lo, zA, rayon=25):
    """Matrice creuse points x stations : stations à moins de 25 km et d'altitude proche, poids rétrécis (peu de stations -> correction réduite)."""
    from scipy.spatial import cKDTree; from scipy.sparse import csr_matrix
    X = lambda a, o: np.c_[np.radians(a) * 6371, np.radians(o) * 6371 * np.cos(np.radians(46.5))]
    sx = X(sla, slo); P = X(la, lo); L = cKDTree(sx).query_ball_point(P, rayon); I, J, V = [], [], []
    for p, vs in enumerate(L):
        if not vs: continue
        vs = np.array(vs); w = np.exp(-np.hypot(*(sx[vs] - P[p]).T) / 10) * np.exp(-np.abs(sz[vs] - zA[p]) / 150); w = w / (w.sum() + .3)
        I += [p] * len(vs); J += list(vs); V += list(w)
    return csr_matrix((V, (I, J)), shape=(len(la), len(sla)))

def comble_delais(B, N):
    """Biais (stations x délai x tranche) d'un délai sans aucun cas appris (n = 0) : moyenne des délais voisins (d - 1, d + 1) pondérée par leur nombre
    de cas, station par station et tranche par tranche (rien si les voisins n'ont rien non plus). Le délai 2 (24 à 47 h) n'était jamais appris (AROME
    absent d'Open-Meteo à cette échéance, voir outils/apprendre.py) : sa correction valait 0 entre deux délais corrigés. Les délais appris restent tels quels."""
    B = np.array(B, 'f4'); N = np.array(N, 'f4'); out = B.copy()
    if N.shape != B.shape: return out
    for d in range(B.shape[1]):
        vide = N[:, d] <= 0
        if not vide.any(): continue
        num = np.zeros(B[:, d].shape, 'f4'); den = np.zeros(B[:, d].shape, 'f4')
        for v in (d - 1, d + 1):
            if 0 <= v < B.shape[1]: w = np.clip(N[:, v], 0, None); num += w * B[:, v]; den += w
        out[:, d] = np.where(vide & (den > 0), num / np.maximum(den, 1e-9), B[:, d])
    return out
def debiaise(S, TS, jours, zA, la, lo, f='biais/biais.json'):
    """Retire l'erreur habituelle du mélange (apprise station par station sur les semaines passées), selon le délai et l'heure."""
    if not os.path.exists(f): return
    b = json.load(open(f)); st = np.array(b['stations'], 'f8'); B = np.array(b['biais'], 'f4')   # stations x délai (1..5 j) x tranche de 3 h
    if len(st) < 20: return
    if b.get('n') is not None: B = comble_delais(B, np.array(b['n'], 'f4'))
    W = poids_stations(st[:, 0], st[:, 1], st[:, 2], la, lo, zA); m = [0]
    for i, T in enumerate(TS if S else []):
        R0 = TS[0] - dt.timedelta(hours=1)
        d = min(5, max(1, int((T - R0).total_seconds() // 86400) + 1)); c = W @ B[:, d - 1, T.hour // 3]; S['t'][i] = S['t'][i] + c; m.append(np.abs(c).mean())
    if jours:
        RI = heure(jours['run']); T2 = np.array(jours['t'], 'f4')
        for j, s in enumerate(jours['pas']):
            T = RI + dt.timedelta(hours=s); d = min(5, max(1, s // 24 + 1)); T2[:, j] += W @ B[:, d - 1, T.hour // 3]
        jours['t'] = [[round(float(x), 1) for x in r] for r in T2]
    print('biais corrigés', 'heures' if S else 'jours', ':', len(st), 'stations apprises le', b['fait'], '; correction moyenne', round(float(np.mean(m)), 2), '°C', flush=True)

def recale(S, TS, ob, zA, la, lo):
    """Recalage des premières heures sur la dernière mesure : écart mesure - prévision aux stations, étendu aux points voisins
    (moins de 25 km, altitude proche), effacé progressivement en 6 h environ. Stations Météo-France et, en fin de liste, celles des pays voisins
    (MétéoSuisse, IRM, MeteoLux : relevés à l'heure pile, jamais plus récents que ceux de Météo-France, voir collecte.stations_voisines)."""
    from scipy.spatial import cKDTree
    i0 = ob['i0']; n = len(ob['t']); idx = np.arange(i0, i0 + n); R0 = TS[0] - dt.timedelta(hours=1); e = np.full(n, np.nan); To = max(ob['T'])
    for k in range(n):
        h = int(round((ob['T'][k] - R0).total_seconds() / 3600)) - 1
        if 0 <= h < len(TS) and (To - ob['T'][k]).total_seconds() <= 3 * 3600:
            f = S['t'][h][idx[k]] + gr(S, h, idx[k]) * (zA[idx[k]] - ob['z'][k])   # prévision ramenée à l'altitude de la station (gradient local d'AROME)
            if abs(zA[idx[k]] - ob['z'][k]) < 250: e[k] = ob['t'][k] - f
    ok = np.isfinite(e) & (np.abs(e) < 8)
    if ok.sum() < 20: print('recalage : trop peu de stations', int(ok.sum()), flush=True); return
    X = lambda a, o: np.c_[np.radians(a) * 6371, np.radians(o) * 6371 * np.cos(np.radians(46.5))]
    sx, se, sz = X(ob['la'][ok], ob['lo'][ok]), e[ok], ob['z'][ok]; arb = cKDTree(sx)
    P = X(la, lo); L = arb.query_ball_point(P, 25); E = np.zeros(len(la))
    for p, vs in enumerate(L):
        if not vs: continue
        vs = np.array(vs); d = np.hypot(*(sx[vs] - P[p]).T); w = np.exp(-d / 10) * np.exp(-np.abs(sz[vs] - zA[p]) / 150)
        E[p] = (w * se[vs]).sum() / (w.sum() + .3)   # peu de stations proches ou lointaines : correction réduite
    # contrôle honnête : chaque station corrigée sans elle-même (laisser-un-dehors)
    loo = []
    for k, x in enumerate(sx):
        vs = [v for v in arb.query_ball_point(x, 25) if v != k]
        if vs: vs = np.array(vs); d = np.hypot(*(sx[vs] - x).T); w = np.exp(-d / 10) * np.exp(-np.abs(sz[vs] - sz[k]) / 150); loo.append(abs(se[k] - (w * se[vs]).sum() / (w.sum() + .3)))
    print('recalage :', int(ok.sum()), 'stations, écart moyen mesure-prévision', round(float(np.mean(np.abs(se))), 2), '°C ->', round(float(np.mean(loo)), 2), '°C après recalage (stations voisines seules)', flush=True)
    vo = ok & np.array([':' in str(s) for s in ob.get('id', [''] * n)])   # stations des pays voisins (MétéoSuisse, IRM, MeteoLux)
    if vo.any():
        lv = [x for x, s in zip(loo, np.asarray(ob['id'])[ok]) if ':' in str(s)] if len(loo) == ok.sum() else []
        print('  dont', int(vo.sum()), 'stations des pays voisins, écart moyen mesure-prévision', round(float(np.mean(np.abs(e[vo]))), 2), '°C'
              + (f' -> {np.mean(lv):.2f} °C après recalage (stations voisines seules)' if lv else ''), flush=True)
    for i, T in enumerate(TS):
        dh = (T - To).total_seconds() / 3600; f = 1 if dh <= 0 else np.exp(-dh / 3)
        if f < .03: break
        S['t'][i] = S['t'][i] + f * E

def fourchettes(FH, FJ, n, GS=None):
    """Fourchettes par jour (heure de Paris) d'après l'écart entre modèles : AROME, ARPEGE, ICON-EU heure par heure, puis IFS, ARPEGE, ICON-EU, GFS.
    Pour chaque modèle : écart constant retiré (relief, résolution, comme pour l'incertitude), puis max et min du jour et pluie du jour,
    comparés au mélange retenu sur les mêmes heures. Renvoie {jours: [dates], v: points x jours x 8} :
    [écart bas et haut de la max, écart bas et haut de la min (°C, autour de la valeur affichée), pluie du mélange, pluie basse et haute (mm), nombre de modèles].
    Températures : la fourchette couvre aussi ± 1 écart type de l'ensemble GEFS (31 membres) quand il est là : au-delà de 4 jours il ne reste
    que deux modèles déterministes (IFS et GFS), l'ensemble prend le relais."""
    from zoneinfo import ZoneInfo
    PZ = ZoneInfo('Europe/Paris'); E = []   # échantillons : (jour, modèle, temp. du modèle, temp. du mélange, pluie du modèle, pluie du mélange)
    fin = FH['T'][-1] if FH else None
    for F in (FH, FJ):
        if not F: continue
        for j, T in enumerate(F['T']):
            if F is FJ and fin is not None and T <= fin: continue
            dt_ = F['dt'] if np.isscalar(F['dt']) else int(F['dt'][j]); jour = (T - dt.timedelta(hours=dt_ / 2)).astimezone(PZ).date().isoformat(); jt = T.astimezone(PZ).date().isoformat()
            tm, pm = np.asarray(F['tm'][j], 'f4'), np.asarray(F['pm'][j], 'f4')
            for k in F['t']:
                tk, pk = F['t'][k][j], F['p'][k][j] if F['p'].get(k) is not None else None
                if tk is None: continue
                E.append((jt, jour, k, np.asarray(tk, 'f4'), tm, None if pk is None else np.asarray(pk, 'f4'), pm))
    if not E: return None
    import warnings
    with warnings.catch_warnings():   # ICON-CH2 : points sans valeur (hors de son domaine) -> NaN, sans avertissement
        warnings.simplefilter('ignore', RuntimeWarning); mods = sorted({e[2] for e in E}); off = {k: np.nanmean([e[3] - e[4] for e in E if e[2] == k], axis=0) for k in mods}
    J = sorted({e[0] for e in E}); V = np.full((n, len(J), 8), np.nan, 'f4')
    # ce que dit chaque modèle, jour par jour (max, min, pluie du jour ; écart constant retiré comme ci-dessous) : affiché tel quel dans la feuille « scénarios »
    M = {k: np.full((n, len(J), 3), np.nan, 'f4') for k in mods}
    for d, jour in enumerate(J):
        Ej = [e for e in E if e[0] == jour]; Ep = [e for e in E if e[1] == jour]
        if not Ej: continue
        nmix = max(sum(1 for e in Ej if e[2] == k) for k in mods)
        dx, dn, pk_, pmx = [], [], [], None; nc2 = 0   # nc2 : ICON-CH2 compté là où il a une valeur (une partie de la France seulement)
        for k in mods:
            ek = [e for e in Ej if e[2] == k]
            if len(ek) < .75 * nmix or len(ek) < 2: continue
            tk = np.array([e[3] - off[k] for e in ek]); tm = np.array([e[4] for e in ek])
            if k == 'ch2':
                import warnings
                with warnings.catch_warnings(): warnings.simplefilter('ignore', RuntimeWarning); ok2 = np.isfinite(tk).sum(0) >= .75 * len(ek); tk = np.where(ok2, tk, np.nan); nc2 = ok2.astype('f4')
            dx.append(np.nanmax(tk, 0) - np.nanmax(tm, 0)); dn.append(np.nanmin(tk, 0) - np.nanmin(tm, 0))
            M[k][:, d, 0] = np.nanmax(tk, 0); M[k][:, d, 1] = np.nanmin(tk, 0)
            ep = [e for e in Ep if e[2] == k and e[5] is not None]
            if len(ep) >= .9 * max(1, max(sum(1 for e in Ep if e[2] == q) for q in mods)):
                pk_.append(np.nansum([e[5] for e in ep], 0))
                if k == 'ch2': pk_[-1] = np.where(np.isfinite([e[5] for e in ep]).sum(0) >= .9 * len(ep), pk_[-1], np.nan)   # hors de sa zone : pas de valeur (pas 0 mm)
                M[k][:, d, 2] = np.clip(pk_[-1], 0, None)
        if not dx: continue
        dx, dn = np.array(dx), np.array(dn); nm = len(dx) - (1 if np.ndim(nc2) else 0) + nc2
        if GS:   # écart type de l'ensemble, le plus fort de la journée
            sj = [x for T, x in zip(GS['T'], GS['ts']) if T.astimezone(PZ).date().isoformat() == jour]
            if sj: sg = np.nanmax(np.array(sj), 0); dx = np.r_[dx, -sg[None], sg[None]]; dn = np.r_[dn, -sg[None], sg[None]]
        V[:, d, 0] = np.minimum(0, np.nanmin(dx, 0)); V[:, d, 1] = np.maximum(0, np.nanmax(dx, 0))
        V[:, d, 2] = np.minimum(0, np.nanmin(dn, 0)); V[:, d, 3] = np.maximum(0, np.nanmax(dn, 0)); V[:, d, 7] = nm
        if pk_:
            kr = max(mods, key=lambda q: sum(1 for e in Ep if e[2] == q)); pmx = np.nansum([e[6] for e in Ep if e[2] == kr], 0)
            P_ = np.clip(np.array(pk_), 0, None); V[:, d, 4] = pmx; V[:, d, 5] = np.minimum(pmx, np.nanmin(P_, 0)); V[:, d, 6] = np.maximum(pmx, np.nanmax(P_, 0))
    return dict(jours=J, v=V, m=M)

# ---------------- ce que voit chaque modèle, pour tous les lieux (fenêtre « Scénarios », aperçu ?scen=v2 du site)
# Pour chaque jour (heure de Paris), les modèles qui font VRAIMENT notre prévision ce jour-là :
#  - jour « heure par heure » (au moins 18 heures d'AROME dans la journée, même règle que le site) : AROME, ARPEGE, ICON-EU heure par heure ;
#  - sinon, jour du mélange des jours : IFS, ARPEGE, ICON-EU, GFS (chacun là où il existe), et la médiane GEFS quand elle entre (GLIS, au-delà de J+4).
# Par lieu et par modèle : maxi et mini du jour en écart au maxi et au mini du mélange sur les mêmes heures (écart constant de chaque modèle retiré
# comme dans fourchettes : relief, résolution), et la pluie des 4 moments (nuit 0-6 h, matin 6-12 h, après-midi 12-18 h, soir 18-24 h).
# Jours heure par heure : aussi la fiabilité d'après l'accord de ces trois modèles (fiab_aro.py, sans PE-AROME : le site l'ajoute) et le nombre de
# modèles qui voient au moins 1 mm. Repris par collecte.par_modele_ecrire (fichiers m/<dép>.json).
PARMOD = None
NOMS3 = dict(aro='AROME', arp='ARPEGE', icon='ICON', ch2='ICON-CH2', ifs='IFS', gfs='GFS')   # noms écrits dans la raison (fiab_v3)
ZV = None   # altitude du village de chaque point (m, NaN si inconnue), posée par collecte.phase_fin avant le mélange
CMM = lambda t: np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1., .75, .6])   # cm de neige par mm d'eau (table CMM du site)
def dt_village(n):
    """Correction de température (°C, points) des modèles, pris au relief AROME, vers l'altitude du village : +0,65 °C par 100 m quand le relief du
    modèle est plus haut que le village (même sens que collecte.communes, écart borné à 800 m). Sans altitude connue : 0 (relief AROME, comme avant).
    Pour que la neige de chaque modèle (fiabilité v3, fenêtre Scénarios) soit celle du lieu affiché, pas celle du relief lissé du modèle
    (Saint-Pierre-de-Chartreuse, 891 m : relief AROME plusieurs centaines de mètres plus haut selon les jours, critique de Raph du 18/12)."""
    if ZV is None or ZA is None: return np.zeros(n, 'f4')
    za, zv = np.asarray(ZA, 'f4'), np.asarray(ZV, 'f4')
    if len(za) < n or len(zv) < n: return np.zeros(n, 'f4')
    d = np.clip(za[:n] - zv[:n], -800, 800); return np.where(np.isfinite(d), GR * d, 0).astype('f4')
def poids_t(k, mode, w2=None):
    """Poids du modèle k dans la température du mélange (poids fixes ; ICON-CH2 : sa part w2 à chaque point, les autres réduits d'autant) :
    sert à peser la part de neige (fiab_v3.minorite)."""
    P = POIDS_FIXES['h_t2' if mode == 'h' else 'j_t']
    if k == 'ch2': return np.asarray(w2, 'f8') if w2 is not None else 0.
    return P.get(k, 0.) * (1 - np.asarray(w2, 'f8')) if w2 is not None else P.get(k, 0.)
def _pas_x_points(L):
    """Liste (pas) de listes / tableaux, ou liste (points) de listes (pas) comme les colonnes des jours, avec None -> tableau pas x points (NaN)."""
    return np.array([[np.nan if x is None else x for x in r] for r in L], 'f8')
def etat_affiche(FH, FJ, S, jours, zr_h=None):
    """Ce que le site affiche pour notre prévision, aux pas de FH (heures AROME) et de FJ (pas d'origine des jours), pour la neige de chaque modèle
    (par_modele, règle type_precip) : température finale (tf, altitude AROME, après biais et corrections), iso 0 (z0b, virtuel quand il existe),
    limite l7 et humidité (h). Heures : iso 0 d'AROME (S['z0']), sinon celui des jours interpolé dans le temps (melI du site) ; zr / zref : iso 0
    propre de chaque modèle (AROME, ICON-EU) et iso 0 affiché. Pose les champs dans FH et FJ ; ne lève rien d'autre que des erreurs de forme."""
    if FJ and jours:
        ip = {int(s): j for j, s in enumerate(jours['pas'])}; kk = [ip.get(int(s)) for s in FJ.get('pas', [])]
        if kk and all(k is not None for k in kk):
            for cle, src in (('tf', 't'), ('z0b', 'z0mv' if jours.get('z0mv') else 'z0'), ('l7', 'l7'), ('h', 'h'), ('lb', 'lb'), ('lh', 'lh'), ('pn', 'pn'), ('dtv', 'dtv')):
                if jours.get(src): FJ[cle] = _pas_x_points(jours[src]).T[kk]
    if FH:
        nH = len(FH['T']); FH['tf'] = np.array(S['t'], 'f8')[:nH]
        if S.get('h') and len(S['h']) >= nH: FH['h'] = np.array(S['h'], 'f8')[:nH]
        Z = np.full((nH, len(FH['tf'][0])), np.nan)
        if S.get('z0') and len(S['z0']) >= nH: Z = np.array([np.full(Z.shape[1], np.nan) if x is None else np.asarray(x, 'f8') for x in S['z0'][:nH]])
        za = Z.copy()   # iso 0 d'AROME lui-même
        if jours and jours.get('z0') and np.isnan(Z).any():   # heures sans iso 0 d'AROME : celui des jours, interpolé dans le temps (comme le site)
            RJ = heure(jours['run']); P = np.array(jours['pas'], 'f8'); ZJ = _pas_x_points(jours['z0'])   # points x pas
            for i, T in enumerate(FH['T']):
                if not np.isnan(Z[i]).any(): continue
                x = (T - RJ).total_seconds() / 3600; k = int(np.searchsorted(P, x))
                if 0 < k < len(P): f = (x - P[k - 1]) / (P[k] - P[k - 1]); Z[i] = np.where(np.isnan(Z[i]), ZJ[:, k - 1] + f * (ZJ[:, k] - ZJ[:, k - 1]), Z[i])
                elif k < len(P) and x == P[k]: Z[i] = np.where(np.isnan(Z[i]), ZJ[:, k], Z[i])
        FH['z0b'] = Z; FH['zref'] = Z; FH['zr'] = {'aro': za}
        for k, L in (zr_h or {}).items():
            if L and any(x is not None for x in L): FH['zr'][k] = np.array([np.full(Z.shape[1], np.nan) if x is None else np.asarray(x, 'f8') for x in L[:nH]])
def par_modele(FH, FJ, n, glis=None):
    from zoneinfo import ZoneInfo
    PZ = ZoneInfo('Europe/Paris'); loc = lambda T: T.astimezone(PZ)
    def tab(L):   # liste (pas) de tableaux ou None -> pas x points (NaN)
        return np.array([np.full(n, np.nan, 'f4') if x is None else np.asarray(x, 'f4') for x in L], 'f4')
    out = dict(jours=[], mode=[], nh=[], mods=[], ens=[], v={}, fi={}, f3={}, f3src={}, ech=[], h3={}, ne={}, me={}, nw={})   # f3 : écarts bruts pour la fiabilité v3 (fiab_v3.py) ; ne : neige par moment
    DZ = dt_village(n); W2 = np.asarray(FJ['w2'], 'f8') if FJ and FJ.get('w2') is not None else None
    if FJ and FJ.get('w2') is not None: out['w2'] = np.asarray(FJ['w2'], 'f4')   # part d'ICON-CH2 à chaque point (texte du rôle des modèles)
    blocs = []
    if FH:
        TH = FH['T']; jt = [loc(T).date().isoformat() for T in TH]; jr = [loc(T - dt.timedelta(minutes=30)) for T in TH]
        for D in sorted(set(x.date().isoformat() for x in jr)):
            ir = [i for i, x in enumerate(jr) if x.date().isoformat() == D]; it = [i for i, x in enumerate(jt) if x == D]
            if len(ir) >= 18: blocs.append((D, 'h', len(ir), it, ir, [jr[i].hour for i in ir]))
    if FJ:
        TJ = FJ['T']; dts = FJ['dt'] if not np.isscalar(FJ['dt']) else [FJ['dt']] * len(TJ)
        jt = [loc(T).date().isoformat() for T in TJ]; jm = [loc(T - dt.timedelta(hours=float(d) / 2)) for T, d in zip(TJ, dts)]
        faits = {b[0] for b in blocs}
        for D in sorted(set(x.date().isoformat() for x in jm)):
            if D in faits: continue
            ir = [i for i, x in enumerate(jm) if x.date().isoformat() == D]; it = [i for i, x in enumerate(jt) if x == D]
            if len(it) >= 4 and sum(float(dts[i]) for i in ir) >= 21: blocs.append((D, 'j', 0, it, ir, [jm[i].hour for i in ir]))
    blocs.sort()
    cache = {}
    try:   # rafale la plus forte du jour selon chaque modèle (épisode suivi : fourchette) : pas du mélange, puis heures d'AROME, ARPEGE et ICON quand elles couvrent le jour
        out['gx'] = {}; GMj = (FJ or {}).get('gm') or []
        if GMj:
            for D in sorted(set(x.date().isoformat() for x in jm)):
                ir = [i for i, x in enumerate(jm) if x.date().isoformat() == D and i < len(GMj) and GMj[i]]
                if sum(float(dts[i]) for i in ir) < 18: continue
                for k in ('ifs', 'arp', 'icon', 'gfs'):
                    L = [GMj[i][k] for i in ir if GMj[i].get(k) is not None]
                    if len(L) == len(ir): out['gx'][(D, k)] = np.nanmax(np.nan_to_num(np.array(L, 'f4')), 0)
        for D, mode, nh, it, ir, hr in blocs:
            for k in ('aro', 'arp', 'icon'):
                if mode == 'h' and FH.get('g', {}).get(k) is not None: out['gx'][(D, k)] = np.nanmax(np.nan_to_num(tab(FH['g'][k])[ir]), 0)
    except Exception as e: print('par modèle : rafales du jour indisponibles :', repr(e)[:150], flush=True)
    def series(F, k):
        if (id(F), k) not in cache:
            T_ = tab(F['t'][k]) if F['t'].get(k) is not None else None
            P_ = F['p'].get(k); P_ = (np.asarray(P_, 'f4') if not isinstance(P_, list) else tab(P_)) if P_ is not None else None
            import warnings
            with warnings.catch_warnings():   # ICON-CH2 : NaN hors de sa zone
                warnings.simplefilter('ignore', RuntimeWarning); off = np.nanmean(T_ - tab(F['tm']), 0) if T_ is not None else None   # écart constant du modèle au mélange (relief, résolution)
            cache[(id(F), k)] = (T_, P_, off)
        return cache[(id(F), k)]
    gi = {D: k for k, D in enumerate(glis['dates'])} if glis else {}
    # neige de chaque modèle (fenêtre Scénarios, fiabilité v3) : même règle que le site pour notre prévision (type_precip), avec l'iso 0 du modèle
    ZVn = np.asarray(ZV, 'f8')[:n] if ZV is not None and len(ZV) >= n else np.full(n, np.nan); ce = {}
    ST = {}   # journal : par modèle, [pas pluvieux, pas dont la part de neige du modèle change le type, somme |iso 0 propre - iso 0 par la température|, nombre]
    def etat(F):   # ce que le site affiche (etat_affiche) ; absent : mélange tel quel, sans iso 0 ni limite (thermomètre mouillé)
        if id(F) not in ce:
            TM_ = tab(F['tm']).astype('f8'); sh = TM_.shape
            g = lambda c: (lambda X: X if X.shape == sh else np.full(sh, np.nan))(np.asarray(F[c], 'f8')) if F.get(c) is not None else np.full(sh, np.nan)
            TF_ = g('tf'); TF_ = np.where(np.isfinite(TF_), TF_, TM_)
            ar = lambda v: (np.asarray(v, 'f8') if not isinstance(v, list) else tab(v).astype('f8'))
            ZR = {k: ar(v) for k, v in (F.get('zr') or {}).items() if v is not None}; ZREF = ar(F['zref']) if F.get('zref') is not None else None
            ZR = {k: v for k, v in ZR.items() if v.shape == sh}; ZREF = ZREF if ZREF is not None and ZREF.shape == sh else None
            PK_ = {k: v for k, v in ((k, ar(v)) for k, v in (F.get('pk') or {}).items()) if v.shape == sh}   # jours « au lieu » : part de neige de chaque modèle au lieu
            ce[id(F)] = (TM_, TF_, g('z0b'), g('l7'), g('h'), ZR, ZREF, g('lb'), g('lh'), g('pn') / 100, np.nan_to_num(g('dtv')), PK_)
        return ce[id(F)]
    def neige(F, k, ix, P, du):
        """Pas ix de F (eau P, pas x points, mm ; durées du) : (type, neige en cm, eau de la mêlée en mm), pas x points. k : modèle (None : notre prévision).
        État au début du pas, comme le site (température, iso 0, limite, humidité de l'échéance d'avant). Iso 0 du modèle : le sien quand on l'a
        (IFS, ICON-EU, GFS, AROME), compté comme son écart à l'iso 0 de référence et ajouté à notre iso 0 affiché ; sinon (ARPEGE, ICON-CH2) notre
        iso 0 déplacé de son écart de température au mélange (écart constant retiré) / GR, comme suit_glisse. Température : la nôtre (affichée) plus
        son écart au mélange, à l'altitude du village. Limite l7 : déplacée comme son iso 0 et selon son intensité (l7_modele). Et AVANT tout cela,
        quand le modèle la donne (sp, zm : AROME, ARPEGE, ICON-EU, IFS, GFS, ICON-CH2 si publiée), sa propre part de neige à son relief borne la
        limite (borne_part) : elle voit l'isothermie, que l'iso 0 ne voit pas. Calcul sur les seuls points où il tombe quelque chose (temps de calcul)."""
        TM_, TF_, Z0b, L7b, Hb, ZR, ZREF, LBb, LHb, PNb, DTVb, PKb = etat(F); ix = np.asarray(ix); st = np.maximum(ix - 1, 0); du = np.asarray(du, 'f8')[:, None]
        with np.errstate(all='ignore'):
            if k is None: dT = np.zeros((len(ix), n)); dz = dT
            else:
                T_, _, off = series(F, k); Ts = np.where(np.isfinite(T_[st]), T_[st], T_[ix]); dT = Ts - off - TM_[st]; dz = dT / GR
                if k in ZR and ZREF is not None:
                    dzo = ZR[k][st] - ZREF[st]; e = np.isfinite(dzo) & np.isfinite(dz) & (np.nan_to_num(P) >= .1)
                    a = ST.setdefault(k, [0, 0, 0., 0]); a[2] += float(np.abs(dzo - dz)[e].sum()); a[3] += int(e.sum()); dz = np.where(np.isfinite(dzo), dzo, dz)
            Z0 = np.maximum(0., Z0b[st] + dz)
            L7 = L7b[st] if k is None else l7_modele(L7b[st], dz, P, np.clip(np.nan_to_num(np.asarray(F['pm'], 'f8')[ix]), 0, None), du)
            bo = None   # part de neige donnée par le modèle lui-même, à son relief : elle passe en premier (borne_part)
            if k is None and (np.isfinite(LBb).any() or np.isfinite(LHb).any()): bo = (LBb[st], LHb[st])   # notre prévision : bornes mélangées des jours (lb, lh)
            if k is not None and (F.get('sp') or {}).get(k) is not None and (F.get('zm') or {}).get(k) is not None:
                SP = tab(F['sp'][k]).astype('f8')[ix]; Pm = np.clip(np.nan_to_num(P), 0, None)
                fr_ = np.where(Pm >= .1, np.clip(SP / np.maximum(Pm, 1e-6), 0, 1), np.nan); bo = borne_part(fr_, np.asarray(F['zm'][k], 'f8')[None, :], ZVn[None, :])
            c = np.where((np.nan_to_num(P) >= .05).any(0))[0]; w = lambda X: np.broadcast_to(X, (len(ix), n))[:, c]
            ty = np.full((len(ix), n), -1, 'i1'); cm = np.zeros((len(ix), n))
            if len(c):
                a_ = (w(P), w(TF_[st] + dT + DZ[None, :] + DTVb[st]), w(Z0), w(L7), w(Hb[st]), w(ZVn[None, :]), du)
                ty[:, c], cm[:, c] = type_precip(*a_, borne=None if bo is None else (w(bo[0]), w(bo[1])))
                PKs = PNb[st] if k is None else (PKb[k][st] if k in PKb else None)   # jours « au lieu » : le type vient de la part de neige au lieu (site : pn)
                if PKs is not None and np.isfinite(PKs).any():
                    pk_, t_ = w(PKs), a_[1]; tc_ = ty[:, c]
                    tyP = np.where(pk_ >= .7, 2, np.where(pk_ >= .3, 1, 0)); tyP = np.where(t_ <= NEIGE_TMIN, 2, np.where(t_ >= PLUIE_TMAX, 0, tyP))
                    tc_ = np.where((tc_ >= 0) & np.isfinite(pk_), tyP, tc_).astype('i1'); ty[:, c] = tc_
                    cm[:, c] = np.where(tc_ == 2, np.clip(np.nan_to_num(a_[0]), 0, None) * CMM(np.nan_to_num(t_)), 0.)
                if k is not None and bo is not None:
                    t0_ = type_precip(*a_)[0]; a = ST.setdefault(k, [0, 0, 0., 0]); tc = ty[:, c]; a[0] += int((tc >= 0).sum()); a[1] += int(((tc >= 0) & (tc != t0_)).sum())
        return ty, cm, np.where(ty == 1, np.clip(np.nan_to_num(P), 0, None), 0.)
    for D, mode, nh, it, ir, hr in blocs:
        F = FH if mode == 'h' else FJ; mods = ['aro', 'arp', 'icon'] if mode == 'h' else ['ifs', 'arp', 'icon', 'gfs', 'ch2']   # ch2 : ICON-CH2, J+2 à J+4, une partie de la France
        TM = tab(F['tm'])[it]; PM = np.asarray(F['pm'], 'f4')[ir]; mxm, mnm = np.nanmax(TM, 0), np.nanmin(TM, 0)
        mo = np.array(hr) // 6; V, brut, gard, v3 = {}, {}, [], {}; dur = np.ones(len(ir)) if mode == 'h' else np.array([float(dts[i]) for i in ir])
        for k in mods:
            T_, P_, off = series(F, k)
            if T_ is None or P_ is None: continue
            Tk, Pk = T_[it], P_[ir]
            if k == 'ch2':   # n'existe que sur une partie des points : pas comptés là où il a une valeur, et au moins autant de pas par point qu'aux autres modèles
                if np.isfinite(Tk).any(1).sum() < .75 * len(it) or np.isfinite(Pk).any(1).sum() < .9 * len(ir): continue
                ok = (np.isfinite(Tk).sum(0) >= .75 * len(it)) & (np.isfinite(Pk).sum(0) >= .9 * len(ir))
                if not ok.any(): continue
                Tk, Pk = np.where(ok, Tk, np.nan), np.where(ok, Pk, np.nan)
            else:
                if np.isfinite(Tk).all(1).sum() < .75 * len(it) or np.isfinite(Pk).all(1).sum() < .9 * len(ir): continue
                ok = np.isfinite(Pk).any(0) & np.isfinite(Tk).any(0)
            with np.errstate(all='ignore'):
                tx, tn = np.nanmax(Tk, 0), np.nanmin(Tk, 0)
                M4 = np.array([np.nansum(np.clip(Pk[mo == q], 0, None), 0) for q in range(4)])
            V[k] = np.vstack([np.where(ok, (tx - off) - mxm, np.nan), np.where(ok, (tn - off) - mnm, np.nan), np.where(ok, M4, np.nan)])   # 6 x points
            if mode == 'h':   # détail par modèle (site) : rafale la plus forte du jour (7e ligne), et pas de 3 h (h3 : pluie, écart de température au mélange, rafale, nuages)
                try:
                    Gk = tab(F['g'][k])[it] if F.get('g', {}).get(k) is not None else None; Ck = tab(F['c'][k])[it] if F.get('c', {}).get(k) is not None else None
                    q3t, q3r = np.array([loc(TH[i]).hour // 3 for i in it]), np.array(hr) // 3
                    import warnings
                    with np.errstate(all='ignore'), warnings.catch_warnings():
                        warnings.simplefilter('ignore', RuntimeWarning)
                        gx = np.nanmax(Gk, 0) if Gk is not None else np.full(n, np.nan, 'f4')
                        H3 = np.full((4, 8, n), np.nan, 'f4')
                        for q in range(8):
                            if (q3r == q).any(): H3[0, q] = np.nansum(np.clip(Pk[q3r == q], 0, None), 0)
                            if (q3t == q).any():
                                H3[1, q] = np.nanmean(Tk[q3t == q] - off - TM[q3t == q], 0)
                                if Gk is not None: H3[2, q] = np.nanmax(Gk[q3t == q], 0)
                                if Ck is not None: H3[3, q] = np.nanmean(Ck[q3t == q], 0)
                    V[k] = np.vstack([V[k], np.where(ok, gx, np.nan)]); out['h3'][(D, k)] = np.where(ok, H3, np.nan)
                except Exception as e: print('par modèle : pas de 3 h indisponibles pour', D, k, ':', repr(e)[:150], flush=True)
            brut[k] = dict(r=M4.sum(0), tx=tx, tn=tn, mo=M4); gard.append(k)
            with np.errstate(all='ignore'):   # fiabilité v3 : pluie de chaque pas, maxi et mini sans l'écart constant du modèle, neige (cm) selon l'iso 0 (règle du site)
                Pc = np.clip(np.nan_to_num(Pk), 0, None); TY, CH, ME = neige(F, k, ir, Pc, dur); NW = np.where(TY == 2, Pc, 0.)   # NW : eau tombée en neige (mm)   # cm par mm : table CMM du site ; mêlée : 0 cm (elle tient peu)
                cm = np.nansum(CH, 0); c4 = np.array([np.nansum(CH[mo == q], 0) for q in range(4)]); m4 = np.array([np.nansum(ME[mo == q], 0) for q in range(4)])
            v3[k] = dict(r=np.where(ok, Pc.sum(0), np.nan), tx=np.where(ok, tx - off, np.nan), tn=np.where(ok, tn - off, np.nan), h=Pc, cm=np.where(ok, cm, np.nan),
                         cm4=np.where(ok, c4, np.nan), me=np.where(ok, m4.sum(0), np.nan), nom=NOMS3.get(k, k), w=poids_t(k, mode, W2 if mode == 'j' else None))
            if (c4 >= .05).any(): out['ne'][(D, k)] = np.where(ok, c4, np.nan).astype('f4')   # fenêtre Scénarios : neige de chaque moment (rien si aucune)
            if (c4 >= .05).any(): out['nw'][(D, k)] = np.where(ok, np.array([np.nansum(NW[mo == q], 0) for q in range(4)]), np.nan).astype('f4')   # eau de cette neige (fenêtre Scénarios : « 5 cm / 6 mm d'eau »)
            if (m4 >= .05).any(): out['me'][(D, k)] = np.where(ok, m4, np.nan).astype('f4')   # et eau de la pluie et neige mêlées de chaque moment (mm)
        if not gard: continue
        w3 = [0., 0., 0.]; ech = (dt.date.fromisoformat(D) - loc((FH or FJ)['T'][0] - dt.timedelta(hours=1)).date()).days
        if mode == 'j' and glis and D in gi and float(np.max(glis['w'][gi[D]])) > 0:
            g = gi[D]; w3 = [round(float(x), 2) for x in (glis.get('w3') or [[glis['w'][g]] * 3] * len(glis['dates']))[g]]   # poids (maxi, mini, pluie) : le site n'en dit que l'ordre de grandeur
            r = np.asarray(glis['rr'][g], 'f4'); mo4 = np.full((4, n), np.nan, 'f4'); mo4[0] = r   # médiane GEFS : pluie du jour seule, dans la 1re case (pas de moments)
            V['ens'] = np.vstack([np.asarray(glis['tx'][g], 'f4') - mxm, np.asarray(glis['tn'][g], 'f4') - mnm, mo4]); gard.append('ens')
        out['jours'].append(D); out['mode'].append(mode); out['nh'].append(nh); out['mods'].append(gard); out['ens'].append(w3); out['ech'].append(ech)
        for k in gard: out['v'][(D, k)] = V[k]
        try:   # fiabilité v3 (aperçu ?fiab=v3 du site) : écarts entre les modèles qui font la prévision de ce jour, en catégories ressenties (fiab_v3.py)
            import fiab_v3 as F3
            ks = [k for k in gard if k in v3]
            if len(ks) >= 2:
                with np.errstate(all='ignore'):   # notre prévision, même calcul (règle du site, altitude du village) : de quel côté elle est quand les modèles hésitent
                    cmn = np.nansum(neige(F, None, ir, np.clip(np.nan_to_num(PM), 0, None), dur)[1], 0)
                b3 = F3.brut_modeles([v3[k] for k in ks], np.array(hr, 'f8') + .5, dur, nous=dict(cm=cmn))
                # jour heure par heure qu'AROME ne couvre pas en entier : la fin de journée de notre prévision (le site la complète avec le mélange des jours,
                # pas de 3 h) est comparée entre les modèles de ce mélange, sur ces pas-là ; le jour prend le plus mauvais des deux (fiab_v3.pire)
                fin = hr[-1] + 1 if mode == 'h' and hr else 24
                if fin < 24 and FJ:
                    dj = FJ['dt'] if not np.isscalar(FJ['dt']) else [FJ['dt']] * len(FJ['T'])
                    deb = [loc(T - dt.timedelta(hours=float(d_))) for T, d_ in zip(FJ['T'], dj)]
                    sf = [i for i, x in enumerate(deb) if x.date().isoformat() == D and x.hour >= fin]
                    vf = {}
                    for k in ('ifs', 'arp', 'icon', 'gfs'):
                        T_, P_, off = series(FJ, k)
                        if T_ is None or P_ is None or not sf or np.isfinite(P_[sf]).all(1).sum() < .9 * len(sf): continue
                        with np.errstate(all='ignore'):   # maxi et mini non comparés sur ces quelques heures (0 pour tous)
                            okf = np.isfinite(P_[sf]).any(0); Pc = np.clip(np.nan_to_num(P_[sf]), 0, None); z = np.zeros(n, 'f4')
                            _, CH, MEf = neige(FJ, k, sf, Pc, [float(dj[i]) for i in sf]); cmf = np.nansum(CH, 0); qf = np.array([int((deb[i].hour + float(dj[i]) / 2) // 6) for i in sf]).clip(0, 3)
                            vf[k] = dict(r=np.where(okf, Pc.sum(0), np.nan), tx=z, tn=z, h=Pc, cm=np.where(okf, cmf, np.nan),
                                         cm4=np.array([np.nansum(CH[qf == q], 0) for q in range(4)]), me=np.where(okf, MEf.sum(0), np.nan), nom=NOMS3.get(k, k), w=poids_t(k, 'j', W2))
                    if len(vf) >= 2:
                        mf = np.array([deb[i].hour + float(dj[i]) / 2 for i in sf], 'f8'); df = np.array([float(dj[i]) for i in sf], 'f8')
                        with np.errstate(all='ignore'):
                            cnf = np.nansum(neige(FJ, None, sf, np.clip(np.nan_to_num(np.asarray(FJ['pm'], 'f4')[sf]), 0, None), [float(dj[i]) for i in sf])[1], 0)
                        b3 = F3.pire(b3, F3.brut_modeles(list(vf.values()), mf, df, nous=dict(cm=cnf)), fin)
                out['f3'][D] = F3.compact(b3); out['f3src'][D] = mode
        except Exception as e: print('fiabilité v3 indisponible pour', D, ':', repr(e)[:150], flush=True)
        if mode == 'h' and all(k in brut for k in ('aro', 'arp', 'icon')):
            import fiab_aro as FA
            x = FA.entrees([brut[k] for k in ('aro', 'arp', 'icon')]); k0 = dict(FA.K)
            f = 100 - k0['st'] * x[0] - k0['pf'] * 4 * x[1] * (1 - x[1]) - k0['q'] * x[2] - k0['hr'] * x[3] - k0['ech'] * ech + k0['decal']   # non borné : le site y ajoute PE-AROME
            out['fi'][D] = np.vstack([f, np.round(x[1] * 3)])
    if ST: print('neige des modèles (règle du site) :', ' ; '.join(NOMS3.get(k, k) + ' : ' + ', '.join(x for x in (f"sa part de neige change le type de {a[1]} pas pluvieux sur {a[0]}" if a[0] else '',
                                                               f"iso 0 propre à {a[2] / a[3]:.0f} m en moyenne de celui tiré de la température ({a[3]} pas)" if a[3] else '') if x) for k, a in ST.items()), flush=True)
    return out

# ---------------- jours 6 à 8 au pas de 3 h
# IFS (données ouvertes du CEPMMT) n'est publié que toutes les 6 h au-delà de 144 h ; le mélange des jours suit ses échéances, si bien que les tableaux
# du site passaient à 6 h dès le 6e jour. GFS, lui, donne une vraie prévision toutes les 3 h jusqu'à 240 h (déjà téléchargée, voir gfs()).
# Entre deux échéances de 6 h du mélange (s - 3 et s + 3), on ajoute l'échéance s : le mélange y est la moyenne de ses deux voisins, plus l'écart
# que GFS fait lui-même à l'heure s par rapport à la moyenne de ses deux voisins (sa vraie évolution à 3 h : courbe du jour, arrivée de la pluie).
# Autrement dit, la part d'IFS (absente à cette heure) est estimée en suivant l'évolution de GFS ; GFS garde sa propre valeur. Pas de GFS : rien d'ajouté.
# Pluie : le cumul de 6 h du mélange est partagé entre les deux moitiés comme GFS le partage (moitié-moitié si GFS est sec) ; rafales de même
# (maximum sur chaque moitié) ; ensoleillement : partagé selon la durée du jour dans chaque moitié. Iso 0 d'IFS seul, air libre des sommets,
# incertitude : moyenne des deux voisins (champs lents, déjà interpolés ainsi de 81 à 144 h pour l'iso 0).
def fin_j7(run):
    """Dernière échéance (h depuis le run IFS) du 7e jour affiché, avec la même marge que collecte.fin_j10 (un run sert jusqu'à ~24 h après son heure) :
    216 h pour 00 h, 204 h pour 12 h (multiple de 6 h, dont la valeur donne la pluie du dernier créneau)."""
    import math
    from zoneinfo import ZoneInfo
    PZ = ZoneInfo('Europe/Paris'); d = heure(run); j = (d + dt.timedelta(hours=24)).astimezone(PZ).date() + dt.timedelta(days=8)
    return int(math.ceil((dt.datetime(j.year, j.month, j.day, tzinfo=PZ) - d).total_seconds() / 3600 / 6) * 6)
def soleil_haut(la, lo, t0, h):
    """Part (0 à 1) de l'intervalle [t0, t0 + h heures] où le soleil est à plus de 4° au-dessus de l'horizon, point par point (même calcul que collecte.semaine_run)."""
    import math
    la, lo = np.radians(np.asarray(la, 'f8')), np.asarray(lo, 'f8'); cz = []
    for m in np.arange(5, h * 60, 10):
        t = t0 + dt.timedelta(minutes=float(m)); jj = t.timetuple().tm_yday; de = math.radians(-23.44 * math.cos(2 * math.pi * (jj + 10) / 365))
        ha = np.radians((t.hour + t.minute / 60 - 12) * 15 + lo); cz.append(np.sin(la) * math.sin(de) + np.cos(la) * math.cos(de) * np.cos(ha))
    return (np.array(cz) > math.sin(math.radians(4))).mean(0)
# Iso 0 (et limite pluie-neige l7, qui suit la forme de l'iso 0 de GFS) des pas de 3 h ajoutés : avant le 18/12, moyenne des deux voisins + écart de GFS
# à la moyenne de ses propres voisins, sans limite. Or l'iso 0 de GFS (plus haut passage à 0 °C) saute de plus de 1 000 m d'un pas de 3 h à l'autre quand
# une couche douce en altitude frôle 0 °C (elle existe à un pas : 0 °C vers 2 500-3 000 m ; plus au suivant : 0 °C bas ou sous le sol). Cas vu par Raph
# le 18/12 (Saint-Pierre-de-Chartreuse, jeudi 24) : 680, 2 400, 1 460, 2 240, 3 060 m de 1 h à 13 h, les pas ajoutés (4 h, 10 h) ~1 300 m au-dessus
# de leurs deux voisins. Aux pas natifs d'IFS (3 h jusqu'à 144 h, 16 départements, 253 000 cas), l'iso 0 ne sort de l'intervalle de ses deux voisins
# que de 140 m au plus dans 99 % des cas (260 m dans 99,9 %) ; aux pas ajoutés, 760 m (p99) et jusqu'à 1 340 m. D'où la borne de 150 m.
# Révisé le 18/12 (audit de cohérence de 11 h 51 : 2 001 sauts de plus de 800 m en 3 h le jeudi 24 entre 1 h et 7 h, Lyon 1 037 -> 2 024 m, Clermont
# 1 078 -> 2 452 m) : la borne [min - 150, max + 150] laissait toute la montée des 6 h (et 150 m de plus) dans la première moitié dès que GFS y avait son pic
# (13 % des pas ajoutés étaient collés à la borne). Avant 144 h, entre deux échéances de 6 h, le mélange fait déjà : milieu des voisins + part de GFS dans
# le mélange de l'iso 0 (1/3 : IFS 0,30, GFS 0,15) x écart de GFS (l'iso 0 d'IFS n'y est qu'interpolé, ses niveaux n'étant lus que toutes les 6 h au-delà
# de 78 h). Les pas ajoutés suivent maintenant la même règle (parts, voir melange), et cet apport de GFS reste à ISO3_MARGE m au plus du milieu des deux
# voisins : un vrai redoux d'une échéance de 6 h à l'autre est gardé en entier, partagé entre les deux moitiés au lieu de tomber d'un coup.
ISO3, ISO3_MARGE = ('z0', 'z0i', 'z0v', 'z0mv', 'l7'), 150.
# Risque de pluie (pq) d'un pas des jours : part des modèles qui font tomber au moins PQ_SEUIL mm sur le pas lui-même (le site écrit une quantité dès 0,2 mm).
# Avant le 18/12 : part des modèles qui voyaient au moins 0,3 mm dans la fenêtre du pas ± 1 pas (9 h au pas de 3 h, 18 h au pas de 6 h), recopiée sur les deux
# moitiés des pas ajoutés au-delà de 144 h : « risque 100 % » sur des créneaux à 0 mm (9 502 créneaux à l'audit du 18/12, 11 h 51). Décision de Raph :
# le risque porte sur le créneau seul, comme la quantité. La quantité (vote des modèles, fenêtre ± 1 pas) ne change pas. PQ_PAS=0 : règle d'avant.
PQ_SEUIL = .2
PQ_PAS = os.environ.get('PQ_PAS', '1') != '0'
def risque_pas(X, seuil=PQ_SEUIL):
    """Risque (%) de chaque pas : part des modèles disponibles qui font tomber au moins seuil mm sur ce pas. X : modèles x ... (pluie du pas, NaN = absent)."""
    X = np.asarray(X, 'f8'); d = ~np.isnan(X)
    with np.errstate(invalid='ignore'): v = (X >= seuil - 1e-9) & d
    return np.round(100 * v.sum(0) / np.maximum(d.sum(0), 1))
def borne_rafales(jours):
    """Rafale de chaque pas des jours (maxi sur l'intervalle qui finit à l'échéance) jamais sous le vent moyen à ses deux bouts (le site montre, pour un
    créneau, le vent du début et la rafale du pas). Modifie jours en place ; renvoie le nombre de valeurs relevées."""
    if not jours.get('g') or not jours.get('w'): return 0
    G = np.array([[np.nan if x is None else x for x in r] for r in jours['g']], 'f8'); W = np.array([[np.nan if x is None else x for x in r] for r in jours['w']], 'f8')
    if G.shape != W.shape: return 0
    Wp = np.concatenate([W[:, :1], W[:, :-1]], axis=1)   # vent au début du pas (le premier pas : son vent seul)
    with np.errstate(invalid='ignore'): B = np.fmax(W, Wp); up = np.isfinite(G) & np.isfinite(B) & (B > G)
    if not up.any(): return 0
    G = np.where(up, np.ceil(B - 1e-9), G); jours['g'] = [[None if not np.isfinite(x) else int(round(float(x))) for x in r] for r in G]
    return int(up.sum())
# 22/12 (Raph) : 8 créneaux aussi les jours 8 à 10 (avant : 1 h, 7 h, 13 h, 19 h) ; DENSIFIE3_J=7 pour revenir à la fin du 7e jour
def fin_dens(run): return C.fin_j10(heure(run)) if os.environ.get('DENSIFIE3_J', '10') != '7' else fin_j7(run)
def densifie3(jours, src, la, lo, fin=None, parts=None, pluies=None, seuil=PQ_SEUIL):
    """Ajoute aux jours les échéances de 3 h manquantes (au-delà de 144 h) jusqu'à fin (défaut : fin_dens, fin du 10e jour) là où GFS les donne. Modifie jours en place.
    src : {champ: fonction(T) -> valeurs aux points ou None} pour GFS ('t', 'w', 'c', 'g', 'a', 'pm', 'rh', 'z0', 'tp' cumulé). Renvoie les échéances ajoutées.
    parts : {champ de ISO3: part de GFS dans son mélange, nombre ou tableau (pas d'origine x points)} : la forme de GFS compte à proportion (défaut 1).
    pluies : pluie de chaque modèle à chaque pas d'origine (modèles x pas x points, NaN = absent) : risque pq de chaque moitié = part des modèles qui y
    font tomber au moins seuil mm, leur pluie de 6 h partagée comme GFS partage la sienne (même partage que la quantité) ; sans : pq de 6 h recopié."""
    pas = list(jours['pas']); RI = heure(jours['run']); fin = fin or fin_dens(jours['run']); T = lambda s: RI + dt.timedelta(hours=s); n = len(la)
    def tous(k, ss):
        f = src.get(k); v = [f(T(s)) if f else None for s in ss]
        return None if any(x is None for x in v) else [np.asarray(x, 'f8') for x in v]
    aj = []
    for s in range(3, fin, 3):   # la série reste continue : on s'arrête au premier trou de GFS
        if s in pas or s - 3 not in pas or s + 3 not in pas: continue
        if tous('t', (s - 3, s, s + 3)) is None or tous('tp', (s - 3, s, s + 3)) is None: break
        aj.append(s)
    if not aj: return []
    neuf = sorted(pas + aj); ix = {s: i for i, s in enumerate(pas)}
    def part_gfs(s):   # part de la pluie de 6 h (s - 3 -> s + 3) que GFS fait tomber dans la première moitié (0,5 s'il ne pleut pas)
        g0, gm, g1 = tous('tp', (s - 3, s, s + 3)); d6 = g1 - g0
        return np.where(d6 >= .1, np.clip((gm - g0) / np.maximum(d6, 1e-6), 0, 1), .5)
    def part_iso(k, s):   # part de GFS dans le mélange du champ k au pas ajouté s (moyenne de ses deux voisins), 1 par défaut
        p = (parts or {}).get(k, 1.)
        if np.ndim(p) == 2: p = (np.asarray(p, 'f8')[ix[s - 3]] + np.asarray(p, 'f8')[ix[s + 3]]) / 2
        return np.nan_to_num(np.asarray(p, 'f8'), nan=1.)
    ENT = ('z0', 'z0i', 'z0v', 'z0mv', 'l7', 'lb', 'lh', 'a', 'h', 'so', 'w', 'g', 'c', 'pq', 'pn', 'nb', 'nm', 'nh')   # valeurs entières (comme les colonnes d'origine) ; les autres à 0,1 près
    TRAN = ('t', 'w', 'c', 'pm', 'z0', 'a', 'h', 'u', 'tl', 'z0i', 'z0v', 'z0mv', 'l7')   # valeurs à l'instant de l'échéance ; tp cumulé ; pq, g, so : sur le pas qui finit à l'échéance
    GFS = {'t': 't', 'w': 'w', 'c': 'c', 'pm': 'pm', 'z0': 'z0', 'l7': 'z0', 'h': 'rh'}   # l7 (limite pluie-neige) : suit l'iso 0 de GFS   # champ du mélange -> champ GFS qui donne la forme à 3 h
    BORNE = {'w': (0, None), 'c': (0, 100), 'h': (1, 100), 'z0': (0, None), 'l7': (0, None), 'g': (0, None), 'pn': (0, 100), 'nb': (0, 100), 'nm': (0, 100), 'nh': (0, 100)}
    cles = [k for k, v in jours.items() if isinstance(v, list) and len(v) == n and v and isinstance(v[0], list) and len(v[0]) == len(pas)]
    out = {}
    def entier(k, Y):
        fi = np.isfinite(Y); Z = np.rint(np.where(fi, Y, 0)).astype(int) if k in ENT else np.round(np.where(fi, Y, 0), 1)
        if not fi.all(): Z = Z.astype(object); Z[~fi] = None   # valeur inconnue : None, comme à l'origine
        return [_partage_liste(Z[i].tolist()) for i in range(len(Z))]   # ligne par ligne, valeurs partagées (mémoire)   # valeur inconnue : None, comme à l'origine
    for k in cles:
        X = np.array(jours[k], 'f8'); Y = np.full((n, len(neuf)), np.nan); Y[:, [neuf.index(s) for s in pas]] = X
        for s in aj:
            a, b, m, jb = X[:, ix[s - 3]], X[:, ix[s + 3]], neuf.index(s), neuf.index(s + 3)
            if k == 'tp':   # cumul : partage du cumul de 6 h comme GFS le partage
                Y[:, m] = a + part_gfs(s) * np.clip(b - a, 0, None)
            elif k == 'pq':   # risque de chaque moitié : pluie de 6 h de chaque modèle partagée comme la quantité (part_gfs), sinon celui des 6 h recopié
                X6 = np.asarray(pluies[:, ix[s + 3]], 'f8') if pluies is not None else None
                if X6 is None or X6.shape[-1] != n: Y[:, m] = b
                else: f = part_gfs(s); Y[:, m], Y[:, jb] = risque_pas(f * X6, seuil), risque_pas((1 - f) * X6, seuil)
            elif k in ('lb', 'lh'): Y[:, m] = a   # bornes de la limite (parts de neige) : rangées au début du pas de 6 h, valent pour ses deux moitiés
            elif k == 'g':   # rafale maxi : la valeur de 6 h va à la moitié où GFS souffle le plus, l'autre au prorata de GFS
                G3 = tous('g', (s - 3, s, s + 3))
                if G3 is None: Y[:, m] = b
                else:
                    h1, h2 = np.maximum(G3[0], G3[1]), np.maximum(G3[1], G3[2]); mx = np.maximum(np.maximum(h1, h2), 1e-6)
                    Y[:, m], Y[:, jb] = np.round(b * h1 / mx), np.round(b * h2 / mx)
            elif k == 'so':   # heures de soleil du pas de 6 h, partagées selon la part du jour (soleil à plus de 4°) dans chaque moitié
                p1, p2 = soleil_haut(la, lo, T(s - 3), 3), soleil_haut(la, lo, T(s), 3); H = np.clip(b, 0, None) * 6 / 100
                h1 = np.where(p1 + p2 > 0, H * p1 / np.maximum(p1 + p2, 1e-9), H / 2); h1 = np.clip(h1, H - 3, 3); inc = ~(b >= 0)   # au plus 3 h de soleil par moitié
                Y[:, m] = np.where(inc, b, 100 * h1 / 3); Y[:, jb] = np.where(inc, b, 100 * (H - h1) / 3)
            elif k == 'a':   # direction : moyenne des deux voisins (sur le cercle) plus la rotation de GFS
                lin = np.degrees(np.arctan2(np.sin(np.radians(a)) + np.sin(np.radians(b)), np.cos(np.radians(a)) + np.cos(np.radians(b))))
                A3 = tous('a', (s - 3, s, s + 3)); dv = 0
                if A3 is not None:
                    lg = np.degrees(np.arctan2(np.sin(np.radians(A3[0])) + np.sin(np.radians(A3[2])), np.cos(np.radians(A3[0])) + np.cos(np.radians(A3[2]))))
                    dv = (A3[1] - lg + 180) % 360 - 180
                Y[:, m] = (lin + dv) % 360
            else:   # valeur à l'instant : moyenne des voisins + écart de GFS à la moyenne de ses voisins (sinon moyenne seule)
                Z3 = tous(GFS[k], (s - 3, s, s + 3)) if k in GFS else None
                dv = np.nan_to_num(Z3[1] - (Z3[0] + Z3[2]) / 2) if Z3 is not None else 0
                # iso 0 et limite pluie-neige : la forme de GFS à proportion de sa part dans leur mélange, à ISO3_MARGE mètres au plus du milieu des deux voisins
                if k in ISO3: dv = np.clip(part_iso(k, s) * dv, -ISO3_MARGE, ISO3_MARGE)
                y = (a + b) / 2 + dv; lo_, hi_ = BORNE.get(k, (None, None))
                Y[:, m] = np.clip(y, lo_, hi_) if (lo_ is not None or hi_ is not None) else y
        out[k] = Y if k in ('g', 'w') else entier(k, Y)   # rafale et vent gardés en réels jusqu'à la borne ci-dessous (les autres : convertis tout de suite, mémoire)
    # rafale des deux moitiés jamais sous le vent moyen à leurs bouts (la rafale est partagée selon GFS, le vent interpolé à part : jeudi 24 et vendredi 25
    # à 22 h, « vent 10 km/h, rafales 4 » à l'audit du 18/12)
    if 'g' in out and 'w' in out:
        Wn = out['w']
        for s in aj:
            for j in (neuf.index(s), neuf.index(s + 3)):
                with np.errstate(invalid='ignore'): B = np.fmax(Wn[:, j], Wn[:, j - 1]); out['g'][:, j] = np.where(np.isfinite(B) & (B > out['g'][:, j]), np.ceil(B - 1e-9), out['g'][:, j])
    for k in ('g', 'w'):
        if k in out: out[k] = entier(k, out[k])
    jours.update(out, pas=neuf, pas_gfs=aj)   # tout d'un coup (une erreur en route laisse les jours intacts) ; pas_gfs : échéances ajoutées, le site peut le dire
    return aj
# ---------- pluie heure par heure : méthode (3b) de l'étude du 17/12 (« l'heure vient du consensus, les intensités des trois modèles ») ----------
# Validée par Raph le 17/12 (poids 0,6 / 0,2 / 0,2). Sur 10/12 12Z -> 17/12 09Z (stations archivées + villes, J+1), contre la recette d'avant
# (heures d'AROME, quantité corrigée par les modèles d'accord) : ETS 3 h (>= 0,2 mm) 0,238 contre 0,219, fausses alertes 3 h 1 704 contre 2 192,
# fausses alertes « jour >= 1 mm » 304 contre 342, ETS jour 0,450 contre 0,449, écart moyen du cumul du jour 0,498 contre 0,511 mm.
# PLUIE_METHODE=ancienne : retour immédiat à la recette d'avant (qui reste calculée à chaque passage et archivée : r_old, st_r_old).
PLUIE_POIDS = (.6, .2, .2)   # AROME, ARPEGE, ICON-EU
def lisse1(X):
    """Moyenne glissante ±1 h (axe 0 = heures) ; bords : moyenne des heures présentes ; NaN = absent."""
    ok = ~np.isnan(X); Y = np.where(ok, X, 0); n = ok.astype('f4')
    s = Y.copy(); c = n.copy(); s[1:] += Y[:-1]; s[:-1] += Y[1:]; c[1:] += n[:-1]; c[:-1] += n[1:]
    return np.where(c > 0, s / np.maximum(c, 1), np.nan)
def pluie_consensus(RA, autres, wA=PLUIE_POIDS[0], bloc=2000):
    """Pluie horaire (heures x points) selon la méthode (3b). RA : AROME (heures x points) ; autres : [(X, poids)] ARPEGE, ICON-EU (NaN = absent).
    1) quand : moyenne pondérée des modèles, chacun lissé ±1 h (un modèle absent laisse sa part aux autres) ;
    2) combien : point par point, sur les heures où les trois modèles sont là, les quantiles pondérés de l'ensemble de leurs valeurs horaires,
       redistribués dans l'ordre du consensus (appariement des probabilités) : la plus forte heure du consensus reçoit la plus forte valeur, etc.
    Point où un modèle manque à une heure : ces heures-là gardent la pluie d'AROME ; moins de 6 heures communes : AROME seul.
    Même calcul que proposition_modeles.py de l'étude (vérifié à 0,0005 mm près), fait par paquets de points (les points complets) pour aller vite."""
    XS = [(np.asarray(RA, 'f8'), wA)] + [(np.asarray(X, 'f8'), w) for X, w in autres]; nH, nP = XS[0][0].shape
    out = XS[0][0].copy()
    if len(XS) < 2 or nH < 6: return out
    L = [lisse1(X) for X, _ in XS]
    num = sum(np.where(np.isnan(l), 0, w * l) for l, (_, w) in zip(L, XS)); den = sum(np.where(np.isnan(l), 0, w) for l, (_, w) in zip(L, XS))
    C = num / np.maximum(den, 1e-9)
    tous = np.all([~np.isnan(X) for X, _ in XS], axis=0)   # heures x points où tous les modèles sont là
    plein = tous.all(0); q = (np.arange(nH) + .5) / nH
    wv = np.concatenate([np.full(nH, w) for _, w in XS])
    for a in range(0, nP, bloc):   # points complets : tout l'horizon, par paquets
        p = np.where(plein[a:a + bloc])[0] + a
        if not len(p): continue
        V = np.concatenate([X[:, p] for X, _ in XS], 0); o = np.argsort(V, axis=0, kind='stable')
        v = np.take_along_axis(V, o, 0); cw = np.cumsum(wv[o], 0); cw = cw / cw[-1:]
        k = (cw[None, :, :] < q[:, None, None]).sum(1).clip(0, len(wv) - 1)   # = np.searchsorted(cw, q) colonne par colonne
        r = np.take_along_axis(v, k, 0); oc = np.argsort(C[:, p], axis=0, kind='stable')
        R = np.empty_like(r); np.put_along_axis(R, oc, r, 0); out[:, p] = R
    for p in np.where(~plein)[0]:   # points incomplets (un modèle absent à certaines heures) : un par un
        h = np.where(tous[:, p])[0]
        if len(h) < 6: continue
        v = np.concatenate([X[h, p] for X, _ in XS]); w = np.concatenate([np.full(len(h), wi) for _, wi in XS])
        o = np.argsort(v, kind='stable'); v, w = v[o], w[o]; cw = np.cumsum(w) / w.sum()
        qq = v[np.searchsorted(cw, (np.arange(len(h)) + .5) / len(h)).clip(0, len(v) - 1)]
        r = np.empty(len(h)); r[np.argsort(C[h, p], kind='stable')] = qq; out[h, p] = r
    return out
# Plafond de la pluie (3b) (étude du 18/12, etude-pluie-3b) : l'appariement des probabilités prend les intensités sur TOUT l'horizon et les range dans
# l'ordre du consensus, si bien qu'une tranche où les modèles s'accordent reçoit les plus fortes heures de tout l'horizon (y compris celles qu'un modèle
# met un autre jour) : 4,9 % des tranches de 3 h (pluie >= 0,5 mm) et 1,8 % des jours (>= 1 mm) dépassaient 1,1 fois le plus arrosé des trois modèles
# (jusqu'à +10 mm sur 3 h ; Lyon, samedi 19/12, run 15 h du 17/12 : 12,1 mm contre 9,6 pour AROME). Sur 10/12 -> 17/12 (rejeu, mesures Météo-France),
# le plafond ci-dessous ne change ni les réussites ni l'ETS, baisse un peu l'écart moyen (jour -0,005 mm, 3 h -0,002 mm) et l'EQM (3 h -1 %),
# et retire 2 % de la pluie des jours (Σ prévu / Σ mesuré les jours de pluie : 0,756 -> 0,744 ; ancienne recette 0,721).
# PLUIE_PLAFOND=0 : sans plafond (3b brut, archivé aussi : r_3b_brut).
PLUIE_PLAFOND = float(os.environ.get('PLUIE_PLAFOND', '1.1') or 0)
def plafond_pluie(R, RA, autres, TS, k=PLUIE_PLAFOND):
    """Cumul de chaque tranche de 3 h de Paris (0-3 h, 3-6 h…, comme le site), puis de chaque jour de Paris, au plus k fois le plus grand des cumuls
    des modèles (AROME RA, autres : [ARPEGE, ICON-EU], heures x points, NaN = absent compté 0) sur les MÊMES heures ; les heures de la tranche
    sont réduites dans la même proportion (l'heure et la forme de l'averse ne bougent pas). TS : fins des heures (UTC). k <= 0 : R inchangé."""
    if not k or k <= 0: return R
    from zoneinfo import ZoneInfo
    PZ = ZoneInfo('Europe/Paris'); deb = [(T - dt.timedelta(hours=1)).astimezone(PZ) for T in TS]
    Xs = [X for X in [RA] + list(autres) if X is not None]; out = np.array(R, copy=True)   # même précision que R ; tranches lues une à une (1,7 million de points)
    for cle in (lambda d: (d.date(), d.hour // 3), lambda d: d.date()):   # tranches de 3 h, puis jours
        G = {}
        for i, d in enumerate(deb): G.setdefault(cle(d), []).append(i)
        for ix in G.values():
            a, b = ix[0], ix[-1] + 1   # heures consécutives
            mx = np.max([np.nansum(np.asarray(X[a:b], 'f8'), 0) for X in Xs], 0); s = out[a:b].sum(0, dtype='f8')
            f = np.where(s > k * mx + 1e-9, k * mx / np.maximum(s, 1e-9), 1.)
            out[a:b] *= f[None, :].astype(out.dtype)
    return out
def tw_stull(T, H):
    """Température du thermomètre mouillé (Stull 2011, °C), comme twb du site ; humidité absente : 90 %."""
    T = np.asarray(T, 'f8'); H = np.clip(np.nan_to_num(np.asarray(H, 'f8'), nan=90.), 5, 100)
    return T * np.arctan(.151977 * np.sqrt(H + 8.313659)) + np.arctan(T + H) - np.arctan(H - 1.676331) + .00391838 * H ** 1.5 * np.arctan(.023101 * H) - 4.686035
NEIGE_TMIN, PLUIE_TMAX = -5., 8.   # garde-fous : jamais de pluie à -5 °C ou moins, jamais de neige à +8 °C ou plus
def part_neige(RA, NA, R, T, H=None, Z0=None, zA=None):
    """Part de neige (heures x points, 0 à 1) de la pluie R (méthode 3b), là où elle tombe. T : température d'AROME (à son relief zA), H : humidité,
    Z0 : iso 0 d'AROME (m), RA / NA : pluie et neige d'AROME. Renvoie (part, source) ; source : 0 AROME à l'heure, 1 AROME à l'heure voisine, 2 estimée.
    - AROME pleut à l'heure (> 0,05 mm) : son propre partage, comme avant ;
    - sinon, AROME à l'heure voisine au même lieu (1 h, puis 2 h ; dans l'ordre du site, lpnR : +1, -1, +2, -2) : la pluie du consensus est souvent
      la sienne, décalée d'une heure ;
    - sinon (pluie vue par ARPEGE / ICON seulement), même règle que le site (typeP, lpnK) : limite des 70 % de neige z70 = iso 0 - 300 m (- 375 m dès
      1 mm/h, LNE), toujours au moins 150 m sous l'iso 0 (LNI), 30 % de neige 250 m plus bas (PNB) ; part de neige au relief du point, linéaire
      entre les deux (0,3 à z30, 0,7 à z70) ; sans iso 0 utilisable : thermomètre mouillé (neige = 1,5 - tw, 70 % à 0,8 °C, règle de piFr) ;
      garde-fous de typeP : thermomètre mouillé <= 0 °C neige, >= 2,5 °C pluie ;
    - partout : jamais de pluie à -5 °C ou moins, jamais de neige à +8 °C ou plus."""
    RA, NA, R, T = (np.asarray(x, 'f8') for x in (RA, NA, R, T)); nH = len(RA)
    with np.errstate(all='ignore'): FA = np.where(RA > .05, np.clip(NA / np.maximum(RA, 1e-3), 0, 1), np.nan)
    F = FA.copy(); src = np.where(np.isfinite(FA), 0, -1)
    for d in (1, -1, 2, -2):   # heure voisine d'AROME : FA à i + d
        V = np.full_like(FA, np.nan)
        if d > 0: V[:-d] = FA[d:]
        else: V[-d:] = FA[:d]
        m = np.isnan(F) & np.isfinite(V); F[m] = V[m]; src[m] = 1
    est = np.isnan(F)
    if est.any():
        tw = tw_stull(T, H if H is not None and len(H) == nH else np.full_like(T, 90.))
        fw = np.clip(1.5 - tw, 0, 1)
        fz = np.full_like(T, np.nan)
        if Z0 is not None and len(Z0) == nH and zA is not None:
            z0 = np.asarray(Z0, 'f8'); z = np.asarray(zA, 'f8')[None, :]
            ok = np.isfinite(z0) & ~((T >= 1) & ((z0 < 50) | (z0 < z - 200)))   # iso 0 « incertain » (isoOk du site) : pas utilisé
            z70 = z0 - np.where(R >= 1, 375., 300.); z70 = np.minimum(z70, z0 - 150.); z30 = z70 - 250.
            fz = np.where(ok & np.isfinite(z), np.clip(.3 + .4 * (z - z30) / (z70 - z30), 0, 1), np.nan)
        fe = np.where(np.isfinite(fz), fz, fw); fe = np.where(tw <= 0, 1., np.where(tw >= 2.5, 0., fe))
        F = np.where(est, fe, F); src = np.where(est, 2, src)
    F = np.where(T <= NEIGE_TMIN, 1., np.where(T >= PLUIE_TMAX, 0., F))
    return np.clip(np.nan_to_num(F), 0, 1), src
# ---------------- pluie, mêlée ou neige d'un pas : la règle du site (typeP, bandeF, l7J), pour chaque modèle de la fenêtre Scénarios
# Critique de Raph du 18/12 (Saint-Pierre-de-Chartreuse, 891 m, mardi 22) : notre prévision disait « 20 mm de pluie et 7 cm de neige » (limite
# pluie-neige sous l'iso 0, neige l'après-midi) alors qu'IFS, ICON et ICON-CH2 (24 à 36 mm, 0 à 3 °C) ne voyaient AUCUNE neige : la neige de chaque
# modèle ne dépendait que de sa température au village (0 °C ou moins). « Ce n'est pas que lié à la température, c'est surtout lié à l'iso 0. »
# Désormais, la même règle que le site pour notre prévision (app.js : typeP, bandeF, basI, capI, gelS, l7J ; mêmes seuils) :
#  - limite des 70 % de neige hi : l7 (profil IFS, collecte.limite_neige) quand il existe, sinon iso 0 − 300 m (− 375 m dès 1 mm/h, LNE) ;
#    plancher iso 0 − 500 m (− 600 m dès 4 mm/h ou sous 70 % d'humidité, GXI) sauf air froid au sol (0,5 °C ou moins, TFS) ; air froid au sol :
#    limite abaissée jusqu'à l'altitude où l'air passe à +1 °C (gelS) ; toujours au moins 150 m sous l'iso 0 (LNI) ; iso 0 « incertain » (isoOk) : rien ;
#  - lieu au-dessus de hi : neige ; dans les 250 m dessous (PNB) : pluie et neige mêlées ; plus bas : pluie ;
#  - sans altitude ou sans limite : thermomètre mouillé (neige sous 0,8 °C, mêlée jusqu'à 1,2 °C, neige dès 0 °C) ; pluie dès 2,5 °C quoi qu'il arrive ;
#  - cm : eau des pas de neige x CMM(température) ; la mêlée tient peu : 0 cm (son eau est rendue à part, comme le site la compte en mm).
LNE_P, LNI_P, PNB_P, TFS_P = (300., 375.), 150., 250., .5
def iso_ok(z0, T, z):
    """isoOk du site : iso 0 connu, et pas « au sol ou sous le lieu » quand il fait 1 °C ou plus au lieu (modèles en désaccord)."""
    z0, T, z = (np.asarray(x, 'f8') for x in (z0, T, z))
    with np.errstate(invalid='ignore'): return np.isfinite(z0) & ~((T >= 1) & ((z0 < 50) | (np.isfinite(z) & (z0 < z - 200))))
PART_DZ = 500.   # m : la part de neige d'un modèle ne vaut que pour un lieu à moins de PART_DZ de son relief (au-delà, la bande n'est pas mesurée)
def borne_part(F, zm, z=None):
    """Bornes (bas, haut) de la limite des 70 % de neige tirées de la part de neige F (0 à 1) qu'un modèle donne lui-même à son relief zm (m) :
    même forme de bande que le site (30 % à hi − 250 m, 70 % à hi, part linéaire : 0,16 par 100 m, soit 0 à 100 % sur 625 m ; mesurée sur AROME,
    z70 − z30 = 256 m en médiane). Part entre 2 et 98 % : la limite est connue, hi = zm + (0,7 − F) x 625 m (bas = haut). Toute neige (>= 98 %) :
    hi au plus zm − 187,5 m (le 100 % est au relief ou plus bas), rien en bas. Toute pluie (<= 2 %) : hi au moins zm + 437,5 m, rien en haut.
    F ou zm inconnus (pas d'eau, pas de champ) : pas de borne (-inf, +inf).
    z : altitude du lieu. Garde-fou (Raph, 18/12 : « jamais de neige à Montmélian, 290 m, parce que la maille d'un modèle est haute ») : la part ne
    compte que si le lieu est à moins de PART_DZ (500 m) du relief du modèle ; lieu d'altitude inconnue : pas de borne. Ainsi, avec la bande, la part
    d'une maille ne peut donner de la neige qu'à un lieu au plus 187 m sous elle (de la mêlée : 437 m), et ne peut pas non plus retirer la neige d'un
    fond de vallée froid très en dessous d'elle."""
    F, zm = np.asarray(F, 'f8'), np.asarray(zm, 'f8'); ok = np.isfinite(F) & np.isfinite(zm)
    if z is not None:
        z = np.asarray(z, 'f8')
        with np.errstate(invalid='ignore'): ok = ok & np.isfinite(z) & (np.abs(zm - z) <= PART_DZ)
    hf = zm + (.7 - np.clip(F, 0, 1)) * (PNB_P / .4)
    with np.errstate(invalid='ignore'):
        bas = np.where(ok & (F < .98), np.where(F <= .02, zm + .7 * PNB_P / .4, hf), -np.inf)
        haut = np.where(ok & (F > .02), np.where(F >= .98, zm - .3 * PNB_P / .4, hf), np.inf)
    return bas, haut
def wmed_inf(V, W):
    """Médiane pondérée le long du 1er axe (modèles) de bornes pouvant valoir -inf / +inf (pas de borne) ; NaN ou poids nul : modèle absent.
    Égalité parfaite entre une borne et « pas de borne » : pas de borne (le côté prudent)."""
    V = np.asarray(V, 'f8'); S = np.where(V == np.inf, 1e9, np.where(V == -np.inf, -1e9, V))
    m = wmedp(S, W); return np.where(m >= 1e8, np.inf, np.where(m <= -1e8, -np.inf, m))
def bornes_melange(F, R, ZM, W, z):
    """Bornes (bas, haut ; pas x points) de la limite des 70 % de neige de NOTRE prévision des jours, tirées des parts de neige des modèles (Raph, 18/12 :
    « notre prévision des jours doit aussi utiliser la part de neige des modèles », isothermie). F, R : {modèle: (pas x points)} neige et eau de chaque
    modèle sur le pas ; ZM : {modèle: relief (points)} ; W : {modèle: poids (pas x points)} comme le vote de la pluie du mélange ; z : altitude des lieux.
    Pour chaque modèle qui voit de l'eau (0,1 mm), ses bornes (borne_part, même correction d'altitude et même garde-fou que la neige par modèle) ;
    bornes du mélange = médiane pondérée des bornes de ces modèles (si tous s'accordent : exactement les leurs ; un seul modèle à large maille ne
    décide pas contre les autres). Aucun modèle : pas de borne (-inf, +inf)."""
    ks = [k for k in F if k in R and k in ZM and ZM[k] is not None]
    if not ks: return None, None
    B0 = B1 = WW = None   # mémoire (19/12) : rangés directement dans les tableaux modèles x pas x points (plus de liste puis copie : deux fois moins au plus haut)
    for i, k in enumerate(ks):
        P = np.clip(np.nan_to_num(np.asarray(R[k], 'f8')), 0, None); S = np.asarray(F[k], 'f8')
        with np.errstate(invalid='ignore', divide='ignore'): fr = np.where(P >= .1, np.clip(S / np.maximum(P, 1e-6), 0, 1), np.nan)
        b0, b1 = borne_part(fr, np.asarray(ZM[k], 'f8')[None, :], np.asarray(z, 'f8')[None, :] if z is not None else np.nan)
        info = np.isfinite(b0) | np.isfinite(b1); fr = S = None
        if B0 is None: B0, B1, WW = (np.empty((len(ks),) + np.shape(b0), 'f8') for _ in range(3))
        B0[i], B1[i] = b0, b1; WW[i] = np.where(info, np.broadcast_to(np.asarray(W.get(k, 1.), 'f8'), P.shape), 0.); b0 = b1 = info = P = None
    vu = WW.sum(0) > 0
    with np.errstate(invalid='ignore'): return np.where(vu, wmed_inf(B0, WW), -np.inf), np.where(vu, wmed_inf(B1, WW), np.inf)
def type_precip(R, T, Z0, L7, H, z, du, borne=None):
    """Pluie (0), mêlée (1) ou neige (2) de chaque pas, et neige (cm) : même règle que le site pour notre prévision des jours (app.js tyM / typeP,
    l7J, bandeF ; voir plus haut). Tableaux pas x points (ou diffusables) : R eau du pas (mm), T température au lieu au début du pas (°C), Z0 iso 0
    (m, sous le relief : 0 comme le site, NaN inconnu), L7 limite des 70 % de neige du profil (m, NaN : estimation iso 0 − LNE), H humidité (%, NaN :
    90 % pour le thermomètre mouillé), z altitude du lieu (m, NaN inconnue), du durée du pas (h). Renvoie (ty, cm) ; ty = -1 sans eau (< 0,05 mm).
    borne : (bas, haut) de la limite tirées de la part de neige du modèle lui-même (borne_part) ; elles passent AVANT l'iso 0 (plancher compris) :
    la part du modèle vient de sa propre fonte de la neige, qui voit l'isothermie (iso 0 à 1 600 m, neige à 800 m par remontée de sud sans vent)."""
    R, T, Z0, L7, H = (np.asarray(x, 'f8') for x in (R, T, Z0, L7, H)); z = np.asarray(z, 'f8'); du = np.asarray(du, 'f8')
    sh = np.broadcast_shapes(R.shape, T.shape, Z0.shape, L7.shape, H.shape, z.shape, du.shape)
    R, T, Z0, L7, H, z, du = (np.broadcast_to(x, sh) for x in (R, T, Z0, L7, H, z, du))
    with np.errstate(invalid='ignore', divide='ignore'):
        rh = np.clip(np.nan_to_num(R), 0, None) / np.maximum(du, 1e-6)
        tw = tw_stull(T, H); ok = iso_ok(Z0, T, z); fr = T <= TFS_P
        gx = np.where((rh >= 4) | (np.isfinite(H) & (H < 70)), 600., 500.)   # GXI
        bas = lambda v: np.where(ok & ~fr & np.isfinite(v), np.maximum(v, Z0 - gx), v)   # basI
        cap = lambda v: np.where(ok & np.isfinite(v), np.minimum(v, Z0 - LNI_P), v)        # capI
        # hi : l7 gardé entre le plancher et LNI sous l'iso 0 (l7J), sinon iso 0 − LNE (sans condition, comme l7J ; bandeF corrige ensuite)
        hi = np.where(np.isfinite(L7), cap(bas(L7)), Z0 - np.where(rh >= 1, LNE_P[1], LNE_P[0]))
        lo = hi - PNB_P
        u = bas(hi) - hi; u = np.where(u > 0, u, 0); hi, lo = hi + u, lo + u                           # bandeF : plancher
        g = np.where(fr & np.isfinite(z), np.minimum(hi, z + (T - 1) / GR), hi); d = hi - g; hi, lo = hi - d, lo - d   # air froid au sol (gelS)
        d = hi - cap(hi); d = np.where(d > 0, d, 0); hi, lo = hi - d, lo - d                           # plafond (capI)
        if borne is not None:   # part de neige des modèles : la limite (après plancher, air froid, plafond) reste dans ses bornes ; sans iso 0 : thermomètre mouillé (comme le site)
            b0, b1 = (np.broadcast_to(np.nan_to_num(np.asarray(x, 'f8'), nan=v, posinf=np.inf, neginf=-np.inf), sh) for x, v in zip(borne, (-np.inf, np.inf)))
            h2 = np.where(np.isfinite(hi), np.clip(hi, b0, b1), hi); lo = lo + (h2 - np.where(np.isfinite(hi), hi, 0)); hi = h2
        bande = np.isfinite(hi) & np.isfinite(z)
        ty_b = np.where(z >= hi, 2, np.where(z >= lo, 1, 0))
        ty_w = np.where(tw <= 0, 2, np.where(tw < .8, 2, np.where(tw <= 1.2, 1, 0)))
        ty = np.where(tw >= 2.5, 0, np.where(bande, ty_b, ty_w))
        ty = np.where(R >= .05, ty, -1).astype('i1')
        cm = np.where(ty == 2, np.clip(np.nan_to_num(R), 0, None) * CMM(np.nan_to_num(T)), 0.)
    return ty, cm
def l7_modele(L7, dz, Rk, Rm, du):
    """Limite des 70 % de neige d'un modèle à partir de celle de notre prévision (l7 : profil IFS, décalé comme l'iso 0 mélangé) : déplacée comme
    l'iso 0 du modèle (dz = iso 0 du modèle − iso 0 de notre prévision) et selon sa propre intensité (même terme que collecte.limite_neige,
    − 90 m x ln(1 + 2 x pluie en mm/h), compté par rapport à notre pluie Rm) : un modèle identique à notre prévision a exactement notre limite."""
    with np.errstate(invalid='ignore'):
        f = lambda r: np.log1p(2 * np.clip(np.nan_to_num(np.asarray(r, 'f8')), 0, None) / np.maximum(np.asarray(du, 'f8'), 1e-6))
        return np.asarray(L7, 'f8') + np.asarray(dz, 'f8') - 90 * (f(Rk) - f(Rm))
# ---------------- jours « au lieu » (validé par Raph le 18/12 ; Saint-Pierre-de-Chartreuse, 891 m, mardi 22 : « Neige dès » au-dessus de l'iso 0 et
# pluie l'après-midi alors que tous les modèles voient de la neige au village). Trois causes : (1) la température de chaque modèle était ramenée de son
# relief au lieu avec −0,65 °C / 100 m, or sous une chute de neige l'air est presque à 0 °C (la fonte le refroidit) : ICON à −1 °C à 1 261 m devenait
# +1,4 °C au village, ARPEGE +0,4 °C à 1 362 m devenait +3,4 °C ; (2) l'iso 0 était mélangé avec IFS + ICON-EU + GFS, la limite pluie-neige (lb, lh)
# avec cinq modèles et d'autres poids : chiffres de groupes différents, limite parfois au-dessus de l'iso 0 ; (3) le site déclarait « mêlée » dès
# +0,9 °C au thermomètre mouillé, alors que par air saturé il neige souvent à +1 / +1,5 °C. Désormais, pour chaque modèle et chaque pas des jours :
#  - température au lieu en air saturé (le modèle fait tomber de l'eau sur le pas qui finit ou commence à l'instant ; part pleine dès SAT_MMH mm/h,
#    rien à sec) : IFS, son profil (air libre à l'altitude du lieu, collecte.t_libre, déjà lu pour les sommets) ; les autres, leur température à 2 m
#    ramenée avec GS = 0,5 °C / 100 m (gradient de l'air saturé, le même qui relie l'iso 0 et la température ci-dessous ; vérifié sur IFS : écart
#    <= 0,3 °C au profil). Ancrée sur la température du modèle à son relief, et non « 0,5 °C × (iso 0 − lieu) / 100 » seul : un lieu au niveau du relief
#    du modèle garde la température du modèle, et une pluie douce de plaine (iso 0 à 2 500 m) ne fabrique pas 3 °C de plus. À sec : la règle d'avant
#    (−0,65 °C / 100 m jusqu'au relief AROME, puis gradient local d'AROME, collecte.gradients) : les inversions des nuits claires restent ;
#  - iso 0 de chaque modèle : IFS (profil, virtuel sous le relief), ICON-EU (HZEROCL), GFS (plus haut 0 °C), ICON-CH2 (freezing_level_height, ich2.lire) ;
#    sous le relief (pas de 0 °C au-dessus du sol, air gelé) : relief + T / GS ; ARPEGE (pas d'iso 0 léger : il faudrait son paquet IP1, plusieurs
#    centaines de Mo) et toute échéance sans iso 0 : estimé relief + T / GS, valable seulement en air saturé, donc compté avec la part « air saturé »
#    de son poids (à sec il ne compte pas dans l'iso 0 ni la neige : une vallée froide en inversion le mettrait au sol) ;
#  - part de neige au lieu : la neige ne fond qu'en traversant de l'air au-dessus de 0 °C. Courbe selon d = iso 0 − lieu : 100 % jusqu'à 100 m, 70 % à
#    300 m, 30 % à 550 m, 0 à 800 m (linéaire par morceaux ; règle mesurée sur AROME le 16/12, z70 = iso 0 − 300 m). Quand le modèle donne sa propre
#    part de neige à son relief (IFS sf, ICON-EU, ARPEGE, GFS CPOFP, ICON-CH2 si publiée) entre 3 et 97 % avec son relief à 150 m au moins sous son
#    iso 0, la courbe prend l'échelle de ce modèle (d* = courbe⁻¹(part), échelle = d au relief / d*, bornée à ECH_NEIGE) ; relief du modèle sous le
#    lieu : au moins la part du relief ;
#  - un seul mélange : température, iso 0, part de neige au lieu et limite des 70 % (iso 0 − 300 m x échelle) avec les MÊMES modèles et les MÊMES
#    poids que la température des jours (poids fixes ou appris, part d'ICON-EU l'après-midi, part d'ICON-CH2) : la limite reste sous l'iso 0 par
#    construction. La part mélangée est publiée (colonne 'pn' des jours, %) : le site en tire pluie (< 30 %), mêlée (30-70 %), neige (>= 70 %).
GS = .005          # °C par mètre : gradient de l'air saturé (température au lieu, iso 0 estimé)
def rechauffement_neige(dz, T):
    """Couche de fonte (20/12, vérification ICON-CH2 contre 311 stations des Alpes et du Jura, 10-20/12, outils/verif_isotherme.py de agent-sonde-pi) :
    sous le relief du modèle (dz > 0, m), quand il précipite et qu'il fait au plus 3 °C au relief, l'air ne se réchauffe que de 0,25 °C / 100 m sur
    les 300 premiers mètres (la fonte des flocons le garde près de 0 °C), puis de 0,6 °C / 100 m (mesuré : +0,5 °C à 200 m, +0,75 à +1,1 à 300 m,
    +2 à +2,3 à 500 m, au lieu de +1,3 / +1,9 / +3,2 avec 0,65 °C / 100 m). Renvoie (réchauffement en °C, f) : f = 1 jusqu'à 3 °C au relief, 0 dès 5 °C."""
    d = np.clip(np.asarray(dz, 'f8'), 0, None)
    return .0025 * np.minimum(d, 300.) + .006 * np.maximum(d - 300., 0.), np.clip((5. - np.asarray(T, 'f8')) / 2., 0., 1.)
TL_ECART = 1.5     # °C : écart maximal de l'air libre d'IFS à sa température à 2 m ramenée en air saturé (voir lieu_jours)
SAT_MMH = .2       # mm/h : eau du modèle à partir de laquelle l'air est compté saturé (part pleine ; linéaire en dessous)
COURBE_NEIGE = ((100., 300., 550., 800.), (1., .7, .3, 0.))   # (d = iso 0 − lieu en m, part de neige)
ECH_NEIGE = (1 / 3., 3.)   # échelle de la courbe d'un modèle : bornée (une part de 96 % avec l'iso 0 à 1 500 m du relief ne peut pas tout étirer)
# 18/12 23 h 50 : COUPÉ PAR DÉFAUT (LIEU_JOURS=1 pour le remettre). Avec l'IFS de 12 UTC frais, le calcul « au lieu » porte sur 93 311 lieux (64 226 avec
# l'IFS repris) et le mélange a été tué deux fois de suite (« runner has received a shutdown signal », code 143 : très probablement la mémoire) juste
# après « iso 0 des jours mélangé » : plus aucune prévision publiée. À reprendre : mesurer la mémoire du mélange, alléger les relevés (float32 → par
# morceaux, seulement les lieux publiés), puis remettre '1'.
LIEU_JOURS = os.environ.get('LIEU_JOURS', '1') != '0'   # LIEU_JOURS=0 : calcul d'avant (température −0,65 °C / 100 m, iso 0 IFS + ICON-EU + GFS, bornes lb / lh)
LIEU = None   # essais (LIEU_GARDE=1) : dernier calcul « au lieu » (RL, PLF, iL, pas), lu par outils/village_jours_test.py
ZL = None   # altitude de chaque point pour les jours « au lieu » (villes : commune, communes : village, sommets : sommet ; NaN ailleurs), posée par collecte.phase_fin
# Vérifications du 18/12 au soir (essai sur les 34 746 communes, outils/village_jours_test.py) :
#  - EST_DZ : un iso 0 ESTIMÉ (relief + T / GS : ARPEGE toujours, ou une échéance sans champ) est trop fragile pour voter : ARPEGE, relief 1 362 m,
#    +2,2 °C et 48 à 97 % de neige à son relief, donnait 4,5 °C et 0 % de neige à Saint-Pierre (891 m). Relief à EST_DZ m au plus du lieu : sa propre
#    part au relief vaut pour le lieu ; plus loin : il ne compte ni dans la neige (son eau reste comptée, partagée selon les autres modèles), ni dans
#    l'iso 0 et la limite, ni dans la correction de température au lieu ;
#  - CAL_PART : la courbe ne prend l'échelle d'un modèle que si sa part au relief est entre ces bornes (voir part_au_lieu) ;
#  - TW_NEIGE : part de neige au plus TW_NEIGE[1] selon le thermomètre mouillé du lieu (température affichée, humidité des jours ; voir borne_tw).
EST_DZ = 200.
CAL_PART = (.03, .97)
TW_NEIGE = ((1.5, 2., 2.5, 3.), (1., .7, .3, 0.))   # (thermomètre mouillé au lieu en °C, part de neige au plus) : plafond large, n'écarte que l'impossible (Raph, 18/12)
def est_loin(est, oro, ZL):
    """Iso 0 estimé avec un relief à plus de EST_DZ m du lieu (EST_DZ None : règle coupée)."""
    if EST_DZ is None: return np.zeros(np.shape(est), bool)
    with np.errstate(invalid='ignore'): return np.asarray(est, bool) & ~(np.abs(np.asarray(oro, 'f8') - np.asarray(ZL, 'f8')) <= EST_DZ)[None, :]
def borne_tw(pn, T, H):
    """Part de neige (0 à 1) bornée par le thermomètre mouillé du lieu (Stull, température T et humidité H représentatives du pas ; 90 % si inconnue).
    Plafond LARGE (Raph, 18/12 : « en air sec, la neige peut arriver à 3 ou 4 °C ; en air humide, il ne faut pas se dire qu'à 2 °C il ne peut pas
    neiger, au pire de la neige humide ») : le thermomètre mouillé couvre déjà l'air sec (4 °C à 50 % d'humidité : ~1 °C) ; part au plus 100 % jusqu'à
    1,5 °C, 70 % à 2 °C, 30 % à 2,5 °C, 0 à 3 °C (linéaire entre) ; en dessous du plafond, c'est la part des modèles qui décide."""
    with np.errstate(invalid='ignore'):
        cap = np.interp(tw_stull(T, H), *TW_NEIGE); return np.where(np.isfinite(pn) & np.isfinite(np.asarray(T, 'f8')), np.minimum(pn, cap), pn)
def courbe_neige(d):
    """Part de neige (0 à 1) selon d = iso 0 − lieu (m), COURBE_NEIGE ; NaN -> NaN."""
    return np.interp(np.asarray(d, 'f8'), *COURBE_NEIGE)
def courbe_neige_inv(p):
    """d (m) où la courbe vaut p (0 à 1) : 100 m pour 1, 800 m pour 0."""
    return np.interp(-np.asarray(p, 'f8'), [-x for x in COURBE_NEIGE[1]], COURBE_NEIGE[0])
def part_au_lieu(d_lieu, p_r, d_rel, sous):
    """Part de neige au lieu (0 à 1) et échelle de la courbe d'un modèle. d_lieu, d_rel : iso 0 du modèle − lieu, − son relief (m) ; p_r : part de
    neige que le modèle donne à son relief (0 à 1, NaN sans eau ou sans champ) ; sous : relief du modèle plus bas que le lieu (au moins p_r)."""
    p_r, d_rel = np.asarray(p_r, 'f8'), np.asarray(d_rel, 'f8')
    with np.errstate(invalid='ignore', divide='ignore'):
        ok = np.isfinite(p_r) & (p_r > CAL_PART[0]) & (p_r < CAL_PART[1]) & (d_rel >= 150)
        e = np.where(ok, np.clip(d_rel / courbe_neige_inv(np.where(ok, p_r, .5)), *ECH_NEIGE), 1.)
        p = courbe_neige(np.asarray(d_lieu, 'f8') / e)
        p = np.where(np.asarray(sous, bool) & np.isfinite(p_r) & np.isfinite(p), np.fmax(p, p_r), p)
    return p, e
def iso0_modele(z0, t, oro, champ=True):
    """Iso 0 « virtuel » d'un modèle (m, au-dessus de la mer) et masque « estimé d'après la température » : z0 son iso 0 (NaN : pas de 0 °C au-dessus
    du sol), t sa température à 2 m, oro son relief. Pas de 0 °C au-dessus du sol par air gelé (z0 inconnu ou au relief, t < 0) : relief + t / GS,
    sous le relief (mélangeable comme une température). Champ absent à ce pas (champ=False : ARPEGE, ICON-EU avant 24 h) : relief + t / GS aussi,
    mais « estimé » (valable en air saturé seulement)."""
    t, oro = np.asarray(t, 'f8'), np.asarray(oro, 'f8')
    z0 = np.asarray(z0, 'f8') if (champ and z0 is not None) else np.full(np.broadcast_shapes(t.shape, oro.shape), np.nan)
    with np.errstate(invalid='ignore'):
        if not champ or z0 is None: return np.where(np.isfinite(t), oro + t / GS, np.nan), np.isfinite(t)
        sous = (~np.isfinite(z0) | (z0 <= oro + 50)) & (t < 0)
        return np.where(sous, oro + t / GS, z0), np.zeros(z0.shape, bool)
def lieu_jours(M, ZL, zA, du, GJ=None, TV=None):
    """Jours « au lieu » (voir plus haut), sur les pas d'origine des jours (pas x points). M : {modèle: dict(t température à 2 m à son relief, oro relief
    (points), z0 iso 0 (NaN : rien ; pas sans champ : z0ok False), z0ok (pas), w poids normalisé de sa température dans le mélange (0 : absent),
    p eau du pas qui finit à l'échéance (mm), s neige de ce pas (mm ou NaN), tl (IFS) air libre à l'altitude du lieu)} ; ZL altitude des lieux,
    zA relief AROME, du durée des pas (h), GJ gradient du chemin d'avant (collecte.gradients, pas x points ; GR à défaut), TV : lieux dont la
    température est ramenée (communes). Renvoie dict(dtv correction de température au lieu (°C, NaN hors TV), sat, iso, wi poids de l'iso 0 et de la
    neige, pr part de neige au relief du pas qui commence à l'échéance (rangée au début du pas, comme le site lit l7 et lb), z0 iso 0 mélangé, oro)."""
    ZL, zA, du = np.asarray(ZL, 'f8'), np.asarray(zA, 'f8'), np.asarray(du, 'f8')
    nP = len(du); GJ = np.full((nP, len(ZL)), GR) if GJ is None else np.asarray(GJ, 'f8')
    dz = np.nan_to_num(np.clip(zA - ZL, -800, 800)); R = dict(sat={}, iso={}, wi={}, pr={}, oro={}, w={})
    num, den, dtv = np.zeros((nP, len(ZL))), np.zeros((nP, len(ZL))), np.zeros((nP, len(ZL)))
    with np.errstate(invalid='ignore', divide='ignore'):
        for k, m in M.items():
            T, oro, W = np.asarray(m['t'], 'f8'), np.asarray(m['oro'], 'f8')[None, :], np.nan_to_num(np.asarray(m['w'], 'f8'))
            P = np.clip(np.asarray(m['p'], 'f8'), 0, None); r = P / du[:, None]; r1 = np.full_like(r, np.nan); r1[:-1] = r[1:]
            sat = np.clip(np.fmax(np.nan_to_num(r), np.nan_to_num(r1)) / SAT_MMH, 0, 1)   # eau sur le pas qui finit ou qui commence à l'instant
            told = T + GR * (oro - zA[None, :]) + GJ * dz[None, :]   # chemin d'avant : relief du modèle -> relief AROME -> lieu
            dzl = oro - ZL[None, :]; Rn, fn = rechauffement_neige(dzl, T)   # 20/12 : sous le relief du modèle, couche de fonte (voir rechauffement_neige)
            tnew = T + np.where(dzl > 0, fn * Rn + (1 - fn) * GS * dzl, GS * dzl)
            if m.get('tl') is not None:   # IFS : son profil, seulement au-dessus de son relief (dessous, ses niveaux de pression sont extrapolés sous son sol),
                # et à TL_ECART au plus de sa température à 2 m ramenée en air saturé (essai du 18/12 sur les 34 746 communes : sans borne, jusqu'à 8,6 °C
                # d'écart, air libre doux au-dessus d'un lac d'air froid où la pluie tombe sur un sol gelé)
                tl = np.asarray(m['tl'], 'f8'); ok_ = np.isfinite(tl) & (ZL[None, :] >= oro)
                tnew = np.where(ok_, tnew + np.clip(tl - tnew, -TL_ECART, TL_ECART), tnew)
            z0ok = np.asarray(m.get('z0ok', np.zeros(nP, bool)), bool)
            iso = np.full_like(T, np.nan); est = np.zeros(T.shape, bool)
            for j in range(nP):
                iso[j], est[j] = iso0_modele(m['z0'][j] if m.get('z0') is not None else None, T[j], oro[0], bool(z0ok[j]))
            loin = est_loin(est, oro[0], ZL)   # iso 0 estimé et relief loin du lieu : ni correction de température, ni iso 0, ni neige (voir EST_DZ)
            dtv += W * np.where(loin, 0., sat) * np.nan_to_num(tnew - told)
            if os.environ.get('LIEU_GARDE'): R.setdefault('tlieu', {})[k] = (told + np.where(loin, 0., sat) * (tnew - told)).astype('f4')   # essais : température du modèle au lieu
            wi = np.where(np.isfinite(iso) & np.isfinite(T), W * np.where(est, sat, 1.), 0.)
            R.setdefault('est', {})[k] = est
            S_ = np.asarray(m['s'], 'f8') if m.get('s') is not None else np.full_like(P, np.nan)
            pr0 = np.where(P >= .1, np.clip(S_ / np.maximum(P, 1e-6), 0, 1), np.nan); pr = np.full_like(pr0, np.nan); pr[:-1] = pr0[1:]   # début du pas
            R['iso'][k], R['wi'][k], R['pr'][k], R['oro'][k] = iso.astype('f4'), wi.astype('f4'), pr.astype('f4'), oro[0].astype('f4')
            if os.environ.get('LIEU_GARDE'): R['sat'][k], R['w'][k] = sat.astype('f4'), W.astype('f4')   # essais seulement (mémoire)
            # eau du pas qui commence à l'échéance et poids du modèle dans la PLUIE de ce pas (rangés au début du pas) : la part de neige mélangée
            # est l'eau de neige / l'eau totale (parts_lieu), pas une moyenne de parts
            pe = np.full_like(P, np.nan); pe[:-1] = P[1:]; wp0 = np.nan_to_num(np.asarray(m['wp'], 'f8')) if m.get('wp') is not None else np.zeros_like(P); wp = np.zeros_like(wp0); wp[:-1] = wp0[1:]
            R.setdefault('pe', {})[k], R.setdefault('wp', {})[k] = pe.astype('f4'), wp.astype('f4')
            wz = np.where(loin, 0., wi); num += wz * np.nan_to_num(iso); den += wz
    tv = np.ones(len(ZL), bool) if TV is None else np.asarray(TV, bool)
    R['dtv'] = np.where(tv[None, :] & np.isfinite(ZL)[None, :], dtv, np.nan).astype('f4'); R['z0'] = np.where(den > 0, num / np.maximum(den, 1e-9), np.nan).astype('f4')
    R['zl'] = ZL; return R
PN_EAU = .05   # mm : eau pesée des modèles en dessous de laquelle la part de neige mélangée est celle d'un pas « s'il tombait quelque chose »
def parts_lieu(R, s=None):
    """Part de neige au lieu de chaque modèle (pk), mélangée (pn), limite des 70 % mélangée (l7) et iso 0 mélangé (z0), d'après lieu_jours, avec
    toute la colonne déplacée de s mètres (glissement vers la médiane GEFS, correction du maxi / mini : l'iso 0 de chaque modèle bouge de s).
    Iso 0 et limite : poids de la température (famille « chaleur »). Part de neige (précision validée par Raph le 18/12) : PAS une moyenne de parts,
    mais l'eau de neige mélangée sur l'eau mélangée, chaque modèle pesé par son poids dans la PLUIE des jours (vote : modèles disponibles à parts
    égales, ICON-CH2 avec sa part) et par l'eau qu'il fait tomber sur le pas : un modèle sec qui voit de la neige ne décide pas du type d'une pluie
    apportée par un autre. Aucune eau (moins de PN_EAU mm pesés) : part « s'il tombait quelque chose », moyenne des parts aux poids de la pluie.
    Pas x points ; NaN là où aucun modèle n'a d'iso 0."""
    ZL = np.asarray(R['zl'], 'f8')[None, :]; s = 0. if s is None else np.nan_to_num(np.asarray(s, 'f8'))
    pk, n7, nz, den, ne, ee, nf, df, nw = {}, 0., 0., 0., 0., 0., 0., 0., 0.
    for k, iso in R['iso'].items():
        z = np.asarray(iso, 'f8') + s; oro = np.asarray(R['oro'][k], 'f8')[None, :]; w = np.asarray(R['wi'][k], 'f8')
        p, e = part_au_lieu(z - ZL, R['pr'][k], z - oro, oro < ZL)
        es = np.asarray(R.get('est', {}).get(k, np.zeros(p.shape, bool)), bool); lo_ = est_loin(es, oro[0], ZL[0]); pr_ = np.asarray(R['pr'][k], 'f8')
        p = np.where(es & ~lo_ & np.isfinite(pr_), pr_, p); w = np.where(lo_, 0., w)   # iso 0 estimé : sa part au relief s'il est proche du lieu, sinon il ne compte pas
        pk[k] = np.where(w > 0, p, np.nan).astype('f4')
        ok = (w > 0) & np.isfinite(p); w = np.where(ok, w, 0.)
        n7 = n7 + w * np.nan_to_num(z - 300. * e); nz = nz + w * np.nan_to_num(z); den = den + w; nw = nw + w * np.nan_to_num(p)
        wp = np.where(ok, np.asarray(R['wp'][k], 'f8'), 0.); eau = wp * np.clip(np.nan_to_num(np.asarray(R['pe'][k], 'f8')), 0, None)
        ne = ne + eau * np.nan_to_num(p); ee = ee + eau; nf = nf + wp * np.nan_to_num(p); df = df + wp
    with np.errstate(invalid='ignore', divide='ignore'):
        d = np.where(den > 0, den, np.nan); pf = np.where(df > 0, nf / np.maximum(df, 1e-12), nw / d)   # sans poids de pluie (modèle sans eau connue) : poids de la température
        pn = np.where(ee >= PN_EAU, ne / np.maximum(ee, 1e-12), pf); pn = np.where(den > 0, pn, np.nan)
        return dict(pk=pk, pn=pn.astype('f4'), l7=(n7 / d).astype('f4'), z0=(nz / d).astype('f4'))
def nuages_ref(RN, RA, CA, autres, seuil=.1):
    """Nuages (par étage) sous lesquels tombe la pluie RN : là où RN >= seuil, le ciel du modèle qui fait cette pluie, pour ne jamais annoncer de
    pluie sous un ciel clair. CA : {étage: heures x points} d'AROME ; autres : [(pluie, {étage: heures x points ou None})] ARPEGE, ICON-EU.
    Dans l'ordre : AROME s'il pleut à l'heure ; AROME à l'heure voisine où il pleut (+1, -1, +2, -2) ; ARPEGE / ICON-EU qui pleuvent à l'heure
    (le plus nuageux) ; sinon le plus nuageux des modèles à l'heure. Renvoie {étage: heures x points} (NaN là où RN < seuil) et la source (0 à 3)."""
    nH = len(RN); E = ('cl', 'cm', 'ch'); out = {k: np.full(np.shape(RN), np.nan) for k in E}; src = np.full(np.shape(RN), -1)
    besoin = np.asarray(RN) >= seuil
    def pose(m, val):
        m = m & besoin & (src < 0)
        for k in E: out[k][m] = val[k][m]
        src[m] = pose.n
    pose.n = 0; pose(np.asarray(RA) >= seuil, CA)
    pose.n = 1
    for d in (1, -1, 2, -2):
        V = {k: np.full(np.shape(RN), np.nan) for k in E}; M_ = np.zeros(np.shape(RN), bool)
        if d > 0: M_[:-d] = np.asarray(RA)[d:] >= seuil
        else: M_[-d:] = np.asarray(RA)[:d] >= seuil
        for k in E:
            if d > 0: V[k][:-d] = CA[k][d:]
            else: V[k][-d:] = CA[k][:d]
        pose(M_, V)
    pose.n = 2; mx = {k: np.full(np.shape(RN), np.nan) for k in E}; mm = np.zeros(np.shape(RN), bool)
    for X, C_ in autres:
        if C_ is None or any(C_.get(k) is None for k in E): continue
        p = np.nan_to_num(np.asarray(X, 'f8')) >= seuil; mm |= p
        for k in E: mx[k] = np.where(p, np.fmax(mx[k], C_[k]), mx[k])
    pose(mm, mx)
    pose.n = 3; tout = {k: np.fmax.reduce([CA[k]] + [C_[k] for _, C_ in autres if C_ is not None and C_.get(k) is not None]) for k in E}
    pose(np.ones(np.shape(RN), bool), tout)
    return out, src
def pearome_archive(la, lo, nA, SA, f=None):
    """Risque de pluie PE-AROME (Météo-France : P(>= 1 mm en 3 h), lissé ~5 km ; outils/pearome.py, branche satpi) pour l'archive de la collecte :
    pea_v (heures x villes, %, valeur i = fenêtre de 3 h qui finit à pea_t0 + i h, exactement ce que lit le site), pea_g et st_pea (grille du fichier,
    0,1°, une heure sur 3 (pea_gh) : fenêtres de 3 h qui se suivent sans se recouvrir, interpolées aux villes et aux stations archivées), pea_run,
    pea_t0, pea_fait. Fichier : PEAROME_JSON, sinon pearome.json (la tâche du mélange le prend sur la branche satpi). Absent ou illisible : rien."""
    f = f or os.environ.get('PEAROME_JSON') or 'pearome.json'
    if not os.path.exists(f): print('historique : pas de', f, '(PE-AROME non archivé)', flush=True); return {}
    o = json.load(open(f)); out = dict(pea_run=np.array(str(o['run'])), pea_t0=np.array(str(o['t0'])), pea_fait=np.array(str(o.get('fait', ''))))
    try:
        V = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'villes.json')))
        if len(V) == nA and o.get('villes'):
            n = int(o.get('n') or max(len(x) for x in o['villes'].values())); X = np.full((n, nA), np.nan, 'f4')
            for i, v in enumerate(V):
                L = o['villes'].get(v['id']) or []
                X[:len(L), i] = [np.nan if x is None else x for x in L[:n]]
            out['pea_v'] = X.astype('f2')
    except Exception as e: print('PE-AROME, villes non archivées :', repr(e)[:120], flush=True)
    if o.get('m') and o.get('gh'):
        import base64
        gh = [int(x) for x in o['gh']]; nj, ni = int(o['nj']), int(o['ni'])
        G = np.frombuffer(base64.b64decode(o['m']), 'u1').reshape(len(gh), nj, ni).astype('f4'); G[G >= 255] = np.nan
        def ech(pla, plo):   # interpolation bilinéaire ; NaN hors grille ou si une maille voisine est hors domaine
            y, x = (float(o['la0']) - np.asarray(pla, 'f8')) / float(o['pas']), (np.asarray(plo, 'f8') - float(o['lo0'])) / float(o['pas'])
            j0, i0 = np.floor(y).astype(int), np.floor(x).astype(int); fy, fx = y - j0, x - i0
            ok = (j0 >= 0) & (i0 >= 0) & (j0 + 1 < nj) & (i0 + 1 < ni); j0, i0 = np.clip(j0, 0, nj - 2), np.clip(i0, 0, ni - 2)
            r = G[:, j0, i0] * (1 - fy) * (1 - fx) + G[:, j0, i0 + 1] * (1 - fy) * fx + G[:, j0 + 1, i0] * fy * (1 - fx) + G[:, j0 + 1, i0 + 1] * fy * fx
            return np.where(ok[None, :], r, np.nan)
        out['pea_gh'] = np.array(gh, 'i2'); out['pea_g'] = ech(la[:nA], lo[:nA]).astype('f2')
        if len(SA): out['st_pea'] = ech(np.asarray(la)[SA], np.asarray(lo)[SA]).astype('f2')
    print('historique : PE-AROME run', o['run'], '(fenêtres de 3 h à partir de', o['t0'] + ')', ', '.join(f'{k} {out[k].shape}' for k in ('pea_v', 'pea_g', 'st_pea') if k in out), flush=True)
    return out
def pluie_ancienne(RA, autres, wA=.6):
    """Recette d'avant le 17/12 : heures d'AROME ; quantité corrigée (facteur borné à 0,5-2) par les modèles qui voient la même averse à ±2 h.
    Renvoie (pluie, facteur)."""
    nH = len(RA); fen = lambda X: np.array([np.nansum(X[max(0, i - 2): i + 3], axis=0) for i in range(nH)])
    WA = fen(RA); SEUIL = .2; num, den = wA * WA, np.full_like(WA, wA)
    for X, w in autres:
        W = fen(np.nan_to_num(X)); d = ~np.isnan(X) & (W >= SEUIL) & (WA >= SEUIL)   # d'accord : même averse dans la fenêtre
        num += np.where(d, w * W, 0); den += np.where(d, w, 0)   # en place (mêmes arrondis que la recette d'avant : tableaux de la précision d'AROME)
    f = np.clip(np.where(WA > 0, num / np.maximum(den * WA, 1e-6), 1), .5, 2)
    return RA * f, f
def melange(run, NH, S, jours, la, lo, ifs_ok=True, nA=0, archive=None, obs=None, info=None):
    """Modifie S (horaire AROME) et jours (IFS) en place. Renvoie les tendances GEFS (ou None).
    info : sources déjà lues aux points (collecte en parallèle : za, arp, icon, gfs, gefs, gsp, zi ; None = absente) ; sinon téléchargées ici."""
    memoire('début du mélange'); compacte(jours); memoire('jours IFS partagés')
    t0 = time.time(); R0 = heure(run); zA = None; info = {k: (info or {}).get(k) for k in ('za', 'arp', 'icon', 'gfs', 'gefs', 'gsp', 'zi', 'ens', 'ch2')} if info is not None else {}
    if os.environ.get('REJOUER'):   # test local : on reprend les modèles déjà téléchargés (instantané) au lieu de tout retélécharger
        import pickle, gzip; info = pickle.load(gzip.open(os.environ['REJOUER']))['info']
    for nom, f in ([] if info else  [('za', lambda: relief_arome(run, la, lo)), ('arp', lambda: arpege(la, lo)), ('icon', lambda: icon_eu(la, lo)), ('gfs', lambda: gfs(la, lo)), ('gefs', lambda: gefs(la, lo)), ('gsp', lambda: gefs_dispersion(la, lo)),
                   ('zi', lambda: relief_ifs(jours['run'], la, lo) if jours else None), ('ch2', lambda: __import__('ich2').lire(la, lo) if (jours and ich2_part() > 0) else None)]):
        try: info[nom] = f()
        except Exception as e: print(nom, 'indisponible :', repr(e)[:160], flush=True); info[nom] = None
    if os.environ.get('INSTANTANE'):
        import pickle, gzip, copy; pickle.dump(dict(run=run, NH=NH, S=copy.deepcopy(S), jours=copy.deepcopy(jours), la=la, lo=lo, nA=nA, obs=obs, info=info), gzip.open(os.environ['INSTANTANE'], 'wb')); print('instantané :', os.environ['INSTANTANE'], round(os.path.getsize(os.environ['INSTANTANE']) / 1e6, 1), 'Mo', flush=True)
    global ZA; ZA = info.get('za')   # relief AROME aux points, repris pour ramener chaque commune à l'altitude de son village
    if info.get('za') is None:   # relief AROME aux points absent : jamais de mélange sauté en silence (18/12 : prévision AROME seul publiée)
        try: info['za'] = C.en(C.oro_arome(run), la, lo); print('relief AROME aux points : relu (fichier du run, copie en cache ou run précédent)', flush=True)
        except Exception as e:
            print('relief AROME introuvable :', repr(e)[:150], flush=True)
            info['za'] = C.relief_approche(la, lo); C.alerte('degrade', 'relief AROME introuvable : relief approché (terrain lissé) pour le mélange')
        ZA = info['za']
    # poids selon le retard de chaque run (18/12, voir RETARD_PENTE) ; rejeu (REJOUER) : heure de référence = run AROME + 4 h
    try: fixe_retards(dict(arp=(info.get('arp') or {}).get('run'), icon=(info.get('icon') or {}).get('run'), gfs=(info.get('gfs') or {}).get('run'),
                           ifs=jours['run'] if jours else None, ch2=(info.get('ch2') or {}).get('run')), R0 + dt.timedelta(hours=4) if os.environ.get('REJOUER') else dt.datetime.now(UTC))
    except Exception as e: AGE_F.clear(); print('retard des runs incalculable, poids d\'avant :', repr(e)[:150], flush=True)
    zA, A, I, G, E, zI = info['za'], info['arp'], info['icon'], info['gfs'], info['gefs'], info['zi']
    if zA is None: raise RuntimeError('relief AROME absent : mélange impossible')
    def vers(src, k, T, oro=None):   # valeur d'une source à l'instant T (heure entière UTC), ramenée à l'altitude AROME pour la température
        if src is None: return None
        h = int(round((T - src['run']).total_seconds() / 3600)); v = src[k].get(h)
        if v is None: return None
        return v + GR * (src['oro'] - zA) if (k == 't' and src.get('oro') is not None) else v
    def cumul(src, T):
        if src is None: return None
        h = int(round((T - src['run']).total_seconds() / 3600)); return src['tp'].get(h) if h > 0 else (np.zeros(len(la)) if h == 0 else None)
    def z0m(src, T):   # iso 0 propre d'un modèle (ICON-EU, GFS) à l'instant T, même définition que le nôtre (plus haut passage à 0 °C, au-dessus de la mer)
        if src is None or not src.get('z0'): return None
        h = int(round((T - src['run']).total_seconds() / 3600)); v = src['z0'].get(h); t2 = src['t'].get(h)
        if v is None: return None
        v = np.asarray(v, 'f4'); o = src.get('oro')
        if o is None or t2 is None: return v
        return np.where((~np.isfinite(v) | (v <= o + 50)) & (t2 < 0), o + t2 / GR, v)   # pas de 0 °C au-dessus du sol : altitude virtuelle (même règle qu'IFS)
    def cumk(src, k, T):   # cumul d'un champ k (neige : 'sn') depuis le début du run, comme cumul() pour la pluie
        if src is None or not src.get(k): return None
        h = int(round((T - src['run']).total_seconds() / 3600)); return src[k].get(h) if h > 0 else (np.zeros(len(la)) if h == 0 else None)
    def getk(src, k, T):   # valeur instantanée d'un champ k (part gelée de GFS : 'fz') à l'instant T
        if src is None or not src.get(k): return None
        v = src[k].get(int(round((T - src['run']).total_seconds() / 3600))); return None if v is None else np.asarray(v, 'f4')
    # 1) heures AROME. Température et vent : moyenne (AROME 50 %, ARPEGE et ICON-EU 25 %).
    #    Pluie : AROME décide de l'heure. Les autres ne font que confirmer (même averse à ±2 h près) et ajuster la quantité.
    #    'pq' = part des modèles qui voient de la pluie dans la fenêtre de ±2 h (sert au « risque d'averse » et à la confiance).
    nH = len(S['t']); TS = [R0 + dt.timedelta(hours=i + 1) for i in range(nH)]; NAN = np.full(len(la), np.nan)
    T0 = [np.array(x, 'f4').copy() for x in S['t']]   # températures AROME d'origine (pour garder pluie et neige cohérentes)
    G0 = [np.array(x, 'f4').copy() for x in S['g']] if S.get('g') and len(S['g']) == nH else None   # rafales AROME d'origine (détail par modèle du site), avant le mélange du vent
    AR = {}   # historique (premiers nA points : les villes) pour apprendre plus tard les erreurs de chaque modèle
    # stations archivées en plus des villes (prévisions de chaque modèle au point de la station) : vérification sans appariement, zones d'altitude
    SA = (obs['i0'] + stations_archive(obs, int(os.environ.get('ARCHIVE_STATIONS', 200)))) if (obs and nA and archive) else np.zeros(0, int)
    ix = np.r_[np.arange(nA), SA].astype(int) if nA else np.zeros(0, int)   # villes puis stations archivées
    if nA:
        AR.update(aro_t=np.array(S['t'], 'f4')[:, :nA], aro_r=np.array(S['r'], 'f4')[:, :nA], aro_w=np.array(S['w'], 'f4')[:, :nA], aro_g=np.array(S['g'], 'f4')[:, :nA], za=np.asarray(zA, 'f4')[:nA])
        if len(SA):
            AR.update(st_id=np.array([obs['id'][k - obs['i0']] for k in SA]), st_z=np.asarray(obs['z'], 'f4')[SA - obs['i0']], st_za=np.asarray(zA, 'f4')[SA],
                      **{f'st_aro_{k}': np.array(S[k], 'f4')[:, SA].astype('f2') for k in ('t', 'r', 'w')})
            try:   # 20/12 : gradient local d'AROME aux stations archivées (°C/m), pour vérifier la couche de fonte des heures (collecte.communes)
                G_ = S.get('gam') or []
                if G_ and all(len(g) > int(SA.max()) for g in G_): AR['st_gam'] = np.array([np.asarray(g, 'f4')[SA] for g in G_], 'f4').astype('f2')
            except Exception as e: print('archive : gradient aux stations non gardé :', repr(e)[:120], flush=True)
    def pluie_h(s, T):
        c1, c0 = cumul(s, T), cumul(s, T - dt.timedelta(hours=1))
        return np.clip(c1 - c0, 0, None) if (c1 is not None and c0 is not None) else NAN
    AU = [(s, w * fa(n)) for s, w, n in ((A, .2, 'arp'), (I, .2, 'icon')) if s is not None]   # x facteur de retard du run (18/12)
    O = {id(s): np.array([pluie_h(s, T) for T in TS]) for s, _ in AU}   # heures x points, NaN si pas de valeur
    memoire('heures : pluie des modèles lue')
    NA0 = np.array(S['n'], 'f4') if S.get('n') and len(S['n']) == nH else None   # neige d'AROME lui-même (avant le mélange) : fenêtre Scénarios
    RA = np.array(S['r'], 'f4'); fen = lambda X: np.array([np.nansum(X[max(0, i - 2): i + 3], axis=0) for i in range(nH)])
    # risque affiché (pq) : part des modèles qui voient de la pluie dans la fenêtre de ±2 h (inchangé)
    WA = fen(RA); SEUIL = .2; vu = (WA >= SEUIL).astype('f4'); nb = np.ones_like(WA)
    for s, w in AU:
        X = O[id(s)]; W = fen(np.nan_to_num(X)); dispo = ~np.isnan(X); nb += dispo; vu += dispo & (W >= SEUIL)
    # p3 (depuis le 18/12) : part des modèles (AROME, ARPEGE, ICON-EU) qui font tomber au moins 0,2 mm sur l'heure d'avant, l'heure et la suivante,
    # c'est-à-dire la fenêtre exacte du risque PE-AROME que le site lit pour cette heure ([t − 1 h, t + 2 h], peaP). Le site affiche la moyenne des deux
    # (grp7 et texte du jour) : mesure sur les relevés du 17/12 12 h au 18/12 9 h UTC (outils/pearome_moyenne_test.py), score de Brier (pluie
    # >= 0,2 mm en 3 h) 0,135 avec PE-AROME seul, 0,118 avec la moyenne, sur les créneaux secs comme sur les pluvieux. pq (±2 h) reste pour le reste.
    f3 = lambda X: np.array([np.nansum(X[max(0, i - 1): i + 2], axis=0) for i in range(nH)])
    v3 = (f3(RA) >= SEUIL).astype('f4'); n3 = np.ones_like(v3)
    for s, w in AU:
        X = O[id(s)]; dispo = ~np.isnan(X); n3 += dispo; v3 += dispo & (f3(np.nan_to_num(X)) >= SEUIL)
    # pluie : méthode (3b) (l'heure du consensus, les intensités des trois modèles) ; la recette d'avant est calculée aussi (archivée, PLUIE_METHODE=ancienne)
    PM = 'ancienne' if os.environ.get('PLUIE_METHODE', '').strip().lower() in ('ancienne', 'old', '0') else '3b'
    R_OLD, f = pluie_ancienne(RA, [(O[id(s)], w) for s, w in AU])
    try: R_3B = pluie_consensus(RA, [(O[id(s)], w) for s, w in AU]).astype('f4') if AU else RA.copy()
    except Exception as e: print('pluie (3b) impossible, recette d\'avant :', repr(e)[:200], flush=True); R_3B = None; PM = 'ancienne'
    R_3B_BRUT = R_3B
    if R_3B is not None and PLUIE_PLAFOND > 0:   # plafond : jamais plus de 1,1 fois le plus arrosé des modèles sur une tranche de 3 h ou un jour (voir plafond_pluie)
        try:
            R_3B = plafond_pluie(R_3B_BRUT, RA, [O[id(s)] for s, _ in AU], TS).astype('f4')
            with np.errstate(all='ignore'):
                print('pluie (3b) plafonnée à', PLUIE_PLAFOND, 'x le plus arrosé des modèles (3 h, jour) : cumul moyen', round(float(np.nanmean(np.nansum(R_3B_BRUT, 0))), 2), '->',
                      round(float(np.nanmean(np.nansum(R_3B, 0))), 2), 'mm ; heures réduites', int((R_3B < R_3B_BRUT - 1e-4).sum()), flush=True)
        except Exception as e: print('pluie (3b) : plafond impossible, 3b brut :', repr(e)[:200], flush=True); R_3B = R_3B_BRUT
    R_NEW = R_OLD if PM == 'ancienne' else R_3B
    with np.errstate(all='ignore'):
        print('pluie heure par heure : méthode', '(3b) consensus 0,6 / 0,2 / 0,2' if PM == '3b' else 'd\'avant (PLUIE_METHODE=ancienne)', '; cumul moyen AROME', round(float(np.nanmean(np.nansum(RA, 0))), 2),
              'mm, recette d\'avant', round(float(np.nanmean(np.nansum(R_OLD, 0))), 2), 'mm', ', (3b) ' + str(round(float(np.nanmean(np.nansum(R_3B, 0))), 2)) + ' mm' if R_3B is not None else '',
              '; heures >= 0,1 mm : AROME', int((RA >= .1).sum()), 'avant', int((R_OLD >= .1).sum()), '(3b)', int((R_3B >= .1).sum()) if R_3B is not None else '-', flush=True)
    # part de neige de la pluie retenue : celle d'AROME là où il pleut à l'heure (comme avant) ; ailleurs (pluie décalée ou vue par ARPEGE / ICON-EU),
    # celle d'AROME à l'heure voisine, sinon d'après le thermomètre mouillé et la limite pluie-neige du lieu (part_neige : mêmes règles que le site)
    FRN = None
    if PM == '3b':
        try:
            hh = S.get('h') if S.get('h') and len(S['h']) == nH else None; zz = S.get('z0') if S.get('z0') and len(S['z0']) == nH else None
            FRN, SRCN = part_neige(RA, np.array(S['n'], 'f4'), R_NEW, np.array(T0, 'f4'), np.array(hh, 'f4') if hh is not None else None, np.array(zz, 'f4') if zz is not None else None, zA)
            m_ = np.asarray(R_NEW) >= .1
            print('part de neige (3b) des heures >= 0,1 mm : AROME à l\'heure', int((m_ & (SRCN == 0)).sum()), ', AROME à l\'heure voisine', int((m_ & (SRCN == 1)).sum()),
                  ', estimée (thermomètre mouillé, iso 0)', int((m_ & (SRCN == 2)).sum()), '; iso 0', 'utilisé' if zz is not None else 'absent', flush=True)
        except Exception as e: print('part de neige (3b) : calcul impossible, partage d\'AROME seul :', repr(e)[:200], flush=True); FRN = None
    memoire('heures : pluie mélangée')
    n = 0
    for i, T in enumerate(TS):
        # poids : appris sur les archives par échéance (biais/poids.json, voir outils/poids.py), sinon fixes (AROME 50 %, ARPEGE et ICON-EU 25 %) ;
        # un modèle absent laisse sa part à AROME
        PT, PW = poids_appris('horaire', 't', i + 1, zA, POIDS_FIXES['h_t'] if i + 1 <= 24 else POIDS_FIXES['h_t2']), poids_appris('horaire', 'w', i + 1, zA, POIDS_FIXES['h_w'])
        autres = [(s, nom) for s, nom in ((A, 'arp'), (I, 'icon')) if vers(s, 't', T) is not None]
        if autres:
            wa = 1 - sum(PT[nm] for _, nm in autres); S['t'][i] = wa * S['t'][i] + sum(PT[nm] * vers(s, 't', T) for s, nm in autres)
            for k in ('w', 'g'):
                L = [(PW[nm], vers(s, k, T)) for s, nm in autres if vers(s, k, T) is not None]
                if L: S[k][i] = (1 - sum(w for w, _ in L)) * S[k][i] + sum(w * np.nan_to_num(v, nan=0) for w, v in L)
            n += 1
        fr = np.where(S['r'][i] > .05, np.clip(S['n'][i] / np.maximum(S['r'][i], 1e-3), 0, 1), 0) if FRN is None else FRN[i]
        S['r'][i] = R_NEW[i]; S['n'][i] = S['r'][i] * fr
    S['pq'] = [np.round(100 * vu[i] / nb[i]) for i in range(nH)]
    S['p3'] = [np.round(100 * v3[i] / n3[i]) for i in range(nH)]
    # fourchettes (écart entre modèles) : chaque modèle seul, heure par heure, et le mélange retenu
    memoire('heures : avant fourchettes')
    FH = dict(T=TS, t={'aro': T0, **{n_: [vers(s_, 't', T) for T in TS] for s_, n_ in ((A, 'arp'), (I, 'icon')) if s_ is not None}}, tm=[np.array(x, 'f4') for x in S['t']],
              p={'aro': RA, **{n_: O[id(s_)] for s_, n_ in ((A, 'arp'), (I, 'icon')) if s_ is not None}}, pm=np.array(S['r'], 'f4'), dt=1)
    try:   # neige donnée par chaque modèle lui-même (mm d'eau de l'heure) et son relief : fenêtre Scénarios (par_modele, borne_part)
        def neige_h(s_, T):
            c1, c0 = cumk(s_, 'sn', T), cumk(s_, 'sn', T - dt.timedelta(hours=1)); return np.clip(c1 - c0, 0, None) if (c1 is not None and c0 is not None) else NAN
        FH['sp'] = {**({'aro': NA0} if NA0 is not None else {}), **{n_: np.array([neige_h(s_, T) for T in TS], 'f4') for s_, n_ in ((A, 'arp'), (I, 'icon')) if s_ is not None and s_.get('sn')}}
        FH['zm'] = {k: np.asarray(z_, 'f4') for k, z_ in (('aro', zA), ('arp', A.get('oro') if A else None), ('icon', I.get('oro') if I else None)) if z_ is not None}
    except Exception as e: print('par modèle : neige des modèles (heures) indisponible :', repr(e)[:150], flush=True)
    # nuages : AROME n'est plus seul juge. Pour chaque étage (bas, moyen, haut), on retient l'avis de la majorité pondérée des modèles
    # (médiane pondérée : AROME 40 %, ARPEGE 25 %, ICON-EU 25 %, GFS 10 %, grille grossière). Une médiane, pas une moyenne :
    # pas de ciel « moyen » fabriqué quand les modèles s'accordent ; si AROME voit le beau seul contre trois, on suit les trois.
    def neb(src, k, T):
        if src is None or not src.get(k): return None
        h = int(round((T - src['run']).total_seconds() / 3600))
        for dh in (0, -1, 1, -2, 2):   # GFS : toutes les 3 h
            if h + dh in src[k]: return np.asarray(src[k][h + dh], 'f4')
        return None
    tot = lambda l, m, h: 1 - (1 - np.asarray(l) / 100) * (1 - np.asarray(m) / 100) * (1 - .45 * np.asarray(h) / 100)
    global NEB_AROME, NEB_MIX; NEB_AROME = [tot(S['cl'][i], S['cm'][i], S['ch'][i]) for i in range(nH)]; NEB_MIX = NEB_AROME
    LOG_A = [float(np.asarray(S['cl'][i])[REF]) for i in range(nH)] if REF is not None else None
    try:
        nn = 0
        # pas de pluie sous un ciel clair : là où la pluie retenue tombe (>= 0,1 mm), jamais moins de nuages que le modèle qui la fait tomber
        # (AROME à l'heure ou à l'heure voisine, sinon ARPEGE / ICON-EU qui pleuvent, sinon le plus nuageux ; voir nuages_ref). Recette d'avant : AROME à l'heure.
        RN = np.array(S['r'], 'f4'); CA = {k: np.array(S[k], 'f4') for k in ('cl', 'cm', 'ch')}
        if PM == '3b':
            NR, SRC_N = nuages_ref(RN, RA, CA, [(O[id(s_)], {k: (np.array([NAN if x is None else x for x in v], 'f4') if any(x is not None for x in v) else None) for k in ('cl', 'cm', 'ch') for v in [[neb(s_, k, T) for T in TS]]}) for s_, _ in AU])
            m_ = RN >= .1; print('nuages sous la pluie (3b) : ciel d\'AROME à l\'heure', int((m_ & (SRC_N == 0)).sum()), ', à l\'heure voisine', int((m_ & (SRC_N == 1)).sum()),
                                  ', ciel d\'ARPEGE / ICON-EU qui pleuvent', int((m_ & (SRC_N == 2)).sum()), ', le plus nuageux', int((m_ & (SRC_N == 3)).sum()), flush=True)
        else: NR = {k: np.where(RA >= .1, CA[k], np.nan) for k in CA}
        for i, T in enumerate(TS):
            for k in ('cl', 'cm', 'ch'):
                L = [(np.asarray(S[k][i], 'f4'), .4)] + [(v, w) for s, w in ((A, .25), (I, .25), (G, .1)) if (v := neb(s, k, T)) is not None]
                m = L[0][0]
                if len(L) > 1: m = avis(np.array([v for v, _ in L]), [w for _, w in L]); m = np.where(np.isfinite(m), m, L[0][0]); nn += k == 'cl'
                S[k][i] = np.where(np.isfinite(NR[k][i]), np.fmax(m, NR[k][i]), m)
        NEB_MIX = [tot(S['cl'][i], S['cm'][i], S['ch'][i]) for i in range(nH)]
        if REF is not None:   # journal : nuages bas vus par chaque modèle au point de référence (Grenoble), pour contrôle
            for i in range(0, min(nH, 24), 2):
                T = TS[i]; L_ = [('AROME', LOG_A[i])] + [(n_, (neb(s_, 'cl', T)[REF] if neb(s_, 'cl', T) is not None else None)) for s_, n_ in ((A, 'ARPEGE'), (I, 'ICON'), (G, 'GFS'))]
                print('  nuages bas', iso(T), ' '.join(f'{n_} {"-" if v is None else round(float(v))}' for n_, v in L_), '-> retenu', round(float(S['cl'][i][REF])), flush=True)
        print('nuages : avis de la majorité des modèles sur', nn, 'heures sur', nH, flush=True)
    except Exception as e: print('nuages non mélangés :', repr(e)[:150], flush=True)
    memoire('heures : nuages mélangés')
    try: debiaise(S, TS, None, zA, la, lo)
    except Exception as e: print('biais non corrigés :', repr(e)[:150], flush=True)
    if obs: recale(S, TS, obs, zA, la, lo)
    if obs:   # prévision finale aux stations, ramenée à leur altitude : la page compare au relevé frais et reporte l'écart sur les lieux à moins de 7 km
        try:
            i0 = obs['i0']; n = len(obs['t']); zs = np.asarray(zA[i0:i0 + n], 'f8'); H = [k for k, T in enumerate(TS) if T <= R0 + dt.timedelta(hours=13)]
            V = np.array([np.asarray(S['t'][k][i0:i0 + n], 'f8') + gr(S, k, slice(i0, i0 + n)) * (np.nan_to_num(zs, nan=0) - obs['z']) * np.isfinite(zs) for k in H])
            # Min. et Max. mesurés depuis minuit (jour_passe.py) : 5e valeur de chaque station, [mini, maxi, dernière heure] ; jm : le jour ; sans eux, fichier d'avant
            try: import jour_passe; JM, MM = jour_passe.mesures(obs['id'][:n]); print('min. et max. mesurés du jour :', sum(x is not None for x in MM), 'stations', flush=True)
            except Exception as e: print('min. et max. mesurés indisponibles :', repr(e)[:120], flush=True); JM, MM = None, [None] * n
            json.dump(dict(t0=iso(TS[H[0]]), **({'jm': JM} if JM else {}), s=[[round(float(obs['la'][j]), 4), round(float(obs['lo'][j]), 4), round(float(obs['z'][j])), [round(float(x), 1) for x in V[:, j]]] + ([MM[j]] if MM[j] else []) for j in range(n)]),
                      open('sortie/stmod.json', 'w'), separators=(',', ':'))
            print('prévision aux stations :', n, 'stations,', len(H), 'heures', flush=True)
        except Exception as e: print('prévision aux stations non écrite :', repr(e)[:150], flush=True)
    # la température a pu bouger (mélange, recalage) : on garde le partage pluie / neige d'AROME, ajusté seulement dans le sens du changement
    for i in range(nH):
        r_, t_ = np.asarray(S['r'][i]), np.asarray(S['t'][i]); sm = np.where(r_ > .05, np.clip(np.asarray(S['n'][i]) / np.maximum(r_, 1e-3), 0, 1), 0); fT = np.clip((2.5 - t_) / 3, 0, 1); dt_ = t_ - T0[i]
        # sauf la pluie qu'AROME fait tomber par air gelé au sol (couche douce au-dessus : pluie verglaçante) : un sol encore plus froid n'en fait pas de la neige
        pv = (sm < .3) & (np.asarray(T0[i]) <= 0) & (r_ > .05)
        S['n'][i] = r_ * np.where(dt_ < -.3, np.where(pv, sm, np.maximum(sm, fT)), np.where(dt_ > .3, np.minimum(sm, fT), sm))
        if PM == '3b': S['n'][i] = np.where(t_ <= NEIGE_TMIN, r_, np.where(t_ >= PLUIE_TMAX, 0, S['n'][i]))   # garde-fous : pas de pluie à -5 °C, pas de neige à +8 °C
    if nA:
        for s, nom in ((A, 'arp'), (I, 'icon')):
            if s is not None:
                AR[nom + '_t'] = np.array([(vers(s, 't', T) if vers(s, 't', T) is not None else NAN)[:nA] for T in TS], 'f4'); AR[nom + '_r'] = O[id(s)][:, :nA].astype('f4')
        AR.update(mix_t=np.array(S['t'], 'f4')[:, :nA], mix_r=np.array(S['r'], 'f4')[:, :nA], mix_w=np.array(S['w'], 'f4')[:, :nA], mix_g=np.array(S['g'], 'f4')[:, :nA])
        try:   # en plus (depuis le 13/12) : vent, rafales et nébulosité totale de chaque modèle, et les mêmes prévisions aux stations archivées
            val = lambda s, k, T: (v if (v := vers(s, k, T)) is not None else NAN)
            nebt = lambda s, T: tot(*(neb(s, k, T) for k in ('cl', 'cm', 'ch'))) * 100 if all(neb(s, k, T) is not None for k in ('cl', 'cm', 'ch')) else NAN
            AR.update(aro_c=np.array(NEB_AROME, 'f4')[:, :nA] * 100, mix_c=np.array(NEB_MIX, 'f4')[:, :nA] * 100)
            for s, nom in ((A, 'arp'), (I, 'icon')):
                if s is None: continue
                for k in ('w', 'g'): AR[f'{nom}_{k}'] = np.array([val(s, k, T)[:nA] for T in TS], 'f4')
                if len(SA):
                    AR[f'st_{nom}_t'] = np.array([val(s, 't', T)[SA] for T in TS], 'f2'); AR[f'st_{nom}_r'] = O[id(s)][:, SA].astype('f2'); AR[f'st_{nom}_w'] = np.array([val(s, 'w', T)[SA] for T in TS], 'f2')
            for s, nom in ((A, 'arp'), (I, 'icon'), (G, 'gfs')):
                if s is not None: AR[f'{nom}_c'] = np.array([nebt(s, T)[:nA] for T in TS], 'f4')
            if len(SA): AR.update({f'st_mix_{k}': np.array(S[k], 'f4')[:, SA].astype('f2') for k in ('t', 'r', 'w')})
        except Exception as e: print('historique : vent / nuages / stations non archivés :', repr(e)[:150], flush=True)
        try:   # pluie (depuis le 17/12) : les deux recettes heure par heure (la vérification les compare chaque jour, outils/verif.py), le risque affiché (pq)
            AR.update(pluie_methode=np.array(PM), r_old=np.asarray(R_OLD, 'f4')[:, :nA], mix_pq=np.array(S['pq'], 'f4')[:, :nA].astype('u1'), mix_p3=np.array(S['p3'], 'f4')[:, :nA].astype('u1'))
            if R_3B is not None: AR['r_3b'] = np.asarray(R_3B, 'f4')[:, :nA]
            if R_3B_BRUT is not None and R_3B_BRUT is not R_3B: AR['r_3b_brut'] = np.asarray(R_3B_BRUT, 'f4')[:, :nA]   # 3b sans plafond (depuis le 18/12)
            if len(SA):
                AR.update(st_r_old=np.asarray(R_OLD, 'f4')[:, SA].astype('f2'), st_mix_pq=np.array(S['pq'], 'f4')[:, SA].astype('u1'), st_mix_p3=np.array(S['p3'], 'f4')[:, SA].astype('u1'))
                if R_3B is not None: AR['st_r_3b'] = np.asarray(R_3B, 'f4')[:, SA].astype('f2')
                if R_3B_BRUT is not None and R_3B_BRUT is not R_3B: AR['st_r_3b_brut'] = np.asarray(R_3B_BRUT, 'f4')[:, SA].astype('f2')
        except Exception as e: print('historique : pluie des deux recettes / risque non archivés :', repr(e)[:150], flush=True)
        try: AR.update(pearome_archive(la, lo, nA, SA))   # risque de pluie PE-AROME du dernier run publié (satpi/pearome.json), aux villes et aux stations archivées
        except Exception as e: print('historique : PE-AROME non archivé :', repr(e)[:150], flush=True)
    memoire('heures AROME mélangées')
    print('mélange horaire AROME', '+ ARPEGE' if A else '', '+ ICON-EU' if I else '', ':', n, 'heures', flush=True)
    # 2) jours (échéances IFS) : IFS, ARPEGE et GFS, températures à l'altitude AROME, plus la dispersion entre modèles
    if jours:
        # iso 0 des jours : mélangé comme la température (mêmes modèles à chaque échéance, mêmes poids PJ), chaque modèle avec la même définition
        # (plus haut passage à 0 °C, au-dessus de la mer ; « pas de 0 °C » : altitude virtuelle sous son relief, voir collecte.croise_v et z0m).
        # ARPEGE n'a pas d'iso 0 léger (il faudrait tout son profil) : il n'entre pas dans ce mélange (comme au-delà de 96 h pour la température).
        ZvI = np.array(jours['z0v'], 'f4').T if jours.get('z0v') and os.environ.get('ISO0_MELANGE', '1') != '0' else None; Z2, NZ, ZG = [], [], []   # ZG : part de GFS dans ce mélange (pas x points)
        # iso 0 propre de chaque modèle à chaque pas (fenêtre Scénarios : neige de chaque modèle, voir par_modele) : IFS (virtuel), ICON-EU, GFS
        Z0I = np.array([[np.nan if x is None else x for x in r] for r in jours['z0']], 'f4').T if jours.get('z0') else None; ZRL = []
        SFI = jours.pop('sf', None); SFI = np.array([[np.nan if x is None else x for x in r] for r in SFI], 'f4').T if SFI else None; SPL = []   # neige d'IFS (cumul, mm d'eau)
        def moyn(L):   # moyenne pondérée qui ignore, point par point, les modèles sans valeur
            n = sum(np.asarray(w, 'f4') * np.where(np.isfinite(v), v, 0) for w, v in L); d = sum(np.asarray(w, 'f4') * np.isfinite(v) for w, v in L)
            return np.where(d > 0, n / np.maximum(d, 1e-9), np.nan)
        RI = heure(jours['run']); pas = jours['pas']; tI = np.array(jours['t'], 'f4').T; tpI = np.array(jours['tp'], 'f4').T; wI = np.array(jours['w'], 'f4').T; gI = np.array(jours['g'], 'f4').T; cI = np.array(jours['c'], 'f4').T
        tI0 = tI.copy()   # température à 2 m d'IFS à son relief (jours « au lieu »)
        if zI is not None: tI = tI + GR * (zI - zA)[None, :]
        # jours « au lieu » (voir lieu_jours) : lieux d'altitude connue (villes, communes, sommets), relevés pas par pas pendant le mélange
        iL = np.where(np.isfinite(np.asarray(ZL, 'f8')))[0] if (LIEU_JOURS and ZL is not None and len(ZL) == len(la) and zI is not None) else None
        if iL is not None and not len(iL): iL = None
        LJ = {k: dict(t=[], z0=[], z0ok=[], w=[], p=[], s=[]) for k in ('ifs', 'arp', 'icon', 'gfs', 'ch2')} if iL is not None else None
        LJ_ko = None   # erreur pendant le relevé : calcul d'avant partout (jamais d'échec de la collecte)
        def brut(src, k, T):   # valeur brute d'une source à l'instant T (température à son relief : pas de correction d'altitude)
            if src is None or not src.get(k): return None
            v = src[k].get(int(round((T - src['run']).total_seconds() / 3600))); return None if v is None else np.asarray(v, 'f8')
        ETJ = ('nb', 'nm', 'nh'); E2 = {k: [] for k in ETJ}   # nuages bas, moyens, hauts des jours (%) ; EI : ceux d'IFS (absents d'une partie IFS gardée d'avant le 23/12)
        EI = {k: np.array(jours.pop(k), 'uint8').T for k in ETJ if jours.get(k) and len(jours[k]) == len(la)}   # un octet par valeur, listes d'origine libérées (mémoire)
        T2, P2, W2, G2, C2, U2, MT, MP, PL, CD = [], [], [], [], [], [], [], [], [], []; prev = None; T20 = []   # T20 : température d'avant les réglages du 16/12 (archive)
        # ICON-CH2 (réglage 4, voir ICH2_POIDS) : CH2r = partie lue (archivée même si coupée), CH2 = celle qui entre dans le mélange ; WC = part par point
        from zoneinfo import ZoneInfo
        CH2r = info.get('ch2'); CH2 = CH2r if (CH2r is not None and ich2_part() > 0) else None; d0 = R0.astimezone(ZoneInfo('Europe/Paris')).date()
        WC = ich2_poids_points(CH2) * fa('ch2') if CH2 is not None else None   # x facteur de retard du run (18/12)
        if WC is not None and not (WC > 0).any(): WC = CH2 = None
        C2T, C2P, C2W, C2WP, TS0, PLV = [], [], [], [], [], {}   # ICON-CH2 brut (température, pluie du pas), parts appliquées (température, pluie), mélange sans ICON-CH2
        GMM = []
        ch2_ko = None   # erreur pendant le mélange d'ICON-CH2 : tout est défait après la boucle (mélange d'avant), jamais d'échec de la collecte
        if CH2r is not None:
            try:   # partie lisible : mêmes points, valeurs par heure
                assert len(CH2r['bord']) == len(la) and len(CH2r['oro']) == len(la) and CH2r['h'] and all(len(CH2r['t'][h]) == len(la) for h in CH2r['h'][:1])
            except Exception as e: print('ICON-CH2 : partie illisible, laissée de côté :', repr(e)[:150], flush=True); CH2r = CH2 = WC = None
        memoire('jours : modèles prêts')
        for j, s in enumerate(pas):
            T = RI + dt.timedelta(hours=s); Tp = RI + dt.timedelta(hours=pas[j - 1] if j else 0)
            mt = {'ifs': tI[j]}; srcs = [(s, n, w * fa(n)) for s, n, w in ((A, 'arp', .2), (I, 'icon', .2), (G, 'gfs', .25)) if vers(s, 't', T) is not None]; wi = .35 * fa('ifs')   # x retard (18/12)
            PJ = poids_appris('jours', 't', s, zA, POIDS_FIXES['j_t'])   # température : poids appris par échéance (biais/poids.json), sinon fixes
            PX = poids_maxi(PJ, part_apres_midi(T)) if vers(I, 't', T) is not None else PJ   # l'après-midi (le maxi), ICON-EU pèse plus là où il est (réglage du 16/12, voir ICON_MAXI)
            temps = [(PX['ifs'], tI[j])]; temps0 = [(PJ['ifs'], tI[j])]; pl = [(wi, tpI[j] - (tpI[j - 1] if j else 0))]; pd = {'ifs': np.clip(pl[0][1], 0, None)}; vw = [(wi, wI[j])]; vg = [(wi, gI[j])]; vc = [(.4 * fa('ifs'), cI[j])]; ve = {k: ([(.4 * fa('ifs'), EI[k][j].astype('f4'))] if k in EI else []) for k in ETJ}
            gm = {'ifs': gI[j]}   # rafale du pas selon chaque modèle (épisode suivi, evenement.py : fourchette)
            for src, nom, wt in srcs:
                ts = vers(src, 't', T); temps.append((PX[nom], ts)); temps0.append((PJ[nom], ts)); mt[nom] = ts; c1, c0 = cumul(src, T), cumul(src, Tp)
                if c1 is not None and c0 is not None: pl.append((wt, np.clip(c1 - c0, 0, None))); pd[nom] = pl[-1][1]
                for L, k in ((vw, 'w'), (vg, 'g')):
                    v = vers(src, k, T)
                    if v is not None: L.append((wt, np.nan_to_num(v, nan=0)))
                    if v is not None and k == 'g': gm[nom] = np.asarray(v, 'f4')
                # GFS : par étage comme les autres (nuages hauts comptés à 45 %) : avec sa seule couverture totale, un simple voile de cirrus comptait
                # comme un ciel couvert et tirait le mélange vers « nuageux ». Jamais plus que sa couverture totale (les étages se recouvrent) ;
                # nuages bas toujours comptés en entier. Couverture totale seule si les étages manquent.
                etages = all(src.get(k) and vers(src, k, T) is not None for k in ('cl', 'cm', 'ch'))
                ct = pct(np.nan_to_num(vers(G, 'c', T))) if (src is G and G.get('c') and vers(G, 'c', T) is not None) else None
                if etages:
                    l_, m_, h_ = (np.nan_to_num(vers(src, k, T)) / 100 for k in ('cl', 'cm', 'ch')); c_ = 100 * (1 - (1 - l_) * (1 - m_) * (1 - .45 * h_))
                    vc.append((.2 * fa(nom), np.maximum(np.minimum(c_, ct), 100 * l_) if ct is not None else c_))
                    for k_, x_ in zip(ETJ, (l_, m_, h_)): ve[k_].append((.2 * fa(nom), 100 * x_))
                elif ct is not None: vc.append((.2 * fa(nom), ct))
            moy = lambda L: sum(w * v for w, v in L) / sum(w for w, _ in L)
            Tsans = moy(temps); Tj = Tsans; NC = np.full(len(la), np.nan, 'f4'); z_ = np.zeros(len(la), 'f4'); t2r = p2r = None; wt_ = wp_ = z_
            if CH2r is not None and ch2_ko is None:
                try:
                    t2r = vers(CH2r, 't', T); c1, c0 = cumul(CH2r, T), cumul(CH2r, Tp); p2r = np.clip(c1 - c0, 0, None) if (c1 is not None and c0 is not None) else None
                    if CH2 is not None:
                        if t2r is not None:   # température : part wt_ du mélange, les autres réduits d'autant (en proportion)
                            wt_ = np.where(np.isfinite(t2r), WC * ich2_fenetre(T, d0), 0.).astype('f4')
                            if (wt_ > 0).any(): Tj = np.where(wt_ > 0, (1 - wt_) * Tsans + wt_ * np.nan_to_num(t2r), Tsans); mt['ch2'] = np.where(wt_ > 0, t2r, np.nan)
                        if p2r is not None:   # pluie : un modèle de plus dans le vote (plus bas), là où sa part n'est pas nulle
                            wp_ = np.where(np.isfinite(p2r), WC * ich2_jour(T, Tp, d0), 0.).astype('f4')
                            if (wp_ > 0).any(): pd['ch2'] = np.where(wp_ > 0, p2r, np.nan); PLV[j] = [v for _, v in pl]
                except Exception as e: ch2_ko = repr(e)[:200]; Tj = Tsans; t2r = p2r = None; wt_ = wp_ = z_; mt.pop('ch2', None); pd.pop('ch2', None)
            C2T.append(t2r if t2r is not None else NC); C2P.append(p2r if p2r is not None else NC); C2W.append(wt_); C2WP.append(wp_); TS0.append(Tsans)
            T2.append(Tj); T20.append(moy(temps0)); PL.append(pd); W2.append(moy(vw)); G2.append(moy(vg)); GMM.append(gm if s <= 96 else {})
            if ZvI is not None:
                zl = [(PJ['ifs'], ZvI[j])] + [(PJ[nom], z) for src, nom, _ in srcs if (z := z0m(src, T)) is not None]
                Z2.append(moyn(zl)); NZ.append(len(zl))
                zg = [(PJ[nom], z) for src, nom, _ in srcs if nom == 'gfs' and (z := z0m(src, T)) is not None]   # part de GFS, point par point (modèles sans valeur ignorés, comme moyn)
                dz = sum(np.asarray(w, 'f4') * np.isfinite(v) for w, v in zl); ZG.append(np.where(dz > 0, sum(np.asarray(w, 'f4') * np.isfinite(v) for w, v in zg) / np.maximum(dz, 1e-9), 0.) if zg else np.zeros(len(la), 'f4'))
            try:   # neige donnée par chaque modèle lui-même sur le pas (mm d'eau) : IFS (sf), ARPEGE (tsnowp), ICON-EU (SNOW_GSP + SNOW_CON), GFS (part gelée x pluie), ICON-CH2
                sp_ = {}
                if SFI is not None and j < len(SFI): sp_['ifs'] = np.clip(SFI[j] - (SFI[j - 1] if j else 0), 0, None)
                for src, nom, _ in srcs:
                    if nom == 'gfs':
                        L_ = [x for x in (getk(G, 'fz', T), getk(G, 'fz', Tp)) if x is not None]
                        if L_ and 'gfs' in pd:
                            import warnings
                            with np.errstate(all='ignore'), warnings.catch_warnings(): warnings.simplefilter('ignore', RuntimeWarning); sp_['gfs'] = np.nanmean(np.array(L_), 0) * pd['gfs']
                    elif src.get('sn') and (c1 := cumk(src, 'sn', T)) is not None and (c0 := cumk(src, 'sn', Tp)) is not None: sp_[nom] = np.clip(c1 - c0, 0, None)
                if CH2r is not None and CH2r.get('sn') and (c1 := cumk(CH2r, 'sn', T)) is not None and (c0 := cumk(CH2r, 'sn', Tp)) is not None: sp_['ch2'] = np.clip(c1 - c0, 0, None)
                SPL.append(sp_)
            except Exception: SPL.append({})
            if LJ is not None and LJ_ko is None:   # jours « au lieu » : chaque modèle aux lieux d'altitude connue (iL), avec les poids de la température
                try:
                    NL = np.full(len(iL), np.nan); sp_ = SPL[-1]
                    pres = ['ifs'] + [nom for _, nom, _ in srcs]; tw = sum(np.broadcast_to(np.asarray(PX[k_], 'f8'), (len(la),))[iL] for k_ in pres)
                    for src, k_ in ((None, 'ifs'), (A, 'arp'), (I, 'icon'), (G, 'gfs'), (CH2r, 'ch2')):
                        L_ = LJ[k_]
                        if k_ == 'ifs': t_ = tI0[j][iL]; w_ = np.broadcast_to(np.asarray(PX['ifs'], 'f8'), (len(la),))[iL] / tw; z_i = ZvI[j] if ZvI is not None else (Z0I[j] if Z0I is not None and j < len(Z0I) else None)
                        else:
                            v_ = brut(src, 't', T); t_ = v_[iL] if v_ is not None else NL
                            w_ = (np.broadcast_to(np.asarray(PX[k_], 'f8'), (len(la),))[iL] / tw if k_ in pres else np.zeros(len(iL))) if k_ != 'ch2' else np.zeros(len(iL))   # ch2 : C2W après la boucle
                            z_i = brut(src, 'z0', T) if (src is not None and k_ in ('icon', 'gfs', 'ch2')) else None
                        f4 = lambda x: np.asarray(x, 'f4')   # mémoire : ~36 000 lieux x 75 pas x 5 modèles x 6 champs
                        L_['t'].append(f4(t_)); L_['w'].append(f4(w_)); L_['z0ok'].append(z_i is not None); L_['z0'].append(f4(np.asarray(z_i, 'f8')[iL]) if z_i is not None else f4(NL))
                        p_ = (p2r if k_ == 'ch2' else pd.get(k_)); L_['p'].append(f4(np.asarray(p_, 'f8')[iL]) if p_ is not None else f4(NL))
                        L_['s'].append(f4(np.asarray(sp_[k_], 'f8')[iL]) if sp_.get(k_) is not None else f4(NL))
                except Exception as e: LJ_ko = repr(e)[:200]
            try:
                zi_ = ZvI[j] if ZvI is not None else (Z0I[j] if Z0I is not None and j < len(Z0I) else None)
                ZRL.append({**({'ifs': zi_} if zi_ is not None else {}), **{nom: z for src, nom, _ in srcs if nom != 'arp' and (z := z0m(src, T)) is not None}})
            except Exception: ZRL.append({})
            # nuages : avis de la majorité pondérée (médiane : IFS 40 %, ARPEGE, ICON-EU et GFS 20 % chacun) ; un seul modèle qui voit le beau
            # face aux autres ne suffit plus pour annoncer un ciel dégagé. Un fort désaccord compte dans l'incertitude.
            if len(vc) > 1: V_ = np.array([v for _, v in vc]); ec = np.nanmax(V_, axis=0) - np.nanmin(V_, axis=0); md = avis(V_, [w for w, _ in vc]); C2.append(np.where(np.isfinite(md), md, vc[0][1])); CD.append(ec > 50)
            else: C2.append(vc[0][1]); CD.append(np.zeros(len(la), bool))
            for k_ in ETJ:   # nuages par étage : même avis des modèles que la couverture (NaN si aucun modèle ne les donne)
                X_e = avis(np.array([v for _, v in ve[k_]]), [w for w, _ in ve[k_]]) if ve[k_] else np.full(len(la), np.nan); E2[k_].append(np.where(np.isfinite(X_e), np.clip(np.rint(np.nan_to_num(X_e)), 0, 100), 255).astype('uint8'))
            # dispersion : écart entre modèles (température) et désaccord sur la pluie, ramenés à « degrés d'incertitude »
            MT.append(mt); MP.append(np.std([v for _, v in pl], axis=0) if len(pl) > 1 else np.zeros(len(la)))
            if os.environ.get('PARTIES_F4', '1') != '0':   # mémoire (19/12) : ce que la boucle garde pour chaque pas, en 4 octets
                for L in (T2, T20, TS0, W2, G2, MP, C2, C2T, C2P): L[-1] = en4(L[-1])
                if ZvI is not None and Z2: Z2[-1] = en4(Z2[-1])
                for dd in (MT[-1], PL[-1], SPL[-1], ZRL[-1]):
                    for k_ in dd: dd[k_] = en4(dd[k_])
        memoire('jours : boucle des pas faite')
        if ch2_ko is not None:   # erreur : mélange d'avant partout (aucune trace d'ICON-CH2 dans la prévision), ICON-CH2 non archivé
            print('ICON-CH2 : erreur pendant le mélange, laissé de côté :', ch2_ko, flush=True); T2 = list(TS0); CH2r = CH2 = WC = None; PLV = {}
            for x in MT + PL: x.pop('ch2', None)
            C2W = [np.zeros(len(la), 'f4') for _ in pas]; C2WP = [np.zeros(len(la), 'f4') for _ in pas]
        for j, L_ in PLV.items():   # désaccord sur la pluie avec ICON-CH2 en plus, là où il compte (ailleurs : inchangé)
            MP[j] = np.where(np.isfinite(PL[j]['ch2']), np.std(L_ + [np.nan_to_num(PL[j]['ch2'])], axis=0), MP[j])
        # incertitude : on retire d'abord l'écart constant de chaque modèle (relief, biais de résolution), puis on mesure ce qui varie d'un modèle à l'autre
        off = {}
        for k in ('ifs', 'arp', 'icon', 'gfs'):
            d = [mt[k] - T2[j] for j, mt in enumerate(MT) if k in mt]
            if d: off[k] = np.mean(d, axis=0)
        if any('ch2' in mt for mt in MT):   # ICON-CH2 : seulement aux pas et aux points où il compte (NaN ailleurs)
            import warnings
            with warnings.catch_warnings(), np.errstate(all='ignore'):
                warnings.simplefilter('ignore', RuntimeWarning); off['ch2'] = np.nanmean([mt['ch2'] - T2[j] for j, mt in enumerate(MT) if 'ch2' in mt], axis=0)
        for j, mt in enumerate(MT):
            v = [mt[k] - off[k] for k in mt if k != 'ch2']; ec_t = np.std(v, axis=0) if len(v) > 1 else np.zeros(len(la))
            if 'ch2' in mt and 'ch2' in off:   # écart entre modèles avec ICON-CH2 en plus, là où il compte (ailleurs : inchangé)
                with np.errstate(all='ignore'): e2 = mt['ch2'] - off['ch2']; ec_t = np.where(np.isfinite(e2), np.std(v + [np.nan_to_num(e2)], axis=0), ec_t)
            U2.append(ec_t + .5 * np.minimum(MP[j], 6) + .8 * CD[j])
        # pluie : pour chaque modèle, la pluie du pas et celle de la fenêtre ±1 pas (même perturbation un peu décalée) ;
        # au moins la moitié des modèles la voient -> médiane des quantités de ceux qui la voient ; sinon 0 (mais la part 'pq' le signale)
        memoire('jours : avant la pluie')
        NN = np.full(len(la), np.nan); X = np.array([[x.get(k, NN) for x in PL] for k in ('ifs', 'arp', 'icon', 'gfs')])   # modèles x pas x points (NaN : pas de valeur)
        dispo = ~np.isnan(X); Wf = np.stack([np.nansum(X[:, max(0, j - 1): j + 2], axis=1) for j in range(X.shape[1])], axis=1)
        vu = (Wf >= .3) & dispo; part = vu.sum(axis=0) / np.maximum(dispo.sum(axis=0), 1); Xv = np.where(vu, X, np.nan)
        with np.errstate(all='ignore'): med = np.nan_to_num(np.nanmedian(Xv, axis=0)); med_tous = np.nan_to_num(np.nanmedian(X, axis=0))
        # majorité -> médiane de ceux qui la voient ; moitié pile -> médiane de tous (les modèles secs comptent) ; minorité -> sec
        P2 = np.where(part > .5, med, np.where(part == .5, med_tous, 0)); PQ = risque_pas(X) if PQ_PAS else np.round(100 * part)   # risque : le pas seul (voir PQ_SEUIL)
        # ICON-CH2 dans le vote (J+2 à J+4, là où sa part wc n'est pas nulle) : un modèle de plus, avec sa part wc ; les autres modèles disponibles se
        # partagent le reste à parts égales (comme dans le vote d'avant, où ils comptent tous pareil). Part qui voit la pluie = (1 - wc) x part d'avant
        # + wc x (ICON-CH2 la voit) ; même règle ensuite (majorité -> médiane pondérée des quantités de ceux qui la voient ; moitié pile -> médiane
        # pondérée de tous ; minorité -> sec). À 30 % avec quatre autres modèles, c'est exactement la majorité de cinq modèles ; avec trois (ARPEGE au bout
        # de sa portée), ICON-CH2 départage les égalités. Ailleurs (wc = 0) : rien ne change.
        PS = P2.copy(); CH2_P = None   # pluie du mélange sans ICON-CH2 (archive)
        if CH2 is not None and np.array(C2WP).any():
            try:
                Xc0 = np.array(C2P, 'f8'); Wc0 = np.array(C2WP, 'f8'); js = np.where((Wc0 > 0).any(1))[0]; ks = np.where((Wc0 > 0).any(0))[0]   # pas et points où il compte (mémoire)
                Wfc = np.stack([np.nansum(Xc0[max(0, j - 1): j + 2][:, ks], axis=0) for j in js])   # pluie brute d'ICON-CH2, fenêtre ±1 pas comme les autres
                Wc, Xc = Wc0[np.ix_(js, ks)], Xc0[np.ix_(js, ks)]; dc = np.isfinite(Xc); vuc = (Wfc >= .3) & dc
                Xs, Ds, Vs = X[:, js][:, :, ks], dispo[:, js][:, :, ks], vu[:, js][:, :, ks]   # modèles x pas x points
                nd = Ds.sum(axis=0); wo = np.where(Ds, ((1 - Wc) / np.maximum(nd, 1))[None], 0.)
                wc = np.where(dc, Wc, 0.); totw = wo.sum(0) + wc; partW = ((wo * Vs).sum(0) + wc * vuc) / np.maximum(totw, 1e-9)   # totw : ne pas écraser tot (nébulosité du détail par modèle)
                with np.errstate(invalid='ignore'): partQ = ((wo * ((Xs >= PQ_SEUIL - 1e-9) & Ds)).sum(0) + wc * ((Xc >= PQ_SEUIL - 1e-9) & dc)) / np.maximum(totw, 1e-9) if PQ_PAS else partW   # risque : le pas seul
                Va, Wa, Ua = np.concatenate([Xs, Xc[None]]), np.concatenate([wo, wc[None]]), np.concatenate([Vs, vuc[None]])
                with np.errstate(all='ignore'): medW = np.nan_to_num(wmedp(np.where(Ua, Va, np.nan), Wa)); medWt = np.nan_to_num(wmedp(Va, Wa))
                PW = np.where(partW > .5 + 1e-9, medW, np.where(np.abs(partW - .5) <= 1e-9, medWt, 0)); mk = wc > 0
                m_ = np.zeros(P2.shape, bool); m_[np.ix_(js, ks)] = mk; P2 = np.array(P2); PQ = np.array(PQ)
                P2[np.ix_(js, ks)] = np.where(mk, PW, P2[np.ix_(js, ks)]); PQ[np.ix_(js, ks)] = np.where(mk, np.round(100 * partQ), PQ[np.ix_(js, ks)]); CH2_P = m_
                print('ICON-CH2 dans le vote de la pluie :', int(m_.any(0).sum()), 'points,', int(m_.any(1).sum()), 'pas ; pas pluvieux (>= 0,1 mm) sans / avec :',
                      int(((PS >= .1) & m_).sum()), '/', int(((P2 >= .1) & m_).sum()), '; cumul moyen là où il compte', round(float(PS[m_].mean()), 3), '->', round(float(P2[m_].mean()), 3), 'mm par pas', flush=True)
            except Exception as e: print('ICON-CH2 : pluie non mêlée (vote d\'avant) :', repr(e)[:200], flush=True); P2 = PS.copy(); CH2_P = None
        P20 = PS.copy()   # recette d'avant le 16/12 : sans ICON-CH2 non plus (comme T20)
        # au-delà de J+4 : glissement vers la médiane GEFS du jour (maxi, mini, pluie ; réglage du 16/12, voir GLISSE_ENS), avant l'archive, les fourchettes,
        # les pas de 3 h (densifie3) et la correction des biais : tout ce qui suit part de la prévision glissée
        Wf = Xv = med = med_tous = Xc0 = Wc0 = Wfc = Wc = Xc = dc = vuc = Xs = Ds = Vs = nd = wo = wc = totw = partW = partQ = Va = Wa = Ua = medW = medWt = mk = None   # mémoire (19/12) : tableaux de travail du vote de la pluie, libérés (sinon gardés jusqu'à la fin du mélange)
        memoire('jours : pluie mélangée')
        T20b = np.array(T2, 'f4') if CH2 is not None else None   # avec ICON-CH2, avant le glissement (mélange sans ICON-CH2 archivé = TS0 + glissement)
        global GLIS, LIEU; GLIS = None; EN = info.get('ens'); DG = None   # DG : décalage de température du glissement (pas x points), repris par l'iso 0 et la limite pluie-neige
        if EN is not None and EN.get('med') and os.environ.get('GLISSE_ENS', '1') != '0':
            try:
                with np.errstate(all='ignore'): forme = np.nanmean(X, axis=0)   # pluie moyenne des modèles à chaque pas : où placer la pluie d'un jour sec dans le mélange
                T2a = np.array(T2, 'f8'); T2, P2, GLIS = glisse_jours(RI, pas, T2, P2, EN['med'], zA, forme); DG = np.array(T2, 'f8') - T2a
                if not np.isfinite(DG).any() or not np.abs(np.nan_to_num(DG)).max() > 0: DG = None
                dT = np.abs(np.array(T2) - np.array(T20)); dP = np.abs(P2 - P20)
                print('médiane GEFS (run', EN['med'].get('run'), ') mêlée aux jours :', ', '.join(f"{D[5:]} {round(100 * w)} %" for D, w in zip(GLIS['dates'], GLIS['w']) if w > 0),
                      '; écart moyen à l\'ancien mélange', round(float(np.nanmean(dT)), 2), '°C (max', round(float(np.nanmax(dT)), 1), ') et', round(float(np.nanmean(dP)), 2), 'mm par pas', flush=True)
            except Exception as e: print('médiane GEFS non mêlée aux jours :', repr(e)[:200], flush=True); GLIS = None
        elif EN is None or not EN.get('med'): print('médiane GEFS absente (partie ens) : jours sans glissement vers l\'ensemble', flush=True)
        # quand il ne reste que deux modèles (dès ~120 h) : les 133 scénarios décident de la pluie, de sa quantité, de la température et du type (ens133.py, Raph, 28/12)
        E133 = None
        try:
            import ens133; Z133 = ens133.charge(RI)
            if Z133 is not None:
                with np.errstate(all='ignore'): forme = np.nanmean(X, axis=0)
                T2a, P2a = np.array(T2, 'f8'), np.array(P2, 'f8'); r_ = ens133.calcule(Z133, RI, pas, T2a, P2a, la, lo, zA, ZL if ZL is not None and len(ZL) == len(la) else None, forme)
                if r_ is not None:
                    T2_, P2, E133 = r_; dg_ = T2_ - T2a; T2 = [x for x in T2_]; DG = dg_ if DG is None else DG + dg_; ks_ = [k for k, s_ in enumerate(pas) if s_ in set(E133['pas'])]
                    print('133 scénarios (run', E133['run'].strftime('%d/%m %Hh'), ') : de +', E133['h0'], 'à +', E133['fin'], 'h ; écart moyen de température', round(float(np.abs(dg_[ks_]).mean()), 2), '°C (max', round(float(np.abs(dg_).max()), 1),
                          ') ; pas pluvieux', int((P2a[ks_] >= .3).sum()), '->', int((P2[ks_] >= .3).sum()), flush=True)
                else: print('133 scénarios : échéances insuffisantes, mélange d\'avant', flush=True)
            Z133 = T2a = P2a = r_ = None
        except Exception as e: print('133 scénarios non utilisés (mélange d\'avant) :', repr(e)[:200], flush=True); E133 = None
        # jours « au lieu » (voir lieu_jours) : température au lieu en air saturé, iso 0, part de neige et limite des 70 % de chaque modèle, mélangés
        # (température, iso 0, limite : poids de la température ; neige : eau de neige / eau, poids de la pluie) ; RL : relevé, PLF : parts (provisoires :
        # avec le glissement GEFS ; refaites après la correction du maxi / mini)
        memoire('jours : glissement GEFS')
        RL = PLF = GJL = None
        if LJ is not None and LJ_ko is None and ZvI is not None:
            try:
                t_ = time.time(); wc_ = np.array(C2W, 'f8')[:, iL]; wq_ = np.array(C2WP, 'f8')[:, iL]   # parts d'ICON-CH2 (température, pluie ; 0 après une erreur d'ICON-CH2)
                nd_ = sum(np.isfinite(np.array(LJ[k_]['p'], 'f4')) for k_ in ('ifs', 'arp', 'icon', 'gfs'))   # modèles du vote de la pluie disponibles
                c2ok = np.isfinite(np.array(LJ['ch2']['p'], 'f4')); M_ = {}
                for k_ in list(LJ):
                    L_ = LJ.pop(k_)   # mémoire : chaque relevé libéré dès qu'il est converti
                    W_ = wc_ if k_ == 'ch2' else np.array(L_['w'], 'f8') * (1 - wc_)
                    if not (W_ > 0).any(): continue
                    oro_ = {'ifs': zI, 'arp': A.get('oro') if A else None, 'icon': I.get('oro') if I else None, 'gfs': G.get('oro') if G else None, 'ch2': CH2r.get('oro') if CH2r is not None else None}[k_]
                    if oro_ is None: continue
                    P_ = np.array(L_['p'], 'f4')
                    WP_ = np.where(np.isfinite(P_), wq_, 0.) if k_ == 'ch2' else np.where(np.isfinite(P_), (1 - np.where(c2ok, wq_, 0.)) / np.maximum(nd_, 1), 0.)
                    M_[k_] = dict(t=np.array(L_['t'], 'f4'), oro=np.asarray(oro_, 'f8')[iL], z0=np.array(L_['z0'], 'f4'), z0ok=np.array(L_['z0ok'], bool), w=W_.astype('f4'), p=P_, s=np.array(L_['s'], 'f4'), wp=WP_.astype('f4'))
                if 'ifs' in M_ and jours.get('tl') and len(jours['tl']) == len(la):
                    M_['ifs']['tl'] = np.array([[np.nan if x is None else x for x in jours['tl'][i]] for i in iL], 'f8').T
                try:   # gradient du chemin d'avant (relief AROME -> village, collecte.communes) : le même, pour que la correction soit exacte
                    b_ = int(iL.max()) + 1; GJL = np.asarray(C.gradients(S, 0, b_, len(S['t']), run, jours)[1], 'f8')[iL].T
                except Exception as e: print('jours au lieu : gradient local indisponible (GR) :', repr(e)[:120], flush=True)
                ZVL = np.asarray(ZV, 'f8')[iL] if ZV is not None and len(ZV) == len(la) else np.full(len(iL), np.nan)
                RL = lieu_jours(M_, np.asarray(ZL, 'f8')[iL], np.asarray(zA, 'f8')[iL], np.diff([0] + list(pas)), GJL, np.isfinite(ZVL))
                SL = (DG[:, iL] / GR) if (DG is not None and DG.shape == (len(pas), len(la))) else None
                PLF = parts_lieu(RL, SL)
                if os.environ.get('LIEU_GARDE'): LIEU = dict(RL=RL, PLF=PLF, iL=iL, pas=list(pas))
                with np.errstate(all='ignore'):
                    dv = RL['dtv']; m_ = np.isfinite(dv) & (np.abs(dv) >= .05)
                    print('jours au lieu (', ', '.join(M_), ') :', len(iL), 'lieux ; température corrigée sur', int(m_.sum()), 'pas x lieux (écart moyen', round(float(np.nanmean(np.abs(dv[m_]))), 2) if m_.any() else 0,
                          '°C, max', round(float(np.nanmax(np.abs(dv[m_]))), 1) if m_.any() else 0, ') ; part de neige connue sur', int(np.isfinite(PLF['pn']).sum()), 'pas x lieux ; en', round(time.time() - t_, 1), 's', flush=True)
            except Exception as e: print('jours au lieu : calcul impossible, calcul d\'avant :', repr(e)[:200], flush=True); RL = PLF = None
        elif LJ is not None and LJ_ko is not None: print('jours au lieu : relevé impossible, calcul d\'avant :', LJ_ko, flush=True)
        LJ = None   # mémoire
        memoire('jours : au lieu fait')
        if nA:
            NN2 = np.full(len(la), np.nan); AR['j_pas'] = np.array(pas)
            for k in ('ifs', 'arp', 'icon', 'gfs'):
                AR['j_' + k + '_t'] = np.array([mt.get(k, NN2)[:nA] for mt in MT], 'f4'); AR['j_' + k + '_p'] = np.array([x.get(k, NN2)[:nA] for x in PL], 'f4')
            if len(SA): AR.update({f'j_st_{k}_t': np.array([mt.get(k, NN2)[SA] for mt in MT], 'f2') for k in ('ifs', 'arp', 'icon', 'gfs')}, j_st_mix_t=np.array(T2, 'f4')[:, SA].astype('f2'))
            AR['j_mix_t'] = np.array(T2, 'f4')[:, :nA]; AR['j_mix_p'] = np.array(P2, 'f4')[:, :nA]; AR['j_run'] = np.array(jours['run'])
            AR['j_mix0_t'] = np.array(T20, 'f4')[:, :nA]; AR['j_mix0_p'] = np.array(P20, 'f4')[:, :nA]   # recette d'avant le 16/12 (comparaison avant / après sur l'archive)
            if len(SA): AR['j_st_mix0_t'] = np.array(T20, 'f4')[:, SA].astype('f2')
            if CH2r is not None:   # ICON-CH2 brut (altitude AROME) à tous ses pas, même coupé (ICH2=0) : la vérification (outils/verif.py) mesure ce qu'il vaut
                try:
                    AR.update(ch2_run=np.array(iso(CH2r['run'])), j_ch2_t=np.array(C2T, 'f4')[:, :nA], j_ch2_p=np.array(C2P, 'f4')[:, :nA],
                              j_ch2_w=np.array(C2W, 'f4')[:, :nA].astype('f2'), j_ch2_wp=np.array(C2WP, 'f4')[:, :nA].astype('f2'))   # parts appliquées (température, pluie), 0 = n'entre pas
                    if len(SA): AR.update(j_st_ch2_t=np.array(C2T, 'f4')[:, SA].astype('f2'), j_st_ch2_p=np.array(C2P, 'f4')[:, SA].astype('f2'), j_st_ch2_w=np.array(C2W, 'f4')[:, SA].astype('f2'))
                    if CH2 is not None:   # mélange SANS ICON-CH2, mêmes pas (après le glissement GEFS, qui ne touche pas J+2 à J+4) : le gain se lit par différence
                        DT = np.array(T2, 'f4') - (np.array(T20b, 'f4') if T20b is not None else np.array(T2, 'f4'))   # T2 : après glissement ; T20b : avec ICON-CH2, avant
                        TSs = np.array(TS0, 'f4') + DT; AR.update(j_mixs_t=TSs[:, :nA], j_mixs_p=(np.where(CH2_P, PS, P2) if CH2_P is not None else np.array(P2))[:, :nA].astype('f4'))
                        if len(SA): AR['j_st_mixs_t'] = TSs[:, SA].astype('f2')
                except Exception as e: print('historique : ICON-CH2 non archivé :', repr(e)[:150], flush=True)
        memoire('jours : archive')
        global JN_IFS, JN_MIX, JN_T; JN_IFS = cI / 100; JN_MIX = np.array(C2, 'f4') / 100; JN_T = [RI + dt.timedelta(hours=s) for s in pas]
        MJ = ('ifs', 'arp', 'icon', 'gfs') + (('ch2',) if any('ch2' in mt for mt in MT) else ())   # ICON-CH2 : aux pas et aux points où il compte (NaN ailleurs)
        FJ = dict(T=[RI + dt.timedelta(hours=x) for x in pas], t={k: [mt.get(k) for mt in MT] for k in MJ}, tm=T2, p={k: [x.get(k) for x in PL] for k in MJ}, pm=np.array(P2), dt=np.diff([0] + list(pas)))
        if 'ch2' in MJ: FJ['w2'] = np.asarray(WC, 'f4')   # part d'ICON-CH2 à chaque point (fenêtre Scénarios : texte du rôle de chaque modèle)
        # iso 0 propre des modèles (IFS, ICON-EU, GFS) et iso 0 de référence (mélangé, avant glissement ; sinon IFS) : par_modele en tire l'écart de chaque
        # modèle à notre iso 0 affiché ; pas d'origine (FJ['pas']) pour retrouver, à la fin, l'iso 0, la limite l7, l'humidité et la température affichés
        FJ['pas'] = list(pas)
        FJ['gm'] = GMM
        if len(SPL) == len(pas):   # neige de chaque modèle lui-même (mm d'eau du pas) et son relief (m)
            FJ['sp'] = {k: [x.get(k) for x in SPL] for k in MJ if any(x.get(k) is not None for x in SPL)}
            FJ['zm'] = {k: np.asarray(z_, 'f4') for k, z_ in (('ifs', zI), ('arp', A.get('oro') if A else None), ('icon', I.get('oro') if I else None), ('gfs', G.get('oro') if G else None),
                                                               ('ch2', CH2r.get('oro') if CH2r is not None else None)) if z_ is not None}
            # notre prévision des jours : bornes de la limite pluie-neige tirées des parts de neige des modèles (lb, lh), publiées avec l7 ; rangées au DÉBUT
            # du pas (le site lit l7[i] pour la pluie de l'échéance i à i + 1) ; elles suivent le glissement vers la médiane GEFS, comme l7
            if os.environ.get('NEIGE_PARTS', '1') != '0' and ZV is not None and len(ZV) == len(la) and FJ['sp'] and PLF is None:   # jours « au lieu » : lb = lh = l7 (plus bas)
                try:
                    nP = len(pas); NNa = np.full(len(la), np.nan)
                    Rk = {k: np.array([x.get(k, NNa) for x in PL], 'f8') for k in ('ifs', 'arp', 'icon', 'gfs')}; Rk['ch2'] = np.array(C2P, 'f8')
                    Fk = {k: np.array([NNa if v is None else v for v in L_], 'f8') for k, L_ in FJ['sp'].items()}
                    wc_ = np.array(C2WP, 'f8'); no_ = sum(np.isfinite(Rk[k]) for k in ('ifs', 'arp', 'icon', 'gfs'))
                    w_ = (1 - wc_) / np.maximum(no_, 1); Wk = {k: w_ for k in ('ifs', 'arp', 'icon', 'gfs')}; Wk['ch2'] = wc_; w_ = None   # un seul tableau pour les quatre (mêmes valeurs, mémoire)
                    b0, b1 = bornes_melange(Fk, Rk, FJ['zm'], Wk, ZV)
                    if b0 is not None:
                        LB = np.full((nP, len(la)), -np.inf); LH = np.full((nP, len(la)), np.inf); LB[:-1], LH[:-1] = b0[1:], b1[1:]   # début du pas
                        if DG is not None and DG.shape == LB.shape: LB, LH = suit_glisse(LB, DG), suit_glisse(LH, DG)
                        ec = lambda X: [[None if not np.isfinite(x) else partage(int(round(float(x)))) for x in r] for r in X.T]
                        jours['lb'], jours['lh'] = ec(LB), ec(LH)
                        m_ = np.isfinite(LB) | np.isfinite(LH)
                        print('limite pluie-neige des jours : bornes tirées des parts de neige des modèles sur', int(m_.sum()), 'pas x points (haut seul', int((np.isfinite(LH) & ~np.isfinite(LB)).sum()),
                              ', bas seul', int((np.isfinite(LB) & ~np.isfinite(LH)).sum()), ', limite connue', int((LB == LH).sum()), ')', flush=True)
                except Exception as e: print('limite pluie-neige des jours : parts de neige des modèles non prises en compte :', repr(e)[:200], flush=True); jours.pop('lb', None); jours.pop('lh', None)
        Rk = Fk = Wk = no_ = b0 = b1 = LB = LH = None   # mémoire (19/12) : tableaux de travail des bornes, libérés (sinon gardés jusqu'à la fin du mélange)
        if len(ZRL) == len(pas):
            FJ['zr'] = {k: [x.get(k) for x in ZRL] for k in ('ifs', 'icon', 'gfs') if any(x.get(k) is not None for x in ZRL)}
            FJ['zref'] = [x.get('ifs') for x in ZRL]
        P2 = np.cumsum(np.array(P2), axis=0); col = lambda X, d=1: [[partage(round(float(x), d)) for x in r] for r in np.array(X).T]
        if ZvI is not None and len(Z2) == len(pas):
            try:
                Zm = np.array(Z2, 'f4'); Zm = np.where(np.isfinite(Zm), Zm, ZvI)
                if RL is not None:   # jours « au lieu » : iso 0 des lieux mélangé avec tous les modèles et les poids de la température (lieu_jours)
                    Zm[:, iL] = np.where(np.isfinite(RL['z0']), RL['z0'], Zm[:, iL])
                FJ['zref'] = list(Zm.copy())   # iso 0 mélangé avant glissement : référence de l'écart de chaque modèle (par_modele)
                # au-delà de J+4 : l'iso 0 (virtuelle, donc même sous le relief) suit le glissement de la température ; la limite pluie-neige l7 aussi,
                # par l'écart mélangé moins IFS ci-dessous (voir suit_glisse)
                if DG is not None and DG.shape == Zm.shape:
                    Zm = suit_glisse(Zm, DG).astype('f4'); print('iso 0 et limite pluie-neige des jours : déplacées avec le glissement (écart moyen', round(float(np.nanmean(np.abs(DG))) / GR), 'm, max', round(float(np.nanmax(np.abs(DG))) / GR), 'm)', flush=True)
                jours['z0i'] = jours['z0']; jours['z0mv'] = [[partage(int(round(float(x)))) for x in r] for r in Zm.T]
                jours['z0'] = [[partage(int(round(max(0., float(x))))) for x in r] for r in Zm.T]
                # limite pluie-neige d'IFS (l7, collecte.limite_neige) : décalée comme l'iso 0 (mélangé moins IFS), pour rester sous l'iso 0 affiché
                if jours.get('l7') and len(jours['l7']) == Zm.shape[1] and len(jours['l7'][0]) == Zm.shape[0]:
                    jours['l7'] = [[None if not np.isfinite(x) else partage(int(round(max(0., float(x))))) for x in r] for r in (np.array(jours['l7'], 'f4').T + (Zm - ZvI)).T]
                if PLF is not None:   # jours « au lieu » : limite des 70 % mélangée (déjà glissée), bornes lb = lh = l7, part de neige 'pn' (%), correction de température 'dtv'
                    L7a = np.array([[np.nan if x is None else x for x in r] for r in jours['l7']], 'f8').T if (jours.get('l7') and len(jours['l7']) == len(la)) else np.full(Zm.shape, np.nan)
                    L7a[:, iL] = np.where(np.isfinite(PLF['l7']), np.maximum(0., PLF['l7']), L7a[:, iL])
                    ec = lambda X, f=lambda x: int(round(float(x))): [[None if not np.isfinite(x) else partage(f(x)) for x in r] for r in X.T]
                    jours['l7'] = ec(L7a); BL = np.full(Zm.shape, np.nan); BL[:, iL] = L7a[:, iL]; jours['lb'] = jours['lh'] = ec(BL)
                    PN = np.full(Zm.shape, np.nan); PN[:, iL] = 100 * PLF['pn']; jours['pn'] = ec(PN)
                    DV = np.full(Zm.shape, np.nan); DV[:, iL] = RL['dtv']; jours['dtv'] = ec(DV, lambda x: round(float(x), 2))
                nmod = NZ
                print('iso 0 des jours mélangé (IFS', '+ ICON-EU' if I and I.get('z0') else '', '+ GFS' if G and G.get('z0') else '', ') : modèles par échéance', nmod[:4], '…', nmod[-4:],
                      '; écart moyen au seul IFS', round(float(np.nanmean(np.abs(Zm - ZvI))), 0), 'm', flush=True)
            except Exception as e:
                print('iso 0 des jours : mélange impossible, IFS seul :', repr(e)[:150], flush=True)
                if len(ZRL) == len(pas): FJ['zref'] = [x.get('ifs') for x in ZRL]   # iso 0 affiché : celui d'IFS seul
        elif DG is not None:   # pas d'iso 0 virtuelle d'IFS (pas de mélange) : l'iso 0 d'IFS et l7 suivent quand même le glissement ; « sol » (0) gardé, faute de valeur sous le relief
            try:
                for k in ('z0', 'l7'):
                    if jours.get(k) and len(jours[k]) == DG.shape[1] and len(jours[k][0]) == DG.shape[0]:
                        Z = np.array([[np.nan if x is None else x for x in r] for r in jours[k]], 'f8').T
                        Z = np.where(np.isfinite(Z) & (Z > 0), np.maximum(0., suit_glisse(Z, DG)), Z)
                        jours[k] = [[None if not np.isfinite(x) else int(round(float(x))) for x in r] for r in Z.T]
            except Exception as e: print('iso 0 des jours : glissement non suivi :', repr(e)[:150], flush=True)
        memoire('iso 0 des jours'); compacte(jours)
        jours.update(t=col(T2), tp=col(P2), w=col(W2, 0), g=col(G2, 0), c=col(C2, 0), u=col(U2), pq=col(PQ, 0), source='Mélange IFS (CEPMMT, CC BY 4.0), ARPEGE (Météo-France), ICON-EU (DWD, CC BY 4.0), GFS (NOAA)')
        for k_ in ETJ:
            jours[k_] = [[None if x == 255 else x for x in r] for r in np.array(E2[k_]).T.tolist()]
        print('nuages par étage des jours : IFS', 'oui' if EI else 'non (partie gardée)', '; moyenne bas, moyens, hauts', *[round(float(np.mean(np.array(E2[k_])))) for k_ in ETJ], '%', flush=True)
        E2 = EI = X_e = None
        memoire('jours mélangés')
        if 'ch2' in MJ: jours['source'] += ' ; de J+2 à J+4, sur la moitié est de la France, ICON-CH2 (MeteoSwiss, via les données ouvertes d’Open-Meteo, CC BY 4.0)'
        if GLIS and any(w > 0 for w in GLIS['w']): jours['source'] += ' ; au-delà de 4 jours, médiane des 31 scénarios de l’ensemble GEFS (NOAA)'
        # jours 6 à 10 au pas de 3 h : échéances intermédiaires d'après l'évolution de GFS (voir densifie3) ; avant la correction des biais, qui va par tranche de 3 h
        if G is not None and os.environ.get('DENSIFIE3', '1') != '0':
            try:
                def gv(k): return lambda T: vers(G, k, T) if G.get(k) else None
                def nebG(T):   # nuages de GFS, même formule que dans le mélange ci-dessus (par étage, nuages hauts à 45 %, jamais plus que la couverture totale)
                    ct = pct(np.nan_to_num(vers(G, 'c', T))) if G.get('c') and vers(G, 'c', T) is not None else None
                    if all(G.get(k) and vers(G, k, T) is not None for k in ('cl', 'cm', 'ch')):
                        l_, m_, h_ = (np.nan_to_num(vers(G, k, T)) / 100 for k in ('cl', 'cm', 'ch')); c_ = 100 * (1 - (1 - l_) * (1 - m_) * (1 - .45 * h_))
                        return np.maximum(np.minimum(c_, ct), 100 * l_) if ct is not None else c_
                    return ct
                pz = np.array(ZG, 'f4') if (ZvI is not None and len(ZG) == len(pas)) else 0.   # part de GFS dans l'iso 0 mélangé (sans mélange : IFS seul, forme linéaire)
                aj = densifie3(jours, {**{k: gv(k) for k in ('t', 'w', 'g', 'a', 'pm', 'rh')}, 'c': nebG, 'z0': lambda T: z0m(G, T), 'tp': lambda T: cumul(G, T)}, la, lo,
                               parts={'z0': pz, 'l7': pz}, pluies=X if PQ_PAS else None)
                memoire('jours au pas de 3 h')
                if aj: jours['source'] += ' ; de 144 à ' + str(aj[-1] + 3) + ' h, heures intermédiaires selon l’évolution de GFS'
                print('jours au pas de 3 h :', len(aj), 'échéances ajoutées (forme GFS)', aj[:1], '…', aj[-1:], '; fin visée', fin_dens(jours['run']), 'h', flush=True)
            except Exception as e: print('jours au pas de 3 h : impossible, pas de 6 h au-delà de 144 h :', repr(e)[:200], flush=True)
        try: nb_ = borne_rafales(jours); print('rafales des jours relevées au vent moyen :', nb_, 'valeurs', flush=True)
        except Exception as e: print('rafales des jours non bornées :', repr(e)[:150], flush=True)
        try: debiaise(None, None, jours, zA, la, lo)
        except Exception as e: print('biais des jours non corrigés :', repr(e)[:150], flush=True)
        # maxi + 0,5 °C et mini - 0,2 °C des jours lus dans les pas des jours jusqu'à J+5 (réglage du 17/12, voir CORR_EXT), après la correction des biais ;
        # l'iso 0 et la limite pluie-neige suivent. Version finale archivée (j_mixf_t, j_st_mixf_t : ce que le site affiche, à l'altitude AROME)
        memoire('jours : biais corrigés')
        if os.environ.get('CORR_EXTREMES', '1') != '0':
            try:
                t_av = jours['t']; D, faits = corrige_extremes(jours, R0, NH)
                if D is not None:
                    try: zmax = suit_jours(jours, D)
                    except Exception as e: zmax = None; print('maxi / mini des jours : iso 0 et limite non déplacés :', repr(e)[:150], flush=True)
                    print('maxi / mini des jours corrigés (+', CORR_EXT[0], '/', CORR_EXT[1], '°C) :', ', '.join(x[5:] for x in faits), '; décalage moyen', round(float(np.mean(np.abs(D))), 2),
                          '°C ; iso 0 et limite pluie-neige déplacées de', 'rien (erreur)' if zmax is None else f'{round(zmax)} m au plus', flush=True)
                    D = None   # mémoire (après le journal, qui le lit)
                else: print('maxi / mini des jours : aucun jour à corriger', flush=True)
            except Exception as e: jours['t'] = t_av; print('maxi / mini des jours non corrigés :', repr(e)[:150], flush=True)
        # jours « au lieu » : part de neige refaite avec la colonne déplacée comme l'iso 0 écrit (glissement GEFS ET correction du maxi / mini : l'écart
        # entre l'iso 0 final des lieux et celui du mélange), aux pas d'origine ; les pas de 3 h ajoutés au-delà de 144 h gardent la moyenne de leurs voisins
        t_av = None   # mémoire : ancienne température des jours, gardée seulement pour revenir en arrière en cas d'erreur
        memoire('jours : maxi et mini corrigés')
        if PLF is not None:
            try:
                ip = {int(s_): j_ for j_, s_ in enumerate(jours['pas'])}; kk = [ip[int(s_)] for s_ in pas]
                ZF = np.array([[np.nan if x is None else x for x in jours['z0mv'][i]] for i in iL], 'f8')[:, kk].T
                PLF = parts_lieu(RL, np.where(np.isfinite(ZF) & np.isfinite(RL['z0']), ZF - RL['z0'], 0.))
                PNa = np.array([[np.nan if x is None else x for x in r] for r in jours['pn']], 'f8')
                # thermomètre mouillé du lieu (borne_tw) : température telle que le site l'affichera (jours après biais et maxi / mini, ramenés au lieu
                # comme collecte.communes, plus la correction en air saturé) et humidité des jours ; la part ne peut pas dire « neige » par un air trop doux
                TJ = np.array([[np.nan if x is None else x for x in jours['t'][i]] for i in iL], 'f8')[:, kk].T
                GJ_ = GJL if (GJL is not None and np.shape(GJL) == TJ.shape) else GR
                TJ = TJ + GJ_ * np.nan_to_num(np.clip(np.asarray(zA, 'f8')[iL] - np.asarray(ZL, 'f8')[iL], -800, 800))[None, :] + np.nan_to_num(RL['dtv'])
                HJ = np.array([[np.nan if x is None else x for x in jours['h'][i]] for i in iL], 'f8')[:, kk].T if (jours.get('h') and len(jours['h']) == len(la)) else np.full(TJ.shape, np.nan)
                # température et humidité REPRÉSENTATIVES du pas (de l'échéance i à i + 1, celui dont pn décrit l'eau) : moyenne du début et de la fin.
                # Avec celle du seul début, la pluie de 4-7 h de mardi 22 (tombée surtout vers 7 h, déjà plus froid) était jugée à 2,9 °C : 19 % de neige
                # au lieu de ~45-95 % chez les modèles. Correction en air saturé (dtv) comprise aux deux bouts (elle compte dès que l'eau tombe sur le pas
                # qui commence ou finit à l'instant). La température affichée de chaque créneau ne change pas (celle de son heure).
                moy2 = lambda X: np.concatenate([(X[:-1] + np.where(np.isfinite(X[1:]), X[1:], X[:-1])) / 2, X[-1:]], 0)
                TJ, HJ = moy2(TJ), moy2(HJ)
                PNc = borne_tw(PLF['pn'], TJ, HJ)
                print('jours au lieu : part de neige bornée par le thermomètre mouillé du lieu sur', int((np.nan_to_num(PNc) < np.nan_to_num(PLF['pn']) - .005).sum()), 'pas x lieux', flush=True)
                PNa[np.ix_(iL, kk)] = np.where(np.isfinite(PNc), np.round(100 * PNc), np.nan).T
                # même borne pour la limite publiée (lieu au-dessus de la limite <=> part >= 70 %) : la limite ne descend pas sous l'altitude où le thermomètre
                # mouillé du lieu, refroidi de GS par mètre en montant, retombe à la valeur où la borne vaut 70 %
                tw70 = float(np.interp(-.7, [-x for x in TW_NEIGE[1]], TW_NEIGE[0]))
                with np.errstate(invalid='ignore'): zmin = np.asarray(ZL, 'f8')[iL][None, :] + (tw_stull(TJ, HJ) - tw70) / GS
                L7a = np.array([[np.nan if x is None else x for x in r] for r in jours['l7']], 'f8'); l7o = L7a[np.ix_(iL, kk)].T
                # jamais au-dessus de iso 0 − LNI (le site la plafonne là, capI) : dans ces cas (air affiché plus doux que l'iso 0 des modèles), la limite
                # reste sous l'iso 0 et le lieu peut être au-dessus d'elle avec une part < 70 % (compté dans le journal ci-dessous)
                Z0f = np.array([[np.nan if x is None else x for x in jours['z0'][i]] for i in iL], 'f8')[:, kk].T
                zmin = np.where(np.isfinite(Z0f), np.minimum(zmin, Z0f - LNI_P), zmin)
                l7n = np.where(np.isfinite(l7o) & np.isfinite(zmin) & (zmin > l7o), np.ceil(zmin), l7o); L7a[np.ix_(iL, kk)] = l7n.T
                ecl = lambda X: [[None if not np.isfinite(x) else partage(int(round(float(x)))) for x in r] for r in X]   # valeurs partagées (mémoire)
                jours['l7'] = ecl(L7a); BLa = np.array([[np.nan if x is None else x for x in r] for r in jours['lb']], 'f8'); BLa[np.ix_(iL, kk)] = l7n.T; jours['lb'] = ecl(BLa); jours['lh'] = ecl(BLa)
                PLF = dict(PLF, pn_brut=PLF['pn'], pn=PNc.astype('f4'))
                jours['pn'] = [[None if not np.isfinite(x) else partage(int(x)) for x in r] for r in PNa]
                if os.environ.get('LIEU_GARDE') and LIEU is not None: LIEU['PLF'] = PLF
                FJ['pk'] = {}
                for k_, v_ in PLF['pk'].items():   # part de neige de chaque modèle au lieu (fenêtre Scénarios, par_modele), pas d'origine x points
                    X_ = np.full((len(pas), len(la)), np.nan, 'f4'); X_[:, iL] = v_; FJ['pk'][k_] = X_
                with np.errstate(invalid='ignore'):   # cohérence limite publiée / part de neige au lieu (pas où il tombe de l'eau)
                    L7f = np.array([[np.nan if x is None else x for x in jours['l7'][i]] for i in iL], 'f8')[:, kk].T; zl_ = np.asarray(ZL, 'f8')[iL][None, :]
                    eau = np.isfinite(PLF['pn']) & (np.array(P2, 'f8')[:, iL] > 0)   # P2 : cumul ; eau du pas suivant non nulle
                    eau[:-1] &= np.diff(np.array(P2, 'f8')[:, iL], axis=0) >= .1; eau[-1] = False
                    a_ = eau & (zl_ >= L7f) & (PLF['pn'] < .7); b_ = eau & (zl_ < L7f) & (PLF['pn'] >= .7)
                print('jours au lieu : part de neige finale ; pas pluvieux', int(eau.sum()), ': lieu au-dessus de la limite mais part < 70 %', int(a_.sum()), ', sous la limite mais part >= 70 %', int(b_.sum()), flush=True)
            except Exception as e: print('jours au lieu : part de neige finale impossible (provisoire gardée) :', repr(e)[:150], flush=True)
        if E133 is not None:   # risque, part de neige et nuages des pas repris par les 133 scénarios, après tout le reste (pas de 3 h, bornes)
            try: print('133 scénarios : risque et part de neige écrits ; nuages relevés à 75 % sous la pluie :', ens133.finit(jours, E133, iL if PLF is not None else None), 'pas x points', flush=True)
            except Exception as e: print('133 scénarios : risque et part de neige non écrits :', repr(e)[:200], flush=True)
        if nA:
            try:
                ip = {int(s): j for j, s in enumerate(jours['pas'])}; kk = [ip[int(s)] for s in AR['j_pas']]; TF = np.array(jours['t'], 'f4')[:, kk].T   # pas d'origine x points
                AR['j_mixf_t'] = TF[:, :nA]
                if len(SA): AR['j_st_mixf_t'] = TF[:, SA].astype('f2')
            except Exception as e: print('historique : version finale des jours non archivée :', repr(e)[:150], flush=True)
        memoire('jours : part de neige finale'); compacte(jours)
        print('mélange des jours :', 'IFS', '+ ARPEGE' if A else '', '+ ICON-EU' if I else '', '+ GFS' if G else '', flush=True)
        if CH2r is None: print('ICON-CH2 : absent (partie ch2), mélange des jours d\'avant', flush=True)
        elif CH2 is None: print('ICON-CH2 :', 'coupé (ICH2=0)' if ich2_part() <= 0 else 'aucun point à plus de 30 km du bord de son domaine', '; archivé seulement', flush=True)
        else:
            try:
                wt_ = np.array(C2W, 'f8'); TSa = np.array(TS0, 'f8'); m_ = wt_ > 0; dT = (np.array(T20b, 'f8') - TSa)[m_]
                print('ICON-CH2 (run', iso(CH2r['run']), ') dans le mélange des jours, part', ich2_part(), ':', int((WC > 0).sum()), 'points sur', len(la), '(part pleine :', int((WC >= ich2_part() - 1e-9).sum()), ') ;',
                      int(m_.any(1).sum()), 'pas de température ; écart moyen au mélange sans lui', round(float(np.abs(dT).mean()), 2) if dT.size else 0, '°C (max', round(float(np.abs(dT).max()), 1) if dT.size else 0, ')', flush=True)
            except Exception as e: print('ICON-CH2 : résumé impossible :', repr(e)[:120], flush=True)
    ZvI = Z0I = SFI = tI = tpI = wI = gI = cI = tI0 = LJ = PLF = PNa = TJ = HJ = L7a = BLa = ZF = PNc = zmin = l7o = l7n = Z0f = L7f = eau = a_ = b_ = T20 = T20b = P20 = PS = C2T = C2P = C2W = C2WP = TS0 = DG = GJL = PQ = W2 = G2 = C2 = U2 = CD = MP = X_ = Z2 = ZG = ZRL = SPL = dispo = vu = None   # mémoire (19/12) : tableaux de travail des jours, libérés avant les tendances, le détail par modèle et les fourchettes
    # 3) tendances au-delà : GFS (toutes les 12 h après 240 h) et run de contrôle GEFS (toutes les 6 h), températures à l'altitude AROME
    tend = None
    if E is not None and G is not None and G.get('oro') is not None:
        c = GR * (G['oro'] - zA); TT, TO, PC, PO, SS = [], [], [], [], []
        for s in E['h']:
            T = E['run'] + dt.timedelta(hours=s); TT.append(E['t'][s] + c); PC.append(np.clip(np.nan_to_num(E['p'][s]), 0, None)); SS.append(np.nan_to_num(E['ts'][s]))
            to = vers(G, 't', T); TO.append(to if to is not None else np.full(len(la), -40.))   # -40 : pas de valeur GFS à cette heure
            c1, c0 = cumul(G, T), cumul(G, T - dt.timedelta(hours=12)); PO.append(np.clip(c1 - c0, 0, None) / 2 if (to is not None and c1 is not None and c0 is not None) else np.zeros(len(la)))
        R1 = lambda X: [[partage(round(float(x), 1)) for x in r] for r in np.array(X).T]   # valeurs partagées (mémoire, mêmes nombres)
        tend = dict(run=iso(E['run']), pas=E['h'], t=R1(TT), o=R1(TO), p=R1(PC), q=R1(PO), s=R1(SS), source='NOAA : GFS et run de contrôle de l’ensemble GEFS')
    memoire('tendances'); global FOUR, PARMOD
    try:   # détail par modèle du site (fenêtre Scénarios, « Voir le détail des modèles ») : rafales et nébulosité totale (%) de chaque modèle, heure par heure
        FH['g'] = {k: L for k, L in (('aro', G0), *((n_, [vers(s_, 'g', T) for T in TS]) for s_, n_ in ((A, 'arp'), (I, 'icon')) if s_ is not None and s_.get('g'))) if L is not None}
        nebt = lambda s, T: tot(*(neb(s, k, T) for k in ('cl', 'cm', 'ch'))) * 100 if all(neb(s, k, T) is not None for k in ('cl', 'cm', 'ch')) else None
        FH['c'] = {'aro': [np.asarray(x, 'f4') * 100 for x in NEB_AROME], **{n_: [nebt(s_, T) for T in TS] for s_, n_ in ((A, 'arp'), (I, 'icon')) if s_ is not None}}
    except Exception as e: print('par modèle : rafales / nuages de chaque modèle indisponibles :', repr(e)[:150], flush=True)
    try: etat_affiche(FH, FJ if jours else None, S, jours, {'icon': [z0m(I, T) for T in TS]} if I is not None and I.get('z0') else {})
    except Exception as e: print('par modèle : iso 0 / limite affichées indisponibles (neige des modèles au thermomètre mouillé) :', repr(e)[:200], flush=True)
    memoire('avant le détail par modèle')
    try: PARMOD = par_modele(FH, FJ if jours else None, len(la), GLIS if jours else None); print('par modèle :', len(PARMOD['jours']), 'jours', ', '.join(f"{D[5:]} {m}" for D, m in zip(PARMOD['jours'], PARMOD['mode'])), flush=True)
    except Exception as e: print('par modèle indisponible :', repr(e)[:200], flush=True); PARMOD = None
    memoire('détail par modèle fait')
    try: FOUR = fourchettes(FH, FJ if jours else None, len(la), info.get('gsp')); print('fourchettes :', len(FOUR['jours']), 'jours', flush=True)
    except Exception as e: print('fourchettes indisponibles :', repr(e)[:200], flush=True); FOUR = None
    if nA and archive:
        os.makedirs(os.path.dirname(archive), exist_ok=True); np.savez_compressed(archive, run=np.array(run), **AR); print('historique :', archive, round(os.path.getsize(archive) / 1e3), 'ko', flush=True)
    memoire('fourchettes et archive faites')
    print('mélange en', round(time.time() - t0), 's', flush=True)
    return tend
