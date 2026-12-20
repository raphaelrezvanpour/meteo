import requests, re
def ls(p):
    r = requests.get('https://opendata.dwd.de/weather/nwp/v1/m/' + p, timeout=60); return re.findall(r'href="([^"]+)"', r.text)
a = ls('icon-d2/p/T_2M/r/'); print('LS r', a[-6:])
b = ls('icon-d2/p/T_2M/r/' + a[-1]); print('LS run', a[-1], b[:12])
for x in b[1:3]:
    c = ls('icon-d2/p/T_2M/r/' + a[-1] + x); print('LS', x, c[:6], c[-3:])
    if c and c[-1].endswith('/'):
        d = ls('icon-d2/p/T_2M/r/' + a[-1] + x + c[1]); print('LS2', d[:6])
print('LS vars', [v for v in ls('icon-d2/p/') if any(k in v for k in ('HZERO', 'TOT_PREC', 'SNOW', 'GRAU', 'HSURF', 'T_2M'))])
