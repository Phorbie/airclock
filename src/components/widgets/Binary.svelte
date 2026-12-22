<!--
  Binary, two ways. Digits: binary-coded decimal, a column of bits for each
  digit of the time, 8 4 2 1 from the top. True: a row for the hours, one for
  the minutes and one for the seconds, each the whole number in bits. The
  marks are the digits under the columns, or the place values over the rows
  and each row's sum.
-->
<script lang="ts">
  import { bcd } from '../../lib/glyphs';
  import { binaryRows, placeValues } from '../../lib/tell';
  import type { FaceProps } from './faces';
  import Reading from './tell/Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, seconds, h12 } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const whole = $derived(p.code === 'true');

  const cols = $derived(whole ? [] : bcd(t, h12, seconds));
  const rows = $derived(whole ? binaryRows(t, h12, seconds) : []);
  const NAMES = { hour: 'h', minute: 'min', second: 's' };
</script>

<Reading {...props}>
  {#if whole}
    <div class={['rows', { marks }]}>
      {#if marks}
        <span></span>
        {#each placeValues(6) as v}<span class="place">{v}</span>{/each}
        <span></span>
      {/if}
      {#each rows as row (row.name)}
        {#if marks}<span class="name">{NAMES[row.name]}</span>{:else}<span></span>{/if}
        {#each Array.from({ length: 6 - row.bits.length }) as _}<span></span>{/each}
        {#each row.bits as bit}<span class={['bit', { on: bit, tail: row.name === 'second' }]}></span>{/each}
        {#if marks}<span class="sum">{row.value}</span>{:else}<span></span>{/if}
      {/each}
    </div>
  {:else}
    <div class="binary">
      {#each cols as col, i (i)}
        <div class={['col', { pair: i % 2 === 1, tail: i >= 4 }]}>
          {#each col.bits as bit}
            <span class={['bit', { on: bit === true, none: bit === null }]}></span>
          {/each}
          {#if marks}<span class="num">{col.digit}</span>{/if}
        </div>
      {/each}
    </div>
  {/if}
</Reading>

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
  .tail .bit.on, .bit.tail.on { background: var(--accent); border-color: var(--accent); }
  .bit.none { visibility: hidden; }
  .num {
    font-size: 0.16em;
    line-height: 1;
    margin-top: 0.3em;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .rows {
    display: grid;
    grid-template-columns: 0.3em repeat(6, 0.2em) 0.36em;
    gap: 0.08em 0.07em;
    align-items: center;
    justify-items: center;
  }
  .rows:not(.marks) { grid-template-columns: 0 repeat(6, 0.2em) 0; }
  .place, .name, .sum {
    font-size: 0.11em;
    line-height: 1;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .name { justify-self: start; }
  .sum { justify-self: end; font-size: 0.14em; color: var(--ink); }
</style>
