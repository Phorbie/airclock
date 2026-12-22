<!-- Binary-coded decimal: a column of bits for each digit, 8 4 2 1 from the top. -->
<script lang="ts">
  import { bcd } from '../../lib/glyphs';
  import { digital } from '../../lib/time';
  import type { FaceProps } from './faces';

  let { t, p, seconds, h12 }: FaceProps = $props();

  const cols = $derived(bcd(t, h12, seconds));
  const d = $derived(digital(t, { h12, pad: true }));
</script>

<div class="binary" role="timer" aria-label="{d.hh}:{d.mm}{seconds ? ':' + d.ss : ''}">
  {#each cols as col, i (i)}
    <div class={['col', { pair: i % 2 === 1, tail: i >= 4 }]} aria-hidden="true">
      {#each col.bits as bit}
        <span class={['bit', { on: bit === true, none: bit === null }]}></span>
      {/each}
      {#if p.reading !== 'art'}<span class="num">{col.digit}</span>{/if}
    </div>
  {/each}
</div>

<style>
  .binary { display: flex; align-items: flex-start; gap: 0.07em; }
  .col { display: flex; flex-direction: column; align-items: center; gap: 0.07em; }
  .col.pair:not(:last-child) { margin-right: 0.16em; }
  .bit {
    width: 0.2em;
    height: 0.2em;
    border-radius: 50%;
    box-sizing: border-box;
    border: 0.018em solid color-mix(in srgb, var(--ink) 22%, transparent);
    transition: background-color 250ms ease, border-color 250ms ease;
  }
  .bit.on { background: var(--ink); border-color: var(--ink); }
  .tail .bit.on { background: var(--accent); border-color: var(--accent); }
  .bit.none { visibility: hidden; }
  .num {
    font-size: 0.16em;
    line-height: 1;
    margin-top: 0.3em;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
</style>
