// The airclock.net Worker. The site itself is static files that Cloudflare serves
// without running this code; only /api/* reaches it (see run_worker_first in
// wrangler.jsonc). Two jobs:
//
//   /api/pair/CODE  A phone edits a wall screen. Both open a WebSocket to the same
//                   room, a Durable Object, which passes the design link between them.
//   /api/ics?url=   Fetches a calendar file for the Events widget. Browsers can't
//                   read most calendar feeds themselves (no CORS headers), so this
//                   fetches it, checks it is a calendar, and caches it for 5 minutes.
//                   The clock reads the file on the device: parsing a big calendar
//                   takes longer than a free Worker may spend on one request.

import { DurableObject } from 'cloudflare:workers';
import { calendarUrl } from './urls';

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<Room>;
  /** '1' lets /api/ics fetch localhost and private addresses: only for local tests. */
  ALLOW_PRIVATE?: string;
}

/** Pairing codes: 8 characters of Crockford base 32 (no I, L, O or U). */
export const CODE = /^[0-9A-HJKMNP-TV-Z]{8}$/;

const ICS_MAX = 5 * 1024 * 1024;
const ICS_TTL = 300;

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const pair = url.pathname.match(/^\/api\/pair\/([^/]+)$/);
    if (pair) return room(req, env, pair[1].toUpperCase());
    if (url.pathname === '/api/ics') return ics(req, env, ctx, url);
    if (url.pathname.startsWith('/api/')) return text('Not found', 404);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;

function text(body: string, status = 200, headers: Record<string, string> = {}) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

async function room(req: Request, env: Env, code: string) {
  if (!CODE.test(code)) return text('Bad pairing code', 400);
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return text('Expected a WebSocket', 426);
  const origin = req.headers.get('origin');
  if (origin && !sameSite(origin, req.url)) return text('Forbidden', 403);
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
}

function sameSite(origin: string, url: string) {
  try {
    const a = new URL(origin);
    const b = new URL(url);
    return a.host === b.host || a.hostname === 'localhost' || a.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- calendars

async function ics(req: Request, env: Env, ctx: ExecutionContext, url: URL) {
  if (req.method !== 'GET') return text('Method not allowed', 405);
  const target = calendarUrl(url.searchParams.get('url') ?? '', env.ALLOW_PRIVATE === '1');
  if (typeof target === 'string') return text(target, 400);

  // The cache is keyed by the calendar's address, not by this request.
  const key = new Request(`https://ics.cache/${encodeURIComponent(target.href)}`);
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(key);
  if (hit) return hit;

  let res: Response;
  try {
    res = await fetch(target.href, {
      headers: { accept: 'text/calendar, text/plain;q=0.9, */*;q=0.1', 'user-agent': 'AirClock/2 (+https://airclock.net)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return text('Couldn’t reach that calendar', 502);
  }
  if (!res.ok) return text(`The calendar answered ${res.status}`, 502);
  if (Number(res.headers.get('content-length') ?? 0) > ICS_MAX) return text('That calendar is too big', 413);

  const body = await readCapped(res, ICS_MAX);
  if (body === null) return text('That calendar is too big', 413);
  if (!/^\s*BEGIN:VCALENDAR/i.test(body.slice(0, 512).replace(/^\uFEFF/, ''))) {
    return text('That address isn’t a calendar file (.ics)', 422);
  }

  // text/plain rather than text/calendar: Cloudflare compresses it on the way out.
  const out = new Response(body, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': `public, max-age=${ICS_TTL}`,
      'x-content-type-options': 'nosniff',
    },
  });
  ctx.waitUntil(cache.put(key, out.clone()));
  return out;
}

async function readCapped(res: Response, max: number): Promise<string | null> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.byteLength;
  }
  return new TextDecoder().decode(all);
}

// ---------------------------------------------------------------- pairing

type Role = 'screen' | 'remote';
type Message = { t: 'design'; link: string } | { t: string };

const LINK_MAX = 64 * 1024;
const IDLE = 30 * 24 * 3600_000;

/**
 * One pairing room. The screen and any phones hold a WebSocket each; the room keeps
 * the latest design link so a phone that joins (or a screen that reloads) catches up.
 * Hibernation keeps it free while nobody is talking: the sockets stay open but the
 * object sleeps between messages.
 */
export class Room extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  async fetch(req: Request): Promise<Response> {
    const role: Role = new URL(req.url).searchParams.get('as') === 'screen' ? 'screen' : 'remote';
    if (this.ctx.getWebSockets().length >= 12) return text('This screen has too many phones connected', 429);
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [role]);

    // Welcome: the room's latest design, and whether a screen has ever joined (a phone
    // that typed a wrong code finds an empty room). Each side then decides whether its
    // own design or the room's is newer (components/pair/Pair.svelte).
    if (role === 'screen') await this.ctx.storage.put('screen', true);
    const link = (await this.ctx.storage.get<string>('link')) ?? null;
    const known = role === 'screen' || !!(await this.ctx.storage.get('screen'));
    server.send(JSON.stringify({ t: 'welcome', link, known }));
    this.peers();
    await this.ctx.storage.setAlarm(Date.now() + IDLE);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > LINK_MAX + 100) return;
    let msg: Message;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.t === 'design' && 'link' in msg && typeof msg.link === 'string' && msg.link.length <= LINK_MAX) {
      const out = JSON.stringify({ t: 'design', link: msg.link });
      await this.ctx.storage.put('link', msg.link);
      for (const other of this.ctx.getWebSockets()) if (other !== ws) send(other, out);
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // already closed
    }
    this.peers(ws);
  }

  async webSocketError(ws: WebSocket) {
    this.peers(ws);
  }

  async alarm() {
    if (this.ctx.getWebSockets().length) await this.ctx.storage.setAlarm(Date.now() + IDLE);
    else await this.ctx.storage.deleteAll();
  }

  /** Tells everyone how many screens and phones are in the room. */
  private peers(leaving?: WebSocket) {
    const all = this.ctx.getWebSockets().filter((w) => w !== leaving && w.readyState === WebSocket.OPEN);
    const screens = all.filter((w) => this.ctx.getTags(w).includes('screen')).length;
    const msg = JSON.stringify({ t: 'peers', screens, remotes: all.length - screens });
    for (const w of all) send(w, msg);
  }
}

function send(ws: WebSocket, msg: string) {
  try {
    ws.send(msg);
  } catch {
    // closing
  }
}
