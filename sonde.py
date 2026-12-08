import requests,datetime as dt
t=dt.datetime.now(dt.timezone.utc).replace(minute=0,second=0,microsecond=0); t=t.replace(hour=t.hour//3*3)
for i in (1,2,3,5):
    r=(t-dt.timedelta(hours=3*i)).strftime('%Y-%m-%dT%H:00:00Z')
    for b in ('https://files.data.gouv.fr/meteofrance-pnt/pnt','https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt'):
        for p in (f'001/SP1/arome__001__SP1__48H__{r}.grib2',f'001/SP1/arome__001__SP1__01H__{r}.grib2',f'0025/SP2/arome__0025__SP2__43H48H__{r}.grib2'):
            for u in (f'{b}/{r}/arome/{p}',f'{b}/{r}/arome/{p}'.replace(':','%3A').replace('https%3A','https:')):
                try: q=requests.get(u,stream=True,timeout=30,headers={'Range':'bytes=0-3'}); print(q.status_code,q.headers.get('content-range'),q.url[:60],u[-75:],q.raw.read(120) if q.status_code>299 else q.content)
                except Exception as e: print('EXC',str(e)[:150],u[-70:])
for d in ('paquets-arome-resolution-0-01deg','paquets-arome-resolution-0-025deg'):
    j=requests.get(f'https://www.data.gouv.fr/api/1/datasets/{d}/',timeout=60).json()['resources']; print(d,len(j)); [print(x['title'],x['url'],x.get('filesize')) for x in j if 'SP' in x['title']][:0]; print('\n'.join(f"{x['title']} {x['url']} {x.get('filesize')}" for x in j if 'SP' in x['title'] and ('01H_' in x['title'] or '00H' in x['title'] or '48H' in x['title'])))
