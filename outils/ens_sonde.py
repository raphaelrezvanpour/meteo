"""Essai : paramètres publiés par les ensembles ECMWF (IFS ENS, AIFS ENS) et heures de mise à disposition des runs (miroir AWS)."""
import json, datetime as dt, requests, collections
B = 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com'; G = 'https://noaa-gefs-pds.s3.amazonaws.com'
now = dt.datetime.utcnow()
def lm(u):
    try:
        r = requests.head(u, timeout=30); return r.headers.get('Last-Modified') if r.status_code == 200 else r.status_code
    except Exception as e: return repr(e)[:60]
for k in range(1, 6):
    r = (now - dt.timedelta(hours=12 * k)).replace(minute=0, second=0, microsecond=0); r -= dt.timedelta(hours=r.hour % 12)
    d = f'{r:%Y%m%d}/{r:%H}z'; x = f'{r:%Y%m%d%H}0000'
    print(f'run {r:%Y-%m-%d %H}', 'IFS ENS 360 :', lm(f'{B}/{d}/ifs/0p25/enfo/{x}-360h-enfo-ef.index'), '| AIFS ENS 360 :', lm(f'{B}/{d}/aifs-ens/0p25/enfo/{x}-360h-enfo-pf.index'),
          '| IFS oper 360 :', lm(f'{B}/{d}/ifs/0p25/oper/{x}-360h-oper-fc.index'), '| GEFS 384 :', lm(f'{G}/gefs.{r:%Y%m%d}/{r:%H}/atmos/pgrb2ap5/gep30.t{r:%H}z.pgrb2a.0p50.f384.idx'),
          '| GEFS 06/18 suivant 384 :', lm(f'{G}/gefs.{(r + dt.timedelta(hours=6)):%Y%m%d}/{(r + dt.timedelta(hours=6)):%H}/atmos/pgrb2ap5/gep30.t{(r + dt.timedelta(hours=6)):%H}z.pgrb2a.0p50.f384.idx'), flush=True)
r = (now - dt.timedelta(hours=24)).replace(minute=0, second=0, microsecond=0); r -= dt.timedelta(hours=r.hour % 12); d = f'{r:%Y%m%d}/{r:%H}z'; x = f'{r:%Y%m%d%H}0000'
for s in (6, 12, 144, 150, 240, 246, 360):
    for f in (f'{d}/ifs/0p25/enfo/{x}-{s}h-enfo-ef', f'{d}/ifs/0p25/oper/{x}-{s}h-oper-fc', f'{d}/aifs-ens/0p25/enfo/{x}-{s}h-enfo-cf', f'{d}/aifs-ens/0p25/enfo/{x}-{s}h-enfo-pf'):
        try: t = requests.get(f'{B}/{f}.index', timeout=60).text
        except Exception as e: print(f, repr(e)[:80]); continue
        c = collections.Counter(); ex = {}
        for l in t.splitlines():
            try: e = json.loads(l)
            except Exception: continue
            k = (e.get('param'), e.get('levtype'), e.get('levelist', ''), e.get('type'))
            if e.get('levtype') == 'pl' and e.get('levelist') not in ('850', '500'): continue
            c[k] += 1; ex.setdefault(k, (e.get('step'), e.get('_length')))
        print(f.split('/')[-1], s, 'h :', ' '.join(f'{p}/{lt}{lv}/{ty}×{n}[{ex[(p, lt, lv, ty)][0]};{ex[(p, lt, lv, ty)][1] // 1000}k]' for (p, lt, lv, ty), n in sorted(c.items())), flush=True)
