/**
 * Accounts end to end, against the Worker running on this machine (wrangler dev,
 * which also serves dist/) with ACCOUNTS on. Sign-in codes are read from what
 * wrangler dev prints instead of sending email; a passkey comes from Chromium's
 * virtual authenticator; and a small stand-in for Google runs on this machine
 * (GOOGLE_BASE, honored only with ALLOW_PRIVATE=1), for signing in and for Google
 * Calendar, which also serves a calendar file for adding a calendar address.
 * Another stands in for Stripe (STRIPE_BASE): its checkout page pays at once and
 * sends the browser back, and webhooks are signed here the way Stripe signs them.
 *
 *   npm run build && node scripts/accounts.mjs
 *   SHOTS=1 node scripts/accounts.mjs      also saves screens/account-*.png
 */
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : '  ' + detail}`);
  if (!ok) failed++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(150)) {
    try {
      if (await fn()) return true;
    } catch {}
  }
  return false;
};
const shot = async (page, name) => process.env.SHOTS && page.screenshot({ path: `screens/account-${name}.png`, fullPage: true });

async function freePort() {
  const s = createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const { port } = s.address();
  await new Promise((r) => s.close(r));
  return port;
}

// ---------------------------------------------------------------- a stand-in for Google

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const hex = () => randomBytes(12).toString('hex');
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
/** Who "Google" says is signing in next. */
let googleUser = { sub: 'g-100', email: 'ada@gmail.example', name: 'Ada' };
/** false: the person unticks seeing calendars on Google's screen. */
let calendarAllowed = true;
const grants = new Map();
// Calendar tokens: refresh and access token to whose calendars they read.
const refreshTokens = new Map();
const accessTokens = new Map();
const revoked = [];
let refreshes = 0;

// Each Google account's calendars, and their events, from now.
const HOUR = 3600_000;
const iso = (ms) => new Date(ms).toISOString();
const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const calendarsOf = (email) => [
  { id: email, summary: email, primary: true, backgroundColor: '#4285f4' },
  { id: 'family@group.calendar.google.com', summary: 'Family', backgroundColor: '#0b8043' },
];
const eventsOf = (id) =>
  id === 'family@group.calendar.google.com'
    ? [{ summary: 'Dinner at Grandma’s', start: { date: day(1) }, end: { date: day(2) } }]
    : [
        { summary: 'Standup', location: 'Room 4', start: { dateTime: iso(Date.now() + 2 * HOUR) }, end: { dateTime: iso(Date.now() + 2.25 * HOUR) } },
        { summary: 'Skipped meeting', start: { dateTime: iso(Date.now() + 3 * HOUR) }, end: { dateTime: iso(Date.now() + 4 * HOUR) }, attendees: [{ self: true, responseStatus: 'declined' }] },
        { status: 'cancelled', summary: 'Called off', start: { dateTime: iso(Date.now() + 5 * HOUR) }, end: { dateTime: iso(Date.now() + 6 * HOUR) } },
      ];
const stamp = (ms) => iso(ms).replace(/[-:]/g, '').replace(/\.\d+/, '');
const ICS = () =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Book club', 'BEGIN:VEVENT', 'UID:book-1',
    `DTSTART:${stamp(Date.now() + 3 * 86_400_000)}`, `DTEND:${stamp(Date.now() + 3 * 86_400_000 + 2 * HOUR)}`,
    'SUMMARY:Book club meets', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');

const sendJson = (res, status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
const google = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  let raw = '';
  for await (const c of req) raw += c;
  if (u.pathname === '/auth') {
    const code = hex();
    grants.set(code, { ...googleUser, scope: u.searchParams.get('scope') ?? '', nonce: u.searchParams.get('nonce'), challenge: u.searchParams.get('code_challenge'), client: u.searchParams.get('client_id') });
    const back = new URL(u.searchParams.get('redirect_uri'));
    back.searchParams.set('code', code);
    back.searchParams.set('state', u.searchParams.get('state'));
    res.writeHead(302, { location: back.href }).end();
    return;
  }
  if (u.pathname === '/token' && req.method === 'POST') {
    const f = new URLSearchParams(raw);
    if (f.get('grant_type') === 'refresh_token') {
      const email = refreshTokens.get(f.get('refresh_token'));
      if (!email || f.get('client_secret') !== 'test-secret') return sendJson(res, 400, { error: 'invalid_grant' });
      refreshes++;
      const access = hex();
      accessTokens.set(access, email);
      return sendJson(res, 200, { access_token: access, expires_in: 3600, token_type: 'Bearer' });
    }
    const g = grants.get(f.get('code'));
    grants.delete(f.get('code'));
    const pkce = g && createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url') === g.challenge;
    if (!g || !pkce || f.get('client_secret') !== 'test-secret' || g.client !== 'test-client') return sendJson(res, 400, { error: 'invalid_grant' });
    const idToken = [b64({ alg: 'none' }), b64({ iss: googleBase, aud: 'test-client', sub: g.sub, email: g.email, email_verified: true, hd: g.hd, name: g.name, nonce: g.nonce, exp: Math.floor(Date.now() / 1000) + 600 }), 'x'].join('.');
    const body = { id_token: idToken };
    if (g.scope.split(' ').includes(CALENDAR_SCOPE)) {
      const access = hex(), refresh = hex();
      accessTokens.set(access, g.email);
      refreshTokens.set(refresh, g.email);
      // Already all but expired, so the first read must refresh it.
      Object.assign(body, { access_token: access, refresh_token: refresh, expires_in: 1, scope: calendarAllowed ? `openid email ${CALENDAR_SCOPE}` : 'openid email' });
    }
    return sendJson(res, 200, body);
  }
  if (u.pathname === '/revoke' && req.method === 'POST') {
    const t = new URLSearchParams(raw).get('token');
    revoked.push(t);
    refreshTokens.delete(t);
    return sendJson(res, 200, {});
  }
  if (u.pathname.startsWith('/calendar/v3/')) {
    const email = accessTokens.get((req.headers.authorization ?? '').replace(/^Bearer /, ''));
    if (!email) return sendJson(res, 401, { error: { code: 401 } });
    if (u.pathname === '/calendar/v3/users/me/calendarList') return sendJson(res, 200, { items: calendarsOf(email) });
    const m = u.pathname.match(/^\/calendar\/v3\/calendars\/([^/]+)\/events$/);
    if (m) return sendJson(res, 200, { items: eventsOf(decodeURIComponent(m[1])) });
  }
  if (u.pathname === '/cal.ics') return res.writeHead(200, { 'content-type': 'text/calendar' }).end(ICS());
  if (u.pathname === '/page.html') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><p>Not a calendar');
  res.writeHead(404).end();
});
await new Promise((r) => google.listen(0, '127.0.0.1', r));
const googleBase = `http://127.0.0.1:${google.address().port}`;

// ---------------------------------------------------------------- a stand-in for Stripe

const STRIPE_KEY = 'sk_test_stand_in';
const WEBHOOK_SECRET = 'whsec_stand_in';
const stripeSessions = new Map();
const stripeAsked = [];
const stripe = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  let raw = '';
  for await (const c of req) raw += c;
  const form = new URLSearchParams(raw);
  stripeAsked.push({ method: req.method, path: u.pathname, auth: req.headers.authorization, version: req.headers['stripe-version'], form });
  if (req.method === 'GET' && u.pathname === '/v1/prices') {
    const ok = u.searchParams.get('lookup_keys[]') === 'air-clock-plus';
    return sendJson(res, 200, { object: 'list', data: ok ? [{ id: 'price_plus', unit_amount: 1900, currency: 'usd' }] : [] });
  }
  if (req.method === 'POST' && u.pathname === '/v1/checkout/sessions') {
    const id = `cs_test_${hex()}`;
    const s = {
      id, object: 'checkout.session', mode: form.get('mode'), status: 'open', payment_status: 'unpaid',
      client_reference_id: form.get('client_reference_id'), metadata: { plus: form.get('metadata[plus]'), account: form.get('metadata[account]') },
      payment_intent: null, amount_total: 1900, currency: 'usd', created: Math.floor(Date.now() / 1000), livemode: false,
      success_url: form.get('success_url'), cancel_url: form.get('cancel_url'), url: `${stripeBase}/pay/${id}`,
    };
    stripeSessions.set(id, s);
    return sendJson(res, 200, s);
  }
  const read = u.pathname.match(/^\/v1\/checkout\/sessions\/(cs_test_\w+)$/);
  if (req.method === 'GET' && read) {
    const s = stripeSessions.get(read[1]);
    return s ? sendJson(res, 200, s) : sendJson(res, 404, { error: { message: 'No such checkout.session' } });
  }
  // Stripe's checkout page: pays at once (or is cancelled) and sends the browser back.
  const pay = u.pathname.match(/^\/pay\/(cs_test_\w+)$/);
  const s = pay && stripeSessions.get(pay[1]);
  if (s) {
    if (u.searchParams.has('cancel')) return res.writeHead(303, { location: s.cancel_url }).end();
    Object.assign(s, { status: 'complete', payment_status: 'paid', payment_intent: `pi_${hex()}` });
    return res.writeHead(303, { location: s.success_url.replace('{CHECKOUT_SESSION_ID}', s.id) }).end();
  }
  res.writeHead(404).end();
});
await new Promise((r) => stripe.listen(0, '127.0.0.1', r));
const stripeBase = `http://127.0.0.1:${stripe.address().port}`;

// Everyone signing in here has Plus without buying it, but for PAT and NAN, who buy it.
const GIFTED = ['ada@example.com', 'ada@gmail.example', 'bea@example.com', 'cal@example.com', 'cal@gmail.com', 'cy@gmail.example',
  'dee@example.com', 'des@example.com', 'eve@example.com', 'keep@example.com', 'other@example.com', 'own@example.com', 'gift@gmail.example'];

// ---------------------------------------------------------------- the Worker

const port = await freePort();
const base = `http://localhost:${port}/`;
// Fresh storage each run, so accounts from an earlier run don't linger.
const state = mkdtempSync(join(tmpdir(), 'airclock-accounts-'));
let printed = '';
const wrangler = spawn(
  'npx',
  ['wrangler', 'dev', '--port', String(port), '--log-level', 'info', '--persist-to', state,
    '--var', 'ACCOUNTS:on', '--var', 'ALLOW_PRIVATE:1',
    '--var', 'GOOGLE_CLIENT_ID:test-client', '--var', 'GOOGLE_CLIENT_SECRET:test-secret', '--var', `GOOGLE_BASE:${googleBase}`,
    '--var', `CALENDAR_KEY:${randomBytes(32).toString('base64')}`,
    '--var', `STRIPE_SECRET_KEY:${STRIPE_KEY}`, '--var', `STRIPE_WEBHOOK_SECRET:${WEBHOOK_SECRET}`, '--var', `STRIPE_BASE:${stripeBase}`,
    '--var', `PLUS_EMAILS:${GIFTED.join(' ')}`],
  { env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }, stdio: ['ignore', 'pipe', 'inherit'], detached: true },
);
wrangler.stdout.on('data', (d) => (printed += d));
const stop = () => {
  try {
    process.kill(-wrangler.pid, 'SIGTERM');
  } catch {}
  google.close();
  stripe.close();
  setTimeout(() => rmSync(state, { recursive: true, force: true }), 500).unref();
};
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(base + 'api/auth/config')).ok) break;
  } catch {}
  await wait(500);
}

/** The code in the next email to this address that wrangler dev prints. */
async function codeFor(email, after) {
  for (let i = 0; i < 40; i++) {
    const tail = printed.slice(after);
    const m = [...tail.matchAll(/To: (\S+)\s*\nSubject: (\d{6}) is your Air Clock code/g)].find((x) => x[1] === email);
    if (m) return m[2];
    await wait(250);
  }
  return null;
}

const browser = await chromium.launch();
let shown = null;
try {
  // ---------------------------------------------------------------- signing in by email

  const ctx = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  shown = page;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // A passkey that answers by itself, like Face ID saying yes.
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  await page.goto(base + 'account');
  await page.getByRole('button', { name: 'Email me a code' }).waitFor();
  await shot(page, 'signed-out');
  check('signed out, the page offers a passkey, Google and a code by email',
    (await page.getByRole('button', { name: 'Sign in with a passkey' }).count()) === 1 &&
      (await page.getByRole('button', { name: 'Continue with Google' }).count()) === 1);

  const ADA = 'ada@example.com';
  let mark = printed.length;
  await page.getByLabel(/code by email/).fill('  Ada@Example.com ');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByText(`Enter the code sent to`).waitFor();
  await shot(page, 'code');
  const code = await codeFor(ADA, mark);
  check('a six-digit code is emailed to the address, lowercased', !!code);
  await page.getByLabel(/Enter the code/).fill('000000');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByText('That code isn’t right').waitFor();
  check('a wrong code is turned away', true);
  await page.getByLabel(/Enter the code/).fill(code ?? '');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByText('Signed in as').waitFor();
  check('the right code signs in', (await page.locator('.lead strong').textContent()) === ADA);
  await shot(page, 'signed-in');
  const cookies = await ctx.cookies();
  const session = cookies.find((c) => c.name === '__Host-ac_s');
  check('the session cookie is HttpOnly, Secure and Lax', session?.httpOnly && session?.secure && session?.sameSite === 'Lax');

  // ---------------------------------------------------------------- passkeys

  await page.getByRole('button', { name: 'Add a passkey' }).click();
  await page.getByText('Passkey added').waitFor();
  check('a passkey can be added and is listed', (await page.locator('.list li', { hasText: 'Passkey' }).count()) === 1);
  check('the offer to add one goes away', (await page.locator('.offer').count()) === 0);

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Sign in with a passkey' }).waitFor();
  check('Sign out signs out', (await ctx.cookies()).every((c) => c.name !== '__Host-ac_s'));
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await page.getByText('Signed in as').waitFor();
  check('the passkey signs back in to the same account', (await page.locator('.lead strong').textContent()) === ADA);
  check('the passkey shows when it was last used', (await page.locator('.list li', { hasText: 'last used' }).count()) === 1);

  // ---------------------------------------------------------------- Google

  googleUser = { sub: 'g-100', email: 'ada@gmail.example', name: 'Ada' };
  await page.getByRole('button', { name: 'Add Google' }).click();
  await page.getByText('Google added').waitFor();
  await page.locator('.list li', { hasText: 'ada@gmail.example' }).waitFor({ timeout: 5000 }).catch(() => {});
  check('Google can be added to a signed-in account', (await page.locator('.list li', { hasText: 'ada@gmail.example' }).count()) === 1);
  check('the address bar is tidied after coming back from Google', new URL(page.url()).search === '');

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.getByText('Signed in as').waitFor();
  check('Google signs in to the account it was added to', (await page.locator('.lead strong').textContent()) === ADA);

  // A Google account with the account's own address joins it, when Google vouches
  // for the address (here, a Workspace domain).
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  googleUser = { sub: 'g-200', email: ADA, name: 'Ada L', hd: 'example.com' };
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.getByText('Signed in as').waitFor();
  await shot(page, 'ways');
  check('a Google account with the same verified email joins the same account',
    (await page.locator('.lead strong').textContent()) === ADA && (await page.locator('.list li', { hasText: 'Google' }).count()) === 2);

  // Google can't be added to a second account while it signs in to the first.
  const other = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
  const p2 = await other.newPage();
  await p2.goto(base + 'account');
  const BEA = 'bea@example.com';
  mark = printed.length;
  await p2.getByLabel(/code by email/).fill(BEA);
  await p2.getByRole('button', { name: 'Email me a code' }).click();
  await p2.getByLabel(/Enter the code/).fill((await codeFor(BEA, mark)) ?? '');
  await p2.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p2.getByText('Signed in as').waitFor();
  googleUser = { sub: 'g-100', email: 'ada@gmail.example', name: 'Ada' };
  await p2.getByRole('button', { name: 'Add Google' }).click();
  await p2.getByText('already signs in to another').waitFor();
  check('a Google account can’t sign in to two accounts', (await p2.locator('.list li', { hasText: 'Google' }).count()) === 0);

  // A Google account Google doesn't vouch for the address of can't join an account
  // that has it: someone may have made it with an address they no longer own.
  await p2.getByRole('button', { name: 'Sign out', exact: true }).click();
  googleUser = { sub: 'g-400', email: BEA, name: 'Not Bea' };
  await p2.getByRole('button', { name: 'Continue with Google' }).click();
  await p2.getByText('Sign in with a code sent to it, then add Google').waitFor();
  check('a Google account can’t join by an address Google doesn’t vouch for', (await p2.getByText('Signed in as').count()) === 0);

  // A new Google account with a new address makes a new account, which can be deleted.
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  googleUser = { sub: 'g-300', email: 'cy@gmail.example', name: 'Cy' };
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.getByText('Signed in as').waitFor();
  check('a new Google account makes a new account', (await page.locator('.lead strong').textContent()) === 'cy@gmail.example');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await page.getByText('Your account is deleted').waitFor();
  check('Delete for good signs out', (await page.getByRole('button', { name: 'Continue with Google' }).count()) === 1);
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.getByText('Signed in as').waitFor();
  check('after deleting, that Google account starts a fresh account',
    (await page.locator('.lead strong').textContent()) === 'cy@gmail.example' && (await page.locator('.list li', { hasText: 'Passkey' }).count()) === 0);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await page.getByText('Your account is deleted').waitFor();

  // ---------------------------------------------------------------- removing a way in

  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await page.getByText('Signed in as').waitFor();
  const [saved] = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials;
  await page.locator('.list li', { hasText: 'Passkey' }).getByRole('button', { name: 'Remove' }).click();
  await page.locator('.list li', { hasText: 'Passkey' }).waitFor({ state: 'detached' });
  check('a passkey can be removed', true);
  await wait(300);
  const left = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials;
  check('removing it tells the device to forget it too', left.length === 0, `${left.length} left`);
  // Put it back on the device, as if the device hadn't listened: Air Clock still says no.
  await cdp.send('WebAuthn.addCredential', { authenticatorId, credential: saved });
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await page.getByText('doesn’t know that passkey').waitFor();
  check('a removed passkey no longer signs in', (await page.getByText('Signed in as').count()) === 0);

  // ---------------------------------------------------------------- signing out everywhere

  const ada2 = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p3 = await ada2.newPage();
  await p3.goto(base + 'account');
  mark = printed.length;
  await p3.getByLabel(/code by email/).fill(ADA);
  await p3.getByRole('button', { name: 'Email me a code' }).click();
  await p3.getByLabel(/Enter the code/).fill((await codeFor(ADA, mark)) ?? '');
  await p3.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p3.getByText('Signed in as').waitFor();
  await shot(p3, 'phone');
  googleUser = { sub: 'g-200', email: ADA, name: 'Ada L', hd: 'example.com' };
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.getByText('Signed in as').waitFor();
  check('two devices are signed in to the same account', (await (await p3.request.get(base + 'api/me')).json()).email === ADA && (await page.locator('.lead strong').textContent()) === ADA);
  await page.getByRole('button', { name: 'Sign out everywhere' }).click();
  await page.getByText('Signed out on every device').waitFor();
  const elsewhere = await (await p3.request.get(base + 'api/me')).json();
  check('Sign out everywhere signs out the other device too', elsewhere.signedIn === false);

  check('no page errors', errors.length === 0, errors.join('; '));
  await Promise.all([ctx.close(), other.close(), ada2.close()]);

  // ---------------------------------------------------------------- your calendars

  const seen = (loc, ms = 8000) => loc.waitFor({ timeout: ms }).then(() => true, () => false);
  const calx = await browser.newContext({ locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  await calx.addInitScript(() => localStorage.setItem('ac:seen', '1'));
  await calx.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"current":{}}' }));
  const cp = await calx.newPage();
  const calErrors = [];
  cp.on('pageerror', (e) => calErrors.push(e.message));
  const CAL = 'cal@example.com';
  await cp.goto(base + 'account');
  mark = printed.length;
  await cp.getByLabel(/code by email/).fill(CAL);
  await cp.getByRole('button', { name: 'Email me a code' }).click();
  await cp.getByLabel(/Enter the code/).fill((await codeFor(CAL, mark)) ?? '');
  await cp.getByRole('button', { name: 'Sign in', exact: true }).click();
  const yours = cp.getByRole('region', { name: 'Your calendars' });
  check('the Account page has Your calendars, empty at first', await seen(yours.getByText('No calendars yet')));

  const address = yours.getByLabel(/Add a calendar address/);
  await address.fill(`${googleBase}/page.html`);
  await yours.getByRole('button', { name: 'Add', exact: true }).click();
  check('an address that isn’t a calendar is turned away', await seen(yours.getByText('isn’t a calendar file')));
  await address.fill(`${googleBase}/cal.ics`);
  await yours.getByRole('button', { name: 'Add', exact: true }).click();
  const book = yours.locator('li', { hasText: 'Book club' });
  check('a calendar address is kept, named by the calendar itself', (await seen(book)) && (await book.textContent()).includes('Calendar address · 127.0.0.1'));
  const listed = await (await cp.request.get(base + 'api/calendars')).text();
  check('its address never comes back, only its host', !listed.includes('cal.ics') && listed.includes('127.0.0.1'), listed);

  googleUser = { sub: 'g-cal', email: 'cal@gmail.com', name: 'Cal' };
  calendarAllowed = false;
  await yours.getByRole('button', { name: 'Connect Google Calendar' }).click();
  check('Google Calendar without permission to see calendars says so', await seen(cp.getByText('Google didn’t share your calendars')));
  calendarAllowed = true;
  await yours.getByRole('button', { name: 'Connect Google Calendar' }).click();
  await seen(cp.getByText('Google Calendar connected'));
  const fromGoogle = yours.locator('li', { hasText: 'Google Calendar · cal@gmail.com' });
  check('connecting Google Calendar adds its main calendar', (await seen(fromGoogle)) && (await fromGoogle.count()) === 1);
  await yours.getByRole('button', { name: 'Choose calendars' }).click();
  await yours.getByLabel('Family').waitFor();
  check('choosing shows its calendars, the main one ticked', await yours.getByLabel(/cal@gmail.com \(main\)/).isChecked());
  await yours.getByLabel('Family').check();
  await yours.getByRole('button', { name: 'Save' }).click();
  await yours.getByRole('button', { name: 'Save' }).waitFor({ state: 'detached' });
  await fromGoogle.nth(1).waitFor({ timeout: 5000 }).catch(() => {});
  check('more of them can be chosen', (await fromGoogle.count()) === 2);
  await shot(cp, 'calendars');

  const ev = await (await cp.request.get(base + 'api/calendars/events?days=14&tz=UTC')).json();
  const titles = (ev.events ?? []).map((e) => e.title);
  check('all of them come back as one list of events', ['Standup', 'Dinner at Grandma’s', 'Book club meets'].every((t) => titles.includes(t)) && ev.count === 3 && !ev.problems.length, JSON.stringify(ev));
  check('in order', titles.indexOf('Standup') < titles.indexOf('Book club meets') && titles.indexOf('Dinner at Grandma’s') < titles.indexOf('Book club meets'), titles.join(', '));
  check('without declined or cancelled events', !titles.includes('Skipped meeting') && !titles.includes('Called off'));
  check('an expired Google token is renewed', refreshes >= 1, String(refreshes));

  // An Events widget set to Your calendars.
  await cp.goto(base, { waitUntil: 'load' });
  await cp.locator('.screen [data-wid]').first().waitFor();
  await cp.keyboard.press('e');
  await cp.getByRole('complementary', { name: 'Editor' }).waitFor();
  await cp.getByRole('button', { name: 'Add', exact: true }).click();
  await cp.getByRole('button', { name: /^Events sample/ }).click();
  const widget = cp.locator('.screen .events');
  await widget.getByText('Dentist').waitFor();
  const mine = cp.getByRole('radio', { name: 'Your calendars' });
  if (!(await mine.isVisible())) await cp.getByRole('button', { name: /^Events/ }).first().click();
  check('the editor offers Your calendars', await seen(mine));
  await mine.click();
  check('an Events widget shows Your calendars', await seen(widget.getByText('Book club meets')));
  check('Google’s events among them', (await widget.getByText('Standup').isVisible()) && (await widget.getByText('Dinner at Grandma’s').isVisible()));
  check('and no calendar address field', !(await cp.getByLabel('Calendar address').count()));
  await cp.getByRole('button', { name: 'Share' }).click();
  await cp.getByRole('dialog', { name: 'Share' }).waitFor();
  await wait(300);
  check('Share doesn’t warn about a calendar in the link', !(await cp.getByText(/Anyone with this link can see/).count()));
  await cp.getByRole('dialog', { name: 'Share' }).getByRole('button', { name: 'Close' }).click();
  await cp.getByRole('button', { name: 'Done' }).click();
  await wait(500);
  const designUrl = cp.url();
  await shot(cp, 'calendar-clock');

  const strangers = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
  await strangers.addInitScript(() => localStorage.setItem('ac:seen', '1'));
  await strangers.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"current":{}}' }));
  const sp = await strangers.newPage();
  await sp.goto(designUrl, { waitUntil: 'load' });
  check('the same link on a screen not signed in asks to sign in', await seen(sp.locator('.screen .events').getByText('Sign in to Air Clock on this screen')));
  check('and shows none of the events', !(await sp.getByText('Standup').count()) && !(await sp.getByText('Book club meets').count()));
  await strangers.close();

  // Google revokes the token behind Air Clock's back.
  refreshTokens.clear();
  accessTokens.clear();
  await calx.clearCookies().catch(() => {});
  await cp.goto(base + 'account');
  check('signing out clears the session', await seen(cp.getByRole('button', { name: 'Email me a code' })));
  mark = printed.length;
  await cp.getByLabel(/code by email/).fill(CAL);
  await cp.getByRole('button', { name: 'Email me a code' }).click();
  await cp.getByLabel(/Enter the code/).fill((await codeFor(CAL, mark)) ?? '');
  await cp.getByRole('button', { name: 'Sign in', exact: true }).click();
  await cp.getByText('Signed in as').waitFor();
  const after = await (await cp.request.get(base + 'api/calendars/events?days=14&tz=UTC')).json();
  check('a revoked Google token is named as a problem, the rest still show',
    after.problems.length === 2 && /Connect Google Calendar again/.test(after.problems[0].error) && after.events.some((e) => e.title === 'Book club meets'), JSON.stringify(after));
  await cp.reload();
  check('and the Account page says to connect again', await seen(yours.getByText('Google stopped letting Air Clock read these calendars')));

  await yours.getByRole('button', { name: /Disconnect Google Calendar/ }).click();
  await fromGoogle.first().waitFor({ state: 'detached' });
  check('disconnecting removes its calendars', (await yours.locator('li', { hasText: 'Google Calendar' }).count()) === 0);
  check('and tells Google to forget the token', revoked.length === 1, String(revoked.length));
  await book.getByRole('button', { name: 'Remove' }).click();
  check('a calendar address can be removed', await seen(yours.getByText('No calendars yet')));

  await yours.getByRole('button', { name: 'Connect Google Calendar' }).click();
  await seen(cp.getByText('Google Calendar connected'));
  await cp.getByRole('button', { name: 'Delete my account' }).click();
  await cp.getByRole('button', { name: 'Delete for good' }).click();
  await cp.getByText('Your account is deleted').waitFor();
  check('deleting the account tells Google to forget its calendar tokens', revoked.length === 2, String(revoked.length));
  check('no page errors with calendars', calErrors.length === 0, calErrors.join('; '));
  await calx.close();

  // ---------------------------------------------------------------- synced designs

  const fresh = async () => {
    const c = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
    await c.addInitScript(() => localStorage.setItem('ac:seen', '1'));
    await c.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"current":{}}' }));
    const p = await c.newPage();
    p.on('pageerror', (e) => calErrors.push(e.message));
    p.syncs = 0;
    p.on('request', (r) => r.url().includes('/api/designs/') && p.syncs++);
    return { c, p };
  };
  const signIn = async (p, email) => {
    await p.goto(base + 'account');
    const at = printed.length;
    await p.getByLabel(/code by email/).fill(email);
    await p.getByRole('button', { name: 'Email me a code' }).click();
    await p.getByLabel(/Enter the code/).fill((await codeFor(email, at)) ?? '');
    await p.getByRole('button', { name: 'Sign in', exact: true }).click();
    await p.getByText('Signed in as').waitFor();
  };
  const saveInEditor = async (p) => {
    await p.locator('.screen [data-wid]').first().waitFor();
    const editor = p.getByRole('complementary', { name: 'Editor' });
    if (!(await seen(editor, 1500))) await p.keyboard.press('e');
    await editor.waitFor();
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByRole('button', { name: 'Saved', exact: true }).waitFor();
  };
  const yourDesigns = (p) => p.locator('h2', { hasText: 'Your designs' }).locator('xpath=following-sibling::ul[1]').locator('li strong');
  const namesIn = async (p) => (await yourDesigns(p).allTextContents()).sort().join(', ');
  const DES = 'des@example.com';

  const A = await fresh();
  await A.p.goto(base, { waitUntil: 'load' });
  await saveInEditor(A.p);
  await A.p.goto(base + 'presets');
  await A.p.getByText('Saved in this browser.').waitFor();
  check('signed out, saving designs sends nothing', A.p.syncs === 0, String(A.p.syncs));

  await signIn(A.p, DES);
  check('signing in brings this browser’s designs into the account', await seen(A.p.getByText('One design saved in this browser is now in your account.')));
  check('and the Account page counts them', await seen(A.p.getByText('One design in your account.')));
  await shot(A.p, 'designs');

  const B = await fresh();
  await signIn(B.p, DES);
  check('another browser signed in to the account gets them', await seen(B.p.getByText('One design in your account.')));
  check('without saying any joined from it', !(await B.p.getByText(/now in your account/).count()));
  await B.p.goto(base + 'presets');
  check('the gallery shows them under Your designs, from the account', (await seen(B.p.getByText('Saved in your account, on every browser you sign in on.'))) && (await namesIn(B.p)) === 'My clock', await namesIn(B.p));

  const sync = (data) => B.p.request.post(base + 'api/designs/sync', { headers: { origin: base.slice(0, -1) }, data });
  check('a sync for another account is refused', (await sync({ account: 'someone-else', items: [] })).status() === 409);
  const big = await (await sync({ items: [{ id: 'sbig01', name: 'Big', d: { t: 'x'.repeat(20_000) }, at: Date.now() }] })).json();
  check('a design too big to keep is left out', Array.isArray(big.designs) && big.designs.every((d) => d.id !== 'sbig01'), JSON.stringify(big).slice(0, 200));
  check('and a request too big is refused', (await sync({ items: [], pad: 'x'.repeat(1_100_000) })).status() === 400);

  // B saves another design: a preset, remixed.
  await B.p.locator('a[aria-label^="Remix "]').last().click();
  const pushed = B.p.waitForResponse((r) => r.url().includes('/api/designs/sync') && r.request().postData()?.includes('My clock 2'), { timeout: 10_000 }).catch(() => null);
  await saveInEditor(B.p);
  check('a design saved while signed in goes to the account', (await pushed)?.ok() === true);
  await A.p.goto(base + 'presets');
  check('and the first browser gets it', await until(async () => (await namesIn(A.p)) === 'My clock, My clock 2', 8000), await namesIn(A.p));

  const deleted = A.p.waitForResponse((r) => r.url().includes('/api/designs/sync') && r.request().postData()?.includes('"gone":[{'), { timeout: 10_000 }).catch(() => null);
  await A.p.getByRole('button', { name: 'Delete My clock', exact: true }).click();
  await deleted;
  await B.p.goto(base + 'presets');
  check('a design deleted in one browser goes from the other', await until(async () => (await namesIn(B.p)) === 'My clock 2', 8000), await namesIn(B.p));
  await B.p.reload();
  await B.p.getByText('Saved in your account').waitFor();
  await wait(800);
  check('and doesn’t come back', (await namesIn(B.p)) === 'My clock 2', await namesIn(B.p));

  await A.p.goto(base + 'account');
  await A.p.getByRole('button', { name: 'Sign out', exact: true }).click();
  await A.p.getByText('Signed out.').waitFor();
  await A.p.goto(base + 'presets');
  await wait(500);
  check('signing out takes the account’s designs off the browser', !(await A.p.locator('h2', { hasText: 'Your designs' }).count()));

  await signIn(A.p, DES);
  check('signing in again brings them back', await seen(A.p.getByText('One design in your account.')));
  await A.p.getByRole('button', { name: 'Sign out everywhere' }).click();
  await A.p.getByText('Signed out on every device').waitFor();
  await B.p.goto(base + 'presets');
  check('Sign out everywhere takes them off the other browser when it next looks', await until(async () => !(await B.p.locator('h2', { hasText: 'Your designs' }).count()), 8000));

  const C = await fresh();
  await signIn(C.p, 'keep@example.com');
  await C.p.goto(base, { waitUntil: 'load' });
  const kept = C.p.waitForResponse((r) => r.url().includes('/api/designs/sync') && r.request().postData()?.includes('My clock'), { timeout: 10_000 }).catch(() => null);
  await saveInEditor(C.p);
  await kept;
  await C.p.goto(base + 'account');
  await C.p.getByText('One design in your account.').waitFor();
  await C.p.getByRole('button', { name: 'Delete my account' }).click();
  await C.p.getByRole('button', { name: 'Delete for good' }).click();
  await C.p.getByText('Your account is deleted').waitFor();
  await C.p.goto(base + 'presets');
  check('deleting the account leaves this browser its copy', (await seen(C.p.getByText('Saved in this browser.'))) && (await namesIn(C.p)) === 'My clock', await namesIn(C.p));
  check('no page errors with synced designs', calErrors.length === 0, calErrors.join('; '));
  await Promise.all([A.c.close(), B.c.close(), C.c.close()]);

  // ---------------------------------------------------------------- my screens

  const scrErrors = [];
  const device = async (opts = {}) => {
    const c = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', viewport: { width: 1280, height: 720 }, ...opts });
    await c.addInitScript(() => localStorage.setItem('ac:seen', '1'));
    await c.route('https://api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"current":{}}' }));
    const p = await c.newPage();
    p.on('pageerror', (e) => scrErrors.push(e.message));
    return { c, p };
  };
  const linkOf = (p) => p.evaluate(() => location.search + location.hash);
  const pairing = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('ac:pair') ?? 'null'));
  /** Opens a screen, pairs it, and returns its code. */
  const pairScreen = async (p, look) => {
    await p.goto(base + `?p=${look}`, { waitUntil: 'load' });
    const button = p.getByRole('button', { name: 'Edit from your phone' });
    let n = 0;
    await until(async () => {
      await p.mouse.move(600 + (n % 2) * 40, 300 + (n++ % 2) * 20);
      return button.isVisible();
    }, 20000);
    await button.click();
    const sheet = p.getByRole('dialog', { name: 'Edit from your phone' });
    await sheet.getByText('Waiting for a phone').waitFor();
    const code = (await sheet.locator('.code').textContent()).trim().replace('-', '');
    await sheet.getByRole('button', { name: 'Done' }).click();
    return code;
  };
  const OWN = 'own@example.com';
  const phone = devices['iPhone 13'];

  const S = await device();
  const code1 = await pairScreen(S.p, 'desk');
  const X = await device(phone);
  await X.p.goto(base + `?remote=${code1}`);
  check('a phone with just the code edits a screen', await until(() => X.p.getByText('Editing the screen').isVisible(), 10000));
  check('signed out, it isn’t offered My screens', !(await X.p.getByRole('button', { name: 'Add to My screens' }).count()));

  const P = await device(phone);
  await signIn(P.p, OWN);
  check('the Account page offers My screens', await seen(P.p.getByRole('link', { name: 'Add a screen' })));
  await P.p.goto(base + `?remote=${code1}`);
  await until(() => P.p.getByText('Editing the screen').isVisible(), 10000);
  const addButton = P.p.getByRole('button', { name: 'Add to My screens' });
  check('signed in, the phone offers Add to My screens', await until(() => addButton.isVisible()));
  await shot(P.p, 'phone-add');
  await addButton.click();
  check('adding names the screen by its kind', await until(() => P.p.getByText('Added to My screens as Computer').isVisible()));
  check('and the phone edits it through the account', (await until(async () => (await linkOf(P.p)) === `?screen=${code1}`)) && (await until(() => P.p.getByText('Editing Computer').isVisible())), await linkOf(P.p));
  check('the phone with just the code is let go', await until(() => X.p.getByText('This code doesn’t change the screen').isVisible()));
  check('the screen keeps a key of its own', await until(async () => typeof (await pairing(S.p))?.key === 'string'));
  if (process.env.SHOTS) {
    await S.p.evaluate(() => dispatchEvent(new Event('ac:pair')));
    await S.p.getByText('This screen is in My screens.').waitFor();
    await shot(S.p, 'screen-linked');
    await S.p.keyboard.press('Escape');
  }
  await P.p.getByRole('button', { name: 'Preview of Flip' }).click();
  check('the owner’s changes show on the screen', await until(async () => (await linkOf(S.p)) === '?p=flip'), await linkOf(S.p));
  await S.p.reload({ waitUntil: 'load' });
  await wait(1200);
  await P.p.getByRole('button', { name: 'Preview of Desk' }).click();
  check('a screen in My screens comes back after a reload', await until(async () => (await linkOf(S.p)) === '?p=desk'), await linkOf(S.p));

  const Y = await device(phone);
  await signIn(Y.p, 'other@example.com');
  await Y.p.goto(base + `?remote=${code1}`);
  check('a phone that types the code now is turned away', await until(() => Y.p.getByText('This code doesn’t change the screen').isVisible(), 10000));
  const sock = (path) =>
    Y.p.evaluate(
      (u) =>
        new Promise((done) => {
          const ws = new WebSocket(u.replace(/^http/, 'ws'));
          let first = null;
          ws.onmessage = (e) => (first ??= JSON.parse(e.data));
          ws.onclose = () => done(first?.t ?? 'closed');
          setTimeout(() => done(first?.t ?? 'timeout'), 4000);
        }),
      base + path,
    );
  check('a screen without its key is turned away', (await sock(`api/pair/${code1}?as=screen`)) === 'refused');
  check('and one with the wrong key', (await sock(`api/pair/${code1}?as=screen&key=${'x'.repeat(32)}`)) === 'refused');
  check('and another account', (await sock(`api/screens/${code1}/live`)) === 'refused');
  const theirs = await Y.p.request.post(base + 'api/screens/add', { headers: { origin: base.slice(0, -1) }, data: { code: code1 } });
  check('which can’t add it to theirs', theirs.status() === 409, String(theirs.status()));

  await P.p.goto(base + 'screens');
  const row = (name) => P.p.getByRole('listitem').filter({ has: P.p.locator('b', { hasText: new RegExp(`^${name}$`) }) });
  check('My screens lists it, on', await until(() => row('Computer').getByText('On now').isVisible()));
  await P.p.getByRole('button', { name: 'Rename Computer' }).click();
  await P.p.getByLabel('Name').fill('Kitchen TV');
  await P.p.getByRole('button', { name: 'Save', exact: true }).click();
  check('a screen takes a name', await until(() => row('Kitchen TV').isVisible()));
  await shot(P.p, 'screens');

  await P.p.getByLabel('Code on the screen').fill('ZZZZ0000');
  await P.p.getByRole('button', { name: 'Add screen' }).click();
  check('a code no screen uses is turned away', await until(() => P.p.getByText('No screen uses that code').isVisible()));
  const S2 = await device();
  const code2 = await pairScreen(S2.p, 'flip');
  await P.p.getByLabel('Code on the screen').fill(`${code2.slice(0, 4)}-${code2.slice(4)}`.toLowerCase());
  await P.p.getByRole('button', { name: 'Add screen' }).click();
  check('a screen can be added by typing its code', await until(() => P.p.getByText('Added Computer.').isVisible()));
  check('and it gets its key', await until(async () => typeof (await pairing(S2.p))?.key === 'string'));

  // Several at once: one of Your designs, to both.
  await P.p.request.post(base + 'api/designs/sync', {
    headers: { origin: base.slice(0, -1) },
    data: { items: [{ id: 'splain1', name: 'Plain', d: {}, at: Date.now(), up: Date.now() }] },
  });
  await P.p.reload();
  await row('Kitchen TV').getByRole('checkbox').check();
  await row('Computer').getByRole('checkbox').check();
  await P.p.getByLabel('Design', { exact: true }).selectOption({ label: 'Plain' });
  const sending = P.p.waitForRequest((r) => r.url().includes('/api/screens/send'));
  await P.p.getByRole('button', { name: 'Send to 2 screens' }).click();
  const sentLink = JSON.parse((await sending).postData()).link;
  check('a design goes to several screens at once',
    (await until(async () => (await linkOf(S.p)) === sentLink && (await linkOf(S2.p)) === sentLink, 8000)) && (await seen(P.p.getByText('Sent Plain to 2 screens.'))),
    `${sentLink} ${await linkOf(S.p)} ${await linkOf(S2.p)}`);

  await S2.p.close();
  await P.p.reload();
  check('a screen that’s closed shows as off', await until(() => row('Computer').getByText(/^Off since/).isVisible(), 8000));
  await P.p.goto(base + `?screen=${code2}`);
  check('and the owner can still change it', await until(() => P.p.getByText('Computer is off. It changes when it’s on.').isVisible(), 10000));
  await P.p.goto(base + 'screens');
  await P.p.getByRole('button', { name: 'Take Computer out' }).click();
  await P.p.getByRole('button', { name: 'Take out', exact: true }).click();
  check('a screen can be taken out', await until(async () => !(await row('Computer').count())));
  const back = await S2.c.newPage();
  await back.goto(base, { waitUntil: 'load' });
  check('and when it next opens, it stops pairing', await until(async () => (await pairing(back)) === null, 10000));

  await P.p.getByRole('button', { name: 'Take Kitchen TV out' }).click();
  await P.p.getByRole('button', { name: 'Take out', exact: true }).click();
  check('one that’s on stops pairing at once', await until(async () => (await pairing(S.p)) === null, 8000));
  check('and says why', await seen(S.p.getByText('This screen was taken out of My screens.')));

  const code3 = await pairScreen(S.p, 'desk');
  const ours = await Y.p.request.post(base + 'api/screens/add', { headers: { origin: base.slice(0, -1) }, data: { code: code3 } });
  check('another account can add it once it pairs again', ours.ok() && (await until(async () => !!(await pairing(S.p))?.key)), String(ours.status()));
  await Y.p.request.post(base + 'api/account/delete', { headers: { origin: base.slice(0, -1) } });
  check('deleting that account lets its screens go', await until(async () => (await pairing(S.p)) === null, 8000));
  check('no page errors with My screens', scrErrors.length === 0, scrErrors.join('; '));
  await Promise.all([S.c.close(), S2.c.close(), X.c.close(), P.c.close(), Y.c.close()]);

  // ---------------------------------------------------------------- buying Plus

  // They sign in with the stand-in Google: sign-in codes from one address are limited.
  const plusErrors = [];
  const buyer = async (email) => {
    const b = await fresh();
    b.p.on('pageerror', (e) => plusErrors.push(e.message));
    googleUser = { sub: `g-${email}`, email, name: '' };
    await b.p.goto(base + 'account');
    await b.p.getByRole('button', { name: 'Continue with Google' }).click();
    await b.p.getByText('Signed in as').waitFor();
    b.post = (path, body = {}) =>
      b.p.evaluate(async ([path, body]) => {
        const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        return { status: r.status, body: await r.json().catch(() => null) };
      }, [path, body]);
    b.get = (path) => b.p.evaluate(async (path) => {
      const r = await fetch(path, { cache: 'no-store' });
      return { status: r.status, body: await r.json().catch(() => null) };
    }, path);
    b.plus = async () => (await b.get('/api/me')).body.plus;
    return b;
  };
  const PAT = 'pat@gmail.example';
  const Q = await buyer(PAT);
  const plusHeads = () => Q.p.locator('h2').filter({ hasText: /^(Your designs|My screens|Your calendars)$/ });
  check('without Plus, the Account page offers it', await seen(Q.p.getByRole('button', { name: 'Get Plus' })));
  await shot(Q.p, 'plus-offer');
  check('and doesn’t show Your designs, My screens or Your calendars', (await plusHeads().count()) === 0);
  check('the account has no Plus', (await Q.plus()) === null);
  check('without Plus, syncing designs is refused', (await Q.post('/api/designs/sync', { items: [] })).status === 402);
  check('and adding a screen', (await Q.post('/api/screens/add', { code: '7KQ2M9XD' })).status === 402);
  check('and reading or adding calendars',
    (await Q.get('/api/calendars/events')).status === 402 && (await Q.post('/api/calendars/ics/add', { url: `${googleBase}/cal.ics` })).status === 402);
  await Q.p.goto(base + 'screens');
  check('My screens offers Plus', await seen(Q.p.getByRole('link', { name: 'Get Plus' })));
  const patId = (await Q.get('/api/me')).body.id;

  await Q.p.goto(base + 'account');
  stripeAsked.length = 0;
  await Q.p.getByRole('button', { name: 'Get Plus' }).click();
  check('Get Plus goes to Stripe and back, and Plus is on', await seen(Q.p.getByText('Thank you! Plus is on.'), 15000));
  await shot(Q.p, 'plus-bought');
  const made = stripeAsked.find((r) => r.method === 'POST' && r.path === '/v1/checkout/sessions');
  const f = made?.form;
  check('the checkout uses Managed Payments, for a one-time payment', f?.get('managed_payments[enabled]') === 'true' && f?.get('mode') === 'payment');
  check('for the Price with the Plus lookup key', f?.get('line_items[0][price]') === 'price_plus' && f?.get('line_items[0][quantity]') === '1');
  check('tied to the account, and filled in with its address',
    f?.get('client_reference_id') === patId && f?.get('metadata[account]') === patId && f?.get('metadata[plus]') === '1' && f?.get('customer_email') === PAT);
  check('with the secret key and a fixed API version', made?.auth === `Bearer ${STRIPE_KEY}` && /^\d{4}-\d{2}-\d{2}\.\w+$/.test(made?.version ?? ''), made?.version);
  check('it says since when', await seen(Q.p.getByText(/^You have Plus, since/)));
  check('the address bar is tidied', new URL(Q.p.url()).search === '');
  check('Your designs, My screens and Your calendars appear', await until(async () => (await plusHeads().count()) === 3), String(await plusHeads().count()));
  check('syncing designs works now', (await Q.post('/api/designs/sync', { items: [] })).status === 200);
  check('buying it again is refused', (await Q.post('/api/plus/checkout')).status === 409);
  const R = await buyer(PAT);
  check('another browser signed in to the account has Plus too', await seen(R.p.getByText(/^You have Plus, since/)));
  await R.c.close();

  const NAN = 'nan@gmail.example';
  const N = await buyer(NAN);
  const nanId = (await N.get('/api/me')).body.id;
  const patSession = [...stripeSessions.values()].find((x) => x.client_reference_id === patId);
  check('coming back with another account’s checkout gives nothing', (await N.post('/api/plus/confirm', { session: patSession?.id })).body?.plus === null);
  const { body: started } = await N.post('/api/plus/checkout');
  await N.p.goto(`${started.url}?cancel=1`);
  check('cancelling on Stripe comes back to say nothing was charged', await seen(N.p.getByText('Checkout was cancelled. Nothing was charged.')));
  check('and there’s no Plus', (await N.plus()) === null);

  const webhook = (event, { secret = WEBHOOK_SECRET, t = Math.floor(Date.now() / 1000) } = {}) => {
    const raw = JSON.stringify(event);
    const sig = createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
    return fetch(base + 'api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${sig}` }, body: raw });
  };
  const paid = (o = {}, payment = 'pi_nan') => ({
    id: `evt_${hex()}`, type: 'checkout.session.completed', livemode: false,
    data: { object: {
      id: `cs_test_${hex()}`, object: 'checkout.session', mode: 'payment', status: 'complete', payment_status: 'paid',
      client_reference_id: nanId, metadata: { plus: '1', account: nanId }, payment_intent: payment, amount_total: 1900,
      currency: 'usd', created: Math.floor(Date.now() / 1000), livemode: false, ...o,
    } },
  });
  const charge = (type, object) => ({ id: `evt_${hex()}`, type, livemode: false, data: { object } });
  check('an unsigned webhook is refused', (await fetch(base + 'api/stripe/webhook', { method: 'POST', body: JSON.stringify(paid()) })).status === 400);
  check('and one signed with another secret', (await webhook(paid(), { secret: 'whsec_other' })).status === 400);
  check('and an old one', (await webhook(paid(), { t: Math.floor(Date.now() / 1000) - 600 })).status === 400);
  check('none of them gave Plus', (await N.plus()) === null);
  check('a sale on the Support link gives nobody Plus', (await webhook(paid({ client_reference_id: null, metadata: {} }))).ok && (await N.plus()) === null);
  check('a live sale while the test key is in is ignored', (await webhook({ ...paid(), livemode: true })).ok && (await N.plus()) === null);
  const sale = paid();
  check('a signed webhook for a paid checkout gives Plus', (await webhook(sale)).ok && !!(await N.plus()));
  check('the same event twice is the same as once', (await webhook(sale)).ok && !!(await N.plus()));
  check('a partial refund keeps it',
    (await webhook(charge('charge.refunded', { object: 'charge', refunded: false, amount_refunded: 500, payment_intent: 'pi_nan' }))).ok && !!(await N.plus()));
  check('a full refund ends it', (await webhook(charge('charge.refunded', { object: 'charge', refunded: true, payment_intent: 'pi_nan' }))).ok && (await N.plus()) === null);
  check('and syncing designs is refused again', (await N.post('/api/designs/sync', { items: [] })).status === 402);
  await webhook(paid({}, 'pi_nan2'));
  check('buying again gives it back', !!(await N.plus()));
  check('a won dispute keeps it', (await webhook(charge('charge.dispute.closed', { object: 'dispute', status: 'won', payment_intent: 'pi_nan2' }))).ok && !!(await N.plus()));
  check('a lost dispute ends it', (await webhook(charge('charge.dispute.closed', { object: 'dispute', status: 'lost', payment_intent: 'pi_nan2' }))).ok && (await N.plus()) === null);

  const G = await buyer('gift@gmail.example');
  check('an address in PLUS_EMAILS has Plus without buying', await seen(G.p.getByText('Plus is on for this account.')) && (await G.plus())?.gift === true);
  check('no page errors with Plus', plusErrors.length === 0, plusErrors.join('; '));
  await Promise.all([Q.c.close(), N.c.close(), G.c.close()]);

  // ---------------------------------------------------------------- the rules, without a browser

  const post = (path, body, headers = {}) =>
    fetch(base + path.replace(/^\//, ''), { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  check('requests without this site’s Origin are refused',
    (await post('/api/auth/signout', {})).status === 403 &&
      (await post('/api/account/delete', {}, { origin: 'https://evil.example' })).status === 403 &&
      (await post('/api/auth/email/start', { email: ADA }, { origin: 'http://127.0.0.1:' + port })).status === 403);
  const origin = { origin: base.replace(/\/$/, '') };
  const design = { id: 'sabcd1', name: 'X', d: { v: 2 }, at: Date.now(), up: Date.now() };
  check('syncing designs needs a session', (await post('/api/designs/sync', { items: [design] }, { origin: base.slice(0, -1) })).status === 401);
  check('and this site’s Origin', (await post('/api/designs/sync', { items: [design] })).status === 403);
  check('My screens needs a session', (await fetch(base + 'api/screens')).status === 401 && (await post('/api/screens/add', { code: '7KQ2M9XD' }, origin)).status === 401);
  check('and its changes this site’s Origin', (await post('/api/screens/remove', { code: '7KQ2M9XD' })).status === 403);
  check('calendars need a session', (await fetch(base + 'api/calendars')).status === 401 && (await fetch(base + 'api/calendars/events')).status === 401);
  check('and their changes this site’s Origin', (await post('/api/calendars/ics/add', { url: 'https://example.com/a.ics' })).status === 403);
  check('buying Plus needs a session', (await post('/api/plus/checkout', {}, origin)).status === 401 && (await post('/api/plus/confirm', {}, origin)).status === 401);
  check('and this site’s Origin', (await post('/api/plus/checkout', {})).status === 403);
  check('a made-up session is not signed in',
    (await (await fetch(base + 'api/me', { headers: { cookie: `__Host-ac_s=${'A'.repeat(22)}.${'B'.repeat(43)}` } })).json()).signedIn === false);
  check('signing out, deleting or adding a passkey need a session',
    (await post('/api/account/delete', {}, origin)).status === 401 && (await post('/api/auth/passkey/add/options', {}, origin)).status === 401);
  check('a bad address is turned away', (await post('/api/auth/email/start', { email: 'not an address' }, origin)).status === 400);

  const DEE = 'dee@example.com';
  mark = printed.length;
  await post('/api/auth/email/start', { email: DEE }, origin);
  const deeCode = await codeFor(DEE, mark);
  const tries = [];
  for (let i = 0; i < 5; i++) tries.push((await (await post('/api/auth/email/finish', { email: DEE, code: '999999' === deeCode ? '999998' : '999999' }, origin)).json()).error);
  const afterLock = await (await post('/api/auth/email/finish', { email: DEE, code: deeCode }, origin)).json();
  check('five wrong tries use up a code, even for the right one after', /Too many wrong tries/.test(tries[4]) && /Too many wrong tries/.test(afterLock.error ?? ''), JSON.stringify({ tries, afterLock }));
  let limited = 0;
  for (let i = 0; i < 6; i++) if ((await post('/api/auth/email/start', { email: 'eve@example.com' }, origin)).status === 429) limited++;
  check('codes to one address are limited to 5 an hour', limited === 1, `${limited} refused`);
  check('a Google sign-in that wasn’t started here is turned away',
    (await fetch(base + 'api/auth/google/callback?code=x&state=y', { redirect: 'manual' })).headers.get('location') === '/account?error=google-expired');
  const answers = [];
  for (let i = 0; i < 70; i++) answers.push((await post('/api/auth/passkey/login/options', {}, origin)).status);
  check('sign-ins started from one address are limited', answers[0] === 200 && answers.at(-1) === 429 && answers.filter((a) => a === 429).length <= 60, answers.join(' '));
} catch (e) {
  check('the run finished', false, e.stack ?? String(e));
  if (shown) console.log('The page showed:\n' + (await shown.locator('main').innerText().catch(() => '(nothing)')));
} finally {
  await browser.close();
  stop();
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll good');
process.exit(failed ? 1 : 0);
