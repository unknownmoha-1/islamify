// Writes web/version.json: release info + SHA-1 of every web file. The app uses it for live updates.
// Usage: node tools/manifest.mjs [--bump]   (--bump increments the version in tools/release.json)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, 'web');
const relPath = join(root, 'tools', 'release.json');
const rel = JSON.parse(readFileSync(relPath, 'utf8'));
if (process.argv.includes('--bump')) {
  rel.version += 1;
  writeFileSync(relPath, JSON.stringify(rel, null, 2) + '\n');
}

const files = {};
(function walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    const rp = relative(web, p).split('\\').join('/');
    if (statSync(p).isDirectory()) { if (name !== 'apk') walk(p); continue; }
    if (rp === 'version.json' || name.startsWith('.')) continue;
    files[rp] = createHash('sha1').update(readFileSync(p)).digest('hex');
  }
})(web);

writeFileSync(join(web, 'version.json'), JSON.stringify({ ...rel, built: new Date().toISOString(), files }, null, 1));
console.log(`web/version.json v${rel.version}: ${Object.keys(files).length} files`);
