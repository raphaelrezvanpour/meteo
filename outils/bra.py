"""Bulletins de risque d'avalanche Météo-France (API DPBRA, Licence Ouverte « Météo-France ») -> <dossier>/bra.json.
Usage : python outils/bra.py [dossier]. Une fois par heure suffit (bulletins publiés vers 16 h, parfois corrigés).
bra.json = {t, massifs: [{c: code, n: nom, r: région, la, lo, p: contour simplifié [[lo, la], ...] (plusieurs anneaux possibles),
  d: date du bulletin, v: valide jusqu'à, r1, r2, alt, rmax, rj2, dj2, pentes: 8 booléens N NE E SE S SW W NW, titre, resume, accidentel, naturel,
  j2: commentaire J+2, qualite, enn: {date, nord, sud, niv: [[alt, n, s], ...]}, nf: {alt, j: [[date, min, max], ...]},
  meteo: [[date, iso0, pluie-neige, vent1, dir1, vent2, dir2], ...], alt1, alt2}], erreurs}."""
import os, sys, json, time, datetime as dt, xml.etree.ElementTree as ET, requests
D = sys.argv[1] if len(sys.argv) > 1 else 'radar'; os.makedirs(D, exist_ok=True)
K = os.environ['METEOFRANCE_CLE']; B = 'https://public-api.meteofrance.fr/public/DPBRA/v1'; S = requests.Session(); S.headers['apikey'] = K
def get(chemin, **p):
    for i in range(3):
        try:
            r = S.get(B + chemin, params=p, timeout=60)
            if r.status_code == 200: return r
            if r.status_code in (404, 400): return None
        except requests.RequestException: pass
        time.sleep(3 + 5 * i)
    return None
def simplifie(anneau, pas=.01):
    """Contour allégé (un point tous les ~1 km, 3 décimales) : assez pour savoir dans quel massif tombe une station."""
    o = []
    for lo, la in anneau:
        q = [round(lo, 3), round(la, 3)]
        if not o or abs(q[0] - o[-1][0]) + abs(q[1] - o[-1][1]) >= pas: o.append(q)
    return o
def num(x):
    try: return int(float(x))
    except (TypeError, ValueError): return None
def txt(e, chemin):
    x = e.find(chemin); return (x.text or '').strip() if x is not None and x.text else ''
L = get('/liste-massifs'); out, err = [], []
if L is None: sys.exit('bra : liste des massifs indisponible')
for f in L.json().get('features', []):
    pr = f.get('properties') or {}; g = f.get('geometry') or {}; c = pr.get('code')
    ann = g.get('coordinates') or []
    if g.get('type') == 'Polygon': ann = [ann[0]]
    elif g.get('type') == 'MultiPolygon': ann = [p[0] for p in ann]
    m = dict(c=c, n=pr.get('title'), reg=pr.get('mountain'), la=round(pr.get('lat_center') or 0, 3), lo=round(pr.get('lon_center') or 0, 3), zmin=pr.get('ele_min'), zmax=pr.get('ele_max'), p=[simplifie(a) for a in ann])
    r = get('/massif/BRA', **{'id-massif': c, 'format': 'xml'}); time.sleep(1.3)
    if r is None: err.append(c); out.append(m); continue
    try:
        x = ET.fromstring(r.content); a = x.attrib; R = x.find('CARTOUCHERISQUE/RISQUE'); P = x.find('CARTOUCHERISQUE/PENTE')
        m.update(d=a.get('DATEBULLETIN'), v=a.get('DATEVALIDITE'), r1=num(R.get('RISQUE1')), r2=num(R.get('RISQUE2')), alt=num(R.get('ALTITUDE')), rmax=num(R.get('RISQUEMAXI')),
                 e1=R.get('EVOLURISQUE1') or '', e2=R.get('EVOLURISQUE2') or '', loc1=R.get('LOC1') or '', loc2=R.get('LOC2') or '', com=R.get('COMMENTAIRE') or '',
                 rj2=num(R.get('RISQUEMAXIJ2')), dj2=R.get('DATE_RISQUE_J2'), pentes=[P.get(k) == 'true' for k in ('N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW')] if P is not None else None,
                 pcom=(P.get('COMMENTAIRE') or '') if P is not None else '', titre=txt(x, 'STABILITE/TITRE'), stab=txt(x, 'STABILITE/TEXTESANSTITRE'), accidentel=txt(x, 'CARTOUCHERISQUE/ACCIDENTEL'),
                 naturel=txt(x, 'CARTOUCHERISQUE/NATUREL'), j2=txt(x, 'CARTOUCHERISQUE/CommentaireRisqueJ2'), qualite=txt(x, 'QUALITE/TEXTE'), avis=txt(x, 'CARTOUCHERISQUE/AVIS'))
        E = x.find('ENNEIGEMENT')
        if E is not None: m['enn'] = dict(date=E.get('DATE'), nord=num(E.get('LimiteNord')), sud=num(E.get('LimiteSud')), niv=[[num(n.get('ALTI')), num(n.get('N')), num(n.get('S'))] for n in E.findall('NIVEAU')])
        N = x.find('NEIGEFRAICHE')
        if N is not None: m['nf'] = dict(alt=num(N.get('ALTITUDESS')), j=[[n.get('DATE', '')[:10], num(n.get('SS24Min')), num(n.get('SS24Max'))] for n in N.findall('NEIGE24H')])
        M = x.find('METEO')
        if M is not None:
            m['alt1'], m['alt2'] = num(M.get('ALTITUDEVENT1')), num(M.get('ALTITUDEVENT2')); m['mcom'] = txt(M, 'COMMENTAIRE')
            m['meteo'] = [[e.get('DATE'), num(e.get('ISO0')), num(e.get('PLUIENEIGE')), num(e.get('FF1')), e.get('DD1'), num(e.get('FF2')), e.get('DD2'), num(e.get('MERNUAGES'))] for e in M.findall('ECHEANCE')]
    except Exception as e: err.append(c); print('bra : massif', c, repr(e)[:150], flush=True)
    out.append(m)
o = dict(t=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), source='Météo-France, bulletins de risque d’avalanche', massifs=out, erreurs=err)
json.dump(o, open(f'{D}/bra.json.tmp', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); os.replace(f'{D}/bra.json.tmp', f'{D}/bra.json')
print('bra :', len(out), 'massifs,', len([m for m in out if m.get('rmax')]), 'bulletins, erreurs', err, ';', round(os.path.getsize(f'{D}/bra.json') / 1e3), 'ko', flush=True)
