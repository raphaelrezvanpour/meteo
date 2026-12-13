#!/bin/bash
# Version d'essai du site, publiée à part dans public/essai/ (la page principale n'est pas touchée).
# Site : branche essai ; prévisions : branche donnees-essai ; radar : branche radar.
set -e
R="https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}"
T=$(mktemp -d); mkdir -p "$T/sortie"
git fetch -q --depth 1 "$R" essai && git archive FETCH_HEAD site outils/assemble.py | tar -x -C "$T"; V=$(git rev-parse --short FETCH_HEAD)
if git fetch -q --depth 1 "$R" donnees-essai; then git archive FETCH_HEAD | tar -x -C "$T/sortie"; else echo "pas encore de prévisions d'essai : on reprend celles de la page principale"; git fetch -q --depth 1 "$R" donnees && git archive FETCH_HEAD | tar -x -C "$T/sortie"; fi
(cd "$T" && python outils/assemble.py)
# version dans l'adresse des scripts et feuilles de style (le commit du site) : une mise à jour est prise tout de suite, sans attendre le cache du navigateur (10 min)
sed -i -E "s#(src|href)=\"([a-z0-9/]+\.(js|css))\"#\1=\"\2?v=$V\"#g" "$T/public/index.html"
git fetch -q --depth 1 "$R" +radar:refs/essai/radar && git show refs/essai/radar:radar.json > "$T/public/d/radar.json" || echo "pas de radar"
# satellite et AROME-PI : leur propre boucle (branche satpi) ; à défaut, ceux encore gardés sur la branche radar
SP=refs/essai/radar; git fetch -q --depth 1 "$R" +satpi:refs/essai/satpi 2>/dev/null && SP=refs/essai/satpi; echo "satellite et AROME-PI : $SP"
git fetch -q --depth 1 "$R" radar
git show FETCH_HEAD:pluie1h.json > "$T/public/d/pluie1h.json" 2>/dev/null || { rm -f "$T/public/d/pluie1h.json"; echo "pas de pluie dans l’heure"; }
# nuages vus par satellite (EUMETSAT, branche radar) : sat.json, sat.webp, images d'affichage sat/ et nuages observés au format des cartes satn/
if git show $SP:sat.json > "$T/public/d/sat.json" 2>/dev/null; then
  git show $SP:sat.webp > "$T/public/d/sat.webp" 2>/dev/null || rm -f "$T/public/d/sat.webp"
  for x in sat satn; do rm -rf "$T/public/d/$x"; git archive $SP $x 2>/dev/null | tar -x -C "$T/public/d" 2>/dev/null || echo "pas de $x/"; done
else rm -f "$T/public/d/sat.json"; echo "pas de satellite"; fi
git show $SP:bra.json > "$T/public/d/bra.json" 2>/dev/null || { rm -f "$T/public/d/bra.json"; echo "pas de bulletins avalanche"; }
git show $SP:pearome.json > "$T/public/d/pearome.json" 2>/dev/null || { rm -f "$T/public/d/pearome.json"; echo "pas de risque de pluie PE-AROME"; }
# pluie au quart d'heure AROME-PI (branche radar, outils/aromepi.py) : pi.json + images et mouvement pi/
rm -rf "$T/public/d/pi" "$T/public/d/pi.json"
if git show $SP:pi.json > "$T/public/d/pi.json" 2>/dev/null; then git archive $SP pi 2>/dev/null | tar -x -C "$T/public/d" 2>/dev/null || { rm -rf "$T/public/d/pi.json" "$T/public/d/pi"; echo "pas d'images AROME-PI"; }
else rm -f "$T/public/d/pi.json"; echo "pas d'AROME-PI"; fi
# relevés frais (toutes les 15 min, branche radar) : remplacent ceux du pipeline 3 h s'ils sont plus récents
if git show FETCH_HEAD:obs.json > "$T/obs_frais.json" 2>/dev/null; then python3 - "$T/obs_frais.json" "$T/public/d/obs.json" <<'PY' || true
import json, sys
a = json.load(open(sys.argv[1], encoding='utf-8'))
try: b = json.load(open(sys.argv[2], encoding='utf-8')).get('t', '')
except Exception: b = ''
if a.get('t', '') > b and len(a.get('s', [])) >= 50:
    json.dump(a, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print('relevés frais :', a['t'])
else: print('relevés frais non retenus :', a.get('t'), '<=', b)
PY
fi
# hauteurs de neige SkiRadar (une fois par heure, branche radar) : remplacent celles de la collecte 3 h si plus récentes
if git show FETCH_HEAD:skiradar.json > "$T/skr.json" 2>/dev/null; then python3 - "$T/skr.json" "$T/public/d/skiradar.json" <<'PY' || true
import json, sys
a = json.load(open(sys.argv[1], encoding='utf-8'))
try: b = json.load(open(sys.argv[2], encoding='utf-8')).get('t') or ''
except Exception: b = ''
if (a.get('t') or '') > b and len(a.get('s', [])) >= 100:
    json.dump(a, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print('SkiRadar frais :', a['t'])
PY
fi
# cartes des modèles (workflow cartes-modeles.yml, branche modeles) : d/modeles/arome/ (images, lignes, valeurs au point, index.json)
rm -rf "$T/public/d/modeles"; mkdir -p "$T/public/d/modeles"
if git fetch -q --depth 1 "$R" +modeles:refs/essai/modeles 2>/dev/null; then git archive refs/essai/modeles arome | tar -x -C "$T/public/d/modeles"; else echo "pas de cartes des modèles"; fi
# plus de copie /essai/ : la page principale est la version d'essai (une seule copie, publication deux fois plus légère)
# page principale = version d'essai (choix de Raph : le site n'est pas encore lancé officiellement)
find public -mindepth 1 -maxdepth 1 -exec rm -rf {} +
cp -r "$T/public/." public/
echo "page principale = version d'essai"
echo "site publié : $(du -sh public | cut -f1)"
