#!/usr/bin/env bash
# Essai de l'appli de test sur un émulateur Android (workflow app-android-essai.yml) : rien n'est publié, pubs de TEST de Google.
#  1. widget : dessins pour plusieurs tailles, puis widget posé pour de vrai (WidgetRenduTest) ;
#  2. premier lancement de l'appli : on attend que le site ait dit à l'appli qu'elle peut demander une pub au prochain lancement ;
#  3. deuxième lancement : la pub d'ouverture de TEST doit arriver par-dessus le logo ;
#  4. troisième lancement le même jour : ni pub ni logo en plus ;
#  5. ouverture par les boutons du widget (10 jours, Heure par heure, Carte, ville), appli fermée puis appli ouverte.
# Les copies d'écran, l'adresse de la page après chaque étape et le journal vont dans app/sortie-essai/.
set -u
P=com.embelliemeteo.app
APK=android/app/build/outputs/apk/debug/app-debug.apk
TEST=android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
S=sortie-essai
mkdir -p $S
photo() { timeout 20 adb exec-out screencap -p > "$S/$1.png" || true; }
lance() { timeout 30 adb shell am start -n $P/.MainActivity -a android.intent.action.MAIN -c android.intent.category.LAUNCHER >/dev/null; }
arrete() { timeout 30 adb shell am force-stop $P; sleep 2; }
reglage() { timeout 20 adb shell run-as $P cat shared_prefs/$1.xml 2>/dev/null; }
# adresse de la page affichée dans l'appli (outils de débogage de la vue web, ouverts dans la version de test)
adresse() {
  local pid; pid=$(timeout 10 adb shell pidof $P | tr -d '\r')
  [ -n "$pid" ] || { echo "$1 : appli arrêtée" >> $S/adresses.txt; return; }
  timeout 10 adb forward tcp:9333 localabstract:webview_devtools_remote_$pid >/dev/null 2>&1
  echo "$1 : $(timeout 10 curl -s http://127.0.0.1:9333/json | python3 -c 'import json,sys; print(" | ".join(p["url"]+" « "+p["title"]+" »" for p in json.load(sys.stdin) if p.get("type")=="page"))' 2>/dev/null)" >> $S/adresses.txt
}
widget() { timeout 30 adb shell am start -n $P/.MainActivity -a com.embelliemeteo.app.WIDGET_$1 --es embellie_widget_cible $1 --es embellie_widget_id "$ID" --es embellie_widget_lieu "$LIEU" >/dev/null; }

adb install -r $APK
adb install -r $TEST
adb shell appwidget grantbind --package $P --user 0 || true
adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell settings put global animator_duration_scale 0
adb logcat -c || true

echo "== 1. widget"
adb shell am instrument -w -e class $P.WidgetRenduTest $P.test/androidx.test.runner.AndroidJUnitRunner | tee $S/widget-essai.txt
adb exec-out run-as $P tar c -C files rendu > $S/rendu.tar && tar xf $S/rendu.tar -C $S && rm -f $S/rendu.tar

echo "== 2. premier lancement"
lance; sleep 6; photo 2a-premier-6s
for i in $(seq 1 40); do reglage embellie_pub | grep -q 'name="ok" value="true"' && break; sleep 5; done
photo 2b-premier-pret; adresse "2. premier lancement"
reglage embellie_pub > $S/2-reglage-pub.xml; reglage embellie_widget > $S/2-reglage-widget.xml
LIEU=$(grep -o 'name="lieu">[^<]*' $S/2-reglage-widget.xml | cut -d'>' -f2); ID=$(grep -o 'name="id">[^<]*' $S/2-reglage-widget.xml | cut -d'>' -f2)
echo "lieu du widget : ${LIEU:-aucun} (${ID:-aucun})" | tee -a $S/adresses.txt
[ -n "$LIEU" ] || { LIEU=saint-pierre-de-chartreuse-38380; ID=c38442; }
arrete

echo "== 3. deuxième lancement : pub d'ouverture"
lance; sleep 1; photo 3a-lancement-1s; sleep 1; photo 3b-lancement-2s; sleep 1; photo 3c-lancement-3s; sleep 1; photo 3d-lancement-5s; sleep 3; photo 3e-lancement-8s; sleep 6; photo 3f-lancement-15s
timeout 10 adb shell input keyevent BACK; sleep 4; photo 3g-apres-retour; adresse "3. deuxième lancement"
reglage embellie_pub > $S/3-reglage-pub.xml
arrete

echo "== 4. troisième lancement le même jour"
lance; sleep 2; photo 4a-lancement-2s; sleep 2; photo 4b-lancement-4s; sleep 6; photo 4c-lancement-10s; adresse "4. troisième lancement"
arrete

echo "== 5. boutons du widget"
widget j; sleep 15; photo 5a-widget-10-jours; adresse "5a. widget, 10 jours (appli fermée)"
widget h; sleep 8; photo 5b-widget-heure-par-heure; adresse "5b. widget, heure par heure"
widget c; sleep 10; photo 5c-widget-carte; adresse "5c. widget, carte"
widget v; sleep 8; photo 5d-widget-ville; adresse "5d. widget, ville"

timeout 60 adb logcat -d -v time > $S/journal-complet.txt || true
grep -E "EmbelliePub" $S/journal-complet.txt > $S/journal-pub.txt || true
grep -E "Capacitor|EmbelliePub|Ads|AndroidRuntime|UserMessaging|ANR " $S/journal-complet.txt | grep -v "Stored info not exists" | tail -n 4000 > $S/journal.txt || true
rm -f $S/journal-complet.txt
cat $S/adresses.txt $S/journal-pub.txt
ls -la $S
grep -q "OK (2 tests)" $S/widget-essai.txt
