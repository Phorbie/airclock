<!--
  Equation: each minute, a sum that comes to the hour and one that comes to
  the minutes, such as (5 + 1) × 2 : 6 × 7. Easy sums take one step, medium
  two, hard ones use powers, roots and factorials. Every screen shows the same
  sums at the same minute. With marks the sums are named, and their answers
  appear small halfway through the minute, after time to work them out.
-->
<script lang="ts">
  import { equation, tokens, type Level, type Tok } from '../../../lib/tell-math';
  import { digital } from '../../../lib/time';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, h12, lowPower } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const level = $derived((p.level ?? 'easy') as Level);

  const sums = $derived(equation(t, h12, level));
  const parts = $derived(sums.map(tokens));
  const answers = $derived([h12 ? t.h % 12 || 12 : t.h, t.mi]);
  // Halfway through the minute, or at once where the clock wakes only once a minute.
  const shown = $derived(p.reading === 'time' || (marks && (lowPower || t.s >= 30)));
  const ap = $derived(h12 ? digital(t, { h12, pad: false }).ap : '');
  // Room for the longest sum of the level, so the type does not change size every minute.
  const room = $derived(level === 'easy' ? 3.4 : 5.8);
</script>

{#snippet sum(list: Tok[], which: string)}
  <span class="sum {which}" style:min-width="{room}em">
    {#each list as x, i (i)}<span class={x.k}>{x.t}</span>{/each}
  </span>
{/snippet}

<Reading {...props}>
  <div class={['equation', level]}>
    {@render sum(parts[0], 'h')}
    <span class="colon">:</span>
    {@render sum(parts[1], 'm')}
    {#if ap}<span class="ap">{ap}</span>{/if}
    {#if marks}
      <span class="cap h">hours{#if shown}<b>{` = ${answers[0]}`}</b>{/if}</span>
      <span class="gap"></span>
      <span class="cap m">minutes{#if shown}<b>{` = ${String(answers[1]).padStart(2, '0')}`}</b>{/if}</span>
    {/if}
  </div>
</Reading>

<style>
  .equation {
    display: grid;
    grid-template-columns: auto auto auto auto;
    align-items: baseline;
    justify-items: center;
    column-gap: 0.12em;
    row-gap: 0.06em;
    font-size: 0.5em;
    line-height: 1.15;
    font-variant-numeric: tabular-nums lining-nums;
    white-space: nowrap;
  }
  .sum { display: inline-block; text-align: center; }
  .op { margin: 0 0.2em; }
  .paren { color: var(--muted); }
  .root { margin-right: 0.02em; }
  .rad {
    text-decoration: overline;
    text-decoration-thickness: 0.06em;
  }
  .post { font-size: 0.92em; }
  .colon { color: var(--muted); padding: 0 0.22em; }
  .ap { font-size: 0.38em; color: var(--muted); align-self: center; }
  .cap {
    font-size: 0.3em;
    color: var(--muted);
    letter-spacing: 0.02em;
  }
  .cap b { font-weight: inherit; color: var(--accent); white-space: pre; }
  /* On a tall screen the sums go one above the other, so each can be bigger. */
  @container (aspect-ratio < 0.8) {
    .equation { grid-template-columns: auto; row-gap: 0.02em; }
    .colon, .gap { display: none; }
    .sum.h { order: 1; }
    .cap.h { order: 2; margin-bottom: 0.35em; }
    .sum.m { order: 3; }
    .cap.m { order: 4; }
    .ap { order: 5; margin-top: 0.3em; }
  }
</style>
