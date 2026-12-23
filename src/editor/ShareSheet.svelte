<!--
  Share a design: its link, a QR code for the screen across the room, or save it
  in this browser. Also the way to pair a phone that then edits this screen live.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { toUrl } from '../lib/link';
  import { freshName, saveDesign } from '../lib/saved';
  import type { Design } from '../lib/schema';
  import Icon from './Icon.svelte';
  import Qr from '../components/Qr.svelte';

  let { design, onclose, onsaved }: { design: Design; onclose: () => void; onsaved: () => void } = $props();

  let dialog = $state<HTMLDialogElement>();
  let link = $state('');
  let copied = $state(false);
  let name = $state(freshName());
  let savedAs = $state('');

  $effect(() => {
    const d = $state.snapshot(design) as Design;
    void toUrl(d).then((u) => (link = location.origin + location.pathname + u));
  });

  // An Events widget's calendar address travels in the link.
  const private_ = $derived(/"url":"[^"]/.test(JSON.stringify($state.snapshot(design))));
  // The phone editing a screen (?remote= or ?screen=) doesn't pair another.
  const remote = /[?&](remote|screen)=/.test(location.search);
  function pairUp() {
    dialog?.close();
    dispatchEvent(new Event('ac:pair'));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      setTimeout(() => (copied = false), 1800);
    } catch {
      (document.getElementById('share-link') as HTMLInputElement | null)?.select();
    }
  }

  function save(e: SubmitEvent) {
    e.preventDefault();
    const s = saveDesign(name, $state.snapshot(design) as Design);
    savedAs = s.name;
    onsaved();
  }

  onMount(() => dialog?.showModal());
</script>

<dialog
  bind:this={dialog}
  class="sheet ed"
  aria-labelledby="share-title"
  onclose={onclose}
  onclick={(e) => e.target === dialog && dialog?.close()}
>
  <div class="inner">
    <header>
      <h2 id="share-title">Share</h2>
      <button class="ui-icon" aria-label="Close" onclick={() => dialog?.close()}><Icon name="close" /></button>
    </header>

    <div class="link-row">
      <input id="share-link" class="ui-input" readonly value={link} aria-label="Link to this clock" onfocus={(e) => e.currentTarget.select()} />
      <button class="ui-btn primary" onclick={copy}>
        <Icon name={copied ? 'check' : 'link'} size={16} />{copied ? 'Copied' : 'Copy link'}
      </button>
    </div>

    <div class="qr-row">
      {#if link}<Qr text={link} label="QR code of the link" />{/if}
      <div class="qr-text">
        <p><strong>Point a phone or tablet at the code</strong> to open this clock there.</p>
        <p class="ui-hint">The link holds the whole design. Nothing is stored on a server, so anyone with the link sees the same clock.</p>
        {#if private_}<p class="warn"><Icon name="warn" size={14} /> It holds your calendar’s address too. Anyone with this link can see its events.</p>{/if}
        <a class="ui-btn ghost open" href={link} target="_blank" rel="noopener">Open in a new tab</a>
      </div>
    </div>

    {#if !remote}
      <div class="pair">
        <p><strong>Edit this screen from your phone</strong>, live: every change shows here as you make it.</p>
        <button class="ui-btn" onclick={pairUp}><Icon name="phone" size={16} />Pair a phone</button>
      </div>
    {/if}

    <form class="save" onsubmit={save}>
      <label for="save-name">Save to my designs <span class="ui-hint">(this browser)</span></label>
      <div class="link-row">
        <input id="save-name" class="ui-input" bind:value={name} maxlength="60" autocomplete="off" />
        <button class="ui-btn" type="submit"><Icon name="save" size={16} />Save</button>
      </div>
      {#if savedAs}<p class="ok" role="status"><Icon name="check" size={14} /> Saved as “{savedAs}”. It is first under Start from.</p>{/if}
    </form>
  </div>
</dialog>

<style>
  .sheet {
    border: 0;
    padding: 0;
    width: min(520px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    border-radius: 16px;
    background: var(--ui-bg);
    box-shadow: var(--ui-shadow);
    user-select: text;
  }
  .sheet::backdrop { background: rgb(0 0 0 / 0.45); backdrop-filter: blur(3px); }
  .inner { padding: 8px 20px 20px; display: grid; gap: 18px; }
  header { display: flex; align-items: center; justify-content: space-between; margin-right: -10px; }
  h2 { margin: 0; font-size: 17px; }
  .link-row { display: flex; gap: 8px; }
  .link-row .ui-input { flex: 1; min-width: 0; }
  .qr-row { display: grid; grid-template-columns: 152px 1fr; gap: 18px; align-items: center; }
  .qr-row :global(.qr) { width: 152px; height: 152px; border-radius: 8px; }
  .pair { display: flex; gap: 14px; align-items: center; padding-top: 16px; border-top: 1px solid var(--ui-line); }
  .pair p { margin: 0; flex: 1; }
  .pair .ui-btn { flex: none; }
  .qr-text p { margin: 0 0 8px; }
  .open { padding: 0 8px; margin-left: -8px; color: var(--ui-accent); }
  .save { display: grid; gap: 8px; padding-top: 16px; border-top: 1px solid var(--ui-line); }
  .warn { display: flex; gap: 6px; align-items: baseline; font-size: 13px; color: var(--ui-fg); }
  .ok { margin: 0; color: var(--ui-muted); display: flex; gap: 6px; align-items: center; }
  @media (max-width: 440px) {
    .qr-row { grid-template-columns: 1fr; justify-items: center; text-align: center; }
    .open { margin-left: 0; }
  }
</style>
