// Talks to the Android shell (window.Android). In a normal browser it falls back to local storage
// so the app can be previewed and still works (minus alarms).
import { LS, bus } from './store.js';
import { computeTimes } from './praytimes.js';

const A = window.Android;
export const isNative = !!A;

window.__native = (type, data) => bus.emit('native:' + type, data);
export const onNative = (type, f) => bus.on('native:' + type, f);

const DEF = {
  modes: [2, 0, 1, 1, 1, 1], adj: [0, 0, 0, 0, 0, 0], method: 0, asr: 0, jumMode: 2, jumPreMode: 2, jumPre: 60,
  jumTime: '', lat: '', lng: '', place: '', hbCheck: 1, hbMorning: 1, hbEvening: 1, hbSleep: 1, hbHifz: 1,
  hbKahf: 1, hbFast: 0, sleepTime: '22:30', hifzTime: '',
};

function range(from, days, fn) {
  const out = {};
  const d = new Date(from + 'T12:00:00');
  for (let i = 0; i < days; i++) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out[k] = fn(k);
    d.setDate(d.getDate() + 1);
  }
  return out;
}

// Web Speech fallback (desktop Chrome) so recitation can be tried in a browser too.
let rec = null;
function webSpeechStart(lang) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { window.__native('speech', { type: 'error', text: 'unavailable' }); return; }
  rec = new SR();
  rec.lang = lang; rec.continuous = true; rec.interimResults = true;
  rec.onstart = () => window.__native('speech', { type: 'ready' });
  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      window.__native('speech', { type: r.isFinal ? 'final' : 'partial', text: r[0].transcript });
    }
  };
  rec.onerror = (e) => window.__native('speech', { type: 'error', text: e.error });
  rec.onend = () => { if (rec) try { rec.start(); } catch { /* ignore */ } };
  rec.start();
}

export const native = {
  getSettings() { return A ? JSON.parse(A.getSettings()) : { ...DEF, ...LS.get('nat:settings', {}) }; },
  setSettings(patch) {
    if (A) A.setSettings(JSON.stringify(patch));
    else LS.set('nat:settings', { ...LS.get('nat:settings', {}), ...patch });
    bus.emit('settings');
  },
  getTimes(date) { return A ? JSON.parse(A.getTimes(date)) : computeTimes(date, this.getSettings()); },
  getLog(from, days) {
    if (A) return JSON.parse(A.getLog(from, days));
    const all = LS.get('nat:log', {});
    return range(from, days, (k) => all[k] || [0, 0, 0, 0, 0, 0]);
  },
  setLog(date, idx, status) {
    if (A) A.setLog(date, idx, status);
    else LS.update('nat:log', {}, (all) => { const v = all[date] || [0, 0, 0, 0, 0, 0]; v[idx] = status; all[date] = v; return all; });
    bus.emit('log');
  },
  getDone(from, days) {
    if (A) return JSON.parse(A.getDone(from, days));
    const all = LS.get('nat:done', {});
    return range(from, days, (k) => all[k] || {});
  },
  setDone(date, key, v = true) {
    if (A) A.setDone(date, key, v);
    else LS.update('nat:done', {}, (all) => { all[date] = { ...(all[date] || {}), [key]: v }; if (!v) delete all[date][key]; return all; });
    bus.emit('done');
  },
  // ---------- Focus Lock (enforced natively; the browser keeps a stand-in so the screens can be previewed) ----------
  focusState() {
    if (A && A.focusState) return JSON.parse(A.focusState());
    const m = LS.get('focus:mock', { cfg: { on: false, prayers: true, night: false, sites: true, nightFrom: 1380, apps: [], tasks: ['morning', 'quran'] }, pending: null, pendingAt: 0 });
    if (m.pendingAt && Date.now() >= m.pendingAt) { m.cfg = m.pending; m.pending = null; m.pendingAt = 0; LS.set('focus:mock', m); }
    // Mirror of FocusRules.reasons (prayers, adhkar windows, order) for the browser preview.
    const d = new Date(), tk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const done = this.getDone(tk, 1)[tk] || {}, log = this.getLog(tk, 1)[tk] || [], t = this.getTimes(tk).times, now = Date.now();
    const reasons = [];
    if (m.cfg.on) {
      const N = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'], prayed = (v) => [1, 2, 3, 5, 6].includes(v);
      if (m.cfg.prayers) for (const i of [0, 2, 3, 4, 5]) if (t[i] > 0 && now >= t[i] && !prayed(log[i])) reasons.push(['pray:' + i, (log[i] === 4 ? 'Make up ' : 'Pray ') + N[i], '#/prayer']);
      if (t[0] > 0 && now >= t[0]) {
        const has = (k) => m.cfg.tasks.includes(k) && !done[k];
        if (has('morning') && now < t[2]) reasons.push(['morning', 'Morning adhkar', '#/adhkar/morning']);
        if (has('evening') && now >= t[3] && now < t[4] + (t[0] + 864e5 - t[4]) / 3) reasons.push(['evening', 'Evening adhkar', '#/adhkar/evening']);
        if (has('quran')) reasons.push(['quran', "Today's Qur'an goal", '#/quran']);
        if (has('hifz')) reasons.push(['hifz', "Today's hifz session", '#/hifz']);
      }
    }
    return { ...m, reasons, service: !!LS.get('focus:mockService', false), sdk: 34, names: LS.get('focus:names', {}), web: !A };
  },
  focusRequest(cfg) {
    if (A && A.focusRequest) return JSON.parse(A.focusRequest(JSON.stringify(cfg)));
    const m = this.focusState(); const cur = m.cfg;
    if (cfg.on && !cfg.apps.length) cfg = { ...cfg, on: false };
    const key = (c) => [c.on, c.prayers, c.night, c.sites, [...c.apps].sort(), [...c.tasks].sort(), c.night ? c.nightFrom : -1].join('|');
    const ord = (x) => ((x - 720) % 1440 + 1440) % 1440;
    let now = cfg, pending = null;
    if (cur.on) {
      const s = { on: true, prayers: cur.prayers || cfg.prayers, sites: cur.sites || cfg.sites, night: cur.night || cfg.night,
        apps: [...new Set([...cur.apps, ...cfg.apps])], tasks: [...new Set([...cur.tasks, ...cfg.tasks])],
        nightFrom: cur.night && cfg.night ? (ord(cur.nightFrom) <= ord(cfg.nightFrom) ? cur.nightFrom : cfg.nightFrom) : (cur.night ? cur.nightFrom : cfg.nightFrom) };
      if (key(s) !== key(cfg)) { now = s; pending = cfg; }
    }
    const at = pending ? Date.now() + 864e5 : 0;
    LS.set('focus:mock', { cfg: now, pending, pendingAt: at });
    return { pending: !!pending, at };
  },
  focusCancel() { if (A && A.focusCancel) A.focusCancel(); else LS.update('focus:mock', {}, (m) => ({ ...m, pending: null, pendingAt: 0 })); },
  focusNames(map) { if (A && A.focusNames) A.focusNames(JSON.stringify(map)); else LS.set('focus:names', map); },
  hasFocus() { return !A || !!A.focusState; },
  listApps() {
    if (A && A.listApps) return JSON.parse(A.listApps());
    return [['com.android.chrome', 'Chrome'], ['com.facebook.katana', 'Facebook'], ['com.instagram.android', 'Instagram'], ['com.snapchat.android', 'Snapchat'],
      ['org.telegram.messenger', 'Telegram'], ['com.zhiliaoapp.musically', 'TikTok'], ['com.whatsapp', 'WhatsApp'], ['com.twitter.android', 'X'], ['com.google.android.youtube', 'YouTube']].map(([p, n]) => ({ p, n, i: '' }));
  },
  requestLocation() {
    if (A) return A.requestLocation();
    if (!navigator.geolocation) return window.__native('location', { error: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const lat = p.coords.latitude.toFixed(4), lng = p.coords.longitude.toFixed(4);
        this.setSettings({ lat, lng });
        window.__native('location', { lat, lng, place: '' });
      },
      (e) => window.__native('location', { error: e.message }),
      { enableHighAccuracy: false, timeout: 15000 },
    );
  },
  health() {
    return A ? JSON.parse(A.health()) : { notifications: false, exact: false, battery: false, fullscreen: false, location: !!this.getSettings().lat, mic: false, web: true };
  },
  openSystem(w) { A?.openSystem(w); },
  requestPermission(w) {
    if (A) return A.requestPermission(w);
    if (w === 'location') this.requestLocation();
    if (w === 'notifications' && window.Notification) Notification.requestPermission();
  },
  testAlarm(sec = 60) { A?.testAlarm(sec); },
  startSpeech(lang = 'ar-SA') { if (A) A.startSpeech(lang); else webSpeechStart(lang); },
  stopSpeech() {
    if (A) return A.stopSpeech();
    const r = rec; rec = null;
    try { r?.stop(); } catch { /* ignore */ }
    window.__native('speech', { type: 'end' });
  },
  vibrate(ms = 12) { if (A) A.vibrate(ms); else navigator.vibrate?.(ms); },
  toast(s) { A?.toast(s); },
  keepAwake(on) { A?.keepAwake(on); },
  info() { return A ? JSON.parse(A.info()) : { nativeVersion: 0, webVersion: 0, base: location.origin }; },
  checkUpdate() { if (A) A.checkUpdate(); else window.__native('updateStatus', { status: 'browser' }); },
  setBars(color, light) { A?.setBars(color, light); },
  insets() { return A ? JSON.parse(A.insets()) : { top: 0, bottom: 0 }; },
  share(text) {
    if (A) return A.share(text);
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else navigator.clipboard?.writeText(text);
  },
  openUrl(u) { if (A) A.openUrl(u); else window.open(u, '_blank'); },
  reload() { if (A) A.reload(); else location.reload(); },

  // ---- v3 native features (feature-detected so older APKs keep working) ----
  has(fn) { return !!(A && typeof A[fn] === 'function'); },
  get canSaveFiles() { return !A || this.has('saveFile'); },
  /** Save text to Downloads/Islamify (native) or trigger a browser download. */
  saveFile(name, text, silent = false) {
    if (A) { if (this.has('saveFile')) return A.saveFile(name, text, !!silent); this.share(text); return false; }
    if (silent) return false;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  },
  /** Pick a text file; result arrives as native event 'file' {text} or {error}. */
  pickFile() {
    if (A && this.has('pickFile')) return A.pickFile();
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; f.text().then((text) => window.__native('file', { text })); };
    inp.click();
  },
  /** Choose the alarm sound (system ringtone/alarm picker or an audio file). */
  pickAlarmSound(kind) { if (this.has('pickAlarmSound')) A.pickAlarmSound(kind); },
  alarmSoundName(kind) { return this.has('alarmSoundName') ? A.alarmSoundName(kind) : ''; },
  /** Quietly re-check location (no prompts); emits 'location' with moved:true if it changed a lot. */
  refreshLocation() { if (this.has('refreshLocation')) A.refreshLocation(); },
  updateWidget() { if (this.has('updateWidget')) A.updateWidget(); },
  // ---- v4 ----
  /** One precise GPS reading (no settings change); result arrives as native event 'fix' {lat,lng,acc} or {error}. */
  getFix() { if (this.has('getFix')) A.getFix(); },
  /** Words the recognizer should expect next (Android 13+ biases recognition towards them). */
  /** Phone text-to-speech. Resolves when finished; rejects if no voice. */
  speak(text, { lang = 'ar-EG', rate = 1 } = {}) {
    if (this.has('speak')) {
      const id = 's' + Date.now() + Math.random().toString(36).slice(2, 6);
      return new Promise((res, rej) => {
        const off = onNative('tts', (d) => {
          if (!d || d.id !== id) return;
          if (d.type === 'done') { off(); res(); } else if (d.type === 'error') { off(); rej(new Error(d.text === 'no-voice' ? 'No Arabic voice on this phone — install Google Speech Services' : 'Phone voice unavailable')); }
        });
        A.speak(text, lang, rate, id);
      });
    }
    const ss = window.speechSynthesis;
    if (!ss) return Promise.reject(new Error('Voice unavailable'));
    return new Promise((res, rej) => {
      ss.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = rate;
      const v = ss.getVoices().find((x) => /^ar/i.test(x.lang)); if (v) u.voice = v; else if (!ss.getVoices().length) { /* voices load lazily */ }
      u.onend = () => res(); u.onerror = () => rej(new Error('Voice unavailable'));
      ss.speak(u);
    });
  },
  stopSpeaking() { if (this.has('stopSpeaking')) A.stopSpeaking(); else window.speechSynthesis?.cancel(); },
  speechHints(words) { if (this.has('setSpeechHints')) A.setSpeechHints(JSON.stringify(words || [])); },
};
