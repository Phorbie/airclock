// Air Clock Plus, the pure parts: checking that a webhook came from Stripe, and
// reading what its events mean for an account. The routes are in plus.ts.

/** The Price is found by this lookup key, so the Worker needs no Price id. */
export const PLUS_LOOKUP = 'air-clock-plus';
/** Managed Payments needs this API version or later. */
export const STRIPE_VERSION = '2025-03-31.basil';
/** Seconds a webhook's timestamp may be off by, as Stripe's own libraries allow. */
export const TOLERANCE = 300;
export const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{8,240}$/;
const ACCOUNT = /^[A-Za-z0-9_-]{22}$/;

/** One purchase of Plus, as the account keeps it. */
export interface Purchase {
  session: string;
  payment: string | null;
  amount: number | null;
  currency: string | null;
  at: number;
  live: boolean;
}

/** What a Stripe event means for Plus. */
export type PlusChange =
  | { kind: 'paid'; account: string; purchase: Purchase }
  | { kind: 'refunded' | 'lost'; payment: string }
  | { kind: 'ignore' };

/** A live key sells for real; a test key only in a sandbox. */
export const keyIsLive = (key: string | undefined) => !!key && /^(sk|rk)_live_/.test(key);

/** PLUS_EMAILS: addresses that have Plus without buying it, separated by commas or spaces. */
export const plusEmails = (v: string | undefined) =>
  new Set((v ?? '').split(/[\s,]+/).map((e) => e.trim().toLowerCase()).filter((e) => e.includes('@')));

/** Stripe-Signature: "t=1700000000,v1=hex,v1=hex,v0=…". */
export function parseSignature(header: string | null): { t: number; v1: string[] } | null {
  if (!header || header.length > 2000) return null;
  let t = NaN;
  const v1: string[] = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 't') t = /^\d{1,12}$/.test(v) ? Number(v) : NaN;
    else if (k === 'v1' && /^[0-9a-f]{64}$/.test(v)) v1.push(v);
  }
  return Number.isFinite(t) && v1.length ? { t, v1 } : null;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Same length and same characters, taking the same time whichever differs. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** The signature Stripe would send for this body at this time. */
export async function signatureFor(raw: string, t: number, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${raw}`)));
}

/** Whether a webhook body came from Stripe, signed with this endpoint's secret, recently. */
export async function verifyStripe(raw: string, header: string | null, secret: string, nowSec: number): Promise<boolean> {
  const sig = parseSignature(header);
  if (!sig || !secret || Math.abs(nowSec - sig.t) > TOLERANCE) return false;
  const want = await signatureFor(raw, sig.t, secret);
  return sig.v1.some((v) => same(v, want));
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown) => (typeof x === 'string' && x ? x : null);
/** An id or an expanded object's id. */
const idOf = (x: unknown) => str(x) ?? (isObj(x) ? str(x.id) : null);

/**
 * A Checkout Session that bought Plus for an account, or null: paid (or free with
 * a full discount), and made by Air Clock for Plus, so other sales on the same
 * Stripe account, like the Support Air Clock link, never count.
 */
export function plusSession(s: unknown, now: number): { account: string; purchase: Purchase } | null {
  if (!isObj(s) || s.object !== 'checkout.session' || s.mode !== 'payment' || s.status !== 'complete') return null;
  if (s.payment_status !== 'paid' && s.payment_status !== 'no_payment_required') return null;
  const account = str(s.client_reference_id);
  const meta = isObj(s.metadata) ? s.metadata : {};
  const session = str(s.id);
  if (!account || !ACCOUNT.test(account) || meta.plus !== '1' || meta.account !== account || !session || !SESSION_ID.test(session)) return null;
  return {
    account,
    purchase: {
      session,
      payment: idOf(s.payment_intent),
      amount: typeof s.amount_total === 'number' ? s.amount_total : null,
      currency: str(s.currency),
      at: typeof s.created === 'number' ? s.created * 1000 : now,
      live: s.livemode === true,
    },
  };
}

/** What a webhook event means for Plus. Everything else is ignored. */
export function readEvent(e: unknown, now: number): PlusChange {
  if (!isObj(e) || !isObj(e.data)) return { kind: 'ignore' };
  const o = e.data.object;
  switch (e.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const p = plusSession(o, now);
      return p ? { kind: 'paid', ...p } : { kind: 'ignore' };
    }
    case 'charge.refunded': {
      // Only a full refund ends Plus.
      const payment = isObj(o) ? idOf(o.payment_intent) : null;
      return isObj(o) && o.refunded === true && payment ? { kind: 'refunded', payment } : { kind: 'ignore' };
    }
    case 'charge.dispute.closed': {
      const payment = isObj(o) ? idOf(o.payment_intent) : null;
      return isObj(o) && o.status === 'lost' && payment ? { kind: 'lost', payment } : { kind: 'ignore' };
    }
  }
  return { kind: 'ignore' };
}
