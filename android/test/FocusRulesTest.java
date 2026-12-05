// Unit tests for FocusRules (plain Java, no Android needed). Run from the repo root in PowerShell:
//   $env:Path = "C:\Program Files\Android\Android Studio\jbr\bin;$env:Path"; javac -d android/build/test android/src/com/islamify/prayer/FocusRules.java android/test/FocusRulesTest.java; java -cp android/build/test com.islamify.prayer.FocusRulesTest
package com.islamify.prayer;

import java.util.*;

public class FocusRulesTest {
    static int fails = 0, n = 0;
    static void ok(boolean c, String m) { n++; if (!c) { fails++; System.out.println("FAIL: " + m); } }
    static final long H = 3600_000L, M = 60_000L;
    static long[] times(long base) { // Fajr 5:00, Sunrise 6:15, Dhuhr 12:30, Asr 15:45, Maghrib 18:20, Isha 19:35
        return new long[]{base + 5 * H, base + 6 * H + 15 * M, base + 12 * H + 30 * M, base + 15 * H + 45 * M, base + 18 * H + 20 * M, base + 19 * H + 35 * M};
    }
    static FocusRules.Day day(long base, String log, String... done) {
        int[] l = new int[6]; for (int i = 0; i < 6; i++) l[i] = log.charAt(i) - '0';
        return new FocusRules.Day(times(base), l, new HashSet<>(Arrays.asList(done)));
    }
    static List<String> keys(List<String[]> r) { List<String> k = new ArrayList<>(); for (String[] x : r) k.add(x[0]); return k; }
    static FocusRules.Cfg on() { FocusRules.Cfg c = new FocusRules.Cfg(); c.on = true; c.apps.add("com.instagram.android"); return c; }

    public static void main(String[] a) {
        long D = 1_000L * 86400 * 20000, Y = D - 86400_000L; // today 00:00 and yesterday 00:00
        FocusRules.Cfg c = on();

        // --- prayer gate ---
        ok(keys(FocusRules.reasons(c, D + 4 * H, 240, day(D, "000000"), day(Y, "101111"))).isEmpty(), "before fajr, yesterday all prayed -> unlocked");
        ok(keys(FocusRules.reasons(c, D + 4 * H, 240, day(D, "000000"), day(Y, "101110"))).equals(List.of("pray:y5")), "before fajr, yesterday isha unlogged -> locked");
        ok(keys(FocusRules.reasons(c, D + 4 * H, 240, day(D, "000000"), day(Y, "101114"))).equals(List.of("pray:y5")), "yesterday isha MISSED still locks until fajr");
        ok(FocusRules.reasons(c, D + 4 * H, 240, day(D, "000000"), day(Y, "101114")).get(0)[1].startsWith("Make up"), "missed -> 'make up' wording");
        List<String> k = keys(FocusRules.reasons(c, D + 5 * H + M, 301, day(D, "000000"), day(Y, "000000")));
        ok(k.contains("pray:0") && !k.contains("pray:y5"), "after fajr: today's fajr gates, yesterday's isha no longer does");
        ok(k.contains("morning") && k.contains("quran") && !k.contains("evening") && !k.contains("hifz"), "default daily tasks after fajr: " + k);
        k = keys(FocusRules.reasons(c, D + 5 * H + M, 301, day(D, "100000", "morning", "quran"), day(Y, "111111")));
        ok(k.isEmpty(), "fajr prayed + tasks done -> unlocked: " + k);
        k = keys(FocusRules.reasons(c, D + 5 * H + M, 301, day(D, "400000", "morning", "quran"), null));
        ok(k.equals(List.of("pray:0")), "fajr logged missed -> still locked");
        for (int st : new int[]{1, 2, 3, 5, 6}) {
            k = keys(FocusRules.reasons(c, D + 5 * H + M, 301, day(D, st + "00000", "morning", "quran"), null));
            ok(k.isEmpty(), "status " + st + " counts as prayed");
        }
        k = keys(FocusRules.reasons(c, D + 12 * H + 31 * M, 751, day(D, "100000", "morning", "quran"), null));
        ok(k.equals(List.of("pray:2")), "dhuhr time in -> locked by dhuhr: " + k);
        ok(!keys(FocusRules.reasons(c, D + 12 * H + 29 * M, 749, day(D, "100000", "morning", "quran"), null)).contains("pray:2"), "1 min before dhuhr -> not yet");
        ok(!keys(FocusRules.reasons(c, D + 7 * H, 420, day(D, "100000", "morning", "quran"), null)).contains("pray:1"), "sunrise never gates");
        k = keys(FocusRules.reasons(c, D + 16 * H, 960, day(D, "101100", "morning", "quran"), null));
        ok(k.isEmpty(), "evening adhkar not required by default");
        c.tasks.add("evening"); c.tasks.add("hifz");
        k = keys(FocusRules.reasons(c, D + 16 * H, 960, day(D, "101100", "morning", "quran"), null));
        ok(k.equals(List.of("evening", "hifz")), "evening (time-bound) before hifz: " + k);

        // --- adhkar windows: morning Fajr→Dhuhr, evening Asr→⅓ of the night (here 21:53) ---
        k = keys(FocusRules.reasons(c, D + 13 * H, 780, day(D, "101000", "quran", "hifz"), null));
        ok(!k.contains("morning"), "morning adhkar not required after Dhuhr: " + k);
        k = keys(FocusRules.reasons(c, D + 12 * H + 29 * M, 749, day(D, "100000", "quran", "hifz"), null));
        ok(k.contains("morning"), "morning adhkar still required just before Dhuhr: " + k);
        k = keys(FocusRules.reasons(c, D + 21 * H, 1260, day(D, "101111", "quran", "hifz"), null));
        ok(k.equals(List.of("evening")), "evening adhkar still open at 21:00: " + k);
        k = keys(FocusRules.reasons(c, D + 22 * H, 1320, day(D, "101111", "quran", "hifz"), null));
        ok(k.isEmpty(), "evening adhkar window closed at 22:00: " + k);
        // order: obligatory prayers first, then expiring adhkar, then Qur'an, then hifz
        k = keys(FocusRules.reasons(c, D + 16 * H, 960, day(D, "000000"), null));
        ok(k.equals(List.of("pray:0", "pray:2", "pray:3", "evening", "quran", "hifz")), "islamic order: " + k);
        k = keys(FocusRules.reasons(c, D + 6 * H, 360, day(D, "000000"), day(Y, "111111")));
        ok(k.equals(List.of("pray:0", "morning", "quran", "hifz")), "morning order: " + k);
        k = keys(FocusRules.reasons(c, D + 15 * H, 900, day(D, "101000", "morning", "quran", "hifz"), null));
        ok(k.isEmpty(), "evening not due before asr: " + k);

        // no location: times unknown
        long[] none = {-1, -1, -1, -1, -1, -1};
        FocusRules.Day nl = new FocusRules.Day(none, new int[6], new HashSet<>());
        ok(keys(FocusRules.reasons(c, D + 3 * H, 180, nl, null)).isEmpty(), "no times, 3am -> nothing due");
        ok(keys(FocusRules.reasons(c, D + 9 * H, 540, nl, null)).containsAll(List.of("morning", "quran", "hifz")), "no times, 9am -> tasks due");

        // prayers rule off
        FocusRules.Cfg np = on(); np.prayers = false;
        ok(keys(FocusRules.reasons(np, D + 13 * H, 780, day(D, "000000", "morning", "quran"), null)).isEmpty(), "prayer gate off");
        // lock off
        ok(FocusRules.reasons(new FocusRules.Cfg(), D + 13 * H, 780, day(D, "000000"), null).isEmpty(), "lock off -> never locked");

        // --- night lock ---
        FocusRules.Cfg n1 = on(); n1.night = true; n1.nightFrom = 23 * 60; n1.tasks.clear(); n1.prayers = false;
        ok(keys(FocusRules.reasons(n1, D + 23 * H + 5 * M, 1385, day(D, "111111"), null)).equals(List.of("night")), "23:05 night");
        ok(keys(FocusRules.reasons(n1, D + 22 * H, 1320, day(D, "111111"), null)).isEmpty(), "22:00 not night");
        ok(keys(FocusRules.reasons(n1, D + 2 * H, 120, day(D, "111111"), null)).equals(List.of("night")), "02:00 night");
        ok(keys(FocusRules.reasons(n1, D + 5 * H + M, 301, day(D, "111111"), null)).isEmpty(), "after fajr not night");
        n1.nightFrom = 30; // 00:30
        ok(keys(FocusRules.reasons(n1, D + 23 * H + 30 * M, 1410, day(D, "111111"), null)).isEmpty(), "after-midnight start: 23:30 free");
        ok(keys(FocusRules.reasons(n1, D + 1 * H, 60, day(D, "111111"), null)).equals(List.of("night")), "after-midnight start: 01:00 locked");

        // --- strictness ---
        FocusRules.Cfg cur = on();
        FocusRules.Cfg more = on(); more.apps.add("com.zhiliaoapp.musically"); more.tasks.add("hifz");
        FocusRules.Change ch = FocusRules.change(cur, more);
        ok(ch.pending == null && ch.now.key().equals(more.key()), "tighten applies now");
        FocusRules.Cfg less = on(); less.apps.clear();
        ch = FocusRules.change(cur, less);
        ok(ch.pending != null && ch.now.apps.contains("com.instagram.android"), "removing app waits");
        FocusRules.Cfg off = on(); off.on = false;
        ch = FocusRules.change(cur, off);
        ok(ch.now.on && ch.pending != null && !ch.pending.on, "turning off waits");
        FocusRules.Cfg mixed = on(); mixed.apps.clear(); mixed.apps.add("com.zhiliaoapp.musically");
        ch = FocusRules.change(cur, mixed);
        ok(ch.now.apps.containsAll(List.of("com.instagram.android", "com.zhiliaoapp.musically")) && ch.pending != null, "mixed: new app now, removal later");
        FocusRules.Cfg was = new FocusRules.Cfg();
        ch = FocusRules.change(was, on());
        ok(ch.pending == null && ch.now.on, "turning on applies now");
        ch = FocusRules.change(was, new FocusRules.Cfg());
        ok(ch.pending == null, "changes while off apply now");
        FocusRules.Cfg ni = on(); ni.night = true; ni.nightFrom = 23 * 60;
        FocusRules.Cfg later = on(); later.night = true; later.nightFrom = 30;
        ch = FocusRules.change(ni, later);
        ok(ch.pending != null && ch.now.nightFrom == 23 * 60, "later night start (00:30 vs 23:00) waits");
        FocusRules.Cfg earlier = on(); earlier.night = true; earlier.nightFrom = 22 * 60;
        ok(FocusRules.change(ni, earlier).pending == null, "earlier night start applies now");
        ok(FocusRules.change(ni, on()).pending != null, "dropping night lock waits");
        FocusRules.Cfg nightOffTimeChanged = on(); nightOffTimeChanged.nightFrom = 21 * 60;
        ok(FocusRules.change(on(), nightOffTimeChanged).pending == null, "time change with night off is not loosening");
        FocusRules.Cfg noSites = on(); noSites.sites = false;
        ok(FocusRules.change(cur, noSites).pending != null, "turning off website blocking waits");

        // --- sites ---
        Set<String> s = FocusRules.sitesFor(Set.of("com.instagram.android", "com.twitter.android", "com.google.android.youtube"));
        ok(FocusRules.blockedSite("https://www.instagram.com/reels", s), "instagram www");
        ok(FocusRules.blockedSite("instagram.com", s), "instagram bare");
        ok(FocusRules.blockedSite("m.youtube.com/watch?v=1", s), "m.youtube");
        ok(FocusRules.blockedSite("x.com/home", s), "x.com");
        ok(!FocusRules.blockedSite("netflix.com", s), "netflix not x.com");
        ok(!FocusRules.blockedSite("quran.com", s), "quran.com free");
        ok(!FocusRules.blockedSite("instagram reels tips", s), "search words are not a site");
        ok(!FocusRules.blockedSite("notinstagram.com", s), "lookalike host");
        ok(FocusRules.blockedSite("https://youtu.be/abc", s), "youtu.be");

        ok(!FocusRules.installerBlocked("islamify do you want to update this app? cancel update"), "installer update allowed");
        ok(!FocusRules.installerBlocked("islamify do you want to install an update to this existing app? install"), "older installer wording allowed");
        ok(!FocusRules.installerBlocked("islamify installing… app installed open done"), "installing/installed allowed");
        ok(FocusRules.installerBlocked("islamify do you want to uninstall this app? ok"), "uninstall blocked");
        ok(FocusRules.installerBlocked("islamify uninstall open"), "store page with uninstall blocked");

        System.out.println((n - fails) + "/" + n + " passed");
        if (fails > 0) System.exit(1);
    }
}
