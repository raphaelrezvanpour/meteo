git fetch -q --depth 1 origin +refs/heads/neige:refs/remotes/origin/neige
mkdir -p cache sortie && git show origin/neige:cache/relief_fr.png > cache/relief_fr.png
rm -f sortie/FR_* && rm -rf sortie/auj
python essai_fin.py
