import { h, icon, toast } from './ui.js';
import { native, onNative, isNative } from './bridge.js';
import { profile, bus, LS } from './store.js';
import { applyTheme } from './theme.js';
import { clearCache } from './prayers.js';
import today from './pages/today.js';
import prayer, { prayerSettings } from './pages/prayer.js';
import quranHome, { reader } from './pages/quran.js';
import hifzHome, { hifzSetup, hifzSession, recitePage } from './pages/hifz.js';
import adhkarHome, { adhkarSession, tasbih } from './pages/adhkar.js';
import more, { reminders, appearance, about, qibla, welcome } from './pages/more.js';

const ROUTES = [
  [/^\/?$/, today, 'home'],
  [/^\/prayer$/, prayer, 'prayer'],
  [/^\/prayer\/settings$/, prayerSettings, 'prayer'],
  [/^\/quran$/, quranHome, 'quran'],
  [/^\/quran\/(\d+)(?:\/(\d+))?$/, reader, 'quran', 'reader'],
  [/^\/hifz$/, hifzHome, 'quran'],
  [/^\/hifz\/setup$/, hifzSetup, 'quran'],
  [/^\/hifz\/session$/, hifzSession, 'quran', 'immersive'],
  [/^\/recite\/(\d+)(?:\/(\d+))?$/, recitePage, 'quran', 'immersive'],
  [/^\/adhkar$/, adhkarHome, 'adhkar'],
  [/^\/adhkar\/(\w+)$/, adhkarSession, 'adhkar'],
  [/^\/tasbih$/, tasbih, 'adhkar'],
  [/^\/qibla$/, qibla, 'more'],
  [/^\/more$/, more, 'more'],
  [/^\/settings\/reminders$/, reminders, 'more'],
  [/^\/settings\/appearance$/, appearance, 'more'],
  [/^\/settings\/about$/, about, 'more'],
  [/^\/welcome$/, welcome, 'none', 'immersive'],
];

const TABS = [
  ['home', '#/', 'home', 'Today'],
  ['prayer', '#/prayer', 'mosque', 'Prayer'],
  ['quran', '#/quran', 'book', 'Qur\'an'],
  ['adhkar', '#/adhkar', 'beads', 'Adhkar'],
  ['more', '#/more', 'grid', 'More'],
];

const app = document.getElementById('app');
const tabs = document.getElementById('tabs');
let cleanup = null, renderId = 0, pendingReload = false;

tabs.append(...TABS.map(([id, href, ic, label]) => h('a', { class: 'tab', href, dataset: { tab: id } }, icon(ic, 22), h('span', null, label))));

async function render() {
  const id = ++renderId;
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  const path = (location.hash || '#/').slice(1).split('?')[0];
  if (!profile().onboarded && path !== '/welcome') { location.replace('#/welcome'); return; }
  if (pendingReload && !/session|recite/.test(path)) { native.reload(); return; }
  let route = ROUTES.find(([re]) => re.test(path)) || ROUTES[0];
  const m = path.match(route[0]) || [];
  const view = h('main', { class: 'view enter' });
  app.replaceChildren(view);
  window.scrollTo(0, 0);
  document.body.dataset.mode = route[3] || '';
  tabs.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === route[2]));
  try {
    const res = await route[1](view, ...m.slice(1));
    if (id !== renderId) { if (typeof res === 'function') res(); return; }
    cleanup = typeof res === 'function' ? res : null;
  } catch (e) {
    console.error(e);
    view.append(h('div', { class: 'page' }, h('div', { class: 'card' }, h('h2', null, 'Something went wrong'), h('p', { class: 'muted xs' }, String(e?.message || e)),
      h('a', { class: 'btn primary', href: '#/' }, 'Go home'))));
  }
}

window.addEventListener('hashchange', render);
bus.on('rerender', () => { clearCache(); render(); });

// Safe-area (status bar) inset from the Android shell
function setInsets(d) { if (d) document.documentElement.style.setProperty('--safe-top', (d.top || 0) + 'px'); }
setInsets(native.insets());
onNative('insets', setInsets);

// Live updates
onNative('update', (d) => {
  const path = (location.hash || '#/').slice(1);
  toast(`Islamify updated ✨ ${d?.notes || ''}`, 2500);
  if (/session|recite/.test(path)) pendingReload = true;
  else setTimeout(() => native.reload(), 1800);
});
onNative('apkUpdate', (d) => LS.set('apkUpdate', d));
onNative('resume', () => {
  clearCache();
  const path = (location.hash || '#/').slice(1);
  if (path === '/' || path === '' || path === '/prayer') render();
});
// Day rollover while app stays open
let lastDay = new Date().toDateString();
setInterval(() => { if (new Date().toDateString() !== lastDay) { lastDay = new Date().toDateString(); clearCache(); render(); } }, 60000);

window.matchMedia?.('(prefers-color-scheme: light)').addEventListener?.('change', applyTheme);
applyTheme();
if (!isNative) document.body.classList.add('web');
render();
