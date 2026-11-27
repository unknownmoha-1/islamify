import { h, icon, ring, toast, celebrate, haptic, sheet } from '../ui.js';
import { native, onNative } from '../bridge.js';
import { todayKey, addDays, fmtTime, fmtDur, hijri, greeting, profile, bus, LS } from '../store.js';
import { windows, day, FIVE, NAMES, STATUS, nameOf, timeOf, logRange, prayerStreak, setStatus } from '../prayers.js';
import { heroSVG, phaseFor } from '../scene.js';
import { reminderFor } from '../content.js';
import { getH, todaySession, stats as hifzStats } from '../hifz-core.js';
import { readToday } from '../quran-data.js';

export function statusSheet(key, i, d, after) {
  sheet((close) => {
    const opts = [[1, 'Prayed on time', 'check'], [2, 'Prayed in jama\'ah', 'mosque'], [3, 'Prayed late (qada)', 'refresh'], [4, 'Missed', 'x'], [0, 'Clear', 'minus']];
    return h('div', { class: 'sheet-list' }, opts.map(([s, label, ic]) =>
      h('button', {
        class: 'sheet-item st-' + s, onclick: () => {
          setStatus(key, i, s); haptic(15); close(); after?.(s);
          if (s === 1 || s === 2) toast(`${nameOf(d, i)} logged — may Allah accept it`);
        },
      }, h('span', { class: 'si-ic' }, icon(ic, 20)), label)));
  }, { title: `${nameOf(d, i)} · ${key === todayKey() ? 'Today' : key}` });
}

export default function today(root) {
  const tk = todayKey();
  const p = profile();
  const s = native.getSettings();
  let timer;

  if (!s.lat) {
    root.append(h('div', { class: 'page' },
      h('div', { class: 'card center pad-l' },
        h('div', { class: 'big-ic' }, icon('pin', 34)),
        h('h2', null, 'Set your location'),
        h('p', { class: 'muted' }, 'Prayer times are calculated for exactly where you are, every day.'),
        h('button', { class: 'btn primary', onclick: () => native.requestLocation() }, 'Use my location'),
        h('a', { class: 'btn ghost', href: '#/prayer/settings' }, 'Enter it manually'))));
    const off = onNative('location', (d) => { if (d?.lat) location.reload(); else if (d?.error) toast('Turn on Location and try again'); });
    return off;
  }

  const T = day(tk);
  const log = logRange(60);
  const done = native.getDone(addDays(tk, -59), 60);
  const todayLog = log[tk] || [0, 0, 0, 0, 0, 0];
  const todayDone = done[tk] || {};
  const H = getH();
  const hs = todaySession(H);
  const hst = hifzStats(H);
  const readCount = readToday().length;
  const goal = p.quranGoal || 10;

  // ---------- Hero ----------
  const now = Date.now();
  const W = windows(now);
  const hero = h('section', { class: 'hero' });
  hero.innerHTML = heroSVG(phaseFor(now, T.times));
  const nextName = h('div', { class: 'hero-next-name' });
  const nextTime = h('div', { class: 'hero-next-time' });
  const countdown = h('div', { class: 'hero-count' });
  const dots = h('div', { class: 'hero-dots' }, FIVE.map((i) => {
    const st = todayLog[i];
    return h('button', { class: 'hdot ' + STATUS[st].cls + (W.current?.key === tk && W.current?.i === i ? ' now' : ''), onclick: () => statusSheet(tk, i, T, rerender) },
      h('span', { class: 'hdot-c' }, st === 1 || st === 2 ? icon('check', 14) : st === 4 ? icon('x', 14) : ''),
      h('small', null, nameOf(T, i).replace('Jumu\'ah', 'Jumu\'ah')),
      h('b', null, fmtTime(timeOf(T, i))));
  }));
  hero.append(h('div', { class: 'hero-inner' },
    h('div', { class: 'hero-top' },
      h('div', null,
        h('div', { class: 'hero-greet' }, `${greeting()}${p.name ? ', ' + p.name : ''}`),
        h('div', { class: 'hero-date' }, `${hijri()} · ${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}`)),
      h('a', { class: 'icon-btn glass', href: '#/more' }, icon('settings', 20))),
    h('div', { class: 'hero-mid' }, h('div', { class: 'hero-label' }, 'Next prayer'), nextName, nextTime, countdown,
      h('div', { class: 'hero-place' }, icon('pin', 13), s.place || `${s.lat}, ${s.lng}`)),
    dots));

  function tick() {
    const w = windows(Date.now());
    if (!w.next) return;
    nextName.textContent = nameOf(w.next.d, w.next.i);
    nextTime.textContent = fmtTime(w.next.time);
    countdown.textContent = 'in ' + fmtDur(w.next.time - Date.now(), true);
  }
  tick();
  timer = setInterval(tick, 1000);

  // ---------- Coach: the one thing to do now ----------
  const coach = buildCoach();

  function buildCoach() {
    const w = W;
    const cur = w.current;
    const card = (cls, ic, title, text, actions) => h('section', { class: 'coach ' + cls },
      h('div', { class: 'coach-ic' }, icon(ic, 22)),
      h('div', { class: 'coach-body' }, h('h3', null, title), h('p', null, text), actions ? h('div', { class: 'coach-actions' }, actions) : null));

    // 1. Current prayer not logged
    if (cur) {
      const lg = (log[cur.key] || [])[cur.i] || 0;
      if (!lg) {
        const left = cur.end - now;
        return card('urgent', 'mosque', `It's ${nameOf(cur.d, cur.i)} time`, `${cur.i === 5 ? 'Pray Isha before you sleep.' : `Ends in ${fmtDur(left)} (${fmtTime(cur.end)}).`} Have you prayed?`, [
          h('button', { class: 'btn primary sm', onclick: () => { setStatus(cur.key, cur.i, 1); celebrate('May Allah accept it 🤲'); rerender(); } }, icon('check', 16), 'Prayed'),
          h('button', { class: 'btn ghost sm', onclick: () => { setStatus(cur.key, cur.i, 2); celebrate('Jama\'ah — 27× the reward!'); rerender(); } }, 'In jama\'ah'),
        ]);
      }
    }
    // 2. Earlier prayer today unlogged
    for (const i of FIVE) {
      const t = timeOf(T, i);
      if (t < 0 || t > now || (cur && cur.key === tk && cur.i === i)) continue;
      if (!todayLog[i]) {
        return card('warn', 'refresh', `Did you pray ${nameOf(T, i)}?`, 'Log it honestly. If you missed it, make it up now — the Prophet ﷺ said to pray it as soon as you remember.', [
          h('button', { class: 'btn primary sm', onclick: () => { setStatus(tk, i, 1); toast('Logged'); rerender(); } }, 'On time'),
          h('button', { class: 'btn ghost sm', onclick: () => { setStatus(tk, i, 3); toast('Made up — alhamdulillah'); rerender(); } }, 'Prayed late'),
          h('button', { class: 'btn ghost sm', onclick: () => { setStatus(tk, i, 4); toast('Make it up as soon as you can'); rerender(); } }, 'Missed'),
        ]);
      }
    }
    const hr = new Date().getHours();
    if (T.friday && hr < 13 && !todayDone.kahf) {
      return card('gold', 'book', 'It\'s Jumu\'ah!', 'Read Surah Al-Kahf, send lots of salawat, do ghusl and go early to the masjid.', [
        h('a', { class: 'btn primary sm', href: '#/quran/18' }, 'Read Al-Kahf')]);
    }
    if (now > T.times[0] && now < T.times[2] && !todayDone.morning) {
      return card('gold', 'sunrise', 'Morning adhkar', 'About 5 minutes. Your protection for the whole day.', [h('a', { class: 'btn primary sm', href: '#/adhkar/morning' }, 'Start')]);
    }
    if ((hs.newItems.length || hs.reviews.length) && !todayDone.hifz && H.plan) {
      return card('green', 'brain', 'Your hifz session is ready', `${hs.newItems.length} new · ${hs.reviews.length} to review. About ${Math.max(5, hs.newItems.length * 4 + Math.ceil(hs.reviews.length * 0.7))} minutes.`, [h('a', { class: 'btn primary sm', href: '#/hifz/session' }, 'Start session')]);
    }
    if (now > T.times[3] && !todayDone.evening && hr < 23) {
      return card('violet', 'moon', 'Evening adhkar', 'Protection until the morning — take 5 minutes.', [h('a', { class: 'btn primary sm', href: '#/adhkar/evening' }, 'Start')]);
    }
    if (readCount < goal) {
      return card('green', 'book', 'Today\'s Qur\'an', `${readCount}/${goal} ayahs read today. Small and steady is beloved to Allah.`, [h('a', { class: 'btn primary sm', href: '#/quran' }, 'Continue reading')]);
    }
    if (hr >= 21 && !todayDone.sleep) {
      return card('blue', 'star', 'Before you sleep', 'Sleep adhkar and Surah Al-Mulk.', [h('a', { class: 'btn primary sm', href: '#/adhkar/sleep' }, 'Open')]);
    }
    return card('calm', 'heart', 'MashaAllah, you\'re on track', 'Keep your tongue moist with dhikr. Try the tasbih between tasks.', [h('a', { class: 'btn ghost sm', href: '#/tasbih' }, 'Tasbih')]);
  }

  // ---------- Daily path ----------
  const prayedCount = FIVE.filter((i) => todayLog[i] >= 1 && todayLog[i] <= 3).length;
  const path = [
    { key: 'prayers', title: 'Five daily prayers', sub: `${prayedCount}/5 logged`, ic: 'mosque', done: prayedCount === 5, href: '#/prayer' },
    s.hbMorning ? { key: 'morning', title: 'Morning adhkar', sub: 'After Fajr', ic: 'sunrise', done: !!todayDone.morning, href: '#/adhkar/morning' } : null,
    H.plan ? { key: 'hifz', title: 'Hifz session', sub: todayDone.hifz ? 'Done today' : `${hs.newItems.length} new · ${hs.reviews.length} review`, ic: 'brain', done: !!todayDone.hifz, href: '#/hifz/session' }
      : { key: 'hifz', title: 'Start memorizing', sub: 'Pick a plan — 3 ayahs a day', ic: 'brain', done: false, href: '#/hifz' },
    { key: 'quran', title: 'Read Qur\'an', sub: `${Math.min(readCount, goal)}/${goal} ayahs`, ic: 'book', done: readCount >= goal, href: '#/quran' },
    T.friday && s.hbKahf ? { key: 'kahf', title: 'Surah Al-Kahf', sub: 'Friday sunnah', ic: 'star', done: !!todayDone.kahf, href: '#/quran/18' } : null,
    s.hbEvening ? { key: 'evening', title: 'Evening adhkar', sub: 'After Asr', ic: 'moon', done: !!todayDone.evening, href: '#/adhkar/evening' } : null,
    s.hbSleep ? { key: 'sleep', title: 'Sleep adhkar', sub: 'Before bed', ic: 'star', done: !!todayDone.sleep, href: '#/adhkar/sleep' } : null,
  ].filter(Boolean);
  const doneCount = path.filter((x) => x.done).length;
  const pct = doneCount / path.length;

  const pathCard = h('section', { class: 'card' },
    h('div', { class: 'card-head' },
      h('div', null, h('h2', null, 'Your path today'), h('p', { class: 'muted' }, pct === 1 ? 'All done — alhamdulillah!' : `${doneCount} of ${path.length} done`)),
      h('div', { class: 'ring-wrap em' }, ring(pct, 58, 6), h('b', null, Math.round(pct * 100) + '%'))),
    h('div', { class: 'path' }, path.map((x) => h('a', { class: 'path-item' + (x.done ? ' done' : ''), href: x.href },
      h('span', { class: 'path-ic' }, icon(x.done ? 'check' : x.ic, 18)),
      h('span', { class: 'path-t' }, h('b', null, x.title), h('small', null, x.sub)),
      icon('right', 18, 'chev')))));

  // ---------- Streaks ----------
  const pStreak = prayerStreak(log);
  let aStreak = 0;
  for (let k = todayDone.morning || todayDone.evening ? tk : addDays(tk, -1); done[k] && (done[k].morning || done[k].evening); k = addDays(k, -1)) aStreak++;
  const streaks = h('section', { class: 'streaks' },
    streakCard('flame', pStreak, 'Prayer streak', 'days with all 5', 'em'),
    streakCard('brain', hst.streak, 'Hifz streak', `${hst.memorized} ayahs memorized`, 'gold'),
    streakCard('sparkle', aStreak, 'Adhkar streak', 'days in a row', 'violet'));

  // ---------- Week ----------
  const week = h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', null, 'This week'), h('a', { class: 'link', href: '#/prayer' }, 'Details')),
    h('div', { class: 'week' }, Array.from({ length: 7 }, (_, n) => {
      const k = addDays(tk, n - 6);
      const l = log[k] || [];
      const dd = new Date(k + 'T12:00');
      return h('div', { class: 'wk-col' + (k === tk ? ' today' : '') },
        h('small', null, dd.toLocaleDateString([], { weekday: 'narrow' })),
        FIVE.map((i) => h('i', { class: 'wk-dot ' + STATUS[l[i] || 0].cls })));
    })));

  // ---------- Reminder ----------
  const r = reminderFor();
  const reminder = h('section', { class: 'card quote' },
    h('div', { class: 'quote-mark' }, '“'),
    h('p', null, r.t),
    h('div', { class: 'quote-foot' }, h('small', null, r.s),
      h('button', { class: 'icon-btn', onclick: () => native.share(`${r.t}\n— ${r.s}\n\nvia Islamify`) }, icon('share', 18))));

  const apk = LS.get('apkUpdate', null);
  const apkBanner = apk && apk.version > (native.info().nativeVersion || 0)
    ? h('section', { class: 'card banner' }, h('b', null, 'New app version available'), h('p', { class: 'muted' }, 'A one-time install adds new phone features.'),
      h('button', { class: 'btn primary sm', onclick: () => native.openUrl(apk.url) }, icon('download', 16), 'Download'))
    : null;

  root.append(h('div', { class: 'page today' }, hero, h('div', { class: 'stack' }, apkBanner, coach, pathCard, streaks, reminder, week)));

  function rerender() { bus.emit('rerender'); }
  const off1 = onNative('log', rerender);
  return () => { clearInterval(timer); off1(); };
}

function streakCard(ic, n, title, sub, tint) {
  return h('div', { class: 'streak ' + tint }, h('div', { class: 'streak-top' }, icon(ic, 18), h('b', null, n)), h('small', null, title), h('span', { class: 'muted xs' }, sub));
}
