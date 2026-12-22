/**
 * Screenshot matrix: every preset (and a few param cases) at six screens.
 * Checks each shot for console errors, widgets off screen, widgets on top of
 * each other, and a center that fills too little of its space.
 *
 *   node scripts/screens.mjs [filter]      → screens/*.png, screens/report.json
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const out = fileURLToPath(new URL('../screens/', import.meta.url));
const filter = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '';

const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  'phone-land': { width: 844, height: 390 },
  tv: { width: 1920, height: 1080 },
  tablet: { width: 1024, height: 768 },
  pi: { width: 800, height: 480 },
  ultrawide: { width: 2560, height: 1080 },
};

// Keep in step with src/lib/presets.ts (a test checks).
const PRESETS = [
  'minimal', 'bedside', 'world', 'analog', 'watch', 'linear', 'weather', 'serif', 'colors', 'analog-world', 'desk', 'calendar',
  'flip', 'led', 'matrix', 'words', 'sentence', 'binary', 'railway', 'chrono', 'roman', 'bauhaus', 'year', 'sky', 'aurora',
  'sunset', 'neon', 'departures', 'poster', 'pixel', 'roll', 'pomodoro', 'newyear', 'month', 'family', 'quotes', 'planner',
  'forecast', 'kitchen', 'daynight', 'rainy', 'stargazer', 'lava', 'nightstand', 'hello', 'snowday',
  'observatory', 'starchart', 'orbit', 'totality', 'stardust', 'solar', 'mars', 'mission', 'moonlight',
  'dashboard', 'cover', 'two-places', 'window',
  'rings', 'liquid', 'skyband', 'chroma', 'hex', 'bits', 'tally', 'minutes',
  'equation', 'fibonacci', 'numerals', 'cuneiform', 'maya', 'percent', 'revolution', 'unix',
  'polygon', 'rose', 'sundial', 'suntime', 'candle', 'hourglass', 'incense', 'ouroboros', 'glyphs', 'planetary', 'temple', 'monastery',
  'balls', 'sand', 'dunes', 'movement', 'wall',
];
const CASES = [
  ['default', ''],
  ...PRESETS.map((p) => [p, `?p=${p}`]),
  ['six-zones', '?z=nyc,london,paris,dubai,mumbai,tokyo&ls=code'],
  ['digital-world-24h', '?z=la,nyc,london,tokyo&h=24&s=1'],
  ['weather-big', '?w=tokyo&lg=0&d=long'],
  // The same design after dark shows its night scene.
  ['daynight-at-night', '?p=daynight', '2026-12-20T03:30:00Z'],
].filter(([name]) => name.includes(filter));

// 3:42:07 PM in New York on a Saturday.
const NOW = new Date('2026-12-19T20:42:07Z');
const pad = (n) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => i + 15);
const WEATHER = {
  utc_offset_seconds: -18000,
  current: { temperature_2m: 3.4, apparent_temperature: 0.6, weather_code: 2, is_day: 1 },
  hourly: {
    time: HOURS.map((h) => `2026-12-${pad(19 + Math.floor(h / 24))}T${pad(h % 24)}:00`),
    temperature_2m: HOURS.map((h) => 1 + 3 * Math.cos(((h - 14) / 24) * 2 * Math.PI)),
    precipitation_probability: HOURS.map((h) => [0, 0, 5, 10, 30, 60, 70, 40, 20, 10][h % 10]),
    uv_index: HOURS.map((h) => (h % 24 > 9 && h % 24 < 15 ? 2 : 0)),
  },
  daily: {
    time: Array.from({ length: 8 }, (_, i) => `2026-12-${pad(19 + i)}`),
    weather_code: [2, 3, 71, 1, 0, 3, 61, 2],
    temperature_2m_max: [4, 2, -1, 3, 6, 5, 7, 4],
    temperature_2m_min: [-2, -3, -6, -4, 0, 1, 2, -1],
    precipitation_probability_max: [10, 30, 80, 20, 0, 10, 60, 20],
    sunrise: ['2026-12-19T07:16'],
    sunset: ['2026-12-19T16:32'],
  },
};

async function contactSheets(browser, report) {
  const sheet = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
  for (const vpName of Object.keys(VIEWPORTS)) {
    const shots = report.filter((r) => r.viewport === vpName);
    if (!shots.length) continue;
    const vp = VIEWPORTS[vpName];
    const cols = vp.width / vp.height > 1.2 ? 4 : 8;
    const html = `<body style="margin:0;background:#555;font:13px system-ui;color:#fff;display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px;padding:8px">
      ${shots.map((s) => `<figure style="margin:0"><img src="${s.file}" style="width:100%;display:block;outline:${s.problems.length ? '4px solid #f44' : '0'}"><figcaption>${s.name}</figcaption></figure>`).join('')}</body>`;
    await writeFile(`${out}sheet--${vpName}.html`, html);
    await sheet.goto('file://' + `${out}sheet--${vpName}.html`);
    await sheet.waitForTimeout(150);
    await sheet.screenshot({ path: `${out}sheet--${vpName}.png`, fullPage: true });
  }
  await sheet.close();
}

if (process.argv.includes('--sheets')) {
  const browser = await chromium.launch();
  const { readFile } = await import('node:fs/promises');
  await contactSheets(browser, JSON.parse(await readFile(out + 'report.json', 'utf8')));
  await browser.close();
  process.exit(0);
}

const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}/`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const report = [];
let failures = 0;

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  const context = await browser.newContext({
    viewport,
    // Big screens in the dark, handhelds in the light: both themes get looked at.
    colorScheme: ['tv', 'pi', 'ultrawide'].includes(vpName) ? 'dark' : 'light',
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'America/New_York',
    geolocation: { latitude: 40.71, longitude: -74.01 },
    permissions: ['geolocation'],
    serviceWorkers: 'block',
  });
  await context.addInitScript(() => localStorage.setItem('ac:seen', '1'));
  await context.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(WEATHER) }),
  );
  await context.route('https://air-quality-api.open-meteo.com/**', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { european_aqi: 27, us_aqi: 38 } }) }),
  );
  for (const [name, query, at] of CASES) {
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.clock.setFixedTime(at ? new Date(at) : NOW);
    await page.goto(base + query, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    // Widgets that load on demand move the layout a few times as they arrive (more slowly on a busy CI
    // runner): measure once it has held still for two looks in a row, so a shot is never mid-change.
    const layout = () =>
      page.evaluate(() => [...document.querySelectorAll('.center, .fit-inner, .slot > .widget')]
        .map((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); }).join(';'));
    for (let i = 0, prev = await layout(); i < 15; i++) {
      await page.waitForTimeout(200);
      const now = await layout();
      if (now === prev) break;
      prev = now;
    }
    const file = `${name}--${vpName}.png`;
    await page.screenshot({ path: out + file });

    const m = await page.evaluate(() => {
      const vw = innerWidth, vh = innerHeight;
      const rect = (el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
      };
      const edge = [...document.querySelectorAll('.slot > .widget')].map((el) => ({
        slot: el.parentElement.classList[1],
        type: el.classList[1],
        ...rect(el),
      }));
      const inner = document.querySelector('.fit-inner');
      const center = document.querySelector('.center');
      const content = inner && inner.children.length ? rect(inner) : null;
      const box = center ? rect(center) : null;
      return { vw, vh, edge, content, box };
    });

    const problems = [];
    if (errors.length) problems.push(`console: ${errors.join(' | ')}`);
    const all = [...m.edge, ...(m.content ? [{ slot: 'c', type: 'center', ...m.content }] : [])];
    for (const r of all) {
      if (r.x < -0.5 || r.y < -0.5 || r.r > m.vw + 0.5 || r.b > m.vh + 0.5) {
        problems.push(`off screen: ${r.slot}/${r.type} ${Math.round(r.x)},${Math.round(r.y)}–${Math.round(r.r)},${Math.round(r.b)}`);
      }
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        const ox = Math.min(a.r, b.r) - Math.max(a.x, b.x);
        const oy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
        if (ox > 1 && oy > 1 && a.slot !== b.slot) problems.push(`overlap: ${a.slot}/${a.type} × ${b.slot}/${b.type}`);
      }
    }
    let fillRatio = null;
    if (m.content && m.box) {
      fillRatio = Math.max(m.content.w / m.box.w, m.content.h / m.box.h);
      if (fillRatio < 0.6) problems.push(`center fills ${(fillRatio * 100).toFixed(0)}%`);
    }
    if (problems.length) failures++;
    report.push({ name, viewport: vpName, file, fill: fillRatio && +fillRatio.toFixed(3), problems });
    console.log(`${problems.length ? '✗' : '✓'} ${name.padEnd(18)} ${vpName.padEnd(10)} ${fillRatio ? (fillRatio * 100).toFixed(0) + '%' : '  -'} ${problems.join('; ')}`);
    await page.close();
  }
  await context.close();
}

await writeFile(out + 'report.json', JSON.stringify(report, null, 2));

// Contact sheets, one per viewport, for looking at everything at once.
await contactSheets(browser, report);
await browser.close();
server.close();
console.log(`\n${report.length - failures}/${report.length} clean`);
process.exit(failures ? 1 : 0);
