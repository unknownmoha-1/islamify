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

// Audio from everyayah.com (CORS-enabled, so surahs can be saved for offline listening).
export const RECITERS = [
  { id: 'ar.alafasy', name: 'Mishary Alafasy', dir: 'Alafasy_128kbps' },
  { id: 'ar.husary', name: 'Mahmoud Khalil Al-Husary', dir: 'Husary_128kbps' },
  { id: 'ar.minshawi', name: 'Muhammad Al-Minshawi', dir: 'Minshawy_Murattal_128kbps' },
  { id: 'ar.abdurrahmaansudais', name: 'Abdurrahman As-Sudais', dir: 'Abdurrahmaan_As-Sudais_192kbps' },
  { id: 'ar.mahermuaiqly', name: 'Maher Al-Muaiqly', dir: 'MaherAlMuaiqly128kbps' },
  { id: 'ar.abdulbasit', name: 'Abdul Basit (Murattal)', dir: 'Abdul_Basit_Murattal_192kbps' },
  { id: 'ar.shuraym', name: 'Saud Ash-Shuraym', dir: 'Saood_ash-Shuraym_128kbps' },
  { id: 'ar.dossari', name: 'Yasser Ad-Dossari', dir: 'Yasser_Ad-Dussary_128kbps' },
];
const p3 = (n) => String(n).padStart(3, '0');
export const audioUrl = (rec, g) => {
  const r = RECITERS.find((x) => x.id === rec) || RECITERS[0];
  const { s, a } = saOf(g);
  return `https://everyayah.com/data/${r.dir}/${p3(s)}${p3(a)}.mp3`;
};

// ---- Offline audio (Cache Storage) ----
const AUDIO_CACHE = 'quran-audio-v1';
export async function cachedAudio(url) {
  try { const c = await caches.open(AUDIO_CACHE); const r = await c.match(url); return r ? URL.createObjectURL(await r.blob()) : null; } catch { return null; }
}
export const offlineSurahs = () => LS.get('audio:offline', {}); // { "rec|s": true }
export async function downloadSurah(rec, s, onProgress) {
  const m = meta.surahs[s - 1];
  const c = await caches.open(AUDIO_CACHE);
  const gs = [];
  if (s !== 1 && s !== 9) gs.push(1); // basmala
  for (let a = 1; a <= m.ayahs; a++) gs.push(m.start + a - 1);
  let done = 0;
  const queue = gs.slice();
  async function worker() {
    while (queue.length) {
      const g = queue.shift(), url = audioUrl(rec, g);
      if (!(await c.match(url))) {
        const r = await fetch(url);
        if (!r.ok) throw new Error('Download failed (' + r.status + ')');
        await c.put(url, r);
      }
      onProgress?.(++done, gs.length);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  LS.update('audio:offline', {}, (o) => { o[rec + '|' + s] = true; return o; });
}
export async function deleteSurahAudio(rec, s) {
  const m = meta.surahs[s - 1];
  const c = await caches.open(AUDIO_CACHE);
  for (let a = 1; a <= m.ayahs; a++) await c.delete(audioUrl(rec, m.start + a - 1));
  LS.update('audio:offline', {}, (o) => { delete o[rec + '|' + s]; return o; });
}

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
