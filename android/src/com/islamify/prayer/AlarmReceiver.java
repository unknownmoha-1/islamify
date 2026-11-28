package com.islamify.prayer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

public class AlarmReceiver extends BroadcastReceiver {
    static final String ACTION_SNOOZE = "com.islamify.prayer.SNOOZE";
    static final String ACTION_LOG = "com.islamify.prayer.LOG";
    static final String ACTION_LATER = "com.islamify.prayer.LATER";

    @Override
    public void onReceive(Context c, Intent i) {
        String action = i.getAction();
        SharedPreferences p = Prefs.get(c);
        String label = i.getStringExtra("label");
        if (label == null) label = "Prayer time";
        String sub = i.getStringExtra("sub");
        if (sub == null) sub = "";

        if (ACTION_SNOOZE.equals(action)) {
            c.stopService(new Intent(c, AlarmService.class));
            AlarmActivity.closeIfOpen();
            Scheduler.snooze(c, label, sub, i.getStringExtra("sound"), 5);
            return;
        }
        if (ACTION_LOG.equals(action)) {
            String date = i.getStringExtra("date");
            int idx = i.getIntExtra("idx", -1);
            if (date != null && idx >= 0) Prefs.setLog(p, date, idx, i.getIntExtra("status", 1));
            Notif.cancel(c, i.getIntExtra("nid", 0));
            Notif.cancel(c, Notif.checkId(idx));
            Notif.cancel(c, Notif.prayerId(idx));
            Scheduler.scheduleAll(c);
            MainActivity.emit("log", "{}");
            return;
        }
        if (ACTION_LATER.equals(action)) {
            Notif.cancel(c, i.getIntExtra("nid", 0));
            Scheduler.later(c, i, i.getIntExtra("minutes", 15));
            return;
        }

        int kind = i.getIntExtra("kind", Scheduler.K_PRAYER);
        long at = i.getLongExtra("at", 0);
        long lateBy = at > 0 ? System.currentTimeMillis() - at : 0;
        String date = i.getStringExtra("date");

        if (kind == Scheduler.K_CHECK) {
            int idx = i.getIntExtra("idx", 0);
            if (date != null && Prefs.log(p, date)[idx] == 0 && lateBy < 3 * 3600000L) Notif.check(c, i);
        } else if (kind == Scheduler.K_MOSQUE) {
            int idx = i.getIntExtra("idx", 0);
            if (date != null && Prefs.log(p, date)[idx] == 0 && lateBy < 15 * 60000L) Notif.mosque(c, i);
        } else if (kind == Scheduler.K_HABIT) {
            String key = i.getStringExtra("key");
            if (date != null && key != null && !Prefs.done(p, date, key) && lateBy < 3 * 3600000L) Notif.habit(c, i);
        } else {
            int mode = i.getIntExtra("mode", 2);
            if (lateBy > 30 * 60000L) {
                Notif.show(c, label.hashCode(), "Missed: " + label, sub, false);
            } else if (mode == 2) {
                Intent s = new Intent(c, AlarmService.class).putExtra("label", label).putExtra("sub", sub)
                        .putExtra("sound", i.getStringExtra("sound")).putExtra("route", i.getStringExtra("route"));
                try {
                    c.startForegroundService(s);
                } catch (Exception e) {
                    Notif.show(c, 78, label, sub, true);
                }
            } else {
                Notif.prayer(c, i);
            }
        }

        // Keep the chain going: always schedule what comes next.
        Scheduler.scheduleAll(c);
    }
}
