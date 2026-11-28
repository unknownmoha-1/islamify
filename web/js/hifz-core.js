// Hifz (memorization) planner with spaced repetition.
import { LS, todayKey, addDays } from './store.js';

const KEY = 'hifz';
export const getH = () => LS.get(KEY, { plan: null, items: {}, log: {} });
export const saveH = (h) => LS.set(KEY, h);

const range = (a, b) => { const r = []; if (a <= b) for (let i = a; i <= b; i++) r.push(i); else for (let i = a; i >= b; i--) r.push(i); return r; };

export const PLANS = [
  { id: 'juzamma', title: 'Juz \'Amma', sub: 'Juz 30 · An-Nas backwards to An-Naba', surahs: range(114, 78), tag: 'Most popular start' },
  { id: 'tabarak', title: 'Juz Tabarak', sub: 'Juz 29 · Al-Mulk to Al-Mursalat', surahs: range(67, 77) },
  { id: 'friday', title: 'Al-Kahf', sub: 'The Friday surah · 110 ayahs', surahs: [18] },
  { id: 'night', title: 'Al-Mulk · As-Sajdah · Ya-Sin', sub: 'Surahs loved for the night', surahs: [67, 32, 36] },
  { id: 'start', title: 'Whole Qur\'an', sub: 'Al-Fatiha, Al-Baqarah, onwards', surahs: range(1, 114) },
];

export function buildOrder(surahs, meta) {
  const order = [];
  for (const s of surahs) {
    const m = meta.surahs[s - 1];
    for (let a = 1; a <= m.ayahs; a++) order.push(m.start + a - 1);
  }
  return order;
}

export function setPlan(h, plan, meta) {
  h.plan = { id: plan.id, title: plan.title, surahs: plan.surahs, perDay: h.plan?.perDay || 3, unit: h.plan?.unit || 'ayahs', pages: h.plan?.pages || 1, started: h.plan?.started || todayKey() };
  h.today = null;
  h.order = buildOrder(plan.surahs, meta);
  saveH(h);
}

const dayLog = (h, k = todayKey()) => (h.log[k] ||= { n: 0, r: 0 });

export function nextNew(h, count) {
  const out = [];
  if (!h.order) return out;
  for (const g of h.order) {
    if (!h.items[g]) out.push(g);
    if (out.length >= count) break;
  }
  return out;
}

export function todaySession(h) {
  const today = todayKey();
  const perDay = h.plan?.perDay || 3;
  const doneNew = h.log[today]?.n || 0;
  // A page-based (or custom-amount) plan stores today's picked ayahs; otherwise take the next N.
  const newItems = h.today?.date === today && h.today.items
    ? h.today.items.filter((g) => !h.items[g])
    : h.plan?.unit === 'pages' ? nextNew(h, Math.max(0, Math.round(7 * (h.plan.pages || 1)) - doneNew)) : nextNew(h, Math.max(0, perDay - doneNew));
  const reviews = Object.entries(h.items)
    .filter(([, it]) => it.due <= today && it.last !== today)
    .map(([g]) => Number(g))
    .sort((a, b) => (h.items[a].due < h.items[b].due ? -1 : h.items[a].due > h.items[b].due ? 1 : a - b))
    .slice(0, 40)
    .sort((a, b) => a - b);
  return { newItems, reviews };
}

/** Group consecutive ayahs (same surah) into chunks to recite together. */
export function chunk(gs, sa, max = 5) {
  const out = [];
  for (const g of gs) {
    const last = out[out.length - 1];
    if (last && last.length < max && g === last[last.length - 1] + 1 && sa(g).s === sa(last[0]).s) last.push(g);
    else out.push([g]);
  }
  return out;
}

export function learn(h, g) {
  const today = todayKey();
  if (!h.items[g]) { h.items[g] = { iv: 1, ef: 2.4, reps: 1, lapses: 0, due: addDays(today, 1), added: today, last: today }; dayLog(h).n++; }
  saveH(h);
}

/** q: 0 again, 1 hard, 2 good, 3 easy */
export function grade(h, g, q) {
  const today = todayKey();
  const it = h.items[g] || { iv: 1, ef: 2.4, reps: 0, lapses: 0, added: today };
  if (q === 0) { it.lapses++; it.ef = Math.max(1.3, it.ef - 0.2); it.iv = 1; }
  else if (q === 1) { it.ef = Math.max(1.3, it.ef - 0.15); it.iv = Math.max(1, Math.round(it.iv * 1.2)); }
  else if (q === 2) { it.iv = it.iv <= 1 ? 3 : Math.round(it.iv * it.ef); }
  else { it.ef = Math.min(3, it.ef + 0.15); it.iv = Math.round(Math.max(4, it.iv * it.ef * 1.3)); }
  it.iv = Math.min(it.iv, 120);
  it.reps++;
  it.due = addDays(today, it.iv);
  it.last = today;
  h.items[g] = it;
  dayLog(h).r++;
  saveH(h);
}

/** Mark ayahs as already memorized (spread their first reviews over the coming days). */
export function markKnown(h, gs) {
  const today = todayKey();
  gs.forEach((g, i) => {
    if (h.items[g]) return;
    const iv = 7;
    h.items[g] = { iv, ef: 2.5, reps: 1, lapses: 0, due: addDays(today, 1 + (Math.floor(i / 10) % 7)), added: today, known: true };
  });
  saveH(h);
}

export function stats(h) {
  const items = Object.values(h.items);
  const today = todayKey();
  let streak = 0;
  for (let k = today, first = true; ; k = addDays(k, -1), first = false) {
    const l = h.log[k];
    if (l && l.n + l.r > 0) streak++;
    else if (!first) break;
    if (streak > 3650) break;
  }
  const s = todaySession(h);
  return {
    memorized: items.length,
    strong: items.filter((i) => i.iv >= 21).length,
    due: s.reviews.length,
    newToday: s.newItems.length,
    streak,
    total: h.order?.length || 0,
    inPlan: h.order ? h.order.filter((g) => h.items[g]).length : 0,
  };
}

// ---------------- Page-based plan, flexible daily amount, revision rotation ----------------

/** Page number (1–604) of a global ayah index, using meta.pages = [[surah, ayah] start of each page]. */
export function pageOfG(meta, g) {
  const p = meta.pages;
  let lo = 0, hi = p.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const [s, a] = p[mid];
    if (meta.surahs[s - 1].start + a - 1 <= g) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}
export function pageRange(meta, page) {
  const [s, a] = meta.pages[page - 1];
  const from = meta.surahs[s - 1].start + a - 1;
  let to = meta.total;
  if (page < meta.pages.length) { const [s2, a2] = meta.pages[page]; to = meta.surahs[s2 - 1].start + a2 - 2; }
  return [from, to];
}

/** Ayah weights = letters in each ayah (so "half a page" means half the text, not half the ayahs). */
export function ayahWeights(clean) {
  const w = [0];
  clean.forEach((s) => s.forEach((a) => w.push(a.replace(/\s/g, '').length)));
  return w; // index by global ayah number
}

/** Today's amount: { unit: 'pages'|'ayahs', value } — the plan default, or what you picked for today. */
export function todayAmount(h) {
  const t = h.today;
  if (t && t.date === todayKey() && t.amount) return t.amount;
  return h.plan?.unit === 'pages' ? { unit: 'pages', value: h.plan.pages || 1 } : { unit: 'ayahs', value: h.plan?.perDay || 3 };
}

/** Pick today's new ayahs for an amount, continuing from where you are in the plan. */
export function planToday(h, meta, weights, amount) {
  const today = todayKey();
  if (h.today?.date === today && JSON.stringify(h.today.amount) === JSON.stringify(amount) && h.today.items?.length) return h.today.items;
  const learnedToday = (h.log[today]?.n || 0);
  let items;
  if (amount.unit === 'ayahs') items = nextNew(h, Math.max(0, amount.value - learnedToday));
  else {
    const avgPage = (weights.reduce((a, b) => a + b, 0)) / 604;
    let target = amount.value * avgPage;
    items = [];
    let acc = 0;
    for (const g of h.order || []) {
      if (h.items[g]) continue;
      if (items.length && acc >= target * 0.92) break;
      items.push(g); acc += weights[g] || 0;
      // stop cleanly at a page end if we're close to the target
      if (acc >= target * 0.8 && pageOfG(meta, g + 1) !== pageOfG(meta, g)) break;
      if (items.length >= 60) break;
    }
  }
  h.today = { date: today, amount, items };
  saveH(h);
  return items;
}

/** Pages you have fully (or 80%+) memorized, in mushaf order. */
export function memorizedPages(h, meta) {
  const out = [];
  for (let p = 1; p <= 604; p++) {
    const [a, b] = pageRange(meta, p);
    let have = 0;
    for (let g = a; g <= b; g++) if (h.items[g]) have++;
    if (have && have / (b - a + 1) >= 0.8) out.push(p);
  }
  return out;
}

/** Revision (muraja'ah): read through everything you've memorized in a rotation. */
export function revisionToday(h, meta) {
  const pages = memorizedPages(h, meta);
  if (!pages.length) return { pages: [], all: 0, cycleDays: 0 };
  const r = h.rev || { ptr: 0, perDay: 0 };
  const perDay = r.perDay || Math.max(1, Math.min(20, Math.ceil(pages.length / 7)));
  const today = todayKey();
  if (r.last === today && r.lastPages) return { pages: r.lastPages, done: true, all: pages.length, perDay, cycleDays: Math.ceil(pages.length / perDay) };
  const start = r.ptr % pages.length;
  const list = [];
  for (let k = 0; k < Math.min(perDay, pages.length); k++) list.push(pages[(start + k) % pages.length]);
  return { pages: list, done: false, all: pages.length, perDay, cycleDays: Math.ceil(pages.length / perDay) };
}
export function finishRevision(h, pages) {
  const r = h.rev || { ptr: 0, perDay: 0 };
  r.ptr = (r.ptr || 0) + pages.length;
  r.last = todayKey();
  r.lastPages = pages;
  r.total = (r.total || 0) + pages.length;
  h.rev = r;
  dayLog(h).r += 0;
  saveH(h);
}
