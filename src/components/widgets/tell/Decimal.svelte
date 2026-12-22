<!--
  Decimal time: other ways to count the day. The share of it gone, in
  percent. French decimal time, as the Republic decreed in 1793: 10 hours of
  100 minutes of 100 seconds. Beats, 1,000 a day and the same everywhere,
  counted from midnight in Central Europe. Unix time, the seconds since 1970
  that computers count by. The marks name the unit and show the day as a
  scale.
-->
<script lang="ts">
  import { centibeats, decimalTime, percentOf, secondOfDay, unixSeconds } from '../../../lib/tell-math';
  import { useTicker } from '../../../lib/ticker.svelte';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, seconds } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const unit = $derived(String(p.unit ?? 'percent'));
  const ticker = useTicker();

  const pad = (n: number, w = 2) => String(n).padStart(w, '0');

  interface Shown {
    pre?: string;
    main: string;
    tail?: string;
    after?: string;
    /** How far through the day, 0 to 1, for the scale; none for Unix time. */
    f?: number;
    ticks?: number[];
    of?: number;
    name: string;
    /** Characters to leave room for, so the type keeps its size as digits come and go. */
    room: number;
  }

  const shown = $derived.by((): Shown => {
    const f = secondOfDay(t) / 86400;
    if (unit === 'decimal') {
      const d = decimalTime(t);
      return {
        main: `${d.h}:${pad(d.m)}`, tail: seconds ? `:${pad(d.s)}` : '',
        f, of: 10, ticks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        name: 'decimal hours: 10 a day, 100 minutes each', room: seconds ? 7 : 4,
      };
    }
    if (unit === 'beats') {
      const cb = centibeats(ticker.now);
      return {
        pre: '@', main: pad(Math.floor(cb / 100), 3), tail: seconds ? `.${pad(cb % 100)}` : '',
        f: cb / 100000, of: 1000, ticks: [0, 250, 500, 750, 1000],
        name: 'beats: 1,000 a day, the same everywhere', room: seconds ? 7 : 4,
      };
    }
    if (unit === 'unix') {
      const s = String(unixSeconds(ticker.now));
      return { main: s.replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009'), name: 'seconds since 1 January 1970, UTC', room: 11.5 };
    }
    const text = percentOf(t, seconds ? 3 : 2);
    return { main: text, after: '%', f, of: 100, ticks: [0, 25, 50, 75, 100], name: 'of the day gone', room: seconds ? 7 : 6 };
  });
</script>

<Reading {...props}>
  <div class={['decimal', unit]}>
    <div class="value" style:min-width="{shown.room * 0.6}em">
      {#if shown.pre}<span class="pre">{shown.pre}</span>{/if}<span>{shown.main}</span>{#if shown.tail}<span class="tail">{shown.tail}</span>{/if}{#if shown.after}<span class="after">{shown.after}</span>{/if}
    </div>
    {#if marks}
      {#if shown.f !== undefined && shown.ticks}
        <svg class="scale" viewBox="-3 0 106 10">
          <rect class="track" width="100" height="2.2" rx="1.1" />
          <rect class="fill" width={Math.max(2.2, shown.f * 100)} height="2.2" rx="1.1" />
          {#each shown.ticks as k (k)}
            {const x = $derived((k / shown.of!) * 100)}
            <line x1={x} x2={x} y1="3.2" y2="4.4" />
            {#if shown.ticks.length < 8 || k % 5 === 0}<text {x} y="8.6">{k}</text>{/if}
          {/each}
        </svg>
      {/if}
      <div class="name">{shown.name}</div>
    {/if}
  </div>
</Reading>

<style>
  .decimal { display: flex; flex-direction: column; align-items: center; }
  .value {
    font-size: 0.6em;
    line-height: 1.05;
    font-variant-numeric: tabular-nums lining-nums;
    white-space: nowrap;
    text-align: center;
  }
  .unix .value { font-size: 0.46em; }
  .pre, .after { color: var(--muted); }
  .pre { margin-right: 0.04em; }
  .after { font-size: 0.6em; margin-left: 0.06em; }
  .tail { font-size: 0.6em; color: var(--muted); }
  .scale { display: block; width: 3.2em; height: auto; margin-top: 0.14em; overflow: visible; }
  .track { fill: var(--faint); }
  .fill { fill: var(--accent); }
  line { stroke: var(--muted); stroke-width: 0.35; }
  text {
    fill: var(--muted);
    font-size: 3.4px;
    font-family: var(--font);
    text-anchor: middle;
    font-variant-numeric: tabular-nums;
  }
  .name {
    margin-top: 0.3em;
    font-size: 0.15em;
    color: var(--muted);
    white-space: nowrap;
  }
</style>
