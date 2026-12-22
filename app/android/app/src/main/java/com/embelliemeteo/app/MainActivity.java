package com.embelliemeteo.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(EmbelliePlugin.class);
        // pub d'ouverture : demandée dès maintenant, pendant que le site se charge (PubLancement) ; toute erreur est sans effet
        try {
            PubLancement.demarre(this, savedInstanceState);
        } catch (Throwable e) {}
        super.onCreate(savedInstanceState);
        try {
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
