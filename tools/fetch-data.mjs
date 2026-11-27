// Downloads Quran text/translation/meta from api.alquran.cloud (Tanzil text) and fonts from Google Fonts,
// and writes compact files into web/data and web/fonts. Run: node tools/fetch-data.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
mkdirSync(join(root, 'data'), { recursive: true });
mkdirSync(join(root, 'fonts'), { recursive: true });

async function json(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return (await r.json()).data;
}

function stripBasmala(surahs, basmala) {
  const norm = (s) => s.replace(/^﻿/, '').trim();
  const bare = (w) => w.replace(/[ً-ٰٟۖ-ۭ]/g, '').replace(/[ٱآأإ]/g, 'ا');
  const b = norm(basmala).split(/\s+/).map(bare).join(' ');
  let stripped = 0;
  for (const s of surahs) {
    if (s.number === 1 || s.number === 9) continue;
    const w = norm(s.ayahs[0].text).split(/\s+/);
    if (w.slice(0, 4).map(bare).join(' ') === b) { s.ayahs[0].text = w.slice(4).join(' '); stripped++; }
  }
  return stripped;
}

async function edition(id) {
  const d = await json(`https://api.alquran.cloud/v1/quran/${id}`);
  const surahs = d.surahs;
  if (!id.startsWith('en.')) {
    const n = stripBasmala(surahs, surahs[0].ayahs[0].text);
    console.log(id, 'basmala stripped from', n, 'surahs (expect 112)');
  }
  return surahs.map((s) => s.ayahs.map((a) => a.text.replace(/^﻿/, '').trim()));
}

const uthmani = await edition('quran-uthmani');
const clean = await edition('quran-simple-clean');
const simple = await edition('quran-simple');
writeFileSync(join(root, 'data', 'quran-simple.json'), JSON.stringify(simple));
let d2 = 0; simple.forEach((s, i) => s.forEach((a, j) => { if (a.split(/\s+/).length !== clean[i][j].split(/\s+/).length) d2++; }));
console.log('simple vs clean word-count diffs (want 0):', d2);
const en = await edition('en.sahih');
writeFileSync(join(root, 'data', 'quran-uthmani.json'), JSON.stringify(uthmani));
writeFileSync(join(root, 'data', 'quran-clean.json'), JSON.stringify(clean));
writeFileSync(join(root, 'data', 'en-sahih.json'), JSON.stringify(en));

const meta = await json('https://api.alquran.cloud/v1/meta');
const surahs = meta.surahs.references.map((s) => ({
  n: s.number, ar: s.name, en: s.englishName, tr: s.englishNameTranslation, ayahs: s.numberOfAyahs, type: s.revelationType,
}));
let g = 0;
for (const s of surahs) { s.start = g + 1; g += s.ayahs; }
const juz = meta.juzs.references.map((j) => [j.surah, j.ayah]);
const pages = meta.pages.references.map((p) => [p.surah, p.ayah]);
writeFileSync(join(root, 'data', 'meta.json'), JSON.stringify({ surahs, juz, pages, total: g }));
console.log('ayahs', g, 'juz', juz.length, 'pages', pages.length);

// Word-count sanity: Uthmani and clean editions should usually have the same number of words per ayah.
let diff = 0;
uthmani.forEach((s, i) => s.forEach((a, j) => { if (a.split(/\s+/).length !== clean[i][j].split(/\s+/).length) diff++; }));
console.log('ayahs with different word counts uthmani vs clean:', diff);

// Fonts (woff2) — ask Google Fonts for a modern UA so it serves woff2.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const families = [
  ['Amiri Quran', 'family=Amiri+Quran'],
  ['Amiri', 'family=Amiri:wght@400;700'],
  ['Manrope', 'family=Manrope:wght@400..800'],
];
let css = '';
for (const [name, q] of families) {
  const text = await (await fetch(`https://fonts.googleapis.com/css2?${q}&display=swap`, { headers: { 'User-Agent': UA } })).text();
  const blocks = text.split('@font-face').slice(1);
  let i = 0;
  for (const b of blocks) {
    const sub = (text.split('@font-face')[blocks.indexOf(b)].match(/\/\* ([\w-]+) \*\/\s*$/) || [])[1] || 'x';
    if (!/arabic|latin(?!-ext)/.test(sub)) continue; // keep arabic + basic latin only
    const url = b.match(/url\((https:[^)]+)\)/)[1];
    const weight = ((b.match(/font-weight:\s*([\d ]+);/) || [])[1] || '400').trim();
    const range = (b.match(/unicode-range:\s*([^;]+);/) || [])[1];
    const file = `${name.replace(/\s/g, '')}-${weight.replace(' ', '_')}-${sub}-${i++}.woff2`;
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    writeFileSync(join(root, 'fonts', file), buf);
    css += `@font-face{font-family:'${name}';font-style:normal;font-weight:${weight};font-display:swap;src:url(../fonts/${file}) format('woff2');${range ? `unicode-range:${range};` : ''}}\n`;
    console.log('font', file, buf.length);
  }
}
writeFileSync(join(root, 'css', 'fonts.css'), css);
console.log('done');
