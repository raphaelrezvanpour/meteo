"""Ménage de l'archive (branche historique), lancé à chaque archivage, dans le dossier de la branche.
- Mesures obs/AAAAMMJJHH.json.gz : chaque fichier contient déjà les ~5 jours précédents de toutes les stations ; pour chaque jour passé,
  on ne garde que le dernier fichier du jour (aucune mesure perdue, ~8 fois moins de place). Le jour en cours garde tout.
- Prévisions prev/AAAAMMJJHH.npz : toutes les collectes pendant 60 jours (apprentissage des poids, outils/poids.py) ; au-delà, seulement
  la collecte la plus proche de 17 h UTC de chaque jour, celle de la comparaison quotidienne avec les mesures et les autres sites (outils/verif.py).
- Fiabilité prev/fiab-*.npz, relevés des concurrents, biais, appr : gardés en entier (petits, et la comparaison en a besoin).
Usage : python outils/archive_menage.py <dossier de la branche historique>"""
import os, sys, glob, re, datetime as dt
os.chdir(sys.argv[1] if len(sys.argv) > 1 else '.')
now = dt.datetime.now(dt.timezone.utc); auj = now.strftime('%Y%m%d'); limite = (now - dt.timedelta(days=60)).strftime('%Y%m%d')
def groupes(motif, rx):
    G = {}
    for f in glob.glob(motif):
        m = re.fullmatch(rx, os.path.basename(f))
        if m: G.setdefault(m.group(1), []).append((int(m.group(2)), f))
    return G
suppr, gain = [], 0
for j, L in groupes('obs/20*.json.gz', r'(\d{8})(\d{2})\.json\.gz').items():
    if j < auj: suppr += [f for h, f in sorted(L)[:-1]]
for j, L in groupes('prev/20*.npz', r'(\d{8})(\d{2})\.npz').items():
    if j < limite: suppr += [f for h, f in sorted(L, key=lambda x: abs(x[0] - 17))[1:]]
for f in suppr: gain += os.path.getsize(f); os.remove(f)
print(f'archive : {len(suppr)} fichiers en double retirés ({gain / 1e6:.1f} Mo)', flush=True)
