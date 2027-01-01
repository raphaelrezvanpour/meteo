package com.embelliemeteo.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.android.installreferrer.api.ReferrerDetails;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Petit plugin propre à l'appli Embellie, appelé par le site (site/app.js, bloc « Application mobile ») :
 *  - infos : Firebase présent ou non dans cette fabrication, version, version de test (pubs de TEST de Google), widget disponible ;
 *    sans Firebase, le site ne demande pas les notifications : sur Android, PushNotifications.register() ferait planter l'appli ;
 *  - widget de l'écran d'accueil (WidgetMeteo) : widgetLieu (la ville de l'appli, à chaque changement), widgetEtat (combien de widgets
 *    posés, ajout en un geste possible ou non), widgetAjoute (propose de poser le widget), événement « widget » quand on ouvre
 *    l'appli par un bouton du widget (cible : v ville, h heure par heure, j 10 jours, c carte) ;
 *  - pub d'ouverture chargée dès le lancement (PubLancement) : pubArme (le site dit si le prochain lancement peut avoir une pub),
 *    pubBilan (ce qui s'est passé à ce lancement ; répond quand c'est joué), événement « pubOuverture » (clic, fermee) ;
 *  - installation : d'où vient l'installation d'après Google Play (étiquette du lien du site : bulle, menu, pied…) et sa date.
 */
@CapacitorPlugin(name = "Embellie")
public class EmbelliePlugin extends Plugin {

    private final List<PluginCall> attente = new ArrayList<>();

    @Override
    public void load() {
        try {
            PubLancement.ecoute(this::pub);
            widgetOuvre(getActivity().getIntent());
            WidgetMeteo.rafraichit(getContext(), false);
        } catch (Throwable e) {}
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        try {
            widgetOuvre(intent);
        } catch (Throwable e) {}
    }

    /** l'appli est ouverte par le widget : le site est prévenu (tout de suite s'il écoute déjà, sinon dès qu'il écoute) */
    private void widgetOuvre(Intent i) {
        if (i == null) return;
        Bundle x = i.getExtras();
        if (x == null || !x.containsKey(WidgetMeteo.EXTRA_CIBLE)) return;
        // relancée depuis les applis récentes : ce n'est plus un appui sur le widget
        if ((i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        JSObject r = new JSObject();
        r.put("cible", x.getString(WidgetMeteo.EXTRA_CIBLE, "v"));
        r.put("id", x.getString(WidgetMeteo.EXTRA_ID, ""));
        r.put("lieu", x.getString(WidgetMeteo.EXTRA_LIEU, ""));
        i.removeExtra(WidgetMeteo.EXTRA_CIBLE);
        notifyListeners("widget", r, true);
    }

    @PluginMethod
    public void infos(PluginCall call) {
        int id = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        JSObject r = new JSObject();
        r.put("firebase", id != 0);
        r.put("version", BuildConfig.VERSION_NAME);
        r.put("essai", BuildConfig.ADMOB_ESSAI);
        r.put("widget", true);
        r.put("widgets", "mcg"); // sortes de widgets de cette version : m météo, c carte de pluie, g grand ; chacun peut avoir sa ville
        r.put("pubLancement", true);
        r.put("installation", true);
        call.resolve(r);
    }

    /* ----- installation ----- */

    /**
     * étiquette du lien Google Play qui a servi à installer l'appli (« referrer ») et date de première installation.
     * etat : ok, absent (Google Play ne sait pas le dire sur ce téléphone), erreur (à redemander au prochain lancement).
     */
    @PluginMethod
    public void installation(PluginCall call) {
        final JSObject r = new JSObject();
        final AtomicBoolean fait = new AtomicBoolean(false);
        try {
            Context c = getContext().getApplicationContext();
            r.put("installee", c.getPackageManager().getPackageInfo(c.getPackageName(), 0).firstInstallTime);
            final InstallReferrerClient client = InstallReferrerClient.newBuilder(c).build();
            client.startConnection(new InstallReferrerStateListener() {
                @Override
                public void onInstallReferrerSetupFinished(int code) {
                    String etat = "erreur";
                    try {
                        if (code == InstallReferrerClient.InstallReferrerResponse.OK) {
                            ReferrerDetails d = client.getInstallReferrer();
                            String s = d.getInstallReferrer();
                            r.put("referrer", s == null ? "" : s.substring(0, Math.min(s.length(), 300)));
                            etat = "ok";
                        } else if (code == InstallReferrerClient.InstallReferrerResponse.FEATURE_NOT_SUPPORTED) {
                            etat = "absent";
                        }
                    } catch (Throwable e) {
                        etat = "erreur";
                    }
                    rend(etat);
                    try {
                        client.endConnection();
                    } catch (Throwable e) {}
                }

                @Override
                public void onInstallReferrerServiceDisconnected() {
                    rend("erreur");
                }

                private void rend(String etat) {
                    if (!fait.compareAndSet(false, true)) return;
                    r.put("etat", etat);
                    call.resolve(r);
                }
            });
        } catch (Throwable e) {
            if (fait.compareAndSet(false, true)) {
                r.put("etat", "erreur");
                call.resolve(r);
            }
        }
    }

    /* ----- widget ----- */

    private JSObject etatWidget() {
        JSObject r = new JSObject();
        Context c = getContext();
        r.put("nombre", WidgetMeteo.nombre(c));
        for (String g : WidgetMeteo.GENRES) r.put(g, WidgetMeteo.nombre(c, g));
        boolean epingle = false;
        try {
            epingle = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && AppWidgetManager.getInstance(c).isRequestPinAppWidgetSupported();
        } catch (Throwable e) {}
        r.put("epingle", epingle);
        return r;
    }

    @PluginMethod
    public void widgetLieu(PluginCall call) {
        String lieu = call.getString("lieu", ""), id = call.getString("id", "");
        if (lieu == null || !lieu.matches("[a-z0-9/-]{1,120}")) {
            call.reject("lieu");
            return;
        }
        SharedPreferences p = WidgetMeteo.prefs(getContext());
        boolean change = !lieu.equals(p.getString("lieu", null));
        p.edit().putString("lieu", lieu).putString("id", id == null ? "" : id).apply();
        WidgetMeteo.rafraichit(getContext(), change);
        call.resolve(etatWidget());
    }

    @PluginMethod
    public void widgetEtat(PluginCall call) {
        call.resolve(etatWidget());
    }

    /**
     * propose de poser un widget sur l'écran d'accueil (fenêtre du téléphone, Android 8 et plus, selon l'écran d'accueil).
     * genre : m (météo, par défaut), c (carte de pluie), g (grand) ; lieu et id : une ville à part pour ce widget (vide : celle de l'appli).
     */
    @PluginMethod
    public void widgetAjoute(PluginCall call) {
        JSObject r = new JSObject();
        boolean ok = false;
        try {
            Context c = getContext();
            String g = call.getString("genre", "m"), lieu = call.getString("lieu", ""), id = call.getString("id", "");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AppWidgetManager m = AppWidgetManager.getInstance(c);
                if (m.isRequestPinAppWidgetSupported()) {
                    Class<?> k = WidgetMeteo.classe(g);
                    PendingIntent suite = null;
                    if (lieu != null && lieu.matches("[a-z0-9/-]{1,120}")) {
                        // le téléphone rend le numéro du widget posé : sa ville est alors gardée pour lui seul (WidgetMeteo.POSE) ; l'intention doit être modifiable
                        Intent i = new Intent(c, k).setAction(WidgetMeteo.POSE).putExtra(WidgetMeteo.EXTRA_LIEU, lieu).putExtra(WidgetMeteo.EXTRA_ID, id == null ? "" : id);
                        suite = PendingIntent.getBroadcast(c, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0));
                    }
                    ok = m.requestPinAppWidget(new ComponentName(c, k), null, suite);
                }
            }
        } catch (Throwable e) {
            ok = false;
        }
        r.put("ok", ok);
        call.resolve(r);
    }

    /* ----- pub d'ouverture chargée dès le lancement ----- */

    /** le site dit si le prochain lancement peut avoir une pub d'ouverture, avec ses réglages et ses compteurs */
    @PluginMethod
    public void pubArme(PluginCall call) {
        try {
            JSObject d = call.getData();
            SharedPreferences.Editor e = PubLancement.prefs(getContext()).edit();
            e.putBoolean("ok", d.optBoolean("ok", false));
            e.putString("id", d.optString("id", ""));
            e.putInt("attente", d.optInt("attente", 3500));
            e.putLong("ecart", d.optLong("ecart", 180_000L));
            e.putInt("parJour", d.optInt("parJour", 1));
            e.putLong("derniere", d.optLong("derniere", 0L));
            e.putString("ouvJour", d.optString("ouvJour", ""));
            e.putInt("ouvN", d.optInt("ouvN", 0));
            e.putLong("quand", System.currentTimeMillis());
            e.apply();
            call.resolve();
        } catch (Throwable x) {
            call.reject("pubArme");
        }
    }

    private JSObject bilan() {
        String e = PubLancement.etape();
        JSObject r = new JSObject();
        r.put("fait", !"non".equals(e));
        r.put("etape", e);
        r.put("n", PubLancement.numero());
        r.put("ms", PubLancement.msPret());
        r.put("t", PubLancement.tAffichee());
        r.put("clic", PubLancement.clic());
        r.put("fermee", PubLancement.fermee());
        r.put("widget", PubLancement.parWidget());
        return r;
    }

    /** ce qui s'est passé pour la pub à ce lancement ; si elle est encore attendue, la réponse part quand c'est joué */
    @PluginMethod
    public void pubBilan(PluginCall call) {
        synchronized (attente) {
            if ("encours".equals(PubLancement.etape())) {
                attente.add(call);
                return;
            }
        }
        call.resolve(bilan());
    }

    private void pub(String quoi) {
        if ("clic".equals(quoi) || "fermee".equals(quoi)) {
            JSObject r = new JSObject();
            r.put("quoi", quoi);
            notifyListeners("pubOuverture", r, true);
            return;
        }
        List<PluginCall> l;
        synchronized (attente) {
            l = new ArrayList<>(attente);
            attente.clear();
        }
        for (PluginCall c : l) {
            try {
                c.resolve(bilan());
            } catch (Throwable e) {}
        }
    }
}
