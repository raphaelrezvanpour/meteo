"""Essai jetable (agent modèles v7) : extraction AROME puis rendu, et seulement le rendu gardé dans cartes_modeles/arome (poussé sur une branche jetable).
Avec FOND=1 : fabrique seulement les fonds jour / nuit (outils/cartes_modeles_fond_jour.py)."""
import os, shutil, subprocess, sys
if os.environ.get('FOND') == '1':
    sys.exit(subprocess.call([sys.executable, 'outils/cartes_modeles_fond_jour.py', 'cartes_modeles']))
r = subprocess.call([sys.executable, 'outils/cartes_modeles_extrait.py'])
if r: sys.exit(r)
r = subprocess.call([sys.executable, 'outils/cartes_modeles_rendu.py', 'cartes_modeles', '/tmp/pub/arome'])
for f in os.listdir('cartes_modeles'):
    p = os.path.join('cartes_modeles', f); (shutil.rmtree if os.path.isdir(p) else os.remove)(p)
if os.path.isdir('/tmp/pub/arome'): shutil.move('/tmp/pub/arome', 'cartes_modeles/arome')
sys.exit(r)
