"""Découverte de l'API PE-AROME (et PE-ARPEGE) de Météo-France : services WCS, couvertures, membres, échéances, champs de pluie.
Ne publie rien : écrit tout dans le journal (workflow pearome-test.yml, étape « decouverte »). Clé : METEOFRANCE_CLE (en-tête apikey)."""
import os, re, sys, time, datetime as dt
import requests

HD = {'apikey': os.environ.get('METEOFRANCE_CLE', '')}
B = 'https://public-api.meteofrance.fr/public'
CANDIDATS = {
    'pearome/1.0': ['MF-NWP-HIGHRES-PEARO-001-FRANCE-WCS', 'MF-NWP-HIGHRES-PEARO-0025-FRANCE-WCS', 'MF-NWP-HIGHRES-PEAROME-001-FRANCE-WCS',
                    'MF-NWP-HIGHRES-PEAROME-0025-FRANCE-WCS', 'MF-NWP-HIGHRES-PE-AROME-0025-FRANCE-WCS', 'MF-NWP-HIGHRES-PEARO-01-FRANCE-WCS'],
    'pearpege/1.0': ['MF-NWP-GLOBAL-PEARP-01-EUROPE-WCS', 'MF-NWP-GLOBAL-PEARP-025-GLOBE-WCS', 'MF-NWP-GLOBAL-PEARPEGE-01-EUROPE-WCS',
                     'MF-NWP-GLOBAL-PEARP-05-GLOBE-WCS'],
}


def get(url, params=None):
    for i in range(3):
        try:
            t = time.time(); r = requests.get(url, params=params, headers=HD, timeout=120)
            if r.status_code == 429: time.sleep(15); continue
            return r, time.time() - t
        except requests.RequestException as e: print('   réseau', repr(e)[:150], flush=True); time.sleep(5)
    return None, 0


def wcs(ctx, svc):
    base = f'{B}/{ctx}/wcs/{svc}'
    r, s = get(base + '/GetCapabilities', {'service': 'WCS', 'version': '2.0.1', 'language': 'fre'})
    if r is None: print('  ', svc, ': pas de réponse', flush=True); return None
    if r.status_code != 200: print(f'   {svc} : {r.status_code} {r.text[:200]!r}', flush=True); return None
    ids = re.findall(r'<(?:wcs:)?CoverageId>([^<]+)</', r.text)
    print(f'\n== {ctx} {svc} : GetCapabilities {len(r.content)} octets en {s:.1f} s, {len(ids)} couvertures', flush=True)
    print('   début :', r.text[:600].replace('\n', ' '), flush=True)
    par = {}
    for c in ids:
        m = re.match(r'(.+?)___(\d{4}-\d\d-\d\dT\d\d\.\d\d\.\d\dZ)(?:_(.+))?$', c)
        if m: par.setdefault(m.group(1), {}).setdefault(m.group(2), set()).add(m.group(3) or '')
        else: par.setdefault(c, {}).setdefault('?', set())
    for k in sorted(par):
        runs = sorted(par[k]); print(f'   {k:75s} {len(runs):3d} runs [{runs[0]} .. {runs[-1]}] suffixes {sorted(par[k][runs[-1]])[:12]}', flush=True)
    pluie = [c for c in ids if re.search(r'PRECIP|RAIN|PROBA|QUANTILE|PERCENT', c)]
    print('   couvertures pluie / proba (dernier run) :', flush=True)
    der = {}
    for c in pluie:
        m = re.match(r'(.+?)___(\S+?Z)(?:_(.+))?$', c)
        if m and (m.group(1), m.group(3)) not in der or (m and m.group(2) > der[(m.group(1), m.group(3))][0]): der[(m.group(1), m.group(3))] = (m.group(2), c)
    exemples = []
    for (k, suf), (run, c) in sorted(der.items()): print('     ', c, flush=True); exemples.append(c)
    # quelques DescribeCoverage : axes (membres ? échéances ? hauteur ?), emprise, résolution
    vus = set()
    for c in exemples + [c for c in ids if c not in exemples][:0]:
        k = re.sub(r'___.*', '', c)
        if k in vus and len(vus) > 3: continue
        vus.add(k)
        r, s = get(base + '/DescribeCoverage', {'service': 'WCS', 'version': '2.0.1', 'coverageID': c})
        if r is None or r.status_code != 200: print('   Describe', c, getattr(r, 'status_code', '?'), (r.text[:300] if r is not None else ''), flush=True); continue
        t = re.sub(r'\s+', ' ', r.text)
        axes = re.findall(r'axisLabels="([^"]+)"', t); lo = re.findall(r'<[\w:]*lowerCorner>([^<]+)<', t); hi = re.findall(r'<[\w:]*upperCorner>([^<]+)<', t)
        co = re.findall(r'<[\w:]*coefficients>([^<]+)</', t); lim = re.findall(r'<[\w:]*high>([^<]+)</', t)
        off = re.findall(r'<[\w:]*offsetVector[^>]*>([^<]+)<', t); ex = re.findall(r'(<[\w:]*(?:Member|member|ensemble|Ensemble|threshold|Threshold|level)[^>]*>[^<]{0,80})', t)
        print(f'   Describe {c}\n      axes {axes} bas {lo[:2]} haut {hi[:2]} grille {lim[:2]} pas {off[:3]}\n      échéances/coef {[x[:300] for x in co]}', flush=True)
        if ex: print('      mots membre/seuil :', ex[:10], flush=True)
        for m in re.finditer(r'<(?:\w+:)?(?:swe:)?(?:field|Field|Quantity|description|Description|label)[^>]*>([^<]{2,200})<', t):
            print('      ', m.group(1)[:200], flush=True)
        if len(vus) > 12: break
    return base, ids, exemples


def main():
    print('Heure', dt.datetime.now(dt.timezone.utc).isoformat(), flush=True)
    for ctx in ('pearome/1.0', 'pearpege/1.0'):
        for p in ('', '/wcs', '/wcs/'):
            r, _ = get(f'{B}/{ctx}{p}')
            if r is not None: print(f'{ctx}{p} -> {r.status_code} {r.text[:300]!r}', flush=True)
    res = {}
    for ctx, l in CANDIDATS.items():
        for svc in l:
            x = wcs(ctx, svc)
            if x: res[(ctx, svc)] = x
    # un GetCoverage d'essai : premier champ pluie, petite zone (Grenoble), première échéance
    for (ctx, svc), (base, ids, ex) in res.items():
        for c in ex[:6]:
            r, _ = get(base + '/DescribeCoverage', {'service': 'WCS', 'version': '2.0.1', 'coverageID': c})
            co = re.findall(r'<[\w:]*coefficients>([^<]+)</', r.text) if r is not None and r.status_code == 200 else []
            e = co[0].split()[min(3, len(co[0].split()) - 1)] if co else '3600'
            axes = re.findall(r'axisLabels="([^"]+)"', r.text if r is not None else '')
            sub = [('subset', f'time({e})'), ('subset', 'lat(45,45.4)'), ('subset', 'long(5.5,6)')]
            for fmt in ('application/wmo-grib', 'image/tiff'):
                r2, s = get(base + '/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', c), ('format', fmt), *sub])
                if r2 is None: continue
                print(f'   GetCoverage {c} t={e} axes {axes[:1]} {fmt}: {r2.status_code} {len(r2.content)} o en {s:.1f} s {r2.content[:4]!r}',
                      (r2.text[:400] if r2.status_code != 200 else ''), flush=True)
                if r2.status_code == 200 and r2.content[:4] == b'GRIB':
                    try:
                        import eccodes as ec
                        n = 0
                        # lire les messages un par un
                        data = r2.content; pos = 0
                        while pos < len(data) and n < 60:
                            i = data.find(b'GRIB', pos)
                            if i < 0: break
                            g = ec.codes_new_from_message(data[i:])
                            ln = ec.codes_get(g, 'totalLength')
                            def k(x):
                                try: return ec.codes_get(g, x)
                                except Exception: return None
                            v = ec.codes_get_values(g)
                            print(f'      msg {n}: {k("shortName")} {k("name")} pdt {k("productDefinitionTemplateNumber")} membre {k("perturbationNumber")}/{k("numberOfForecastsInEnsemble")} '
                                  f'proba {k("probabilityType")} seuils {k("scaledValueOfLowerLimit")}e-{k("scaleFactorOfLowerLimit")} / {k("scaledValueOfUpperLimit")}e-{k("scaleFactorOfUpperLimit")} '
                                  f'Ni {k("Ni")} Nj {k("Nj")} pas {k("iDirectionIncrementInDegrees")} unités {k("units")} min {v.min():.3g} max {v.max():.3g} moy {v.mean():.3g}', flush=True)
                            ec.codes_release(g); pos = i + ln; n += 1
                    except Exception as x: print('      eccodes :', repr(x)[:200], flush=True)
                    break


def suite():
    """Deuxième passage : noms PE-ARPEGE (message d'erreur complet), découpage en temps sur plusieurs échéances, valeurs typiques."""
    print('Heure', dt.datetime.now(dt.timezone.utc).isoformat(), flush=True)
    for svc in ('MF-NWP-GLOBAL-PEARP-01-EUROPE-WCS', 'MF-NWP-GLOBAL-PEARPEGE-01-EUROPE-WCS', 'MF-NWP-GLOBAL-PEARPEGE-025-GLOBE-WCS', 'MF-NWP-GLOBAL-PEARP-025-GLOBE-WCS',
                'MF-NWP-GLOBAL-PEARPEGE-01-FRANCE-WCS', 'MF-NWP-GLOBAL-PEARP-01-FRANCE-WCS', 'MF-NWP-GLOBAL-PEARPEGE-0025-FRANCE-WCS', 'MF-NWP-GLOBAL-PEARPEGE-05-GLOBE-WCS'):
        r, _ = get(f'{B}/pearpege/1.0/wcs/{svc}/GetCapabilities', {'service': 'WCS', 'version': '2.0.1', 'language': 'fre'})
        if r is None: continue
        if r.status_code != 200: print(f'  {svc} : {r.status_code} {re.sub(r"<[^>]+>", " ", r.text)[:700]}', flush=True); continue
        ids = re.findall(r'<(?:wcs:)?CoverageId>([^<]+)</', r.text); noms = sorted({re.sub(r'___.*', '', c) for c in ids}); runs = sorted({re.sub(r'.*___', '', c) for c in ids})
        print(f'  {svc} : {len(ids)} couvertures, {len(noms)} champs, runs {runs[:1]} .. {runs[-2:]}', flush=True)
        for k in noms: print('     ', k, flush=True)
    base = f'{B}/pearome/1.0/wcs/MF-NWP-HIGHRES-PEAROME-0025-FRANCE-WCS'
    r, _ = get(base + '/GetCapabilities', {'service': 'WCS', 'version': '2.0.1', 'language': 'fre'})
    ids = re.findall(r'<(?:wcs:)?CoverageId>([^<]+)</', r.text); runs = sorted({re.sub(r'.*___', '', c) for c in ids})
    print('PE-AROME runs publiés :', runs, flush=True)
    der = runs[-1]
    for c in (f'N_PROBA_PRECI03_1__GROUND_OR_WATER_SURFACE___{der}', f'N_PROBA_SOLID03_05__GROUND_OR_WATER_SURFACE___{der}', f'N_PROBA_PRECI01_1__GROUND_OR_WATER_SURFACE___{der}'):
        r, _ = get(base + '/DescribeCoverage', {'service': 'WCS', 'version': '2.0.1', 'coverageID': c})
        t = re.sub(r'\s+', ' ', r.text) if r is not None else ''
        print('  Describe', c, ':', re.findall(r'<(?:\w+:)?(?:description|Description)[^>]*>([^<]{2,200})<', t)[:2], 'grille', re.findall(r'<[\w:]*high>([^<]+)</', t)[:1],
              'coin', re.findall(r'<[\w:]*lowerCorner>([^<]+)<', t)[:2], re.findall(r'<[\w:]*upperCorner>([^<]+)<', t)[:2], 'uom', re.findall(r'uom[^=]*="([^"]+)"', t)[:4], flush=True)
        for sub in (['time(10800,21600)'], ['time(10800)'], []):
            r2, s = get(base + '/GetCoverage', [('service', 'WCS'), ('version', '2.0.1'), ('coverageid', c), ('format', 'application/wmo-grib'),
                                                 *[('subset', x) for x in sub + ['lat(41.2,51.3)', 'long(-5.3,9.8)']]])
            if r2 is None: continue
            n = r2.content.count(b'GRIB') if r2.status_code == 200 else 0
            print(f'    GetCoverage {sub or "sans temps"} : {r2.status_code} {len(r2.content)} o, {n} messages GRIB, {s:.1f} s', (r2.text[:300] if r2.status_code != 200 else ''), flush=True)
    # valeurs : où pleut-il, en quelle unité ?
    import numpy as np
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import pearome as P
        run = dt.datetime.strptime(der, '%Y-%m-%dT%H.%M.%SZ').replace(tzinfo=dt.timezone.utc)
        for t in (10800, 43200, 86400, 129600, 172800):
            for c in (P.PLUIE, P.NEIGE, 'N_PROBA_PRECI03_5__GROUND_OR_WATER_SURFACE'):
                try: v, la0, lo0, dj, di, e = P.champ(P.cid(c, run), t)
                except Exception as x: print('   ', c, t, repr(x)[:150], flush=True); continue
                q = v[np.isfinite(v)]; vals = np.unique(q)
                print(f'    +{t // 3600} h {c[8:20]} : {v.shape}, coin {la0:.3f} {lo0:.3f} pas {dj} {di}, min {q.min():.3g} max {q.max():.3g}, > 0 sur {100 * (q > 0).mean():.1f} %, '
                      f'{len(vals)} valeurs distinctes, ex. {vals[:: max(1, len(vals) // 12)][:14].round(3).tolist()}', flush=True)
    except Exception as x: print('valeurs : échec', repr(x)[:300], flush=True)


if __name__ == '__main__': suite() if os.environ.get('PEAROME_TOUT') != '1' else main()
