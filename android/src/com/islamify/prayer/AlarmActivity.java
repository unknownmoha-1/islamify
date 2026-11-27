package com.islamify.prayer;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.lang.ref.WeakReference;
import java.util.Date;

/** Full-screen alarm shown over the lock screen. */
public class AlarmActivity extends Activity {
    private static WeakReference<AlarmActivity> current;
    private TextView titleTv, subTv;

    static void closeIfOpen() {
        AlarmActivity a = current == null ? null : current.get();
        if (a != null) a.finish();
    }

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5f); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = new WeakReference<>(this);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);

        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setBackgroundColor(0xFF0B6E4F);
        l.setPadding(dp(24), dp(24), dp(24), dp(24));

        TextView moon = new TextView(this);
        moon.setText("☪");
        moon.setTextSize(72);
        moon.setTextColor(0xFFE8C547);
        moon.setGravity(Gravity.CENTER);
        l.addView(moon);

        TextView clock = new TextView(this);
        clock.setText(DateFormat.getTimeFormat(this).format(new Date()));
        clock.setTextSize(48);
        clock.setTextColor(0xFFFFFFFF);
        clock.setGravity(Gravity.CENTER);
        l.addView(clock);

        titleTv = new TextView(this);
        titleTv.setTextSize(34);
        titleTv.setTypeface(Typeface.DEFAULT_BOLD);
        titleTv.setTextColor(0xFFFFFFFF);
        titleTv.setGravity(Gravity.CENTER);
        titleTv.setPadding(0, dp(16), 0, dp(8));
        l.addView(titleTv);

        subTv = new TextView(this);
        subTv.setTextSize(18);
        subTv.setTextColor(0xFFDDEEE6);
        subTv.setGravity(Gravity.CENTER);
        subTv.setPadding(0, 0, 0, dp(40));
        l.addView(subTv);

        Button stop = new Button(this);
        stop.setText("Stop - I'm up");
        stop.setTextSize(22);
        stop.setAllCaps(false);
        stop.setOnClickListener(v -> {
            stopService(new Intent(this, AlarmService.class));
            finish();
        });
        l.addView(stop, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(72)));

        Button snooze = new Button(this);
        snooze.setText("Snooze 5 min");
        snooze.setTextSize(18);
        snooze.setAllCaps(false);
        snooze.setOnClickListener(v -> {
            sendBroadcast(new Intent(this, AlarmReceiver.class).setAction(AlarmReceiver.ACTION_SNOOZE)
                    .putExtra("label", titleTv.getText().toString()).putExtra("sub", subTv.getText().toString()));
            finish();
        });
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(60));
        sp.topMargin = dp(12);
        l.addView(snooze, sp);

        setContentView(l);
        bind(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        bind(i);
    }

    private void bind(Intent i) {
        String label = i.getStringExtra("label");
        String sub = i.getStringExtra("sub");
        titleTv.setText(label == null ? "Prayer time" : label);
        subTv.setText(sub == null ? "" : sub);
    }

    @Override
    protected void onDestroy() {
        if (current != null && current.get() == this) current = null;
        super.onDestroy();
    }
}
