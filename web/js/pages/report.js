import { h, icon, header } from '../ui.js';
import { todayKey, addDays, LS } from '../store.js';
import { reportCard, weekStats } from '../report.js';
import { logRange, prayerStreak, stats30, FIVE, STATUS } from '../prayers.js';
import { getH, stats as hifzStats } from '../hifz-core.js';

export default function reportPage(root) {
  const tk = todayKey();
  const log = logRange(60);
  const s30 = stats30(logRange(30));
  const hst = hifzStats(getH());
  const week = h('div', { class: 'week' }, Array.from({ length: 7 }, (_, n) => {
    const k = addDays(tk, n - 6);
    const l = log[k] || [];
    return h('div', { class: 'wk-col' + (k === tk ? ' today' : '') },
      h('small', null, new Date(k + 'T12:00').toLocaleDateString([], { weekday: 'narrow' })),
      FIVE.map((i) => h('i', { class: 'wk-dot ' + STATUS[l[i] || 0].cls })));
  }));
  root.append(h('div', { class: 'page' },
    header('Your progress'),
    reportCard(null),
    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Prayers this week'), h('a', { class: 'link', href: '#/prayer' }, 'Log')), week),
    h('section', { class: 'stats-grid' },
      stat('flame', prayerStreak(log), 'day prayer streak'),
      stat('target', s30.pct + '%', 'on time (30 days)'),
      stat('brain', hst.memorized, 'ayahs memorized'),
      stat('star', hst.strong, 'strong in memory')),
    h('p', { class: 'hint' }, 'A new weekly report appears on Friday. Be honest with your log — it\'s between you and Allah.')));
}
const stat = (ic, v, l) => h('div', { class: 'stat' }, icon(ic, 18), h('b', null, v), h('small', null, l));
