package com.islamify.prayer;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.text.format.DateFormat;
import android.widget.RemoteViews;

import java.util.Calendar;
import java.util.Date;

/** Home-screen widget: the next prayer, its time, and today's five prayer times. */
public class Widget extends AppWidgetProvider {
    static final String ACTION_TICK = "com.islamify.prayer.WIDGET_TICK";
    private static final int[] CELLS = {R.id.c0, R.id.c1, R.id.c2, R.id.c3, R.id.c4};
    private static final int[] NAMES = {R.id.n0, R.id.n1, R.id.n2, R.id.n3, R.id.n4};
    private static final int[] TIMES = {R.id.t0, R.id.t1, R.id.t2, R.id.t3, R.id.t4};
    private static final int[] IDX = {0, 2, 3, 4, 5};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refresh(c); }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (ACTION_TICK.equals(i.getAction())) refresh(c);
    }

    @Override
    public void onDisabled(Context c) {
        c.getSystemService(AlarmManager.class).cancel(tick(c));
    }

    private static PendingIntent tick(Context c) {
        return PendingIntent.getBroadcast(c, 950, new Intent(c, Widget.class).setAction(ACTION_TICK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String fmt(Context c, long t) { return DateFormat.getTimeFormat(c).format(new Date(t)); }

    static void refresh(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] ids = m.getAppWidgetIds(new ComponentName(c, Widget.class));
            if (ids == null || ids.length == 0) return;
            SharedPreferences p = Prefs.get(c);
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
            v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 951,
                    new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE));
            long now = System.currentTimeMillis();
            if (!Prefs.hasLocation(p)) {
                v.setTextViewText(R.id.next, "Islamify");
                v.setTextViewText(R.id.time, "");
                v.setTextViewText(R.id.place, "Open the app to set your location");
                v.setChronometer(R.id.count, android.os.SystemClock.elapsedRealtime(), "", false);
                m.updateAppWidget(ids, v);
                return;
            }
            Calendar day = Calendar.getInstance();
            long[] t = Prefs.timesFor(p, day);
            boolean fri = day.get(Calendar.DAY_OF_WEEK) == Calendar.FRIDAY;
            long jt = fri ? Prefs.jumuahTime(p, day, t[2]) : t[2];

            // Next prayer: today's next, or tomorrow's Fajr
            int next = -1;
            for (int k = 0; k < IDX.length; k++) {
                long at = IDX[k] == 2 ? jt : t[IDX[k]];
                if (at > now) { next = k; break; }
            }
            String nextName; long nextAt;
            if (next >= 0) {
                int i = IDX[next];
                nextName = i == 2 && fri ? "Jumu'ah" : Prefs.NAMES[i];
                nextAt = i == 2 ? jt : t[i];
            } else {
                Calendar tm = Calendar.getInstance();
                tm.add(Calendar.DAY_OF_MONTH, 1);
                nextName = "Fajr";
                nextAt = Prefs.timesFor(p, tm)[0];
            }
            boolean fasting = Prefs.isFastDay(p, Prefs.dateKey(day));
            if (fasting && next >= 0 && IDX[next] == 4) nextName = "Iftar · Maghrib";
            v.setTextViewText(R.id.eyebrow, fasting ? "FASTING TODAY · NEXT" : "NEXT PRAYER");
            v.setTextViewText(R.id.next, nextName);
            v.setTextViewText(R.id.time, nextAt > 0 ? fmt(c, nextAt) : "--");
            if (nextAt > now) {
                long base = android.os.SystemClock.elapsedRealtime() + (nextAt - now);
                v.setChronometer(R.id.count, base, "in %s", true);
                v.setChronometerCountDown(R.id.count, true);
            } else v.setChronometer(R.id.count, android.os.SystemClock.elapsedRealtime(), "", false);
            String place = Prefs.s(p, "place");
            v.setTextViewText(R.id.place, place.isEmpty() ? (next < 0 ? "Tomorrow" : "Today") : place.split(",")[0]);

            for (int k = 0; k < IDX.length; k++) {
                int i = IDX[k];
                long at = i == 2 ? jt : t[i];
                v.setTextViewText(NAMES[k], i == 2 && fri ? "Jumu'ah" : Prefs.NAMES[i]);
                v.setTextViewText(TIMES[k], at > 0 ? DateFormat.format(DateFormat.is24HourFormat(c) ? "HH:mm" : "h:mm", at) : "--");
                v.setInt(CELLS[k], "setBackgroundResource", k == next ? R.drawable.widget_cell_on : R.drawable.widget_cell);
            }
            m.updateAppWidget(ids, v);

            // Refresh again right after the next prayer starts (and at midnight)
            Calendar mid = Calendar.getInstance();
            mid.add(Calendar.DAY_OF_MONTH, 1);
            mid.set(Calendar.HOUR_OF_DAY, 0); mid.set(Calendar.MINUTE, 0); mid.set(Calendar.SECOND, 5);
            long when = next >= 0 && nextAt > now ? Math.min(nextAt + 1000, mid.getTimeInMillis()) : mid.getTimeInMillis();
            c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC, when, tick(c));
        } catch (Exception ignored) {
        }
    }
}
