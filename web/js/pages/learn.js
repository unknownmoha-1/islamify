// Learn: the essentials, step by step (wudu, salah, ghusl) + 40 Hadith an-Nawawi.
import { h, icon, header } from '../ui.js';
import { LS } from '../store.js';

const SCHOOLS = 'Details differ slightly between the four schools (e.g. Maliki: hands at the sides; Hanafi/Shafi\'i/Hanbali: right hand over left). Follow what you were taught by a trusted teacher.';

const TOPICS = {
  wudu: {
    title: 'Wudu (ablution)', icon: 'hand', tint: 'blue', sub: 'Step by step, as the Prophet ﷺ did it',
    intro: 'Wudu is required for salah, touching the mushaf and tawaf. "Allah does not accept a prayer without purification." (Muslim 224)',
    steps: [
      ['Intention', 'Intend in your heart to make wudu for Allah. It is not said aloud.'],
      ['Bismillah', 'Say "Bismillah".', 'بِسْمِ اللَّهِ'],
      ['Hands ×3', 'Wash both hands up to the wrists, three times, between the fingers too.'],
      ['Mouth ×3', 'Rinse the mouth three times.'],
      ['Nose ×3', 'Sniff water into the nose and blow it out, three times.'],
      ['Face ×3', 'Wash the whole face — hairline to chin, ear to ear — three times.'],
      ['Arms ×3', 'Wash the right arm up to and including the elbow three times, then the left.'],
      ['Head', 'Wipe the head once with wet hands: from front to back, then back to front.'],
      ['Ears', 'Wipe inside the ears with the index fingers and behind them with the thumbs.'],
      ['Feet ×3', 'Wash the right foot up to and including the ankle three times, between the toes, then the left.'],
      ['Du\'a after', 'Whoever says this, the eight gates of Paradise are opened for him (Muslim 234).', 'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ'],
    ],
    notes: ['Breaks wudu: using the toilet, passing wind, deep sleep, losing consciousness. Scholars differ on some other things (e.g. touching the private parts) — ask your teacher.', 'Based on the hadith of \'Uthman (Bukhari 159, Muslim 226).'],
  },
  salah: {
    title: 'How to pray (salah)', icon: 'mosque', tint: 'green', sub: 'Each position and what to say',
    intro: 'Pray as you have seen me praying. (Bukhari 631)',
    steps: [
      ['Face the Qibla & intend', 'Stand facing the Qibla with the intention in your heart for the specific prayer (e.g. 2 rak\'ahs of Fajr).'],
      ['Takbir', 'Raise your hands to the shoulders/ears and say:', 'اللَّهُ أَكْبَرُ'],
      ['Opening du\'a (sunnah)', 'Recited quietly (Abu Dawud 775). Not done in the Maliki school for obligatory prayers.', 'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، وَتَبَارَكَ اسْمُكَ، وَتَعَالَىٰ جَدُّكَ، وَلَا إِلَٰهَ غَيْرُكَ'],
      ['Al-Fatiha', 'Seek refuge, then recite Al-Fatiha — in every rak\'ah. "There is no prayer for one who does not recite the Opening of the Book." (Bukhari 756)', 'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ', '#/quran/1'],
      ['A surah', 'In the first two rak\'ahs, recite another surah or some ayahs after Al-Fatiha (e.g. Al-Ikhlas).', null, '#/quran/112'],
      ['Ruku\'', 'Say Allahu akbar, bow with your back straight and hands on the knees, and say three times (Muslim 772):', 'سُبْحَانَ رَبِّيَ الْعَظِيمِ'],
      ['Rising', 'Rise saying, then when standing straight (Bukhari 796):', 'سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ — رَبَّنَا وَلَكَ الْحَمْدُ'],
      ['Sujud', 'Say Allahu akbar and prostrate on seven bones — forehead with nose, both hands, both knees, toes — and say three times (Muslim 772):', 'سُبْحَانَ رَبِّيَ الْأَعْلَىٰ'],
      ['Sitting', 'Sit up saying Allahu akbar, and say (Abu Dawud 874):', 'رَبِّ اغْفِرْ لِي، رَبِّ اغْفِرْ لِي'],
      ['Second sujud', 'Prostrate again in the same way. This completes one rak\'ah. Stand up for the next.'],
      ['Tashahhud', 'After every second rak\'ah, sit and recite (Bukhari 831):', 'التَّحِيَّاتُ لِلَّهِ وَالصَّلَوَاتُ وَالطَّيِّبَاتُ، السَّلَامُ عَلَيْكَ أَيُّهَا النَّبِيُّ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ، السَّلَامُ عَلَيْنَا وَعَلَىٰ عِبَادِ اللَّهِ الصَّالِحِينَ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ، وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ'],
      ['Salawat', 'In the final sitting, send blessings on the Prophet ﷺ (Bukhari 3370):', 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ'],
      ['Salam', 'Turn your head to the right, then to the left, saying:', 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ'],
    ],
    notes: [SCHOOLS, 'After the prayer, do the After-Salah adhkar in the Adhkar tab.'],
  },
  ghusl: {
    title: 'Ghusl (full bath)', icon: 'refresh', tint: 'violet', sub: 'When it\'s needed and how',
    intro: 'Ghusl is required after major impurity (janabah), after menstruation/post-natal bleeding ends, and is sunnah for Jumu\'ah and the two Eids.',
    steps: [
      ['Intention', 'Intend in your heart to remove the major impurity (or for the sunnah ghusl).'],
      ['Bismillah & hands', 'Say Bismillah and wash your hands three times.'],
      ['Private parts', 'Wash the private parts with the left hand and clean any impurity.'],
      ['Wudu', 'Make a complete wudu (you may delay washing the feet to the end).'],
      ['Head ×3', 'Pour water over the head three times, rubbing it into the roots of the hair.'],
      ['Whole body', 'Pour water over the whole body, starting with the right side then the left, making sure water reaches everywhere.'],
    ],
    notes: ['Based on the hadith of \'A\'ishah and Maymunah (Bukhari 248, 249).', SCHOOLS],
  },
  rakah: {
    title: 'Rak\'ahs of each prayer', icon: 'grid', tint: 'gold', sub: 'Fard and the regular sunnah',
    table: [['Fajr', '2 sunnah before', '2', '—'], ['Dhuhr', '4 (or 2) before', '4', '2 after'], ['Jumu\'ah', 'pray as you can', '2', '2–4 after'], ['Asr', '—', '4', '—'], ['Maghrib', '—', '3', '2 after'], ['Isha', '—', '4', '2 after + witr']],
    notes: ['The 12 regular sunnah rak\'ahs: "Whoever prays twelve rak\'ahs in a day and night, a house will be built for him in Paradise." (Muslim 728)', 'Witr is an odd number (1, 3, 5…) prayed after Isha and before Fajr.'],
  },
};

export default function learnHome(root) {
  const tile = (id) => { const t = TOPICS[id]; return h('a', { class: `cat tint-${t.tint}`, href: '#/learn/' + id }, h('div', { class: 'cat-ic' }, icon(t.icon, 22)), h('b', null, t.title), h('small', null, t.sub)); };
  const read = LS.get('nawawi:read', []);
  root.append(h('div', { class: 'page' },
    header('Learn'),
    h('p', { class: 'lead' }, 'The essentials of your deen — clear, step by step, with sources.'),
    h('div', { class: 'cat-grid' }, Object.keys(TOPICS).map(tile)),
    h('a', { class: 'card nawawi-cta', href: '#/learn/nawawi' },
      h('div', { class: 'cat-ic' }, icon('book', 24)),
      h('div', { class: 'grow' }, h('b', null, '40 Hadith an-Nawawi'), h('small', { class: 'muted' }, `The foundations of Islam · ${read.length}/42 read`)),
      icon('right', 20, 'chev')),
    h('a', { class: 'card ask-cta', href: '#/ask' }, h('div', { class: 'ask-ic' }, icon('sparkle', 22)), h('div', { class: 'grow' }, h('b', null, 'Have a question?'), h('small', null, 'Ask Islamify — answers with sources')), icon('right', 18, 'chev'))));
}

export async function learnTopic(root, id) {
  if (id === 'nawawi' || id.startsWith('nawawi-')) return nawawi(root, id);
  const t = TOPICS[id];
  if (!t) { location.replace('#/learn'); return; }
  root.append(h('div', { class: 'page' },
    header(t.title),
    t.intro ? h('p', { class: 'lead' }, t.intro) : null,
    t.steps ? h('ol', { class: 'learn-steps' }, t.steps.map(([title, text, ar, link], i) => h('li', { class: 'ls' },
      h('span', { class: 'ls-n' }, i + 1),
      h('div', { class: 'grow' }, h('b', null, title), h('p', null, text), ar ? h('div', { class: 'ls-ar arabic', dir: 'rtl' }, ar) : null, link ? h('a', { class: 'link', href: link }, 'Open in Qur\'an →') : null)))) : null,
    t.table ? h('section', { class: 'card' }, h('table', { class: 'rk-table' },
      h('thead', null, h('tr', null, ['Prayer', 'Sunnah before', 'Fard', 'Sunnah after'].map((x) => h('th', null, x)))),
      h('tbody', null, t.table.map((r) => h('tr', null, r.map((c, i) => (i === 2 ? h('td', null, h('b', null, c)) : h('td', null, c)))))))) : null,
    (t.notes || []).map((n) => h('p', { class: 'note' }, icon('info', 14), n))));
}

async function nawawi(root, id) {
  const list = await (await fetch('data/nawawi.json')).json();
  const read = new Set(LS.get('nawawi:read', []));
  if (id === 'nawawi') {
    root.append(h('div', { class: 'page' },
      header('40 Hadith an-Nawawi', { sub: `${read.size}/42 read` }),
      h('p', { class: 'lead' }, 'Imam an-Nawawi\'s collection of the core hadith every Muslim should know. Read one a day.'),
      h('div', { class: 'menu' }, list.map((x) => h('a', { class: 'menu-item', href: '#/learn/nawawi-' + x.n },
        h('span', { class: 'snum sm' + (read.has(x.n) ? ' done' : '') }, x.n),
        h('span', { class: 'grow' }, h('b', null, firstLine(x.en)), h('small', null, read.has(x.n) ? 'Read ✓' : '')),
        icon('right', 18, 'chev'))))));
    return;
  }
  const n = Number(id.split('-')[1]);
  const x = list.find((y) => y.n === n);
  if (!x) { location.replace('#/learn/nawawi'); return; }
  read.add(n); LS.set('nawawi:read', [...read]);
  root.append(h('div', { class: 'page' },
    header(`Hadith ${n}`, { sub: '40 Hadith an-Nawawi' }),
    h('section', { class: 'card' }, h('div', { class: 'hadith-ar arabic', dir: 'rtl' }, x.ar)),
    h('section', { class: 'card' }, h('p', { class: 'hadith-en' }, x.en)),
    h('div', { class: 'reader-nav' },
      n > 1 ? h('a', { class: 'btn ghost sm', href: '#/learn/nawawi-' + (n - 1) }, icon('left', 16), `Hadith ${n - 1}`) : h('span'),
      n < list.length ? h('a', { class: 'btn ghost sm', href: '#/learn/nawawi-' + (n + 1) }, `Hadith ${n + 1}`, icon('right', 16)) : h('span')),
    h('a', { class: 'btn ghost block', href: '#/ask' }, icon('sparkle', 16), 'Ask about this hadith')));
}

function firstLine(t) {
  const m = t.match(/[“"]([^”"]{10,80})/);
  return m ? m[1].replace(/\s+\S*$/, '') + '…' : t.slice(0, 60) + '…';
}
