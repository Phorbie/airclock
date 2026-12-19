<!-- Share a design: its link, a QR code for the screen across the room, or save it in this browser. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { encode } from 'uqr';
  import { toUrl } from '../lib/link';
  import { freshName, saveDesign } from '../lib/saved';
  import type { Design } from '../lib/schema';
  import Icon from './Icon.svelte';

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

  /** The QR code as one SVG path, a unit square per dark module. */
  const qr = $derived.by(() => {
    if (!link) return null;
    const { size, data } = encode(link, { ecc: 'M', border: 2 });
    let d = '';
    data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
    return { size, d };
  });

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
      {#if qr}
        <svg class="qr" viewBox="0 0 {qr.size} {qr.size}" role="img" aria-label="QR code of the link" shape-rendering="crispEdges">
          <rect width={qr.size} height={qr.size} fill="#fff" />
          <path d={qr.d} fill="#000" />
        </svg>
      {/if}
      <div class="qr-text">
        <p><strong>Point a phone or tablet at the code</strong> to open this clock there.</p>
        <p class="ui-hint">The link holds the whole design. Nothing is stored on a server, so anyone with the link sees the same clock.</p>
        <a class="ui-btn ghost open" href={link} target="_blank" rel="noopener">Open in a new tab</a>
      </div>
    </div>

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
  .qr { width: 152px; height: 152px; border-radius: 8px; }
  .qr-text p { margin: 0 0 8px; }
  .open { padding: 0 8px; margin-left: -8px; color: var(--ui-accent); }
  .save { display: grid; gap: 8px; padding-top: 16px; border-top: 1px solid var(--ui-line); }
  .ok { margin: 0; color: var(--ui-muted); display: flex; gap: 6px; align-items: center; }
  @media (max-width: 440px) {
    .qr-row { grid-template-columns: 1fr; justify-items: center; text-align: center; }
    .open { margin-left: 0; }
  }
</style>
