# calcul complet de la branche agent-neige, comme le workflow neige.yml (sans rien publier sur neige)
git fetch -q --depth 1 origin +refs/heads/agent-neige:refs/remotes/origin/agent-neige +refs/heads/neige:refs/remotes/origin/neige
rm -rf code && mkdir code && git archive origin/agent-neige outils | tar -x -C code
mkdir -p sortie_neige && git archive origin/neige | tar -x -C sortie_neige
cd code && T=$(date +%s); NEIGE_SORTIE=../sortie_neige python outils/neige.py > ../sortie/journal_neige.txt 2>&1; echo "code retour $? en $(( $(date +%s) - T )) s" >> ../sortie/journal_neige.txt; cd ..
cp sortie_neige/jour.json sortie/jour_complet.json
ls -l sortie_neige/*.webp | awk '{print $5, $9}' > sortie/fichiers.txt
du -ch sortie_neige/FR_nf_*.webp | tail -1 >> sortie/fichiers.txt
rm -f sortie/FR_* sortie/montagne.json sortie/comparaison_stations.txt sortie/jour_extrait.json
