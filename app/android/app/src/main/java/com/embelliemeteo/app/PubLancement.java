package com.embelliemeteo.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.appopen.AppOpenAd;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Pub d'ouverture chargée dès le lancement de l'appli (23/12, Raph).
 *
 * Avant : le site (site/app.js) demandait la pub une fois la page chargée ; elle arrivait souvent après la météo, sous le doigt
 * (41 % de clics le 22/12) ou trop tard pour être montrée. Ici : la demande part dès la création de l'appli, pendant que le site
 * se charge derrière le logo (juste après la création de la vue web, jamais avant : voir MainActivity), et la pub n'est montrée que par-dessus le logo (règle de Google : depuis un écran de chargement,
 * jamais une fois la personne arrivée sur le contenu). Pas prête à temps : le logo s'efface, la pub est abandonnée, le site suit
 * sa règle habituelle (pub gardée pour le retour dans l'appli).
 *
 * C'est le site qui décide, à chaque visite, si le prochain lancement peut avoir une pub (EmbelliePlugin.pubArme) : jamais pour
 * un soutien, jamais sans accord publicitaire, jamais à la première utilisation ; il donne aussi l'identifiant du bloc, le temps
 * d'attente et les compteurs (1 par jour, 3 min d'écart avec toute autre pub). Rien de gardé ou réglage trop vieux : pas de pub
 * ici, tout se passe comme avant. Jamais quand l'appli est ouverte par une notification ou par le widget.
 * Toute erreur est avalée : au pire, l'appli démarre comme avant.
 */
final class PubLancement {

    static final String PREFS = "embellie_pub";
    private static final long VALIDE = 14 * 86400_000L;

    interface Ecoute {
        void pub(String quoi);
    }

    private static final Handler main = new Handler(Looper.getMainLooper());
    /** l'essai du lancement en cours (un par création de l'écran de l'appli) ; les réponses d'un essai précédent sont ignorées */
    private static PubLancement courant;
    private static Ecoute ecoute;

    private boolean repris, montree, clic, fermee, parWidget;
    private String etape = "non"; // non, encours, affichee, trop_lente, refusee
    private long debut, numero, msPret, tAffichee;
    private AppOpenAd pub;
    private Activity activite;
    private View ecran;

    private PubLancement() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String jour(long t) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(t));
    }

    static void ecoute(Ecoute e) {
        ecoute = e;
    }

    static String etape() {
        return courant == null ? "non" : courant.etape;
    }

    /** numéro de ce lancement (son heure) : le site ne compte pas deux fois le même si sa page est rechargée */
    static long numero() {
        return courant == null ? 0 : courant.numero;
    }

    static long msPret() {
        return courant == null ? 0 : courant.msPret;
    }

    static long tAffichee() {
        return courant == null ? 0 : courant.tAffichee;
    }

    static boolean clic() {
        return courant != null && courant.clic;
    }

    static boolean fermee() {
        return courant != null && courant.fermee;
    }

    static boolean parWidget() {
        return courant != null && courant.parWidget;
    }

    /** journal (adb logcat -s EmbelliePub) : chaque étape avec le temps écoulé depuis le lancement */
    private void note(String quoi) {
        try {
            Log.d("EmbelliePub", quoi + " (" + (SystemClock.elapsedRealtime() - debut) + " ms)");
        } catch (Throwable e) {}
    }

    private void dit(String quoi) {
        note(quoi);
        try {
            if (this == courant && ecoute != null) ecoute.pub(quoi);
        } catch (Throwable e) {}
    }

    private boolean enCours() {
        return this == courant && "encours".equals(etape);
    }

    /** dans MainActivity.onCreate, une fois la vue web créée : décide s'il y a une pub à ce lancement et lance son chargement */
    static void demarre(Activity a, Bundle garde) {
        PubLancement p = new PubLancement();
        courant = p;
        // temps comptés depuis le démarrage de l'appli (son processus) quand il vient d'avoir lieu, sinon depuis la création de l'écran
        long t = SystemClock.elapsedRealtime(), depart = t;
        try {
            depart = android.os.Process.getStartElapsedRealtime();
        } catch (Throwable e) {}
        p.debut = t - depart >= 0 && t - depart < 5000 ? depart : t;
        p.numero = System.currentTimeMillis();
        p.activite = a;
        p.lance(a, garde);
    }

    static void ecran(Activity a) {
        if (courant != null && courant.activite == a) courant.poseEcran(a);
    }

    static void repris(Activity a, boolean oui) {
        PubLancement p = courant;
        if (p == null || p.activite != a) return;
        p.repris = oui;
        if (oui && p.pub != null && !p.montree) main.post(p::montre);
    }

    static void detruit(Activity a) {
        PubLancement p = courant;
        if (p == null || p.activite != a) return;
        p.activite = null;
        p.ecran = null;
        if (p.enCours()) {
            p.etape = "trop_lente";
            p.pub = null;
            p.dit("trop_lente");
        }
    }

    private void lance(Activity a, Bundle garde) {
        try {
            Intent i = a.getIntent();
            Bundle x = i == null ? null : i.getExtras();
            parWidget = x != null && x.containsKey(WidgetMeteo.EXTRA_CIBLE);
            if (garde != null || i == null) {
                note("pas de pub : écran recréé");
                return;
            }
            // ouverture par l'icône seulement : pas par une notification (extras de Firebase), ni par le widget
            if (
                !Intent.ACTION_MAIN.equals(i.getAction()) ||
                !i.hasCategory(Intent.CATEGORY_LAUNCHER) ||
                (x != null && (x.containsKey("google.message_id") || x.containsKey("gcm.n.e") || x.containsKey("from") || x.containsKey("ville") || parWidget))
            ) {
                note("pas de pub : ouverture par le widget ou une notification");
                return;
            }
            SharedPreferences p = prefs(a);
            long t = System.currentTimeMillis();
            String id = p.getString("id", null);
            String non = !p.getBoolean("ok", false) || id == null || !id.startsWith("ca-app-pub-")
                ? "le site ne l'a pas permise"
                : Math.abs(t - p.getLong("quand", 0)) > VALIDE
                    ? "réglage trop vieux"
                    : t - p.getLong("derniere", 0) < p.getLong("ecart", 180_000L)
                        ? "une pub vient d'être vue"
                        : (jour(t).equals(p.getString("ouvJour", "")) ? p.getInt("ouvN", 0) : 0) >= p.getInt("parJour", 1) ? "déjà vue aujourd'hui" : null;
            if (non != null) {
                note("pas de pub : " + non);
                return;
            }
            final int attente = Math.max(1500, Math.min(8000, p.getInt("attente", 3500)));
            // accord publicitaire : celui de la dernière ouverture, relu par Google (le site le revérifie ensuite comme avant)
            ConsentInformation accord = UserMessagingPlatform.getConsentInformation(a.getApplicationContext());
            accord.requestConsentInfoUpdate(a, new ConsentRequestParameters.Builder().build(), () -> {}, e -> {});
            if (!accord.canRequestAds()) {
                note("pas de pub : pas d'accord publicitaire connu");
                return;
            }
            etape = "encours";
            note("demandée, logo gardé " + attente + " ms au plus");
            final Context app = a.getApplicationContext();
            new Thread(() -> {
                try {
                    MobileAds.initialize(app, etat -> {});
                    MobileAds.setAppMuted(true);
                } catch (Throwable e) {}
                main.post(() -> charge(app, id));
            })
                .start();
            main.postDelayed(
                () -> {
                    if (enCours() && !montree) fin("trop_lente");
                },
                Math.max(800, attente - (SystemClock.elapsedRealtime() - debut))
            );
        } catch (Throwable e) {
            if (enCours()) fin("refusee");
        }
    }

    private void charge(Context app, String id) {
        if (!enCours()) return;
        try {
            AppOpenAd.load(
                app,
                id,
                new AdRequest.Builder().build(),
                new AppOpenAd.AppOpenAdLoadCallback() {
                    @Override
                    public void onAdLoaded(AppOpenAd ad) {
                        msPret = SystemClock.elapsedRealtime() - debut;
                        note("reçue");
                        if (!enCours()) return; // arrivée trop tard : abandonnée
                        pub = ad;
                        montre();
                    }

                    @Override
                    public void onAdFailedToLoad(LoadAdError e) {
                        note("refus de Google : " + (e == null ? "" : e.getCode() + " " + e.getMessage()));
                        if (enCours()) fin("refusee");
                    }
                }
            );
        } catch (Throwable e) {
            if (enCours()) fin("refusee");
        }
    }

    /** la pub est prête : montrée seulement par-dessus le logo, appli au premier plan */
    private void montre() {
        final Activity a = activite;
        final AppOpenAd ad = pub;
        if (ad == null || montree || !enCours()) return;
        if (a == null || a.isFinishing() || a.isDestroyed()) {
            fin("trop_lente");
            return;
        }
        if (!repris || ecran == null) return; // pas encore à l'écran : MainActivity.onResume rappelle montre()
        try {
            montree = true;
            note("montrée");
            ad.setFullScreenContentCallback(
                new FullScreenContentCallback() {
                    @Override
                    public void onAdShowedFullScreenContent() {
                        etape = "affichee";
                        tAffichee = System.currentTimeMillis();
                        try {
                            SharedPreferences p = prefs(a);
                            String j = jour(tAffichee);
                            int n = j.equals(p.getString("ouvJour", "")) ? p.getInt("ouvN", 0) : 0;
                            p.edit().putString("ouvJour", j).putInt("ouvN", n + 1).putLong("derniere", tAffichee).apply();
                        } catch (Throwable e) {}
                        main.postDelayed(PubLancement.this::retireEcran, 600);
                        dit("affichee");
                    }

                    @Override
                    public void onAdFailedToShowFullScreenContent(AdError e) {
                        pub = null;
                        if (enCours()) fin("refusee");
                        else retireEcran();
                    }

                    @Override
                    public void onAdDismissedFullScreenContent() {
                        pub = null;
                        fermee = true;
                        try {
                            prefs(a).edit().putLong("derniere", System.currentTimeMillis()).apply();
                        } catch (Throwable e) {}
                        retireEcran();
                        dit("fermee");
                    }

                    @Override
                    public void onAdClicked() {
                        clic = true;
                        dit("clic");
                    }
                }
            );
            ad.show(a);
        } catch (Throwable e) {
            pub = null;
            if (enCours()) fin("refusee");
            else retireEcran();
        }
    }

    private void fin(String e) {
        etape = e;
        pub = null;
        retireEcran();
        dit(e);
    }

    /** juste après super.onCreate : le logo par-dessus le site, tant que la pub peut encore arriver */
    private void poseEcran(Activity a) {
        if (!enCours() || ecran != null) return;
        try {
            FrameLayout f = new FrameLayout(a);
            f.setBackgroundColor(0xFFFFFFFF);
            f.setClickable(true);
            f.setFocusable(true);
            ImageView logo = new ImageView(a);
            logo.setImageResource(R.drawable.splash);
            logo.setScaleType(ImageView.ScaleType.CENTER_CROP);
            f.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            a.addContentView(f, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            ecran = f;
            note("logo posé");
        } catch (Throwable e) {
            if (enCours()) fin("refusee");
        }
    }

    private void retireEcran() {
        final View v = ecran;
        ecran = null;
        if (v == null) return;
        note("logo retiré");
        main.post(() -> {
            try {
                v
                    .animate()
                    .alpha(0f)
                    .setDuration(200)
                    .withEndAction(() -> {
                        try {
                            ((ViewGroup) v.getParent()).removeView(v);
                        } catch (Throwable e) {}
                    })
                    .start();
            } catch (Throwable e) {
                try {
                    ((ViewGroup) v.getParent()).removeView(v);
                } catch (Throwable x) {}
            }
        });
    }
}
