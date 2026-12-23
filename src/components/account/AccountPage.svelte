<!--
  The Account page: sign in with a passkey, Google or a code sent by email; then
  Air Clock Plus (buying it through Stripe, and coming back), what Plus keeps, the
  account's ways to sign in, signing out, and deleting the account. Talks to the
  Worker's /api/auth/*, /api/me (worker/accounts.ts) and /api/plus/* (worker/plus.ts).
-->
<script lang="ts">
  import {
    browserSupportsWebAuthn,
    startAuthentication,
    startRegistration,
    type PublicKeyCredentialCreationOptionsJSON,
    type PublicKeyCredentialRequestOptionsJSON,
  } from '@simplewebauthn/browser';
  import type { Summary } from '../../../worker/auth';
  import Calendars from './Calendars.svelte';
  import { readSaved, syncedAccount } from '../../lib/saved-store';
  import { adopt, detach, forget } from '../../lib/sync';

  type Config = { on: boolean; google: boolean; email: boolean; calendars?: boolean; googleCalendar?: boolean; plus?: boolean };
  type Me = ({ signedIn: true } & Summary) | { signedIn: false };

  let config = $state<Config | null>(null);
  let me = $state<Me | null>(null);
  let problem = $state('');
  let notice = $state('');
  /** How many designs the account keeps, once synced. */
  let designs = $state<number | null>(null);
  let screens = $state<number | null>(null);
  let busy = $state(false);
  /** On the way to Stripe's checkout page. */
  let leaving = $state(false);

  // Email sign-in: the address, then the code.
  let email = $state('');
  let sentTo = $state('');
  let code = $state('');

  let confirmDelete = $state(false);
  const passkeys = browserSupportsWebAuthn();

  const MESSAGES: Record<string, string> = {
    'google-cancelled': 'Google sign-in was cancelled.',
    'google-failed': 'Google sign-in didn’t work. Try again.',
    'google-expired': 'That took too long. Try again.',
    'google-taken': 'That Google account already signs in to another Air Clock account.',
    'calendar-cancelled': 'Connecting Google Calendar was cancelled.',
    'calendar-failed': 'Connecting Google Calendar didn’t work. Try again.',
    'calendar-expired': 'That took too long. Try again.',
    'calendar-scope': 'Google didn’t share your calendars. Connect again, and allow Air Clock to see them.',
    'calendar-off': 'Google Calendar isn’t set up.',
    'google-off': 'Sign in with Google isn’t set up.',
    'google-use-code': 'An Air Clock account already uses that Google account’s address. Sign in with a code sent to it, then add Google here.',
    'signed-out': 'Sign in first.',
    plus: 'Your calendars come with Air Clock Plus.',
    busy: 'Too many tries from here. Wait a few minutes and try again.',
  };

  async function load() {
    try {
      const c = await fetch('/api/auth/config', { cache: 'no-store' });
      config = c.ok ? await c.json() : { on: false, google: false, email: false };
      if (config?.on) me = await (await fetch('/api/me', { cache: 'no-store' })).json();
      // Accounts switched off: designs kept for one stay, as this browser's own.
      else if (c.ok && syncedAccount()) detach();
    } catch {
      problem = 'Couldn’t reach Air Clock. Check the connection and try again.';
      return;
    }
    if (me?.signedIn && bought) await confirmPurchase(me);
    if (me) await keepDesigns(me);
  }

  /** Back from Stripe: Plus is on as soon as Stripe says the payment went through. */
  async function confirmPurchase(m: Me & { signedIn: true }) {
    const session = bought;
    bought = null;
    if (!session || m.plus) return;
    for (let i = 0; i < 8; i++) {
      const res = await fetch('/api/plus/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session }),
      }).catch(() => null);
      const j = await res?.json().catch(() => null);
      if (j?.plus) {
        m.plus = j.plus;
        notice = 'Thank you! Plus is on. Stripe has emailed your receipt.';
        return;
      }
      if (res && !res.ok && res.status !== 502) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    notice = 'Stripe hasn’t confirmed the payment yet. Plus turns on here once it does; reload this page in a minute.';
  }

  /** Signed in with Plus: this browser's designs sync with the account. Signed out: the account's leave it. */
  async function keepDesigns(m: Me) {
    if (!m.signedIn) {
      if (syncedAccount()) forget();
      designs = null;
      return;
    }
    // Without Plus, designs stay this browser's own.
    if (!m.plus) {
      if (syncedAccount()) detach();
      designs = null;
      return;
    }
    void fetch('/api/screens', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (screens = j ? j.screens.length : null))
      .catch(() => {});
    const { joined } = await adopt(m.id);
    designs = readSaved().length;
    if (joined) notice = `${joined === 1 ? 'One design' : `${joined} designs`} saved in this browser ${joined === 1 ? 'is' : 'are'} now in your account.`;
  }

  // Google sends people back here with ?error= or ?added=; say it once, then tidy the address.
  const params = new URLSearchParams(location.search);
  if (params.get('error')) problem = MESSAGES[params.get('error')!] ?? 'Something went wrong. Try again.';
  if (params.get('added') === 'google') notice = 'Google added. You can sign in with it now.';
  if (params.get('added') === 'calendar') notice = 'Google Calendar connected. Your main calendar is in Your calendars; choose more below.';
  if (params.get('plus') === 'cancelled') notice = 'Checkout was cancelled. Nothing was charged.';
  /** The Checkout Session Stripe sent people back from, to confirm once signed in. */
  let bought: string | null = params.get('bought');
  if (location.search) history.replaceState(null, '', location.pathname);
  void load();

  /** Posts JSON to the Worker; throws its error message when it says no. */
  async function api<T = { ok: true }>(path: string, body: unknown = {}): Promise<T> {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(j.error ?? `Air Clock answered ${res.status}`), { status: res.status });
    return j as T;
  }

  /** Runs one action at a time, showing its error if it fails. */
  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    problem = '';
    notice = '';
    try {
      await action();
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
    busy = false;
  }

  /** The browser's passkey prompt was dismissed: not worth an error. */
  const dismissed = (e: unknown) => e instanceof Error && (e.name === 'NotAllowedError' || e.name === 'AbortError');

  const sendCode = (e: SubmitEvent) => {
    e.preventDefault();
    void run(async () => {
      await api('/api/auth/email/start', { email });
      sentTo = email.trim();
      code = '';
    });
  };

  const checkCode = (e: SubmitEvent) => {
    e.preventDefault();
    void run(async () => {
      await api('/api/auth/email/finish', { email: sentTo, code });
      sentTo = '';
      code = '';
      await load();
    });
  };

  const passkeySignIn = () =>
    run(async () => {
      const optionsJSON = await api<PublicKeyCredentialRequestOptionsJSON>('/api/auth/passkey/login/options');
      let response;
      try {
        response = await startAuthentication({ optionsJSON });
      } catch (e) {
        if (dismissed(e)) return;
        throw e;
      }
      try {
        await api('/api/auth/passkey/login', response);
      } catch (e) {
        // A passkey Air Clock no longer knows: tell the device, so it stops offering it.
        if ((e as { status?: number }).status === 404) forgetOnDevice(response.id);
        throw e;
      }
      await load();
    });

  const addPasskey = () =>
    run(async () => {
      const optionsJSON = await api<PublicKeyCredentialCreationOptionsJSON>('/api/auth/passkey/add/options');
      let response;
      try {
        response = await startRegistration({ optionsJSON });
      } catch (e) {
        if (dismissed(e)) return;
        if (e instanceof Error && e.name === 'InvalidStateError') throw new Error('This device already has a passkey for your account.');
        throw e;
      }
      await api('/api/auth/passkey/add', response);
      await load();
      notice = 'Passkey added. Next time, sign in with it.';
    });

  const removePasskey = (id: string) =>
    run(async () => {
      await api('/api/auth/passkey/remove', { id });
      forgetOnDevice(id);
      await load();
    });

  const removeGoogle = (sub: string) =>
    run(async () => {
      await api('/api/auth/google/remove', { sub });
      await load();
    });

  const signOut = (everywhere: boolean) =>
    run(async () => {
      await api('/api/auth/signout', { everywhere });
      forget();
      await load();
      notice = everywhere ? 'Signed out on every device.' : 'Signed out.';
    });

  const buy = () =>
    run(async () => {
      const { url } = await api<{ url: string }>('/api/plus/checkout');
      leaving = true;
      location.assign(url);
    });

  // Back from Stripe with the browser's back button: the page as it was, ready again.
  addEventListener('pageshow', (e) => {
    if (e.persisted) leaving = false;
  });

  const deleteAccount = () =>
    run(async () => {
      await api('/api/account/delete');
      // The account's designs are gone; this browser keeps its copy.
      detach();
      confirmDelete = false;
      await load();
      notice = 'Your account is deleted.';
    });

  function forgetOnDevice(credentialId: string) {
    const pkc = window.PublicKeyCredential as unknown as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> };
    pkc?.signalUnknownCredential?.({ rpId: location.hostname, credentialId }).catch(() => {});
  }

  const day = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const when = (t: number | null) => (t ? day.format(new Date(t)) : '');
</script>

<div class="account" aria-live="polite">
  {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  {#if notice}<p class="note">{notice}</p>{/if}

  {#if !config}
    <p class="say">Loading…</p>
  {:else if !config.on}
    <p class="lead">Accounts are coming soon. Everything on Air Clock works without one.</p>
  {:else if !me}
    <p class="say">Loading…</p>
  {:else if !me.signedIn}
    <p class="lead">An account with Air Clock Plus keeps your designs, screens and calendars in step on every device. Everything else on Air Clock is free and works without one.</p>

    <div class="ways">
      {#if passkeys}
        <button class="primary" type="button" disabled={busy} onclick={passkeySignIn}>Sign in with a passkey</button>
      {/if}
      {#if config.google}
        <form method="post" action="/api/auth/google/start">
          <button type="submit" disabled={busy}>Continue with Google</button>
        </form>
      {/if}
    </div>

    {#if config.email}
      {#if !sentTo}
        <form class="email" onsubmit={sendCode}>
          <label for="email">{passkeys || config.google ? 'Or get a code by email' : 'Get a code by email'}</label>
          <div class="row">
            <input id="email" type="email" autocomplete="email" required placeholder="you@example.com" bind:value={email} />
            <button type="submit" disabled={busy || !email.trim()}>Email me a code</button>
          </div>
        </form>
      {:else}
        <form class="email" onsubmit={checkCode}>
          <label for="code">Enter the code sent to {sentTo}</label>
          <div class="row">
            <input id="code" class="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]*" maxlength="7"
              required placeholder="123456" bind:value={code} />
            <button class="primary" type="submit" disabled={busy || code.replace(/\D/g, '').length !== 6}>Sign in</button>
          </div>
          <p class="hint">
            It can take a minute to arrive.
            <button class="link" type="button" disabled={busy} onclick={() => { sentTo = ''; code = ''; }}>Use a different address</button>
          </p>
        </form>
      {/if}
    {/if}

    <p class="hint fine">No passwords. Signing in keeps one cookie on this device so you stay signed in. <a href="/privacy">Privacy</a></p>
  {:else}
    <p class="lead">Signed in as <strong>{me.email}</strong>.</p>

    {#if passkeys && !me.passkeys.length}
      <div class="offer">
        <p><strong>Sign in faster next time.</strong> A passkey uses Face ID, a fingerprint or this device’s PIN instead of a code.</p>
        <button class="primary" type="button" disabled={busy} onclick={addPasskey}>Add a passkey</button>
      </div>
    {/if}

    <section id="plus" aria-labelledby="plus-h">
      <h2 id="plus-h">Air Clock Plus</h2>
      {#if me.plus}
        <p>{me.plus.since ? `You have Plus, since ${when(me.plus.since)}. Thank you for supporting Air Clock.` : 'Plus is on for this account.'}</p>
      {:else if config.plus}
        <p><strong>$19, once.</strong> Your designs on every browser you sign in on, screens that stay paired and change from anywhere, and your calendars kept with your account instead of in links. No subscription.</p>
        <div class="ways">
          <button class="primary" type="button" disabled={busy || leaving} onclick={buy}>{leaving ? 'Opening checkout…' : 'Get Plus'}</button>
        </div>
        <p class="hint">You pay on Stripe’s checkout page. Stripe adds sales tax or VAT where it applies and emails the receipt.</p>
      {:else}
        <p class="hint">Coming soon, for $19 once: your designs on every browser, screens that stay paired, and your calendars kept with your account.</p>
      {/if}
    </section>

    <section>
      <h2>Ways to sign in</h2>
      <ul class="list">
        <li>
          <span class="what"><strong>Code by email</strong><span class="sub">{me.email}</span></span>
        </li>
        {#each me.passkeys as p (p.id)}
          <li>
            <span class="what">
              <strong>Passkey</strong>
              <span class="sub">Made on {p.device}{p.synced ? ', synced' : ''} · added {when(p.created)}{p.used ? ` · last used ${when(p.used)}` : ''}</span>
            </span>
            <button type="button" class="quiet" disabled={busy} onclick={() => removePasskey(p.id)} aria-label="Remove the passkey made on {p.device}">Remove</button>
          </li>
        {/each}
        {#each me.google as g (g.sub)}
          <li>
            <span class="what"><strong>Google</strong><span class="sub">{g.email}</span></span>
            <button type="button" class="quiet" disabled={busy} onclick={() => removeGoogle(g.sub)} aria-label="Remove Google account {g.email}">Remove</button>
          </li>
        {/each}
      </ul>
      <div class="ways">
        {#if passkeys && me.passkeys.length}
          <button type="button" disabled={busy} onclick={addPasskey}>Add another passkey</button>
        {/if}
        {#if config.google}
          <form method="post" action="/api/auth/google/start?link=1">
            <button type="submit" disabled={busy}>{me.google.length ? 'Add another Google account' : 'Add Google'}</button>
          </form>
        {/if}
      </div>
    </section>

    {#if me.plus}
      <section aria-labelledby="designs-h">
        <h2 id="designs-h">Your designs</h2>
        <p>
          {designs === null ? 'Checking…' : designs === 0 ? 'None saved yet.' : `${designs === 1 ? 'One design' : `${designs} designs`} in your account.`}
          {#if designs}<a href="/presets">See {designs === 1 ? 'it' : 'them'} in the gallery</a>{/if}
        </p>
        <p class="hint">Save a design in Customize and it appears under Your designs on every browser you sign in on.</p>
      </section>

      <section aria-labelledby="screens-h">
        <h2 id="screens-h">My screens</h2>
        <p>
          {screens === null ? 'Checking…' : screens === 0 ? 'None yet.' : `${screens === 1 ? 'One screen' : `${screens} screens`} in your account.`}
          <a href="/screens">{screens ? 'See and change them' : 'Add a screen'}</a>
        </p>
        <p class="hint">Pair a screen from your phone and choose Add to My screens: it stays paired for good, and you can change it from anywhere.</p>
      </section>

      {#if config.calendars}
        <Calendars google={!!config.googleCalendar} />
      {/if}
    {/if}

    <section>
      <h2>Signing out</h2>
      <div class="ways">
        <button type="button" disabled={busy} onclick={() => signOut(false)}>Sign out</button>
        <button type="button" disabled={busy} onclick={() => signOut(true)}>Sign out everywhere</button>
      </div>
      <p class="hint">Signing out takes your designs off this browser; they stay in your account. Sign out everywhere signs out every device signed in to this account, this one too, and the others let go of your designs the next time they open them.</p>
    </section>

    <section>
      <h2>Delete account</h2>
      <p class="hint">Deletes the account and everything it keeps, your designs, calendars and Plus too. This browser keeps a copy of your designs.</p>
      {#if !confirmDelete}
        <div class="ways">
          <button type="button" disabled={busy} onclick={() => (confirmDelete = true)}>Delete my account</button>
        </div>
      {:else}
        <div class="ways">
          <span>Delete it for good?</span>
          <button type="button" class="danger" disabled={busy} onclick={deleteAccount}>Delete for good</button>
          <button type="button" disabled={busy} onclick={() => (confirmDelete = false)}>Keep it</button>
        </div>
      {/if}
    </section>
  {/if}
</div>

<style>
  .account { margin-top: 16px; max-width: 560px; }
  .lead { color: var(--muted); }
  button, input { font: inherit; color: inherit; }
  button {
    padding: 8px 16px; border-radius: 8px; border: 1px solid var(--faint); background: transparent; cursor: pointer;
  }
  button:hover:not(:disabled) { background: color-mix(in srgb, var(--ink) 6%, transparent); }
  button.primary { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--ink) 85%, var(--paper)); }
  button.danger { border-color: currentColor; font-weight: 600; }
  button.quiet { border-color: transparent; color: var(--muted); }
  button.link { border: 0; padding: 0; text-decoration: underline; text-underline-offset: 3px; color: inherit; background: none; }
  button:disabled { opacity: 0.5; cursor: default; }
  .ways { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin: 16px 0; }
  .ways form { display: contents; }
  .email { display: grid; gap: 6px; margin-top: 24px; }
  .email label { font-weight: 600; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .row input { flex: 1 1 220px; min-width: 0; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--faint); background: transparent; }
  .code { font-variant-numeric: tabular-nums; letter-spacing: 0.15em; max-width: 12em; }
  .hint, .say { color: var(--muted); font-size: 14px; margin: 4px 0 0; }
  .fine { margin-top: 32px; }
  .problem { padding: 10px 12px; border-radius: 8px; box-shadow: inset 3px 0 0 var(--muted); background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .note { padding: 10px 12px; border-radius: 8px; background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .offer { padding: 14px 16px; border-radius: 10px; border: 1px solid var(--faint); margin: 20px 0; }
  .offer p { margin: 0 0 12px; }
  section { margin-top: 36px; }
  h2 { font-size: 20px; font-weight: 600; margin: 0 0 8px; }
  .list { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--faint); }
  .list li { display: flex; align-items: center; gap: 12px; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid var(--faint); }
  .what { display: grid; min-width: 0; }
  .sub { color: var(--muted); font-size: 14px; overflow-wrap: anywhere; }
</style>
