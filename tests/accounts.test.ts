import { describe, expect, it } from 'vitest';
import {
  base64url,
  bump,
  cookie,
  deviceLabel,
  fromBase64url,
  newAccountId,
  newCode,
  normalizeEmail,
  pkceChallenge,
  readCookies,
  readIdToken,
  readSession,
  sameOrigin,
  token,
  ACCOUNT_ID,
} from '../worker/auth';

const jwt = (claims: Record<string, unknown>) =>
  [{ alg: 'RS256' }, claims].map((p) => base64url(new TextEncoder().encode(JSON.stringify(p)))).join('.') + '.sig';

describe('base64url', () => {
  it('round-trips every length', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = crypto.getRandomValues(new Uint8Array(n));
      const s = base64url(bytes);
      expect(s).toMatch(/^[A-Za-z0-9_-]*$/);
      expect([...fromBase64url(s)]).toEqual([...bytes]);
    }
  });
  it('matches Node for a known value', () => {
    const bytes = new Uint8Array([251, 255, 191, 0, 1]);
    expect(base64url(bytes)).toBe(Buffer.from(bytes).toString('base64url'));
  });
});

describe('ids, tokens and codes', () => {
  it('makes account ids and session secrets of the expected shape', () => {
    expect(newAccountId()).toMatch(ACCOUNT_ID);
    expect(token()).toHaveLength(43);
    expect(token()).not.toBe(token());
  });
  it('makes six-digit codes, spread over all digits', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const c = newCode();
      expect(c).toMatch(/^\d{6}$/);
      seen.add(c[0]);
    }
    expect(seen.size).toBe(10);
  });
});

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com');
    expect(normalizeEmail('a.b+clock@mail.example.co.uk')).toBe('a.b+clock@mail.example.co.uk');
  });
  it('turns away what can’t be an address', () => {
    for (const bad of ['', 'ada', 'ada@', '@example.com', 'ada@example', 'ada@@example.com', 'a b@example.com', 'ada@-x.com', 'ada@x..com', 42, null, 'x'.repeat(65) + '@example.com']) {
      expect(normalizeEmail(bad)).toBeNull();
    }
  });
});

describe('cookies and sessions', () => {
  it('reads a Cookie header, keeping the first of a name', () => {
    expect(readCookies('a=1; __Host-ac_s=x.y; a=2')).toEqual({ a: '1', '__Host-ac_s': 'x.y' });
    expect(readCookies(null)).toEqual({});
  });
  it('writes __Host- cookies that browsers accept', () => {
    const c = cookie('__Host-ac_s', 'v', 60);
    expect(c).toContain('Path=/');
    expect(c).toContain('Secure');
    expect(c).toContain('HttpOnly');
    expect(c).toContain('SameSite=Lax');
    expect(c).not.toContain('Domain');
    expect(cookie('__Host-ac_s', '', -5)).toContain('Max-Age=0');
  });
  it('reads a session only in its exact shape', () => {
    const id = newAccountId();
    const secret = token();
    expect(readSession(`${id}.${secret}`)).toEqual({ account: id, secret });
    expect(readSession(`${id}.${secret}x`)).toBeNull();
    expect(readSession(`${id}`)).toBeNull();
    expect(readSession(undefined)).toBeNull();
  });
});

describe('sameOrigin', () => {
  const req = (origin?: string) => new Request('https://airclock.net/api/auth/signout', { method: 'POST', headers: origin ? { origin } : {} });
  it('accepts only this site', () => {
    expect(sameOrigin(req('https://airclock.net'))).toBe(true);
    expect(sameOrigin(req('https://evil.example'))).toBe(false);
    expect(sameOrigin(req('http://airclock.net'))).toBe(false);
    expect(sameOrigin(req('https://airclock.net.evil.example'))).toBe(false);
    expect(sameOrigin(req('http://localhost:8787'))).toBe(false);
    expect(sameOrigin(req())).toBe(false);
    expect(sameOrigin(req('null'))).toBe(false);
  });
});

describe('deviceLabel', () => {
  it('names common devices', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('iPhone');
    expect(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36')).toBe('Chrome on Mac');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0')).toBe('Edge on Windows');
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36')).toBe('Chrome on Android');
    expect(deviceLabel('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe('Firefox on Linux');
    expect(deviceLabel(null)).toBe('A device');
  });
});

describe('readIdToken', () => {
  const now = Date.UTC(2026, 11, 23);
  const good = {
    iss: 'https://accounts.google.com',
    aud: 'client-1',
    sub: '1234567890',
    email: 'Ada@Example.com',
    email_verified: true,
    name: 'Ada Lovelace',
    nonce: 'n-1',
    exp: now / 1000 + 3600,
  };
  const expect1 = { aud: 'client-1', nonce: 'n-1', now };
  it('reads a good token', () => {
    expect(readIdToken(jwt(good), expect1)).toEqual({ sub: '1234567890', email: 'ada@example.com', name: 'Ada Lovelace', owned: false });
  });
  it('says whether Google vouches for the address today', () => {
    const owned = (claims: object) => (readIdToken(jwt({ ...good, ...claims }), expect1) as { owned: boolean }).owned;
    expect(owned({ email: 'ada@gmail.com' })).toBe(true);
    expect(owned({ email: 'Ada@GoogleMail.com' })).toBe(true);
    expect(owned({ hd: 'example.com' })).toBe(true);
    expect(owned({ hd: 'Example.COM' })).toBe(true);
    // A Google account made with someone else's address, or a domain that isn't the address's.
    expect(owned({})).toBe(false);
    expect(owned({ hd: 'other.example' })).toBe(false);
    expect(owned({ email: 'ada@notgmail.com' })).toBe(false);
    expect(owned({ email: 'ada@gmail.com.evil.example' })).toBe(false);
  });
  it('turns away tokens that don’t match', () => {
    expect(readIdToken(jwt({ ...good, iss: 'https://evil.example' }), expect1)).toBe('Wrong issuer');
    expect(readIdToken(jwt({ ...good, aud: 'client-2' }), expect1)).toBe('Wrong audience');
    expect(readIdToken(jwt({ ...good, exp: now / 1000 - 3600 }), expect1)).toBe('Expired');
    expect(readIdToken(jwt({ ...good, nonce: 'n-2' }), expect1)).toBe('Wrong nonce');
    expect(readIdToken(jwt({ ...good, email_verified: false }), expect1)).toBe('Email address not verified by Google');
    expect(readIdToken(jwt({ ...good, email: undefined }), expect1)).toBe('No email address');
    expect(readIdToken(jwt({ ...good, sub: '' }), expect1)).toBe('No subject');
    expect(readIdToken('not.a', expect1)).toBe('Not an ID token');
  });
  it('accepts a test issuer only when asked', () => {
    const t = jwt({ ...good, iss: 'http://127.0.0.1:9999' });
    expect(readIdToken(t, expect1)).toBe('Wrong issuer');
    expect(readIdToken(t, { ...expect1, issuers: ['http://127.0.0.1:9999'] })).toMatchObject({ sub: '1234567890' });
  });
});

describe('pkceChallenge', () => {
  it('matches the example in RFC 7636', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
});

describe('bump', () => {
  it('counts within a window and starts again after it', () => {
    let s = null as { start: number; n: number } | null;
    const oks: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const r = bump(s, 1000 + i, 100, 3);
      s = r.next;
      oks.push(r.ok);
    }
    expect(oks).toEqual([true, true, true, false]);
    expect(bump(s, 1100, 100, 3)).toEqual({ next: { start: 1100, n: 1 }, ok: true });
  });
});
