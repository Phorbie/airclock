/**
 * Writes public/places/: every town of 5,000 people or more, from GeoNames
 * (cities5000, CC BY 4.0), with its region and time zone, for the editor's
 * place search. Split by the first two letters of the name ("po.json" holds
 * Portland and Porto), and by three where two would make a file too big; such a
 * file then holds only the biggest places and says it is split. Each file lists
 * its places biggest first, as [name, region, country, lat, lon, zone], with
 * GeoNames' plain spelling last when it differs ("Łódź" is also found by "Lodz").
 *
 *   node scripts/places.mjs                downloads from download.geonames.org
 *   node scripts/places.mjs <folder>       reads cities5000.txt and admin1CodesASCII.txt there
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT = new URL('../public/places/', import.meta.url).pathname;
/** Past this many places, a two-letter file splits into three-letter ones. */
const SPLIT = 1200;
/** The biggest places kept in a split file, for two-letter searches. */
const TOP = 60;
const BASE = 'https://download.geonames.org/export/dump/';

// Zone ids some browsers still in use do not know yet: write the older alias (as world-cities.mjs does).
const OLDER = { 'Europe/Kyiv': 'Europe/Kiev', 'Pacific/Kanton': 'Pacific/Enderbury', 'America/Ciudad_Juarez': 'America/Ojinaga' };
const zoneOk = new Map();
const valid = (tz) => {
  if (!zoneOk.has(tz)) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
      zoneOk.set(tz, true);
    } catch {
      zoneOk.set(tz, false);
    }
  }
  return zoneOk.get(tz);
};

// The same folding as src/lib/cities.ts's normalize().
const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_.'’-]+/g, '');

let dir = process.argv[2];
let temp;
if (!dir) {
  temp = dir = mkdtempSync(join(tmpdir(), 'geonames-'));
  for (const f of ['cities5000.zip', 'admin1CodesASCII.txt']) {
    const res = await fetch(BASE + f, { headers: { 'user-agent': 'AirClock/2 (+https://airclock.net; hello@airclock.net)' } });
    if (!res.ok) throw new Error(`${f}: ${res.status}`);
    writeFileSync(join(dir, f), Buffer.from(await res.arrayBuffer()));
  }
  execFileSync('unzip', ['-o', '-q', join(dir, 'cities5000.zip'), '-d', dir]);
}

const admin1 = new Map();
for (const line of readFileSync(join(dir, 'admin1CodesASCII.txt'), 'utf8').split('\n')) {
  const [code, name] = line.split('\t');
  if (code && name) admin1.set(code, name);
}

const places = [];
let skipped = 0;
for (const line of readFileSync(join(dir, 'cities5000.txt'), 'utf8').split('\n')) {
  const f = line.split('\t');
  if (f.length < 19) continue;
  const [, name, ascii, , lat, lon, , , cc, , a1, , , , pop, , , tz0] = f;
  const tz = OLDER[tz0] ?? tz0;
  if (!name || !tz || !valid(tz)) {
    skipped++;
    continue;
  }
  places.push({
    row: [name, admin1.get(`${cc}.${a1}`) ?? '', cc, Math.round(+lat * 100) / 100, Math.round(+lon * 100) / 100, tz],
    name,
    ascii: ascii && normalize(ascii) !== normalize(name) ? ascii : '',
    pop: +pop || 0,
  });
}
places.sort((a, b) => b.pop - a.pop);

// Each place under the first letters of its name, and of its plain spelling when that differs.
const keyOf = (s, n) => {
  const k = normalize(s).slice(0, n);
  return /^[a-z0-9]+$/.test(k) && k.length === n ? k : null;
};
const keysOf = (p, n, within = '') => new Set([p.name, p.ascii].filter(Boolean).map((s) => keyOf(s, n)).filter((k) => k && k.startsWith(within)));
const by2 = new Map();
for (const p of places) {
  for (const k of keysOf(p, 2)) {
    if (!by2.has(k)) by2.set(k, []);
    by2.get(k).push(p);
  }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const rowOf = (p) => (p.ascii ? [...p.row, p.ascii] : p.row);
const write = (key, body) => writeFileSync(join(OUT, key + '.json'), JSON.stringify(body));
let files = 0;
for (const [k2, list] of by2) {
  if (list.length <= SPLIT) {
    write(k2, { rows: list.map(rowOf) });
    files++;
    continue;
  }
  write(k2, { split: true, rows: list.slice(0, TOP).map(rowOf) });
  files++;
  const by3 = new Map();
  for (const p of list) {
    for (const k3 of keysOf(p, 3, k2)) {
      if (!by3.has(k3)) by3.set(k3, []);
      by3.get(k3).push(p);
    }
  }
  for (const [k3, l3] of by3) {
    write(k3, { rows: l3.map(rowOf) });
    files++;
  }
}

const sizes = readdirSync(OUT).map((f) => [f, statSync(join(OUT, f)).size]).sort((a, b) => b[1] - a[1]);
const total = sizes.reduce((n, [, s]) => n + s, 0);
console.log(`${places.length} places (${skipped} skipped) in ${files} files, ${(total / 1e6).toFixed(1)} MB; biggest ${sizes.slice(0, 3).map(([f, s]) => `${f} ${(s / 1e3).toFixed(0)} KB`).join(', ')}`);
if (temp) rmSync(temp, { recursive: true, force: true });
