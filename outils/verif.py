"""Vérification des prévisions d'Embellie (et des sites concurrents) contre les mesures des stations Météo-France.

Pour chaque jour D passé et chaque station de outils/verif_stations.json : la prévision émise vers 18 h (heure de Paris) la veille de
J-1, J-2, J-3, J-5 et J-7, comparée à ce qui a été mesuré le jour D. Sortie : verif.json (lu par site/verification.html).

  python outils/verif.py capture --donnees D --sortie V   ce que le site affiche maintenant (prévisions publiées, branche donnees-essai, dossier D)
                                                         pour les 7 jours à venir, aux communes des stations -> V/prev/AAAA-MM-JJ.json
  python outils/verif.py calcul --hist DEPOT --sortie V [--ref historique] [--conc REF]
                                                         mesures (branche historique, obs/) -> V/mesures.json ; jours sans capture : prévision
                                                         reconstituée d'après l'archive (prev/*.npz) ; puis V/verif.json

V est le contenu de la branche « verification » (sa propre mémoire : l'historique git de la branche historique est remis à une seule version
chaque dimanche, et ses mesures sont réduites ; ce que la vérification a déjà lu est donc gardé ici).

Prévision d'Embellie (même logique que site/app.js, jourS) :
 - mini / maxi = plus basse / plus haute des températures arrondies affichées pour la journée de minuit à minuit (heure de Paris) :
   heure par heure (AROME) quand la journée est couverte (au moins 18 heures, en pratique J-1), sinon les pas de 3 ou 6 h du mélange de modèles ;
 - pluie du jour = somme des pluies des heures (ou des pas) de la journée, au dixième de mm ; rafale = la plus forte de la journée (km/h) ;
 - fiabilité (%) du jour = moyenne des pourcentages des pas de la journée.
 Deux origines, notées pour chaque jour d'émission :
 - « affiché » : capture faite à 17 h 10 UTC (18 h 10 à Paris) des fichiers publiés (exactement ce que voyait le visiteur, sauf le recalage
   sur les relevés de l'instant, fait par la page) ;
 - « reconstitué » (rattrapage, ou capture manquée) : archive prev/AAAAMMJJHH.npz de la collecte la plus proche de 17 h UTC ce jour-là
   (son heure est notée). Écart avec l'affiché : quelques dixièmes de degré (la correction des biais des jours et la mise à l'altitude vraie
   ne sont pas archivées). Points : la station elle-même si elle fait partie des 200 stations archivées, sinon la grande ville la plus proche
   à moins de 12 km (villes.json). Pluie des jours J-2 et au-delà et rafales (J-1) : seulement aux villes (non archivées aux stations), donc
   seulement si une ville est à moins de 10 km de la station.

Mesures (stations Météo-France, valeurs horaires) :
 - Embellie annonce la plus basse et la plus haute de la journée entière : comparées à la mini et à la maxi mesurées de minuit à minuit ;
 - les concurrents annoncent la mini du matin et la maxi de l'après-midi : comparées à la plus basse mesurée de 0 h à 12 h et à la plus haute
   de 8 h à 20 h (heure de Paris) ; un relevé peut porter « convention »: « journee » pour être comparé à la journée entière ;
 - les mesures sont horaires (température à l'heure pile) : les extrêmes vrais, entre deux heures, peuvent être un peu plus marqués ;
 - pluie du jour = somme des pluies horaires de 0 h à 24 h ; pluie « oui » dès 1 mm ; rafale maxi seulement si la station la mesure
   (l'archive actuelle ne garde pas de rafale : comparaison des rafales vide tant que ce n'est pas le cas).

Relevés des concurrents (branche releves-concurrents) : tous les fichiers .json / .json.gz sont parcourus ; un relevé est un objet qui porte
(lui-même ou par ses parents) une source, une station (id de verif_stations.json, ou code INSEE de sa commune), une date d'émission, un jour
et au moins une de tmin / tmax / pluie / rafale. Noms acceptés : source|site ; station|id_station|insee ; emis|emission|releve|capture|collecte ;
jour|date ; tmin|tn|mini ; tmax|tx|maxi ; pluie|rr|pluie_mm ; rafale|rafales|raf. Les clés d'un dictionnaire qui sont un id de station ou une date
AAAA-MM-JJ valent station ou jour. Échéance = jour - date d'émission (heure de Paris) ; si plusieurs relevés, celui émis le plus près de 17 h UTC."""
import argparse, datetime as dt, gzip, io, json, math, os, re, subprocess, sys
from zoneinfo import ZoneInfo
import numpy as np

PARIS, UTC = ZoneInfo('Europe/Paris'), dt.timezone.utc
ECH = (1, 2, 3, 5, 7)
EMB = 'Embellie'
SOURCES = (EMB, 'Météociel', 'Météo-France', 'La Chaîne Météo')
DEBUT = dt.date(2026, 12, 10)          # premières archives de prévisions
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(ICI)
log = lambda *a: print(*a, flush=True)
r1 = lambda x: None if x is None else round(float(x) + 1e-9, 1)
arr = lambda x: math.floor(x + .5)     # Math.round du site (0,5 vers le haut, aussi sous zéro)
heure = lambda s: dt.datetime.fromisoformat(str(s).replace('Z', '+00:00'))
jour_paris = lambda t: t.astimezone(PARIS).date()

def stations(f=os.path.join(ICI, 'verif_stations.json')): return json.load(open(f, encoding='utf-8'))

# ---------------------------------------------------------------- prévision affichée : même logique que site/app.js (prepare, serie, jourS)
def jours_site(vue, run, heures, ht, hr, hg, jrun=None, pas=None, T=None, TP=None, G=None, FI=None, n_jours=7):
    """Les 7 jours affichés (lendemain = n 0) vus à l'instant « vue ».
    ht, hr, hg : séries horaires (indice i = run + (i + 1) h ; pluie et rafale de l'heure qui finit là) ; heures = leur longueur publiée.
    jrun, pas, T (°C), TP (pluie cumulée, mm), G (rafale km/h), FI (fiabilité %) : jours du mélange de modèles (None si absents).
    Renvoie {date: {tn, tx, rr, raf, fi, mode}}."""
    H = 3600
    OFF = max(1, min(round((vue - run).total_seconds() / H), heures - 18)); N = heures - OFF; T0 = run + dt.timedelta(hours=OFF)
    ms = lambda k: T0 + dt.timedelta(hours=k)
    it = [jrun + dt.timedelta(hours=int(p)) for p in pas] if pas is not None else []
    R = {}
    for n in range(n_jours):
        p = jour_paris(T0 + dt.timedelta(days=n + 1)); hs = [k for k in range(N) if jour_paris(ms(k)) == p]; o = None
        if len(hs) >= 18 and ht is not None:
            t = [ht[OFF - 1 + k] for k in hs]
            if all(v is not None and np.isfinite(v) for v in t):
                rr = [hr[OFF + k] for k in hs] if hr is not None else None; gg = [hg[OFF + k] for k in hs] if hg is not None else None
                o = dict(tn=min(arr(v) for v in t), tx=max(arr(v) for v in t), mode='h',
                         rr=r1(sum(max(0., float(v)) for v in rr)) if rr is not None and all(v is not None and np.isfinite(v) for v in rr) else None,
                         raf=arr(max(gg)) if gg is not None and all(v is not None and np.isfinite(v) for v in gg) else None)
        if o is None and T is not None and it:
            x = [i for i in range(1, len(it)) if jour_paris(it[i]) == p]
            if x and all(T[i] is not None and np.isfinite(T[i]) for i in x):
                o = dict(tn=min(arr(T[i]) for i in x), tx=max(arr(T[i]) for i in x), mode='j', rr=None, raf=None)
                if TP is not None:
                    v = [TP[i + 1] if i + 1 < len(TP) else TP[i] for i in x]
                    if all(a is not None and np.isfinite(a) for a in v + [TP[i] for i in x]):
                        o['rr'] = r1(sum(r1(max(0., float((TP[i + 1] if i + 1 < len(TP) else TP[i]) - TP[i]))) for i in x))
                if G is not None:
                    v = [G[i + 1] if i + 1 < len(G) else G[i] for i in x]
                    if all(a is not None and np.isfinite(a) for a in v): o['raf'] = arr(max(v))
        if o is None: continue
        if FI is not None and it:
            fv = [FI[i] for i in range(len(it)) if jour_paris(it[i]) == p and FI[i] is not None and np.isfinite(FI[i])]
            o['fi'] = arr(sum(fv) / len(fv)) if fv else None
        R[p.isoformat()] = o
    return R

# ---------------------------------------------------------------- capture de ce que le site publie (previsions.json + fichiers des départements)
DEC = dict(t=lambda b: round((b / 3 - 40) * 10) / 10, r=lambda b: round(math.exp(b / 255 * math.log(501)) - 1) / 10,
           tp=lambda b: round(math.exp(b / 255 * math.log(2001)) - 1) / 10, w=lambda b: b, g=lambda b: b)
def slug(s):
    import unicodedata
    s = unicodedata.normalize('NFD', s.lower()); s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')
def lit_commune(dos, P, insee, communes):
    """Séries d'une commune telles que la page les lit : grande ville (previsions.json villes) si la commune en est une, sinon sa ligne
    dans le fichier du département (c/<dep>.webp, octets décodés comme app.js : DEC, DEC2)."""
    from PIL import Image
    C = [c for c in communes if c[1] == insee]
    if not C: return None
    c = C[0]; dep = c[2]; V = [v['id'] for v in P['villes']]
    if slug(c[0]) in V:   # enVille (app.js) : même nom
        i = V.index(slug(c[0])); q = P['villes'][i]; J = P.get('jours') or {}
        g = lambda k: (J.get(k) or [None] * (i + 1))[i] if J.get(k) and i < len(J[k]) else None
        return dict(n=c[0], t=q['t'], r=q['r'], g=q['g'], jt=g('t'), jtp=g('tp'), jg=g('g'), jfi=g('fi'), point='ville ' + V[i])
    row = [k for k, x in enumerate([x for x in communes if x[2] == dep]) if x[1] == insee][0]
    im = np.array(Image.open(os.path.join(dos, 'c', f'{dep}.webp')).convert('RGB'))[:, :, 0].astype(int)
    if bytes(im[-1, :4].astype('uint8')) == b'EMB1':   # signature : runs du même calcul que previsions.json
        sig = im[-1]; run = P['run']
        if list(sig[4:8]) != [int(run[2:4]), int(run[5:7]), int(run[8:10]), int(run[11:13])]: raise RuntimeError(f'c/{dep}.webp : autre calcul que previsions.json')
    b = im[row]; NH = P['heures']; cm = P['communes']; J = P.get('jours'); npj = len(J['pas']) if J else 0; nt = len(P['tend']['pas']) if P.get('tend') and cm.get('tcles') else 0
    p = 0; q = {}
    for k in cm['cles']: q[k] = [DEC[k](v) if k in DEC else v for v in b[p:p + NH]]; p += NH
    jq = {}
    if J:
        for k in cm['jcles']: jq[k] = [DEC[k](v) if k in DEC else v for v in b[p:p + npj]]; p += npj
    p += len(cm.get('tcles') or []) * nt + len(cm.get('cles2') or []) * NH
    if J:
        for k in cm.get('jcles2') or []: jq[k] = [None if v >= 255 else round(v / 2.5) for v in b[p:p + npj]] if k == 'fi' else None; p += npj
    return dict(n=c[0], t=q['t'], r=q['r'], g=q['g'], jt=jq.get('t'), jtp=jq.get('tp'), jg=jq.get('g'), jfi=jq.get('fi'), point='commune')
def capture(a):
    P = json.load(open(os.path.join(a.donnees, 'previsions.json'), encoding='utf-8')); communes = json.load(open(a.communes, encoding='utf-8'))
    vue = dt.datetime.now(UTC).replace(microsecond=0); run = heure(P['run']); J = P.get('jours')
    if not (16 <= vue.hour <= 18) and not a.force:   # la prévision « de 18 h » seulement (un lancement à la main à une autre heure ne l'écrase pas)
        log('capture : seulement entre 16 h et 19 h UTC (--force pour passer outre)'); return
    E = jour_paris(vue); out = dict(emis=E.isoformat(), origine='affiché', vue=vue.strftime('%Y-%m-%dT%H:%MZ'), run=P['run'], collecte=P.get('collecte'), st={}, point={})
    for s in stations():
        try:
            q = lit_commune(a.donnees, P, s['insee'], communes)
            if q is None: log('commune introuvable', s['insee']); continue
            nn = lambda L: None if L is None else [np.nan if v is None else float(v) for v in L]
            R = jours_site(vue, run, P['heures'], nn(q['t']), nn(q['r']), nn(q['g']), heure(J['run']) if J else None, J['pas'] if J else None,
                           nn(q['jt']), nn(q['jtp']), nn(q['jg']), nn(q['jfi']))
            out['st'][s['id']] = R; out['point'][s['id']] = q['point']
        except Exception as e: log('capture', s['nom'], 'impossible :', repr(e)[:200])
    os.makedirs(os.path.join(a.sortie, 'prev'), exist_ok=True); f = os.path.join(a.sortie, 'prev', E.isoformat() + '.json')
    json.dump(out, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); log('capture :', f, len(out['st']), 'stations ; run', P['run'], 'collecte', P.get('collecte'))

# ---------------------------------------------------------------- lecture de la branche historique (git)
class Depot:
    def __init__(s, chemin, ref): s.c, s.ref = chemin, ref
    def git(s, *a, binaire=False):
        r = subprocess.run(['git', '-C', s.c, *a], capture_output=True)
        if r.returncode: raise RuntimeError(r.stderr.decode()[:300])
        return r.stdout if binaire else r.stdout.decode()
    def ls(s, d): return [x for x in s.git('ls-tree', '--name-only', f'{s.ref}:{d}' if d else s.ref).split('\n') if x]
    def lit(s, chemin, rev=None): return s.git('show', f'{rev or s.ref}:{chemin}', binaire=True)
    def versions(s):
        """Versions successives des prévisions archivées : [(heure du commit, commit, fichier)] (vide si l'historique a été remis à zéro)."""
        L, c = [], None
        for x in s.git('log', '--format=@%H %ct', '--name-status', s.ref, '--', 'prev/').split('\n'):
            if x.startswith('@'): h, t = x[1:].split(); c = (dt.datetime.fromtimestamp(int(t), UTC), h)
            elif x[:1] in 'AM' and re.search(r'prev/\d{10}\.npz$', x): L.append((c[0], c[1], x.split()[-1]))
        return L

# ---------------------------------------------------------------- mesures
def maj_mesures(D, M, S):
    """Ajoute à M ({station: {AAAA-MM-JJTHH (UTC): [t °C, pluie mm, rafale km/h]}}) toutes les heures des fichiers obs/ (dédoublonnées)."""
    ids = {s['id'] for s in S}; deja = max((k for v in M.values() for k in v), default='')
    F = sorted(f for f in D.ls('obs') if re.fullmatch(r'\d{10}\.json\.gz', f))
    lim = (dt.datetime.strptime(deja[:10], '%Y-%m-%d') - dt.timedelta(days=2)).strftime('%Y%m%d') if deja else ''
    n = 0
    for f in F:
        if f[:8] < lim: continue
        try: L = json.load(gzip.open(io.BytesIO(D.lit('obs/' + f))))
        except Exception as e: log('mesures illisibles', f, repr(e)[:100]); continue
        for r in L:
            s = r.get('geo_id_insee')
            if s not in ids or not r.get('validity_time'): continue
            t = r.get('t'); rr = r.get('rr1'); g = next((r[k] for k in ('fxi', 'fxi10', 'raf10', 'fxy') if r.get(k) is not None), None)
            k = r['validity_time'][:13]; o = M.setdefault(s, {}).get(k) or [None, None, None]
            v = [round(t - 273.15, 1) if t is not None else None, rr, round(g * 3.6) if g is not None else None]
            M[s][k] = [a if a is not None else b for a, b in zip(v, o)]; n += 1
    log('mesures : fichiers lus depuis', lim or 'le début', ';', n, 'valeurs')
    return M
def mesure_jour(M, s, d):
    """Mesures du jour d (heure de Paris) : [mini journée, maxi journée, mini 0-12 h, maxi 8-20 h, pluie, rafale] (None si incomplet)."""
    h0 = dt.datetime(d.year, d.month, d.day, tzinfo=PARIS); X = M.get(s, {})
    v = lambda k: X.get((h0 + dt.timedelta(hours=k)).astimezone(UTC).strftime('%Y-%m-%dT%H'))
    T = [(k, v(k)[0]) for k in range(24) if v(k) and v(k)[0] is not None]
    Tj = [x for _, x in T]; Tm = [x for k, x in T if k <= 12]; Ta = [x for k, x in T if 8 <= k <= 20]
    R = [v(k)[1] for k in range(1, 25) if v(k) and v(k)[1] is not None]; G = [v(k)[2] for k in range(1, 25) if v(k) and v(k)[2] is not None]
    return [min(Tj) if len(Tj) >= 20 else None, max(Tj) if len(Tj) >= 20 else None, min(Tm) if len(Tm) >= 10 else None, max(Ta) if len(Ta) >= 10 else None,
            r1(sum(R)) if len(R) >= 22 else None, max(G) if len(G) >= 20 else None]

# ---------------------------------------------------------------- prévision reconstituée d'après l'archive (prev/AAAAMMJJHH.npz)
def proche(la, lo, V, km=20):
    d = [(math.hypot((v['la'] - la) * 111.2, (v['lo'] - lo) * 111.2 * math.cos(math.radians(la))), i) for i, v in enumerate(V)]
    d, i = min(d); return (i, d) if d <= km else (None, d)
def reconstitue(D, E, vers, S, villes):
    """Prévision émise le jour E d'après la collecte archivée la plus proche de 17 h UTC (sinon le fichier du run de 12 h UTC, heure supposée)."""
    cible = dt.datetime(E.year, E.month, E.day, 17, tzinfo=UTC); ch = None
    C = [(abs((t - cible).total_seconds()), t, h, f) for t, h, f in vers if abs((t - cible).total_seconds()) <= 6 * 3600]
    if C: _, t, h, f = min(C); ch = (t, h, f, False)
    else:
        F = set(D.ls('prev'))
        for hh in ('12', '09', '15', '06'):
            f = f'{E:%Y%m%d}{hh}.npz'
            if f in F: ch = (dt.datetime(E.year, E.month, E.day, int(hh) + 4, tzinfo=UTC), None, 'prev/' + f, True); break
    if not ch: return None
    t, h, f, sup = ch; A = np.load(io.BytesIO(D.lit(f, h)))
    run = heure(str(A['run'])); fi = None
    try:   # fiabilité affichée (fiab-*.npz, depuis le 15/12) : même run, sinon le dernier du jour avant cette collecte
        F = sorted(x for x in D.ls('prev') if x.startswith('fiab-') and x[5:13] == f'{E:%Y%m%d}' and x[5:15] <= f'{run:%Y%m%d%H}')
        if F: fi = np.load(io.BytesIO(D.lit('prev/' + F[-1])))
    except Exception as e: log('fiabilité illisible', repr(e)[:100])
    ids = [str(x) for x in A['st_id']] if 'st_id' in A.files else []
    def col(k, j): return None if k not in A.files else [float(x) for x in np.asarray(A[k], 'f8')[:, j]]
    jrun = heure(str(A['j_run'])) if 'j_run' in A.files else None; pas = [int(x) for x in A['j_pas']] if 'j_pas' in A.files else None
    heures = int(A['mix_t'].shape[0]); out = dict(emis=E.isoformat(), origine='reconstitué', run=str(A['run']), collecte=t.strftime('%Y-%m-%dT%H:%MZ'),
                                                 heure_supposee=sup, fichier=f, st={}, point={})
    for s in S:
        iv, dv = proche(s['lat'], s['lon'], villes, 12)   # ville voisine : au plus 12 km (au-delà, la pluie surtout n'a plus grand-chose à voir)
        if s['id'] in ids and dv > 10: iv = None            # station archivée : pluie des jours et rafales seulement d'une ville à moins de 10 km
        if s['id'] in ids:
            j = ids.index(s['id']); ht, hr = col('st_mix_t', j), col('st_mix_r', j); jt = col('j_st_mix_t', j); pt = 'station'
        elif iv is not None:
            ht, hr, jt = col('mix_t', iv), col('mix_r', iv), col('j_mix_t', iv); pt = f"ville {villes[iv]['id']} ({dv:.0f} km)"
        else: out['point'][s['id']] = 'aucun point archivé à moins de 12 km'; continue
        hg = col('mix_g', iv) if iv is not None else None; jp = col('j_mix_p', iv) if iv is not None else None
        TP = list(np.nancumsum(jp)) if jp is not None else None
        FI = None
        if fi is not None and s['id'] in [str(x) for x in fi['ids']]:
            k = [str(x) for x in fi['ids']].index(s['id']); fd = {str(d): float(fi['f'][n, k]) for n, d in enumerate(fi['dates'])}
            FI = [fd.get(jour_paris(jrun + dt.timedelta(hours=p)).isoformat(), np.nan) for p in pas] if pas else None
        out['st'][s['id']] = jours_site(t, run, heures, ht, hr, hg, jrun, pas, jt, TP, None, FI)
        out['point'][s['id']] = pt
        if pt == 'station' and iv is not None: out['point'][s['id']] += f" ; pluie des jours et rafales : ville {villes[iv]['id']} ({dv:.0f} km)"
    return out

# ---------------------------------------------------------------- relevés des concurrents
NOMS = {'meteociel': 'Météociel', 'mc': 'Météociel', 'meteofrance': 'Météo-France', 'mf': 'Météo-France', 'lachainemeteo': 'La Chaîne Météo', 'lcm': 'La Chaîne Météo', 'chainemeteo': 'La Chaîne Météo'}
AL = dict(source=('source', 'site', 'fournisseur'), station=('station', 'id_station', 'station_id', 'insee', 'commune_insee'),
          emis=('emis', 'emission', 'emis_le', 'releve', 'releve_le', 'capture', 'collecte', 'date_releve', 'heure_releve'),
          jour=('jour', 'date', 'jour_prevu', 'cible'), tn=('tmin', 'tn', 'mini', 't_min'), tx=('tmax', 'tx', 'maxi', 't_max'),
          rr=('pluie', 'rr', 'pluie_mm', 'precip', 'precipitations', 'cumul'), raf=('rafale', 'rafales', 'raf', 'rafale_max', 'gust'), conv=('convention',))
def num(x):
    if x is None or isinstance(x, bool): return None
    if isinstance(x, (int, float)): return float(x) if np.isfinite(x) else None
    m = re.search(r'-?\d+(?:[.,]\d+)?', str(x).replace('−', '-')); return float(m.group().replace(',', '.')) if m else None
def releves(D, S):
    """Tous les relevés des concurrents : [(source, station, émission UTC, jour, {tn, tx, rr, raf}, convention)]."""
    ids = {s['id'] for s in S}; ins = {s['insee']: s['id'] for s in S}; R = []
    def nom(v):
        k = re.sub(r'[^a-z]', '', slug(str(v)).replace('-', '')); return NOMS.get(k) or next((n for c, n in NOMS.items() if len(c) > 3 and c in k), None)
    def st(v): v = str(v); return v if v in ids else ins.get(v)
    def date_em(v):
        try: t = heure(v); return t if t.tzinfo else t.replace(tzinfo=PARIS)
        except Exception: return None
    def marche(o, ctx):
        if isinstance(o, list):
            for x in o: marche(x, ctx)
            return
        if not isinstance(o, dict): return
        c = dict(ctx)
        for k, al in AL.items():
            for a in al:
                if a in o and not isinstance(o[a], (dict, list)): c[k] = o[a]; break
        if 'source' in c and nom(c['source']): c['source'] = nom(c['source'])
        v = {k: num(c.get(k)) for k in ('tn', 'tx', 'rr', 'raf') if any(a in o for a in AL[k])}
        if v and c.get('source') in SOURCES and c.get('station') and c.get('jour') and c.get('emis'):
            s, e = st(c['station']), date_em(c['emis'])
            try: j = dt.date.fromisoformat(str(c['jour'])[:10])
            except ValueError: j = None
            if s and e and j: R.append((c['source'], s, e, j, v, str(c.get('conv') or '')))
        for k, x in o.items():
            if isinstance(x, (dict, list)):
                c2 = dict(c)
                if st(k): c2['station'] = k
                elif re.fullmatch(r'\d{4}-\d\d-\d\d', str(k)): c2['jour'] = k
                elif nom(k): c2['source'] = nom(k)
                for kk in ('tn', 'tx', 'rr', 'raf'): c2.pop(kk, None)
                marche(x, c2)
    n = 0
    for f in D.git('ls-tree', '-r', '--name-only', D.ref).split('\n'):
        if not re.search(r'\.json(\.gz)?$', f): continue
        try:
            b = D.lit(f); o = json.loads(gzip.decompress(b) if f.endswith('.gz') else b); n += 1; marche(o, {})
        except Exception as e: log('relevé illisible', f, repr(e)[:100])
    log('concurrents :', n, 'fichiers,', len(R), 'relevés')
    return R

# ---------------------------------------------------------------- calcul
def calcul(a):
    S = stations(); villes = json.load(open(os.path.join(RACINE, 'villes.json'), encoding='utf-8')); V = a.sortie
    os.makedirs(os.path.join(V, 'prev'), exist_ok=True)
    fm = os.path.join(V, 'mesures.json'); M = json.load(open(fm)) if os.path.exists(fm) else {}
    H = Depot(a.hist, a.ref); M = maj_mesures(H, M, S)
    lim = (dt.datetime.now(UTC) - dt.timedelta(days=400)).strftime('%Y-%m-%d'); M = {s: {k: v for k, v in x.items() if k >= lim} for s, x in M.items()}
    json.dump(M, open(fm, 'w'), separators=(',', ':'))
    auj = jour_paris(dt.datetime.now(UTC)); vers = H.versions(); log('versions archivées des prévisions :', len(vers))
    # prévisions d'Embellie de chaque jour d'émission : capture (affiché) sinon reconstitution (une fois pour toutes, gardée dans prev/)
    E = DEBUT
    while E < auj or (E == auj and dt.datetime.now(UTC).hour >= 18):
        f = os.path.join(V, 'prev', E.isoformat() + '.json')
        if not os.path.exists(f):
            try:
                o = reconstitue(H, E, vers, S, villes)
                if o: json.dump(o, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); log('reconstitué', E, 'collecte', o['collecte'], 'run', o['run'], '(heure supposée)' if o['heure_supposee'] else '')
                else: log('pas d’archive pour le', E)
            except Exception as e: log('reconstitution impossible', E, repr(e)[:200])
        E += dt.timedelta(days=1)
    P = {}   # (source, station, jour, échéance) -> {tn, tx, rr, raf, fi?}
    EM = {}
    for f in sorted(os.listdir(os.path.join(V, 'prev'))):
        if not f.endswith('.json'): continue
        o = json.load(open(os.path.join(V, 'prev', f), encoding='utf-8')); e = dt.date.fromisoformat(o['emis'])
        EM[o['emis']] = {k: o.get(k) for k in ('origine', 'run', 'collecte', 'heure_supposee', 'vue')}
        for s, J in o['st'].items():
            for j, v in J.items():
                k = (dt.date.fromisoformat(j) - e).days
                if k in ECH: P[(EMB, s, j, k)] = dict(v, conv='journee')
    if a.conc:
        try:
            C = Depot(a.conc_depot or a.hist, a.conc); best = {}
            for src, s, e, j, v, cv in releves(C, S):
                k = (j - jour_paris(e)).days
                if k not in ECH: continue
                d = abs((e - datetime_17(jour_paris(e))).total_seconds())
                if (src, s, j.isoformat(), k) not in best or d < best[(src, s, j.isoformat(), k)][0]: best[(src, s, j.isoformat(), k)] = (d, dict(v, conv=cv or 'matin', emis=e.strftime('%Y-%m-%dT%H:%MZ')))
            for kk, (_, v) in best.items(): P[kk] = v
        except Exception as e: log('relevés des concurrents illisibles :', repr(e)[:200])
    json.dump(sortie(S, M, P, EM, auj), open(os.path.join(V, 'verif.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    log('verif.json écrit')
def datetime_17(d): return dt.datetime(d.year, d.month, d.day, 17, tzinfo=UTC)

def sortie(S, M, P, EM, auj):
    """verif.json : mesures, prévisions de chaque source, écarts, scores, meilleurs, classement, fiabilité."""
    jours = sorted({j for (_, _, j, _) in P})
    mes = {}
    for s in S:
        for j in jours:
            d = dt.date.fromisoformat(j)
            if d >= auj: continue
            m = mesure_jour(M, s['id'], d)
            if any(x is not None for x in m): mes.setdefault(s['id'], {})[j] = m
    G = ('tn', 'tx', 'rr', 'raf')
    def ecart(src, s, j, k):
        p = P.get((src, s, j, k)); m = mes.get(s, {}).get(j)
        if not p or not m: return None
        jr = p.get('conv') == 'journee'; ref = dict(tn=m[0] if jr else m[2], tx=m[1] if jr else m[3], rr=m[4], raf=m[5])
        return {g: (p[g] - ref[g]) if p.get(g) is not None and ref[g] is not None else None for g in G}, ref
    lignes, sc, vic, fb = [], {}, {}, {}
    cles = sorted({(s, j, k) for (_, s, j, k) in P if j in mes.get(s, {})})
    for s, j, k in cles:
        L = {src: P[(src, s, j, k)] for src in SOURCES if (src, s, j, k) in P}; Ecarts = {src: ecart(src, s, j, k) for src in L}
        best = {}
        for g in ('tn', 'tx', 'rr', 'raf'):
            v = {src: abs(e[0][g]) for src, e in Ecarts.items() if e and e[0][g] is not None}
            if len(v) >= 2:
                mn = min(v.values()); best[g] = [x for x in v if v[x] <= mn + 1e-9]
                for x in v: vic.setdefault((x, k, g), [0, 0]); vic[(x, k, g)][1] += 1; vic[(x, k, g)][0] += (1 / len(best[g])) if x in best[g] else 0
        for src, e in Ecarts.items():
            if not e: continue
            d, ref = e; o = sc.setdefault((src, k), dict(n=0, tx=[], tn=[], rr=[], pj=[], raf=[]))
            o['n'] += 1
            for g in ('tx', 'tn', 'rr', 'raf'):
                if d[g] is not None: o[g].append(d[g])
            if d['rr'] is not None: o['pj'].append((L[src]['rr'] >= 1) == (ref['rr'] >= 1))
            fi = L[src].get('fi') if src == EMB else None
            if fi is not None and d['tx'] is not None:
                t = '≥75' if fi >= 75 else '50-74' if fi >= 50 else '<50'; f = fb.setdefault(t, dict(tx=[], tn=[], pj=[]))
                f['tx'].append(d['tx']); f['tn'].append(d['tn']) if d['tn'] is not None else None
                if d['rr'] is not None: f['pj'].append((L[src]['rr'] >= 1) == (ref['rr'] >= 1))
        lignes.append([s, j, k, {src: [L[src].get(g) for g in G] + ([L[src].get('fi'), L[src].get('mode')] if src == EMB else [L[src].get('emis')]) for src in L}, best])
    moy = lambda L: round(sum(abs(x) for x in L) / len(L), 1) if L else None
    pc = lambda L: round(100 * sum(L) / len(L)) if L else None
    scores = {}
    for (src, k), o in sc.items():
        scores.setdefault(src, {})[str(k)] = dict(n=o['n'], ntx=len(o['tx']), tx2=pc([abs(x) <= 2 for x in o['tx']]), mtx=moy(o['tx']), btx=round(sum(o['tx']) / len(o['tx']), 1) if o['tx'] else None,
                                               ntn=len(o['tn']), tn2=pc([abs(x) <= 2 for x in o['tn']]), mtn=moy(o['tn']), btn=round(sum(o['tn']) / len(o['tn']), 1) if o['tn'] else None,
                                               nrr=len(o['rr']), pj=pc(o['pj']), mrr=moy(o['rr']), nraf=len(o['raf']), mraf=moy(o['raf']))
    classement = {}
    for k in ECH:
        c = {}
        for g in ('tx', 'tn', 'rr', 'raf'):
            L = [dict(src=src, v=round(100 * vic[(src, k, g)][0] / vic[(src, k, g)][1]), n=vic[(src, k, g)][1]) for src in SOURCES if (src, k, g) in vic]
            if L: c[g] = sorted(L, key=lambda x: -x['v'])
        if c:
            gl = {}
            for g, L in c.items():
                for x in L: gl.setdefault(x['src'], []).append(x['v'])
            c['global'] = sorted([dict(src=s, v=round(sum(v) / len(v))) for s, v in gl.items()], key=lambda x: -x['v'])
        classement[str(k)] = c
    fiab = [dict(t=t, n=len(fb[t]['tx']), tx2=pc([abs(x) <= 2 for x in fb[t]['tx']]), mtx=moy(fb[t]['tx']), mtn=moy(fb[t]['tn']), pj=pc(fb[t]['pj'])) for t in ('≥75', '50-74', '<50') if t in fb]
    present = sorted({src for (src, _, _, _) in P}, key=SOURCES.index)
    return dict(fait=dt.datetime.now(UTC).strftime('%Y-%m-%dT%H:%MZ'), echeances=list(ECH), sources=list(SOURCES), presentes=present,
                stations=[{k: s[k] for k in ('id', 'nom', 'type', 'alt')} for s in S], emissions=EM, mesures=mes, lignes=lignes, scores=scores,
                classement=classement, fiab=fiab, debut_concurrents='2026-12-16',
                convention=dict(embellie='plus basse et plus haute de la journée, de minuit à minuit (heure de Paris), comme le site les affiche',
                                concurrents='mini du matin (plus basse mesurée de 0 h à 12 h) et maxi de l’après-midi (plus haute de 8 h à 20 h)',
                                pluie='cumul de 0 h à 24 h ; jour de pluie dès 1 mm', mesures='stations Météo-France, valeurs horaires'))

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('mode', choices=('capture', 'calcul'))
    p.add_argument('--donnees'); p.add_argument('--communes', default=os.path.join(RACINE, 'site', 'communes.json')); p.add_argument('--sortie', default='verification')
    p.add_argument('--hist', default='.'); p.add_argument('--ref', default='historique'); p.add_argument('--conc', default=''); p.add_argument('--conc-depot', default=''); p.add_argument('--force', action='store_true')
    a = p.parse_args()
    capture(a) if a.mode == 'capture' else calcul(a)
