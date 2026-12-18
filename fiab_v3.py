"""Fiabilité « v3 » d'un jour : fondée sur l'IMPACT pour la personne, pas sur des rapports (critique de Raph du 17/12/2026).

Principe : on compare ce que voient les modèles (ou les versions des ensembles) en catégories ressenties et en écarts absolus, puis on donne
trois niveaux (fiable, moyenne, incertaine) et UNE phrase qui dit pourquoi. Pas de pourcentage affiché tant qu'il ne veut pas dire « juste X fois
sur 10 dans des cas semblables » (voir outils/fiab_v3_cale.py, qui le mesure sur les jours archivés).

Échelle continue de la pluie (et de la neige, en cm) : indice ip(mm) = 0 sec, 1 quelques gouttes, 2 faible, 3 modérée, 4 forte, linéaire entre les
milieux des catégories (0 ; 0,5 ; 2,5 ; 9 ; 25 mm). Limites des catégories : 0,2 / 1 / 5 / 15 mm. Pas d'effet de seuil : 0,9 et 1,1 mm sont voisins
(0,1 d'écart), 0,4 et 0,8 mm aussi (0,35), alors que 5 et 20 mm sont loin (1,3) et « quelques gouttes contre 15 mm » très loin (2,4).

Ce qui compte (écart entre le plus haut et le plus bas des modèles ; pour les ensembles, écart entre les versions du bas et du haut, voir ens_brut) :
  - pluie : écart d'indice ip (moyenne dès 1,3 : sec contre 2 mm, 5 contre 20 mm ; incertaine dès 2,0 : sec contre 4 mm, gouttes contre 15 mm) ;
  - heures : seulement si au moins deux modèles voient 1 mm ; part de la pluie qui tombe à plus de 2 h de celle des autres (un décalage d'une
    heure ne compte pas) ; au plus « moyenne » (le temps du jour est le même, seule l'heure change) ;
  - neige (cm, avec la même règle que notre prévision : iso 0 et limite pluie-neige de chaque modèle, sa température au village, voir
    modeles.type_precip ; la pluie et neige mêlées compte 0 cm, comme sur le site) : même échelle que la pluie, dès qu'un modèle voit 1 cm ;
    un modèle qui voit surtout de la pluie et neige mêlées (me, au moins 1 mm et la moitié de son eau) compte du côté de la pluie dans la part de
    neige (0 cm au sol, comme sur le site), mais la phrase le dit (« pluie et neige mêlées pour ICON ») au lieu de « pluie » ; « pluie ou neige selon les modèles » quand tous voient des
    précipitations. Quand les modèles s'accordent sur l'eau et ne se partagent que sur sa forme (critique de Raph du 18/12 : Saint-Pierre-de-
    Chartreuse, dimanche 20, « incertaine » alors que tous voyaient 10 à 16 mm et que notre prévision disait pluie), voir PARTAGE et notes() :
    « incertaine » seulement si les modèles se partagent vraiment (part de neige, pondérée comme la température du mélange, entre 35 et 65 %, ou
    notre prévision du côté de la minorité) ; sinon au plus « moyenne », et « fiable » tant que la minorité voit moins de 1,5 cm ;
  - maxi et mini : écart en °C entre modèles (écart constant de chaque modèle retiré), rien en dessous de 1,5° ;
  - rafales : seulement si un modèle dépasse 60 km/h (indice 0 sous 45, 1 à 60, 2 à 80, 3 à 100, 4 à 120 km/h).
Chaque composante donne une note s (0 à 1 : fiable ; 1 à 2 : moyenne ; 2 et plus : incertaine) ; le jour prend la plus mauvaise, et la phrase
vient de celle-là. Seuils : SEUILS, calés sur les jours archivés (outils/fiab_v3_cale.py ; voir son rapport).
Échéances : J+1 et J+2 (jours « heure par heure ») : AROME, ARPEGE, ICON ; J+3 et J+4 : IFS, ARPEGE, ICON, GFS (mélange des jours ; ICON-CH2 en plus dans sa zone, voir modeles.ICH2_POIDS) ;
J+5 et au-delà : versions de l'ensemble américain GEFS (31) et probabilité de pluie de l'ensemble européen (51 versions).

Au-delà de J+4 (ensembles ; critique de Raph du 18/12 : « incertaine : écart de 7° sur le maxi » un samedi sec pour tous les modèles et 85 % des
scénarios) : l'écart des versions sur la température grandit avec l'échéance pour tous les jours (avec les seuils fixes, 85 à 95 % des points
« incertaine » dès J+7) ; il disait donc l'échéance et faisait croire que le TEMPS était incertain. Désormais :
  - la note du jour vient du temps (pluie, désaccord des deux ensembles) ; la température ne fait au plus que « moyenne », avec des seuils qui
    suivent l'échéance comme l'erreur réelle de notre maxi et de notre mini (ECH_T, mesurée), et la phrase dit sa fourchette (« maxi à ±4° près »,
    que le site écrit « maxi entre 1 et 9° » autour de son maxi) ;
  - au-delà d'une semaine (LOIN) jamais « fiable » : même quand tous les modèles voient un temps sec, la pluie n'est juste que 3 fois sur 4
    (74-76 % à J+8 et J+9, comme une « moyenne » à J+4 : 76 %), contre 81-83 % de J+5 à J+7 (« fiable » à J+4 : 85 %)."""
import numpy as np

# --- échelles
XP, YP = np.array([0, .5, 2.5, 9, 25, 60], 'f8'), np.arange(6, dtype='f8')          # pluie (mm) ou neige (cm) -> indice continu
XV, YV = np.array([45, 60, 80, 100, 120], 'f8'), np.arange(5, dtype='f8')           # rafales (km/h) -> indice continu
CAT_P = (.2, 1, 5, 15)                                                               # limites des catégories de pluie (mm)
NOM_P = ('sec', 'quelques gouttes', 'pluie faible', 'pluie modérée', 'forte pluie')
def ip(x): return np.interp(np.clip(np.asarray(x, 'f8'), 0, None), XP, YP, right=YP[-1])
def iv(x): return np.interp(np.asarray(x, 'f8'), XV, YV, left=0, right=YV[-1])
def cat(x): return np.searchsorted(CAT_P, np.asarray(x, 'f8'), side='right')

# --- seuils de chaque composante : (début de « moyenne », début d'« incertaine ») ; heures : jamais plus que « moyenne »
SEUILS = dict(pluie=(1.3, 2.0), heures=(.5, None), neige=(1.3, 2.0), maxi=(3.0, 5.0), mini=(3.5, 6.0), vent=(1.0, 1.75))
# neige vue par une minorité de modèles alors que les autres voient de la pluie (même quantité d'eau) : la forme de ce qui tombe est un détail
# d'un seul scénario, pas un désaccord du jour. PARTAGE : part de neige (poids des modèles qui voient au moins 1 cm parmi ceux qui voient de l'eau,
# pondérés comme la température du mélange) entre laquelle les modèles se partagent vraiment ; NEIGE_MIN : début de « moyenne » pour une minorité
# (indice ip de 1,5 = 1,5 cm, que le site arrondit à 2 cm ; en dessous, « fiable », la neige est dite dans la phrase), jamais « incertaine ».
# Non calé : aucun jour de l'archive (6 jours heure par heure, du 10 au 17/12) n'a de modèle à 1 cm de neige aux stations ; choix raisonné.
PARTAGE, NEIGE_MIN = (.35, .65), 1.5
NOMS = dict(aro='AROME', arp='ARPEGE', icon='ICON', ch2='ICON-CH2', ifs='IFS', gfs='GFS')
COMPOS = ('pluie', 'heures', 'neige', 'maxi', 'mini', 'vent')
NIVEAUX = ('fiable', 'moyenne', 'incertaine')
DEC = 1.5   # écart de température en dessous duquel rien ne compte (°C)
# ensembles : erreur absolue moyenne du maxi et du mini de notre prévision à J+k, rapportée à J+4 (base rétroactive de 54 stations, 33 runs du
# 10/11 au 15/12 : maxi 1,46 / 1,57 / 2,05 / 2,30 / 2,54 / 2,68 °C, mini 1,49 / 1,68 / 1,95 / 2,11 / 2,38 / 2,70 °C de J+4 à J+9) ; au-delà de J+9,
# prolongée de 0,15 par jour (non mesuré)
ECH_T = (np.array([4, 5, 6, 7, 8, 9], 'f8'), np.array([1., 1.1, 1.35, 1.5, 1.67, 1.82]))
LOIN = 8    # à partir de J+8 (« Au-delà d'une semaine » du site) : au mieux « moyenne »
def fact_t(ech):
    """Facteur des seuils de température des ensembles à l'échéance ech (jours)."""
    x, y = ECH_T; e = float(ech)
    return float(np.interp(e, x, y)) if e <= x[-1] else float(min(y[-1] + .15 * (e - x[-1]), 2.3))

def _note(x, t1, t2):
    """Note 0-3 d'une composante (0-1 fiable, 1-2 moyenne, 2+ incertaine), continue."""
    x = np.nan_to_num(np.asarray(x, 'f8'))
    if t2 is None: return np.minimum(np.interp(x, [0, t1, 2 * t1], [0, 1, 1.99]), 1.99)
    return np.interp(x, [0, t1, t2, 2 * t2 - t1], [0, 1, 2, 3], right=3)

def _proche(mid, dur, tol=2.):
    """Matrice pas x pas : deux pas sont « à la même heure » si leurs milieux sont à moins de tol heures, pas compris (heure : +-2 h ; 3 h : pas voisins)."""
    mid, dur = np.asarray(mid, 'f8'), np.asarray(dur, 'f8')
    return np.abs(mid[:, None] - mid[None, :]) <= tol + np.maximum(dur[:, None], dur[None, :]) / 2 - .5

def brut_modeles(M, mid=None, dur=None, nous=None):
    """Écarts bruts entre modèles, point par point.
    M : liste de modèles, chacun dict(r : pluie du jour (mm), tx, tn (°C, écart constant au mélange déjà retiré), et facultatifs :
        h : pluie de chaque pas (pas x points, mm), cm : neige du jour (cm), cm4 : neige de chaque moment (4 x points, cm), me : eau tombée en pluie
        et neige mêlées (mm), g : rafale maxi (km/h),
        nom : nom du modèle (phrase), w : son poids dans la température du mélange (nombre ou points)). Valeurs NaN = absent.
    mid, dur : milieu (heure locale) et durée (h) de chaque pas de h. nous : dict(cm=neige de notre prévision, même calcul) ou None.
    Renvoie un dict de tableaux (points)."""
    R = np.array([np.asarray(m['r'], 'f8') for m in M]); ok = np.isfinite(R)
    with np.errstate(all='ignore'):
        rmin, rmax = np.nanmin(R, 0), np.nanmax(R, 0)
        TX = np.array([np.asarray(m['tx'], 'f8') for m in M]); TN = np.array([np.asarray(m['tn'], 'f8') for m in M])
        o = dict(n=ok.sum(0), rmin=rmin, rmax=rmax, pluie=ip(rmax) - ip(rmin), nmouil=(R >= 1).sum(0), nsec=(R < .2).sum(0),
                 maxi=np.nanmax(TX, 0) - np.nanmin(TX, 0), mini=np.nanmax(TN, 0) - np.nanmin(TN, 0), txmin=np.nanmin(TX, 0), txmax=np.nanmax(TX, 0),
                 tnmin=np.nanmin(TN, 0), tnmax=np.nanmax(TN, 0))
    n = R.shape[1]
    # heures : part de la pluie d'un modèle qui tombe à plus de 2 h de toute pluie (>= 0,1 mm au pas) d'un autre modèle, entre modèles qui voient 1 mm
    o['heures'] = np.zeros(n); o['heures0'] = np.zeros(n); o['mo'] = None
    if mid is not None and all(m.get('h') is not None for m in M):
        H = np.array([np.clip(np.nan_to_num(np.asarray(m['h'], 'f8')), 0, None) for m in M])   # modèles x pas x points
        P2, P0 = _proche(mid, dur).astype('f8'), _proche(mid, dur, tol=.5).astype('f8')
        vu = (H >= .1).astype('f8'); pres2 = np.einsum('ij,mjp->mip', P2, vu) > 0; pres0 = np.einsum('ij,mjp->mip', P0, vu) > 0
        tot = H.sum(1); mo = R >= 1; acc2 = np.zeros(n); acc0 = np.zeros(n); nb = np.zeros(n)
        for a in range(len(M)):
            for b in range(len(M)):
                if a == b: continue
                w = mo[a] & mo[b]
                with np.errstate(all='ignore'):
                    f2 = (H[a] * pres2[b]).sum(0) / np.maximum(tot[a], 1e-9); f0 = (H[a] * pres0[b]).sum(0) / np.maximum(tot[a], 1e-9)
                acc2 += np.where(w, 1 - f2, 0); acc0 += np.where(w, 1 - f0, 0); nb += w
        o['heures'] = np.where(nb > 0, acc2 / np.maximum(nb, 1), 0); o['heures0'] = np.where(nb > 0, acc0 / np.maximum(nb, 1), 0)
        # pluie de chaque moment (nuit, matin, après-midi, soir), moyenne des modèles : pour la phrase
        q = np.clip((np.asarray(mid, 'f8') // 6).astype(int), 0, 3); M4 = np.array([H[:, q == k].sum(1) for k in range(4)])   # 4 x modèles x points
        # moyenne des modèles qui ont une valeur à ce point (ICON-CH2 n'existe que sur une partie des points ; les autres partout : même chose qu'avant)
        o['mo'] = (M4 * ok[None]).sum(1) / np.maximum(ok.sum(0), 1)[None]; o['mom'] = np.where(mo, M4.argmax(0), -1)   # moment le plus arrosé de chaque modèle qui voit 1 mm (-1 sinon)
    # neige (cm) : dès qu'un modèle voit 1 cm
    if all(m.get('cm') is not None for m in M):
        CM = np.array([np.asarray(m['cm'], 'f8') for m in M])
        with np.errstate(all='ignore'): cmin, cmax = np.nanmin(CM, 0), np.nanmax(CM, 0)
        o.update(neige=np.where(cmax >= 1, ip(cmax) - ip(cmin), 0), cmmin=cmin, cmmax=cmax)
        # pluie ou neige : modèles qui voient au moins 1 cm (qn : un bit par modèle, dans l'ordre de M, noms dans « noms ») contre ceux qui voient
        # 1 mm d'eau ou plus et moins de 1 cm ; part de neige pondérée comme la température du mélange (w) ; moments de la neige de ces modèles
        ME = np.array([np.broadcast_to(np.nan_to_num(np.asarray(m.get('me', 0.), 'f8')), (n,)) for m in M])
        sn = np.nan_to_num(CM) >= 1; mel = ~sn & (ME >= 1) & (ME >= .5 * np.nan_to_num(R)) & np.isfinite(CM); pl = (np.nan_to_num(R) >= 1) & ~sn & ~mel & np.isfinite(CM)
        W = np.array([np.broadcast_to(np.asarray(m.get('w', 1.), 'f8'), (n,)) for m in M]); W = np.where(ok & np.isfinite(CM), np.nan_to_num(W), 0)
        with np.errstate(all='ignore'): pn = (W * sn).sum(0) / (W * (sn | pl | mel)).sum(0)   # mêlée : pas de neige au sol (0 cm), du côté de la pluie
        bit = (1 << np.arange(len(M)))[:, None]; o.update(nneige=sn.sum(0), npl=pl.sum(0), nmel=mel.sum(0), pneige=pn, qn=(sn * bit).sum(0), qpl=(pl * bit).sum(0), qme=(mel * bit).sum(0))
        o['noms'] = [m.get('nom') or f'modèle {i + 1}' for i, m in enumerate(M)]
        if all(m.get('cm4') is not None for m in M):
            C4 = np.array([np.nan_to_num(np.asarray(m['cm4'], 'f8')) for m in M])   # modèles x 4 x points
            o['mon'] = (C4 * sn[:, None]).sum(0)   # neige de chaque moment, modèles qui voient la neige
        o['cmnous'] = np.broadcast_to(np.asarray(nous['cm'], 'f8'), (n,)).copy() if nous is not None and nous.get('cm') is not None else np.full(n, np.nan)
    else: o.update(neige=np.zeros(n), cmmin=np.full(n, np.nan), cmmax=np.full(n, np.nan))
    if all(m.get('g') is not None for m in M):
        G = np.array([np.asarray(m['g'], 'f8') for m in M])
        with np.errstate(all='ignore'): gmin, gmax = np.nanmin(G, 0), np.nanmax(G, 0)
        o.update(vent=np.where(gmax >= 60, iv(gmax) - iv(gmin), 0), gmin=gmin, gmax=gmax)
    else: o.update(vent=np.zeros(n), gmin=np.full(n, np.nan), gmax=np.full(n, np.nan))
    o['ens'] = False
    return o

def ens_brut(Q, pe=None, pa=None, ech=None):
    """Mêmes écarts pour les ensembles (J+5 et au-delà), d'après les quantiles des versions GEFS au point.
    Q : dict rr, tx, tn -> tableau (4 x points) des quantiles 10, 25, 75, 90 %. Écart retenu : moyenne de l'écart 10-90 % et de l'écart 25-75 %,
    soit environ 2 écarts types : c'est l'écart attendu entre le plus haut et le plus bas de 3 ou 4 modèles tirés au hasard dans la même
    incertitude (2 écarts types en moyenne pour 4 tirages), ce qui garde les mêmes seuils qu'entre modèles.
    pe, pa : probabilité d'au moins 1 mm des ensembles européen et américain : s'ils se contredisent (écart de 0,4 ou plus), « moyenne » au moins.
    ech : échéance du jour (J+ech) : seuils de température (fact_t) et « jamais fiable » au-delà d'une semaine (LOIN)."""
    rr, tx, tn = (np.asarray(Q[k], 'f8') for k in ('rr', 'tx', 'tn'))
    sp = lambda X, f=lambda v: v: ((f(X[3]) - f(X[0])) + (f(X[2]) - f(X[1]))) / 2
    n = rr.shape[1]
    # bornes de la phrase (rmin, rmax) : environ 17 et 83 % des versions, comme la note
    o = dict(n=np.full(n, 31), rmin=(rr[0] + rr[1]) / 2, rmax=(rr[2] + rr[3]) / 2, pluie=sp(rr, ip),
             maxi=sp(tx), mini=sp(tn), txmin=tx[0], txmax=tx[3], tnmin=tn[0], tnmax=tn[3],
             heures=np.zeros(n), heures0=np.zeros(n), mo=None, neige=np.zeros(n), cmmin=np.full(n, np.nan), cmmax=np.full(n, np.nan),
             vent=np.zeros(n), gmin=np.full(n, np.nan), gmax=np.full(n, np.nan), nmouil=(rr >= 1).sum(0), nsec=(rr < .2).sum(0), ens=True, ech=ech)
    if pe is not None and pa is not None:
        d = np.abs(np.asarray(pe, 'f8') - np.asarray(pa, 'f8')); o['contra'] = np.where(np.isfinite(d), d, 0)
    return o

def minorite(o):
    """Points où les modèles voient la même eau mais pas sous la même forme, sans se partager vraiment : quelques modèles voient de la neige (au moins
    1 cm), les autres de la pluie (1 mm ou plus), la part de neige (pondérée) est hors de PARTAGE, et notre prévision est du côté de la majorité
    (inconnue : on suit la part pondérée, qui est ce que suit la température du mélange). Ex. Saint-Pierre-de-Chartreuse, dimanche 20 : un modèle
    sur cinq voit de la neige, notre prévision de la pluie."""
    ns, npl = np.asarray(o['nneige']), np.asarray(o['npl']) + np.asarray(o.get('nmel', 0)); p = np.nan_to_num(np.asarray(o['pneige'], 'f8'), nan=.5)   # mêlée : l'autre camp
    cn = np.asarray(o.get('cmnous', np.full(ns.shape, np.nan)), 'f8')
    avec = (p < PARTAGE[0]) & ~(cn >= 1) | (p > PARTAGE[1]) & ~(cn < 1)   # notre prévision (NaN : inconnue) n'est pas du côté de la minorité
    return (ns >= 1) & (npl >= 1) & avec

def notes(o, S=None):
    """Notes des composantes (dict), note du jour (la plus mauvaise), niveau (0 fiable, 1 moyenne, 2 incertaine), composante qui décide.
    Ensembles (o['ens']) : seuils de température multipliés par fact_t(échéance), température au plus « moyenne » ; au-delà d'une semaine,
    « loin » (1,0) : au mieux « moyenne »."""
    S = S or SEUILS; N = {}; ech = o.get('ech') if o.get('ens') else None
    for k in COMPOS:
        x, t = o[k], S[k]
        if k in ('maxi', 'mini'):
            x = np.maximum(0, np.nan_to_num(x))   # les seuils comptent déjà la marge de 1,5°
            if ech is not None: f = fact_t(ech); t = (t[0] * f, t[1] * f)
        if k == 'heures': x = np.where(o['nmouil'] >= 2, x, 0)
        N[k] = _note(x, *t)
        if o.get('ens') and k in ('maxi', 'mini'): N[k] = np.minimum(N[k], 1.99)   # la température seule ne rend jamais le jour « incertain »
        if k == 'neige' and 'nneige' in o:   # pluie ou neige selon les modèles : seulement « incertaine » si les modèles se partagent vraiment
            N[k] = np.where(minorite(o), np.minimum(_note(x, NEIGE_MIN, None), 1.99), N[k])
    if 'contra' in o: N['contra'] = np.where(o['contra'] >= .4, 1.5, 0.)
    if ech is not None and ech >= LOIN: N['loin'] = np.full(len(np.asarray(o['pluie'])), 1.)
    A = np.array([N[k] for k in N]); s = A.max(0); i = A.argmax(0)
    nv = np.where(s >= 2, 2, np.where(s >= 1, 1, 0))
    return N, s, nv, np.array(list(N))[i]

# --- phrase (une, courte, concrète)
MOM = ('la nuit', 'le matin', 'l’après-midi', 'le soir')
def _mm(v):
    v = float(v)
    return '0' if v < .05 else (f'{v:.1f}'.replace('.', ',').replace(',0', '') if v < 10 else str(int(round(v))))
def _de(a, b, u):
    a, b = _mm(a), _mm(b)
    return f'{a}\u00a0{u}' if a == b else f'{a} à {b}\u00a0{u}'
def _bas(v):
    return 'un temps sec' if v < .2 else 'quelques gouttes' if v < 1 else f'{_mm(v)}\u00a0mm'
def _moment(mo):
    if mo is None or not np.isfinite(mo).all() or mo.sum() <= 0: return ''
    f = mo / mo.sum(); k = [i for i in range(4) if f[i] >= .25]
    if len(k) >= 3: return ' toute la journée'
    if len(k) == 2 and k[1] - k[0] == 1: return f' {MOM[k[0]]} et {MOM[k[1]]}'
    return f' {MOM[int(np.argmax(f))]}'
def _moment_n(mon):
    """Moments de la neige (mon : neige de chaque moment, modèles qui la voient) : ceux où elle fait au moins 1 cm (sinon le plus enneigé), comme la
    phrase et les cases lavande de la fenêtre Scénarios (s2MomN) ; trois moments ou plus : « toute la journée »."""
    if mon is None or not np.isfinite(mon).all() or mon.sum() <= 0: return ''
    k = [i for i in range(4) if mon[i] >= 1] or [int(np.argmax(mon))]
    return ' toute la journée' if len(k) >= 3 else ' ' + ' et '.join(MOM[i] for i in k)
def pire(a, b, fin):
    """Jour « heure par heure » qu'AROME ne couvre que jusqu'à fin (heure locale) : a = écarts sur ses heures (AROME, ARPEGE, ICON), b = écarts sur la
    fin de la journée, que notre prévision prend au mélange des jours (IFS, ARPEGE, ICON, GFS). Par point, b seulement s'il donne un niveau plus mauvais
    (avant le 18/12 : fin de journée jamais comparée ; « Fiable : seule la quantité varie (3 à 9,7 mm) » à côté de nos 21 mm, dont 15 le soir).
    fj = 1 où b décide (phrase « Après fin h, … »), fin gardée pour la phrase."""
    nva, nvb = notes(a)[2], notes(b)[2]; m = nvb > nva; o = {}
    for k in set(a) | set(b):
        x, y = a.get(k), b.get(k)
        if isinstance(x, np.ndarray) and isinstance(y, np.ndarray) and x.shape == y.shape: o[k] = np.where(m, y, x)
        else: o[k] = x if x is not None else y
    o['fj'] = m.astype('i1'); o['fin'] = int(fin)
    if b.get('noms'): o['nomsf'] = b['noms']   # modèles de la fin de journée (bits qn, qpl des points où elle décide)
    return o

def _phrase_fin(o, N, j, dec):
    """Fin de journée (après o['fin'] h) plus incertaine que les heures d'AROME : sans chiffres (ceux de ces modèles ne sont montrés nulle part)."""
    g = lambda k: float(o[k][j]) if o.get(k) is not None else float('nan'); a = f'Après {o["fin"]}\u00a0h, '
    if dec == 'heures': return a + 'les modèles ne voient pas la pluie aux mêmes heures.'
    if dec == 'neige':
        t = _neige_partage(o, j, float(N[dec][j]), noms=o.get('nomsf'))
        if t: return a + t[0].lower() + t[1:]
        return a + ('pluie ou neige selon les modèles.' if g('nmouil') >= g('n') and g('rmin') >= 1 else 'les modèles hésitent sur la quantité de neige.')
    if dec == 'vent': return a + 'les modèles hésitent sur la force des rafales.'
    if dec in ('maxi', 'mini'): return a + 'les modèles hésitent sur la température.'
    if g('rmax') < 1: return a + 'les modèles hésitent entre un temps sec et quelques gouttes.'
    return a + ('les modèles hésitent entre un temps sec et de la pluie.' if g('rmin') < .2 else 'les modèles hésitent sur la quantité de pluie.')

def phrase(o, N, j, dec):
    """Phrase du point j ; dec : composante qui décide (ou celle de la note la plus haute). Jour qu'AROME ne couvre pas en entier (o['fin']) : phrase
    « Après fin h, … » si la fin de journée décide (pire) ; sinon la phrase des heures d'AROME, que le site fait commencer par « Jusqu'à fin h, »."""
    if o.get('fj') is not None and o['fj'][j]: return _phrase_fin(o, N, j, dec)
    return _phrase(o, N, j, dec)

def _phrase(o, N, j, dec):
    g = lambda k: float(o[k][j]) if o.get(k) is not None else float('nan')
    qui = 'les scénarios' if o['ens'] else 'les modèles'; Qui = qui.capitalize(); tous = 'presque tous les scénarios' if o['ens'] else 'tous les modèles'
    s = float(N[dec][j]); rmin, rmax = g('rmin'), g('rmax')
    mo = o['mo'][:, j] if o.get('mo') is not None else None
    if s >= 1:
        if dec == 'pluie':
            if rmax < 1: return f'{Qui} hésitent entre un temps sec et quelques gouttes.'
            u = '\u00a0mm d’eau' if o['ens'] or g('cmmax') >= 1 else '\u00a0mm'   # ensembles (pas de type de précipitation) ou jour de neige : de l'eau, pluie ou neige
            return f'{Qui} hésitent entre {_mm(rmin)} et {_mm(rmax)}{u}.' if rmin >= 1 else f'{Qui} hésitent entre {_bas(rmin)} et {_mm(rmax)}{u}.'
        if dec == 'heures':
            q = sorted(set(int(x) for x in o['mom'][:, j] if x >= 0)) if o.get('mom') is not None else []
            return f'Pluie pour {tous}, mais pas aux mêmes heures ({" ou ".join(MOM[x] for x in q)} selon les modèles).' if len(q) >= 2 else f'Pluie pour {tous}, mais pas aux mêmes heures.'
        if dec == 'neige':
            a, b = int(round(g('cmmin'))), int(round(g('cmmax')))
            t = _neige_partage(o, j, s)
            if t: return t
            if a >= 1: return f'{Qui} hésitent entre {a} et {b}\u00a0cm de neige.'
            if g('nmouil') >= g('n') and rmin >= 1: return f'Pluie ou neige selon {qui} (jusqu’à {b}\u00a0cm).'
            return f'{Qui} hésitent entre pas de neige et {b}\u00a0cm.'
        if o['ens'] and dec in ('maxi', 'mini', 'loin'): return _phrase_ens(o, N, j, dec)
        if dec == 'maxi': return f'Écart de {int(round(g("maxi")))}° sur le maxi selon {qui}.'
        if dec == 'mini': return f'Écart de {int(round(g("mini")))}° sur le mini selon {qui}.'
        if dec == 'vent': return f'Rafales de {int(round(g("gmin") / 5) * 5)} à {int(round(g("gmax") / 5) * 5)}\u00a0km/h selon {qui}.'
        if dec == 'contra': return 'Les ensembles européen et américain se contredisent sur la pluie.'
    # fiable : ce sur quoi tous s'accordent (et, si une minorité voit un peu de neige, qui et combien : le tableau de la fenêtre Scénarios la montre)
    t = _fiable(o, N, j, dec)
    pn = _neige_peu(o, j)
    return t if not pn else t[:-1] + pn + '.'

def _fiable(o, N, j, dec):
    g = lambda k: float(o[k][j]) if o.get(k) is not None else float('nan')
    tous = 'presque tous les scénarios' if o['ens'] else 'tous les modèles'; rmin, rmax = g('rmin'), g('rmax')
    if not o['ens'] and np.isfinite(g('cmmin')) and g('cmmin') >= 1 and rmin >= 1:   # neige pour tous (avant : « Pluie pour tous les modèles »)
        a, b = int(round(g('cmmin'))), int(round(g('cmmax')))
        return f'Neige pour {tous} ({a}\u00a0cm).' if a == b else f'Neige pour {tous} ({a} à {b}\u00a0cm).'
    base = _base(o, j)
    if base is None:   # pluie pour tous
        base = f'Pluie pour {tous}'
        # sans le moment : il venait de la moyenne des modèles et pouvait contredire la phrase du jour (« averses du matin au soir » / « pluie le soir »)
        d = ip(rmax) - ip(rmin)
        if d >= 1 or rmax - rmin >= 5: base += f' ; seule la quantité varie ({_de(rmin, rmax, "mm")})'
        elif d >= .3: base += f' ; seule la quantité varie un peu ({_de(rmin, rmax, "mm")})'
        else: base += f' ({_de(rmin, rmax, "mm")})'
        return _phrase_ens(o, N, j, dec, base) if o['ens'] else base + '.'
    if o['ens']: return _phrase_ens(o, N, j, dec, base)
    if not o['ens'] and g('nmouil') >= 2 and g('heures0') >= .3 and g('heures') < .2: return f'Tous voient le même temps, à une heure près.'
    if max(g('maxi'), g('mini')) >= 2.5: return base + f', à {int(round(max(g("maxi"), g("mini"))))}° près.'
    return base + '.'

def _qui(noms, q):
    """Noms des modèles du masque q (« GFS », « IFS et GFS », « IFS, ICON et GFS »)."""
    L = [nm for i, nm in enumerate(noms) if int(q) >> i & 1]
    return L, (L[0] if len(L) == 1 else ', '.join(L[:-1]) + ' et ' + L[-1]) if L else ''

def _neige_partage(o, j, s, noms=None):
    """Phrase du jour où les modèles voient la même eau mais pas sous la même forme (note s de la neige) : qui voit la neige, combien, quand, et qui
    voit de la pluie. Ex. « Neige possible la nuit selon GFS (jusqu’à 4 cm), pluie pour les autres modèles. » None si ce n'est pas ce cas."""
    noms = noms or o.get('noms')
    if not noms or 'nneige' not in o: return None
    g = lambda k: float(o[k][j])
    nme = int(g('nmel')) if o.get('nmel') is not None else 0
    if int(g('nneige')) < 1 or int(g('npl')) + nme < 1: return None
    qs = _qui(noms, g('qn'))[1]; b = max(1, int(round(g('cmmax'))))
    mom = _moment_n(o['mon'][:, j]) if o.get('mon') is not None else ''
    Lr, qr = _qui(noms, g('qpl')); Lm, qm = _qui(noms, g('qme')) if nme else ([], '')
    autres = 'les autres modèles' if len(Lr) > 1 and not Lm and int(g('nneige')) + len(Lr) == len(noms) else qr   # « les autres » seulement si aucun n'est au sec
    me = f'pluie et neige mêlées pour {qm}' if Lm else ''   # mêlée : jamais appelée « pluie »
    def contre(r, mot='pour'): return ', '.join(x for x in (me, f'pluie {mot} {r}' if Lr else '') if x)
    if s >= 2: return f'Pluie ou neige selon les modèles : neige{mom} pour {qs} (jusqu’à {b}\u00a0cm), {contre(qr)}.'   # partage vrai : les deux camps
    if g('pneige') <= .5: return f'Neige possible{mom} selon {qs} (jusqu’à {b}\u00a0cm), {contre(autres)}.'
    return f'Neige{mom} pour {qs} (jusqu’à {b}\u00a0cm), {contre(qr, "selon")}.'

def _neige_peu(o, j):
    """Jour « fiable » où une minorité voit un peu de neige (moins de 1,5 cm, NEIGE_MIN) : « ; un peu de neige possible la nuit selon GFS (1 cm) »."""
    if 'nneige' not in o or not o.get('noms'): return ''
    g = lambda k: float(o[k][j])
    if int(g('nneige')) < 1 or int(g('npl')) + (int(g('nmel')) if o.get('nmel') is not None else 0) < 1: return ''
    S, qs = _qui(o['noms'], g('qn')); mom = _moment_n(o['mon'][:, j]) if o.get('mon') is not None else ''
    return f' ; un peu de neige possible{mom} selon {qs} ({max(1, int(round(g("cmmax"))))}\u00a0cm)'

def _base(o, j):
    """Début de la phrase « fiable » : ce sur quoi tous s'accordent (None : pluie pour tous, que _phrase complète par la quantité)."""
    g = lambda k: float(o[k][j]); rmin, rmax = g('rmin'), g('rmax')
    qui = 'les scénarios' if o['ens'] else 'les modèles'; tous = 'presque tous les scénarios' if o['ens'] else 'tous les modèles'
    if rmax < .2: return f'Temps sec pour {tous}'
    if rmin >= .5 and rmax >= 1: return None
    if rmax < 1: return f'Tout au plus quelques gouttes selon {qui}'
    return f'Un peu de pluie possible ({_de(rmin, rmax, "mm")}) selon {qui}'

def _phrase_ens(o, N, j, dec, base=None):
    """Ensembles, quand le temps ne fait pas hésiter : ce que voient presque tous les scénarios, la fourchette de température quand elle compte
    (« maxi à ±4° près » : moitié de l'écart des versions, environ un écart type ; le site l'écrit « maxi entre 1 et 9° » autour de son maxi),
    et, au-delà d'une semaine, que cela peut encore changer. Ex. « Temps sec pour presque tous les scénarios, mais maxi à ±4° près. »"""
    if base is None:
        base = _base(o, j)
        if base is None:
            rmin, rmax = float(o['rmin'][j]), float(o['rmax'][j]); d = ip(rmax) - ip(rmin)
            base = 'Pluie pour presque tous les scénarios' + (f' ; seule la quantité varie ({_de(rmin, rmax, "mm")})' if d >= 1 or rmax - rmin >= 5 else
                                                              f' ; seule la quantité varie un peu ({_de(rmin, rmax, "mm")})' if d >= .3 else f' ({_de(rmin, rmax, "mm")})')
    # température : celle qui décide, sinon la plus écartée par rapport à son seuil ; dite dès que sa note dépasse 0,5 (écart de 1,5° à J+5, 2,5° à J+8)
    k = dec if dec in ('maxi', 'mini') else ('maxi' if float(N['maxi'][j]) >= float(N['mini'][j]) else 'mini')
    h = int(float(o[k][j]) / 2 + .5); t = ''
    if float(N[k][j]) >= .5 and h >= 1: t = f'{k} à ±{h}° près'
    loin = 'loin' in N and float(N['loin'][j]) >= 1
    if loin: return base + (f' ({t})' if t else '') + ', mais à plus d’une semaine, cela peut encore changer.'
    if t and float(N[k][j]) >= 1: return base + f', mais {t}.'
    return base + (f' ; {t}.' if t else '.')

def compact(o):
    """Même dict, en float32 et int8 (mémoire de la collecte : tous les points, une dizaine de jours)."""
    c = lambda v: v.astype('f4') if isinstance(v, np.ndarray) and v.dtype.kind == 'f' else v.astype('i1') if isinstance(v, np.ndarray) and v.dtype.kind in 'iub' else v
    return {k: c(v) for k, v in o.items()}
def tranche(o, a, b=None):
    """Écarts bruts des points a:b (ou d'une liste d'indices a), pour écrire un département."""
    n = len(o['pluie']); sel = slice(a, b) if b is not None else a
    return {k: (v[..., sel] if isinstance(v, np.ndarray) and v.ndim and v.shape[-1] == n else v) for k, v in o.items()}

def evalue(o, S=None):
    """Niveau (0, 1, 2), note continue et phrase de chaque point."""
    N, s, nv, dec = notes(o, S)
    return nv, s, [phrase(o, N, j, dec[j]) for j in range(len(s))]
