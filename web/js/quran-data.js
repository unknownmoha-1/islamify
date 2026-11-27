// Quran text (bundled Tanzil text via alquran.cloud), metadata and recitation audio.
import { LS, todayKey } from './store.js';

let meta = null;
const texts = {};
const loading = {};

export async function loadMeta() {
  if (!meta) meta = await (await fetch('data/meta.json')).json();
  return meta;
}
export const getMeta = () => meta;

/** editions: 'quran-uthmani' (display), 'quran-simple' (diacritized, matches clean word-for-word), 'quran-clean' (matching), 'en-sahih' */
export function loadText(ed) {
  if (texts[ed]) return Promise.resolve(texts[ed]);
  loading[ed] ||= fetch(`data/${ed}.json`).then((r) => r.json()).then((d) => (texts[ed] = d));
  return loading[ed];
}

export const gOf = (s, a) => meta.surahs[s - 1].start + a - 1;
export function saOf(g) {
  let lo = 0, hi = meta.surahs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (meta.surahs[mid].start <= g) lo = mid; else hi = mid - 1;
  }
  const s = meta.surahs[lo];
  return { s: s.n, a: g - s.start + 1 };
}
export function juzOf(s, a) {
  let j = 0;
  meta.juz.forEach(([js, ja], i) => { if (s > js || (s === js && a >= ja)) j = i; });
  return j + 1;
}

export const RECITERS = [
  { id: 'ar.alafasy', name: 'Mishary Alafasy', kbps: 128 },
  { id: 'ar.husary', name: 'Mahmoud Khalil Al-Husary', kbps: 128 },
  { id: 'ar.minshawi', name: 'Muhammad Al-Minshawi', kbps: 128 },
  { id: 'ar.abdurrahmaansudais', name: 'Abdurrahman As-Sudais', kbps: 64 },
  { id: 'ar.mahermuaiqly', name: 'Maher Al-Muaiqly', kbps: 128 },
];
export const audioUrl = (rec, g) => {
  const r = RECITERS.find((x) => x.id === rec) || RECITERS[0];
  return `https://cdn.islamic.network/quran/audio/${r.kbps}/${r.id}/${g}.mp3`;
};

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const arNum = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);

// Reading progress
export const lastRead = () => LS.get('quran:last', null);
export const setLastRead = (s, a) => LS.set('quran:last', { s, a, at: Date.now() });
export const bookmarks = () => LS.get('quran:bookmarks', []);
export function toggleBookmark(s, a) {
  const b = bookmarks();
  const i = b.findIndex((x) => x.s === s && x.a === a);
  if (i >= 0) b.splice(i, 1); else b.unshift({ s, a, at: Date.now() });
  LS.set('quran:bookmarks', b);
  return i < 0;
}
export function readToday() { return LS.get('quran:read:' + todayKey(), []); }
export function markRead(g) {
  const k = 'quran:read:' + todayKey();
  const r = LS.get(k, []);
  if (!r.includes(g)) { r.push(g); LS.set(k, r); }
  return r.length;
}
