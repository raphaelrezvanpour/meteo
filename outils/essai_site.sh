#!/bin/bash
# Version d'essai du site, publiée à part dans public/essai/ (la page principale n'est pas touchée).
# Site : branche essai ; prévisions : branche donnees-essai ; radar : branche radar.
set -e
R="https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}"
T=$(mktemp -d); mkdir -p "$T/sortie"
git fetch -q --depth 1 "$R" essai && git archive FETCH_HEAD site outils/assemble.py | tar -x -C "$T"
if git fetch -q --depth 1 "$R" donnees-essai; then git archive FETCH_HEAD | tar -x -C "$T/sortie"; else echo "pas encore de prévisions d'essai : on reprend celles de la page principale"; git fetch -q --depth 1 "$R" donnees && git archive FETCH_HEAD | tar -x -C "$T/sortie"; fi
(cd "$T" && python outils/assemble.py)
git fetch -q --depth 1 "$R" radar && git show FETCH_HEAD:radar.json > "$T/public/d/radar.json" || echo "pas de radar"
git show FETCH_HEAD:pluie1h.json > "$T/public/d/pluie1h.json" 2>/dev/null || { rm -f "$T/public/d/pluie1h.json"; echo "pas de pluie dans l’heure"; }
rm -rf public/essai && mkdir -p public && cp -r "$T/public" public/essai
echo "version d'essai : $(du -sh public/essai | cut -f1)"
