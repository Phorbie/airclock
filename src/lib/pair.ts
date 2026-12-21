/**
 * Pairing: edit a wall screen from a phone. The screen and the phone each hold a
 * WebSocket to the same room on the Worker (worker/index.ts), named by an 8
 * character code, and the room passes design links between them. Loaded only on a
 * paired screen and on the phone.
 */

/** Crockford base 32: no I, L, O or U, so a code read off a TV can't be misread. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE = /^[0-9A-HJKMNP-TV-Z]{8}$/;

export function newCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ALPHABET[b & 31]).join('');
}

/** A code as typed: any case, with dashes or spaces, I or L for 1 and O for 0. */
export function readCode(typed: string): string | null {
  const c = typed.toUpperCase().replace(/[\s-]+/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  return CODE.test(c) ? c : null;
}

export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

export const remoteUrl = (code: string) => `${location.origin}/?remote=${code}`;

export type Status = 'connecting' | 'open' | 'offline';
export interface Peers {
  screens: number;
  remotes: number;
}
export interface Handlers {
  welcome(link: string | null, known: boolean): void;
  design(link: string): void;
  peers(p: Peers): void;
  status(s: Status): void;
}
export interface Connection {
  send(link: string): boolean;
  close(): void;
}

const PING = 25_000;
const DEAD = 10_000;

/** Opens the room and keeps it open: reconnects with backoff, and when the device wakes or comes back online. */
export function connect(code: string, role: 'screen' | 'remote', on: Handlers): Connection {
  let ws: WebSocket | null = null;
  let closed = false;
  let tries = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let dead: ReturnType<typeof setTimeout> | undefined;

  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/pair/${code}${role === 'screen' ? '?as=screen' : ''}`;

  function open() {
    clearTimeout(retry);
    if (closed || (ws && ws.readyState <= 1)) return;
    on.status('connecting');
    const sock = (ws = new WebSocket(url));
    sock.onopen = () => {
      tries = 0;
      on.status('open');
      clearInterval(ping);
      ping = setInterval(() => {
        if (sock.readyState !== 1) return;
        sock.send('{"t":"ping"}');
        // Any answer clears this; silence means the connection died without closing.
        clearTimeout(dead);
        dead = setTimeout(() => sock.close(), DEAD);
      }, PING);
    };
    sock.onmessage = (e) => {
      clearTimeout(dead);
      let m: { t?: string; link?: unknown; known?: unknown; screens?: unknown; remotes?: unknown };
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (m.t === 'welcome') on.welcome(typeof m.link === 'string' ? m.link : null, !!m.known);
      else if (m.t === 'design' && typeof m.link === 'string') on.design(m.link);
      else if (m.t === 'peers') on.peers({ screens: Number(m.screens) || 0, remotes: Number(m.remotes) || 0 });
    };
    sock.onclose = () => {
      clearInterval(ping);
      clearTimeout(dead);
      if (ws !== sock) return;
      ws = null;
      if (closed) return;
      on.status('offline');
      // 1, 2, 4, 8, 16, then every 30 seconds, a little spread out.
      retry = setTimeout(open, Math.min(30_000, 1000 * 2 ** tries++) * (0.8 + Math.random() * 0.4));
    };
  }

  const wake = () => {
    if (document.visibilityState === 'visible' && !ws) {
      tries = 0;
      open();
    }
  };
  addEventListener('online', wake);
  document.addEventListener('visibilitychange', wake);
  open();

  return {
    send(link) {
      if (ws?.readyState !== 1) return false;
      ws.send(JSON.stringify({ t: 'design', link }));
      return true;
    },
    close() {
      closed = true;
      clearTimeout(retry);
      clearInterval(ping);
      clearTimeout(dead);
      removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      ws?.close(1000);
      ws = null;
    },
  };
}

/** Splits a link from toUrl into its query and hash, for fromUrl. */
export function splitLink(link: string): [string, string] {
  const i = link.indexOf('#');
  return i < 0 ? [link, ''] : [link.slice(0, i), link.slice(i)];
}

const KEY = 'ac:pair';

/** This screen's pairing: its code, and the last design it and the room agreed on. */
export function savedPairing(): { code: string; last: string | null } | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return p && typeof p.code === 'string' && CODE.test(p.code) ? { code: p.code, last: typeof p.last === 'string' ? p.last : null } : null;
  } catch {
    return null;
  }
}

export function savePairing(code: string, last: string | null) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, last }));
  } catch {}
}

export function forgetPairing() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
