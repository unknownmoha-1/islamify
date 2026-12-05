import { h, icon, ring, toast, celebrate, haptic, sheet } from '../ui.js';
import { native, onNative } from '../bridge.js';
import { todayKey, addDays, fmtTime, fmtDur, hijri, greeting, profile, bus, LS } from '../store.js';
import { windows, day, FIVE, NAMES, STATUS, nameOf, timeOf, logRange, prayerStreak, setStatus, canLog, isPrayed, isOnTime } from '../prayers.js';
import { checkIn, mosqueCard } from './mosque.js';
import { mosqueCfg, isGoal, iqamahOf } from '../mosque.js';
import { heroSVG, phaseFor } from '../scene.js';
import { reminderFor } from '../content.js';
import { getH, todaySession, stats as hifzStats } from '../hifz-core.js';
import { readToday } from '../quran-data.js';
import { isFastDay, isRamadan, sunnahFor, togglePlan, logFast, fastLog, ramadanInfo, hijriLabel, syncFastDays } from '../fasting.js';
import { reportCard } from '../report.js';
import { CLASSES, classProgress } from './classes.js';

export function statusSheet(key, i, d, after) {
  if (!canLog(key, i)) {
    toast(`${nameOf(d, i)} hasn't started yet — it begins at ${fmtTime(timeOf(d, i))}`);
    haptic(30);
    return;
  }
  const cur = (native.getLog(key, 1)[key] || [])[i] || 0;
  sheet((close) => {
    const opts = [[1, 'Prayed on time', 'check'], [2, "Jama'ah at home / elsewhere", 'user'], ['mosque', 'At the mosque', 'mosque'], [3, 'Prayed late (made up)', 'refresh'], [4, 'Missed — owe it', 'x'], [0, 'Clear', 'minus']];
    return h('div', { class: 'sheet-list' }, opts.map(([s, label, ic]) =>
      h('button', {
        class: 'sheet-item st-' + s + (s === cur || (s === 'mosque' && (cur === 5 || cur === 6)) ? ' on' : ''), onclick: () => {
          close();
          if (s === 'mosque') { checkIn(key, i, after); return; }
          setStatus(key, i, s); haptic(15); after?.(s);
          if (isOnTime(s)) toast(`${nameOf(d, i)} logged — may Allah accept it`);
          if (s === 4) toast('Added to your make-up prayers');
        },
      }, h('span', { class: 'si-ic' }, icon(ic, 20)), label, (s === cur || (s === 'mosque' && (cur === 5 || cur === 6))) ? icon('check', 16, 'tick') : null)));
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
  const fastingToday = isFastDay(tk);
  const ram = ramadanInfo(tk);
  const fl = fastLog();
  const goal = isRamadan(tk) && LS.get('fast:khatm', true) ? Math.max(p.quranGoal || 10, 210) : (p.quranGoal || 10);

  // ---------- Hero ----------
  const now = Date.now();
  const W = windows(now);
  const hero = h('section', { class: 'hero' });
  hero.innerHTML = heroSVG(phaseFor(now, T.times));
  const nextName = h('div', { class: 'hero-next-name' });
  const nextTime = h('div', { class: 'hero-next-time' });
  const countdown = h('div', { class: 'hero-count' });
  const iqLine = h('div', { class: 'hero-iq' });
  const nowBar = h('div', { class: 'hero-now hidden' }, h('div', { class: 'hn-text' }), h('div', { class: 'hn-bar' }, h('i')));
  const mcfg = mosqueCfg();
  const dots = h('div', { class: 'hero-dots' }, FIVE.map((i) => {
    const st = todayLog[i];
    return h('button', { class: 'hdot ' + STATUS[st].cls + (W.current?.key === tk && W.current?.i === i ? ' now' : '') + (timeOf(T, i) > now ? ' future' : ''), onclick: () => statusSheet(tk, i, T, rerender) },
      h('span', { class: 'hdot-c' }, st === 5 || st === 6 ? icon('mosque', 13) : isPrayed(st) ? icon('check', 14) : st === 4 ? icon('x', 14) : ''),
      h('small', null, nameOf(T, i).replace('Jumu\'ah', 'Jumu\'ah')),
      h('b', null, fmtTime(timeOf(T, i))));
  }));
  hero.append(h('div', { class: 'hero-inner' },
    h('div', { class: 'hero-top' },
      h('div', null,
        h('div', { class: 'hero-greet' }, `${greeting()}${p.name ? ', ' + p.name : ''}`),
        h('div', { class: 'hero-date' }, `${hijriLabel(tk)} · ${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}`)),
      h('a', { class: 'icon-btn glass', href: '#/more' }, icon('settings', 20))),
    h('div', { class: 'hero-mid' }, h('div', { class: 'hero-label' }, 'Next prayer'), nextName, nextTime, h('div', { class: 'hero-count-row' }, countdown, iqLine), nowBar,
      h('div', { class: 'hero-place' }, icon('pin', 13), s.place || `${s.lat}, ${s.lng}`,
        ram.now ? h('span', { class: 'hero-chip' }, `Ramadan · day ${ram.day}`) : ram.startsIn && ram.startsIn <= 40 ? h('a', { class: 'hero-chip', href: '#/fasting' }, `Ramadan in ${ram.startsIn} days`) : null)),
    dots));

  const clock = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)), hh = Math.floor(t / 3600), mm = Math.floor((t % 3600) / 60), ss = t % 60; return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0'); };
  function tick() {
    const t = Date.now();
    const w = windows(t);
    if (!w.next) return;
    const left = w.next.time - t;
    nextName.textContent = nameOf(w.next.d, w.next.i);
    nextTime.textContent = fmtTime(w.next.time);
    countdown.textContent = 'in ' + clock(left);
    countdown.classList.toggle('soon', left < 10 * 60000);
    // Iqamah / leave-for-mosque line for prayers you aim to pray at the mosque
    if (mcfg.on && isGoal(mcfg, w.next.i)) {
      const iq = iqamahOf(w.next.key, w.next.i, mcfg), leave = iq - mcfg.walk * 60000;
      iqLine.textContent = left > 3 * 3600e3 ? `Iqamah ${fmtTime(iq)}` : `Iqamah ${fmtTime(iq)} · leave ${t < leave ? 'in ' + fmtDur(leave - t) : 'now'}`;
      iqLine.style.display = '';
    } else if (mcfg.on && w.current && isGoal(mcfg, w.current.i) && iqamahOf(w.current.key, w.current.i, mcfg) > t) {
      iqLine.textContent = `Iqamah in ${clock(iqamahOf(w.current.key, w.current.i, mcfg) - t)}`;
      iqLine.style.display = '';
    } else iqLine.style.display = 'none';
    // Current prayer window, Duha, and times to avoid praying (sunrise, zawal, sunset)
    const c = w.current, txt = nowBar.firstChild, bar = nowBar.lastChild.firstChild;
    const sr = T.times[1], dh = T.times[2], mg = T.times[4];
    let avoid = null;
    if (t >= sr && t < sr + 15 * 60000) avoid = 'Sun is rising — avoid praying for ~15 min (make-up prayers excepted)';
    else if (t >= dh - 10 * 60000 && t < dh) avoid = 'Sun is at its peak — wait for Dhuhr';
    else if (t >= mg - 15 * 60000 && t < mg && isPrayed(todayLog[3] || 0)) avoid = 'Sun is setting — avoid voluntary prayer until Maghrib';
    if (avoid) { txt.textContent = '⚠ ' + avoid; nowBar.className = 'hero-now avoid'; bar.style.width = '0'; return; }
    if (c && c.end > t) {
      const pct = Math.min(100, ((t - c.start) / (c.end - c.start)) * 100);
      const lg = (log[c.key] || [])[c.i] || 0;
      txt.textContent = `${nameOf(c.d, c.i)} time · ${isPrayed(lg) ? 'prayed ✓' : c.i === 5 ? 'pray before you sleep' : 'ends in ' + fmtDur(c.end - t)}`;
      nowBar.className = 'hero-now' + (!isPrayed(lg) && c.i !== 5 && c.end - t < 30 * 60000 ? ' urgent' : '') + (isPrayed(lg) ? ' done' : '');
      bar.style.width = pct + '%';
    } else if (t >= sr + 15 * 60000 && t < dh - 10 * 60000) {
      txt.textContent = `Duha (forenoon) prayer time · until ${fmtTime(dh - 10 * 60000)}`;
      nowBar.className = 'hero-now calm'; bar.style.width = (((t - sr) / (dh - sr)) * 100) + '%';
    } else { txt.textContent = ''; nowBar.className = 'hero-now hidden'; }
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
          mcfg.on ? h('button', { class: 'btn ghost sm', onclick: () => checkIn(cur.key, cur.i, rerender) }, icon('mosque', 15), 'At the mosque')
            : h('button', { class: 'btn ghost sm', onclick: () => { setStatus(cur.key, cur.i, 2); celebrate('Jama\'ah — 27× the reward!'); rerender(); } }, 'In jama\'ah'),
          h('button', { class: 'btn ghost sm', onclick: () => statusSheet(cur.key, cur.i, cur.d, rerender) }, 'More'),
        ]);
      }
    }
    // 1b. Fasting today: count down to iftar / log the fast
    if (fastingToday && !fl[tk]) {
      const iftar = T.times[4];
      if (now < iftar) {
        const left = iftar - now;
        if (left < 90 * 60000) return card('gold', 'moon', `Iftar in ${fmtDur(left)}`, `Maghrib at ${fmtTime(iftar)}. Make lots of du'a now — the fasting person's du'a is not rejected.`, [
          h('a', { class: 'btn ghost sm', href: '#/adhkar/daily' }, "Iftar du'a")]);
      } else {
        return card('gold', 'moon', 'Did you complete your fast?', 'May Allah accept it. Log it to keep your fasting record.', [
          h('button', { class: 'btn primary sm', onclick: () => { logFast(tk, 1); celebrate('Fast logged — may Allah accept it'); rerender(); } }, icon('check', 16), 'Yes, fasted'),
          h('button', { class: 'btn ghost sm', onclick: () => { logFast(tk, 2); toast('Logged — make it up later if it was obligatory'); rerender(); } }, "I didn't")]);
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
    const tmr = addDays(tk, 1), why = sunnahFor(tmr);
    if (hr >= 12 && why.length && why[0] !== 'haram' && !isFastDay(tmr) && !LS.get('fast:asked:' + tmr)) {
      return card('blue', 'moon', `Fast tomorrow? (${why[0]})`, "Plan it and Islamify will wake you for suhoor and tell you when it's iftar.", [
        h('button', { class: 'btn primary sm', onclick: () => { togglePlan(tmr, true); LS.set('fast:asked:' + tmr, 1); toast('Planned — suhoor alarm set in shaa Allah'); rerender(); } }, 'Plan the fast'),
        h('button', { class: 'btn ghost sm', onclick: () => { LS.set('fast:asked:' + tmr, 1); rerender(); } }, 'Not this time')]);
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
  const prayedCount = FIVE.filter((i) => isPrayed(todayLog[i])).length;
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

  // ---------- Streaks (one compact strip) ----------
  const pStreak = prayerStreak(log);
  let aStreak = 0;
  for (let k = todayDone.morning || todayDone.evening ? tk : addDays(tk, -1); done[k] && (done[k].morning || done[k].evening); k = addDays(k, -1)) aStreak++;
  const streaks = h('a', { class: 'streak-strip', href: '#/report' },
    h('span', { class: 'ss em' }, icon('flame', 16), h('b', null, pStreak), h('small', null, 'prayer')),
    h('span', { class: 'ss gold' }, icon('brain', 16), h('b', null, hst.streak), h('small', null, 'hifz')),
    h('span', { class: 'ss violet' }, icon('sparkle', 16), h('b', null, aStreak), h('small', null, 'adhkar')),
    h('span', { class: 'ss-more' }, 'Week', icon('right', 14)));

  // ---------- Weekly report (Friday & Saturday) ----------
  const wd = new Date().getDay();
  const weekId = addDays(tk, -((wd + 2) % 7));
  const report = (wd === 5 || wd === 6) && LS.get('report:seen') !== weekId
    ? reportCard(() => { LS.set('report:seen', weekId); rerender(); }) : null;

  // ---------- Location moved ----------
  const moved = LS.get('loc:moved', null);
  const movedBanner = moved && Date.now() - moved.at < 12 * 3600e3
    ? h('section', { class: 'card banner info' }, icon('pin', 18), h('div', { class: 'grow' }, h('b', null, `Prayer times updated for ${moved.place || 'your new location'}`), h('small', { class: 'muted' }, 'Islamify follows you when you travel.')),
      h('button', { class: 'icon-btn ghost', onclick: () => { LS.set('loc:moved', null); rerender(); } }, icon('x', 16)))
    : null;

  // ---------- Reminder ----------
  const r = reminderFor();
  const reminder = h('section', { class: 'card quote' },
    h('div', { class: 'quote-mark' }, '“'),
    h('p', null, r.t),
    h('div', { class: 'quote-foot' }, h('small', null, r.s),
      h('button', { class: 'icon-btn', onclick: () => native.share(`${r.t}\n— ${r.s}\n\nvia Islamify`) }, icon('share', 18))));

  const apk = LS.get('apkUpdate', null);
  const apkBanner = apk && apk.version > (native.info().nativeVersion || 0)
    ? h('section', { class: 'card banner' }, h('b', null, `Install Islamify ${apk.version}.0`),
      h('p', { class: 'muted' }, 'Islamify updates itself, but this version also changes the phone side (alarms, Focus Lock), which needs a one-time install over the current app. Your data stays. This message goes away once it\'s installed.'),
      h('button', { class: 'btn primary sm', onclick: () => native.openUrl(apk.url) }, icon('download', 16), 'Download & install'))
    : null;

  // Focus Lock: what still stands between you and your locked apps
  let focusCard = null;
  try {
    const F = native.hasFocus() ? native.focusState() : null;
    if (F && F.cfg.on && F.reasons.length) {
      focusCard = h('a', { class: 'card fl-today', href: '#/focus' },
        h('span', { class: 'fl-hero-ic sm' }, icon('lock', 20)),
        h('span', { class: 'grow' }, h('b', null, `Apps locked: ${F.reasons.length} to do`), h('small', null, F.reasons.map((r) => r[1]).join(' · '))),
        icon('right', 18, 'chev'));
    }
  } catch { /* lock unavailable */ }

  // Today's classes (filled in once the lesson plans are worked out)
  const classCard = h('section', { class: 'card cls-today' },
    h('div', { class: 'cls-today-head' }, h('b', null, 'Today\'s classes'), h('a', { class: 'link', href: '#/classes' }, 'Timetable')));
  (async () => {
    for (const [k, C] of Object.entries(CLASSES)) {
      try {
        const p = await classProgress(k);
        classCard.append(h('a', { class: 'cls-row-mini' + (p.finished ? ' done' : ''), href: `#/class/${k}` },
          h('span', { class: 'cls-av sm' }, icon(p.finished ? 'check' : C.icon, 18)),
          h('span', { class: 'grow' }, h('b', null, C.title), h('small', null, p.finished ? 'Done today. BarakAllahu feek' : p.done ? `${p.done} of ${p.total} steps · continue` : `${p.total} short step${p.total === 1 ? '' : 's'} · your teacher leads`)),
          icon('right', 16, 'chev')));
      } catch (e) { console.error(e); }
    }
  })();

  root.append(h('div', { class: 'page today' }, hero, h('div', { class: 'stack' }, apkBanner, movedBanner, focusCard, coach, classCard, mosqueCard(), pathCard, streaks, report, reminder)));

  function rerender() { bus.emit('rerender'); }
  const off1 = onNative('log', rerender);
  return () => { clearInterval(timer); off1(); };
}

function streakCard(ic, n, title, sub, tint) {
  return h('div', { class: 'streak ' + tint }, h('div', { class: 'streak-top' }, icon(ic, 18), h('b', null, n)), h('small', null, title), h('span', { class: 'muted xs' }, sub));
}
