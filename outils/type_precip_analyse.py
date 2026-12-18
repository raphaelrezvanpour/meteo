# incohérences des créneaux : python3 analyse.py fichier.json [fichier2.json]
import json, sys, collections
def inc(r):
    id_, dep, z, j, h, R, ty, lb, z0, t, mo, src, cm = r
    out = []
    if lb is not None:
        if ty == 2 and lb > z: out.append('neige, limite au-dessus du lieu')
        if ty == 1 and lb <= z: out.append('mêlée, limite sous le lieu')
        if ty == 0 and lb <= z: out.append('pluie, limite sous le lieu')
        if ty == 1 and lb - z > 300: out.append('mêlée, limite >300 m au-dessus')
        if ty == 2 and z0 is not None and z0 - z > 600 and t >= 1: out.append('neige au lieu >600 m sous l iso 0 à 1 °C ou plus')
    if ty == 2 and z0 is not None and z0 - z > 600 and t >= 1 and lb is None: out.append('neige au lieu >600 m sous l iso 0 à 1 °C ou plus')
    if ty == 0 and t <= -1: out.append('pluie par -1 °C ou moins (hors verglas)')
    return out
for f in sys.argv[1:]:
    d = json.load(open(f)); m = [r for r in d if r[10]]
    c = collections.Counter(); n = 0; ex = collections.defaultdict(list)
    for r in m:
        x = inc(r)
        if x: n += 1
        for k in x: c[k] += 1; ex[k].append(r)
    print(f, ': créneaux pluvieux (montagne)', len(m), '| incohérents', n, f'({100*n/max(1,len(m)):.1f} %)')
    for k, v in c.most_common(): print('   ', v, k, '| ex.', ex[k][0])
    bysrc = collections.Counter(r[11] for r in m if inc(r)); print('    par source', dict(bysrc))
