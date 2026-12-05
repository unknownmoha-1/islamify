import { h, icon, toast } from './ui.js';
import { native, onNative, isNative } from './bridge.js';
import { profile, bus, LS } from './store.js';
import { applyTheme } from './theme.js';
import { clearCache } from './prayers.js';
import today from './pages/today.js';
import prayer, { prayerSettings } from './pages/prayer.js';
import quranHome, { reader } from './pages/quran.js';
import hifzHome, { hifzSetup, hifzSession, recitePage, hifzRevise } from './pages/hifz.js';
import adhkarHome, { adhkarSession, tasbih } from './pages/adhkar.js';
import more, { reminders, appearance, about, qibla, welcome, backupPage } from './pages/more.js';
import fastingPage from './pages/fasting.js';
import reportPage from './pages/report.js';
import askPage from './pages/ask.js';
import learnHome, { learnTopic } from './pages/learn.js';
import mosquePage, { checkIn } from './pages/mosque.js';
import memorizeHome, { memorizeSession } from './pages/memorize.js';
import masriHome, { masriRules, masriUnit, masriDialog, masriSession, masriTutor } from './pages/masri.js';
import focusPage from './pages/focus.js';
import { freshStartOnce } from './fresh.js';
import classPage, { schoolPage, classReturnBar } from './pages/classes.js';
import { todayKey } from './store.js';
import { syncFastDays } from './fasting.js';
import { autoBackup } from './backup.js';

const ROUTES = [
  [/^\/?$/, today, 'home'],
  [/^\/prayer$/, prayer, 'prayer'],
  [/^\/prayer\/settings$/, prayerSettings, 'prayer'],
  [/^\/quran$/, quranHome, 'quran'],
  [/^\/quran\/(\d+)(?:\/(\d+))?$/, reader, 'quran', 'reader'],
  [/^\/hifz$/, hifzHome, 'quran'],
  [/^\/hifz\/setup$/, hifzSetup, 'quran'],
  [/^\/hifz\/session$/, hifzSession, 'quran', 'immersive'],
  [/^\/hifz\/revise$/, hifzRevise, 'quran', 'immersive'],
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
  [/^\/fasting$/, fastingPage, 'more'],
  [/^\/report$/, reportPage, 'home'],
  [/^\/ask(?:\/(.+))?$/, askPage, 'more', 'immersive'],
  [/^\/learn$/, learnHome, 'more'],
  [/^\/learn\/([\w-]+)$/, learnTopic, 'more'],
  [/^\/settings\/backup$/, backupPage, 'more'],
  [/^\/mosque$/, mosquePage, 'prayer'],
  [/^\/checkin\/(\d)$/, (root, i) => { location.replace('#/'); setTimeout(() => checkIn(todayKey(), Number(i), () => bus.emit('store', 'log')), 400); }, 'home'],
  [/^\/memorize$/, memorizeHome, 'quran'],
  [/^\/memorize\/(\w+)\/([\w-]+)$/, memorizeSession, 'quran', 'immersive'],
  [/^\/masri$/, masriHome, 'more'],
  [/^\/masri\/rules$/, masriRules, 'more'],
  [/^\/masri\/unit\/(\w+)$/, masriUnit, 'more'],
  [/^\/masri\/dialog\/(\w+)$/, masriDialog, 'more'],
  [/^\/masri\/(today|learn|practice)(?:\/(\w+))?$/, masriSession, 'more', 'immersive'],
  [/^\/masri\/tutor\/(\w+)$/, masriTutor, 'more', 'immersive'],
  [/^\/focus(?:\/(blocked)\/([\w.:-]+))?$/, focusPage, 'more'],
  [/^\/classes$/, schoolPage, 'more'],
  [/^\/class\/(quran|arabic)$/, classPage, 'more'],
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
    // While a class is in progress, other (non-immersive) pages offer a way back to it.
    const back = !route[3] && classReturnBar(path);
    const pg = back && view.querySelector('.page');
    if (pg) { const top = pg.querySelector(':scope > .topbar'); top ? top.after(back) : pg.prepend(back); }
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
// The app-install banner disappears as soon as the installed app is current.
{
  const apk = LS.get('apkUpdate', null), have = native.info().nativeVersion || 0;
  if (apk && (!isNative || apk.version <= have)) LS.set('apkUpdate', null);
}
// One-time fresh start the user asked for (history and progress cleared, settings kept)
if (profile().onboarded && freshStartOnce()) { setTimeout(() => { bus.emit('rerender'); toast('Fresh start: your history is cleared. Bismillah, a new beginning', 4500); }, 300); }
// Follow the user when they travel: quietly re-check location (max every 3 hours)
function followLocation() {
  if (!profile().onboarded || Date.now() - LS.get('loc:checked', 0) < 3 * 3600e3) return;
  LS.set('loc:checked', Date.now());
  native.refreshLocation();
}
onNative('location', (d) => {
  if (d?.moved) { LS.set('loc:moved', { place: d.place, at: Date.now() }); clearCache(); syncFastDays(); render(); }
});
onNative('resume', () => {
  followLocation();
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
// Daily housekeeping (after first paint)
setTimeout(() => {
  try { followLocation(); } catch (e) { console.error(e); }
  try { if (LS.get('fast:synced') !== new Date().toDateString()) { syncFastDays(); LS.set('fast:synced', new Date().toDateString()); } } catch (e) { console.error(e); }
  try { autoBackup(); } catch (e) { console.error(e); }
  native.updateWidget();
}, 1500);
