package com.islamify.prayer;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Focus Lock enforcer. Watches which app is in front (it never reads or sends what you type):
 *  - a chosen app (or its website in a browser) while duties are due -> home + Islamify's lock screen
 *  - while the lock is on, any Settings / uninstall screen showing Islamify -> closed, so it can't be switched off on impulse
 */
public class FocusService extends AccessibilityService {
    private static final Set<String> SETTINGS = new HashSet<>(Arrays.asList(
            "com.android.settings", "com.samsung.android.settings", "com.miui.securitycenter", "com.coloros.safecenter",
            "com.oplus.safecenter", "com.huawei.systemmanager", "com.transsion.phonemaster", "com.samsung.accessibility", "com.google.android.marvin.talkback"));
    private static final Set<String> INSTALLERS = new HashSet<>(Arrays.asList(
            "com.google.android.packageinstaller", "com.android.packageinstaller", "com.miui.packageinstaller",
            "com.samsung.android.packageinstaller", "com.oplus.packageinstaller", "com.android.vending"));
    /** Address bars of common browsers. */
    private static final String[] URL_BARS = {
            "com.android.chrome:id/url_bar", "com.chrome.beta:id/url_bar", "com.brave.browser:id/url_bar",
            "com.microsoft.emmx:id/url_bar", "com.kiwibrowser.browser:id/url_bar", "com.opera.browser:id/url_field",
            "com.opera.mini.native:id/url_field", "com.opera.gx:id/url_field", "org.mozilla.firefox:id/mozac_browser_toolbar_url_view",
            "org.mozilla.firefox:id/url_bar_title", "com.sec.android.app.sbrowser:id/location_bar_edit_text",
            "com.duckduckgo.mobile.android:id/omnibarTextInput", "com.vivaldi.browser:id/url_bar",
            "com.transsion.phoenix:id/url_edit", "com.UCMobile.intl:id/titlebar_url"};
    /** Words that mark a dangerous Settings page even during the short window after Islamify opens Settings itself. */
    private static final String[] DANGER = {"uninstall", "force stop", "clear storage", "clear data", "accessibility",
            "deactivat", "device admin", "use islamify", "restricted setting"};

    static volatile long settingsGraceUntil = 0; // Islamify opened a harmless Settings page (battery, alarms...)

    private final Handler h = new Handler(Looper.getMainLooper());
    private FocusRules.Cfg cfg;
    private Set<String> sites;
    private int cfgVer = -1;
    private long cfgAt, reasonsAt, lastKick, lastScan;
    private int reasonsVer = -1;
    private boolean locked;
    private String front = "";

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            try {
                AccessibilityNodeInfo root = getRootInActiveWindow();
                if (root != null && root.getPackageName() != null) check(root.getPackageName().toString(), null, true);
            } catch (Exception ignored) { }
            h.postDelayed(this, 20_000);
        }
    };

    @Override protected void onServiceConnected() { h.postDelayed(tick, 20_000); }
    @Override public void onInterrupt() { }
    @Override public void onDestroy() { h.removeCallbacksAndMessages(null); super.onDestroy(); }

    private FocusRules.Cfg cfg() {
        long now = SystemClock.uptimeMillis();
        if (cfg == null || cfgVer != Focus.version || now - cfgAt > 60_000) {
            cfgVer = Focus.version;
            cfgAt = now;
            cfg = Focus.cfg(this);
            sites = FocusRules.sitesFor(cfg.apps);
        }
        return cfg;
    }

    private boolean locked() {
        long now = SystemClock.uptimeMillis();
        if (reasonsVer != Focus.version || now - reasonsAt > 15_000) {
            reasonsVer = Focus.version;
            reasonsAt = now;
            List<String[]> r = Focus.reasons(this, cfg());
            locked = !r.isEmpty();
        }
        return locked;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e == null || e.getPackageName() == null) return;
        String pkg = e.getPackageName().toString();
        int type = e.getEventType();
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) front = pkg;
        try { check(pkg, e, type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED); } catch (Exception ignored) { }
    }

    private void check(String pkg, AccessibilityEvent e, boolean stateChange) {
        if (pkg.equals(getPackageName()) || pkg.equals("com.android.systemui")) return;
        FocusRules.Cfg c = cfg();
        if (!c.on) return;
        long now = SystemClock.uptimeMillis();

        // 1. Self-protection: Settings / uninstall screens that show Islamify.
        if (SETTINGS.contains(pkg) || INSTALLERS.contains(pkg)) {
            if (!stateChange && now - lastScan < 500) return;
            lastScan = now;
            String text = screenText(getRootInActiveWindow());
            if (text.contains("islamify")) {
                // Installers: updating Islamify is fine (same signing key, the lock survives); only removing it is blocked.
                if (INSTALLERS.contains(pkg)) { if (FocusRules.installerBlocked(text)) kick("protect", true); return; }
                boolean grace = System.currentTimeMillis() < settingsGraceUntil;
                if (!grace || dangerous(text)) kick("protect", true);
            }
            return;
        }
        // Launchers with their own "Uninstall Islamify?" dialog.
        if (stateChange && e != null) {
            String t = String.valueOf(e.getText()).toLowerCase(Locale.ROOT);
            if (t.contains("islamify") && t.contains("ninstall")) { kick("protect", true); return; }
        }

        // 2. Locked apps.
        if (c.apps.contains(pkg)) {
            if (locked()) kick(pkg, false);
            return;
        }

        // 3. Their websites, in browsers.
        if (c.sites && !sites.isEmpty() && isBrowser(pkg)) {
            if (!stateChange && now - lastScan < 700) return;
            lastScan = now;
            String url = urlOf(getRootInActiveWindow());
            if (url != null && FocusRules.blockedSite(url, sites) && locked()) kick("site:" + FocusRules.host(url), true);
        }
    }

    private static boolean isBrowser(String pkg) {
        for (String id : URL_BARS) if (id.startsWith(pkg + ":")) return true;
        return false;
    }

    private static boolean dangerous(String text) {
        for (String d : DANGER) if (text.contains(d)) return true;
        return false;
    }

    private String urlOf(AccessibilityNodeInfo root) {
        if (root == null) return null;
        for (String id : URL_BARS) {
            if (root.getPackageName() == null || !id.startsWith(root.getPackageName() + ":")) continue;
            List<AccessibilityNodeInfo> l = root.findAccessibilityNodeInfosByViewId(id);
            if (l != null) for (AccessibilityNodeInfo n : l) if (n != null && n.getText() != null) return n.getText().toString();
        }
        return null;
    }

    /** Visible text of the window, lower-cased (bounded, so huge lists stay cheap). */
    private static String screenText(AccessibilityNodeInfo root) {
        StringBuilder sb = new StringBuilder();
        collect(root, sb, new int[]{0});
        return sb.toString().toLowerCase(Locale.ROOT);
    }

    private static void collect(AccessibilityNodeInfo n, StringBuilder sb, int[] count) {
        if (n == null || count[0]++ > 600) return;
        if (n.getText() != null) sb.append(n.getText()).append('\n');
        if (n.getContentDescription() != null) sb.append(n.getContentDescription()).append('\n');
        for (int i = 0; i < n.getChildCount(); i++) collect(n.getChild(i), sb, count);
    }

    private void kick(String why, boolean back) {
        long now = SystemClock.uptimeMillis();
        if (now - lastKick < 1500) return;
        lastKick = now;
        if (back) performGlobalAction(GLOBAL_ACTION_BACK);
        performGlobalAction(GLOBAL_ACTION_HOME);
        final Intent i = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                .putExtra("route", "#/focus/blocked/" + why.replaceAll("[^\\w.:-]", ""));
        h.postDelayed(() -> { try { startActivity(i); } catch (Exception ignored) { } }, 300);
    }
}
