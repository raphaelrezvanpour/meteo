import json, os, urllib.request, urllib.parse, collections, datetime as dt, math, time
UA = {'User-Agent': 'Embellie (embelliemeteo.com)'}
def lit(u): return json.loads(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read())
F = lit('https://www.data.gouv.fr/api/1/datasets/r/8a9e6a12-03f8-4056-861f-70b84136313e')['features']
O = lit('https://raw.githubusercontent.com/raphaelrezvanpour/meteo/radar/obs.json'); print('obs', O.get('t'), list(O)); O = O['s']; print('exemple obs', O[0])
now = dt.datetime.now(dt.timezone.utc)
def age(f):
    try: return (now - dt.datetime.fromisoformat(f['properties']['last_activity'].replace('Z', '+00:00'))).total_seconds() / 3600
    except Exception: return 1e9
def d(a, b, c, e): return math.hypot((a - c) * 111.2, (b - e) * 111.2 * math.cos(math.radians(a)))
m = [f for f in F if f['properties']['license']['code'] in (0, 1) and f['properties']['country'] == 'FR' and 41 < f['geometry']['coordinates'][1] < 51.5]
mm = min(age(f) for f in m); ok = [f for f in m if age(f) < mm + 72]; print('stations demandées', len(ok), ok[0]['properties'])
def idf(f): p = f['properties']; return str(p.get('id') or f.get('id') or p.get('station_id'))
X = {idf(f): f for f in ok}; ids = list(X); R = {}; a = (now - dt.timedelta(hours=3)).strftime('%Y-%m-%d'); b = now.strftime('%Y-%m-%d')
for i in range(0, len(ids), 50):
    q = urllib.parse.urlencode({'cle': os.environ['CLE'].strip(), 'stations': ','.join(ids[i:i + 50]), 'debut': a, 'fin': b}).encode(); t0 = time.time()
    try: rep = urllib.request.urlopen(urllib.request.Request('https://releves.embelliemeteo.com/', data=q, headers=UA), timeout=90); s, t = rep.status, rep.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e: s, t = e.code, e.read().decode('utf-8', 'replace')
    t = t.replace(os.environ['CLE'].strip(), '***')
    try: j = json.loads(t)
    except Exception: print(i, s, 'pas du JSON', t[:200]); break
    if not i: print('clés', list(j), str({k: v for k, v in j.items() if k not in ('hourly', 'stations')})[:900])
    h = j.get('hourly') or {}; print(i, s, round(time.time() - t0, 1), 's', len(t) // 1024, 'ko', len(h), 'stations')
    if s != 200 or not h: print(t[:300]); break
    R.update({k: v for k, v in h.items() if isinstance(v, list) and k != '_params'}); time.sleep(2)
if R:
    k = next(k for k in R if R[k]); print('exemple', k, R[k][-1]); A = []; ch = collections.Counter(); D = []; pas = collections.Counter()
    def n(v):
        try: return float(v)
        except Exception: return None
    for k, v in R.items():
        L = [(dt.datetime.fromisoformat(x['dh_utc'].replace(' ', 'T')).replace(tzinfo=dt.timezone.utc), x) for x in v if x.get('dh_utc')]
        if not L: continue
        L.sort(key=lambda x: x[0]); A.append((now - L[-1][0]).total_seconds() / 60)
        if len(L) > 1: pas[round((L[-1][0] - L[-2][0]).total_seconds() / 60)] += 1
        for c, w in L[-1][1].items():
            if n(w) is not None: ch[c] += 1
        f = X.get(k); T = n(L[-1][1].get('temperature'))
        if f and T is not None and A[-1] < 90:
            x, y = f['geometry']['coordinates'][:2]; z = f['properties'].get('elevation') or 0; o = min(O, key=lambda o: d(y, x, o[1], o[2])); D.append((round(d(y, x, o[1], o[2]), 1), f['properties']['name'], z, T, o))
    A.sort(); print('avec relevé', len(A), '| retard min, quartiles', [round(A[int(len(A) * q)]) for q in (0, .25, .5, .75, .95)], '| pas (min)', pas.most_common(5)); print('champs remplis', ch)
    for x in sorted(D, key=lambda x: x[0])[:12]: print(x)
    P = sorted((d(X[k]['geometry']['coordinates'][1], X[k]['geometry']['coordinates'][0], 45.34, 5.81), k) for k in R if k in X)[:10]
    for r, k in P: print(round(r), 'km', X[k]['properties']['name'], X[k]['properties'].get('elevation'), R[k][-1] if R[k] else '-')
if R:
    import gzip, base64
    Z = []; t24 = now - dt.timedelta(hours=26)
    for k, v in R.items():
        f = X.get(k)
        if not f: continue
        x, y = f['geometry']['coordinates'][:2]; S = []
        for r in v:
            if not r.get('dh_utc'): continue
            q = dt.datetime.fromisoformat(r['dh_utc'].replace(' ', 'T')).replace(tzinfo=dt.timezone.utc)
            if q < t24: continue
            S.append([int(q.timestamp() // 60)] + [n(r.get(c)) for c in ('temperature', 'humidite', 'vent_moyen', 'vent_direction', 'vent_rafales_10min', 'pluie_cumul_0h', 'pluie_intensite', 'pression', 'temps_omm')] + [r.get('source')])
        Z.append([k, f['properties']['name'], y, x, f['properties'].get('elevation'), f['properties']['license']['code'], S])
    b = base64.b64encode(gzip.compress(json.dumps(Z, ensure_ascii=False, separators=(',', ':')).encode(), 9)).decode(); print('TAILLE', len(b))
    for i in range(0, len(b), 30000): print('ZZ' + b[i:i + 30000])
