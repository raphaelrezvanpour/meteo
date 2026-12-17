"""Calibration de la fiabilité v3 (fiab_v3.py) sur les jours mesurés, et comparaison avec l'ancienne note (ensembles) et fiab_aro.
À relancer chaque semaine quand l'archive grossit :
    python3 outils/fiab_v3_base.py <copie de historique> base.npz [cas.json.gz]
    python3 outils/fiab_v3_cale.py base.npz <dossier de sortie> [<copie de historique> [<prev de la branche verification>]]
Écrit taux.json (taux de jours « justes » par niveau et par échéance, avec intervalle à 90 %, et la décision : pourcentage affichable ou non),
courbes.png (taux de réussite réel par tranche de note) et un résumé à l'écran.

Jour « juste » (la prévision affichée, notre mélange, contre la mesure de la station) :
  - pluie : même catégorie (sec < 0,2 ; quelques gouttes 0,2-1 ; faible 1-5 ; modérée 5-15 ; forte > 15 mm), ou catégorie voisine tant que les
    deux restent sous 5 mm (sec / quelques gouttes, quelques gouttes / faible), ou très près d'une limite (écart d'indice ip de 0,5 au plus,
    ex. 4,6 contre 5,4 mm) ;
  - maxi à 2° près ; mini à 2,5° près (le mini dépend plus du lieu exact : creux, inversions).
Un pourcentage n'est déclaré affichable (« juste X fois sur 10 ») que pour un niveau et une échéance qui ont au moins MIN_JOURS jours distincts
et MIN_CAS cas, avec un intervalle à 90 % de moins de ±7 points, et si le taux du niveau « fiable » dépasse d'au moins ECART_MIN points celui des
autres niveaux (sinon le pourcentage ne dit rien de plus que les mots) : une seule semaine de décembre ne dit rien des autres saisons."""
import sys, os, json, glob, collections, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import fiab_v3 as F
MIN_JOURS, MIN_CAS, DEMI_IC, ECART_MIN = 28, 300, 7, 10
B = dict(np.load(sys.argv[1], allow_pickle=True)); OUT = sys.argv[2]; HIST = sys.argv[3] if len(sys.argv) > 3 else None; VER = sys.argv[4] if len(sys.argv) > 4 else None
os.makedirs(OUT, exist_ok=True)
def juste_pluie(p, o):
    cp, co = F.cat(p), F.cat(o)
    return (cp == co) | ((np.abs(cp - co) == 1) & (np.maximum(cp, co) <= 2)) | (np.abs(F.ip(p) - F.ip(o)) <= .5)
def juste(tx, tn, rr, txo, tno, rro, detail=False):
    a, b, c = juste_pluie(rr, rro), np.abs(tx - txo) <= 2, np.abs(tn - tno) <= 2.5
    return (a & b & c, dict(pluie=a, maxi=b, mini=c)) if detail else a & b & c
def wilson(k, n, z=1.645):
    if n == 0: return (np.nan, np.nan)
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return (c - h, c + h)
CMM = lambda t: np.interp(t, [-15, -8, -3, 0, 1], [1.5, 1.25, 1., .75, .6])
# ---------------- J+1 / J+2 : AROME, ARPEGE, ICON heure par heure
h = B['src'] == 'h'; Hh = {k: np.stack(B[k][h]).astype('f8') for k in B if k.endswith(('_t', '_r', '_g')) and k[:3] in ('aro', 'arp', 'ico', 'mix')}
ot, orr = np.stack(B['ot'][h]).astype('f8'), np.stack(B['orr'][h]).astype('f8')
with np.errstate(all='ignore'):
    OBSH = dict(tx=np.nanmax(ot, 1), tn=np.nanmin(ot, 1), rr=np.nansum(orr, 1) * 24 / np.isfinite(orr).sum(1))
    MIXH = dict(tx=np.nanmax(Hh['mix_t'], 1), tn=np.nanmin(Hh['mix_t'], 1), rr=np.nansum(Hh['mix_r'], 1))
JH, CH = juste(MIXH['tx'], MIXH['tn'], MIXH['rr'], OBSH['tx'], OBSH['tn'], OBSH['rr'], detail=True)
mid, dur = np.arange(24) + .5, np.ones(24)
def modeles_h(avec_vent=True):
    M = []
    for m in ('aro', 'arp', 'icon'):
        T, R = Hh[f'{m}_t'], np.clip(np.nan_to_num(Hh[f'{m}_r']), 0, None); off = B[f'off_{m}'][h].astype('f8')
        cm = (R * (T - off[:, None] <= 0) * CMM(T - off[:, None])).sum(1)   # neige : heures à 0 °C ou moins (mélange : comptée en pluie, comme le site)
        with np.errstate(all='ignore'):
            d = dict(r=R.sum(1), tx=np.nanmax(T, 1) - off, tn=np.nanmin(T, 1) - off, h=R.T, cm=cm)
            if avec_vent: g = Hh.get(f'{m}_g'); d['g'] = np.nanmax(g, 1) if g is not None and np.isfinite(g).any() else np.full(len(R), np.nan)
        M.append(d)
    return M
MH = modeles_h(); oH = F.brut_modeles(MH, mid, dur)
kH = B['k'][h].astype(int); lieuH = B['lieu'][h]; runH = B['run'][h]; jourH = B['jour'][h]; staH = B['station'][h]
# fiab_aro (essai du 17/12, non affiché) sur les mêmes cas, valeurs brutes des modèles comme son calage
import importlib.util
FA = None
for p in (os.path.join(os.path.dirname(F.__file__), 'fiab_aro.py'),):
    if os.path.exists(p):
        sp = importlib.util.spec_from_file_location('fiab_aro', p); FA = importlib.util.module_from_spec(sp); sp.loader.exec_module(FA)
if FA:
    with np.errstate(all='ignore'):
        Mb = [dict(r=np.clip(np.nan_to_num(Hh[f'{m}_r']), 0, None).sum(1), tx=np.nanmax(Hh[f'{m}_t'], 1), tn=np.nanmin(Hh[f'{m}_t'], 1),
                   mo=np.array([np.clip(np.nan_to_num(Hh[f'{m}_r']), 0, None)[:, q * 6:(q + 1) * 6].sum(1) for q in range(4)])) for m in ('aro', 'arp', 'icon')]
    ARO = FA.note_modeles(*FA.entrees(Mb), ech=kH)
else: ARO = np.full(h.sum(), np.nan)
# ancienne note (ensembles) archivée : prev/fiab-AAAAMMJJHH.npz (branche historique), mêmes run, station, jour
OLD = np.full(h.sum(), np.nan)
if HIST:
    idx = collections.defaultdict(list)
    for i, (r, s, j) in enumerate(zip(runH, staH, jourH)): idx[(r, j)].append((s, i))
    for f in sorted(glob.glob(f'{HIST}/fiab-*.npz')):
        z = np.load(f); b = os.path.basename(f)[5:15]; run = f'{b[:4]}-{b[4:6]}-{b[6:8]}T{b[8:10]}:00:00Z'
        ids = {str(x): j for j, x in enumerate(z['ids'])}; dates = [str(d) for d in z['dates']]
        for j_, D in enumerate(dates):
            for s, i in idx.get((run, D), []):
                if s in ids and lieuH[i].startswith('s:'): OLD[i] = float(z['f'][j_, ids[s]])
# ---------------- J+3 et au-delà : IFS, ARPEGE, ICON, GFS (valeurs du jour, étude des ensembles)
j = B['src'] == 'j'; kJ = B['k'][j].astype(int)
MJ = [dict(r=B[f'{m}_rr'][j].astype('f8'), tx=B[f'{m}_tx'][j].astype('f8') - B[f'offx_{m}'][j].astype('f8'), tn=B[f'{m}_tn'][j].astype('f8') - B[f'offn_{m}'][j].astype('f8')) for m in ('ifs', 'arp', 'icon', 'gfs')]
for d in MJ:   # modèle absent ce jour-là (ARPEGE au-delà de J+4) : NaN partout, ignoré par les min / max
    bad = ~np.isfinite(d['r']) | ~np.isfinite(d['tx']); d['r'] = np.where(bad, np.nan, d['r']); d['tx'] = np.where(bad, np.nan, d['tx']); d['tn'] = np.where(bad, np.nan, d['tn'])
oJ = F.brut_modeles(MJ)
JJ, CJ = juste(B['mix_tx'][j].astype('f8'), B['mix_tn'][j].astype('f8'), B['mix_rr'][j].astype('f8'), B['tx_o'][j].astype('f8'), B['tn_o'][j].astype('f8'), B['rr_o'][j].astype('f8'), detail=True)
jourJ = B['jour'][j]; okJ = np.array([sum(np.isfinite(d['r'][i]) for d in MJ) >= 3 for i in range(j.sum())])
def tableau(nv, ok, k, jours, etiquette, comp=None):
    """Taux de jours justes par niveau, avec intervalle à 90 % et la décision d'affichage ; comp : taux de chaque partie (pluie, maxi, mini)."""
    R = {}
    for n in range(3):
        sel = nv == n; N = int(sel.sum()); K = int(ok[sel].sum()); a, b = wilson(K, N); nj = len(set(jours[sel]))
        aff = N >= MIN_CAS and nj >= MIN_JOURS and (b - a) / 2 * 100 <= DEMI_IC
        R[F.NIVEAUX[n]] = dict(cas=N, jours=nj, justes=K, taux=round(100 * K / N, 1) if N else None, ic90=[round(100 * a, 1), round(100 * b, 1)] if N else None, affichable=bool(aff),
                               **({f'taux_{c}': (round(100 * float(v[sel].mean()), 1) if N else None) for c, v in comp.items()} if comp else {}))
    print(f'  {etiquette:34s}', '  '.join(f"{n}: {r['cas']:5d} cas, {r['jours']:2d} j, {('%3.0f %%' % r['taux']) if r['taux'] is not None else '  — '} [{'—' if not r['ic90'] else '%.0f-%.0f' % tuple(r['ic90'])}]"
                                         + (f" (pluie {r['taux_pluie']:.0f}, maxi {r['taux_maxi']:.0f}, mini {r['taux_mini']:.0f})" if comp and r['cas'] else '') for n, r in R.items()))
    # un pourcentage n'a de sens que s'il change d'un niveau à l'autre : sinon il ne dit rien du jour (ÉCART_MIN points entre fiable et le reste)
    t = [r['taux'] for r in R.values() if r['taux'] is not None and r['cas'] >= 30]
    if len(t) < 2 or R['fiable']['taux'] is None or R['fiable']['taux'] - min(t[1:] or t) < ECART_MIN:
        for r in R.values():
            if r['affichable']: r['affichable'] = False; r['motif'] = f'taux presque égaux d’un niveau à l’autre (moins de {ECART_MIN} points)'
    return R
RES = dict(fait=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), regle=dict(seuils=F.SEUILS, juste='pluie : bonne catégorie, ou voisine sous 5 mm, ou à 0,5 d’indice près ; maxi ±2° ; mini ±2,5°',
                      min_jours=MIN_JOURS, min_cas=MIN_CAS, demi_ic=DEMI_IC, ecart_min=ECART_MIN), echeances={})
print('Jours « justes » par niveau (v3)')
for k in (1, 2):
    s = kH == k
    if s.sum(): nv, sc, _ = F.evalue({a: (b[..., s] if isinstance(b, np.ndarray) and b.ndim and b.shape[-1] == len(s) else b) for a, b in oH.items()}); RES['echeances'][f'J+{k}'] = dict(source='AROME, ARPEGE, ICON (heure par heure)', **tableau(nv, JH[s], k, jourH[s], f'J+{k} (AROME, ARPEGE, ICON)', {c: v[s] for c, v in CH.items()}))
for k in range(1, 10):
    s = (kJ == k) & okJ
    if s.sum() < 50: continue
    nv, sc, _ = F.evalue({a: (b[..., s] if isinstance(b, np.ndarray) and b.ndim and b.shape[-1] == len(s) else b) for a, b in oJ.items()})
    RES['echeances'][f'J+{k} mélange'] = dict(source='IFS, ARPEGE, ICON, GFS (valeurs du jour, 54 stations, 10/11-16/12)' + ('' if k in (3, 4) else ' — à cette échéance, le site utilise d’autres modèles ou les ensembles : à titre indicatif'),
                                              **tableau(nv, JJ[s], k, jourJ[s], f'J+{k} (IFS, ARPEGE, ICON, GFS)', {c: v[s] for c, v in CJ.items()}))
# ---------------- courbes de fiabilité : taux réel de jours justes par tranche de note
nvH, sH, pH = F.evalue(oH); nvJ, sJ, pJ = F.evalue(oJ)
def courbe(x, ok, bornes):
    o = []
    for a, b in zip(bornes[:-1], bornes[1:]):
        s = (x >= a) & (x < b) & np.isfinite(x)
        if s.sum() >= 15: o.append(((a + b) / 2, 100 * ok[s].mean(), int(s.sum())))
    return o
BV, BP = [0, .25, .5, .75, 1, 1.5, 2, 2.5, 3.01], [15, 40, 50, 60, 70, 75, 80, 85, 90, 97.1]; s34 = okJ & (kJ <= 4) & (kJ >= 3)
Cv = dict(v3_h=courbe(sH, JH, BV), v3_j=courbe(sJ[s34], JJ[s34], BV), aro=courbe(ARO, JH, BP), old=courbe(OLD, JH, BP),
          v3_h_pluie=courbe(sH, CH['pluie'], BV), v3_j_pluie=courbe(sJ[s34], CJ['pluie'][s34], BV), aro_pluie=courbe(ARO, CH['pluie'], BP), old_pluie=courbe(OLD, CH['pluie'], BP))
# ancienne note affichée : branche verification (prev/AAAA-MM-JJ.json : ce que le site affichait, une douzaine de stations, J+1 à J+6)
VV = []
if VER and HIST:
    OB = collections.defaultdict(dict)
    for f in sorted(glob.glob(f'{HIST}/obs/2026*.json.gz')) + glob.glob(f'{HIST}/obs/dernieres.json.gz'):
        for r in json.load(__import__('gzip').open(f)): OB[r['geo_id_insee']][r['validity_time'][:13]] = (r.get('t'), r.get('rr1'))
    from zoneinfo import ZoneInfo
    PZ = ZoneInfo('Europe/Paris')
    for f in sorted(glob.glob(f'{VER}/*.json')):
        P = json.load(open(f)); e = dt.date.fromisoformat(P['emis'])
        for sid, J in P['st'].items():
            for D, v in J.items():
                d0 = dt.date.fromisoformat(D); t0 = dt.datetime(d0.year, d0.month, d0.day, tzinfo=PZ).astimezone(dt.timezone.utc)
                x = [OB[sid].get((t0 + dt.timedelta(hours=q + 1)).strftime('%Y-%m-%dT%H'), (None, None)) for q in range(24)]
                t = [a - 273.15 for a, _ in x if a is not None]; r = [b for _, b in x if b is not None]
                if len(t) < 22 or len(r) < 23 or v.get('fi') is None or v.get('tx') is None: continue
                rr = v.get('rr'); ok = (abs(v['tx'] - max(t)) <= 2) and (abs(v['tn'] - min(t)) <= 2.5) and (rr is None or bool(juste_pluie(np.array(rr), np.array(sum(r) * 24 / len(r)))))
                VV.append(((d0 - e).days, v['fi'], ok, rr is not None))
    VV = np.array(VV, dtype=object)
    if len(VV) >= 50: Cv['old_verif'] = courbe(np.array(VV[:, 1], 'f8'), np.array(VV[:, 2], bool), [15, 40, 50, 60, 70, 75, 80, 85, 90, 97.1])
RES['courbes'] = Cv
# ancien découpage sur les mêmes cas (pour comparer) : ancienne note et fiab_aro en trois classes 75 / 50
def classes(x): return np.where(x >= 75, 0, np.where(x >= 50, 1, 2))
print('Comparaison, J+1 heure par heure :')
s = np.isfinite(OLD); print(f'  cas communs avec l’ancienne note archivée : {int(s.sum())} (jours {sorted(set(jourH[s]))})')
if s.sum():
    cs = {c: v[s] for c, v in CH.items()}
    RES['comparaison_J1'] = dict(cas=int(s.sum()), jours=sorted(set(jourH[s])), ancienne=tableau(classes(OLD[s]), JH[s], 1, jourH[s], 'ancienne note (ensembles)', cs),
                                 fiab_aro=tableau(classes(ARO[s]), JH[s], 1, jourH[s], 'fiab_aro (mêmes cas)', cs), v3=tableau(nvH[s], JH[s], 1, jourH[s], 'v3 (mêmes cas)', cs))
RES['tous_J1_J2'] = dict(fiab_aro=tableau(classes(ARO), JH, 1, jourH, 'fiab_aro (tous J+1, J+2)', CH), v3=tableau(nvH, JH, 1, jourH, 'v3 (tous J+1, J+2)', CH))
if len(VV) >= 50:
    print('Ancienne note telle qu’affichée (branche verification) :')
    RES['ancienne_affichee'] = {f'J+{e}': tableau(classes(np.array(VV[VV[:, 0] == e, 1], 'f8')), np.array(VV[VV[:, 0] == e, 2], bool), e, np.array([str(i) for i in range(int((VV[:, 0] == e).sum()))]), f'J+{e} ancienne affichée') for e in sorted(set(VV[:, 0])) if 1 <= e <= 6}
# composantes qui décident (J+1 / J+2)
N, s_, nv_, dec = F.notes(oH); RES['decide_J1_J2'] = {k: int(((dec == k) & (nv_ > 0)).sum()) for k in N}
print('composantes qui font baisser le niveau (J+1/J+2) :', RES['decide_J1_J2'])
# exemples de phrases
RES['exemples'] = collections.Counter(p for p in pH).most_common(12)
json.dump(RES, open(f'{OUT}/taux.json', 'w'), ensure_ascii=False, indent=1, default=lambda x: x.tolist() if hasattr(x, 'tolist') else str(x))
# figure : taux réel par tranche de note, jour entier (traits pleins) et pluie seule (tirets)
try:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9})
    fig, ax = plt.subplots(1, 2, figsize=(12, 4.6), dpi=120)
    def trace(a, key, lab, c, ls='-'):
        if not Cv.get(key): return
        x, y, n = zip(*Cv[key]); a.plot(x, y, 'o' + ls, color=c, label=lab, ms=4, lw=1.6)
        if ls == '-': [a.annotate(str(k), (p, q), fontsize=6.5, color=c, xytext=(3, -9), textcoords='offset points') for p, q, k in Cv[key]]
    trace(ax[0], 'old', 'Ancienne note (ensembles), J+1 : jour entier', '#5B6478'); trace(ax[0], 'old_pluie', '… pluie seule', '#5B6478', '--')
    trace(ax[0], 'aro', 'Essai fiab_aro, J+1/J+2 : jour entier', '#E9A21C'); trace(ax[0], 'aro_pluie', '… pluie seule', '#E9A21C', '--')
    for v in (50, 75): ax[0].axvline(v, color='#bbb', ls=':', lw=1)
    ax[0].set_xlabel('Pourcentage de fiabilité (ancienne échelle : fiable dès 75 %, incertaine sous 50 %)'); ax[0].set_ylabel('Jours « justes » (%)')
    ax[0].set_title('Anciennes notes'); ax[0].set_ylim(40, 100); ax[0].grid(alpha=.25); ax[0].legend(fontsize=7.5, loc='lower right')
    trace(ax[1], 'v3_h', 'Nouvelle, J+1/J+2 : jour entier', '#2FA866'); trace(ax[1], 'v3_h_pluie', '… pluie seule', '#2FA866', '--')
    trace(ax[1], 'v3_j', 'Nouvelle, J+3/J+4 : jour entier', '#1D6FB8'); trace(ax[1], 'v3_j_pluie', '… pluie seule', '#1D6FB8', '--')
    for v in (1, 2): ax[1].axvline(v, color='#bbb', ls=':', lw=1)
    for x, t, c in ((.5, 'fiable', '#2FA866'), (1.5, 'moyenne', '#B57B0B'), (2.5, 'incertaine', '#D9653B')): ax[1].text(x, 42, t, ha='center', fontsize=9, color=c, weight='bold')
    ax[1].set_xlabel('Note de désaccord (0 = tous d’accord ; 1 et 2 : limites des niveaux)'); ax[1].set_title('Nouvelle fiabilité (impact)'); ax[1].set_ylim(40, 100); ax[1].grid(alpha=.25); ax[1].legend(fontsize=7.5, loc='upper right')
    fig.tight_layout(); fig.savefig(f'{OUT}/courbes.png'); print('figure :', f'{OUT}/courbes.png')
except Exception as e: print('figure non faite :', e)
