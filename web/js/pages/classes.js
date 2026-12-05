// Classes: the app teaches like a madrasa teacher. It decides today's lesson, puts the steps in the
// right order, tells you what to do at each one, and ticks steps off when it sees them done.
//   Qur'an class: manzil (old revision) → sabqi + sabaq (recent revision, then the new lesson, after
//   listening to the qari) → recite the lesson in one go → one tajweed point.
//   Arabic class: review → new phrases → dialogue → speaking with the tutor → one Fusha→Masri rule.
import { h, icon, toast, header, celebrate, haptic } from '../ui.js';
import { native, onNative } from '../bridge.js';
import { LS, todayKey, profile, bus } from '../store.js';
import { loadMeta, saOf } from '../quran-data.js';
import { getH, todaySession, revisionToday, memorizedPages, stats } from '../hifz-core.js';
import { mistakeLog } from '../recite.js';
import { masriClassPlan } from './masri.js';

const TAJWEED = [
  ['Noon sakinah: idh-har', 'Before the throat letters ء ه ع ح غ خ, say the noon or tanween clearly, with no ghunnah. مِنْ عِلْمٍ'],
  ['Noon sakinah: idgham', 'Before ي ر م ل و ن, the noon merges into the next letter. With ي ن م و keep a nasal ghunnah: مَن يَقُولُ'],
  ['Noon sakinah: iqlab', 'Before ب, the noon turns into a hidden meem with ghunnah: مِنۢ بَعْدِ (min-ba\'di).'],
  ['Noon sakinah: ikhfa', 'Before the other 15 letters, hide the noon in the nose for two counts: أَنتُمْ'],
  ['Meem sakinah', 'Before ب hide it with ghunnah (تَرْمِيهِم بِحِجَارَةٍ). Before م merge it. Before the rest say it clearly.'],
  ['Ghunnah on mushaddad ن and م', 'A doubled noon or meem always gets a full two-count nasal sound: إِنَّ، ثُمَّ'],
  ['Qalqalah', 'ق ط ب ج د with sukoon bounce slightly: يَخْلُقْ، أَحَدْ. Strongest at the end of an ayah.'],
  ['Madd tabee\'i', 'The natural long vowel (ا و ي after their matching vowel) is two counts, never shorter.'],
  ['Madd muttasil', 'A long vowel followed by hamza in the same word is stretched 4 to 5 counts: جَاءَ، السَّمَاءِ'],
  ['Madd munfasil', 'A long vowel at the end of a word with hamza starting the next is 4 to 5 counts (Hafs): يَا أَيُّهَا'],
  ['Madd at the end of an ayah', 'Stopping on a word after a long vowel (الرَّحِيمْ) lets you stretch 2, 4 or 6 counts. Keep it the same throughout.'],
  ['Heavy and light letters', 'خ ص ض غ ط ق ظ are always heavy (full mouth). The rest are light. Don\'t make ك or س heavy.'],
  ['Laam of Allah', 'Heavy after fatha or damma (قَالَ اللَّهُ), light after kasra (بِسْمِ اللَّهِ).'],
  ['Raa: heavy or light', 'Raa with fatha or damma is heavy (رَبِّ). With kasra it is light (رِجَالٌ).'],
  ['Laam shamsiyyah', 'Before sun letters the ال laam is silent and the next letter doubles: الشَّمْسُ (ash-shams).'],
  ['ع and ح', 'ع is squeezed from the middle of the throat with voice; ح is breathy, with no voice. Don\'t turn either into ه.'],
  ['ذ ث ظ', 'The tongue tip touches the upper front teeth. ظ is the heavy one. Don\'t say ز or س instead.'],
  ['ض', 'The side of the tongue presses the upper molars. It is heavy, and different from د and ظ.'],
  ['Stopping', 'Stop at the end of a word on sukoon. Tanween with fatha becomes a long aa: عَلِيمًا → عَلِيمَا.'],
  ['Sakt (Hafs)', 'Four places have a tiny pause with no breath, like عِوَجَا ۜ قَيِّمًا (18:1-2).'],
];

const dayNo = () => Math.floor(Date.parse(todayKey()) / 864e5);
const state = (kind) => LS.get(`class:${kind}:${todayKey()}`, { done: [] });
const markStep = (kind, id) => LS.update(`class:${kind}:${todayKey()}`, { done: [] }, (s) => { if (!s.done.includes(id)) s.done.push(id); return s; });
const greet = () => { const hr = new Date().getHours(); return hr < 12 ? 'Sabah al-khayr' : hr < 17 ? 'Assalamu alaikum' : 'Masa\' al-khayr'; };

/** Steps for today's Qur'an class. Each: {id, title, say (teacher), href?, auto?: done-check, manual?: label, inline?: element}. */
async function quranSteps() {
  const meta = await loadMeta();
  const H = getH();
  if (!H.plan) return { intro: 'Before we begin, tell me what you want to memorize and how much a day. I\'ll plan every lesson after that.', steps: [
    { id: 'setup', title: 'Choose your memorization plan', say: 'Pick where to start (most students begin from Juz \'Amma or Al-Baqarah) and how much each day. Small and daily beats big and rare.', href: '#/hifz/setup', auto: () => !!getH().plan },
  ] };
  const ses = todaySession(H), rev = revisionToday(H, meta), st = stats(H);
  const weak = Object.values(mistakeLog()).filter((m) => (m.n || 0) >= 2).length;
  // Remember today's lesson so the final test points at it even after the session marks it learned.
  const lessonKey = `class:lesson:${todayKey()}`;
  if (ses.newItems.length && !LS.get(lessonKey, null)) LS.set(lessonKey, ses.newItems.slice());
  const lesson = LS.get(lessonKey, []) || [];
  const { s: ls, a: la } = lesson.length ? saOf(lesson[0]) : { s: 0, a: 0 };
  const steps = [];
  if (memorizedPages(H, meta).length) steps.push({ id: 'manzil', title: `Manzil: revise ${rev.pages.length} old page${rev.pages.length === 1 ? '' : 's'}`,
    say: 'We always start with old revision, while your mind is fresh. Recite each page from memory, then grade it honestly.', href: '#/hifz/revise', auto: () => revisionToday(getH(), meta).done });
  steps.push({ id: 'sabaq', title: ses.reviews.length ? `Sabqi + sabaq: ${ses.reviews.length} to revise, then the new lesson` : 'Sabaq: today\'s new lesson',
    say: 'First recite the recent ayahs I ask for. Then for the new lesson: listen to the qari three times, repeat ayah by ayah, then recite it without looking.',
    href: '#/hifz/session', auto: () => { const s = todaySession(getH()); return !s.newItems.length && !s.reviews.length; } });
  if (ls) steps.push({ id: 'test', title: 'Recite the new lesson to me in one go', say: 'Now recite the whole lesson from memory, start to finish, like you would to your teacher. I\'ll mark every word.', href: `#/recite/${ls}/${la}`, manual: 'I recited it' });
  const [tt, td] = TAJWEED[dayNo() % TAJWEED.length];
  steps.push({ id: 'tajweed', title: `Tajweed point: ${tt}`, say: 'One rule a day. Read it, then look for it in today\'s lesson.', inline: h('div', { class: 'cls-note' }, td), manual: 'Understood' });
  const intro = `${greet()}${profile().name ? ', ' + profile().name : ''}. You know ${st.memorized} ayah${st.memorized === 1 ? '' : 's'} so far${weak ? `, and ${weak} need extra care, so I'll bring them back` : ''}. Today we follow the madrasa order: old revision, recent revision, then the new lesson.`;
  return { intro, steps };
}

function arabicSteps() {
  const P = masriClassPlan();
  const steps = [];
  if (P.due) steps.push({ id: 'review', title: `Review: ${P.due} phrase${P.due === 1 ? '' : 's'} due`, say: 'Warm-up. Listen, then say each one out loud before you check. Getting it back from memory is what makes it stick.', href: '#/masri/today', auto: () => masriClassPlan().due === 0 });
  if (!P.unitDone && P.learnedToday < P.perDay) steps.push({ id: 'learn', title: `New phrases: ${P.unit.emoji} ${P.unit.title}`, say: `Today: "${P.unit.goal}". Listen first, then copy the voice exactly (shadowing).`, href: `#/masri/learn/${P.unit.id}`, auto: () => { const q = masriClassPlan(); return q.learnedToday >= q.perDay || q.unitDone || q.unit.id !== P.unit.id; } });
  steps.push({ id: 'dialog', title: `Dialogue: ${P.unit.title}`, say: 'Hear the phrases used in a real conversation. Play it, then read the replies out loud with the speakers.', href: `#/masri/dialog/${P.unit.id}`, manual: 'I listened and shadowed' });
  steps.push({ id: 'speak', title: 'Speaking practice with Ustaz Masri', say: 'Now use it. Reply out loud at least five times. I\'ll correct you gently. Mistakes are how you learn.', href: `#/masri/tutor/${P.scene}`, manual: 'I spoke with the tutor' });
  steps.push({ id: 'rule', title: `Sound like Cairo: ${P.rule.t}`, say: 'One change from Fusha a day.', inline: h('div', { class: 'cls-note' }, P.rule.d, h('div', { class: 'cls-ex' }, P.rule.ex.map(([ar, fr, en]) => h('span', null, h('b', { class: 'arabic' }, ar), ` ${fr} · ${en}`)))), manual: 'Got it' });
  const intro = `${greet()}${profile().name ? ', ' + profile().name : ''}. You're at ${P.level} level (${P.known} phrases). Today's lesson: ${P.unit.title}. I'll take you through it step by step. Just follow me.`;
  return { intro, steps };
}

export const CLASSES = {
  quran: { title: 'Qur\'an class', teacher: 'Your Qur\'an teacher', icon: 'book', build: quranSteps },
  arabic: { title: 'Arabic class', teacher: 'Ustaz Masri', icon: 'wave', build: async () => arabicSteps() },
};

/** Progress of a class today: {done, total, finished} */
export async function classProgress(kind) {
  const { steps } = await CLASSES[kind].build();
  const s = state(kind);
  const done = steps.filter((x) => s.done.includes(x.id) || (x.auto && x.auto())).length;
  return { done, total: steps.length, finished: steps.length > 0 && done === steps.length };
}

export default async function classPage(root, kind) {
  const C = CLASSES[kind] || CLASSES.quran;
  const page = h('div', { class: 'page cls' });
  root.append(page);
  LS.set('class:active', { kind, at: Date.now() });
  const off = onNative('resume', () => draw());
  const offB = bus.on('done', () => draw());
  await draw();

  async function draw() {
    const { intro, steps } = await C.build();
    const s = state(kind);
    const isDone = (x) => s.done.includes(x.id) || (x.auto && x.auto());
    steps.forEach((x) => { if (x.auto && x.auto() && !s.done.includes(x.id)) markStep(kind, x.id); });
    const cur = steps.find((x) => !isDone(x));
    const finished = !cur && steps.length;
    if (finished && !LS.get(`class:fin:${kind}:${todayKey()}`, false)) {
      LS.set(`class:fin:${kind}:${todayKey()}`, true);
      if (kind === 'arabic') LS.update('masri:log', {}, (l) => { l[todayKey()] = (l[todayKey()] || 0) + 1; return l; });
      celebrate(kind === 'quran' ? 'Class complete. May Allah make the Qur\'an the spring of your heart' : 'Class complete. Shatir! (Well done!)');
      LS.set('class:active', null);
    }
    const say = finished ? (kind === 'quran' ? 'That\'s today\'s class done. Recite today\'s lesson in your sunnah prayers so it stays. See you tomorrow, in sha Allah.' : 'Mumtaz! That\'s today\'s class. Try one phrase on someone today. See you tomorrow.') : cur.say;
    page.replaceChildren(
      header(C.title, { sub: new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }) }),
      h('section', { class: 'card cls-teacher' },
        h('div', { class: 'cls-av' }, icon(C.icon, 22)),
        h('div', { class: 'grow' },
          h('small', null, C.teacher),
          h('p', null, intro),
          h('p', { class: 'cls-say' }, say),
          h('button', { class: 'btn ghost sm cls-hear', onclick: () => native.speak?.(`${intro} ${say}`, { lang: 'en-GB', rate: 0.95 }) }, icon('play', 14), 'Hear it'))),
      h('div', { class: 'cls-steps' }, steps.map((x, k) => {
        const done = isDone(x), now = x === cur;
        return h('section', { class: 'card cls-step' + (done ? ' done' : '') + (now ? ' now' : '') },
          h('div', { class: 'cls-head' },
            h('span', { class: 'cls-num' }, done ? icon('check', 15) : String(k + 1)),
            h('b', { class: 'grow' }, x.title)),
          now ? [
            x.inline || null,
            h('div', { class: 'cls-acts' },
              x.href ? h('a', { class: 'btn primary', href: x.href, onclick: () => haptic(10) }, icon('play', 16), 'Start') : null,
              x.manual ? h('button', { class: 'btn ' + (x.href ? 'ghost' : 'primary'), onclick: () => { markStep(kind, x.id); toast('Next step'); draw(); scrollTo({ top: 0, behavior: 'smooth' }); } }, icon('check', 16), x.manual) : null),
          ] : null);
      })),
      finished ? h('a', { class: 'btn ghost block', href: kind === 'quran' ? '#/class/arabic' : '#/class/quran' }, kind === 'quran' ? 'Go to Arabic class' : 'Go to Qur\'an class') : null);
  }
  return () => { off?.(); offB?.(); };
}

/** "Classes" overview: today's timetable. */
export async function schoolPage(root) {
  const page = h('div', { class: 'page cls' });
  root.append(page);
  const rows = [];
  for (const [k, C] of Object.entries(CLASSES)) {
    const p = await classProgress(k);
    rows.push(h('a', { class: 'card cls-row', href: `#/class/${k}` },
      h('div', { class: 'cls-av' }, icon(C.icon, 22)),
      h('div', { class: 'grow' }, h('b', null, C.title), h('small', null, p.finished ? 'Done today ✓' : `${p.done} of ${p.total} steps · ${k === 'quran' ? 'best after Fajr' : 'any time, best after Asr'}`)),
      icon('right', 18, 'chev')));
  }
  page.append(header('Classes', { sub: 'Your daily madrasa' }),
    h('p', { class: 'lead' }, 'Two short classes a day. Your teachers choose the lesson and the order; you just follow along.'),
    ...rows);
}

/** Small "back to class" bar on other pages while a class is in progress. */
export function classReturnBar(path) {
  const a = LS.get('class:active', null);
  if (!a || Date.now() - a.at > 3 * 3600e3 || path.startsWith('/class') || path === '/classes') return null;
  // Only on the pages a class step sends you to, not everywhere else in the app.
  const lesson = { quran: ['/hifz', '/recite', '/quran'], arabic: ['/masri'] }[a.kind] || [];
  if (!lesson.some((p) => path.startsWith(p))) return null;
  return h('a', { class: 'cls-return', href: `#/class/${a.kind}` }, icon('left', 14), `Back to ${CLASSES[a.kind]?.title || 'class'}`);
}
