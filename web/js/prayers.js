// Prayer state: times, current window, logging, streaks.
import { native } from './bridge.js';
import { todayKey, addDays, LS } from './store.js';

export const FIVE = [0, 2, 3, 4, 5];
export const NAMES = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export const AR = ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
export const STATUS = [
  { label: 'Not logged', short: '—', cls: 's0' },
  { label: 'Prayed on time', short: 'On time', cls: 's1' },
  { label: 'In jama\'ah', short: 'Jama\'ah', cls: 's2' },
  { label: 'Prayed late', short: 'Late', cls: 's3' },
  { label: 'Missed', short: 'Missed', cls: 's4' },
];

const cache = new Map();
export function day(key) {
  if (!cache.has(key)) cache.set(key, native.getTimes(key));
  return cache.get(key);
}
export function clearCache() { cache.clear(); }

export const timeOf = (d, i) => (i === 2 && d.friday ? d.jumuah : d.times[i]);
export const nameOf = (d, i) => (i === 2 && d.friday ? 'Jumu\'ah' : NAMES[i]);

/** Current prayer window and next prayer. */
export function windows(now = Date.now()) {
  const tk = todayKey(), yk = addDays(tk, -1), nk = addDays(tk, 1);
  const T = day(tk), Y = day(yk), N = day(nk);
  if (T.times[0] < 0) return { current: null, next: null, today: T };
  const seq = [
    { key: yk, i: 5, start: Y.times[5], end: T.times[0], d: Y },
    { key: tk, i: 0, start: T.times[0], end: T.times[1], d: T },
    { key: tk, i: 2, start: timeOf(T, 2), end: T.times[3], d: T },
    { key: tk, i: 3, start: T.times[3], end: T.times[4], d: T },
    { key: tk, i: 4, start: T.times[4], end: T.times[5], d: T },
    { key: tk, i: 5, start: T.times[5], end: N.times[0], d: T },
  ];
  const current = seq.find((s) => now >= s.start && now < s.end) || null;
  const upcoming = [
    ...FIVE.map((i) => ({ key: tk, i, time: timeOf(T, i), d: T })),
    ...FIVE.map((i) => ({ key: nk, i, time: timeOf(N, i), d: N })),
  ].find((x) => x.time > now) || null;
  return { current, next: upcoming, today: T, seq };
}

export function logRange(days = 60, end = todayKey()) {
  const from = addDays(end, -(days - 1));
  return native.getLog(from, days);
}

const prayed = (v) => v >= 1 && v <= 3;

export function prayerStreak(log) {
  const tk = todayKey();
  let k = tk, n = 0;
  const todayAll = FIVE.every((i) => prayed(log[tk]?.[i]));
  if (!todayAll) k = addDays(tk, -1);
  while (log[k] && FIVE.every((i) => prayed(log[k][i]))) { n++; k = addDays(k, -1); }
  return n;
}

export function stats30(log) {
  let total = 0, onTime = 0, jamaah = 0, missed = 0, late = 0;
  const tk = todayKey();
  for (const [k, v] of Object.entries(log)) {
    if (k > tk) continue;
    for (const i of FIVE) {
      const s = v[i];
      if (!s) continue;
      total++;
      if (s === 1 || s === 2) onTime++;
      if (s === 2) jamaah++;
      if (s === 3) late++;
      if (s === 4) missed++;
    }
  }
  return { total, onTime, jamaah, missed, late, pct: total ? Math.round((onTime / total) * 100) : 0 };
}

export function setStatus(key, i, status) {
  const prev = (native.getLog(key, 1)[key] || [])[i] || 0;
  native.setLog(key, i, status);
  // Keep the make-up (qada) counter in sync with "Missed".
  if (status === 4 && prev !== 4) LS.set('qada', LS.get('qada', 0) + 1);
  if (prev === 4 && status !== 4) LS.set('qada', Math.max(0, LS.get('qada', 0) - 1));
}
