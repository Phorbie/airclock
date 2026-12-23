// Buying Air Clock Plus: $19 once, through Stripe Checkout with Managed Payments
// (Stripe is the seller of record: it charges and files sales tax and VAT, and
// handles fraud, disputes and receipts). Off with accounts, and until the Stripe
// secrets are set.
//
//   POST /api/plus/checkout  A signed-in account starts a Checkout Session and is
//                            sent to Stripe. The Price is found by its lookup key.
//   POST /api/plus/confirm   Back from Stripe, the Account page asks for the
//                            session, so Plus is on before the webhook arrives.
//   POST /api/stripe/webhook Stripe says a Plus purchase was paid, refunded in
//                            full, or lost to a dispute. Signed with
//                            STRIPE_WEBHOOK_SECRET; anything unsigned is refused.
//
// Both ways in grant Plus by the Checkout Session's id, so doing it twice is the
// same as once. The pure parts are in plus-shape.ts.

import { sameOrigin } from './auth';
import { account, body, current, directory, fail, json, type AccountEnv } from './accounts';
import { readCapped } from './feeds';
import { PLUS_LOOKUP, SESSION_ID, STRIPE_VERSION, keyIsLive, plusSession, readEvent, verifyStripe, type Purchase } from './plus-shape';

/** Without this, buying Plus is closed. */
const selling = (env: AccountEnv) => env.ACCOUNTS === 'on' && !!env.STRIPE_SECRET_KEY && !!env.STRIPE_WEBHOOK_SECRET;
const CLOSED = 'Air Clock Plus isn’t on sale yet';

export async function plus(req: Request, env: AccountEnv, url: URL): Promise<Response> {
  if (!selling(env)) return fail(CLOSED, 404);
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  if (url.pathname === '/api/stripe/webhook') return webhook(req, env);
  if (!sameOrigin(req)) return fail('Forbidden', 403);
  const who = await current(req, env);
  if (!who) return fail('Sign in first', 401);
  if (url.pathname === '/api/plus/checkout') return checkout(who, env, url);
  if (url.pathname === '/api/plus/confirm') return confirm(req, who, env);
  return fail('Not found', 404);
}

type Who = NonNullable<Awaited<ReturnType<typeof current>>>;

// ---------------------------------------------------------------- Stripe's API

class StripeError extends Error {}

async function stripe<T>(env: AccountEnv, path: string, form?: URLSearchParams): Promise<T> {
  const base = env.ALLOW_PRIVATE === '1' && env.STRIPE_BASE ? env.STRIPE_BASE.replace(/\/$/, '') : 'https://api.stripe.com';
  const headers: Record<string, string> = { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'stripe-version': STRIPE_VERSION };
  if (form) headers['content-type'] = 'application/x-www-form-urlencoded';
  let res: Response;
  try {
    res = await fetch(base + path, { method: form ? 'POST' : 'GET', headers, body: form?.toString(), signal: AbortSignal.timeout(15_000) });
  } catch (e) {
    console.error('stripe unreachable', path, e instanceof Error ? e.message : e);
    throw new StripeError('Couldn’t reach Stripe. Try again in a minute.');
  }
  const j = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!res.ok || !j) {
    console.error('stripe said no', path, res.status, j?.error?.message ?? '');
    throw new StripeError('Stripe didn’t take that. Try again in a minute.');
  }
  return j;
}

/** The Plus Price's id, found by its lookup key and kept for ten minutes. */
let price: { id: string; key: string; until: number } | null = null;
async function plusPrice(env: AccountEnv): Promise<string | null> {
  const key = env.STRIPE_SECRET_KEY ?? '';
  if (price && price.key === key && price.until > Date.now()) return price.id;
  const q = new URLSearchParams({ 'lookup_keys[]': PLUS_LOOKUP, active: 'true', limit: '1' });
  const r = await stripe<{ data?: { id?: string }[] }>(env, `/v1/prices?${q}`);
  const id = r.data?.[0]?.id;
  if (!id) return null;
  price = { id, key, until: Date.now() + 600_000 };
  return id;
}

// ---------------------------------------------------------------- buying

async function checkout(who: Who, env: AccountEnv, url: URL) {
  if (who.plus) return fail('You already have Plus', 409);
  try {
    const priceId = await plusPrice(env);
    if (!priceId) return fail(CLOSED, 503);
    const { email } = await who.stub.summary();
    const f = new URLSearchParams({
      mode: 'payment',
      'managed_payments[enabled]': 'true',
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      client_reference_id: who.id,
      'metadata[plus]': '1',
      'metadata[account]': who.id,
      'payment_intent_data[metadata][plus]': '1',
      'payment_intent_data[metadata][account]': who.id,
      success_url: `${url.origin}/account?bought={CHECKOUT_SESSION_ID}`,
      cancel_url: `${url.origin}/account?plus=cancelled`,
    });
    if (email) f.set('customer_email', email);
    const s = await stripe<{ url?: string }>(env, '/v1/checkout/sessions', f);
    if (!s.url) return fail('Stripe didn’t take that. Try again in a minute.', 502);
    return json({ url: s.url });
  } catch (e) {
    if (e instanceof StripeError) return fail(e.message, 502);
    throw e;
  }
}

/** Back from Stripe: if that session paid for this account's Plus, it has Plus now. */
async function confirm(req: Request, who: Who, env: AccountEnv) {
  const b = await body<{ session?: unknown }>(req);
  const id = typeof b?.session === 'string' ? b.session : '';
  if (!SESSION_ID.test(id)) return fail('That isn’t a checkout', 400);
  if (!who.plus) {
    let s: unknown;
    try {
      s = await stripe(env, `/v1/checkout/sessions/${id}`);
    } catch (e) {
      if (e instanceof StripeError) return fail(e.message, 502);
      throw e;
    }
    const p = plusSession(s, Date.now());
    if (p && p.account === who.id && p.purchase.live === keyIsLive(env.STRIPE_SECRET_KEY)) await grant(env, p.account, p.purchase);
  }
  return json({ plus: (await who.stub.summary()).plus });
}

async function grant(env: AccountEnv, id: string, p: Purchase) {
  if (p.payment) await directory(env).notePayment(p.payment, id);
  return account(env, id).buy(p);
}

// ---------------------------------------------------------------- Stripe's webhook

async function webhook(req: Request, env: AccountEnv) {
  const raw = await readCapped(req, 512_000);
  if (raw === null) return fail('Too big', 413);
  const ok = await verifyStripe(raw, req.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET ?? '', Math.floor(Date.now() / 1000));
  if (!ok) return fail('Bad signature', 400);
  let e: { livemode?: unknown };
  try {
    e = JSON.parse(raw);
  } catch {
    return fail('Not JSON', 400);
  }
  // A sandbox's events while the live key is in, or the other way round: not for us.
  if (typeof e.livemode === 'boolean' && e.livemode !== keyIsLive(env.STRIPE_SECRET_KEY)) return json({ ignored: true });
  const c = readEvent(e, Date.now());
  // A failure here answers 500, and Stripe sends the event again later.
  if (c.kind === 'paid') {
    if (!(await grant(env, c.account, c.purchase))) console.error('plus bought for an account that is gone');
  } else if (c.kind === 'refunded' || c.kind === 'lost') {
    const id = await directory(env).accountForPayment(c.payment);
    if (id) await account(env, id).endPurchase(c.payment, c.kind);
  }
  return json({ received: true });
}
