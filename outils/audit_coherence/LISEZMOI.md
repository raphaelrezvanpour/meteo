# Contrôle de cohérence d'Embellie (18/12)

Ne modifie rien : lit le code du site (origin/essai) et la dernière prévision publiée (branche donnees-essai), décode toutes les communes comme le site
(code réel de site/app.js chargé dans Node, sans réseau) et compte ~50 types d'incohérences (neige par temps doux, « neige dès » contre iso 0, risque contre
quantité, phrase contre créneaux, soleil contre nuages, sauts d'iso 0, rafales…), avec 3 exemples chacun.

Lancer depuis un clone du dépôt (Node et Python 3 avec numpy et pillow) : `bash outils/audit_coherence/relancer.sh` (environ 5 min ; `NEX=10` pour plus
d'exemples, `DEPS=38,73` pour quelques départements). Résultats : outils/audit_coherence/travail/rapport.txt (lisible) et audit.json.
À relancer après chaque mise en ligne qui touche la prévision, et comparer au rapport précédent.
