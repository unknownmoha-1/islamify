// Local storage + date helpers + a tiny event bus.

export const LS = {
  get(k, d) {
    try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); bus.emit('store', k); },
  update(k, d, fn) { const v = fn(LS.get(k, d)); LS.set(k, v); return v; },
};

const handlers = {};
export const bus = {
  on(ev, f) { (handlers[ev] ||= new Set()).add(f); return () => handlers[ev].delete(f); },
  emit(ev, data) { (handlers[ev] || []).forEach((f) => { try { f(data); } catch (e) { console.error(e); } }); },
};

const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = () => dateKey(new Date());
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); };
export const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 86400000);

export function fmtTime(ms) {
  if (ms == null || ms < 0) return '--';
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function fmtDur(ms, withSec = false) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (withSec && m < 10) return `${m}m ${pad(sec)}s`;
  return `${Math.max(m, 0)}m`;
}

const hShift = (d) => { const off = LS.get('hijri:offset', 0); if (!off) return d; const x = new Date(d); x.setDate(x.getDate() + off); return x; };
export function hijri(d = new Date(), withYear = true) {
  d = hShift(d);
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) })
      .format(d).replace(' AH', '') + (withYear ? ' AH' : '');
  } catch { return ''; }
}

export function hijriMonth(d = new Date()) {
  d = hShift(d);
  try { return Number(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric' }).format(d)); } catch { return 0; }
}

export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return 'Peaceful night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export const profile = () => LS.get('profile', { name: '', onboarded: false, theme: 'dark', quranGoal: 10, translation: true, fontScale: 1, reciter: 'ar.alafasy' });
export const setProfile = (patch) => LS.set('profile', { ...profile(), ...patch });
