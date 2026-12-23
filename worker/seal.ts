// Sealing what an account keeps that would let someone read its calendars: the
// .ics addresses (most are secret links) and Google's tokens. AES-GCM with a key
// from the CALENDAR_KEY secret (32 random bytes, base64), so the stored rows alone
// can't be read. Each sealed value is tied to its account and purpose, so a value
// copied to another row won't open there.

const keys = new Map<string, Promise<CryptoKey>>();

function fromBase64(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.trim().replace(/-/g, '+').replace(/_/g, '/'));
  return new Uint8Array(Array.from(b, (c) => c.charCodeAt(0)));
}
const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Whether the secret is a usable key: 32 bytes of base64. */
export function goodKey(secret: string | undefined): secret is string {
  if (!secret) return false;
  try {
    return fromBase64(secret).length === 32;
  } catch {
    return false;
  }
}

function keyFor(secret: string) {
  let k = keys.get(secret);
  if (!k) {
    k = crypto.subtle.importKey('raw', fromBase64(secret), 'AES-GCM', false, ['encrypt', 'decrypt']);
    keys.set(secret, k);
  }
  return k;
}

/** "v1." then base64url of a 12-byte nonce and the ciphertext. */
export async function seal(secret: string, plain: string, context: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(context) },
    await keyFor(secret),
    new TextEncoder().encode(plain),
  );
  const out = new Uint8Array(12 + ct.byteLength);
  out.set(iv);
  out.set(new Uint8Array(ct), 12);
  return 'v1.' + b64url(out);
}

/** The sealed value, or null if it was sealed with another key or for another place. */
export async function unseal(secret: string, sealed: string, context: string): Promise<string | null> {
  if (!sealed.startsWith('v1.')) return null;
  try {
    const all = fromBase64(sealed.slice(3));
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: all.slice(0, 12), additionalData: new TextEncoder().encode(context) },
      await keyFor(secret),
      all.slice(12),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}
