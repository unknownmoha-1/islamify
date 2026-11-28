package com.islamify.prayer;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class Prefs {
    static final String[] NAMES = {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"};
    /** 0 = off, 1 = notification, 2 = loud alarm */
    static final int[] DEF_MODE = {2, 0, 1, 1, 1, 1};

    static final String[] INT_KEYS = {"method", "asr", "jumMode", "jumPreMode", "jumPre",
            "hbCheck", "hbMorning", "hbEvening", "hbSleep", "hbHifz", "hbKahf", "hbFast",
            "suhoorMode", "suhoorMin", "iftarAlert",
            "mosqueOn", "mosqueRemind", "mosqueMask", "walkMin", "mosquePrep"};
    static final int[] INT_DEFS = {0, 0, 2, 2, 60, 1, 1, 1, 1, 1, 1, 0, 2, 45, 1, 0, 1, 61, 3, 5};
    static final String[] STR_KEYS = {"jumTime", "lat", "lng", "place", "sleepTime", "hifzTime", "fastDays", "iqamah"};
    static final String[] STR_DEFS = {"", "", "", "", "22:30", "", "", ""};
    static final int[] DEF_IQAMAH = {20, 0, 15, 10, 5, 15};

    /** Minutes after the adhan when the mosque's jama'ah starts. */
    static int iqamah(SharedPreferences p, int i) {
        String[] a = s(p, "iqamah").split(",");
        try { if (i < a.length && !a[i].trim().isEmpty()) return Math.max(0, Math.min(90, Integer.parseInt(a[i].trim()))); } catch (Exception ignored) { }
        return DEF_IQAMAH[i];
    }
    static final String[] HABITS = {"morning", "evening", "sleep", "hifz", "quran", "kahf", "fast"};

    static SharedPreferences get(Context c) {
        return c.getSharedPreferences("islamify", Context.MODE_PRIVATE);
    }

    static int i(SharedPreferences p, String k) {
        for (int n = 0; n < INT_KEYS.length; n++) if (INT_KEYS[n].equals(k)) return p.getInt(k, INT_DEFS[n]);
        return p.getInt(k, 0);
    }

    static String s(SharedPreferences p, String k) {
        for (int n = 0; n < STR_KEYS.length; n++) if (STR_KEYS[n].equals(k)) return p.getString(k, STR_DEFS[n]);
        return p.getString(k, "");
    }

    static int mode(SharedPreferences p, int i) {
        return p.getInt("mode" + i, DEF_MODE[i]);
    }

    static boolean isFastDay(SharedPreferences p, String dateKey) {
        String f = s(p, "fastDays");
        return !f.isEmpty() && ("," + f + ",").contains("," + dateKey + ",");
    }

    /** Chosen alarm sound for a kind ("prayer" or "suhoor"), or null for the system default. */
    static String sound(SharedPreferences p, String kind) {
        String u = p.getString("sound:" + kind, "");
        if (u.isEmpty() && !"prayer".equals(kind)) u = p.getString("sound:prayer", "");
        return u.isEmpty() ? null : u;
    }

    static boolean hasLocation(SharedPreferences p) {
        return !s(p, "lat").isEmpty() && !s(p, "lng").isEmpty();
    }

    static double num(SharedPreferences p, String k) {
        try { return Double.parseDouble(p.getString(k, "0")); } catch (Exception e) { return 0; }
    }

    // ---------- settings <-> JSON (for the web UI) ----------

    static JSONObject toJson(SharedPreferences p) {
        JSONObject o = new JSONObject();
        try {
            JSONArray modes = new JSONArray(), adj = new JSONArray();
            for (int i = 0; i < 6; i++) { modes.put(mode(p, i)); adj.put(p.getInt("adj" + i, 0)); }
            o.put("modes", modes);
            o.put("adj", adj);
            for (String k : INT_KEYS) o.put(k, i(p, k));
            for (String k : STR_KEYS) o.put(k, s(p, k));
        } catch (JSONException ignored) {
        }
        return o;
    }

    static void fromJson(SharedPreferences p, JSONObject j) {
        SharedPreferences.Editor e = p.edit();
        JSONArray modes = j.optJSONArray("modes"), adj = j.optJSONArray("adj");
        for (int i = 0; i < 6; i++) {
            if (modes != null && i < modes.length()) e.putInt("mode" + i, Math.max(0, Math.min(2, modes.optInt(i))));
            if (adj != null && i < adj.length()) e.putInt("adj" + i, Math.max(-120, Math.min(120, adj.optInt(i))));
        }
        for (String k : INT_KEYS) if (j.has(k)) e.putInt(k, j.optInt(k));
        for (String k : STR_KEYS) if (j.has(k)) e.putString(k, j.optString(k, ""));
        e.apply();
    }

    // ---------- dates ----------

    static String dateKey(Calendar c) {
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    static Calendar parseDate(String s) {
        Calendar c = Calendar.getInstance();
        try {
            String[] a = s.split("-");
            c.clear();
            c.set(Integer.parseInt(a[0]), Integer.parseInt(a[1]) - 1, Integer.parseInt(a[2]), 12, 0, 0);
        } catch (Exception ignored) {
            c = Calendar.getInstance();
        }
        return c;
    }

    // ---------- prayer log: "log:YYYY-MM-DD" -> 6 digits (0 none, 1 on time, 2 jama'ah, 3 late, 4 missed) ----------

    static int[] log(SharedPreferences p, String date) {
        String v = p.getString("log:" + date, "000000");
        int[] r = new int[6];
        for (int i = 0; i < 6 && i < v.length(); i++) r[i] = Character.digit(v.charAt(i), 10);
        return r;
    }

    static void setLog(SharedPreferences p, String date, int idx, int status) {
        if (idx < 0 || idx > 5) return;
        char[] v = p.getString("log:" + date, "000000").toCharArray();
        if (v.length < 6) v = "000000".toCharArray();
        v[idx] = (char) ('0' + Math.max(0, Math.min(9, status)));
        p.edit().putString("log:" + date, new String(v)).apply();
    }

    static boolean done(SharedPreferences p, String date, String key) {
        return p.getBoolean("done:" + date + ":" + key, false);
    }

    static void setDone(SharedPreferences p, String date, String key, boolean v) {
        p.edit().putBoolean("done:" + date + ":" + key, v).apply();
    }

    // ---------- prayer times ----------

    /** Epoch millis for {fajr, sunrise, dhuhr, asr, maghrib, isha} on the given day; -1 if unavailable. */
    static long[] timesFor(SharedPreferences p, Calendar day) {
        int y = day.get(Calendar.YEAR), m = day.get(Calendar.MONTH) + 1, d = day.get(Calendar.DAY_OF_MONTH);
        long[] out = new long[6];
        if (!hasLocation(p)) { java.util.Arrays.fill(out, -1); return out; }
        TimeZone tz = TimeZone.getDefault();
        Calendar c = Calendar.getInstance(tz);
        c.clear();
        c.set(y, m - 1, d, 12, 0, 0);
        double tzH = tz.getOffset(c.getTimeInMillis()) / 3600000.0;
        double[] h = PrayTimes.compute(y, m, d, num(p, "lat"), num(p, "lng"), tzH, i(p, "method"), i(p, "asr") == 1);
        for (int i = 0; i < 6; i++) {
            if (Double.isNaN(h[i])) { out[i] = -1; continue; }
            int mins = (int) Math.round(h[i] * 60) + p.getInt("adj" + i, 0);
            c.clear();
            c.set(y, m - 1, d, 0, 0, 0);
            c.add(Calendar.MINUTE, mins);
            out[i] = c.getTimeInMillis();
        }
        return out;
    }

    /** Jumu'ah time: the user's masjid time if set, otherwise Dhuhr. */
    static long jumuahTime(SharedPreferences p, Calendar day, long dhuhr) {
        long t = timeOnDay(day, s(p, "jumTime"), true);
        return t < 0 ? dhuhr : t;
    }

    static long timeOnDay(Calendar day, String hm, boolean pmHeuristic) {
        int v = parseHm(hm, pmHeuristic);
        if (v < 0) return -1;
        Calendar c = (Calendar) day.clone();
        c.set(Calendar.HOUR_OF_DAY, v / 60);
        c.set(Calendar.MINUTE, v % 60);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    /** "13:30" -> minutes of day. With pmHeuristic, 1:00-6:59 is treated as PM (used for Jumu'ah). */
    static int parseHm(String s, boolean pmHeuristic) {
        if (s == null) return -1;
        Matcher m = Pattern.compile("^\\s*(\\d{1,2})\\s*[:.]\\s*(\\d{2})\\s*$").matcher(s);
        if (!m.find()) return -1;
        int h = Integer.parseInt(m.group(1)), min = Integer.parseInt(m.group(2));
        if (h > 23 || min > 59) return -1;
        if (pmHeuristic && h >= 1 && h <= 6) h += 12;
        return h * 60 + min;
    }
}
