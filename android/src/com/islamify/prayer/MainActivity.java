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
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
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
    static final int REQ_GENERAL = 1, REQ_LOCATION = 2, REQ_MIC = 5;

    private static WeakReference<MainActivity> current;

    WebView web;
    Speech speech;
    volatile String insetsJson = "{\"top\":0,\"bottom\":0}";
    private FrameLayout root;
    private SharedPreferences p;
    private LocationManager lm;
    private LocationListener ll;
    private boolean lightBars;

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
        web.setWebChromeClient(new WebChromeClient());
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
        switch (which == null ? "" : which) {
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

    private void setLocation(Location l) {
        final String la = String.format(Locale.US, "%.4f", l.getLatitude());
        final String lo = String.format(Locale.US, "%.4f", l.getLongitude());
        boolean changed = !la.equals(Prefs.s(p, "lat")) || !lo.equals(Prefs.s(p, "lng"));
        p.edit().putString("lat", la).putString("lng", lo).apply();
        Scheduler.scheduleAll(this);
        emitLocation();
        if (changed || Prefs.s(p, "place").isEmpty()) {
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
                        emitLocation();
                    }
                } catch (Exception ignored) {
                }
            }).start();
        }
    }

    private void emitLocation() {
        try {
            JSONObject o = new JSONObject();
            o.put("lat", Prefs.s(p, "lat"));
            o.put("lng", Prefs.s(p, "lng"));
            o.put("place", Prefs.s(p, "place"));
            emit("location", o.toString());
        } catch (Exception ignored) {
        }
    }
}
