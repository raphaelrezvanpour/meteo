"""Ménage de l'archive (branche historique), lancé à chaque archivage, dans le dossier de la branche.
- Mesures obs/AAAAMMJJHH.json.gz : chaque fichier contient déjà les ~5 jours précédents de toutes les stations ; pour chaque jour passé,
  on ne garde que le dernier fichier du jour, puis on n'y laisse que les heures postérieures au fichier gardé précédent (aucune mesure perdue,
  chaque heure de chaque station une seule fois : ~40 fois moins de place). Le jour en cours garde tout.
- Prévisions prev/AAAAMMJJHH.npz : toutes les collectes pendant 60 jours (apprentissage des poids, outils/poids.py) ; au-delà, seulement
  la collecte la plus proche de 17 h UTC de chaque jour, celle de la comparaison quotidienne avec les mesures et les autres sites (outils/verif.py).
- Fiabilité prev/fiab-*.npz, relevés des concurrents, biais, appr : gardés en entier (petits, et la comparaison en a besoin).
- Ensemble GEFS prev/gefs-*.npz (étude « glisser vers l'ensemble », outils/etude_ens.py ; ~150 ko, deux par jour) : gardés 120 jours.
Usage : python outils/archive_menage.py <dossier de la branche historique>"""
import os, sys, glob, re, gzip, json, datetime as dt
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
lim_g = (now - dt.timedelta(days=120)).strftime('%Y%m%d')
suppr += [f for f in glob.glob('prev/gefs-*.npz') if os.path.basename(f)[5:13] < lim_g]
for f in suppr: gain += os.path.getsize(f); os.remove(f)
# mesures gardées : chaque heure une seule fois (le fichier d'un jour passé ne garde que ce qui suit le fichier gardé avant lui)
G = sorted(f for f in glob.glob('obs/20*.json.gz') if os.path.basename(f)[:8] < auj); rogne = 0
for a, b in zip(G, G[1:]):
    t0 = dt.datetime.strptime(os.path.basename(a)[:10], '%Y%m%d%H').strftime('%Y-%m-%dT%H:00:00Z')
    try:
        with gzip.open(b, 'rt') as F: L = json.load(F)
        R = [r for r in L if (r.get('validity_time') or '') > t0]
        if len(R) < len(L):
            av = os.path.getsize(b)
            with gzip.open(b, 'wt') as F: json.dump(R, F, separators=(',', ':'))
            gain += av - os.path.getsize(b); rogne += 1
    except Exception as e: print('archive : mesures illisibles', b, repr(e)[:80])
print(f'archive : {len(suppr)} fichiers en double retirés, {rogne} fichiers de mesures réduits aux heures nouvelles ({gain / 1e6:.1f} Mo gagnés)', flush=True)
