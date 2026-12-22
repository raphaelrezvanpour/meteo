#!/usr/bin/env bash
# Essai de l'appli de test sur un émulateur Android (workflow app-android-essai.yml) : rien n'est publié, pubs de TEST de Google.
#  1. widget : dessins pour plusieurs tailles, puis widget posé pour de vrai (WidgetRenduTest) ;
#  2. premier lancement de l'appli (le site dit à l'appli si elle peut demander une pub au prochain lancement) ;
#  3. deuxième lancement : la pub d'ouverture de TEST doit arriver par-dessus le logo ;
#  4. ouverture par les boutons du widget (10 jours, Heure par heure, Carte).
# Les copies d'écran et le journal vont dans app/sortie-essai/ (déposé en « artefact » du passage).
set -u
P=com.embelliemeteo.app
APK=android/app/build/outputs/apk/debug/app-debug.apk
TEST=android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
S=sortie-essai
mkdir -p $S
photo() { adb exec-out screencap -p > "$S/$1.png" || true; }
lance() { adb shell am start -W -n $P/.MainActivity -a android.intent.action.MAIN -c android.intent.category.LAUNCHER >/dev/null; }
widget() { adb shell am start -n $P/.MainActivity -a com.embelliemeteo.app.WIDGET_$1 --es embellie_widget_cible $1 --es embellie_widget_id c38442 --es embellie_widget_lieu saint-pierre-de-chartreuse-38380 >/dev/null; }

adb install -r $APK
adb install -r $TEST
adb shell appwidget grantbind --package $P --user 0 || true
adb logcat -c || true

echo "== 1. widget"
adb shell am instrument -w -e class $P.WidgetRenduTest $P.test/androidx.test.runner.AndroidJUnitRunner | tee $S/widget-essai.txt
adb exec-out run-as $P tar c -C files rendu > $S/rendu.tar && tar xf $S/rendu.tar -C $S && rm -f $S/rendu.tar

echo "== 2. premier lancement"
lance; sleep 4; photo 2a-premier-4s; sleep 26; photo 2b-premier-30s
adb shell run-as $P cat shared_prefs/embellie_pub.xml > $S/2-reglage-pub.xml 2>&1 || true
adb shell am force-stop $P; sleep 2

echo "== 3. deuxième lancement : pub d'ouverture"
lance; sleep 1; photo 3a-lancement-1s; sleep 1.5; photo 3b-lancement-3s; sleep 2; photo 3c-lancement-5s; sleep 4; photo 3d-lancement-9s
adb shell input keyevent BACK; sleep 3; photo 3e-apres-fermeture
sleep 8; photo 3f-plus-tard
adb shell am force-stop $P; sleep 2

echo "== 4. troisième lancement le même jour : pas de pub, pas de logo en plus"
lance; sleep 2.5; photo 4a-lancement-3s; sleep 6; photo 4b-lancement-9s
adb shell am force-stop $P; sleep 2

echo "== 5. boutons du widget"
widget j; sleep 14; photo 5a-widget-10-jours
widget h; sleep 7; photo 5b-widget-heure-par-heure
widget c; sleep 8; photo 5c-widget-carte
widget v; sleep 6; photo 5d-widget-ville

adb logcat -d -v time | grep -E "Capacitor|Embellie|Ads|AndroidRuntime|embelliemeteo|UserMessaging|chromium" | tail -n 3000 > $S/journal.txt || true
ls -la $S
grep -q "OK (2 tests)" $S/widget-essai.txt
