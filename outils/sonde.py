"""Sonde les sources de modèles : ICON-EU (DWD), ARPEGE (Météo-France), GFS et GEFS (NOAA), relief IFS."""
import bz2, json, time, datetime as dt, requests, collecte as C
now = dt.datetime.now(dt.timezone.utc); t0 = time.time()
def ok(u, **k):
    try: r = requests.head(u, timeout=30, allow_redirects=True, **k); return r.status_code, r.headers.get('Content-Length')
    except Exception as e: return repr(e)[:80], None
# ICON-EU
for h in range(0, 30, 3):
    d = now - dt.timedelta(hours=h + 3); z = d.hour // 3 * 3; D = f'{d:%Y%m%d}{z:02d}'
    u = f'https://opendata.dwd.de/weather/nwp/icon-eu/grib/{z:02d}/t_2m/icon-eu_europe_regular-lat-lon_single-level_{D}_120_T_2M.grib2.bz2'
    s = ok(u)
    if s[0] == 200: print('ICON-EU run', D, 'jusqu’à 120 h', s); break
for v in ['tot_prec', 'u_10m', 'v_10m', 'vmax_10m', 'clct', 'snow_gsp', 'snow_con', 'relhum_2m']:
    print('  ', v, ok(f'https://opendata.dwd.de/weather/nwp/icon-eu/grib/{z:02d}/{v}/icon-eu_europe_regular-lat-lon_single-level_{D}_012_{v.upper()}.grib2.bz2'))
print('   hsurf', ok(f'https://opendata.dwd.de/weather/nwp/icon-eu/grib/{z:02d}/hsurf/icon-eu_europe_regular-lat-lon_time-invariant_{D}_HSURF.grib2.bz2'))
# ARPEGE (fichiers ouverts Météo-France)
run, _ = C.dernier_run()
for res in ['01', '025']:
    for pk in ['SP1', 'SP2']:
        for ech in ['000H012H', '00H12H', '000H024H', '013H024H', '00H24H', '12H']:
            r6 = run.replace('T03', 'T00').replace('T09', 'T06').replace('T15', 'T12').replace('T21', 'T18')
            p = f'{r6}/arpege/{res}/{pk}/arpege__{res}__{pk}__{ech}__{r6}.grib2'
            if C.existe(p): print('ARPEGE', p)
# GFS / GEFS
for h in range(0, 24, 6):
    d = now - dt.timedelta(hours=h + 5); z = d.hour // 6 * 6
    u = f'https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{d:%Y%m%d}/{z:02d}/atmos/gfs.t{z:02d}z.pgrb2.0p50.f240.idx'
    if ok(u)[0] == 200:
        print('GFS run', d.date(), z); L = requests.get(u, timeout=30).text.splitlines(); print('  ', [l for l in L if any(x in l for x in ['TMP:2 m', 'APCP', 'GUST', 'UGRD:10 m', 'TCDC:entire', 'HGT:surface', 'CSNOW', 'PRATE'])][:12]); break
for h in range(0, 24, 6):
    d = now - dt.timedelta(hours=h + 6); z = d.hour // 6 * 6
    u = f'https://noaa-gefs-pds.s3.amazonaws.com/gefs.{d:%Y%m%d}/{z:02d}/atmos/pgrb2ap5/geavg.t{z:02d}z.pgrb2a.0p50.f336.idx'
    if ok(u)[0] == 200:
        print('GEFS run', d.date(), z); L = requests.get(u, timeout=30).text.splitlines(); print('  ', L[:40]); print('  spread', ok(u.replace('geavg', 'gespr'))); break
# IFS : paramètres à l'échéance 0
B = 'https://data.ecmwf.int/forecasts'
for i in range(6):
    d = now - dt.timedelta(hours=6 * i); z = d.hour // 12 * 12
    u = f'{B}/{d:%Y%m%d}/{z:02d}z/ifs/0p25/oper/{d:%Y%m%d}{z:02d}0000-0h-oper-fc.index'
    r = requests.get(u, timeout=30)
    if r.status_code == 200: print('IFS 0h', sorted({json.loads(l)['param'] for l in r.text.splitlines() if json.loads(l)['levtype'] == 'sfc'})); break
print('fini en', round(time.time() - t0), 's')
