// Mosque habit: saved places (mosque + home), location-verified check-ins, iqamah times and mosque streaks.
import { native, onNative } from './bridge.js';
import { LS, todayKey, addDays } from './store.js';
import { FIVE, day, timeOf, logRange, isMosque } from './prayers.js';

export const places = () => LS.get('places', { mosque: null, home: null });
export const setPlace = (kind, v) => {
  LS.update('places', { mosque: null, home: null }, (p) => { p[kind] = v; return p; });
  if (kind === 'mosque') native.setSettings({ mosqueOn: v ? 1 : 0 });
};

// Iqamah = minutes after the adhan time (Fajr, -, Dhuhr, Asr, Maghrib, Isha)
const DEF_IQ = [20, 0, 15, 10, 5, 15];
export function mosqueCfg() {
  const s = native.getSettings();
  if (places().mosque && !s.mosqueOn) native.setSettings({ mosqueOn: 1 });
  const iq = String(s.iqamah || '').split(',').map(Number);
  return {
    on: !!places().mosque,
    iqamah: DEF_IQ.map((d, i) => (Number.isFinite(iq[i]) && String(s.iqamah || '').split(',')[i] !== '' ? iq[i] : d)),
    walk: s.walkMin ?? 3,
    prep: s.mosquePrep ?? 5,
    mask: s.mosqueMask ?? 61, // bit per prayer index; 61 = Fajr, Dhuhr, Asr, Maghrib, Isha
    remind: s.mosqueRemind ?? 1,
  };
}
export const isGoal = (cfg, i) => !!(cfg.mask & (1 << i));

/** Iqamah time (ms) for prayer i on day key. Jumu'ah uses the masjid's Jumu'ah time. */
export function iqamahOf(key, i, cfg = mosqueCfg()) {
  const d = day(key);
  const t = timeOf(d, i);
  if (t < 0) return -1;
  if (i === 2 && d.friday) return t;
  return t + (cfg.iqamah[i] || 0) * 60000;
}

export function distance(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** One fresh, precise GPS fix: {lat, lng, acc} — rejects with a readable message. */
export function getFix(timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    if (native.has('getFix')) {
      const t = setTimeout(() => { off(); reject(new Error('Could not get a GPS fix — step outside or near a window and try again')); }, timeoutMs);
      const off = onNative('fix', (d) => {
        clearTimeout(t); off();
        if (!d || d.error) reject(new Error(d?.error === 'permission' ? 'Location permission is needed' : d?.error === 'off' ? 'Turn on Location (GPS) first' : 'Could not get your location'));
        else resolve({ lat: +d.lat, lng: +d.lng, acc: +d.acc || 50 });
      });
      native.getFix();
    } else if (native.health().web && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        (e) => reject(new Error(e.code === 1 ? 'Location permission is needed' : 'Could not get your location')),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 });
    } else reject(new Error('Update the Islamify app to use mosque check-in'));
  });
}

/**
 * Where are you? → { where: 'mosque'|'home'|'away'|'unsure', dMosque, dHome, acc }
 * Mosque and home can be very close (across the street), so we need you to be clearly
 * nearer the mosque than home, within a radius that grows with GPS accuracy.
 */
export function classify(fix) {
  const p = places();
  const dM = p.mosque ? distance(fix, p.mosque) : Infinity;
  const dH = p.home ? distance(fix, p.home) : Infinity;
  const acc = Math.max(5, fix.acc || 50);
  const sep = p.mosque && p.home ? distance(p.mosque, p.home) : Infinity;
  const R = Math.min(120, Math.max(45, acc + 25, Math.min(sep * 0.45, 80)));
  let where = 'away';
  if (dM <= R && dM < dH) where = 'mosque';
  else if (dH <= R && dH < dM) where = 'home';
  if (acc > 90 && where !== 'away') where = 'unsure';
  if (where === 'away' && acc > 150) where = 'unsure';
  return { where, dMosque: dM, dHome: dH, acc, R };
}

/** Mosque stats for the last N days. */
export function mosqueStats(days = 30) {
  const cfg = mosqueCfg();
  const log = logRange(days + 1);
  const tk = todayKey();
  let atMosque = 0, goals = 0, week = 0, weekGoal = 0;
  const weekStart = addDays(tk, -6);
  for (const [k, v] of Object.entries(log)) {
    if (k > tk) continue;
    FIVE.forEach((i) => {
      const passed = k < tk || timeOf(day(k), i) < Date.now();
      if (!isGoal(cfg, i) || !passed) return;
      goals++;
      if (isMosque(v[i])) atMosque++;
      if (k >= weekStart) { weekGoal++; if (isMosque(v[i])) week++; }
    });
  }
  // Streak: consecutive goal prayers prayed at the mosque (ignores the current, not-yet-logged one)
  let streak = 0;
  const seq = [];
  for (let n = 0; n < days; n++) {
    const k = addDays(tk, -n);
    const v = log[k] || [];
    [...FIVE].reverse().forEach((i) => { if (isGoal(cfg, i) && timeOf(day(k), i) < Date.now()) seq.push(v[i] || 0); });
  }
  for (let n = 0; n < seq.length; n++) {
    if (isMosque(seq[n])) streak++;
    else if (n === 0 && !seq[n]) continue;
    else break;
  }
  return { atMosque, goals, pct: goals ? Math.round((atMosque / goals) * 100) : 0, week, weekGoal, streak };
}
