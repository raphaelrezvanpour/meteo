"""Essai jetable (agent neige) : 1) montagne.calcule sur IFS seul (NH = 0) pour voir la limite basse « isothermie » (champ lb) ;
2) AROME-PI fabriqué dans un dossier à part pour vérifier le plan verglas de pi/lpn.json. Ne publie rien."""
import os, sys, json, time, datetime as dt, numpy as np
sys.path.insert(0, os.getcwd()); sys.path.insert(0, os.path.join(os.getcwd(), 'outils'))
os.makedirs('essai_neige', exist_ok=True)
NOTE = []
def note(*a):   # résumé lisible sans le journal : annotations GitHub (au plus 10 par étape)
    t = ' '.join(str(x) for x in a); print(t, flush=True); NOTE.append(t)
def vide():
    txt = '\n'.join(NOTE); NOTE.clear(); k = 0
    while txt and k < 9:
        print('::notice title=essai neige ' + str(k) + '::' + txt[:3500].replace('%', '%25').replace('\r', '').replace('\n', '%0A'), flush=True); txt = txt[3500:]; k += 1
def ifs_test():
    import montagne as M
    t0 = time.time(); now = dt.datetime.now(dt.timezone.utc); run = f'{now:%Y-%m-%dT%H}:00:00Z'
    REC = []; orig = M.abaisse; M.abaisse = lambda tp, vz, lim, h0: (REC.append((np.array(tp), np.array(vz))), orig(tp, vz, lim, h0))[1]
    R = M.calcule(run, 0, M.Arome())
    if REC:
        tp = np.concatenate([a for a, _ in REC]); vz = np.concatenate([b for _, b in REC]); f = tp >= 1
        note('vent à la limite (km/h) pendant les heures >= 1 mm/h : centiles 10/50/90', np.percentile(vz[f], [10, 50, 90]).round(0).tolist() if f.any() else '-', '; toutes heures', np.percentile(vz, [10, 50, 90]).round(0).tolist(),
             '; histogramme 0-10-20-30-40-60+ :', np.histogram(vz[f], [0, 10, 20, 30, 40, 60, 999])[0].tolist() if f.any() else '-', '; pluie >= 1,5 mm/h :', int((tp >= 1.5).sum()), '>= 2 :', int((tp >= 2).sum()))
    note('montagne (IFS seul) en', round(time.time() - t0), 's ; run IFS', R['ifs'], ';', R['heures'], 'heures')
    n_h = n_p = n_lb = 0; L = []
    for s in R['stations']:
        lb, lim, r = np.array(s['lb']), np.array(s['lim']), np.array(s['r'][1]); n_h += len(lb); n_p += int((r >= 1).sum()); k = np.where(lb >= 0)[0]; n_lb += len(k)
        if len(k): L.append((s['n'], [(int(i) + 1, int(lim[i]), int(lb[i]), round(float(r[i]), 1)) for i in k[:8]]))
    note(f'heures-stations : {n_h} ; pluie >= 1 mm/h au milieu : {n_p} ; limite basse affichée : {n_lb}')
    for n, x in L: note('  ', n, '(heure, limite, basse, mm/h)', x)
    vz = [(s['n'], int(np.argmax(s['r'][1])) + 1, round(max(s['r'][1]), 1)) for s in R['stations']]; note('pluie max par station (heure, mm/h) :', sorted(vz, key=lambda x: -x[2])[:12])
    note('lb de', R['stations'][0]['n'], ':', R['stations'][0]['lb'][:10], '... run', run)
    json.dump(R, open('essai_neige/montagne_ifs.json', 'w'), ensure_ascii=False, separators=(',', ':'))
def pi_test():
    os.environ['RADAR_DIR'] = 'essai_neige/radar'; os.environ['PI_FORCE'] = '1'; os.makedirs('essai_neige/radar', exist_ok=True)
    sys.argv = ['aromepi.py', 'essai_neige/radar']
    import aromepi as A
    A.main()
    L = json.load(open('essai_neige/radar/pi/lpn.json')); b = np.frombuffer(__import__('base64').b64decode(L['m']), 'uint8'); P = L['nj'] * L['ni']; nh = len(L['h'])
    note('pi/lpn.json : run', L['t0'], 'vg =', L.get('vg'), '; octets', b.size, 'attendus', (2 * nh + nh) * P)
    if L.get('vg'):
        V = b[2 * nh * P:].reshape(nh, L['nj'], L['ni'])
        for x, h in enumerate(L['h']):
            j, i = np.where(V[x] >= 128); note('  heure', h, ':', len(j), 'cases verglas possibles', [(round(L['la0'] - L['pas'] * jj, 1), round(L['lo0'] + L['pas'] * ii, 1)) for jj, ii in list(zip(j, i))[:6]])
for f in (ifs_test,):
    try: f()
    except Exception as e: import traceback; traceback.print_exc(); note('ÉCHEC', f.__name__, repr(e)[:400])
vide()
