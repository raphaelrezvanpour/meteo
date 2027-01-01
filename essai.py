import json, os, sys, urllib.request, urllib.parse, collections, datetime as dt, time
F = json.loads(urllib.request.urlopen('https://www.data.gouv.fr/api/1/datasets/r/8a9e6a12-03f8-4056-861f-70b84136313e', timeout=60).read())['features']
c = collections.Counter(json.dumps(f['properties']['license'], ensure_ascii=False) for f in F if f['properties']['country'] == 'FR')
for k, n in c.most_common(): print('LICENCE', n, k)
q = urllib.parse.urlencode({'cle': os.environ['CLE'].strip(), 'stations': '000BN,STATIC0247,00094', 'debut': dt.datetime.utcnow().strftime('%Y-%m-%d'), 'fin': dt.datetime.utcnow().strftime('%Y-%m-%d'), 'depuis': 40}).encode()
t = time.time(); print('RELAIS', urllib.request.urlopen(urllib.request.Request('https://releves.embelliemeteo.com/', data=q, headers={'User-Agent': 'Embellie'}), timeout=60).read().decode()[:600], round(time.time() - t, 1), 's')
