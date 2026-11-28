// Fasting: Hijri calendar (with local moon-sighting offset), Ramadan, sunnah fasts, plan + log.
// The native side gets the planned dates (settings.fastDays) and fires suhoor alarms and iftar alerts.
import { LS, todayKey, addDays, parseKey, bus } from './store.js';
import { native } from './bridge.js';

const MONTHS = ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Sha\'ban', 'Ramadan', 'Shawwal', 'Dhul Qa\'dah', 'Dhul Hijjah'];
export const hijriOffset = () => LS.get('hijri:offset', 0);
export function setHijriOffset(n) { LS.set('hijri:offset', n); syncFastDays(); bus.emit('rerender'); }

const fmt = (() => { try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }); } catch { return null; } })();
/** Hijri date for a Gregorian date key, shifted by the local offset (e.g. -1 where the moon is sighted a day later). */
export function hijriOf(k = todayKey()) {
  if (!fmt) return { d: 0, m: 0, y: 0, name: '' };
  const parts = fmt.formatToParts(parseKey(addDays(k, hijriOffset())));
  const get = (t) => Number(parts.find((p) => p.type === t)?.value || 0);
  const d = get('day'), m = get('month'), y = get('year');
  return { d, m, y, name: MONTHS[m - 1] || '' };
}
export const hijriLabel = (k) => { const h = hijriOf(k); return h.d ? `${h.d} ${h.name} ${h.y} AH` : ''; };

export const isRamadan = (k = todayKey()) => hijriOf(k).m === 9;

/** Why a day is recommended for (voluntary) fasting. Returns [] for none, or 'haram' days. */
export function sunnahFor(k) {
  const { d, m } = hijriOf(k);
  const wd = parseKey(k).getDay();
  if ((m === 10 && d === 1) || (m === 12 && d >= 10 && d <= 13)) return ['haram'];
  if (m === 9) return [];
  const r = [];
  if (m === 12 && d === 9) r.push('Day of Arafah — expiates two years');
  if (m === 1 && d === 10) r.push('Ashura — expiates the past year');
  if (m === 1 && d === 9) r.push('Tasu\'a — fast with Ashura');
  if (m === 10 && d >= 2) r.push('Six days of Shawwal');
  if (d >= 13 && d <= 15) r.push('White days (13–15)');
  if (wd === 1) r.push('Monday');
  if (wd === 4) r.push('Thursday');
  return r;
}

// Plan: explicit dates the user intends to fast. Ramadan days are included automatically.
export const planned = () => LS.get('fast:plan', []);
export const fastLog = () => LS.get('fast:log', {}); // date -> 1 fasted, 2 broke/excused
export const ramadanAuto = () => LS.get('fast:ramadan', true);

export function isFastDay(k) {
  return planned().includes(k) || (ramadanAuto() && isRamadan(k));
}
export function togglePlan(k, on) {
  LS.update('fast:plan', [], (p) => { const s = new Set(p); on ? s.add(k) : s.delete(k); return [...s].filter((x) => x >= addDays(todayKey(), -60)).sort(); });
  syncFastDays();
}
export function logFast(k, v) { LS.update('fast:log', {}, (l) => { if (v) l[k] = v; else delete l[k]; return l; }); bus.emit('fast'); }

/** Next 45 fasting dates → native (suhoor alarm + iftar alert). */
export function syncFastDays() {
  const out = [];
  const t = todayKey();
  for (let i = 0; i < 45; i++) { const k = addDays(t, i); if (isFastDay(k)) out.push(k); }
  native.setSettings({ fastDays: out.join(',') });
  return out;
}

/** Ramadan overview for the current/next Ramadan: start date, day number, days left. */
export function ramadanInfo(k = todayKey()) {
  const h = hijriOf(k);
  if (h.m === 9) {
    let start = k; while (hijriOf(addDays(start, -1)).m === 9) start = addDays(start, -1);
    let end = k; while (hijriOf(addDays(end, 1)).m === 9) end = addDays(end, 1);
    return { now: true, day: h.d, start, end, total: Math.round((parseKey(end) - parseKey(start)) / 864e5) + 1 };
  }
  // days until next Ramadan
  for (let i = 1; i < 400; i++) { const x = addDays(k, i); if (hijriOf(x).m === 9) return { now: false, startsIn: i, start: x }; }
  return { now: false };
}

export function fastStats() {
  const l = fastLog();
  const year = new Date().getFullYear();
  const days = Object.entries(l).filter(([k, v]) => v === 1 && k.startsWith(String(year)));
  return { thisYear: days.length };
}
