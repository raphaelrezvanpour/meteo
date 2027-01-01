import os, json, urllib.request, urllib.parse, urllib.error, collections, datetime as dt, time
CLE = os.environ.get('CLE', '').strip()
cache = lambda s: s.replace(CLE, '***') if CLE else s
print('clé présente :', bool(CLE), '| longueur plausible :', len(CLE) > 15, '| espaces :', any(c.isspace() for c in CLE))
def lit(u):
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Embellie (embelliemeteo.com, contact@embelliemeteo.com)'}), timeout=60)
        return r.status, r.headers.get('content-type'), r.read()
    except urllib.error.HTTPError as e: return e.code, e.headers.get('content-type'), e.read()
    except Exception as e: return 0, type(e).__name__, cache(str(e)).encode()
c, t, b = lit('https://www.data.gouv.fr/api/1/datasets/r/8a9e6a12-03f8-4056-861f-70b84136313e')
print('liste', c, t, len(b))
F = []
try:
    J = json.loads(b); F = J['features']; print('stations :', len(F)); print(json.dumps(F[0], ensure_ascii=False)[:900])
    P = [f['properties'] for f in F]
    for k in P[0]:
        v = [json.dumps(p.get(k), ensure_ascii=False)[:90] for p in P]; n = collections.Counter(v)
        if len(n) < 25: print(k, n.most_common(12))
except Exception as e: print('liste illisible', type(e).__name__, b[:300])
j = dt.datetime.now(dt.timezone.utc).date().isoformat()
ids = [str(f['properties'].get('id') or f.get('id')) for f in F]
def demande(l):
    q = [('version', '2'), ('method', 'get'), ('format', 'json')] + [('stations[]', x) for x in l] + [('start', j), ('end', j), ('token', CLE)]
    return lit('https://www.infoclimat.fr/opendata/?' + urllib.parse.urlencode(q))
for l in (ids[:1] or ['07005'], [x for x in ids if not x.isdigit()][:3]):
    c, t, b = demande(l); s = cache(b.decode('utf-8', 'replace'))
    print('\n== ', l, c, t, len(b)); print(s[:1800]); print('…', s[-500:]); time.sleep(3)
