"""Hauteurs de neige, pistes et remontées ouvertes des stations de ski (flux SkiRadar, skiradar.fr, attribution obligatoire)
-> sortie/skiradar.json, compact. Ne fait jamais échouer la collecte ; garde le fichier précédent si le flux répond mal.
Usage : python outils/skiradar.py [brut.json] [sortie.json]   (brut : flux déjà téléchargé, liste de stations ou réponse de l'API)"""
import json, os, sys, time

U = 'https://api.skiradar.fr/api/v1/geo-feed'
LIC = 'Données factuelles réutilisables avec attribution « skiradar.fr » et lien vers la fiche (enveloppe du flux, champ licence)'
UA = {'User-Agent': 'Embellie (site météo, github.com/raphaelrezvanpour/meteo)'}

def telecharge():
    import requests
    S, p, t, tp = [], 1, None, 1
    while p <= tp:
        j = None
        for e in range(3):
            try:
                r = requests.get(U, params={'niche': 'montagne', 'limit': 500, 'page': p}, headers=UA, timeout=60)
                if r.status_code == 200: j = r.json(); break
                print('skiradar : page', p, 'code', r.status_code, flush=True)
            except Exception as x: print('skiradar : page', p, repr(x)[:100], flush=True)
            time.sleep(20 * (e + 1))
        if j is None: return None, None
        S += j.get('stations') or []; t = t or j.get('generatedAt'); tp = int(j.get('totalPages') or 1); p += 1
        if p <= tp: time.sleep(3)
    return t, S

def g(d, *k):
    for x in k:
        if not isinstance(d, dict): return None
        d = d.get(x)
    return d

def compact(t, S):
    out = []
    for s in S:
        n = s.get('neige') if isinstance(s.get('neige'), dict) else {}
        pn = n.get('pistesParNiveau') if isinstance(n.get('pistesParNiveau'), dict) else None
        pv = [[g(pn, c, 'ouvertes'), g(pn, c, 'total')] for c in ('vertes', 'bleues', 'rouges', 'noires')] if pn else None
        dc = n.get('derniereChute'); dc = str(dc)[:10] if dc else None
        w = s.get('webcams'); w = len(w) if isinstance(w, list) else (w if isinstance(w, (int, float)) else 0)
        la, lo = g(s, 'geo', 'lat'), g(s, 'geo', 'lng')
        out.append({'id': s.get('id'), 'n': s.get('name'), 'la': None if la is None else round(float(la), 4), 'lo': None if lo is None else round(float(lo), 4),
                    'm': s.get('massif'), 'ab': g(s, 'altitudes', 'bas'), 'as': g(s, 'altitudes', 'sommet'), 'nb': n.get('basCm'), 'nh': n.get('hautCm'),
                    'po': n.get('pistesOuvertes'), 'pt': n.get('pistesTotal'), 'ro': n.get('remonteesOuvertes'), 'rt': n.get('remonteesTotal'), 'pv': pv,
                    'dc': dc, 'rl': n.get('releveLe'), 'w': int(w or 0), 'u': s.get('url'), 'so': s.get('siteOfficiel'),
                    # page Montagne v2 : état déclaré (ouvert, partiel, ferme, inconnu ; absent = pas de bulletin de moins de 48 h), domaine skiable total
                    # (km et pistes par couleur, d'après la station, l'ANMSM, le registre STRMTG ou OpenStreetMap), d'où vient la hauteur
                    'st': n.get('statut'), 'src': n.get('source'), 'ed': n.get('editeur') or n.get('declarant'), 'km': g(s, 'pistes', 'km'), 'kmr': g(s, 'pistes', 'kmDomaineRelie'),
                    'dr': g(s, 'pistes', 'domaineRelie'), 'pT': [g(s, 'pistes', c) for c in ('vertes', 'bleues', 'rouges', 'noires')], 'rT': g(s, 'pistes', 'remontees'),
                    'sp': g(s, 'pistes', 'snowpark'), 'nk': g(s, 'pistes', 'nordiqueKm'), 'av': g(s, 'altitudes', 'village'), 'co': s.get('commune'),
                    'kms': g(s, 'sourcesChiffres', 'kmPistes', 'source'), 'po2': n.get('poste'), 'pz': n.get('posteAltitude'),
                    'js': g(s, 'neigeObservee', 'joursSkiablesMoyen'), 'jsp': g(s, 'neigeObservee', 'poste'), 'jsz': g(s, 'neigeObservee', 'posteAltitude')})
    return {'t': t, 's': out, 'lic': LIC}

def main():
    dest = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('SKIRADAR_SORTIE', 'sortie/skiradar.json')
    try:
        if len(sys.argv) > 1:
            j = json.load(open(sys.argv[1], encoding='utf-8')); S = j if isinstance(j, list) else j.get('stations') or []; t = None if isinstance(j, list) else j.get('generatedAt')
            if t is None: t = max((str(g(s, 'neige', 'releveLe') or '') for s in S), default='') or None
        else: t, S = telecharge()
        if not S or len(S) < 100: print('skiradar : flux incomplet (', 0 if not S else len(S), 'stations), on garde le fichier précédent', flush=True); return
        o = compact(t, S); os.makedirs(os.path.dirname(dest) or '.', exist_ok=True)
        json.dump(o, open(dest, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print('skiradar :', len(o['s']), 'stations,', sum(1 for x in o['s'] if x['nh'] is not None), 'avec hauteur de neige ; flux du', t, flush=True)
    except Exception as x: print('skiradar : indisponible', repr(x)[:150], flush=True)

if __name__ == '__main__': main()
