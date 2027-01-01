"""Prépare la page de suivi d'une nouvelle tempête nommée (site/pages/tempete-evt.js), sans toucher au code de la page.

python3 outils/nouvel_episode.py --nom Floriane --jour 2027-02-14 --debut 2027-02-13T20:00 --fin 2027-02-15T02:00 [--officiel] [--id tempete-floriane] [--essai]

Heures de Paris. « debut » et « fin » : heures prises en compte pour les rafales prévues ; « jour » : jour du pic. Écrit les trois endroits qui doivent dire la même chose :
  site/evenement.json (calcul et relevés), la liste EVTS de site/app.js (page, bandeau, menus), site/seo/pages.json (adresse, titre, description : à relire).
L'épisode précédent reste dans EVTS comme archive seulement si ses données ont été figées (outils/evenement_archive.py) ; sinon il en est retiré.
--verifie : contrôle seulement que les trois fichiers concordent (utilisé par outils/tempete_evt_test.js)."""
import argparse, datetime as dt, json, os, re, sys, unicodedata, zoneinfo
RAC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); F = lambda *p: os.path.join(RAC, *p); PARIS = zoneinfo.ZoneInfo('Europe/Paris')
JOURS = 'lundi mardi mercredi jeudi vendredi samedi dimanche'.split(); MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split()
RE = re.compile(r'(const EVTS = \[\n)(.*?)(\]\.map\(o =>)', re.S)
def lis_evts(s): return [dict(re.findall(r"(\w+): '([^']*)'", l), off='off: true' in l, arch='arch: true' in l) for l in RE.search(s).group(2).splitlines() if l.strip()]
def ligne(e): return f"  {{ id: '{e['id']}', nom: '{e['nom']}', off: {str(bool(e['off'])).lower()}, jour: '{e['jour']}', debut: '{e['debut']}', fin: '{e['fin']}', bd: '{e['bd']}', vig: '{e['vig']}'{', arch: true' if e.get('arch') else ''} }},\n"
def iso(x):
    t = dt.datetime.fromisoformat(x); t = t if t.tzinfo else t.replace(tzinfo=PARIS); return t.astimezone(PARIS).isoformat(timespec='minutes')
def verifie():
    E, L, S = json.load(open(F('site/evenement.json'), encoding='utf-8')), lis_evts(open(F('site/app.js'), encoding='utf-8').read()), json.load(open(F('site/seo/pages.json'), encoding='utf-8'))['pages']; e = L[0]; pb = []
    if E.get('id'):
        for k in ('id', 'nom', 'jour', 'debut', 'fin'):
            if E[k] != e[k]: pb.append(f'{k} : {E[k]} (evenement.json) et {e[k]} (app.js)')
    for x in L:
        if x['id'] not in S or S[x['id']]['chemin'] != '/' + x['id']: pb.append(f"{x['id']} : absent de seo/pages.json")
        if x['arch'] and not os.path.exists(F('site/episodes', x['id'], 'jour.json')): pb.append(f"{x['id']} : archive sans données")
    return pb
def main():
    if '--verifie' in sys.argv: pb = verifie(); print('\n'.join(pb) or 'épisode : fichiers concordants'); sys.exit(bool(pb))
    a = argparse.ArgumentParser(description=__doc__.split('\n')[0]); [a.add_argument('--' + k, required=True) for k in ('nom', 'jour', 'debut', 'fin')]; a.add_argument('--id'); a.add_argument('--officiel', action='store_true'); a.add_argument('--essai', action='store_true'); o = a.parse_args()
    if not re.fullmatch(r"[\w’ -]+", o.nom): sys.exit('nom inattendu : lettres, espaces et tirets seulement')
    idd = o.id or 'tempete-' + re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', o.nom).encode('ascii', 'ignore').decode().lower()).strip('-'); deb, fin = iso(o.debut), iso(o.fin); d0, d1 = dt.datetime.fromisoformat(deb), dt.datetime.fromisoformat(fin); j = dt.date.fromisoformat(o.jour)
    if not d0 < dt.datetime(j.year, j.month, j.day, 12, tzinfo=PARIS) < d1: sys.exit('le jour du pic (à midi) doit tomber entre le début et la fin')
    h = dt.timedelta(hours=1); z = lambda t: t.astimezone(PARIS).isoformat(timespec='minutes'); minuit = dt.datetime(j.year, j.month, j.day, tzinfo=PARIS)
    e = dict(id=idd, nom=o.nom, off=o.officiel, jour=o.jour, debut=deb, fin=fin, bd=z(min(d1, minuit + 24 * h)), vig=z(minuit - 18 * h))
    app = open(F('site/app.js'), encoding='utf-8').read(); L = [x for x in lis_evts(app) if x['id'] != idd]
    for x in L: x['arch'] = os.path.exists(F('site/episodes', x['id'], 'jour.json'))
    L = [e] + [x for x in L if x['arch']]; app = RE.sub(lambda m: m.group(1) + ''.join(map(ligne, L)) + m.group(3), app, count=1)
    av = json.load(open(F('site/evenement.json'), encoding='utf-8')); ev = dict(id=idd, nom=o.nom, jour=o.jour, debut=deb, fin=fin, mesures=[z(d0 - 10 * h), z(d1 + 8 * h)], actif=[z(min(d0 - 46 * h, dt.datetime.now(PARIS).replace(minute=0, second=0, microsecond=0))), z(d1 + 68 * h)], aide=av.get('aide', ''))
    seo = json.load(open(F('site/seo/pages.json'), encoding='utf-8')); J = f"{JOURS[j.weekday()]} {'1er' if j.day == 1 else j.day} {MOIS[j.month - 1]} {j.year}"
    seo['pages'][idd] = dict(chemin='/' + idd, titre=f'Tempête {o.nom} : carte, heures et rafales par commune', description=f'Tempête {o.nom}, {J} : à quelle heure et avec quelle force ça va souffler dans ta commune, carte animée des rafales et vent mesuré.', h1=f'Tempête {o.nom} : où et quand ça va souffler',
        intro=f"Cette page suit la tempête {o.nom}, attendue en France le {J}. Elle donne la rafale la plus forte prévue dans chaque commune, avec le jour et l’heure, sur une carte animée, région par région et département par département. La prévision est refaite à chaque nouveau calcul des modèles (AROME, ARPEGE, ICON, IFS, GFS). Une seconde carte montre les rafales vraiment mesurées par les stations de Météo-France. Seules la vigilance officielle de Météo-France et les consignes des autorités font foi.", image='/og/tempete.png')
    for x in list(seo['pages']):
        if x.startswith('tempete-') and x not in {y['id'] for y in L}: print('adresse retirée (pas d’archive) :', x); del seo['pages'][x]
    print(ligne(e).strip()); print(json.dumps({k: v for k, v in ev.items() if k != 'aide'}, ensure_ascii=False))
    if o.essai: return
    open(F('site/app.js'), 'w', encoding='utf-8').write(app); json.dump(ev, open(F('site/evenement.json'), 'w', encoding='utf-8'), ensure_ascii=False); open(F('site/seo/pages.json'), 'w', encoding='utf-8').write(json.dumps(seo, ensure_ascii=False, indent=1) + FINL)
    print('écrit. À faire : relire seo/pages.json, l’image de la une dans site/pages/explorer.js, puis node outils/tempete_evt_test.js')
FINL = '\n' if open(F('site/seo/pages.json'), encoding='utf-8').read().endswith('\n') else ''
if __name__ == '__main__': main()
