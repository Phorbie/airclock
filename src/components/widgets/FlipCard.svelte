<!-- One split-flap card. When its character changes, the top flap folds down over the new one. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { reducedMotion } from '../../lib/motion';

  let { ch, still }: { ch: string; still: boolean } = $props();

  // svelte-ignore state_referenced_locally
  let cur = $state(ch);
  // svelte-ignore state_referenced_locally
  let prev = $state(ch);
  let n = $state(0);
  let flipping = $state(false);

  $effect(() => {
    const next = ch;
    untrack(() => {
      if (next === cur) return;
      if (still || reducedMotion()) {
        prev = cur = next;
        flipping = false;
        return;
      }
      prev = cur;
      cur = next;
      flipping = true;
      n++;
    });
  });
</script>

<span class="card">
  <span class="half top"><span>{cur}</span></span>
  <span class="half bottom"><span>{flipping ? prev : cur}</span></span>
  {#if flipping}
    {#key n}
      <span class="half top flap"><span>{prev}</span></span>
      <span class="half bottom flap" onanimationend={() => (flipping = false)}><span>{cur}</span></span>
    {/key}
  {/if}
</span>

<style>
  .card {
    --r: 0.07em;
    position: relative;
    display: inline-block;
    width: 0.7em;
    height: 1em;
    perspective: 2.4em;
    border-radius: var(--r);
    box-shadow: 0 0.02em 0.05em color-mix(in srgb, black 30%, transparent);
  }
  .card::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 0.018em;
    translate: 0 -50%;
    background: var(--paper);
    z-index: 3;
  }
  .half {
    position: absolute;
    left: 0;
    right: 0;
    height: 50%;
    overflow: hidden;
    background: var(--card);
    backface-visibility: hidden;
  }
  .half > span {
    position: absolute;
    left: 0;
    right: 0;
    height: 200%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.84em;
  }
  .top { top: 0; border-radius: var(--r) var(--r) 0 0; background: color-mix(in srgb, var(--card), var(--ink) 3%); }
  .top > span { top: 0; }
  .bottom { bottom: 0; border-radius: 0 0 var(--r) var(--r); }
  .bottom > span { bottom: 0; }
  .flap { z-index: 2; }
  .flap.top { transform-origin: 50% 100%; animation: fold 210ms ease-in both; }
  .flap.bottom { transform-origin: 50% 0; animation: land 210ms ease-out 210ms both; }
  @keyframes fold { from { transform: rotateX(0); } to { transform: rotateX(-90deg); } }
  @keyframes land { from { transform: rotateX(90deg); } to { transform: rotateX(0); } }
</style>
