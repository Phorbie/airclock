// Small, pure pieces of signing in, kept apart from the Durable Objects so the
// unit tests can reach them (tests/accounts.test.ts). Nothing here touches storage.

/** What the Account page is told about the signed-in account (/api/me). */
/** Plus: since it was bought, or given by PLUS_EMAILS (since null); null without it. */
export type Plus = { since: number | null; gift: boolean } | null;

export interface Summary {
  id: string;
  email: string;
  name: string;
  created: number;
  passkeys: { id: string; device: string; synced: boolean; created: number; used: number | null }[];
  google: { sub: string; email: string; added: number }[];
  plus: Plus;
}

export const SESSION_COOKIE = '__Host-ac_s';
/** A sign-in in progress (a passkey challenge, or Google's state): one use, minutes long. */
export const FLOW_COOKIE = '__Host-ac_f';
/** 400 days, the longest a browser keeps a cookie. Each visit pushes it out again. */
export const SESSION_DAYS = 400;
export const FLOW_MINUTES = 10;

/** Sign-in codes: six digits, ten minutes, five tries. */
export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function base64url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
}

export function fromBase64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** A random token: 32 bytes unless asked, as base64url. */
export function token(bytes = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Account ids: 16 random bytes. */
export const newAccountId = () => token(16);
export const ACCOUNT_ID = /^[A-Za-z0-9_-]{22}$/;

export async function sha256(s: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
}

/** Six digits, every one equally likely. */
export function newCode(): string {
  const buf = new Uint32Array(1);
  // 4,294,000,000 is the largest multiple of a million below 2^32: reject above it.
  do crypto.getRandomValues(buf);
  while (buf[0] >= 4_294_000_000);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

/** A code is stored only as this hash, tied to its address. */
export const codeHash = (email: string, code: string) => sha256(`code:${email}:${code}`);

/** Trimmed and lowercased, or null when it can't be an email address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (s.length > 254 || !/^[^\s@<>()[\]\\,;:"]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) return null;
  const [local, domain] = s.split('@');
  if (local.length > 64 || domain.split('.').some((p) => !p || p.length > 63 || p.startsWith('-') || p.endsWith('-'))) return null;
  return s;
}

/** Cookies in a request, by name. */
export function readCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    if (!(name in out)) out[name] = part.slice(i + 1).trim();
  }
  return out;
}

/** A Set-Cookie value. __Host- cookies must be Secure with Path=/ and no Domain. */
export function cookie(name: string, value: string, maxAge: number): string {
  return `${name}=${value}; Path=/; Max-Age=${Math.max(0, Math.floor(maxAge))}; HttpOnly; Secure; SameSite=Lax`;
}

/** The session cookie holds the account id and a secret; the account keeps only the secret's hash. */
export function readSession(value: string | undefined): { account: string; secret: string } | null {
  const m = value?.match(/^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/);
  return m ? { account: m[1], secret: m[2] } : null;
}

/**
 * A browser's request that changes something must come from this site: its
 * Origin is the same scheme, host and port as the request. Blocks other pages
 * from signing someone out or deleting an account behind their back.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(req.url).origin;
  } catch {
    return false;
  }
}

/** A short name for a device, from its user agent: "iPhone", "Chrome on Mac". */
export function deviceLabel(ua: string | null): string {
  const s = ua ?? '';
  const os = /iPhone/.test(s) ? 'iPhone' : /iPad/.test(s) ? 'iPad' : /Android/.test(s) ? 'Android'
    : /Mac OS X|Macintosh/.test(s) ? 'Mac' : /Windows/.test(s) ? 'Windows' : /CrOS/.test(s) ? 'Chromebook'
    : /Linux/.test(s) ? 'Linux' : '';
  if (os === 'iPhone' || os === 'iPad') return os;
  const browser = /Edg\//.test(s) ? 'Edge' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome'
    : /Safari\//.test(s) ? 'Safari' : '';
  return browser && os ? `${browser} on ${os}` : os || browser || 'A device';
}

/** What Air Clock keeps from Google's ID token. */
export interface GoogleUser {
  sub: string;
  email: string;
  name: string;
  /**
   * Whether Google vouches for the address now, not only when the Google account
   * was made: a Gmail address, or one in the Google Workspace domain (hd) that
   * manages it. Only then may it join an account that already has the address.
   */
  owned: boolean;
}

const GMAIL = /@(gmail|googlemail)\.com$/;

/**
 * Reads the ID token from Google's token endpoint and checks its claims. Its
 * signature isn't checked: it came straight from Google over TLS, in answer to
 * this Worker's own request with its client secret, which OpenID Connect allows
 * (Core 3.1.3.7). Returns a reason when something doesn't match.
 */
export function readIdToken(jwt: string, expect: { aud: string; nonce: string; now: number; issuers?: string[] }): GoogleUser | string {
  const parts = jwt.split('.');
  if (parts.length !== 3) return 'Not an ID token';
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(new TextDecoder().decode(fromBase64url(parts[1])));
  } catch {
    return 'Unreadable ID token';
  }
  const issuers = expect.issuers ?? ['https://accounts.google.com', 'accounts.google.com'];
  if (typeof c.iss !== 'string' || !issuers.includes(c.iss)) return 'Wrong issuer';
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(expect.aud)) return 'Wrong audience';
  if (typeof c.exp !== 'number' || c.exp * 1000 < expect.now - 60_000) return 'Expired';
  if (c.nonce !== expect.nonce) return 'Wrong nonce';
  if (typeof c.sub !== 'string' || !c.sub) return 'No subject';
  const email = normalizeEmail(c.email);
  if (!email) return 'No email address';
  if (c.email_verified !== true && c.email_verified !== 'true') return 'Email address not verified by Google';
  const name = typeof c.name === 'string' ? c.name.slice(0, 120) : '';
  const hd = typeof c.hd === 'string' ? c.hd.toLowerCase() : '';
  const owned = GMAIL.test(email) || (!!hd && email.endsWith('@' + hd));
  return { sub: c.sub, email, name, owned };
}

/** PKCE: the challenge Google is told for a secret verifier. */
export async function pkceChallenge(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

/**
 * A fixed-window counter: how many times something happened in the window that
 * holds `now`, after this time. Returns the new state and whether it's allowed.
 */
export function bump(prev: { start: number; n: number } | null, now: number, windowMs: number, max: number) {
  const fresh = !prev || now - prev.start >= windowMs;
  const next = fresh ? { start: now, n: 1 } : { start: prev.start, n: prev.n + 1 };
  return { next, ok: next.n <= max };
}
