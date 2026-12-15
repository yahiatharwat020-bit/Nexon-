package com.nexus.productivity;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "DeepFocus")
public class DeepFocusPlugin extends Plugin {

    private static final String PREFS_NAME = "nexus_deep_focus_native";
    private static final String KEY_OWNS_DND = "nexus_owns_dnd";
    private static final String KEY_PREVIOUS_FILTER = "previous_filter";
    private static final String KEY_PREEXISTING_DND = "preexisting_dnd";

    private NotificationManager getNotificationManager() {
        return (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private SharedPreferences getPrefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private boolean isPolicyGranted(NotificationManager nm) {
        if (nm == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            return nm.isNotificationPolicyAccessGranted();
        }
        return true;
    }

    private String describeInterruptionFilter(int filter) {
        if (filter == NotificationManager.INTERRUPTION_FILTER_NONE) {
            return "Total silence";
        }
        if (filter == NotificationManager.INTERRUPTION_FILTER_PRIORITY) {
            return "Priority only (Do Not Disturb)";
        }
        if (filter == NotificationManager.INTERRUPTION_FILTER_ALARMS) {
            return "Alarms only";
        }
        if (filter == NotificationManager.INTERRUPTION_FILTER_ALL) {
            return "All notifications allowed";
        }
        return "Unknown";
    }

    private void clearStoredOwnership() {
        getPrefs()
            .edit()
            .putBoolean(KEY_OWNS_DND, false)
            .putBoolean(KEY_PREEXISTING_DND, false)
            .putInt(KEY_PREVIOUS_FILTER, NotificationManager.INTERRUPTION_FILTER_ALL)
            .apply();
    }

    private JSObject buildStatusObject() {
        NotificationManager nm = getNotificationManager();
        SharedPreferences prefs = getPrefs();

        boolean granted = isPolicyGranted(nm);
        int currentFilter = NotificationManager.INTERRUPTION_FILTER_ALL;
        if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            currentFilter = nm.getCurrentInterruptionFilter();
        }

        boolean systemDndActive = currentFilter != NotificationManager.INTERRUPTION_FILTER_ALL;
        boolean ownsDnd = prefs.getBoolean(KEY_OWNS_DND, false);
        boolean preexisting = prefs.getBoolean(KEY_PREEXISTING_DND, false);

        // If user manually turned off DND in Android Settings or revoked policy access,
        // reconcile NEXUS state honestly instead of staying stuck in an outdated active state.
        if (ownsDnd && (!granted || !systemDndActive)) {
            clearStoredOwnership();
            ownsDnd = false;
            preexisting = false;
        }

        JSObject ret = new JSObject();
        ret.put("supported", true);
        ret.put("platform", "android");
        ret.put("permissionGranted", granted);
        ret.put("currentFilter", currentFilter);
        ret.put("filterLabel", describeInterruptionFilter(currentFilter));
        ret.put("systemDndActive", systemDndActive);
        ret.put("nexusDeepFocusActive", ownsDnd);
        ret.put("preexistingDnd", preexisting);
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        return ret;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void openPolicyAccessSettings(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Unable to access Android activity to open settings.");
            return;
        }
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open Notification Policy Access settings: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void enableDeepFocus(PluginCall call) {
        NotificationManager nm = getNotificationManager();
        if (nm == null) {
            call.reject("NotificationManager service is unavailable.");
            return;
        }

        if (!isPolicyGranted(nm)) {
            JSObject ret = buildStatusObject();
            ret.put("activated", false);
            ret.put("permissionRequired", true);
            call.resolve(ret);
            return;
        }

        try {
            SharedPreferences prefs = getPrefs();
            boolean alreadyOwns = prefs.getBoolean(KEY_OWNS_DND, false);
            int currentFilter = nm.getCurrentInterruptionFilter();

            if (alreadyOwns && currentFilter != NotificationManager.INTERRUPTION_FILTER_ALL) {
                JSObject ret = buildStatusObject();
                ret.put("activated", true);
                ret.put("preservedPreexistingDnd", prefs.getBoolean(KEY_PREEXISTING_DND, false));
                call.resolve(ret);
                return;
            }

            if (currentFilter != NotificationManager.INTERRUPTION_FILTER_ALL) {
                // Respect pre-existing Do Not Disturb state: record it without overriding.
                prefs
                    .edit()
                    .putBoolean(KEY_OWNS_DND, true)
                    .putBoolean(KEY_PREEXISTING_DND, true)
                    .putInt(KEY_PREVIOUS_FILTER, currentFilter)
                    .apply();

                JSObject ret = buildStatusObject();
                ret.put("activated", true);
                ret.put("preservedPreexistingDnd", true);
                call.resolve(ret);
                return;
            }

            // System DND was OFF -> store previous filter (ALL) and enable Android Priority DND
            prefs
                .edit()
                .putBoolean(KEY_OWNS_DND, true)
                .putBoolean(KEY_PREEXISTING_DND, false)
                .putInt(KEY_PREVIOUS_FILTER, currentFilter)
                .apply();

            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);

            JSObject ret = buildStatusObject();
            ret.put("activated", true);
            ret.put("preservedPreexistingDnd", false);
            call.resolve(ret);
        } catch (SecurityException secEx) {
            clearStoredOwnership();
            JSObject ret = buildStatusObject();
            ret.put("activated", false);
            ret.put("permissionRequired", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to activate Android Do Not Disturb: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void disableDeepFocus(PluginCall call) {
        NotificationManager nm = getNotificationManager();
        SharedPreferences prefs = getPrefs();
        boolean owns = prefs.getBoolean(KEY_OWNS_DND, false);
        boolean preexisting = prefs.getBoolean(KEY_PREEXISTING_DND, false);
        int previousFilter = prefs.getInt(KEY_PREVIOUS_FILTER, NotificationManager.INTERRUPTION_FILTER_ALL);

        clearStoredOwnership();

        if (nm == null || !isPolicyGranted(nm)) {
            JSObject ret = buildStatusObject();
            ret.put("deactivated", true);
            ret.put("restoredPreviousState", false);
            ret.put("permissionRevoked", true);
            call.resolve(ret);
            return;
        }

        boolean restored = false;
        try {
            if (owns && !preexisting) {
                nm.setInterruptionFilter(previousFilter);
                restored = true;
            }
            JSObject ret = buildStatusObject();
            ret.put("deactivated", true);
            ret.put("restoredPreviousState", restored);
            ret.put("preservedPreexistingDnd", preexisting);
            call.resolve(ret);
        } catch (SecurityException secEx) {
            JSObject ret = buildStatusObject();
            ret.put("deactivated", true);
            ret.put("restoredPreviousState", false);
            ret.put("permissionRevoked", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to restore Android interruption state: " + ex.getMessage());
        }
    }
}
