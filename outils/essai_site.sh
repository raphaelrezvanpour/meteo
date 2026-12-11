#!/bin/bash
# Version d'essai du site, publiée à part dans public/essai/ (la page principale n'est pas touchée).
# Site : branche essai ; prévisions : branche donnees-essai ; radar : branche radar.
set -e
R="https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}"
T=$(mktemp -d); mkdir -p "$T/sortie"
git fetch -q --depth 1 "$R" essai && git archive FETCH_HEAD site outils/assemble.py | tar -x -C "$T"
if git fetch -q --depth 1 "$R" donnees-essai; then git archive FETCH_HEAD | tar -x -C "$T/sortie"; else echo "pas encore de prévisions d'essai : on reprend celles de la page principale"; git fetch -q --depth 1 "$R" donnees && git archive FETCH_HEAD | tar -x -C "$T/sortie"; fi
(cd "$T" && python outils/assemble.py)
git fetch -q --depth 1 "$R" radar && git show FETCH_HEAD:radar.json > "$T/public/d/radar.json" || echo "pas de radar"
git show FETCH_HEAD:pluie1h.json > "$T/public/d/pluie1h.json" 2>/dev/null || { rm -f "$T/public/d/pluie1h.json"; echo "pas de pluie dans l’heure"; }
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
rm -rf public/essai && mkdir -p public && cp -r "$T/public" public/essai
# page principale : même construction, mais avec le site de la branche « valide » (mise à jour seulement quand Raph a validé l'essai)
V=$(mktemp -d); mkdir -p "$V/sortie"; cp -r "$T/sortie/." "$V/sortie/"
if git fetch -q --depth 1 "$R" valide; then
  git archive FETCH_HEAD site outils/assemble.py | tar -x -C "$V" && (cd "$V" && python outils/assemble.py)
  for f in radar.json pluie1h.json obs.json skiradar.json; do [ -f "$T/public/d/$f" ] && cp "$T/public/d/$f" "$V/public/d/$f"; done
  find public -mindepth 1 -maxdepth 1 ! -name essai -exec rm -rf {} +
  cp -r "$V/public/." public/
  echo "page principale = branche valide ($(git rev-parse --short FETCH_HEAD))"
else echo "pas de branche valide : page principale inchangée"; fi
echo "version d'essai : $(du -sh public/essai | cut -f1)"
