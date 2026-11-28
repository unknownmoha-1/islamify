import { h, icon, toast, header, toggle, segmented, ring, celebrate } from '../ui.js';
import { native, isNative } from '../bridge.js';
import { todayKey, addDays, parseKey, fmtTime, LS, bus } from '../store.js';
import { day } from '../prayers.js';
import { hijriOf, hijriLabel, ramadanInfo, sunnahFor, isFastDay, togglePlan, planned, logFast, fastLog, fastStats, hijriOffset, setHijriOffset, syncFastDays, ramadanAuto } from '../fasting.js';

export default function fastingPage(root) {
  const page = h('div', { class: 'page' });
  root.append(page);
  syncFastDays();
  draw();

  function draw() {
    const tk = todayKey();
    const s = native.getSettings();
    const ram = ramadanInfo(tk);
    const T = day(tk);
    const fl = fastLog();
    const st = fastStats();
    const owed = LS.get('fast:qada', 0);
    const dLabel = (k) => parseKey(k).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

    // Ramadan hero
    let ramCard;
    if (ram.now) {
      ramCard = h('section', { class: 'card ramadan-hero' },
        h('div', { class: 'ring-wrap gold' }, ring(ram.day / ram.total, 92, 8), h('div', { class: 'rw-c' }, h('b', null, ram.day), h('small', null, `of ${ram.total}`))),
        h('div', { class: 'grow' }, h('small', { class: 'eyebrow' }, 'Ramadan Mubarak'), h('h2', null, `Day ${ram.day} of Ramadan`),
          h('p', { class: 'muted xs' }, ram.day >= 20 ? 'The last ten nights — seek Laylat al-Qadr. Pray at night and say: Allahumma innaka \'afuwwun tuhibbul \'afwa fa\'fu \'anni.' : 'Fast with faith and hope of reward — your past sins are forgiven.')));
    } else if (ram.startsIn) {
      ramCard = h('section', { class: 'card ramadan-hero' },
        h('div', { class: 'big-ic gold' }, icon('moon', 34)),
        h('div', { class: 'grow' }, h('small', { class: 'eyebrow' }, 'Ramadan'), h('h2', null, `Begins in about ${ram.startsIn} days`),
          h('p', { class: 'muted xs' }, `Expected around ${dLabel(ram.start)} — the actual start follows the moon sighting announced in your country. Adjust the Hijri date below if needed.`)));
    }

    // Today / tomorrow
    const tmr = addDays(tk, 1), Tm = day(tmr);
    const fastingToday = isFastDay(tk), fastingTmr = isFastDay(tmr);
    const timesCard = h('section', { class: 'card' },
      h('div', { class: 'two-times' },
        h('div', null, h('small', { class: 'muted' }, 'Suhoor ends (Fajr)'), h('b', null, fmtTime((fastingToday || Date.now() < T.times[0] ? T : Tm).times[0]))),
        h('div', null, h('small', { class: 'muted' }, 'Iftar (Maghrib)'), h('b', null, fmtTime(T.times[4])))),
      fastingToday
        ? h('div', { class: 'btn-row' },
          fl[tk] === 1 ? h('span', { class: 'pill s1' }, '✓ Fast completed today')
            : h('button', { class: 'btn primary', onclick: () => { logFast(tk, 1); celebrate('May Allah accept your fast'); draw(); } }, icon('check', 16), 'I completed today\'s fast'),
          ram.now ? h('button', { class: 'btn ghost', onclick: () => { native.setDone(tk, 'taraweeh', !native.getDone(tk, 1)[tk]?.taraweeh); toast('Taraweeh updated'); draw(); } }, native.getDone(tk, 1)[tk]?.taraweeh ? '✓ Taraweeh prayed' : 'Log taraweeh') : null)
        : h('p', { class: 'muted xs' }, fastingTmr ? 'You\'re fasting tomorrow — the suhoor alarm is set.' : 'Not fasting today.'));

    // Upcoming sunnah fasts
    const rows = [];
    for (let i = 1; i <= 30 && rows.length < 10; i++) {
      const k = addDays(tk, i), why = sunnahFor(k);
      if (!why.length || why[0] === 'haram') continue;
      const on = planned().includes(k);
      rows.push(h('div', { class: 'toggle-row' },
        h('div', { class: 'grow' }, h('b', null, dLabel(k)), h('small', { class: 'muted' }, `${why.join(' · ')} · ${hijriOf(k).d} ${hijriOf(k).name}`)),
        toggle(on, (v) => { togglePlan(k, v); toast(v ? 'Planned — suhoor alarm set' : 'Removed'); })));
    }

    const modeSeg = segmented([[0, 'Off'], [1, 'Notification'], [2, 'Alarm']], s.suhoorMode ?? 2, (v) => native.setSettings({ suhoorMode: v }));
    const minSeg = segmented([[30, '30m'], [45, '45m'], [60, '1h'], [90, '1½h']], s.suhoorMin || 45, (v) => native.setSettings({ suhoorMin: v }));

    page.replaceChildren(
      header('Fasting & Ramadan', { sub: hijriLabel(tk) }),
      ramCard,
      timesCard,
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h2', null, 'Upcoming sunnah fasts'), h('small', { class: 'muted' }, `${st.thisYear} fasts this year`)),
        h('p', { class: 'muted xs' }, 'Switch on the days you\'ll fast. You get a suhoor wake-up and an iftar alert.'),
        rows.length ? rows : h('p', { class: 'muted' }, 'No sunnah fast days in the next month.')),
      h('section', { class: 'card' },
        h('h2', null, 'Suhoor & iftar alerts'),
        h('div', { class: 'field' }, h('span', null, 'Suhoor wake-up'), modeSeg),
        h('div', { class: 'field' }, h('span', null, 'How long before Fajr'), minSeg),
        h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('b', null, 'Iftar alert at Maghrib'), h('small', { class: 'muted' }, 'With the du\'a for breaking the fast')), toggle(s.iftarAlert ?? 1, (v) => native.setSettings({ iftarAlert: v ? 1 : 0 }))),
        h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('b', null, 'Ramadan mode'), h('small', { class: 'muted' }, 'Treat every day of Ramadan as a fast day automatically')), toggle(ramadanAuto(), (v) => { LS.set('fast:ramadan', v); syncFastDays(); })),
        h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('b', null, 'Khatm in Ramadan'), h('small', { class: 'muted' }, 'Daily reading goal of ~210 ayahs (1 juz) during Ramadan')), toggle(LS.get('fast:khatm', true), (v) => LS.set('fast:khatm', v))),
        !isNative ? h('p', { class: 'muted xs' }, 'Alarms run in the Android app.') : null),
      h('section', { class: 'card' },
        h('h2', null, 'Ramadan days to make up'),
        h('p', { class: 'muted xs' }, 'Missed obligatory fasts (illness, travel, menses) — make them up before next Ramadan.'),
        h('div', { class: 'counter-row' },
          h('button', { class: 'icon-btn big', onclick: () => { LS.set('fast:qada', Math.max(0, owed - 1)); if (owed > 0) toast('One made up — alhamdulillah'); draw(); } }, icon('minus')),
          h('div', { class: 'counter-val' }, h('b', null, owed), h('small', null, 'days owed')),
          h('button', { class: 'icon-btn big', onclick: () => { LS.set('fast:qada', owed + 1); draw(); } }, icon('plus')))),
      h('section', { class: 'card' },
        h('h2', null, 'Hijri date'),
        h('p', { class: 'muted xs' }, 'If your country\'s moon sighting puts the month a day earlier or later than shown, adjust it here. This moves Ramadan, Eid and the white days too.'),
        segmented([[-2, '−2'], [-1, '−1'], [0, '0'], [1, '+1'], [2, '+2']], hijriOffset(), (v) => { setHijriOffset(v); draw(); }),
        h('p', { class: 'hint' }, `Today: ${hijriLabel(tk)}`)),
    );
  }
  const off = bus.on('fast', draw);
  return off;
}
