package com.islamify.prayer;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;

/** The phone's own text-to-speech, used when no recorded voice is available. Events: tts {type: start|done|error, id}. */
final class Tts {
    private final Context c;
    private TextToSpeech tts;
    private boolean ready, failed;
    private String pText, pLang, pId;
    private float pRate = 1f;

    Tts(Context c) { this.c = c.getApplicationContext(); }

    private static void emit(String type, String id, String text) {
        try {
            JSONObject o = new JSONObject().put("type", type).put("id", id == null ? "" : id);
            if (text != null) o.put("text", text);
            MainActivity.emit("tts", o.toString());
        } catch (JSONException ignored) { }
    }

    void speak(String text, String lang, float rate, String id) {
        if (failed) { emit("error", id, "unavailable"); return; }
        if (tts == null || !ready) {
            pText = text; pLang = lang; pRate = rate; pId = id;
            if (tts == null) tts = new TextToSpeech(c, (status) -> {
                if (status != TextToSpeech.SUCCESS) { failed = true; emit("error", pId, "unavailable"); return; }
                ready = true;
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String u) { emit("start", u, null); }
                    @Override public void onDone(String u) { emit("done", u, null); }
                    @Override public void onError(String u) { emit("error", u, "failed"); }
                    @Override public void onStop(String u, boolean interrupted) { emit("done", u, null); }
                });
                if (pText != null) { String t = pText; pText = null; say(t, pLang, pRate, pId); }
            });
            return;
        }
        say(text, lang, rate, id);
    }

    private void say(String text, String lang, float rate, String id) {
        int r = tts.setLanguage(Locale.forLanguageTag(lang == null || lang.isEmpty() ? "ar-EG" : lang));
        if (r < 0) r = tts.setLanguage(new Locale("ar"));
        if (r < 0) { emit("error", id, "no-voice"); return; }
        tts.setSpeechRate(rate <= 0 ? 1f : rate);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
    }

    void stop() { if (tts != null && ready) tts.stop(); }

    void shutdown() { if (tts != null) { tts.shutdown(); tts = null; ready = false; } }
}
