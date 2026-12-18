#!/bin/bash
# audit de la grande phrase du haut : recolte.js = relevé Playwright (horloge figée, app.js lu tel quel + accès en lecture aux séries), verif_haut.py = vérificateur, tout.sh = tout relancer. Serveur : python3 -m http.server 8921 depuis un dossier contenant x/ (liens vers site/*) et x/d (données).
# $1 = préfixe (avant2 / apres2), $2 = dossier servi (a / x) ; un seul navigateur
cd /home/claude/audit-haut/outils
node recolte.js /home/claude/audit-haut/$1_mob.json $(cat lieux.txt) $(cat heures.txt) 390 8921 $2 1
for m in arrive encours sec continu; do RADAR=$m node recolte.js /home/claude/audit-haut/$1_radar_$m.json $(cat lieux_radar.txt) $(cat heures_radar.txt) 390 8921 $2 1; done
node recolte.js /home/claude/audit-haut/$1_ordi.json c38442,paris,brest,c73304,bordeaux,rennes,grenoble,nice 2026-12-17T23:20:00+01:00,2026-12-18T10:20:00+01:00,2026-12-18T16:20:00+01:00 1280 8921 $2 1
echo TERMINE
