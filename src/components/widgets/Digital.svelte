<script lang="ts">
  import { digital, type Parts } from '../../lib/time';

  let {
    t,
    h12,
    pad,
    seconds,
    meridiem,
    blink,
    weight,
  }: { t: Parts; h12: boolean; pad: boolean; seconds: boolean; meridiem: boolean; blink: boolean; weight: string } =
    $props();

  const d = $derived(digital(t, { h12, pad }));
  const showAp = $derived(h12 && meridiem && !!d.ap);
</script>

<span class="digital {weight}" role="timer" aria-label="{d.hh}:{d.mm}{showAp ? ' ' + d.ap : ''}">
  <span class="hm" aria-hidden="true"
    >{d.hh}<span class={['colon', { dim: blink && t.s % 2 === 1 }]}>:</span>{d.mm}</span
  >
  {#if seconds || showAp}
    <span class="tail" aria-hidden="true">
      {#if showAp}<span class="ap">{d.ap}</span>{/if}
      {#if seconds}<span class="ss">{d.ss}</span>{/if}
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
    letter-spacing: -0.02em;
    white-space: nowrap;
  }
  .thin { font-weight: 100; }
  .light { font-weight: 200; }
  .regular { font-weight: 400; }
  .bold { font-weight: 700; }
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
