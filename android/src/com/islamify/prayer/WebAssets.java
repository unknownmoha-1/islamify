package com.islamify.prayer;

import android.content.Context;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Serves the web app: the newest downloaded copy (files/www) if newer than the copy bundled in the APK. */
final class WebAssets {
    static volatile File liveDir;

    static void init(Context c) {
        int bundled = versionOf(c, null);
        File dir = new File(c.getFilesDir(), "www");
        int dl = new File(dir, "version.json").isFile() ? versionOf(c, dir) : -1;
        liveDir = dl > bundled ? dir : null;
    }

    private static int versionOf(Context c, File dir) {
        try (InputStream in = dir == null ? c.getAssets().open("www/version.json") : new FileInputStream(new File(dir, "version.json"))) {
            return new JSONObject(new String(readAll(in), StandardCharsets.UTF_8)).optInt("version", 0);
        } catch (Exception e) {
            return -1;
        }
    }

    static InputStream open(Context c, String path) throws IOException {
        if (path.contains("..") || path.startsWith("/")) throw new IOException("bad path");
        File live = liveDir;
        if (live != null) {
            File f = new File(live, path);
            if (f.isFile()) return new FileInputStream(f);
        }
        return c.getAssets().open("www/" + path);
    }

    static JSONObject manifest(Context c) {
        try (InputStream in = open(c, "version.json")) {
            return new JSONObject(new String(readAll(in), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        return bo.toByteArray();
    }

    static String mime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        return "application/octet-stream";
    }

    static boolean isText(String path) {
        String m = mime(path);
        return m.startsWith("text/") || m.equals("application/json") || m.equals("image/svg+xml");
    }
}
