package com.embelliemeteo.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import android.text.style.StyleSpan;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widgets « Embellie » de l'écran d'accueil (23/12 et 1/1, Raph) :
 *  - WidgetMeteo (m) : ville, température, temps, pluie à venir, demain, trois raccourcis ; étiré vers le bas, cinq jours ;
 *  - WidgetCarte (c) : la pluie et la neige du radar autour de la ville (CarteRadar) ;
 *  - WidgetGrand (g) : météo du jour, heures à venir et carte de pluie. Pas de pub.
 *
 * La ville : celle de l'appli (donnée par le site, EmbelliePlugin.widgetLieu, à chaque changement), ou celle choisie pour ce widget-là
 * dans la page « Widgets » de l'appli (gardée sous « v<numéro du widget> »).
 * La météo vient de https://embelliemeteo.com/api/widget?lieu=… (mêmes prévisions que le site), relue toutes les 15 min environ
 * (WidgetTravail ; en secours toutes les 30 min, updatePeriodMillis de res/xml/widget_…_info.xml), à chaque ouverture de l'appli et par le bouton ↻.
 * La dernière réponse est gardée : sans connexion, le widget montre la dernière météo avec son heure ; au-delà de 6 h,
 * il n'affiche plus de chiffres périmés, seulement « Météo à mettre à jour ».
 */
public class WidgetMeteo extends AppWidgetProvider {

    static final String PREFS = "embellie_widget";
    static final String ACTION = "com.embelliemeteo.app.WIDGET_";
    /** bouton ↻ ; widget posé depuis la page « Widgets » (le téléphone rend son numéro) */
    static final String ACTU = "com.embelliemeteo.app.widget.ACTU", POSE = "com.embelliemeteo.app.widget.POSE";
    static final String EXTRA_CIBLE = "embellie_widget_cible";
    static final String EXTRA_ID = "embellie_widget_id";
    static final String EXTRA_LIEU = "embellie_widget_lieu";
    private static final String ADRESSE = "https://embelliemeteo.com/api/widget?lieu=";
    private static final long VIEUX = 6 * 3600_000L, ECART = 5 * 60_000L;
    private static final Object VERROU = new Object();

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /* ----- les trois sortes de widgets ----- */

    static final String[] GENRES = { "m", "c", "g" };

    static Class<? extends WidgetMeteo> classe(String genre) {
        return "c".equals(genre) ? WidgetCarte.class : "g".equals(genre) ? WidgetGrand.class : WidgetMeteo.class;
    }

    private static int[] numeros(Context c, String genre) {
        try {
            int[] n = AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, classe(genre)));
            return n == null ? new int[0] : n;
        } catch (Throwable e) {
            return new int[0];
        }
    }

    /** nombre de widgets Embellie posés sur l'écran d'accueil : d'une sorte, ou en tout */
    static int nombre(Context c, String genre) {
        return numeros(c, genre).length;
    }

    static int nombre(Context c) {
        int n = 0;
        for (String g : GENRES) n += nombre(c, g);
        return n;
    }

    private String genre() {
        return this instanceof WidgetGrand ? "g" : this instanceof WidgetCarte ? "c" : "m";
    }

    /* ----- la ville de chaque widget ----- */

    /** { adresse, identifiant } : la ville choisie pour ce widget, sinon celle de l'appli (null : aucune) */
    static String[] ville(Context c, int wid) {
        SharedPreferences p = prefs(c);
        try {
            String v = wid > 0 ? p.getString("v" + wid, null) : null;
            if (v != null) {
                JSONObject o = new JSONObject(v);
                if (!o.optString("lieu").isEmpty()) return new String[] { o.optString("lieu"), o.optString("id") };
            }
        } catch (Throwable e) {}
        return new String[] { p.getString("lieu", null), p.getString("id", null) };
    }

    private static Set<String> lieux(Context c) {
        Set<String> s = new LinkedHashSet<>();
        for (String g : GENRES) for (int n : numeros(c, g)) {
            String l = ville(c, n)[0];
            if (l != null && !l.isEmpty()) s.add(l);
        }
        return s;
    }

    /* ----- appels d'Android ----- */

    /** travail hors du fil principal ; Android attend 9 s au plus, puis reprend la main (le travail peut finir après) */
    private void enFond(Runnable r) {
        final PendingResult suite = goAsync();
        final Thread t = new Thread(() -> {
            try {
                r.run();
            } catch (Throwable e) {}
        });
        t.start();
        new Thread(() -> {
            try {
                t.join(9000);
            } catch (Throwable e) {}
            try {
                if (suite != null) suite.finish();
            } catch (Throwable e) {}
        })
            .start();
    }

    @Override
    public void onEnabled(Context c) {
        WidgetTravail.programme(c);
    }

    /** dernier widget retiré : plus rien à relire */
    @Override
    public void onDisabled(Context c) {
        if (nombre(c) == 0) WidgetTravail.arrete(c);
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        SharedPreferences.Editor e = prefs(c).edit();
        for (int n : ids) e.remove("v" + n);
        e.apply();
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        WidgetTravail.programme(c); // widgets déjà posés avant cette version : Android passe ici après la mise à jour de l'appli
        enFond(() -> {
            dessine(c);
            if (charge(c, false)) dessine(c);
        });
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        final String g = genre();
        enFond(() -> {
            m.updateAppWidget(id, vues(c, g, id, options));
            if (!"m".equals(g) && charge(c, false)) m.updateAppWidget(id, vues(c, g, id, options)); // vue plus large : d'autres tuiles
        });
    }

    @Override
    public void onReceive(Context c, Intent i) {
        final String a = i == null ? null : i.getAction();
        if (ACTU.equals(a)) {
            final int n = i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0);
            final String g = genre();
            enFond(() -> {
                try {
                    RemoteViews v = new RemoteViews(c.getPackageName(), "c".equals(g) ? R.layout.widget_radar : "g".equals(g) ? R.layout.widget_grand : R.layout.widget_carte);
                    v.setTextViewText("c".equals(g) ? R.id.w_titre : R.id.w_maj, c.getString(R.string.widget_encours));
                    if (n > 0) AppWidgetManager.getInstance(c).partiallyUpdateAppWidget(n, v);
                } catch (Throwable e) {}
                charge(c, true);
                dessine(c);
            });
            return;
        }
        if (POSE.equals(a)) {
            final int n = i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0);
            final String l = i.getStringExtra(EXTRA_LIEU), id = i.getStringExtra(EXTRA_ID);
            if (n > 0 && l != null && !l.isEmpty()) try {
                prefs(c).edit().putString("v" + n, new JSONObject().put("lieu", l).put("id", id == null ? "" : id).toString()).commit();
            } catch (Throwable e) {}
            enFond(() -> {
                charge(c, false);
                dessine(c);
            });
            return;
        }
        super.onReceive(c, i);
    }

    /* ----- lecture ----- */

    /** depuis l'appli (ouverture, ville changée) : relit la météo sans bloquer, puis redessine */
    static void rafraichit(Context contexte, boolean force) {
        final Context c = contexte.getApplicationContext();
        if (nombre(c) == 0) return;
        new Thread(() -> {
            try {
                if (force) dessine(c);
                if (charge(c, force)) dessine(c);
            } catch (Throwable e) {}
        })
            .start();
    }

    /** redessine tous les widgets avec ce qui est gardé */
    static void dessine(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (String g : GENRES) for (int id : numeros(c, g)) {
            try {
                m.updateAppWidget(id, vues(c, g, id, m.getAppWidgetOptions(id)));
            } catch (Throwable e) {}
        }
    }

    /** lit la météo de chaque ville affichée, puis le radar s'il y a une carte ; vrai si quelque chose de neuf a été gardé */
    static boolean charge(Context c, boolean force) {
        synchronized (VERROU) {
            boolean neuf = false;
            Set<String> L = lieux(c);
            for (String l : L) neuf |= chargeLieu(c, l, force);
            menage(c, L);
            List<RectF> V = new ArrayList<>();
            for (String g : new String[] { "c", "g" }) for (int n : numeros(c, g)) {
                JSONObject d = donnees(c, ville(c, n)[0]);
                if (d == null || d.isNull("la") || d.isNull("lo")) continue;
                int[] t = taille(c, g, AppWidgetManager.getInstance(c).getAppWidgetOptions(n));
                float[] k = "c".equals(g) ? new float[] { t[0], t[1] } : carteDuGrand(c, t, d);
                if (k != null) V.add(CarteRadar.vue(d.optDouble("la"), d.optDouble("lo"), k[0], k[1]));
            }
            return CarteRadar.charge(c, V, force) | neuf;
        }
    }

    /** la météo des villes qu'aucun widget ne montre plus est oubliée */
    private static void menage(Context c, Set<String> L) {
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e = p.edit();
        boolean f = false;
        for (String k : new ArrayList<>(p.getAll().keySet())) if (k.length() > 2 && k.charAt(1) == ':' && !L.contains(k.substring(2))) {
            e.remove(k);
            f = true;
        }
        if (f) e.apply();
    }

    /** lit la météo d'un lieu (d: la réponse, q: son heure, e: dernier essai) ; vrai si une nouvelle réponse a été gardée */
    private static boolean chargeLieu(Context c, String lieu, boolean force) {
        SharedPreferences p = prefs(c);
        long t = System.currentTimeMillis();
        if (!force && p.contains("d:" + lieu) && Math.abs(t - p.getLong("e:" + lieu, 0)) < ECART) return false;
        if (force && Math.abs(t - p.getLong("q:" + lieu, 0)) < 15_000L) return false; // appuis répétés
        HttpURLConnection h = null;
        try {
            p.edit().putLong("e:" + lieu, t).apply();
            h = (HttpURLConnection) new URL(ADRESSE + URLEncoder.encode(lieu, "UTF-8") + "&v=3").openConnection();
            h.setConnectTimeout(5000);
            h.setReadTimeout(6000);
            h.setUseCaches(false);
            h.setRequestProperty("Accept", "application/json");
            h.setRequestProperty("User-Agent", "EmbellieWidget/2 (Android; " + BuildConfig.VERSION_NAME + ")");
            if (h.getResponseCode() != 200) return false;
            String texte;
            try (InputStream in = h.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] b = new byte[4096];
                int n, total = 0;
                while ((n = in.read(b)) > 0 && (total += n) < 65536) out.write(b, 0, n);
                texte = out.toString("UTF-8");
            }
            JSONObject d = new JSONObject(texte);
            if (!d.optBoolean("ok") || d.isNull("t") || d.optString("ciel", "").isEmpty()) return false;
            p.edit().putString("d:" + lieu, d.toString()).putLong("q:" + lieu, System.currentTimeMillis()).apply();
            return true;
        } catch (Throwable e) {
            return false;
        } finally {
            if (h != null) try {
                h.disconnect();
            } catch (Throwable e) {}
        }
    }

    static long lu(Context c, String lieu) {
        SharedPreferences p = prefs(c);
        if (lieu == null) return 0;
        if (p.contains("d:" + lieu)) return p.getLong("q:" + lieu, 0);
        return lieu.equals(p.getString("jsonLieu", null)) ? p.getLong("quand", 0) : 0; // gardé par les versions d'avant
    }

    /** la plus vieille météo affichée (pour WidgetTravail) */
    static long plusVieux(Context c) {
        long t = Long.MAX_VALUE;
        for (String l : lieux(c)) t = Math.min(t, lu(c, l));
        return t == Long.MAX_VALUE ? 0 : t;
    }

    private static JSONObject donnees(Context c, String lieu) {
        if (lieu == null) return null;
        SharedPreferences p = prefs(c);
        String j = p.getString("d:" + lieu, null);
        if (j == null && lieu.equals(p.getString("jsonLieu", null))) j = p.getString("json", null);
        try {
            return j == null ? null : new JSONObject(j);
        } catch (Throwable e) {
            return null;
        }
    }

    /* ----- dessin ----- */

    private static PendingIntent ouvre(Context c, int wid, String cible, String id, String lieu, int code) {
        Intent i = new Intent(c, MainActivity.class)
            .setAction(ACTION + cible)
            .putExtra(EXTRA_CIBLE, cible)
            .putExtra(EXTRA_ID, id == null ? "" : id)
            .putExtra(EXTRA_LIEU, lieu == null ? "" : lieu)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        // un code par widget et par bouton : deux widgets de deux villes ne se mélangent pas
        return PendingIntent.getActivity(c, wid * 8 + code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent actualise(Context c, String genre, int wid) {
        Intent i = new Intent(c, classe(genre)).setAction(ACTU).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, wid);
        return PendingIntent.getBroadcast(c, wid, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String heure(long t) {
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(t);
        return String.format(Locale.FRANCE, "%d h %02d", k.get(Calendar.HOUR_OF_DAY), k.get(Calendar.MINUTE));
    }

    private static String quand(long t, long maintenant, boolean court) {
        Calendar a = Calendar.getInstance(), b = Calendar.getInstance();
        a.setTimeInMillis(t);
        b.setTimeInMillis(maintenant);
        if (a.get(Calendar.YEAR) == b.get(Calendar.YEAR) && a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR)) return court
            ? heure(t)
            : "mis à jour à " + heure(t);
        b.add(Calendar.DAY_OF_YEAR, -1);
        if (a.get(Calendar.YEAR) == b.get(Calendar.YEAR) && a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR)) return (
            "hier " + heure(t)
        );
        return String.format(Locale.FRANCE, "le %d/%d", a.get(Calendar.DAY_OF_MONTH), a.get(Calendar.MONTH) + 1);
    }

    private static String degres(double v) {
        long r = Math.round(v);
        return (r == 0 ? "0" : String.valueOf(r)) + "°";
    }

    /** température du moment au dixième, comme sur le site (1/1/2027, Raph) : « 1,1° », les dixièmes en plus petit */
    private static String dixieme(double v) {
        long r = Math.round(v * 10);
        return (r < 0 ? "-" : "") + Math.abs(r) / 10 + "," + Math.abs(r) % 10 + "°";
    }

    private static final float PETIT = 0.6f;

    private static float largeTemp(Context c, String t, float sp) {
        int i = t.indexOf(',');
        return large(c, t.substring(0, i), sp) + large(c, t.substring(i), sp * PETIT);
    }

    /** place donnée par l'écran d'accueil, en dp : { largeur, hauteur } */
    static int[] taille(Context c, String genre, Bundle options) {
        boolean paysage = c.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        int largeur = 0, hauteur = 0;
        if (options != null) {
            largeur = options.getInt(paysage ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            hauteur = options.getInt(paysage ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        }
        return new int[] { largeur > 0 ? largeur : 320, hauteur > 0 ? hauteur : "g".equals(genre) ? 440 : "c".equals(genre) ? 210 : 190 };
    }

    private static float police(Context c) {
        return Math.max(1f, c.getResources().getConfiguration().fontScale);
    }

    private static boolean mouille(JSONObject d) {
        String x = d.isNull("pluie") ? "" : d.optString("pluie", "");
        return !x.isEmpty() && !x.startsWith("Pas de"); // rien à dire quand il ne pleut pas : pas de ligne
    }

    /** grand widget : place de la carte { largeur, hauteur, ligne de pluie ?, heures ? } en dp ; null : pas assez haut, c'est alors le widget normal */
    static float[] carteDuGrand(Context c, int[] t, JSONObject d) {
        float p = police(c), reste = t[1] - (74 + 65 * p) - 9;
        if (reste < 90) return null;
        boolean heures = d.optJSONObject("hh") != null && reste - (54 + 31 * p) >= 105;
        if (heures) reste -= 54 + 31 * p;
        boolean pluie = mouille(d) && reste - (4 + 16 * p) >= 100;
        if (pluie) reste -= 4 + 16 * p;
        return new float[] { t[0] - 32, reste, pluie ? 1 : 0, heures ? 1 : 0 };
    }

    /** un widget, pour la place que lui donne l'écran d'accueil (options : tailles en dp) */
    static RemoteViews vues(Context c, String genre, int wid, Bundle options) {
        String[] v = ville(c, wid);
        return vues(c, genre, wid, options, v[0], v[1], donnees(c, v[0]), lu(c, v[0]), CarteRadar.index(c), CarteRadar.dossier(c), System.currentTimeMillis());
    }

    /** widget « Carte de pluie » */
    private static RemoteViews radar(Context c, int wid, int[] t, String lieu, String id, JSONObject d, JSONObject o, File dossier, long maintenant) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_radar);
        v.setOnClickPendingIntent(R.id.w_carte, ouvre(c, wid, "c", id, lieu, 4));
        v.setOnClickPendingIntent(R.id.w_ouvre, ouvre(c, wid, "c", id, lieu, 4));
        v.setOnClickPendingIntent(R.id.w_actu, actualise(c, "c", wid));
        boolean ok = lieu != null && !lieu.isEmpty() && d != null && !d.isNull("la") && !d.isNull("lo") && o != null;
        for (int x : new int[] { R.id.w_image, R.id.w_titre, R.id.w_actu }) v.setViewVisibility(x, ok ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_ouvre, ok && t[1] >= 130 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_message, ok ? View.GONE : View.VISIBLE);
        if (!ok) {
            v.setTextViewText(R.id.w_message, c.getString(lieu == null || lieu.isEmpty() ? R.string.widget_sans_ville : R.string.widget_chargement));
            return v;
        }
        CarteRadar.Rendu r = CarteRadar.dessine(c, o, dossier, d.optDouble("la"), d.optDouble("lo"), d.optString("nom", ""), t[0], t[1], 24, maintenant);
        v.setImageViewBitmap(R.id.w_image, r.image);
        v.setTextViewText(R.id.w_titre, r.titre);
        return v;
    }

    private static final int[] J = { R.id.w_j0, R.id.w_j1, R.id.w_j2, R.id.w_j3, R.id.w_j4 }, JN = { R.id.w_j0_n, R.id.w_j1_n, R.id.w_j2_n, R.id.w_j3_n, R.id.w_j4_n }, JI = {
        R.id.w_j0_i,
        R.id.w_j1_i,
        R.id.w_j2_i,
        R.id.w_j3_i,
        R.id.w_j4_i,
    }, JH = { R.id.w_j0_h, R.id.w_j1_h, R.id.w_j2_h, R.id.w_j3_h, R.id.w_j4_h }, JB = { R.id.w_j0_b, R.id.w_j1_b, R.id.w_j2_b, R.id.w_j3_b, R.id.w_j4_b };
    private static final int[] HC = { R.id.w_h0, R.id.w_h1, R.id.w_h2, R.id.w_h3, R.id.w_h4 }, HN = { R.id.w_h0_n, R.id.w_h1_n, R.id.w_h2_n, R.id.w_h3_n, R.id.w_h4_n }, HI = {
        R.id.w_h0_i,
        R.id.w_h1_i,
        R.id.w_h2_i,
        R.id.w_h3_i,
        R.id.w_h4_i,
    }, HT = { R.id.w_h0_h, R.id.w_h1_h, R.id.w_h2_h, R.id.w_h3_h, R.id.w_h4_h };

    /** une colonne (jour ou heure) : nom, icône, température */
    private static void colonne(Context c, RemoteViews v, boolean clair, int col, int n, int i, int h, String nom, String im, String haut) {
        v.setViewVisibility(col, nom == null ? View.GONE : View.VISIBLE);
        if (nom == null) return;
        v.setTextViewText(n, nom);
        v.setTextColor(n, clair ? 0xFF3E4B5A : 0xBFFFFFFF);
        int x = image(c, im, clair);
        v.setImageViewResource(i, x != 0 ? x : clair ? R.drawable.wj_nuages : R.drawable.w_nuages);
        v.setTextViewText(h, haut);
        v.setTextColor(h, clair ? ENCRE : BLANC);
    }

    private static void cinqJours(Context c, RemoteViews v, boolean clair, JSONArray jj) {
        v.setInt(R.id.w_cinq, "setBackgroundResource", clair ? R.drawable.widget_demain_jour : R.drawable.widget_demain);
        for (int k = 0; k < 5; k++) {
            JSONObject x = jj.optJSONObject(k);
            colonne(c, v, clair, J[k], JN[k], JI[k], JH[k], x == null ? null : x.optString("n"), x == null ? "" : x.optString("im"), x == null ? "" : degres(x.optDouble("hi", 0)));
            if (x == null) continue;
            v.setTextViewText(JB[k], degres(x.optDouble("lo", 0)));
            v.setTextColor(JB[k], clair ? GRIS : 0xBFFFFFFF);
        }
    }

    /** les heures à venir, de trois en trois à partir de la prochaine : avance toute seule, même sans connexion ; faux s'il n'en reste pas assez */
    private static boolean heures(Context c, RemoteViews v, boolean clair, JSONObject hh, long maintenant) {
        if (hh == null) return false;
        JSONArray t = hh.optJSONArray("t"), im = hh.optJSONArray("im");
        long t0 = hh.optLong("t0", 0);
        if (t == null || im == null || t0 <= 0) return false;
        int d = (int) Math.max(1, (maintenant - t0) / 3600_000L + 1);
        if (d + 12 >= Math.min(t.length(), im.length())) return false;
        v.setInt(R.id.w_heures, "setBackgroundResource", clair ? R.drawable.widget_demain_jour : R.drawable.widget_demain);
        for (int k = 0; k < 5; k++) {
            int i = d + 3 * k;
            Calendar a = Calendar.getInstance();
            a.setTimeInMillis(t0 + i * 3600_000L);
            colonne(c, v, clair, HC[k], HN[k], HI[k], HT[k], a.get(Calendar.HOUR_OF_DAY) + " h", im.optString(i), degres(t.optDouble(i, 0)));
        }
        return true;
    }

    private static final int BLANC = 0xFFFFFFFF, ENCRE = 0xFF0C1522, GRIS = 0xFF5B6675;

    /** couleurs : blanc le jour, bleu nuit la nuit (23/12, choix de Raph) ; toutes posées à chaque fois, le widget garde sinon celles d'avant */
    private static void teinte(RemoteViews v, boolean clair, boolean grand) {
        v.setInt(R.id.w_carte, "setBackgroundResource", clair ? R.drawable.widget_fond_jour : R.drawable.widget_fond_nuit);
        if (!grand) v.setInt(R.id.w_demain, "setBackgroundResource", clair ? R.drawable.widget_demain_jour : R.drawable.widget_demain);
        for (int id : new int[] { R.id.w_temp, R.id.w_ciel, R.id.w_demain_t, R.id.w_message }) v.setTextColor(id, clair ? ENCRE : BLANC);
        v.setTextColor(R.id.w_ressenti, clair ? GRIS : 0xBFFFFFFF);
        v.setTextColor(R.id.w_demain_titre, clair ? GRIS : 0xBFFFFFFF);
        for (int id : grand ? new int[] { R.id.w_b_heures, R.id.w_b_jours } : new int[] { R.id.w_b_heures, R.id.w_b_jours, R.id.w_b_carte }) {
            v.setInt(id, "setBackgroundResource", clair ? R.drawable.widget_bouton_jour : R.drawable.widget_bouton);
            v.setTextColor(id, clair ? 0xFF0B4CC4 : BLANC);
        }
    }

    /** largeur d'un texte en dp à la taille de police du téléphone (gras, comme dans le widget) */
    private static float large(Context c, String texte, float sp) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        p.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, sp, c.getResources().getDisplayMetrics()));
        return p.measureText(texte) / c.getResources().getDisplayMetrics().density;
    }

    /** image d'un temps ; sur le fond blanc, les nuages sont un peu plus foncés (wj_…), les pictos de nuit n'ont pas de version claire */
    private static int image(Context c, String im, boolean clair) {
        int i = clair ? c.getResources().getIdentifier("wj_" + im, "drawable", c.getPackageName()) : 0;
        if (i == 0) i = c.getResources().getIdentifier("w_" + im, "drawable", c.getPackageName());
        return i;
    }

    /** « Pluie jusqu’à 17 h » -> « Jusqu’à 17 h » quand le ciel dit déjà ce qui tombe */
    private static String court(String pluie) {
        int i = pluie.indexOf("jusqu");
        return i > 0 ? "J" + pluie.substring(i + 1) : pluie;
    }

    /**
     * Version C (23/12, choix de Raph) : la carte a la hauteur de son contenu, le reste de la place est transparent.
     * Deux mises en page : widget_carte (normale, 129 dp, 149 avec la ligne de pluie) et widget_carte_basse (une ligne d'icônes, 82 dp, 52 sans les boutons).
     */
    static RemoteViews vues(Context c, String genre, int wid, Bundle options, String lieu, String id, JSONObject d, long quand, JSONObject radar, File dossier, long maintenant) {
        int[] place0 = taille(c, genre, options);
        if ("c".equals(genre)) return radar(c, wid, place0, lieu, id, d, radar, dossier, maintenant);
        float police = police(c);
        int largeur = place0[0], hauteur = place0[1];

        String nom = "", ciel = "", pluie = "";
        boolean plein = lieu != null && !lieu.isEmpty() && d != null && Math.abs(maintenant - quand) <= VIEUX, mouille = false, jour = false;
        if (plein) {
            nom = d.optString("nom", "");
            ciel = d.optString("ciel", "");
            pluie = d.isNull("pluie") ? "" : d.optString("pluie", "");
            jour = d.optBoolean("jour", true);
            mouille = mouille(d);
        }

        // hauteurs : la partie fixe, plus les textes qui suivent la taille de police du téléphone
        float[] carte = "g".equals(genre) && plein && !d.isNull("la") && !d.isNull("lo") ? carteDuGrand(c, place0, d) : null;
        boolean grand = carte != null;
        boolean basse = !grand && hauteur < 66 + 65 * police;
        RemoteViews v = new RemoteViews(c.getPackageName(), grand ? R.layout.widget_grand : basse ? R.layout.widget_carte_basse : R.layout.widget_carte);
        v.setOnClickPendingIntent(R.id.w_carte, ouvre(c, wid, "v", id, lieu, 1));
        v.setViewVisibility(R.id.w_contenu, plein ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_message, plein ? View.GONE : View.VISIBLE);
        teinte(v, jour, grand);
        if (!basse) {
            v.setTextColor(R.id.w_ville, jour ? ENCRE : BLANC);
            v.setTextColor(R.id.w_maj, jour ? GRIS : 0xA6FFFFFF);
            v.setOnClickPendingIntent(R.id.w_actu, actualise(c, genre, wid));
            v.setInt(R.id.w_actu_b, "setBackgroundResource", jour ? R.drawable.widget_rond_jour : R.drawable.widget_rond_nuit);
            v.setImageViewResource(R.id.w_actu_b, jour ? R.drawable.widget_actu_bleu : R.drawable.widget_actu_blanc);
        }
        if (!plein) {
            boolean sansVille = lieu == null || lieu.isEmpty();
            if (!basse) {
                v.setTextViewText(R.id.w_ville, d != null ? d.optString("nom", c.getString(R.string.app_name)) : c.getString(R.string.app_name));
                v.setTextViewText(R.id.w_maj, "");
                v.setViewVisibility(R.id.w_actu_b, sansVille ? View.GONE : View.VISIBLE);
            }
            v.setTextViewText(R.id.w_message, c.getString(sansVille ? R.string.widget_sans_ville : d != null ? R.string.widget_vieux : R.string.widget_chargement));
            return v;
        }

        // étiré vers le bas : cinq jours, à la place de « Demain »
        JSONArray jj = d.optJSONArray("jj");
        boolean cinq = !grand && !basse && jj != null && jj.length() >= 4 && hauteur >= 130 + 111 * police;
        float etire = cinq ? 56 + 46 * police : 0;
        // la ligne de pluie a sa place en hauteur normale ; sinon elle remplace la ville (version basse) ou le ressenti
        boolean lignePluie = grand ? carte[2] > 0 : mouille && !basse && hauteur >= 70 + 81 * police + etire + (cinq ? 8 : 0);
        boolean tombe = !d.optBoolean("sec", true);
        int bleu = jour ? 0xFF0B5CF0 : 0xFFFFC24A;
        String sous = "";
        boolean sousPluie = mouille && !lignePluie;
        if (sousPluie) sous = tombe ? court(pluie) : pluie;
        else if (basse) sous = maintenant - quand > 2 * 3600_000L ? quand(quand, maintenant, false) : nom;
        else if (!d.isNull("ressenti")) sous = "Ressenti " + degres(d.optDouble("ressenti", 0));
        if (!basse) {
            v.setTextViewText(R.id.w_ville, nom);
            v.setTextViewText(R.id.w_maj, quand(quand, maintenant, true));
            // ↻ : seulement s'il a sa place (26 dp de haut au lieu des 18 de la ligne)
            v.setViewVisibility(R.id.w_actu_b, grand || cinq || hauteur >= (lignePluie ? 78 + 81 * police : 74 + 65 * police) ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.w_pluie, lignePluie ? View.VISIBLE : View.GONE);
            if (lignePluie) {
                v.setTextViewText(R.id.w_pluie, pluie);
                v.setTextColor(R.id.w_pluie, bleu);
            }
        }
        String temp = dixieme(d.optDouble("t", 0));
        SpannableString tempS = new SpannableString(temp);
        tempS.setSpan(new RelativeSizeSpan(PETIT), temp.indexOf(','), temp.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        v.setTextViewText(R.id.w_temp, tempS);
        int icone = image(c, d.optString("im", ""), jour);
        v.setImageViewResource(R.id.w_icone, icone != 0 ? icone : jour ? R.drawable.wj_nuages : R.drawable.w_nuages);
        v.setTextViewText(R.id.w_ciel, ciel);
        v.setViewVisibility(R.id.w_ressenti, sous.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.w_ressenti, sous);
        v.setTextViewTextSize(R.id.w_ressenti, TypedValue.COMPLEX_UNIT_SP, 12);
        if (sousPluie) {
            SpannableString s = new SpannableString(sous);
            s.setSpan(new StyleSpan(Typeface.BOLD), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            v.setTextViewText(R.id.w_ressenti, s);
            v.setTextColor(R.id.w_ressenti, bleu);
        }

        if (grand) {
            // à droite : mini et maxi d'aujourd'hui, ou de demain le soir
            JSONObject a = d.optJSONObject("auj"), b = d.optJSONObject("dj");
            Calendar k = Calendar.getInstance();
            k.setTimeInMillis(maintenant);
            boolean soir = a == null || k.get(Calendar.HOUR_OF_DAY) >= 19;
            JSONObject x = soir ? b : a;
            boolean mm = x != null && !x.isNull("lo") && !x.isNull("hi");
            String y = mm ? degres(x.optDouble("lo", 0)) + " / " + degres(x.optDouble("hi", 0)) : "", z = c.getString(soir ? R.string.widget_demain : R.string.widget_aujourdhui);
            float libre = largeur - (32 + 58) - largeTemp(c, temp, 40) - 3, boite = mm ? 8 + Math.max(large(c, y, 14), large(c, z, 11.5f)) : 0, corps = 15;
            while (corps > 13 && large(c, ciel, corps) > libre - boite) corps -= 0.5f;
            if (large(c, ciel, corps) > libre - boite && large(c, ciel, 13) <= libre) mm = false; // le temps du moment passe avant
            v.setTextViewTextSize(R.id.w_ciel, TypedValue.COMPLEX_UNIT_SP, mm ? corps : 15);
            v.setViewVisibility(R.id.w_demain, mm ? View.VISIBLE : View.GONE);
            v.setTextViewText(R.id.w_demain_titre, z);
            v.setTextViewText(R.id.w_demain_t, y);
            v.setViewVisibility(R.id.w_heures, carte[3] > 0 && heures(c, v, jour, d.optJSONObject("hh"), maintenant) ? View.VISIBLE : View.GONE);
            CarteRadar.Rendu r = CarteRadar.dessine(c, radar, dossier, d.optDouble("la"), d.optDouble("lo"), nom, carte[0], carte[1], 16, maintenant);
            v.setImageViewBitmap(R.id.w_image, r.image);
            v.setTextViewText(R.id.w_titre, r.titre);
            v.setViewVisibility(R.id.w_ouvre, carte[1] >= 110 ? View.VISIBLE : View.GONE);
            v.setOnClickPendingIntent(R.id.w_radar, ouvre(c, wid, "c", id, lieu, 4));
            v.setOnClickPendingIntent(R.id.w_ouvre, ouvre(c, wid, "c", id, lieu, 4));
            v.setOnClickPendingIntent(R.id.w_b_heures, ouvre(c, wid, "h", id, lieu, 2));
            v.setOnClickPendingIntent(R.id.w_b_jours, ouvre(c, wid, "j", id, lieu, 3));
            return v;
        }
        if (!basse) {
            v.setViewVisibility(R.id.w_cinq, cinq ? View.VISIBLE : View.GONE);
            if (cinq) cinqJours(c, v, jour, jj);
        }

        // Demain : icône et mini / maxi. Le temps du moment passe avant : s'il manque de la largeur, son texte rapetisse un peu,
        // puis « Demain » perd son icône, puis le temps passe sur deux lignes (hauteur normale), puis « Demain » disparaît.
        JSONObject dj = cinq ? null : d.optJSONObject("dj");
        String mm = dj == null || dj.isNull("lo") || dj.isNull("hi") ? "" : degres(dj.optDouble("lo", 0)) + " / " + degres(dj.optDouble("hi", 0));
        float place = largeur - (basse ? 26 + 52 : 32 + 58) - largeTemp(c, temp, basse ? 32 : 40) - 3;
        float caseD = mm.isEmpty() ? 0 : 26 + Math.max(large(c, mm, 12.5f), large(c, c.getString(R.string.widget_demain), 11.5f));
        int imD = mm.isEmpty() ? 0 : image(c, dj.optString("im", ""), jour);
        boolean deux = !basse && ciel.indexOf(' ') > 0 && hauteur - etire >= (lignePluie ? 76 + 81 * police : 72 + 65 * police);
        boolean sousEntier = sousPluie || !basse; // la pluie et le ressenti se lisent en entier ; le nom de la ville peut être coupé
        float mot = 0;
        for (String m : ciel.split(" ")) mot = Math.max(mot, large(c, m, 14));
        float taille = 15;
        int etat = 3; // 0 : demain avec icône ; 1 : sans icône ; 2 : sans icône, temps sur deux lignes ; 3 : sans demain
        if (!mm.isEmpty()) {
            for (int e = imD != 0 ? 0 : 1; e <= 1 && etat == 3; e++) {
                float reste = place - caseD - (e == 0 ? 32 : 0);
                if (sousEntier && large(c, sous, 12) > reste) continue;
                for (float t = 15; t >= 13; t -= 0.5f) if (large(c, ciel, t) <= reste) {
                    etat = e;
                    taille = t;
                    break;
                }
            }
            if (etat == 3 && deux && mot <= place - caseD && !(sousEntier && large(c, sous, 12) > place - caseD)) {
                etat = 2;
                taille = 14;
            }
        }
        if (etat == 3) while (taille > 12 && large(c, ciel, taille) > place) taille -= 0.5f;
        v.setInt(R.id.w_ciel, "setMaxLines", deux ? 2 : 1); // jamais coupé si l'écran d'accueil donne un peu moins de largeur qu'annoncé
        v.setTextViewTextSize(R.id.w_ciel, TypedValue.COMPLEX_UNIT_SP, taille);
        v.setViewVisibility(R.id.w_demain, etat < 3 ? View.VISIBLE : View.GONE);
        if (etat < 3) {
            v.setTextViewText(R.id.w_demain_t, mm);
            v.setViewVisibility(R.id.w_demain_icone, etat == 0 ? View.VISIBLE : View.GONE);
            if (imD != 0) v.setImageViewResource(R.id.w_demain_icone, imD);
        }

        // boutons : cachés si une ligne d'icônes est trop basse ; « Heures » si « Heure par heure » ne tient pas (parts 1,7 / 1 / 1), sans « Carte » si c'est très étroit
        v.setViewVisibility(R.id.w_boutons, !basse || hauteur >= 46 + 39 * police ? View.VISIBLE : View.GONE);
        float barre = largeur - (basse ? 26 : 32);
        String longs = c.getString(R.string.widget_heures);
        boolean avecCarte = (barre - 14) / 3.7f >= large(c, c.getString(R.string.widget_jours), 12) + 6;
        float premier = avecCarte ? (barre - 14) * 1.7f / 3.7f : (barre - 7) * 1.7f / 2.7f;
        v.setTextViewText(R.id.w_b_heures, premier >= large(c, longs, 12) + 10 ? longs : c.getString(R.string.widget_heures_court));
        v.setViewVisibility(R.id.w_b_carte, avecCarte ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.w_b_heures, ouvre(c, wid, "h", id, lieu, 2));
        v.setOnClickPendingIntent(R.id.w_b_jours, ouvre(c, wid, "j", id, lieu, 3));
        v.setOnClickPendingIntent(R.id.w_b_carte, ouvre(c, wid, "c", id, lieu, 4));
        return v;
    }
}
