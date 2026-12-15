package com.nexus.productivity;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public final class NexusWidgetHelper {

    public static final String PREFS_STORE = "nexus_widget_store";
    public static final String KEY_SNAPSHOT_JSON = "snapshot_json";
    public static final String KEY_PREFS_JSON = "prefs_json";
    public static final String KEY_PENDING_ACTION = "pending_action";
    public static final String KEY_PENDING_ITEM_ID = "pending_item_id";

    public static final String EXTRA_ACTION = "nexus_widget_action";
    public static final String EXTRA_ITEM_ID = "nexus_widget_item_id";

    private NexusWidgetHelper() {}

    static final class Palette {
        final int bg;
        final int surface;
        final int surfaceSubtle;
        final int border;
        final int text;
        final int muted;
        final int accent;
        final int accentContrast;

        Palette(
            String bgHex,
            String surfaceHex,
            String surfaceSubtleHex,
            String borderHex,
            String textHex,
            String mutedHex,
            String accentHex,
            String accentContrastHex
        ) {
            this.bg = Color.parseColor(bgHex);
            this.surface = Color.parseColor(surfaceHex);
            this.surfaceSubtle = Color.parseColor(surfaceSubtleHex);
            this.border = Color.parseColor(borderHex);
            this.text = Color.parseColor(textHex);
            this.muted = Color.parseColor(mutedHex);
            this.accent = Color.parseColor(accentHex);
            this.accentContrast = Color.parseColor(accentContrastHex);
        }
    }

    static final class TaskEntry {
        final String id;
        final String title;
        final String dueDate;
        final String timeLabel;

        TaskEntry(String id, String title, String dueDate, String timeLabel) {
            this.id = id;
            this.title = title;
            this.dueDate = dueDate;
            this.timeLabel = timeLabel;
        }
    }

    static final class AcademicEntry {
        final String id;
        final String title;
        final String typeLabel;
        final String courseLabel;
        final String dueDate;
        final String countdownLabel;

        AcademicEntry(
            String id,
            String title,
            String typeLabel,
            String courseLabel,
            String dueDate,
            String countdownLabel
        ) {
            this.id = id;
            this.title = title;
            this.typeLabel = typeLabel;
            this.courseLabel = courseLabel;
            this.dueDate = dueDate;
            this.countdownLabel = countdownLabel;
        }
    }

    private static Palette resolvePalette(String themeId, String mode) {
        boolean isDark = "dark".equals(mode);
        if ("monochrome".equals(themeId)) {
            return isDark
                ? new Palette("#0E0E10", "#18181B", "#27272A", "#323238", "#F4F4F5", "#A1A1AA", "#F4F4F5", "#111113")
                : new Palette("#F3F4F6", "#FFFFFF", "#E5E7EB", "#D1D5DB", "#111827", "#6B7280", "#18181B", "#FAFAFA");
        }
        if ("forest_sage".equals(themeId)) {
            return isDark
                ? new Palette("#101612", "#17201A", "#222E26", "#2D3C32", "#EFF3EB", "#A1B3A4", "#3E6F55", "#F9FBF7")
                : new Palette("#F3F5EF", "#FCFDF9", "#E4EAD9", "#D6E0CA", "#1E2A22", "#5E6E61", "#234A37", "#F9FBF7");
        }
        if ("midnight_blue".equals(themeId)) {
            return isDark
                ? new Palette("#0E131D", "#151D2B", "#1E293B", "#2A384F", "#F4F6FA", "#9AA8BF", "#2C5282", "#F8FAFC")
                : new Palette("#F2F4F8", "#FCFDFE", "#E4E9F2", "#D5DCE8", "#162033", "#5D6B82", "#1B365D", "#FAFBFD");
        }
        if ("mocha_sand".equals(themeId)) {
            return isDark
                ? new Palette("#17120E", "#211A15", "#2E251E", "#3C3027", "#F5EFE7", "#B5A598", "#7A563E", "#FDFBF7")
                : new Palette("#F5EFE7", "#FDFBF7", "#EAE0D2", "#DFD2C0", "#32251C", "#7B695C", "#5A3E2B", "#FDFBF7");
        }
        // Default: burgundy_ivory
        return isDark
            ? new Palette("#161110", "#1F1816", "#2C221E", "#352925", "#F7F1E8", "#B5A49B", "#641F35", "#FFFDF9")
            : new Palette("#F7F1E8", "#FFFDF9", "#EFE4D6", "#E9D9C7", "#332823", "#88776E", "#641F35", "#FFFDF9");
    }

    private static PendingIntent buildActionIntent(
        Context context,
        String action,
        String itemId,
        int requestCode
    ) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        String safeItem = itemId != null ? itemId : "";
        intent.setData(Uri.parse("nexus://widget/" + action + "/" + Uri.encode(safeItem)));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(EXTRA_ACTION, action);
        if (!safeItem.isEmpty()) {
            intent.putExtra(EXTRA_ITEM_ID, safeItem);
        }
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    private static String computeCountdownLabel(String dueDate, String todayKey, String fallbackLabel) {
        if (dueDate == null || dueDate.isEmpty()) {
            return fallbackLabel != null ? fallbackLabel : "";
        }
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        try {
            Date due = fmt.parse(dueDate);
            Date today = fmt.parse(todayKey);
            if (due != null && today != null) {
                long diffDays = Math.round((due.getTime() - today.getTime()) / 86_400_000.0);
                if (diffDays <= 0) return "Today";
                if (diffDays == 1) return "1 day left";
                return diffDays + " days left";
            }
        } catch (ParseException ignored) {
        }
        return fallbackLabel != null ? fallbackLabel : "";
    }

    private static final class SnapshotState {
        final int completedTasks;
        final int totalTasks;
        final int completionPercent;
        final List<TaskEntry> tasks;
        final AcademicEntry academic;
        final Palette palette;
        final boolean showProgressPct;
        final boolean showNextTask;
        final boolean showAcademicEvent;
        final boolean showQuickActions;
        final String compactDateLabel;
        final String expandedDateLabel;

        SnapshotState(
            int completedTasks,
            int totalTasks,
            int completionPercent,
            List<TaskEntry> tasks,
            AcademicEntry academic,
            Palette palette,
            boolean showProgressPct,
            boolean showNextTask,
            boolean showAcademicEvent,
            boolean showQuickActions,
            String compactDateLabel,
            String expandedDateLabel
        ) {
            this.completedTasks = completedTasks;
            this.totalTasks = totalTasks;
            this.completionPercent = completionPercent;
            this.tasks = tasks;
            this.academic = academic;
            this.palette = palette;
            this.showProgressPct = showProgressPct;
            this.showNextTask = showNextTask;
            this.showAcademicEvent = showAcademicEvent;
            this.showQuickActions = showQuickActions;
            this.compactDateLabel = compactDateLabel;
            this.expandedDateLabel = expandedDateLabel;
        }
    }

    private static SnapshotState loadState(Context context) {
        SharedPreferences sp = context.getSharedPreferences(PREFS_STORE, Context.MODE_PRIVATE);
        String snapshotJson = sp.getString(KEY_SNAPSHOT_JSON, null);
        String prefsJson = sp.getString(KEY_PREFS_JSON, null);

        Date now = new Date();
        String todayKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now);
        String compactDateLabel = new SimpleDateFormat("EEE, MMM d", Locale.US).format(now);
        String expandedDateLabel = new SimpleDateFormat("EEEE, MMM d", Locale.US).format(now);

        boolean showProgressPct = true;
        boolean showNextTask = true;
        boolean showAcademicEvent = true;
        boolean showQuickActions = true;
        String prefThemeId = "follow_app";
        String prefThemeMode = "follow_app";

        if (prefsJson != null && !prefsJson.isEmpty()) {
            try {
                JSONObject p = new JSONObject(prefsJson);
                showProgressPct = p.optBoolean("showProgressPct", true);
                showNextTask = p.optBoolean("showNextTask", true);
                showAcademicEvent = p.optBoolean("showAcademicEvent", true);
                showQuickActions = p.optBoolean("showQuickActions", true);
                prefThemeId = p.optString("themeId", "follow_app");
                prefThemeMode = p.optString("themeMode", "follow_app");
            } catch (Exception ignored) {
            }
        }

        int completed = 0;
        int total = 0;
        int pct = 0;
        String resolvedThemeId = "burgundy_ivory";
        String resolvedMode = "light";
        List<TaskEntry> tasks = new ArrayList<>();
        AcademicEntry academic = null;

        if (snapshotJson != null && !snapshotJson.isEmpty()) {
            try {
                JSONObject s = new JSONObject(snapshotJson);
                String snapshotDate = s.optString("snapshotDate", todayKey);
                resolvedThemeId = s.optString("resolvedThemeId", "burgundy_ivory");
                resolvedMode = s.optString("resolvedThemeMode", "light");

                if (todayKey.equals(snapshotDate)) {
                    completed = s.optInt("completedTasks", 0);
                    total = s.optInt("totalTasks", 0);
                    pct = s.optInt("completionPercent", 0);
                }

                JSONArray taskArr = s.optJSONArray("upcomingTasks");
                if (taskArr != null) {
                    for (int i = 0; i < taskArr.length(); i++) {
                        JSONObject t = taskArr.optJSONObject(i);
                        if (t == null) continue;
                        String dueDate = t.optString("dueDate", "");
                        // Keep future or undated tasks even after midnight rollover
                        if (!dueDate.isEmpty() && dueDate.compareTo(todayKey) < 0) {
                            continue;
                        }
                        String timeLabel = t.optString("timeLabel", "Anytime");
                        if (!todayKey.equals(snapshotDate) && dueDate.equals(todayKey) && timeLabel.startsWith("Tomorrow")) {
                            timeLabel = timeLabel.replace("Tomorrow", "Today");
                        }
                        tasks.add(new TaskEntry(
                            t.optString("id", ""),
                            t.optString("title", "Task"),
                            dueDate,
                            timeLabel
                        ));
                    }
                }

                JSONObject ac = s.optJSONObject("upcomingAcademic");
                if (ac != null) {
                    String dueDate = ac.optString("dueDate", "");
                    if (dueDate.isEmpty() || dueDate.compareTo(todayKey) >= 0) {
                        String countdown = computeCountdownLabel(
                            dueDate,
                            todayKey,
                            ac.optString("countdownLabel", "")
                        );
                        academic = new AcademicEntry(
                            ac.optString("id", ""),
                            ac.optString("title", "Upcoming Event"),
                            ac.optString("typeLabel", "Exam"),
                            ac.optString("courseLabel", "Academic"),
                            dueDate,
                            countdown
                        );
                    }
                }
            } catch (Exception ignored) {
            }
        }

        if (!"follow_app".equals(prefThemeId) && !prefThemeId.isEmpty()) {
            resolvedThemeId = prefThemeId;
        }
        if (!"follow_app".equals(prefThemeMode) && !prefThemeMode.isEmpty()) {
            resolvedMode = prefThemeMode;
        }

        Palette palette = resolvePalette(resolvedThemeId, resolvedMode);
        return new SnapshotState(
            completed,
            total,
            pct,
            tasks,
            academic,
            palette,
            showProgressPct,
            showNextTask,
            showAcademicEvent,
            showQuickActions,
            compactDateLabel,
            expandedDateLabel
        );
    }

    public static void updateCompactWidget(
        Context context,
        AppWidgetManager manager,
        int appWidgetId
    ) {
        SnapshotState state = loadState(context);
        Palette pal = state.palette;
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_nexus_compact);

        // Theme colors
        views.setInt(R.id.widget_bg_tint, "setColorFilter", pal.surface);
        views.setInt(R.id.widget_border_tint, "setColorFilter", pal.border);
        views.setInt(R.id.widget_brand_pill_bg, "setColorFilter", pal.accent);
        views.setTextColor(R.id.widget_brand_text, pal.accentContrast);
        views.setTextColor(R.id.widget_date_text, pal.muted);
        views.setTextViewText(R.id.widget_date_text, state.compactDateLabel);

        views.setInt(R.id.widget_quick_add_bg, "setColorFilter", pal.accent);
        views.setTextColor(R.id.widget_quick_add_text, pal.accentContrast);
        views.setViewVisibility(R.id.widget_quick_add_btn, state.showQuickActions ? View.VISIBLE : View.GONE);

        // Progress
        views.setTextViewText(
            R.id.widget_progress_counts,
            state.totalTasks > 0
                ? (state.completedTasks + " / " + state.totalTasks + " tasks today")
                : "No tasks due today"
        );
        views.setTextColor(R.id.widget_progress_counts, pal.text);
        views.setTextViewText(R.id.widget_progress_pct, state.completionPercent + "%");
        views.setTextColor(R.id.widget_progress_pct, pal.accent);
        views.setViewVisibility(R.id.widget_progress_pct, state.showProgressPct ? View.VISIBLE : View.GONE);
        views.setProgressBar(R.id.widget_progress_bar, 100, state.completionPercent, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorStateList(
                R.id.widget_progress_bar,
                "setProgressTintList",
                ColorStateList.valueOf(pal.accent)
            );
            views.setColorStateList(
                R.id.widget_progress_bar,
                "setProgressBackgroundTintList",
                ColorStateList.valueOf(pal.surfaceSubtle)
            );
        }

        // Next Task
        if (state.showNextTask) {
            views.setViewVisibility(R.id.widget_next_task_row, View.VISIBLE);
            if (!state.tasks.isEmpty()) {
                TaskEntry first = state.tasks.get(0);
                views.setTextViewText(R.id.widget_next_task_title, first.title);
                views.setTextColor(R.id.widget_next_task_title, pal.text);
                views.setTextViewText(R.id.widget_next_task_time, first.timeLabel);
                views.setTextColor(R.id.widget_next_task_time, pal.muted);
                views.setOnClickPendingIntent(
                    R.id.widget_next_task_row,
                    buildActionIntent(context, "open_task", first.id, 2100 + appWidgetId)
                );
            } else {
                views.setTextViewText(R.id.widget_next_task_title, "All clear for now");
                views.setTextColor(R.id.widget_next_task_title, pal.text);
                views.setTextViewText(R.id.widget_next_task_time, "Tap to view tasks in NEXUS");
                views.setTextColor(R.id.widget_next_task_time, pal.muted);
                views.setOnClickPendingIntent(
                    R.id.widget_next_task_row,
                    buildActionIntent(context, "open_app", "", 2100 + appWidgetId)
                );
            }
        } else {
            views.setViewVisibility(R.id.widget_next_task_row, View.GONE);
        }

        // Academic teaser line
        if (state.showAcademicEvent && state.academic != null) {
            views.setViewVisibility(R.id.widget_compact_academic, View.VISIBLE);
            views.setTextViewText(
                R.id.widget_compact_academic,
                state.academic.courseLabel + " " + state.academic.title + " · " + state.academic.countdownLabel
            );
            views.setTextColor(R.id.widget_compact_academic, pal.accent);
            views.setOnClickPendingIntent(
                R.id.widget_compact_academic,
                buildActionIntent(context, "open_academics", state.academic.id, 2200 + appWidgetId)
            );
        } else {
            views.setViewVisibility(R.id.widget_compact_academic, View.GONE);
        }

        // Root & Quick Add intents
        views.setOnClickPendingIntent(
            R.id.widget_compact_root,
            buildActionIntent(context, "open_app", "", 2000 + appWidgetId)
        );
        views.setOnClickPendingIntent(
            R.id.widget_quick_add_btn,
            buildActionIntent(context, "quick_add_task", "", 2300 + appWidgetId)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    public static void updateExpandedWidget(
        Context context,
        AppWidgetManager manager,
        int appWidgetId
    ) {
        SnapshotState state = loadState(context);
        Palette pal = state.palette;
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_nexus_expanded);

        // Theme colors
        views.setInt(R.id.widget_bg_tint, "setColorFilter", pal.surface);
        views.setInt(R.id.widget_border_tint, "setColorFilter", pal.border);
        views.setInt(R.id.widget_brand_pill_bg, "setColorFilter", pal.accent);
        views.setTextColor(R.id.widget_brand_text, pal.accentContrast);
        views.setTextColor(R.id.widget_date_text, pal.muted);
        views.setTextViewText(R.id.widget_date_text, state.expandedDateLabel);

        views.setTextViewText(R.id.widget_progress_pct, state.completionPercent + "%");
        views.setTextColor(R.id.widget_progress_pct, pal.accent);
        views.setViewVisibility(R.id.widget_progress_pct, state.showProgressPct ? View.VISIBLE : View.GONE);

        // Progress block
        views.setTextViewText(
            R.id.widget_progress_counts,
            state.totalTasks > 0
                ? (state.completedTasks + " of " + state.totalTasks + " tasks completed today")
                : "No tasks due today"
        );
        views.setTextColor(R.id.widget_progress_counts, pal.text);
        views.setProgressBar(R.id.widget_progress_bar, 100, state.completionPercent, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorStateList(
                R.id.widget_progress_bar,
                "setProgressTintList",
                ColorStateList.valueOf(pal.accent)
            );
            views.setColorStateList(
                R.id.widget_progress_bar,
                "setProgressBackgroundTintList",
                ColorStateList.valueOf(pal.surfaceSubtle)
            );
        }

        // Tasks list (up to 3 rows)
        views.setTextColor(R.id.widget_tasks_heading, pal.muted);
        views.setTextColor(R.id.widget_tasks_empty, pal.muted);

        int[] rowIds = { R.id.widget_task_row_1, R.id.widget_task_row_2, R.id.widget_task_row_3 };
        int[] titleIds = { R.id.widget_task_title_1, R.id.widget_task_title_2, R.id.widget_task_title_3 };
        int[] timeIds = { R.id.widget_task_time_1, R.id.widget_task_time_2, R.id.widget_task_time_3 };

        if (!state.showNextTask) {
            views.setViewVisibility(R.id.widget_tasks_container, View.GONE);
        } else {
            views.setViewVisibility(R.id.widget_tasks_container, View.VISIBLE);
            if (state.tasks.isEmpty()) {
                views.setViewVisibility(R.id.widget_tasks_empty, View.VISIBLE);
                for (int rowId : rowIds) {
                    views.setViewVisibility(rowId, View.GONE);
                }
            } else {
                views.setViewVisibility(R.id.widget_tasks_empty, View.GONE);
                for (int i = 0; i < 3; i++) {
                    if (i < state.tasks.size()) {
                        TaskEntry item = state.tasks.get(i);
                        views.setViewVisibility(rowIds[i], View.VISIBLE);
                        views.setTextViewText(titleIds[i], "• " + item.title);
                        views.setTextColor(titleIds[i], pal.text);
                        views.setTextViewText(timeIds[i], item.timeLabel);
                        views.setTextColor(timeIds[i], pal.muted);
                        views.setOnClickPendingIntent(
                            rowIds[i],
                            buildActionIntent(context, "open_task", item.id, 3100 + (appWidgetId * 10) + i)
                        );
                    } else {
                        views.setViewVisibility(rowIds[i], View.GONE);
                    }
                }
            }
        }

        // Academic event card
        if (state.showAcademicEvent && state.academic != null) {
            views.setViewVisibility(R.id.widget_academic_card, View.VISIBLE);
            views.setInt(R.id.widget_academic_bg, "setColorFilter", pal.surfaceSubtle);
            views.setTextViewText(
                R.id.widget_academic_title,
                state.academic.courseLabel + " · " + state.academic.title
            );
            views.setTextColor(R.id.widget_academic_title, pal.text);
            views.setTextViewText(R.id.widget_academic_countdown, state.academic.countdownLabel);
            views.setTextColor(R.id.widget_academic_countdown, pal.accent);
            views.setOnClickPendingIntent(
                R.id.widget_academic_card,
                buildActionIntent(context, "open_academics", state.academic.id, 3400 + appWidgetId)
            );
        } else {
            views.setViewVisibility(R.id.widget_academic_card, View.GONE);
        }

        // Quick Actions
        if (state.showQuickActions) {
            views.setViewVisibility(R.id.widget_actions_row, View.VISIBLE);

            views.setInt(R.id.widget_quick_add_bg, "setColorFilter", pal.accent);
            views.setTextColor(R.id.widget_quick_add_text, pal.accentContrast);
            views.setOnClickPendingIntent(
                R.id.widget_quick_add_btn,
                buildActionIntent(context, "quick_add_task", "", 3500 + appWidgetId)
            );

            views.setInt(R.id.widget_focus_bg, "setColorFilter", pal.surfaceSubtle);
            views.setTextColor(R.id.widget_focus_text, pal.text);
            views.setOnClickPendingIntent(
                R.id.widget_focus_btn,
                buildActionIntent(context, "open_focus", "", 3600 + appWidgetId)
            );

            views.setInt(R.id.widget_open_bg, "setColorFilter", pal.surfaceSubtle);
            views.setTextColor(R.id.widget_open_text, pal.text);
            views.setOnClickPendingIntent(
                R.id.widget_open_btn,
                buildActionIntent(context, "open_app", "", 3700 + appWidgetId)
            );
        } else {
            views.setViewVisibility(R.id.widget_actions_row, View.GONE);
        }

        views.setOnClickPendingIntent(
            R.id.widget_expanded_root,
            buildActionIntent(context, "open_app", "", 3000 + appWidgetId)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    public static void refreshAllWidgets(Context context) {
        if (context == null) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;

        int[] compactIds = manager.getAppWidgetIds(
            new ComponentName(context, NexusCompactWidgetProvider.class)
        );
        if (compactIds != null) {
            for (int id : compactIds) {
                updateCompactWidget(context, manager, id);
            }
        }

        int[] expandedIds = manager.getAppWidgetIds(
            new ComponentName(context, NexusExpandedWidgetProvider.class)
        );
        if (expandedIds != null) {
            for (int id : expandedIds) {
                updateExpandedWidget(context, manager, id);
            }
        }
    }
}
