package com.islamify.prayer;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.database.Cursor;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Hosts the Islamify web app in a WebView, served from the APK or the latest live update. */
public class MainActivity extends Activity {
    static final String HOST = "app.islamify.local";
    static final String ORIGIN = "https://" + HOST + "/";
    static final int REQ_GENERAL = 1, REQ_LOCATION = 2, REQ_MIC = 5, REQ_WEB_MIC = 6;
    static final int PICK_FILE = 20, PICK_SOUND = 21, PICK_SOUND_FILE = 22;

    private static WeakReference<MainActivity> current;

    WebView web;
    Speech speech;
    Tts tts;
    volatile String insetsJson = "{\"top\":0,\"bottom\":0}";
    private FrameLayout root;
    private SharedPreferences p;
    private LocationManager lm;
    private LocationListener ll;
    private boolean lightBars;
    private PermissionRequest pendingWebPerm;
    private String pendingSoundKind = "prayer";

    /** Send an event to the web app: window.__native(type, data). Safe from any thread. */
    static void emit(String type, String json) {
        MainActivity a = current == null ? null : current.get();
        if (a == null) return;
        a.runOnUiThread(() -> {
            if (a.web != null) a.web.evaluateJavascript("window.__native&&window.__native(" + JSONObject.quote(type) + ","
                    + (json == null ? "null" : json) + ")", null);
        });
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = new WeakReference<>(this);
        p = Prefs.get(this);
        Notif.ensure(this);
        WebAssets.init(this);

        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF07130F);
        web = new WebView(this);
        web.setBackgroundColor(0xFF07130F);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        speech = new Speech(this);
        tts = new Tts(this);
        web.addJavascriptInterface(new Bridge(this), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.isEmpty() || path.equals("/")) path = "/index.html";
                path = path.substring(1);
                Map<String, String> h = new HashMap<>();
                h.put("Cache-Control", "no-cache");
                h.put("Access-Control-Allow-Origin", "*");
                try {
                    InputStream in = WebAssets.open(MainActivity.this, path);
                    return new WebResourceResponse(WebAssets.mime(path), WebAssets.isText(path) ? "utf-8" : null, 200, "OK", h, in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // Lets the web app record audio (AI deep recitation check) once the app has mic permission.
            @Override
            public void onPermissionRequest(PermissionRequest r) {
                runOnUiThread(() -> {
                    boolean audio = false;
                    for (String res : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) audio = true;
                    if (!audio || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        pendingWebPerm = r;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_WEB_MIC);
                    }
                });
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        // Edge-to-edge: the web app draws behind the status bar; we pass the inset to CSS.
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(0xFF07130F);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
        root.setOnApplyWindowInsetsListener((v, ins) -> {
            int top, bottom, left, right;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                top = ins.getInsets(WindowInsets.Type.statusBars()).top;
                bottom = bars.bottom; left = bars.left; right = bars.right;
            } else {
                top = ins.getSystemWindowInsetTop();
                bottom = ins.getSystemWindowInsetBottom();
                left = ins.getSystemWindowInsetLeft();
                right = ins.getSystemWindowInsetRight();
            }
            v.setPadding(left, 0, right, bottom);
            float d = getResources().getDisplayMetrics().density;
            insetsJson = String.format(Locale.US, "{\"top\":%.1f,\"bottom\":0}", top / d);
            emit("insets", insetsJson);
            return ins;
        });
        setContentView(root);

        web.loadUrl(ORIGIN + "index.html" + routeOf(getIntent()));
        Scheduler.scheduleAll(this);
        Updater.checkAsync(this, false);
    }

    private static String routeOf(Intent i) {
        String r = i == null ? null : i.getStringExtra("route");
        return r != null && r.startsWith("#") ? r : "";
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String r = routeOf(i);
        if (!r.isEmpty() && web != null) web.evaluateJavascript("location.hash=" + JSONObject.quote(r), null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        Scheduler.scheduleAll(this);
        emit("resume", "{}");
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (speech != null) speech.stop();
    }

    @Override
    protected void onDestroy() {
        if (lm != null && ll != null) lm.removeUpdates(ll);
        if (speech != null) speech.stop();
        if (tts != null) tts.shutdown();
        if (current != null && current.get() == this) current = null;
        if (web != null) web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.__back?window.__back():false", v -> {
            if ("true".equals(v)) return;
            if (web.canGoBack()) web.goBack();
            else moveTaskToBack(true);
        });
    }

    // ---------------- precise one-off fix (mosque check-in) ----------------

    private LocationListener fixL;
    private Location fixBest;

    /** Listens to GPS + network for up to 15 s and emits the best reading as 'fix' {lat,lng,acc}. Does not change settings. */
    void getFix() {
        if (!hasLocPerm()) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
            emit("fix", "{\"error\":\"permission\"}");
            return;
        }
        LocationManager m = getSystemService(LocationManager.class);
        if (fixL != null) { try { m.removeUpdates(fixL); } catch (Exception ignored) { } }
        fixBest = null;
        final android.os.Handler hd = new android.os.Handler(Looper.getMainLooper());
        final Runnable done = new Runnable() {
            boolean sent;
            @Override public void run() {
                if (sent) return;
                sent = true;
                hd.removeCallbacksAndMessages(null);
                try { m.removeUpdates(fixL); } catch (Exception ignored) { }
                Location l = fixBest;
                if (l == null) {
                    // fall back to a very recent last-known reading
                    try {
                        for (String pr : m.getProviders(true)) {
                            Location k = m.getLastKnownLocation(pr);
                            if (k != null && System.currentTimeMillis() - k.getTime() < 120000 && (l == null || k.getAccuracy() < l.getAccuracy())) l = k;
                        }
                    } catch (SecurityException ignored) { }
                }
                if (l == null) { emit("fix", "{\"error\":\"nofix\"}"); return; }
                emit("fix", String.format(Locale.US, "{\"lat\":%.7f,\"lng\":%.7f,\"acc\":%.1f}", l.getLatitude(), l.getLongitude(), l.hasAccuracy() ? l.getAccuracy() : 50f));
            }
        };
        fixL = new LocationListener() {
            @Override public void onLocationChanged(Location l) {
                if (fixBest == null || (l.hasAccuracy() && l.getAccuracy() < fixBest.getAccuracy())) fixBest = l;
                if (fixBest.hasAccuracy() && fixBest.getAccuracy() <= 20) done.run();
            }
            @Override public void onProviderEnabled(String s) { }
            @Override public void onProviderDisabled(String s) { }
            @Override public void onStatusChanged(String s, int st, Bundle b) { }
        };
        boolean any = false;
        try {
            for (String pr : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                if (m.isProviderEnabled(pr)) { m.requestLocationUpdates(pr, 0, 0, fixL, Looper.getMainLooper()); any = true; }
            }
        } catch (SecurityException e) {
            emit("fix", "{\"error\":\"permission\"}");
            return;
        }
        if (!any) { emit("fix", "{\"error\":\"off\"}"); return; }
        hd.postDelayed(done, 15000);
    }

    // ---------------- files ----------------

    /** Writes Downloads/Islamify/<name>, replacing an existing file of that name. */
    boolean saveFile(String name, String text) {
        byte[] data = text.getBytes(StandardCharsets.UTF_8);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = getContentResolver();
                Uri coll = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                String rel = Environment.DIRECTORY_DOWNLOADS + "/Islamify/";
                Uri target = null;
                try (Cursor c = cr.query(coll, new String[]{MediaStore.MediaColumns._ID},
                        MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + "=?",
                        new String[]{name, rel}, null)) {
                    if (c != null && c.moveToFirst()) target = ContentUris.withAppendedId(coll, c.getLong(0));
                }
                if (target == null) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, rel);
                    target = cr.insert(coll, v);
                }
                if (target == null) return false;
                try (OutputStream o = cr.openOutputStream(target, "wt")) { o.write(data); }
            } else {
                File dir = new File(getExternalFilesDir(null), "Islamify");
                if (!dir.exists() && !dir.mkdirs()) return false;
                try (OutputStream o = new FileOutputStream(new File(dir, name))) { o.write(data); }
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    void pickFile() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { startActivityForResult(i, PICK_FILE); } catch (Exception e) { emit("file", "{\"error\":\"no-picker\"}"); }
    }

    /** spec: "prayer" | "suhoor"; suffix ":file" picks an audio file (e.g. an adhan mp3), ":reset" restores the default. */
    void pickAlarmSound(String spec) {
        String kind = spec == null ? "prayer" : spec.split(":")[0];
        pendingSoundKind = kind.isEmpty() ? "prayer" : kind;
        if (spec != null && spec.endsWith(":reset")) {
            p.edit().remove("sound:" + pendingSoundKind).apply();
            emitSound();
            return;
        }
        try {
            if (spec != null && spec.endsWith(":file")) {
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*"), PICK_SOUND_FILE);
            } else {
                String cur = p.getString("sound:" + pendingSoundKind, "");
                Intent i = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM | RingtoneManager.TYPE_RINGTONE)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "suhoor".equals(pendingSoundKind) ? "Suhoor alarm sound" : "Prayer alarm sound")
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
                        .putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, cur.isEmpty() ? RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) : Uri.parse(cur));
                startActivityForResult(i, PICK_SOUND);
            }
        } catch (Exception e) {
            android.widget.Toast.makeText(this, "No sound picker on this phone", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    String soundName(String kind) {
        String u = p.getString("sound:" + kind, "");
        if (u.isEmpty()) return "";
        Uri uri = Uri.parse(u);
        if (DocumentsContractHelper.isDocument(uri)) {
            try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0).replaceAll("\\.[^.]+$", "");
            } catch (Exception ignored) { }
        }
        try {
            Ringtone r = RingtoneManager.getRingtone(this, uri);
            if (r != null) return r.getTitle(this);
        } catch (Exception ignored) { }
        return "Custom sound";
    }

    private static final class DocumentsContractHelper {
        static boolean isDocument(Uri u) { return u.toString().contains("/document/"); }
    }

    private void emitSound() {
        try {
            JSONObject o = new JSONObject();
            o.put("kind", pendingSoundKind);
            o.put("name", soundName(pendingSoundKind));
            emit("alarmSound", o.toString());
        } catch (Exception ignored) { }
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == PICK_FILE) {
            if (res != RESULT_OK || data == null || data.getData() == null) { emit("file", "{\"error\":\"cancelled\"}"); return; }
            Uri u = data.getData();
            new Thread(() -> {
                try (InputStream in = getContentResolver().openInputStream(u);
                     BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                    StringBuilder sb = new StringBuilder();
                    char[] buf = new char[8192];
                    int n;
                    while ((n = r.read(buf)) > 0) {
                        sb.append(buf, 0, n);
                        if (sb.length() > 20_000_000) throw new IOException("too big");
                    }
                    JSONObject o = new JSONObject();
                    o.put("text", sb.toString());
                    emit("file", o.toString());
                } catch (Exception e) {
                    emit("file", "{\"error\":\"read\"}");
                }
            }).start();
        } else if (req == PICK_SOUND) {
            if (res != RESULT_OK || data == null) return;
            Uri u = data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
            if (u == null || RingtoneManager.isDefault(u)) p.edit().remove("sound:" + pendingSoundKind).apply();
            else p.edit().putString("sound:" + pendingSoundKind, u.toString()).apply();
            emitSound();
        } else if (req == PICK_SOUND_FILE) {
            if (res != RESULT_OK || data == null || data.getData() == null) return;
            Uri u = data.getData();
            try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception ignored) { }
            p.edit().putString("sound:" + pendingSoundKind, u.toString()).apply();
            emitSound();
        }
    }

    // ---------------- called from Bridge ----------------

    void setBars(String color, boolean lightIcons) {
        int c;
        try { c = Color.parseColor(color); } catch (Exception e) { c = 0xFF07130F; }
        root.setBackgroundColor(c);
        web.setBackgroundColor(c);
        getWindow().setNavigationBarColor(c);
        lightBars = lightIcons;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ic = getWindow().getInsetsController();
            if (ic != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                ic.setSystemBarsAppearance(lightIcons ? 0 : mask, mask);
            }
        } else {
            int f = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
            if (!lightIcons) f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            root.setSystemUiVisibility(f);
        }
    }

    private Uri pkgUri() { return Uri.parse("package:" + getPackageName()); }

    void openSystem(String which) {
        Intent i;
        FocusService.settingsGraceUntil = System.currentTimeMillis() + 60_000;
        switch (which == null ? "" : which) {
            case "accessibility": i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS); break;
            case "battery": i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkgUri()); break;
            case "exact": i = new Intent(Build.VERSION.SDK_INT >= 31 ? Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM : Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri()); break;
            case "fullscreen": i = new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", pkgUri()); break;
            case "notifications": i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()); break;
            case "location": i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS); break;
            default: i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri());
        }
        try {
            startActivity(i);
        } catch (Exception e) {
            try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri())); } catch (Exception ignored) { }
        }
    }

    void requestPerm(String which) {
        FocusService.settingsGraceUntil = System.currentTimeMillis() + 60_000;
        if ("notifications".equals(which)) {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_GENERAL);
            } else if (!getSystemService(android.app.NotificationManager.class).areNotificationsEnabled()) {
                openSystem("notifications");
            } else {
                emit("permission", "{\"which\":\"notifications\",\"granted\":true}");
            }
        } else if ("location".equals(which)) {
            fetchLocation();
        } else if ("mic".equals(which)) {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            } else {
                emit("permission", "{\"which\":\"mic\",\"granted\":true}");
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        for (int i = 0; i < perms.length; i++) {
            boolean g = i < res.length && res[i] == PackageManager.PERMISSION_GRANTED;
            String which = perms[i].contains("LOCATION") ? "location" : perms[i].contains("RECORD_AUDIO") ? "mic" : "notifications";
            emit("permission", "{\"which\":\"" + which + "\",\"granted\":" + g + "}");
        }
        if (code == REQ_LOCATION && hasLocPerm()) fetchLocation();
        if (code == REQ_WEB_MIC && pendingWebPerm != null) {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
                pendingWebPerm.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else pendingWebPerm.deny();
            pendingWebPerm = null;
        }
        if (code == REQ_MIC && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                && speech.pendingLang != null) {
            String l = speech.pendingLang;
            speech.pendingLang = null;
            speech.start(l);
        }
    }

    private boolean hasLocPerm() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    void fetchLocation() {
        if (!hasLocPerm()) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
            return;
        }
        lm = getSystemService(LocationManager.class);
        try {
            Location best = null;
            for (String pr : lm.getProviders(true)) {
                Location l = lm.getLastKnownLocation(pr);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            if (best != null) setLocation(best);
            if (ll != null) lm.removeUpdates(ll);
            ll = new LocationListener() {
                @Override public void onLocationChanged(Location l) { lm.removeUpdates(this); setLocation(l); }
                @Override public void onProviderEnabled(String s) { }
                @Override public void onProviderDisabled(String s) { }
                @Override public void onStatusChanged(String s, int st, Bundle b) { }
            };
            boolean any = false;
            for (String pr : new String[]{LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER}) {
                if (lm.isProviderEnabled(pr)) {
                    lm.requestLocationUpdates(pr, 0, 0, ll, Looper.getMainLooper());
                    any = true;
                }
            }
            if (!any && best == null) emit("location", "{\"error\":\"off\"}");
        } catch (SecurityException e) {
            emit("location", "{\"error\":\"permission\"}");
        }
    }

    private void setLocation(Location l) { setLocation(l, false); }

    /** quiet = background follow: only update when the user really moved (> 20 km). */
    private void setLocation(Location l, boolean quiet) {
        final String la = String.format(Locale.US, "%.4f", l.getLatitude());
        final String lo = String.format(Locale.US, "%.4f", l.getLongitude());
        boolean had = Prefs.hasLocation(p);
        float[] dist = new float[1];
        if (had) Location.distanceBetween(Prefs.num(p, "lat"), Prefs.num(p, "lng"), l.getLatitude(), l.getLongitude(), dist);
        final boolean moved = had && dist[0] > 20000;
        if (quiet && had && !moved) return;
        boolean changed = !la.equals(Prefs.s(p, "lat")) || !lo.equals(Prefs.s(p, "lng"));
        SharedPreferences.Editor ed = p.edit().putString("lat", la).putString("lng", lo);
        if (moved) ed.putString("place", "");
        ed.apply();
        Scheduler.scheduleAll(this);
        if (!moved) emitLocation(false);
        if (moved || changed || Prefs.s(p, "place").isEmpty()) {
            final double a = l.getLatitude(), o = l.getLongitude();
            new Thread(() -> {
                try {
                    @SuppressWarnings("deprecation")
                    List<Address> r = new Geocoder(this, Locale.getDefault()).getFromLocation(a, o, 1);
                    if (r != null && !r.isEmpty()) {
                        Address ad = r.get(0);
                        String place = ad.getLocality() != null ? ad.getLocality()
                                : ad.getSubAdminArea() != null ? ad.getSubAdminArea() : ad.getAdminArea();
                        if (place == null) place = "";
                        if (ad.getCountryName() != null) place = place.isEmpty() ? ad.getCountryName() : place + ", " + ad.getCountryName();
                        p.edit().putString("place", place).apply();
                    }
                } catch (Exception ignored) {
                }
                Widget.refresh(this);
                emitLocation(moved);
            }).start();
        }
    }

    /** Background location follow: no prompts, last-known fix or one quick network fix. */
    void refreshLocation() {
        if (!hasLocPerm()) return;
        try {
            LocationManager m = getSystemService(LocationManager.class);
            Location best = null;
            for (String pr : m.getProviders(true)) {
                Location l = m.getLastKnownLocation(pr);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            if (best != null && System.currentTimeMillis() - best.getTime() < 6 * 3600000L) { setLocation(best, true); return; }
            if (m.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                m.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 0, 0, new LocationListener() {
                    @Override public void onLocationChanged(Location l) { m.removeUpdates(this); setLocation(l, true); }
                    @Override public void onProviderEnabled(String s) { }
                    @Override public void onProviderDisabled(String s) { }
                    @Override public void onStatusChanged(String s, int st, Bundle b) { }
                }, Looper.getMainLooper());
            } else if (best != null) setLocation(best, true);
        } catch (SecurityException ignored) {
        }
    }

    private void emitLocation(boolean moved) {
        try {
            JSONObject o = new JSONObject();
            if (moved) o.put("moved", true);
            o.put("lat", Prefs.s(p, "lat"));
            o.put("lng", Prefs.s(p, "lng"));
            o.put("place", Prefs.s(p, "place"));
            emit("location", o.toString());
        } catch (Exception ignored) {
        }
    }
}
