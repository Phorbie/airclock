/**
 * How long the time takes to appear on a slow screen: each page opened fresh
 * (nothing cached), with the processor slowed six times, as on a cheap TV or
 * an old tablet, timed from the start of navigation until the clock has drawn
 * its face. The KB budget (size.mjs) catches code that should load on demand;
 * this checks what people actually wait for.
 *
 *   node scripts/speed.mjs      exits 1 when a page is slower than its limit
 *
 * The site is served locally, so this measures the processor, not the
 * network: a slow connection adds its download time on top.
 */
import { chromium } from 'playwright';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const SLOWDOWN = 6;
const RUNS = 3;
// A promise to people, not a regression test: the time shows within 2 s on a processor six times
// slower. The pages take 0.4 to 0.6 s on CI and 0.5 to 1.1 s on a development machine, so this
// catches a big slowdown (a library pulled into the start, a face doing heavy work before it
// draws), not a small drift. Every run prints the times, to watch the trend.
const LIMIT = 2000;

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}/`;
const link = (d) => '#d=' + deflateRawSync(Buffer.from(JSON.stringify(d))).toString('base64url');

const CASES = [
  ['the default design', ''],
  ['a link with its own design', link({ widgets: [{ type: 'clock', slot: 'c', props: { face: 'analog', seconds: true } }] })],
  ['a preset with a dial', '?p=analog'],
  ['a face drawn as a picture', '?p=tally'],
  ['the sky band, worked out from the sun', '?p=skyband'],
  ['a free layout with weather', '?p=dashboard'],
  ['the night sky over the whole screen', '?p=observatory'],
];

// Records the moment the first clock has drawn its face, timed from the start of navigation.
const watch = () => {
  localStorage.setItem('ac:seen', '1');
  const look = () => {
    const face = document.querySelector('.screen .widget.clock .body > *');
    if (face && face.getBoundingClientRect().width > 0) window.__clockAt = performance.now();
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

const browser = await chromium.launch();
// One load first, not timed: the first page a new browser opens is slow for reasons of its own.
await browser.newPage().then(async (p) => (await p.goto(base), await p.close()));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
let failed = 0;

for (const [what, address] of CASES) {
  const times = [];
  const errors = [];
  for (let run = 0; run < RUNS; run++) {
    const context = await browser.newContext({ locale: 'en-US', timezoneId: 'Europe/London', viewport: { width: 1280, height: 720 } });
    await context.route('https://api.open-meteo.com/**', (r) =>
      r.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { temperature_2m: 12, weather_code: 3, is_day: 1 }, daily: {} }) }),
    );
    await context.addInitScript(watch);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
    await page.goto(base + address);
    const at = await page.waitForFunction(() => window.__clockAt, null, { timeout: 30000, polling: 50 }).then((h) => h.jsonValue(), () => Infinity);
    times.push(Math.round(at));
    await context.close();
  }
  const t = median(times);
  const ok = t <= LIMIT && !errors.length;
  if (!ok) failed++;
  console.log(
    `${ok ? '✓' : '✗'} ${what.padEnd(40)} ${String(t).padStart(5)} ms  (runs ${times.join(', ')})${errors.length ? '  errors: ' + errors.join(' | ') : ''}`,
  );
}

await browser.close();
server.close();
console.log(failed ? `\n${failed} slower than ${LIMIT} ms` : `\nevery page shows the time within ${LIMIT} ms at ${SLOWDOWN}× slower`);
process.exit(failed ? 1 : 0);
