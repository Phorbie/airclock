<!--
  The start screen: a first visit to the plain address offers a handful of live
  looks, Make your own and Just the time, and whether to keep the screen on.
  Any choice closes it for good on this device; a shared link never shows it.
  Loaded only on that first visit.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { PRESETS } from '../lib/presets';
  import { canKeepAwake } from '../lib/awake';
  import { first, installArrows } from '../lib/spatial';
  import type { Design } from '../lib/schema';
  import Thumb from './Thumb.svelte';

  let {
    awake,
    onawake,
    onpick,
    onmake,
    onplain,
    onpair,
  }: {
    awake: boolean;
    onawake: (on: boolean) => void;
    onpick: (design: Design) => void;
    onmake: () => void;
    onplain: () => void;
    onpair: () => void;
  } = $props();

  // Useful ones first, then a few that show how far a look can go.
  const LOOKS = ['desk', 'nightstand', 'flip', 'orbit', 'two-places', 'rainy', 'observatory', 'dashboard'];
  const looks = LOOKS.map((id) => PRESETS.find((p) => p.id === id)!).filter(Boolean);
  const lockable = canKeepAwake();
  let box: HTMLElement;

  function key(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    onplain();
  }

  onMount(() => {
    installArrows();
    first(box)?.focus({ preventScroll: true });
  });
</script>

<div class="start" role="dialog" aria-modal="true" aria-labelledby="start-title" tabindex="-1" bind:this={box} onkeydown={key}>
  <div class="inner">
    <h1 id="start-title">Air Clock</h1>
    <p class="lede">A clock for any screen. Pick a look to begin; you can change all of it later.</p>

    <ul class="looks">
      {#each looks as p (p.id)}
        <li>
          <button class="look" onclick={() => onpick(p.design)}>
            <span class="shot" aria-hidden="true"><Thumb design={p.design} /></span>
            <span class="name">{p.name}</span>
            <span class="blurb">{p.blurb}</span>
          </button>
        </li>
      {/each}
    </ul>

    <div class="awake">
      {#if lockable}
        <button class="switch" role="switch" aria-checked={awake} aria-labelledby="awake-label" aria-describedby="awake-hint" onclick={() => onawake(!awake)}></button>
        <span>
          <span id="awake-label" class="label">Keep this screen on</span>
          <span id="awake-hint" class="hint">Stops it dimming or locking while the clock is open. You can change this from the clock’s buttons.</span>
        </span>
      {:else}
        <span>
          <span class="label">Keep this screen on</span>
          <span class="hint">This browser can’t keep the screen on by itself. Turn off Auto-Lock or screen sleep in the device’s settings.</span>
        </span>
      {/if}
    </div>

    <!-- Stays in reach at the foot of a phone while the looks scroll past. -->
    <div class="actions foot">
      <button class="btn primary" onclick={onmake}>Make your own</button>
      <button class="btn" onclick={onplain}>Just the time</button>
      <button class="btn" onclick={onpair}>Set it up from your phone</button>
      <a class="more" href="/presets">All {PRESETS.length} looks</a>
    </div>
  </div>
</div>

<style>
  .start {
    position: fixed;
    inset: 0;
    z-index: 40;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: color-mix(in srgb, var(--paper) 93%, transparent);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    color: var(--ink);
    font-family: var(--ui-font);
    outline: none;
    animation: rise 400ms ease both;
  }
  @keyframes rise {
    from { opacity: 0; }
  }
  .inner {
    max-width: 1120px;
    margin: 0 auto;
    padding: max(28px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) max(28px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
  }
  /* Across a room: larger, like the editor. */
  :global(html.tv) .inner { zoom: 1.3; max-width: 1240px; }
  h1 {
    margin: 0;
    font-size: clamp(26px, 4vw, 40px);
    font-weight: 600;
    letter-spacing: -0.02em;
  }
  .lede {
    margin: 6px 0 22px;
    font-size: clamp(15px, 1.6vw, 18px);
    color: color-mix(in srgb, var(--ink) 78%, var(--paper));
  }
  .looks {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 14px;
  }
  @media (max-width: 520px) {
    .looks { grid-template-columns: 1fr 1fr; gap: 10px; }
    .blurb { display: none; }
  }
  .look {
    width: 100%;
    display: grid;
    gap: 4px;
    padding: 0 0 10px;
    border: 1px solid color-mix(in srgb, var(--ink) 16%, transparent);
    border-radius: 12px;
    background: color-mix(in srgb, var(--ink) 4%, transparent);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    overflow: hidden;
    transition: border-color 150ms ease, transform 150ms ease;
  }
  .look:hover { border-color: color-mix(in srgb, var(--ink) 40%, transparent); }
  .look:focus-visible { outline-offset: 2px; transform: scale(1.02); }
  .shot { display: block; border-radius: 11px 11px 0 0; overflow: hidden; margin-bottom: 4px; }
  .name { padding: 0 12px; font-size: 15px; font-weight: 600; }
  .blurb {
    padding: 0 12px;
    font-size: 13px;
    line-height: 1.35;
    color: color-mix(in srgb, var(--ink) 72%, var(--paper));
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin: 18px 0 0;
  }
  .foot {
    position: sticky;
    bottom: 0;
    padding: 14px 0 max(4px, env(safe-area-inset-bottom));
    background: linear-gradient(transparent, var(--paper) 14px);
  }
  .btn {
    height: 44px;
    padding: 0 20px;
    border: 1px solid color-mix(in srgb, var(--ink) 22%, transparent);
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: 500 15px/1 var(--ui-font);
    cursor: pointer;
  }
  .btn.primary { background: var(--ink); color: var(--paper); border-color: transparent; }
  .more {
    margin-left: 6px;
    color: inherit;
    font-size: 15px;
    text-underline-offset: 3px;
  }
  .awake {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    margin-top: 20px;
    max-width: 560px;
  }
  .label { display: block; font-size: 15px; font-weight: 500; }
  .hint {
    display: block;
    margin-top: 2px;
    font-size: 13px;
    line-height: 1.4;
    color: color-mix(in srgb, var(--ink) 72%, var(--paper));
  }
  .switch {
    flex: none;
    position: relative;
    width: 44px;
    height: 26px;
    margin-top: 1px;
    padding: 0;
    border: 1px solid color-mix(in srgb, var(--ink) 30%, transparent);
    border-radius: 999px;
    background: transparent;
    cursor: pointer;
  }
  .switch::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--ink) 60%, var(--paper));
    transition: translate 150ms ease;
  }
  .switch[aria-checked='true'] { background: var(--ink); border-color: transparent; }
  .switch[aria-checked='true']::after { background: var(--paper); translate: 18px 0; }
</style>
