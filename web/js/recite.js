// Recitation checker.
// Live mode: the phone's speech recognizer streams what you say; every segment is aligned
// word-by-word against the ayah text, so wrong, missed, unclear and repeated words are flagged
// exactly where they happen. Deep check: records you and has an AI transcriber check it.
import { h, icon, haptic, toast, sheet } from './ui.js';
import { native, onNative, isNative } from './bridge.js';
import { loadText, loadMeta, arNum, gOf } from './quran-data.js';
import { LS } from './store.js';
import { player } from './audio.js';
import { ai } from './ai.js';

/** Normalize Arabic for comparison: drop diacritics/Quranic marks/hamza and unify letter variants. */
export function norm(w) {
  return (w || '')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    .replace(/[^ا-ي]/g, '');
}

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
export function sim(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  return 1 - lev(a, b) / Math.max(a.length, b.length);
}

// Word statuses
export const S = { PENDING: 0, OK: 1, MISSED: 2, HINT: 3, WRONG: 4, NEAR: 5, FIXED: 6 };

/** Compare one heard word with one target word → S.OK | S.NEAR | S.WRONG */
export function judge(heard, target) {
  if (!heard || !target) return S.WRONG;
  if (heard === target) return S.OK;
  // The recognizer sometimes adds/drops the conjunction و/ف or the article ال
  const strip = (w) => w.replace(/^(و|ف)(?=..)/, '');
  if (strip(heard) === strip(target) && heard.length > 2 && target.length > 2) return S.NEAR;
  const d = lev(heard, target), L = Math.max(heard.length, target.length);
  if (L <= 4) return d <= 1 && L >= 3 ? S.NEAR : S.WRONG;
  const s = 1 - d / L;
  if (s >= 0.85) return S.OK; // spelling noise from the recognizer
  if (s >= 0.6) return S.NEAR;
  return S.WRONG;
}
const SCORE = { [S.OK]: 2, [S.NEAR]: 0.7, [S.WRONG]: -0.6 };
const INS = -0.75, DEL = -1.05;

/**
 * Follows the reciter through the target words using an alignment of every recognizer segment.
 * status[j]: S.* ; heard[j]: what was heard in place of word j (for wrong/near words).
 */
export class Matcher {
  constructor(target) { this.t = target; this.reset(); }
  reset() {
    const n = this.t.length;
    this.committed = new Array(n).fill(S.PENDING);
    this.cHeard = new Array(n).fill('');
    this.status = this.committed.slice();
    this.heard = this.cHeard.slice();
    this.base = 0; this.pos = 0;
    this.extras = 0; this.repeats = 0; this.everWrong = new Set();
    this.lastEvent = null;
  }

  /** Align heard words with target[s0..] (free start inside the look-back zone, free end). */
  align(rec, s0, lookback) {
    const t = this.t, m = rec.length, k = Math.min(t.length - s0, lookback + m + 6);
    const NEG = -1e9;
    const dp = Array.from({ length: m + 1 }, () => new Float64Array(k + 1).fill(NEG));
    const bt = Array.from({ length: m + 1 }, () => new Int8Array(k + 1));
    for (let j = 0; j <= k; j++) dp[0][j] = j <= lookback ? 0 : (j - lookback) * DEL;
    for (let i = 1; i <= m; i++) {
      dp[i][0] = dp[i - 1][0] + INS; bt[i][0] = 2;
      for (let j = 1; j <= k; j++) {
        const tw = t[s0 + j - 1];
        let best = dp[i - 1][j - 1] + SCORE[judge(rec[i - 1], tw)], b = 1;
        const ins = dp[i - 1][j] + INS; if (ins > best) { best = ins; b = 2; }
        const del = dp[i][j - 1] + (j <= lookback ? 0 : DEL); if (del > best) { best = del; b = 3; }
        // one heard word = two target words glued together
        if (j >= 2 && judge(rec[i - 1], t[s0 + j - 2] + tw) === S.OK) { const v = dp[i - 1][j - 2] + 3.6; if (v > best) { best = v; b = 4; } }
        // two heard words = one target word split apart
        if (i >= 2 && judge(rec[i - 2] + rec[i - 1], tw) === S.OK) { const v = dp[i - 2][j - 1] + 1.8; if (v > best) { best = v; b = 5; } }
        dp[i][j] = best; bt[i][j] = b;
      }
    }
    let jEnd = 0;
    for (let j = 1; j <= k; j++) if (dp[m][j] > dp[m][jEnd] + 1e-9) jEnd = j;
    // backtrack
    const ops = [];
    let i = m, j = jEnd;
    while (i > 0 || j > 0) {
      const b = i === 0 ? 3 : j === 0 ? 2 : bt[i][j];
      if (b === 1) { ops.push({ j: s0 + j - 1, st: judge(rec[i - 1], t[s0 + j - 1]), w: rec[i - 1], i: i - 1 }); i--; j--; }
      else if (b === 2) { ops.push({ ins: true, w: rec[i - 1], i: i - 1 }); i--; }
      else if (b === 3) { if (j > lookback) ops.push({ j: s0 + j - 1, st: S.MISSED, i }); j--; }
      else if (b === 4) { ops.push({ j: s0 + j - 1, st: S.OK, i: i - 1 }, { j: s0 + j - 2, st: S.OK, i: i - 1 }); i--; j -= 2; }
      else { ops.push({ j: s0 + j - 1, st: S.OK, i: i - 2 }); i -= 2; j--; }
    }
    return { ops: ops.reverse(), end: s0 + jEnd };
  }

  update(text, final) {
    const rec = (text || '').split(/\s+/).map(norm).filter(Boolean);
    const st = this.committed.slice(), hd = this.cHeard.slice();
    let pos = this.base;
    this.lastEvent = null;
    if (rec.length) {
      const lookback = Math.min(this.base, 4);
      const s0 = this.base - lookback;
      const { ops, end } = this.align(rec, s0, lookback);
      const lastI = rec.length - 1;
      let repeats = 0, extras = 0;
      for (const op of ops) {
        if (op.ins) {
          // a heard word that repeats something already recited is a repeat, not an error
          if (this.t.slice(Math.max(0, this.base - 8), this.base + 1).some((tw) => judge(op.w, tw) === S.OK)) repeats++; else extras++;
          continue;
        }
        const j = op.j;
        if (j < this.base) {
          // look-back zone: only allow corrections of earlier mistakes
          if (op.st === S.OK && [S.WRONG, S.NEAR, S.MISSED].includes(st[j])) { st[j] = S.FIXED; if (final) this.lastEvent = { type: 'fixed', j }; }
          continue;
        }
        // While a segment is still streaming, its last word may be half-heard: don't judge it yet.
        if (!final && op.i === lastI && op.st !== S.OK) { continue; }
        if (!final && op.st === S.MISSED && ops.indexOf(op) === ops.length - 1) continue;
        st[j] = op.st;
        if (op.st === S.WRONG || op.st === S.NEAR) hd[j] = op.w;
        if (final && (op.st === S.WRONG || op.st === S.MISSED)) { this.everWrong.add(j); this.lastEvent = { type: op.st === S.WRONG ? 'wrong' : 'missed', j, w: op.w }; }
      }
      pos = Math.max(this.base, end);
      while (pos > this.base && st[pos - 1] === S.PENDING) pos--;
      if (final) { this.repeats += repeats; this.extras += extras; }
    }
    this.status = st; this.heard = hd; this.pos = pos;
    if (final) { this.committed = st.slice(); this.cHeard = hd.slice(); this.base = pos; }
    return st;
  }

  hint() {
    if (this.base >= this.t.length) return;
    this.committed[this.base] = S.HINT;
    this.base++;
    this.status = this.committed.slice();
    this.pos = this.base;
  }
  /** Stop here: anything not recited counts as missed. */
  finish() {
    for (let k = this.base; k < this.t.length; k++) if (!this.committed[k]) this.committed[k] = S.MISSED;
    this.base = this.pos = this.t.length;
    this.status = this.committed.slice();
  }
  get done() { return this.pos >= this.t.length; }
  result() {
    const s = this.status, total = s.length;
    const c = (x) => s.filter((v) => v === x).length;
    const ok = c(S.OK), fixed = c(S.FIXED), near = c(S.NEAR), wrong = c(S.WRONG), missed = c(S.MISSED), hinted = c(S.HINT);
    const score = total ? (ok + fixed * 0.75 + near * 0.5) / total : 0;
    return { total, ok, fixed, near, wrong, missed, skipped: missed, hinted, repeats: this.repeats, extras: this.extras, accuracy: score, mistakes: wrong + missed + hinted };
  }
}

// ---- Mistake memory (feeds "weak ayahs" in hifz) ----
export const mistakeLog = () => LS.get('recite:mistakes', {});
function logMistakes(words, status) {
  const byG = {};
  words.forEach((w, i) => {
    const bad = [S.WRONG, S.MISSED, S.HINT].includes(status[i]) ? 1 : 0;
    byG[w.g] ||= { bad: 0, words: [] };
    if (bad) { byG[w.g].bad++; byG[w.g].words.push(w.i); }
  });
  LS.update('recite:mistakes', {}, (all) => {
    for (const [g, v] of Object.entries(byG)) {
      if (v.bad) all[g] = { n: (all[g]?.n || 0) + 1, words: v.words, at: Date.now() };
      else if (all[g]) { all[g].clean = (all[g].clean || 0) + 1; if (all[g].clean >= 2) delete all[g]; }
    }
    return all;
  });
}

const LABEL = {
  [S.OK]: ['Correct', 'ok'], [S.FIXED]: ['Corrected by you', 'fixed'], [S.NEAR]: ['Unclear — check pronunciation', 'near'],
  [S.WRONG]: ['Wrong word', 'wrong'], [S.MISSED]: ['Skipped', 'skip'], [S.HINT]: ['Revealed with a hint', 'hint'], [S.PENDING]: ['Not recited yet', ''],
};

/**
 * Recite view. ayahs: [{s, a}] — returns an element with el.cleanup().
 * opts: { hidden, onComplete(result), compact }
 */
export async function reciteView(ayahs, opts = {}) {
  const [simple, clean] = await Promise.all([loadText('quran-simple'), loadText('quran-clean'), loadMeta()]);
  const words = [];
  for (const { s, a } of ayahs) {
    const d = simple[s - 1][a - 1].split(/\s+/), c = clean[s - 1][a - 1].split(/\s+/);
    d.forEach((w, i) => words.push({ disp: w, n: norm(c[i] ?? w), s, a, g: gOf(s, a), i, end: i === d.length - 1 }));
  }
  const m = new Matcher(words.map((w) => w.n));
  let hidden = opts.hidden !== false, listening = false, finished = false;

  const spans = words.map((w, i) => h('span', { class: 'w', onclick: () => wordSheet(i) }, w.disp));
  const textBox = h('div', { class: 'recite-text arabic', dir: 'rtl' });
  words.forEach((w, i) => {
    textBox.append(spans[i], ' ');
    if (w.end) textBox.append(h('span', { class: 'aend' }, '۝' + arNum(w.a)), ' ');
  });
  const heard = h('div', { class: 'recite-heard' }, '');
  const status = h('div', { class: 'recite-status' }, isNative ? 'Tap the mic and start reciting' : 'Tap the mic to recite (works best in the Islamify app)');
  const tally = h('div', { class: 'recite-tally' });
  const micBtn = h('button', { class: 'mic-btn', 'aria-label': 'Start reciting' }, icon('mic', 30));
  const eyeBtn = h('button', { class: 'round-btn', title: 'Show / hide words' }, icon(hidden ? 'eye' : 'eyeOff'));
  const hintBtn = h('button', { class: 'round-btn', title: 'Reveal next word' }, icon('sparkle'));
  const doneBtn = h('button', { class: 'round-btn', title: 'Finish here' }, icon('check'));
  const meter = h('div', { class: 'mic-level' });
  const report = h('div', { class: 'recite-report hidden' });

  function paint() {
    const st = m.status;
    spans.forEach((sp, i) => {
      const s = st[i];
      const cls = LABEL[s][1];
      sp.className = 'w' + (cls ? ' ' + cls : '') + (!s && hidden ? ' hid' : '') + (!s && i === m.pos && listening ? ' cur' : '');
      if ((s === S.WRONG || s === S.NEAR) && m.heard[i]) sp.dataset.heard = m.heard[i]; else delete sp.dataset.heard;
    });
    const r = m.result();
    tally.replaceChildren(
      h('span', { class: 't-ok' }, icon('check', 13), r.ok + r.fixed),
      r.wrong ? h('span', { class: 't-wrong' }, icon('x', 13), r.wrong) : null,
      r.missed ? h('span', { class: 't-skip' }, icon('minus', 13), r.missed) : null,
      r.near ? h('span', { class: 't-near' }, '~', r.near) : null);
    const cur = spans[Math.min(m.pos, spans.length - 1)];
    if (cur && listening) {
      const rc = cur.getBoundingClientRect();
      if (rc.top < 90 || rc.bottom > window.innerHeight - 240) cur.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function wordSheet(i) {
    const w = words[i], s = m.status[i];
    if (!s && hidden && !finished) return; // don't spoil hidden words
    sheet((close) => h('div', { class: 'word-sheet' },
      h('div', { class: 'ws-word arabic' }, w.disp),
      h('div', { class: 'ws-status ' + LABEL[s][1] }, LABEL[s][0]),
      m.heard[i] && (s === S.WRONG || s === S.NEAR) ? h('p', { class: 'ws-heard' }, 'Heard: ', h('b', { class: 'arabic' }, m.heard[i])) : null,
      s === S.NEAR ? h('p', { class: 'muted xs' }, 'The recognizer heard something close but not exact. Listen to the qari and compare your pronunciation.') : null,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn ghost', onclick: () => { player.play([w.g]); } }, icon('play', 16), `Listen ${w.s}:${w.a}`),
        h('button', { class: 'btn primary', onclick: () => { close(); retryFrom(i); } }, icon('refresh', 16), 'Recite from here'))),
    { title: `Ayah ${w.s}:${w.a} · word ${w.i + 1}` });
  }

  function retryFrom(i) {
    // re-open the words from this ayah's first word onward
    let k = i; while (k > 0 && words[k - 1].g === words[i].g) k--;
    for (let j = k; j < words.length; j++) { m.committed[j] = S.PENDING; m.cHeard[j] = ''; }
    m.base = m.pos = k; m.status = m.committed.slice(); m.heard = m.cHeard.slice();
    finished = false; report.classList.add('hidden'); heard.textContent = '';
    paint(); if (!listening) start();
  }

  function buildReport() {
    const r = m.result();
    const bad = words.map((w, i) => ({ w, i, s: m.status[i] })).filter((x) => [S.WRONG, S.MISSED, S.NEAR, S.HINT, S.FIXED].includes(x.s));
    if (!bad.length) { report.replaceChildren(h('div', { class: 'rr-clean' }, icon('check', 18), 'Flawless — every word recited correctly. MashaAllah!')); report.classList.remove('hidden'); return; }
    const row = ({ w, i, s }) => h('button', { class: 'rr-row ' + LABEL[s][1], onclick: () => wordSheet(i) },
      h('span', { class: 'rr-type' }, LABEL[s][0].split(' —')[0]),
      h('span', { class: 'rr-word arabic' }, w.disp),
      m.heard[i] && s !== S.FIXED ? h('span', { class: 'rr-heard' }, 'heard ', h('b', { class: 'arabic' }, m.heard[i])) : h('span', { class: 'rr-heard' }),
      h('small', { class: 'muted' }, `${w.s}:${w.a}`));
    const badGs = [...new Set(bad.filter((x) => x.s !== S.FIXED).map((x) => x.w.g))];
    report.replaceChildren(
      h('div', { class: 'rr-head' }, h('b', null, 'Review your mistakes'), h('small', { class: 'muted' }, `${r.wrong} wrong · ${r.missed} skipped · ${r.near} unclear${r.fixed ? ` · ${r.fixed} self-corrected` : ''}`)),
      h('div', { class: 'rr-list' }, bad.map(row)),
      badGs.length ? h('div', { class: 'btn-row' },
        h('button', { class: 'btn ghost sm', onclick: () => player.play(badGs, { repeat: 2 }) }, icon('play', 14), 'Hear correct recitation'),
        h('button', { class: 'btn ghost sm', onclick: () => retryFrom(bad.find((x) => x.s !== S.FIXED).i) }, icon('refresh', 14), 'Retry from first mistake')) : null);
    report.classList.remove('hidden');
  }

  function complete() {
    if (finished) return;
    finished = true;
    stop();
    hidden = false;
    paint();
    haptic(30);
    logMistakes(words, m.status);
    buildReport();
    opts.onComplete?.(m.result());
  }

  function start() {
    if (finished) return;
    listening = true;
    micBtn.classList.add('on');
    status.textContent = 'Getting ready…';
    native.keepAwake(true);
    native.startSpeech('ar-SA');
    paint();
  }
  function stop() {
    if (!listening) return;
    listening = false;
    micBtn.classList.remove('on');
    status.textContent = finished ? '' : 'Paused — tap the mic to continue';
    native.stopSpeech();
    native.keepAwake(false);
    paint();
  }

  function announce() {
    const e = m.lastEvent;
    if (!e) return;
    const w = words[e.j];
    if (e.type === 'wrong') { native.vibrate(70); status.innerHTML = ''; status.append(h('span', { class: 'st-wrong' }, '✗ Wrong word: '), h('b', { class: 'arabic' }, w.disp)); }
    else if (e.type === 'missed') { native.vibrate(50); status.innerHTML = ''; status.append(h('span', { class: 'st-skip' }, '⤼ You skipped: '), h('b', { class: 'arabic' }, w.disp)); }
    else if (e.type === 'fixed') { status.textContent = '✓ Corrected — well done'; }
  }

  const off = onNative('speech', (d) => {
    if (!listening || !d) return;
    if (d.type === 'ready') status.textContent = 'Listening… recite now';
    else if (d.type === 'partial' || d.type === 'final') {
      if (d.text) heard.textContent = d.text;
      m.update(d.text || '', d.type === 'final');
      if (d.type === 'final') announce();
      paint();
      if (m.done) complete();
    } else if (d.type === 'level') {
      meter.style.setProperty('--lvl', Math.min(1, (d.level || 0) / 10));
    } else if (d.type === 'error') {
      if (d.text === 'unavailable') { status.textContent = 'Speech recognition isn\'t available on this phone. Install/enable "Speech Services by Google", or use the ✦ hint button to self-check.'; stop(); }
      else if (d.text === 'permission' || d.text === 'not-allowed') { status.textContent = 'Microphone permission is needed.'; stop(); }
      else if (d.text === 'network') status.textContent = 'Weak connection — retrying…';
    } else if (d.type === 'end') { if (listening) { listening = false; micBtn.classList.remove('on'); paint(); } }
  });
  const offPerm = onNative('permission', (d) => { if (d?.which === 'mic' && !d.granted) { status.textContent = 'Microphone permission was denied. You can still self-check with hints.'; stop(); } });

  micBtn.onclick = () => { haptic(15); listening ? stop() : start(); };
  eyeBtn.onclick = () => { hidden = !hidden; eyeBtn.replaceChildren(icon(hidden ? 'eye' : 'eyeOff')); paint(); };
  hintBtn.onclick = () => { m.hint(); haptic(8); paint(); if (m.done) complete(); };
  doneBtn.onclick = () => { m.finish(); complete(); };

  // ---- Deep check: record, then an AI transcriber checks the whole recitation ----
  let rec = null;
  const deepBtn = ai.enabled && navigator.mediaDevices?.getUserMedia && window.MediaRecorder
    ? h('button', { class: 'deep-btn', onclick: () => (rec ? stopRecording() : startRecording()) }, icon('sparkle', 15), 'AI deep check') : null;
  async function startRecording() {
    if (listening) stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const chunks = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        status.textContent = 'Checking your recitation with AI…';
        deepBtn.disabled = true;
        try {
          const text = await ai.transcribe(blob);
          heard.textContent = text;
          m.reset(); m.update(text, true); m.finish();
          finished = false; complete();
          status.textContent = 'AI check complete — tap any red or yellow word for details';
        } catch (e) { status.textContent = 'AI check failed: ' + (e.message || e) + '. Live mode still works.'; }
        deepBtn.disabled = false;
      };
      mr.start(1000);
      rec = mr;
      deepBtn.classList.add('on'); deepBtn.replaceChildren(icon('pause', 15), 'Stop & check');
      status.textContent = 'Recording… recite the whole passage, then tap Stop & check';
      native.keepAwake(true);
    } catch (e) { toast('Microphone not available for recording'); }
  }
  function stopRecording() {
    const r = rec; rec = null;
    deepBtn.classList.remove('on'); deepBtn.replaceChildren(icon('sparkle', 15), 'AI deep check');
    native.keepAwake(false);
    try { r.stop(); } catch { /* ignore */ }
  }

  const el = h('div', { class: 'recite' + (opts.compact ? ' compact' : '') },
    textBox,
    h('div', { class: 'recite-dock' },
      h('div', { class: 'recite-top' }, tally, deepBtn),
      heard,
      status,
      h('div', { class: 'recite-bar' }, eyeBtn, hintBtn, h('div', { class: 'mic-wrap' }, meter, micBtn), doneBtn,
        h('button', { class: 'round-btn', title: 'Start over', onclick: () => { m.reset(); finished = false; heard.textContent = ''; report.classList.add('hidden'); paint(); toast('Starting over'); } }, icon('refresh'))),
    ),
    report,
  );
  el.cleanup = () => { off(); offPerm(); if (listening) { native.stopSpeech(); native.keepAwake(false); } if (rec) stopRecording(); listening = false; };
  el.start = start;
  paint();
  return el;
}
