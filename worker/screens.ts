// My screens: pairing rooms (room.ts) an account keeps for good. A signed-in
// phone editing a screen by its code adds it; the room then answers only that
// screen and this account. Screens get names, show whether they're on, and are
// changed from anywhere: one at a time through the owner's own connection
// (/api/screens/CODE/live, which the editor uses like a phone), or several at
// once by sending them a design. Adding, changing and sending need Plus; without
// it (a refund) the list, renaming and taking screens out still work. Off with accounts.

import { sameOrigin } from './auth';
import { MAX_SCREENS, body, current, fail, json, needPlus, type AccountEnv, type ScreenRow } from './accounts';
import { CODE, LINK, LINK_MAX, cleanName, readCode, screenName } from './codes';
import { OWNER_HEADER, refuse } from './room';

type Who = NonNullable<Awaited<ReturnType<typeof current>>>;

const WHY = {
  unknown: ['No screen uses that code. Check it on the screen.', 404],
  offline: ['That screen isn’t on. Turn it on, or open Air Clock on it, and try again.', 409],
  taken: ['That screen is in someone else’s My screens.', 409],
} as const;
const FULL = `An account can keep ${MAX_SCREENS} screens.`;
const PLUS = 'My screens comes with Air Clock Plus';
const room = (env: AccountEnv, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

export async function screens(req: Request, env: AccountEnv, url: URL): Promise<Response> {
  if (env.ACCOUNTS !== 'on') return fail('Accounts are not open yet', 404);
  const path = url.pathname;
  const live = path.match(/^\/api\/screens\/([^/]+)\/live$/);
  if (live) return liveSocket(req, env, live[1].toUpperCase());

  if (req.method === 'GET') {
    if (path !== '/api/screens') return fail('Not found', 404);
    const who = await current(req, env);
    if (!who) return fail('Sign in to see your screens', 401);
    return list(who, env);
  }
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  if (!sameOrigin(req)) return fail('Forbidden', 403);
  const who = await current(req, env);
  if (!who) return fail('Sign in to change your screens', 401);
  switch (path) {
    case '/api/screens/add': return who.plus ? add(req, who, env) : needPlus(PLUS);
    case '/api/screens/rename': return rename(req, who);
    case '/api/screens/remove': return remove(req, who, env);
    case '/api/screens/send': return who.plus ? sendDesign(req, who, env) : needPlus(PLUS);
  }
  return fail('Not found', 404);
}

async function list(who: Who, env: AccountEnv) {
  const rows = await who.stub.screenRows();
  const states = await Promise.all(rows.map((r) => room(env, r.code).state().catch(() => null)));
  return json({
    screens: rows.map((r, i) => {
      const s = states[i];
      const mine = !!s && s.known && s.owner === who.id;
      return { code: r.code, name: r.name, kind: r.kind, added: r.added, paired: mine, on: mine && s.online, seen: mine ? s.seen : null };
    }),
    max: MAX_SCREENS,
    plus: who.plus,
  });
}

async function add(req: Request, who: Who, env: AccountEnv) {
  const code = readCode((await body<{ code?: unknown }>(req))?.code);
  if (!code) return fail('That isn’t a pairing code. It is 8 letters and numbers, like 7KQ2-M9XD.', 400);
  const rows = await who.stub.screenRows();
  if (!rows.some((r) => r.code === code) && rows.length >= MAX_SCREENS) return fail(FULL, 409);
  const claim = await room(env, code).claim(who.id);
  if (!claim.ok) return fail(WHY[claim.why][0], WHY[claim.why][1]);
  const row = await who.stub.addScreen({ code, name: screenName(rows.map((r) => r.name), claim.kind), kind: claim.kind, added: Date.now() });
  if (!row) {
    await room(env, code).release(who.id);
    return fail(FULL, 409);
  }
  return json({ screen: row });
}

async function rename(req: Request, who: Who) {
  const b = await body<{ code?: unknown; name?: unknown }>(req);
  const name = cleanName(b?.name);
  if (!name) return fail('Give the screen a name', 400);
  if (typeof b?.code !== 'string' || !(await who.stub.renameScreen(b.code, name))) return fail('No such screen', 404);
  return json({ ok: true, name });
}

async function remove(req: Request, who: Who, env: AccountEnv) {
  const code = (await body<{ code?: unknown }>(req))?.code;
  if (typeof code !== 'string' || !(await who.stub.removeScreen(code))) return fail('No such screen', 404);
  await room(env, code).release(who.id);
  return json({ ok: true });
}

/** One design to several screens: those on show it now, the others when they next connect. */
async function sendDesign(req: Request, who: Who, env: AccountEnv) {
  const b = await body<{ codes?: unknown; link?: unknown }>(req, LINK_MAX + 4096);
  const link = b?.link;
  if (typeof link !== 'string' || link.length > LINK_MAX || !LINK.test(link)) return fail('That isn’t a design', 400);
  if (!Array.isArray(b?.codes) || !b.codes.length || b.codes.length > MAX_SCREENS) return fail('Choose screens', 400);
  const mine = new Set((await who.stub.screenRows()).map((r: ScreenRow) => r.code));
  const codes = [...new Set(b.codes)].filter((c): c is string => typeof c === 'string' && mine.has(c));
  if (!codes.length) return fail('No such screen', 404);
  const sent = await Promise.all(codes.map((c) => room(env, c).setLink(who.id, link).catch(() => false)));
  return json({ sent: codes.filter((_, i) => sent[i]) });
}

/** The owner's own connection to a screen: the editor uses it like a phone, from anywhere. */
async function liveSocket(req: Request, env: AccountEnv, code: string) {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('Expected a WebSocket', 426);
  if (!sameOrigin(req)) return fail('Forbidden', 403);
  if (!CODE.test(code)) return refuse('That isn’t a screen.');
  const who = await current(req, env);
  if (!who) return refuse('Sign in to Air Clock to change your screens.');
  if (!who.plus) return refuse(`${PLUS}.`);
  if (!(await who.stub.screenRows()).some((r) => r.code === code)) return refuse('That screen isn’t in your My screens.');
  const headers = new Headers(req.headers);
  headers.set(OWNER_HEADER, who.id);
  return room(env, code).fetch(new Request('https://room/?as=owner', { headers }));
}
