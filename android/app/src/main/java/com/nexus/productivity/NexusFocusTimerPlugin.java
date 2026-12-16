package com.nexus.productivity;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name = "NexusFocusTimer")
public class NexusFocusTimerPlugin extends Plugin {

    private static WeakReference<NexusFocusTimerPlugin> activePluginRef = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activePluginRef = new WeakReference<>(this);
    }

    public static void emitStateChanged(Context context) {
        NexusFocusTimerPlugin instance = activePluginRef.get();
        if (instance == null || context == null) return;
        JSObject payload = readStateSnapshot(context);
        instance.notifyListeners("timerStateChanged", payload);
    }

    private static JSObject readStateSnapshot(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(
            NexusFocusTimerService.PREFS_NAME,
            Context.MODE_PRIVATE
        );

        boolean isRunning = prefs.getBoolean(NexusFocusTimerService.KEY_IS_RUNNING, false);
        boolean isPaused = prefs.getBoolean(NexusFocusTimerService.KEY_IS_PAUSED, false);
        boolean isAlarmRinging = prefs.getBoolean(NexusFocusTimerService.KEY_IS_ALARM_RINGING, false);
        String mode = prefs.getString(NexusFocusTimerService.KEY_MODE, "focus");
        String preset = prefs.getString(NexusFocusTimerService.KEY_PRESET, "pomodoro");
        String targetLabel = prefs.getString(NexusFocusTimerService.KEY_TARGET_LABEL, "");
        int focusMinutes = prefs.getInt(NexusFocusTimerService.KEY_FOCUS_MINUTES, 25);
        int shortBreakMinutes = prefs.getInt(NexusFocusTimerService.KEY_SHORT_BREAK_MINUTES, 5);
        int longBreakMinutes = prefs.getInt(NexusFocusTimerService.KEY_LONG_BREAK_MINUTES, 15);
        int remainingSeconds = prefs.getInt(NexusFocusTimerService.KEY_REMAINING_SECONDS, focusMinutes * 60);
        long targetEndMs = prefs.getLong(NexusFocusTimerService.KEY_TARGET_END_MS, 0L);
        int completedCycles = prefs.getInt(NexusFocusTimerService.KEY_COMPLETED_CYCLES, 0);
        boolean autoBreak = prefs.getBoolean(NexusFocusTimerService.KEY_AUTO_BREAK, false);
        boolean soundEnabled = prefs.getBoolean(NexusFocusTimerService.KEY_SOUND_ENABLED, true);
        String alarmSound = prefs.getString(NexusFocusTimerService.KEY_ALARM_SOUND, "chime");
        long lastCompletedEndMs = prefs.getLong(NexusFocusTimerService.KEY_LAST_COMPLETED_END_MS, 0L);
        String alarmMode = prefs.getString(NexusFocusTimerService.KEY_ALARM_MODE, "focus");
        String alarmTitle = prefs.getString(NexusFocusTimerService.KEY_ALARM_TITLE, "");
        String alarmBody = prefs.getString(NexusFocusTimerService.KEY_ALARM_BODY, "");
        long pendingCompletionEndMs = prefs.getLong(NexusFocusTimerService.KEY_PENDING_COMPLETION_END_MS, 0L);
        String pendingCompletionMode = prefs.getString(NexusFocusTimerService.KEY_PENDING_COMPLETION_MODE, "focus");
        int pendingCompletionMinutes = prefs.getInt(NexusFocusTimerService.KEY_PENDING_COMPLETION_MINUTES, focusMinutes);

        if (isRunning && targetEndMs > 0L) {
            remainingSeconds = (int) Math.max(0L, (long) Math.ceil((targetEndMs - System.currentTimeMillis()) / 1000.0));
        }

        JSObject ret = new JSObject();
        ret.put("hasNativeSession", isRunning || isPaused || isAlarmRinging || pendingCompletionEndMs > 0L);
        ret.put("isRunning", isRunning);
        ret.put("isPaused", isPaused);
        ret.put("isAlarmRinging", isAlarmRinging);
        ret.put("mode", mode);
        ret.put("preset", preset);
        ret.put("targetLabel", targetLabel);
        ret.put("focusMinutes", focusMinutes);
        ret.put("shortBreakMinutes", shortBreakMinutes);
        ret.put("longBreakMinutes", longBreakMinutes);
        ret.put("remainingSeconds", remainingSeconds);
        ret.put("targetEndMs", targetEndMs);
        ret.put("completedFocusCycles", completedCycles);
        ret.put("autoBreak", autoBreak);
        ret.put("soundEnabled", soundEnabled);
        ret.put("alarmSound", alarmSound);
        ret.put("lastCompletedEndMs", lastCompletedEndMs);
        ret.put("alarmMode", alarmMode);
        ret.put("alarmTitle", alarmTitle);
        ret.put("alarmBody", alarmBody);
        ret.put("pendingCompletionEndMs", pendingCompletionEndMs);
        ret.put("pendingCompletionMode", pendingCompletionMode);
        ret.put("pendingCompletionMinutes", pendingCompletionMinutes);
        return ret;
    }

    private boolean dispatchForegroundAction(Intent intent) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void dispatchIfServiceActiveOrForeground(Intent intent) {
        dispatchForegroundAction(intent);
    }

    @PluginMethod
    public void startTimer(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, NexusFocusTimerService.class);
        intent.setAction(NexusFocusTimerService.ACTION_START);
        intent.putExtra(NexusFocusTimerService.EXTRA_MODE, call.getString("mode", "focus"));
        intent.putExtra(NexusFocusTimerService.EXTRA_PRESET, call.getString("preset", "pomodoro"));
        intent.putExtra(NexusFocusTimerService.EXTRA_TARGET_LABEL, call.getString("targetLabel", ""));
        intent.putExtra(NexusFocusTimerService.EXTRA_FOCUS_MINUTES, call.getInt("focusMinutes", 25));
        intent.putExtra(NexusFocusTimerService.EXTRA_SHORT_BREAK_MINUTES, call.getInt("shortBreakMinutes", 5));
        intent.putExtra(NexusFocusTimerService.EXTRA_LONG_BREAK_MINUTES, call.getInt("longBreakMinutes", 15));
        intent.putExtra(NexusFocusTimerService.EXTRA_REMAINING_SECONDS, call.getInt("remainingSeconds", 25 * 60));

        Double targetEndDouble = call.getDouble("targetEndMs");
        long targetEndMs = targetEndDouble != null ? targetEndDouble.longValue() : (System.currentTimeMillis() + 25L * 60L * 1000L);
        intent.putExtra(NexusFocusTimerService.EXTRA_TARGET_END_MS, targetEndMs);

        intent.putExtra(NexusFocusTimerService.EXTRA_COMPLETED_CYCLES, call.getInt("completedFocusCycles", 0));
        intent.putExtra(NexusFocusTimerService.EXTRA_AUTO_BREAK, Boolean.TRUE.equals(call.getBoolean("autoBreak", false)));
        intent.putExtra(NexusFocusTimerService.EXTRA_SOUND_ENABLED, !Boolean.FALSE.equals(call.getBoolean("soundEnabled", true)));
        intent.putExtra(NexusFocusTimerService.EXTRA_ALARM_SOUND, call.getString("alarmSound", "chime"));

        boolean started = dispatchForegroundAction(intent);
        JSObject ret = new JSObject();
        ret.put("started", started);
        call.resolve(ret);
    }

    @PluginMethod
    public void pauseTimer(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(NexusFocusTimerService.PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(NexusFocusTimerService.KEY_IS_RUNNING, false)) {
            JSObject ret = new JSObject();
            ret.put("paused", false);
            call.resolve(ret);
            return;
        }
        Intent intent = new Intent(ctx, NexusFocusTimerService.class);
        intent.setAction(NexusFocusTimerService.ACTION_PAUSE);
        dispatchIfServiceActiveOrForeground(intent);
        JSObject ret = new JSObject();
        ret.put("paused", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void resetTimer(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(NexusFocusTimerService.PREFS_NAME, Context.MODE_PRIVATE);
        boolean active = prefs.getBoolean(NexusFocusTimerService.KEY_IS_RUNNING, false)
            || prefs.getBoolean(NexusFocusTimerService.KEY_IS_PAUSED, false)
            || prefs.getBoolean(NexusFocusTimerService.KEY_IS_ALARM_RINGING, false);

        prefs.edit()
            .putBoolean(NexusFocusTimerService.KEY_IS_RUNNING, false)
            .putBoolean(NexusFocusTimerService.KEY_IS_PAUSED, false)
            .putBoolean(NexusFocusTimerService.KEY_IS_ALARM_RINGING, false)
            .putLong(NexusFocusTimerService.KEY_TARGET_END_MS, 0L)
            .remove(NexusFocusTimerService.KEY_PENDING_COMPLETION_END_MS)
            .apply();

        if (active) {
            Intent intent = new Intent(ctx, NexusFocusTimerService.class);
            intent.setAction(NexusFocusTimerService.ACTION_RESET);
            dispatchIfServiceActiveOrForeground(intent);
        }

        JSObject ret = new JSObject();
        ret.put("reset", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void dismissAlarm(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(NexusFocusTimerService.PREFS_NAME, Context.MODE_PRIVATE);
        boolean ringing = prefs.getBoolean(NexusFocusTimerService.KEY_IS_ALARM_RINGING, false);
        prefs.edit().putBoolean(NexusFocusTimerService.KEY_IS_ALARM_RINGING, false).apply();

        if (ringing) {
            Intent intent = new Intent(ctx, NexusFocusTimerService.class);
            intent.setAction(NexusFocusTimerService.ACTION_STOP_ALARM);
            dispatchIfServiceActiveOrForeground(intent);
        }

        JSObject ret = new JSObject();
        ret.put("dismissed", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getState(PluginCall call) {
        call.resolve(readStateSnapshot(getContext()));
    }

    @PluginMethod
    public void consumePendingCompletion(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(NexusFocusTimerService.PREFS_NAME, Context.MODE_PRIVATE);
        long pendingEndMs = prefs.getLong(NexusFocusTimerService.KEY_PENDING_COMPLETION_END_MS, 0L);
        String pendingMode = prefs.getString(NexusFocusTimerService.KEY_PENDING_COMPLETION_MODE, "focus");
        int pendingMinutes = prefs.getInt(NexusFocusTimerService.KEY_PENDING_COMPLETION_MINUTES, 25);

        if (pendingEndMs > 0L) {
            prefs.edit().remove(NexusFocusTimerService.KEY_PENDING_COMPLETION_END_MS).apply();
        }

        JSObject ret = new JSObject();
        ret.put("hasPending", pendingEndMs > 0L);
        ret.put("completedEndMs", pendingEndMs);
        ret.put("completedMode", pendingMode);
        ret.put("completedMinutes", pendingMinutes);
        call.resolve(ret);
    }
}
