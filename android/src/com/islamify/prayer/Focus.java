package com.islamify.prayer;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.provider.Settings;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Focus Lock: stored config, the 24-hour cooldown, and the current lock status. Rules live in FocusRules. */
final class Focus {
    private static final String K_CFG = "focus:cfg", K_PENDING = "focus:pending", K_AT = "focus:pendingAt";
    static volatile int version = 0; // bumped on every change so the service drops its cache

    static FocusRules.Cfg parse(String s) {
        FocusRules.Cfg c = new FocusRules.Cfg();
        if (s == null || s.isEmpty()) return c;
        try {
            JSONObject j = new JSONObject(s);
            c.on = j.optBoolean("on", false);
            c.prayers = j.optBoolean("prayers", true);
            c.night = j.optBoolean("night", false);
            c.sites = j.optBoolean("sites", true);
            c.nightFrom = Math.max(0, Math.min(1439, j.optInt("nightFrom", 23 * 60)));
            JSONArray a = j.optJSONArray("apps");
            if (a != null) for (int i = 0; i < a.length(); i++) if (!a.optString(i).isEmpty()) c.apps.add(a.optString(i));
            JSONArray t = j.optJSONArray("tasks");
            if (t != null) {
                c.tasks.clear();
                for (int i = 0; i < t.length(); i++) for (String k : FocusRules.TASKS) if (k.equals(t.optString(i))) c.tasks.add(k);
            }
        } catch (Exception ignored) { }
        return c;
    }

    static JSONObject toJson(FocusRules.Cfg c) {
        JSONObject j = new JSONObject();
        try {
            j.put("on", c.on); j.put("prayers", c.prayers); j.put("night", c.night); j.put("sites", c.sites);
            j.put("nightFrom", c.nightFrom);
            j.put("apps", new JSONArray(c.apps)); j.put("tasks", new JSONArray(c.tasks));
        } catch (Exception ignored) { }
        return j;
    }

    /** Current config; a pending change whose cooldown is over is applied here. */
    static synchronized FocusRules.Cfg cfg(Context ctx) {
        SharedPreferences p = Prefs.get(ctx);
        long at = p.getLong(K_AT, 0);
        if (at > 0 && System.currentTimeMillis() >= at) {
            p.edit().putString(K_CFG, p.getString(K_PENDING, "")).remove(K_PENDING).remove(K_AT).apply();
            version++;
        }
        // One-time, asked for by the user on 6 Dec 2026: switch the night lock off (they'll turn it on per night when they want it).
        if (!p.getBoolean("fix:nightOff1", false)) {
            SharedPreferences.Editor e = p.edit().putBoolean("fix:nightOff1", true);
            FocusRules.Cfg c = parse(p.getString(K_CFG, ""));
            if (c.night) { c.night = false; e.putString(K_CFG, toJson(c).toString()); }
            String pend = p.getString(K_PENDING, "");
            if (!pend.isEmpty()) { FocusRules.Cfg q = parse(pend); q.night = false; e.putString(K_PENDING, toJson(q).toString()); }
            e.apply();
            version++;
        }
        return parse(p.getString(K_CFG, ""));
    }

    /** Ask for a new config. Returns {now: cfg, pending: cfg|null, at: ms}. */
    static synchronized JSONObject request(Context ctx, String json) {
        SharedPreferences p = Prefs.get(ctx);
        FocusRules.Cfg next = parse(json);
        if (next.on && next.apps.isEmpty()) next.on = false;
        FocusRules.Change ch = FocusRules.change(cfg(ctx), next);
        SharedPreferences.Editor e = p.edit().putString(K_CFG, toJson(ch.now).toString());
        long at = 0;
        if (ch.pending != null) {
            at = System.currentTimeMillis() + FocusRules.COOLDOWN;
            e.putString(K_PENDING, toJson(ch.pending).toString()).putLong(K_AT, at);
        } else {
            e.remove(K_PENDING).remove(K_AT);
        }
        e.apply();
        version++;
        JSONObject r = new JSONObject();
        try { r.put("pending", ch.pending != null); r.put("at", at); } catch (Exception ignored) { }
        return r;
    }

    static synchronized void cancelPending(Context ctx) {
        Prefs.get(ctx).edit().remove(K_PENDING).remove(K_AT).apply();
        version++;
    }

    /** Reasons the chosen apps are locked right now (empty = free). */
    static List<String[]> reasons(Context ctx, FocusRules.Cfg c) {
        SharedPreferences p = Prefs.get(ctx);
        Calendar now = Calendar.getInstance();
        Calendar y = (Calendar) now.clone();
        y.add(Calendar.DAY_OF_MONTH, -1);
        return FocusRules.reasons(c, now.getTimeInMillis(), now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE), day(p, now), day(p, y));
    }

    private static FocusRules.Day day(SharedPreferences p, Calendar c) {
        String dk = Prefs.dateKey(c);
        Set<String> done = new HashSet<>();
        for (String h : Prefs.HABITS) if (Prefs.done(p, dk, h)) done.add(h);
        return new FocusRules.Day(Prefs.timesFor(p, c), Prefs.log(p, dk), done);
    }

    static boolean serviceOn(Context ctx) {
        String s = Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (s == null) return false;
        String me = new ComponentName(ctx, FocusService.class).flattenToString();
        String shortName = new ComponentName(ctx, FocusService.class).flattenToShortString();
        for (String part : s.split(":")) if (part.equalsIgnoreCase(me) || part.equalsIgnoreCase(shortName)) return true;
        return false;
    }

    /** Everything the Focus page needs. */
    static String state(Context ctx) {
        SharedPreferences p = Prefs.get(ctx);
        FocusRules.Cfg c = cfg(ctx);
        JSONObject o = new JSONObject();
        try {
            o.put("cfg", toJson(c));
            String pend = p.getString(K_PENDING, "");
            o.put("pending", pend.isEmpty() ? JSONObject.NULL : toJson(parse(pend)));
            o.put("pendingAt", p.getLong(K_AT, 0));
            JSONArray rs = new JSONArray();
            for (String[] r : reasons(ctx, c)) rs.put(new JSONArray().put(r[0]).put(r[1]).put(r[2]));
            o.put("reasons", rs);
            o.put("service", serviceOn(ctx));
            o.put("sdk", android.os.Build.VERSION.SDK_INT);
            o.put("names", new JSONObject(p.getString("focus:names", "{}")));
        } catch (Exception ignored) { }
        return o.toString();
    }

    static void saveNames(Context ctx, String json) {
        try { new JSONObject(json); Prefs.get(ctx).edit().putString("focus:names", json).apply(); } catch (Exception ignored) { }
    }

    /** Launchable apps: [{p, n, i (small PNG as base64)}], sorted by name. */
    static String apps(Context ctx) {
        PackageManager pm = ctx.getPackageManager();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> list = pm.queryIntentActivities(main, 0);
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<>();
        int px = (int) (36 * ctx.getResources().getDisplayMetrics().density);
        java.util.ArrayList<JSONObject> rows = new java.util.ArrayList<>();
        for (ResolveInfo ri : list) {
            String pkg = ri.activityInfo.packageName;
            if (pkg.equals(ctx.getPackageName()) || !seen.add(pkg)) continue;
            try {
                JSONObject j = new JSONObject();
                j.put("p", pkg);
                j.put("n", String.valueOf(ri.loadLabel(pm)));
                j.put("i", iconB64(ri.loadIcon(pm), px));
                rows.add(j);
            } catch (Exception ignored) { }
        }
        rows.sort((a, b) -> a.optString("n").compareToIgnoreCase(b.optString("n")));
        for (JSONObject j : rows) out.put(j);
        return out.toString();
    }

    private static String iconB64(Drawable d, int px) {
        try {
            Bitmap b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(b);
            d.setBounds(0, 0, px, px);
            d.draw(cv);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.PNG, 100, bos);
            return Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }
}
