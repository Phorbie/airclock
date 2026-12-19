<!--
  A small menu until the editor arrives: presets, copy link, shortcuts.
  The button shows while the pointer moves and fades when it rests.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { PRESETS } from '../lib/presets';
  import { sameDesign, type Design } from '../lib/schema';
  import { DEFAULT_DESIGN } from '../lib/presets';

  let { open = $bindable(false), design, choose }: { open: boolean; design: Design; choose: (d: Design) => void } =
    $props();

  let dialog: HTMLDialogElement;
  // Loaded because someone moved or touched: start visible.
  let awake = $state(true);
  let copied = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const wake = () => {
    awake = true;
    clearTimeout(timer);
    timer = setTimeout(() => (awake = false), 2800);
  };

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });

  onMount(() => {
    wake();
    addEventListener('pointermove', wake);
    addEventListener('pointerdown', wake);
    return () => {
      clearTimeout(timer);
      removeEventListener('pointermove', wake);
      removeEventListener('pointerdown', wake);
    };
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      copied = true;
      setTimeout(() => (copied = false), 1600);
    } catch {}
  }

  const options = [{ id: '', name: 'Default', blurb: 'Logo, date and the time.', design: DEFAULT_DESIGN }, ...PRESETS];
  const keys = [
    ['F', 'Fullscreen'],
    ['T', 'Theme: auto, dark, light'],
    ['H', '12 or 24 hours'],
    ['S', 'Seconds'],
    ['D', 'Date'],
    ['K', 'Kiosk mode'],
    ['+ −', 'Bigger, smaller'],
    ['P', 'This menu'],
  ];
</script>

<button
  class="menu-button"
  class:awake={awake && !open}
  aria-label="Presets and settings"
  aria-haspopup="dialog"
  onclick={() => (open = true)}
>
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
</button>

<dialog
  bind:this={dialog}
  class="menu"
  aria-label="Air Clock menu"
  onclose={() => (open = false)}
  onclick={(e) => e.target === dialog && (open = false)}
>
  <div class="sheet">
    <header>
      <h2>Air<span class="colon">:</span>Clock</h2>
      <button class="close" aria-label="Close" onclick={() => (open = false)}>×</button>
    </header>
    <ul class="presets">
      {#each options as p (p.id)}
        {@const current = sameDesign(p.design, design)}
        <li>
          <button
            class:current
            aria-current={current ? 'true' : undefined}
            onclick={() => {
              choose(p.design);
              open = false;
            }}
          >
            <span class="name">{p.name}</span>
            <span class="blurb">{p.blurb}</span>
          </button>
        </li>
      {/each}
    </ul>
    <div class="actions">
      <button class="primary" onclick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
      <a href="/presets">All options</a>
    </div>
    <dl class="keys">
      {#each keys as [k, v]}
        <dt><kbd>{k}</kbd></dt>
        <dd>{v}</dd>
      {/each}
    </dl>
  </div>
</dialog>

<style>
  .menu-button {
    position: fixed;
    right: max(12px, env(safe-area-inset-right));
    bottom: max(12px, env(safe-area-inset-bottom));
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent);
    border-radius: 999px;
    background: color-mix(in srgb, var(--paper) 70%, transparent);
    backdrop-filter: blur(8px);
    color: var(--ink);
    cursor: pointer;
    opacity: 0;
    transition: opacity 400ms ease;
    z-index: 10;
  }
  .menu-button.awake, .menu-button:focus-visible { opacity: 0.75; }
  .menu-button:hover { opacity: 1; }
  .menu-button svg { width: 20px; height: 20px; fill: currentColor; }

  .menu {
    border: 0;
    padding: 0;
    margin: auto 0 auto auto;
    height: 100dvh;
    max-height: none;
    width: min(380px, 100vw);
    background: transparent;
    color: var(--ink);
    font-family: var(--ui-font);
  }
  .menu::backdrop { background: color-mix(in srgb, var(--paper) 55%, transparent); backdrop-filter: blur(2px); }
  .menu[open] .sheet { animation: slide 220ms cubic-bezier(0.2, 0.8, 0.2, 1); }
  @keyframes slide { from { translate: 24px 0; opacity: 0; } }
  .sheet {
    height: 100%;
    overflow-y: auto;
    padding: 20px 20px 28px;
    background: color-mix(in srgb, var(--paper) 92%, var(--ink));
    border-left: 1px solid color-mix(in srgb, var(--ink) 10%, transparent);
    font-size: 15px;
    line-height: 1.4;
  }
  header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
  h2 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    opacity: 0.6;
  }
  .colon { color: var(--accent); padding: 0 0.06em; }
  .close {
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font-size: 24px;
    line-height: 1;
    cursor: pointer;
  }
  .close:hover { background: color-mix(in srgb, var(--ink) 8%, transparent); }
  .presets { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .presets button {
    width: 100%;
    display: grid;
    gap: 2px;
    text-align: left;
    padding: 10px 12px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .presets button:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); }
  .presets button.current { border-color: color-mix(in srgb, var(--ink) 22%, transparent); }
  .name { font-weight: 550; }
  .blurb { font-size: 13px; color: var(--muted); }
  .actions { display: flex; align-items: center; gap: 16px; margin: 18px 0 22px; }
  .primary {
    padding: 9px 16px;
    border: 0;
    border-radius: 999px;
    background: var(--ink);
    color: var(--paper);
    font: inherit;
    font-weight: 550;
    cursor: pointer;
  }
  .actions a { color: inherit; opacity: 0.75; }
  .keys {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 6px 12px;
    margin: 0;
    font-size: 13px;
    color: var(--muted);
  }
  dt { margin: 0; }
  dd { margin: 0; }
  kbd {
    display: inline-block;
    min-width: 22px;
    padding: 1px 6px;
    border: 1px solid color-mix(in srgb, var(--ink) 20%, transparent);
    border-radius: 5px;
    font: 12px/1.5 var(--ui-font);
    text-align: center;
    color: var(--ink);
  }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
