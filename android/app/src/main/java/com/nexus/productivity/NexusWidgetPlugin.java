package com.nexus.productivity;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name = "NexusWidget")
public class NexusWidgetPlugin extends Plugin {

    private static WeakReference<NexusWidgetPlugin> activePluginRef = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activePluginRef = new WeakReference<>(this);
    }

    public static void storeLaunchIntent(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getStringExtra(NexusWidgetHelper.EXTRA_ACTION);
        String itemId = intent.getStringExtra(NexusWidgetHelper.EXTRA_ITEM_ID);

        if ((action == null || action.isEmpty()) && intent.getData() != null) {
            String scheme = intent.getData().getScheme();
            if ("nexus".equals(scheme) && "widget".equals(intent.getData().getHost())) {
                java.util.List<String> segments = intent.getData().getPathSegments();
                if (segments != null && !segments.isEmpty()) {
                    action = segments.get(0);
                    if (segments.size() > 1) {
                        itemId = segments.get(1);
                    }
                }
            }
        }

        if (action == null || action.isEmpty()) return;

        SharedPreferences sp = context.getSharedPreferences(
            NexusWidgetHelper.PREFS_STORE,
            Context.MODE_PRIVATE
        );
        sp
            .edit()
            .putString(NexusWidgetHelper.KEY_PENDING_ACTION, action)
            .putString(NexusWidgetHelper.KEY_PENDING_ITEM_ID, itemId != null ? itemId : "")
            .apply();

        // Notify JS immediately if the plugin is already loaded (warm/resume launch)
        NexusWidgetPlugin instance = activePluginRef.get();
        if (instance != null) {
            JSObject payload = new JSObject();
            payload.put("action", action);
            payload.put("itemId", itemId != null ? itemId : "");
            instance.notifyListeners("widgetLaunchAction", payload);
        }
    }

    @PluginMethod
    public void syncWidgetSnapshot(PluginCall call) {
        String snapshotJson = call.getString("snapshotJson", "{}");
        String prefsJson = call.getString("prefsJson", "{}");

        Context ctx = getContext();
        SharedPreferences sp = ctx.getSharedPreferences(
            NexusWidgetHelper.PREFS_STORE,
            Context.MODE_PRIVATE
        );
        sp
            .edit()
            .putString(NexusWidgetHelper.KEY_SNAPSHOT_JSON, snapshotJson)
            .putString(NexusWidgetHelper.KEY_PREFS_JSON, prefsJson)
            .apply();

        NexusWidgetHelper.refreshAllWidgets(ctx);

        JSObject ret = new JSObject();
        ret.put("updated", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumeLaunchAction(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences sp = ctx.getSharedPreferences(
            NexusWidgetHelper.PREFS_STORE,
            Context.MODE_PRIVATE
        );
        String action = sp.getString(NexusWidgetHelper.KEY_PENDING_ACTION, "");
        String itemId = sp.getString(NexusWidgetHelper.KEY_PENDING_ITEM_ID, "");

        if (action == null || action.isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("hasAction", false);
            call.resolve(ret);
            return;
        }

        sp
            .edit()
            .remove(NexusWidgetHelper.KEY_PENDING_ACTION)
            .remove(NexusWidgetHelper.KEY_PENDING_ITEM_ID)
            .apply();

        JSObject ret = new JSObject();
        ret.put("hasAction", true);
        ret.put("action", action);
        ret.put("itemId", itemId != null ? itemId : "");
        call.resolve(ret);
    }
}
