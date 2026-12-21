/**
 * The Worker's features end to end, against it running on this machine (wrangler
 * dev, which also serves dist/): a screen pairs, a phone types its code and edits
 * it, and each sees the other's changes, also after the screen reloads. Then the
 * Events widget reads a calendar this script serves, through /api/ics.
 *
 *   npm run build && node scripts/pair.mjs        starts wrangler dev on a free port
 *   BASE=http://localhost:8787/ node scripts/pair.mjs    uses one already running
 *                                                        (with --var ALLOW_PRIVATE:1)
 */
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : '  ' + detail}`);
  if (!ok) failed++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function freePort() {
  const s = createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const { port } = s.address();
  await new Promise((r) => s.close(r));
  return port;
}

let wrangler;
let base = process.env.BASE;
if (!base) {
  const port = await freePort();
  wrangler = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--var', 'ALLOW_PRIVATE:1', '--log-level', 'error'], {
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
    stdio: ['ignore', 'ignore', 'inherit'],
    detached: true,
  });
  base = `http://localhost:${port}/`;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await wait(500);
  }
}
const stopWrangler = () => wrangler && process.kill(-wrangler.pid, 'SIGTERM');

// A calendar on this machine, for /api/ics (ALLOW_PRIVATE lets the Worker fetch it).
const at = (days, h, m = 0) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
};
const day = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};
const ICS = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Family',
  'BEGIN:VEVENT', 'UID:a', `DTSTART:${at(1, 9, 30)}`, `DTEND:${at(1, 10, 30)}`, 'SUMMARY:Piano lesson', 'LOCATION:12 Main St', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:b', `DTSTART;VALUE=DATE:${day(2)}`, `DTEND;VALUE=DATE:${day(3)}`, 'SUMMARY:Cousins visit', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:c', `DTSTART:${at(-3, 18)}`, `DTEND:${at(-3, 19)}`, 'RRULE:FREQ=WEEKLY', 'SUMMARY:Swim team', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:d', `DTSTART:${at(-2, 8)}`, `DTEND:${at(-2, 9)}`, 'SUMMARY:Long gone', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');
const files = createServer((req, res) => {
  if (req.url === '/family.ics') res.writeHead(200, { 'content-type': 'text/calendar' }).end(ICS);
  else res.writeHead(200, { 'content-type': 'text/html' }).end('<p>not a calendar</p>');
});
await new Promise((r) => files.listen(0, '127.0.0.1', r));
const calendar = `http://127.0.0.1:${files.address().port}/family.ics`;

const browser = await chromium.launch();
async function open(url, options = {}) {
  const context = await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York', serviceWorkers: 'block', ...options });
  await context.addInitScript(() => localStorage.setItem('ac:seen', '1'));
  await context.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"current":{}}' }));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/WebSocket|ERR_CONNECTION|status of 4/.test(m.text()) && errors.push(m.text()));
  await page.goto(new URL(url, base).href, { waitUntil: 'load' });
  return { context, page, errors };
}
const link = (page) => page.evaluate(() => location.search + location.hash);
async function until(fn, ms = 5000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v || Date.now() > end) return v;
    await wait(100);
  }
}

try {
  // ---- a screen pairs
  const screen = await open('?p=desk', { viewport: { width: 1280, height: 720 } });
  const sp = screen.page;
  await sp.mouse.move(600, 300);
  await sp.mouse.move(640, 320);
  await sp.getByRole('button', { name: 'Edit from your phone' }).click();
  const sheet = sp.getByRole('dialog', { name: 'Edit from your phone' });
  await sheet.waitFor();
  const shown = (await sheet.locator('.code').textContent()).trim();
  check('the screen shows a pairing code', /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(shown), shown);
  check('and a QR code', await sheet.getByRole('img', { name: /QR code/ }).isVisible());
  check('and waits for a phone', await until(() => sheet.getByText('Waiting for a phone').isVisible()));
  const code = shown.replace('-', '');

  // ---- a phone types it
  const phone = await open('pair/', devices['iPhone 13']);
  const pp = phone.page;
  await pp.getByLabel('Code on the screen').fill('nope');
  await pp.getByRole('button', { name: 'Connect' }).click();
  check('/pair refuses a wrong code', await pp.getByText(/isn’t a pairing code/).isVisible());
  // Lower case, with a dash and O for 0: all read the same.
  await pp.getByLabel('Code on the screen').fill(`${shown.toLowerCase().replace(/0/g, 'o')}`);
  await pp.getByRole('button', { name: 'Connect' }).click();
  await pp.waitForURL(/\?remote=/);
  check('/pair opens the remote', (await link(pp)) === `?remote=${code}`, await link(pp));
  await pp.getByRole('complementary', { name: 'Editor' }).waitFor({ timeout: 8000 });
  check('the phone opens the editor with the screen’s design', await pp.getByRole('button', { name: 'Preview of Desk' }).getAttribute('aria-pressed') === 'true');
  check('the phone says it is editing the screen', await until(() => pp.getByText('Editing the screen').isVisible()));
  check('the screen says a phone connected', await until(() => sp.getByText('A phone is connected').first().isVisible()));
  check('and closes its sheet', await until(async () => !(await sheet.isVisible())));

  // ---- the phone edits the screen
  await pp.getByRole('button', { name: 'Preview of Flip' }).click();
  check('a change on the phone shows on the screen', await until(async () => (await link(sp)) === '?p=flip'), await link(sp));
  check('the phone keeps its remote address', (await link(pp)) === `?remote=${code}`, await link(pp));

  // ---- and the screen's own changes reach the phone
  await sp.locator('body').click({ position: { x: 5, y: 5 } });
  await sp.keyboard.press('h');
  await until(async () => (await link(sp)) !== '?p=flip');
  const changed = await link(sp);
  check('a key on the screen changes it', changed !== '?p=flip', changed);
  check('and the phone follows', await until(async () => (await pp.getByRole('button', { name: 'Preview of Flip' }).getAttribute('aria-pressed')) === 'false'));

  // ---- the screen reloads: still paired, still its design
  await sp.reload({ waitUntil: 'load' });
  await wait(1200);
  check('a reloaded screen keeps its design', (await link(sp)) === changed, await link(sp));
  await pp.getByRole('button', { name: 'Preview of Desk' }).click();
  check('and still takes the phone’s changes', await until(async () => (await link(sp)) === '?p=desk'), await link(sp));

  // ---- codes nobody uses, and broken ones
  const stray = await open('?remote=ZZZZ0000', devices['iPhone 13']);
  check('a code no screen uses says so', await until(() => stray.page.getByText('No screen uses ZZZZ-0000').isVisible()));
  await stray.page.goto(new URL('?remote=abc', base).href);
  check('a broken code says so', await until(() => stray.page.getByText('That pairing code isn’t right').isVisible()));
  await stray.context.close();

  // ---- stop pairing
  await sp.mouse.move(600, 300);
  await sp.mouse.move(640, 320);
  await sp.getByRole('button', { name: 'Edit from your phone' }).click();
  await sp.getByRole('button', { name: 'Stop pairing' }).click();
  check('stop pairing forgets the code', (await sp.evaluate(() => localStorage.getItem('ac:pair'))) === null);
  check('and the phone sees the screen go', await until(() => pp.getByText('The screen is offline').isVisible()));

  check('no errors on the screen', !screen.errors.length, screen.errors.join(' | '));
  check('no errors on the phone', !phone.errors.length, phone.errors.join(' | '));
  await screen.context.close();
  await phone.context.close();

  // ---- calendars through /api/ics
  const api = (u) => fetch(new URL(`api/ics?url=${encodeURIComponent(u)}`, base));
  let res = await api(calendar);
  check('/api/ics passes a calendar on', res.ok && (await res.text()).startsWith('BEGIN:VCALENDAR'), String(res.status));
  res = await api(calendar.replace('family.ics', 'page.html'));
  check('/api/ics refuses a page that is not a calendar', res.status === 422, String(res.status));
  res = await api('ftp://example.com/x.ics');
  check('/api/ics refuses other schemes', res.status === 400, String(res.status));

  // ---- the Events widget, added in the editor
  const clock = await open('', { viewport: { width: 1280, height: 720 } });
  const cp = clock.page;
  const list = cp.locator('.screen .events');
  await cp.locator('.screen [data-wid]').first().waitFor();
  await cp.keyboard.press('e');
  await cp.getByRole('complementary', { name: 'Editor' }).waitFor();
  await cp.getByRole('button', { name: 'Add', exact: true }).click();
  await cp.getByRole('button', { name: /^Events sample/ }).click();
  check('a new Events widget shows sample events', await until(() => list.getByText('Dentist').isVisible(), 8000));
  check('and says where to add a calendar', await list.getByRole('button', { name: /Add your calendar/ }).isVisible());
  const address = cp.getByLabel('Calendar address');
  if (!(await address.isVisible())) await cp.getByRole('button', { name: /^Events/ }).first().click();
  await address.fill(calendar);
  check('a calendar address loads its events', await until(() => list.getByText('Piano lesson').isVisible(), 8000));
  check('with all-day events', await list.getByText('Cousins visit').isVisible());
  check('and repeating ones, each time', (await list.getByText('Swim team').count()) === 2, String(await list.getByText('Swim team').count()));
  check('but not past ones', !(await list.getByText('Long gone').count()));
  check('and the calendar’s name', await list.getByText('Family', { exact: true }).isVisible());
  await cp.getByRole('button', { name: 'Share' }).click();
  check('Share warns that the link shows the calendar', await until(() => cp.getByText(/Anyone with this link can see/).isVisible()));
  await cp.getByRole('dialog', { name: 'Share' }).getByRole('button', { name: 'Close' }).click();
  await cp.getByRole('button', { name: 'Done' }).click();
  await wait(400);
  // Offline after a reload: the last list is kept.
  await clock.context.route('**/api/ics**', (r) => r.abort());
  await cp.reload({ waitUntil: 'load' });
  check('a reloaded clock shows the kept list, even offline', await until(() => list.getByText('Piano lesson').isVisible(), 8000));
  check('no errors on the calendar clock', !clock.errors.filter((e) => !/api\/ics/.test(e)).length, clock.errors.join(' | '));
  await clock.context.close();
} catch (e) {
  console.error(e);
  failed++;
} finally {
  await browser.close();
  files.close();
  stopWrangler();
}
console.log(failed ? `\n${failed} failed` : '\nall good');
process.exit(failed ? 1 : 0);
