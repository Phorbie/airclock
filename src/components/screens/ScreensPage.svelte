<!--
  My screens: the screens this account keeps for good. Each shows whether it's
  on, takes a name, opens in the editor from anywhere, and can be taken out. Tick
  several to send them one of Your designs at once. Talks to /api/screens
  (worker/screens.ts); a screen joins from the phone editing it, or by its code here.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { ownerUrl, readCode, showCode } from '../../lib/pair';
  import { listSaved, onSavedChange, syncSaved, type Saved } from '../../lib/saved';

  type Screen = { code: string; name: string; kind: string | null; added: number; paired: boolean; on: boolean; seen: number | null };

  let screens = $state<Screen[] | null>(null);
  let max = $state(20);
  /** Without Plus (refunded), the list shows and screens can be taken out, nothing more. */
  let plus = $state(true);
  /** Why the list can't show: accounts are off, or signed out. */
  let closed = $state<'off' | 'out' | null>(null);
  let problem = $state('');
  let said = $state('');
  let busy = $state(false);
  let typed = $state('');
  let renaming = $state<string | null>(null);
  let newName = $state('');
  let removing = $state<string | null>(null);
  let chosen = $state<string[]>([]);
  let saved = $state<Saved[]>([]);
  let pick = $state('');

  async function load() {
    try {
      const res = await fetch('/api/screens', { cache: 'no-store' });
      if (res.status === 404) return void (closed = 'off');
      if (res.status === 401) return void (closed = 'out');
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `Air Clock answered ${res.status}`);
      closed = null;
      screens = j.screens;
      max = j.max;
      plus = j.plus !== false;
      chosen = chosen.filter((c) => j.screens.some((s: Screen) => s.code === c));
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
      screens ??= [];
    }
  }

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
    said = '';
    try {
      await action();
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
    busy = false;
  }

  function add(e: SubmitEvent) {
    e.preventDefault();
    const code = readCode(typed);
    if (!code) {
      problem = 'That isn’t a pairing code. It is 8 letters and numbers, like 7KQ2-M9XD.';
      return;
    }
    void run(async () => {
      const j = await api('/api/screens/add', { code });
      typed = '';
      said = `Added ${j.screen.name}.`;
      await load();
    });
  }

  function startRename(s: Screen) {
    renaming = s.code;
    newName = s.name;
  }

  function rename(e: SubmitEvent, s: Screen) {
    e.preventDefault();
    void run(async () => {
      await api('/api/screens/rename', { code: s.code, name: newName });
      renaming = null;
      await load();
    });
  }

  function remove(s: Screen) {
    void run(async () => {
      await api('/api/screens/remove', { code: s.code });
      removing = null;
      said = `${s.name} is out of My screens. It stopped pairing.`;
      await load();
    });
  }

  function sendTo(e: SubmitEvent) {
    e.preventDefault();
    const design = saved.find((d) => d.id === pick);
    if (!design || !chosen.length) return;
    void run(async () => {
      const { toUrl } = await import('../../lib/link');
      const j = await api('/api/screens/send', { codes: chosen, link: await toUrl(design.design) });
      const sent = (screens ?? []).filter((s) => j.sent.includes(s.code));
      const off = sent.filter((s) => !s.on).length;
      said = `Sent ${design.name} to ${sent.length === 1 ? sent[0].name : `${sent.length} screens`}.` + (off ? ` ${off === sent.length ? 'It shows' : 'Those that are off show it'} when they’re on.` : '');
    });
  }

  function status(s: Screen): string {
    if (!s.paired) return 'Stopped pairing. Take it out, then add it again from the screen.';
    if (s.on) return 'On now';
    if (!s.seen) return 'Off';
    const seen = new Date(s.seen);
    const today = new Date().toDateString() === seen.toDateString();
    return `Off since ${today ? seen.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : seen.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  }

  const refreshSaved = () => {
    saved = listSaved();
    if (!saved.some((d) => d.id === pick)) pick = saved[0]?.id ?? '';
  };

  onMount(() => {
    void load();
    refreshSaved();
    void syncSaved();
    const stop = onSavedChange(refreshSaved);
    // On and off change on their own: look again now and then while the page is in view.
    const tick = setInterval(() => document.visibilityState === 'visible' && !busy && !renaming && void load(), 30_000);
    return () => {
      stop();
      clearInterval(tick);
    };
  });
</script>

<div class="screens">
  {#if closed === 'off'}
    <p class="lead">My screens isn’t open yet.</p>
  {:else if closed === 'out'}
    <p class="lead">Keep the screens you pair, name them, and change any of them from anywhere.</p>
    <p><a class="button primary" href="/account">Sign in</a></p>
    <p class="hint">Then pair a screen from your phone and choose Add to My screens, or type its code here.</p>
  {:else if screens === null}
    <p class="lead">Checking…</p>
  {:else if !plus && !screens.length}
    <p class="lead">My screens comes with Air Clock Plus, $19 once: screens you pair stay paired for good, with names, and you change any of them from anywhere.</p>
    <p><a class="button primary" href="/account#plus">Get Plus</a></p>
  {:else}
    <p class="lead">Screens here stay paired for good. Change any of them from anywhere you’re signed in.</p>

    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    {#if said}<p class="note" role="status">{said}</p>{/if}

    {#if screens.length}
      <ul class="list" aria-label="Your screens">
        {#each screens as s (s.code)}
          <li>
            <input type="checkbox" aria-label={`Choose ${s.name}`} value={s.code} bind:group={chosen} disabled={!s.paired} />
            <span class={['dot', s.on ? 'on' : s.paired ? 'off' : 'gone']} aria-hidden="true"></span>
            {#if renaming === s.code}
              <form class="rename" onsubmit={(e) => rename(e, s)}>
                <input aria-label="Name" bind:value={newName} maxlength="40" required {@attach (el) => el.focus()} />
                <button class="primary" disabled={busy}>Save</button>
                <button type="button" class="quiet" onclick={() => (renaming = null)}>Cancel</button>
              </form>
            {:else}
              <span class="what">
                <b>{s.name}</b>
                <span class="sub">{status(s)}</span>
              </span>
              <span class="acts">
                {#if removing === s.code}
                  <span class="sub">Take it out?</span>
                  <button class="danger" disabled={busy} onclick={() => remove(s)}>Take out</button>
                  <button class="quiet" onclick={() => (removing = null)}>Keep</button>
                {:else}
                  {#if s.paired && plus}<a class="button" href={ownerUrl(s.code)}>Edit</a>{/if}
                  <button onclick={() => startRename(s)} aria-label={`Rename ${s.name}`}>Rename</button>
                  <button class="quiet" onclick={() => (removing = s.code)} aria-label={`Take ${s.name} out`}>Take out</button>
                {/if}
              </span>
            {/if}
          </li>
        {/each}
      </ul>

      <section aria-labelledby="send-h">
        <h2 id="send-h">Send a design</h2>
        {#if !plus}
          <p class="hint">Sending designs comes with Air Clock Plus. <a href="/account#plus">Get Plus</a></p>
        {:else if !saved.length}
          <p class="hint">Save a design in Customize and it shows here, ready to send to several screens at once.</p>
        {:else}
          <form class="row" onsubmit={sendTo}>
            <select aria-label="Design" bind:value={pick}>
              {#each saved as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
            </select>
            <button class="primary" disabled={busy || !chosen.length}>
              {chosen.length ? `Send to ${chosen.length === 1 ? (screens.find((s) => s.code === chosen[0])?.name ?? '1 screen') : `${chosen.length} screens`}` : 'Send'}
            </button>
          </form>
          <p class="hint">{chosen.length ? 'Screens that are off show it when they’re on.' : 'Tick the screens to send it to.'}</p>
        {/if}
      </section>
    {:else}
      <p>No screens yet.</p>
    {/if}

    <section aria-labelledby="add-h">
      <h2 id="add-h">Add a screen</h2>
      {#if !plus}
        <p class="hint">My screens comes with Air Clock Plus. <a href="/account#plus">Get Plus</a></p>
      {:else if screens.length >= max}
        <p class="hint">An account can keep {max} screens. Take one out to add another.</p>
      {:else}
        <form class="row" onsubmit={add} novalidate>
          <input aria-label="Code on the screen" class="code" bind:value={typed} placeholder={showCode('7KQ2M9XD')}
            autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" />
          <button class="primary" disabled={busy}>Add screen</button>
        </form>
        <p class="hint">On the screen, open Customize and choose Edit from your phone, then type the code it shows. The screen has to be on. Or, on a phone editing a screen, choose Add to My screens.</p>
      {/if}
    </section>
  {/if}
</div>

<style>
  .screens { margin-top: 16px; max-width: 620px; }
  .lead { color: var(--muted); }
  button, input, select { font: inherit; color: inherit; }
  button, .button {
    padding: 7px 14px; border-radius: 8px; border: 1px solid var(--faint); background: transparent; cursor: pointer;
    text-decoration: none; display: inline-block; line-height: 1.3;
  }
  button:hover:not(:disabled), .button:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); }
  .primary { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .primary:hover:not(:disabled) { background: color-mix(in srgb, var(--ink) 85%, var(--paper)); }
  .danger { border-color: currentColor; font-weight: 600; }
  .quiet { border-color: transparent; color: var(--muted); }
  button:disabled { opacity: 0.5; cursor: default; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .row input, .row select, .rename input {
    flex: 1 1 200px; min-width: 0; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--faint); background: transparent;
  }
  select option { color: #000; }
  .code { font-variant-numeric: tabular-nums; letter-spacing: 0.15em; max-width: 12em; text-transform: uppercase; }
  .hint { color: var(--muted); font-size: 14px; margin: 6px 0 0; }
  .problem { padding: 10px 12px; border-radius: 8px; box-shadow: inset 3px 0 0 var(--muted); background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .note { padding: 10px 12px; border-radius: 8px; background: color-mix(in srgb, var(--ink) 5%, transparent); }
  section { margin-top: 36px; }
  h2 { font-size: 20px; font-weight: 600; margin: 0 0 10px; }
  .list { list-style: none; margin: 20px 0 0; padding: 0; border-top: 1px solid var(--faint); }
  .list li { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--faint); flex-wrap: wrap; }
  .list input[type='checkbox'] { width: 18px; height: 18px; margin: 0; accent-color: var(--ink); }
  .what { display: grid; min-width: 0; flex: 1 1 160px; }
  .sub { color: var(--muted); font-size: 14px; }
  .acts { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .rename { display: flex; gap: 6px; flex: 1 1 240px; flex-wrap: wrap; }
  .dot { width: 9px; height: 9px; border-radius: 50%; flex: none; background: var(--faint); }
  .dot.on { background: #34c759; box-shadow: 0 0 0 3px rgb(52 199 89 / 0.25); }
  .dot.gone { background: transparent; border: 1px dashed var(--muted); }
</style>
