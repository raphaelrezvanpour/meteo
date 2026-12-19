"""Sonde ponctuelle (19/12, Raph) : à Saint-Pierre-de-Chartreuse, ce que disent le dernier AROME-PI (pluie, part de neige, verglas)
et ICON-D2 / ICON-D2-RUC (pluie et neige), plus les relevés des stations proches. Lignes courtes (journal GitHub)."""
import io, json, gzip, math, re, bz2, datetime as dt, requests, numpy as np
from PIL import Image
LA, LO, Z = 45.3418, 5.816, 891
my = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(la) / 2)))
def get(u, **k):
    try:
        r = requests.get(u, timeout=60, **k); return r if r.ok else None
    except Exception: return None
print('MAINTENANT', dt.datetime.utcnow().isoformat(timespec='minutes'), 'UTC')
# 1) AROME-PI publié sur R2
base = None
for b in ('https://donnees.embelliemeteo.com/d/', 'https://donnees.embelliemeteo.com/'):
    r = get(b + 'pi.json')
    if r: base, P = b, r.json(); break
if not base: print('PI introuvable')
else:
    print('PI run', P.get('run'), 'fait', P.get('fait'), 'n', len(P['i']))
    x, y = (LO + 12.6) * 100, (my(51.5) - my(LA)) * 100; xi, yi = int(x), int(y)
    for k, (t, f) in enumerate(zip(P['t'], P['i'])):
        if k % 2: continue
        r = get(base + f)
        if not r: print('PI', t, 'image absente'); continue
        a = np.asarray(Image.open(io.BytesIO(r.content)).convert('RGB'))[:1406].astype(int)
        w = a[yi - 2:yi + 3, xi - 2:xi + 3]; red = w[..., 0]; mmh = np.where(red > 0, .06 * 1000 ** (red / 252), 0)
        print('PI', t[11:16], 'mm/h %.1f' % mmh[2, 2], 'moy %.1f' % mmh.mean(), 'neige%% %d' % round(w[2, 2, 1] / 2.55), 'moy %d' % round(w[..., 1].mean() / 2.55), 'vg', int(w[2, 2, 2]))
    r = get(base + 'pi/lpn.json')
    if r: L = r.json(); print('PILPN cles', list(L)[:8])
# 2) stations proches (dernier relevé de l'historique)
try:
    O = json.load(gzip.open('/tmp/obs.json.gz', 'rt'))
    st = O if isinstance(O, list) else O.get('s'); print('OBS cles', ' '.join(st[0].keys()))
    for x in st:
        d = math.hypot((x['lat'] - LA) * 111, (x['lon'] - LO) * 78)
        if d < 12: print('OBS', x.get('geo_id_insee'), '%.0fkm' % d, x.get('validity_time', '')[11:16], 'T', None if x.get('t') is None else round(x['t'] - 273.15, 1), 'U', x.get('u'), 'rr1', x.get('rr1'), 'td', None if x.get('td') is None else round(x['td'] - 273.15, 1))
except Exception as e: print('OBS erreur', repr(e)[:80])
# 3) ICON-D2-RUC et ICON-D2 (opendata DWD)
D = 'https://opendata.dwd.de/weather/nwp/'
try: r0 = requests.get(D, timeout=60); print('DWD statut', r0.status_code, r0.text[:120].replace(chr(10), ' '))
except Exception as e: print('DWD erreur', repr(e)[:100]); r0 = None
noms = sorted(set(x.strip('/').split('/')[-1] for x in re.findall(r'href="([^"]+)"', r0.text) if x.endswith('/'))) if r0 is not None and r0.ok else []; print('DWD tout', ' '.join(noms)[:300])
noms = noms or ['icon-d2', 'icon-d2-ruc']
print('DWD', ' '.join(n for n in noms if 'icon' in n))
def pt(url):
    r = get(url)
    if not r: return None
    import eccodes
    g = eccodes.codes_new_from_message(bz2.decompress(r.content))
    try:
        la0 = eccodes.codes_get(g, 'latitudeOfFirstGridPointInDegrees'); lo0 = eccodes.codes_get(g, 'longitudeOfFirstGridPointInDegrees')
        dla = eccodes.codes_get(g, 'jDirectionIncrementInDegrees'); dlo = eccodes.codes_get(g, 'iDirectionIncrementInDegrees'); ni = eccodes.codes_get(g, 'Ni')
        v = eccodes.codes_get_values(g); j, i = round((LA - la0) / dla), round(((LO - lo0) % 360) / dlo); return float(v[j * ni + i])
    finally: eccodes.codes_release(g)
for mod in [n for n in noms if n.startswith('icon-d2')]:
    for sous in ('grib/', ''):
        r = get(D + mod + '/' + sous); print(mod, sous, 'statut', None if r is None else r.status_code)
        if r and 'href' in r.text: break
    hh = sorted(set(re.findall(r'href="(\d\d)/"', r.text))) if r else []
    print(mod, 'runs', ' '.join(hh))
    if not hh: 
        print(mod, 'contenu', ' '.join(re.findall(r'href="([^"]+)"', r.text)[:15]) if r else 'rien'); continue
    for h in hh[::-1]:
        rr = get(f'{D}{mod}/{sous}{h}/snow_gsp/')
        fs = sorted(re.findall(r'href="([^"]*regular-lat-lon[^"]*_2d_snow_gsp\.grib2\.bz2)"', rr.text)) if rr else []
        if not fs: print(mod, h, 'pas de snow_gsp regular', (' '.join(re.findall(r'href="([^"]+)"', rr.text)[:4]) if rr else '')); continue
        run = re.search(r'_(\d{10})_', fs[0]).group(1); print(mod, 'RUN', run, len(fs), 'échéances')
        prev = {}
        for f in fs[:16]:
            e = int(re.search(r'_(\d{3})_2d_', f).group(1)); vals = {}
            for v in ('snow_gsp', 'rain_gsp', 'tot_prec', 't_2m'):
                u = f'{D}{mod}/{sous}{h}/{v}/' + f.replace('snow_gsp', v)
                vals[v] = pt(u)
            ok = {k: x for k, x in vals.items() if x is not None}
            if {'snow_gsp', 'rain_gsp'} <= set(ok):
                ds, dr = ok['snow_gsp'] - prev.get('s', 0), ok['rain_gsp'] - prev.get('r', 0); prev = {'s': ok['snow_gsp'], 'r': ok['rain_gsp']}
                tt = dt.datetime.strptime(run, '%Y%m%d%H') + dt.timedelta(hours=e)
                print(mod, tt.strftime('%d %Hh'), 'neige %.1f' % ds, 'pluie %.1f' % dr, 'T %.1f' % (ok['t_2m'] - 273.15) if 't_2m' in ok else '')
            else: print(mod, e, 'manque', [k for k in vals if vals[k] is None])
        break
