/**
 * Accounts end to end, against the Worker running on this machine (wrangler dev,
 * which also serves dist/) with ACCOUNTS on. Sign-in codes are read from what
 * wrangler dev prints instead of sending email; a passkey comes from Chromium's
 * virtual authenticator; and a small stand-in for Google runs on this machine
 * (GOOGLE_BASE, honored only with ALLOW_PRIVATE=1).
 *
 *   npm run build && node scripts/accounts.mjs
 *   SHOTS=1 node scripts/accounts.mjs      also saves screens/account-*.png
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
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
/** Who "Google" says is signing in next. */
let googleUser = { sub: 'g-100', email: 'ada@gmail.example', name: 'Ada' };
const grants = new Map();
const google = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/auth') {
    const code = randomBytes(12).toString('hex');
    grants.set(code, { ...googleUser, nonce: u.searchParams.get('nonce'), challenge: u.searchParams.get('code_challenge'), client: u.searchParams.get('client_id') });
    const back = new URL(u.searchParams.get('redirect_uri'));
    back.searchParams.set('code', code);
    back.searchParams.set('state', u.searchParams.get('state'));
    res.writeHead(302, { location: back.href }).end();
    return;
  }
  if (u.pathname === '/token' && req.method === 'POST') {
    let raw = '';
    for await (const c of req) raw += c;
    const f = new URLSearchParams(raw);
    const g = grants.get(f.get('code'));
    grants.delete(f.get('code'));
    const pkce = g && createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url') === g.challenge;
    if (!g || !pkce || f.get('client_secret') !== 'test-secret' || g.client !== 'test-client') {
      res.writeHead(400, { 'content-type': 'application/json' }).end('{"error":"invalid_grant"}');
      return;
    }
    const idToken = [b64({ alg: 'none' }), b64({ iss: googleBase, aud: 'test-client', sub: g.sub, email: g.email, email_verified: true, hd: g.hd, name: g.name, nonce: g.nonce, exp: Math.floor(Date.now() / 1000) + 600 }), 'x'].join('.');
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ id_token: idToken }));
    return;
  }
  res.writeHead(404).end();
});
await new Promise((r) => google.listen(0, '127.0.0.1', r));
const googleBase = `http://127.0.0.1:${google.address().port}`;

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
    '--var', 'GOOGLE_CLIENT_ID:test-client', '--var', 'GOOGLE_CLIENT_SECRET:test-secret', '--var', `GOOGLE_BASE:${googleBase}`],
  { env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }, stdio: ['ignore', 'pipe', 'inherit'], detached: true },
);
wrangler.stdout.on('data', (d) => (printed += d));
const stop = () => {
  try {
    process.kill(-wrangler.pid, 'SIGTERM');
  } catch {}
  google.close();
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

  // ---------------------------------------------------------------- the rules, without a browser

  const post = (path, body, headers = {}) =>
    fetch(base + path.replace(/^\//, ''), { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  check('requests without this site’s Origin are refused',
    (await post('/api/auth/signout', {})).status === 403 &&
      (await post('/api/account/delete', {}, { origin: 'https://evil.example' })).status === 403 &&
      (await post('/api/auth/email/start', { email: ADA }, { origin: 'http://127.0.0.1:' + port })).status === 403);
  const origin = { origin: base.replace(/\/$/, '') };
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
