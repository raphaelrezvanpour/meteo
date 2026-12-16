"""Run précédent d'un modèle, pour la comparaison de la page Cartes des modèles (d/modeles/<mod>/prec/).

Usage : python outils/cartes_modeles_prec.py <ancien rendu> <nouveau rendu> <sortie>

- si le nouveau rendu est d'un autre run que l'ancien : copie dans <sortie> les cartes clés de l'ancien
  (pression, pluie et neige, température, 500 hPa, 850 hPa), avec un index.json réduit à ces cartes ;
- si c'est le même run (rendu refait) : garde le prec/ déjà publié, s'il y en a un ;
- sinon (pas d'ancien rendu lisible) : ne crée rien.

Fichiers gardés, d'après ce que lit site/pages/modeles.js pour ces cartes :
  ciel_hXX.webp et pcum_hXX.webp (Pluie et neige, rendu de l'accueil), flux_precip.webp et flux_nuages.webp (mouvement),
  fin_t2m_hXX.webp (température), iso_{pmer,t2m,t850,z500}_hXX.bin (champs et isolignes ; le 500 hPa est colorié à partir de iso_z500,
  z500_hXX.webp seulement pour les rendus d'avant les « cartes nettes »),
  lignes_hXX.json (centres A/D), fond_base.webp, et pour les cartes sans « ciel » ni « fin » leurs images <carte>_hXX.webp.
Pas les valeurs au point (val_*), ni le vent (iso_u10/v10, vent_*) : la 2e carte n'en a pas besoin, et la place compte.
"""
import json
import os
import re
import shutil
import sys

CLES = ['pmer', 'precip', 't2m', 'z500', 't850']


def run(d):
    try:
        with open(os.path.join(d, 'index.json')) as f:
            return json.load(f).get('run')
    except (OSError, ValueError):
        return None


def garde(ix):
    """noms de fichiers (sans _hXX) à copier, selon l'index de l'ancien rendu"""
    cartes = set(ix.get('cartes') or [])
    fin = set(((ix.get('fin') or {}).get('cartes') or {}).keys())
    k = {'lignes', 'iso_pmer', 'iso_t2m', 'iso_t850', 'iso_z500'}
    if 'z500' in cartes and not (ix.get('fin') or {}).get('classes'):
        k.add('z500')   # rendus d'avant les « cartes nettes » : l'image du 500 hPa (depuis, la page le colorie à partir de iso_z500)
    if 'ciel' in cartes:
        k |= {'ciel', 'pcum'}
    elif 'precip' in cartes:
        k.add('precip')
    if 't2m' in fin:
        k.add('fin_t2m')
    elif 't2m' in cartes:
        k.add('t2m')
    for c in ('pmer', 't850'):   # sans grille iso_ (anciens rendus) : les images
        if c in cartes and not (ix.get('iso') or {}).get('champs', {}).get(c):
            k.add(c)
    return k


def main(ancien, nouveau, sortie):
    ra, rn = run(ancien), run(nouveau)
    if not ra:
        print('prec : pas d’ancien rendu')
        return
    if ra == rn:
        p = os.path.join(ancien, 'prec')
        if os.path.isfile(os.path.join(p, 'index.json')):
            shutil.copytree(p, sortie)
            print(f'prec : même run {ra}, prec/ gardé ({run(sortie)})')
        return
    with open(os.path.join(ancien, 'index.json')) as f:
        ix = json.load(f)
    k = garde(ix)
    os.makedirs(sortie)
    n = taille = 0
    for nom in sorted(os.listdir(ancien)):
        m = re.match(r'^(.+)_h\d+\.(webp|bin|json)$', nom)
        if (m and m.group(1) in k) or nom in ('fond_base.webp', 'flux_precip.webp', 'flux_nuages.webp'):
            shutil.copy2(os.path.join(ancien, nom), os.path.join(sortie, nom))
            n += 1
            taille += os.path.getsize(os.path.join(sortie, nom))
    cartes = [c for c in (ix.get('cartes') or []) if c in CLES or c == 'ciel']
    ix['cartes'] = cartes
    if ix.get('fin'):
        ix['fin'] = {**ix['fin'], 'cartes': {c: v for c, v in ix['fin'].get('cartes', {}).items() if c == 't2m'}}
    if ix.get('flux'):
        ix['flux'] = {**ix['flux'], 'cartes': [c for c in ix['flux'].get('cartes', []) if c in ('precip', 'nuages')]}
    ix['prec'] = 1
    with open(os.path.join(sortie, 'index.json'), 'w') as f:
        json.dump(ix, f, ensure_ascii=False, separators=(',', ':'))
    print(f'prec : run {ra} gardé ({n} fichiers, {taille / 1e6:.1f} Mo), nouveau run {rn}')


if __name__ == '__main__':
    main(*sys.argv[1:4])
