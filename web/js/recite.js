// Recitation checker: listens through the phone's speech recognizer and follows along word by word.
import { h, icon, haptic, toast } from './ui.js';
import { native, onNative, isNative } from './bridge.js';
import { loadText, arNum } from './quran-data.js';

/** Normalize Arabic for comparison: drop diacritics/Quranic marks and unify letter variants. */
export function norm(w) {
  return (w || '')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^ء-ي]/g, '');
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

/**
 * Follows the reciter through the target words.
 * status: 0 pending, 1 recited, 2 skipped/missed, 3 revealed with a hint
 */
export class Matcher {
  constructor(target) { this.t = target; this.reset(); }
  reset() { this.committed = new Array(this.t.length).fill(0); this.status = this.committed.slice(); this.base = 0; this.pos = 0; }
  update(text, final) {
    const rec = (text || '').split(/\s+/).map(norm).filter(Boolean);
    const st = this.committed.slice();
    let p = this.base;
    for (let i = 0; i < rec.length && p < this.t.length; i++) {
      const w = rec[i];
      let found = -1, best = 0;
      for (let j = p; j < Math.min(this.t.length, p + 5); j++) {
        const tw = this.t[j];
        let s = sim(w, tw);
        // Recognizer sometimes glues two words together, or splits one.
        if (s < 0.8 && j + 1 < this.t.length) s = Math.max(s, sim(w, tw + this.t[j + 1]) - 0.02);
        if (s < 0.8 && i + 1 < rec.length) s = Math.max(s, sim(w + rec[i + 1], tw) - 0.02);
        const thr = tw.length <= 2 ? 0.99 : j === p ? 0.6 : 0.75;
        if (s >= thr && s > best + 0.05) { best = s; found = j; if (j === p && s >= 0.8) break; }
      }
      if (found >= 0) {
        for (let k = p; k < found; k++) st[k] = 2;
        st[found] = 1;
        p = found + 1;
      }
    }
    this.status = st;
    this.pos = p;
    if (final) { this.committed = st.slice(); this.base = p; }
    return st;
  }
  hint() {
    if (this.base >= this.t.length) return;
    this.committed[this.base] = 3;
    this.base++;
    this.status = this.committed.slice();
    this.pos = this.base;
  }
  finish() {
    for (let k = this.base; k < this.t.length; k++) if (!this.committed[k]) this.committed[k] = 1;
    this.base = this.pos = this.t.length;
    this.status = this.committed.slice();
  }
  get done() { return this.pos >= this.t.length; }
  result() {
    const s = this.status, total = s.length;
    const ok = s.filter((x) => x === 1).length, skipped = s.filter((x) => x === 2).length, hinted = s.filter((x) => x === 3).length;
    return { total, ok, skipped, hinted, accuracy: total ? ok / total : 0 };
  }
}

/**
 * Recite view. ayahs: [{s, a}] — returns an element with el.cleanup().
 * opts: { hidden, onComplete(result), title }
 */
export async function reciteView(ayahs, opts = {}) {
  const [simple, clean] = await Promise.all([loadText('quran-simple'), loadText('quran-clean')]);
  const words = [];
  for (const { s, a } of ayahs) {
    const d = simple[s - 1][a - 1].split(/\s+/), c = clean[s - 1][a - 1].split(/\s+/);
    d.forEach((w, i) => words.push({ disp: w, n: norm(c[i] ?? w), s, a, end: i === d.length - 1 }));
  }
  const m = new Matcher(words.map((w) => w.n));
  let hidden = opts.hidden !== false, listening = false, finished = false;

  const spans = words.map((w) => h('span', { class: 'w' }, w.disp));
  const textBox = h('div', { class: 'recite-text arabic', dir: 'rtl' });
  words.forEach((w, i) => {
    textBox.append(spans[i], ' ');
    if (w.end) textBox.append(h('span', { class: 'aend' }, '۝' + arNum(w.a)), ' ');
  });
  const heard = h('div', { class: 'recite-heard' }, '');
  const status = h('div', { class: 'recite-status' }, isNative ? 'Tap the mic and start reciting' : 'Tap the mic to recite (works best in the Islamify app)');
  const micBtn = h('button', { class: 'mic-btn', 'aria-label': 'Start reciting' }, icon('mic', 30));
  const eyeBtn = h('button', { class: 'round-btn', title: 'Show / hide words' }, icon(hidden ? 'eye' : 'eyeOff'));
  const hintBtn = h('button', { class: 'round-btn', title: 'Reveal next word' }, icon('sparkle'));
  const doneBtn = h('button', { class: 'round-btn', title: 'I recited it myself' }, icon('check'));
  const meter = h('div', { class: 'mic-level' });

  function paint() {
    const st = m.status;
    spans.forEach((sp, i) => {
      const s = st[i];
      sp.className = 'w' + (s === 1 ? ' ok' : s === 2 ? ' skip' : s === 3 ? ' hint' : '') +
        (!s && hidden ? ' hid' : '') + (!s && i === m.pos && listening ? ' cur' : '');
    });
    const cur = spans[Math.min(m.pos, spans.length - 1)];
    if (cur && listening) {
      const r = cur.getBoundingClientRect();
      if (r.top < 90 || r.bottom > window.innerHeight - 220) cur.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function complete() {
    if (finished) return;
    finished = true;
    stop();
    hidden = false;
    paint();
    haptic(30);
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

  const off = onNative('speech', (d) => {
    if (!listening || !d) return;
    if (d.type === 'ready') status.textContent = 'Listening… recite now';
    else if (d.type === 'partial' || d.type === 'final') {
      if (d.text) heard.textContent = d.text;
      m.update(d.text || '', d.type === 'final');
      paint();
      if (m.done) complete();
    } else if (d.type === 'level') {
      meter.style.setProperty('--lvl', Math.min(1, (d.level || 0) / 10));
    } else if (d.type === 'error') {
      if (d.text === 'unavailable') { status.textContent = 'Speech recognition isn\'t available on this phone. Use the ✦ hint button to self-check.'; stop(); }
      else if (d.text === 'permission' || d.text === 'not-allowed') { status.textContent = 'Microphone permission is needed.'; stop(); }
      else if (d.text === 'network') status.textContent = 'Weak connection — recognition needs internet. Retrying…';
    } else if (d.type === 'end') { if (listening) { listening = false; micBtn.classList.remove('on'); paint(); } }
  });
  const offPerm = onNative('permission', (d) => { if (d?.which === 'mic' && !d.granted) { status.textContent = 'Microphone permission was denied. You can still self-check with hints.'; stop(); } });

  micBtn.onclick = () => { haptic(15); listening ? stop() : start(); };
  eyeBtn.onclick = () => { hidden = !hidden; eyeBtn.replaceChildren(icon(hidden ? 'eye' : 'eyeOff')); paint(); };
  hintBtn.onclick = () => { m.hint(); haptic(8); paint(); if (m.done) complete(); };
  doneBtn.onclick = () => { m.finish(); complete(); };

  const el = h('div', { class: 'recite' + (opts.compact ? ' compact' : '') },
    textBox,
    h('div', { class: 'recite-dock' },
      heard,
      status,
      h('div', { class: 'recite-bar' }, eyeBtn, hintBtn, h('div', { class: 'mic-wrap' }, meter, micBtn), doneBtn,
        h('button', { class: 'round-btn', title: 'Start over', onclick: () => { m.reset(); finished = false; heard.textContent = ''; paint(); toast('Starting over'); } }, icon('refresh'))),
    ),
  );
  el.cleanup = () => { off(); offPerm(); if (listening) { native.stopSpeech(); native.keepAwake(false); } listening = false; };
  el.start = start;
  paint();
  return el;
}
