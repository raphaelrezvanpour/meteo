"""Mesures des stations Météo-France (dernières 24 h, toutes les heures) -> obs/AAAAMMJJHH.json.gz.
Sert à mesurer l'erreur de chaque modèle, à corriger ses biais et à recaler les premières heures.
Nécessite que la clé METEOFRANCE_CLE soit abonnée à « API Package Observations »."""
import datetime as dt, gzip, json, os, shutil, sys, time, requests

K = os.environ.get('METEOFRANCE_CLE', '')
if not K: sys.exit('pas de clé')
H = {'apikey': K, 'accept': '*/*'}
B = 'https://public-api.meteofrance.fr/public/DPPaquetObs'
GARDE = ('geo_id_insee', 'lat', 'lon', 'validity_time', 't', 'rr1', 'ff', 'fxi', 'dd', 'u', 'n', 'vv')
# noms possibles de la rafale maxi et de sa direction (cartes « Observé », outils/obs_carte.py) : gardés seulement quand ils sont remplis
# (les lecteurs de ces fichiers lisent les relevés par x.get(clé) : une clé en plus ne change rien pour eux)
PLUS = ('fxi10', 'fxy', 'fxi3s', 'raf', 'raf10', 'dxi', 'dxi10', 'dxy', 'pmer')
DEPS = [d for d in os.environ.get('OBS_DEPS', '').split(',') if d] or [f'{i:02d}' for i in range(1, 96) if i != 20] + ['2A', '2B']

def un(dep):
    for v in ('v2', 'v1'):
        for essai in range(3):
            try: r = requests.get(f'{B}/{v}/paquet/horaire', params={'id-departement': dep, 'format': 'json'}, headers=H, timeout=60)
            except requests.RequestException: time.sleep(10); continue
            if r.status_code == 429: time.sleep(20); continue
            if r.status_code == 200: return v, r.json()
            break
    return None, getattr(locals().get('r'), 'status_code', 'réseau')

CH = {}
def diag(d):
    """Diagnostic (obs/champs.json, à côté des relevés) : pour chaque clé rencontrée dans la réponse de l'API, nombre de valeurs non nulles et un exemple."""
    try:
        for x in d:
            for k, v in x.items():
                c = CH.setdefault(k, [0, None])
                if v is not None and v != '': c[0] += 1; c[1] = v if c[1] is None else c[1]
    except Exception: pass

def main():
    t0 = time.time(); L, vers, err = [], set(), {}
    for dep in DEPS:
        v, d = un(dep)
        if v is None: err[dep] = d; continue
        vers.add(v); L += [{**{k: x.get(k) for k in GARDE}, **{k: x[k] for k in PLUS if x.get(k) is not None}} for x in d]; diag(d)
        time.sleep(.7)   # 100 requêtes par minute au plus
    if not L: sys.exit(f'aucune mesure (codes : {sorted(set(err.values()))})')
    os.makedirs('obs', exist_ok=True); f = f"obs/{dt.datetime.now(dt.timezone.utc):%Y%m%d%H}.json.gz"
    with gzip.open(f, 'wt') as o: json.dump(L, o, separators=(',', ':'))
    shutil.copy(f, 'obs/dernieres.json.gz')
    try: json.dump({'t': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'releves': len(L), 'champs': {k: CH[k] for k in sorted(CH)}}, open('obs/champs.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), default=str)
    except Exception as e: print('diagnostic des champs non écrit :', repr(e)[:80])
    try:   # liste des stations (altitude), API « Données d'observation »
        r = requests.get('https://public-api.meteofrance.fr/public/DPObs/v2/liste-stations', headers=H, timeout=60); r.raise_for_status(); open('obs/stations.csv', 'wb').write(r.content)
    except Exception as e: print('liste des stations indisponible :', repr(e)[:120])
    print('observations :', len(L), 'mesures,', len({x['geo_id_insee'] for x in L}), 'stations, API', vers, 'en', round(time.time() - t0), 's ;', len(err), 'départements en erreur', flush=True)

if __name__ == '__main__': main()
