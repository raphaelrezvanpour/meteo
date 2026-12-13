"""Essai mer de nuages : chaîne montagne complète du dernier run (montagne.py : AROME 1 km + IFS + neige au sol) avec la détection de la mer
de nuages, puis satellite.py (sat.json « mont »). Sortie : /tmp/o/montagne.json, /tmp/o/sat.json, journal."""
import os, sys, subprocess
os.makedirs('/tmp/o', exist_ok=True)
r = subprocess.run([sys.executable, 'montagne.py'], timeout=1500); print('montagne.py ->', r.returncode, flush=True)
os.system('cp sortie/montagne.json /tmp/o/montagne.json')
os.makedirs('/tmp/sat', exist_ok=True)
try: subprocess.run([sys.executable, 'outils/satellite.py', '/tmp/sat'], timeout=200, env=dict(os.environ, SAT_LIMITE='150')); os.system('cp /tmp/sat/sat.json /tmp/o/sat.json')
except Exception as e: print('satellite', repr(e)[:200], flush=True)
print('fini', flush=True)
