// Memorize adhkar & hadith by heart — same voice checker as hifz, with spaced review.
import { h, icon, toast, haptic, header, celebrate, emptyState, ring, segmented } from '../ui.js';
import { native } from '../bridge.js';
import { LS, todayKey, addDays } from '../store.js';
import { ADHKAR, CATEGORIES } from '../adhkar-data.js';
import { reciteView } from '../recite.js';

const STORE = 'mem';
const getM = () => LS.get(STORE, {});
const saveM = (m) => LS.set(STORE, m);

let nawawi = null;
async function loadNawawi() {
  if (!nawawi) nawawi = await fetch('data/nawawi.json').then((r) => r.json());
  return nawawi;
}

/** The Prophet's ﷺ words from a narration: text inside the quotes, else after "said:". */
function matnOf(ar) {
  const q = /["“«]([^"”»]{12,})["”»]/.exec(ar);
  let t = q ? q[1] : ar.replace(/^.*?(?:صلى الله عليه و ?سلم|ﷺ)\s*(?:قَالَ|يَقُولُ)?\s*:?/, '');
  t = t.split(/\s(?:رَوَاهُ|رواه|حَدِيثٌ\s+حَسَنٌ|حديث حسن)\s/)[0];
  return t.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
}
const wc = (t) => t.split(/\s+/).filter(Boolean).length;
function splitParts(t, max = 28) {
  const words = t.split(/\s+/);
  if (words.length <= max + 8) return [t];
  const parts = [], n = Math.ceil(words.length / max), size = Math.ceil(words.length / n);
  for (let i = 0; i < words.length; i += size) parts.push(words.slice(i, i + size).join(' '));
  return parts;
}

/** All memorization cards, by deck. */
async function decks() {
  const adhkar = [];
  for (const c of CATEGORIES) {
    (ADHKAR[c.id] || []).forEach((it, i) => {
      if (!it.ar || wc(it.ar) > 70) return; // Qur'an items live in Hifz; very long ones are skipped
      if (c.id === 'evening' && ADHKAR.morning.some((m) => m.ar === it.ar)) return; // same text as a morning dhikr
      adhkar.push({ id: `a:${c.id}:${i}`, title: it.title || `${c.title} · ${i + 1}`, cat: c.title, ar: it.ar, en: it.en, ref: it.ref });
    });
  }
  const hadith = [];
  (await loadNawawi()).forEach((x) => {
    const parts = splitParts(matnOf(x.ar));
    parts.forEach((p, k) => hadith.push({ id: `h:${x.n}:${k}`, title: `Hadith ${x.n}${parts.length > 1 ? ` · part ${k + 1}/${parts.length}` : ''}`, cat: '40 Hadith', ar: p, en: k === 0 ? x.en.slice(0, 260) + (x.en.length > 260 ? '…' : '') : '', ref: 'An-Nawawi\'s 40 Hadith', n: x.n }));
  });
  return {
    adhkar: { id: 'adhkar', title: 'Adhkar & duas', sub: 'Morning, evening, after salah, sleep, daily', ic: 'beads', cards: adhkar },
    hadith: { id: 'hadith', title: '40 Hadith an-Nawawi', sub: 'The Prophet\'s ﷺ words, part by part', ic: 'book', cards: hadith },
  };
}

function grade(m, id, q) {
  const today = todayKey();
  const it = m[id] || { iv: 1, ef: 2.4, reps: 0, lapses: 0, added: today };
  if (q === 0) { it.lapses++; it.ef = Math.max(1.3, it.ef - 0.2); it.iv = 1; }
  else if (q === 1) { it.ef = Math.max(1.3, it.ef - 0.15); it.iv = Math.max(1, Math.round(it.iv * 1.2)); }
  else if (q === 2) { it.iv = it.iv <= 1 ? 3 : Math.round(it.iv * it.ef); }
  else { it.ef = Math.min(3, it.ef + 0.15); it.iv = Math.round(Math.max(4, it.iv * it.ef * 1.3)); }
  it.iv = Math.min(it.iv, 180); it.reps++; it.due = addDays(today, it.iv); it.last = today;
  m[id] = it; saveM(m);
  LS.update('mem:log', {}, (l) => { l[today] = (l[today] || 0) + 1; return l; });
}

function plan(deck, m) {
  const today = todayKey();
  const due = deck.cards.filter((c) => m[c.id] && m[c.id].due <= today && m[c.id].last !== today);
  const perDay = LS.get('mem:new:' + deck.id, 1);
  const learnedToday = deck.cards.filter((c) => m[c.id]?.added === today).length;
  const fresh = deck.cards.filter((c) => !m[c.id]).slice(0, Math.max(0, perDay - learnedToday));
  return { due, fresh, learned: deck.cards.filter((c) => m[c.id]).length };
}

export default async function memorizeHome(root) {
  const D = await decks();
  const page = h('div', { class: 'page' });
  root.append(page);
  draw();
  function draw() {
    const m = getM();
    const streak = (() => { const l = LS.get('mem:log', {}); let n = 0; for (let k = todayKey(), first = true; ; k = addDays(k, -1), first = false) { if (l[k]) n++; else if (!first) break; if (n > 999) break; } return n; })();
    page.replaceChildren(
      header('Memorize', { sub: 'Adhkar, duas and hadith — by heart' }),
      h('a', { class: 'card mem-hifz', href: '#/hifz' }, h('div', { class: 'cat-ic' }, icon('book', 22)), h('div', { class: 'grow' }, h('b', null, 'Qur\'an (Hifz)'), h('small', { class: 'muted' }, 'Your page-by-page Qur\'an plan')), icon('right', 18, 'chev')),
      ...Object.values(D).map((deck) => {
        const p = plan(deck, m);
        const pct = deck.cards.length ? p.learned / deck.cards.length : 0;
        const perDay = LS.get('mem:new:' + deck.id, 1);
        return h('section', { class: 'card mem-deck' },
          h('div', { class: 'mem-top' },
            h('div', { class: 'ring-wrap' }, ring(pct, 64, 6), h('div', { class: 'rw-c' }, h('b', null, p.learned), h('small', null, 'of ' + deck.cards.length))),
            h('div', { class: 'grow' }, h('h2', null, deck.title), h('small', { class: 'muted' }, deck.sub))),
          h('div', { class: 'ses-stats' },
            h('div', null, h('b', null, p.fresh.length), h('small', null, 'new today')),
            h('div', null, h('b', null, p.due.length), h('small', null, 'to review'))),
          h('div', { class: 'mem-new' }, h('small', { class: 'muted' }, 'New per day'),
            segmented([[1, '1'], [2, '2'], [3, '3']], perDay, (v) => { LS.set('mem:new:' + deck.id, v); draw(); })),
          p.fresh.length || p.due.length
            ? h('a', { class: 'btn primary block', href: `#/memorize/${deck.id}/today` }, icon('play', 16), 'Start')
            : h('p', { class: 'muted center' }, 'All done for today ✓'),
          h('details', { class: 'mem-list' }, h('summary', null, 'Browse all'),
            deck.cards.map((c) => h('a', { class: 'mem-row', href: `#/memorize/${deck.id}/${encodeURIComponent(c.id).replace(/%3A/g, '-')}` },
              h('span', { class: 'mem-dot' + (m[c.id] ? (m[c.id].iv >= 21 ? ' strong' : ' on') : '') }),
              h('span', { class: 'grow' }, h('b', null, c.title), h('small', { class: 'arabic muted' }, c.ar.split(/\s+/).slice(0, 6).join(' ') + '…')),
              icon('right', 16, 'chev')))));
      }),
      h('p', { class: 'muted xs center' }, streak ? `🔥 ${streak} day memorizing streak` : 'Memorize one dhikr a day — in a month you\'ll know 30 by heart.'));
  }
}

export async function memorizeSession(root, deckId, which) {
  const D = await decks();
  const deck = D[deckId];
  const page = h('div', { class: 'page session' });
  root.append(page);
  if (!deck) { page.append(header('Memorize'), emptyState('info', 'Not found', '', null)); return; }
  const m = getM();
  let steps;
  if (which === 'today') {
    const p = plan(deck, m);
    steps = [...p.due.map((c) => ({ c, type: 'review' })), ...p.fresh.map((c) => ({ c, type: 'new' }))];
  } else {
    const id = decodeURIComponent(which.replace(/-/g, '%3A'));
    const c = deck.cards.find((x) => x.id === id);
    steps = c ? [{ c, type: m[c.id] ? 'review' : 'new' }] : [];
  }
  if (!steps.length) { page.append(header(deck.title), emptyState('check', 'All done for today', 'Come back tomorrow for your reviews.', h('a', { class: 'btn primary', href: '#/memorize' }, 'Back'))); return; }

  let idx = 0, view = null, done = 0;
  const progress = h('div', { class: 'ses-progress' }, h('i'));
  const stage = h('div', { class: 'stage' });
  page.append(h('header', { class: 'topbar' },
    h('button', { class: 'icon-btn', onclick: () => history.back() }, icon('x')),
    h('div', { class: 'topbar-title' }, h('div', null, deck.title), h('small', { class: 'step-count' })),
    h('span', { class: 'icon-btn ghost' })), progress, stage);

  async function show(phase) {
    view?.cleanup?.();
    if (idx >= steps.length) return finish();
    progress.firstChild.style.width = (idx / steps.length) * 100 + '%';
    page.querySelector('.step-count').textContent = `${idx + 1} of ${steps.length}`;
    const { c, type } = steps[idx];
    phase = phase || (type === 'new' ? 'read' : 'memory');
    const box = h('div', { class: 'grade hidden' });
    view = await reciteView([], {
      items: [{ text: c.ar, label: c.title }],
      hidden: phase === 'memory',
      onComplete: (r) => {
        if (phase === 'read') {
          box.replaceChildren(h('div', { class: 'result' }, h('b', null, Math.round(r.accuracy * 100) + '%'), h('small', null, 'Now say it without looking.')),
            h('div', { class: 'btn-row' }, h('button', { class: 'btn ghost', onclick: () => show('read') }, 'Again'), h('button', { class: 'btn primary', onclick: () => show('memory') }, 'From memory', icon('right', 16))));
        } else {
          const rec = r.accuracy >= 0.97 && !r.mistakes ? 3 : r.accuracy >= 0.85 && r.mistakes <= 2 ? 2 : r.accuracy >= 0.6 ? 1 : 0;
          box.replaceChildren(
            h('div', { class: 'result' }, h('b', null, Math.round(r.accuracy * 100) + '%'), h('small', null, `${r.mistakes} mistake${r.mistakes === 1 ? '' : 's'}`)),
            h('div', { class: 'grade-btns' }, ['Again', 'Hard', 'Good', 'Easy'].map((l, q) => h('button', {
              class: 'gbtn g' + q + (q === rec ? ' rec' : ''), onclick: () => { grade(getM(), c.id, q); done++; haptic(15); idx++; show(); },
            }, l))));
        }
        box.classList.remove('hidden');
      },
    });
    stage.replaceChildren(
      h('div', { class: 'step-head' }, h('span', { class: 'badge ' + (type === 'new' ? 'new' : 'review') }, type === 'new' ? (phase === 'read' ? 'New · read along' : 'New · from memory') : 'Review'), h('b', null, c.title), h('small', { class: 'muted' }, c.cat + (c.ref ? ' · ' + c.ref : ''))),
      c.en && phase === 'read' ? h('p', { class: 'study-en' }, c.en) : null,
      view, box);
  }
  function finish() {
    progress.firstChild.style.width = '100%';
    celebrate('Memorized — may Allah make it a light for you');
    stage.replaceChildren(h('div', { class: 'finish' }, h('div', { class: 'big-ic gold' }, icon('star', 40)), h('h2', null, 'Done for today'),
      h('p', { class: 'muted' }, `${done} practiced`), h('a', { class: 'btn primary block', href: '#/memorize' }, 'Back to Memorize')));
  }
  await show();
  return () => view?.cleanup?.();
}
