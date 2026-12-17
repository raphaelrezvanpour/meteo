# Appli mobile Embellie (Android, iOS)

Même technique que l'appli Entre Potes : **Capacitor 8**, notifications **Firebase Cloud Messaging** (Android, et iOS par APNs + Firebase),
publicités **AdMob** (interstitiels, `@capacitor-community/admob`, consentement RGPD de Google « UMP »), iOS fabriqué par **Codemagic**
(TestFlight), Android en **.aab** pour Google Play. Identifiant partout : `com.embelliemeteo.app`, nom « Embellie ».

## Le choix : l'appli ouvre embelliemeteo.com et y ajoute le natif

`capacitor.config.ts` : `server.url = https://embelliemeteo.com`. Le site change tous les jours : l'appli suit d'elle-même, sans
republier dans les stores. On ne republie que si le **natif** change (nouveau plugin, icône, réglage de `capacitor.config.ts`,
`Info.plist`, `AndroidManifest.xml`).

Solution écartée : embarquer une copie du site dans l'appli (`webDir`). Il faudrait republier à chaque changement du site
(ou ajouter un système de mise à jour à distance), ouvrir le service des alertes et les données Cloudflare R2 à d'autres origines
(CORS), et les réglages des utilisateurs (villes, alertes) seraient séparés entre l'appli et le site.

**Règle Apple 4.2** (« une appli qui n'est qu'un site enveloppé peut être refusée ») : l'appli apporte du vrai natif :
- notifications d'alertes météo (pluie dans l'heure, neige, gel, vent, vigilance) par Firebase, avec réglages par ville ;
- position GPS du téléphone pour la météo locale (une seule demande d'autorisation, celle du système) ;
- feuille de partage du téléphone, liens externes dans le navigateur intégré, bouton retour Android ;
- écran de démarrage, icône, page propre **hors connexion** (`www/hors-ligne.html`, avec « Réessayer » et reprise automatique) ;
- demande de note dans le store, mise à jour obligatoire ou conseillée, pubs AdMob natives.

Risque qui reste : un examinateur Apple peut juger l'appli trop proche du site. Si c'était le cas, réponse type : mettre en avant
les alertes (notifications) et la position dans la fiche et les captures ; en dernier recours, embarquer le site (`webDir`).

## Ce que fait le site dans l'appli (site/app.js, bloc « NATIF » en tête de fichier)

Actif seulement si `window.Capacitor` natif est là : **rien ne change pour les visiteurs du site**. Les plugins sont appelés par le
pont de Capacitor (`nativePromise`), sans paquet npm dans le site.
- Notifications : jeton FCM gardé par le **même service des alertes** que le Web Push (`embelliemeteo.com/api/alertes`, table
  `alertes_abonnements`), adresse `fcm:<jeton>` ; autorisation demandée seulement quand on active les alertes (page Alertes,
  Neige à Noël), jamais au lancement ; jeton renouvelé = action « remplacer » ; toucher une notification ouvre la ville.
- Publicité : consentement UMP 4 s après le lancement, puis un interstitiel au plus toutes les 3 min, 2 par jour, jamais dans
  les 3 premières minutes, ni sur Alertes / Noël, ni par-dessus une fenêtre. Identifiants : `PUB` en tête du bloc (vrais ; TEST
  de Google dans la version de test Android). « Choix publicitaires » dans le pied de page quand Google l'exige.
- Note : « Tu aimes Embellie ? » après 5 ouvertures sur 3 jours différents (Oui → fenêtre de note du système, Pas vraiment → email
  à contact@embelliemeteo.com, Plus tard → 30 jours ; une réponse → plus rien pendant 1 an).
- Mise à jour : `site/app-config.json` (publié avec le site), versions `aa.mm.jj` par plateforme : `min` = écran bloquant
  « Mettre à jour », `conseil` = bandeau refermable, `lien` = fiche du store (iOS : à remplir quand l'appli aura son numéro).
- Statistiques : Google Analytics et le suivi maison marchent comme sur le site (même adresse embelliemeteo.com) ; en plus,
  `plateforme` (android / ios) et `appli_version` dans Google Analytics, et l'appareil « appli-android » / « appli-ios » dans
  la page Visiteurs (filtres « Site seulement », « Appli »…).

Projet Lovable (dépôt `embellie`, branche `app-mobile`, à fusionner et publier) : accepte les jetons FCM, sert `/app-ads.txt`,
pas d'AdSense ni de pixel Meta dans l'appli (repérée par `EmbellieApp/` dans l'identité du navigateur), Visiteurs appli / site.
Envoi des alertes (dépôt meteo, branche `app-alertes`, à fusionner dans main) : `outils/alertes.py` envoie aux adresses
`fcm:` par FCM HTTP v1 avec le secret `FIREBASE_SERVICE_ACCOUNT`.

## Fabrication

| Quoi | Où | Déclenchement |
|---|---|---|
| APK de test + AAB de test (clé jetable, pubs de test) | `.github/workflows/app-android.yml` | à chaque envoi sur la branche app (dossier app/), ou à la main |
| AAB signé + envoi Google Play | `.github/workflows/app-android-play.yml` | à la main seulement (ou étiquette `app-android-v*`) |
| IPA + TestFlight | `codemagic.yaml` (racine de la branche app) | à la main dans Codemagic |

Fichiers Firebase : jamais dans le dépôt ; `outils/firebase_config.py android|ios` les récupère au moment de la fabrication par
l'API Firebase Management (projet `embellie-60cfa`) avec le compte de service `FIREBASE_SERVICE_ACCOUNT`. Secret absent =
appli sans notifications, sans échec.

### Secrets à créer
GitHub (dépôt meteo, Settings > Secrets and variables > Actions) :
- `FIREBASE_SERVICE_ACCOUNT` : clé JSON d'un compte de service du projet Firebase (rôles : *Firebase Cloud Messaging API Admin*
  et *Firebase Viewer*) — sert à la fabrication ET à l'envoi des alertes ;
- `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` : clé d'envoi Google Play ;
- `PLAY_SERVICE_ACCOUNT_JSON` : compte de service Google Cloud invité dans la Play Console (publication sur les pistes).

Codemagic : groupe de variables `embellie` avec `FIREBASE_SERVICE_ACCOUNT` (Secure) ; intégration App Store Connect
(clé API) dont le nom remplace `embellie_app_store` dans `codemagic.yaml`.

### En local
```
cd app && npm ci
npx cap sync && bash outils/ios-firebase.sh   # après chaque changement de plugin
python3 outils/icones.py                       # icônes et écrans de démarrage depuis ressources/*.svg
```
