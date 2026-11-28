// node tools/fetch-translation.mjs ha.gumi ha-gumi  -> web/data/ha-gumi.json ([[ayah texts] per surah])
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [ed, out] = process.argv.slice(2);
if (!ed || !out) { console.error('usage: fetch-translation.mjs <edition> <outname>'); process.exit(1); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = await fetch(`https://api.alquran.cloud/v1/quran/${ed}`);
const d = await r.json();
if (d.code !== 200) throw new Error('API error ' + d.status);
const data = d.data.surahs.map((s) => s.ayahs.map((a) => a.text.trim()));
const total = data.reduce((n, s) => n + s.length, 0);
fs.writeFileSync(path.join(root, 'web', 'data', out + '.json'), JSON.stringify(data));
console.log(`${out}.json: ${data.length} surahs, ${total} ayahs`);
console.log('1:1', data[0][0]); console.log('2:1', data[1][0]); console.log('112:1', data[111][0]);
