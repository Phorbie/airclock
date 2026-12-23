// Accounts: signing in with a passkey, Google or a code sent by email, sessions,
// and deleting an account. Off unless the Worker's ACCOUNTS variable is "on".
//
// Storage is two kinds of Durable Object, both SQLite:
//   Directory  One instance. Finds the account for an email address, a passkey or a
//              Google account; holds sign-in codes, sign-ins in progress (a passkey
//              challenge, Google's state) and rate limits.
//   Account    One per account, named by its id. Its email, sessions, passkeys,
//              Google accounts, purchases of Plus, designs, screens and calendars.
//
// A session is a cookie holding the account id and a random secret. The account
// keeps only the secret's hash, so its storage alone can't sign anyone in.

import { DurableObject } from 'cloudflare:workers';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import {
  ACCOUNT_ID,
  CODE_MINUTES,
  CODE_TRIES,
  FLOW_COOKIE,
  FLOW_MINUTES,
  SESSION_COOKIE,
  SESSION_DAYS,
  bump,
  codeHash,
  cookie,
  deviceLabel,
  newAccountId,
  newCode,
  normalizeEmail,
  pkceChallenge,
  readCookies,
  readIdToken,
  readSession,
  sameOrigin,
  sha256,
  token,
  type Plus,
  type Summary,
} from './auth';
import { googleOn, googleUrls, revokeToken, tokenContext } from './google';
import { goodKey, unseal } from './seal';
import { readCapped } from './feeds';
import { mergeDesigns, type DesignItem, type DesignRow, type Gone } from './design-sync';
import type { Room } from './room';
import { keyIsLive, plusEmails, type Purchase } from './plus-shape';

export interface AccountEnv {
  ACCOUNT: DurableObjectNamespace<Account>;
  DIRECTORY: DurableObjectNamespace<Directory>;
  /** Pairing rooms (room.ts): My screens are rooms an account owns. */
  ROOMS: DurableObjectNamespace<Room>;
  /** Cloudflare Email Service, for sign-in codes. Simulated by wrangler dev. */
  EMAIL?: SendEmail;
  /** "on" turns accounts on. Anything else and only /api/auth/config answers. */
  ACCOUNTS?: string;
  /** Sign in with Google: the OAuth client from Google Cloud. Without both, it's hidden. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Local tests only (with ALLOW_PRIVATE=1): a stand-in for Google at this address. */
  GOOGLE_BASE?: string;
  ALLOW_PRIVATE?: string;
  /** Seals calendar addresses and Google Calendar tokens (seal.ts). Without it, no calendars. */
  CALENDAR_KEY?: string;
  /** Buying Plus (plus.ts): a Stripe secret or restricted key, and the webhook's signing secret. */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** Local tests only (with ALLOW_PRIVATE=1): a stand-in for Stripe's API at this address. */
  STRIPE_BASE?: string;
  /** Addresses that have Plus without buying it (the owner, Google's reviewers), separated by commas. */
  PLUS_EMAILS?: string;
}

const MAIL_FROM = { email: 'hello@airclock.net', name: 'Air Clock' };
const DAY = 24 * 3600_000;

export const directory = (env: AccountEnv) => env.DIRECTORY.get(env.DIRECTORY.idFromName('directory'));
export const account = (env: AccountEnv, id: string) => env.ACCOUNT.get(env.ACCOUNT.idFromName(id));

// ---------------------------------------------------------------- answers

export const json = (body: unknown, status = 200, cookies: string[] = []) => {
  const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(JSON.stringify(body), { status, headers });
};
export const fail = (error: string, status: number, cookies: string[] = []) => json({ error }, status, cookies);
/** A Plus feature asked for by an account without Plus. */
export const needPlus = (error: string) => json({ error, plus: false }, 402);
export const redirect = (to: string, cookies: string[] = []) => {
  const headers = new Headers({ location: to, 'cache-control': 'no-store' });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(null, { status: 303, headers });
};
const clearSession = () => cookie(SESSION_COOKIE, '', 0);
export const clearFlow = () => cookie(FLOW_COOKIE, '', 0);

/** A JSON request body, or null when it isn't JSON or is past max bytes. */
export async function body<T>(req: Request, max = 32_768): Promise<T | null> {
  const raw = await readCapped(req, max);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- routes

export async function accounts(req: Request, env: AccountEnv, url: URL): Promise<Response> {
  const path = url.pathname;
  const on = env.ACCOUNTS === 'on';
  if (path === '/api/auth/config') {
    const calendars = on && goodKey(env.CALENDAR_KEY);
    const plus = on && !!env.STRIPE_SECRET_KEY && !!env.STRIPE_WEBHOOK_SECRET;
    return json({ on, google: on && googleOn(env), email: on && !!env.EMAIL, calendars, googleCalendar: calendars && googleOn(env), plus });
  }
  if (!on) return fail('Accounts are not open yet', 404);

  if (req.method === 'GET') {
    if (path === '/api/me') return me(req, env);
    if (path === '/api/auth/google/callback') return googleBack(req, env, url);
    return fail('Not found', 404);
  }
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  // Everything else changes something, so it must come from this site's own pages.
  if (!sameOrigin(req)) return fail('Forbidden', 403);

  switch (path) {
    case '/api/auth/email/start': return emailStart(req, env);
    case '/api/auth/email/finish': return emailFinish(req, env);
    case '/api/auth/passkey/login/options': return passkeyLoginOptions(req, env, url);
    case '/api/auth/passkey/login': return passkeyLogin(req, env, url);
    case '/api/auth/passkey/add/options': return passkeyAddOptions(req, env, url);
    case '/api/auth/passkey/add': return passkeyAdd(req, env, url);
    case '/api/auth/passkey/remove': return passkeyRemove(req, env);
    case '/api/auth/google/start': return googleStart(req, env, url);
    case '/api/auth/google/remove': return googleRemove(req, env);
    case '/api/auth/signout': return signOut(req, env);
    case '/api/account/delete': return deleteAccount(req, env);
  }
  return fail('Not found', 404);
}

/** The signed-in account, from the session cookie, or null. */
export async function current(req: Request, env: AccountEnv) {
  const s = readSession(readCookies(req.headers.get('cookie'))[SESSION_COOKIE]);
  if (!s) return null;
  const hash = await sha256(s.secret);
  const stub = account(env, s.account);
  const check = await stub.checkSession(hash, Date.now());
  if (!check.ok) return null;
  return { id: s.account, stub, hash, value: `${s.account}.${s.secret}`, refresh: check.refresh, plus: check.plus };
}

async function me(req: Request, env: AccountEnv) {
  const who = await current(req, env);
  if (!who) {
    const had = !!readCookies(req.headers.get('cookie'))[SESSION_COOKIE];
    return json({ signedIn: false }, 200, had ? [clearSession()] : []);
  }
  const summary = await who.stub.summary();
  // Once a day, push the cookie's expiry out again.
  return json({ signedIn: true, ...summary }, 200, who.refresh ? [cookie(SESSION_COOKIE, who.value, SESSION_DAYS * 86400)] : []);
}

/** Signs in to the account with this email, making one if there's none. */
async function accountForEmail(env: AccountEnv, email: string, name: string) {
  const { account: id } = await directory(env).claimEmail(email, newAccountId());
  await account(env, id).create(id, email, name, Date.now());
  return id;
}

async function openSession(env: AccountEnv, id: string, req: Request) {
  const secret = token();
  await account(env, id).openSession(await sha256(secret), deviceLabel(req.headers.get('user-agent')), Date.now());
  return cookie(SESSION_COOKIE, `${id}.${secret}`, SESSION_DAYS * 86400);
}

// ---------------------------------------------------------------- email codes

async function emailStart(req: Request, env: AccountEnv) {
  const b = await body<{ email?: unknown }>(req);
  const email = normalizeEmail(b?.email);
  if (!email) return fail('That doesn’t look like an email address', 400);
  if (!env.EMAIL) return fail('Sign-in by email isn’t set up', 503);
  const r = await directory(env).startCode(email, ipOf(req), Date.now());
  if (!r.ok) return fail(r.reason, 429);
  try {
    await env.EMAIL.send({
      from: MAIL_FROM,
      to: email,
      subject: `${r.code} is your Air Clock code`,
      text: mailText(r.code),
      html: mailHtml(r.code),
    });
  } catch (e) {
    console.error('sign-in email failed', e instanceof Error ? e.message : e);
    return fail('The email didn’t send. Try again in a minute.', 502);
  }
  return json({ ok: true });
}

function mailText(code: string) {
  return [
    `Your code to sign in to Air Clock is ${code}.`,
    '',
    `It works for ${CODE_MINUTES} minutes. If you didn’t ask for it, ignore this email: nobody can sign in without the code.`,
    '',
    'Air Clock · https://airclock.net',
  ].join('\n');
}

function mailHtml(code: string) {
  return `<!doctype html><html><body style="margin:0;padding:32px 20px;font:16px/1.5 -apple-system,'Segoe UI',Roboto,sans-serif;color:#1a1a1a;background:#fff">
<p style="margin:0 0 16px">Your code to sign in to Air Clock:</p>
<p style="margin:0 0 24px;font-size:32px;font-weight:600;letter-spacing:0.12em;font-variant-numeric:tabular-nums">${code}</p>
<p style="margin:0 0 24px;color:#555">It works for ${CODE_MINUTES} minutes. If you didn’t ask for it, ignore this email: nobody can sign in without the code.</p>
<p style="margin:0;color:#777;font-size:13px">Air Clock · <a href="https://airclock.net" style="color:#777">airclock.net</a></p>
</body></html>`;
}

async function emailFinish(req: Request, env: AccountEnv) {
  const b = await body<{ email?: unknown; code?: unknown }>(req);
  const email = normalizeEmail(b?.email);
  const code = typeof b?.code === 'string' ? b.code.replace(/\D/g, '') : '';
  if (!email || code.length !== 6) return fail('Enter the six-digit code from the email', 400);
  const result = await directory(env).checkCode(email, await codeHash(email, code), Date.now());
  if (result !== 'ok') {
    const say = {
      wrong: 'That code isn’t right. Check the email and try again.',
      expired: 'That code has expired or was already used. Ask for a new one.',
      locked: 'Too many wrong tries. Ask for a new code.',
    }[result];
    return fail(say, 400);
  }
  const id = await accountForEmail(env, email, '');
  return json({ ok: true }, 200, [await openSession(env, id, req)]);
}

// ---------------------------------------------------------------- passkeys

export type Flow =
  | { kind: 'passkey-login'; challenge: string }
  | { kind: 'passkey-add'; challenge: string; account: string }
  | { kind: 'google'; state: string; nonce: string; verifier: string; link: string | null }
  | { kind: 'google-calendar'; state: string; nonce: string; verifier: string; account: string };

export const ipOf = (req: Request) => req.headers.get('cf-connecting-ip') ?? 'local';
export const BUSY = 'Too many tries from here. Wait a few minutes and try again.';

/** Starts a sign-in step, or null when this network address has started too many. */
export async function startFlow(req: Request, env: AccountEnv, flow: Flow) {
  const id = token();
  const ok = await directory(env).putFlow(id, JSON.stringify(flow), ipOf(req), Date.now());
  return ok ? cookie(FLOW_COOKIE, id, FLOW_MINUTES * 60) : null;
}

/** The sign-in in progress named by the flow cookie, used up by reading it. */
export async function takeFlow<K extends Flow['kind']>(req: Request, env: AccountEnv, kind: K) {
  const id = readCookies(req.headers.get('cookie'))[FLOW_COOKIE];
  if (!id || !/^[A-Za-z0-9_-]{43}$/.test(id)) return null;
  const raw = await directory(env).takeFlow(id, Date.now());
  if (!raw) return null;
  const flow = JSON.parse(raw) as Flow;
  return flow.kind === kind ? (flow as Extract<Flow, { kind: K }>) : null;
}

async function passkeyLoginOptions(req: Request, env: AccountEnv, url: URL) {
  const options = await generateAuthenticationOptions({ rpID: url.hostname, userVerification: 'preferred' });
  const flow = await startFlow(req, env, { kind: 'passkey-login', challenge: options.challenge });
  return flow ? json(options, 200, [flow]) : fail(BUSY, 429);
}

async function passkeyLogin(req: Request, env: AccountEnv, url: URL) {
  const response = await body<AuthenticationResponseJSON>(req);
  const flow = await takeFlow(req, env, 'passkey-login');
  if (!flow) return fail('That took too long. Try again.', 400, [clearFlow()]);
  if (!response || typeof response.id !== 'string') return fail('No passkey came back', 400, [clearFlow()]);
  const id = await directory(env).accountFor('passkey', response.id);
  const stub = id ? account(env, id) : null;
  const key = stub ? await stub.getPasskey(response.id) : null;
  if (!id || !stub || !key) return fail('Air Clock doesn’t know that passkey. It may have been removed.', 404, [clearFlow()]);
  let ok = false;
  let counter = key.counter;
  try {
    const v = await verifyAuthenticationResponse({
      response,
      expectedChallenge: flow.challenge,
      expectedOrigin: url.origin,
      expectedRPID: url.hostname,
      credential: { id: key.id, publicKey: new Uint8Array(key.publicKey), counter: key.counter, transports: key.transports },
      requireUserVerification: false,
    });
    ok = v.verified;
    counter = v.authenticationInfo.newCounter;
  } catch (e) {
    console.error('passkey login', e instanceof Error ? e.message : e);
  }
  if (!ok) return fail('That passkey didn’t check out. Try again.', 400, [clearFlow()]);
  await stub.usePasskey(key.id, counter, Date.now());
  return json({ ok: true }, 200, [clearFlow(), await openSession(env, id, req)]);
}

async function passkeyAddOptions(req: Request, env: AccountEnv, url: URL) {
  const who = await current(req, env);
  if (!who) return fail('Sign in first', 401);
  const summary = await who.stub.summary();
  const existing = await who.stub.passkeyTransports();
  const options = await generateRegistrationOptions({
    rpName: 'Air Clock',
    rpID: url.hostname,
    userName: summary.email,
    userDisplayName: summary.name || summary.email,
    userID: new TextEncoder().encode(who.id),
    attestationType: 'none',
    excludeCredentials: existing.map((k) => ({ id: k.id, transports: k.transports })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  });
  const flow = await startFlow(req, env, { kind: 'passkey-add', challenge: options.challenge, account: who.id });
  return flow ? json(options, 200, [flow]) : fail(BUSY, 429);
}

async function passkeyAdd(req: Request, env: AccountEnv, url: URL) {
  const who = await current(req, env);
  const response = await body<RegistrationResponseJSON>(req);
  const flow = await takeFlow(req, env, 'passkey-add');
  if (!who) return fail('Sign in first', 401, [clearFlow()]);
  if (!flow || flow.account !== who.id) return fail('That took too long. Try again.', 400, [clearFlow()]);
  if (!response) return fail('No passkey came back', 400, [clearFlow()]);
  let info;
  try {
    const v = await verifyRegistrationResponse({
      response,
      expectedChallenge: flow.challenge,
      expectedOrigin: url.origin,
      expectedRPID: url.hostname,
      requireUserVerification: false,
    });
    if (v.verified) info = v.registrationInfo;
  } catch (e) {
    console.error('passkey add', e instanceof Error ? e.message : e);
  }
  if (!info) return fail('That passkey didn’t check out. Try again.', 400, [clearFlow()]);
  const cred = info.credential;
  if (!(await directory(env).link('passkey', cred.id, who.id))) {
    return fail('That passkey already signs in to another Air Clock account', 409, [clearFlow()]);
  }
  await who.stub.addPasskey({
    id: cred.id,
    publicKey: cred.publicKey,
    counter: cred.counter,
    transports: cred.transports ?? [],
    device: deviceLabel(req.headers.get('user-agent')),
    synced: info.credentialBackedUp,
    at: Date.now(),
  });
  return json({ ok: true }, 200, [clearFlow()]);
}

async function passkeyRemove(req: Request, env: AccountEnv) {
  const who = await current(req, env);
  if (!who) return fail('Sign in first', 401);
  const b = await body<{ id?: unknown }>(req);
  if (typeof b?.id !== 'string' || !(await who.stub.removePasskey(b.id))) return fail('No such passkey', 404);
  await directory(env).unlink('passkey', b.id, who.id);
  return json({ ok: true });
}

// ---------------------------------------------------------------- Google

/** A form posts here; the answer sends the browser on to Google. */
async function googleStart(req: Request, env: AccountEnv, url: URL) {
  if (!googleOn(env)) return redirect('/account?error=google-off');
  const link = url.searchParams.get('link') === '1' ? ((await current(req, env))?.id ?? null) : null;
  if (url.searchParams.get('link') === '1' && !link) return redirect('/account?error=signed-out');
  const flow = { kind: 'google' as const, state: token(), nonce: token(), verifier: token(), link };
  const to = new URL(googleUrls(env).auth);
  to.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${url.origin}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: await pkceChallenge(flow.verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  const started = await startFlow(req, env, flow);
  return started ? redirect(to.href, [started]) : redirect('/account?error=busy');
}

async function googleBack(req: Request, env: AccountEnv, url: URL) {
  const flow = await takeFlow(req, env, 'google');
  const back = (error: string, cookies: string[] = []) => redirect(`/account?error=${error}`, [clearFlow(), ...cookies]);
  if (!flow || url.searchParams.get('state') !== flow.state) return back('google-expired');
  if (url.searchParams.get('error')) return back('google-cancelled');
  const code = url.searchParams.get('code');
  if (!code || !googleOn(env)) return back('google-failed');

  const urls = googleUrls(env);
  let idToken = '';
  try {
    const res = await fetch(urls.token, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: 'authorization_code',
        code_verifier: flow.verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const j = (await res.json()) as { id_token?: string };
    if (res.ok && typeof j.id_token === 'string') idToken = j.id_token;
  } catch (e) {
    console.error('google token', e instanceof Error ? e.message : e);
  }
  if (!idToken) return back('google-failed');
  const user = readIdToken(idToken, { aud: env.GOOGLE_CLIENT_ID!, nonce: flow.nonce, now: Date.now(), issuers: urls.issuers });
  if (typeof user === 'string') {
    console.error('google id token', user);
    return back('google-failed');
  }

  const dir = directory(env);
  const known = await dir.accountFor('google', user.sub);
  if (flow.link) {
    // Adding Google to the signed-in account, if it's still the one signed in.
    if ((await current(req, env))?.id !== flow.link) return back('signed-out');
    if (known && known !== flow.link) return back('google-taken');
    if (!known && !(await dir.link('google', user.sub, flow.link))) return back('google-taken');
    await account(env, flow.link).addGoogle(user.sub, user.email, Date.now());
    return redirect('/account?added=google', [clearFlow()]);
  }
  // Signing in: by this Google account, else by its email if Google vouches for it
  // (see GoogleUser.owned), else a new account.
  let id = known;
  if (!id && !user.owned && (await dir.accountFor('email', user.email))) return back('google-use-code');
  if (!id) {
    id = await accountForEmail(env, user.email, user.name);
    if (!(await dir.link('google', user.sub, id))) return back('google-failed');
  }
  await account(env, id).addGoogle(user.sub, user.email, Date.now());
  return redirect('/account', [clearFlow(), await openSession(env, id, req)]);
}

async function googleRemove(req: Request, env: AccountEnv) {
  const who = await current(req, env);
  if (!who) return fail('Sign in first', 401);
  const b = await body<{ sub?: unknown }>(req);
  if (typeof b?.sub !== 'string' || !(await who.stub.removeGoogle(b.sub))) return fail('No such Google account', 404);
  await directory(env).unlink('google', b.sub, who.id);
  return json({ ok: true });
}

// ---------------------------------------------------------------- leaving

async function signOut(req: Request, env: AccountEnv) {
  const b = await body<{ everywhere?: unknown }>(req);
  const who = await current(req, env);
  if (who) {
    if (b?.everywhere === true) await who.stub.closeAllSessions();
    else await who.stub.closeSession(who.hash);
  }
  return json({ ok: true }, 200, [clearSession()]);
}

async function deleteAccount(req: Request, env: AccountEnv) {
  const who = await current(req, env);
  if (!who) return fail('Sign in first', 401);
  // Tell Google to forget Air Clock's calendar tokens for this account.
  if (goodKey(env.CALENDAR_KEY)) {
    const key = env.CALENDAR_KEY;
    const tokens = await Promise.all(
      (await who.stub.calendarConnections()).map((c) => unseal(key, c.refresh, tokenContext(who.id, c.sub, 'refresh'))),
    );
    await Promise.allSettled(tokens.filter((t): t is string => !!t).map((t) => revokeToken(env, t)));
  }
  // Its screens leave My screens: each stops pairing.
  await Promise.allSettled((await who.stub.screenRows()).map((s) => env.ROOMS.get(env.ROOMS.idFromName(s.code)).release(who.id)));
  // The directory first, so nothing can sign in to it while it goes.
  await directory(env).forget(who.id);
  await who.stub.destroy();
  return json({ ok: true }, 200, [clearSession()]);
}

// ---------------------------------------------------------------- the directory

/** How often each thing may happen. */
const LIMITS = {
  /** Codes sent to one address. */
  email: { window: 3600_000, max: 5 },
  /** Codes asked for from one network address. */
  ip: { window: 3600_000, max: 20 },
  /** Codes sent in all, so a flood can't hurt the domain's sending reputation. */
  all: { window: DAY, max: 2000 },
  /** Passkey and Google sign-ins started from one network address. */
  flow: { window: 600_000, max: 60 },
};

export class Directory extends DurableObject<AccountEnv> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: AccountEnv) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS emails (email TEXT PRIMARY KEY, account TEXT NOT NULL) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS emails_account ON emails (account);
      CREATE TABLE IF NOT EXISTS logins (kind TEXT NOT NULL, subject TEXT NOT NULL, account TEXT NOT NULL,
        PRIMARY KEY (kind, subject)) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS logins_account ON logins (account);
      CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, expires INTEGER NOT NULL,
        tries INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS flows (id TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, start INTEGER NOT NULL, n INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS payments (payment TEXT PRIMARY KEY, account TEXT NOT NULL) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS payments_account ON payments (account);
    `);
  }

  async accountFor(kind: 'email' | 'passkey' | 'google', subject: string): Promise<string | null> {
    const row =
      kind === 'email'
        ? this.sql.exec<{ account: string }>('SELECT account FROM emails WHERE email = ?', subject).toArray()[0]
        : this.sql.exec<{ account: string }>('SELECT account FROM logins WHERE kind = ? AND subject = ?', kind, subject).toArray()[0];
    return row?.account ?? null;
  }

  /** The account for this email, giving it `fresh` if it has none yet. */
  async claimEmail(email: string, fresh: string): Promise<{ account: string; created: boolean }> {
    if (!ACCOUNT_ID.test(fresh)) throw new Error('bad account id');
    const had = await this.accountFor('email', email);
    if (had) return { account: had, created: false };
    this.sql.exec('INSERT INTO emails VALUES (?, ?)', email, fresh);
    return { account: fresh, created: true };
  }

  /** Ties a passkey or Google account to an account; false if it belongs to another. */
  async link(kind: 'passkey' | 'google', subject: string, accountId: string): Promise<boolean> {
    const had = await this.accountFor(kind, subject);
    if (had) return had === accountId;
    this.sql.exec('INSERT INTO logins VALUES (?, ?, ?)', kind, subject, accountId);
    return true;
  }

  async unlink(kind: 'passkey' | 'google', subject: string, accountId: string) {
    this.sql.exec('DELETE FROM logins WHERE kind = ? AND subject = ? AND account = ?', kind, subject, accountId);
  }

  async forget(accountId: string) {
    this.sql.exec('DELETE FROM emails WHERE account = ?', accountId);
    this.sql.exec('DELETE FROM logins WHERE account = ?', accountId);
    this.sql.exec('DELETE FROM payments WHERE account = ?', accountId);
  }

  /** Which account a Stripe payment bought Plus for, so a refund finds it. */
  async notePayment(payment: string, accountId: string) {
    this.sql.exec('INSERT OR IGNORE INTO payments VALUES (?, ?)', payment, accountId);
  }

  async accountForPayment(payment: string): Promise<string | null> {
    return this.sql.exec<{ account: string }>('SELECT account FROM payments WHERE payment = ?', payment).toArray()[0]?.account ?? null;
  }

  /** Counts one more of something; false once it's past its limit. */
  private allow(key: string, window: number, max: number, now: number) {
    const row = this.sql.exec<{ start: number; n: number }>('SELECT start, n FROM limits WHERE key = ?', key).toArray()[0];
    const { next, ok } = bump(row ?? null, now, window, max);
    this.sql.exec('INSERT OR REPLACE INTO limits VALUES (?, ?, ?)', key, next.start, next.n);
    return ok;
  }

  /** A new code for this address, replacing any before it, unless a limit says wait. */
  async startCode(email: string, ip: string, now: number): Promise<{ ok: true; code: string } | { ok: false; reason: string }> {
    if (!this.allow(`ip:${ip}`, LIMITS.ip.window, LIMITS.ip.max, now)) {
      return { ok: false, reason: 'Too many codes asked for from here. Try again in an hour.' };
    }
    if (!this.allow(`email:${email}`, LIMITS.email.window, LIMITS.email.max, now)) {
      return { ok: false, reason: 'Too many codes sent to that address. Try again in an hour.' };
    }
    if (!this.allow('all', LIMITS.all.window, LIMITS.all.max, now)) {
      return { ok: false, reason: 'Air Clock can’t send more codes today. Try again tomorrow.' };
    }
    const code = newCode();
    this.sql.exec('INSERT OR REPLACE INTO codes VALUES (?, ?, ?, 0)', email, await codeHash(email, code), now + CODE_MINUTES * 60_000);
    await this.tidyLater(now);
    return { ok: true, code };
  }

  async checkCode(email: string, hash: string, now: number): Promise<'ok' | 'wrong' | 'expired' | 'locked'> {
    const row = this.sql.exec<{ hash: string; expires: number; tries: number }>('SELECT hash, expires, tries FROM codes WHERE email = ?', email).toArray()[0];
    if (!row || row.expires < now) return 'expired';
    if (row.tries >= CODE_TRIES) return 'locked';
    if (row.hash === hash) {
      this.sql.exec('DELETE FROM codes WHERE email = ?', email);
      return 'ok';
    }
    this.sql.exec('UPDATE codes SET tries = tries + 1 WHERE email = ?', email);
    return row.tries + 1 >= CODE_TRIES ? 'locked' : 'wrong';
  }

  /** Keeps a sign-in step for FLOW_MINUTES; false if this address has started too many. */
  async putFlow(id: string, data: string, ip: string, now: number): Promise<boolean> {
    if (!this.allow(`flow:${ip}`, LIMITS.flow.window, LIMITS.flow.max, now)) return false;
    this.sql.exec('INSERT OR REPLACE INTO flows VALUES (?, ?, ?)', id, data, now + FLOW_MINUTES * 60_000);
    await this.tidyLater(now);
    return true;
  }

  async takeFlow(id: string, now: number): Promise<string | null> {
    const row = this.sql.exec<{ data: string; expires: number }>('SELECT data, expires FROM flows WHERE id = ?', id).toArray()[0];
    if (!row) return null;
    this.sql.exec('DELETE FROM flows WHERE id = ?', id);
    return row.expires >= now ? row.data : null;
  }

  private async tidyLater(now: number) {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + 3600_000);
  }

  /** Hourly while anything is waiting: drops expired codes, sign-ins and counters. */
  async alarm() {
    const now = Date.now();
    this.sql.exec('DELETE FROM codes WHERE expires < ?', now);
    this.sql.exec('DELETE FROM flows WHERE expires < ?', now);
    this.sql.exec('DELETE FROM limits WHERE start < ?', now - 2 * DAY);
    const left = this.sql.exec<{ n: number }>('SELECT (SELECT COUNT(*) FROM codes) + (SELECT COUNT(*) FROM flows) + (SELECT COUNT(*) FROM limits) AS n').one().n;
    if (left) await this.ctx.storage.setAlarm(now + 3600_000);
  }
}

// ---------------------------------------------------------------- one account

/** The most calendars one account may keep. */
export const MAX_CALENDARS = 20;
export const MAX_SCREENS = 20;

export type ScreenRow = { code: string; name: string; kind: string | null; added: number };

export type CalendarRow = {
  id: string;
  kind: 'ics' | 'google';
  name: string;
  /** ics: the sealed address. */
  url: string | null;
  /** google: the Google account (sub) and the calendar's own id there. */
  conn: string | null;
  gid: string | null;
  color: string | null;
  added: number;
};

export type ConnectionRow = {
  sub: string;
  email: string;
  /** Sealed tokens. */
  refresh: string;
  access: string | null;
  expires: number;
  broken: number;
  added: number;
};

export interface PasskeyRecord {
  id: string;
  publicKey: Uint8Array;
  counter: number;
  transports: AuthenticatorTransportFuture[];
}

export class Account extends DurableObject<AccountEnv> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: AccountEnv) {
    super(ctx, env);
    this.schema();
  }

  private schema() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, device TEXT NOT NULL, created INTEGER NOT NULL,
        seen INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, key BLOB NOT NULL, counter INTEGER NOT NULL,
        transports TEXT NOT NULL, device TEXT NOT NULL, synced INTEGER NOT NULL, created INTEGER NOT NULL,
        used INTEGER) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS google (sub TEXT PRIMARY KEY, email TEXT NOT NULL, added INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS calendars (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, url TEXT,
        conn TEXT, gid TEXT, color TEXT, added INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS gcal (sub TEXT PRIMARY KEY, email TEXT NOT NULL, refresh TEXT NOT NULL, access TEXT,
        expires INTEGER NOT NULL, broken INTEGER NOT NULL, added INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS designs (id TEXT PRIMARY KEY, name TEXT NOT NULL, d TEXT NOT NULL, at INTEGER NOT NULL,
        up INTEGER NOT NULL, gone INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS screens (code TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT, added INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS purchases (session TEXT PRIMARY KEY, payment TEXT, amount INTEGER, currency TEXT,
        at INTEGER NOT NULL, live INTEGER NOT NULL, ended TEXT) WITHOUT ROWID;
    `);
  }

  /**
   * Whether the account has Plus: a purchase not refunded or lost to a dispute, made
   * with the kind of key the Worker has now (so sandbox purchases stop counting once
   * the live key is in), or an address in PLUS_EMAILS.
   */
  private plusNow(): Plus {
    const live = keyIsLive(this.env.STRIPE_SECRET_KEY) ? 1 : 0;
    const at = this.sql.exec<{ at: number | null }>('SELECT MIN(at) AS at FROM purchases WHERE ended IS NULL AND live = ?', live).toArray()[0]?.at;
    if (typeof at === 'number') return { since: at, gift: false };
    const email = this.meta('email');
    return email && plusEmails(this.env.PLUS_EMAILS).has(email) ? { since: null, gift: true } : null;
  }

  /** Keeps a purchase of Plus. Answers false for an account that doesn't exist (deleted). */
  async buy(p: Purchase): Promise<boolean> {
    if (!this.meta('id')) return false;
    this.sql.exec('INSERT OR IGNORE INTO purchases VALUES (?, ?, ?, ?, ?, ?, NULL)', p.session, p.payment, p.amount, p.currency, p.at, p.live ? 1 : 0);
    return true;
  }

  /** A purchase refunded in full, or lost to a dispute: it no longer gives Plus. */
  async endPurchase(payment: string, why: 'refunded' | 'lost') {
    this.sql.exec('UPDATE purchases SET ended = ? WHERE payment = ? AND ended IS NULL', why, payment);
  }

  private meta(key: string): string | null {
    return this.sql.exec<{ value: string }>('SELECT value FROM meta WHERE key = ?', key).toArray()[0]?.value ?? null;
  }

  /** Sets the account up the first time; later calls only fill in a missing name. */
  async create(id: string, email: string, name: string, now: number) {
    if (!this.meta('id')) {
      for (const [k, v] of [['id', id], ['email', email], ['name', name], ['created', String(now)]]) {
        this.sql.exec('INSERT OR REPLACE INTO meta VALUES (?, ?)', k, v);
      }
    } else if (name && !this.meta('name')) {
      this.sql.exec('INSERT OR REPLACE INTO meta VALUES (?, ?)', 'name', name);
    }
  }

  async summary(): Promise<Summary> {
    return {
      id: this.meta('id') ?? '',
      email: this.meta('email') ?? '',
      name: this.meta('name') ?? '',
      created: Number(this.meta('created') ?? 0),
      passkeys: this.sql
        .exec<{ id: string; device: string; synced: number; created: number; used: number | null }>(
          'SELECT id, device, synced, created, used FROM passkeys ORDER BY created',
        )
        .toArray()
        .map((p) => ({ ...p, synced: !!p.synced })),
      google: this.sql.exec<{ sub: string; email: string; added: number }>('SELECT sub, email, added FROM google ORDER BY added').toArray(),
      plus: this.plusNow(),
    };
  }

  async openSession(hash: string, device: string, now: number) {
    if (!this.meta('id')) throw new Error('no such account');
    this.sql.exec('INSERT OR REPLACE INTO sessions VALUES (?, ?, ?, ?)', hash, device, now, now);
  }

  /** Whether a session is good; refresh says the cookie is due a new expiry. */
  /** Whether a session is good; refresh says the cookie is due a new expiry; plus, whether the account has Plus. */
  async checkSession(hash: string, now: number): Promise<{ ok: boolean; refresh: boolean; plus: boolean }> {
    const no = { ok: false, refresh: false, plus: false };
    if (!this.meta('id')) return no;
    const row = this.sql.exec<{ seen: number }>('SELECT seen FROM sessions WHERE hash = ?', hash).toArray()[0];
    if (!row) return no;
    if (now - row.seen > SESSION_DAYS * DAY) {
      this.sql.exec('DELETE FROM sessions WHERE hash = ?', hash);
      return no;
    }
    const refresh = now - row.seen > DAY;
    if (refresh) this.sql.exec('UPDATE sessions SET seen = ? WHERE hash = ?', now, hash);
    return { ok: true, refresh, plus: !!this.plusNow() };
  }

  async closeSession(hash: string) {
    this.sql.exec('DELETE FROM sessions WHERE hash = ?', hash);
  }

  async closeAllSessions() {
    this.sql.exec('DELETE FROM sessions');
  }

  async passkeyTransports(): Promise<{ id: string; transports: AuthenticatorTransportFuture[] }[]> {
    return this.sql
      .exec<{ id: string; transports: string }>('SELECT id, transports FROM passkeys')
      .toArray()
      .map((r) => ({ id: r.id, transports: JSON.parse(r.transports) }));
  }

  async getPasskey(id: string): Promise<PasskeyRecord | null> {
    const r = this.sql
      .exec<{ id: string; key: ArrayBuffer; counter: number; transports: string }>('SELECT id, key, counter, transports FROM passkeys WHERE id = ?', id)
      .toArray()[0];
    return r ? { id: r.id, publicKey: new Uint8Array(r.key), counter: r.counter, transports: JSON.parse(r.transports) } : null;
  }

  async addPasskey(p: PasskeyRecord & { device: string; synced: boolean; at: number }) {
    this.sql.exec(
      'INSERT OR REPLACE INTO passkeys VALUES (?, ?, ?, ?, ?, ?, ?, NULL)',
      p.id, p.publicKey, p.counter, JSON.stringify(p.transports), p.device, p.synced ? 1 : 0, p.at,
    );
  }

  async usePasskey(id: string, counter: number, now: number) {
    this.sql.exec('UPDATE passkeys SET counter = ?, used = ? WHERE id = ?', counter, now, id);
  }

  async removePasskey(id: string): Promise<boolean> {
    return this.sql.exec('DELETE FROM passkeys WHERE id = ?', id).rowsWritten > 0;
  }

  async addGoogle(sub: string, email: string, now: number) {
    this.sql.exec('INSERT INTO google VALUES (?, ?, ?) ON CONFLICT (sub) DO UPDATE SET email = excluded.email', sub, email, now);
  }

  async removeGoogle(sub: string): Promise<boolean> {
    return this.sql.exec('DELETE FROM google WHERE sub = ?', sub).rowsWritten > 0;
  }

  // ---- My screens (screens.ts): the codes of rooms this account owns

  async screenRows(): Promise<ScreenRow[]> {
    return this.sql.exec<ScreenRow>('SELECT code, name, kind, added FROM screens ORDER BY added, code').toArray();
  }

  /** Adds a screen, or keeps the one already here; false when the account has the most it may. */
  async addScreen(row: ScreenRow): Promise<ScreenRow | null> {
    const had = this.sql.exec<ScreenRow>('SELECT code, name, kind, added FROM screens WHERE code = ?', row.code).toArray()[0];
    if (had) return had;
    if (this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM screens').one().n >= MAX_SCREENS) return null;
    this.sql.exec('INSERT INTO screens VALUES (?, ?, ?, ?)', row.code, row.name, row.kind, row.added);
    return row;
  }

  async renameScreen(code: string, name: string): Promise<boolean> {
    return this.sql.exec('UPDATE screens SET name = ? WHERE code = ?', name, code).rowsWritten > 0;
  }

  async removeScreen(code: string): Promise<boolean> {
    return this.sql.exec('DELETE FROM screens WHERE code = ?', code).rowsWritten > 0;
  }

  // ---- synced designs (designs.ts, with design-sync.ts's rules)

  /** Merges a browser's changes and answers the designs the account keeps. */
  async syncDesigns(items: DesignItem[], gone: Gone[], now: number): Promise<DesignItem[]> {
    const rows = this.sql.exec<DesignRow>('SELECT id, name, d, at, up, gone FROM designs').toArray();
    const m = mergeDesigns(rows, items, gone, now);
    this.ctx.storage.transactionSync(() => {
      for (const r of m.write) this.sql.exec('INSERT OR REPLACE INTO designs VALUES (?, ?, ?, ?, ?, ?)', r.id, r.name, r.d, r.at, r.up, r.gone);
      for (const id of m.drop) this.sql.exec('DELETE FROM designs WHERE id = ?', id);
    });
    return m.designs;
  }

  // ---- calendars (calendars.ts). Addresses and tokens arrive sealed.

  async calendarRows(): Promise<CalendarRow[]> {
    return this.sql.exec<CalendarRow>('SELECT id, kind, name, url, conn, gid, color, added FROM calendars ORDER BY added, id').toArray();
  }

  /** Adds a calendar; false when the account already has the most it may. */
  async addCalendar(row: CalendarRow): Promise<boolean> {
    const n = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM calendars').one().n;
    if (n >= MAX_CALENDARS) return false;
    this.sql.exec('INSERT INTO calendars VALUES (?, ?, ?, ?, ?, ?, ?, ?)', row.id, row.kind, row.name, row.url, row.conn, row.gid, row.color, row.added);
    return true;
  }

  async removeCalendar(id: string): Promise<boolean> {
    return this.sql.exec("DELETE FROM calendars WHERE id = ? AND kind = 'ics'", id).rowsWritten > 0;
  }

  async calendarConnections(): Promise<ConnectionRow[]> {
    return this.sql.exec<ConnectionRow>('SELECT sub, email, refresh, access, expires, broken, added FROM gcal ORDER BY added').toArray();
  }

  /** A Google account's calendars, connected (or connected again with a new token). */
  async connectCalendars(c: Omit<ConnectionRow, 'broken'>) {
    this.sql.exec(
      `INSERT INTO gcal VALUES (?, ?, ?, ?, ?, 0, ?) ON CONFLICT (sub) DO UPDATE SET email = excluded.email,
        refresh = excluded.refresh, access = excluded.access, expires = excluded.expires, broken = 0`,
      c.sub, c.email, c.refresh, c.access, c.expires, c.added,
    );
  }

  async saveAccess(sub: string, access: string, expires: number) {
    this.sql.exec('UPDATE gcal SET access = ?, expires = ?, broken = 0 WHERE sub = ?', access, expires, sub);
  }

  /** Google said no to the token: it was revoked, or expired. Connecting again mends it. */
  async markBroken(sub: string) {
    this.sql.exec('UPDATE gcal SET broken = 1, access = NULL, expires = 0 WHERE sub = ?', sub);
  }

  /**
   * Which of a Google account's calendars to show: these, and no others. Keeps the
   * ids of those already chosen. False when that would be more than the most allowed.
   */
  async chooseCalendars(sub: string, chosen: { id: string; gid: string; name: string; color: string | null }[], now: number): Promise<boolean> {
    if (!this.sql.exec('SELECT 1 FROM gcal WHERE sub = ?', sub).toArray().length) return false;
    const others = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM calendars WHERE conn IS NOT ? ', sub).one().n;
    if (others + chosen.length > MAX_CALENDARS) return false;
    const had = new Map(
      this.sql.exec<{ id: string; gid: string; added: number }>('SELECT id, gid, added FROM calendars WHERE conn = ?', sub).toArray().map((r) => [r.gid, r]),
    );
    this.sql.exec('DELETE FROM calendars WHERE conn = ?', sub);
    chosen.forEach((c, i) => {
      const old = had.get(c.gid);
      this.sql.exec(
        "INSERT INTO calendars VALUES (?, 'google', ?, NULL, ?, ?, ?, ?)",
        old?.id ?? c.id, c.name, sub, c.gid, c.color, old?.added ?? now + i,
      );
    });
    return true;
  }

  /** Forgets a Google account's calendars; gives back its sealed token to revoke. */
  async disconnectCalendars(sub: string): Promise<string | null> {
    const row = this.sql.exec<{ refresh: string }>('SELECT refresh FROM gcal WHERE sub = ?', sub).toArray()[0];
    this.sql.exec('DELETE FROM calendars WHERE conn = ?', sub);
    this.sql.exec('DELETE FROM gcal WHERE sub = ?', sub);
    return row?.refresh ?? null;
  }

  /** Deletes everything this account holds. */
  async destroy() {
    await this.ctx.storage.deleteAll();
    this.schema();
  }
}
