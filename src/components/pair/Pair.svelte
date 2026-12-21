<!--
  Pairing, both ends. On a screen: the sheet with a QR code and a code to type,
  and a short note when a phone connects. On the phone (?remote=CODE): a cover
  while it reaches the screen, then a small bar while the editor sends every
  change. The connection is lib/pair; the room is worker/index.ts.

  Which design wins when the two meet: each side remembers the last design it
  and the room agreed on (`last`). On joining, a side that changed nothing since
  takes the room's design; a side that did change sends its own. A screen with
  no history sends its own, and a phone always takes the screen's first.
  Loaded only on a paired screen and on the phone.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { fromUrl } from '../../lib/codec';
  import { toUrl } from '../../lib/link';
  import type { Design } from '../../lib/schema';
  import { installArrows, first } from '../../lib/spatial';
  import {
    connect, forgetPairing, newCode, readCode, remoteUrl, savedPairing, savePairing, showCode, splitLink,
    type Connection, type Status,
  } from '../../lib/pair';
  import Qr from '../Qr.svelte';

  let {
    remote,
    open: opening = false,
    design,
    apply,
    stop,
  }: {
    remote: boolean;
    design: Design;
    /** Show a design from the other side; `first` is the phone's first one. */
    apply: (d: Design, first: boolean) => void;
    /** Pairing ended: forget it (screen) or leave (phone). */
    stop: () => void;
    /** Open the screen's pairing sheet at once (it opens on each ac:pair event after). */
    open?: boolean;
  } = $props();

  // Which end this is, and the code, are fixed for the component's life.
  const isRemote = untrack(() => remote);
  const saved = isRemote ? null : savedPairing();
  const code = isRemote ? readCode(new URLSearchParams(location.search).get('remote') ?? '') : (saved?.code ?? newCode());
  let open = $state(untrack(() => opening));
  let last: string | null = saved?.last ?? null;
  let got = $state(!isRemote);
  let known = $state(true);
  let status = $state<Status>('connecting');
  let screens = $state(0);
  let remotes = $state(0);
  let note = $state('');
  let conn: Connection | undefined;
  let dialog = $state<HTMLDialogElement>();

  const snap = () => $state.snapshot(design) as Design;
  const remember = () => code && !remote && savePairing(code, last);

  function send(link: string) {
    if (conn?.send(link)) {
      last = link;
      remember();
    }
  }

  async function take(link: string) {
    const [search, hash] = splitLink(link);
    const d = await fromUrl(search, hash);
    const canon = await toUrl(d);
    const firstOne = !got;
    last = canon;
    remember();
    got = true;
    if (firstOne || canon !== (await toUrl(snap()))) apply(d, firstOne && remote);
  }

  async function welcome(link: string | null, k: boolean) {
    known = k;
    if (!got) {
      if (link) await take(link);
      return;
    }
    const mine = await toUrl(snap());
    if (link && mine === last) await take(link);
    else if (mine !== link) send(mine);
    else {
      last = mine;
      remember();
    }
  }

  // This side's changes go to the room a moment after they settle.
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const d = snap();
    if (!got) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const mine = await toUrl(d);
      if (mine !== last) send(mine);
    }, 150);
  });

  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  function say(text: string) {
    note = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => (note = ''), 4000);
  }

  function end() {
    conn?.close();
    conn = undefined;
    if (!remote) forgetPairing();
    open = false;
    stop();
  }

  $effect(() => {
    if (!open || !dialog) return;
    if (!dialog.open) dialog.showModal();
    installArrows();
    first(dialog)?.focus();
  });

  onMount(() => {
    const show = () => (open = true);
    addEventListener('ac:pair', show);
    if (!code) return () => removeEventListener('ac:pair', show);
    remember();
    conn = connect(code, remote ? 'remote' : 'screen', {
      welcome: (link, k) => void welcome(link, k),
      design: (link) => void take(link),
      status: (s) => (status = s),
      peers: (p) => {
        if (!remote && p.remotes > remotes) {
          say(p.remotes > 1 ? `${p.remotes} phones are connected` : 'A phone is connected');
          if (open) setTimeout(() => dialog?.close(), 1200);
        }
        screens = p.screens;
        remotes = p.remotes;
      },
    });
    return () => {
      removeEventListener('ac:pair', show);
      conn?.close();
      clearTimeout(timer);
      clearTimeout(noteTimer);
    };
  });

  const where = `${location.host}/pair`;
</script>

{#if remote}
  {#if !code || !got}
    <div class="cover" role="dialog" aria-modal="true" aria-labelledby="pair-wait">
      <div class="card ed">
        {#if !code}
          <h2 id="pair-wait">That pairing code isn’t right</h2>
          <p>Codes are 8 letters and numbers, like {showCode('7KQ2M9XD')}. The screen shows its code under Customize, Edit from your phone.</p>
        {:else if status === 'offline'}
          <h2 id="pair-wait">Can’t reach Air Clock</h2>
          <p>Check this phone's connection. Trying again…</p>
        {:else if status === 'open' && !known}
          <h2 id="pair-wait">No screen uses {showCode(code)}</h2>
          <p>Check the code on the screen, or type it again.</p>
        {:else if status === 'open' && !screens}
          <h2 id="pair-wait">Waiting for the screen</h2>
          <p>Turn it on, or open Air Clock on it. This page carries on when it does.</p>
        {:else}
          <h2 id="pair-wait">Connecting to the screen…</h2>
          <p>Code {showCode(code)}</p>
        {/if}
        <div class="row">
          <a class="ui-btn" href="/pair">Type a code</a>
          <a class="ui-btn" href="/">Use this phone as a clock</a>
        </div>
      </div>
    </div>
  {:else}
    <div class="bar ed" role="status">
      <span class={['dot', status === 'open' && screens ? 'on' : status === 'open' ? 'idle' : 'off']}></span>
      <span>
        {status !== 'open' ? 'Reconnecting…' : screens ? 'Editing the screen' : 'The screen is offline'}
      </span>
      <button class="ui-btn" onclick={() => (end(), location.replace('/'))}>Stop</button>
    </div>
  {/if}
{:else}
  {#if open && code}
    <dialog bind:this={dialog} class="sheet ed" aria-labelledby="pair-title" onclose={() => (open = false)} onclick={(e) => e.target === dialog && dialog?.close()}>
      <div class="inner">
        <header>
          <h2 id="pair-title">Edit from your phone</h2>
          <button class="ui-btn primary" onclick={() => dialog?.close()}>Done</button>
        </header>
        <div class="body">
          <Qr text={remoteUrl(code)} label="QR code that opens this screen's editor on a phone" />
          <div class="how">
            <p>Point your phone’s camera at the code.</p>
            <p>Or open <b>{where}</b> and type</p>
            <p class="code" aria-label={code.split('').join(' ')}>{showCode(code)}</p>
            <p class="status" role="status">
              <span class={['dot', status === 'open' ? (remotes ? 'on' : 'idle') : 'off']}></span>
              {#if status !== 'open'}
                {status === 'offline' ? "Can’t reach Air Clock. Trying again…" : 'Connecting…'}
              {:else if remotes}
                {remotes === 1 ? 'A phone is connected' : `${remotes} phones are connected`}
              {:else}
                Waiting for a phone
              {/if}
            </p>
          </div>
        </div>
        <p class="ui-hint">The phone changes this screen as you edit. It stays paired: open the link again any time. Anyone with the code can edit it, so stop pairing to change the code.</p>
        <div class="foot">
          <button class="ui-btn" onclick={end}>Stop pairing</button>
        </div>
      </div>
    </dialog>
  {/if}
  {#if note}
    <div class="note ed" role="status">{note}</div>
  {/if}
{/if}

<style>
  .sheet {
    border: 0;
    padding: 0;
    width: min(620px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    border-radius: 16px;
    background: var(--ui-bg);
    box-shadow: var(--ui-shadow);
  }
  .sheet::backdrop { background: rgb(0 0 0 / 0.45); backdrop-filter: blur(3px); }
  .inner { padding: 8px 20px 20px; display: grid; gap: 14px; }
  header { display: flex; align-items: center; justify-content: space-between; }
  h2 { margin: 0; font-size: 17px; }
  .body { display: flex; gap: 22px; align-items: center; flex-wrap: wrap; }
  .body :global(.qr) { width: 220px; flex: none; }
  .how { flex: 1 1 220px; font-size: 15px; line-height: 1.45; }
  .how p { margin: 0 0 6px; }
  .code {
    font: 600 34px/1.2 'JetBrains Mono Variable', ui-monospace, monospace;
    letter-spacing: 0.06em;
    margin: 4px 0 12px !important;
    color: var(--ui-fg);
  }
  /* Margins, not gap: old TV browsers have no gap in flex rows. */
  .status { display: flex; align-items: center; color: var(--ui-muted); font-size: 14px; }
  .status .dot { margin-right: 8px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--ui-faint); }
  .dot.on { background: #34c759; box-shadow: 0 0 0 3px rgb(52 199 89 / 0.25); }
  .dot.idle { background: #f5a623; }
  .dot.off { background: #e5484d; }
  .ui-hint { margin: 0; font-size: 13px; }
  .foot { display: flex; justify-content: flex-start; }
  .note {
    position: fixed;
    left: 50%;
    bottom: max(18px, env(safe-area-inset-bottom));
    translate: -50% 0;
    z-index: 45;
    padding: 9px 16px;
    border-radius: 999px;
    background: var(--ui-bg);
    color: var(--ui-fg);
    box-shadow: var(--ui-shadow);
    font-size: 14px;
  }
  .cover {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 20px;
    background: color-mix(in srgb, var(--paper) 92%, transparent);
    backdrop-filter: blur(8px);
  }
  .card {
    width: min(420px, 100%);
    padding: 22px;
    border-radius: 16px;
    background: var(--ui-bg);
    color: var(--ui-fg);
    box-shadow: var(--ui-shadow);
    display: grid;
    gap: 10px;
  }
  .card p { margin: 0; color: var(--ui-muted); line-height: 1.45; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
  .row a { text-decoration: none; }
  .bar {
    position: fixed;
    top: max(8px, env(safe-area-inset-top));
    left: calc((100vw - var(--edit-right, 0px)) / 2);
    translate: -50% 0;
    z-index: 35;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 5px 5px 5px 14px;
    border-radius: 999px;
    background: var(--ui-bg);
    color: var(--ui-fg);
    box-shadow: var(--ui-shadow);
    font-size: 13.5px;
    white-space: nowrap;
  }
  .bar .ui-btn { height: 28px; padding: 0 12px; }
</style>
