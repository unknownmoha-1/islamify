package com.islamify.prayer;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;

final class Notif {
    static final String CH_ALARM = "alarm_v1", CH_NOTIFY = "notify_v1", CH_FALLBACK = "alarm_fallback_v1", CH_NUDGE = "nudge_v1";

    static int checkId(int idx) { return 1000 + Math.max(0, idx); }
    static int prayerId(int idx) { return 1100 + Math.max(0, idx); }
    static int habitId(String key) { return 2000 + ((key == null ? 0 : key.hashCode()) & 0xff); }

    static void ensure(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);

        NotificationChannel a = new NotificationChannel(CH_ALARM, "Prayer alarms (loud)", NotificationManager.IMPORTANCE_HIGH);
        a.setSound(null, null); // the alarm service plays the sound itself
        a.enableVibration(false);
        a.setBypassDnd(true);
        a.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(a);

        NotificationChannel n = new NotificationChannel(CH_NOTIFY, "Prayer time notifications", NotificationManager.IMPORTANCE_HIGH);
        n.enableVibration(true);
        n.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(n);

        NotificationChannel f = new NotificationChannel(CH_FALLBACK, "Prayer alarms (backup)", NotificationManager.IMPORTANCE_HIGH);
        f.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        f.enableVibration(true);
        f.setBypassDnd(true);
        f.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(f);

        NotificationChannel g = new NotificationChannel(CH_NUDGE, "Check-ins & reminders", NotificationManager.IMPORTANCE_HIGH);
        g.enableVibration(true);
        g.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(g);
    }

    static PendingIntent open(Context c, String route) {
        if (route == null || route.isEmpty()) route = "#/";
        Intent i = new Intent(c, MainActivity.class).setAction("open:" + route).putExtra("route", route)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, route.hashCode(), i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification.Action logAction(Context c, String title, String date, int idx, int status, int nid) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(AlarmReceiver.ACTION_LOG)
                .putExtra("date", date).putExtra("idx", idx).putExtra("status", status).putExtra("nid", nid);
        PendingIntent pi = PendingIntent.getBroadcast(c, (date + ":" + idx + ":" + status).hashCode(), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder((Icon) null, title, pi).build();
    }

    private static Notification.Action laterAction(Context c, Intent src, String title, int minutes, int nid) {
        Intent i = new Intent(src).setAction(AlarmReceiver.ACTION_LATER).putExtra("minutes", minutes).putExtra("nid", nid);
        i.setClass(c, AlarmReceiver.class);
        PendingIntent pi = PendingIntent.getBroadcast(c, ("later:" + nid).hashCode(), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder((Icon) null, title, pi).build();
    }

    private static Notification.Builder base(Context c, String ch, String title, String text, String route) {
        return new Notification.Builder(c, ch)
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(0xFF0B6E4F)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(open(c, route))
                .setAutoCancel(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC);
    }

    private static void post(Context c, int id, Notification n) {
        try { c.getSystemService(NotificationManager.class).notify(id, n); } catch (SecurityException ignored) { }
    }

    static void cancel(Context c, int id) {
        c.getSystemService(NotificationManager.class).cancel(id);
    }

    /** Prayer time notification with one-tap logging. */
    static void prayer(Context c, Intent i) {
        ensure(c);
        int idx = i.getIntExtra("idx", -1);
        String date = i.getStringExtra("date");
        int nid = idx >= 0 ? prayerId(idx) : 1199;
        String route = i.getStringExtra("route");
        Notification.Builder b = base(c, CH_NOTIFY, i.getStringExtra("label"), i.getStringExtra("sub"), route == null ? "#/" : route)
                .setCategory(Notification.CATEGORY_REMINDER);
        if (idx >= 0 && idx != 1 && date != null) {
            b.addAction(logAction(c, "✓ Prayed", date, idx, 1, nid));
            b.addAction(logAction(c, "In jama'ah", date, idx, 2, nid));
        }
        post(c, nid, b.build());
    }

    /** "Have you prayed X?" check-in. */
    static void check(Context c, Intent i) {
        ensure(c);
        int idx = i.getIntExtra("idx", 0);
        String date = i.getStringExtra("date");
        int nid = checkId(idx);
        cancel(c, prayerId(idx));
        Notification n = base(c, CH_NUDGE, i.getStringExtra("label"), i.getStringExtra("sub"), "#/prayer")
                .setCategory(Notification.CATEGORY_REMINDER)
                .addAction(logAction(c, "✓ Prayed", date, idx, 1, nid))
                .addAction(logAction(c, "In jama'ah", date, idx, 2, nid))
                .addAction(laterAction(c, i, "In 15 min", 15, nid))
                .build();
        post(c, nid, n);
    }

    /** Habit nudge (adhkar, hifz, Kahf...). */
    static void mosque(Context c, Intent i) {
        ensure(c);
        int idx = i.getIntExtra("idx", 0);
        int nid = 2400 + idx;
        Notification n = base(c, CH_NUDGE, i.getStringExtra("label"), i.getStringExtra("sub"), "#/")
                .setCategory(Notification.CATEGORY_REMINDER)
                .setTimeoutAfter(45 * 60000L)
                .addAction(new Notification.Action.Builder((Icon) null, "I'm at the mosque", open(c, "#/checkin/" + idx)).build())
                .build();
        post(c, nid, n);
    }

    static void habit(Context c, Intent i) {
        ensure(c);
        String key = i.getStringExtra("key");
        int nid = habitId(key);
        Notification n = base(c, CH_NUDGE, i.getStringExtra("label"), i.getStringExtra("sub"), i.getStringExtra("route"))
                .setCategory(Notification.CATEGORY_REMINDER)
                .addAction(new Notification.Action.Builder((Icon) null, "Start now", open(c, i.getStringExtra("route"))).build())
                .addAction(laterAction(c, i, "Remind in 30 min", 30, nid))
                .build();
        post(c, nid, n);
    }

    /** Generic notification; loud = backup alarm that keeps ringing until dismissed. */
    static void show(Context c, int id, String title, String text, boolean loud) {
        ensure(c);
        Notification.Builder b = base(c, loud ? CH_FALLBACK : CH_NOTIFY, title, text, "#/")
                .setCategory(loud ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER);
        if (loud) b.setFullScreenIntent(open(c, "#/"), true);
        Notification n = b.build();
        if (loud) n.flags |= Notification.FLAG_INSISTENT;
        post(c, id, n);
    }
}
