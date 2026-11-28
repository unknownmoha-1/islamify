// Backup & restore of everything: web data (localStorage) + phone-side data (settings, prayer log, done flags).
import { native, onNative } from './bridge.js';
import { todayKey, addDays, LS } from './store.js';

const DAYS = 1100;

export function makeBackup() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith('nat:')) continue;
    data[k] = localStorage.getItem(k);
  }
  const from = addDays(todayKey(), -(DAYS - 1));
  const log = Object.fromEntries(Object.entries(native.getLog(from, DAYS)).filter(([, v]) => v.some(Boolean)));
  const done = Object.fromEntries(Object.entries(native.getDone(from, DAYS)).filter(([, v]) => Object.keys(v).length));
  return { islamifyBackup: 2, at: new Date().toISOString(), data, settings: native.getSettings(), log, done };
}

export function restoreBackup(json) {
  const b = typeof json === 'string' ? JSON.parse(json) : json;
  if (!b || !b.islamifyBackup || !b.data) throw new Error('This is not an Islamify backup file');
  for (const [k, v] of Object.entries(b.data)) localStorage.setItem(k, v);
  if (b.settings) {
    const { modes, adj, ...rest } = b.settings;
    native.setSettings({ ...rest, ...(modes ? { modes } : {}), ...(adj ? { adj } : {}) });
  }
  for (const [d, arr] of Object.entries(b.log || {})) arr.forEach((v, i) => { if (v) native.setLog(d, i, v); });
  for (const [d, flags] of Object.entries(b.done || {})) for (const [k, v] of Object.entries(flags)) if (v) native.setDone(d, k, true);
  return true;
}

export const backupName = () => `Islamify-backup-${todayKey()}.json`;

/** Saves to the phone's Downloads/Islamify folder (native) or downloads a file (browser). */
export function saveBackupFile(silent = false) {
  const text = JSON.stringify(makeBackup());
  LS.set('backup:last', Date.now());
  return native.saveFile(silent ? 'Islamify-backup-auto.json' : backupName(), text, silent);
}

/** Weekly automatic backup on app open (keeps one rolling file). */
export function autoBackup() {
  if (!LS.get('backup:auto', true) || !native.canSaveFiles) return;
  if (Date.now() - LS.get('backup:last', 0) < 7 * 864e5) return;
  try { saveBackupFile(true); } catch { /* ignore */ }
}

export function pickBackupFile() {
  return new Promise((resolve, reject) => {
    const off = onNative('file', (d) => { off(); if (d?.text) resolve(d.text); else reject(new Error(d?.error || 'No file chosen')); });
    native.pickFile();
  });
}
