"""Fiabilité de chaque jour : accord des scénarios des ensembles.
Depuis l'intégration des ensembles du CEPMMT (décembre 2026) : 133 scénarios, GEFS (NOAA, 31) + IFS ENS (51) + AIFS ENS (modèle IA, 51) du CEPMMT
(ECMWF, CC BY 4.0), lus dans ens/fiab.npz de la branche modeles (job ens de cartes-modeles.yml, outils/cartes_ensembles.py, grille 0,5°) :
part des scénarios GEFS et du CEPMMT avec plus de 1 mm sur le jour UTC, écart type de la température à 2 m entre les 133 (note_133).
Repli (ancienne note, note) : fiab.npz absent, illisible, ou de plus de 12 h plus vieux que le run GEFS lu ici, ou point hors de sa grille :
- européen (CEPMMT ENS, 51 scénarios, CC BY 4.0) : probabilité de plus de 1 mm de pluie sur 24 h (produit tpg1, fenêtres 00-24 UTC) ;
- américain (NOAA GEFS, 31 scénarios, domaine public) : pluie de chaque scénario sur la journée et écart type de la température à 2 m.
Plus les scénarios divergent (pluie à 50 %, températures éclatées, ensembles en désaccord), plus le pourcentage baisse ; il peut remonter
d'un jour à l'autre si les scénarios se resserrent. Téléchargements partiels (quelques secondes), une fois par nouveau run (cache de la partie).
Médiane GEFS du jour (maxi, mini d'après TMAX / TMIN sur 6 h, pluie), à tous les points, jusqu'à 300 h : notre prévision glisse vers elle au-delà
de J+4 (modeles.glisse_jours, réglage validé par Raph le 16/12). Seul ajout téléchargé : TMAX / TMIN jusqu'à 300 h et un champ de relief.
Archive pour l'étude « glisser vers l'ensemble » (outils/etude_ens.py) : aux points ix_q (les stations), pour chaque jour UTC jusqu'à 240 h,
moyenne et quantiles (10, 25, 50, 75, 90 %) des 31 scénarios pour le maxi, le mini (°C) et la pluie du jour, plus le relief GEFS aux stations.
Lecture par maille GEFS (0,5°) : quelques centaines de mailles au lieu de ~50 000 points, mêmes valeurs ramenées aux points à la fin."""
import datetime as dt, io, json, os, time, requests, numpy as np, eccodes as ec
from concurrent.futures import ThreadPoolExecutor
UTC = dt.timezone.utc
S = requests.Session(); S.mount('https://', requests.adapters.HTTPAdapter(pool_connections=32, pool_maxsize=32))
E = 'https://data.ecmwf.int/forecasts'; G = 'https://noaa-gefs-pds.s3.amazonaws.com'
MEMBRES = ['gec00'] + [f'gep{k:02d}' for k in range(1, 31)]
log = lambda *a: print(*a, flush=True)

def get(u, a=None, b=None):
    h = {'Range': f'bytes={a}-{b}'} if a is not None else {}
    for e in range(6):
        try:
            q = S.get(u, headers=h, timeout=60)
            if q.status_code in (200, 206): return q
        except requests.RequestException: pass
        time.sleep(2 * (e + 1))
    raise RuntimeError('introuvable : ' + u[-90:])
def existe(u):
    for e in range(3):
        try:
            c = S.head(u, timeout=30).status_code
            if c in (200, 404, 403): return c == 200
        except requests.RequestException: pass
        time.sleep(3)
    return False
def champ(b, la, lo):
    """Message GRIB -> valeurs aux points (point de grille le plus proche ; grille régulière en latitude/longitude, du nord au sud)."""
    g = ec.codes_new_from_message(b)
    try:
        ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj')
        a0, o0 = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'), ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
        di, dj = ec.codes_get(g, 'iDirectionIncrementInDegrees'), ec.codes_get(g, 'jDirectionIncrementInDegrees'); v = ec.codes_get_values(g).reshape(nj, ni)
    finally: ec.codes_release(g)
    j = np.clip(np.round((a0 - la) / dj).astype(int), 0, nj - 1); i = np.round(((lo - o0) % 360) / di).astype(int) % ni
    return v[j, i].astype('f4')

def url_ens(r): return f'{E}/{r:%Y%m%d}/{r:%H}z/ifs/0p25/enfo/{r:%Y%m%d%H}0000-240h-enfo-ep'
def url_gefs(r, k, s, b='a'): return f'{G}/gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2{b}p5/{k}.t{r:%H}z.pgrb2{b}.0p50.f{s:03d}'
Q = (None, .1, .25, .5, .75, .9)   # statistiques archivées : moyenne (None), puis quantiles
FIN_XN = 300   # TMAX / TMIN lus jusqu'à 300 h : la médiane du maxi et du mini couvre tous les jours du mélange (jusqu'à 288 h après le run IFS)
def cellules(la, lo, pas=.5):
    """Mailles de la grille GEFS (0,5°, du nord au sud, longitudes 0 -> 360) qui contiennent les points : (latitudes, longitudes des centres, indice de la maille de chaque point).
    champ() lu aux centres donne exactement les valeurs qu'il donne aux points (même maille la plus proche)."""
    j = np.round((90 - np.asarray(la, 'f8')) / pas).astype(int); i = np.round((np.asarray(lo, 'f8') % 360) / pas).astype(int) % int(round(360 / pas))
    u, inv = np.unique(j * 100000 + i, return_inverse=True)
    return 90 - (u // 100000) * pas, (u % 100000) * pas, inv.ravel()
def runs(now=None):
    """Derniers runs complets : ENS (00 / 12 UTC, produits à 240 h) et GEFS (toutes les 6 h, dernier scénario à 360 h, pour couvrir tous les jours affichés)."""
    now = now or dt.datetime.now(UTC); re_ = rg = None
    for i in range(6):
        d = now - dt.timedelta(hours=12 * i + 7); r = dt.datetime(d.year, d.month, d.day, d.hour // 12 * 12, tzinfo=UTC)
        if existe(url_ens(r) + '.index'): re_ = r; break
    for i in range(8):
        d = now - dt.timedelta(hours=6 * i + 5); r = dt.datetime(d.year, d.month, d.day, d.hour // 6 * 6, tzinfo=UTC)
        if existe(url_gefs(r, 'gep30', 360) + '.idx'): rg = r; break
    return re_, rg

def note(pe, pa, st, ech):
    """Pourcentage de fiabilité d'un jour. pe, pa : probabilité de pluie (> 1 mm) des ensembles européen et américain (0-1, NaN si absent) ;
    st : écart type de la température entre les scénarios américains (°C) ; ech : échéance (jours).
    Barème de départ (à recaler sur les prévisions passées) : -10 points par degré d'écart, jusqu'à -30 quand la pluie est à pile ou face,
    -20 si les deux ensembles se contredisent complètement, et -1,5 par jour d'échéance (les ensembles sous-estiment un peu le doute lointain)."""
    w = np.where(np.isnan(pe), 0, 51) + np.where(np.isnan(pa), 0, 31)
    p = (np.nan_to_num(pe) * 51 * ~np.isnan(pe) + np.nan_to_num(pa) * 31 * ~np.isnan(pa)) / np.maximum(w, 1)
    dp = np.where(np.isnan(pe) | np.isnan(pa), 0, np.abs(np.nan_to_num(pe) - np.nan_to_num(pa)))
    f = 100 - 10 * st - 30 * 4 * p * (1 - p) - 20 * dp - 1.5 * ech
    return np.where((w > 0) & np.isfinite(st), np.clip(f, 15, 97), np.nan)

# réunion des 133 scénarios (job ens de cartes-modeles.yml) : fichiers bruts de la branche modeles
UNION = os.environ.get('ENS_UNION_URL') or f"https://raw.githubusercontent.com/{os.environ.get('GITHUB_REPOSITORY') or 'raphaelrezvanpour/meteo'}/modeles/ens/"
UNION_RETARD_H = 12   # même règle que le site (outils/essai_site.sh) : la réunion sert tant qu'elle n'a pas plus de 12 h de retard sur GEFS
def run_union():
    """Run de la réunion publiée (datetime UTC) ou None."""
    try:
        r = S.get(UNION + 'index.json', timeout=30)
        return dt.datetime.fromisoformat(r.json()['run'].replace('Z', '+00:00')) if r.status_code == 200 else None
    except Exception: return None
def union(rg):
    """fiab.npz de la réunion : dict(run, dates, pg, pe (0-1, NaN inconnu), st (°C), grille, n) ou None (absent, illisible, trop vieux)."""
    try:
        r = S.get(UNION + 'fiab.npz', timeout=60)
        if r.status_code != 200: log('fiabilité : réunion des ensembles absente', r.status_code); return None
        z = np.load(io.BytesIO(r.content)); ru = dt.datetime.fromisoformat(str(z['run']).replace('Z', '+00:00'))
        if rg is not None and (rg - ru).total_seconds() > UNION_RETARD_H * 3600: log('fiabilité : réunion des ensembles trop vieille', ru, '(GEFS', rg, ')'); return None
        q = lambda a: np.where(a == 255, np.nan, a.astype('f4') / 100)
        return dict(run=ru, dates=[str(d) for d in z['dates']], pg=q(z['pg']), pe=q(z['pe']), st=np.where(z['st'] == 65535, np.nan, z['st'].astype('f4') / 100),
                    grille=[float(x) for x in z['grille']], n=[int(x) for x in z['n']])
    except Exception as e: log('fiabilité : réunion des ensembles illisible :', repr(e)[:150]); return None
# barème avec les 133 scénarios : l'écart de température entre les 133 est plus grand (GEFS seul sous-estime le doute) ; poids de cet écart et
# décalage choisis sur la vérification de l'essai (22 runs, 54 stations, outils/ens_fiab_recalage.py) pour garder les mêmes parts de jours
# fiables et incertains qu'avec l'ancienne note, en séparant mieux les jours réussis des jours ratés
A_ST, DECAL = 10, 5
def note_133(pg, pe, ng, ne, st, ech):
    """Pourcentage de fiabilité d'un jour avec les 133 scénarios. pg, pe : part des scénarios GEFS et du CEPMMT avec plus de 1 mm (0-1) ;
    ng, ne : leur nombre ; st : écart type de la température à 2 m entre tous les scénarios (°C) ; ech : échéance (jours)."""
    w = np.where(np.isnan(pg), 0, ng) + np.where(np.isnan(pe), 0, ne)
    p = (np.nan_to_num(pg) * ng * ~np.isnan(pg) + np.nan_to_num(pe) * ne * ~np.isnan(pe)) / np.maximum(w, 1)
    dp = np.where(np.isnan(pg) | np.isnan(pe), 0, np.abs(np.nan_to_num(pg) - np.nan_to_num(pe)))
    f = 100 - A_ST * st - 30 * 4 * p * (1 - p) - 20 * dp - 1.5 * ech + DECAL
    return np.where((w > 0) & np.isfinite(st), np.clip(f, 15, 97), np.nan)

def fiabilite(la, lo, now=None, ix_q=None):
    t0 = time.time(); now = now or dt.datetime.now(UTC); re_, rg = runs(now)
    GQ, MED, Q3 = {}, {}, {}; zg = zc = None
    if re_ is None and rg is None: log('fiabilité : aucun ensemble disponible'); return None
    PE, PA, TA = {}, {}, {}
    if re_:
        try:
            L = [json.loads(l) for l in get(url_ens(re_) + '.index').text.splitlines()]
            W = [x for x in L if x.get('param') == 'tpg1' and (re_ + dt.timedelta(hours=int(x['step'].split('-')[0]))).hour == 0]
            def un(x): return (re_ + dt.timedelta(hours=int(x['step'].split('-')[0]))).date(), champ(get(url_ens(re_) + '.grib2', x['_offset'], x['_offset'] + x['_length'] - 1).content, la, lo) / 100
            with ThreadPoolExecutor(6) as ex: PE = dict(ex.map(un, W))
            log('fiabilité : ensemble européen', re_.strftime('%d/%m %Hh'), len(PE), 'jours en', round(time.time() - t0), 's')
        except Exception as e: log('fiabilité : ensemble européen indisponible :', repr(e)[:150]); re_ = None
    if rg:
        t1 = time.time()
        try:
            lu, ou, inv = cellules(la, lo)   # une valeur par maille GEFS (0,5°) au lieu d'une par point : mêmes valeurs, bien moins de mémoire
            def un(a):
                k, s = a; Lx = get(url_gefs(rg, k, s) + '.idx').text.splitlines(); off = [int(l.split(':')[1]) for l in Lx]; o = {}
                for c, motif in (('p', ':APCP:surface:'), ('t', ':TMP:2 m above ground:')) + ((('x', ':TMAX:2 m above ground:'), ('n', ':TMIN:2 m above ground:')) if s <= FIN_XN else ()):
                    i = next((i for i, l in enumerate(Lx) if motif in l), None)
                    if i is not None: o[c] = champ(get(url_gefs(rg, k, s), off[i], off[i + 1] - 1 if i + 1 < len(off) else '').content, lu, ou)
                return a, o
            pas = list(range(6, 361, 6))   # 15 jours : tous les jours affichés par le site (au-delà de 10 jours, seul l'ensemble américain)
            with ThreadPoolExecutor(24) as ex: R = dict(ex.map(un, [(k, s) for k in MEMBRES for s in pas]))
            jours = sorted({(rg + dt.timedelta(hours=s - 1)).date() for s in pas}); iq = inv[ix_q] if ix_q is not None else None
            for D in jours:   # pas dont la fin tombe dans ]D 00 h, D+1 00 h] (UTC) : 4 cumuls de 6 h
                ss = [s for s in pas if (rg + dt.timedelta(hours=s - 1)).date() == D]
                if len(ss) < 4 or any('p' not in R[(k, s)] or 't' not in R[(k, s)] for k in MEMBRES for s in ss): continue
                P = np.array([sum(R[(k, s)]['p'] for s in ss) for k in MEMBRES]); T = np.array([[R[(k, s)]['t'] for s in ss] for k in MEMBRES])
                PA[D] = (P >= 1).mean(axis=0)[inv]; TA[D] = T.std(axis=0).mean(axis=0)[inv]
                if ss[-1] <= FIN_XN:   # maxi, mini (TMAX / TMIN sur 6 h, à défaut les instants), pluie du jour de chaque scénario, en °C et mm
                    try:
                        X = lambda c, f: np.array([f([R[(k, s)][c] if c in R[(k, s)] else R[(k, s)]['t'] for s in ss], axis=0) for k in MEMBRES]) - 273.15
                        V = dict(tx=X('x', np.max), tn=X('n', np.min), rr=np.clip(P, 0, None))
                        MED[D] = np.array([np.median(V[g], axis=0) for g in ('tx', 'tn', 'rr')], 'f4')   # médiane par maille (mélangée à notre prévision, modeles.glisse_jours)
                        Q3[D] = np.array([np.quantile(V[g], (.1, .25, .75, .9), axis=0) for g in ('rr', 'tx', 'tn')], 'f2')   # fiabilité v3 (fiab_v3.ens_brut) : écart entre les versions
                        if iq is not None and ss[-1] <= 240:   # archive de l'étude, aux stations : moyenne et quantiles
                            GQ[D] = np.array([[V[g][:, iq].mean(axis=0) if q is None else np.quantile(V[g][:, iq], q, axis=0) for q in Q] for g in ('tx', 'tn', 'rr')], 'f4')
                    except Exception as e: log('ensemble américain : maxi, mini et pluie du jour indisponibles pour', D, repr(e)[:120])
            try:   # relief GEFS (m), pour ramener ses températures à l'altitude de nos points
                Lx = get(url_gefs(rg, 'gep01', 6, 'b') + '.idx').text.splitlines(); off = [int(l.split(':')[1]) for l in Lx]
                i = next(i for i, l in enumerate(Lx) if ':HGT:surface:' in l)
                zc = champ(get(url_gefs(rg, 'gep01', 6, 'b'), off[i], off[i + 1] - 1 if i + 1 < len(off) else '').content, lu, ou)
                zg = zc[inv]
            except Exception as e: log('ensemble américain : relief indisponible', repr(e)[:120]); zc = None
            log('fiabilité : ensemble américain', rg.strftime('%d/%m %Hh'), len(PA), 'jours en', round(time.time() - t1), 's,', len(lu), 'mailles ; médianes du jour :', len(MED), 'jours',
                f'; statistiques archivées : {len(GQ)} jours' if ix_q is not None else '')
        except Exception as e: log('fiabilité : ensemble américain indisponible :', repr(e)[:150]); rg = None
    dates = sorted(d for d in set(PE) | set(TA) if d in TA and d > now.date() - dt.timedelta(days=1))
    if not dates: return None
    NN = np.full(len(la), np.nan, 'f4')
    F = np.array([note(PE.get(D, NN), PA.get(D, NN), TA[D], (dt.datetime(D.year, D.month, D.day, 12, tzinfo=UTC) - now).total_seconds() / 86400) for D in dates], 'f4')
    U = union(rg); ru = None
    if U:   # 133 scénarios : là où la grille de la réunion couvre le point et le jour (ailleurs, l'ancienne note reste)
        try:
            a0, o0, pas, ny, nx = U['grille']; j = np.round((a0 - np.asarray(la, 'f8')) / pas).astype(int); i = np.round((np.asarray(lo, 'f8') - o0) / pas).astype(int)
            dedans = (j >= 0) & (j < int(ny)) & (i >= 0) & (i < int(nx)); jj, ii = np.clip(j, 0, int(ny) - 1), np.clip(i, 0, int(nx) - 1); pos = {d: k for k, d in enumerate(U['dates'])}; nj = 0
            for k, D in enumerate(dates):
                q = pos.get(D.isoformat())
                if q is None: continue
                f = note_133(U['pg'][q][jj, ii], U['pe'][q][jj, ii], U['n'][0], U['n'][1], U['st'][q][jj, ii], (dt.datetime(D.year, D.month, D.day, 12, tzinfo=UTC) - now).total_seconds() / 86400)
                ok = dedans & np.isfinite(f); F[k] = np.where(ok, f, F[k]); nj += 1
            ru = U['run']; log('fiabilité : 133 scénarios (réunion du', ru.strftime('%d/%m %Hh'), ')', nj, 'jours,', int(dedans.sum()), 'points sur', len(la))
        except Exception as e: log('fiabilité : réunion des ensembles inutilisable :', repr(e)[:150])
    log('fiabilité :', len(dates), 'jours, du', dates[0], 'au', dates[-1], 'en', round(time.time() - t0), 's')
    return dict(run_ens=re_, run_gefs=rg, run_union=ru, dates=[d.isoformat() for d in dates], f=F,
                pe=np.array([PE.get(D, NN) for D in dates], 'f4'), pa=np.array([PA.get(D, NN) for D in dates], 'f4'), st=np.array([TA[D] for D in dates], 'f4'),
                gq=dict(dates=[d.isoformat() for d in sorted(GQ)], v=np.array([GQ[d] for d in sorted(GQ)], 'f4'), zg=zc[inv[ix_q]] if zc is not None else None) if GQ else None,
                # médiane des 31 scénarios par jour UTC (maxi, mini en °C au relief GEFS zg, pluie en mm), aux points : glissement de notre prévision vers l'ensemble
                med=dict(dates=[d.isoformat() for d in sorted(MED)], tx=np.array([MED[d][0] for d in sorted(MED)], 'f4')[:, inv], tn=np.array([MED[d][1] for d in sorted(MED)], 'f4')[:, inv],
                         rr=np.array([MED[d][2] for d in sorted(MED)], 'f4')[:, inv], zg=zg, run=rg) if MED else None,
                # quantiles 10, 25, 75, 90 % des 31 versions (pluie, maxi, mini) par jour UTC, aux points : fiabilité v3 des jours J+5 et au-delà (collecte.fiab3_ens)
                v3=dict(dates=[d.isoformat() for d in sorted(Q3)], q=np.array([Q3[d] for d in sorted(Q3)], 'f2')[..., inv]) if Q3 else None)
