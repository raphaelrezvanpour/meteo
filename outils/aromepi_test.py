"""Essai AROME-PI (prévision immédiate Météo-France : pluie au quart d'heure, 0,01°, run horaire, 6 h).
Ne publie rien : affiche dans le journal ce qui est disponible (derniers runs, échéances, emprise, taille d'une image).
Clé : secret METEOFRANCE_CLE (en-tête « apikey », comme outils/radar.py)."""
import os, re, sys, time, datetime as dt, xml.etree.ElementTree as ET
import requests

K = os.environ.get('METEOFRANCE_CLE', '')
HD = {'apikey': K} if K else {}
API = 'https://public-api.meteofrance.fr/public/aromepi/1.0/wcs/'
SERVICES = ['MF-NWP-HIGHRES-AROMEPI-001-FRANCE-WCS', 'MF-NWP-HIGHRES-AROMEPI-0025-FRANCE-WCS']
S3 = 'https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net'


def get(url, params=None, hd=True, **kw):
    t = time.time()
    for i in range(3):
        try:
            r = requests.get(url, params=params, headers=HD if hd else {}, timeout=120, **kw)
            if r.status_code == 429: time.sleep(15); continue
            return r, time.time() - t
        except requests.RequestException as e:
            print('   erreur réseau', repr(e)[:150], flush=True); time.sleep(5)
    return None, time.time() - t


def bucket():
    """Le dépôt ouvert des modèles (meteo.data.gouv.fr / data.gouv.fr) contient-il AROME-PI ?"""
    print('== Dépôt ouvert', S3, flush=True)
    now = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    for i in range(1, 7):
        run = (now - dt.timedelta(hours=i)).strftime('%Y-%m-%dT%H:00:00Z')
        r, _ = get(S3, dict({'list-type': '2', 'prefix': f'pnt/{run}/', 'delimiter': '/'}), hd=False)
        if r is None: continue
        p = re.findall(r'<Prefix>([^<]+)</Prefix>', r.text)[1:]
        print('  run', run, '->', [x.split('/')[-2] for x in p] or '(rien)', flush=True)
    r, _ = get(S3, {'list-type': '2', 'prefix': 'pnt/', 'delimiter': '/', 'max-keys': '1000'}, hd=False)
    if r is not None:
        p = re.findall(r'<Prefix>pnt/([^<]+)/</Prefix>', r.text)
        print('  dossiers pnt/ :', len(p), 'premiers', p[:3], 'derniers', p[-3:], flush=True)
        if p:
            r2, _ = get(S3, {'list-type': '2', 'prefix': f'pnt/{p[-1]}/', 'delimiter': '/'}, hd=False)
            print('  modèles du dernier dossier', p[-1], ':', re.findall(r'<Prefix>pnt/[^/]+/([^<]+)/</Prefix>', r2.text) if r2 is not None else '?', flush=True)


def wcs(service):
    print('\n== WCS', service, flush=True)
    base = API + service
    r, s = get(base + '/GetCapabilities', {'service': 'WCS', 'version': '2.0.1', 'language': 'fre'})
    if r is None: return
    print('  GetCapabilities :', r.status_code, len(r.content), 'octets en', round(s, 1), 's', flush=True)
    if r.status_code != 200:
        print('  réponse :', r.text[:800], flush=True); return
    ids = re.findall(r'<(?:wcs:)?CoverageId>([^<]+)</', r.text)
    print('  couvertures :', len(ids), flush=True)
    par = {}
    for c in ids:
        m = re.match(r'(.+?)___(\d{4}-\d\d-\d\dT\d\d\.\d\d\.\d\dZ)(?:_(PT\w+))?$', c)
        if m: par.setdefault(m.group(1), {}).setdefault(m.group(2), set()).add(m.group(3) or '')
    for k in sorted(par):
        runs = sorted(par[k]); print(f'   {k:70s} {len(runs):3d} runs, dernier {runs[-1]} cumuls {sorted(par[k][runs[-1]])}', flush=True)
    pl = [k for k in par if 'PRECIPITATION' in k or 'RAIN' in k or 'SNOW' in k or 'REFLECTIVITY' in k]
    print('  champs pluie/neige :', pl, flush=True)
    if not pl: return
    k = next((x for x in pl if x.startswith('TOTAL_PRECIPITATION_RATE')), None) or next((x for x in pl if x.startswith('TOTAL_PRECIPITATION')), pl[0])
    run = sorted(par[k])[-1]; acc = sorted(par[k][run]); cid = f'{k}___{run}' + (f'_{acc[0]}' if acc[0] else '')
    t0 = dt.datetime.strptime(run, '%Y-%m-%dT%H.%M.%SZ').replace(tzinfo=dt.timezone.utc)
    print('  dernier run', run, '- publié depuis au plus', round((dt.datetime.now(dt.timezone.utc) - t0).total_seconds() / 60), 'min après son heure nominale (borne haute)', flush=True)
    r, s = get(base + '/DescribeCoverage', {'service': 'WCS', 'version': '2.0.1', 'coverageID': cid})
    if r is None: return
    print('  DescribeCoverage', cid, ':', r.status_code, round(s, 1), 's', flush=True)
    if r.status_code != 200: print(r.text[:800], flush=True); return
    x = r.text
    for tag in ('lowerCorner', 'upperCorner', 'low', 'high', 'axisLabels', 'uomLabels', 'offsetVector'):
        v = re.findall(rf'<[\w:]*{tag}>([^<]+)</', x)
        if v: print(f'   {tag}: {v[:6]}', flush=True)
    co = re.findall(r'<[\w:]*coefficients>([^<]+)</', x)
    tps = co[0].split() if co else []
    if not tps:
        tps = re.findall(r'<[\w:]*timePosition>([^<]+)</', x)
    print('   échéances :', len(tps), tps[:4], '...', tps[-3:], flush=True)
    # une image entière (une échéance), en GRIB2 puis en GeoTIFF : taille et temps
    ech = [t for t in tps if t] or []
    if not ech: print('   pas d\'échéance lue, essai sans subset temps', flush=True)
    sub = [f'time({ech[min(1, len(ech) - 1)]})'] if ech else []
    for fmt in ('application/wmo-grib', 'image/tiff'):
        p = [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', cid), ('format', fmt)] + [('subset', z) for z in sub]
        r, s = get(base + '/GetCoverage', p)
        if r is None: continue
        print(f'   GetCoverage {fmt} {sub} : {r.status_code} {len(r.content)} octets en {s:.1f} s, en-tête {r.content[:4]!r}', flush=True)
        if r.status_code != 200: print('   ', r.text[:600], flush=True)
        elif fmt == 'application/wmo-grib':
            try:
                import eccodes as ec, numpy as np
                open('/tmp/pi.grib2', 'wb').write(r.content)
                with open('/tmp/pi.grib2', 'rb') as fh:
                    while (g := ec.codes_grib_new_from_file(fh)) is not None:
                        k_ = lambda n: ec.codes_get(g, n); v = ec.codes_get_values(g)
                        print('    GRIB', k_('shortName'), k_('name'), 'Ni x Nj', k_('Ni'), k_('Nj'), 'lat', k_('latitudeOfFirstGridPointInDegrees'), '->', k_('latitudeOfLastGridPointInDegrees'),
                              'lon', k_('longitudeOfFirstGridPointInDegrees'), '->', k_('longitudeOfLastGridPointInDegrees'), 'pas', k_('iDirectionIncrementInDegrees'),
                              'échéance', k_('stepRange'), k_('stepUnits'), 'max', round(float(np.max(v)), 3), 'points > 0.1 :', int((v > .1).sum()), flush=True)
                        ec.codes_release(g)
            except Exception as e: print('    lecture GRIB impossible', repr(e)[:200], flush=True)
    # coût de toutes les échéances d'un run : on chronomètre 4 téléchargements
    if len(ech) > 4:
        t = time.time(); n = 0
        for e in ech[2:6]:
            r, _ = get(base + '/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', cid), ('format', 'application/wmo-grib'), ('subset', f'time({e})')])
            n += len(r.content) if r is not None and r.status_code == 200 else 0
        d = (time.time() - t) / 4
        print(f'   4 échéances : {n / 4 / 1e6:.2f} Mo et {d:.1f} s chacune en moyenne -> {len(ech)} échéances : {n / 4 * len(ech) / 1e6:.0f} Mo, ~{d * len(ech) / 60:.1f} min en série ({len(ech)} requêtes ; limite 100/min)', flush=True)


def detail(service='MF-NWP-HIGHRES-AROMEPI-001-FRANCE-WCS'):
    """Run complet précédent : nombre d'échéances par champ, et une image découpée sur l'emprise de la carte du site."""
    base = API + service; print('\n== Détail', service, flush=True)
    r, _ = get(base + '/GetCapabilities', {'service': 'WCS', 'version': '2.0.1', 'language': 'fre'}); ids = re.findall(r'<(?:wcs:)?CoverageId>([^<]+)</', r.text)
    runs = sorted({m.group(1) for c in ids if (m := re.search(r'___(\d{4}-\d\d-\d\dT\d\d\.\d\d\.\d\dZ)', c))}); print('  runs du', runs[0], 'au', runs[-1], '(', len(runs), ')', flush=True)
    for run in runs[-3:]:
        for k in ('TOTAL_PRECIPITATION_RATE__GROUND_OR_WATER_SURFACE', 'TOTAL_PRECIPITATION__GROUND_OR_WATER_SURFACE', 'LOW_CLOUD_COVER__GROUND_OR_WATER_SURFACE', 'REFLECTIVITY_MAX_DBZ__GROUND_OR_WATER_SURFACE'):
            for acc in ([''] if 'PRECIPITATION__' not in k else ['_PT15M']):
                cid = f'{k}___{run}{acc}'
                if cid not in ids: continue
                r, _ = get(base + '/DescribeCoverage', {'service': 'WCS', 'version': '2.0.1', 'coverageID': cid})
                co = re.findall(r'<[\w:]*coefficients>([^<]+)</', r.text) if r is not None else []
                t = co[0].split() if co else []
                print(f'   {run} {k[:40]}{acc}: {len(t)} échéances, {t[:1]} -> {t[-1:]} s', flush=True)
    run = runs[-2]; cid = f'TOTAL_PRECIPITATION_RATE__GROUND_OR_WATER_SURFACE___{run}'
    import numpy as np, eccodes as ec
    for nom, sub in (('entier', []), ('emprise carte (lat 41.8-51.6, long -12-10)', ['lat(41.8,51.6)', 'long(-12,10)'])):
        p = [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', cid), ('format', 'application/wmo-grib'), ('subset', 'time(3600)')] + [('subset', z) for z in sub]
        r, s = get(base + '/GetCoverage', p)
        print(f'   GetCoverage {nom}: {r.status_code} {len(r.content) / 1e6:.2f} Mo en {s:.1f} s', flush=True)
        if r.status_code != 200: print(r.text[:400]); continue
        open('/tmp/pi.grib2', 'wb').write(r.content)
        with open('/tmp/pi.grib2', 'rb') as fh:
            g = ec.codes_grib_new_from_file(fh); v = ec.codes_get_values(g); mv = ec.codes_get(g, 'missingValue'); bpv = ec.codes_get(g, 'bitsPerValue'); pk = ec.codes_get(g, 'packingType')
            ok = v[v < mv - 1] if mv > 1000 else v
            print(f'    {ec.codes_get(g, "Ni")}x{ec.codes_get(g, "Nj")} manquant={mv} ({(v >= mv - 1).mean() * 100:.1f} %) codage {pk} {bpv} bits ; valeurs : max {ok.max():.2f} ; > 0,1 : {(ok > .1).mean() * 100:.1f} % ; > 1 : {(ok > 1).mean() * 100:.2f} % ; centiles 99/99.9 {np.percentile(ok, 99):.2f}/{np.percentile(ok, 99.9):.2f}', flush=True)
            print('    paramètre', ec.codes_get(g, 'discipline'), ec.codes_get(g, 'parameterCategory'), ec.codes_get(g, 'parameterNumber'), 'unités', ec.codes_get(g, 'parameterUnits'), flush=True)
            ec.codes_release(g)


def mesure(service='MF-NWP-HIGHRES-AROMEPI-001-FRANCE-WCS'):
    """Gain attendu du quart d'heure : accord à mi-chemin (images déplacées par le flot) entre deux images à 60 min contre 15 min d'écart."""
    import numpy as np, eccodes as ec, cv2
    base = API + service
    r, _ = get(base + '/GetCapabilities', {'service': 'WCS', 'version': '2.0.1', 'language': 'fre'}); ids = re.findall(r'<(?:wcs:)?CoverageId>([^<]+)</', r.text)
    runs = sorted({m.group(1) for c in ids if (m := re.search(r'TOTAL_PRECIPITATION_RATE__GROUND_OR_WATER_SURFACE___(\d{4}-\d\d-\d\dT\d\d\.\d\d\.\d\dZ)$', c))})
    run = runs[-2]; cid = f'TOTAL_PRECIPITATION_RATE__GROUND_OR_WATER_SURFACE___{run}'; print('\n== Mesure sur le run', run, flush=True)
    def img(t):
        r, _ = get(base + '/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', cid), ('format', 'application/wmo-grib'), ('subset', f'time({t})'), ('subset', 'lat(41.8,51.6)'), ('subset', 'long(-12,10)')])
        g = ec.codes_new_from_message(r.content); v = ec.codes_get_values(g).reshape(ec.codes_get(g, 'Nj'), ec.codes_get(g, 'Ni')); ec.codes_release(g)
        v = np.where(v > 9000, 0, v); return np.clip(np.log(np.maximum(v, .01) / .06) / np.log(1000), 0, 1).astype('f4')
    def dis(a, b):
        qa, qb = [cv2.resize((np.clip(z * 1.4, 0, 1) * 255).astype('uint8'), (z.shape[1] // 2, z.shape[0] // 2), interpolation=cv2.INTER_AREA) for z in (a, b)]
        f = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(qa, qb, None)
        f = cv2.resize(cv2.resize(f, (112, 70), interpolation=cv2.INTER_AREA), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR) * 2; return f
    GY, GX = np.mgrid[0:981, 0:2201].astype('f4')
    def mi(a, b, f, u=.5):
        A = cv2.remap(a, GX - u * f[..., 0], GY - u * f[..., 1], cv2.INTER_LINEAR); B = cv2.remap(b, GX + (1 - u) * f[..., 0], GY + (1 - u) * f[..., 1], cv2.INTER_LINEAR)
        o = []
        for t in (20 / 252, 104 / 252):
            x, y = A > t, B > t; o.append((x & y).sum() / max(1, (x | y).sum()))
        return o
    T = {}
    for h in (1, 3):
        I = [img(3600 * h + 900 * i) for i in range(5)]
        print(f'  échéance {h} h : pluie > 0,1 mm/h sur {(I[0] > 20 / 252).mean() * 100:.1f} % de la carte', flush=True)
        if (I[0] > 20 / 252).mean() < .003: continue
        z = np.zeros(I[0].shape + (2,), 'f4')
        T.setdefault('60 min, sans flot', []).append(mi(I[0], I[4], z)); T.setdefault('60 min, flot DIS', []).append(mi(I[0], I[4], dis(I[0], I[4])))
        for i in range(4):
            T.setdefault('15 min, sans flot', []).append(mi(I[i], I[i + 1], z)); T.setdefault('15 min, flot DIS', []).append(mi(I[i], I[i + 1], dis(I[i], I[i + 1])))
    for k, v in T.items(): v = np.mean(v, 0); print(f'   {k:22s} accord à mi-chemin  > 0,1 mm/h : {v[0]:.3f}   > 1 mm/h : {v[1]:.3f}', flush=True)


if __name__ == '__main__':
    print('clé présente :', bool(K), flush=True)
    try: bucket()
    except Exception as e: print('dépôt ouvert : erreur', repr(e)[:200], flush=True)
    if os.environ.get('DETAIL') == 'mesure':
        mesure(); sys.exit()
    if os.environ.get('DETAIL'):
        detail(); sys.exit()
    for s in SERVICES:
        try: wcs(s)
        except Exception as e: print('WCS', s, 'erreur', repr(e)[:300], flush=True)
