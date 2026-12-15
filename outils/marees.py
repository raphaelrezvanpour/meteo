"""Marées : prédictions maison par analyse harmonique, pour les ports de toute la francophonie.

Constantes harmoniques : TICON-3 (Hart-Davis et al., DGFI-TUM, PANGAEA, CC BY 4.0), calculées
à partir des enregistrements marégraphiques GESLA-3. Les prédictions du SHOM (licence payante pour
un usage commercial) et celles du Service hydrographique du Canada (usage commercial interdit) ne
sont pas réutilisées : on calcule tout nous-mêmes (arguments astronomiques et corrections nodales :
pyTMD). Coefficient de marée : référence Brest, composantes semi-diurnes, unité de hauteur
U = 3,05 m (définition du SHOM) ; il ne vaut que pour les côtes de la Manche, de l'Atlantique et de
la mer du Nord (France, Belgique). Ailleurs, on compare le marnage du jour au marnage moyen du port.
Zéro des cartes approché par la plus basse mer astronomique calculée sur 19 ans.

Sortie : sortie_marees/jour.json (léger : la carte, l'accueil), sortie_marees/ports/<id>.json
(8 jours et courbe complète d'un port, lus à la demande), cache/ gardé d'un jour à l'autre.
Essai : MAREES_BRUT=1 écrit aussi brut/candidats.json (marégraphes TICON trouvés autour de chaque zone).
"""
import bisect, datetime as dt, io, json, math, os, sys, time, traceback, zipfile
from zoneinfo import ZoneInfo
import numpy as np
import requests
import pyTMD.constituents as PC

OUT = os.environ.get('MAREES_SORTIE', 'sortie_marees')
CACHE = os.path.join(OUT, 'cache')
BRUT = os.environ.get('MAREES_BRUT') == '1'
os.makedirs(CACHE, exist_ok=True); os.makedirs(os.path.join(OUT, 'ports'), exist_ok=True)
PARIS = ZoneInfo('Europe/Paris')
UA = {'User-Agent': 'Embellie meteo (github.com/raphaelrezvanpour/meteo)'}
TICON_URL = 'https://download.pangaea.de/dataset/951610/files/TICON_3.zip'
U_BREST = 3.05
VERSION = 3
RAYON_KM = 15.0

def log(*a): print('[marées]', *a, flush=True)

# ---------------------------------------------------------------- zones et ports
# zone : (id, nom, nom court, coefficient applicable)
ZONES = [
    ('atlantique', 'Manche, Atlantique et mer du Nord', 'Manche-Atlantique', True),
    ('mediterranee', 'Méditerranée', 'Méditerranée', False),
    ('amerique-nord', 'Québec, Acadie et Saint-Pierre', 'Québec-Acadie', False),
    ('antilles', 'Antilles et Guyane', 'Antilles-Guyane', False),
    ('afrique', 'Afrique de l’Ouest et centrale', 'Afrique', False),
    ('ocean-indien', 'Océan Indien', 'Océan Indien', False),
    ('pacifique', 'Pacifique', 'Pacifique', False),
]
Z_COEF = {z[0]: z[3] for z in ZONES}
# port : (id, nom, lat, lon, pays ou région, zone, fuseau)
PORTS = [
    # Manche, Atlantique, mer du Nord
    ('zeebrugge', 'Zeebrugge', 51.350, 3.200, 'Belgique', 'atlantique', 'Europe/Brussels'),
    ('ostende', 'Ostende', 51.235, 2.925, 'Belgique', 'atlantique', 'Europe/Brussels'),
    ('dunkerque', 'Dunkerque', 51.048, 2.366, 'Nord', 'atlantique', 'Europe/Paris'),
    ('calais', 'Calais', 50.969, 1.868, 'Pas-de-Calais', 'atlantique', 'Europe/Paris'),
    ('boulogne', 'Boulogne-sur-Mer', 50.727, 1.577, 'Pas-de-Calais', 'atlantique', 'Europe/Paris'),
    ('dieppe', 'Dieppe', 49.929, 1.085, 'Seine-Maritime', 'atlantique', 'Europe/Paris'),
    ('le-havre', 'Le Havre', 49.482, 0.106, 'Seine-Maritime', 'atlantique', 'Europe/Paris'),
    ('ouistreham', 'Ouistreham', 49.283, -0.249, 'Calvados', 'atlantique', 'Europe/Paris'),
    ('cherbourg', 'Cherbourg', 49.651, -1.636, 'Manche', 'atlantique', 'Europe/Paris'),
    ('dielette', 'Diélette', 49.553, -1.861, 'Manche', 'atlantique', 'Europe/Paris'),
    ('saint-malo', 'Saint-Malo', 48.641, -2.028, 'Ille-et-Vilaine', 'atlantique', 'Europe/Paris'),
    ('saint-quay', 'Saint-Quay-Portrieux', 48.650, -2.820, 'Côtes-d’Armor', 'atlantique', 'Europe/Paris'),
    ('roscoff', 'Roscoff', 48.718, -3.966, 'Finistère', 'atlantique', 'Europe/Paris'),
    ('le-conquet', 'Le Conquet', 48.359, -4.781, 'Finistère', 'atlantique', 'Europe/Paris'),
    ('brest', 'Brest', 48.383, -4.495, 'Finistère', 'atlantique', 'Europe/Paris'),
    ('audierne', 'Audierne', 48.022, -4.538, 'Finistère', 'atlantique', 'Europe/Paris'),
    ('concarneau', 'Concarneau', 47.874, -3.907, 'Finistère', 'atlantique', 'Europe/Paris'),
    ('groix', 'Port-Tudy (Groix)', 47.644, -3.446, 'Morbihan', 'atlantique', 'Europe/Paris'),
    ('saint-nazaire', 'Saint-Nazaire', 47.267, -2.202, 'Loire-Atlantique', 'atlantique', 'Europe/Paris'),
    ('saint-gildas', 'Pointe de Saint-Gildas (Préfailles)', 47.140, -2.246, 'Loire-Atlantique', 'atlantique', 'Europe/Paris'),
    ('nantes', 'Nantes', 47.205, -1.565, 'Loire-Atlantique', 'atlantique', 'Europe/Paris'),
    ('noirmoutier', 'L’Herbaudière (Noirmoutier)', 47.025, -2.298, 'Vendée', 'atlantique', 'Europe/Paris'),
    ('ile-d-aix', 'Île-d’Aix (près de La Rochelle)', 46.007, -1.174, 'Charente-Maritime', 'atlantique', 'Europe/Paris'),
    ('rochefort', 'Rochefort', 45.946, -0.954, 'Charente-Maritime', 'atlantique', 'Europe/Paris'),
    ('le-chapus', 'Le Chapus (Marennes-Oléron)', 45.853, -1.178, 'Charente-Maritime', 'atlantique', 'Europe/Paris'),
    ('royan', 'Royan – Le Verdon', 45.568, -1.062, 'Gironde', 'atlantique', 'Europe/Paris'),
    ('bordeaux', 'Bordeaux', 44.860, -0.553, 'Gironde', 'atlantique', 'Europe/Paris'),
    ('arcachon', 'Arcachon', 44.665, -1.164, 'Gironde', 'atlantique', 'Europe/Paris'),
    ('bayonne', 'Bayonne – Boucau', 43.527, -1.515, 'Pyrénées-Atlantiques', 'atlantique', 'Europe/Paris'),
    ('saint-jean-de-luz', 'Saint-Jean-de-Luz', 43.396, -1.682, 'Pyrénées-Atlantiques', 'atlantique', 'Europe/Paris'),
    # Méditerranée
    ('port-vendres', 'Port-Vendres', 42.520, 3.110, 'Pyrénées-Orientales', 'mediterranee', 'Europe/Paris'),
    ('sete', 'Sète', 43.398, 3.699, 'Hérault', 'mediterranee', 'Europe/Paris'),
    ('marseille', 'Marseille', 43.279, 5.354, 'Bouches-du-Rhône', 'mediterranee', 'Europe/Paris'),
    ('toulon', 'Toulon', 43.113, 5.915, 'Var', 'mediterranee', 'Europe/Paris'),
    ('nice', 'Nice', 43.696, 7.286, 'Alpes-Maritimes', 'mediterranee', 'Europe/Paris'),
    ('ajaccio', 'Ajaccio', 41.923, 8.763, 'Corse-du-Sud', 'mediterranee', 'Europe/Paris'),
    # Québec, Acadie, Saint-Pierre
    ('quebec', 'Québec (Lauzon)', 46.813, -71.163, 'Québec', 'amerique-nord', 'America/Toronto'),
    ('saint-joseph-de-la-rive', 'Saint-Joseph-de-la-Rive (Charlevoix)', 47.450, -70.370, 'Québec', 'amerique-nord', 'America/Toronto'),
    ('tadoussac', 'Tadoussac', 48.133, -69.717, 'Québec', 'amerique-nord', 'America/Toronto'),
    ('la-baie', 'La Baie (Saguenay)', 48.330, -70.870, 'Québec', 'amerique-nord', 'America/Toronto'),
    ('rimouski', 'Rimouski (Pointe-au-Père)', 48.478, -68.523, 'Québec', 'amerique-nord', 'America/Toronto'),
    ('baie-comeau', 'Baie-Comeau', 49.250, -68.133, 'Québec', 'amerique-nord', 'America/Toronto'),
    ('sainte-anne-des-monts', 'Sainte-Anne-des-Monts', 49.130, -66.490, 'Québec', 'amerique-nord', 'America/Toronto'),
    ('riviere-au-renard', 'Rivière-au-Renard (Gaspé)', 49.000, -64.383, 'Québec', 'amerique-nord', 'America/Toronto'),
    ('cap-aux-meules', 'Cap-aux-Meules (Îles-de-la-Madeleine)', 47.378, -61.857, 'Québec', 'amerique-nord', 'America/Halifax'),
    ('saint-john', 'Saint-Jean (baie de Fundy)', 45.250, -66.060, 'Nouveau-Brunswick', 'amerique-nord', 'America/Moncton'),
    ('grand-pre', 'Hantsport – Grand-Pré (bassin des Mines)', 45.300, -64.780, 'Nouvelle-Écosse', 'amerique-nord', 'America/Halifax'),
    ('saint-pierre', 'Saint-Pierre', 46.778, -56.170, 'Saint-Pierre-et-Miquelon', 'amerique-nord', 'America/Miquelon'),
    # Antilles, Guyane
    ('port-au-prince', 'Port-au-Prince', 18.550, -72.350, 'Haïti', 'antilles', 'America/Port-au-Prince'),
    ('saint-martin', 'Marigot (Saint-Martin)', 18.068, -63.088, 'Saint-Martin', 'antilles', 'America/Marigot'),
    ('pointe-a-pitre', 'Pointe-à-Pitre', 16.224, -61.532, 'Guadeloupe', 'antilles', 'America/Guadeloupe'),
    ('fort-de-france', 'Fort-de-France', 14.602, -61.064, 'Martinique', 'antilles', 'America/Martinique'),
    ('le-robert', 'Le Robert', 14.678, -60.941, 'Martinique', 'antilles', 'America/Martinique'),
    ('iles-du-salut', 'Îles du Salut (Kourou)', 5.283, -52.583, 'Guyane', 'antilles', 'America/Cayenne'),
    ('cayenne', 'Cayenne (Dégrad des Cannes)', 4.850, -52.267, 'Guyane', 'antilles', 'America/Cayenne'),
    # Afrique
    ('nouakchott', 'Nouakchott', 18.033, -16.033, 'Mauritanie', 'afrique', 'Africa/Nouakchott'),
    ('abidjan', 'Abidjan', 5.250, -4.000, 'Côte d’Ivoire', 'afrique', 'Africa/Abidjan'),
    ('limbe', 'Limbé', 4.007, 9.127, 'Cameroun', 'afrique', 'Africa/Douala'),
    ('pointe-noire', 'Pointe-Noire', -4.783, 11.833, 'Congo', 'afrique', 'Africa/Brazzaville'),
    # Océan Indien
    ('djibouti', 'Djibouti', 11.600, 43.150, 'Djibouti', 'ocean-indien', 'Africa/Djibouti'),
    ('pointe-la-rue', 'Pointe La Rue (Mahé)', -4.680, 55.530, 'Seychelles', 'ocean-indien', 'Indian/Mahe'),
    ('dzaoudzi', 'Dzaoudzi', -12.783, 45.258, 'Mayotte', 'ocean-indien', 'Indian/Mayotte'),
    ('pointe-des-galets', 'Le Port (Pointe des Galets)', -20.917, 55.287, 'La Réunion', 'ocean-indien', 'Indian/Reunion'),
    ('port-louis', 'Port-Louis', -20.150, 57.500, 'Maurice', 'ocean-indien', 'Indian/Mauritius'),
    ('rodrigues', 'Port Mathurin (Rodrigues)', -19.667, 63.417, 'Maurice', 'ocean-indien', 'Indian/Mauritius'),
    # Pacifique
    ('port-vila', 'Port-Vila', -17.750, 168.300, 'Vanuatu', 'pacifique', 'Pacific/Efate'),
    ('noumea', 'Nouméa', -22.290, 166.440, 'Nouvelle-Calédonie', 'pacifique', 'Pacific/Noumea'),
    ('wallis', 'Mata-Utu (Wallis)', -13.283, -176.167, 'Wallis-et-Futuna', 'pacifique', 'Pacific/Wallis'),
    ('futuna', 'Leava (Futuna)', -14.296, -178.160, 'Wallis-et-Futuna', 'pacifique', 'Pacific/Wallis'),
    ('papeete', 'Papeete', -17.533, -149.567, 'Polynésie française', 'pacifique', 'Pacific/Tahiti'),
    ('nuku-hiva', 'Taiohae (Nuku Hiva)', -8.917, -140.100, 'Polynésie française', 'pacifique', 'Pacific/Marquesas'),
    ('rikitea', 'Rikitea (Gambier)', -23.117, -134.967, 'Polynésie française', 'pacifique', 'Pacific/Gambier'),
]

# noms TICON → noms pyTMD
SPECIAUX = {'mi2': 'mu2', 'ni2': 'nu2', 'ep2': 'eps2', 'lm2': 'lambda2', 'mks': 'mks2', 'msq': 'msqm',
            'lam2': 'lambda2', 'lda2': 'lambda2', 'sig1': 'sigma1', 'the1': 'theta1', 'alp1': 'alpha1', 'bet1': 'beta1',
            'eps2': 'eps2', 'ups1': 'upsilon1', 'tau1': 'tau1', 'chi1': 'chi1', 'phi1': 'phi1', 'psi1': 'psi1', 'rho1': 'rho1'}
def nom_pytmd(n):
    n = n.strip().lower()
    return SPECIAUX.get(n, n)

def km(la1, lo1, la2, lo2):
    p = math.pi / 180
    a = math.sin((la2 - la1) * p / 2) ** 2 + math.cos(la1 * p) * math.cos(la2 * p) * math.sin((lo2 - lo1) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, a)))

def zone_bbox(z, marge=4.0):
    """cadre d'une zone : ses ports + une marge (degrés) ; longitudes 0-360 si la zone passe l'antiméridien"""
    P = [p for p in PORTS if p[5] == z]
    lo = [p[3] for p in P]; la = [p[2] for p in P]
    l360 = max(lo) - min(lo) > 180
    if l360: lo = [x % 360 for x in lo]
    return [min(lo) - marge, min(la) - marge, max(lo) + marge, max(la) + marge], l360

# ---------------------------------------------------------------- constantes TICON-3 (téléchargées une fois, gardées en cache)
def constantes():
    f = os.path.join(CACHE, 'ticon.json')
    if os.path.exists(f):
        d = json.load(open(f, encoding='utf-8'))
        if d.get('version') == VERSION and d.get('ports') == sorted(p[0] for p in PORTS): return d['stations']
    log('téléchargement de TICON-3', TICON_URL)
    r = None
    for i in range(4):
        try:
            r = requests.get(TICON_URL, headers=UA, timeout=240); r.raise_for_status(); break
        except Exception as e:
            log('essai', i + 1, e); time.sleep(10 * (i + 1)); r = None
    if r is None: raise RuntimeError('TICON-3 indisponible')
    z = zipfile.ZipFile(io.BytesIO(r.content))
    nom = [n for n in z.namelist() if n.lower().endswith('.txt') and 'ticon' in n.lower()]
    txt = z.read(nom[0]).decode('utf-8', 'replace')
    st, n_lignes = {}, 0
    for ligne in txt.splitlines():
        p = ligne.split()
        if len(p) < 13: continue
        try: la, lo = float(p[0]), float(p[1])
        except ValueError: continue
        n_lignes += 1
        lo180 = lo - 360 if lo > 180 else lo
        typ = p[13] if len(p) > 13 else 'coastal'
        if typ.lower() not in ('coastal', 'c'): continue
        cle = f'{la:.4f}_{lo180:.4f}_{p[12]}'
        s = st.get(cle)
        if s is None:
            # on ne garde que les marégraphes proches d'un port voulu (≤ 60 km), et pour l'essai ceux des zones
            proche = min(km(la, lo180, q[2], q[3]) for q in PORTS) <= 60
            if not proche and not BRUT: continue
            s = st[cle] = dict(la=la, lo=lo180, src=p[12], debut=p[10], fin=p[11], nobs=0, manque=None, c={}, proche=proche)
        try:
            s['c'][p[2]] = [float(p[3]) / 100, float(p[4])]
            s['nobs'] = max(s['nobs'], int(float(p[8]))); s['manque'] = float(p[7])
        except ValueError: pass
    log(f'TICON-3 : {n_lignes} lignes lues, {len(st)} marégraphes côtiers retenus')
    if BRUT:
        os.makedirs(os.path.join(OUT, 'brut'), exist_ok=True)
        cand = {}
        for zid, *_ in ZONES:
            (lo0, la0, lo1, la1), l360 = zone_bbox(zid, 8)
            L = []
            for s in st.values():
                lo = s['lo'] % 360 if l360 else s['lo']
                if la0 <= s['la'] <= la1 and lo0 <= lo <= lo1 and 'M2' in s['c']:
                    L.append(dict(la=s['la'], lo=s['lo'], src=s['src'], debut=s['debut'], fin=s['fin'], nobs=s['nobs'], M2=round(s['c']['M2'][0], 3), K1=round(s['c'].get('K1', [0])[0], 3)))
            cand[zid] = sorted(L, key=lambda x: (-x['la'], x['lo']))
            log(f'  zone {zid} : {len(L)} marégraphes')
        json.dump(cand, open(os.path.join(OUT, 'brut', 'candidats.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    stations = [s for s in st.values() if s.get('proche')]
    json.dump(dict(version=VERSION, source=TICON_URL, ports=sorted(p[0] for p in PORTS), stations=stations), open(f, 'w', encoding='utf-8'), ensure_ascii=False)
    return stations

def associer(stations):
    """port → marégraphe TICON le plus proche (≤ 15 km), le plus long enregistrement à distance égale"""
    res = {}
    for pid, nom, la, lo, pays, zone, tz in PORTS:
        cands = [(km(la, lo, s['la'], s['lo']), s) for s in stations if 'M2' in s['c']]
        cands = [c for c in cands if c[0] <= RAYON_KM]
        if not cands:
            proche = min([(km(la, lo, s['la'], s['lo']), s) for s in stations], key=lambda c: c[0], default=None)
            log(f'  {nom} : aucun marégraphe à moins de {RAYON_KM:.0f} km' + (f' (le plus proche à {proche[0]:.0f} km : {proche[1]["la"]:.3f} {proche[1]["lo"]:.3f})' if proche else '') + ', port retiré'); continue
        d, s = min(cands, key=lambda c: (round(c[0] / 3), -c[1]['nobs']))
        res[pid] = s
        log(f'  {nom} ← {s["la"]:.3f} {s["lo"]:.3f} ({d:.1f} km, {s["debut"]}→{s["fin"]}, M2 {s["c"]["M2"][0]:.2f} m)')
    return res

# ---------------------------------------------------------------- prédiction
MJD_UNIX = 40587.0
def mjd(t_unix): return np.asarray(t_unix, float) / 86400.0 + MJD_UNIX

class Pred:
    """arguments astronomiques calculés une fois pour un vecteur de temps, puis somme par port"""
    def __init__(self, t_unix, noms):
        self.t = np.asarray(t_unix, float)
        self.noms = sorted(set(noms))
        pu, pf, G = PC.arguments(mjd(self.t), self.noms, corrections='FES')
        self.th = np.radians(G) + pu   # radians
        self.f = pf
        self.i = {n: k for k, n in enumerate(self.noms)}
    def hauteur(self, consts, seulement=None):
        h = np.zeros(len(self.t))
        for n, (a, g) in consts.items():
            m = nom_pytmd(n)
            if m not in self.i: continue
            if seulement and not seulement(m): continue
            k = self.i[m]
            h += self.f[:, k] * a * np.cos(self.th[:, k] - math.radians(g))
        return h

def noms_ok(consts):
    ok, ko = {}, []
    for n, v in consts.items():
        m = nom_pytmd(n)
        try: PC.arguments(np.array([60000.0]), [m], corrections='FES'); ok[n] = v
        except Exception: ko.append(n)
    return ok, ko

def extremes(t, h, prom=0.12, ecart=2.5 * 3600):
    """pleines et basses mers : extremums locaux, en gardant le plus marqué dans une fenêtre de 2 h 30"""
    out = []
    for signe, typ in ((1, 'PM'), (-1, 'BM')):
        x = signe * h
        k = np.where((x[1:-1] >= x[:-2]) & (x[1:-1] > x[2:]))[0] + 1
        k = sorted(k, key=lambda i: -x[i])
        pris, tp = [], []   # tp : heures déjà prises, triées (recherche par dichotomie)
        for i in k:
            q = bisect.bisect_left(tp, t[i])
            if (q < len(tp) and tp[q] - t[i] < ecart) or (q > 0 and t[i] - tp[q - 1] < ecart): continue
            tp.insert(q, t[i]); pris.append(i)
        for i in pris:
            # interpolation parabolique (pas d'une minute : affinage à la seconde)
            if 0 < i < len(h) - 1:
                y0, y1, y2 = h[i - 1], h[i], h[i + 1]; den = y0 - 2 * y1 + y2
                dx = 0.5 * (y0 - y2) / den if den else 0
                ti = t[i] + dx * (t[1] - t[0]); hi = y1 - 0.25 * (y0 - y2) * dx
            else: ti, hi = t[i], h[i]
            out.append((ti, hi, typ))
    out.sort()
    # retirer les extremums trop peu marqués (amplitude avec le voisin < prom)
    propre = []
    for e in out:
        if propre and propre[-1][2] == e[2]:
            if (e[2] == 'PM' and e[1] > propre[-1][1]) or (e[2] == 'BM' and e[1] < propre[-1][1]): propre[-1] = e
            continue
        if propre and abs(e[1] - propre[-1][1]) < prom: continue
        propre.append(e)
    return propre

def iso(tu, tz=PARIS): return dt.datetime.fromtimestamp(tu, tz).isoformat(timespec='minutes')
def hm(tu, tz=PARIS): d = dt.datetime.fromtimestamp(tu, tz); return f'{d.hour} h {d.minute:02d}'
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
def jour_txt(d, auj):
    n = (d - auj).days
    if n == 0: return 'aujourd’hui'
    if n == 1: return 'demain'
    if n == 2: return 'après-demain'
    if 2 < n < 7: return JOURS[d.weekday()]
    return f'{JOURS[d.weekday()]} {d.day}{"er" if d.day == 1 else ""} {MOIS[d.month - 1]}'
def fr1(x, n=1): return f'{x:.{n}f}'.replace('.', ',')

# ---------------------------------------------------------------- coefficients (Brest, semi-diurne)
def coefficients(brest, t0, t1):
    t = np.arange(t0, t1, 60.0)
    P = Pred(t, [nom_pytmd(n) for n in brest])
    h = P.hauteur(brest, seulement=lambda m: m.endswith('2'))
    co = []
    for ti, hi, typ in extremes(t, h, prom=0.3, ecart=8 * 3600):
        if typ == 'PM': co.append((ti, int(round(100 * hi / U_BREST))))
    return co

def retard_m2(consts, brest):
    """retard habituel (heures) de la pleine mer du port sur celle de Brest, d'après la phase de M2 : entre −3 h et +9,4 h"""
    try:
        r = ((consts['M2'][1] - brest['M2'][1]) / 28.984104) % 12.4206
        return r - 12.4206 if r > 9.4 else r
    except Exception: return 0.0

def stats_port(consts_par_port, noms, cles):
    """plus basse et plus haute mer astronomiques sur 19 ans (pas de 30 min) et marnage moyen sur un an, gardés en cache
    (clé : port et position du marégraphe, pour tout recalculer si le marégraphe d'un port change)"""
    f = os.path.join(CACHE, 'stats.json')
    d = json.load(open(f)) if os.path.exists(f) else {}
    if d.get('version') != VERSION: d = {'version': VERSION}
    d = {k: v for k, v in d.items() if k == 'version' or k in cles.values()}
    manque = [p for p in consts_par_port if cles[p] not in d]
    if manque:
        t = np.arange(dt.datetime(2020, 1, 1, tzinfo=dt.timezone.utc).timestamp(), dt.datetime(2039, 1, 1, tzinfo=dt.timezone.utc).timestamp(), 1800.0)
        log(f'plus basse et plus haute mer astronomiques sur 19 ans pour {len(manque)} ports')
        P = Pred(t, noms)
        for p in manque: h = P.hauteur(consts_par_port[p]); d[cles[p]] = [float(h.min()), float(h.max())]
        del P
        t = np.arange(dt.datetime(2026, 1, 1, tzinfo=dt.timezone.utc).timestamp(), dt.datetime(2027, 1, 1, tzinfo=dt.timezone.utc).timestamp(), 300.0)
        P = Pred(t, noms)
        for p in manque:
            ex = extremes(t, P.hauteur(consts_par_port[p]))
            dif = [abs(b[1] - a[1]) for a, b in zip(ex, ex[1:]) if a[2] != b[2]]
            d[cles[p]] += [float(np.mean(dif)) if dif else None, float(np.percentile(dif, 95)) if dif else None]
        json.dump(d, open(f, 'w'))
    return {p: d[cles[p]] for p in consts_par_port}

# ---------------------------------------------------------------- référence des hauteurs
# Ports français : zéro hydrographique du SHOM (zéro des cartes, celui des annuaires), grâce au niveau moyen publié dans les
# Références Altimétriques Maritimes (outils/marees_ram.json, Licence Ouverte 2.0) : hauteur = marée calculée autour du niveau moyen + NM.
# Ailleurs : plus basse mer astronomique calculée sur 19 ans (proche du zéro des cartes local, sans être officiel).
# Comparaison au SHOM le 14/12/2026 (4 pleines et basses mers) : avec le zéro du SHOM, écart moyen +0,02 m à Brest, +0,05 m à Dunkerque,
# +0,07 m à Saint-Malo, +0,15 m au Havre ; avec la plus basse mer calculée seule : −0,38 m à Brest, +0,20 m à Dunkerque.
RAM_KM = 3.0
def references(ST):
    try: sites = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'marees_ram.json'), encoding='utf-8'))['sites']
    except Exception as e: log('références du SHOM illisibles :', e); sites = []
    ref = {}
    for pid, nom, la, lo, *_ in PORTS:
        if pid not in ST: continue
        c = [(km(la, lo, x['la'], x['lo']), x) for x in sites if x.get('nm') is not None and x.get('pbma') is not None]
        d, x = min(c, key=lambda q: q[0], default=(1e9, None))
        lat = -ST[pid][0]   # profondeur de la plus basse mer calculée sous le niveau moyen
        # garde-fou : le zéro du SHOM doit être cohérent avec la marée calculée (NM − PBMA ≈ plus basse mer calculée, à 0,6 m près)
        if x and d <= RAM_KM and abs(x['nm'] - x['pbma'] - lat) < 0.6:
            ref[pid] = dict(type='zh', nm=x['nm'], phma=x.get('phma'), site=x['site'])
            log(f'  {nom} : zéro des cartes du SHOM ({x["site"]}, {d:.1f} km), niveau moyen {x["nm"]:.2f} m (plus basse mer calculée : {lat:.2f} m sous le niveau moyen)')
        else:
            ref[pid] = dict(type='pbma', nm=lat, phma=None, site=None)
            if x and d <= RAM_KM: log(f'  {nom} : site SHOM {x["site"]} écarté (NM {x["nm"]} − PBMA {x["pbma"]} loin de {lat:.2f} m)')
    return ref

# ---------------------------------------------------------------- surcote : effet de la pression (baromètre inverse)
def pressions(ports_ok):
    out = {}
    for k in range(0, len(ports_ok), 50):
        lot = ports_ok[k:k + 50]
        try:
            la = ','.join(f'{p[2]:.3f}' for p in lot); lo = ','.join(f'{p[3]:.3f}' for p in lot)
            r = requests.get('https://api.open-meteo.com/v1/forecast', params=dict(latitude=la, longitude=lo, hourly='pressure_msl', forecast_days=3, timezone='UTC'), headers=UA, timeout=90)
            r.raise_for_status(); j = r.json(); j = j if isinstance(j, list) else [j]
            for p, x in zip(lot, j):
                tt = [dt.datetime.fromisoformat(s).replace(tzinfo=dt.timezone.utc).timestamp() for s in x['hourly']['time']]
                out[p[0]] = (np.array(tt), np.array([v if v is not None else np.nan for v in x['hourly']['pressure_msl']], float))
        except Exception as e:
            log('pression (Open-Meteo) indisponible :', e)
    return out

def r2(x, n=2): return None if x is None or not np.isfinite(x) else round(float(x), n)

# ---------------------------------------------------------------- programme
def main():
    now = dt.datetime.now(dt.timezone.utc)
    auj = now.astimezone(PARIS).date()
    debut = dt.datetime(auj.year, auj.month, auj.day, tzinfo=PARIS)
    t_deb = debut.timestamp()
    for vieux in ('ticon_france.json', 'zh.json'):   # caches de la version 2 (France seule)
        if os.path.exists(os.path.join(CACHE, vieux)): os.remove(os.path.join(CACHE, vieux))
    stations = constantes()
    assoc = associer(stations)
    consts = {}
    for pid, s in assoc.items():
        ok, ko = noms_ok(s['c'])
        if ko: log(f'  {pid} : composantes ignorées {ko}')
        consts[pid] = ok
    if 'brest' not in consts: raise RuntimeError('pas de constantes pour Brest : coefficients impossibles')
    noms = sorted({nom_pytmd(n) for c in consts.values() for n in c})
    log(f'{len(consts)} ports sur {len(PORTS)}, {len(noms)} composantes')

    # contrôle : coefficients connus du SHOM (marées dites « du siècle »)
    try:
        for d0, attendu in [((2015, 3, 20), '118-119 les 20-21 mars 2015 (SHOM)'), ((2015, 9, 27), '117 les 28-29 septembre 2015 (SHOM)')]:
            a = dt.datetime(*d0, tzinfo=PARIS).timestamp()
            cs = coefficients(consts['brest'], a, a + 3 * 86400)
            log('contrôle coefficients :', ', '.join(f'{iso(t)[:16]} {c}' for t, c in cs), '— attendu', attendu)
    except Exception as e: log('contrôle impossible :', e)

    ST = stats_port(consts, noms, {p: f'{p}@{assoc[p]["la"]:.3f}_{assoc[p]["lo"]:.3f}' for p in consts})
    REF = references(ST)
    res = dict(date=auj.isoformat(), maj=now.strftime('%Y-%m-%dT%H:%MZ'), version=VERSION)

    # coefficients : aujourd'hui → +31 jours (heure de Paris)
    co = coefficients(consts['brest'], t_deb - 18 * 3600, t_deb + 33 * 86400)
    par_jour = {}
    for t, c in co:
        d = dt.datetime.fromtimestamp(t, PARIS).date()
        par_jour.setdefault(d, []).append(dict(h=iso(t), c=c))
    jours = []
    for k in range(32):
        d = auj + dt.timedelta(days=k)
        L = par_jour.get(d, [])
        jours.append(dict(date=d.isoformat(), c=[x['c'] for x in L], pm=[x['h'] for x in L], max=max([x['c'] for x in L], default=None)))
    res['coef'] = dict(ref='Brest', unite_m=U_BREST, jours=jours)
    # grandes marées (max ≥ 95), regroupées
    gm, cur = [], None
    for j in jours:
        if j['max'] is not None and j['max'] >= 95:
            if cur and (dt.date.fromisoformat(j['date']) - dt.date.fromisoformat(cur['fin'])).days == 1:
                cur['fin'] = j['date']
                if j['max'] > cur['c']: cur['c'], cur['pic'] = j['max'], j['date']
            else:
                cur = dict(debut=j['date'], fin=j['date'], pic=j['date'], c=j['max']); gm.append(cur)
        else: cur = None
    for g in gm:
        g['tres_grande'] = g['c'] >= 110
        g['quand'] = jour_txt(dt.date.fromisoformat(g['pic']), auj)
    res['grandes'] = gm
    res['coef']['aujourdhui'] = jours[0]['c']; res['coef']['demain'] = jours[1]['c']

    # ports : pleines et basses mers sur 8 jours (heure locale du port) ; jour.json : aujourd'hui et demain, courbe du jour au pas de 20 min ; ports/<id>.json : 8 jours, courbe au pas de 10 min
    t = np.arange(t_deb - 36 * 3600, t_deb + 10 * 86400, 60.0)
    P = Pred(t, noms)
    pres = pressions([p for p in PORTS if p[0] in consts])
    ports = []
    for pid, nom, la, lo, pays, zone, tzn in PORTS:
        if pid not in consts: continue
        try:
            tz = ZoneInfo(tzn)
            aujL = now.astimezone(tz).date()
            dL = dt.datetime(aujL.year, aujL.month, aujL.day, tzinfo=tz); tL = dL.timestamp()
            fin8 = (dL + dt.timedelta(days=8)).timestamp()
            zmin, zmax, mmoy, mviv = ST[pid]
            R = REF[pid]; nm = R['nm']
            h = P.hauteur(consts[pid]) + nm   # au-dessus du zéro des cartes du SHOM (type zh) ou de la plus basse mer calculée (type pbma)
            ex = [e for e in extremes(t, h) if tL - 1800 <= e[0] < fin8]
            coef_ok = Z_COEF.get(zone, False)
            lag = retard_m2(consts[pid], consts['brest']) * 3600 if coef_ok else 0
            def coef_de(tx):
                # coefficient d'une pleine mer : celui de la pleine mer de Brest qui lui correspond (décalée du retard habituel du port, à 3 h près)
                if not coef_ok or not co: return None
                b = min(co, key=lambda c: abs(tx - c[0] - lag))
                return b[1] if abs(tx - b[0] - lag) < 3 * 3600 else None
            pm = [dict(h=iso(e[0], tz), z=r2(e[1]), **({'coef': coef_de(e[0])} if coef_ok else {})) for e in ex if e[2] == 'PM']
            bm = [dict(h=iso(e[0], tz), z=r2(e[1])) for e in ex if e[2] == 'BM']
            # marnage de chaque jour (local) : écart entre la plus haute et la plus basse mer du jour
            mj = {}
            for e in ex: mj.setdefault(dt.datetime.fromtimestamp(e[0], tz).date().isoformat(), []).append(e[1])
            marn = {d: r2(max(v) - min(v)) for d, v in mj.items() if len(v) >= 2}
            k0 = int(round((tL - t[0]) / 60))
            c20 = [r2(v, 1) if mviv and mviv > 2 else r2(v) for v in h[k0:k0 + 24 * 60 + 1:20]]
            c10 = [r2(v) for v in h[k0:k0 + 8 * 24 * 60 + 1:10]]
            sur = None
            if pid in pres:
                tp, pp = pres[pid]
                for x, e in zip(pm, [e for e in ex if e[2] == 'PM']):
                    tx = e[0]
                    if tx > now.timestamp() + 60 * 3600 or tx < now.timestamp() - 3600: continue
                    pv = float(np.interp(tx, tp, pp))
                    if not np.isfinite(pv): continue
                    eff = round(1013.25 - pv)   # cm, baromètre inverse : 1 hPa ≈ 1 cm
                    if abs(eff) >= 15 and (sur is None or abs(eff) > abs(sur['cm'])):
                        sur = dict(cm=eff, h=x['h'], pression=round(pv), coef=x.get('coef'))
            j2 = (aujL + dt.timedelta(days=2)).isoformat()
            ports.append(dict(id=pid, nom=nom, pays=pays, zone=zone, la=la, lo=lo, tz=tzn, coef=coef_ok,
                              pm=[x for x in pm if x['h'][:10] < j2], bm=[x for x in bm if x['h'][:10] < j2],
                              courbe=dict(t0=dL.isoformat(timespec='minutes'), pas_min=20, z=c20),
                              marnage=marn.get(aujL.isoformat()), marnage_moy=r2(mmoy), marnage_vives=r2(mviv), faible=bool(mviv is not None and mviv < 0.6), zmax=r2(R['phma'] if R['phma'] is not None else zmax + nm), ref=R['type'], surcote=sur))
            json.dump(dict(id=pid, nom=nom, tz=tzn, date=aujL.isoformat(), maj=res['maj'], ref=R['type'], pm=pm, bm=bm, marnage=marn,
                           courbe=dict(t0=dL.isoformat(timespec='minutes'), pas_min=10, z=c10)),
                      open(os.path.join(OUT, 'ports', f'{pid}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        except Exception as e:
            log(nom, ':', e); traceback.print_exc()
    res['ports'] = ports
    zb = []
    for zid, znom, zc, zco in ZONES:
        ids = [p['id'] for p in ports if p['zone'] == zid]
        if not ids: continue
        bb, l360 = zone_bbox(zid, 1.5)
        zb.append(dict(id=zid, nom=znom, court=zc, coef=zco, ports=ids, bbox=[round(v, 2) for v in bb], lon360=l360))
    res['zones'] = zb
    res['retires'] = [p[1] for p in PORTS if p[0] not in consts]

    # ---------------------------------------------------------------- textes
    cj = jours[0]['max']; cd = jours[1]['max']
    hier, fh, mem = None, os.path.join(CACHE, 'hier.json'), {}
    if os.path.exists(fh):
        try: mem = json.load(open(fh))
        except Exception: mem = {}
    if mem.get('date') == auj.isoformat(): hier = mem.get('prev')
    elif mem.get('date'): hier = dict(date=mem['date'], c=mem.get('c'))
    proch = gm[0] if gm else None
    def trouve(pid): return next((p for p in ports if p['id'] == pid), None)
    if proch and proch['pic'] == auj.isoformat():
        titre = f'{"Très grande" if proch["tres_grande"] else "Grande"} marée aujourd’hui : coefficient {proch["c"]}'
    elif proch and (dt.date.fromisoformat(proch['debut']) - auj).days <= 7:
        titre = f'{"Très grande" if proch["tres_grande"] else "Grande"} marée {proch["quand"]} : coefficient {proch["c"]}'
    elif cj is not None and cj < 45:
        titre = f'Mortes-eaux : la mer bouge peu (coefficient {cj})'
    elif cj is not None and cd is not None:
        titre = f'Coefficient {cj} aujourd’hui, {"en hausse" if cd > cj else "en baisse"}'
    else: titre = 'Marées du jour'
    sm = trouve('saint-malo') or trouve('brest')
    texte = ''
    if sm and sm['bm'] and sm['pm']:
        b = next((x for x in sm['bm'] if dt.datetime.fromisoformat(x['h']).timestamp() > now.timestamp() - 1800), sm['bm'][0])
        p_ = next((x for x in sm['pm'] if dt.datetime.fromisoformat(x['h']) > dt.datetime.fromisoformat(b['h'])), None)
        texte = f'À {sm["nom"]}, {"aujourd’hui " if dt.datetime.fromisoformat(b["h"]).date() == auj else "demain "}la mer descend jusqu’à {fr1(b["z"])} m à {hm(dt.datetime.fromisoformat(b["h"]).timestamp())}'
        if p_: texte += f' et remonte à {fr1(p_["z"])} m à {hm(dt.datetime.fromisoformat(p_["h"]).timestamp())}'
        texte += '.'
    if cj is not None and cj >= 95:
        texte += ' Belle occasion pour la pêche à pied, mais la mer remonte vite : surveillez l’heure.'
    elif proch:
        texte += f' Prochaine grande marée {proch["quand"]} (coefficient {proch["c"]}).'
    res['titre'], res['texte'] = titre, texte.strip()
    if cj is not None:
        tend = [j['max'] for j in jours[:8] if j['max'] is not None]
        k = int(np.argmax(tend)) if tend else 0; kmin = int(np.argmin(tend)) if tend else 0
        if len(tend) > 1 and tend[1] > tend[0]: ph = f'Les coefficients montent : {cj} aujourd’hui, {tend[k]} {jour_txt(auj + dt.timedelta(days=k), auj)}.'
        else: ph = f'Les coefficients baissent : {cj} aujourd’hui, {tend[kmin]} {jour_txt(auj + dt.timedelta(days=kmin), auj)}.'
        res['phrase'] = ph
    else: res['phrase'] = None
    neuf = []
    if hier and hier.get('c') is not None and cj is not None:
        dc = cj - hier['c']
        neuf.append(dict(t=f'Coefficient {cj}', x=f'{"+" if dc >= 0 else "−"}{abs(dc)} par rapport à hier ({hier["c"]})'))
    if proch:
        neuf.append(dict(t=f'{"Très grande" if proch["tres_grande"] else "Grande"} marée {proch["quand"]}', x=f'Coefficient {proch["c"]} à Brest' + (f', du {jour_txt(dt.date.fromisoformat(proch["debut"]), auj)} au {jour_txt(dt.date.fromisoformat(proch["fin"]), auj)}' if proch['debut'] != proch['fin'] else '')))
    if ports:
        pm_ = max((p for p in ports if p['marnage']), key=lambda p: p['marnage'], default=None)
        if pm_: neuf.append(dict(t=f'Plus grand marnage : {pm_["nom"]}', x=f'{fr1(pm_["marnage"])} m entre la basse et la pleine mer aujourd’hui'))
    sur = [p for p in ports if p['surcote'] and p['surcote']['cm'] >= 20]
    if sur:
        s0 = max(sur, key=lambda p: p['surcote']['cm'])
        x = f'Basses pressions ({s0["surcote"]["pression"]} hPa) : la mer pourrait monter d’environ {s0["surcote"]["cm"]} cm de plus que prévu à la pleine mer de {s0["surcote"]["h"][11:13].lstrip("0") or "0"} h {s0["surcote"]["h"][14:16]}'
        if (s0['surcote'].get('coef') or 0) >= 95: x += ', avec un fort coefficient : prudence sur les côtes basses'
        neuf.append(dict(t=f'Mer plus haute que prévu possible à {s0["nom"]}', x=x))
    res['neuf'] = neuf[:3]
    res['sources'] = ('Prédictions calculées par Embellie (analyse harmonique) à partir des constantes TICON-3 '
                      '(Hart-Davis, Dettmering, Seitz, DGFI-TUM, PANGAEA, licence CC BY 4.0), elles-mêmes tirées des enregistrements GESLA-3 '
                      'des marégraphes du monde entier. Coefficients : référence Brest, définition du SHOM (unité 3,05 m). '
                      'Hauteurs : ports français au-dessus du zéro des cartes du SHOM (niveau moyen tiré des Références Altimétriques Maritimes du SHOM, Licence Ouverte 2.0), '
                      'autres ports au-dessus de la plus basse mer astronomique calculée. '
                      'Effet de la pression : Open-Meteo. Côtes : Natural Earth (domaine public). Ce ne sont pas les prédictions officielles '
                      '(SHOM, Service hydrographique du Canada…) : pour la navigation, utilisez les annuaires officiels.')
    res['precision'] = ('Prédictions maison, comparées aux annuaires du SHOM : heures à quelques minutes près dans la plupart des ports (jusqu’à une demi-heure au Havre, '
                        'où la mer reste haute longtemps) ; hauteurs à 10 cm près en moyenne à Brest et Dunkerque, jusqu’à 20-25 cm à Saint-Malo et au Havre. '
                        'Dans les ports français, les hauteurs sont comptées depuis le zéro des cartes du SHOM, comme dans les annuaires ; ailleurs, depuis la plus basse mer calculée, '
                        'qui peut différer de quelques dizaines de centimètres du zéro des cartes local. Coefficients vérifiés sur les grandes marées de mars et septembre 2015 '
                        '(1 à 2 points d’écart avec le SHOM). Le vent et la pression ajoutent ou retirent souvent plusieurs dizaines de centimètres.')
    json.dump(dict(date=auj.isoformat(), c=cj, prev=hier), open(fh, 'w'))
    json.dump(res, open(os.path.join(OUT, 'jour.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    log('jour.json écrit :', titre, '|', len(ports), 'ports |', 'coef', jours[0]['c'], '| grandes', [(g['pic'], g['c']) for g in gm], '| retirés', res['retires'])

if __name__ == '__main__':
    main()
