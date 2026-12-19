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

const BUDGET = 40 * 1024;
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const html = await readFile(dist + 'index.html', 'utf8');

const entries = new Set();
for (const m of html.matchAll(/(?:src|component-url|renderer-url)="(\/_astro\/[^"]+\.js)"/g)) entries.add(m[1]);
for (const m of html.matchAll(/import\(["'](\/_astro\/[^"']+\.js)["']\)/g)) entries.add(m[1]);

const seen = new Map();
const lazy = new Set();
async function walk(path) {
  if (seen.has(path)) return;
  const code = await readFile(dist + path.slice(1), 'utf8');
  seen.set(path, gzipSync(code, { level: 9 }).length);
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  for (const m of code.matchAll(/(?:import|export)\s*(?:[\w*{}\s,$]+from\s*)?["'](\.\/[^"']+\.js)["']/g)) {
    await walk(dir + m[1].slice(2));
  }
  for (const m of code.matchAll(/import\(["'](\.\/[^"']+\.js)["']\)/g)) lazy.add(dir + m[1].slice(2));
  // Vite lists lazy chunks and their preloads in __vite__mapDeps.
  for (const m of code.matchAll(/"(_astro\/[^"]+\.js)"/g)) lazy.add('/' + m[1]);
}
for (const e of entries) await walk(e);

let total = 0;
for (const [path, gz] of [...seen].sort((a, b) => b[1] - a[1])) {
  total += gz;
  console.log(`${(gz / 1024).toFixed(1).padStart(6)} KB  ${path}`);
}
const lazyOnly = [...lazy].filter((p) => !seen.has(p));
for (const p of lazyOnly) {
  const gz = gzipSync(await readFile(dist + p.slice(1)), { level: 9 }).length;
  console.log(`${(gz / 1024).toFixed(1).padStart(6)} KB  ${p}  (lazy, not counted)`);
}
const ok = total <= BUDGET;
console.log(`\n${ok ? '✓' : '✗'} ${(total / 1024).toFixed(1)} KB of ${BUDGET / 1024} KB budget (gzip -9)`);
process.exit(ok ? 0 : 1);
