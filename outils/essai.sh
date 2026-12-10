git fetch -q --depth 1 origin resultat && mkdir -p precedent && git archive FETCH_HEAD | tar -x -C precedent
python collecte.py
python outils/observations.py || true
ls -la archive obs 2>/dev/null
