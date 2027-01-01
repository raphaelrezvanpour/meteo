"""Fige les données d'un épisode terminé dans site/episodes/<id>/ : la page reste consultable (bilan et relecture) quand le calcul s'arrête (« actif » dans evenement.json).

python3 outils/evenement_archive.py <dossier evt publié : jour.json, g.webp, d.webp, v.json, mod.json, h/> <evt_obs.json de la branche radar>
À lancer après « fin », avant la fin de « actif » ; ajoute « arch: true » à l'épisode dans EVTS (site/app.js)."""
import json, os, re, shutil, sys
RAC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def main(src, obs):
    J = json.load(open(f'{src}/jour.json', encoding='utf-8')); O = json.load(open(obs, encoding='utf-8')); idd = J['id']
    if O.get('evt') != idd: sys.exit(f"relevés d'un autre épisode : {O.get('evt')}")
    d = os.path.join(RAC, 'site', 'episodes', idd); os.makedirs(d, exist_ok=True)
    for f in ('jour.json', 'g.webp', 'd.webp', 'v.json', 'mod.json'):
        if os.path.exists(f'{src}/{f}'): shutil.copy(f'{src}/{f}', d)
    if os.path.isdir(f'{src}/h'): shutil.copytree(f'{src}/h', f'{d}/h', dirs_exist_ok=True)
    for k in ('h', 'id'): O.pop(k, None)   # relevés heure par heure : pas affichés par la page
    json.dump(O, open(f'{d}/obs.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    p = os.path.join(RAC, 'site', 'app.js'); s = open(p, encoding='utf-8').read(); m = re.search(r"  \{ id: '" + re.escape(idd) + r"'.*? \},\n", s)
    if m and 'arch: true' not in m.group(0): open(p, 'w', encoding='utf-8').write(s.replace(m.group(0), m.group(0).replace(' },\n', ', arch: true },\n')))
    print(idd, 'archivé :', sum(os.path.getsize(os.path.join(r, f)) for r, _, L in os.walk(d) for f in L) // 1024, 'Ko')
if __name__ == '__main__': main(*sys.argv[1:3])
