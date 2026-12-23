#!/usr/bin/env bash
# Essai de la pub d'ouverture demandée dès le lancement (PubLancement.java), sur émulateur, avec une pub de TEST de Google.
# L'appli est fabriquée ici avec une page locale toute simple à la place du site (le site, lourd, fait tomber l'émulateur) :
# on vérifie seulement la partie de l'appli. Le « réglage » que le site donne normalement est écrit à la main.
#  A. sans réglage : pas de pub, pas de logo en plus ;
#  B. réglage donné, premier contact avec Google pour l'accord publicitaire ;
#  C, D. lancements avec 3,5 s d'attente : la pub arrive à temps (montrée par-dessus le logo) ou non (le logo s'efface, pub abandonnée) ;
#  E. ouverture par le widget : pas de pub ;
#  F. temps d'attente très court (1,5 s) : le logo s'efface à 1,5 s ;
#  G. temps d'attente long (6 s) : la pub de test doit s'afficher, puis se fermer sur la page ;
#  H. relancement aussitôt : pas de pub (une pub vient d'être vue, et déjà une aujourd'hui).
set -u
P=com.embelliemeteo.app
APK=android/app/build/outputs/apk/debug/app-debug.apk
S=sortie-essai
mkdir -p $S
photo() { timeout 20 adb exec-out screencap -p > "$S/$1.png" || true; }
lance() { timeout 30 adb shell am start -n $P/.MainActivity -a android.intent.action.MAIN -c android.intent.category.LAUNCHER >/dev/null; }
arrete() { timeout 30 adb shell am force-stop $P; sleep 2; }
note() { echo "== $1"; timeout 10 adb shell log -t EmbelliePub "'===== $1'"; }
# réglage que le site donne à l'appli (EmbelliePlugin.pubArme) : $1 = attente en ms
regle() {
  printf "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n<boolean name=\"ok\" value=\"true\" />\n<string name=\"id\">ca-app-pub-3940256099942544/9257395921</string>\n<int name=\"attente\" value=\"%s\" />\n<long name=\"ecart\" value=\"180000\" />\n<int name=\"parJour\" value=\"1\" />\n<long name=\"derniere\" value=\"0\" />\n<string name=\"ouvJour\"></string>\n<int name=\"ouvN\" value=\"0\" />\n<long name=\"quand\" value=\"%s000\" />\n</map>\n" "$1" "$(date +%s)" \
    | timeout 20 adb shell "run-as $P sh -c 'mkdir -p shared_prefs && cat > shared_prefs/embellie_pub.xml'"
}

adb install -r $APK
adb logcat -c || true

note "A. sans réglage"
lance; sleep 6; photo a-sans-reglage-6s; arrete

note "B. réglage donné, premier contact pour l'accord publicitaire"
regle 3500; lance; sleep 25; photo b-premier-contact-25s; arrete

note "C. lancement, 3,5 s d'attente (sur cet émulateur lent, la pub arrive souvent après : le logo doit s'effacer à 3,5 s)"
regle 3500; lance
sleep 1; photo c1-1s; sleep 1; photo c2-2s; sleep 1; photo c3-3s; sleep 1.5; photo c4-5s; sleep 4; photo c5-9s
arrete

note "D. relancement, même réglage"
regle 3500; lance; sleep 2; photo d1-2s; sleep 5; photo d2-8s; sleep 4; photo d3-12s; arrete

note "E. ouverture par le widget"
regle 3500
timeout 30 adb shell am start -n $P/.MainActivity -a com.embelliemeteo.app.WIDGET_j --es embellie_widget_cible j --es embellie_widget_id c38442 --es embellie_widget_lieu saint-pierre-de-chartreuse-38380 >/dev/null
sleep 5; photo e-widget-5s; arrete

note "F. attente très courte (1,5 s)"
regle 1500; lance; sleep 1; photo f1-1s; sleep 1.5; photo f2-3s; sleep 4; photo f3-7s; arrete

note "G. attente longue (6 s, le maximum) : la pub de test doit s'afficher par-dessus le logo"
regle 6000; lance
sleep 1; photo g1-1s; sleep 1; photo g2-2s; sleep 1; photo g3-3s; sleep 1; photo g4-4s; sleep 1; photo g5-5s; sleep 1.5; photo g6-7s; sleep 3; photo g7-10s
timeout 10 adb shell input keyevent BACK; sleep 3; photo g8-apres-fermeture
timeout 20 adb shell run-as $P cat shared_prefs/embellie_pub.xml > $S/g-reglage-apres.xml 2>&1
arrete

note "H. relancement aussitôt après une pub vue : pas de pub"
lance; sleep 2; photo h1-2s; sleep 3; photo h2-5s; arrete

timeout 60 adb logcat -d -v time > $S/journal-complet.txt || true
grep -E "EmbelliePub" $S/journal-complet.txt > $S/journal-pub.txt || true
grep -E "EmbelliePub|I/Ads|W/Ads|E/Ads|AndroidRuntime|UserMessaging|ANR |Capacitor\(" $S/journal-complet.txt | grep -v "Stored info not exists" | tail -n 3000 > $S/journal.txt || true
rm -f $S/journal-complet.txt
cat $S/journal-pub.txt
ls -la $S
grep -q "affichee" $S/journal-pub.txt
