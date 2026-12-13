"""Essai (agent brouillard-soleil) : ensoleillement AROME (soleil()) et IFS (semaine()) de collecte.py sur un run passé, aux villes et aux communes de quelques
départements, pour le banc d'essai local. Arguments : run AROME, heure « maintenant » simulée pour choisir le run IFS, départements. Sortie : journal (DONNEES3)."""
import base64, datetime as dt, gzip, json, sys, time
import numpy as np
sys.path.insert(0, '.')
import collecte as C
run, maint, deps = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
V = json.load(open('villes.json')); CO = [x for x in json.load(open('site/communes.json')) if x[2] in deps]
la = np.array([v['la'] for v in V] + [c[3] for c in CO]); lo = np.array([v['lo'] for v in V] + [c[4] for c in CO])
t0 = time.time(); so = C.soleil(run, 51, la, lo); print('soleil AROME en', round(time.time() - t0), 's', flush=True)
class F(dt.datetime):
    @classmethod
    def now(cls, tz=None): return dt.datetime.fromisoformat(maint.replace('Z', '+00:00'))
C.dt.datetime = F
J = C.semaine(la, lo); print('IFS', J['run'], 'so' in J, flush=True)
out = dict(run=run, ifs=J['run'], pas=J['pas'], n=len(V), ids=[v['id'] for v in V] + [c[1] for c in CO], deps=deps,
           so=np.round(np.array(so)).astype(int).T.tolist(), jso=J.get('so'), jc=J['c'])
b = base64.b64encode(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9)).decode()
for i in range(0, len(b), 60000): print(f'DONNEES3 {i // 60000:04d} {b[i:i + 60000]}')
