package com.embelliemeteo.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Petit plugin propre à l'appli Embellie : dit au site si Firebase est présent dans cette fabrication
 * (fichier google-services.json récupéré au moment du build) et si c'est une version de test (pubs de TEST de Google).
 * Sans Firebase, le site ne demande pas les notifications : sur Android, PushNotifications.register() ferait planter l'appli.
 */
@CapacitorPlugin(name = "Embellie")
public class EmbelliePlugin extends Plugin {

    @PluginMethod
    public void infos(PluginCall call) {
        int id = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        JSObject r = new JSObject();
        r.put("firebase", id != 0);
        r.put("version", BuildConfig.VERSION_NAME);
        r.put("essai", BuildConfig.ADMOB_ESSAI);
        call.resolve(r);
    }
}
