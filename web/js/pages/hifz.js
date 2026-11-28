import { h, icon, toast, haptic, header, sheet, ring, celebrate, segmented, emptyState } from '../ui.js';
import { native } from '../bridge.js';
import { todayKey, bus, LS } from '../store.js';
import { loadMeta, loadText, gOf, saOf, arNum } from '../quran-data.js';
import { getH, saveH, PLANS, setPlan, todaySession, chunk, learn, grade, markKnown, stats, buildOrder } from '../hifz-core.js';
import { reciteView, mistakeLog } from '../recite.js';
import { wbwSheet } from './quran.js';
import { player } from '../audio.js';

export default async function hifzHome(root) {
  const meta = await loadMeta();
  const H = getH();
  if (!H.plan) { location.replace('#/hifz/setup'); return; }
  const st = stats(H);
  const ses = todaySession(H);
  const doneToday = native.getDone(todayKey(), 1)[todayKey()]?.hifz;
  const nextG = ses.newItems[0];
  const nx = nextG ? saOf(nextG) : null;
  const pct = st.total ? st.inPlan / st.total : 0;

  // surah progress within plan
  const surahRows = H.plan.surahs.slice(0, 40).map((sn) => {
    const sm = meta.surahs[sn - 1];
    let have = 0;
    for (let a = 1; a <= sm.ayahs; a++) if (H.items[sm.start + a - 1]) have++;
    return h('a', { class: 'hz-surah', href: `#/recite/${sn}/1` },
      h('span', { class: 'grow' }, h('b', null, sm.en), h('small', { class: 'muted' }, `${have}/${sm.ayahs} ayahs`)),
      h('div', { class: 'bar' }, h('i', { style: { width: (have / sm.ayahs) * 100 + '%' } })),
      have === sm.ayahs ? icon('check', 18, 'ok') : icon('right', 18, 'chev'));
  });

  root.append(h('div', { class: 'page' },
    header('Hifz', { right: h('a', { class: 'icon-btn', href: '#/hifz/setup' }, icon('settings', 20)) }),
    h('section', { class: 'card hz-hero' },
      h('div', { class: 'ring-wrap gold' }, ring(pct, 96, 8), h('div', { class: 'rw-c' }, h('b', null, Math.round(pct * 100) + '%'), h('small', null, 'of plan'))),
      h('div', { class: 'grow' },
        h('small', { class: 'muted' }, H.plan.title),
        h('h2', null, `${st.memorized} ayahs memorized`),
        h('div', { class: 'hz-mini' }, h('span', null, icon('flame', 14), ` ${st.streak} day streak`), h('span', null, icon('star', 14), ` ${st.strong} strong`)))),
    h('section', { class: 'card session-card' + (doneToday ? ' done' : '') },
      h('h2', null, doneToday && !ses.reviews.length && !ses.newItems.length ? 'Today\'s session is complete ✓' : 'Today\'s session'),
      h('div', { class: 'ses-stats' },
        h('div', null, h('b', null, ses.newItems.length), h('small', null, 'new ayahs')),
        h('div', null, h('b', null, ses.reviews.length), h('small', null, 'to review')),
        h('div', null, h('b', null, '~' + Math.max(3, ses.newItems.length * 4 + Math.ceil(ses.reviews.length * 0.7))), h('small', null, 'minutes'))),
      nx ? h('p', { class: 'muted' }, `Next new: ${meta.surahs[nx.s - 1].en} ${nx.s}:${nx.a}`) : h('p', { class: 'muted' }, 'You\'ve finished new ayahs in this plan — keep reviewing, or pick a new plan.'),
      ses.newItems.length || ses.reviews.length
        ? h('a', { class: 'btn primary block', href: '#/hifz/session' }, icon('play', 18), 'Start session')
        : h('a', { class: 'btn ghost block', href: '#/hifz/setup' }, 'Add more to memorize')),
    weakCard(meta),
    h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'How it works')),
      h('ol', { class: 'steps' },
        h('li', null, h('b', null, 'Listen'), ' — hear the ayah from a qari, three times.'),
        h('li', null, h('b', null, 'Read along'), ' — recite while looking; the app follows your voice.'),
        h('li', null, h('b', null, 'From memory'), ' — words are hidden and appear only as you recite them correctly.'),
        h('li', null, h('b', null, 'Connect'), ' — recite it joined to the previous ayah.'),
        h('li', null, h('b', null, 'Review'), ' — ayahs come back on smart intervals (1, 3, 7, 15+ days) so they stay.'))),
    h('section', { class: 'card' }, h('h2', null, 'Plan progress'), surahRows),
  ));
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
        h('h2', null, 'New ayahs per day'),
        h('p', { class: 'muted' }, 'Start small and be consistent. Reviews are added automatically.'),
        segmented([[1, '1'], [2, '2'], [3, '3'], [5, '5'], [7, '7'], [10, '10']], perDay, (v) => { perDay = v; })),
      h('section', { class: 'card' },
        h('h2', null, 'Already know some surahs?'),
        h('p', { class: 'muted' }, 'Add them so they\'re scheduled for review instead of being taught again.'),
        h('button', { class: 'btn ghost', onclick: knownSheet }, icon('plus', 16), 'Add surahs I know')),
      h('button', {
        class: 'btn primary block lg', disabled: !chosen && !custom, onclick: () => {
          const plan = custom ? { id: 'custom', title: `Surah ${meta.surahs[custom[0] - 1].en}`, surahs: custom } : chosen;
          setPlan(H, plan, meta);
          H.plan.perDay = perDay;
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
        h('button', { class: 'btn primary block', onclick: () => after('listen') }, 'Next: read along', icon('right', 16)));
      play();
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
