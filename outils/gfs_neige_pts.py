"""GFS : type de précipitation contre température à 2 m aux villes (essai, ne publie rien)."""
import json, urllib.request, struct, sys
B = 'https://donnees.embelliemeteo.com/d/modeles/'
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'essai'}), timeout=60).read()
V = {'Marseille': (43.30, 5.37), 'Lyon': (45.76, 4.84), 'Valence': (44.93, 4.89), 'Avignon': (43.95, 4.81), 'Montpellier': (43.61, 3.88), 'Grenoble': (45.19, 5.72), 'Dijon': (47.32, 5.04), 'Perpignan': (42.70, 2.90), 'Le Puy': (45.04, 3.88), 'Toulouse': (43.60, 1.44)}
for mod in sys.argv[1:] or ['gfs']:
    ix = json.loads(get(B + mod + '/index.json')); vv = ix['valeurs']; nl, no, pas = vv['nlat'], vv['nlon'], vv['pas']; lo0, lo1, la0, la1 = ix['fenetre']
    print('==', mod, ix['run'], 'valeurs', {k: vv[k] for k in vv if k != 'x'}, 'fenetre', ix['fenetre'])
    q = '?v=' + ''.join(c for c in ix['run'] if c.isdigit())
    for h in [h for h in ix['echeances'] if 54 <= h <= 72]:
        try:
            P = struct.unpack(f'<{4*nl*no}h', get(f'{B}{mod}/val_precip_h{h:02d}.bin{q}')); T = struct.unpack(f'<{nl*no}h', get(f'{B}{mod}/val_t2m_h{h:02d}.bin{q}')[:2*nl*no])
        except Exception as e: print(h, 'manque', e); continue
        o = []
        for n, (la, lo) in V.items():
            j, i = round((la1 - la) / pas), round((lo - lo0) / pas); k = j * no + i
            o.append(f"{n}: tot {P[k]/10:.1f} nei {P[nl*no+k]/10:.1f} T {T[k]/10:.1f}")
        print(f'+{h}h', ' | '.join(o))
        # bilan : mailles où neige > 0.3 mm et T2m > 2 °C
        bad = sum(1 for k in range(nl*no) if P[nl*no+k] >= 3 and T[k] >= 20); tot = sum(1 for k in range(nl*no) if P[nl*no+k] >= 3)
        print(f'   mailles neige>=0.3mm : {tot}, dont T2m>=2°C : {bad}, T2m>=4°C : {sum(1 for k in range(nl*no) if P[nl*no+k] >= 3 and T[k] >= 40)}')
