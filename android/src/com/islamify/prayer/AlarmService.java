package com.islamify.prayer;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Rings (looping alarm sound + vibration) until stopped, snoozed, or 10 minutes pass. */
public class AlarmService extends Service {
    static final String ACTION_STOP = "com.islamify.prayer.STOP";

    private MediaPlayer mp;
    private Vibrator vib;
    private PowerManager.WakeLock wl;
    private final Handler h = new Handler(Looper.getMainLooper());
    private String label = "Prayer time", sub = "", sound = "prayer";

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && ACTION_STOP.equals(i.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (i != null) {
            if (i.getStringExtra("label") != null) label = i.getStringExtra("label");
            if (i.getStringExtra("sub") != null) sub = i.getStringExtra("sub");
            sound = i.getStringExtra("sound") == null ? "prayer" : i.getStringExtra("sound");
        }
        Notif.ensure(this);

        Intent full = new Intent(this, AlarmActivity.class).putExtra("label", label).putExtra("sub", sub)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        PendingIntent fullPi = PendingIntent.getActivity(this, 11, full,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stopPi = PendingIntent.getService(this, 12,
                new Intent(this, AlarmService.class).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent snoozePi = PendingIntent.getBroadcast(this, 13,
                new Intent(this, AlarmReceiver.class).setAction(AlarmReceiver.ACTION_SNOOZE)
                        .putExtra("label", label).putExtra("sub", sub).putExtra("sound", sound),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification n = new Notification.Builder(this, Notif.CH_ALARM)
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(0xFF0B6E4F)
                .setContentTitle(label)
                .setContentText(sub.isEmpty() ? "Tap to open" : sub)
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setFullScreenIntent(fullPi, true)
                .setContentIntent(fullPi)
                .addAction(new Notification.Action.Builder((Icon) null, "Stop", stopPi).build())
                .addAction(new Notification.Action.Builder((Icon) null, "Snooze 5 min", snoozePi).build())
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(77, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(77, n);
        } catch (Exception e) {
            Notif.show(this, 78, label, sub, true);
            stopSelf();
            return START_NOT_STICKY;
        }

        startAlerting();
        h.removeCallbacksAndMessages(null);
        h.postDelayed(() -> {
            Notif.show(this, 79, "Missed? " + label, "The alarm rang for 10 minutes.", false);
            stopSelf();
        }, 10 * 60 * 1000L);
        return START_NOT_STICKY;
    }

    private void startAlerting() {
        stopAlerting();
        PowerManager pm = getSystemService(PowerManager.class);
        wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "islamify:alarm");
        wl.acquire(11 * 60 * 1000L);

        AudioAttributes aa = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();

        // Make sure the alarm is actually audible.
        try {
            AudioManager am = getSystemService(AudioManager.class);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            if (am.getStreamVolume(AudioManager.STREAM_ALARM) < max * 0.6) {
                am.setStreamVolume(AudioManager.STREAM_ALARM, (int) Math.ceil(max * 0.85), 0);
            }
        } catch (Exception ignored) {
        }

        String chosen = Prefs.sound(Prefs.get(this), sound);
        Uri[] uris = {
                chosen == null ? null : Uri.parse(chosen),
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        };
        for (Uri u : uris) {
            if (u == null) continue;
            MediaPlayer m = null;
            try {
                m = new MediaPlayer();
                m.setAudioAttributes(aa);
                m.setDataSource(this, u);
                m.setLooping(true);
                m.prepare();
                m.start();
                mp = m;
                break;
            } catch (Exception e) {
                if (m != null) m.release();
            }
        }

        try {
            vib = getSystemService(Vibrator.class);
            if (vib != null && vib.hasVibrator()) {
                vib.vibrate(VibrationEffect.createWaveform(new long[]{0, 900, 700}, 0), aa);
            }
        } catch (Exception ignored) {
        }
    }

    private void stopAlerting() {
        if (mp != null) {
            try { mp.stop(); } catch (Exception ignored) { }
            mp.release();
            mp = null;
        }
        if (vib != null) vib.cancel();
        if (wl != null && wl.isHeld()) wl.release();
    }

    @Override
    public void onDestroy() {
        stopAlerting();
        h.removeCallbacksAndMessages(null);
        AlarmActivity.closeIfOpen();
        super.onDestroy();
    }
}
