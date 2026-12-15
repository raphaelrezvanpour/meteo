git fetch -q --depth 1 origin +refs/heads/neige:refs/remotes/origin/neige +refs/heads/donnees:refs/remotes/origin/donnees
mkdir -p cache sortie
git show origin/neige:cache/relief_fr.png > cache/relief_fr.png
git show origin/donnees:montagne.json > montagne.json
cp montagne.json sortie/montagne.json
python essai_nf.py
