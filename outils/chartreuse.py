"""Saint-Pierre-de-Chartreuse : précipitations par type prévues par les modèles autour de maintenant (essai, ne publie rien)."""
import json, urllib.request, struct, datetime as D
B = 'https://donnees.embelliemeteo.com/d/modeles/'
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'x'}), timeout=60).read()
la, lo = 45.34, 5.81; now = D.datetime.now(D.timezone.utc)
for mod in ['arome', 'arpege', 'icon', 'gfs', 'ifs']:
    for run in ['', 'prec/']:
        try: ix = json.loads(get(f'{B}{mod}/{run}index.json'))
        except Exception as e: print(mod, run, e); continue
        vv = ix['valeurs']; nl, no, pas = vv['nlat'], vv['nlon'], vv['pas']; lo0, lo1, la0, la1 = ix['fenetre']; r0 = D.datetime.fromisoformat(ix['run'].replace('Z', '+00:00'))
        q = '?v=' + ''.join(c for c in ix['run'] if c.isdigit()); j, i = round((la1 - la) / pas), round((lo - lo0) / pas); k = j * no + i; o = []
        for h in ix['echeances']:
            t = r0 + D.timedelta(hours=h)
            if not (now - D.timedelta(hours=7) <= t <= now + D.timedelta(hours=4)): continue
            try:
                P = struct.unpack(f'<{4*nl*no}h', get(f'{B}{mod}/{run}val_precip_h{h:02d}.bin{q}')); T = struct.unpack(f'<{nl*no}h', get(f'{B}{mod}/{run}val_t2m_h{h:02d}.bin{q}')[:2*nl*no])
            except Exception as e: o.append(f'{h} manque'); continue
            o.append(f"{(t + D.timedelta(hours=1)).strftime('%Hh')} tot {P[k]/10:.1f} neige {P[nl*no+k]/10:.1f} grésil {P[2*nl*no+k]/10:.1f} verglas {P[3*nl*no+k]/10:.1f} T {T[k]/10:.1f}")
        print(f'== {mod} {run or "dernier"} run {ix["run"]}'); [print('   ', x) for x in o]
