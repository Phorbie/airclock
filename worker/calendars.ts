// Your calendars: the calendars an account keeps, shown by an Events widget set
// to "Your calendars". Two kinds:
//   ics     a calendar address (.ics), kept sealed with the account, so it never
//           has to travel in a design's link
//   google  calendars of a connected Google account, read with Google Calendar's
//           read-only permission; the tokens are kept sealed too
// /api/calendars/events reads them all on the Worker and answers one list of events.
// Adding and reading them need Plus; without it (a refund) the list and taking
// them out still work. Off with accounts, and without the CALENDAR_KEY secret (seal.ts).

import type { CalEvent } from '../src/lib/ics';
import { eventsBetween } from '../src/lib/ics';
import { readIdToken, sameOrigin, token, pkceChallenge } from './auth';
import {
  BUSY,
  MAX_CALENDARS,
  body,
  clearFlow,
  current,
  fail,
  json,
  needPlus,
  redirect,
  startFlow,
  takeFlow,
  type AccountEnv,
  type CalendarRow,
  type ConnectionRow,
} from './accounts';
import { calendarName, fetchIcs } from './feeds';
import { CALENDAR_SCOPE, fromGoogle, hasCalendarScope, merge, safeZone, type GoogleEvent } from './gcal';
import { googleOn, googleUrls, revokeToken, tokenContext } from './google';
import { goodKey, seal, unseal } from './seal';
import { calendarUrl } from './urls';

type Ctx = { waitUntil(p: Promise<unknown>): void };
type Who = NonNullable<Awaited<ReturnType<typeof current>>>;

const DAY = 86_400_000;
const PLUS = 'Your calendars come with Air Clock Plus';
/** The most events one answer holds. */
const MAX_EVENTS = 200;

const icsContext = (account: string, id: string) => `${account}:ics:${id}`;
const newId = () => token(9);

export async function calendars(req: Request, env: AccountEnv, url: URL, ctx: Ctx): Promise<Response> {
  if (env.ACCOUNTS !== 'on') return fail('Accounts are not open yet', 404);
  const key = env.CALENDAR_KEY;
  if (!goodKey(key)) return fail('Calendars aren’t set up', 404);
  const path = url.pathname;

  if (req.method === 'GET') {
    if (path === '/api/calendars/google/callback') return googleBack(req, env, url, key);
    const who = await current(req, env);
    if (!who) return fail('Sign in to show your calendars', 401);
    if (path === '/api/calendars') return list(who, key);
    if (!who.plus) return needPlus(PLUS);
    if (path === '/api/calendars/events') return events(who, env, url, key, ctx);
    if (path === '/api/calendars/google/list') return googleList(who, env, url, key);
    return fail('Not found', 404);
  }
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  if (!sameOrigin(req)) return fail('Forbidden', 403);
  if (path === '/api/calendars/google/start') return googleStart(req, env, url);
  const who = await current(req, env);
  if (!who) return fail('Sign in first', 401);
  switch (path) {
    case '/api/calendars/ics/add': return who.plus ? addIcs(req, who, env, key, ctx) : needPlus(PLUS);
    case '/api/calendars/remove': return remove(req, who);
    case '/api/calendars/google/choose': return who.plus ? googleChoose(req, who, env, key) : needPlus(PLUS);
    case '/api/calendars/google/remove': return googleRemove(req, who, env, key);
  }
  return fail('Not found', 404);
}

// ---------------------------------------------------------------- the list

/** The account's calendars and Google connections, for the Account page. */
async function list(who: Who, key: string) {
  const [rows, conns] = await Promise.all([who.stub.calendarRows(), who.stub.calendarConnections()]);
  const email = new Map(conns.map((c) => [c.sub, c.email]));
  const calendars = await Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      kind: r.kind,
      name: r.name,
      color: r.color,
      // Where it comes from, without the secret part of an address.
      from: r.kind === 'ics' ? hostOf(await unseal(key, r.url ?? '', icsContext(who.id, r.id))) : (email.get(r.conn ?? '') ?? ''),
      conn: r.conn,
    })),
  );
  return json({ calendars, google: conns.map((c) => ({ sub: c.sub, email: c.email, broken: !!c.broken, added: c.added })), max: MAX_CALENDARS, plus: who.plus });
}

const hostOf = (href: string | null) => {
  try {
    return href ? new URL(href).hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
};

// ---------------------------------------------------------------- calendar addresses

async function addIcs(req: Request, who: Who, env: AccountEnv, key: string, ctx: Ctx) {
  const b = await body<{ url?: unknown }>(req);
  const target = calendarUrl(typeof b?.url === 'string' ? b.url : '', env.ALLOW_PRIVATE === '1');
  if (typeof target === 'string') return fail(target, 400);
  const got = await fetchIcs(target, ctx);
  if (!got.ok) return fail(got.error, 400);
  const id = newId();
  const name = calendarName(got.body) || hostOf(target.href) || 'Calendar';
  const row: CalendarRow = { id, kind: 'ics', name, url: await seal(key, target.href, icsContext(who.id, id)), conn: null, gid: null, color: null, added: Date.now() };
  if (!(await who.stub.addCalendar(row))) return fail(`An account can keep ${MAX_CALENDARS} calendars`, 409);
  return json({ ok: true, id, name });
}

async function remove(req: Request, who: Who) {
  const b = await body<{ id?: unknown }>(req);
  if (typeof b?.id !== 'string' || !(await who.stub.removeCalendar(b.id))) return fail('No such calendar', 404);
  return json({ ok: true });
}

// ---------------------------------------------------------------- Google Calendar

/** A form posts here; the answer sends the browser to Google to allow reading calendars. */
async function googleStart(req: Request, env: AccountEnv, url: URL) {
  if (!googleOn(env)) return redirect('/account?error=calendar-off');
  const who = await current(req, env);
  if (!who) return redirect('/account?error=signed-out');
  if (!who.plus) return redirect('/account?error=plus');
  const flow = { kind: 'google-calendar' as const, state: token(), nonce: token(), verifier: token(), account: who.id };
  const to = new URL(googleUrls(env).auth);
  to.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${url.origin}/api/calendars/google/callback`,
    response_type: 'code',
    scope: `openid email ${CALENDAR_SCOPE}`,
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: await pkceChallenge(flow.verifier),
    code_challenge_method: 'S256',
    // A refresh token, so the clock can read calendars while nobody is looking.
    access_type: 'offline',
    prompt: 'consent select_account',
  }).toString();
  const started = await startFlow(req, env, flow);
  return started ? redirect(to.href, [started]) : redirect('/account?error=busy');
}

async function googleBack(req: Request, env: AccountEnv, url: URL, key: string) {
  const flow = await takeFlow(req, env, 'google-calendar');
  const back = (error: string) => redirect(`/account?error=${error}`, [clearFlow()]);
  if (!flow || url.searchParams.get('state') !== flow.state) return back('calendar-expired');
  if (url.searchParams.get('error')) return back('calendar-cancelled');
  const code = url.searchParams.get('code');
  if (!code || !googleOn(env)) return back('calendar-failed');
  const who = await current(req, env);
  if (who?.id !== flow.account) return back('signed-out');

  const urls = googleUrls(env);
  let t: { id_token?: string; access_token?: string; refresh_token?: string; expires_in?: number; scope?: string } = {};
  try {
    const res = await fetch(urls.token, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${url.origin}/api/calendars/google/callback`,
        grant_type: 'authorization_code',
        code_verifier: flow.verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) t = await res.json();
  } catch (e) {
    console.error('calendar token', e instanceof Error ? e.message : e);
  }
  if (!t.access_token || !t.id_token) return back('calendar-failed');
  // Google's screen lets people untick reading calendars and still say yes.
  if (!hasCalendarScope(t.scope)) return back('calendar-scope');
  if (!t.refresh_token) return back('calendar-failed');
  const user = readIdToken(t.id_token, { aud: env.GOOGLE_CLIENT_ID!, nonce: flow.nonce, now: Date.now(), issuers: urls.issuers });
  if (typeof user === 'string') {
    console.error('calendar id token', user);
    return back('calendar-failed');
  }

  const now = Date.now();
  const had = (await who.stub.calendarRows()).some((r) => r.conn === user.sub);
  await who.stub.connectCalendars({
    sub: user.sub,
    email: user.email,
    refresh: await seal(key, t.refresh_token, tokenContext(who.id, user.sub, 'refresh')),
    access: await seal(key, t.access_token, tokenContext(who.id, user.sub, 'access')),
    expires: now + (t.expires_in ?? 3600) * 1000,
    added: now,
  });
  // The first time, show the main calendar straight away; more can be chosen on the Account page.
  if (!had) {
    const res = await googleGet(env, t.access_token, LIST);
    const main = res.ok ? (await readCalendarList(res)).find((c) => c.primary) : undefined;
    if (main) await who.stub.chooseCalendars(user.sub, [{ id: newId(), gid: main.id, name: main.name, color: main.color }], now);
  }
  return redirect('/account?added=calendar', [clearFlow()]);
}

type GoogleCalendar = { id: string; name: string; color: string | null; primary: boolean };

const LIST = '/calendar/v3/users/me/calendarList?minAccessRole=reader&maxResults=100&fields=items(id,summary,summaryOverride,backgroundColor,primary)';

/** The calendars a Google account can read, from Google's answer. */
async function readCalendarList(res: Response): Promise<GoogleCalendar[]> {
  const j = (await res.json()) as { items?: { id?: string; summary?: string; summaryOverride?: string; backgroundColor?: string; primary?: boolean }[] };
  return (j.items ?? [])
    .filter((c) => typeof c.id === 'string')
    .map((c) => ({
      id: c.id!,
      name: (c.summaryOverride || c.summary || c.id!).slice(0, 80),
      color: /^#[0-9a-f]{6}$/i.test(c.backgroundColor ?? '') ? c.backgroundColor! : null,
      primary: !!c.primary,
    }))
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));
}

function googleGet(env: AccountEnv, access: string, path: string) {
  return fetch(googleUrls(env).api + path, {
    headers: { authorization: `Bearer ${access}`, accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => new Response(null, { status: 502 }));
}

/** A working access token for a connection: the saved one, or a new one from its refresh token. */
async function accessToken(who: Who, env: AccountEnv, key: string, c: ConnectionRow, fresh = false): Promise<string | 'broken' | 'failed'> {
  if (c.broken) return 'broken';
  const now = Date.now();
  if (!fresh && c.access && c.expires > now + 60_000) {
    const a = await unseal(key, c.access, tokenContext(who.id, c.sub, 'access'));
    if (a) return a;
  }
  const refresh = await unseal(key, c.refresh, tokenContext(who.id, c.sub, 'refresh'));
  if (!refresh) {
    await who.stub.markBroken(c.sub);
    return 'broken';
  }
  let res: Response;
  try {
    res = await fetch(googleUrls(env).token, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET! }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return 'failed';
  }
  const j = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (j.error === 'invalid_grant') {
    // Revoked at Google, or a Testing app's week is up: connecting again mends it.
    await who.stub.markBroken(c.sub);
    return 'broken';
  }
  if (!res.ok || !j.access_token) return 'failed';
  await who.stub.saveAccess(c.sub, await seal(key, j.access_token, tokenContext(who.id, c.sub, 'access')), now + (j.expires_in ?? 3600) * 1000);
  return j.access_token;
}

const BROKEN = 'Google stopped letting Air Clock read these calendars. Connect Google Calendar again.';

/**
 * Calls Google as one of the account's Google accounts: with the saved token, and
 * if Google says no (a token revoked early, say), once more with a new one. Each
 * Google account gets at most one token of each kind per request.
 */
function asGoogle(who: Who, env: AccountEnv, key: string, conns: ConnectionRow[]) {
  const made = new Map<string, Promise<string | 'broken' | 'failed'>>();
  const tokenFor = (sub: string, fresh: boolean) => {
    let t = made.get(`${fresh}:${sub}`);
    if (!t) {
      const c = conns.find((x) => x.sub === sub);
      t = c ? accessToken(who, env, key, c, fresh) : Promise.resolve('broken' as const);
      made.set(`${fresh}:${sub}`, t);
    }
    return t;
  };
  return async (sub: string, path: string): Promise<Response | 'broken' | 'failed'> => {
    let access = await tokenFor(sub, false);
    if (access === 'broken' || access === 'failed') return access;
    const res = await googleGet(env, access, path);
    if (res.status !== 401) return res;
    access = await tokenFor(sub, true);
    if (access === 'broken' || access === 'failed') return access;
    return googleGet(env, access, path);
  };
}

/** What to say when Google can't be asked, or said no. */
function googleTrouble(r: Response | 'broken' | 'failed'): [string, number] {
  if (r === 'broken' || (r instanceof Response && r.status === 401)) return [BROKEN, 409];
  return ['Couldn’t reach Google. Try again.', 502];
}

/** A connected Google account's calendars, and which are shown. */
async function googleList(who: Who, env: AccountEnv, url: URL, key: string) {
  const conns = await who.stub.calendarConnections();
  const c = conns.find((x) => x.sub === url.searchParams.get('sub'));
  if (!c) return fail('No such Google account', 404);
  const res = await asGoogle(who, env, key, conns)(c.sub, LIST);
  if (!(res instanceof Response) || !res.ok) return fail(...googleTrouble(res));
  const all = await readCalendarList(res);
  const shown = new Set((await who.stub.calendarRows()).filter((r) => r.conn === c.sub).map((r) => r.gid));
  return json({ calendars: all.map((g) => ({ ...g, on: shown.has(g.id) })) });
}

async function googleChoose(req: Request, who: Who, env: AccountEnv, key: string) {
  const b = await body<{ sub?: unknown; ids?: unknown }>(req);
  const conns = await who.stub.calendarConnections();
  const c = conns.find((x) => x.sub === b?.sub);
  if (!c) return fail('No such Google account', 404);
  if (!Array.isArray(b?.ids) || b.ids.length > MAX_CALENDARS || !b.ids.every((i) => typeof i === 'string')) return fail('Choose calendars', 400);
  // Names and colors come from Google, not from the request.
  const res = await asGoogle(who, env, key, conns)(c.sub, LIST);
  if (!(res instanceof Response) || !res.ok) return fail(...googleTrouble(res));
  const all = await readCalendarList(res);
  const want = new Set(b.ids as string[]);
  const chosen = all.filter((g) => want.has(g.id)).map((g) => ({ id: newId(), gid: g.id, name: g.name, color: g.color }));
  if (!(await who.stub.chooseCalendars(c.sub, chosen, Date.now()))) return fail(`An account can keep ${MAX_CALENDARS} calendars`, 409);
  return json({ ok: true });
}

async function googleRemove(req: Request, who: Who, env: AccountEnv, key: string) {
  const b = await body<{ sub?: unknown }>(req);
  if (typeof b?.sub !== 'string') return fail('No such Google account', 404);
  const sealed = await who.stub.disconnectCalendars(b.sub);
  if (!sealed) return fail('No such Google account', 404);
  const refresh = await unseal(key, sealed, tokenContext(who.id, b.sub, 'refresh'));
  if (refresh) await revokeToken(env, refresh);
  return json({ ok: true });
}

// ---------------------------------------------------------------- events

/**
 * The coming events of all the account's calendars, as one list in the Events
 * widget's shape: ?days= ahead (1 to 60) and ?tz= the zone all-day events and
 * calendar files are read in. A calendar that fails is named in `problems`.
 */
async function events(who: Who, env: AccountEnv, url: URL, key: string, ctx: Ctx) {
  const days = Math.min(60, Math.max(1, Math.round(Number(url.searchParams.get('days')) || 14)));
  const tz = safeZone(url.searchParams.get('tz'));
  const now = Date.now();
  const to = now + days * DAY;
  const [rows, conns] = await Promise.all([who.stub.calendarRows(), who.stub.calendarConnections()]);
  const problems: { name: string; error: string }[] = [];

  const google = asGoogle(who, env, key, conns);

  const lists = await Promise.all(
    rows.map(async (r): Promise<CalEvent[]> => {
      if (r.kind === 'ics') {
        const href = await unseal(key, r.url ?? '', icsContext(who.id, r.id));
        const target = href ? calendarUrl(href, env.ALLOW_PRIVATE === '1') : 'Unreadable';
        if (typeof target === 'string') return problems.push({ name: r.name, error: target }), [];
        const got = await fetchIcs(target, ctx);
        if (!got.ok) return problems.push({ name: r.name, error: got.error }), [];
        return eventsBetween(got.body, now, to, tz, 60).events;
      }
      const q = new URLSearchParams({
        timeMin: new Date(now).toISOString(),
        timeMax: new Date(to).toISOString(),
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '100',
        fields: 'items(status,summary,location,start,end,attendees(self,responseStatus))',
      });
      const res = await google(r.conn ?? '', `/calendar/v3/calendars/${encodeURIComponent(r.gid ?? '')}/events?${q}`);
      if (!(res instanceof Response) || res.status === 401) return problems.push({ name: r.name, error: googleTrouble(res)[0] }), [];
      if (!res.ok) {
        problems.push({ name: r.name, error: res.status === 404 ? 'Google no longer shares this calendar' : `Google answered ${res.status}` });
        return [];
      }
      const j = (await res.json().catch(() => ({}))) as { items?: GoogleEvent[] };
      return (j.items ?? []).map(fromGoogle).filter((e): e is CalEvent => !!e);
    }),
  );

  return json({
    // One calendar's name is a fitting heading; several go untitled.
    name: rows.length === 1 ? rows[0].name : '',
    count: rows.length,
    events: merge(lists, now, tz, MAX_EVENTS),
    problems,
    at: now,
  });
}
