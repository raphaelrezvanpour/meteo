"""Cartes des modèles : extracteur IFS (CEPMMT / ECMWF, données ouvertes 0,25°, licence CC BY 4.0), selon l'interface du socle
(outils/cartes_modeles_multi.py ifs). Autonome : INFO, run_dispo(), echeances(run), champs(run, echs).

Source : https://data.ecmwf.int/forecasts/<AAAAMMJJ>/<HH>z/ifs/0p25/oper/ ; un fichier GRIB2 par échéance et son index JSON
(une ligne par message, avec _offset et _length) : on ne télécharge que les messages utiles, par requêtes partielles regroupées.
Champs pris :
  surface : msl -> pmer (Pa) ; 2t -> t2 (K) ; 10u, 10v -> u, v (m/s) ; 10fg -> raf (m/s, rafale max depuis l'échéance précédente, absente à +0 h) ;
            tp -> tp, sf -> sn (m d'eau cumulés depuis le run -> mm) ; lcc, mcc, hcc -> cl, cm, ch (0-1 -> %) ; mucape -> cape (J/kg) ;
  niveaux de pression 1000, 925, 850, 700, 600, 500, 400 hPa : t (K), gh (m géopotentiels -> z en m²/s²), r (%).
Absent des données ouvertes : le grésil (gr non fourni), les niveaux 950, 900, 800, 750 hPa (iso 0 et limite pluie-neige sur 7 niveaux).
Runs : 00 et 12 UTC vont à +240 h (3 h jusqu'à +144 h) ; 06 et 18 UTC s'arrêtent à +90 h : on ne les prend pas. Échéances : 3 h jusqu'à +48 h, puis 6 h jusqu'à +240 h.
Grille : 0,25°, découpée de -16 à 22° de longitude et de 34 à 60° de latitude (latitude décroissante, jpos = 0).
Essai seul (avec réseau) : python outils/cartes_modeles_src_ifs.py [échéance] -> affiche les champs et leurs plages."""
import os, sys, json, time, datetime as dt, numpy as np, requests, eccodes as ec
from concurrent.futures import ThreadPoolExecutor

INFO = {'mod': 'ifs', 'nom': 'IFS 0,25°', 'res': 0.25, 'source': 'CEPMMT (ECMWF), modèle IFS, données ouvertes', 'licence': 'CC BY 4.0'}
B = 'https://data.ecmwf.int/forecasts'
LO0, LO1, LA0, LA1 = -16., 22., 34., 60.
NIV = [1000, 925, 850, 700, 600, 500, 400]   # de bas en haut
RAF = ('10fg', '10fg3', 'max_10fg3', '10fg6', 'max_10fg6', 'i10fg', 'max_i10fg')   # rafale : le nom change selon l'échéance (le premier trouvé est pris)
SFC = ('msl', '2t', '10u', '10v', 'tp', 'sf', 'lcc', 'mcc', 'hcc', 'mucape', 'sd', 'rsn') + RAF
NOM = {'msl': 'pmer', '2t': 't2', '10u': 'u', '10v': 'v', 'lcc': 'cl', 'mcc': 'cm', 'hcc': 'ch', 'mucape': 'cape'}
GRILLE = dict(la0=LA1, lo0=LO0, dla=.25, dlo=.25, nj=int(round((LA1 - LA0) / .25)) + 1, ni=int(round((LO1 - LO0) / .25)) + 1, jpos=0)
# courant-jet (vent et géopotentiel à 300 hPa) et vue Europe-Atlantique (60 W - 40 E, 25 - 72 N : pression, 500 hPa, 300 hPa)
JET = ('u', 'v', 'gh'); EU = {('msl', 0), ('gh', 500), ('u', 300), ('v', 300), ('gh', 300)}
GRILLE_EU = dict(la0=72., lo0=-60., dla=.25, dlo=.25, nj=int(round((72 - 25) / .25)) + 1, ni=int(round((40 + 60) / .25)) + 1, jpos=0)
def log(*a): print(*a, flush=True)

def _dt(run): return dt.datetime.fromisoformat(run.replace('Z', '+00:00'))
def _url(run, s, e): d = _dt(run); return f'{B}/{d:%Y%m%d}/{d:%H}z/ifs/0p25/oper/{d:%Y%m%d%H}0000-{s}h-oper-fc.{e}'

def echeances(run): return list(range(0, 49, 3)) + list(range(54, 241, 6))   # 10 jours : 3 h jusqu'à +48 h, puis 6 h jusqu'à +240 h (comme Météociel)

def run_dispo():
    """Le run de 00 ou 12 UTC le plus récent dont la dernière échéance (+240 h) est publiée."""
    now = dt.datetime.now(dt.timezone.utc); t = now.replace(hour=now.hour // 12 * 12, minute=0, second=0, microsecond=0)
    for i in range(6):
        r = (t - dt.timedelta(hours=12 * i)).strftime('%Y-%m-%dT%H:00:00Z')
        try:
            if requests.get(_url(r, echeances(r)[-1], 'index'), timeout=30).status_code == 200: return r
        except requests.RequestException as e: log('IFS : index inaccessible', repr(e)[:100])
        log('run IFS', r, 'incomplet')
    return None

def _decoupe(msg, GR=GRILLE):
    """Message GRIB2 global -> grille découpée (latitude décroissante, longitudes de LO0 à LO1 sans coupure)."""
    g = ec.codes_new_from_message(msg)
    try:
        ni, nj = ec.codes_get(g, 'Ni'), ec.codes_get(g, 'Nj'); la0 = ec.codes_get(g, 'latitudeOfFirstGridPointInDegrees'); lo0 = ec.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
        dla, dlo = ec.codes_get(g, 'jDirectionIncrementInDegrees'), ec.codes_get(g, 'iDirectionIncrementInDegrees'); jpos = ec.codes_get(g, 'jScansPositively')
        v = ec.codes_get_values(g).reshape(nj, ni).astype('f4')
    finally: ec.codes_release(g)
    las = GR['la0'] - .25 * np.arange(GR['nj']); los = GR['lo0'] + .25 * np.arange(GR['ni'])
    jj = np.round(((las - la0) if jpos else (la0 - las)) / dla).astype(int); ii = np.round(((los - lo0) % 360) / dlo).astype(int) % ni
    return v[np.ix_(jj, ii)]

def _plages(idx):
    idx = sorted(idx, key=lambda e: e['_offset']); out = []
    for e in idx:
        if out and out[-1][1] == e['_offset']: out[-1][1] = e['_offset'] + e['_length']; out[-1][2].append(e)
        else: out.append([e['_offset'], e['_offset'] + e['_length'], [e]])
    return out

def _echeance(run, s):
    """Champs bruts d'une échéance : {(param, niveau): grille}."""
    for essai in range(6):
        try:
            idx = [json.loads(l) for l in requests.get(_url(run, s, 'index'), timeout=60).text.splitlines() if l.strip()]
            voulus = [e for e in idx if (e.get('levtype') == 'sfc' and e['param'] in SFC) or (e.get('levtype') == 'pl' and e['param'] in ('t', 'gh', 'r') and int(e.get('levelist', 0)) in NIV)
                      or (e.get('levtype') == 'pl' and e['param'] in JET and int(e.get('levelist', 0)) == 300)]
            o = {}
            if s and not any(e['param'] in RAF for e in voulus): log('  IFS +', s, 'h : pas de rafale dans l\'index ; champs de surface :', sorted({e['param'] for e in idx if e.get('levtype') == 'sfc'}))
            for a, b, es in _plages(voulus):
                q = requests.get(_url(run, s, 'grib2'), headers={'Range': f'bytes={a}-{b - 1}'}, timeout=120)
                if q.status_code != 206: raise RuntimeError(f'HTTP {q.status_code}')
                for e in es:
                    cle = (e['param'], int(e.get('levelist', 0)) if e.get('levtype') == 'pl' else 0); m = q.content[e['_offset'] - a:e['_offset'] - a + e['_length']]
                    o[cle] = _decoupe(m)
                    if cle in EU: o[('eu',) + cle] = _decoupe(m, GRILLE_EU)
            return o
        except Exception as x: log('  IFS +', s, 'h : nouvel essai', repr(x)[:120]); time.sleep(5 * (essai + 1))
    raise RuntimeError(f'IFS +{s} h impossible')

def _forme(o, h):
    F = {'_grille': dict(GRILLE)}
    for p, n in NOM.items():
        if (p, 0) in o: F[n] = o[p, 0].astype('f4')
    r = next((p for p in RAF if (p, 0) in o), None)
    if r: F['raf'] = o[r, 0].astype('f4')
    for n in ('cl', 'cm', 'ch'):
        if n in F and np.nanmax(F[n]) <= 1.5: F[n] = F[n] * 100
    if 'cape' in F: F['cape'] = np.clip(np.nan_to_num(F['cape']), 0, None)
    if ('tp', 0) in o: F['tp'] = np.clip(o['tp', 0] * 1000, 0, None).astype('f4')
    if ('sf', 0) in o: F['sn'] = np.clip(o['sf', 0] * 1000, 0, None).astype('f4')
    if ('sd', 0) in o:   # neige au sol : sd en m d'équivalent en eau ; épaisseur = sd × 1000 / densité (rsn si publiée, sinon 300 kg/m³)
        rho = np.clip(o['rsn', 0], 100, 500) if ('rsn', 0) in o else 300.
        F['sd'] = np.clip(np.nan_to_num(o['sd', 0]) * 1000 / rho, 0, 60).astype('f4')
    if h == 0:   # à +0 h, les cumuls valent 0 (IFS peut ne pas les fournir) ; pas de rafale
        for n in ('tp', 'sn'): F[n] = np.zeros((GRILLE['nj'], GRILLE['ni']), 'f4')
        F.pop('raf', None)
    niv = [n for n in NIV if ('t', n) in o and ('gh', n) in o]
    if 850 in niv and 500 in niv:
        F['niv'] = dict(p=niv, t=np.stack([o['t', n] for n in niv]).astype('f4'), z=np.stack([o['gh', n] * 9.80665 for n in niv]).astype('f4'))
        if all(('r', n) in o for n in niv): F['niv']['r'] = np.stack([o['r', n] for n in niv]).astype('f4')
    if all((c, 300) in o for c in JET): F.update(u300=o['u', 300].astype('f4'), v300=o['v', 300].astype('f4'), z300=(o['gh', 300] * 9.80665).astype('f4'))
    if all(('eu',) + c in o for c in EU):   # vue Europe-Atlantique : sa propre grille, mêmes unités que la vue France
        F['europe'] = dict(_grille=dict(GRILLE_EU), pmer=o['eu', 'msl', 0].astype('f4'), z500=o['eu', 'gh', 500].astype('f4'),
                           u300=o['eu', 'u', 300].astype('f4'), v300=o['eu', 'v', 300].astype('f4'), z300=(o['eu', 'gh', 300] * 9.80665).astype('f4'))
    return F

def champs(run, echs):
    """Générateur (h, F) dans l'ordre des échéances ; téléchargements en parallèle (6 échéances à la fois)."""
    with ThreadPoolExecutor(6) as ex:
        for h, o in zip(echs, ex.map(lambda s: _echeance(run, s), echs)):
            F = _forme(o, h)
            if 'pmer' not in F: raise RuntimeError(f'IFS +{h} h : pas de pression au niveau de la mer')
            yield h, F

if __name__ == '__main__':
    r = run_dispo(); log('run', r)
    if r:
        for h, F in champs(r, [int(sys.argv[1]) if len(sys.argv) > 1 else 3]):
            for k, v in F.items():
                if k == '_grille': log(k, v)
                elif k == 'niv': log('niv', v['p'], {c: (v[c].shape, float(np.nanmin(v[c])), float(np.nanmax(v[c]))) for c in ('t', 'z', 'r') if c in v})
                else: log(k, v.shape, round(float(np.nanmin(v)), 2), round(float(np.nanmax(v)), 2))
