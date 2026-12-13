"""ESSAI (jetable) : prévisions passées de chaque modèle séparément (Open-Meteo « Previous Runs »), pour les stations du cache appr/,
afin de mesurer sur ~60 jours l'erreur de chaque modèle selon le délai. Sortie : poids_om/F.npz (stations x jours x modèles x délais x 24 h, dixièmes de °C)."""
import datetime as dt, json, os, time, numpy as np, requests
MOD = {'aro': 'meteofrance_arome_france_hd', 'arp': 'meteofrance_arpege_europe', 'icon': 'icon_eu', 'ifs': 'ecmwf_ifs025', 'gfs': 'gfs_global'}
DEL = list(range(0, 6)); VIDE = -32768; PAS = int(os.environ.get('UN_SUR', 3)); LOT, NJ = 10, 31
st = json.load(open('appr/_stations.json'))[::PAS]
j1 = dt.date.today() - dt.timedelta(days=2); j0 = j1 - dt.timedelta(days=int(os.environ.get('JOURS', 60)))
jours = [j0 + dt.timedelta(days=i) for i in range((j1 - j0).days + 1)]; ij = {d.strftime('%Y-%m-%d'): i for i, d in enumerate(jours)}
F = np.full((len(st), len(jours), len(MOD), len(DEL), 24), VIDE, np.int16)
V = ['temperature_2m'] + [f'temperature_2m_previous_day{d}' for d in DEL[1:]]
t0 = time.time(); ok = ko = 0
def sauve():
    os.makedirs('poids_om', exist_ok=True)
    np.savez_compressed('poids_om/F.npz', F=F, st=np.array([s[0] for s in st]), meta=np.array([[s[1], s[2], s[3]] for s in st]), jours=np.array([int(d.strftime('%Y%m%d')) for d in jours]), mod=np.array(list(MOD)), dels=np.array(DEL))
for a in range(0, len(st), LOT):
    lot = st[a:a + LOT]
    for k in range(0, len(jours), NJ):
        d0, d1 = jours[k], jours[min(k + NJ, len(jours)) - 1]
        p = dict(latitude=','.join(f'{s[1]:.4f}' for s in lot), longitude=','.join(f'{s[2]:.4f}' for s in lot), elevation=','.join(f'{s[3]:.0f}' for s in lot),
                 hourly=','.join(V), models=','.join(MOD.values()), start_date=str(d0), end_date=str(d1), timezone='GMT')
        for e in range(4):
            try:
                r = requests.get('https://previous-runs-api.open-meteo.com/v1/forecast', params=p, timeout=120)
                if r.status_code == 429: print('429', r.text[:200], flush=True); time.sleep(65); continue
                r.raise_for_status(); break
            except Exception as x: print('échec', repr(x)[:120], flush=True); time.sleep(20 * (e + 1)); r = None
        if r is None or not r.ok: ko += 1; continue
        ok += 1; J = r.json(); J = J if isinstance(J, list) else [J]
        for i, j in enumerate(J):
            hh = j['hourly']['time']
            for m, (mk, mn) in enumerate(MOD.items()):
                for n, d in enumerate(DEL):
                    v = j['hourly'].get(f'{V[n]}_{mn}') or []
                    for t, x in zip(hh, v):
                        if x is not None and t[:10] in ij: F[a + i, ij[t[:10]], m, n, int(t[11:13])] = round(x * 10)
        print(f'lot {a // LOT + 1}, {d0} -> {d1} : ok ({time.time() - t0:.0f} s)', flush=True); time.sleep(5); sauve()
        if time.time() - t0 > 60 * float(os.environ.get('MAX_MIN', 30)): break
    if time.time() - t0 > 60 * float(os.environ.get('MAX_MIN', 30)): print('temps écoulé', flush=True); break
sauve()
print('fini :', ok, 'requêtes réussies,', ko, 'échouées ;', round(float((F != VIDE).mean()) * 100), '% de valeurs remplies')
