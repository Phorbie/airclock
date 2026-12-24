// Pairing rooms: a screen and the phones that edit it, named by the screen's
// 8-character code. Each holds a WebSocket to the room, which passes the design
// link between them and keeps the latest, so a phone that joins (or a screen that
// reloads) catches up. Hibernation keeps it free while nobody is talking.
//
// A room on its own is free pairing: anyone with the code edits the screen, and
// the room forgets itself after 30 days unused. A room in someone's My screens
// (screens.ts) has an owner and keeps for good. Its screen holds a key of its own,
// given when it was linked, and only that screen and the owner's account reach
// it: the code no longer does.
//
// A screen that can't hold a WebSocket (Roku) asks over plain HTTP instead
// (poll, through /api/pair/CODE/now): it gets the latest design and how many
// phones are in the room, and counts as a connected screen for a while after.
// It asks every few seconds while a phone is in the room, and rarely otherwise.

import { DurableObject } from 'cloudflare:workers';
import { sha256, token } from './auth';
import { KINDS, LINK_MAX, type Kind } from './codes';

export { CODE } from './codes';

/** Set only by the Worker, for the owner's own connection (screens.ts); stripped from anyone else's. */
export const OWNER_HEADER = 'x-ac-owner';
/** The close code for a connection the room won't take; src/lib/pair.ts reads it. */
export const REFUSED = 4003;


export type Claim = { ok: true; kind: Kind | null } | { ok: false; why: 'unknown' | 'offline' | 'taken' };
export interface RoomState {
  /** A screen has joined, and the room hasn't been stopped. */
  known: boolean;
  owner: string | null;
  /** A screen is connected now. */
  online: boolean;
  /** When a screen last connected or left. */
  seen: number | null;
  kind: Kind | null;
}

type Role = 'screen' | 'remote' | 'owner';
type Message = { t: 'design'; link: string } | { t: 'stop' } | { t: string };

const IDLE = 30 * 24 * 3600_000;
/** A screen that asked over HTTP this recently still counts as connected. */
export const POLL_FRESH = 30_000;
/** How often an asking screen's visit is written down (as seen), at most. */
const POLL_WRITE = 60_000;

const json = (o: unknown) => JSON.stringify(o);
const TAKEN = 'This screen is in someone’s My screens now, so its code no longer changes it.';

export type Poll = { ok: true; link: string | null; remotes: number } | { ok: false; error: string };

export class Room extends DurableObject {
  /** When a screen last asked over HTTP, and when that was last written down. Lost if the room sleeps, which is fine. */
  private polled = 0;
  private pollWritten = 0;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  private get<T>(key: string) {
    return this.ctx.storage.get<T>(key);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const owner = (await this.get<string>('owner')) ?? null;
    const via = req.headers.get(OWNER_HEADER);
    let role: Role;
    if (via) {
      if (via !== owner) return refuse('That screen isn’t in your My screens any more.');
      role = 'owner';
    } else if (url.searchParams.get('as') === 'screen') {
      if (owner && !(await this.keyOk(url.searchParams.get('key')))) return refuse('This screen was taken out of My screens. Pair it again.');
      role = 'screen';
    } else {
      if (owner) return refuse(TAKEN);
      role = 'remote';
    }
    if (this.ctx.getWebSockets().length >= 12) {
      return new Response('This screen has too many phones connected', { status: 429 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    // Phones by code and the owner both count as phones; tags tell them apart.
    this.ctx.acceptWebSocket(server, role === 'screen' ? ['screen'] : ['phone', role]);

    if (role === 'screen') {
      const kind = url.searchParams.get('kind');
      await this.ctx.storage.put({ screen: true, seen: Date.now(), ...(KINDS.includes(kind as Kind) ? { kind } : {}) });
    }
    // Welcome: the latest design, whether a screen has ever joined (a phone that typed
    // a wrong code finds an empty room) and whether it's in someone's My screens. Each
    // side then decides whose design is newer (components/pair/Pair.svelte).
    const link = (await this.get<string>('link')) ?? null;
    const known = role !== 'remote' || !!(await this.get('screen'));
    server.send(json({ t: 'welcome', link, known, linked: !!owner }));
    this.peers();
    if (!owner) await this.ctx.storage.setAlarm(Date.now() + IDLE);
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
      await this.ctx.storage.put('link', msg.link);
      this.broadcast(json({ t: 'design', link: msg.link }), ws);
    } else if (msg.t === 'stop' && this.ctx.getTags(ws).includes('screen')) {
      // Stop pairing on the screen: the room goes, and with it any place in My screens.
      await this.end(ws);
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // already closed
    }
    if (this.ctx.getTags(ws).includes('screen') && (await this.get('screen'))) await this.ctx.storage.put('seen', Date.now());
    this.peers(ws);
  }

  async webSocketError(ws: WebSocket) {
    this.peers(ws);
  }

  async alarm() {
    if (await this.get('owner')) return;
    if (this.ctx.getWebSockets().length) await this.ctx.storage.setAlarm(Date.now() + IDLE);
    else await this.ctx.storage.deleteAll();
  }

  // ---- Screens without WebSockets

  /** A screen asks over HTTP for the latest design (index.ts, /api/pair/CODE/now). */
  async poll(kind: string | null, at = Date.now()): Promise<Poll> {
    if (await this.get('owner')) return { ok: false, error: TAKEN };
    const fresh = at - this.polled < POLL_FRESH;
    this.polled = at;
    if (at - this.pollWritten > POLL_WRITE) {
      this.pollWritten = at;
      await this.ctx.storage.put({ screen: true, seen: at, ...(KINDS.includes(kind as Kind) ? { kind } : {}) });
      await this.ctx.storage.setAlarm(at + IDLE);
    }
    // Phones hear that a screen came; they aren't told when it stops asking, only at their next change.
    if (!fresh) this.peers();
    const link = (await this.get<string>('link')) ?? null;
    return { ok: true, link, remotes: this.ctx.getWebSockets('phone').length };
  }

  // ---- My screens (screens.ts)

  /**
   * Puts the room in an account's My screens. Its screen must be connected, to be
   * given its key; phones that came with the code are let go.
   */
  async claim(owner: string): Promise<Claim> {
    const had = (await this.get<string>('owner')) ?? null;
    if (had && had !== owner) return { ok: false, why: 'taken' };
    if (!(await this.get('screen'))) return { ok: false, why: 'unknown' };
    const kind = (await this.get<Kind>('kind')) ?? null;
    if (had === owner) return { ok: true, kind };
    const screens = this.ctx.getWebSockets('screen');
    if (!screens.length) return { ok: false, why: 'offline' };
    const key = token(24);
    await this.ctx.storage.put({ owner, keyhash: await sha256(`screen:${key}`) });
    await this.ctx.storage.deleteAlarm();
    for (const s of screens) send(s, json({ t: 'linked', key }));
    for (const p of this.ctx.getWebSockets('remote')) {
      send(p, json({ t: 'refused', error: TAKEN }));
      close(p, REFUSED, 'linked');
    }
    this.peers();
    return { ok: true, kind };
  }

  /** Takes the room out of My screens: the screen stops pairing, and the room goes. */
  async release(owner: string): Promise<boolean> {
    if ((await this.get('owner')) !== owner) return false;
    await this.end();
    return true;
  }

  async state(): Promise<RoomState> {
    const got = await this.ctx.storage.get<unknown>(['screen', 'owner', 'seen', 'kind']);
    return {
      known: !!got.get('screen'),
      owner: (got.get('owner') as string) ?? null,
      online: this.ctx.getWebSockets('screen').length > 0 || Date.now() - this.polled < POLL_FRESH,
      seen: (got.get('seen') as number) ?? null,
      kind: (got.get('kind') as Kind) ?? null,
    };
  }

  /** The owner sends a design from My screens: shown now, or when the screen next connects. */
  async setLink(owner: string, link: string): Promise<boolean> {
    if ((await this.get('owner')) !== owner || link.length > LINK_MAX) return false;
    await this.ctx.storage.put('link', link);
    this.broadcast(json({ t: 'design', link }));
    return true;
  }

  // ----

  private async keyOk(key: string | null) {
    const hash = await this.get<string>('keyhash');
    return !!key && !!hash && (await sha256(`screen:${key}`)) === hash;
  }

  /** Everyone is told pairing ended; the room forgets everything. */
  private async end(from?: WebSocket) {
    for (const w of this.ctx.getWebSockets()) {
      if (w === from) continue;
      send(w, json({ t: 'unlinked' }));
      close(w, 1000, 'unlinked');
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  private broadcast(msg: string, except?: WebSocket) {
    for (const w of this.ctx.getWebSockets()) if (w !== except) send(w, msg);
  }

  /** Tells everyone how many screens and phones are in the room. */
  private peers(leaving?: WebSocket) {
    const all = this.ctx.getWebSockets().filter((w) => w !== leaving && w.readyState === WebSocket.OPEN);
    const sockets = all.filter((w) => this.ctx.getTags(w).includes('screen')).length;
    const screens = sockets + (Date.now() - this.polled < POLL_FRESH ? 1 : 0);
    const msg = json({ t: 'peers', screens, remotes: all.length - sockets });
    for (const w of all) send(w, msg);
  }
}

/** A connection the room won't take: accepted only to say why, then closed. */
export function refuse(error: string): Response {
  const { 0: client, 1: server } = new WebSocketPair();
  server.accept();
  server.send(json({ t: 'refused', error }));
  server.close(REFUSED, 'refused');
  return new Response(null, { status: 101, webSocket: client });
}

function send(ws: WebSocket, msg: string) {
  try {
    ws.send(msg);
  } catch {
    // closing
  }
}

function close(ws: WebSocket, code: number, reason: string) {
  try {
    ws.close(code, reason);
  } catch {
    // closed
  }
}
