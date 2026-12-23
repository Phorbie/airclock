import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { keyIsLive, parseSignature, plusEmails, plusSession, readEvent, signatureFor, verifyStripe } from '../worker/plus-shape';

const SECRET = 'whsec_test_secret';
const ACCOUNT = 'AbCdEfGhIjKlMnOpQrStUv';
const NOW = 1_766_500_000;

/** What Stripe's own libraries compute: HMAC-SHA256 of "t.body" keyed by the whole secret. */
const theirs = (raw: string, t: number, secret = SECRET) => createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');

const session = (o: Record<string, unknown> = {}) => ({
  id: 'cs_test_a1B2c3D4e5F6g7H8',
  object: 'checkout.session',
  mode: 'payment',
  status: 'complete',
  payment_status: 'paid',
  client_reference_id: ACCOUNT,
  metadata: { plus: '1', account: ACCOUNT },
  payment_intent: 'pi_123',
  amount_total: 1900,
  currency: 'usd',
  created: NOW,
  livemode: false,
  ...o,
});
const event = (type: string, object: unknown) => ({ id: 'evt_1', type, livemode: false, data: { object } });

describe('Stripe webhook signatures', () => {
  it('match what Stripe’s libraries compute', async () => {
    const raw = '{"id":"evt_1"}';
    expect(await signatureFor(raw, NOW, SECRET)).toBe(theirs(raw, NOW));
  });

  it('are accepted when signed with the secret, recently', async () => {
    const raw = JSON.stringify(event('checkout.session.completed', session()));
    const header = `t=${NOW},v1=${theirs(raw, NOW)},v0=${'0'.repeat(64)}`;
    expect(await verifyStripe(raw, header, SECRET, NOW + 10)).toBe(true);
    // Stripe sends one v1 per secret while a secret is being rolled.
    expect(await verifyStripe(raw, `t=${NOW},v1=${'a'.repeat(64)},v1=${theirs(raw, NOW)}`, SECRET, NOW)).toBe(true);
  });

  it('are refused when changed, old, unsigned or signed with another secret', async () => {
    const raw = '{"id":"evt_1"}';
    const good = `t=${NOW},v1=${theirs(raw, NOW)}`;
    expect(await verifyStripe(raw + ' ', good, SECRET, NOW)).toBe(false);
    expect(await verifyStripe(raw, good, SECRET, NOW + 301)).toBe(false);
    expect(await verifyStripe(raw, good, SECRET, NOW - 301)).toBe(false);
    expect(await verifyStripe(raw, null, SECRET, NOW)).toBe(false);
    expect(await verifyStripe(raw, `t=${NOW},v1=${theirs(raw, NOW, 'whsec_other')}`, SECRET, NOW)).toBe(false);
    expect(await verifyStripe(raw, good, '', NOW)).toBe(false);
  });

  it('are read from the header, ignoring what isn’t a v1', () => {
    expect(parseSignature(`t=${NOW},v1=${'b'.repeat(64)},v0=${'c'.repeat(64)},x=1`)).toEqual({ t: NOW, v1: ['b'.repeat(64)] });
    expect(parseSignature(`v1=${'b'.repeat(64)}`)).toBeNull();
    expect(parseSignature(`t=${NOW},v1=nothex`)).toBeNull();
    expect(parseSignature('')).toBeNull();
  });
});

describe('Plus events', () => {
  it('a paid Plus checkout gives that account Plus', () => {
    const c = readEvent(event('checkout.session.completed', session()), 0);
    expect(c).toEqual({
      kind: 'paid',
      account: ACCOUNT,
      purchase: { session: 'cs_test_a1B2c3D4e5F6g7H8', payment: 'pi_123', amount: 1900, currency: 'usd', at: NOW * 1000, live: false },
    });
  });

  it('so does one paid later, or free with a full discount', () => {
    expect(readEvent(event('checkout.session.async_payment_succeeded', session()), 0).kind).toBe('paid');
    expect(readEvent(event('checkout.session.completed', session({ payment_status: 'no_payment_required', payment_intent: null })), 0)).toMatchObject({
      kind: 'paid',
      purchase: { payment: null },
    });
  });

  it('a checkout not yet paid, or not for Plus, gives nothing', () => {
    const no = [
      session({ payment_status: 'unpaid' }),
      session({ status: 'open' }),
      session({ mode: 'subscription' }),
      // The Support Air Clock link sells on the same Stripe account.
      session({ client_reference_id: null, metadata: {} }),
      session({ metadata: { plus: '1', account: 'SomeoneElseEntirely123' } }),
      session({ client_reference_id: 'not an account' }),
      session({ id: 'not-a-session' }),
    ];
    for (const s of no) expect(readEvent(event('checkout.session.completed', s), 0)).toEqual({ kind: 'ignore' });
  });

  it('a full refund or a lost dispute ends it; a partial refund or a won dispute doesn’t', () => {
    expect(readEvent(event('charge.refunded', { object: 'charge', refunded: true, payment_intent: 'pi_123' }), 0)).toEqual({ kind: 'refunded', payment: 'pi_123' });
    expect(readEvent(event('charge.refunded', { object: 'charge', refunded: false, payment_intent: 'pi_123' }), 0)).toEqual({ kind: 'ignore' });
    expect(readEvent(event('charge.dispute.closed', { object: 'dispute', status: 'lost', payment_intent: 'pi_123' }), 0)).toEqual({ kind: 'lost', payment: 'pi_123' });
    expect(readEvent(event('charge.dispute.closed', { object: 'dispute', status: 'won', payment_intent: 'pi_123' }), 0)).toEqual({ kind: 'ignore' });
    expect(readEvent(event('charge.refunded', { refunded: true, payment_intent: { id: 'pi_9' } }), 0)).toEqual({ kind: 'refunded', payment: 'pi_9' });
  });

  it('anything else is ignored', () => {
    expect(readEvent(event('customer.created', {}), 0)).toEqual({ kind: 'ignore' });
    expect(readEvent(null, 0)).toEqual({ kind: 'ignore' });
    expect(readEvent({ type: 'charge.refunded' }, 0)).toEqual({ kind: 'ignore' });
  });

  it('a session read back from Stripe is checked the same way', () => {
    expect(plusSession(session({ livemode: true }), 0)?.purchase.live).toBe(true);
    expect(plusSession(session({ payment_status: 'unpaid' }), 0)).toBeNull();
  });
});

describe('keys and gifts', () => {
  it('tells a live key from a test key', () => {
    expect(keyIsLive('sk_live_x')).toBe(true);
    expect(keyIsLive('rk_live_x')).toBe(true);
    expect(keyIsLive('sk_test_x')).toBe(false);
    expect(keyIsLive('rk_test_x')).toBe(false);
    expect(keyIsLive(undefined)).toBe(false);
  });

  it('reads PLUS_EMAILS as lowercase addresses', () => {
    expect([...plusEmails(' Ada@Example.com, bea@example.com\ncy@example.com ,,nope')]).toEqual(['ada@example.com', 'bea@example.com', 'cy@example.com']);
    expect(plusEmails(undefined).size).toBe(0);
  });
});
