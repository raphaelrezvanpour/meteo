# mode test rapide : Isère (+ départements voisins pour les stations), 30 heures
export ZONE=38 HEURES=30 OBS_DEPS=38,73,74,26,05,01,69,42,07 STATIONS_APPRENTISSAGE=60
git fetch -q --depth 1 origin resultat && mkdir -p precedent && git archive FETCH_HEAD | tar -x -C precedent
python outils/observations.py || true
timeout 900 python outils/apprendre.py || true
python collecte.py
mkdir -p sortie && cp -r biais sortie/ 2>/dev/null; ls -la biais
