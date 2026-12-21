<!-- Days, hours and minutes to a moment in a zone, or since it. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { formatDate, parts, zoneTz } from '../../lib/time';
  import { dayGap, durationParts, newYear, zonedTime } from '../../lib/days';
  import type { Zone } from '../../lib/schema';
  import type { CountdownProps } from '../../lib/schema-more';
  const ticker = useTicker();

  let { p, firstZone, edge, lowPower }: { p: CountdownProps; firstZone: Zone; edge: boolean; lowPower: boolean } = $props();

  onMount(() => ticker.use());

  const tz = $derived(zoneTz(p.zone === 'clock' ? firstZone : p.zone));
  const today = $derived(parts(new Date(ticker.now), tz));
  const target = $derived(p.to || newYear(today));
  const at = $derived(zonedTime(target, tz));
  const ms = $derived(at - ticker.now);
  const past = $derived(ms <= 0);
  const nums = $derived(
    durationParts(ms, p.units, p.seconds && !lowPower, Math.abs(dayGap(today, parts(new Date(at), tz)))),
  );
  const message = $derived(past && p.after === 'message');
  const head = $derived(p.label || `${past ? 'Since' : 'Until'} ${formatDate(new Date(at), tz, 'med')}`);
  const spoken = $derived(message ? p.done || 'Now' : `${nums.map((n) => `${n.v} ${n.u}`).join(' ')} ${past ? 'since' : 'until'} ${head}`);
</script>

<div class={['countdown', { edge }]} role="timer" aria-label={spoken}>
  <div class="head">{head}</div>
  {#if message}
    <div class="msg glyph">{p.done || 'Now'}</div>
  {:else}
    <div class={['nums', { four: nums.length === 4 }]} aria-hidden="true">
      {#each nums as n, i (i)}
        <div class="part">
          <span class="v glyph">{n.v}</span>
          {#if p.captions}<span class="u">{n.u}</span>{/if}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .countdown {
    display: flex;
    flex-direction: column;
    align-items: inherit;
    line-height: 1;
    white-space: nowrap;
  }
  .head { font-size: 0.2em; color: var(--muted); margin-bottom: 0.5em; letter-spacing: 0.01em; }
  .nums { display: flex; gap: 0.32em; align-items: flex-start; }
  .part { display: flex; flex-direction: column; align-items: center; }
  .v {
    font-size: 1em;
    font-weight: var(--wt, 200);
    font-variant-numeric: lining-nums tabular-nums;
    letter-spacing: calc(-0.02em + var(--track, 0em));
  }
  .u {
    font-size: 0.13em;
    margin-top: 0.7em;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.12em;
  }
  .msg { font-size: 0.8em; font-weight: var(--wt, 300); }
  /* On a tall screen four numbers go two by two, so each can be bigger. */
  @container (aspect-ratio < 0.8) {
    .countdown:not(.edge) .nums.four { display: grid; grid-template-columns: repeat(2, auto); row-gap: 0.12em; }
  }
  /* At an edge the numbers are a few times the corner text. */
  .edge .head { font-size: 0.85em; margin-bottom: 0.25em; }
  .edge .v { font-size: 2.4em; }
  .edge .u { font-size: 0.6em; margin-top: 0.3em; }
  .edge .nums { gap: 0.9em; }
  .edge .msg { font-size: 2em; }
</style>
