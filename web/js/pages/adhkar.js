import { h, icon, toast, haptic, header, celebrate, segmented } from '../ui.js';
import { native } from '../bridge.js';
import { todayKey, LS, bus } from '../store.js';
import { CATEGORIES, ADHKAR } from '../adhkar-data.js';

// "Essential" set: the core morning/evening adhkar (~3 minutes) so it's easy to never skip.
const CORE = { morning: [0, 1, 2, 3, 4, 6, 10, 11], evening: [0, 1, 2, 3, 4, 6, 10, 11] };
const modeOf = (cat) => (CORE[cat] ? LS.get('adhkar:mode', 'short') : 'full');
const listOf = (cat) => { const full = ADHKAR[cat]; const idx = modeOf(cat) === 'short' ? CORE[cat] : full.map((_, i) => i); return idx.map((i) => ({ ...full[i], _i: i })); };
import { loadText, loadMeta, arNum } from '../quran-data.js';

export default function adhkarHome(root) {
  const tk = todayKey();
  const done = native.getDone(tk, 1)[tk] || {};
  const prog = LS.get('adhkar:' + tk, {});
  const hr = new Date().getHours();
  const suggested = hr >= 3 && hr < 12 ? 'morning' : hr >= 15 && hr < 21 ? 'evening' : hr >= 21 || hr < 3 ? 'sleep' : 'salah';
  const total = LS.get('tasbih:total:' + tk, 0);

  root.append(h('div', { class: 'page' },
    header('Adhkar', { back: false }),
    h('p', { class: 'lead' }, 'Remember Me; I will remember you. — 2:152'),
    h('div', { class: 'cat-grid' }, CATEGORIES.map((c) => {
      const list = listOf(c.id);
      const p = prog[c.id] ? list.filter((x) => (prog[c.id][x._i] || 0) >= x.n).length : 0;
      const isDone = c.habit ? !!done[c.habit] : p >= list.length;
      return h('a', { class: `cat tint-${c.tint}` + (c.id === suggested ? ' suggested' : '') + (isDone ? ' done' : ''), href: `#/adhkar/${c.id}` },
        h('div', { class: 'cat-ic' }, icon(c.icon, 22)),
        c.id === suggested && !isDone ? h('span', { class: 'cat-tag' }, 'Now') : null,
        isDone ? h('span', { class: 'cat-tag ok' }, icon('check', 12), 'Done') : null,
        h('b', null, c.title), h('div', { class: 'arabic cat-ar' }, c.ar), h('small', null, `${list.length} adhkar${CORE[c.id] ? (modeOf(c.id) === 'short' ? ' · ~3 min' : ' · full') : ''} · ${c.when}`));
    })),
    h('a', { class: 'card tasbih-cta', href: '#/memorize' },
      h('div', { class: 'cat-ic' }, icon('brain', 24)),
      h('div', { class: 'grow' }, h('b', null, 'Learn adhkar by heart'), h('small', { class: 'muted' }, 'Say them from memory — the app listens and checks')),
      icon('right', 20, 'chev')),
    h('a', { class: 'card tasbih-cta', href: '#/tasbih' },
      h('div', { class: 'cat-ic' }, icon('beads', 24)),
      h('div', { class: 'grow' }, h('b', null, 'Tasbih counter'), h('small', { class: 'muted' }, `${total} dhikr today`)),
      icon('right', 20, 'chev')),
  ));
}

export async function adhkarSession(root, cat) {
  const c = CATEGORIES.find((x) => x.id === cat);
  if (!c) { location.replace('#/adhkar'); return; }
  const list = listOf(cat);
  const needsQuran = list.some((x) => x.q || x.surah);
  const [uth, meta] = needsQuran ? await Promise.all([loadText('quran-uthmani'), loadMeta()]) : [null, null];
  const tk = todayKey();
  const store = LS.get('adhkar:' + tk, {});
  const prog = store[cat] || {};
  const counts = list.map((x) => prog[x._i] || 0);
  let finishedOnce = list.every((x, i) => counts[i] >= x.n);

  const bar = h('div', { class: 'ses-progress' }, h('i'));
  const countTxt = h('small');
  const cards = list.map((item, i) => {
    let arabic;
    if (item.q) {
      const [s, a1, a2] = item.q;
      const parts = [];
      for (let a = a1; a <= a2; a++) parts.push(uth[s - 1][a - 1] + ' ۝' + arNum(a));
      arabic = parts.join(' ');
    } else if (item.surah) {
      arabic = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\n' + uth[item.surah - 1].map((t, k) => t + ' ۝' + arNum(k + 1)).join(' ');
    } else arabic = item.ar;

    const cnt = h('div', { class: 'dk-count' });
    const card = h('article', { class: 'dk' },
      h('div', { class: 'dk-top' }, h('span', { class: 'dk-num' }, i + 1), item.title ? h('b', null, item.title) : h('span'), cnt),
      item.link ? null : h('div', { class: 'dk-ar arabic', dir: 'rtl' }, arabic),
      h('p', { class: 'dk-en' }, item.en),
      item.virtue ? h('p', { class: 'dk-virtue' }, icon('sparkle', 14), item.virtue) : null,
      h('div', { class: 'dk-foot' }, h('small', { class: 'muted' }, item.ref),
        item.link ? h('a', { class: 'btn primary sm', href: item.link, onclick: (e) => e.stopPropagation() }, 'Open') : null),
      h('div', { class: 'dk-tap' }, item.n > 1 ? 'Tap to count' : 'Tap when done'));
    const paint = () => {
      const c2 = counts[i];
      cnt.replaceChildren(c2 >= item.n ? icon('check', 16) : `${c2}/${item.n}`);
      card.classList.toggle('complete', c2 >= item.n);
      card.style.setProperty('--fill', Math.min(1, c2 / item.n));
    };
    card.onclick = () => {
      if (counts[i] >= item.n) return;
      counts[i]++;
      haptic(counts[i] >= item.n ? 25 : 8);
      prog[item._i] = counts[i];
      store[cat] = prog;
      LS.set('adhkar:' + tk, store);
      paint();
      update();
      if (counts[i] >= item.n) {
        const nxt = cards.find((cd, k) => k > i && counts[k] < list[k].n);
        if (nxt) setTimeout(() => nxt.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
      }
    };
    paint();
    return card;
  });

  function update() {
    const doneN = list.filter((x, i) => counts[i] >= x.n).length;
    bar.firstChild.style.width = (doneN / list.length) * 100 + '%';
    countTxt.textContent = `${doneN} of ${list.length}`;
    if (doneN === list.length && !finishedOnce) {
      finishedOnce = true;
      if (c.habit) native.setDone(tk, c.habit, true);
      celebrate(`${c.title} adhkar complete — may Allah protect you`);
    }
  }
  update();

  root.append(h('div', { class: 'page adhkar-page' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', onclick: () => history.back() }, icon('left')),
      h('div', { class: 'topbar-title' }, h('div', null, c.title + ' adhkar'), countTxt),
      h('button', {
        class: 'icon-btn', title: 'Reset', onclick: () => {
          counts.fill(0); store[cat] = {}; LS.set('adhkar:' + tk, store); finishedOnce = false;
          if (c.habit) native.setDone(tk, c.habit, false);
          cards.forEach((cd, i) => { cd.classList.remove('complete'); cd.style.setProperty('--fill', 0); cd.querySelector('.dk-count').textContent = `0/${list[i].n}`; });
          update(); toast('Reset');
        },
      }, icon('refresh', 20))),
    bar,
    h('div', { class: 'arabic page-ar' }, c.ar),
    CORE[cat] ? h('div', { class: 'adhkar-mode' }, segmented([['short', 'Essential · ~3 min'], ['full', `Complete · ${ADHKAR[cat].length}`]], modeOf(cat), (v) => { LS.set('adhkar:mode', v); bus.emit('rerender'); })) : null,
    cards,
    h('button', {
      class: 'btn primary block', onclick: () => {
        list.forEach((x, i) => { counts[i] = x.n; prog[x._i] = x.n; });
        store[cat] = prog; LS.set('adhkar:' + tk, store);
        cards.forEach((cd) => { cd.classList.add('complete'); cd.style.setProperty('--fill', 1); cd.querySelector('.dk-count').replaceChildren(icon('check', 16)); });
        update();
      },
    }, icon('check', 18), 'I\'ve read them all')));
}

const PRESETS = [
  ['سُبْحَانَ اللَّهِ', 'SubhanAllah', 33],
  ['الْحَمْدُ لِلَّهِ', 'Alhamdulillah', 33],
  ['اللَّهُ أَكْبَرُ', 'Allahu Akbar', 34],
  ['لَا إِلَٰهَ إِلَّا اللَّهُ', 'La ilaha illallah', 100],
  ['أَسْتَغْفِرُ اللَّهَ', 'Astaghfirullah', 100],
  ['سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', 'SubhanAllahi wa bihamdihi', 100],
  ['اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ', 'Salawat', 100],
  ['لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', 'La hawla wa la quwwata illa billah', 100],
];

export function tasbih(root) {
  const tk = todayKey();
  let st = LS.get('tasbih', { p: 0, count: 0 });
  let total = LS.get('tasbih:total:' + tk, 0);
  const ar = h('div', { class: 'tb-ar arabic' });
  const tr = h('small', { class: 'muted' });
  const num = h('div', { class: 'tb-num' });
  const of = h('small', { class: 'muted' });
  const tot = h('small', { class: 'muted' });
  const R = 120, C = 2 * Math.PI * R;
  const ringEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ringEl.setAttribute('viewBox', '0 0 280 280');
  ringEl.classList.add('tb-ring');
  ringEl.innerHTML = `<circle cx="140" cy="140" r="${R}" fill="none" stroke="var(--ring-bg)" stroke-width="10"/><circle class="tb-arc" cx="140" cy="140" r="${R}" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 140 140)"/>`;

  function paint() {
    const [a, t, n] = PRESETS[st.p];
    ar.textContent = a; tr.textContent = t; num.textContent = st.count; of.textContent = `of ${n}`; tot.textContent = `${total} today`;
    ringEl.querySelector('.tb-arc').setAttribute('stroke-dashoffset', C * (1 - Math.min(1, st.count / n)));
    chips.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === st.p));
  }
  const tap = () => {
    const n = PRESETS[st.p][2];
    st.count++; total++;
    if (st.count >= n) {
      haptic(60);
      toast(`${PRESETS[st.p][1]} × ${n} ✓`);
      st.count = 0;
      if (st.p < 2) st.p++; // SubhanAllah → Alhamdulillah → Allahu Akbar
    } else haptic(10);
    LS.set('tasbih', st);
    LS.set('tasbih:total:' + tk, total);
    paint();
  };
  const chips = h('div', { class: 'chips scroll-x' }, PRESETS.map(([, t], i) => h('button', { class: 'chip', onclick: (e) => { e.stopPropagation(); st = { p: i, count: 0 }; LS.set('tasbih', st); haptic(8); paint(); } }, t)));
  const pad = h('button', { class: 'tb-pad', onclick: tap }, ringEl, h('div', { class: 'tb-center' }, num, of));
  root.append(h('div', { class: 'page tasbih' },
    header('Tasbih', { right: h('button', { class: 'icon-btn', onclick: () => { st.count = 0; LS.set('tasbih', st); paint(); } }, icon('refresh', 20)) }),
    chips, h('div', { class: 'tb-text' }, ar, tr), pad, tot,
    h('p', { class: 'hint' }, 'Tap anywhere on the circle. Volume keys are not used.')));
  paint();
}
