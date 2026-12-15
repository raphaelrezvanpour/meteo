git fetch -q --depth 1 origin +refs/heads/neige:refs/remotes/origin/neige
mkdir -p cache sortie && git show origin/neige:cache/relief_fr.png > cache/relief_fr.png && git show origin/neige:jour.json > jour_neige.json
rm -rf sortie/* && python essai_val.py
