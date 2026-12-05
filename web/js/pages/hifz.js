import { h, icon, toast, haptic, header, sheet, ring, celebrate, segmented, emptyState } from '../ui.js';
import { native } from '../bridge.js';
import { todayKey, bus, LS } from '../store.js';
import { loadMeta, loadText, gOf, saOf, arNum } from '../quran-data.js';
import { getH, saveH, PLANS, setPlan, todaySession, chunk, learn, grade, markKnown, stats, buildOrder, pageOfG, pageRange, ayahWeights, todayAmount, planToday, memorizedPages, revisionToday, finishRevision } from '../hifz-core.js';
import { reciteView, mistakeLog } from '../recite.js';
import { wbwSheet } from './quran.js';
import { player } from '../audio.js';

const AMOUNTS = [[{ unit: 'pages', value: 0.5 }, '½ page'], [{ unit: 'pages', value: 1 }, '1 page'], [{ unit: 'pages', value: 1.5 }, '1½'], [{ unit: 'pages', value: 2 }, '2 pages']];
const amtLabel = (am) => (am.unit === 'ayahs' ? `${am.value} ayah${am.value === 1 ? '' : 's'}` : am.value === 0.5 ? '½ page' : am.value === 1 ? '1 page' : `${am.value} pages`);

export default async function hifzHome(root) {
  const [meta, clean] = await Promise.all([loadMeta(), loadText('quran-clean')]);
  const weights = ayahWeights(clean);
  const H = getH();
  if (!H.plan) { location.replace('#/hifz/setup'); return; }
  const page = h('div', { class: 'page' });
  root.append(page);
  draw();

  function draw() {
    const amount = todayAmount(H);
    planToday(H, meta, weights, amount);
    const st = stats(H);
    const ses = todaySession(H);
    const doneToday = native.getDone(todayKey(), 1)[todayKey()]?.hifz;
    const pct = st.total ? st.inPlan / st.total : 0;
    const memPages = memorizedPages(H, meta).length;
    const rev = revisionToday(H, meta);

    // What's new today, in words: "Page 582 · An-Naba 1–11"
    let newDesc = 'You\'ve finished new ayahs in this plan — keep revising, or pick a new plan.';
    if (ses.newItems.length) {
      const f = saOf(ses.newItems[0]), l = saOf(ses.newItems[ses.newItems.length - 1]);
      const p1 = pageOfG(meta, ses.newItems[0]), p2 = pageOfG(meta, ses.newItems[ses.newItems.length - 1]);
      newDesc = `Page ${p1}${p2 !== p1 ? '–' + p2 : ''} · ${meta.surahs[f.s - 1].en} ${f.a}${f.s === l.s ? (l.a !== f.a ? '–' + l.a : '') : ` → ${meta.surahs[l.s - 1].en} ${l.a}`}`;
    }

    const amountPick = h('div', { class: 'amount-pick' },
      AMOUNTS.map(([am, label]) => h('button', {
        class: 'chip' + (amount.unit === am.unit && amount.value === am.value ? ' on' : ''),
        onclick: () => { H.today = { date: todayKey(), amount: am, items: null }; saveH(H); haptic(8); draw(); },
      }, label)),
      h('button', { class: 'chip' + (amount.unit === 'ayahs' ? ' on' : ''), onclick: ayahPick }, amount.unit === 'ayahs' ? amtLabel(amount) : 'Ayahs…'));

    function ayahPick() {
      sheet((close) => h('div', { class: 'chips wrap' }, [1, 2, 3, 4, 5, 7, 10, 15].map((n) => h('button', {
        class: 'chip', onclick: () => { H.today = { date: todayKey(), amount: { unit: 'ayahs', value: n }, items: null }; saveH(H); close(); draw(); },
      }, `${n} ayah${n > 1 ? 's' : ''}`))), { title: 'How many new ayahs today?' });
    }

    const surahRows = H.plan.surahs.slice(0, 40).map((sn) => {
      const sm = meta.surahs[sn - 1];
      let have = 0;
      for (let a = 1; a <= sm.ayahs; a++) if (H.items[sm.start + a - 1]) have++;
      return h('a', { class: 'hz-surah', href: `#/recite/${sn}/1` },
        h('span', { class: 'grow' }, h('b', null, sm.en), h('small', { class: 'muted' }, `${have}/${sm.ayahs} ayahs`)),
        h('div', { class: 'bar' }, h('i', { style: { width: (have / sm.ayahs) * 100 + '%' } })),
        have === sm.ayahs ? icon('check', 18, 'ok') : icon('right', 18, 'chev'));
    });

    page.replaceChildren(
      header('Hifz', { right: h('a', { class: 'icon-btn', href: '#/hifz/setup' }, icon('settings', 20)) }),
      h('a', { class: 'card cls-row cls-entry', href: '#/class/quran' }, h('div', { class: 'cls-av' }, icon('user', 22)),
        h('div', { class: 'grow' }, h('b', null, "Today's Qur'an class"), h('small', null, 'Revision, the new lesson and a test, in the madrasa order')), icon('right', 18, 'chev')),
      h('section', { class: 'card hz-hero' },
        h('div', { class: 'ring-wrap gold' }, ring(pct, 96, 8), h('div', { class: 'rw-c' }, h('b', null, Math.round(pct * 100) + '%'), h('small', null, 'of plan'))),
        h('div', { class: 'grow' },
          h('small', { class: 'muted' }, H.plan.title),
          h('h2', null, `${st.memorized} ayahs · ${memPages} page${memPages === 1 ? '' : 's'}`),
          h('div', { class: 'hz-mini' }, h('span', null, icon('flame', 14), ` ${st.streak} day streak`), h('span', null, icon('star', 14), ` ${st.strong} strong`)))),

      // 1. New
      h('section', { class: 'card session-card' + (doneToday && !ses.newItems.length && !ses.reviews.length ? ' done' : '') },
        h('div', { class: 'card-head' }, h('div', null, h('small', { class: 'eyebrow' }, '1 · Memorize'), h('h2', null, ses.newItems.length ? `New today: ${amtLabel(amount)}` : 'New ayahs done for today ✓'))),
        h('p', { class: 'muted' }, newDesc),
        h('small', { class: 'muted xs' }, 'Some days are easier than others — pick today\'s amount:'),
        amountPick,
        h('div', { class: 'ses-stats' },
          h('div', null, h('b', null, ses.newItems.length), h('small', null, 'new ayahs')),
          h('div', null, h('b', null, ses.reviews.length), h('small', null, 'to review')),
          h('div', null, h('b', null, '~' + Math.max(3, ses.newItems.length * 4 + Math.ceil(ses.reviews.length * 0.7))), h('small', null, 'minutes'))),
        ses.newItems.length || ses.reviews.length
          ? h('a', { class: 'btn primary block', href: '#/hifz/session' }, icon('play', 18), ses.newItems.length ? 'Start session' : 'Review due ayahs')
          : h('a', { class: 'btn ghost block', href: '#/hifz/setup' }, 'Add more to memorize'),
        h('p', { class: 'hint' }, 'Already know part of a surah? In the session, tap "I know this — test me" to skip straight to a check.')),

      // 2. Revision (muraja'ah)
      h('section', { class: 'card rev-card' + (rev.done ? ' done' : '') },
        h('div', { class: 'card-head' }, h('div', null, h('small', { class: 'eyebrow' }, '2 · Revise (muraja\'ah)'),
          h('h2', null, !rev.pages.length ? 'Nothing to revise yet' : rev.done ? 'Revision done today ✓' : `Pages ${rev.pages.length > 1 ? rev.pages[0] + '–' + rev.pages[rev.pages.length - 1] : rev.pages[0]}`))),
        rev.pages.length
          ? h('p', { class: 'muted' }, `Recite what you've memorized from memory, a little each day: all ${rev.all} page${rev.all === 1 ? '' : 's'} every ${rev.cycleDays} day${rev.cycleDays === 1 ? '' : 's'}.`)
          : h('p', { class: 'muted' }, 'Once you\'ve memorized a page, it joins your daily revision so it never fades.'),
        rev.pages.length ? h('div', { class: 'btn-row' },
          h('a', { class: 'btn ' + (rev.done ? 'ghost' : 'primary'), href: '#/hifz/revise' }, icon('mic', 16), rev.done ? 'Revise again' : 'Start revision'),
          h('div', { class: 'stepper' },
            h('button', { onclick: () => { H.rev = { ...(H.rev || { ptr: 0 }), perDay: Math.max(1, rev.perDay - 1), last: null }; saveH(H); draw(); } }, '−'),
            h('b', null, `${rev.perDay} p/day`),
            h('button', { onclick: () => { H.rev = { ...(H.rev || { ptr: 0 }), perDay: Math.min(20, rev.perDay + 1), last: null }; saveH(H); draw(); } }, '+'))) : null),

      weakCard(meta),
      h('section', { class: 'card' }, h('h2', null, 'Plan progress'), surahRows),
      h('details', { class: 'card how' },
        h('summary', null, h('b', null, 'How the coach works')),
        h('ol', { class: 'steps' },
          h('li', null, h('b', null, 'Listen'), ' — hear the ayah from a qari, three times.'),
          h('li', null, h('b', null, 'Read along'), ' — recite while looking; the app follows your voice.'),
          h('li', null, h('b', null, 'From memory'), ' — words are hidden and appear only as you recite them correctly.'),
          h('li', null, h('b', null, 'Connect'), ' — recite it joined to the previous ayah.'),
          h('li', null, h('b', null, 'Review'), ' — ayahs come back on smart intervals (1, 3, 7, 15+ days).'),
          h('li', null, h('b', null, 'Revise'), ' — your whole memorized portion is recited in a rotation, page by page.'))),
    );
  }
}

/** Revision session: recite each page from memory; weak ayahs go back into the review queue. */
export async function hifzRevise(root) {
  const meta = await loadMeta();
  const H = getH();
  const rev = revisionToday(H, meta);
  const page = h('div', { class: 'page session' });
  root.append(page);
  if (!rev.pages.length) { page.append(header('Revision'), emptyState('book', 'Nothing to revise yet', 'Memorize a page first — it joins your revision automatically.', h('a', { class: 'btn primary', href: '#/hifz' }, 'Back'))); return; }
  let k = 0, view = null;
  const results = [];
  const progress = h('div', { class: 'ses-progress' }, h('i'));
  const stage = h('div', { class: 'stage' });
  page.append(h('header', { class: 'topbar' },
    h('button', { class: 'icon-btn', onclick: () => history.back() }, icon('x')),
    h('div', { class: 'topbar-title' }, h('div', null, 'Revision'), h('small', { class: 'step-count' })),
    h('span', { class: 'icon-btn ghost' })), progress, stage);

  async function show() {
    view?.cleanup?.();
    if (k >= rev.pages.length) return finish();
    progress.firstChild.style.width = (k / rev.pages.length) * 100 + '%';
    page.querySelector('.step-count').textContent = `Page ${rev.pages[k]} · ${k + 1} of ${rev.pages.length}`;
    const [a, b] = pageRange(meta, rev.pages[k]);
    const gs = []; for (let g = a; g <= b; g++) if (H.items[g]) gs.push(g);
    const box = h('div', { class: 'grade hidden' });
    view = await reciteView(gs.map(saOf), {
      hidden: true,
      onComplete: (r) => {
        box.replaceChildren(
          h('div', { class: 'result' }, h('b', null, Math.round(r.accuracy * 100) + '%'), h('small', null, `${r.mistakes} mistake${r.mistakes === 1 ? '' : 's'} on page ${rev.pages[k]}`)),
          h('div', { class: 'grade-btns' }, [['Weak', 0], ['Shaky', 1], ['Solid', 2]].map(([l, q]) => h('button', {
            class: 'gbtn g' + q + ((r.accuracy >= 0.95 ? 2 : r.accuracy >= 0.8 ? 1 : 0) === q ? ' rec' : ''), onclick: () => {
              // ayahs with mistakes go back to review tomorrow; a weak page sends all its ayahs back
              const bad = new Set(Object.keys(mistakeLog()).map(Number));
              gs.forEach((g) => { if (q === 0 || (q === 1 && bad.has(g))) grade(H, g, q === 0 ? 0 : 1); });
              results.push({ page: rev.pages[k], q, acc: r.accuracy });
              k++; show();
            },
          }, l))));
        box.classList.remove('hidden');
      },
    });
    const sm = meta.surahs[saOf(gs[0]).s - 1];
    stage.replaceChildren(
      h('div', { class: 'step-head' }, h('span', { class: 'badge review' }, 'Revise'), h('b', null, `Page ${rev.pages[k]} · ${sm.en}`), h('small', { class: 'muted' }, 'Recite the page from memory. Tap ✓ when you finish to grade it.')),
      view, box,
      h('button', { class: 'btn ghost block', onclick: () => { results.push({ page: rev.pages[k], q: 2, acc: null }); k++; show(); } }, 'I read it from the mushaf instead — next page'));
  }
  function finish() {
    progress.firstChild.style.width = '100%';
    finishRevision(H, rev.pages);
    native.setDone(todayKey(), 'hifz', true);
    const weak = results.filter((r) => r.q === 0).length;
    celebrate('Revision done — may Allah keep it in your heart');
    stage.replaceChildren(h('div', { class: 'finish' },
      h('div', { class: 'big-ic gold' }, icon('book', 40)),
      h('h2', null, 'Revision complete'),
      h('p', { class: 'muted' }, `${results.length} page${results.length === 1 ? '' : 's'} revised${weak ? ` · ${weak} weak page${weak > 1 ? 's' : ''} added to tomorrow's reviews` : ''}`),
      h('a', { class: 'btn primary block', href: '#/hifz' }, 'Done')));
  }
  await show();
  return () => view?.cleanup?.();
}

function weakCard(meta) {
  const weak = Object.entries(mistakeLog()).sort((a, b) => b[1].n - a[1].n || b[1].at - a[1].at).slice(0, 6);
  if (!weak.length) return null;
  return h('section', { class: 'card weak' },
    h('div', { class: 'card-head' }, h('div', null, h('h2', null, 'Ayahs to strengthen'), h('small', { class: 'muted' }, 'Where the checker caught mistakes recently'))),
    weak.map(([g, v]) => {
      const { s, a } = saOf(Number(g));
      return h('a', { class: 'hz-surah', href: `#/recite/${s}/${a}` },
        h('span', { class: 'weak-n' }, v.n + '×'),
        h('span', { class: 'grow' }, h('b', null, `${meta.surahs[s - 1].en} ${s}:${a}`), h('small', { class: 'muted' }, `${v.words.length} word${v.words.length === 1 ? '' : 's'} to fix`)),
        icon('mic', 18, 'chev'));
    }),
    h('p', { class: 'hint' }, 'An ayah leaves this list after two clean recitations.'));
}

export async function hifzSetup(root) {
  const meta = await loadMeta();
  const H = getH();
  let chosen = H.plan ? PLANS.find((p) => p.id === H.plan.id) || null : null;
  let custom = H.plan?.id === 'custom' ? H.plan.surahs : null;
  let perDay = H.plan?.perDay || 3;
  let unit = H.plan?.unit || 'pages';
  let pagesPerDay = H.plan?.pages || 1;
  const page = h('div', { class: 'page' });
  root.append(page);
  draw();

  function draw() {
    page.replaceChildren(
      header(H.plan ? 'Hifz plan' : 'Start memorizing'),
      h('p', { class: 'lead' }, 'Choose what to memorize. You can change it anytime — your progress is kept.'),
      h('div', { class: 'plan-list' },
        PLANS.map((p) => h('button', { class: 'plan' + (chosen?.id === p.id && !custom ? ' on' : ''), onclick: () => { chosen = p; custom = null; draw(); } },
          h('div', { class: 'grow' }, h('b', null, p.title), h('small', null, p.sub)), p.tag ? h('span', { class: 'tag' }, p.tag) : null, icon('check', 18, 'tick'))),
        h('button', { class: 'plan' + (custom ? ' on' : ''), onclick: pickSurah },
          h('div', { class: 'grow' }, h('b', null, custom ? `Surah ${meta.surahs[custom[0] - 1].en}` : 'Choose a surah'), h('small', null, 'Any surah you want')), icon('right', 18))),
      h('section', { class: 'card' },
        h('h2', null, 'Daily target'),
        h('p', { class: 'muted' }, 'A page a day finishes the Qur\'an in under 2 years. You can change the amount any day from the Hifz screen.'),
        segmented([['pages', 'By page'], ['ayahs', 'By ayah']], unit, (v) => { unit = v; draw(); }),
        unit === 'pages'
          ? segmented([[0.5, '½ page'], [1, '1 page'], [1.5, '1½'], [2, '2 pages']], pagesPerDay, (v) => { pagesPerDay = v; })
          : segmented([[1, '1'], [2, '2'], [3, '3'], [5, '5'], [7, '7'], [10, '10']], perDay, (v) => { perDay = v; })),
      h('section', { class: 'card' },
        h('h2', null, 'Already know some surahs?'),
        h('p', { class: 'muted' }, 'Add them so they\'re scheduled for review instead of being taught again.'),
        h('button', { class: 'btn ghost', onclick: knownSheet }, icon('plus', 16), 'Add surahs I know')),
      h('button', {
        class: 'btn primary block lg', disabled: !chosen && !custom, onclick: () => {
          const plan = custom ? { id: 'custom', title: `Surah ${meta.surahs[custom[0] - 1].en}`, surahs: custom } : chosen;
          setPlan(H, plan, meta);
          H.plan.perDay = perDay;
          H.plan.unit = unit;
          H.plan.pages = pagesPerDay;
          H.today = null;
          saveH(H);
          toast('Plan saved — bismillah!');
          location.hash = '#/hifz';
        },
      }, H.plan ? 'Save plan' : 'Start my plan'),
    );
  }

  function pickSurah() {
    sheet((close) => {
      const list = h('div', { class: 'sheet-list scroll' }, meta.surahs.map((s) => h('button', { class: 'sheet-item', onclick: () => { custom = [s.n]; chosen = null; close(); draw(); } },
        h('span', { class: 'snum sm' }, s.n), `${s.en} · ${s.ayahs} ayahs`)));
      return list;
    }, { title: 'Choose a surah' });
  }

  function knownSheet() {
    const picked = new Set();
    sheet((close) => h('div', null,
      h('div', { class: 'sheet-list scroll' }, meta.surahs.slice().reverse().map((s) => {
        const b = h('button', { class: 'sheet-item check' }, h('span', { class: 'snum sm' }, s.n), h('span', { class: 'grow' }, s.en), icon('check', 18, 'tick'));
        b.onclick = () => { picked.has(s.n) ? picked.delete(s.n) : picked.add(s.n); b.classList.toggle('on'); haptic(8); };
        return b;
      })),
      h('button', {
        class: 'btn primary block', onclick: () => {
          if (!picked.size) return close();
          markKnown(H, buildOrder([...picked], meta));
          toast(`Added ${picked.size} surah${picked.size > 1 ? 's' : ''} to your reviews`);
          close();
        },
      }, 'Add to my reviews')), { title: 'Surahs I already know' });
  }
}

export async function hifzSession(root) {
  const meta = await loadMeta();
  const [uth, en] = await Promise.all([loadText('quran-uthmani'), loadText('en-sahih')]);
  const H = getH();
  if (!H.plan) { location.replace('#/hifz/setup'); return; }
  const ses = todaySession(H);
  const sa = (g) => saOf(g);
  const steps = [
    ...chunk(ses.reviews, sa, 5).map((gs) => ({ type: 'review', gs })),
    ...ses.newItems.map((g) => ({ type: 'new', g })),
  ];
  let idx = 0, cleanupView = null;
  const results = { learned: 0, reviewed: 0 };
  const page = h('div', { class: 'page session' });
  root.append(page);

  if (!steps.length) {
    page.append(header('Hifz session'), emptyState('check', 'Nothing due right now', 'Come back tomorrow, or add more ayahs to your plan.', h('a', { class: 'btn primary', href: '#/hifz' }, 'Back')));
    return;
  }

  const progress = h('div', { class: 'ses-progress' }, h('i'));
  const stage = h('div', { class: 'stage' });
  page.append(
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', onclick: () => history.back() }, icon('x')),
      h('div', { class: 'topbar-title' }, h('div', null, 'Hifz session'), h('small', { class: 'step-count' })),
      h('span', { class: 'icon-btn ghost' })),
    progress, stage);

  const ref = (g) => { const { s, a } = sa(g); return `${meta.surahs[s - 1].en} · ${s}:${a}`; };
  const ayahBlock = (g, big = true) => { const { s, a } = sa(g); return h('div', { class: 'study-ayah arabic' + (big ? ' big' : ''), dir: 'rtl' }, uth[s - 1][a - 1], h('span', { class: 'aend' }, '۝' + arNum(a))); };

  function setView(el) { cleanupView?.(); cleanupView = el?.cleanup || null; }

  function show() {
    player.stop();
    setView(null);
    if (idx >= steps.length) return finish();
    progress.firstChild.style.width = (idx / steps.length) * 100 + '%';
    page.querySelector('.step-count').textContent = `Step ${idx + 1} of ${steps.length}`;
    const st = steps[idx];
    if (st.type === 'review') reviewStep(st.gs);
    else newStep(st.g, 'listen');
  }
  const next = () => { idx++; show(); };

  async function reviewStep(gs) {
    const first = sa(gs[0]), last = sa(gs[gs.length - 1]);
    const title = `${meta.surahs[first.s - 1].en} · ${first.s}:${first.a}${gs.length > 1 ? '–' + last.a : ''}`;
    const gradeBox = h('div', { class: 'grade hidden' });
    const view = await reciteView(gs.map(sa), {
      hidden: true,
      onComplete: (r) => {
        const rec = r.accuracy >= 0.97 && !r.mistakes ? 3 : r.accuracy >= 0.85 && r.mistakes <= 1 ? 2 : r.accuracy >= 0.6 ? 1 : 0;
        gradeBox.replaceChildren(
          h('div', { class: 'result' }, h('b', null, Math.round(r.accuracy * 100) + '%'), h('small', null, `${r.ok + r.fixed}/${r.total} correct${r.wrong ? ` · ${r.wrong} wrong` : ''}${r.missed ? ` · ${r.missed} skipped` : ''}${r.hinted ? ` · ${r.hinted} hints` : ''}`)),
          h('p', { class: 'muted xs center' }, 'Suggested grade is highlighted — be honest with yourself.'),
          h('div', { class: 'grade-btns' }, ['Again', 'Hard', 'Good', 'Easy'].map((l, q) => h('button', {
            class: 'gbtn g' + q + (q === rec ? ' rec' : ''), onclick: () => { gs.forEach((g) => grade(H, g, q)); results.reviewed += gs.length; haptic(15); next(); },
          }, l))));
        gradeBox.classList.remove('hidden');
      },
    });
    setView(view);
    stage.replaceChildren(
      h('div', { class: 'step-head' }, h('span', { class: 'badge review' }, 'Review'), h('b', null, title), h('small', { class: 'muted' }, 'Recite from memory. Words appear as you say them.')),
      view, gradeBox);
  }

  async function newStep(g, phase) {
    const { s, a } = sa(g);
    const prevG = a > 1 ? g - 1 : null;
    const phases = ['listen', 'read', 'memory', ...(prevG && H.items[prevG] ? ['link'] : [])];
    const tabs = h('div', { class: 'phase-tabs' }, phases.map((ph, i) => h('span', { class: ph === phase ? 'on' : phases.indexOf(phase) > i ? 'done' : '' }, ['Listen', 'Read along', 'From memory', 'Connect'][['listen', 'read', 'memory', 'link'].indexOf(ph)])));
    const head = h('div', { class: 'step-head' }, h('span', { class: 'badge new' }, 'New ayah'), h('b', null, ref(g)), tabs);
    const go = (ph) => newStep(g, ph);
    const after = (ph) => { const n = phases[phases.indexOf(ph) + 1]; if (n) go(n); else next(); };

    if (phase === 'listen') {
      let reps = 0;
      const counter = h('small', { class: 'muted' }, 'Playing…');
      const play = () => player.play([g], { repeat: 3, onAyah: () => { reps++; counter.textContent = `Listening ${Math.min(reps, 3)} / 3`; }, onEnd: () => { counter.textContent = 'Listen again, or continue when ready'; }, onError: () => { counter.textContent = 'Audio needs internet — read the ayah carefully instead'; } });
      stage.replaceChildren(head, ayahBlock(g), h('p', { class: 'study-en' }, en[s - 1][a - 1]), counter,
        h('div', { class: 'btn-row' }, h('button', { class: 'btn ghost', onclick: play }, icon('repeat', 16), 'Play again'), h('button', { class: 'btn ghost', onclick: () => wbwSheet(s, a, 'Understand each word') }, icon('search', 16), 'Word by word')),
        h('button', { class: 'btn primary block', onclick: () => after('listen') }, 'Next: read along', icon('right', 16)),
        h('button', { class: 'btn ghost block', onclick: () => go('known') }, icon('check', 16), 'I know this — test me'));
      play();
    } else if (phase === 'known') {
      // Fast-track for ayahs you already know: one check from memory
      const box = h('div', { class: 'grade hidden' });
      const view = await reciteView([{ s, a }], {
        hidden: true,
        onComplete: (r) => {
          const ok = r.accuracy >= 0.9 && r.mistakes <= 1;
          box.replaceChildren(
            h('div', { class: 'result' }, h('b', null, Math.round(r.accuracy * 100) + '%'), h('small', null, ok ? 'You know it — added to your reviews.' : 'Not quite yet — let\'s learn it properly.')),
            h('div', { class: 'btn-row' }, ok
              ? h('button', { class: 'btn primary block', onclick: () => { markKnown(H, [g]); results.learned++; next(); } }, 'Next', icon('right', 16))
              : h('button', { class: 'btn primary block', onclick: () => go('read') }, 'Learn it', icon('right', 16))));
          box.classList.remove('hidden');
        },
      });
      setView(view);
      stage.replaceChildren(h('div', { class: 'step-head' }, h('span', { class: 'badge new' }, 'Quick check'), h('b', null, ref(g))), h('p', { class: 'tip' }, 'Recite it from memory. 90% or better and it goes straight to your reviews.'), view, box);
    } else if (phase === 'read' || phase === 'memory' || phase === 'link') {
      const ayahs = phase === 'link' ? [sa(prevG), { s, a }] : [{ s, a }];
      const doneBox = h('div', { class: 'grade hidden' });
      const view = await reciteView(ayahs, {
        hidden: phase !== 'read',
        onComplete: (r) => {
          const good = r.accuracy >= 0.8;
          if (phase === 'read') {
            doneBox.replaceChildren(h('div', { class: 'result' }, h('b', null, good ? 'Great!' : 'Keep going'), h('small', null, 'Now try it from memory.')),
              h('div', { class: 'btn-row' }, h('button', { class: 'btn ghost', onclick: () => go('read') }, 'Again'), h('button', { class: 'btn primary', onclick: () => after('read') }, 'From memory', icon('right', 16))));
          } else if (phase === 'memory') {
            doneBox.replaceChildren(
              h('div', { class: 'result' }, h('b', null, Math.round(r.accuracy * 100) + '%'), h('small', null, good && !r.mistakes ? 'MashaAllah! You have it.' : `${r.mistakes} mistake${r.mistakes === 1 ? '' : 's'} — tap the red words below, then try again.`)),
              h('div', { class: 'btn-row' },
                h('button', { class: 'btn ghost', onclick: () => go('memory') }, icon('refresh', 16), 'Try again'),
                h('button', { class: 'btn primary', onclick: () => { learn(H, g); results.learned++; celebrate(); after('memory'); } }, icon('check', 16), 'I\'ve got it')));
          } else {
            doneBox.replaceChildren(h('div', { class: 'result' }, h('b', null, 'Connected'), h('small', null, 'Linking ayahs makes recitation flow.')),
              h('div', { class: 'btn-row' }, h('button', { class: 'btn primary block', onclick: () => after('link') }, 'Continue', icon('right', 16))));
          }
          doneBox.classList.remove('hidden');
        },
      });
      setView(view);
      const tip = { read: 'Recite while looking at the text. Green means correct.', memory: 'The ayah is hidden. Recite it — words appear when you get them right. ✦ gives a hint.', link: 'Recite the previous ayah and this one together, from memory.' }[phase];
      stage.replaceChildren(head, h('p', { class: 'tip' }, tip), view, doneBox);
    }
  }

  function finish() {
    progress.firstChild.style.width = '100%';
    native.setDone(todayKey(), 'hifz', true);
    const st = stats(H);
    celebrate('Session complete — Allah make it firm in your heart');
    stage.replaceChildren(h('div', { class: 'finish' },
      h('div', { class: 'big-ic gold' }, icon('star', 40)),
      h('h2', null, 'Session complete'),
      h('p', { class: 'muted' }, `${results.learned} new ayah${results.learned === 1 ? '' : 's'} learned · ${results.reviewed} reviewed`),
      h('div', { class: 'ses-stats' }, h('div', null, h('b', null, st.memorized), h('small', null, 'memorized')), h('div', null, h('b', null, st.streak), h('small', null, 'day streak'))),
      h('p', { class: 'quote-sm' }, '“Recite and rise, for your rank is at the last verse you recite.” — Abu Dawud'),
      h('a', { class: 'btn primary block', href: '#/' }, 'Done')));
  }

  show();
  return () => { setView(null); player.stop(); native.stopSpeech(); };
}

/** Free recitation practice: recite any surah from a given ayah with checking. */
export async function recitePage(root, sP, aP) {
  const meta = await loadMeta();
  const s = Math.max(1, Math.min(114, Number(sP) || 1));
  const sm = meta.surahs[s - 1];
  let from = Math.max(1, Math.min(sm.ayahs, Number(aP) || 1));
  let size = Math.min(5, sm.ayahs - from + 1);
  let hidden = LS.get('recite:hidden', false);
  const page = h('div', { class: 'page session' });
  root.append(page);
  let view = null;

  async function draw() {
    view?.cleanup?.();
    const ayahs = [];
    for (let a = from; a < from + size && a <= sm.ayahs; a++) ayahs.push({ s, a });
    const resBox = h('div', { class: 'grade hidden' });
    view = await reciteView(ayahs, {
      hidden,
      onComplete: (r) => {
        const more = from + size <= sm.ayahs;
        resBox.replaceChildren(
          h('div', { class: 'result' }, h('b', null, Math.round(r.accuracy * 100) + '%'), h('small', null, `${r.ok + r.fixed}/${r.total} correct${r.wrong ? ` · ${r.wrong} wrong` : ''}${r.missed ? ` · ${r.missed} skipped` : ''}${r.near ? ` · ${r.near} unclear` : ''}`)),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn ghost', onclick: draw }, icon('refresh', 16), 'Again'),
            more ? h('button', { class: 'btn primary', onclick: () => { from += size; size = Math.min(5, sm.ayahs - from + 1); draw(); } }, 'Next ayahs', icon('right', 16))
              : h('a', { class: 'btn primary', href: '#/quran/' + s }, 'Finish')));
        resBox.classList.remove('hidden');
      },
    });
    page.replaceChildren(
      header(`Recite · ${sm.en}`, { sub: `Ayah ${from}${size > 1 ? '–' + (from + size - 1) : ''} of ${sm.ayahs}` }),
      h('div', { class: 'recite-opts' },
        segmented([[false, 'Read along'], [true, 'From memory']], hidden, (v) => { hidden = v; LS.set('recite:hidden', v); draw(); }),
        h('div', { class: 'mini-nav' },
          h('button', { class: 'icon-btn', disabled: from <= 1, onclick: () => { from = Math.max(1, from - size); size = Math.min(5, sm.ayahs - from + 1); draw(); } }, icon('left')),
          h('button', { class: 'icon-btn', disabled: from + size > sm.ayahs, onclick: () => { from += size; size = Math.min(5, sm.ayahs - from + 1); draw(); } }, icon('right')))),
      view, resBox);
  }
  await draw();
  return () => view?.cleanup?.();
}
