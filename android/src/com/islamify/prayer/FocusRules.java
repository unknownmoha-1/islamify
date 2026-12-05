package com.islamify.prayer;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;

/** Focus Lock rules, free of Android types so they can be unit-tested on a PC. */
final class FocusRules {
    static final long COOLDOWN = 24L * 3600 * 1000;
    static final String[] TASKS = {"morning", "quran", "hifz", "evening"};
    static final int[] FARD = {0, 2, 3, 4, 5};
    static final String[] NAMES = {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"};

    static final class Cfg {
        boolean on = false, prayers = true, night = false, sites = true;
        TreeSet<String> apps = new TreeSet<>();
        TreeSet<String> tasks = new TreeSet<>(Arrays.asList("morning", "quran"));
        int nightFrom = 23 * 60;

        /** Identity of the rules that matter (night time only counts while the night lock is on). */
        String key() {
            return on + "|" + prayers + "|" + night + "|" + sites + "|" + apps + "|" + tasks + "|" + (night ? nightFrom : -1);
        }
    }

    /** Minutes since noon, so 22:00 < 23:30 < 00:30 ("earlier at night" = stricter). */
    static int nightOrder(int m) { return ((m - 720) % 1440 + 1440) % 1440; }

    /** The strictest combination of two configs. */
    static Cfg strict(Cfg a, Cfg b) {
        Cfg c = new Cfg();
        c.on = a.on || b.on;
        c.prayers = a.prayers || b.prayers;
        c.sites = a.sites || b.sites;
        c.night = a.night || b.night;
        c.apps.addAll(a.apps); c.apps.addAll(b.apps);
        c.tasks.clear(); c.tasks.addAll(a.tasks); c.tasks.addAll(b.tasks);
        if (a.night && b.night) c.nightFrom = nightOrder(a.nightFrom) <= nightOrder(b.nightFrom) ? a.nightFrom : b.nightFrom;
        else c.nightFrom = a.night ? a.nightFrom : b.nightFrom;
        return c;
    }

    /** Result of asking for a new config: what applies now, and what waits for the cooldown (or null). */
    static final class Change {
        final Cfg now, pending;
        Change(Cfg now, Cfg pending) { this.now = now; this.pending = pending; }
    }

    /** Tightening applies at once; anything looser waits COOLDOWN. While the lock is off, everything applies at once. */
    static Change change(Cfg cur, Cfg next) {
        if (!cur.on) return new Change(next, null);
        Cfg s = strict(cur, next);
        if (s.key().equals(next.key())) return new Change(next, null);
        return new Change(s, next);
    }

    static boolean prayed(int v) { return v == 1 || v == 2 || v == 3 || v == 5 || v == 6; }

    /** One day's facts: prayer times (epoch ms, -1 unknown), prayer log digits, completed habits. */
    static final class Day {
        final long[] t; final int[] log; final Set<String> done;
        Day(long[] t, int[] log, Set<String> done) { this.t = t; this.log = log; this.done = done; }
    }

    /** Why the apps are locked right now: {key, title, route}. Empty = unlocked. */
    static List<String[]> reasons(Cfg c, long now, int minuteOfDay, Day today, Day yest) {
        List<String[]> r = new ArrayList<>();
        if (!c.on) return r;
        long fajr = today.t[0];
        boolean beforeFajr = fajr > 0 ? now < fajr : minuteOfDay < 4 * 60;

        if (c.prayers) {
            if (beforeFajr && yest != null && yest.t[5] > 0 && now >= yest.t[5] && !prayed(yest.log[5]))
                r.add(new String[]{"pray:y5", yest.log[5] == 4 ? "Make up last night's Isha" : "Pray Isha", "#/prayer"});
            for (int i : FARD) {
                if (today.t[i] <= 0 || now < today.t[i] || prayed(today.log[i])) continue;
                r.add(new String[]{"pray:" + i, (today.log[i] == 4 ? "Make up " : "Pray ") + NAMES[i], "#/prayer"});
            }
        }
        if (!beforeFajr) {
            // Adhkar only while their time is still open (the later, still-acceptable limits):
            // morning from Fajr until Dhuhr; evening from Asr until a third of the night has passed.
            if (c.tasks.contains("morning") && !today.done.contains("morning") && morningOpen(now, minuteOfDay, today))
                r.add(new String[]{"morning", "Morning adhkar", "#/adhkar/morning"});
            if (c.tasks.contains("evening") && !today.done.contains("evening") && eveningOpen(now, minuteOfDay, today))
                r.add(new String[]{"evening", "Evening adhkar", "#/adhkar/evening"});
            if (c.tasks.contains("quran") && !today.done.contains("quran")) r.add(new String[]{"quran", "Today's Qur'an goal", "#/quran"});
            if (c.tasks.contains("hifz") && !today.done.contains("hifz")) r.add(new String[]{"hifz", "Today's hifz session", "#/hifz"});
        }
        if (c.night) {
            boolean inNight = c.nightFrom >= 720 ? (minuteOfDay >= c.nightFrom || beforeFajr) : (minuteOfDay >= c.nightFrom && beforeFajr);
            if (inNight) r.add(new String[]{"night", String.format(Locale.US, "Night lock (from %02d:%02d until Fajr)", c.nightFrom / 60, c.nightFrom % 60), ""});
        }
        return r;
    }

    /** Installer screen (lower-cased text) that mentions Islamify: block removal, allow installing an update. */
    static boolean installerBlocked(String text) {
        return text.contains("ninstall") || text.contains("clear storage") || text.contains("clear data") || text.contains("force stop") || text.contains("disable");
    }

    static boolean morningOpen(long now, int minuteOfDay, Day d) {
        if (d.t[0] > 0 && d.t[2] > 0) return now >= d.t[0] && now < d.t[2];
        return minuteOfDay >= 4 * 60 && minuteOfDay < 12 * 60;
    }

    /** Evening adhkar: from Asr until a third of the night (Maghrib → next Fajr) has passed. */
    static boolean eveningOpen(long now, int minuteOfDay, Day d) {
        if (d.t[3] > 0 && d.t[4] > 0 && d.t[0] > 0) {
            long night = d.t[0] + 86_400_000L - d.t[4];
            return now >= d.t[3] && now < d.t[4] + night / 3;
        }
        return minuteOfDay >= 16 * 60 && minuteOfDay < 22 * 60;
    }

    // ---------- websites ----------

    /** Sites that belong to each blockable app. */
    static final String[][] SITES = {
            {"com.instagram.android", "instagram.com"},
            {"com.instagram.barcelona", "threads.net", "threads.com"},
            {"com.zhiliaoapp.musically", "tiktok.com"},
            {"com.ss.android.ugc.trill", "tiktok.com"},
            {"com.zhiliaoapp.musically.go", "tiktok.com"},
            {"com.facebook.katana", "facebook.com", "fb.com", "fb.watch"},
            {"com.facebook.lite", "facebook.com", "fb.com", "fb.watch"},
            {"com.twitter.android", "x.com", "twitter.com"},
            {"com.snapchat.android", "snapchat.com"},
            {"com.google.android.youtube", "youtube.com", "youtu.be"},
            {"app.revanced.android.youtube", "youtube.com", "youtu.be"},
            {"com.reddit.frontpage", "reddit.com"},
            {"com.pinterest", "pinterest.com"},
            {"com.linkedin.android", "linkedin.com"},
            {"tv.twitch.android.app", "twitch.tv"},
            {"com.netflix.mediaclient", "netflix.com"},
    };

    static Set<String> sitesFor(Set<String> apps) {
        Set<String> s = new TreeSet<>();
        for (String[] row : SITES) if (apps.contains(row[0])) s.addAll(Arrays.asList(row).subList(1, row.length));
        return s;
    }

    /** Host of whatever is in a browser's address bar ("https://m.instagram.com/x" -> "m.instagram.com"). */
    static String host(String url) {
        if (url == null) return "";
        String u = url.trim().toLowerCase(Locale.US);
        int i = u.indexOf("://");
        if (i >= 0) u = u.substring(i + 3);
        int end = u.length();
        for (char ch : new char[]{'/', '?', '#', ' ', ':'}) { int k = u.indexOf(ch); if (k >= 0 && k < end) end = k; }
        return u.substring(0, end);
    }

    static boolean blockedSite(String url, Set<String> sites) {
        String h = host(url);
        if (h.isEmpty() || h.indexOf('.') < 0) return false;
        for (String d : sites) if (h.equals(d) || h.endsWith("." + d)) return true;
        return false;
    }
}
