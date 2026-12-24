/**
 * Every picture the app stores ask for, from the built site: icons and banners
 * drawn from the mark (brand.mjs), and screenshots of real looks at 10:08 with
 * made-up weather. Sizes are each store's own; see docs/store.md for where each
 * goes. Run after a build:
 *
 *   npm run build && npm run store        → screens/store/<store>/…, screens/store/index.html,
 *                                          and the Android app's TV banner (android/…/drawable-xhdpi/banner.png)
 *
 * The Roku screenshots wait for the Roku app itself: it draws its own looks.
 */
import { chromium } from 'playwright';
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { INK, PAPER, iconSvg, markSvg } from './brand.mjs';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const out = fileURLToPath(new URL('../screens/store/', import.meta.url));
const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}/`;
const font = (await readdir(root + '_astro')).find((f) => /^inter-latin-wght-normal\..*\.woff2$/.test(f));

// 10:08 in New York, the hour hands every watch advert uses; 10:08 at night for the bedside looks.
const MORNING = new Date('2026-12-19T15:08:07Z');
const NIGHT = new Date('2026-12-20T03:08:07Z');
const pad = (n) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 48 }, (_, i) => i);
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
    sunrise: ['2026-12-19T07:16', '2026-12-20T07:17'],
    sunset: ['2026-12-19T16:32', '2026-12-20T16:32'],
  },
};

// The looks each set shows, best first: a store shows the first few largest.
const WIDE = ['totality', 'desk', 'flip', 'orbit', 'hello', 'mission', 'sand', 'aurora'];
const TALL = ['totality', 'desk', 'hello', 'flip', 'nightstand', 'sand'];
const AT_NIGHT = new Set(['nightstand']);

// What each store gets. A shot is [file, look-list, viewport, scale, options]; a picture is [file, width, height, drawing].
const SHOTS = {
  'google-play': [
    ['phone', TALL, { width: 360, height: 640 }, 3],
    ['tablet', WIDE.slice(0, 6), { width: 1280, height: 800 }, 2],
    ['tv', WIDE, { width: 960, height: 540 }, 2, { tv: true, jpeg: true }],
  ],
  amazon: [['tv', WIDE, { width: 960, height: 540 }, 2, { tv: true, jpeg: true }]],
  samsung: [['tv', WIDE.slice(0, 4), { width: 960, height: 540 }, 2, { tv: true, jpeg: true }]],
  lg: [['tv', WIDE.slice(0, 6), { width: 960, height: 540 }, 2, { tv: true, jpeg: true }]],
  apple: [
    ['iphone-6.9', TALL, { width: 440, height: 956 }, 3],
    ['ipad-13', WIDE.slice(0, 6), { width: 1376, height: 1032 }, 2],
  ],
};
const PICTURES = {
  'google-play': [
    ['icon-512.png', 512, 512, 'icon'],
    ['feature-1024x500.jpg', 1024, 500, 'feature'],
    ['tv-banner-1280x720.png', 1280, 720, 'banner'],
    ['tv-banner-320x180.png', 320, 180, 'banner'],
  ],
  amazon: [
    ['icon-512.png', 512, 512, 'icon'],
    ['icon-114.png', 114, 114, 'icon'],
    ['firetv-icon-1280x720.png', 1280, 720, 'banner'],
    ['background-1920x1080.jpg', 1920, 1080, 'sky'],
  ],
  roku: [
    ['poster-fhd-540x405.png', 540, 405, 'poster'],
    ['poster-hd-290x218.png', 290, 218, 'poster'],
    ['splash-fhd-1920x1080.jpg', 1920, 1080, 'splash'],
    ['splash-hd-1280x720.jpg', 1280, 720, 'splash'],
  ],
  samsung: [
    ['icon-512x423.png', 512, 423, 'poster'],
    ['icon-1920x1080.png', 1920, 1080, 'banner'],
  ],
  lg: [
    ['icon-400.png', 400, 400, 'icon'],
    ['icon-130.png', 130, 130, 'icon'],
    ['icon-80.png', 80, 80, 'icon'],
    ['splash-1920x1080.png', 1920, 1080, 'splash'],
  ],
  apple: [['icon-1024.png', 1024, 1024, 'icon-full']],
};

const browser = await chromium.launch();
const made = [];

async function context(viewport, deviceScaleFactor) {
  const c = await browser.newContext({
    viewport, deviceScaleFactor, colorScheme: 'dark', locale: 'en-US', timezoneId: 'America/New_York',
    geolocation: { latitude: 40.71, longitude: -74.01 }, permissions: ['geolocation'], serviceWorkers: 'block',
  });
  await c.addInitScript(() => localStorage.setItem('ac:seen', '1'));
  await c.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(WEATHER) }));
  await c.route('https://air-quality-api.open-meteo.com/**', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { european_aqi: 27, us_aqi: 38 } }) }),
  );
  return c;
}

/** A look on the clock, still and settled, with nothing of the page's own controls showing. */
async function look(page, query, at) {
  await page.clock.setFixedTime(at);
  await page.goto(base + query, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const layout = () =>
    page.evaluate(() => [...document.querySelectorAll('.center, .fit-inner, .slot > .widget')]
      .map((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); }).join(';'));
  for (let i = 0, prev = await layout(); i < 15; i++) {
    await page.waitForTimeout(200);
    const now = await layout();
    if (now === prev) break;
    prev = now;
  }
  await page.addStyleTag({ content: '.launch, .scene-switch, .toast { display: none !important; }' });
  await page.waitForTimeout(600);
}

async function save(page, path, jpeg) {
  await page.screenshot({ path, ...(jpeg ? { type: 'jpeg', quality: 88 } : {}) });
  made.push(path);
}

// ---- screenshots
for (const [store, sets] of Object.entries(SHOTS)) {
  await mkdir(out + store, { recursive: true });
  for (const [name, looks, viewport, scale, o = {}] of sets) {
    const c = await context(viewport, scale);
    const page = await c.newPage();
    for (const [i, p] of looks.entries()) {
      await look(page, `?p=${p}${o.tv ? '&tv=1' : ''}`, AT_NIGHT.has(p) ? NIGHT : MORNING);
      await save(page, `${out}${store}/${name}-${i + 1}.${o.jpeg ? 'jpg' : 'png'}`, o.jpeg);
    }
    await c.close();
  }
}

// ---- icons, banners, posters and splash screens
// A banner's backdrop: the Sky look at dusk in New York, the mark's own colors, with its clock taken away.
const DUSK = new Date('2026-12-19T21:30:00Z');
const sky = await (async () => {
  const c = await context({ width: 1920, height: 1080 }, 1);
  const page = await c.newPage();
  await look(page, '?p=sky', DUSK);
  await page.addStyleTag({ content: '.stage > :not(.backdrop) { opacity: 0 !important; }' });
  await page.waitForTimeout(300);
  const png = (await page.screenshot()).toString('base64');
  await c.close();
  return `data:image/png;base64,${png}`;
})();

/** The mark beside the name (wide) or above it (tall), sized from the picture's height. */
function lockup(w, h, tall) {
  const unit = tall ? Math.min(w / 4.2, h / 3) : Math.min(h / 3.2, w / 7.5);
  const mark = markSvg(Math.round(unit * (tall ? 1.25 : 1.1)));
  const name = `<span style="font: 600 ${Math.round(unit * (tall ? 0.62 : 0.78))}px/1 'Inter', sans-serif; letter-spacing: -0.02em; color: ${INK}; white-space: nowrap">Air Clock</span>`;
  return `<div style="display: flex; flex-direction: ${tall ? 'column' : 'row'}; align-items: center; gap: ${Math.round(unit * (tall ? 0.28 : 0.4))}px">${mark}${name}</div>`;
}

function drawing(kind, w, h) {
  const fill = (inner, bg = PAPER) =>
    `<div style="width: ${w}px; height: ${h}px; background: ${bg}; display: grid; place-items: center; overflow: hidden; position: relative">${inner}</div>`;
  const onSky = (inner, dim = 0.35) =>
    fill(`<img src="${sky}" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: brightness(${1 - dim})"><div style="position: relative">${inner}</div>`);
  switch (kind) {
    case 'icon': return iconSvg(0.12, w);
    case 'icon-full': return iconSvg(0.08, w);
    case 'banner': return onSky(lockup(w, h, false));
    case 'poster': return onSky(lockup(w, h, true));
    case 'splash': return fill(lockup(w, h * 0.7, true));
    case 'sky': return onSky('', 0);
    case 'feature':
      return onSky(`<div style="display: grid; gap: ${h * 0.05}px; justify-items: center">${lockup(w, h * 0.75, false)}
        <span style="font: 400 ${Math.round(h * 0.075)}px/1.2 'Inter', sans-serif; color: ${INK}; opacity: 0.85">The most customizable clock for any screen</span></div>`);
  }
  throw new Error(kind);
}

{
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [store, pictures] of Object.entries(PICTURES)) {
    await mkdir(out + store, { recursive: true });
    for (const [file, w, h, kind] of pictures) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(base + '404.html');
      await page.setContent(`<!doctype html><style>
        @font-face { font-family: 'Inter'; font-weight: 100 900; src: url('${base}_astro/${font}') format('woff2'); }
        html, body { margin: 0; background: ${PAPER}; } svg { display: block; }
      </style><body>${drawing(kind, w, h)}</body>`);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(100);
      await save(page, `${out}${store}/${file}`, file.endsWith('.jpg'));
    }
  }
  await page.close();
}

// ---- a page to look them over
const rows = [];
for (const path of made) {
  const rel = path.slice(out.length);
  const img = await browser.newPage();
  await img.goto('file://' + path);
  const size = await img.evaluate(() => { const i = document.querySelector('img'); return `${i.naturalWidth}×${i.naturalHeight}`; });
  await img.close();
  rows.push(`<figure><img src="${rel}" loading="lazy"><figcaption>${rel} · ${size} · ${Math.round((await stat(path)).size / 1024)} KB</figcaption></figure>`);
}
await writeFile(out + 'index.html', `<!doctype html><meta charset="utf-8"><title>Store pictures</title>
<style>body{margin:0;padding:16px;background:#333;color:#eee;font:13px system-ui;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px;align-items:end}
figure{margin:0}img{max-width:100%;max-height:420px;display:block;background:repeating-conic-gradient(#555 0 25%,#444 0 50%) 0 0/16px 16px}</style>
${rows.join('\n')}`);

// The Android app's TV launcher banner is the small one (160×90dp at xhdpi).
await copyFile(out + 'google-play/tv-banner-320x180.png', fileURLToPath(new URL('../android/app/src/main/res/drawable-xhdpi/banner.png', import.meta.url)));

await browser.close();
server.close();
console.log(`${made.length} pictures in screens/store/ (look them over: screens/store/index.html), and the Android app's TV banner`);
