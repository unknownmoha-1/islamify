import { h, icon, toast, haptic, header, toggle, sheet } from '../ui.js';
import { native, onNative } from '../bridge.js';
import { todayKey, addDays, fmtTime, LS, bus } from '../store.js';
import { day, FIVE, NAMES, AR, STATUS, nameOf, timeOf, logRange, stats30, prayerStreak, clearCache } from '../prayers.js';
import { METHOD_NAMES } from '../praytimes.js';
import { statusSheet } from './today.js';

const MODE_IC = ['bellOff', 'bell', 'bellRing'];
const MODE_LABEL = ['Off', 'Notification', 'Loud alarm'];

export default function prayer(root) {
  let key = todayKey();
  const page = h('div', { class: 'page' });
  root.append(page);
  draw();

  function draw() {
    const s = native.getSettings();
    const d = day(key);
    const log = logRange(60);
    const lg = native.getLog(key, 1)[key] || [];
    const st = stats30(Object.fromEntries(Object.entries(log).slice(-30)));
    const streak = prayerStreak(log);
    const isToday = key === todayKey();
    const label = isToday ? 'Today' : key === addDays(todayKey(), -1) ? 'Yesterday' : new Date(key + 'T12:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

    const rows = [0, 1, 2, 3, 4, 5].map((i) => {
      const t = timeOf(d, i);
      const mode = i === 2 && d.friday ? s.jumMode : s.modes[i];
      const past = t > 0 && t < Date.now();
      const bell = h('button', {
        class: 'icon-btn bell m' + mode, title: MODE_LABEL[mode], onclick: (e) => {
          e.stopPropagation();
          const nm = (mode + 1) % 3;
          if (i === 2 && d.friday) native.setSettings({ jumMode: nm });
          else { const modes = s.modes.slice(); modes[i] = nm; native.setSettings({ modes }); }
          haptic(10); toast(`${nameOf(d, i)}: ${MODE_LABEL[nm]}`); draw();
        },
      }, icon(MODE_IC[mode], 20));
      if (i === 1) {
        return h('div', { class: 'prow sunrise' }, h('div', { class: 'prow-name' }, h('b', null, 'Sunrise'), h('small', { class: 'arabic' }, AR[1])),
          h('div', { class: 'prow-time' }, fmtTime(t)), h('span', { class: 'pill s0' }, 'Fajr ends'), bell);
      }
      const v = lg[i] || 0;
      return h('div', { class: 'prow' + (past ? ' past' : ''), onclick: () => statusSheet(key, i, d, draw) },
        h('div', { class: 'prow-name' }, h('b', null, nameOf(d, i)), h('small', { class: 'arabic' }, AR[i])),
        h('div', { class: 'prow-time' }, fmtTime(t)),
        h('span', { class: 'pill ' + STATUS[v].cls }, v ? STATUS[v].short : past ? 'Log it' : 'Upcoming'),
        bell);
    });

    // 30-day heat strip
    const keys = Array.from({ length: 30 }, (_, n) => addDays(todayKey(), n - 29));
    const heat = h('div', { class: 'heat' }, keys.map((k) => {
      const l = log[k] || [];
      const n = FIVE.filter((i) => l[i] === 1 || l[i] === 2).length;
      return h('i', { class: 'heat-c h' + n, title: k });
    }));

    page.replaceChildren(
      header('Prayer', { back: false, right: h('a', { class: 'icon-btn', href: '#/prayer/settings' }, icon('settings', 20)) }),
      h('div', { class: 'day-nav' },
        h('button', { class: 'icon-btn', onclick: () => { key = addDays(key, -1); draw(); } }, icon('left')),
        h('div', null, h('b', null, label), h('small', { class: 'muted' }, s.place || '')),
        h('button', { class: 'icon-btn', disabled: isToday, onclick: () => { key = addDays(key, 1); draw(); } }, icon('right'))),
      h('section', { class: 'card flush' }, rows),
      h('p', { class: 'hint' }, 'Tap a prayer to log it · tap the bell to switch Off / Notification / Loud alarm'),
      h('section', { class: 'stats-grid' },
        stat(streak, 'day streak', 'flame'), stat(st.pct + '%', 'on time (30d)', 'target'),
        stat(st.jamaah, 'in jama\'ah', 'mosque'), stat(LS.get('qada', 0), 'qada owed', 'refresh')),
      h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Last 30 days'), h('small', { class: 'muted' }, 'prayed on time per day')), heat,
        h('div', { class: 'legend' }, [0, 1, 2, 3, 4, 5].map((n) => h('i', { class: 'heat-c h' + n })), h('small', { class: 'muted' }, '0 → 5'))),
      qadaCard(draw),
      reliabilityCard(),
    );
  }

  const off = onNative('log', () => { clearCache(); draw(); });
  const off2 = onNative('resume', () => { clearCache(); draw(); });
  return () => { off(); off2(); };
}

function stat(v, label, ic) {
  return h('div', { class: 'stat' }, icon(ic, 18), h('b', null, String(v)), h('small', null, label));
}

function qadaCard(redraw) {
  const n = LS.get('qada', 0);
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('div', null, h('h2', null, 'Make-up prayers (qada)'), h('p', { class: 'muted' }, 'Keep count of prayers you owe and clear them one by one.'))),
    h('div', { class: 'counter-row' },
      h('button', { class: 'icon-btn big', onclick: () => { LS.set('qada', Math.max(0, n - 1)); haptic(15); if (n - 1 === 0) toast('All made up — alhamdulillah!'); redraw(); } }, icon('minus')),
      h('div', { class: 'counter-val' }, h('b', null, n), h('small', null, 'owed')),
      h('button', { class: 'icon-btn big', onclick: () => { LS.set('qada', n + 1); haptic(10); redraw(); } }, icon('plus'))));
}

export function reliabilityCard() {
  const hl = native.health();
  const item = (ok, label, fix, warnOnly) => h('div', { class: 'rel-item ' + (ok ? 'ok' : warnOnly ? 'warn' : 'bad') },
    h('span', { class: 'rel-ic' }, icon(ok ? 'check' : 'info', 16)), h('span', { class: 'grow' }, label),
    ok ? null : h('button', { class: 'btn sm ghost', onclick: fix }, 'Fix'));
  if (hl.web) {
    return h('section', { class: 'card' }, h('h2', null, 'Alarms'), h('p', { class: 'muted' }, 'Alarms and reminders work in the Islamify Android app. You are viewing the web version.'));
  }
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('div', null, h('h2', null, 'Never miss a prayer'), h('p', { class: 'muted' }, hl.nextAlarm ? 'Next: ' + hl.nextAlarm : 'Make sure every item is green.'))),
    item(hl.notifications, 'Notifications allowed', () => native.requestPermission('notifications')),
    item(hl.exact, 'Exact alarms allowed', () => native.openSystem('exact')),
    item(hl.battery, 'Battery optimization off', () => native.openSystem('battery'), true),
    item(hl.fullscreen, 'Full-screen alarm allowed', () => native.openSystem('fullscreen'), true),
    h('p', { class: 'muted xs' }, 'On Tecno, Infinix, Xiaomi, Oppo and Samsung, also open App settings → enable Autostart and set Battery to "No restrictions".'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn ghost sm', onclick: () => native.openSystem('app') }, 'App settings'),
      h('button', { class: 'btn primary sm', onclick: () => { native.testAlarm(60); toast('Test alarm in 1 minute — lock your phone and wait'); } }, icon('bellRing', 16), 'Test alarm')));
}

export function prayerSettings(root) {
  const page = h('div', { class: 'page' });
  root.append(page);
  draw();
  function draw() {
    const s = native.getSettings();
    const set = (patch, msg) => { native.setSettings(patch); clearCache(); if (msg) toast(msg); draw(); };
    const sel = (value, options, onchange) => {
      const el = h('select', { class: 'select', onchange: (e) => onchange(Number(e.target.value)) }, options.map((o, i) => h('option', { value: i, selected: i === value }, o)));
      return el;
    };
    const latIn = h('input', { class: 'input', inputmode: 'decimal', value: s.lat, placeholder: 'Latitude e.g. 12.0022' });
    const lngIn = h('input', { class: 'input', inputmode: 'decimal', value: s.lng, placeholder: 'Longitude e.g. 8.5920' });
    const jt = h('input', { class: 'input', value: s.jumTime, placeholder: 'e.g. 13:30 (blank = Dhuhr time)' });
    const jp = h('input', { class: 'input', inputmode: 'numeric', value: s.jumPre, placeholder: '60' });

    page.replaceChildren(
      header('Prayer settings'),
      h('section', { class: 'card' },
        h('h2', null, 'Location'),
        h('p', { class: 'muted' }, s.place ? `${s.place} (${s.lat}, ${s.lng})` : s.lat ? `${s.lat}, ${s.lng}` : 'Not set'),
        h('button', { class: 'btn primary', onclick: () => { native.requestLocation(); toast('Getting your location…'); } }, icon('pin', 18), 'Use my current location'),
        h('div', { class: 'two' }, latIn, lngIn),
        h('button', {
          class: 'btn ghost', onclick: () => {
            const a = parseFloat(latIn.value), o = parseFloat(lngIn.value);
            if (isNaN(a) || isNaN(o) || Math.abs(a) > 90 || Math.abs(o) > 180) return toast('Enter valid coordinates');
            set({ lat: a.toFixed(4), lng: o.toFixed(4), place: '' }, 'Location saved');
          },
        }, 'Save coordinates')),
      h('section', { class: 'card' },
        h('h2', null, 'Calculation'),
        h('label', { class: 'field' }, h('span', null, 'Method'), sel(s.method, METHOD_NAMES, (v) => set({ method: v }, 'Method updated'))),
        h('label', { class: 'field' }, h('span', null, 'Asr'), sel(s.asr, ['Standard (Shafi\'i, Maliki, Hanbali)', 'Hanafi'], (v) => set({ asr: v }, 'Asr updated'))),
        h('p', { class: 'muted xs' }, 'Times match Aladhan within a minute. Use the adjustments below to match your local masjid exactly.'),
        h('div', { class: 'adj-grid' }, [0, 1, 2, 3, 4, 5].map((i) => h('label', { class: 'adj' },
          h('small', null, NAMES[i]),
          h('div', { class: 'stepper' },
            h('button', { onclick: () => { const adj = s.adj.slice(); adj[i]--; set({ adj }); } }, '−'),
            h('b', null, (s.adj[i] > 0 ? '+' : '') + s.adj[i]),
            h('button', { onclick: () => { const adj = s.adj.slice(); adj[i]++; set({ adj }); } }, '+')))))),
      h('section', { class: 'card' },
        h('h2', null, 'Jumu\'ah'),
        h('label', { class: 'field' }, h('span', null, 'Your masjid\'s Jumu\'ah time'), jt),
        h('label', { class: 'field' }, h('span', null, 'Get-ready reminder (minutes before)'), jp),
        h('label', { class: 'field' }, h('span', null, 'At Jumu\'ah time'), sel(s.jumMode, MODE_LABEL, (v) => set({ jumMode: v }))),
        h('label', { class: 'field' }, h('span', null, 'Get-ready reminder type'), sel(s.jumPreMode, MODE_LABEL, (v) => set({ jumPreMode: v }))),
        h('button', {
          class: 'btn primary', onclick: () => {
            const v = jt.value.trim();
            if (v && !/^\d{1,2}[:.]\d{2}$/.test(v)) return toast('Use a time like 13:30');
            set({ jumTime: v, jumPre: Math.max(0, Math.min(300, parseInt(jp.value, 10) || 0)) }, 'Jumu\'ah saved');
          },
        }, 'Save Jumu\'ah')),
      h('section', { class: 'card' },
        h('h2', null, 'Alerts for each prayer'),
        [0, 1, 2, 3, 4, 5].map((i) => h('label', { class: 'field row' }, h('span', null, NAMES[i]),
          sel(s.modes[i], MODE_LABEL, (v) => { const modes = s.modes.slice(); modes[i] = v; set({ modes }); })))),
      h('section', { class: 'card' },
        h('div', { class: 'toggle-row' }, h('div', null, h('b', null, '"Have you prayed?" check-ins'), h('small', { class: 'muted' }, 'A nudge after each prayer, and before its time runs out, until you log it.')),
          toggle(!!s.hbCheck, (v) => native.setSettings({ hbCheck: v ? 1 : 0 })))),
      soundCard(),
      reliabilityCard(),
    );
  }
  function soundCard() {
    if (native.health().web) return null;
    if (!native.has('pickAlarmSound')) return h('section', { class: 'card' }, h('h2', null, 'Alarm sound'), h('p', { class: 'muted' }, 'Install the latest Islamify app (v3) to choose an adhan or your own alarm sound.'));
    const row = (kind, title, sub) => {
      const name = native.alarmSoundName(kind);
      return h('div', { class: 'sound-row' },
        h('div', { class: 'grow' }, h('b', null, title), h('small', { class: 'muted' }, name || sub)),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn ghost sm', onclick: () => native.pickAlarmSound(kind) }, 'Tones'),
          h('button', { class: 'btn ghost sm', onclick: () => native.pickAlarmSound(kind + ':file') }, icon('wave', 15), 'File'),
          name ? h('button', { class: 'icon-btn ghost', title: 'Reset to default', onclick: () => native.pickAlarmSound(kind + ':reset') }, icon('x', 15)) : null));
    };
    return h('section', { class: 'card' },
      h('h2', null, 'Alarm sound'),
      h('p', { class: 'muted xs' }, 'Pick a phone tone, or choose an audio file such as an adhan MP3 saved on your phone.'),
      row('prayer', 'Prayer alarms', "Phone's default alarm"),
      row('suhoor', 'Suhoor alarm', 'Same as prayer alarms'),
      h('button', { class: 'btn ghost sm', onclick: () => { native.testAlarm(10); toast('Test alarm in 10 seconds'); } }, icon('bellRing', 15), 'Test in 10 s'));
  }
  const offSound = onNative('alarmSound', (d) => { toast(d?.name ? 'Alarm sound: ' + d.name : 'Using the default alarm sound'); draw(); });
  const off = onNative('location', (d) => { if (d?.error) toast(d.error === 'off' ? 'Turn on Location (GPS) first' : 'Location permission needed'); else { clearCache(); draw(); if (d?.place) toast('Location: ' + d.place); } });
  return () => { off(); offSound(); };
}
