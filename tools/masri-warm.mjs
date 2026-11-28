// Writes web/data/masri-audio.json: every Egyptian clip the course needs, in learning order.
// The AI worker's 10-minute cron generates the missing ones (a few per run, within the free voice quota).
// Usage: node tools/masri-warm.mjs
import { writeFileSync } from 'node:fs';
import { RULES, UNITS } from '../web/js/masri-data.js';

const jobs = [];
UNITS.forEach((u, n) => {
  for (const it of u.items) jobs.push(['m', it[0]]);
  for (const [s, ar] of u.dialog) jobs.push([s === 'A' ? 'm' : 'b', ar]);
  if (n === 0) for (const r of RULES) for (const ex of r.ex) jobs.push(['m', ex[0]]);
});
const uniq = [...new Map(jobs.map((j) => [j.join('|'), j])).values()];
writeFileSync(new URL('../web/data/masri-audio.json', import.meta.url), JSON.stringify(uniq));
console.log(`web/data/masri-audio.json: ${uniq.length} clips`);
