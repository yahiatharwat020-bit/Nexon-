package com.nexus.productivity;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;

public class NexusFocusTimerService extends Service {

    public static final String PREFS_NAME = "nexus_focus_timer_native";
    public static final String CHANNEL_ONGOING_ID = "nexus_focus_ongoing";
    public static final String CHANNEL_ALARM_ID = "nexus_focus_alarm_v2";
    public static final int NOTIFICATION_ID = 92001;

    public static final String ACTION_START = "com.nexus.productivity.focus.START";
    public static final String ACTION_PAUSE = "com.nexus.productivity.focus.PAUSE";
    public static final String ACTION_RESUME = "com.nexus.productivity.focus.RESUME";
    public static final String ACTION_RESET = "com.nexus.productivity.focus.RESET";
    public static final String ACTION_STOP_ALARM = "com.nexus.productivity.focus.STOP_ALARM";
    public static final String ACTION_TIMER_EXPIRED = "com.nexus.productivity.focus.TIMER_EXPIRED";

    // Extras passed from Capacitor plugin
    public static final String EXTRA_MODE = "mode";
    public static final String EXTRA_PRESET = "preset";
    public static final String EXTRA_TARGET_LABEL = "targetLabel";
    public static final String EXTRA_FOCUS_MINUTES = "focusMinutes";
    public static final String EXTRA_SHORT_BREAK_MINUTES = "shortBreakMinutes";
    public static final String EXTRA_LONG_BREAK_MINUTES = "longBreakMinutes";
    public static final String EXTRA_REMAINING_SECONDS = "remainingSeconds";
    public static final String EXTRA_TARGET_END_MS = "targetEndMs";
    public static final String EXTRA_COMPLETED_CYCLES = "completedFocusCycles";
    public static final String EXTRA_AUTO_BREAK = "autoBreak";
    public static final String EXTRA_SOUND_ENABLED = "soundEnabled";
    public static final String EXTRA_ALARM_SOUND = "alarmSound";

    // SharedPreferences keys (Single Source of Truth natively)
    public static final String KEY_IS_RUNNING = "is_running";
    public static final String KEY_IS_PAUSED = "is_paused";
    public static final String KEY_IS_ALARM_RINGING = "is_alarm_ringing";
    public static final String KEY_MODE = "mode";
    public static final String KEY_PRESET = "preset";
    public static final String KEY_TARGET_LABEL = "target_label";
    public static final String KEY_FOCUS_MINUTES = "focus_minutes";
    public static final String KEY_SHORT_BREAK_MINUTES = "short_break_minutes";
    public static final String KEY_LONG_BREAK_MINUTES = "long_break_minutes";
    public static final String KEY_REMAINING_SECONDS = "remaining_seconds";
    public static final String KEY_TARGET_END_MS = "target_end_ms";
    public static final String KEY_COMPLETED_CYCLES = "completed_cycles";
    public static final String KEY_AUTO_BREAK = "auto_break";
    public static final String KEY_SOUND_ENABLED = "sound_enabled";
    public static final String KEY_ALARM_SOUND = "alarm_sound";
    public static final String KEY_LAST_COMPLETED_END_MS = "last_completed_end_ms";
    public static final String KEY_ALARM_MODE = "alarm_mode";
    public static final String KEY_ALARM_TITLE = "alarm_title";
    public static final String KEY_ALARM_BODY = "alarm_body";

    // Pending completion record for React Sync (never lost even if app was killed)
    public static final String KEY_PENDING_COMPLETION_END_MS = "pending_completion_end_ms";
    public static final String KEY_PENDING_COMPLETION_MODE = "pending_completion_mode";
    public static final String KEY_PENDING_COMPLETION_MINUTES = "pending_completion_minutes";

    private static final int BRAND_COLOR = Color.parseColor("#641F35");
    private static final int SAMPLE_RATE = 22050;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable expireCheckRunnable = new Runnable() {
        @Override
        public void run() {
            handleTimerExpiredIfDue();
        }
    };

    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private boolean hasAudioFocus = false;
    private AudioTrack alarmTrack;
    private Ringtone fallbackRingtone;
    private boolean foregroundStarted = false;

    private final AudioManager.OnAudioFocusChangeListener audioFocusListener = new AudioManager.OnAudioFocusChangeListener() {
        @Override
        public void onAudioFocusChange(int focusChange) {
            if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
                stopAlarmPlaybackAndFocus();
            } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                stopAlarmAudioOnly();
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        ensureChannels(this);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel ongoing = new NotificationChannel(
            CHANNEL_ONGOING_ID,
            "NEXUS Active Focus Timer",
            NotificationManager.IMPORTANCE_LOW
        );
        ongoing.setDescription("Live countdown notification while a focus or break session is active");
        ongoing.setSound(null, null);
        ongoing.enableVibration(false);
        ongoing.setShowBadge(false);
        nm.createNotificationChannel(ongoing);

        NotificationChannel alarm = new NotificationChannel(
            CHANNEL_ALARM_ID,
            "NEXUS Timer Alarm",
            NotificationManager.IMPORTANCE_HIGH
        );
        alarm.setDescription("Alert when a focus or break timer completes");
        alarm.setSound(null, null);
        alarm.enableLights(true);
        alarm.setLightColor(BRAND_COLOR);
        alarm.enableVibration(true);
        alarm.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alarm);
    }

    private SharedPreferences getPrefs() {
        return getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureChannels(this);
        String action = intent != null ? intent.getAction() : null;
        SharedPreferences prefs = getPrefs();

        if (ACTION_START.equals(action) && intent != null) {
            stopAlarmPlaybackAndFocus();

            String mode = safeStr(intent.getStringExtra(EXTRA_MODE), "focus");
            String preset = safeStr(intent.getStringExtra(EXTRA_PRESET), "pomodoro");
            String targetLabel = safeStr(intent.getStringExtra(EXTRA_TARGET_LABEL), "");
            int focusMinutes = Math.max(1, intent.getIntExtra(EXTRA_FOCUS_MINUTES, 25));
            int shortBreakMinutes = Math.max(1, intent.getIntExtra(EXTRA_SHORT_BREAK_MINUTES, 5));
            int longBreakMinutes = Math.max(5, intent.getIntExtra(EXTRA_LONG_BREAK_MINUTES, 15));
            int remainingSeconds = Math.max(1, intent.getIntExtra(EXTRA_REMAINING_SECONDS, focusMinutes * 60));
            long targetEndMs = intent.getLongExtra(EXTRA_TARGET_END_MS, System.currentTimeMillis() + remainingSeconds * 1000L);
            int completedCycles = Math.max(0, intent.getIntExtra(EXTRA_COMPLETED_CYCLES, 0));
            boolean autoBreak = intent.getBooleanExtra(EXTRA_AUTO_BREAK, false);
            boolean soundEnabled = intent.getBooleanExtra(EXTRA_SOUND_ENABLED, true);
            String alarmSound = safeStr(intent.getStringExtra(EXTRA_ALARM_SOUND), "chime");

            long prevTargetEndMs = prefs.getLong(KEY_TARGET_END_MS, 0L);
            SharedPreferences.Editor editor = prefs.edit()
                .putBoolean(KEY_IS_RUNNING, true)
                .putBoolean(KEY_IS_PAUSED, false)
                .putBoolean(KEY_IS_ALARM_RINGING, false)
                .putString(KEY_MODE, mode)
                .putString(KEY_PRESET, preset)
                .putString(KEY_TARGET_LABEL, targetLabel)
                .putInt(KEY_FOCUS_MINUTES, focusMinutes)
                .putInt(KEY_SHORT_BREAK_MINUTES, shortBreakMinutes)
                .putInt(KEY_LONG_BREAK_MINUTES, longBreakMinutes)
                .putInt(KEY_REMAINING_SECONDS, remainingSeconds)
                .putLong(KEY_TARGET_END_MS, targetEndMs)
                .putInt(KEY_COMPLETED_CYCLES, completedCycles)
                .putBoolean(KEY_AUTO_BREAK, autoBreak)
                .putBoolean(KEY_SOUND_ENABLED, soundEnabled)
                .putString(KEY_ALARM_SOUND, alarmSound);

            if (prevTargetEndMs != targetEndMs) {
                editor
                    .remove(KEY_PENDING_COMPLETION_END_MS)
                    .remove(KEY_PENDING_COMPLETION_MODE)
                    .remove(KEY_PENDING_COMPLETION_MINUTES);
            }
            editor.apply();

            scheduleExactExpiration(targetEndMs);
            enterForegroundWithNotification(buildOngoingNotification(prefs));
            NexusFocusTimerPlugin.emitStateChanged(this);
            return START_STICKY;
        }

        if (ACTION_PAUSE.equals(action)) {
            stopAlarmPlaybackAndFocus();
            cancelScheduledExpiration();

            boolean wasRunning = prefs.getBoolean(KEY_IS_RUNNING, false);
            long targetEndMs = prefs.getLong(KEY_TARGET_END_MS, 0L);
            if (wasRunning && targetEndMs > 0L && targetEndMs <= System.currentTimeMillis()) {
                enterForegroundWithNotification(buildOngoingNotification(prefs));
                handleTimerExpiredIfDue();
                return START_STICKY;
            }

            int remaining = prefs.getInt(KEY_REMAINING_SECONDS, 25 * 60);
            if (wasRunning && targetEndMs > 0L) {
                remaining = (int) Math.max(1L, (long) Math.ceil((targetEndMs - System.currentTimeMillis()) / 1000.0));
            }

            prefs.edit()
                .putBoolean(KEY_IS_RUNNING, false)
                .putBoolean(KEY_IS_PAUSED, true)
                .putBoolean(KEY_IS_ALARM_RINGING, false)
                .putInt(KEY_REMAINING_SECONDS, remaining)
                .putLong(KEY_TARGET_END_MS, 0L)
                .apply();

            enterForegroundWithNotification(buildOngoingNotification(prefs));
            NexusFocusTimerPlugin.emitStateChanged(this);
            return START_STICKY;
        }

        if (ACTION_RESUME.equals(action)) {
            stopAlarmPlaybackAndFocus();

            String mode = prefs.getString(KEY_MODE, "focus");
            int phaseDurationSecs = getPhaseDurationMinutes(prefs, mode) * 60;
            int remaining = prefs.getInt(KEY_REMAINING_SECONDS, phaseDurationSecs);
            if (remaining <= 0) remaining = phaseDurationSecs;
            long targetEndMs = System.currentTimeMillis() + remaining * 1000L;

            prefs.edit()
                .putBoolean(KEY_IS_RUNNING, true)
                .putBoolean(KEY_IS_PAUSED, false)
                .putBoolean(KEY_IS_ALARM_RINGING, false)
                .putInt(KEY_REMAINING_SECONDS, remaining)
                .putLong(KEY_TARGET_END_MS, targetEndMs)
                .apply();

            scheduleExactExpiration(targetEndMs);
            enterForegroundWithNotification(buildOngoingNotification(prefs));
            NexusFocusTimerPlugin.emitStateChanged(this);
            return START_STICKY;
        }

        if (ACTION_TIMER_EXPIRED.equals(action)) {
            // Ensure startForeground is invoked immediately on AlarmManager foreground wake-up
            enterForegroundWithNotification(buildOngoingNotification(prefs));
            handleTimerExpiredIfDue();
            if (!prefs.getBoolean(KEY_IS_RUNNING, false)
                && !prefs.getBoolean(KEY_IS_PAUSED, false)
                && !prefs.getBoolean(KEY_IS_ALARM_RINGING, false)) {
                stopServiceAndNotification();
                return START_NOT_STICKY;
            }
            return START_STICKY;
        }

        if (ACTION_STOP_ALARM.equals(action)) {
            stopAlarmPlaybackAndFocus();
            boolean stillRunning = prefs.getBoolean(KEY_IS_RUNNING, false);
            prefs.edit()
                .putBoolean(KEY_IS_ALARM_RINGING, false)
                .apply();

            if (stillRunning) {
                enterForegroundWithNotification(buildOngoingNotification(prefs));
                NexusFocusTimerPlugin.emitStateChanged(this);
                return START_STICKY;
            }

            if (!foregroundStarted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                enterForegroundWithNotification(buildOngoingNotification(prefs));
            }
            stopServiceAndNotification();
            NexusFocusTimerPlugin.emitStateChanged(this);
            return START_NOT_STICKY;
        }

        if (ACTION_RESET.equals(action)) {
            stopAlarmPlaybackAndFocus();
            cancelScheduledExpiration();

            String mode = prefs.getString(KEY_MODE, "focus");
            int resetSeconds = getPhaseDurationMinutes(prefs, mode) * 60;
            prefs.edit()
                .putBoolean(KEY_IS_RUNNING, false)
                .putBoolean(KEY_IS_PAUSED, false)
                .putBoolean(KEY_IS_ALARM_RINGING, false)
                .putInt(KEY_REMAINING_SECONDS, resetSeconds)
                .putLong(KEY_TARGET_END_MS, 0L)
                .apply();

            if (!foregroundStarted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                enterForegroundWithNotification(buildOngoingNotification(prefs));
            }
            stopServiceAndNotification();
            NexusFocusTimerPlugin.emitStateChanged(this);
            return START_NOT_STICKY;
        }

        // Process restart recovery (START_STICKY with null intent)
        boolean isRunning = prefs.getBoolean(KEY_IS_RUNNING, false);
        boolean isPaused = prefs.getBoolean(KEY_IS_PAUSED, false);
        boolean isRinging = prefs.getBoolean(KEY_IS_ALARM_RINGING, false);

        if (isRinging) {
            enterForegroundWithNotification(buildAlarmNotification(prefs));
            return START_STICKY;
        }
        if (isRunning) {
            long targetEndMs = prefs.getLong(KEY_TARGET_END_MS, 0L);
            if (targetEndMs > System.currentTimeMillis()) {
                scheduleExactExpiration(targetEndMs);
                enterForegroundWithNotification(buildOngoingNotification(prefs));
                return START_STICKY;
            } else {
                enterForegroundWithNotification(buildOngoingNotification(prefs));
                handleTimerExpiredIfDue();
                return START_STICKY;
            }
        }
        if (isPaused) {
            enterForegroundWithNotification(buildOngoingNotification(prefs));
            return START_STICKY;
        }

        stopServiceAndNotification();
        return START_NOT_STICKY;
    }

    private void handleTimerExpiredIfDue() {
        SharedPreferences prefs = getPrefs();
        boolean isRunning = prefs.getBoolean(KEY_IS_RUNNING, false);
        long targetEndMs = prefs.getLong(KEY_TARGET_END_MS, 0L);
        long lastCompletedEndMs = prefs.getLong(KEY_LAST_COMPLETED_END_MS, 0L);

        if (!isRunning || targetEndMs <= 0L || lastCompletedEndMs == targetEndMs) {
            return;
        }

        long now = System.currentTimeMillis();
        if (now < targetEndMs - 250L) {
            scheduleExactExpiration(targetEndMs);
            return;
        }

        PowerManager.WakeLock wakeLock = null;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nexus:focus_alarm_wake");
                wakeLock.acquire(5000L);
            }
        } catch (Exception ignored) {
        }

        try {
            cancelScheduledExpiration();

            String completedMode = prefs.getString(KEY_MODE, "focus");
            int focusMinutes = Math.max(1, prefs.getInt(KEY_FOCUS_MINUTES, 25));
            int shortBreakMinutes = Math.max(1, prefs.getInt(KEY_SHORT_BREAK_MINUTES, 5));
            int longBreakMinutes = Math.max(5, prefs.getInt(KEY_LONG_BREAK_MINUTES, 15));
            int completedCycles = Math.max(0, prefs.getInt(KEY_COMPLETED_CYCLES, 0));
            boolean autoBreak = prefs.getBoolean(KEY_AUTO_BREAK, false);
            boolean soundEnabled = prefs.getBoolean(KEY_SOUND_ENABLED, true);
            String alarmSound = prefs.getString(KEY_ALARM_SOUND, "chime");

            int nextCycles = completedCycles;
            String nextMode;
            if ("focus".equals(completedMode)) {
                nextCycles += 1;
                nextMode = (nextCycles % 4 == 0) ? "long_break" : "short_break";
            } else {
                nextMode = "focus";
            }

            int nextDurationMinutes = "focus".equals(nextMode)
                ? focusMinutes
                : ("long_break".equals(nextMode) ? longBreakMinutes : shortBreakMinutes);
            int nextSeconds = nextDurationMinutes * 60;
            boolean shouldAutoRunBreak = autoBreak && !"focus".equals(nextMode);
            long nextTargetEndMs = shouldAutoRunBreak ? (now + nextSeconds * 1000L) : 0L;

            String alarmTitle = "focus".equals(completedMode)
                ? "Focus Session Completed!"
                : "Break Time Is Over!";
            String alarmBody;
            if (soundEnabled) {
                alarmBody = "focus".equals(completedMode)
                    ? "Great work! Tap Stop Alarm to dismiss."
                    : "Your break has ended. Ready for another session?";
            } else {
                alarmBody = "focus".equals(completedMode)
                    ? "Great work! Tap Dismiss to close."
                    : "Your break has ended. Tap Dismiss to close.";
            }

            int completedDurationMin = getPhaseDurationMinutes(prefs, completedMode);

            prefs.edit()
                .putBoolean(KEY_IS_RUNNING, shouldAutoRunBreak)
                .putBoolean(KEY_IS_PAUSED, false)
                .putBoolean(KEY_IS_ALARM_RINGING, true)
                .putString(KEY_MODE, nextMode)
                .putInt(KEY_REMAINING_SECONDS, nextSeconds)
                .putLong(KEY_TARGET_END_MS, nextTargetEndMs)
                .putInt(KEY_COMPLETED_CYCLES, nextCycles)
                .putLong(KEY_LAST_COMPLETED_END_MS, targetEndMs)
                .putString(KEY_ALARM_MODE, completedMode)
                .putString(KEY_ALARM_TITLE, alarmTitle)
                .putString(KEY_ALARM_BODY, alarmBody)
                .putLong(KEY_PENDING_COMPLETION_END_MS, targetEndMs)
                .putString(KEY_PENDING_COMPLETION_MODE, completedMode)
                .putInt(KEY_PENDING_COMPLETION_MINUTES, completedDurationMin)
                .apply();

            if (shouldAutoRunBreak && nextTargetEndMs > 0L) {
                scheduleExactExpiration(nextTargetEndMs);
            }

            enterForegroundWithNotification(buildAlarmNotification(prefs));

            if (soundEnabled) {
                startAlarmPlaybackWithAudioFocus(alarmSound);
            }

            NexusFocusTimerPlugin.emitStateChanged(this);
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Exception ignored) {
                }
            }
        }
    }

    private void scheduleExactExpiration(long targetEndMs) {
        handler.removeCallbacks(expireCheckRunnable);
        long delayMs = Math.max(0L, targetEndMs - System.currentTimeMillis());
        handler.postDelayed(expireCheckRunnable, delayMs);

        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildExpirePendingIntent();

        try {
            boolean canExact = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                canExact = am.canScheduleExactAlarms();
            }
            if (canExact) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, targetEndMs, pi);
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, targetEndMs, pi);
                }
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, targetEndMs, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, targetEndMs, pi);
                }
            }
        } catch (SecurityException se) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, targetEndMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, targetEndMs, pi);
            }
        } catch (Exception ignored) {
        }
    }

    private void cancelScheduledExpiration() {
        handler.removeCallbacks(expireCheckRunnable);
        AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            try {
                am.cancel(buildExpirePendingIntent());
            } catch (Exception ignored) {
            }
        }
    }

    private PendingIntent buildExpirePendingIntent() {
        Intent intent = new Intent(this, NexusFocusTimerService.class);
        intent.setAction(ACTION_TIMER_EXPIRED);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return PendingIntent.getForegroundService(this, 92010, intent, flags);
        }
        return PendingIntent.getService(this, 92010, intent, flags);
    }

    private PendingIntent buildServiceActionPendingIntent(String action, int requestCode) {
        Intent intent = new Intent(this, NexusFocusTimerService.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return PendingIntent.getForegroundService(this, requestCode, intent, flags);
        }
        return PendingIntent.getService(this, requestCode, intent, flags);
    }

    private PendingIntent buildOpenFocusPendingIntent() {
        Intent intent = new Intent(this, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("nexus://widget/open_focus/"));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(NexusWidgetHelper.EXTRA_ACTION, "open_focus");
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(this, 92020, intent, flags);
    }

    private Notification buildOngoingNotification(SharedPreferences prefs) {
        String mode = prefs.getString(KEY_MODE, "focus");
        String targetLabel = prefs.getString(KEY_TARGET_LABEL, "");
        boolean isPaused = prefs.getBoolean(KEY_IS_PAUSED, false);
        long targetEndMs = prefs.getLong(KEY_TARGET_END_MS, 0L);
        int remainingSecs = prefs.getInt(KEY_REMAINING_SECONDS, 25 * 60);

        String modeLabel = getModeDisplayName(mode);
        String title = isPaused
            ? "NEXUS · " + modeLabel + " (Paused)"
            : "NEXUS · " + modeLabel;

        String body;
        if (isPaused) {
            body = formatClock(remainingSecs) + " remaining"
                + (targetLabel != null && !targetLabel.isEmpty() ? " · " + targetLabel : "");
        } else {
            body = (targetLabel != null && !targetLabel.isEmpty())
                ? targetLabel
                : "Focus timer running in background";
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ONGOING_ID)
            .setSmallIcon(R.drawable.ic_nexus_timer)
            .setColor(BRAND_COLOR)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(buildOpenFocusPendingIntent())
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE);

        if (!isPaused && targetEndMs > 0L) {
            builder.setWhen(targetEndMs);
            builder.setShowWhen(true);
            builder.setUsesChronometer(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                builder.setChronometerCountDown(true);
            }
        } else {
            builder.setShowWhen(false);
            builder.setUsesChronometer(false);
        }

        if (isPaused) {
            builder.addAction(
                0,
                "Resume",
                buildServiceActionPendingIntent(ACTION_RESUME, 92031)
            );
        } else {
            builder.addAction(
                0,
                "Pause",
                buildServiceActionPendingIntent(ACTION_PAUSE, 92032)
            );
        }
        builder.addAction(
            0,
            "Reset",
            buildServiceActionPendingIntent(ACTION_RESET, 92033)
        );

        return builder.build();
    }

    private Notification buildAlarmNotification(SharedPreferences prefs) {
        String title = prefs.getString(KEY_ALARM_TITLE, "Focus Session Completed!");
        String body = prefs.getString(KEY_ALARM_BODY, "Great work! Tap Stop Alarm to dismiss.");
        boolean soundEnabled = prefs.getBoolean(KEY_SOUND_ENABLED, true);
        PendingIntent stopPi = buildServiceActionPendingIntent(ACTION_STOP_ALARM, 92034);

        return new NotificationCompat.Builder(this, CHANNEL_ALARM_ID)
            .setSmallIcon(R.drawable.ic_nexus_timer)
            .setColor(BRAND_COLOR)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(buildOpenFocusPendingIntent())
            .setDeleteIntent(stopPi)
            .addAction(0, soundEnabled ? "Stop Alarm" : "Dismiss", stopPi)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    private void enterForegroundWithNotification(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        foregroundStarted = true;
    }

    private void stopServiceAndNotification() {
        if (foregroundStarted) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            foregroundStarted = false;
        }
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIFICATION_ID);
        }
        stopSelf();
    }

    private void startAlarmPlaybackWithAudioFocus(String alarmSound) {
        stopAlarmPlaybackAndFocus();

        if (isVoiceCallActive()) {
            // Do not blare alarm audio during an active voice/VoIP call; keep high-priority notification & vibration.
            return;
        }

        requestAlarmAudioFocus();

        try {
            short[] pcm = synthesizeAlarmPcm(alarmSound);
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

            AudioFormat format = new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(SAMPLE_RATE)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build();

            AudioTrack track = new AudioTrack.Builder()
                .setAudioAttributes(attrs)
                .setAudioFormat(format)
                .setBufferSizeInBytes(pcm.length * 2)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build();

            int written = track.write(pcm, 0, pcm.length);
            if (written > 0) {
                track.setLoopPoints(0, pcm.length, -1);
                track.play();
                alarmTrack = track;
                return;
            }
            track.release();
        } catch (Exception ignored) {
        }

        // Graceful fallback to system alarm/notification ringtone if AudioTrack fails
        try {
            Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alarmUri == null) {
                alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            if (alarmUri != null) {
                Ringtone ring = RingtoneManager.getRingtone(getApplicationContext(), alarmUri);
                if (ring != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        ring.setLooping(true);
                    }
                    ring.setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    );
                    ring.play();
                    fallbackRingtone = ring;
                }
            }
        } catch (Exception ignored) {
        }
    }

    private boolean isVoiceCallActive() {
        if (audioManager == null) return false;
        try {
            int mode = audioManager.getMode();
            return mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean requestAlarmAudioFocus() {
        if (audioManager == null) return false;
        try {
            int result;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setWillPauseWhenDucked(false)
                    .setOnAudioFocusChangeListener(audioFocusListener, handler)
                    .build();
                result = audioManager.requestAudioFocus(audioFocusRequest);
            } else {
                result = audioManager.requestAudioFocus(
                    audioFocusListener,
                    AudioManager.STREAM_ALARM,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
            }
            hasAudioFocus = (result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
            return hasAudioFocus;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void abandonAlarmAudioFocus() {
        if (audioManager == null || !hasAudioFocus) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
                audioFocusRequest = null;
            } else {
                audioManager.abandonAudioFocus(audioFocusListener);
            }
        } catch (Exception ignored) {
        } finally {
            hasAudioFocus = false;
        }
    }

    private void stopAlarmAudioOnly() {
        if (alarmTrack != null) {
            try {
                alarmTrack.pause();
                alarmTrack.flush();
                alarmTrack.stop();
            } catch (Exception ignored) {
            }
            try {
                alarmTrack.release();
            } catch (Exception ignored) {
            }
            alarmTrack = null;
        }
        if (fallbackRingtone != null) {
            try {
                if (fallbackRingtone.isPlaying()) {
                    fallbackRingtone.stop();
                }
            } catch (Exception ignored) {
            }
            fallbackRingtone = null;
        }
    }

    private void stopAlarmPlaybackAndFocus() {
        stopAlarmAudioOnly();
        abandonAlarmAudioFocus();
    }

    /**
     * Synthesizes a 2.4-second loop matching NEXUS's Web Audio tones ('chime', 'bell', 'pulse').
     */
    private short[] synthesizeAlarmPcm(String soundId) {
        int totalSamples = (int) (SAMPLE_RATE * 2.4);
        double[] mix = new double[totalSamples];

        if ("bell".equals(soundId)) {
            addTone(mix, 659.25, 0.00, 1.35, 0.42, false);
            addTone(mix, 1318.51, 0.00, 0.80, 0.14, true);
            addTone(mix, 659.25, 0.65, 1.25, 0.36, false);
        } else if ("pulse".equals(soundId)) {
            addTone(mix, 880.0, 0.00, 0.22, 0.38, true);
            addTone(mix, 880.0, 0.28, 0.22, 0.38, true);
            addTone(mix, 1046.5, 0.58, 0.48, 0.42, false);
        } else {
            double[] notes = { 523.25, 659.25, 783.99, 1046.5 };
            for (int i = 0; i < notes.length; i++) {
                addTone(mix, notes[i], i * 0.13, 0.95, 0.32, false);
            }
        }

        short[] out = new short[totalSamples];
        for (int i = 0; i < totalSamples; i++) {
            double clamped = Math.max(-0.95, Math.min(0.95, mix[i]));
            out[i] = (short) (clamped * Short.MAX_VALUE);
        }
        return out;
    }

    private void addTone(
        double[] buf,
        double freq,
        double startSec,
        double durSec,
        double peakAmp,
        boolean brightHarmonic
    ) {
        int startIdx = Math.max(0, (int) (startSec * SAMPLE_RATE));
        int count = Math.min(buf.length - startIdx, (int) (durSec * SAMPLE_RATE));
        int attackSamples = Math.max(1, (int) (0.022 * SAMPLE_RATE));

        for (int i = 0; i < count; i++) {
            double t = i / (double) SAMPLE_RATE;
            double env = i < attackSamples
                ? (i / (double) attackSamples)
                : Math.exp(-4.2 * (t - 0.022) / Math.max(0.1, durSec));
            double phase = 2.0 * Math.PI * freq * t;
            double sample = Math.sin(phase);
            if (brightHarmonic) {
                sample = 0.78 * sample + 0.22 * Math.sin(phase * 3.0) / 3.0;
            }
            buf[startIdx + i] += peakAmp * env * sample;
        }
    }

    private static int getPhaseDurationMinutes(SharedPreferences prefs, String mode) {
        if ("long_break".equals(mode)) return Math.max(5, prefs.getInt(KEY_LONG_BREAK_MINUTES, 15));
        if ("short_break".equals(mode) || "break".equals(mode)) {
            return Math.max(1, prefs.getInt(KEY_SHORT_BREAK_MINUTES, 5));
        }
        return Math.max(1, prefs.getInt(KEY_FOCUS_MINUTES, 25));
    }

    private static String getModeDisplayName(String mode) {
        if ("long_break".equals(mode)) return "Long Break";
        if ("short_break".equals(mode) || "break".equals(mode)) return "Short Break";
        return "Focus Session";
    }

    private static String formatClock(int totalSeconds) {
        int safe = Math.max(0, totalSeconds);
        int mins = safe / 60;
        int secs = safe % 60;
        return String.format(java.util.Locale.US, "%02d:%02d", mins, secs);
    }

    private static String safeStr(String value, String fallback) {
        return value != null ? value : fallback;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(expireCheckRunnable);
        stopAlarmPlaybackAndFocus();
        super.onDestroy();
    }
}
