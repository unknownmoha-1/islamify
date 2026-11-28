// Mosque habit page + the location-verified "I'm at the mosque" check-in.
import { h, icon, toast, haptic, header, sheet, toggle, celebrate, segmented } from '../ui.js';
import { native } from '../bridge.js';
import { todayKey, fmtTime, fmtDur } from '../store.js';
import { day, FIVE, NAMES, nameOf, setStatus, canLog, startOf, clearCache } from '../prayers.js';
import { places, setPlace, mosqueCfg, isGoal, iqamahOf, getFix, classify, mosqueStats, distance } from '../mosque.js';

const fmtM = (m) => (m === Infinity ? '—' : m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m');

/** Check in for prayer i of day key: verifies you're at your mosque, then logs it. */
export function checkIn(key, i, after) {
  const d = day(key);
  if (!canLog(key, i)) { toast(`${nameOf(d, i)} hasn't started yet — it begins at ${fmtTime(startOf(key, i))}`); return; }
  const log = (st, msg) => { setStatus(key, i, st); haptic(20); after?.(st); if (msg) celebrate(msg); };
  if (!places().mosque) {
    sheet((close) => h('div', null,
      h('p', { class: 'muted' }, 'Save your mosque once, and Islamify will confirm you\'re there each time you check in.'),
      h('a', { class: 'btn primary block', href: '#/mosque', onclick: close }, icon('pin', 16), 'Set my mosque'),
      h('button', { class: 'btn ghost block', onclick: () => { close(); log(6, 'Prayed at the mosque — may Allah accept it'); } }, 'Just log it (not verified)')), { title: 'At the mosque' });
    return;
  }
  sheet((close) => {
    const body = h('div', { class: 'checkin' }, h('div', { class: 'ci-spin' }, icon('pin', 30)), h('b', null, 'Checking your location…'), h('small', { class: 'muted' }, 'Hold on a few seconds'));
    const run = () => {
      body.replaceChildren(h('div', { class: 'ci-spin' }, icon('pin', 30)), h('b', null, 'Checking your location…'), h('small', { class: 'muted' }, 'Hold on a few seconds'));
      getFix().then((fix) => {
        const c = classify(fix);
        const again = h('button', { class: 'btn ghost', onclick: run }, icon('refresh', 15), 'Try again');
        if (c.where === 'mosque') {
          close(); log(5, `${nameOf(d, i)} at the mosque ✓ — every step to it is a reward`);
          return;
        }
        const title = c.where === 'home' ? 'You\'re at home' : c.where === 'unsure' ? 'GPS isn\'t precise enough' : `You're ${fmtM(c.dMosque)} from your mosque`;
        const sub = c.where === 'unsure' ? `Accuracy is ±${Math.round(c.acc)} m. Step outside or near a window and try again.` : c.where === 'home' ? 'Praying with family or friends at home still counts as jama\'ah.' : 'Praying at another mosque while you\'re out?';
        body.replaceChildren(
          h('div', { class: 'ci-ic ' + c.where }, icon(c.where === 'home' ? 'home' : 'pin', 28)),
          h('b', null, title), h('small', { class: 'muted' }, sub),
          h('div', { class: 'ci-actions' },
            c.where === 'home' ? h('button', { class: 'btn primary', onclick: () => { close(); log(2, 'Jama\'ah at home — 27× the reward'); } }, 'Jama\'ah at home')
              : h('button', { class: 'btn primary', onclick: () => { close(); log(6, 'Prayed at the mosque — may Allah accept it'); } }, 'I\'m at a mosque'),
            c.where !== 'home' ? h('button', { class: 'btn ghost', onclick: () => { close(); log(2, 'Jama\'ah — 27× the reward'); } }, 'Jama\'ah elsewhere') : null,
            again));
      }).catch((e) => {
        body.replaceChildren(h('div', { class: 'ci-ic unsure' }, icon('info', 28)), h('b', null, e.message),
          h('div', { class: 'ci-actions' },
            h('button', { class: 'btn ghost', onclick: run }, icon('refresh', 15), 'Try again'),
            h('button', { class: 'btn ghost', onclick: () => { close(); log(6, 'Prayed at the mosque — may Allah accept it'); } }, 'Log without checking')));
      });
    };
    run();
    return body;
  }, { title: `${nameOf(d, i)} · at the mosque` });
}

/** Today's mosque card: next iqamah, when to leave, weekly progress. */
export function mosqueCard() {
  const cfg = mosqueCfg();
  if (!cfg.on) return null;
  const tk = todayKey(), now = Date.now();
  let next = null;
  for (const k of [tk]) for (const i of FIVE) {
    if (!isGoal(cfg, i)) continue;
    const iq = iqamahOf(k, i, cfg);
    if (iq > now - 5 * 60000 && !next) next = { k, i, iq };
  }
  const st = mosqueStats(7);
  const line = h('small', { class: 'muted mq-line' });
  const tick = () => {
    if (!next) { line.textContent = 'All of today\'s mosque prayers are done.'; return; }
    const leave = next.iq - cfg.walk * 60000;
    const t = Date.now();
    line.textContent = t < leave ? `Leave in ${fmtDur(leave - t, true)} · iqamah ${fmtTime(next.iq)}` : t < next.iq ? `Head out now · iqamah in ${fmtDur(next.iq - t, true)}` : `Iqamah started ${fmtTime(next.iq)}`;
  };
  tick();
  const el = h('a', { class: 'card mosque-card', href: '#/mosque' },
    h('div', { class: 'mq-ic' }, icon('mosque', 22)),
    h('div', { class: 'grow' }, h('b', null, next ? `${nameOf(day(tk), next.i)} at the mosque` : 'Mosque'), line),
    h('div', { class: 'mq-week' }, h('b', null, `${st.week}/${st.weekGoal}`), h('small', null, 'this week')));
  const timer = setInterval(() => { if (!el.isConnected) clearInterval(timer); else tick(); }, 1000);
  return el;
}

export default function mosquePage(root) {
  const page = h('div', { class: 'page' });
  root.append(page);
  draw();

  function savePlace(kind) {
    toast('Getting a precise location…');
    getFix().then((fix) => {
      if (fix.acc > 60) toast(`Saved (accuracy ±${Math.round(fix.acc)} m) — save again outside for better precision`);
      else toast(kind === 'mosque' ? 'Mosque saved ✓' : 'Home saved ✓');
      setPlace(kind, { lat: +fix.lat.toFixed(6), lng: +fix.lng.toFixed(6), acc: Math.round(fix.acc), at: Date.now() });
      draw();
    }).catch((e) => toast(e.message));
  }

  function draw() {
    const p = places(), cfg = mosqueCfg(), st = mosqueStats(30), tk = todayKey(), d = day(tk);
    const sep = p.mosque && p.home ? distance(p.mosque, p.home) : null;
    const set = (patch) => { native.setSettings(patch); clearCache(); draw(); };
    const placeRow = (kind, title, ic, desc) => h('div', { class: 'place-row' },
      h('div', { class: 'pl-ic ' + kind }, icon(ic, 20)),
      h('div', { class: 'grow' }, h('b', null, title), h('small', { class: 'muted' }, p[kind] ? `Saved · ±${p[kind].acc || '?'} m` : desc)),
      h('button', { class: 'btn sm ' + (p[kind] ? 'ghost' : 'primary'), onclick: () => savePlace(kind) }, p[kind] ? 'Update' : 'I\'m here now'));

    page.replaceChildren(
      header('Mosque', { sub: 'Build the habit of praying in jama\'ah' }),
      p.mosque ? h('section', { class: 'stats-grid' },
        stat(st.streak, 'in a row', 'flame'), stat(`${st.week}/${st.weekGoal}`, 'this week', 'mosque'), stat(st.pct + '%', 'last 30 days', 'target'), stat(st.atMosque, 'at the mosque', 'check')) : null,
      h('section', { class: 'card' },
        h('h2', null, 'Your places'),
        h('p', { class: 'muted xs' }, 'Stand at each place and tap "I\'m here now". When you check in at prayer time, Islamify confirms you\'re at the mosque — even if it\'s just across the street.'),
        placeRow('mosque', 'My mosque', 'mosque', 'Not set — go to the mosque and save it'),
        placeRow('home', 'Home', 'home', 'Optional — helps tell home and mosque apart'),
        sep != null ? h('p', { class: 'muted xs' }, `Mosque is ${fmtM(sep)} from home${sep < 60 ? ' — very close, so check in from inside the mosque' : ''}.`) : null),
      h('section', { class: 'card' },
        h('h2', null, 'Iqamah times'),
        h('p', { class: 'muted xs' }, 'Minutes after the adhan when the jama\'ah starts at your mosque. Jumu\'ah uses the time in Prayer settings.'),
        [0, 2, 3, 4, 5].map((i) => h('div', { class: 'iq-row' },
          h('button', { class: 'goal-chip' + (isGoal(cfg, i) ? ' on' : ''), title: 'Aim to pray this at the mosque', onclick: () => set({ mosqueMask: cfg.mask ^ (1 << i) }) }, icon('check', 14)),
          h('b', { class: 'grow' }, NAMES[i], h('small', { class: 'muted' }, ` · iqamah ${fmtTime(iqamahOf(tk, i, cfg))}`)),
          h('div', { class: 'stepper' },
            h('button', { onclick: () => { const iq = cfg.iqamah.slice(); iq[i] = Math.max(0, iq[i] - 5); set({ iqamah: iq.join(',') }); } }, '−'),
            h('b', null, '+' + cfg.iqamah[i]),
            h('button', { onclick: () => { const iq = cfg.iqamah.slice(); iq[i] = Math.min(60, iq[i] + 5); set({ iqamah: iq.join(',') }); } }, '+')))),
        h('p', { class: 'muted xs' }, 'Tick the prayers you aim to pray at the mosque. Start with one or two, then add more.')),
      h('section', { class: 'card' },
        h('h2', null, 'Leave-for-the-mosque reminder'),
        h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('b', null, 'Remind me to head out'), h('small', { class: 'muted' }, native.has('getFix') ? 'Before each ticked prayer\'s iqamah' : 'Needs Islamify app v4')),
          toggle(!!cfg.remind, (v) => set({ mosqueRemind: v ? 1 : 0 }))),
        h('label', { class: 'field' }, h('span', null, 'Walk to the mosque'), segmented([[1, '1 min'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min']], cfg.walk, (v) => set({ walkMin: v }))),
        h('label', { class: 'field' }, h('span', null, 'Time to get ready (wudu)'), segmented([[3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min']], cfg.prep, (v) => set({ mosquePrep: v })))),
      h('section', { class: 'card' },
        h('h2', null, 'How check-in works'),
        h('ol', { class: 'steps' },
          h('li', null, 'At prayer time, tap ', h('b', null, 'At the mosque'), ' on Today or when logging a prayer.'),
          h('li', null, 'Islamify takes one precise GPS reading. Near your mosque → logged as ', h('b', null, 'Mosque ✓'), '.'),
          h('li', null, 'At home with friends? Log ', h('b', null, 'Jama\'ah at home'), '. Out somewhere? Log ', h('b', null, 'at a mosque'), ' — it counts, just without the ✓.'))),
      h('p', { class: 'quote-sm' }, '“Whoever goes to the mosque in the morning or evening, Allah prepares for him a place in Paradise every time he goes.” — Bukhari 662'),
    );
  }
}

function stat(v, label, ic) {
  return h('div', { class: 'stat' }, icon(ic, 18), h('b', null, String(v)), h('small', null, label));
}
