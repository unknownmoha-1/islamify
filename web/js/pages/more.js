import { h, icon, toast, haptic, header, toggle, segmented, sheet } from '../ui.js';
import { native, onNative, isNative } from '../bridge.js';
import { profile, setProfile, LS, bus, fmtTime } from '../store.js';
import { qiblaBearing, distanceKm } from '../praytimes.js';
import { reliabilityCard } from './prayer.js';
import { applyTheme } from '../theme.js';
import { makeBackup, restoreBackup, saveBackupFile, pickBackupFile } from '../backup.js';
import { freshStart } from '../fresh.js';

export default function more(root) {
  const p = profile();
  const info = native.info();
  const link = (href, ic, title, sub, tint = '') => h('a', { class: 'menu-item', href }, h('span', { class: 'mi-ic ' + tint }, icon(ic, 20)), h('span', { class: 'grow' }, h('b', null, title), sub ? h('small', null, sub) : null), icon('right', 18, 'chev'));
  const nameIn = h('input', { class: 'input', value: p.name || '', placeholder: 'Your name' });
  nameIn.onchange = () => { setProfile({ name: nameIn.value.trim() }); toast('Saved'); };

  root.append(h('div', { class: 'page' },
    header('More', { back: false }),
    h('section', { class: 'card profile' }, h('div', { class: 'avatar' }, (p.name || 'M').slice(0, 1).toUpperCase()), h('div', { class: 'grow' }, h('small', { class: 'muted' }, 'Assalamu alaikum'), nameIn)),
    h('a', { class: 'card ask-cta', href: '#/ask' },
      h('div', { class: 'ask-ic' }, icon('sparkle', 22)),
      h('div', { class: 'grow' }, h('b', null, 'Ask Islamify'), h('small', null, 'AI guide for questions, tafsir & your journey')),
      icon('right', 18, 'chev')),
    h('section', { class: 'menu' },
      link('#/classes', 'user', 'Classes', 'Your daily Qur\'an and Arabic lessons, teacher-led', 'gold'),
      link('#/focus', 'lock', 'Focus Lock', 'Lock social apps until your duties are done', 'rose'),
      link('#/fasting', 'moon', 'Fasting & Ramadan', 'Suhoor alarms, sunnah fasts, Hijri date', 'gold'),
      link('#/learn', 'book', 'Learn', 'Wudu, salah step by step, 40 Hadith', 'green'),
      link('#/memorize', 'brain', 'Memorize', 'Adhkar, duas and hadith by heart', 'violet'),
      link('#/masri', 'wave', 'Egyptian Arabic', 'Speak Masri: phrases, dialogues, AI tutor', 'gold'),
      link('#/mosque', 'mosque', 'Mosque habit', 'Check in at the mosque, iqamah, streak', 'green'),
      link('#/report', 'target', 'Weekly report', 'How your week went + one focus', 'violet'),
      link('#/qibla', 'compass', 'Qibla direction', 'Compass to the Kaaba', 'blue')),
    h('section', { class: 'menu' },
      link('#/settings/reminders', 'bell', 'Reminders & check-ins', 'Adhkar, hifz, Kahf, fasting nudges', 'blue'),
      link('#/prayer/settings', 'mosque', 'Prayer settings', 'Location, method, Jumu\'ah, alarms', 'green'),
      link('#/settings/appearance', 'palette', 'Appearance', p.theme === 'light' ? 'Light' : 'Dark', 'gold'),
      link('#/settings/backup', 'shield', 'Backup & restore', 'Keep your progress safe', 'rose'),
      link('#/settings/about', 'info', 'About & updates', `App v${info.nativeVersion || '-'} · content v${info.webVersion || '-'}`, '')),
  ));
}

export function reminders(root) {
  const page = h('div', { class: 'page' });
  root.append(page);
  draw();
  function draw() {
    const s = native.getSettings();
    const row = (key, title, sub, extra) => h('div', { class: 'toggle-row' },
      h('div', { class: 'grow' }, h('b', null, title), h('small', { class: 'muted' }, sub), extra || null),
      toggle(!!s[key], (v) => { native.setSettings({ [key]: v ? 1 : 0 }); }));
    const timeIn = (key, ph) => {
      const el = h('input', { class: 'input sm', type: 'time', value: s[key] || '', placeholder: ph });
      el.onchange = () => { native.setSettings({ [key]: el.value }); toast('Saved'); };
      return el;
    };
    page.replaceChildren(
      header('Reminders'),
      h('p', { class: 'lead' }, 'Gentle nudges that stop automatically once you\'ve done the thing.'),
      h('section', { class: 'card' },
        row('hbCheck', '"Have you prayed?" check-ins', 'After each prayer and before its time ends, until you log it.'),
        row('hbMorning', 'Morning adhkar', '30 minutes after Fajr.'),
        row('hbEvening', 'Evening adhkar', '30 minutes after Asr.'),
        row('hbHifz', 'Hifz session', 'Default: about 50 minutes after Fajr.', h('div', { class: 'inline-field' }, h('small', null, 'Custom time'), timeIn('hifzTime', ''))),
        row('hbSleep', 'Sleep adhkar', 'Before bed.', h('div', { class: 'inline-field' }, h('small', null, 'Bedtime'), timeIn('sleepTime', '22:30'))),
        row('hbKahf', 'Surah Al-Kahf on Friday', 'Friday at 10:00.'),
        row('hbFast', 'Monday & Thursday fasting', 'The evening before, after Isha.')),
      !isNative ? h('p', { class: 'muted xs' }, 'Reminders run in the Android app.') : null);
  }
}

export function appearance(root) {
  const p = profile();
  root.append(h('div', { class: 'page' },
    header('Appearance'),
    h('section', { class: 'card' },
      h('h2', null, 'Theme'),
      segmented([['dark', 'Night'], ['light', 'Day'], ['auto', 'Auto']], p.theme || 'dark', (v) => { setProfile({ theme: v }); applyTheme(); })),
    h('section', { class: 'card' },
      h('h2', null, 'Qur\'an text size'),
      segmented([[0.85, 'Small'], [1, 'Normal'], [1.2, 'Large'], [1.45, 'Huge']], p.fontScale || 1, (v) => setProfile({ fontScale: v })),
      h('div', { class: 'arabic preview', style: { fontSize: `calc(28px * ${p.fontScale || 1})` } }, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'))));
}

export function about(root) {
  const info = native.info();
  const status = h('small', { class: 'muted' });
  const off = onNative('updateStatus', (d) => {
    status.textContent = { 'up-to-date': 'You have the latest version ✓', updated: 'Updated! Reloading…', 'no-source': 'Update source not set yet', 'needs-apk': 'This update needs a new app install', browser: 'Web version always loads the latest', error: 'Could not check: ' + (d?.error || 'no internet') }[d?.status] || d?.status;
  });
  root.append(h('div', { class: 'page' },
    header('About'),
    h('section', { class: 'card center' },
      h('div', { class: 'app-logo' }, icon('moon', 34)),
      h('h2', null, 'Islamify'),
      h('p', { class: 'muted' }, `App v${info.nativeVersion || '—'} · Content v${info.webVersion || '—'}`),
      h('button', { class: 'btn primary', onclick: () => { status.textContent = 'Checking…'; native.checkUpdate(); } }, icon('refresh', 16), 'Check for updates'),
      status,
      h('p', { class: 'muted xs' }, 'New features arrive automatically — no reinstall needed.')),
    h('section', { class: 'card' },
      h('h2', null, 'Sources'),
      h('p', { class: 'muted xs' }, 'Qur\'an text: Tanzil Project (Uthmani & Simple), via AlQuran.cloud. Translation: Saheeh International. Recitations: Islamic Network CDN. Adhkar: Hisn al-Muslim (Fortress of the Muslim). Prayer times are calculated on your phone with standard astronomical methods (same as Aladhan). Recitation checking uses your phone\'s built-in speech recognition.')),
    h('section', { class: 'card' },
      h('h2', null, 'Your data'),
      h('p', { class: 'muted xs' }, 'Everything stays on your phone. No account, no ads, no tracking.'),
      h('a', { class: 'btn ghost sm', href: '#/settings/backup' }, icon('shield', 16), 'Backup & restore'))));
  return off;
}

export function qibla(root) {
  const s = native.getSettings();
  const lat = parseFloat(s.lat), lng = parseFloat(s.lng);
  if (isNaN(lat)) {
    root.append(h('div', { class: 'page' }, header('Qibla'), h('section', { class: 'card center' }, h('p', null, 'Set your location first.'), h('a', { class: 'btn primary', href: '#/prayer/settings' }, 'Prayer settings'))));
    return;
  }
  const bearing = qiblaBearing(lat, lng);
  const dist = Math.round(distanceKm(lat, lng));
  const dial = h('div', { class: 'qb-dial' },
    h('div', { class: 'qb-n' }, 'N'), h('div', { class: 'qb-e' }, 'E'), h('div', { class: 'qb-s' }, 'S'), h('div', { class: 'qb-w' }, 'W'),
    h('div', { class: 'qb-needle', style: { transform: `rotate(${bearing}deg)` } }, h('div', { class: 'qb-kaaba' }, '🕋')));
  const status = h('p', { class: 'muted center' }, 'Hold your phone flat. Move it in a figure-8 to calibrate.');
  const deg = h('div', { class: 'qb-deg' }, `${Math.round(bearing)}°`);
  let aligned = false;
  const onOri = (e) => {
    let heading = null;
    if (typeof e.webkitCompassHeading === 'number') heading = e.webkitCompassHeading;
    else if (e.absolute && e.alpha != null) heading = 360 - e.alpha;
    if (heading == null) return;
    dial.style.transform = `rotate(${-heading}deg)`;
    const diff = Math.abs(((bearing - heading + 540) % 360) - 180);
    const now = diff < 5;
    if (now && !aligned) haptic(40);
    aligned = now;
    root.querySelector('.qibla')?.classList.toggle('aligned', now);
    status.textContent = now ? 'You are facing the Qibla ✓' : `Turn ${((bearing - heading + 360) % 360) < 180 ? 'right' : 'left'} ${Math.round(diff)}°`;
  };
  window.addEventListener('deviceorientationabsolute', onOri);
  window.addEventListener('deviceorientation', onOri);
  root.append(h('div', { class: 'page qibla' },
    header('Qibla'),
    h('div', { class: 'qb-wrap' }, dial, h('div', { class: 'qb-top' })),
    deg, status,
    h('p', { class: 'muted center xs' }, `${dist.toLocaleString()} km to Makkah · ${s.place || ''}`)));
  return () => { window.removeEventListener('deviceorientationabsolute', onOri); window.removeEventListener('deviceorientation', onOri); };
}

export function welcome(root) {
  let step = 0;
  const page = h('div', { class: 'page welcome' });
  root.append(page);
  const offLoc = onNative('location', (d) => { if (step === 1) draw(d); });
  const offPerm = onNative('permission', () => { if (step === 2) draw(); });
  const offRes = onNative('resume', () => { if (step === 2) draw(); });
  draw();

  function dots() { return h('div', { class: 'wl-dots' }, [0, 1, 2, 3].map((i) => h('i', { class: i === step ? 'on' : '' }))); }
  function nav(nextLabel = 'Continue', disabled = false) {
    return h('div', { class: 'wl-nav' }, dots(), h('button', { class: 'btn primary lg', disabled, onclick: () => { step++; haptic(10); draw(); } }, nextLabel, icon('right', 18)));
  }

  function draw(loc) {
    const s = native.getSettings();
    if (step === 0) {
      const nameIn = h('input', { class: 'input lg', placeholder: 'Your name (optional)', value: profile().name || '' });
      nameIn.oninput = () => setProfile({ name: nameIn.value.trim() });
      page.replaceChildren(
        h('div', { class: 'wl-art' }, h('div', { class: 'app-logo xl' }, icon('moon', 46))),
        h('h1', null, 'Assalamu alaikum'),
        h('p', { class: 'lead' }, 'Islamify helps you actually do it: pray on time, keep your adhkar, read and memorize the Qur\'an — with reminders that follow up until it\'s done.'),
        nameIn, nav('Let\'s begin'));
    } else if (step === 1) {
      page.replaceChildren(
        h('div', { class: 'wl-art' }, h('div', { class: 'big-ic' }, icon('pin', 40))),
        h('h1', null, 'Your prayer times'),
        h('p', { class: 'lead' }, 'Calculated for exactly where you are, every single day — no internet needed.'),
        s.lat ? h('div', { class: 'card center' }, h('b', null, s.place || `${s.lat}, ${s.lng}`), h('small', { class: 'muted' }, 'Location set ✓'))
          : h('button', { class: 'btn primary lg block', onclick: () => { native.requestLocation(); toast('Getting your location…'); } }, icon('pin', 18), 'Use my location'),
        loc?.error ? h('p', { class: 'warn-text' }, loc.error === 'off' ? 'Please turn on Location (GPS) and try again.' : 'Location permission is needed.') : null,
        nav('Continue', !s.lat));
    } else if (step === 2) {
      const hl = native.health();
      const item = (ok, title, sub, fix) => h('button', { class: 'perm' + (ok ? ' ok' : ''), onclick: ok ? null : fix }, h('span', { class: 'perm-ic' }, icon(ok ? 'check' : 'bell', 18)), h('span', { class: 'grow' }, h('b', null, title), h('small', null, sub)), ok ? null : h('span', { class: 'link' }, 'Allow'));
      page.replaceChildren(
        h('h1', null, 'Never miss a prayer'),
        h('p', { class: 'lead' }, 'Allow these so alarms ring even when your phone is asleep.'),
        hl.web ? h('p', { class: 'muted' }, 'Alarms work in the Android app.') : h('div', { class: 'perms' },
          item(hl.notifications, 'Notifications', 'Prayer alerts and check-ins', () => native.requestPermission('notifications')),
          item(hl.exact, 'Exact alarms', 'Ring at the exact minute', () => native.openSystem('exact')),
          item(hl.battery, 'Unrestricted battery', 'Stops the phone killing alarms', () => native.openSystem('battery')),
          item(hl.fullscreen, 'Full-screen alarm', 'Show over the lock screen', () => native.openSystem('fullscreen')),
          item(hl.mic, 'Microphone', 'For recitation checking', () => native.requestPermission('mic'))),
        nav());
    } else if (step === 3) {
      page.replaceChildren(
        h('h1', null, 'Your daily path'),
        h('p', { class: 'lead' }, 'Each day Islamify gives you a simple checklist and follows up until it\'s done:'),
        h('div', { class: 'wl-list' },
          ...[['mosque', 'Five prayers', 'Alarms + "Have you prayed?" check-ins'], ['sunrise', 'Morning & evening adhkar', 'Tap-to-count, about 5 minutes'], ['brain', 'Hifz', 'A few ayahs a day with recitation checking'], ['book', 'Qur\'an reading', 'A daily goal you choose'], ['star', 'Jumu\'ah', 'Al-Kahf, salawat and a get-ready alarm']]
            .map(([ic, t, d]) => h('div', { class: 'wl-item' }, h('span', { class: 'path-ic' }, icon(ic, 18)), h('div', null, h('b', null, t), h('small', { class: 'muted' }, d))))),
        h('div', { class: 'wl-nav' }, dots(), h('button', {
          class: 'btn primary lg', onclick: () => { setProfile({ onboarded: true }); location.hash = '#/hifz/setup'; },
        }, 'Set up hifz', icon('right', 18))),
        h('button', { class: 'btn ghost block', onclick: () => { setProfile({ onboarded: true }); location.hash = '#/'; } }, 'Skip for now'));
    }
  }
  return () => { offLoc(); offPerm(); offRes(); };
}

export function backupPage(root) {
  const last = LS.get('backup:last', 0);
  const msg = h('p', { class: 'muted xs' });
  root.append(h('div', { class: 'page' },
    header('Backup & restore'),
    h('p', { class: 'lead' }, 'Your prayers log, hifz progress, streaks and settings live on this phone. Keep a copy so you never lose them.'),
    h('section', { class: 'card' },
      h('div', { class: 'toggle-row' },
        h('div', { class: 'grow' }, h('b', null, 'Automatic weekly backup'), h('small', { class: 'muted' }, 'Saved to Downloads/Islamify on your phone')),
        toggle(LS.get('backup:auto', true), (v) => LS.set('backup:auto', v))),
      h('p', { class: 'muted xs' }, last ? `Last backup: ${new Date(last).toLocaleString()}` : 'No backup yet.'),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn primary', onclick: () => { const ok = saveBackupFile(false); msg.textContent = ok === false ? 'Shared the backup text instead — update the app for file saving.' : 'Saved to Downloads/Islamify ✓'; toast('Backup saved'); } }, icon('download', 16), 'Save backup now'),
        h('button', { class: 'btn ghost', onclick: () => native.share(JSON.stringify(makeBackup())) }, icon('share', 16), 'Share'))),
    h('section', { class: 'card' },
      h('h2', null, 'Restore'),
      h('p', { class: 'muted xs' }, 'Choose an Islamify backup file. Your current data will be merged with it.'),
      h('button', {
        class: 'btn ghost', onclick: async () => {
          try {
            const text = await pickBackupFile();
            restoreBackup(text);
            toast('Restored — reloading');
            setTimeout(() => native.reload(), 900);
          } catch (e) { msg.textContent = 'Restore failed: ' + (e.message || e); }
        },
      }, icon('refresh', 16), 'Restore from file'), msg),
    h('section', { class: 'card' },
      h('h2', null, 'Google backup'),
      h('p', { class: 'muted xs' }, 'If Google backup is on (Settings → System → Backup), Android also backs up Islamify automatically and restores it when you reinstall or change phone.')),
    h('section', { class: 'card' },
      h('h2', null, 'Fresh start'),
      h('p', { class: 'muted xs' }, 'Clear your history and progress (past prayer log, missed prayers, adhkar, Qur\'an, hifz, Arabic and chats) and begin again from today. Your name, location, alarms and Focus Lock stay.'),
      h('button', { class: 'btn ghost', onclick: () => sheet((close) => h('div', { class: 'fl-confirm' },
        h('h3', null, 'Start fresh from today?'),
        h('p', { class: 'muted' }, 'This can\'t be undone, unless you saved a backup above first.'),
        h('button', { class: 'btn danger block', onclick: () => { close(); freshStart(); toast('Fresh start. Bismillah'); location.hash = '#/'; bus.emit('rerender'); } }, 'Clear and start fresh'),
        h('button', { class: 'btn primary block', onclick: close }, 'Keep my history'))) }, icon('refresh', 16), 'Fresh start…'))));
}
