"""Essais réels (18/12) des corrections « fraîcheur des modèles », par le workflow générique (rien n'est publié) :

  python outils/fraicheur_essai.py sondes     sondes.py (tous les modèles), sondes de parallele.py (arpege, icon, ch2)
  python outils/fraicheur_essai.py ch2        lecture directe ICON-CH2 chez MeteoSwiss aux villes et aux communes, comparée à la copie Open-Meteo
                                              du MÊME run quand elle existe ; valeurs à Saint-Pierre-de-Chartreuse
  python outils/fraicheur_essai.py icon       modeles.icon_eu (session gardée, run complet le plus récent) aux villes et communes : durée
  python outils/fraicheur_essai.py retard     facteurs de retard (modeles.retard_run / facteur_retard) pour quelques cas
  python outils/fraicheur_essai.py relance    décision de outils/relance_collecte.py maintenant (sans rien lancer)
Plusieurs à la suite : python outils/fraicheur_essai.py sondes ch2 icon"""
import os, sys, subprocess, time, datetime as dt
sys.path.insert(0, '.')
import numpy as np
UTC = dt.timezone.utc
log = lambda *a: print(*a, flush=True)

def points():
    import collecte as C
    V, CO, SO = C.lieux_base()
    la = np.array([v['la'] for v in V] + [c[3] for c in CO] + [45.3418]); lo = np.array([v['lo'] for v in V] + [c[4] for c in CO] + [5.816])
    noms = [v['id'] for v in V] + [c[0] for c in CO] + ['saint-pierre-de-chartreuse']
    return la, lo, noms

def sondes_():
    import sondes, parallele as P
    t0 = time.time(); D = sondes.toutes(); log(f'sondes.toutes : {time.time() - t0:.1f} s')
    for m in ('arpege', 'icon', 'ch2', 'noaa', 'ifs'):
        t0 = time.time()
        try: log(f'parallele.sonde_run({m}) = {P.sonde_run(m)} ({time.time() - t0:.1f} s)')
        except Exception as e: log(f'parallele.sonde_run({m}) en échec : {e!r}'[:200])
    log('MeteoSwiss seul :', sondes.ch2_meteoswiss(), '; copie Open-Meteo seule :', sondes.ch2_openmeteo())

def ch2():
    import ich2, sondes
    la, lo, noms = points(); k = noms.index('saint-pierre-de-chartreuse')
    rm = sondes.ch2_meteoswiss(); log('run MeteoSwiss :', rm)
    t0 = time.time(); M = ich2.lire_meteoswiss(la, lo, r=rm); log(f'lire_meteoswiss : {time.time() - t0:.0f} s')
    if M is None: return
    log('clés :', sorted(M), '; points dans le domaine :', int(np.isfinite(M['oro']).sum()), 'sur', len(la), '; bord > 80 km :', int((M['bord'] > 80).sum()))
    log(f"Saint-Pierre-de-Chartreuse : relief du modèle {M['oro'][k]:.0f} m, bord {M['bord'][k]:.0f} km")
    H = M['h']
    for h in H[::6][:12]:
        T = M['run'] + dt.timedelta(hours=h)
        log(f"  +{h:3d} h ({T:%d/%m %H} UTC) : T {M['t'][h][k]:5.1f} °C | pluie cumulée {M['tp'][h][k]:5.1f} mm | neige cumulée {M.get('sn', {}).get(h, [np.nan] * len(la))[k]:5.1f} mm"
            f" | iso 0 {M['z0'].get(h, [np.nan] * len(la))[k]:5.0f} m")
    for nom in ('paris', 'lyon', 'grenoble', 'brest', 'marseille', 'strasbourg', 'nice', 'bordeaux'):
        if nom in noms: i = noms.index(nom); log(f"  {nom:12s} : bord {M['bord'][i]:4.0f} km, relief {M['oro'][i]:6.0f} m, T+{H[0]} h {M['t'][H[0]][i]:6.1f}")
    # même run dans la copie Open-Meteo ? (comparaison des deux lectures, points où les deux sont définis)
    try:
        D = ich2.Depot(); R = ich2.dernier_run(D)
        if R is None: log('copie Open-Meteo : aucun run'); return
        log('copie Open-Meteo : dernier run', R[0])
        if R[0] != M['run']:
            log('  run différent : comparaison avec le run MeteoSwiss', R[0]); M = ich2.lire_meteoswiss(la, lo, r=R[0])
        t0 = time.time(); O = ich2.lire_openmeteo(la, lo, D=D); log(f'lire_openmeteo : {time.time() - t0:.0f} s')
        hc = [h for h in M['h'] if h in O['t'] and h in O['tp']]
        dT = np.array([M['t'][h] - O['t'][h] for h in hc]); ok = np.isfinite(dT) & (M['bord'] > 80)[None, :] & (O['bord'] > 80)[None, :]
        dz = M['oro'] - O['oro']; okz = np.isfinite(dz) & (M['bord'] > 80) & (O['bord'] > 80)
        log(f"  points avec une part d'ICON-CH2 (bord > 30 km) : MeteoSwiss {int((M['bord'] > 30).sum())}, Open-Meteo {int((O['bord'] > 30).sum())} ; pleine (> 80 km) : {int((M['bord'] > 80).sum())} / {int((O['bord'] > 80).sum())}")
        log(f'  {len(hc)} heures communes ; relief : écart moyen {np.nanmean(dz[okz]):+.0f} m, absolu moyen {np.nanmean(np.abs(dz[okz])):.0f} m')
        log(f'  température : écart moyen {np.nanmean(dT[ok]):+.2f} °C, absolu moyen {np.nanmean(np.abs(dT[ok])):.2f} °C, |écart| > 2 °C : {100 * np.mean(np.abs(dT[ok]) > 2):.1f} %')
        dTz = np.array([(M['t'][h] + .0065 * M['oro']) - (O['t'][h] + .0065 * O['oro']) for h in hc]); log(f'  température ramenée au niveau de la mer : absolu moyen {np.nanmean(np.abs(dTz[ok])):.2f} °C')
        h1 = hc[-1]; P1, P2 = M['tp'][h1], O['tp'][h1]; okp = np.isfinite(P1) & np.isfinite(P2) & (M['bord'] > 80) & (O['bord'] > 80)
        log(f'  pluie cumulée +{hc[0]} à +{h1} h : MeteoSwiss {np.mean(P1[okp]):.1f} mm, Open-Meteo {np.mean(P2[okp]):.1f} mm, corrélation {np.corrcoef(P1[okp], P2[okp])[0, 1]:.3f}')
        if 'sn' in M and 'sn' in O: S1, S2 = M['sn'][h1], O['sn'][h1]; log(f'  neige cumulée : MeteoSwiss {np.nanmean(S1[okp]):.2f} mm, Open-Meteo {np.nanmean(S2[okp]):.2f} mm')
        log(f"  Saint-Pierre : T+{hc[0]} h MeteoSwiss {M['t'][hc[0]][k]:.1f} / Open-Meteo {O['t'][hc[0]][k]:.1f} °C ; relief {M['oro'][k]:.0f} / {O['oro'][k]:.0f} m ; pluie {P1[k]:.1f} / {P2[k]:.1f} mm")
    except Exception as e:
        import traceback; traceback.print_exc(); log('comparaison impossible :', repr(e)[:200])
    t0 = time.time(); r = ich2.lire(la, lo); log(f"ich2.lire (choix automatique) : source {r.get('source') if r else None}, run {r['run'] if r else None}, {time.time() - t0:.0f} s")

def icon():
    import modeles as MO
    la, lo, noms = points(); t0 = time.time(); r = MO.icon_eu(la, lo)
    log(f"icon_eu : run {r['run']}, {len(r['h'])} pas, nuages {len(r.get('cl') or {})}, iso 0 {len(r.get('z0') or {})}, neige {len(r.get('sn') or {})} ; {time.time() - t0:.0f} s pour {len(la)} points")
    t0 = time.time(); a = MO.arpege(la, lo); log(f"arpege : run {a['run']}, jusqu'à {a['h'][-1]} h ; {time.time() - t0:.0f} s")

def retard():
    import modeles as MO
    T = lambda s: dt.datetime.fromisoformat(s + '+00:00')
    for m, run, now in (('ifs', '2026-12-18T00:00', '2026-12-18T17:30'), ('ifs', '2026-12-18T00:00', '2026-12-18T20:00'), ('ifs', '2026-12-17T12:00', '2026-12-18T20:00'),
                        ('arp', '2026-12-18T06:00', '2026-12-18T15:00'), ('arp', '2026-12-18T06:00', '2026-12-18T16:00'), ('icon', '2026-12-18T06:00', '2026-12-18T15:48'),
                        ('gfs', '2026-12-18T06:00', '2026-12-18T16:30'), ('gfs', '2026-12-18T06:00', '2026-12-18T17:30'), ('ch2', '2026-12-18T06:00', '2026-12-18T17:39'),
                        ('ch2', '2026-12-17T18:00', '2026-12-18T17:39')):
        rt = MO.retard_run(m, T(run), T(now)); log(f'  {m:5s} run {run} utilisé à {now} : retard {rt:4.0f} h -> poids x {MO.facteur_retard(rt):.2f}')

def relance():
    subprocess.run([sys.executable, 'outils/relance_collecte.py'])

def parties():
    """Comme une tâche de collecte-parallele.yml (sans cache) : sonde puis partie, pour ch2, icon et arpege ; durées et méta."""
    import json
    if os.path.exists('/tmp/stations.csv'): import shutil; shutil.copy('/tmp/stations.csv', 'obs/stations.csv')
    for m in ('ch2', 'icon', 'arpege'):
        t0 = time.time(); q = subprocess.run([sys.executable, 'parallele.py', 'sonde', m], capture_output=True, text=True); L = q.stdout.splitlines()
        log(f'sonde {m} ({time.time() - t0:.0f} s) :', [l for l in L if l.startswith('cle=')], [l for l in L if 'ICON-CH2 :' in l][-1:])
        t0 = time.time(); q = subprocess.run(['timeout', '9m', sys.executable, 'parallele.py', 'partie', m], capture_output=True, text=True)
        log(f'partie {m} : code {q.returncode}, {time.time() - t0:.0f} s')
        for l in (q.stdout + q.stderr).splitlines():
            if any(k in l for k in ('partie ', 'ICON', 'ARPEGE', 'Traceback', 'Error')): log('    ', l[:250])
        try: M = json.load(open(f'parties/{m}/meta.json')); log('    méta :', {k: M.get(k) for k in ('run', 'complet', 'duree', 'n')})
        except Exception as e: log('    méta illisible', e)

def tests():
    """Essais hors ligne qui passent par le mélange (modeles.melange) ou par ich2 ; ceux qui vérifient des poids exacts fixent RETARD_PENTE=0 eux-mêmes."""
    for t in ('retard_test.py', 'ich2_test.py --vite', 'neige_iso0_test.py', 'glisse_test.py', 'coherence_jours_test.py'):
        e = dict(os.environ); e.pop('RETARD_PENTE', None)
        t0 = time.time(); q = subprocess.run([sys.executable, 'outils/' + t.split()[0], *t.split()[1:]], env=e, capture_output=True, text=True)
        L = (q.stdout + q.stderr).splitlines(); ech = [l for l in L if 'ÉCHEC' in l or 'Traceback' in l or 'Error' in l]
        log(f"{t} : code {q.returncode}, {time.time() - t0:.0f} s, {sum('ok ' in l for l in L)} ok, {len(ech)} échecs")
        for l in ech[:8]: log('    ', l[:250])
        if q.returncode and not ech: log('    fin :', ' / '.join(L[-4:])[:600])

if __name__ == '__main__':
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'omfiles', 's3fs', 'fsspec'])
    os.makedirs('obs', exist_ok=True)
    for a in sys.argv[1:] or sys.exit(__doc__):
        log(f'\n========== {a}'); t0 = time.time()
        try: dict(sondes=sondes_, ch2=ch2, icon=icon, retard=retard, relance=relance, tests=tests, parties=parties)[a]()
        except Exception as e:
            import traceback; traceback.print_exc(); log(a, 'en échec :', repr(e)[:300])
        log(f'========== {a} : {time.time() - t0:.0f} s')
