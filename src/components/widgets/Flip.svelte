<!-- Split-flap cards, one per digit. -->
<script lang="ts">
  import { digital } from '../../lib/time';
  import type { FaceProps } from './faces';
  import FlipCard from './FlipCard.svelte';

  let { t, p, seconds, h12, lowPower }: FaceProps = $props();

  const d = $derived(digital(t, { h12, pad: p.pad }));
  const ap = $derived(h12 && p.meridiem ? d.ap : '');
  const chars = (s: string) => s.split('');
</script>

<span class="flip" role="timer" aria-label="{d.hh}:{d.mm}{ap ? ' ' + ap : ''}">
  <span class="group" aria-hidden="true">
    {#each chars(d.hh) as ch, i (i)}<FlipCard {ch} still={lowPower} />{/each}
  </span>
  <span class="group" aria-hidden="true">
    {#each chars(d.mm) as ch, i (i)}<FlipCard {ch} still={lowPower} />{/each}
  </span>
  {#if seconds || ap}
    <span class="tail" aria-hidden="true">
      {#if ap}<span class="ap">{ap}</span>{/if}
      {#if seconds}
        <span class="group small">
          {#each chars(d.ss) as ch, i (i)}<FlipCard {ch} still={lowPower} />{/each}
        </span>
      {/if}
    </span>
  {/if}
</span>

<style>
  .flip {
    --card: color-mix(in srgb, var(--ink) 11%, var(--paper));
    display: inline-flex;
    align-items: stretch;
    gap: 0.12em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    font-weight: var(--wt, 300);
    letter-spacing: var(--track, 0);
  }
  .group { display: inline-flex; gap: 0.04em; }
  .tail {
    display: inline-flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: flex-start;
  }
  .ap {
    font-size: 0.24em;
    letter-spacing: 0.08em;
    font-weight: 500;
    color: var(--muted);
    margin-top: 0.1em;
  }
  .small { font-size: 0.46em; margin-top: auto; color: var(--accent); }
</style>
