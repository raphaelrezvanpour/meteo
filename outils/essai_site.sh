#!/bin/bash
# Version d'essai du site, publiée à part dans public/essai/ (la page principale n'est pas touchée).
# Site : branche essai ; prévisions : branche donnees-essai ; radar : branche radar.
set -e
R="https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}"
T=$(mktemp -d); mkdir -p "$T/sortie"
# copie d'un fichier d'une branche : jamais de fichier vide (« git show … > f » laisse f vide si la commande échoue)
copie() { git show "$1" > "$2.tmp" 2>/dev/null && [ -s "$2.tmp" ] && mv "$2.tmp" "$2" || { rm -f "$2.tmp"; return 1; }; }
git fetch -q --depth 1 "$R" essai && git archive FETCH_HEAD site outils/assemble.py | tar -x -C "$T"; V=$(git rev-parse --short=8 FETCH_HEAD); git rev-parse FETCH_HEAD > /tmp/essai_commit
if git fetch -q --depth 1 "$R" donnees-essai; then git archive FETCH_HEAD | tar -x -C "$T/sortie"; else echo "pas encore de prévisions d'essai : on reprend celles de la page principale"; git fetch -q --depth 1 "$R" donnees && git archive FETCH_HEAD | tar -x -C "$T/sortie"; fi
(cd "$T" && python outils/assemble.py)
# couche « Cumul » de la carte : cumul prévu toutes les 3 h à partir des paquets de pluie (d/cumul) ; jamais bloquant
timeout 300 python outils/cumul_pluie.py "$T/public/d" || echo "cumul : échec, couche Cumul sans images"
# version dans l'adresse des scripts et feuilles de style (le commit du site) : une mise à jour est prise tout de suite, sans attendre le cache du navigateur (10 min)
sed -i -E "s#(src|href)=\"([a-z0-9/]+\.(js|css))\"#\1=\"\2?v=$V\"#g" "$T/public/index.html"
# Cloudflare R2 (donnees.embelliemeteo.com, envoyé par outils/r2.py) : s'il répond et qu'il a été mis à jour il y a moins de 30 min, la page le note
# (<meta name="emb-donnees">) et sa garde y lit d'abord les données, GitHub Pages et le dépôt restant en secours. Sans R2 (ou R2 en retard) : rien ne change.
if [ -n "$R2_DOMAINE" ]; then D="${R2_DOMAINE%/}"
  if curl -sf --max-time 10 "$D/index.html" | grep -q 'id="app"' && curl -sf --max-time 10 "$D/_r2/etat.json?r=$(date +%s)" | python3 -c "
import datetime as dt, json, sys; t = dt.datetime.strptime(json.load(sys.stdin)['t'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=dt.timezone.utc)
sys.exit(0 if (dt.datetime.now(dt.timezone.utc) - t).total_seconds() < 1800 else 1)"; then
    sed -i "0,/<meta charset=\"utf-8\">/s##<meta charset=\"utf-8\"><meta name=\"emb-donnees\" content=\"$D/\">#" "$T/public/index.html"; echo "R2 actif et à jour : la page lit d'abord $D/"
  else echo "R2 ($D) ne répond pas encore ou n'est pas à jour : la page lit GitHub Pages comme avant"; fi
fi
git fetch -q --depth 1 "$R" +radar:refs/essai/radar && copie refs/essai/radar:radar.json "$T/public/d/radar.json" || echo "pas de radar"
# satellite et AROME-PI : leur propre boucle (branche satpi) ; à défaut, ceux encore gardés sur la branche radar
SP=refs/essai/radar; git fetch -q --depth 1 "$R" +satpi:refs/essai/satpi 2>/dev/null && SP=refs/essai/satpi; echo "satellite et AROME-PI : $SP"
git fetch -q --depth 1 "$R" radar
copie FETCH_HEAD:pluie1h.json "$T/public/d/pluie1h.json" || { rm -f "$T/public/d/pluie1h.json"; echo "pas de pluie dans l’heure"; }
# nuages vus par satellite (EUMETSAT, branche radar) : sat.json, sat.webp, images d'affichage sat/ et nuages observés au format des cartes satn/
if copie $SP:sat.json "$T/public/d/sat.json"; then
  copie $SP:sat.webp "$T/public/d/sat.webp" || rm -f "$T/public/d/sat.webp"
  for x in sat satn; do rm -rf "$T/public/d/$x"; git archive $SP $x 2>/dev/null | tar -x -C "$T/public/d" 2>/dev/null || echo "pas de $x/"; done
else rm -f "$T/public/d/sat.json"; echo "pas de satellite"; fi
copie $SP:bra.json "$T/public/d/bra.json" || { rm -f "$T/public/d/bra.json"; echo "pas de bulletins avalanche"; }
copie $SP:pearome.json "$T/public/d/pearome.json" || { rm -f "$T/public/d/pearome.json"; echo "pas de risque de pluie PE-AROME"; }
# pluie au quart d'heure AROME-PI (branche radar, outils/aromepi.py) : pi.json + images et mouvement pi/
rm -rf "$T/public/d/pi" "$T/public/d/pi.json"
if copie $SP:pi.json "$T/public/d/pi.json"; then git archive $SP pi 2>/dev/null | tar -x -C "$T/public/d" 2>/dev/null || { rm -rf "$T/public/d/pi.json" "$T/public/d/pi"; echo "pas d'images AROME-PI"; }
else rm -f "$T/public/d/pi.json"; echo "pas d'AROME-PI"; fi
# couche « Neige » de la carte : neige fraîche prévue en cm toutes les 3 h (d/neigecm, outils/neige_fraiche.py) ; après AROME-PI (sa limite pluie-neige pour les premières heures, comme les villes) ; jamais bloquant
timeout 300 python outils/neige_fraiche.py "$T/public/d" || echo "neige fraîche : échec, couche Neige sans images"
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
# cartes « Observé » d'En direct (outils/obs_carte.py, branche radar) : obsc.json, ses images et les relevés horaires de la fiche station,
# copiés ensemble (obsc.json cite ses images) ; sans obsc.json, aucun (le bouton Observé dit « indisponible »)
rm -f "$T"/public/d/obsc*.* "$T/public/d/obsh.json"
if copie refs/essai/radar:obsc.json "$T/public/d/obsc.json"; then
  for f in obsc_t.webp obsc_v.webp obsc_tn.webp obsc_tx.webp obsh.json obsc_ne.webp obsc_ne.json $(for h in 00 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23; do echo obsc_ne_h$h.webp; done); do copie refs/essai/radar:$f "$T/public/d/$f" || echo "cartes des stations : pas de $f"; done
else echo "pas de cartes des stations"; fi
# épisode suivi (page /tempete-eric) : rafales mesurées gardées par outils/evenement_obs.py (branche radar) ; rien sans fichier
mkdir -p "$T/public/d/evt" && copie refs/essai/radar:evt_obs.json "$T/public/d/evt/obs.json" || { rmdir "$T/public/d/evt" 2>/dev/null || true; echo "pas de relevés d'épisode"; }
# cartes des modèles (workflow cartes-modeles.yml, branche modeles) : d/modeles/<mod>/ (arome, arpege, ifs, gfs, icon, et gefs : probabilités et panaches de l'ensemble ; images, lignes, valeurs au point, index.json)
rm -rf "$T/public/d/modeles"; mkdir -p "$T/public/d/modeles"
if git fetch -q --depth 1 "$R" +modeles:refs/essai/modeles 2>/dev/null; then
  for m in arome arpege ifs gfs icon gefs; do if git cat-file -e "refs/essai/modeles:$m/index.json" 2>/dev/null; then git archive refs/essai/modeles "$m" | tar -x -C "$T/public/d/modeles"; fi; done
  # réunion des ensembles (ens/ : GEFS + IFS ENS + AIFS ENS, 133 versions ; job ens de cartes-modeles.yml) : publiée seulement si elle n'a pas plus de 12 h
  # de retard sur GEFS seul (gefs/) ; sinon le site (scénarios, probabilités, panaches) reprend GEFS seul, comme avant (même règle dans app.js, modeles-ens.js, ens.py)
  if git cat-file -e "refs/essai/modeles:ens/index.json" 2>/dev/null && git show refs/essai/modeles:ens/index.json | python3 -c "
import datetime as dt, json, subprocess, sys
e = json.load(sys.stdin)['run']; f = lambda r: dt.datetime.fromisoformat(r.replace('Z', '+00:00'))
try: g = json.loads(subprocess.run(['git', 'show', 'refs/essai/modeles:gefs/index.json'], capture_output=True, text=True).stdout)['run']
except Exception: g = None
ok = g is None or (f(g) - f(e)).total_seconds() <= 12 * 3600
print('réunion des ensembles', e, '; GEFS', g, '->', 'publiée' if ok else 'trop vieille, GEFS seul', file=sys.stderr)
sys.exit(0 if ok else 1)"; then git archive refs/essai/modeles ens | tar -x -C "$T/public/d/modeles"; fi
else echo "pas de cartes des modèles"; fi
# vigilance officielle de Météo-France : outils/vigilance.py l'écrit dans sortie/ (dossier de l'ancienne page principale),
# alors que la page publiée est construite ici dans $T et remplace public/ en entier : sans cette copie, d/vigilance.json n'était jamais publié
# (« Bulletin Météo-France indisponible » partout, pastille « Près de chez toi » muette pour les vigilances)
if [ -s sortie/vigilance.json ] && python3 -c "import json,sys; j=json.load(open(sys.argv[1])); assert j.get('maj') and 'dep' in j" sortie/vigilance.json 2>/dev/null; then
  cp sortie/vigilance.json "$T/public/d/vigilance.json"; echo "vigilance : copiée dans la page publiée"
else rm -f "$T/public/d/vigilance.json"; echo "pas de vigilance (clé absente, réponse vide ou fichier illisible)"; fi
# plus de copie /essai/ : la page principale est la version d'essai (une seule copie, publication deux fois plus légère)
# page principale = version d'essai (choix de Raph : le site n'est pas encore lancé officiellement)
# contrôle avant publication : un fichier essentiel vide ou illisible -> échec, le site déjà en ligne reste tel quel
python3 - "$T/public" <<'PY'
import json, os, sys
r = sys.argv[1]; vides = []; mauvais = []
for d, _, F in os.walk(r):
    for f in F:
        p = os.path.join(d, f)
        if os.path.getsize(p) == 0: vides.append(os.path.relpath(p, r))
ess = lambda q: q in ('index.html', 'sw.js', 'site.css') or q.endswith('.js') and '/' not in q.replace('pages/', '') or q.startswith('d/') and q.count('/') == 1 and q.endswith('.json') or q.startswith('d/modeles/') and q.count('/') == 3 and q.endswith('/index.json')
for q in ('index.html', 'app.js', 'preact.js', 'carte.js', 'site.css', 'd/previsions.json'):
    if not os.path.exists(os.path.join(r, q)): mauvais.append(q + ' (absent)')
for d, _, F in os.walk(os.path.join(r, 'd')):
    for f in F:
        q = os.path.relpath(os.path.join(d, f), r)
        if ess(q) and q not in vides:
            try: json.load(open(os.path.join(r, q), encoding='utf-8'))
            except Exception as e: mauvais.append(f'{q} (JSON illisible : {e})')
if 'id="app"' not in open(os.path.join(r, 'index.html'), encoding='utf-8').read(): mauvais.append('index.html (sans #app)')
mauvais += [q + ' (vide)' for q in vides if ess(q)]
print(f'contrôle : {len(vides)} fichier(s) vide(s)' + (' : ' + ', '.join(vides[:20]) if vides else ''))
# indispensables (page, scripts, styles, prévisions) défectueux : on ne publie pas ; autres données défectueuses : retirées (le site prend alors la copie brute du dépôt)
crit = [m for m in mauvais if not m.startswith('d/') or m.startswith('d/previsions.json')]
for m in mauvais:
    if m not in crit:
        q = m.split(' (')[0]; print(f'::warning::{m} : retiré de la publication')
        try: os.remove(os.path.join(r, q))
        except OSError: pass
if crit: print('::error::publication annulée, fichiers indispensables défectueux : ' + ', '.join(crit[:20])); sys.exit(1)
print('contrôle : fichiers indispensables sains')
PY
find public -mindepth 1 -maxdepth 1 -exec rm -rf {} +
cp -r "$T/public/." public/
echo "page principale = version d'essai"
echo "site publié : $(du -sh public | cut -f1)"
