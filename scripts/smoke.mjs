/**
 * Drives the built site like a person would and checks the results:
 * keyboard shortcuts rewrite the link, the editor switches presets, #d= links
 * load, the clock ticks, fullscreen comes and goes by its button and by a
 * double-click, the service worker installs, /presets renders, a face drawn
 * as a picture tells its time and shows it on a tap. A first visit to the
 * plain address gets the start screen, once. Inside a store app (?app=) the
 * page hides what only a browser needs and asks the app to keep the screen on.
 *
 *   node scripts/smoke.mjs
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const context = await browser.newContext({ locale: 'en-US', timezoneId: 'Europe/London', viewport: { width: 1280, height: 800 } });
await context.route('https://api.open-meteo.com/**', (r) =>
  r.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { temperature_2m: 12, weather_code: 61, is_day: 0 }, daily: {} }) }),
);
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : '  ' + detail}`);
  if (!ok) failed++;
};
const search = () => page.evaluate(() => location.search + location.hash);

await page.goto(base, { waitUntil: 'networkidle' });
const start = page.getByRole('dialog', { name: 'Air Clock' });
check('a first visit shows the start screen', (await start.count()) === 1 && (await start.locator('.look').count()) === 8);
await page.getByRole('button', { name: 'Just the time' }).click();
await page.waitForTimeout(300);
check('Just the time closes it for good', (await start.count()) === 0 && (await page.evaluate(() => localStorage.getItem('ac:seen'))) === '1');
await page.reload({ waitUntil: 'networkidle' });
check('default page shows a clock', (await page.locator('span.digital').count()) === 1 && (await start.count()) === 0);

// The address bar follows a change after 250 ms.
await page.keyboard.press('s');
await page.waitForTimeout(450);
check('S turns seconds on and writes ?s=1', (await search()) === '?s=1', await search());
const s1 = await page.locator('.ss').textContent();
await page.waitForTimeout(1300);
const s2 = await page.locator('.ss').textContent();
check('the clock ticks', s1 !== s2, `${s1} → ${s2}`);

await page.keyboard.press('t');
await page.keyboard.press('h');
await page.waitForTimeout(450);
check('T and H add theme and hours', (await search()) === '?h=24&s=1&t=dark', await search());
check('24-hour digits drop AM/PM', (await page.locator('.ap').count()) === 0);

await page.keyboard.press('d');
await page.waitForTimeout(450);
check('D removes the date', (await page.locator('.date').count()) === 0 && (await search()).includes('d=0'), await search());

await page.keyboard.press('p');
await page.waitForTimeout(500);
check('P opens the editor', (await page.locator('aside.panel').count()) === 1);
await page.locator('.start .card[title="Railway"]').click();
await page.waitForTimeout(500);
check('choosing a preset writes ?p=railway', (await search()) === '?p=railway', await search());
check('railway face shows an analog clock', (await page.locator('.screen svg.analog').count()) === 1);
await page.getByRole('button', { name: 'Done' }).click();
await page.waitForTimeout(400);
check('Done closes the editor', (await page.locator('aside.panel').count()) === 0);

// A design only the hash can hold: an analog clock with a custom place name in the bottom-left corner.
await page.goto(
  base + '#d=' + (await page.evaluate(async () => {
    const json = JSON.stringify({ v: 2, widgets: [{ type: 'clock', slot: 'bl', props: { zone: { tz: 'Asia/Tokyo', name: 'Studio' }, face: 'analog' } }, { type: 'clock', slot: 'c' }] });
    const s = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = new Uint8Array(await new Response(s).arrayBuffer());
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  })),
  { waitUntil: 'networkidle' },
);
await page.waitForTimeout(300);
check('#d= link loads its design', (await page.locator('.bl svg.analog').count()) === 1 && (await page.locator('.bl .label').textContent()) === 'Studio');

await page.goto(base + '?w=paris&p=desk', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
check('weather loads on demand', (await page.locator('.weather .temp').count()) >= 1);

await page.goto(base + '?p=railway', { waitUntil: 'networkidle' });
// Hands turn with the CSS rotate property. The railway hand sweeps, but waits at 12 for two
// seconds a minute, so look again if it landed in the wait.
const hand = () => page.locator('.analog .second').evaluate((g) => g.style.transform);
let a1 = await hand();
await page.waitForTimeout(120);
let a2 = await hand();
if (a1 === a2) {
  await page.waitForTimeout(2500);
  a1 = await hand();
  await page.waitForTimeout(120);
  a2 = await hand();
}
check('sweep moves the second hand between seconds', !!a1 && a1 !== a2, `${a1} → ${a2}`);

const sw = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return 'none';
  await navigator.serviceWorker.ready;
  return 'ready';
});
check('service worker installs', sw === 'ready', sw);

await page.goto(base + 'presets', { waitUntil: 'networkidle' });
check('/presets lists the presets in groups', (await page.locator('ul.gallery.presets > li').count()) === 57 && (await page.locator('.jump a').count()) === 8);
await page.mouse.move(400, 400);
await page.mouse.wheel(0, 1200);
await page.waitForFunction(() => scrollY > 600, null, { timeout: 3000 }).catch(() => {});
check('/presets scrolls', await page.evaluate(() => scrollY > 600), String(await page.evaluate(() => scrollY)));

await page.goto(base + 'reference', { waitUntil: 'networkidle' });
check('/reference lists the options', (await page.locator('table').count()) > 3);
await page.goto(base + '?p=desk', { waitUntil: 'networkidle' });

// Fullscreen: the button beside Customize, and a double-click on the clock.
const full = () => page.evaluate(() => !!document.fullscreenElement);
const until = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v || Date.now() > end) return v;
    await page.waitForTimeout(100);
  }
};
await page.mouse.move(600, 300);
await page.mouse.move(640, 320);
const fullButton = page.getByRole('button', { name: 'Fullscreen' });
await fullButton.waitFor({ timeout: 5000 }).catch(() => {});
await fullButton.click();
check('the Fullscreen button fills the screen', await until(full));
check('and shows as pressed', (await fullButton.getAttribute('aria-pressed')) === 'true');
await fullButton.click();
check('and leaves again', await until(async () => !(await full())));
await page.mouse.dblclick(300, 200);
check('a double-click on the clock goes fullscreen', await until(full));
await page.mouse.dblclick(300, 200);
check('and another leaves', await until(async () => !(await full())));
await page.mouse.click(300, 200);
await page.waitForTimeout(500);
check('a single click does not', !(await full()));

// A face drawn as a picture: a screen reader hears the time, and a tap shows it in digits for a moment.
await page.goto(base + '?p=rose', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const told = await page.locator('.reading').getAttribute('aria-label');
check('a picture face tells a screen reader the time', /^\d{1,2}:\d\d( [AP]M)?$/.test(told ?? ''), String(told));
check('it hides its peek until asked', (await page.locator('.peek.on').count()) === 0);
await page.mouse.click(640, 400);
await page.waitForTimeout(500);
check('a tap shows the time in digits', (await page.locator('.peek.on').textContent())?.trim() === told, String(await page.locator('.peek').textContent()));
await page.goto(base + '?p=chroma', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const washed = await page.locator('.stage').evaluate((s) => [s.hasAttribute('data-wash'), getComputedStyle(s).backgroundColor]);
check('Chroma washes the whole screen in its color', washed[0] && washed[1] !== 'rgb(0, 0, 0)', washed.join(' '));

await page.keyboard.press('?');
await page.waitForTimeout(500);
check('? opens help', (await page.locator('dialog[open][aria-labelledby=help-title]').count()) === 1);

// Inside a store app: ?app= is remembered, a TV app gets the TV interface, the
// browser-only bits go, and Keep this screen on asks the app.
const inApp = await browser.newContext({ locale: 'en-US', timezoneId: 'Europe/London', viewport: { width: 1280, height: 720 } });
await inApp.route('https://api.open-meteo.com/**', (r) =>
  r.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { temperature_2m: 12, weather_code: 61, is_day: 0 }, daily: {} }) }),
);
await inApp.addInitScript(() => {
  localStorage.setItem('ac:seen', '1');
  window.told = [];
  window.AirClockApp = { post: (s) => window.told.push(JSON.parse(s)) };
});
const ap = await inApp.newPage();
ap.on('pageerror', (e) => errors.push(String(e)));
ap.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const html = () => ap.evaluate(() => [document.documentElement.className, document.documentElement.dataset.app ?? '']);
await ap.goto(base + '?app=androidtv&p=desk', { waitUntil: 'networkidle' });
let [cls, app] = await html();
check('?app= marks the page as in an app', /\bapp\b/.test(cls) && app === 'androidtv', `${cls} ${app}`);
check('a TV app gets the TV interface', /\btv\b/.test(cls), cls);
check('and ?app= leaves the address', (await ap.evaluate(() => location.search)) === '?p=desk', await ap.evaluate(() => location.search));
await ap.goto(base + '?p=desk', { waitUntil: 'networkidle' });
[cls, app] = await html();
check('the app is remembered without ?app=', app === 'androidtv', app);
await ap.keyboard.press('ArrowDown');
const keep = ap.getByRole('button', { name: 'Keep this screen on' });
await keep.waitFor({ timeout: 5000 }).catch(() => {});
check('an app has no Fullscreen button', (await ap.getByRole('button', { name: 'Fullscreen' }).count()) === 0);
await keep.click();
check('Keep this screen on asks the app', await until(() => ap.evaluate(() => window.told.some((m) => m.t === 'awake' && m.on === true))), JSON.stringify(await ap.evaluate(() => window.told)));
await keep.click();
check('and lets it go', await until(() => ap.evaluate(() => window.told.at(-1)?.on === false)), JSON.stringify(await ap.evaluate(() => window.told)));
await ap.keyboard.press('f');
await ap.waitForTimeout(300);
check('F does nothing in an app', !(await ap.evaluate(() => !!document.fullscreenElement)));
await ap.keyboard.press('?');
const help = ap.locator('dialog[open][aria-labelledby=help-title]');
await help.waitFor({ timeout: 5000 }).catch(() => {});
check('help in an app has no Support link', (await help.getByRole('link', { name: 'Support Air Clock' }).count()) === 0);
await help.getByRole('tab', { name: 'Set up a screen' }).click();
check('and sets up the TV from a phone', await help.getByText('Edit from your phone').first().isVisible());
// The app's Back (Android's Back key never reaches the page): closes what is
// open, and says when nothing was, so the app can leave.
const backs = () => ap.evaluate(() => window.AirClock?.back() ?? null);
check("the app's Back closes help", (await backs()) === true && (await help.count()) === 0);
await ap.keyboard.press('e');
await ap.locator('dialog.ed[open]').waitFor({ timeout: 5000 }).catch(() => {});
check('and the editor', (await backs()) === true && (await until(async () => (await ap.locator('dialog.ed[open]').count()) === 0)));
await ap.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
await ap.waitForTimeout(3200);
check('and with nothing open, lets the app leave', (await backs()) === false);
await ap.goto(base + 'privacy/', { waitUntil: 'networkidle' });
check('the footer hides Support Air Clock in an app', !(await ap.locator('footer').getByRole('link', { name: 'Support Air Clock' }).isVisible()));
await ap.goto(base + '?app=web', { waitUntil: 'networkidle' });
[cls, app] = await html();
check('?app=web forgets the app', !/\bapp\b/.test(cls) && !app && (await ap.evaluate(() => localStorage.getItem('ac:app'))) === null, `${cls} ${app}`);
await inApp.close();

check('no console errors', errors.length === 0, errors.join(' | '));
await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : '\nall good');
process.exit(failed ? 1 : 0);
