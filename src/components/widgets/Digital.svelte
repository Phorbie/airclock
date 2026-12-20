<script lang="ts">
  import type { Component } from 'svelte';
  import { digital } from '../../lib/time';
  import type { FaceProps } from './faces';

  // Cells, when given, draws each run of digits so changes can animate (DigitalMotion).
  let { t, p, seconds, h12, lowPower, Cells }: FaceProps & { Cells?: Component<{ text: string; kind: string }> } =
    $props();

  const d = $derived(digital(t, { h12, pad: p.pad }));
  const showAp = $derived(h12 && p.meridiem && !!d.ap);
  const blink = $derived(p.blink && !lowPower);
</script>

<span class="digital" role="timer" aria-label="{d.hh}:{d.mm}{showAp ? ' ' + d.ap : ''}">
  <span class="hm glyph" aria-hidden="true"
    >{#if Cells}<Cells text={d.hh} kind={p.change} />{:else}{d.hh}{/if}<span
      class={['colon', { dim: blink && t.s % 2 === 1 }]}>:</span
    >{#if Cells}<Cells text={d.mm} kind={p.change} />{:else}{d.mm}{/if}</span
  >
  {#if seconds || showAp}
    <span class="tail" aria-hidden="true">
      {#if showAp}<span class="ap">{d.ap}</span>{/if}
      {#if seconds}<span class="ss">{#if Cells}<Cells text={d.ss} kind={p.change} />{:else}{d.ss}{/if}</span>{/if}
    </span>
  {/if}
</span>

<style>
  .digital {
    display: inline-flex;
    align-items: stretch;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    font-feature-settings: 'tnum' 1, 'lnum' 1;
    letter-spacing: calc(-0.02em + var(--track, 0em));
    font-weight: var(--wt, 200);
    white-space: nowrap;
  }
  .hm { display: inline-block; }
  .colon {
    display: inline-block;
    padding: 0 0.02em;
    translate: 0 -0.07em;
    transition: opacity 200ms ease;
  }
  .colon.dim { opacity: 0.15; }
  .tail {
    display: inline-flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: flex-start;
    padding: 0.16em 0 0.12em;
    margin-left: 0.09em;
    letter-spacing: 0;
  }
  .ap {
    font-size: 0.26em;
    letter-spacing: 0.08em;
    font-weight: 500;
    color: var(--muted);
    margin-top: 0.15em;
  }
  .ss {
    font-size: 0.42em;
    color: var(--accent);
    margin-top: auto;
    font-weight: inherit;
  }
</style>
