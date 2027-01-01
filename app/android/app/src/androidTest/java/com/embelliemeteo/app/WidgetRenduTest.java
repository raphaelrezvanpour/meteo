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
import org.json.JSONArray;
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
        rend(nom, "m", l, h, lieu, d, age, null, System.currentTimeMillis());
    }

    private void rend(String nom, String genre, int l, int h, String lieu, JSONObject d, long age, JSONObject radar, long t) throws Exception {
        final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        final RemoteViews v = WidgetMeteo.vues(c, genre, 0, taille(l, h), lieu, "c38442", d, t - age, radar, new File(c.getCacheDir(), "essai-carte"), t);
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

    /** heures et jours d'essai, comme la réponse du serveur */
    private static JSONObject complet(JSONObject d, double la, double lo, long t) throws Exception {
        String[] im = { "tresnuageux", "nuages", "nuages", "nuages", "pluie1", "pluie1", "pluie2", "pluie2", "nuages", "nuitnuages", "nuit", "nuit" };
        JSONArray ti = new JSONArray(), ii = new JSONArray(), jj = new JSONArray();
        for (int k = 0; k < 30; k++) {
            ti.put(Math.round(4 + 6 * Math.sin(k / 4.0)));
            ii.put(im[k % im.length]);
        }
        String[] j = { "Sam.", "Dim.", "Lun.", "Mar.", "Mer." }, ij = { "pluie1", "nuages", "soleil", "eclaircies", "neige1" };
        for (int k = 0; k < 5; k++) jj.put(new JSONObject().put("n", j[k]).put("im", ij[k]).put("lo", 3 - 2 * k).put("hi", 8 + (k == 3 ? 3 : -k)));
        return d.put("hh", new JSONObject().put("t0", t / H * H).put("t", ti).put("im", ii)).put("jj", jj).put("auj", new JSONObject().put("lo", 5).put("hi", 9)).put("la", la).put("lo", lo);
    }

    /** radar d'essai : les vraies tuiles sont dans les ressources des essais (assets/carte), à l'heure « t » */
    private static JSONObject radar(Context c, long t) throws Exception {
        android.content.res.AssetManager a = InstrumentationRegistry.getInstrumentation().getContext().getAssets();
        JSONObject o;
        try (java.io.InputStream in = a.open("carte/radar.json"); java.util.Scanner s = new java.util.Scanner(in, "UTF-8").useDelimiter("\\A")) {
            o = new JSONObject(s.next());
        }
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", java.util.Locale.US);
        f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        o.put("t", f.format(new java.util.Date(t)));
        File d = new File(c.getCacheDir(), "essai-carte");
        d.mkdirs();
        for (java.util.Iterator<String> i = o.getJSONObject("p").keys(); i.hasNext(); ) {
            String k = i.next();
            try (java.io.InputStream in = a.open("carte/" + k + ".webp"); FileOutputStream s = new FileOutputStream(new File(d, (o.getString("t") + "_" + k).replaceAll("[^0-9A-Za-z_]", "") + ".webp"))) {
                byte[] b = new byte[8192];
                int n;
                while ((n = in.read(b)) > 0) s.write(b, 0, n);
            }
        }
        return o;
    }

    /** les widgets du 1/1/2027 : cinq jours, carte de pluie, grand */
    @Test
    public void nouveaux() throws Exception {
        final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        java.util.Calendar k = java.util.Calendar.getInstance();
        k.set(2027, 0, 1, 7, 35, 0);
        long t = k.getTimeInMillis();
        k.set(2027, 0, 1, 21, 40, 0);
        long n = k.getTimeInMillis(), m5 = 5 * 60_000L;
        JSONObject R = radar(c, t - m5), N = radar(c, n - m5);
        JSONObject g = complet(meteo("Grenoble", 8, 6.0, "Très nuageux", "tresnuageux", true, "Pluie vers 14 h", "pluie"), 45.188, 5.724, t);
        JSONObject u = complet(meteo("Saint-Pierre-de-Chartreuse", -2, -6.0, "Un peu de neige", "neige1", false, "Neige jusqu’à 2 h", "neige"), 45.342, 5.817, n);
        JSONObject s = complet(meteo("Nice", 16, 15.0, "Soleil", "soleil", true, "Pas de pluie dans l’heure", "soleil"), 43.70, 7.27, t);
        JSONObject b = complet(meteo("Brest", 11, 8.0, "Averses", "averse", true, "Pluie jusqu’à 17 h", "averses"), 48.39, -4.49, t);
        for (int l : new int[] { 280, 340 }) {
            rend("50-cinq-jours-" + l, "m", l, 270, "essai", g, m5, null, t);
            rend("51-cinq-jours-nuit-" + l, "m", l, 300, "essai", u, m5, null, n);
            rend("52-cinq-jours-sec-" + l, "m", l, 245, "essai", s, m5, null, t);
            rend("60-carte-" + l, "c", l, 212, "essai", g, m5, R, t);
            rend("61-carte-haute-" + l, "c", l, 340, "essai", u, m5, N, n);
            rend("62-carte-basse-" + l, "c", l, 112, "essai", b, m5, R, t);
            rend("70-grand-" + l, "g", l, 440, "essai", g, m5, R, t);
            rend("71-grand-nuit-" + l, "g", l, 440, "essai", u, m5, N, n);
            rend("72-grand-moyen-" + l, "g", l, 330, "essai", b, m5, R, t);
            rend("73-grand-trop-bas-" + l, "g", l, 200, "essai", g, m5, R, t);
        }
        rend("53-actualiser-juste", "m", 340, 140, "essai", s, m5, null, t);
        rend("54-sans-actualiser", "m", 340, 135, "essai", s, m5, null, t);
        rend("63-carte-etroite", "c", 190, 190, "essai", s, m5, R, t);
        rend("64-carte-radar-vieux", "c", 340, 212, "essai", g, m5, R, t + 3 * H);
        rend("65-carte-chargement", "c", 340, 212, "essai", null, 0, null, t);
        rend("66-carte-sans-ville", "c", 340, 212, null, null, 0, null, t);
        rend("74-grand-tres-haut", "g", 380, 600, "essai", g, m5, R, t);
        rend("75-grand-chargement", "g", 340, 440, "essai", null, 0, null, t);
        rend("76-grand-plus-tard", "g", 340, 440, "essai", g, 4 * H, R, t + 4 * H);
        rend("77-grand-vieux", "g", 340, 440, "essai", g, 8 * H, R, t + 8 * H);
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

    private static long lu(Context c, String l) {
        return WidgetMeteo.lu(c, l);
    }

    private static void attend(java.util.concurrent.Callable<Boolean> q, long ms) throws Exception {
        long fin = System.currentTimeMillis() + ms;
        while (System.currentTimeMillis() < fin && !q.call()) Thread.sleep(400);
    }

    /** les trois widgets posés pour de vrai : Android appelle onUpdate, qui lit la météo et le radar sur le site et redessine ; une ville à part pour le grand */
    @Test
    public void poseEtMiseAJour() throws Exception {
        final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        final String A = "saint-pierre-de-chartreuse-38380", B = "ajaccio-20000";
        WidgetMeteo.prefs(c).edit().clear().putString("lieu", A).putString("id", "c38442").commit();
        final AppWidgetManager m = AppWidgetManager.getInstance(c);
        final AppWidgetHost[] hote = new AppWidgetHost[1];
        final Class<?>[] K = { WidgetMeteo.class, WidgetCarte.class, WidgetGrand.class };
        final int[][] T = { { 340, 190 }, { 340, 212 }, { 340, 440 } };
        final AppWidgetHostView[] vue = new AppWidgetHostView[3];
        final int[] id = new int[3];
        final boolean[] lie = new boolean[3];
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            hote[0] = new AppWidgetHost(c, 4242);
            hote[0].startListening();
            for (int k = 0; k < 3; k++) {
                id[k] = hote[0].allocateAppWidgetId();
                lie[k] = m.bindAppWidgetIdIfAllowed(id[k], new ComponentName(c, K[k]), taille(T[k][0], T[k][1]));
                if (lie[k]) vue[k] = hote[0].createView(c, id[k], m.getAppWidgetInfo(id[k]));
            }
        });
        for (int k = 0; k < 3; k++) assertTrue("widget non lié (appwidget grantbind manquant ?)", lie[k]);
        assertEquals(3, WidgetMeteo.nombre(c));
        assertEquals(1, WidgetMeteo.nombre(c, "g"));
        // comme après « Ajouter » avec une autre ville : le téléphone rend le numéro du widget
        c.sendBroadcast(new android.content.Intent(c, WidgetGrand.class).setAction(WidgetMeteo.POSE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id[2]).putExtra(WidgetMeteo.EXTRA_LIEU, B).putExtra(WidgetMeteo.EXTRA_ID, ""));
        attend(() -> lu(c, A) > 0 && lu(c, B) > 0, 40_000L);
        Thread.sleep(4000);
        assertEquals(A, WidgetMeteo.ville(c, id[0])[0]);
        assertEquals(B, WidgetMeteo.ville(c, id[2])[0]);
        String recu = WidgetMeteo.prefs(c).getString("d:" + A, null);
        try (FileOutputStream f = new FileOutputStream(new File(dossier(c), "reponse.json"))) {
            f.write(((recu == null ? "rien" : recu) + "\n" + WidgetMeteo.prefs(c).getString("radar", "pas de radar")).getBytes("UTF-8"));
        }
        // relecture toutes les 15 min : programmée une seule fois, et elle relit pour de vrai
        assertEquals("relecture non programmée", 1, actifs(c));
        WidgetTravail.programme(c);
        Thread.sleep(1000);
        assertEquals(1, actifs(c));
        WidgetMeteo.prefs(c).edit().putLong("q:" + A, 0).putLong("e:" + A, 0).commit();
        WorkManager.getInstance(c).enqueue(new OneTimeWorkRequest.Builder(WidgetTravail.class).build());
        attend(() -> lu(c, A) > 0, 40_000L);
        assertTrue("la relecture n'a rien rapporté", lu(c, A) > 0);
        assertTrue(WidgetTravail.saute(3, 15 * 60_000L) && !WidgetTravail.saute(3, 30 * 60_000L) && !WidgetTravail.saute(12, 15 * 60_000L));
        // bouton ↻
        WidgetMeteo.prefs(c).edit().putLong("q:" + A, 1000).commit();
        c.sendBroadcast(new android.content.Intent(c, WidgetMeteo.class).setAction(WidgetMeteo.ACTU).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id[0]));
        attend(() -> lu(c, A) > 1000, 30_000L);
        assertTrue("le bouton actualiser n'a rien rapporté", lu(c, A) > 1000);
        Thread.sleep(2500);
        final Exception[] e = new Exception[1];
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            try {
                for (int k = 0; k < 3; k++) image(c, vue[k], T[k][0] + 16, T[k][1] + 16, "2" + k + "-vrai-widget");
            } catch (Exception x) {
                e[0] = x;
            }
            try {
                hote[0].stopListening();
                for (int k = 0; k < 3; k++) hote[0].deleteAppWidgetId(id[k]);
            } catch (Throwable x) {}
        });
        if (e[0] != null) throw e[0];
        Thread.sleep(3000);
        assertEquals("relecture encore programmée sans widget", 0, actifs(c));
        assertEquals("ville du widget retiré encore gardée", false, WidgetMeteo.prefs(c).contains("v" + id[2]));
        assertNotNull("pas de réponse de embelliemeteo.com/api/widget", recu);
        assertTrue(new JSONObject(recu).optBoolean("ok"));
    }

    private static int actifs(Context c) throws Exception {
        int n = 0;
        for (WorkInfo w : WorkManager.getInstance(c).getWorkInfosForUniqueWork(WidgetTravail.NOM).get()) if (!w.getState().isFinished()) n++;
        return n;
    }
}
