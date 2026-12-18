#!/bin/bash
# Relance l'audit de cohérence sur la dernière prévision publiée (branche donnees-essai) avec le code du site de la branche essai.
# Usage : bash relancer.sh [dossier du clone, défaut /tmp/app]   (lecture seule : rien n'est modifié dans le dépôt)
set -e
ICI=$(cd "$(dirname "$0")" && pwd); APP=${1:-$(git -C "$ICI" rev-parse --show-toplevel 2>/dev/null || echo /tmp/app)}; T=$ICI/travail; mkdir -p $T
cd "$APP"; git fetch -q origin +essai:refs/remotes/origin/essai; git fetch -q --depth 1 origin donnees-essai
rm -rf $T/src $T/donnees; mkdir -p $T/src $T/donnees
git archive origin/essai site | tar -x -C $T/src; git archive FETCH_HEAD previsions.json lpn.json journal.txt c | tar -x -C $T/donnees
echo "code du site : $(git rev-parse --short origin/essai) ; données : $(git rev-parse --short FETCH_HEAD)"
python3 -I "$ICI/decode_webp.py" $T/donnees $T/c
node --max-old-space-size=4096 "$ICI/audit.js" $T/src/site/app.js $T/donnees $T/c $T/src/site/communes.json $T/src/site/complements/recherche $T/audit.json
python3 -I "$ICI/rapport.py" $T/audit.json | tee $T/rapport.txt
