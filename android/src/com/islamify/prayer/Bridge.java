package com.islamify.prayer;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;

/** window.Android — the API the web app uses to talk to the phone. */
final class Bridge {
    private final MainActivity a;
    private final SharedPreferences p;

    Bridge(MainActivity a) {
        this.a = a;
        this.p = Prefs.get(a);
    }

    @JavascriptInterface public String getSettings() { return Prefs.toJson(p).toString(); }

    @JavascriptInterface
    public void setSettings(String json) {
        try { Prefs.fromJson(p, new JSONObject(json)); } catch (JSONException ignored) { }
        Scheduler.scheduleAll(a);
    }

    @JavascriptInterface
    public String getTimes(String date) {
        Calendar day = Prefs.parseDate(date);
        long[] t = Prefs.timesFor(p, day);
        JSONObject o = new JSONObject();
        try {
            JSONArray arr = new JSONArray();
            for (long v : t) arr.put(v);
            boolean fri = day.get(Calendar.DAY_OF_WEEK) == Calendar.FRIDAY;
            o.put("times", arr);
            o.put("friday", fri);
            o.put("jumuah", fri && t[2] > 0 ? Prefs.jumuahTime(p, day, t[2]) : t[2]);
        } catch (JSONException ignored) { }
        return o.toString();
    }

    @JavascriptInterface
    public String getLog(String from, int days) {
        JSONObject o = new JSONObject();
        Calendar c = Prefs.parseDate(from);
        try {
            for (int d = 0; d < Math.min(days, 400); d++) {
                String k = Prefs.dateKey(c);
                int[] l = Prefs.log(p, k);
                JSONArray arr = new JSONArray();
                for (int v : l) arr.put(v);
                o.put(k, arr);
                c.add(Calendar.DAY_OF_MONTH, 1);
            }
        } catch (JSONException ignored) { }
        return o.toString();
    }

    @JavascriptInterface
    public void setLog(String date, int idx, int status) {
        Prefs.setLog(p, date, idx, status);
        Focus.version++;
        Notif.cancel(a, Notif.checkId(idx));
        Notif.cancel(a, Notif.prayerId(idx));
        Scheduler.scheduleAll(a);
    }

    @JavascriptInterface
    public String getDone(String from, int days) {
        JSONObject o = new JSONObject();
        Calendar c = Prefs.parseDate(from);
        try {
            for (int d = 0; d < Math.min(days, 400); d++) {
                String k = Prefs.dateKey(c);
                JSONObject day = new JSONObject();
                for (String h : Prefs.HABITS) if (Prefs.done(p, k, h)) day.put(h, true);
                o.put(k, day);
                c.add(Calendar.DAY_OF_MONTH, 1);
            }
        } catch (JSONException ignored) { }
        return o.toString();
    }

    @JavascriptInterface
    public void setDone(String date, String key, boolean v) {
        Prefs.setDone(p, date, key, v);
        Focus.version++;
        if (v) Notif.cancel(a, Notif.habitId(key));
        Scheduler.scheduleAll(a);
    }

    @JavascriptInterface public void requestLocation() { a.runOnUiThread(a::fetchLocation); }

    @JavascriptInterface
    public String health() {
        JSONObject o = new JSONObject();
        try {
            NotificationManager nm = a.getSystemService(NotificationManager.class);
            AlarmManager am = a.getSystemService(AlarmManager.class);
            PowerManager pm = a.getSystemService(PowerManager.class);
            o.put("notifications", nm.areNotificationsEnabled());
            o.put("exact", Scheduler.canExact(am));
            o.put("battery", pm.isIgnoringBatteryOptimizations(a.getPackageName()));
            o.put("fullscreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
            o.put("location", Prefs.hasLocation(p));
            o.put("mic", a.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED);
            o.put("nextAlarm", p.getString("nextInfo", ""));
        } catch (JSONException ignored) { }
        return o.toString();
    }

    @JavascriptInterface public void openSystem(String which) { a.runOnUiThread(() -> a.openSystem(which)); }
    @JavascriptInterface public void requestPermission(String which) { a.runOnUiThread(() -> a.requestPerm(which)); }
    @JavascriptInterface public void testAlarm(int seconds) { Scheduler.scheduleTest(a, Math.max(5, seconds) * 1000L); }
    @JavascriptInterface public void startSpeech(String lang) { a.runOnUiThread(() -> a.speech.start(lang)); }
    @JavascriptInterface public void stopSpeech() { a.runOnUiThread(() -> a.speech.stop()); }
    @JavascriptInterface public void speak(String text, String lang, float rate, String id) { a.runOnUiThread(() -> a.tts.speak(text, lang, rate, id)); }
    @JavascriptInterface public void stopSpeaking() { a.runOnUiThread(() -> a.tts.stop()); }

    @JavascriptInterface
    public void vibrate(int ms) {
        try {
            Vibrator v = a.getSystemService(Vibrator.class);
            if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createOneShot(Math.max(1, Math.min(ms, 1000)), VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) { }
    }

    @JavascriptInterface public void toast(String s) { a.runOnUiThread(() -> Toast.makeText(a, s, Toast.LENGTH_SHORT).show()); }

    @JavascriptInterface
    public void keepAwake(boolean on) {
        a.runOnUiThread(() -> {
            if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    @JavascriptInterface
    public String info() {
        JSONObject m = WebAssets.manifest(a);
        JSONObject o = new JSONObject();
        try {
            o.put("nativeVersion", Updater.nativeVersion(a));
            o.put("webVersion", m.optInt("version", 0));
            o.put("base", m.optString("base", ""));
        } catch (JSONException ignored) { }
        return o.toString();
    }

    @JavascriptInterface public void checkUpdate() { Updater.checkAsync(a, true); }
    @JavascriptInterface public void setBars(String color, boolean lightIcons) { a.runOnUiThread(() -> a.setBars(color, lightIcons)); }
    @JavascriptInterface public String insets() { return a.insetsJson; }
    @JavascriptInterface public void reload() { a.runOnUiThread(() -> a.web.reload()); }

    @JavascriptInterface
    public void share(String text) {
        a.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            try { a.startActivity(Intent.createChooser(i, "Share")); } catch (Exception ignored) { }
        });
    }

    // ---- v3 ----
    @JavascriptInterface public boolean saveFile(String name, String text, boolean silent) {
        String safe = name == null ? "islamify-backup.json" : name.replaceAll("[^A-Za-z0-9._-]", "_");
        boolean ok = a.saveFile(safe, text == null ? "" : text);
        if (!silent) toast(ok ? "Saved to Downloads/Islamify/" + safe : "Could not save the file");
        return ok;
    }
    @JavascriptInterface public void pickFile() { a.runOnUiThread(a::pickFile); }
    @JavascriptInterface public void pickAlarmSound(String kind) { a.runOnUiThread(() -> a.pickAlarmSound(kind)); }
    @JavascriptInterface public String alarmSoundName(String kind) { return a.soundName(kind == null ? "prayer" : kind); }
    @JavascriptInterface public void refreshLocation() { a.runOnUiThread(a::refreshLocation); }
    @JavascriptInterface public String focusState() { return Focus.state(a); }
    @JavascriptInterface public String focusRequest(String json) { return Focus.request(a, json).toString(); }
    @JavascriptInterface public void focusCancel() { Focus.cancelPending(a); }
    @JavascriptInterface public void focusNames(String json) { Focus.saveNames(a, json); }
    @JavascriptInterface public String listApps() { return Focus.apps(a); }
    @JavascriptInterface public void updateWidget() { Widget.refresh(a); }

    // ---- v4 ----
    @JavascriptInterface public void getFix() { a.runOnUiThread(a::getFix); }
    @JavascriptInterface
    public void setSpeechHints(String json) {
        java.util.ArrayList<String> list = new java.util.ArrayList<>();
        try {
            JSONArray arr = new JSONArray(json);
            for (int i = 0; i < arr.length() && i < 60; i++) list.add(arr.optString(i));
        } catch (JSONException ignored) { }
        a.speech.setHints(list);
    }

    @JavascriptInterface
    public void openUrl(String url) {
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) return;
        a.runOnUiThread(() -> {
            try { a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
        });
    }
}
