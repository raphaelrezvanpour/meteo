package com.embelliemeteo.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(EmbelliePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
