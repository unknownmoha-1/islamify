package com.islamify.prayer;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.text.format.DateFormat;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;

/**
 * Schedules upcoming prayer alarms, "have you prayed?" check-ins and habit nudges.
 * Re-run on every fire, boot, time change, app open and settings change, so the chain never breaks.
 */
final class Scheduler {
    static final String ACTION_FIRE = "com.islamify.prayer.FIRE";
    static final int BASE = 100, MAX = 30, RC_SNOOZE = 900, RC_TEST = 901, RC_LATER = 910;
    static final int K_PRAYER = 0, K_CHECK = 1, K_HABIT = 2, K_MOSQUE = 3;
    static final long MIN = 60000L;

    static final class Ev {
        long t; String label, sub, key = "", date = "", route = "#/", sound = "prayer"; int mode = 1, kind = K_PRAYER, idx = -1;
    }

    private static String fmt(Context c, long t) {
        return DateFormat.getTimeFormat(c).format(new Date(t));
    }

    static List<Ev> build(Context c, SharedPreferences p, long now) {
        List<Ev> out = new ArrayList<>();
        if (!Prefs.hasLocation(p)) return out;
        for (int d = 0; d < 3; d++) {
            Calendar day = Calendar.getInstance();
            day.setTimeInMillis(now);
            day.add(Calendar.DAY_OF_MONTH, d);
            String dk = Prefs.dateKey(day);
            long[] t = Prefs.timesFor(p, day);
            int dow = day.get(Calendar.DAY_OF_WEEK);
            boolean fri = dow == Calendar.FRIDAY;
            long jt = fri ? Prefs.jumuahTime(p, day, t[2]) : t[2];
            int[] lg = Prefs.log(p, dk);
            boolean fasting = Prefs.isFastDay(p, dk);

            // 0) Fasting: suhoor wake-up before Fajr (alarm or notification)
            if (fasting && t[0] > 0) {
                int sm = Prefs.i(p, "suhoorMode"), before = Math.max(10, Math.min(180, Prefs.i(p, "suhoorMin")));
                long st = t[0] - before * MIN;
                if (sm > 0 && st > now + 1000) {
                    Ev e = new Ev();
                    e.t = st; e.label = "Suhoor time"; e.sound = "suhoor"; e.mode = sm; e.kind = K_PRAYER; e.idx = -1; e.date = dk; e.route = "#/fasting";
                    e.sub = "Fajr is at " + fmt(c, t[0]) + " - eat, drink water and make your intention to fast";
                    out.add(e);
                }
            }

            // 1) Prayer times (alarm or notification)
            for (int i = 0; i < 6; i++) {
                if (fri && i == 2) {
                    prayer(out, now, jt, "Jumu'ah", "Time for Jumu'ah prayer", Prefs.i(p, "jumMode"), 2, dk);
                    int pre = Prefs.i(p, "jumPre");
                    if (pre > 0) prayer(out, now, jt - pre * MIN, "Jumu'ah in " + pre + " min",
                            "Get ready: ghusl, clean clothes, head to the masjid early", Prefs.i(p, "jumPreMode"), -1, dk);
                } else {
                    String sub = i == 1 ? "Sunrise - Fajr time has ended" : "Time for " + Prefs.NAMES[i] + " prayer";
                    String label = Prefs.NAMES[i];
                    int mode = Prefs.mode(p, i);
                    if (i == 4 && fasting && Prefs.i(p, "iftarAlert") == 1) {
                        label = "Iftar - Maghrib";
                        sub = "Break your fast: Dhahaba al-zama'u wabtallatil-'uruq wa thabatal-ajru in sha Allah. Then pray Maghrib.";
                        mode = Math.max(mode, 1);
                    }
                    prayer(out, now, t[i], label, sub, mode, i == 1 ? -1 : i, dk);
                }
            }

            // 2) "Have you prayed?" check-ins (skipped automatically once logged)
            if (Prefs.i(p, "hbCheck") == 1) {
                if (t[1] > 0) check(out, now, lg, dk, 0, t[1] - 30 * MIN, "Have you prayed Fajr?", "Fajr ends at sunrise (" + fmt(c, t[1]) + ")");
                if (fri) {
                    check(out, now, lg, dk, 2, jt + 75 * MIN, "Did you pray Jumu'ah?", "Tap to log it");
                } else {
                    check(out, now, lg, dk, 2, t[2] + 45 * MIN, "Have you prayed Dhuhr?", "Log it to keep your streak alive");
                    if (t[3] > 0) check(out, now, lg, dk, 2, t[3] - 20 * MIN, "Dhuhr time is ending", "Asr starts at " + fmt(c, t[3]) + " - pray Dhuhr now");
                }
                check(out, now, lg, dk, 3, t[3] + 45 * MIN, "Have you prayed Asr?", "Log it to keep your streak alive");
                if (t[4] > 0) check(out, now, lg, dk, 3, t[4] - 20 * MIN, "Asr time is ending", "Maghrib is at " + fmt(c, t[4]) + " - pray Asr now");
                check(out, now, lg, dk, 4, t[4] + 25 * MIN, "Have you prayed Maghrib?", "Maghrib time is short");
                check(out, now, lg, dk, 5, t[5] + 60 * MIN, "Have you prayed Isha?", "Pray Isha before you sleep");
            }

            // 2b) Head to the mosque: before the iqamah of each prayer you aim to pray there
            if (Prefs.i(p, "mosqueOn") == 1 && Prefs.i(p, "mosqueRemind") == 1) {
                int mask = Prefs.i(p, "mosqueMask"), lead = Prefs.i(p, "walkMin") + Prefs.i(p, "mosquePrep");
                for (int i : new int[]{0, 2, 3, 4, 5}) {
                    if ((mask & (1 << i)) == 0 || t[i] <= 0 || (fri && i == 2) || lg[i] != 0) continue;
                    long iq = t[i] + Prefs.iqamah(p, i) * MIN, at = iq - lead * MIN;
                    if (at <= now + 1000) continue;
                    Ev e = new Ev();
                    e.t = at; e.kind = K_MOSQUE; e.idx = i; e.date = dk; e.route = "#/";
                    e.label = "Head to the mosque for " + Prefs.NAMES[i];
                    e.sub = "Iqamah at " + fmt(c, iq) + " · " + Prefs.i(p, "walkMin") + " min walk. Make wudu and go - every step is a reward.";
                    out.add(e);
                }
            }

            // 3) Habit nudges (skipped automatically once done)
            if (Prefs.i(p, "hbMorning") == 1 && t[0] > 0)
                habit(out, now, p, dk, "morning", t[0] + 30 * MIN, "Morning adhkar", "5 minutes of protection for your whole day", "#/adhkar/morning");
            if (Prefs.i(p, "hbHifz") == 1) {
                long ht = Prefs.timeOnDay(day, Prefs.s(p, "hifzTime"), false);
                if (ht < 0 && t[0] > 0) ht = t[0] + 50 * MIN;
                habit(out, now, p, dk, "hifz", ht, "Quran memorization", "Your hifz session is ready - just a few minutes", "#/hifz");
            }
            if (Prefs.i(p, "hbEvening") == 1 && t[3] > 0)
                habit(out, now, p, dk, "evening", t[3] + 30 * MIN, "Evening adhkar", "Protection until the morning", "#/adhkar/evening");
            if (Prefs.i(p, "hbSleep") == 1) {
                long st = Prefs.timeOnDay(day, Prefs.s(p, "sleepTime"), false);
                if (st < 0 && t[5] > 0) st = t[5] + 120 * MIN;
                habit(out, now, p, dk, "sleep", st, "Before you sleep", "Sleep adhkar and Surah Al-Mulk", "#/adhkar/sleep");
            }
            if (Prefs.i(p, "hbKahf") == 1 && fri)
                habit(out, now, p, dk, "kahf", Prefs.timeOnDay(day, "10:00", false), "It's Friday - Surah Al-Kahf",
                        "A light for you between the two Fridays", "#/quran/18");
            if (Prefs.i(p, "hbFast") == 1 && (dow == Calendar.SUNDAY || dow == Calendar.WEDNESDAY) && t[5] > 0)
                habit(out, now, p, dk, "fast", t[5] + 30 * MIN, "Fast tomorrow?",
                        (dow == Calendar.SUNDAY ? "Monday" : "Thursday") + " fasting is Sunnah - make your intention", "#/");
        }
        Collections.sort(out, (a, b) -> Long.compare(a.t, b.t));
        while (out.size() > MAX) out.remove(out.size() - 1);
        return out;
    }

    private static void prayer(List<Ev> out, long now, long t, String label, String sub, int mode, int idx, String dk) {
        if (mode <= 0 || t <= now + 1000) return;
        Ev e = new Ev();
        e.t = t; e.label = label; e.sub = sub; e.mode = mode; e.kind = K_PRAYER; e.idx = idx; e.date = dk; e.route = "#/";
        out.add(e);
    }

    private static void check(List<Ev> out, long now, int[] lg, String dk, int idx, long t, String label, String sub) {
        if (t <= now + 1000 || lg[idx] != 0) return;
        Ev e = new Ev();
        e.t = t; e.label = label; e.sub = sub; e.kind = K_CHECK; e.idx = idx; e.date = dk; e.route = "#/prayer";
        out.add(e);
    }

    private static void habit(List<Ev> out, long now, SharedPreferences p, String dk, String key, long t, String label, String sub, String route) {
        if (t <= now + 1000 || Prefs.done(p, dk, key)) return;
        Ev e = new Ev();
        e.t = t; e.label = label; e.sub = sub; e.kind = K_HABIT; e.key = key; e.date = dk; e.route = route;
        out.add(e);
    }

    static void scheduleAll(Context c) {
        SharedPreferences p = Prefs.get(c);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        List<Ev> evs = build(c, p, System.currentTimeMillis());
        for (int k = 0; k < MAX; k++) {
            if (k < evs.size()) {
                Ev e = evs.get(k);
                set(c, am, e.t, fireIntent(c, BASE + k, e), e.kind == K_PRAYER);
            } else {
                PendingIntent pi = PendingIntent.getBroadcast(c, BASE + k,
                        new Intent(c, AlarmReceiver.class).setAction(ACTION_FIRE),
                        PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
                if (pi != null) { am.cancel(pi); pi.cancel(); }
            }
        }
        String info = Prefs.hasLocation(p) ? "" : "Set your location first";
        for (Ev e : evs) {
            if (e.kind != K_PRAYER) continue;
            info = e.label + " - " + DateFormat.format("EEE", e.t) + " " + fmt(c, e.t) + (e.mode == 2 ? " (loud alarm)" : " (notification)");
            break;
        }
        p.edit().putString("nextInfo", info).apply();
        Widget.refresh(c);
    }

    static PendingIntent fireIntent(Context c, int rc, Ev e) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(ACTION_FIRE)
                .putExtra("label", e.label).putExtra("sub", e.sub).putExtra("mode", e.mode).putExtra("at", e.t)
                .putExtra("kind", e.kind).putExtra("idx", e.idx).putExtra("key", e.key)
                .putExtra("date", e.date).putExtra("route", e.route).putExtra("sound", e.sound);
        return PendingIntent.getBroadcast(c, rc, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean canExact(AlarmManager am) {
        return Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
    }

    static void set(Context c, AlarmManager am, long t, PendingIntent pi, boolean alarmClock) {
        if (!canExact(am)) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
        } else if (alarmClock) {
            PendingIntent show = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            // Alarm-clock alarms are exact, wake the phone and are exempt from Doze / battery saver.
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, show), pi);
        } else {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
        }
    }

    /** Re-fire a check-in / habit nudge later ("Remind me in 15 min"). */
    static void later(Context c, Intent src, int minutes) {
        Ev e = new Ev();
        e.t = System.currentTimeMillis() + minutes * MIN;
        e.label = src.getStringExtra("label");
        e.sub = src.getStringExtra("sub");
        e.kind = src.getIntExtra("kind", K_CHECK);
        e.idx = src.getIntExtra("idx", -1);
        e.key = src.getStringExtra("key") == null ? "" : src.getStringExtra("key");
        e.date = src.getStringExtra("date") == null ? "" : src.getStringExtra("date");
        e.route = src.getStringExtra("route") == null ? "#/" : src.getStringExtra("route");
        int rc = RC_LATER + (e.kind == K_CHECK ? Math.max(0, e.idx) : 6 + (e.key.hashCode() & 0x1f));
        set(c, c.getSystemService(AlarmManager.class), e.t, fireIntent(c, rc, e), false);
    }

    static void snooze(Context c, String label, String sub, String sound, int minutes) {
        Ev e = new Ev();
        e.t = System.currentTimeMillis() + minutes * MIN;
        e.label = label; e.sub = sub; e.mode = 2; e.sound = sound == null ? "prayer" : sound;
        set(c, c.getSystemService(AlarmManager.class), e.t, fireIntent(c, RC_SNOOZE, e), true);
    }

    static void scheduleTest(Context c, long delayMs) {
        Ev e = new Ev();
        e.t = System.currentTimeMillis() + delayMs;
        e.label = "Test alarm"; e.sub = "If you hear this, your prayer alarms work."; e.mode = 2;
        set(c, c.getSystemService(AlarmManager.class), e.t, fireIntent(c, RC_TEST, e), true);
    }
}
