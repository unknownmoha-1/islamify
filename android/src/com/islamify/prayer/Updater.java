package com.islamify.prayer;

import android.content.Context;
import android.content.pm.PackageInfo;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Iterator;

/**
 * Live updates: downloads the newest web app from the "base" URL in version.json,
 * verifies every file's SHA-1, then swaps it in atomically. Unchanged files are copied locally.
 */
final class Updater {
    private static volatile boolean running;

    static void checkAsync(Context c, boolean manual) {
        if (running) return;
        running = true;
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                String r = check(app);
                if (manual) MainActivity.emit("updateStatus", "{\"status\":" + JSONObject.quote(r) + "}");
            } catch (Exception e) {
                if (manual) MainActivity.emit("updateStatus", "{\"status\":\"error\",\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}");
            } finally {
                running = false;
            }
        }).start();
    }

    static int nativeVersion(Context c) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return (int) pi.getLongVersionCode();
        } catch (Exception e) {
            return 0;
        }
    }

    private static String check(Context c) throws Exception {
        JSONObject cur = WebAssets.manifest(c);
        String base = cur.optString("base", "");
        if (base.isEmpty()) return "no-source";
        if (!base.endsWith("/")) base += "/";
        JSONObject rem = new JSONObject(new String(get(base + "version.json?t=" + System.currentTimeMillis()), StandardCharsets.UTF_8));

        int apk = rem.optInt("apkVersion", 0);
        if (apk > nativeVersion(c)) {
            MainActivity.emit("apkUpdate", "{\"version\":" + apk + ",\"url\":" + JSONObject.quote(base + rem.optString("apkPath", "")) + "}");
        }
        if (rem.optInt("minNative", 0) > nativeVersion(c)) return "needs-apk";

        int rv = rem.getInt("version"), cv = cur.optInt("version", 0);
        if (rv <= cv) return "up-to-date";

        JSONObject files = rem.getJSONObject("files");
        JSONObject curFiles = cur.optJSONObject("files");
        if (curFiles == null) curFiles = new JSONObject();
        File tmp = new File(c.getFilesDir(), "www_tmp");
        deleteRec(tmp);
        Iterator<String> it = files.keys();
        while (it.hasNext()) {
            String path = it.next();
            if (path.contains("..") || path.startsWith("/")) continue;
            String hash = files.getString(path);
            byte[] data = null;
            if (hash.equals(curFiles.optString(path, ""))) {
                try (InputStream in = WebAssets.open(c, path)) { data = WebAssets.readAll(in); } catch (IOException ignored) { }
            }
            if (data == null || !hash.equals(sha1(data))) data = get(base + path + "?v=" + rv);
            if (!hash.equals(sha1(data))) throw new IOException("Checksum mismatch: " + path);
            File out = new File(tmp, path);
            File parent = out.getParentFile();
            if (parent != null) parent.mkdirs();
            write(out, data);
        }
        write(new File(tmp, "version.json"), rem.toString().getBytes(StandardCharsets.UTF_8));

        File live = new File(c.getFilesDir(), "www"), old = new File(c.getFilesDir(), "www_old");
        deleteRec(old);
        if (live.exists() && !live.renameTo(old)) throw new IOException("swap failed");
        if (!tmp.renameTo(live)) { old.renameTo(live); throw new IOException("swap failed"); }
        deleteRec(old);
        WebAssets.liveDir = live;
        MainActivity.emit("update", "{\"version\":" + rv + ",\"notes\":" + JSONObject.quote(rem.optString("notes", "")) + "}");
        return "updated";
    }

    private static byte[] get(String url) throws IOException {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(30000);
        con.setUseCaches(false);
        con.setRequestProperty("Cache-Control", "no-cache");
        try {
            if (con.getResponseCode() != 200) throw new IOException("HTTP " + con.getResponseCode() + " " + url);
            try (InputStream in = con.getInputStream()) { return WebAssets.readAll(in); }
        } finally {
            con.disconnect();
        }
    }

    private static String sha1(byte[] d) throws Exception {
        byte[] h = MessageDigest.getInstance("SHA-1").digest(d);
        StringBuilder sb = new StringBuilder();
        for (byte b : h) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static void write(File f, byte[] d) throws IOException {
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(d); }
    }

    private static void deleteRec(File f) {
        if (!f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteRec(k);
        f.delete();
    }
}
