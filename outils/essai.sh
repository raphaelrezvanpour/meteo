# instantané de l'Isère (toutes les heures) pour rejouer ensuite les tests en local, en quelques secondes
export ZONE=38 OBS_DEPS=38,73,74,26,05,01,69,42,07 STATIONS_APPRENTISSAGE=60 INSTANTANE=sortie/instantane.pkl.gz
mkdir -p sortie
git fetch -q --depth 1 origin resultat && mkdir -p precedent && git archive FETCH_HEAD | tar -x -C precedent
python outils/observations.py || true
timeout 600 python outils/apprendre.py || true
python collecte.py
cp -r biais sortie/ 2>/dev/null; cp obs/dernieres.json.gz obs/stations.csv sortie/ 2>/dev/null; ls -la sortie | head
