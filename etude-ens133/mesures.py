"""Mesures horaires Météo-France (data.gouv, Licence Ouverte 2.0) aux stations de l'étude : mesures.json.gz {station: {AAAA-MM-JJTHH: [t, rr1, ww]}}."""
import requests, json, gzip, io, csv, sys
ids = {s['id'] for s in json.load(open('etude-icon-fin/stations_etude.json', encoding='utf-8'))}; a, z = sys.argv[1], sys.argv[2]; M = {}
R = requests.get('https://www.data.gouv.fr/api/1/datasets/donnees-climatologiques-de-base-horaires/', timeout=60).json()['resources']
for dep in sorted({i[:2] for i in ids}):
    rs = sorted([x for x in R if x['title'].startswith(f'HOR_departement_{dep}_periode_')], key=lambda x: x['title'])[-1:]
    for x in rs:
        for k in range(4):
            try: b = requests.get(x['url'], timeout=300).content; break
            except requests.RequestException: b = b''
        if not b: continue
        f = io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(b)) if b[:2] == b'\x1f\x8b' else io.BytesIO(b), encoding='latin-1')
        rd = csv.reader(f, delimiter=';'); h = next(rd); I = [h.index(c) if c in h else None for c in ('NUM_POSTE', 'AAAAMMJJHH', 'T', 'RR1', 'WW')]
        num = lambda v: float(v.replace(',', '.')) if v not in ('', None) else None
        for r in rd:
            if r[I[0]] in ids and a <= r[I[1]][:8] <= z:
                d = r[I[1]]
                try: M.setdefault(r[I[0]], {})[f'{d[:4]}-{d[4:6]}-{d[6:8]}T{d[8:10]}'] = [num(r[I[2]]), num(r[I[3]]), num(r[I[4]]) if I[4] is not None else None]
                except ValueError: pass
        print(dep, x['title'], sum(len(v) for s, v in M.items() if s[:2] == dep), flush=True)
json.dump(M, gzip.open('mesures.json.gz', 'wt'), separators=(',', ':'))
