package com.islamify.prayer;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;

/**
 * Continuous speech recognition using the phone's built-in (free) recognizer.
 * Results are sent to the web app as 'speech' events. Restarts itself between utterances.
 */
final class Speech implements RecognitionListener {
    private final MainActivity a;
    private final Handler h = new Handler(Looper.getMainLooper());
    private SpeechRecognizer sr;
    private boolean active;
    private String lang = "ar-SA";
    private long lastRms;
    String pendingLang;
    private volatile ArrayList<String> hints = new ArrayList<>();

    /** Words/phrases expected next; Android 13+ biases recognition towards them. */
    void setHints(ArrayList<String> h) { hints = h == null ? new ArrayList<>() : h; }

    Speech(MainActivity a) { this.a = a; }

    void start(String language) {
        if (language != null && !language.isEmpty()) lang = language;
        if (a.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            pendingLang = lang;
            a.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MainActivity.REQ_MIC);
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(a)) {
            send("error", "unavailable", null);
            return;
        }
        stopInternal();
        active = true;
        sr = SpeechRecognizer.createSpeechRecognizer(a);
        sr.setRecognitionListener(this);
        listen();
    }

    private void listen() {
        if (!active || sr == null) return;
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
        if (android.os.Build.VERSION.SDK_INT >= 33 && !hints.isEmpty()) i.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, new ArrayList<>(hints));
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 3000L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 20000L);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, a.getPackageName());
        try {
            sr.startListening(i);
        } catch (Exception e) {
            send("error", "start-failed", null);
        }
    }

    void stop() {
        boolean was = active;
        stopInternal();
        if (was) send("end", null, null);
    }

    private void stopInternal() {
        active = false;
        h.removeCallbacksAndMessages(null);
        if (sr != null) {
            try { sr.cancel(); } catch (Exception ignored) { }
            try { sr.destroy(); } catch (Exception ignored) { }
            sr = null;
        }
    }

    private void restart(long delay) {
        h.removeCallbacksAndMessages(null);
        h.postDelayed(this::listen, delay);
    }

    private void send(String type, String text, ArrayList<String> alts) {
        try {
            JSONObject o = new JSONObject();
            o.put("type", type);
            if (text != null) o.put("text", text);
            if (alts != null) o.put("alts", new JSONArray(alts));
            MainActivity.emit("speech", o.toString());
        } catch (Exception ignored) {
        }
    }

    @Override public void onReadyForSpeech(Bundle b) { send("ready", null, null); }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onBufferReceived(byte[] buffer) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onEvent(int t, Bundle b) { }

    @Override
    public void onRmsChanged(float rms) {
        long now = System.currentTimeMillis();
        if (now - lastRms < 120) return;
        lastRms = now;
        MainActivity.emit("speech", "{\"type\":\"level\",\"level\":" + Math.max(0, Math.min(12, rms)) + "}");
    }

    @Override
    public void onPartialResults(Bundle b) {
        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (r != null && !r.isEmpty()) send("partial", r.get(0), null);
    }

    @Override
    public void onResults(Bundle b) {
        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        send("final", r != null && !r.isEmpty() ? r.get(0) : "", r);
        if (active) restart(60);
    }

    @Override
    public void onError(int code) {
        if (!active) return;
        switch (code) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                send("final", "", null);
                restart(60);
                break;
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
            case SpeechRecognizer.ERROR_CLIENT:
                restart(400);
                break;
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                send("error", "permission", null);
                stopInternal();
                break;
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER:
                send("error", "network", null);
                restart(1500);
                break;
            default:
                send("error", "code-" + code, null);
                restart(800);
        }
    }
}
