// Focus Lock: distracting apps stay locked until the duties that are due are done.
// Enforcement lives in the Android app (FocusService); this page sets it up and shows what's left.
import { h, icon, toast, header, toggle, sheet, haptic } from '../ui.js';
import { native, onNative } from '../bridge.js';
import { todayKey, addDays, bus } from '../store.js';
import { day, setStatus, NAMES } from '../prayers.js';

const SOCIAL = ['com.instagram.android', 'com.instagram.barcelona', 'com.zhiliaoapp.musically', 'com.ss.android.ugc.trill', 'com.zhiliaoapp.musically.go',
  'com.facebook.katana', 'com.facebook.lite', 'com.twitter.android', 'com.snapchat.android', 'com.google.android.youtube', 'com.reddit.frontpage', 'com.pinterest'];
const TASKS = [['morning', 'Morning adhkar', 'sunrise'], ['quran', "Qur'an daily goal", 'book'], ['hifz', 'Hifz session', 'brain'], ['evening', 'Evening adhkar (from Asr)', 'moon']];
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = (s) => { const [a, b] = String(s).split(':').map(Number); return Number.isFinite(a) && Number.isFinite(b) ? a * 60 + b : 1380; };
const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const left = (t) => { const m = Math.max(0, Math.round((t - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };

let appsCache = null;
const apps = () => (appsCache ||= native.listApps());

const NEXT = { 0: 1, 2: 3, 3: 4, 4: 5 }; // a prayer's time ends when the next one starts (Isha: at Fajr)

/** A button that needs a second tap, for "I did it outside the app" marks (on your honour). */
function honour(label, onDone) {
  const b = h('button', { class: 'btn ghost sm' }, label);
  let armed = false;
  b.onclick = () => {
    if (!armed) { armed = true; b.textContent = 'Tap again to confirm'; b.classList.add('armed'); setTimeout(() => { armed = false; b.textContent = label; b.classList.remove('armed'); }, 4000); return; }
    haptic(15); onDone();
  };
  return b;
}

/** What's due, in order (obligatory prayers, then adhkar before their time runs out, then Qur'an, then hifz),
 *  each with the way to do it and the way to mark it. */
function duties(S, redraw) {
  const tk = todayKey(), yk = addDays(tk, -1);
  const mark = (fn, msg) => { fn(); toast(msg); setTimeout(redraw, 150); };
  const step = (n, key, title, sub, acts) => h('div', { class: 'fl-step' + (n === 1 ? ' now' : '') },
    h('span', { class: 'fl-num' }, n === 1 ? icon('right', 14) : String(n)),
    h('div', { class: 'grow' }, h('b', null, title), sub ? h('small', null, sub) : null, acts ? h('div', { class: 'fl-acts' }, acts) : null));
  return h('div', { class: 'fl-steps' }, S.reasons.map(([key, title, route], idx) => {
    const n = idx + 1;
    if (key.startsWith('pray:')) {
      const y = key === 'pray:y5', i = y ? 5 : Number(key.slice(5)), dk = y ? yk : tk;
      const T = day(dk), end = i === 5 ? (day(addDays(dk, 1)).times[0]) : T.times[NEXT[i]];
      const late = end > 0 && Date.now() >= end;
      const name = i === 2 && T.friday ? "Jumu'ah / Dhuhr" : NAMES[i];
      return step(n, key, title, late ? `Its time has passed: make it up now, then mark it.` : `Pray ${name}, then mark it. Logging is on your honour.`,
        late ? [h('button', { class: 'btn primary sm', onclick: () => mark(() => setStatus(dk, i, 3), `${NAMES[i]} made up. May Allah accept it`) }, icon('check', 15), 'Made it up')]
          : [h('button', { class: 'btn primary sm', onclick: () => mark(() => setStatus(dk, i, 1), `${NAMES[i]} logged. May Allah accept it`) }, icon('check', 15), 'Prayed'),
            h('button', { class: 'btn ghost sm', onclick: () => mark(() => setStatus(dk, i, 2), `${NAMES[i]} in jama'ah. May Allah accept it`) }, "In jama'ah")]);
    }
    if (key === 'morning' || key === 'evening') {
      return step(n, key, title, key === 'morning' ? 'Best before sunrise. Still counts until Dhuhr.' : 'From Asr. Still counts until a third of the night.',
        [h('a', { class: 'btn primary sm', href: route }, icon('play', 14), 'Start'),
          honour('Said them already', () => mark(() => native.setDone(tk, key, true), 'Marked. BarakAllahu feek'))]);
    }
    if (key === 'quran') {
      return step(n, key, title, 'Read your daily ayahs. Reading from a mushaf counts too.',
        [h('a', { class: 'btn primary sm', href: '#/quran' }, icon('book', 14), 'Read'),
          honour('Read from a mushaf', () => mark(() => native.setDone(tk, 'quran', true), 'Marked. BarakAllahu feek'))]);
    }
    if (key === 'hifz') {
      return step(n, key, title, 'Revise first, then the new lesson, like in the madrasa.',
        [h('a', { class: 'btn primary sm', href: '#/class/quran' }, icon('mic', 14), 'Start class'),
          honour('Did it with my teacher', () => mark(() => native.setDone(tk, 'hifz', true), 'Marked. BarakAllahu feek'))]);
    }
    return step(n, key, title, key === 'night' ? 'Rest now and wake for Fajr. It opens at Fajr.' : null,
      route ? [h('a', { class: 'btn primary sm', href: route }, 'Do it')] : null);
  }));
}

/** The screen people land on when a locked app is opened. */
function blockedView(page, S, what, redraw) {
  const name = what === 'protect' ? null : what.startsWith('site:') ? what.slice(5) : (S.names[what] || 'This app');
  const free = !S.reasons.length;
  page.append(
    header('Focus Lock', { back: false, right: h('a', { class: 'icon-btn', href: '#/focus' }, icon('settings', 20)) }),
    h('section', { class: 'fl-hero ' + (free && what !== 'protect' ? 'free' : 'locked') },
      h('div', { class: 'fl-hero-ic' }, icon(free && what !== 'protect' ? 'unlock' : what === 'protect' ? 'shield' : 'lock', 34)),
      what === 'protect'
        ? [h('h2', null, 'Islamify is protected'), h('p', null, 'While Focus Lock is on, its settings and uninstall screens stay closed, so it can\'t be switched off on impulse. To change rules or turn it off, ask here. Loosening takes effect after 24 hours.')]
        : free
          ? [h('h2', null, `${name} is unlocked`), h('p', null, 'Your duties are done for now. Alhamdulillah, go ahead and open it again.')]
          : [h('h2', null, `${name} is locked`), h('p', null, 'Not yet. Do these in order, mark each one, and it opens by itself.')]),
    what !== 'protect' && !free ? duties(S, redraw) : null,
    h('a', { class: 'btn ghost block fl-manage', href: '#/focus' }, icon('lock', 18), 'Focus Lock settings'),
    h('p', { class: 'hint' }, '“Indeed, prayer prohibits immorality and wrongdoing.” (29:45)'));
}

export default function focusPage(root, sub, what) {
  const page = h('div', { class: 'page focus' });
  root.append(page);
  let draft = null, query = '', showAll = false, timer;
  const redraw = () => draw();
  const offB = bus.on('done', redraw), offL = bus.on('log', redraw);
  const off = onNative('resume', () => draw());
  timer = setInterval(() => { if (!document.hidden) draw(true); }, 30000);

  function draw(statusOnly) {
    const S = native.focusState();
    if (statusOnly && draft) { page.querySelector('.fl-status')?.replaceWith(statusCard(S)); return; }
    page.innerHTML = '';
    if (sub === 'blocked' && what) return blockedView(page, S, what, redraw);
    if (!draft) draft = JSON.parse(JSON.stringify(S.pending || S.cfg));
    if (!S.cfg.on && !draft.apps.length && !S.pending) {
      const installed = new Set(apps().map((a) => a.p));
      draft.apps = SOCIAL.filter((p) => installed.has(p));
    }
    const on = S.cfg.on;
    page.append(header('Focus Lock', { sub: on ? 'On · in control' : 'Lock distractions behind your duties' }));

    if (!native.hasFocus()) {
      page.append(h('section', { class: 'card banner info' }, h('span', { class: 'ic' }, icon('download', 20)),
        h('span', { class: 'grow' }, h('b', null, 'Update the Islamify app'), h('small', null, 'Focus Lock needs app version 6 or newer. Open More → About to update.'))));
      return;
    }
    if (S.web) page.append(h('section', { class: 'card banner info' }, h('span', { class: 'ic' }, icon('info', 20)),
      h('span', { class: 'grow' }, h('b', null, 'Preview'), h('small', null, 'The lock itself only works in the Islamify Android app.'))));

    if (!on) page.append(intro());
    if (on) page.append(statusCard(S));
    if (on && !S.service) page.append(h('section', { class: 'card fl-warn' },
      h('b', null, 'The lock can\'t see your apps right now'),
      h('p', null, 'Android switched off Islamify Focus Lock in Accessibility (this can happen after an update). Turn it back on to keep the lock working.'),
      h('button', { class: 'btn primary', onclick: () => native.openSystem('accessibility') }, 'Open Accessibility')));
    if (S.pending) page.append(pendingCard(S));

    page.append(appsSection(), rulesSection());
    if (!on) page.append(setupSection(S));
    page.append(actions(S));
    page.append(h('p', { class: 'hint' }, 'Islamify only checks which app or website is open. It never reads or sends what you see or type.'));
  }

  function intro() {
    return h('section', { class: 'card fl-intro' },
      h('div', { class: 'fl-hero-ic sm' }, icon('lock', 26)),
      h('h3', null, 'It\'s in control, not you'),
      h('ul', null,
        h('li', null, 'Your chosen apps stay locked until what\'s due is done: the prayer that has come in, and your daily tasks.'),
        h('li', null, 'Making it stricter works instantly. Loosening it (or turning it off) waits ', h('b', null, '24 hours'), '.'),
        h('li', null, 'While it\'s on, Islamify\'s settings and uninstall screens stay closed.')));
  }

  function statusCard(S) {
    const free = !S.reasons.length;
    const names = S.cfg.apps.map((p) => S.names[p] || p.split('.').pop());
    return h('section', { class: 'card fl-status ' + (free ? 'free' : 'locked') },
      h('div', { class: 'fl-st-top' },
        h('div', { class: 'fl-hero-ic sm' }, icon(free ? 'unlock' : 'lock', 24)),
        h('div', { class: 'grow' }, h('b', null, free ? 'Unlocked: duties done' : `Locked: ${S.reasons.length} to do`),
          h('small', null, names.slice(0, 4).join(', ') + (names.length > 4 ? ` +${names.length - 4}` : '')))),
      free ? h('p', { class: 'muted xs' }, 'It locks again when the next prayer comes in.') : duties(S, redraw));
  }

  function pendingCard(S) {
    const p = S.pending, c = S.cfg, nm = (x) => S.names[x] || x.split('.').pop();
    const what = [];
    if (!p.on) what.push('turn Focus Lock off');
    else {
      const gone = c.apps.filter((a) => !p.apps.includes(a));
      if (gone.length) what.push('unlock ' + gone.map(nm).join(', '));
      const tg = c.tasks.filter((t) => !p.tasks.includes(t));
      if (tg.length) what.push('drop ' + tg.map((t) => TASKS.find((x) => x[0] === t)[1].toLowerCase()).join(', '));
      if (c.prayers && !p.prayers) what.push('stop the prayer gate');
      if (c.night && !p.night) what.push('stop the night lock');
      else if (c.night && p.night && p.nightFrom !== c.nightFrom) what.push(`start the night lock at ${hm(p.nightFrom)}`);
      if (c.sites && !p.sites) what.push('stop blocking websites');
    }
    return h('section', { class: 'card fl-pending' },
      h('b', null, 'Waiting 24 hours'),
      h('p', null, `You asked to ${what.join(', ') || 'loosen the rules'}. That happens ${when(S.pendingAt)} (in ${left(S.pendingAt)}). Still want it then? Do nothing.`),
      h('button', { class: 'btn ghost', onclick: () => { native.focusCancel(); draft = null; toast('Request cancelled. The lock stays as it is'); draw(); } }, 'Cancel request'));
  }

  function appsSection() {
    const all = apps();
    const sel = new Set(draft.apps);
    const list = h('div', { class: 'fl-apps' });
    const initial = new Set(draft.apps); // keep the order stable while ticking boxes
    const fill = () => {
      list.innerHTML = '';
      const q = query.trim().toLowerCase();
      const rows = all.filter((a) => !q || a.n.toLowerCase().includes(q))
        .sort((a, b) => (initial.has(b.p) - initial.has(a.p)) || a.n.localeCompare(b.n));
      const limit = q || showAll ? rows.length : initial.size + 5;
      for (const a of rows.slice(0, limit)) {
        const row = h('button', { class: 'fl-app' + (sel.has(a.p) ? ' on' : '') },
          a.i ? h('img', { src: 'data:image/png;base64,' + a.i, alt: '' }) : h('span', { class: 'fl-app-ph' }, a.n[0] || '?'),
          h('span', { class: 'grow' }, a.n),
          h('span', { class: 'fl-check' }, icon('check', 14)));
        row.onclick = () => { haptic(8); sel.has(a.p) ? sel.delete(a.p) : sel.add(a.p); draft.apps = [...sel]; row.classList.toggle('on'); count.textContent = sel.size + ' locked'; };
        list.append(row);
      }
      if (!rows.length) list.append(h('p', { class: 'muted xs center' }, 'No app matches.'));
      if (rows.length > limit) list.append(h('button', { class: 'btn ghost block fl-more', onclick: () => { showAll = true; fill(); } }, `Show all ${rows.length} apps`));
    };
    const count = h('span', { class: 'fl-count' }, sel.size + ' locked');
    const search = h('input', { class: 'input', placeholder: 'Search apps', value: query });
    search.oninput = () => { query = search.value; fill(); };
    fill();
    return h('section', { class: 'card' },
      h('div', { class: 'fl-sec-head' }, h('h3', null, 'Apps to lock'), count),
      h('p', { class: 'muted xs' }, 'Social feeds are picked for you. Phone, messages and Islamify are never locked.'),
      search, list);
  }

  function row(title, sub, on, set) {
    return h('div', { class: 'fl-row' }, h('span', { class: 'grow' }, h('b', null, title), h('small', null, sub)), toggle(on, set));
  }

  function rulesSection() {
    const tasks = new Set(draft.tasks);
    const time = h('input', { class: 'input fl-time', type: 'time', value: hm(draft.nightFrom) });
    time.onchange = () => { draft.nightFrom = toMin(time.value); };
    return h('section', { class: 'card' },
      h('h3', null, 'Unlock only after'),
      row('Every prayer', 'Locked from the adhan until you log it as prayed. Logging "missed" doesn\'t count: make it up first.', draft.prayers, (v) => { draft.prayers = v; }),
      h('div', { class: 'fl-tasks' }, h('b', null, 'Daily tasks (from Fajr)'),
        h('div', { class: 'chips' }, TASKS.map(([k, label, ic]) => {
          const c = h('button', { class: 'chip' + (tasks.has(k) ? ' on' : '') }, icon(ic, 15), label);
          c.onclick = () => { haptic(8); tasks.has(k) ? tasks.delete(k) : tasks.add(k); draft.tasks = [...tasks]; c.classList.toggle('on'); };
          return c;
        }))),
      row('Night lock', 'No scrolling at night, from this time until Fajr.', draft.night, (v) => { draft.night = v; time.disabled = !v; }),
      Object.assign(time, { disabled: !draft.night }),
      row('Websites too', 'Instagram, TikTok, YouTube and the rest in Chrome and other browsers.', draft.sites, (v) => { draft.sites = v; }));
  }

  function setupSection(S) {
    const ok = S.service;
    return h('section', { class: 'card fl-setup' },
      h('h3', null, 'Let Islamify see which app is open'),
      h('p', { class: 'muted xs' }, 'Android calls this an accessibility service. It\'s how Focus Lock knows when a locked app opens. Nothing you see or type is read, stored or sent.'),
      ok ? h('div', { class: 'fl-ok' }, icon('check', 18), 'Allowed')
        : h('div', { class: 'fl-steps' },
          h('ol', null,
            h('li', null, 'Tap ', h('b', null, 'Open Accessibility'), ', then find ', h('b', null, 'Islamify Focus Lock'), ' (often under "Downloaded apps" or "Installed apps").'),
            h('li', null, 'Turn it on and allow it.'),
            S.sdk >= 33 ? h('li', null, 'Switch greyed out or says "Restricted setting"? Tap ', h('b', null, 'App info'), ', then the ⋮ menu (top right) → ', h('b', null, 'Allow restricted settings'), ', then try again.') : null),
          h('div', { class: 'fl-btns' },
            h('button', { class: 'btn primary', onclick: () => native.openSystem('accessibility') }, 'Open Accessibility'),
            S.sdk >= 33 ? h('button', { class: 'btn ghost', onclick: () => native.openSystem('appinfo') }, 'App info') : null)));
  }

  function save(next, msg) {
    native.focusNames(Object.fromEntries(apps().filter((a) => next.apps.includes(a.p) || native.focusState().cfg.apps.includes(a.p)).map((a) => [a.p, a.n])));
    const r = native.focusRequest(next);
    draft = null;
    toast(r.pending ? 'Stricter parts are on now. Loosening waits 24 hours' : msg, 3600);
    draw();
    scrollTo({ top: 0, behavior: 'smooth' });
  }

  function actions(S) {
    const on = S.cfg.on;
    if (!on) {
      const ready = S.service && draft.apps.length;
      return h('div', { class: 'fl-actions' },
        h('button', { class: 'btn primary block lg', disabled: !ready, onclick: confirmOn }, icon('lock', 18), 'Turn on Focus Lock'),
        !ready ? h('p', { class: 'hint' }, !draft.apps.length ? 'Pick at least one app to lock.' : 'Allow Islamify to see which app is open first (above).') : null);
    }
    return h('div', { class: 'fl-actions' },
      h('button', { class: 'btn primary block', onclick: () => save({ ...draft, on: true }, 'Saved. The lock is updated') }, 'Save changes'),
      h('button', { class: 'btn ghost block', onclick: confirmOff }, 'Turn off Focus Lock…'));
  }

  function confirmOn() {
    sheet((close) =>
      h('div', { class: 'fl-confirm' },
        h('div', { class: 'fl-hero-ic' }, icon('lock', 30)),
        h('h3', null, 'Lock it in?'),
        h('ul', null,
          h('li', null, h('b', null, draft.apps.length + ' app' + (draft.apps.length === 1 ? '' : 's')), ' stay locked until your duties are done.'),
          h('li', null, 'Loosening the rules or turning the lock off takes ', h('b', null, '24 hours'), '.'),
          h('li', null, 'Islamify\'s settings and uninstall screens stay closed while it\'s on.')),
        h('button', { class: 'btn primary block', onclick: () => { close(); save({ ...draft, on: true }, 'Focus Lock is on. Bismillah'); } }, 'Bismillah, lock it'),
        h('button', { class: 'btn ghost block', onclick: close }, 'Not yet')));
  }

  function confirmOff() {
    sheet((close) =>
      h('div', { class: 'fl-confirm' },
        h('h3', null, 'Turn off Focus Lock?'),
        h('p', { class: 'muted' }, 'It stays on for 24 more hours, and you can cancel any time before then. If the urge passes, nothing changes.'),
        h('button', { class: 'btn danger block', onclick: () => { close(); save({ ...native.focusState().cfg, on: false }, ''); } }, 'Ask to turn off in 24 h'),
        h('button', { class: 'btn primary block', onclick: close }, 'Keep it on')));
  }

  draw();
  return () => { off?.(); offB?.(); offL?.(); clearInterval(timer); };
}
