# Focus Lock — plan

Goal: distracting apps stay locked until the Islamic duties that are due are done. Once it's on, the app is in charge, not the user's mood in the moment.

## What locks, and when it unlocks

The chosen apps (and their websites in browsers) are locked whenever **any** of these are true:

| Rule | Locked when | Unlocks when |
|---|---|---|
| Prayer gate (default on) | A fard prayer's time has started and it isn't logged as prayed (yesterday's Isha counts until Fajr) | You log it as prayed: on time, jama'ah, at the mosque, or made up. Logging "missed" does **not** unlock: make it up first |
| Daily tasks (default: morning adhkar + Qur'an goal) | From Fajr each day (evening adhkar from Asr) | The task is completed in Islamify |
| Night lock (optional) | From your chosen time until Fajr | Fajr time |

Prayer logging is on your honour, as it is everywhere else in Islamify. Adhkar, Qur'an and hifz only count when you actually complete them in the app.

## Why you can't talk your way around it

* **Tightening is instant, loosening waits 24 hours.** Adding apps, adding rules or turning the lock on applies at once. Removing an app, dropping a rule or turning the lock off is queued for 24 hours, and any new loosening restarts the clock. The urge to scroll rarely lasts a day.
* **Islamify protects itself while the lock is on.** Any Settings screen that shows Islamify (app info, force stop, clear storage, the accessibility switch, device admin) and the uninstall dialog are closed straight away. You're sent to the lock screen instead.
* **Websites count too.** Opening instagram.com and similar sites in Chrome, Samsung Internet, Opera, Firefox, Edge or Brave is treated the same as opening the app.
* **Already scrolling when the adhan comes in?** The feed is closed on your next scroll.

How it works: an Android accessibility service (the same mechanism used by app blockers like AppBlock and Lock Me Out) watches which app is in front. It never reads or sends your content. Everything stays on the phone.

## Honest limits

A determined person can still get around it with a computer (adb), safe mode, or a factory reset. The goal is to put enough friction in the way to beat the impulse, not to be impossible.

## Setup notes

Android 13+ blocks accessibility for apps installed outside the Play Store until you go to **App info → ⋮ → Allow restricted settings**. The setup screen walks you through it.
