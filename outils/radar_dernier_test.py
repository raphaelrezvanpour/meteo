"""Essai rapide (journal seulement) : la dernière lame d'eau 5 min de l'API Ciblée Radar arrive-t-elle, et de quand date-t-elle ?"""
import os, sys, time, datetime as dt
sys.path.insert(0, os.path.dirname(__file__)); os.environ.setdefault('RADAR_DIR', '/tmp/radar_essai')
import radar as R
t0 = time.time(); P = R.dernier()
if not P: sys.exit('pas d\'image')
t, w, part = R.image(P['dernier.h5']); now = dt.datetime.now(dt.timezone.utc)
print('dernière image', t.isoformat(), '; retard', round((now - t).total_seconds() / 60, 1), 'min ; pluie sur', round(100 * part, 1), '% ; en', round(time.time() - t0, 1), 's', flush=True)
