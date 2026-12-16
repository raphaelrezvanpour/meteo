import sys; sys.path.insert(0, ".")
import json, pickle, collecte as C
d = pickle.load(open('parties/ens/partie.pkl', 'rb'))['ens']; m = json.load(open('parties/ens/meta.json'))
p = json.load(open('/tmp/prev.json')); J = p['jours']; ids = [v['id'] for v in p['villes']]
print('points', m['n'], 'dates', d['dates'], 'f', d['f'].shape)
fi = C.fiab_jours(d, J); print('lignes', len(fi), 'pas', len(fi[0]), len(J['pas']))
for v in ('grenoble', 'paris', 'lyon'):
    i = ids.index(v); print(v, [x for k, x in enumerate(fi[i]) if k % 4 == 0])
# relance 1797396889
