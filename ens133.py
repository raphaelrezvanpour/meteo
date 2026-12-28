"""Prévision des jours lointains par les 133 scénarios (GEFS 31, IFS ENS 51, AIFS ENS 51), quand il ne reste que deux modèles (IFS et GFS, après ~120 h).
Accord de Raph du 28/12, après « ça crée des incohérences, non ? » : la température (moyenne de tous les modèles, même secs) et la pluie (vote) venaient
de temps différents, qu'aucun modèle ne prévoyait ensemble (pluie à 0°). Ici, tout vient des mêmes scénarios :
  - pluie : pour chaque tranche de 6 h, part des scénarios qui font tomber au moins SEC mm. Journée (UTC) pluvieuse si la moitié des scénarios donnent
    1 mm ou plus : au moins la tranche la plus probable est pluvieuse ; dans tous les cas, celles que la moitié des scénarios voient (à 40 %, plus de pluies
    retrouvées, 59 % au lieu de 48, mais 19 % de journées « pluie du matin au soir » pour 4 % en réalité, 11 % à 50 %).
    Quantité : médiane des scénarios pluvieux de la tranche. Risque (pq) : la part des scénarios ;
  - température : moyenne des 133, ramenée à l'altitude du lieu par le relief de chaque ensemble, rapprochée à MARGE °C du groupe qui l'emporte (pluvieux
    ou sec) ; passage progressif sur les 24 premières heures (FONDU) ; entre deux tranches de 6 h, l'écart est interpolé (la forme de la journée reste) ;
  - neige (pn) : eau tombée en neige / eau, chaque scénario pluvieux jugé au thermomètre mouillé du lieu, tous décalés ensemble pour que leur moyenne soit
    la température AFFICHÉE du pas (biais des stations, forme de la journée) : le type ne peut plus contredire le chiffre.
Vérifié le 28/12 sur les archives (76 dates de 2026, 209 stations ; 47 dates froides, 161 stations de montagne ; branches agent-ens133*), jours 6 à 10 :
journées justes 69 -> 74 %, fausses alertes 47 -> 39 %, erreur de température 2,4 -> 2,3 °C, pluie à 2 °C ou plus de ses modèles 17 % -> ~0 ; neige vue
en neige 41 -> 67 %, erreurs franches pluie / neige 11,5 -> 4,5 %. La neige des modèles eux-mêmes (sf, CSNOW) sous-estime la neige au lieu : pas utilisée.
Fichier absent, trop vieux ou illisible : rien ne change (mélange des modèles et glissement GEFS, comme avant). ENS133=0 : coupé."""
import datetime as dt, io, os, warnings
import numpy as np
SEC, PJ, PC1, PC2, MARGE, GR = .3, .5, .5, .5, 1., .0065
FONDU = (.4, .6, .8, 1.)     # part des 133 scénarios aux 4 premières tranches de 6 h
DEBUT = 114                  # h après le run d'IFS : premier 0 h UTC à partir de là (ICON s'arrête à 120 h, ARPEGE à 102 h)
RETARD_H = 30                # au plus : âge du run des scénarios par rapport à celui d'IFS
DECAL = (-3., -2., -1., 0., 1., 2., 3.)   # °C : part de neige calculée aussi pour un lieu plus froid ou plus doux, pour suivre la température affichée
HUM = 92.                    # humidité (%) sous la pluie, pour le thermomètre mouillé des scénarios
UTC = dt.timezone.utc
def tw_stull(T, H):
    H = np.clip(H, 5, 100); return T * np.arctan(.151977 * np.sqrt(H + 8.313659)) + np.arctan(T + H) - np.arctan(H - 1.676331) + .00391838 * H ** 1.5 * np.arctan(.023101 * H) - 4.686035
def part_neige(T): return np.interp(tw_stull(T, HUM), (.2, .8, 1.2, 2.), (1., .75, .3, 0.))

def charge(RI, urls=None, S=None):
    """jours133.npz (branche modeles, outils/cartes_ensembles.py) ou None."""
    import requests
    if os.environ.get('ENS133', '1') == '0': print('133 scénarios : coupés (ENS133=0)', flush=True); return None
    if urls is None: urls = [(os.environ.get('ENS_UNION_URL') or f"https://raw.githubusercontent.com/{os.environ.get('GITHUB_REPOSITORY') or 'raphaelrezvanpour/meteo'}/modeles/ens/") + 'jours133.npz', 'https://raw.githubusercontent.com/raphaelrezvanpour/meteo/agent-ens133-donnees/jours133.npz']
    for u in urls:
        for essai in range(3):
            try:
                r = (S or requests).get(u, timeout=60)
                if r.status_code == 404: break
                if r.status_code != 200: continue
                z = np.load(io.BytesIO(r.content)); d = {k: z[k] for k in ('ech', 't', 'p', 'fam', 'relief', 'relief_fam', 'grille')}; d['run'] = dt.datetime.fromisoformat(str(z['run']).replace('Z', '+00:00'))
                age = (RI - d['run']).total_seconds() / 3600
                if age > RETARD_H: print('133 scénarios trop vieux (', d['run'], ') : mélange d\'avant', flush=True); return None
                if d['t'].shape[0] < 80: print('133 scénarios : seulement', d['t'].shape[0], ', mélange d\'avant', flush=True); return None
                return d
            except Exception as e: err = repr(e)[:150]; print('133 scénarios : lecture impossible', err, flush=True)
    print('133 scénarios absents : mélange d\'avant', flush=True); return None

def tranches(T, P, vj, bloc_jour):
    """Un lot de points. T, P : [scénario][tranche][point] (température au lieu à la fin de la tranche, pluie) ; bloc_jour : numéro de jour UTC de chaque tranche ;
    vj : jours complets (4 tranches). Renvoie pl (pluvieuse), ps (part), q (mm)."""
    hum = P >= SEC; ok = np.isfinite(P).sum(0); ps = hum.sum(0) / np.maximum(ok, 1); pl = ps >= PC2
    for j in set(bloc_jour):
        ks = np.where(bloc_jour == j)[0]
        if j not in vj: continue
        J = (np.nansum(P[:, ks], 1) >= 1).mean(0) >= PJ; s = ps[ks]; x = s >= PC1
        x |= (s == s.max(0)) & ~x.any(0); pl[ks] = np.where(J[None], x, pl[ks])
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', RuntimeWarning); q = np.nan_to_num(np.nanmedian(np.where(hum, P, np.nan), 0))
    return pl, ps, np.where(pl, np.maximum(q, SEC), 0.)

def calcule(Z, RI, pas, T2, P2, la, lo, zA, zL=None, forme=None, lot=1500):
    """T2, P2 (pas x points, T à l'altitude zA, pluie du pas) -> (T2, P2, info). info : k0 (premier pas repris), j -> pour chaque pas repris : pq (%) et pn (%, NaN si sec
    pour tous ; à l'altitude zL des lieux, sinon zA) de l'eau tombée DANS ce pas. None si rien à reprendre."""
    pas = np.asarray(pas, int); n = len(la); du = np.diff(np.r_[0, pas]); E = Z['run']; dec = int(round((RI - E).total_seconds() / 3600))
    h0 = next(h for h in range(DEBUT, DEBUT + 24) if (RI + dt.timedelta(hours=h)).hour == 0)
    ech = {int(s) - dec: i for i, s in enumerate(Z['ech'])}   # échéance comptée depuis RI -> rang
    fins = [h for h in range(h0 + 6, int(pas[-1]) + 1, 6) if h in ech and h - 6 in ech]
    # suite sans trou, et chaque fin de tranche doit être un pas des jours
    ok = []
    for h in fins:
        if h not in pas or (ok and h != ok[-1] + 6): break
        ok.append(h)
    if len(ok) < 4 or ok[0] != h0 + 6: return None
    fins = np.array(ok); K = len(fins); a0, o0, dg, ny, nx = Z['grille']; ny, nx = int(ny), int(nx)
    bj = np.array([(RI + dt.timedelta(hours=int(h) - 1)).date().toordinal() for h in fins]); vj = {j for j in set(bj) if (bj == j).sum() == 4}
    fi = np.clip((a0 - np.asarray(la, 'f8')) / dg, 0, ny - 1.001); fj = np.clip((np.asarray(lo, 'f8') - o0) / dg, 0, nx - 1.001); i, j = fi.astype(int), fj.astype(int); a, b = (fi - i).astype('f4'), (fj - j).astype('f4')
    C = [((1 - a) * (1 - b), i, j), ((1 - a) * b, i, j + 1), (a * (1 - b), i + 1, j), (a * b, i + 1, j + 1)]
    r_ = np.array([ech[int(h)] for h in np.r_[fins[0] - 6, fins]]); MQ = -32768
    lit = lambda X: np.where(X == MQ, np.nan, X / 10.).astype('f4'); TG, PG = lit(Z['t'][:, r_]), lit(Z['p'][:, r_[1:]])
    ff = [str(x) for x in Z['relief_fam']]; fam = np.array([ff.index(str(x)) for x in Z['fam']]); zA = np.asarray(zA, 'f8'); zl = zA if zL is None else np.where(np.isfinite(zL), zL, zA)
    TN, PS, Q, PN = np.zeros((K, n), 'f4'), np.zeros((K, n), 'f4'), np.zeros((K, n), 'f4'), np.full((len(DECAL), K, n), np.nan, 'f4'); TH = np.full((K, n), np.nan, 'f4'); PL = np.zeros((K, n), bool)
    for c0 in range(0, n, lot):
        s = slice(c0, min(n, c0 + lot)); pt = lambda G: sum(w[s] * G[..., y[s], x[s]] for w, y, x in C)
        zm = np.stack([pt(np.asarray(Z['relief'][f], 'f4')) for f in range(len(ff))])[fam]   # relief de chaque scénario au point
        t = pt(TG); p = pt(PG); tA = t + (GR * (zm - zA[None, s])).astype('f4')[:, None]
        pl, ps, q = tranches(tA[:, 1:], p, vj, bj); hum = p >= SEC
        with np.errstate(all='ignore'):
            with warnings.catch_warnings():
                warnings.simplefilter('ignore', RuntimeWarning)
                m = np.nanmean(tA[:, 1:], 0); g = np.where(pl, np.nanmean(np.where(hum, tA[:, 1:], np.nan), 0), np.nanmean(np.where(~hum, tA[:, 1:], np.nan), 0))
                e = np.nan_to_num(g - m); TN[:, s] = m + np.sign(e) * np.maximum(0, np.abs(e) - MARGE)
                tl = (t[:, :-1] + t[:, 1:]) / 2 + (GR * (zm - zl[None, s])).astype('f4')[:, None]; eau = np.where(hum, p, 0); se = np.maximum(np.nansum(eau, 0), 1e-9); TH[:, s] = np.where(hum.any(0), np.nansum(eau * np.nan_to_num(tl), 0) / se, np.nan)
                for q_, dc in enumerate(DECAL): PN[q_][:, s] = np.where(hum.any(0), np.nansum(eau * part_neige(tl + dc), 0) / se, np.nan)
        PL[:, s], PS[:, s], Q[:, s] = pl, ps, q
    T2, P2 = np.array(T2, 'f8'), np.array(P2, 'f8'); ip = {int(h): k for k, h in enumerate(pas)}; W = np.ones(K); W[:4] = FONDU
    bon = np.isfinite(TN); D = np.where(bon, (TN - T2[[ip[int(h)] for h in fins]]) * W[:, None], 0.)   # écart à la prévision d'avant, à chaque fin de tranche
    info = dict(pas=[], pq={}, pn=PN, th=TH, fins=fins, zl=zl, zA=zA, run=E, h0=h0, fin=int(fins[-1]), pluvieux=PL)
    for k, h in enumerate(pas):
        if h <= h0 or h > fins[-1]: continue
        r = np.searchsorted(fins, h); av = D[r - 1] if r else np.zeros(n); x = (h - (fins[r] - 6)) / 6; T2[k] += av + (D[r] - av) * x
        d = [q_ for q_ in range(len(pas)) if fins[r] - 6 < pas[q_] <= fins[r]]   # pas de cette tranche (deux de 3 h, ou un de 6 h)
        if len(d) == 1: p = Q[r]
        else:   # partagée comme la moyenne des modèles la partage (moitié-moitié s'ils sont secs)
            F = np.nan_to_num(np.asarray(forme if forme is not None else P2, 'f8')[d]); so = F.sum(0); p = Q[r] * np.where(so >= .1, F[d.index(k)] / np.maximum(so, 1e-9), du[k] / 6.)
        info['pas'].append(int(h)); info['_q'] = info.get('_q', {}); info['_q'][k] = p; info['pq'][int(h)] = np.rint(100 * PS[r])
    for k, p in info.pop('_q').items(): P2[k] = p
    return T2, P2, info

def finit(jours, info, iL=None):
    """À la fin du mélange (pas de 3 h compris) : risque (pq) et part de neige (pn) des scénarios dans les pas repris, nuages au moins à 75 % quand il pleut.
    pn est rangée au DÉBUT du pas (le site lit pn[i] pour l'eau de l'échéance i à i + 1) ; pq à la FIN, comme tp."""
    from modeles import partage
    P = list(map(int, jours['pas'])); n = len(jours['t']); fins = info['fins']; ks = [k for k, h in enumerate(P) if info['h0'] < h <= info['fin'] and k]; nb = 0
    m = np.arange(n) if iL is None else np.asarray(iL); num = lambda k_: np.array([[np.nan if x is None else x for x in r] for r in jours[k_]], 'f4')
    TP, CC = np.array(jours['tp'], 'f8'), num('c'); T = num('t') + (GR * np.nan_to_num(np.clip(info['zA'] - info['zl'], -800, 800))).astype('f4')[:, None]
    if jours.get('dtv') and len(jours['dtv']) == n: T = T + np.nan_to_num(num('dtv'))
    pq, pn, cc = {}, {}, {}
    for k in ks:
        r = int(np.searchsorted(fins, P[k])); pq[k] = info['pq'][int(fins[r])]
        d = np.nan_to_num((T[:, k - 1] + T[:, k]) / 2 - info['th'][r]); x = np.clip((d - DECAL[0]) / (DECAL[1] - DECAL[0]), 0, len(DECAL) - 1.001); q = x.astype(int); j = np.arange(n)
        pn[k] = np.rint(100 * ((1 - (x - q)) * info['pn'][q, r, j] + (x - q) * info['pn'][q + 1, r, j]))
        cc[k] = (TP[:, k] - TP[:, k - 1] >= .2) & (CC[:, k] < 75); nb += int(cc[k].sum())
    PQ, C2 = [list(r) for r in jours['pq']], [list(r) for r in jours['c']]
    for k in ks:
        for i in range(n): PQ[i][k] = partage(int(pq[k][i]))
        for i in np.where(cc[k])[0]: C2[i][k] = partage(75)
    if jours.get('pn'):
        PN = [list(r) for r in jours['pn']]
        for k in ks:
            for i in m[np.isfinite(pn[k][m])]: PN[i][k - 1] = partage(int(pn[k][i]))
        jours['pn'] = PN
    jours['pq'], jours['c'] = PQ, C2
    return nb
