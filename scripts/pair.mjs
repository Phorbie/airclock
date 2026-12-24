/**
 * The Worker's features end to end, against it running on this machine (wrangler
 * dev, which also serves dist/): a screen pairs, a phone types its code and edits
 * it, and each sees the other's changes, also after the screen reloads; and a
 * screen without WebSockets (a Roku) gets a phone's changes over plain HTTP. Then the
 * Events widget reads a calendar this script serves, through /api/ics. Last, an
 * open screen is counted (/api/count) and the count read back (/api/stats).
 *
 *   npm run build && node scripts/pair.mjs        starts wrangler dev on a free port
 *   BASE=http://localhost:8787/ node scripts/pair.mjs    uses one already running
 *                     (with --var ALLOW_PRIVATE:1 --var STATS_KEY:test-key)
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
  wrangler = spawn('npx', ['wrangler', 'dev', '--port', String(port), '--var', 'ALLOW_PRIVATE:1', '--var', 'STATS_KEY:test-key', '--log-level', 'error'], {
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
/** The screen's buttons show when the mouse moves, once the clock has started: on a cold
 *  Worker the first moves can come before that, so keep moving until the button shows. */
async function phoneButton(page) {
  const button = page.getByRole('button', { name: 'Edit from your phone' });
  let n = 0;
  await until(async () => {
    await page.mouse.move(600 + (n % 2) * 40, 300 + (n++ % 2) * 20);
    return button.isVisible();
  }, 20000);
  return button;
}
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
  await (await phoneButton(sp)).click();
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
  await (await phoneButton(sp)).click();
  await sp.getByRole('button', { name: 'Stop pairing' }).click();
  check('stop pairing forgets the code', (await sp.evaluate(() => localStorage.getItem('ac:pair'))) === null);
  check('and the phone hears pairing stopped', await until(() => pp.getByText('The screen stopped pairing').isVisible()));
  const again = await open(`?remote=${code}`, devices['iPhone 13']);
  check('and the old code no longer reaches a screen', await until(() => again.page.getByText(`No screen uses ${shown}`).isVisible()));
  await again.context.close();

  // ---- a screen without WebSockets (Roku) asks over plain HTTP
  const now = async (c) => {
    const r = await fetch(new URL(`api/pair/${c}/now?kind=tv`, base));
    return { status: r.status, body: r.headers.get('content-type')?.includes('json') ? await r.json() : {} };
  };
  const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const tvCode = Array.from({ length: 8 }, () => ALPHA[Math.floor(Math.random() * 32)]).join('');
  let asked = await now(tvCode);
  check('a screen asking over HTTP finds an empty room', asked.status === 200 && asked.body.link === null && asked.body.remotes === 0, JSON.stringify(asked));
  check('a broken code is refused', (await now('abc')).status === 400);
  const tvPhone = await open(`?remote=${tvCode}`, devices['iPhone 13']);
  const tp = tvPhone.page;
  await tp.getByRole('complementary', { name: 'Editor' }).waitFor({ timeout: 8000 });
  check('a phone finds the asking screen', await until(() => tp.getByText('Editing the screen').isVisible()));
  asked = await now(tvCode);
  check('which gets the phone’s design', typeof asked.body.link === 'string' && asked.body.remotes === 1, JSON.stringify(asked.body));
  await tp.getByRole('button', { name: 'Preview of Flip' }).click();
  check('and the phone’s changes', await until(async () => (await now(tvCode)).body.link === '?p=flip'));
  check('no errors on that phone', !tvPhone.errors.length, tvPhone.errors.join(' | '));
  await tvPhone.context.close();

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
  await address.waitFor();
  check('with accounts off, the editor doesn’t offer Your calendars', !(await cp.getByRole('radio', { name: 'Your calendars' }).count()));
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

  // ---- counting open screens
  {
    const origin = new URL(base).origin;
    const ping = { k: 'open', d: 'tv', l: 'desk', h: 0, r: 1, v: 0 };
    const post = (body, from = origin) =>
      fetch(new URL('api/count', base), { method: 'POST', headers: { 'content-type': 'application/json', origin: from }, body: JSON.stringify(body) });
    check('a ping from another site is refused', (await post(ping, 'https://example.com')).status === 403);
    check('a ping that makes no sense is refused', (await post({ ...ping, k: 'visit' })).status === 400);
    check('the stats need their key', (await fetch(new URL('api/stats', base))).status === 401);
    // A person's browser: automated ones are not counted, so this one pretends.
    const person = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
    await person.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      localStorage.setItem('ac:seen', '1');
    });
    const sp = await person.newPage();
    await sp.clock.install();
    const opened = sp.waitForRequest((r) => r.url().endsWith('/api/count'), { timeout: 8000 }).catch(() => null);
    await sp.goto(new URL('?p=railway', base).href, { waitUntil: 'load' });
    const first = await opened;
    const sent = first?.postDataJSON() ?? {};
    check('an open screen says so: its kind, look and time open, nothing else', sent.k === 'open' && sent.d === 'computer' && sent.l === 'railway' && Object.keys(sent).sort().join() === 'd,h,k,l,r,v', JSON.stringify(sent));
    check('and hears how often to ping', (await (await first?.response())?.json())?.rate === 1);
    const hourly = sp.waitForRequest((r) => r.url().endsWith('/api/count'), { timeout: 8000 }).catch(() => null);
    await sp.clock.fastForward('01:00:01');
    const again = (await hourly)?.postDataJSON() ?? {};
    check('an hour later, still open and in view, it says so again', again.k === 'hour' && again.h === 1, JSON.stringify(again));
    await (await hourly)?.response();
    await person.close();
    // Asking not to be tracked: no ping at all.
    const gpc = await browser.newContext({ serviceWorkers: 'block' });
    await gpc.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true });
      localStorage.setItem('ac:seen', '1');
    });
    const gp = await gpc.newPage();
    let pinged = false;
    gp.on('request', (r) => (pinged ||= r.url().endsWith('/api/count')));
    await gp.goto(new URL('?p=railway', base).href, { waitUntil: 'load' });
    await wait(2500);
    check('a browser with Global Privacy Control is never counted', !pinged);
    await gpc.close();
    // Turned off on the privacy page: no ping either.
    const quiet = await browser.newContext({ serviceWorkers: 'block' });
    await quiet.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      localStorage.setItem('ac:seen', '1');
    });
    const qp = await quiet.newPage();
    await qp.goto(new URL('privacy', base).href, { waitUntil: 'load' });
    const toggle = qp.getByRole('switch', { name: 'Count this screen' });
    check('the privacy page says this screen is counted', (await toggle.isChecked()) && (await qp.getByText('Screens in this browser are counted.').isVisible()));
    await toggle.click();
    check('and its switch turns that off', await qp.getByText('Screens in this browser are not counted.').isVisible());
    let quietPing = false;
    qp.on('request', (r) => (quietPing ||= r.url().endsWith('/api/count')));
    await qp.goto(new URL('?p=railway', base).href, { waitUntil: 'load' });
    await wait(2500);
    check('then the clock in that browser is never counted', !quietPing);
    await qp.goto(new URL('privacy', base).href, { waitUntil: 'load' });
    check('the footer links to Support Air Clock', (await qp.getByRole('link', { name: 'Support Air Clock' }).getAttribute('href'))?.startsWith('https://buy.stripe.com/'));
    check('the privacy page gives the contact address', (await qp.locator('a[href="mailto:hello@airclock.net"]').count()) >= 2);
    check('and the page remembers', !(await qp.getByRole('switch', { name: 'Count this screen' }).isChecked()));
    await quiet.close();
    const key = process.env.STATS_KEY ?? 'test-key';
    const report = await (await fetch(new URL('api/stats', base), { headers: { authorization: `Bearer ${key}` } })).json();
    check('the stats count the screen and its look', report.week.opens >= 1 && report.week.hours >= 1 && report.week.look.some((l) => l.key === 'railway'), JSON.stringify(report.week));
    check('and the hour it ran', report.hours.slice(-2).some((h) => h.screens >= 1), JSON.stringify(report.hours.slice(-2)));
    // The stats page, with a wrong key and then the right one.
    const owner = await open('stats');
    const op = owner.page;
    await op.getByLabel('Stats key').fill('not-the-key');
    await op.getByRole('button', { name: 'Show stats' }).click();
    check('the stats page refuses a wrong key', await until(() => op.getByText('That key is wrong.').isVisible()));
    await op.getByLabel('Stats key').fill(key);
    await op.getByRole('button', { name: 'Show stats' }).click();
    check('and with the key shows the screens', await until(() => op.getByText('Screens open in the last hour').isVisible(), 8000));
    check('with both charts and their tables', (await op.getByRole('slider').count()) === 2 && (await op.getByText('Show as a table').count()) >= 4);
    check('and the look the screen had', await op.locator('.meters').getByText('Railway', { exact: true }).isVisible());
    await op.reload({ waitUntil: 'load' });
    check('and keeps the key on this device', await until(() => op.getByText('Screens open in the last hour').isVisible(), 8000));
    check('no errors on the stats page', !owner.errors.length, owner.errors.join(' | '));
    await owner.context.close();
  }

  {
    // Accounts stay off until the ACCOUNTS variable is "on", as on airclock.net today.
    console.log('\nAccounts, switched off');
    const config = await (await fetch(base + 'api/auth/config')).json();
    check('the Worker says accounts are off', config.on === false && config.google === false, JSON.stringify(config));
    const me = await fetch(base + 'api/me');
    const start = await fetch(base + 'api/auth/email/start', { method: 'POST', headers: { origin: base.replace(/\/$/, '') }, body: '{"email":"a@example.com"}' });
    check('and answers nothing else about them', me.status === 404 && start.status === 404);
    const visitor = await open(base + 'account');
    check('the Account page says they are coming', await until(() => visitor.page.getByText('Accounts are coming soon').isVisible(), 8000));
    check('with no way to sign in', (await visitor.page.getByRole('button').count()) === 0);
    check('no errors on the Account page', !visitor.errors.length, visitor.errors.join(' | '));
    await visitor.context.close();
  }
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
