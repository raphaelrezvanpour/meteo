package com.embelliemeteo.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(EmbelliePlugin.class);
        super.onCreate(savedInstanceState);
        // Pub d'ouverture : demandée dès que la vue web existe, pendant que le site se charge derrière le logo (PubLancement).
        // Jamais avant super.onCreate : les bibliothèques de Google touchent à la vue web d'Android, et la demander avant que
        // Capacitor ait créé la sienne l'empêche de se créer (« This app requires a WebView to work », vu à l'essai du 23/12).
        try {
            PubLancement.demarre(this, savedInstanceState);
            PubLancement.ecran(this);
        } catch (Throwable e) {}
    }

    @Override
    public void onResume() {
        super.onResume();
        try {
            PubLancement.repris(this, true);
        } catch (Throwable e) {}
    }

    @Override
    public void onPause() {
        try {
            PubLancement.repris(this, false);
        } catch (Throwable e) {}
        super.onPause();
    }

    @Override
    public void onDestroy() {
        try {
            PubLancement.detruit(this);
        } catch (Throwable e) {}
        super.onDestroy();
    }
}
