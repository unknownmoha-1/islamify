// Learn Egyptian Arabic (Masri): listen first, shadow, recall on a spaced schedule, talk with an AI tutor.
import { h, icon, toast, haptic, header, celebrate, emptyState, ring, segmented, sheet, toggle } from '../ui.js';
import { native, onNative } from '../bridge.js';
import { LS, todayKey, addDays } from '../store.js';
import { ai, AI_BASE } from '../ai.js';
import { Matcher, norm, S } from '../recite.js';
import { RULES, UNITS, SCENES, ALL, byId } from '../masri-data.js';

// ---------- state ----------
const prefs = () => ({ fr: true, en: true, voice: 'm', perDay: 5, ...LS.get('masri:prefs', {}) });
const setPrefs = (p) => LS.set('masri:prefs', { ...prefs(), ...p });
const getM = () => LS.get('masri', {});
const learnedIds = (m = getM()) => Object.keys(m).filter((id) => byId[id]);
const unitOf = (id) => UNITS.find((u) => u.id === id);

function grade(id, q) {
  const m = getM(), today = todayKey();
  const it = m[id] || { iv: 1, ef: 2.4, reps: 0, lapses: 0, added: today };
  if (q === 0) { it.lapses++; it.ef = Math.max(1.3, it.ef - 0.2); it.iv = 1; }
  else if (q === 1) { it.ef = Math.max(1.3, it.ef - 0.15); it.iv = Math.max(1, Math.round(it.iv * 1.2)); }
  else if (q === 2) { it.iv = it.iv <= 1 ? 3 : Math.round(it.iv * it.ef); }
  else { it.ef = Math.min(3, it.ef + 0.15); it.iv = Math.round(Math.max(4, it.iv * it.ef * 1.3)); }
  it.iv = Math.min(it.iv, 180); it.reps++; it.due = addDays(today, it.iv); it.last = today;
  m[id] = it; LS.set('masri', m);
  LS.update('masri:log', {}, (l) => { l[today] = (l[today] || 0) + 1; return l; });
}
function dueItems(m = getM()) {
  const today = todayKey();
  return ALL.filter((x) => m[x.id] && m[x.id].due <= today && m[x.id].last !== today);
}
function newItems(unitId, n, m = getM()) {
  const today = todayKey();
  const doneToday = ALL.filter((x) => m[x.id]?.added === today).length;
  const pool = ALL.filter((x) => !m[x.id] && (!unitId || x.unit === unitId));
  return pool.slice(0, unitId ? n : Math.max(0, n - doneToday));
}
/** What today's Arabic class should cover, decided by the tutor (not the learner). */
export function masriClassPlan() {
  const m = getM(), today = todayKey(), p = prefs();
  const unit = UNITS.find((u) => u.items.some((_, i) => !m[`${u.id}:${i}`])) || UNITS[UNITS.length - 1];
  const learnedToday = ALL.filter((x) => m[x.id]?.added === today).length;
  const known = learnedIds(m).length;
  const SCENE = { food: 'cafe', move: 'taxi', shop: 'market', faith: 'mosque', plans: 'phone', family: 'free', daily: 'phone', react: 'free' };
  return {
    unit, due: dueItems(m).length, learnedToday, perDay: p.perDay, known, level: level(known),
    scene: SCENE[unit.id] || 'free', rule: RULES[Math.floor(Date.parse(today) / 864e5) % RULES.length],
    unitDone: unit.items.every((_, i) => m[`${unit.id}:${i}`]),
  };
}

function streak() {
  const l = LS.get('masri:log', {});
  let n = 0;
  for (let k = todayKey(), first = true; ; k = addDays(k, -1), first = false) { if (l[k]) n++; else if (!first) break; if (n > 999) break; }
  return n;
}
const level = (n) => (n < 30 ? 'complete beginner' : n < 90 ? 'beginner' : n < 150 ? 'elementary' : 'pre-intermediate');

// ---------- audio (Egyptian voice from the AI worker, cached on the phone) ----------
const objUrls = new Map();
const player = new Audio();
async function audioUrl(text, voice) {
  const key = voice + '|' + text;
  if (objUrls.has(key)) return objUrls.get(key);
  const url = `${AI_BASE}/tts?v=${voice}&t=${encodeURIComponent(text)}`;
  let res;
  try {
    const c = await caches.open('masri-audio-v1');
    res = await c.match(url);
    if (!res) { res = await fetch(url); if (res.ok) await c.put(url, res.clone()); }
  } catch { res = await fetch(url); }
  if (!res.ok) { let e = {}; try { e = await res.json(); } catch { /* */ } throw new Error(e.error || 'Audio unavailable'); }
  const u = URL.createObjectURL(await res.blob());
  objUrls.set(key, u);
  return u;
}
const preload = (text, voice = prefs().voice) => audioUrl(text, voice).catch(() => {});
let playId = 0;
let toldDevice = false;
/** Plays the Egyptian voice; if that clip isn't ready yet (or device: true), the phone's own Arabic voice reads it. */
export async function say(text, { voice = prefs().voice, rate = 1, btn, device = false } = {}) {
  const id = ++playId;
  btn?.classList.add('loading');
  try {
    if (device) throw new Error('device');
    const src = await audioUrl(text, voice);
    if (id !== playId) return;
    player.pause(); player.src = src; player.playbackRate = rate;
    btn?.classList.remove('loading'); btn?.classList.add('playing');
    await player.play();
    await new Promise((r) => { player.onended = r; player.onpause = r; });
  } catch (e) {
    if (id !== playId) return;
    try {
      btn?.classList.remove('loading'); btn?.classList.add('playing');
      if (!device && !toldDevice) { toldDevice = true; toast("Egyptian voice for this one is still being prepared — using your phone's voice for now"); }
      await native.speak(text.replace(/[؟?!.،,]/g, ' '), { lang: 'ar-EG', rate: rate * 0.95 });
    } catch (e2) { if (id === playId) toast(e2.message || 'Audio unavailable'); }
  } finally { btn?.classList.remove('loading', 'playing'); }
}
const stopAudio = () => { playId++; player.pause(); native.stopSpeaking?.(); };
function playBtn(text, opts = {}) {
  const b = h('button', { class: 'ms-play' + (opts.small ? ' sm' : ''), 'aria-label': 'Play' }, icon('play', opts.small ? 14 : 18));
  b.onclick = (e) => { e.stopPropagation(); haptic(8); say(text, { ...opts, btn: b }); };
  return b;
}
function slowBtn(text) {
  const b = h('button', { class: 'ms-play slow', 'aria-label': 'Slow' }, '🐢');
  b.onclick = () => say(text, { rate: 0.72, btn: b });
  return b;
}

// ---------- speaking check (phone recognizer in Egyptian Arabic) ----------
function speakCheck(target, onResult) {
  const words = target.split(/\s+/).filter((w) => norm(w));
  const m = new Matcher(words.map(norm));
  const spans = words.map((w) => h('span', { class: 'sw' }, w));
  const line = h('div', { class: 'sc-words arabic', dir: 'rtl' }, spans.flatMap((s) => [s, ' ']));
  const heard = h('div', { class: 'sc-heard muted' });
  const mic = h('button', { class: 'sc-mic' }, icon('mic', 26));
  const label = h('small', { class: 'muted' }, 'Tap and say it');
  let on = false, off = null, timer = null;
  const paint = () => spans.forEach((s, i) => { s.className = 'sw ' + ({ [S.OK]: 'ok', [S.FIXED]: 'ok', [S.NEAR]: 'near', [S.WRONG]: 'wrong', [S.MISSED]: 'wrong' }[m.status[i]] || ''); });
  function stop() {
    if (!on) return;
    on = false; mic.classList.remove('on'); clearTimeout(timer);
    off?.(); off = null; native.stopSpeech();
  }
  function start() {
    stopAudio();
    m.reset(); paint(); heard.textContent = '';
    on = true; mic.classList.add('on'); label.textContent = 'Listening… speak now';
    off = onNative('speech', (d) => {
      if (!on || !d) return;
      if (d.type === 'partial' && d.text) heard.textContent = d.text;
      else if (d.type === 'final' && (d.text || '').trim()) {
        let text = d.text;
        if (Array.isArray(d.alts)) for (const a of d.alts) if (m.score(a) > m.score(text) + 0.3) text = a;
        heard.textContent = text;
        m.update(text, true); m.finish(); paint();
        const r = m.result();
        stop();
        label.textContent = r.accuracy >= 0.9 ? 'ممتاز! Excellent' : r.accuracy >= 0.6 ? 'Close — listen and try again' : 'Not quite — play it and repeat';
        haptic(r.accuracy >= 0.9 ? 30 : 60);
        onResult?.(r, text);
      } else if (d.type === 'error' && d.text !== 'no-speech') { stop(); label.textContent = d.text === 'unavailable' ? 'Speech check works in the Islamify app' : 'Didn\'t catch that — tap to try again'; }
    });
    native.startSpeech('ar-EG');
    timer = setTimeout(() => { if (on) { stop(); label.textContent = 'Didn\'t hear anything — tap to try again'; } }, 9000);
  }
  mic.onclick = () => (on ? stop() : start());
  const el = h('div', { class: 'speak-check' }, line, h('div', { class: 'sc-row' }, mic, label), heard);
  el.cleanup = stop;
  return el;
}

// ---------- home ----------
export default function masriHome(root) {
  const page = h('div', { class: 'page masri' });
  root.append(page);
  const draw = () => {
    const m = getM(), p = prefs();
    const learned = learnedIds(m).length, due = dueItems(m).length, fresh = newItems(null, p.perDay, m).length;
    const st = streak();
    const next = UNITS.find((u) => u.items.some((_, i) => !m[`${u.id}:${i}`])) || UNITS[0];
    page.replaceChildren(
      header('Egyptian Arabic', { sub: 'Masri · speak like Cairo', right: h('button', { class: 'icon-btn', onclick: () => settingsSheet(draw) }, icon('settings', 20)) }),
      h('a', { class: 'card cls-row cls-entry', href: '#/class/arabic' }, h('div', { class: 'cls-av' }, icon('user', 22)),
        h('div', { class: 'grow' }, h('b', null, "Today's class with Ustaz Masri"), h('small', null, 'Your tutor picks the lesson and leads you step by step')), icon('right', 18, 'chev')),
      h('section', { class: 'card ms-hero' },
        h('div', { class: 'ms-top' },
          h('div', { class: 'ring-wrap' }, ring(learned / ALL.length, 76, 7), h('div', { class: 'rw-c' }, h('b', null, learned), h('small', null, 'of ' + ALL.length))),
          h('div', { class: 'grow' }, h('h2', null, learned ? 'Today\'s practice' : 'Start speaking Masri'),
            h('small', { class: 'muted' }, learned ? `${due} to review · ${fresh} new · 🔥 ${st} day${st === 1 ? '' : 's'}` : 'Listen, repeat, recall — 10 minutes a day'))),
        due || fresh ? h('a', { class: 'btn primary block', href: '#/masri/today' }, icon('play', 16), due ? `Start · ${due + fresh} cards` : `Learn ${fresh} new phrases`)
          : h('p', { class: 'muted center' }, 'All done for today ✓ — chat with the tutor or replay a dialogue')),
      h('a', { class: 'card ms-tutor', href: '#/masri/tutor/free' },
        h('div', { class: 'ms-tutor-ic' }, '🧑🏽‍🏫'),
        h('div', { class: 'grow' }, h('b', null, 'Talk with Ustaz Masri'), h('small', { class: 'muted' }, 'AI speaking partner · corrects you gently')),
        icon('right', 18, 'chev')),
      h('div', { class: 'ms-scenes' }, SCENES.map((s) => h('a', { class: 'chip', href: `#/masri/tutor/${s.id}` }, s.emoji + ' ' + s.title))),
      h('a', { class: 'card ms-rules', href: '#/masri/rules' },
        h('div', { class: 'cat-ic' }, 'ق→ء'),
        h('div', { class: 'grow' }, h('b', null, 'Fusha → Masri'), h('small', { class: 'muted' }, 'You already read Arabic — learn the 12 changes')),
        icon('right', 18, 'chev')),
      h('h3', { class: 'sec-title' }, 'Units'),
      h('div', { class: 'ms-units' }, UNITS.map((u) => {
        const n = u.items.filter((_, i) => m[`${u.id}:${i}`]).length;
        return h('a', { class: 'card ms-unit' + (u === next ? ' next' : '') + (n === u.items.length ? ' done' : ''), href: `#/masri/unit/${u.id}` },
          h('div', { class: 'ms-emoji' }, u.emoji),
          h('div', { class: 'grow' }, h('b', null, u.title), h('small', { class: 'muted' }, u.goal),
            h('div', { class: 'bar' }, h('i', { style: { width: (n / u.items.length) * 100 + '%' } }))),
          h('small', { class: 'ms-count' }, n === u.items.length ? '✓' : `${n}/${u.items.length}`));
      })),
      h('details', { class: 'card ms-how' }, h('summary', null, 'How this works (and why)'),
        h('ul', null,
          h('li', null, h('b', null, 'Listen first. '), 'Every phrase has an Egyptian voice. You hear it before you read it — that\'s how you get the accent.'),
          h('li', null, h('b', null, 'Shadow. '), 'Say it right after the voice. Your phone checks you word by word.'),
          h('li', null, h('b', null, 'Recall, spaced out. '), 'Reviews make you remember (hear → meaning, English → say it), on the day you\'re about to forget. Research shows this beats re-reading by far.'),
          h('li', null, h('b', null, 'Phrases, not word lists. '), 'You learn what people actually say, by situation.'),
          h('li', null, h('b', null, 'Talk. '), 'Role-play with the tutor; it only speaks Masri, at your level, and fixes your mistakes.'),
          h('li', null, h('b', null, 'Outside the app: '), 'watch Egyptian shows or YouTube you half-understand, with Arabic subtitles — 15 minutes a day of listening makes everything here stick.'))),
    );
  };
  draw();
}

function settingsSheet(onSave) {
  sheet((close) => {
    const p = prefs();
    return h('div', { class: 'ai-settings' },
      h('div', { class: 'set-row' }, h('span', null, 'New phrases per day'), segmented([[3, '3'], [5, '5'], [8, '8'], [12, '12']], p.perDay, (v) => setPrefs({ perDay: v }))),
      h('div', { class: 'set-row' }, h('span', null, 'Voice'), segmented([['m', 'Male'], ['f', 'Female']], p.voice, (v) => setPrefs({ voice: v }))),
      h('div', { class: 'set-row' }, h('span', null, 'Show Franco (3arabizi)'), toggle(p.fr, (v) => setPrefs({ fr: v }))),
      h('div', { class: 'set-row' }, h('span', null, 'Show English'), toggle(p.en, (v) => setPrefs({ en: v }))),
      h('button', { class: 'btn primary block', onclick: () => { close(); onSave?.(); } }, 'Done'));
  }, { title: 'Masri settings' });
}

// ---------- rules ----------
export function masriRules(root) {
  root.append(h('div', { class: 'page masri' },
    header('Fusha → Masri', { sub: 'What changes from Qur\'anic Arabic' }),
    h('p', { class: 'muted ms-intro' }, 'You can already read Arabic. Egyptian keeps most words but changes a few sounds and the little grammar words. Learn these and thousands of words you know become Egyptian.'),
    RULES.map((r, i) => h('section', { class: 'card ms-rule' },
      h('h3', null, h('span', { class: 'ms-num' }, i + 1), r.t),
      h('p', { class: 'muted' }, r.d),
      r.ex.map(([ar, fr, en, fu]) => h('div', { class: 'ms-ex' }, playBtn(ar, { small: true }),
        h('div', { class: 'grow' }, h('b', { class: 'arabic' }, ar), h('small', null, fr + ' · ' + en)),
        fu ? h('small', { class: 'ms-fusha' }, 'Fusha: ' + fu) : null))))));
}

// ---------- unit ----------
export function masriUnit(root, id) {
  const u = unitOf(id);
  const page = h('div', { class: 'page masri' });
  root.append(page);
  if (!u) { page.append(header('Masri'), emptyState('info', 'Not found', '', null)); return; }
  const m = getM(), p = prefs();
  const left = u.items.filter((_, i) => !m[`${u.id}:${i}`]).length;
  const learned = u.items.length - left;
  page.append(
    header(u.emoji + ' ' + u.title, { sub: u.goal }),
    h('div', { class: 'ms-actions' },
      left ? h('a', { class: 'btn primary', href: `#/masri/learn/${u.id}` }, icon('play', 16), `Learn ${Math.min(left, p.perDay)} new`) : null,
      learned ? h('a', { class: 'btn ghost', href: `#/masri/practice/${u.id}` }, icon('repeat', 16), 'Practice') : null,
      h('a', { class: 'btn ghost', href: `#/masri/dialog/${u.id}` }, '🎧 Dialogue')),
    h('section', { class: 'card ms-list' }, u.items.map((it, i) => h('div', { class: 'ms-row' },
      playBtn(it[0], { small: true }),
      h('div', { class: 'grow' }, h('b', { class: 'arabic' }, it[0]), p.fr ? h('small', { class: 'ms-fr' }, it[1]) : null, h('small', { class: 'muted' }, it[2])),
      h('span', { class: 'mem-dot' + (m[`${u.id}:${i}`] ? (m[`${u.id}:${i}`].iv >= 21 ? ' strong' : ' on') : '') })))));
}

// ---------- dialogue (listening: first without text) ----------
export function masriDialog(root, id) {
  const u = unitOf(id);
  const page = h('div', { class: 'page masri' });
  root.append(page);
  if (!u) return;
  let hide = !LS.get('masri:heard:' + id, false);
  const voiceOf = (s) => (s === 'A' ? 'm' : 'b');
  u.dialog.forEach(([s, ar]) => preload(ar, voiceOf(s)));
  const list = h('div', { class: 'ms-dialog' });
  const draw = () => {
    const p = prefs();
    list.replaceChildren(...u.dialog.map(([s, ar, fr, en], i) => {
      const b = h('button', { class: 'ms-bub ' + (s === 'A' ? 'a' : 'b'), dataset: { i } },
        h('div', { class: 'ms-spk' }, s === 'A' ? '🧔🏽' : '👳🏽‍♂️'),
        hide ? h('div', { class: 'ms-wave' }, '▶ ', h('span', null, '•••')) : h('div', null, h('div', { class: 'arabic', dir: 'rtl' }, ar), p.fr ? h('small', { class: 'ms-fr' }, fr) : null, p.en ? h('small', { class: 'muted' }, en) : null));
      b.onclick = () => say(ar, { voice: voiceOf(s), btn: b });
      return b;
    }));
  };
  let playing = false;
  const playAll = h('button', { class: 'btn primary', onclick: async () => {
    if (playing) { playing = false; stopAudio(); playAll.lastChild.textContent = 'Play all'; return; }
    playing = true; playAll.lastChild.textContent = 'Stop';
    for (let i = 0; i < u.dialog.length && playing; i++) {
      const el = list.children[i]; el.classList.add('now'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await say(u.dialog[i][1], { voice: voiceOf(u.dialog[i][0]) });
      el.classList.remove('now');
      await new Promise((r) => setTimeout(r, 450));
    }
    if (playing) LS.set('masri:heard:' + id, true);
    playing = false; playAll.lastChild.textContent = 'Play all';
  } }, icon('play', 16), h('span', null, 'Play all'));
  const textBtn = h('button', { class: 'btn ghost', onclick: () => { hide = !hide; textBtn.textContent = hide ? 'Show text' : 'Hide text'; draw(); } }, hide ? 'Show text' : 'Hide text');
  page.append(header('🎧 ' + u.title, { sub: 'Dialogue' }),
    h('p', { class: 'muted ms-intro' }, hide ? 'Listen first without reading. How much do you catch? Then show the text.' : 'Tap any line to hear it again.'),
    h('div', { class: 'ms-actions' }, playAll, textBtn), list,
    h('a', { class: 'btn ghost block', href: `#/masri/tutor/free` }, '💬 Practise this with the tutor'));
  draw();
  return () => { playing = false; stopAudio(); };
}

// ---------- session: learn new, listen & speak reviews ----------
export async function masriSession(root, kind, unitId) {
  const page = h('div', { class: 'page session masri' });
  root.append(page);
  const p = prefs(), m = getM();
  let steps = [];
  const fresh = kind === 'practice' ? [] : newItems(kind === 'learn' ? unitId : null, p.perDay, m);
  if (kind === 'today') steps.push(...dueItems(m).slice(0, 40).map((it, k) => ({ it, type: k % 2 ? 'speak' : 'listen' })));
  if (kind === 'practice') {
    const items = ALL.filter((x) => x.unit === unitId && m[x.id]).sort(() => Math.random() - 0.5);
    steps.push(...items.map((it, k) => ({ it, type: k % 2 ? 'speak' : 'listen', practice: true })));
  }
  steps.push(...fresh.map((it) => ({ it, type: 'learn' })));
  steps.push(...fresh.map((it) => ({ it, type: 'listen', isNew: true })).sort(() => Math.random() - 0.5));
  steps.push(...fresh.map((it) => ({ it, type: 'speak', isNew: true })).sort(() => Math.random() - 0.5));
  if (!steps.length) {
    page.append(header('Masri'), emptyState('check', 'All done for today', 'Come back tomorrow for your reviews — or talk with the tutor.', h('a', { class: 'btn primary', href: '#/masri/tutor/free' }, 'Talk with the tutor')));
    return;
  }

  let idx = 0, correct = 0, graded = 0, cleanupStep = null;
  const listenOk = {};
  const progress = h('div', { class: 'ses-progress' }, h('i'));
  const stage = h('div', { class: 'stage ms-stage' });
  const count = h('small', { class: 'step-count' });
  page.append(h('header', { class: 'topbar' },
    h('button', { class: 'icon-btn', onclick: () => history.back() }, icon('x')),
    h('div', { class: 'topbar-title' }, h('div', null, kind === 'learn' ? unitOf(unitId)?.title : kind === 'practice' ? 'Practice' : 'Today'), count),
    h('span', { class: 'icon-btn ghost' })), progress, stage);

  const textBlock = (it, opts = {}) => h('div', { class: 'ms-card-text' },
    h('div', { class: 'ms-ar arabic', dir: 'rtl' }, it.ar),
    p.fr || opts.fr ? h('div', { class: 'ms-fr big' }, it.fr) : null,
    p.en || opts.en ? h('div', { class: 'ms-en' }, it.en) : null,
    it.note && opts.note !== false ? h('div', { class: 'ms-note' }, '💡 ' + it.note) : null);

  function next() { cleanupStep?.(); cleanupStep = null; stopAudio(); idx++; show(); }
  function gradeRow(it, rec) {
    return h('div', { class: 'grade-btns' }, ['Again', 'Hard', 'Good', 'Easy'].map((l, q) => h('button', {
      class: 'gbtn g' + q + (q === rec ? ' rec' : ''), onclick: () => { grade(it.id, q); graded++; if (q >= 2) correct++; haptic(15); next(); },
    }, l)));
  }

  function show() {
    if (idx >= steps.length) return finish();
    progress.firstChild.style.width = (idx / steps.length) * 100 + '%';
    count.textContent = `${idx + 1} of ${steps.length}`;
    const { it, type, isNew } = steps[idx];
    const nx = steps[idx + 1]; if (nx) preload(nx.it.ar);
    const u = unitOf(it.unit);
    const badge = h('div', { class: 'step-head' }, h('span', { class: 'badge ' + (isNew || type === 'learn' ? 'new' : 'review') },
      type === 'learn' ? 'New phrase' : type === 'listen' ? '👂 Listen' : '🗣️ Say it'), h('small', { class: 'muted' }, u.emoji + ' ' + u.title));

    if (type === 'learn') {
      const sc = speakCheck(it.ar);
      cleanupStep = sc.cleanup;
      stage.replaceChildren(badge,
        h('section', { class: 'card ms-learn' }, textBlock(it, { fr: true, en: true }),
          h('div', { class: 'ms-audio' }, playBtn(it.ar), slowBtn(it.ar))),
        h('p', { class: 'muted center xs' }, 'Listen, then say it out loud (shadowing):'), sc,
        h('button', { class: 'btn primary block', onclick: next }, 'Got it', icon('right', 16)));
      (async () => { await say(it.ar); await new Promise((r) => setTimeout(r, 500)); if (steps[idx]?.it === it) say(it.ar); })();
      return;
    }

    if (type === 'listen') {
      const others = ALL.filter((x) => x.en !== it.en).sort(() => Math.random() - 0.5);
      const sameUnit = others.filter((x) => x.unit === it.unit).slice(0, 2);
      const opts = [it, ...sameUnit, ...others.filter((x) => !sameUnit.includes(x)).slice(0, 3 - sameUnit.length)].sort(() => Math.random() - 0.5);
      const reveal = h('div', { class: 'ms-reveal hidden' });
      let answered = false;
      const choices = h('div', { class: 'ms-choices' }, opts.map((o) => {
        const b = h('button', { class: 'ms-choice' }, o.en);
        b.onclick = () => {
          if (answered) return; answered = true;
          const ok = o === it;
          b.classList.add(ok ? 'right' : 'wrong');
          if (!ok) choices.querySelectorAll('.ms-choice')[opts.indexOf(it)].classList.add('right');
          haptic(ok ? 20 : 70);
          listenOk[it.id] = ok;
          reveal.replaceChildren(textBlock(it, { en: false }), isNew ? h('button', { class: 'btn primary block', onclick: next }, 'Next', icon('right', 16))
            : h('div', null, h('p', { class: 'muted center xs' }, ok ? 'Right! How easy was it?' : 'It comes back soon.'), gradeRow(it, ok ? 2 : 0)));
          reveal.classList.remove('hidden');
          say(it.ar);
        };
        return b;
      }));
      const big = playBtn(it.ar); big.classList.add('huge');
      stage.replaceChildren(badge, h('p', { class: 'ms-q' }, 'What does it mean?'), h('div', { class: 'ms-audio center' }, big, slowBtn(it.ar)), choices, reveal);
      setTimeout(() => big.click(), 250);
      return;
    }

    // speak: English → say it in Masri
    const reveal = h('div', { class: 'ms-reveal hidden' });
    const gradeBox = h('div');
    let shown = false, best = null;
    const sc = speakCheck(it.ar, (r) => {
      best = Math.max(best ?? 0, r.accuracy);
      showAnswer(false);
    });
    sc.classList.add('masked');
    cleanupStep = sc.cleanup;
    function showAnswer(peeked) {
      if (!shown) { shown = true; reveal.classList.remove('hidden'); sc.classList.remove('masked'); peekBtn.remove(); say(it.ar); }
      const listenMiss = isNew && listenOk[it.id] === false;
      let rec = best == null ? (peeked ? 0 : 1) : best >= 0.95 ? 3 : best >= 0.75 ? 2 : best >= 0.5 ? 1 : 0;
      if (peeked && best == null) rec = 0;
      if (listenMiss) rec = Math.min(rec, 1);
      gradeBox.replaceChildren(h('p', { class: 'muted center xs' }, best == null ? 'Did you know it?' : `Your score: ${Math.round(best * 100)}%`), gradeRow(it, rec));
    }
    const peekBtn = h('button', { class: 'btn ghost block', onclick: () => showAnswer(true) }, icon('eye', 16), 'Show answer');
    reveal.append(textBlock(it, { en: false }), h('div', { class: 'ms-audio' }, playBtn(it.ar), slowBtn(it.ar)));
    stage.replaceChildren(badge,
      h('p', { class: 'ms-q' }, 'Say it in Egyptian:'),
      h('section', { class: 'card ms-prompt' }, h('div', { class: 'ms-en big' }, it.en), it.note ? h('small', { class: 'muted' }, it.note) : null),
      sc, reveal, gradeBox, peekBtn);
  }

  function finish() {
    progress.firstChild.style.width = '100%';
    const n = learnedIds().length;
    celebrate('أحسنت! Well done');
    stage.replaceChildren(h('div', { class: 'finish' }, h('div', { class: 'big-ic gold' }, icon('star', 40)), h('h2', null, 'Mabrook — done!'),
      h('p', { class: 'muted' }, `${graded} practised${graded ? ` · ${Math.round((correct / graded) * 100)}% good` : ''} · ${n} phrases learned in total`),
      h('a', { class: 'btn primary block', href: '#/masri/tutor/free' }, '💬 Use them with the tutor'),
      h('a', { class: 'btn ghost block', href: '#/masri' }, 'Back')));
  }
  show();
  return () => { cleanupStep?.(); stopAudio(); };
}

// ---------- AI tutor ----------
function parseTutor(t) {
  const o = {};
  let key = null;
  for (const raw of t.split('\n')) {
    const mm = /^\s*\**(AR|FR|EN|FIX|TIP)\**\s*[:：]\s*(.*)$/.exec(raw);
    if (mm) { key = mm[1].toLowerCase(); o[key] = mm[2].trim(); }
    else if (key && raw.trim()) o[key] += ' ' + raw.trim();
  }
  if (!o.ar && !o.en) o.ar = t.trim();
  return o;
}

export function masriTutor(root, sceneId) {
  const scene = SCENES.find((s) => s.id === sceneId) || SCENES[0];
  const store = 'masri:chat:' + scene.id;
  let msgs = LS.get(store, []);
  const page = h('div', { class: 'page chat masri-chat' });
  root.append(page);
  const list = h('div', { class: 'chat-list' });
  const input = h('textarea', { class: 'chat-input', rows: 1, placeholder: 'Reply in Masri…' });
  const send = h('button', { class: 'chat-send' }, icon('right', 20));
  const mic = h('button', { class: 'chat-mic' }, icon('mic', 20));
  let busy = false, ctrl = null, voiceOn = false, offSpeech = null;

  const context = () => {
    const known = learnedIds().slice(-60).map((id) => byId[id].ar).join(' | ');
    return { scene: scene.scene, known, level: level(learnedIds().length) };
  };
  function bubble(msg, i) {
    if (msg.role === 'user') return msg.hidden ? null : h('div', { class: 'msg-u' }, h('div', { class: 'bubble u', dir: 'auto' }, msg.content));
    const o = parseTutor(msg.content), p = prefs();
    const card = h('div', { class: 'ms-tmsg' },
      h('div', { class: 'ms-trow' }, o.ar ? playBtn(o.ar, { small: true, device: true }) : null, h('div', { class: 'arabic ms-tar', dir: 'rtl' }, o.ar || '…')),
      o.fr && p.fr ? h('div', { class: 'ms-fr' }, o.fr) : null,
      o.en ? (p.en ? h('div', { class: 'muted ms-ten' }, o.en) : h('button', { class: 'linkish', onclick: (e) => { e.target.replaceWith(h('div', { class: 'muted ms-ten' }, o.en)); } }, 'Show meaning')) : null,
      o.fix ? h('div', { class: 'ms-fix' }, h('b', null, '✏️ Better: '), o.fix) : null,
      o.tip ? h('div', { class: 'ms-tip' }, h('b', null, '💡 '), o.tip) : null);
    return h('div', { class: 'msg-a', dataset: { i } }, h('div', { class: 'ms-tav' }, '🧑🏽‍🏫'), card);
  }
  function draw() {
    list.replaceChildren(...msgs.map(bubble).filter(Boolean));
    list.lastChild?.scrollIntoView({ block: 'end' });
  }
  async function ask(text, hidden) {
    if (busy) return;
    if (text) msgs.push({ role: 'user', content: text, hidden });
    busy = true; send.classList.add('stop');
    const live = { role: 'assistant', content: '' };
    msgs.push(live); draw();
    const liveEl = list.lastChild;
    ctrl = new AbortController();
    try {
      const out = await ai.chatStream(msgs.slice(0, -1).slice(-16).map(({ role, content }) => ({ role, content })), context(), (t) => {
        live.content = t; const nb = bubble(live, msgs.length - 1); liveEl.replaceChildren(...nb.childNodes); list.lastChild?.scrollIntoView({ block: 'end' });
      }, ctrl.signal, { mode: 'masri' });
      live.content = out;
      const o = parseTutor(out);
      if (o.ar) say(o.ar, { device: true });
    } catch (e) {
      if (e.name !== 'AbortError') { msgs.pop(); toast(e.message || 'Tutor unavailable'); }
    }
    busy = false; send.classList.remove('stop'); ctrl = null;
    msgs = msgs.filter((x) => x.content);
    LS.set(store, msgs.slice(-40));
    draw();
  }
  send.onclick = () => {
    if (busy) { ctrl?.abort(); return; }
    const t = input.value.trim(); if (!t) return;
    input.value = ''; ask(t);
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send.click(); } });
  mic.onclick = () => {
    if (voiceOn) { native.stopSpeech(); return; }
    stopAudio();
    voiceOn = true; mic.classList.add('on'); input.placeholder = 'بتسمعك… speak Masri';
    offSpeech = onNative('speech', (d) => {
      if (!voiceOn || !d) return;
      if (d.text) input.value = d.text;
      if (d.type === 'final' || d.type === 'error' || d.type === 'end') {
        voiceOn = false; mic.classList.remove('on'); input.placeholder = 'Reply in Masri…';
        offSpeech?.(); offSpeech = null; native.stopSpeech();
        if (d.type === 'final' && input.value.trim()) send.click();
      }
    });
    native.startSpeech('ar-EG');
  };
  const reset = () => { if (busy) return; msgs = []; LS.set(store, []); draw(); ask('(Start the role-play now with a short greeting and one simple question.)', true); };
  page.append(
    header(scene.emoji + ' ' + scene.title, { sub: 'Ustaz Masri · AI tutor', right: h('button', { class: 'icon-btn', onclick: reset }, icon('refresh', 20)) }),
    h('div', { class: 'ms-scenes inline' }, SCENES.map((s) => h('a', { class: 'chip' + (s === scene ? ' on' : ''), href: `#/masri/tutor/${s.id}` }, s.emoji + ' ' + s.title))),
    list,
    h('div', { class: 'chat-bar' }, h('div', { class: 'chat-row' }, mic, input, send)),
    h('p', { class: 'muted xs center ms-disc' }, "AI tutor — can make mistakes. Replies are read by your phone's voice."));
  draw();
  if (!msgs.length) ask('(Start the role-play now with a short greeting and one simple question.)', true);
  return () => { ctrl?.abort(); stopAudio(); if (voiceOn) native.stopSpeech(); offSpeech?.(); };
}
