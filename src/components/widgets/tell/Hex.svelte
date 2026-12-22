<!--
  Chroma with its hex code on (until December 2026 the Hex color face): the
  time as a color code. 10:42:07 paints #104207, so the color drifts all day,
  always dark, reddest late in the evening. The mark is the code itself, read
  as hours, minutes and seconds.
-->
<script lang="ts">
  import { hexOf, inkOn } from '../../../lib/tell';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';
  import { wash } from './wash';

  let props: FaceProps = $props();
  const { t, p, seconds } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const screen = $derived(p.wash === 'screen');
  // Without seconds the color holds for the minute: its last pair is 00.
  const code = $derived(hexOf({ h: t.h, mi: t.mi, s: seconds ? t.s : 0 }));
  const ink = $derived(inkOn(code));

  let el = $state<HTMLDivElement>();
  $effect(() => (screen ? wash(el, code, ink) : undefined));
</script>

<Reading {...props}>
  <div class={['hex', { screen, marks }]} bind:this={el} style:--c={code} style:--on={ink}>
    {#if marks || screen}
      <span class="code"><span class="hash">#</span>{code.slice(1, 3)}<span class="sep">{code.slice(3, 5)}</span>{code.slice(5)}</span>
    {/if}
  </div>
</Reading>

<style>
  .hex {
    box-sizing: border-box;
    width: 3.6em;
    height: 2.2em;
    border-radius: 0.16em;
    background: var(--c);
    color: var(--on);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background-color 900ms linear;
    box-shadow: inset 0 0 0 0.012em var(--faint);
  }
  .hex.screen { width: auto; height: auto; background: none; box-shadow: none; color: var(--ink); }
  .code {
    font-size: 0.58em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
    white-space: nowrap;
  }
  .screen .code { font-size: 1em; }
  .hash { opacity: 0.5; margin-right: 0.04em; }
  .sep { margin: 0 0.08em; }
</style>
