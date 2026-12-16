"""Essai jetable : partie IFS (collecte.semaine) deux fois de suite sur le même run, code d'essai (L7_IFS=0) puis l7 (L7_IFS=1) ; temps, requêtes, Mo."""
import os, sys, time, json, subprocess
code = r'''
import os, sys, time, requests; sys.path.insert(0, '.')
octets = [0]; g0 = requests.Session.request
def g(self, *a, **k):
    r = g0(self, *a, **k); octets[0] += len(r.content or b''); return r
requests.Session.request = g
import collecte as C, parallele as PA
V, CO, SO, la, lo, g0_, ZT, meta = PA.points(); t = time.time(); j = C.semaine(la, lo, C.zt_points(ZT, la))
print('RESULTAT', os.environ['L7_IFS'], 'durée', round(time.time() - t), 's ; Mo', round(octets[0] / 1e6), '; run', j['run'], '; iso 0', 'z0' in j, '; l7', 'l7' in j, flush=True)
'''
for v in ('0', '1', '0'):
    subprocess.run([sys.executable, '-c', code], env={**os.environ, 'L7_IFS': v})
