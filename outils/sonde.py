import re, os, requests, eccodes as ec, collecte as C
r = requests.get('https://opendata.dwd.de/weather/nwp/icon-eu/grib/12/t_2m/', timeout=60); n = re.findall(r'href="([^"]+)"', r.text); print('ICON-EU t_2m', r.status_code, len(n), n[:3], n[-3:])
r = requests.get('https://opendata.dwd.de/weather/nwp/icon-eu/grib/12/', timeout=60); print('dossiers', re.findall(r'href="([^"/]+)/"', r.text)[:200])
run = '2026-12-09T18:00:00Z'
for pk, ech in [('SP1', '000H012H'), ('SP2', '000H012H')]:
    f = C.telecharge(f'{run}/arpege/01/{pk}/arpege__01__{pk}__{ech}__{run}.grib2'); vu = {}
    with open(f, 'rb') as fh:
        while (g := ec.codes_grib_new_from_file(fh)) is not None:
            k = lambda n: ec.codes_get(g, n); vu.setdefault((k('shortName'), k('typeOfLevel'), k('level')), []).append(k('stepRange')); ni, nj = k('Ni'), k('Nj'); ec.codes_release(g)
    print('ARPEGE', pk, round(os.path.getsize(f) / 1e6), 'Mo', ni, nj, {a: (len(b), b[:3]) for a, b in vu.items()})
