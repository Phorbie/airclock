/**
 * The JS budget: everything the clock page loads before it can show the time,
 * gzipped. Follows static imports from the page's entry scripts; chunks only
 * reached through dynamic import() (menu, weather) are listed but not counted.
 *
 *   node scripts/size.mjs            exits 1 when over budget
 */
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

// A tripwire, not a target: it fails when something that should load on demand lands in the
// clock page. What people wait for is measured by scripts/speed.mjs. 40 KB through Phase 5;
// 44 KB once Phase 7 compiled for Chrome 69 and Safari 12; 48 KB from Phase 10, whose faces each
// add a name and a loader line.
const BUDGET = 48 * 1024;
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const html = await readFile(dist + 'index.html', 'utf8');

const entries = new Set();
for (const m of html.matchAll(/(?:src|component-url|renderer-url)="(\/_astro\/[^"]+\.js)"/g)) entries.add(m[1]);
for (const m of html.matchAll(/import\(["'](\/_astro\/[^"']+\.js)["']\)/g)) entries.add(m[1]);
// The legacy runtime loads only in browsers that lack color-mix() or OffscreenCanvas.
const legacy = [...entries].filter((e) => e.includes('/legacy.'));
for (const e of legacy) entries.delete(e);

const seen = new Map();
const lazy = new Set();
const Q = '["\'`]';
const staticRe = new RegExp(`(?:import|export)\\s*(?:[\\w*{}\\s,$]+from\\s*)?${Q}(\\.\\/[^"'\`]+\\.js)${Q}`, 'g');
const dynamicRe = new RegExp(`import\\(${Q}(\\.\\/[^"'\`]+\\.js)${Q}\\)`, 'g');

/** Follows static imports; collects dynamic ones. */
async function walk(path, into) {
  if (into.has(path)) return;
  const code = await readFile(dist + path.slice(1), 'utf8');
  into.set(path, gzipSync(code, { level: 9 }).length);
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  for (const m of code.matchAll(staticRe)) await walk(dir + m[1].slice(2), into);
  for (const m of code.matchAll(dynamicRe)) lazy.add(dir + m[1].slice(2));
  // Vite lists lazy chunks and their preloads in __vite__mapDeps.
  for (const m of code.matchAll(/"(_astro\/[^"]+\.js)"/g)) lazy.add('/' + m[1]);
}
for (const e of entries) await walk(e, seen);

let total = 0;
for (const [path, gz] of [...seen].sort((a, b) => b[1] - a[1])) {
  total += gz;
  console.log(`${(gz / 1024).toFixed(1).padStart(6)} KB  ${path}`);
}
// Lazy chunks, and what they load in turn, for information.
const later = new Map();
for (let grew = true; grew; ) {
  grew = false;
  for (const p of [...lazy]) {
    if (seen.has(p) || later.has(p)) continue;
    await walk(p, later);
    grew = true;
  }
}
for (const [p, gz] of [...later].filter(([p]) => !seen.has(p)).sort((a, b) => b[1] - a[1])) {
  console.log(`${(gz / 1024).toFixed(1).padStart(6)} KB  ${p}  (lazy, not counted)`);
}
for (const p of legacy) {
  const gz = gzipSync(await readFile(dist + p.slice(1)), { level: 9 }).length;
  console.log(`${(gz / 1024).toFixed(1).padStart(6)} KB  ${p}  (old browsers only, not counted)`);
}
const ok = total <= BUDGET;
console.log(`\n${ok ? '✓' : '✗'} ${(total / 1024).toFixed(1)} KB of ${BUDGET / 1024} KB budget (gzip -9)`);
process.exit(ok ? 0 : 1);
