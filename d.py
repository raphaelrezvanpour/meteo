import requests, json, time, datetime as dt, collections
now = dt.datetime.utcnow()
def t(): return round(time.time()-T0,1)
for base in ['https://data.ecmwf.int/forecasts', 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com']:
    for i in range(4):
        d = now - dt.timedelta(hours=12*i+8); z = 0 if d.hour < 12 else 12
        u = f'{base}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/enfo/{d:%Y%m%d}{z:02d}0000-24h-enfo-ef.index'
        r = requests.get(u, timeout=30); print(base, d.date(), z, r.status_code, flush=True)
        if r.status_code == 200: break
    if r.status_code != 200: continue
    L = [json.loads(l) for l in r.text.splitlines()]
    c = collections.Counter((x.get('type'), x.get('param'), x.get('levtype'), x.get('levelist')) for x in L)
    for k, v in sorted(c.items(), key=str): 
        if k[2] == 'sfc': print('ef', k, v, 'taille moy', int(sum(x['_length'] for x in L if (x.get('type'), x.get('param'), x.get('levtype'), x.get('levelist')) == k)/v))
    for typ in ['ep']:
        for st in ['0-24', '24-48', '216-240', '24', '240']:
            u2 = u.replace('-24h-enfo-ef', f'-{st}h-enfo-{typ}')
            r2 = requests.get(u2, timeout=30); print(typ, st, r2.status_code)
            if r2.status_code == 200:
                for l in r2.text.splitlines()[:60]: x = json.loads(l); print('  ', x.get('type'), x.get('param'), x.get('step'), x.get('_length'))
    # pas disponibles
    for st in [144, 150, 216, 240, 246]:
        print('pas', st, requests.head(u.replace('-24h-', f'-{st}h-'), timeout=30).status_code)
    # vitesse : télécharger 2t de tous les membres au pas 24
    T0 = time.time(); a = [x for x in L if x.get('param') == '2t']
    sz = 0
    for x in a[:51]:
        q = requests.get(u.replace('.index', '.grib2'), headers={'Range': f"bytes={x['_offset']}-{x['_offset']+x['_length']-1}"}, timeout=60); sz += len(q.content)
    print('2t', len(a), 'messages', sz//1e6, 'Mo en', t(), 's', flush=True)
B = 'https://noaa-gefs-pds.s3.amazonaws.com'
for i in range(6):
    d = now - dt.timedelta(hours=6*i+6); z = d.hour//6*6
    u = f'{B}/gefs.{d:%Y%m%d}/{z:02d}/atmos/pgrb2ap5/gespr.t{z:02d}z.pgrb2a.0p50.f024.idx'
    r = requests.get(u, timeout=30)
    if r.status_code == 200: break
print('GEFS gespr f024'); print(r.text[:3000])
u = u.replace('gespr', 'gep01'); r = requests.get(u, timeout=30); print('GEFS gep01 f024'); print(r.text[:2500])
