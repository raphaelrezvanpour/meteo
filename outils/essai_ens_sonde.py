"""Essai (jetable) : sonde des données ouvertes ECMWF (noms de fichiers, tailles, paramètres) sur les miroirs."""
import json, re, sys, time, datetime as dt, requests, xml.etree.ElementTree as ET
S3 = 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com'
MIR = [S3, 'https://data.ecmwf.int/forecasts', 'https://storage.googleapis.com/ecmwf-open-data']
def liste(prefix, maxk=1000):
    out = []; tok = None
    while True:
        p = {'list-type': '2', 'prefix': prefix, 'max-keys': str(maxk)}
        if tok: p['continuation-token'] = tok
        r = requests.get(S3 + '/', params=p, timeout=60); r.raise_for_status()
        x = ET.fromstring(r.content); ns = {'s': x.tag.split('}')[0][1:]}
        for c in x.findall('s:Contents', ns): out.append((c.find('s:Key', ns).text, int(c.find('s:Size', ns).text)))
        tok = x.findtext('s:NextContinuationToken', namespaces=ns)
        if not tok: break
    return out
now = dt.datetime.utcnow()
for j in range(1, 2):
    d = now - dt.timedelta(days=j)
    L = liste(f'{d:%Y%m%d}/12z/', 1000)
    print(d.date(), '12z objets', len(L))
    rep = {}
    for k, s in L:
        p = '/'.join(k.split('/')[:5]); rep.setdefault(p, [0, 0]); rep[p][0] += 1; rep[p][1] += s
    for p, (n, s) in sorted(rep.items()): print(f'  {p:45s} {n:5d} fichiers {s/1e9:8.2f} Go')
    if L: break
# exemples de noms et tailles
for pre in ('ifs/0p25/enfo', 'ifs/0p1/enfo', 'aifs-ens/0p25/enfo', 'aifs-ens/0p25/oper', 'aifs-single/0p25/oper'):
    run = None
    for j in range(0, 4):
        d = now - dt.timedelta(days=j)
        for h in ('12', '00'):
            L = liste(f'{d:%Y%m%d}/{h}z/{pre}/')
            if L: run = (d, h); break
        if run: break
    if not run: print(pre, ': rien'); continue
    g = [x for x in L if x[0].endswith('.grib2')]; ix = [x for x in L if x[0].endswith('.index')]
    print(f'\n{pre} run {run[0]:%Y%m%d} {run[1]}z : {len(g)} grib2, {sum(s for _, s in g)/1e9:.1f} Go ; {len(ix)} index')
    for k, s in g[:6] + g[-4:]: print('   ', k, f'{s/1e6:.0f} Mo')
    # index d'une échéance (24 h et 240 h si présents)
    for k, s in ix[:1] + [x for x in ix if re.search(r'-(24|240)h-', x[0])][:3]:
        rr = requests.get(f'{S3}/{k}', timeout=60); t = rr.text
        print('   ', k, rr.status_code, rr.headers.get('content-type'), rr.headers.get('content-encoding'), len(rr.content), repr(rr.content[:150]))
        E = []
        for l in t.splitlines():
            try: E.append(json.loads(l))
            except Exception: pass
        if not E: continue
        par = {}
        for e in E:
            c = (e.get('param'), e.get('levtype'), e.get('type')); par.setdefault(c, [0, 0]); par[c][0] += 1; par[c][1] += e['_length']
        print('   index', k.split('/')[-1], len(E), 'messages ; clés exemple :', {kk: E[0][kk] for kk in E[0]})
        for c, (n, l) in sorted(par.items(), key=lambda z: str(z)):
            if c[1] == 'sfc' or c[0] in ('t', 'gh'): print(f'      {str(c):40s} n={n:4d}  {l/n/1e6:.2f} Mo/message')
# archive ancienne : runs d'il y a 10, 20, 40 jours
for j in (10, 20, 40):
    d = now - dt.timedelta(days=j)
    for pre in ('ifs/0p25/enfo', 'aifs-ens/0p25/enfo'):
        L = liste(f'{d:%Y%m%d}/12z/{pre}/', 50)
        print(f'archive {d:%Y%m%d} 12z {pre} : {len(L)} objets (50 max)')
# miroirs : temps d'accès à un index
for B in MIR:
    t0 = time.time()
    try:
        d = now - dt.timedelta(days=1); r = requests.get(f'{B}/{d:%Y%m%d}/00z/ifs/0p25/enfo/{d:%Y%m%d}000000-24h-enfo-ef.index', timeout=30); print(B, r.status_code, f'{time.time()-t0:.1f} s', len(r.content))
    except Exception as e: print(B, 'erreur', repr(e)[:100])
