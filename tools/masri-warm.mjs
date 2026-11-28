// Pre-generates the Egyptian audio for every phrase so it's already cached at the edge.
// Usage: node tools/masri-warm.mjs
import { RULES, UNITS } from '../web/js/masri-data.js';
const BASE = 'https://islamify-ai.islamify-ai.workers.dev/tts';
const jobs = [];
for (const u of UNITS) {
  for (const it of u.items) jobs.push(['m', it[0]]);
  for (const [s, ar] of u.dialog) jobs.push([s === 'A' ? 'm' : 'b', ar]);
}
for (const r of RULES) for (const ex of r.ex) jobs.push(['m', ex[0]]);
const uniq = [...new Map(jobs.map((j) => [j.join('|'), j])).values()];
let ok = 0, fail = 0;
for (const [v, t] of uniq) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(`${BASE}?v=${v}&t=${encodeURIComponent(t)}`, { headers: { origin: 'https://unknownmoha-1.github.io', 'x-device': 'warmup' } });
    if (r.ok) { await r.arrayBuffer(); ok++; break; }
    const e = await r.text();
    if (attempt === 2) { fail++; console.log('FAIL', r.status, t, e.slice(0, 120)); }
    else await new Promise((x) => setTimeout(x, r.status === 429 || r.status === 502 ? 30000 : 3000));
  }
  await new Promise((x) => setTimeout(x, 1200));
}
console.log(`done: ${ok} ok, ${fail} failed of ${uniq.length}`);
