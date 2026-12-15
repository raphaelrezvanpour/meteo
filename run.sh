# essai complet : outils/neige.py de la branche agent-soleil, comme le workflow Neige (sortie de départ : branche neige), sans rien publier
git fetch -q --depth 1 origin +refs/heads/neige:refs/remotes/origin/neige
mkdir -p tmp/outils sortie_neige && cp complet/*.py tmp/outils/ && cp stations3d.json tmp/
(git archive origin/neige | tar -x -C sortie_neige)
cd tmp && T0=$(date +%s) && NEIGE_SORTIE=../sortie_neige python outils/neige.py > ../sortie/journal_neige.txt 2>&1; echo "code $? ; durée totale $(( $(date +%s) - T0 )) s" >> ../sortie/journal_neige.txt; cd ..
python - <<'P'
import json; J = json.load(open('sortie_neige/jour.json')); S = (J.get('carte_fr') or {}).get('soleil')
print('carte_fr.soleil :', 'présent' if S else 'ABSENT', len(S['jours']) if S else '', 'jours ;', 'avenir :', 'présent' if (J.get('carte_fr') or {}).get('avenir') else 'absent')
P
ls -la sortie_neige | grep FR_ > sortie/fichiers.txt
