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
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StyleSpan;
import android.util.TypedValue;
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
 * La météo vient de https://embelliemeteo.com/api/widget?lieu=… (mêmes prévisions que le site), relue toutes les 15 min environ
 * (WidgetTravail ; en secours toutes les 30 min, updatePeriodMillis de res/xml/widget_meteo_info.xml) et à chaque ouverture de l'appli.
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
    public void onEnabled(Context c) {
        WidgetTravail.programme(c);
    }

    /** dernier widget retiré : plus rien à relire */
    @Override
    public void onDisabled(Context c) {
        WidgetTravail.arrete(c);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        WidgetTravail.programme(c); // widgets déjà posés avant cette version : Android passe ici après la mise à jour de l'appli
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
        v.setInt(R.id.w_carte, "setBackgroundResource", clair ? R.drawable.widget_fond_jour : R.drawable.widget_fond_nuit);
        v.setInt(R.id.w_demain, "setBackgroundResource", clair ? R.drawable.widget_demain_jour : R.drawable.widget_demain);
        for (int id : new int[] { R.id.w_temp, R.id.w_ciel, R.id.w_demain_t, R.id.w_message }) v.setTextColor(id, clair ? ENCRE : BLANC);
        v.setTextColor(R.id.w_ressenti, clair ? GRIS : 0xBFFFFFFF);
        v.setTextColor(R.id.w_demain_titre, clair ? GRIS : 0xBFFFFFFF);
        for (int id : new int[] { R.id.w_b_heures, R.id.w_b_jours, R.id.w_b_carte }) {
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
    static RemoteViews vues(Context c, Bundle options, String lieu, String id, JSONObject d, long quand, long maintenant) {
        boolean paysage = c.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        float police = Math.max(1f, c.getResources().getConfiguration().fontScale);
        int largeur = 0, hauteur = 0;
        if (options != null) {
            largeur = options.getInt(paysage ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            hauteur = options.getInt(paysage ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        }
        if (largeur <= 0) largeur = 320;
        if (hauteur <= 0) hauteur = 190;

        String nom = "", ciel = "", pluie = "";
        boolean plein = lieu != null && !lieu.isEmpty() && d != null && Math.abs(maintenant - quand) <= VIEUX, mouille = false, jour = false;
        if (plein) {
            nom = d.optString("nom", "");
            ciel = d.optString("ciel", "");
            pluie = d.isNull("pluie") ? "" : d.optString("pluie", "");
            jour = d.optBoolean("jour", true);
            mouille = !pluie.isEmpty() && !pluie.startsWith("Pas de"); // rien à dire quand il ne pleut pas : pas de ligne
        }

        // hauteurs : la partie fixe, plus les textes qui suivent la taille de police du téléphone
        boolean basse = hauteur < 66 + 65 * police;
        RemoteViews v = new RemoteViews(c.getPackageName(), basse ? R.layout.widget_carte_basse : R.layout.widget_carte);
        v.setOnClickPendingIntent(R.id.w_carte, ouvre(c, "v", id, lieu, 1));
        v.setViewVisibility(R.id.w_contenu, plein ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_message, plein ? View.GONE : View.VISIBLE);
        teinte(v, jour);
        if (!basse) {
            v.setTextColor(R.id.w_ville, jour ? ENCRE : BLANC);
            v.setTextColor(R.id.w_maj, jour ? GRIS : 0xA6FFFFFF);
        }
        if (!plein) {
            boolean sansVille = lieu == null || lieu.isEmpty();
            if (!basse) {
                v.setTextViewText(R.id.w_ville, d != null ? d.optString("nom", c.getString(R.string.app_name)) : c.getString(R.string.app_name));
                v.setTextViewText(R.id.w_maj, "");
            }
            v.setTextViewText(R.id.w_message, c.getString(sansVille ? R.string.widget_sans_ville : d != null ? R.string.widget_vieux : R.string.widget_chargement));
            return v;
        }

        // la ligne de pluie a sa place en hauteur normale ; sinon elle remplace la ville (version basse) ou le ressenti
        boolean lignePluie = mouille && !basse && hauteur >= 70 + 81 * police;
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
            v.setViewVisibility(R.id.w_pluie, lignePluie ? View.VISIBLE : View.GONE);
            if (lignePluie) {
                v.setTextViewText(R.id.w_pluie, pluie);
                v.setTextColor(R.id.w_pluie, bleu);
            }
        }
        String temp = degres(d.optDouble("t", 0));
        v.setTextViewText(R.id.w_temp, temp);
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

        // Demain : icône et mini / maxi. Le temps du moment passe avant : s'il manque de la largeur, son texte rapetisse un peu,
        // puis « Demain » perd son icône, puis le temps passe sur deux lignes (hauteur normale), puis « Demain » disparaît.
        JSONObject dj = d.optJSONObject("dj");
        String mm = dj == null || dj.isNull("lo") || dj.isNull("hi") ? "" : degres(dj.optDouble("lo", 0)) + " / " + degres(dj.optDouble("hi", 0));
        float place = largeur - (basse ? 26 + 52 : 32 + 58) - large(c, temp, basse ? 32 : 40) - 3;
        float caseD = mm.isEmpty() ? 0 : 26 + Math.max(large(c, mm, 12.5f), large(c, c.getString(R.string.widget_demain), 11.5f));
        int imD = mm.isEmpty() ? 0 : image(c, dj.optString("im", ""), jour);
        boolean deux = !basse && ciel.indexOf(' ') > 0 && hauteur >= (lignePluie ? 76 + 81 * police : 72 + 65 * police);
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
        v.setInt(R.id.w_ciel, "setMaxLines", etat == 2 ? 2 : 1);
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
        v.setOnClickPendingIntent(R.id.w_b_heures, ouvre(c, "h", id, lieu, 2));
        v.setOnClickPendingIntent(R.id.w_b_jours, ouvre(c, "j", id, lieu, 3));
        v.setOnClickPendingIntent(R.id.w_b_carte, ouvre(c, "c", id, lieu, 4));
        return v;
    }
}
