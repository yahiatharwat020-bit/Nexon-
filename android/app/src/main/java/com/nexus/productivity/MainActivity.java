package com.nexus.productivity;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeepFocusPlugin.class);
        registerPlugin(NexusWidgetPlugin.class);
        registerPlugin(NexusFocusTimerPlugin.class);
        super.onCreate(savedInstanceState);
        int burgundy = Color.parseColor("#421121");
        getWindow().getDecorView().setBackgroundColor(burgundy);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(burgundy);
        }
        NexusWidgetPlugin.storeLaunchIntent(this, getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        NexusWidgetPlugin.storeLaunchIntent(this, intent);
    }
}
