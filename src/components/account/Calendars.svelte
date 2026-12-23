<!--
  Your calendars, on the Account page: calendar addresses and connected Google
  accounts, kept with the account and shown by Events widgets set to Your
  calendars. Talks to /api/calendars (worker/calendars.ts).
-->
<script lang="ts">
  type Calendar = { id: string; kind: 'ics' | 'google'; name: string; color: string | null; from: string; conn: string | null };
  type Connection = { sub: string; email: string; broken: boolean };
  type Choice = { id: string; name: string; color: string | null; primary: boolean; on: boolean };

  let { google }: { google: boolean } = $props();

  let calendars = $state<Calendar[] | null>(null);
  let connections = $state<Connection[]>([]);
  let max = $state(20);
  let problem = $state('');
  let busy = $state(false);
  let address = $state('');

  // The Google account whose calendars are being chosen, and its list.
  let choosing = $state<string | null>(null);
  let choices = $state<Choice[] | null>(null);

  async function load() {
    try {
      const res = await fetch('/api/calendars', { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `Air Clock answered ${res.status}`);
      calendars = j.calendars;
      connections = j.google;
      max = j.max;
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
      calendars ??= [];
    }
  }
  void load();

  async function api(path: string, body: unknown) {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error ?? `Air Clock answered ${res.status}`);
    return j;
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    problem = '';
    try {
      await action();
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
    busy = false;
  }

  const addAddress = (e: SubmitEvent) => {
    e.preventDefault();
    void run(async () => {
      await api('/api/calendars/ics/add', { url: address });
      address = '';
      await load();
    });
  };

  const remove = (id: string) =>
    run(async () => {
      await api('/api/calendars/remove', { id });
      await load();
    });

  const choose = (sub: string) =>
    run(async () => {
      choosing = sub;
      choices = null;
      const res = await fetch(`/api/calendars/google/list?sub=${encodeURIComponent(sub)}`, { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) {
        choosing = null;
        throw new Error(j.error ?? `Air Clock answered ${res.status}`);
      }
      choices = j.calendars;
    });

  const saveChoice = (e: SubmitEvent) => {
    e.preventDefault();
    void run(async () => {
      await api('/api/calendars/google/choose', { sub: choosing, ids: choices!.filter((c) => c.on).map((c) => c.id) });
      choosing = null;
      choices = null;
      await load();
    });
  };

  const disconnect = (sub: string) =>
    run(async () => {
      await api('/api/calendars/google/remove', { sub });
      if (choosing === sub) choosing = null;
      await load();
    });

  const full = $derived((calendars?.length ?? 0) >= max);
</script>

<section aria-labelledby="calendars-h">
  <h2 id="calendars-h">Your calendars</h2>
  <p class="hint">
    Show them on a clock with an Events widget set to <strong>Your calendars</strong>, on a screen signed in to this
    account. Their addresses stay with your account, never in a clock’s link.
  </p>
  {#if problem}<p class="problem" role="alert">{problem}</p>{/if}

  {#if !calendars}
    <p class="hint">Loading…</p>
  {:else}
    {#if calendars.length}
      <ul class="list">
        {#each calendars as c (c.id)}
          <li>
            <span class="what">
              <strong><span class="dot" style:background={c.color ?? 'var(--muted)'}></span>{c.name}</strong>
              <span class="sub">{c.kind === 'google' ? `Google Calendar · ${c.from}` : `Calendar address · ${c.from}`}</span>
            </span>
            {#if c.kind === 'ics'}
              <button type="button" class="quiet" disabled={busy} onclick={() => remove(c.id)} aria-label="Remove {c.name}">Remove</button>
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="hint">No calendars yet.</p>
    {/if}

    {#if connections.length}
      <h3>Google accounts</h3>
      <ul class="list">
        {#each connections as g (g.sub)}
          <li class="conn">
            <span class="what">
              <strong>{g.email}</strong>
              {#if g.broken}<span class="sub">Google stopped letting Air Clock read these calendars. Connect again to mend it.</span>{/if}
            </span>
            <span class="acts">
              {#if !g.broken}
                <button type="button" class="quiet" disabled={busy} onclick={() => choose(g.sub)} aria-expanded={choosing === g.sub}>Choose calendars</button>
              {/if}
              <button type="button" class="quiet" disabled={busy} onclick={() => disconnect(g.sub)} aria-label="Disconnect Google Calendar for {g.email}">Disconnect</button>
            </span>
          </li>
          {#if choosing === g.sub}
            <li class="chooser">
              {#if !choices}
                <p class="hint">Asking Google…</p>
              {:else}
                <form onsubmit={saveChoice}>
                  <fieldset>
                    <legend>Show these calendars from {g.email}</legend>
                    {#each choices as c (c.id)}
                      <label>
                        <input type="checkbox" bind:checked={c.on} />
                        <span class="dot" style:background={c.color ?? 'var(--muted)'}></span>
                        {c.name}{c.primary ? ' (main)' : ''}
                      </label>
                    {/each}
                  </fieldset>
                  <div class="ways">
                    <button class="primary" type="submit" disabled={busy}>Save</button>
                    <button type="button" disabled={busy} onclick={() => ((choosing = null), (choices = null))}>Cancel</button>
                  </div>
                </form>
              {/if}
            </li>
          {/if}
        {/each}
      </ul>
    {/if}

    <div class="ways">
      {#if google}
        <form method="post" action="/api/calendars/google/start">
          <button type="submit" disabled={busy || full}>{connections.length ? 'Connect another Google account' : 'Connect Google Calendar'}</button>
        </form>
      {/if}
    </div>

    <form class="address" onsubmit={addAddress}>
      <label for="cal-address">Add a calendar address (.ics or webcal://)</label>
      <div class="row">
        <input id="cal-address" type="url" inputmode="url" autocomplete="off" required placeholder="https://…/basic.ics" bind:value={address} disabled={full} />
        <button type="submit" disabled={busy || full || !address.trim()}>Add</button>
      </div>
      <p class="hint">
        {full ? `That’s the most an account keeps (${max}).` : 'iCloud, Outlook and most calendar apps can share one. Air Clock checks it’s a calendar before keeping it.'}
      </p>
    </form>
  {/if}
</section>

<style>
  section { margin-top: 36px; }
  h2 { font-size: 20px; font-weight: 600; margin: 0 0 8px; }
  h3 { font-size: 16px; font-weight: 600; margin: 24px 0 8px; }
  button, input { font: inherit; color: inherit; }
  button { padding: 8px 16px; border-radius: 8px; border: 1px solid var(--faint); background: transparent; cursor: pointer; }
  button:hover:not(:disabled) { background: color-mix(in srgb, var(--ink) 6%, transparent); }
  button.primary { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  button.quiet { border-color: transparent; color: var(--muted); }
  button:disabled { opacity: 0.5; cursor: default; }
  .hint { color: var(--muted); font-size: 14px; margin: 4px 0 0; }
  .problem { padding: 10px 12px; border-radius: 8px; box-shadow: inset 3px 0 0 var(--muted); background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .list { list-style: none; margin: 12px 0 0; padding: 0; border-top: 1px solid var(--faint); }
  .list li { display: flex; align-items: center; gap: 12px; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid var(--faint); }
  .list li.chooser { display: block; }
  .what { display: grid; min-width: 0; }
  .what strong { display: flex; align-items: center; gap: 8px; overflow-wrap: anywhere; }
  .sub { color: var(--muted); font-size: 14px; overflow-wrap: anywhere; }
  .acts { display: flex; flex-wrap: wrap; justify-content: flex-end; }
  .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; display: inline-block; }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 8px; }
  legend { font-weight: 600; margin-bottom: 8px; padding: 0; }
  fieldset label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
  .ways { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin: 16px 0; }
  .ways form { display: contents; }
  .address { display: grid; gap: 6px; margin-top: 8px; }
  .address label { font-weight: 600; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .row input { flex: 1 1 220px; min-width: 0; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--faint); background: transparent; }
</style>
