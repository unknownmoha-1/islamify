// Weekly report: an honest look at the last 7 days and one focus for next week.
import { h, icon } from './ui.js';
import { native } from './bridge.js';
import { todayKey, addDays, LS } from './store.js';
import { FIVE, logRange } from './prayers.js';
import { getH } from './hifz-core.js';
import { fastLog } from './fasting.js';

export function weekStats(end = todayKey()) {
  const start = addDays(end, -6);
  const log = logRange(7, end);
  const done = native.getDone(start, 7);
  const H = getH();
  const fl = fastLog();
  let onTime = 0, jamaah = 0, mosque = 0, late = 0, missed = 0, unlogged = 0, adhkarDays = 0, ayahsRead = 0, learned = 0, reviewed = 0, fasts = 0;
  for (let i = 0; i < 7; i++) {
    const k = addDays(start, i);
    const l = log[k] || [];
    FIVE.forEach((p) => { const v = l[p] || 0; if (v === 1) onTime++; else if (v === 2 || v === 5 || v === 6) { onTime++; jamaah++; if (v >= 5) mosque++; } else if (v === 3) late++; else if (v === 4) missed++; else unlogged++; });
    const d = done[k] || {};
    if (d.morning || d.evening) adhkarDays++;
    ayahsRead += LS.get('quran:read:' + k, []).length;
    learned += H.log?.[k]?.n || 0; reviewed += H.log?.[k]?.r || 0;
    if (fl[k] === 1) fasts++;
  }
  // Prayer that slipped most often
  const slips = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 7; i++) { const l = log[addDays(start, i)] || []; FIVE.forEach((p) => { if (![1, 2, 5, 6].includes(l[p])) slips[p]++; }); }
  const worst = FIVE.reduce((a, b) => (slips[b] > slips[a] ? b : a), FIVE[0]);
  return { onTime, jamaah, mosque, late, missed, unlogged, adhkarDays, ayahsRead, learned, reviewed, fasts, worst, worstCount: slips[worst] };
}

const PN = ['Fajr', '', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export function focusFor(w) {
  if (w.worstCount >= 3) return `Guard ${PN[w.worst]} this week — it slipped ${w.worstCount} times. Set its alarm to loud and sleep/plan around it.`;
  if (w.adhkarDays < 4) return 'Make morning & evening adhkar daily — the Essential set takes about 3 minutes.';
  if (!w.learned && !w.reviewed) return 'Do one short hifz session a day — even 1 ayah keeps the habit alive.';
  if (w.jamaah < 10) return 'Pray more in jama\'ah — 27 times the reward. Aim for at least one masjid prayer a day.';
  return 'MashaAllah — keep it up, and add one sunnah: Monday/Thursday fasting or tahajjud.';
}

export function reportCard(onClose) {
  const w = weekStats();
  const pct = Math.round((w.onTime / 35) * 100);
  const cell = (ic, v, label) => h('div', { class: 'rp-cell' }, icon(ic, 16), h('b', null, v), h('small', null, label));
  return h('section', { class: 'card report' },
    h('div', { class: 'card-head' }, h('div', null, h('small', { class: 'eyebrow' }, 'Your week'), h('h2', null, `${pct}% of prayers on time`)),
      onClose ? h('button', { class: 'icon-btn ghost', onclick: onClose }, icon('x', 18)) : null),
    h('div', { class: 'rp-bar' }, h('i', { class: 'ok', style: { width: (w.onTime / 35) * 100 + '%' } }), h('i', { class: 'late', style: { width: (w.late / 35) * 100 + '%' } }), h('i', { class: 'miss', style: { width: (w.missed / 35) * 100 + '%' } })),
    h('div', { class: 'rp-grid' },
      cell('mosque', w.jamaah, w.mosque ? `jama'ah · ${w.mosque} at mosque` : 'in jama\'ah'),
      cell('sunrise', `${w.adhkarDays}/7`, 'adhkar days'),
      cell('book', w.ayahsRead, 'ayahs read'),
      cell('brain', w.learned, 'ayahs memorized'),
      w.fasts ? cell('moon', w.fasts, 'fasts') : cell('refresh', w.reviewed, 'reviews')),
    h('div', { class: 'rp-focus' }, icon('target', 16), h('span', null, focusFor(w))));
}
