// Fresh start: wipe history and progress (prayer log, missed prayers, adhkar, Qur'an, hifz, Arabic, chats)
// but keep who you are and how the phone is set up (name, location, alarms, Focus Lock, preferences).
import { native } from './bridge.js';
import { LS } from './store.js';
import { todayKey, addDays } from './store.js';

const KEEP = new Set(['profile', 'nat:settings', 'places', 'loc:checked', 'loc:moved', 'hijri:offset', 'audio:offline', 'ai:off', 'ai:device',
  'adhkar:mode', 'masri:prefs', 'ask:prefs', 'backup:auto', 'backup:last', 'fast:plan', 'fast:synced', 'fast:ramadan', 'apkUpdate', 'onetime',
  'nat:log', 'nat:done']); // browser copies of the phone's log: cleared day by day above, today kept
const KEEP_PREFIX = ['focus:', 'fresh:'];

/** Clears everything before today (today's prayers and tasks stay, so Focus Lock doesn't re-lock what you already did). */
export function freshStart() {
  const tk = todayKey(), from = addDays(tk, -400);
  const logs = native.getLog(from, 400), done = native.getDone(from, 400);
  for (const [k, v] of Object.entries(logs)) if (k < tk) (v || []).forEach((s, i) => { if (s) native.setLog(k, i, 0); });
  for (const [k, flags] of Object.entries(done)) if (k < tk) for (const [f, on] of Object.entries(flags || {})) if (on) native.setDone(k, f, false);
  const kill = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!KEEP.has(k) && !KEEP_PREFIX.some((p) => k.startsWith(p))) kill.push(k);
  }
  kill.forEach((k) => localStorage.removeItem(k));
  LS.set('fresh:at', tk);
  return kill.length;
}

/** The fresh start the user asked for on 6 Dec 2026, run once on their phone when this update arrives. */
export function freshStartOnce() {
  const id = 'fresh:2026-12-06';
  if (LS.get(id, false)) return false;
  freshStart();
  LS.set(id, true);
  return true;
}
