package com.embelliemeteo.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Bundle;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkInfo;
import androidx.work.WorkManager;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Essai du widget sur un vrai Android (émulateur du workflow app-android-essai.yml) : le widget est dessiné dans des images
 * (dossier files/rendu de l'appli, récupéré par le workflow) pour plusieurs tailles et plusieurs temps, puis posé pour de vrai
 * chez un hôte de widgets, pour vérifier la lecture de la météo sur embelliemeteo.com et la mise à jour.
 */
@RunWith(AndroidJUnit4.class)
public class WidgetRenduTest {

    private static final long H = 3600_000L;

    private static File dossier(Context c) {
        File d = new File(c.getFilesDir(), "rendu");
        d.mkdirs();
        return d;
    }

    private static void image(Context c, View v, int l, int h, String nom) throws Exception {
        float d = c.getResources().getDisplayMetrics().density;
        int L = Math.round(l * d), Ht = Math.round(h * d), m = Math.round(12 * d);
        v.measure(View.MeasureSpec.makeMeasureSpec(L, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(Ht, View.MeasureSpec.EXACTLY));
        v.layout(0, 0, L, Ht);
        Bitmap b = Bitmap.createBitmap(L + 2 * m, Ht + 2 * m, Bitmap.Config.ARGB_8888);
        Canvas k = new Canvas(b);
        k.drawColor(0xFFD98F8A);
        k.translate(m, m);
        v.draw(k);
        try (FileOutputStream f = new FileOutputStream(new File(dossier(c), nom + ".png"))) {
            b.compress(Bitmap.CompressFormat.PNG, 100, f);
        }
    }

    private static Bundle taille(int l, int h) {
        Bundle o = new Bundle();
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, l);
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, l);
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, h);
        o.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h);
        return o;
    }

    private static JSONObject meteo(String nom, double t, Double ressenti, String ciel, String im, boolean jour, String pluie, String demain) throws Exception {
        JSONObject d = new JSONObject();
        d.put("ok", true).put("lieu", "essai").put("nom", nom).put("t", t).put("ciel", ciel).put("im", im).put("jour", jour);
        d.put("ressenti", ressenti == null ? JSONObject.NULL : ressenti);
        d.put("sec", pluie.startsWith("Pas de")).put("pluie", pluie).put("demain", demain == null ? JSONObject.NULL : demain);
        d.put("dj", demain == null ? JSONObject.NULL : new JSONObject().put("im", "passages").put("lo", t - 3).put("hi", t + 4));
        return d;
    }

    private void rend(String nom, int l, int h, String lieu, JSONObject d, long age) throws Exception {
        final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        final long t = System.currentTimeMillis();
        final RemoteViews v = WidgetMeteo.vues(c, taille(l, h), lieu, "c38442", d, t - age, t);
        final Exception[] e = new Exception[1];
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            try {
                image(c, v.apply(c, new FrameLayout(c)), l, h, nom);
            } catch (Exception x) {
                e[0] = x;
            }
        });
        if (e[0] != null) throw e[0];
    }

    @Test
    public void dessins() throws Exception {
        JSONObject nuit = meteo("Lyon", 7.2, 4.1, "Pluie faible", "pluie1", false, "Quelques gouttes jusqu’à 22 h", "soleil et nuages");
        JSONObject jour = meteo("Saint-Pierre-de-Chartreuse", 3.4, -0.2, "Éclaircies", "eclaircies", true, "Pas de pluie dans l’heure", "neige dès 900 m");
        JSONObject gris = meteo("Brest", 11, 8.0, "Averses", "averse", true, "Pluie jusqu’à 17 h", "encore des averses, vent fort");
        JSONObject froid = meteo("Chamonix-Mont-Blanc", -12.6, -19.0, "Forte neige", "neige3", false, "Neige durable", "neige faible puis éclaircies");
        JSONObject court = meteo("Nice", 16, null, "Soleil", "soleil", true, "Pas de pluie dans l’heure", null);
        JSONObject lourd = meteo("Saint-Pierre-de-Chartreuse", 2, 0.0, "Très nuageux", "tresnuageux", true, "Pas de pluie dans l’heure", "éclaircies");
        JSONObject givre = meteo("Le Puy-en-Velay", -11, -15.0, "Brouillard givrant", "brouillardg", true, "Pas de pluie dans l’heure", "brouillard");
        JSONObject bientot = meteo("Lyon", 9, 7.0, "Couvert", "nuages", true, "Pluie vers 18 h", "pluie");
        for (int l : new int[] { 280, 310, 340 }) {
            rend("30-normal-" + l, l, 190, "essai", lourd, 5 * 60_000L);
            rend("31-bas-" + l, l, 90, "essai", lourd, 5 * 60_000L);
            rend("32-bas-pluie-" + l, l, 90, "essai", gris, 5 * 60_000L);
            rend("33-givre-" + l, l, 190, "essai", givre, 5 * 60_000L);
            rend("34-bas-givre-" + l, l, 90, "essai", givre, 5 * 60_000L);
            rend("35-bas-bientot-" + l, l, 90, "essai", bientot, 5 * 60_000L);
        }
        rend("40-bas-nuit", 340, 90, "essai", nuit, 5 * 60_000L);
        rend("41-tres-bas-sans-boutons", 340, 70, "essai", nuit, 5 * 60_000L);
        rend("42-bas-ancien", 340, 90, "essai", jour, 5 * H);
        rend("43-bas-sans-ville", 340, 90, null, null, 0);
        rend("44-normal-juste", 340, 131, "essai", gris, 5 * 60_000L);
        rend("45-normal-juste-pluie", 340, 151, "essai", gris, 5 * 60_000L);
        rend("01-nuit-pluie-4x2", 340, 190, "essai", nuit, 20 * 60_000L);
        rend("02-jour-sec-4x2", 340, 190, "essai", jour, 5 * 60_000L);
        rend("03-jour-pluie-4x2", 340, 190, "essai", gris, 5 * 60_000L);
        rend("04-nuit-neige-4x2", 340, 190, "essai", froid, 5 * 60_000L);
        rend("05-sans-ressenti-ni-demain", 340, 190, "essai", court, 5 * 60_000L);
        rend("06-bas-4x2-petit", 340, 160, "essai", nuit, 5 * 60_000L);
        rend("07-tres-bas", 340, 130, "essai", nuit, 5 * 60_000L);
        rend("08-etroit-3-cases", 250, 190, "essai", jour, 5 * 60_000L);
        rend("09-tres-etroit", 190, 190, "essai", nuit, 5 * 60_000L);
        rend("15-ecran-5-colonnes", 300, 190, "essai", jour, 5 * 60_000L);
        rend("16-limite-trois-boutons", 282, 190, "essai", nuit, 5 * 60_000L);
        rend("10-grand", 380, 280, "essai", gris, 5 * 60_000L);
        rend("11-hier", 340, 190, "essai", nuit, 5 * H);
        rend("12-trop-vieux", 340, 190, "essai", nuit, 9 * H);
        rend("13-sans-ville", 340, 190, null, null, 0);
        rend("14-chargement", 340, 190, "essai", null, 0);
    }

    /** le widget posé pour de vrai : Android appelle WidgetMeteo.onUpdate, qui lit la météo sur le site et redessine */
    @Test
    public void poseEtMiseAJour() throws Exception {
        final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        WidgetMeteo.prefs(c).edit().clear().putString("lieu", "saint-pierre-de-chartreuse-38380").putString("id", "c38442").commit();
        final AppWidgetManager m = AppWidgetManager.getInstance(c);
        final AppWidgetHost[] hote = new AppWidgetHost[1];
        final AppWidgetHostView[] vue = new AppWidgetHostView[1];
        final int[] id = new int[1];
        final boolean[] lie = new boolean[1];
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            hote[0] = new AppWidgetHost(c, 4242);
            id[0] = hote[0].allocateAppWidgetId();
            lie[0] = m.bindAppWidgetIdIfAllowed(id[0], new ComponentName(c, WidgetMeteo.class), taille(340, 190));
            if (!lie[0]) return;
            hote[0].startListening();
            vue[0] = hote[0].createView(c, id[0], m.getAppWidgetInfo(id[0]));
        });
        assertTrue("widget non lié (appwidget grantbind manquant ?)", lie[0]);
        assertNotNull(m.getAppWidgetInfo(id[0]));
        assertEquals(1, WidgetMeteo.nombre(c));
        long fin = System.currentTimeMillis() + 40_000L;
        while (System.currentTimeMillis() < fin && WidgetMeteo.prefs(c).getLong("quand", 0) == 0) Thread.sleep(500);
        Thread.sleep(1500);
        String recu = WidgetMeteo.prefs(c).getString("json", null);
        try (FileOutputStream f = new FileOutputStream(new File(dossier(c), "reponse.json"))) {
            f.write((recu == null ? "rien" : recu).getBytes("UTF-8"));
        }
        // relecture toutes les 15 min : programmée une seule fois, et elle relit pour de vrai
        assertEquals("relecture non programmée", 1, actifs(c));
        WidgetTravail.programme(c);
        Thread.sleep(1000);
        assertEquals(1, actifs(c));
        WidgetMeteo.prefs(c).edit().putLong("quand", 0).putLong("essai", 0).commit();
        OneTimeWorkRequest une = new OneTimeWorkRequest.Builder(WidgetTravail.class).build();
        WorkManager.getInstance(c).enqueue(une);
        fin = System.currentTimeMillis() + 40_000L;
        while (System.currentTimeMillis() < fin && WidgetMeteo.prefs(c).getLong("quand", 0) == 0) Thread.sleep(500);
        assertTrue("la relecture n'a rien rapporté", WidgetMeteo.prefs(c).getLong("quand", 0) > 0);
        assertTrue(WidgetTravail.saute(3, 15 * 60_000L) && !WidgetTravail.saute(3, 30 * 60_000L) && !WidgetTravail.saute(12, 15 * 60_000L));
        final Exception[] e = new Exception[1];
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            try {
                image(c, vue[0], 340, 190, "20-vrai-widget");
            } catch (Exception x) {
                e[0] = x;
            }
        });
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            try {
                hote[0].stopListening();
                hote[0].deleteAppWidgetId(id[0]);
            } catch (Throwable x) {}
        });
        if (e[0] != null) throw e[0];
        Thread.sleep(3000);
        assertEquals("relecture encore programmée sans widget", 0, actifs(c));
        assertNotNull("pas de réponse de embelliemeteo.com/api/widget", recu);
        assertTrue(new JSONObject(recu).optBoolean("ok"));
    }

    private static int actifs(Context c) throws Exception {
        int n = 0;
        for (WorkInfo w : WorkManager.getInstance(c).getWorkInfosForUniqueWork(WidgetTravail.NOM).get()) if (!w.getState().isFinished()) n++;
        return n;
    }
}
