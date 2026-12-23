package com.embelliemeteo.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
import android.view.View;
import android.widget.RemoteViews;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.Calendar;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * Widget « Embellie » de l'écran d'accueil (23/12, Raph) : ville, température, temps, pluie à venir, demain,
 * et trois raccourcis (Heure par heure, 10 jours, Carte) qui ouvrent l'appli au bon endroit. Pas de pub.
 *
 * La ville est celle de l'appli : le site la donne par le plugin Embellie (EmbelliePlugin.widgetLieu) à chaque changement.
 * La météo vient de https://embelliemeteo.com/api/widget?lieu=… (mêmes prévisions que le site), relue toutes les 30 min
 * (réglage updatePeriodMillis de res/xml/widget_meteo_info.xml, le minimum d'Android) et à chaque ouverture de l'appli.
 * La dernière réponse est gardée : sans connexion, le widget montre la dernière météo avec son heure ; au-delà de 6 h,
 * il n'affiche plus de chiffres périmés, seulement « Météo à mettre à jour ».
 */
public class WidgetMeteo extends AppWidgetProvider {

    static final String PREFS = "embellie_widget";
    static final String ACTION = "com.embelliemeteo.app.WIDGET_";
    static final String EXTRA_CIBLE = "embellie_widget_cible";
    static final String EXTRA_ID = "embellie_widget_id";
    static final String EXTRA_LIEU = "embellie_widget_lieu";
    private static final String ADRESSE = "https://embelliemeteo.com/api/widget?lieu=";
    private static final long VIEUX = 6 * 3600_000L, ECART = 5 * 60_000L;
    private static final AtomicBoolean enCours = new AtomicBoolean(false);

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** nombre de widgets Embellie posés sur l'écran d'accueil */
    static int nombre(Context c) {
        try {
            return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, WidgetMeteo.class)).length;
        } catch (Throwable e) {
            return 0;
        }
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        try {
            dessine(c);
        } catch (Throwable e) {}
        final PendingResult suite = goAsync();
        new Thread(() -> {
            try {
                if (charge(c, false)) dessine(c);
            } catch (Throwable e) {} finally {
                try {
                    suite.finish();
                } catch (Throwable e) {}
            }
        })
            .start();
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        try {
            m.updateAppWidget(id, vues(c, options));
        } catch (Throwable e) {}
    }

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
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetMeteo.class));
        for (int id : ids) {
            try {
                m.updateAppWidget(id, vues(c, m.getAppWidgetOptions(id)));
            } catch (Throwable e) {}
        }
    }

    /** lit la météo du lieu gardé ; vrai si une nouvelle réponse a été gardée */
    static boolean charge(Context c, boolean force) {
        SharedPreferences p = prefs(c);
        String lieu = p.getString("lieu", null);
        if (lieu == null || lieu.isEmpty()) return false;
        long t = System.currentTimeMillis();
        boolean memeLieu = lieu.equals(p.getString("jsonLieu", null));
        if (!force && memeLieu && Math.abs(t - p.getLong("essai", 0)) < ECART) return false;
        if (!enCours.compareAndSet(false, true)) return false;
        HttpURLConnection h = null;
        try {
            p.edit().putLong("essai", t).apply();
            h = (HttpURLConnection) new URL(ADRESSE + URLEncoder.encode(lieu, "UTF-8")).openConnection();
            h.setConnectTimeout(6000);
            h.setReadTimeout(6000);
            h.setUseCaches(false);
            h.setRequestProperty("Accept", "application/json");
            h.setRequestProperty("User-Agent", "EmbellieWidget/1 (Android; " + BuildConfig.VERSION_NAME + ")");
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
            // la ville a pu changer pendant la lecture : cette réponse n'est gardée que pour le lieu demandé
            if (!lieu.equals(prefs(c).getString("lieu", null))) return false;
            p.edit().putString("json", d.toString()).putString("jsonLieu", lieu).putLong("quand", System.currentTimeMillis()).apply();
            return true;
        } catch (Throwable e) {
            return false;
        } finally {
            if (h != null) try {
                h.disconnect();
            } catch (Throwable e) {}
            enCours.set(false);
        }
    }

    private static PendingIntent ouvre(Context c, String cible, String id, String lieu, int code) {
        Intent i = new Intent(c, MainActivity.class)
            .setAction(ACTION + cible)
            .putExtra(EXTRA_CIBLE, cible)
            .putExtra(EXTRA_ID, id == null ? "" : id)
            .putExtra(EXTRA_LIEU, lieu == null ? "" : lieu)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String heure(long t) {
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

    /** le widget, pour la place que lui donne l'écran d'accueil (options : tailles en dp) */
    static RemoteViews vues(Context c, Bundle options) {
        return vues(c, options, prefs(c).getString("lieu", null), prefs(c).getString("id", null), donnees(c), prefs(c).getLong("quand", 0), System.currentTimeMillis());
    }

    private static JSONObject donnees(Context c) {
        SharedPreferences p = prefs(c);
        String lieu = p.getString("lieu", null), j = p.getString("json", null);
        if (lieu == null || j == null || !lieu.equals(p.getString("jsonLieu", null))) return null;
        try {
            return new JSONObject(j);
        } catch (Throwable e) {
            return null;
        }
    }

    private static final int BLANC = 0xFFFFFFFF, ENCRE = 0xFF0C1522, GRIS = 0xFF5B6675;

    /** couleurs : blanc le jour, bleu nuit la nuit (23/12, choix de Raph) ; toutes posées à chaque fois, le widget garde sinon celles d'avant */
    private static void teinte(RemoteViews v, boolean clair) {
        v.setInt(R.id.w_racine, "setBackgroundResource", clair ? R.drawable.widget_fond_jour : R.drawable.widget_fond_nuit);
        v.setImageViewResource(R.id.w_pin, clair ? R.drawable.widget_pin_jour : R.drawable.widget_pin);
        v.setImageViewResource(R.id.w_trait, clair ? R.drawable.widget_trait_jour : R.drawable.widget_trait);
        for (int id : new int[] { R.id.w_ville, R.id.w_temp, R.id.w_ciel, R.id.w_pluie, R.id.w_message }) v.setTextColor(id, clair ? ENCRE : BLANC);
        v.setTextColor(R.id.w_maj, clair ? GRIS : 0xA6FFFFFF);
        v.setTextColor(R.id.w_ressenti, clair ? GRIS : 0xBFFFFFFF);
        v.setTextColor(R.id.w_demain, clair ? GRIS : 0xD9FFFFFF);
        for (int id : new int[] { R.id.w_b_heures, R.id.w_b_jours, R.id.w_b_carte }) {
            v.setInt(id, "setBackgroundResource", clair ? R.drawable.widget_bouton_jour : R.drawable.widget_bouton);
            v.setTextColor(id, clair ? 0xFF0B4CC4 : BLANC);
        }
    }

    static RemoteViews vues(Context c, Bundle options, String lieu, String id, JSONObject d, long quand, long maintenant) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_meteo);
        boolean paysage = c.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        float police = Math.max(1f, c.getResources().getConfiguration().fontScale);
        int largeur = 0, hauteur = 0;
        if (options != null) {
            largeur = options.getInt(paysage ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            hauteur = options.getInt(paysage ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        }
        if (largeur <= 0) largeur = 320;
        if (hauteur <= 0) hauteur = 190;
        // place pour le texte, ramenée à la taille de police du téléphone : la taille annoncée sans les marges du widget (22 et 32 dp),
        // moins 16 dp de sécurité (certains écrans d'accueil annoncent la case entière et gardent une marge autour du widget)
        float h = (hauteur - 22 - 16) / police, l = (largeur - 32 - 16) / police;

        v.setOnClickPendingIntent(R.id.w_racine, ouvre(c, "v", id, lieu, 1));
        boolean vieux = d != null && Math.abs(maintenant - quand) > VIEUX;
        if (lieu == null || lieu.isEmpty() || d == null || vieux) {
            v.setViewVisibility(R.id.w_contenu, View.GONE);
            v.setViewVisibility(R.id.w_message, View.VISIBLE);
            teinte(v, false);
            v.setTextViewText(R.id.w_ville, d != null ? d.optString("nom", c.getString(R.string.app_name)) : c.getString(R.string.app_name));
            v.setTextViewText(R.id.w_maj, "");
            v.setTextViewText(
                R.id.w_message,
                c.getString(lieu == null || lieu.isEmpty() ? R.string.widget_sans_ville : vieux ? R.string.widget_vieux : R.string.widget_chargement)
            );
            return v;
        }

        String nom = d.optString("nom", ""), ciel = d.optString("ciel", ""), pluie = d.isNull("pluie") ? "" : d.optString("pluie", "");
        String demain = d.isNull("demain") ? "" : d.optString("demain", "").trim();
        if (!demain.isEmpty()) demain = demain.substring(0, 1).toLowerCase(Locale.FRANCE) + demain.substring(1); // « Demain · peu nuageux »
        boolean jour = d.optBoolean("jour", true), mouille = !pluie.isEmpty() && !pluie.startsWith("Pas de");
        v.setViewVisibility(R.id.w_contenu, View.VISIBLE);
        v.setViewVisibility(R.id.w_message, View.GONE);
        teinte(v, jour);
        v.setTextViewText(R.id.w_ville, nom);
        v.setTextViewText(R.id.w_maj, quand(quand, maintenant, nom.length() > 14 || l < 272));
        v.setTextViewText(R.id.w_temp, degres(d.optDouble("t", 0)));
        // sur le fond blanc, les nuages sont un peu plus foncés (wj_…) ; pas de version claire pour les pictos de nuit
        int icone = jour ? c.getResources().getIdentifier("wj_" + d.optString("im", ""), "drawable", c.getPackageName()) : 0;
        if (icone == 0) icone = c.getResources().getIdentifier("w_" + d.optString("im", ""), "drawable", c.getPackageName());
        v.setImageViewResource(R.id.w_icone, icone != 0 ? icone : jour ? R.drawable.wj_nuages : R.drawable.w_nuages);
        v.setTextViewText(R.id.w_ciel, ciel);
        if (d.isNull("ressenti")) v.setViewVisibility(R.id.w_ressenti, View.GONE);
        else {
            v.setViewVisibility(R.id.w_ressenti, View.VISIBLE);
            v.setTextViewText(R.id.w_ressenti, "Ressenti " + degres(d.optDouble("ressenti", 0)));
        }

        // Selon la place : la ville, la température et les boutons toujours (101 dp à police normale) ; puis, dans cet ordre,
        // la ligne de pluie (19 dp), « Demain » (19 dp, seulement s'il reste aussi la place du trait), le trait (9 dp).
        float reste = h - 101;
        boolean avecPluie = !pluie.isEmpty() && reste >= 19;
        if (avecPluie) reste -= 19;
        boolean avecDemain = !demain.isEmpty() && reste >= 28;
        if (avecDemain) reste -= 19;
        boolean avecTrait = reste >= 9;
        v.setViewVisibility(R.id.w_pluie, avecPluie ? View.VISIBLE : View.GONE);
        if (avecPluie) {
            v.setTextViewText(R.id.w_pluie, pluie);
            v.setTextColor(R.id.w_pluie, mouille ? (jour ? 0xFF0B5CF0 : 0xFFFFC24A) : jour ? ENCRE : BLANC);
        }
        v.setViewVisibility(R.id.w_demain, avecDemain ? View.VISIBLE : View.GONE);
        if (avecDemain) {
            SpannableString s = new SpannableString("Demain · " + demain);
            s.setSpan(new StyleSpan(Typeface.BOLD), 0, 6, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            s.setSpan(new ForegroundColorSpan(jour ? ENCRE : BLANC), 0, 6, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            v.setTextViewText(R.id.w_demain, s);
        }
        v.setViewVisibility(R.id.w_trait, avecTrait ? View.VISIBLE : View.GONE);

        // boutons, d'après la largeur des textes (12 sp gras : « Heure par heure › » 91 dp, « 10 jours › » 42, « Carte › » 35 ; parts 1,7 / 1 / 1) :
        // les trois dès 200 dp, avec « Heures » au lieu de « Heure par heure » sous 232 ; en dessous de 200, sans « Carte »
        // (23/12, Raph : sur un écran à 5 colonnes, le widget en prend 4 et « Carte » manquait, l'ancien seuil était de 272)
        boolean avecCarte = l >= 200;
        v.setTextViewText(R.id.w_b_heures, c.getString(l >= 232 || (!avecCarte && l >= 196) ? R.string.widget_heures : R.string.widget_heures_court));
        v.setViewVisibility(R.id.w_b_carte, avecCarte ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.w_b_heures, ouvre(c, "h", id, lieu, 2));
        v.setOnClickPendingIntent(R.id.w_b_jours, ouvre(c, "j", id, lieu, 3));
        v.setOnClickPendingIntent(R.id.w_b_carte, ouvre(c, "c", id, lieu, 4));
        return v;
    }
}
