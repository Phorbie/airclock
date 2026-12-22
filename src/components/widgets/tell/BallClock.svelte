<!--
  Ball clock: steel balls on three tilting rails. Each minute the lift brings
  a ball up and it rolls onto the top rail; a fifth ball tips that rail, its
  four run back to the reservoir and the new one drops to the fives rail, and
  so on down to the hours rail, where a fixed ball stands for 1 o'clock. At
  the top of the hour the whole cascade runs. The marks number each rail's
  places, so the number under the last ball on each rail reads the time, and
  count the seconds up the glass the lift's ball climbs.

  The time decides where every ball is; the change is animated only for the
  few seconds it lasts, at animation frames. Previews, low power and reduced
  motion show the rails settled.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import { useTicker } from '../../../lib/ticker.svelte';
  import { reducedMotion } from '../../../lib/motion';
  import { digital } from '../../../lib/time';
  import { BALL_GAP, BALL_R, LIFT, RAILS, ballFrame, ballScriptLength, ballsAt, prevOf } from '../../../lib/tell-physics';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, lowPower } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const id = $props.id();
  const ticker = useTicker();
  const preview = getContext<boolean>('ac:preview') ?? false;
  const still = $derived(preview || lowPower || reducedMotion());

  const b = $derived(ballsAt(t.h, t.mi));
  const ap = $derived(digital(t, { h12: true, pad: false }).ap);

  // Seconds into the minute: from the ticker, and finer at animation frames while balls move.
  const minuteStart = $derived(ticker.now - t.s * 1000);
  let fine = $state<number | null>(null);
  $effect(() => {
    const start = minuteStart;
    const end = still ? 0 : ballScriptLength(prevOf(b));
    if ((Date.now() - start) / 1000 >= end) {
      fine = null;
      return;
    }
    let raf = 0;
    const loop = () => {
      const s = (Date.now() - start) / 1000;
      fine = s < end ? s : null;
      if (s < end) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });
  const s = $derived(fine ?? t.s);
  const frame = $derived(ballFrame(b, s, still));
  const lift = $derived(frame.balls[frame.balls.length - 1]);
  const others = $derived(frame.balls.slice(0, -1));

  /** The rail's top surface, from its stop to its far end. */
  const railEnd = (k: number) => ({ x: RAILS[k].end, y: RAILS[k].stop.y - RAILS[k].slope * (RAILS[k].end - RAILS[k].stop.x) });
  /** Where a place's number sits, under the rail. */
  const label = (k: number, i: number) => {
    const r = RAILS[k];
    const along = BALL_R + i * BALL_GAP;
    return { x: r.stop.x + along, y: r.stop.y - r.slope * along + 6.2 };
  };
  const NAMES = [
    Array.from({ length: 4 }, (_, i) => String(i + 1)),
    Array.from({ length: 11 }, (_, i) => String((i + 1) * 5)),
    Array.from({ length: 12 }, (_, i) => String(i + 1)),
  ];
  /** The reservoir, two rows deep, filling from the lift's foot. */
  const spareAt = (i: number) => {
    const row = i < 14 ? 0 : 1;
    return { x: 146 - (i % 14) * BALL_GAP - row * (BALL_GAP / 2), y: 126.5 - row * 7.3 };
  };
</script>

<Reading {...props}>
  <svg class="balls" viewBox="0 0 166 136">
    <defs>
      <radialGradient id="{id}-steel" cx="0.36" cy="0.32" r="0.75">
        <stop offset="0" stop-color="#fff" stop-opacity="0.95" />
        <stop offset="0.28" class="steel-a" />
        <stop offset="1" class="steel-b" />
      </radialGradient>
      <radialGradient id="{id}-brass" cx="0.36" cy="0.32" r="0.75">
        <stop offset="0" stop-color="#fff" stop-opacity="0.9" />
        <stop offset="0.3" class="brass-a" />
        <stop offset="1" class="brass-b" />
      </radialGradient>
    </defs>

    <!-- The lift's glass tube, and the seconds up it. -->
    <rect class="tube" x={LIFT.x - 5.6} y={LIFT.top - 6} width="11.2" height={LIFT.bottom - LIFT.top + 12} rx="5.6" />
    {#if marks}
      {#each [15, 30, 45] as q}
        {const y = $derived(LIFT.bottom - ((LIFT.bottom - LIFT.top) * q) / 60)}
        <line class="tick" x1={LIFT.x - 5.6} x2={LIFT.x - 3.4} y1={y} y2={y} />
        <text class="num small" x={LIFT.x + 7.2} y={y + 1.4} text-anchor="start">{q}</text>
      {/each}
    {/if}

    <!-- The reservoir. -->
    <path class="trough" d="M30 131 L150 131.6 Q152 131.7 152 129.6" />
    {#each Array.from({ length: Math.max(0, frame.spare) }, (_, i) => i) as i}
      {const at = $derived(spareAt(i))}
      <circle class="ball" cx={at.x} cy={at.y} r={BALL_R} fill="url(#{id}-steel)" />
    {/each}

    <!-- The rails, each pivoting at its stop. -->
    {#each RAILS as r, k}
      {const end = $derived(railEnd(k))}
      <g transform="rotate({frame.tilt[k]} {r.stop.x} {r.stop.y})">
        <line class="rail" x1={r.stop.x - 1.5} y1={r.stop.y + 0.08} x2={end.x} y2={end.y} />
        <line class="post" x1={r.stop.x - 1.2} y1={r.stop.y + 0.5} x2={r.stop.x - 1.2} y2={r.stop.y - 5.6} />
      </g>
      <circle class="pivot" cx={r.stop.x} cy={r.stop.y + 2.2} r="1.3" />
      {#if marks}
        {#each NAMES[k] as name, i}
          {const at = $derived(label(k, i))}
          <text class="num" x={at.x} y={at.y} text-anchor="middle">{name}</text>
        {/each}
      {/if}
    {/each}
    {#if marks}<text class="num ap" x="6" y={RAILS[2].stop.y + 1.6}>{ap}</text>{/if}

    {#each others as ball}
      <circle class="ball" cx={ball.x} cy={ball.y} r={BALL_R} fill={ball.fixed ? `url(#${id}-brass)` : `url(#${id}-steel)`} opacity={ball.o} />
    {/each}
    {#key t.mi}
      <circle class={['ball', 'rising', { glide: fine === null && !still }]} cx={lift.x} cy="0" r={BALL_R} fill="url(#{id}-steel)" style:transform="translateY({lift.y}px)" />
    {/key}
  </svg>
</Reading>

<style>
  .balls { display: block; width: 3.6em; height: auto; overflow: visible; }
  .steel-a { stop-color: var(--ink); stop-opacity: 0.72; }
  .steel-b { stop-color: var(--ink); stop-opacity: 0.98; }
  .brass-a { stop-color: var(--accent); stop-opacity: 0.85; }
  .brass-b { stop-color: var(--accent); stop-opacity: 1; }
  .ball { stroke: var(--paper); stroke-opacity: 0.35; stroke-width: 0.3; }
  /* Between changes the lift's ball moves once a second; it glides between them. */
  .rising.glide { transition: transform 1s linear; }
  .tube { fill: var(--ink); fill-opacity: 0.04; stroke: var(--ink); stroke-opacity: 0.28; stroke-width: 0.5; }
  .trough { fill: none; stroke: var(--ink); stroke-opacity: 0.45; stroke-width: 1.1; stroke-linecap: round; }
  .rail { stroke: var(--ink); stroke-opacity: 0.7; stroke-width: 1.4; stroke-linecap: round; }
  .post { stroke: var(--ink); stroke-opacity: 0.55; stroke-width: 1.1; stroke-linecap: round; }
  .pivot { fill: var(--paper); stroke: var(--ink); stroke-opacity: 0.6; stroke-width: 0.6; }
  .tick { stroke: var(--ink); stroke-opacity: 0.5; stroke-width: 0.45; }
  .num { font-size: 4.2px; fill: var(--muted); font-family: var(--font); font-variant-numeric: tabular-nums; }
  .small { font-size: 3.6px; }
  .ap { font-size: 4.8px; letter-spacing: 0.04em; }
</style>
