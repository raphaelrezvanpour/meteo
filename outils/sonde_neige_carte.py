"""Sonde (19/12, Raph) : maquette « neige vue par les stations » sur la carte radar. Sort, compressés en base64 (lignes courtes), un extrait de la
dernière image AROME-PI (canaux rouge et vert) autour des Alpes du Nord, et la liste des stations avec température, humidité et altitude."""
import io, json, gzip, math, zlib, base64, datetime as dt, requests, numpy as np
from PIL import Image
my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
X0, X1 = int((4.9 + 12.6) * 100), int((7.1 + 12.6) * 100); Y0, Y1 = int((my(51.5) - my(46.0)) * 100), int((my(51.5) - my(44.7)) * 100)
print('ZONE', X0, X1, Y0, Y1)
b = 'https://donnees.embelliemeteo.com/d/'; P = requests.get(b + 'pi.json', timeout=60).json(); now = dt.datetime.utcnow()
k = min(range(len(P['t'])), key=lambda i: abs((dt.datetime.fromisoformat(P['t'][i].replace('Z', '')) - now).total_seconds()))
print('PI', P['run'], P['t'][k])
a = np.asarray(Image.open(io.BytesIO(requests.get(b + P['i'][k], timeout=60).content)).convert('RGB'))[Y0:Y1, X0:X1, :2]
s = base64.b64encode(zlib.compress(a.tobytes(), 9)).decode(); print('FORME', a.shape, len(s))
for i in range(0, len(s), 120): print('B64', s[i:i + 120])
O = json.load(gzip.open('/tmp/obs.json.gz', 'rt')); der = max(x['validity_time'] for x in O); print('OBSDER', der)
M = {}
for line in open('/tmp/stations.csv', encoding='utf-8', errors='ignore'):
    r = line.strip().split(';')
    if len(r) > 5: M[r[0].strip()] = (r[2], r[5])
for x in O:
    if x['validity_time'] != der or x.get('t') is None: continue
    if not (44.6 < x['lat'] < 46.1 and 4.8 < x['lon'] < 7.2): continue
    m = M.get(str(x['geo_id_insee']), ('?', None))
    print('ST', x['geo_id_insee'], round(x['lat'], 4), round(x['lon'], 4), m[1], round(x['t'] - 273.15, 1), x.get('u'), x.get('rr1'), m[0][:20])
