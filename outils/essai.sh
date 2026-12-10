git fetch -q --depth 1 origin resultat && mkdir -p precedent && git archive FETCH_HEAD | tar -x -C precedent
python outils/observations.py || true
python outils/apprendre.py || true
python collecte.py
mkdir -p sortie && cp -r biais sortie/ 2>/dev/null; ls -la biais
