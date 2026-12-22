<!--
  Movement: an open watch movement, the dial cut away to a chapter ring. The
  center wheel turns once an hour and carries the minute hand; the third
  wheel takes the train up to the fourth, which turns once a minute and
  carries the small seconds; the escape wheel and the pallet fork let it on
  half a tooth at a time, five beats a second, while the balance swings. The
  barrel that drives it all turns slowly at the top left. The ratios are a
  real watch's, so every wheel turns at the speed it would.

  Everything turns by CSS animation, set going in step with the time and set
  again every ten minutes, so the page does no work between. Previews, low
  power and reduced motion draw the wheels where they stand, still.
-->
<script lang="ts">
  import { getContext, untrack } from 'svelte';
  import { useTicker } from '../../../lib/ticker.svelte';
  import { reducedMotion } from '../../../lib/motion';
  import { gearPath, trainAt } from '../../../lib/tell-physics';
  import type { FaceProps } from '../faces';
  import Reading from './Reading.svelte';

  let props: FaceProps = $props();
  const { t, p, lowPower } = $derived(props);
  const marks = $derived(p.reading !== 'art');
  const ticker = useTicker();
  const preview = getContext<boolean>('ac:preview') ?? false;
  const still = $derived(preview || lowPower || reducedMotion());

  // Where the arbors stand: center, third, fourth (small seconds at 6), escape, balance, pallet, barrel.
  const T = { x: 13.94, y: 20.15 }, F = { x: 0, y: 32 }, E = { x: -14, y: 41.6 }, B = { x: -34, y: 22 }, P = { x: -23.6, y: 30.6 }, BR = { x: -27, y: -27 };

  /** A wheel: toothed rim, spokes and hub, with a hole between. */
  function wheel(r: number, teeth: number, spokes: number): { rim: string; spokes: number[]; inner: number } {
    const inner = r * 0.78;
    const hole = `M${inner} 0A${inner} ${inner} 0 1 0 ${-inner} 0A${inner} ${inner} 0 1 0 ${inner} 0Z`;
    return { rim: gearPath(r, teeth) + hole, spokes: Array.from({ length: spokes }, (_, k) => (k * 360) / spokes), inner };
  }
  const CENTER = wheel(22, 80, 4), THIRD = wheel(16, 75, 5), FOURTH = wheel(15, 80, 4);
  const BARREL = gearPath(17, 62, 1.1);
  /** The escape wheel's fifteen hooked teeth. */
  const ESCAPE = (() => {
    const pt = (r: number, a: number) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
    let d = '';
    for (let i = 0; i < 15; i++) {
      const a = (i * Math.PI * 2) / 15, deg = Math.PI / 180;
      d += `${d ? 'L' : 'M'}${pt(6.4, a)}L${pt(9, a + 9 * deg)}L${pt(8.4, a + 13 * deg)}L${pt(6.4, a + 16 * deg)}`;
    }
    return d + 'Z';
  })();
  /** The hairspring: an open spiral. */
  const SPRING = (() => {
    let d = '';
    for (let k = 0; k <= 220; k++) {
      const a = (k / 220) * Math.PI * 2 * 6, r = 1.8 + (k / 220) * 5.6;
      d += `${k ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
    }
    return d;
  })();
  // The pallet fork reaches from its pivot to two stones on the escape wheel and back to the balance.
  const toward = (from: { x: number; y: number }, to: { x: number; y: number }, d: number, turn = 0) => {
    const a = Math.atan2(to.y - from.y, to.x - from.x) + (turn * Math.PI) / 180;
    return { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d };
  };
  const STONES = [toward(E, P, 8.6, 34), toward(E, P, 8.6, -34)];
  const FORK = toward(P, B, 8.4);

  // The time to start from: milliseconds into the local day, taken afresh every ten minutes.
  const epoch = $derived(Math.floor(ticker.now / 600_000));
  const msNow = () => ((t.h * 60 + t.mi) * 60 + t.s) * 1000 + Math.max(0, Math.min(999, Date.now() - ticker.now));
  const start = $derived((void epoch, untrack(msNow)));
  // Drawn still, the wheels stand where the time puts them now.
  const at = $derived(trainAt(still ? (void ticker.now, msNow()) : start));

  /** CSS for a wheel turning once in `period` seconds (`dir` -1 anticlockwise), in beats if `steps`. */
  function spin(period: number, dir: 1 | -1, angle: number, steps = 0): string {
    if (still) return `transform: rotate(${angle}deg)`;
    const phase = ((start / 1000) % period + period) % period;
    return `animation: ${dir > 0 ? 'mv-cw' : 'mv-ccw'} ${period}s ${steps ? `steps(${steps})` : 'linear'} ${-phase}s infinite`;
  }
  const swing = (amp: number, shift: number) =>
    still ? '' : `--amp: ${amp}deg; animation: mv-swing 0.2s ease-in-out ${-(((start / 1000 + shift) % 0.4) + 0.4)}s infinite alternate`;

  const hour = $derived((t.h % 12) * 30 + t.mi / 2);
  const minute = $derived(t.mi * 6 + t.s / 10);
  const NUMS = Array.from({ length: 12 }, (_, k) => k + 1);
</script>

{#snippet spokes(w: { spokes: number[]; inner: number }, width: number)}
  {#each w.spokes as a}<rect class="spoke" x={-width / 2} y={-w.inner - 0.3} width={width} height={w.inner} transform="rotate({a})" />{/each}
{/snippet}

<Reading {...props}>
  <svg class="movement" viewBox="-60 -60 120 120">
    <circle class="plate" r="57" />
    {#each [[-38, 8], [30, -30], [36, 12], [10, -44], [-8, 50], [44, 34]] as [x, y]}
      <circle class="perlage" cx={x} cy={y} r="5" />
    {/each}

    {#key epoch}
      <!-- The barrel, meshing with the center wheel. -->
      <g transform="translate({BR.x} {BR.y})">
        <g class="turn" style={spin(3600 * (17 / 22), -1, -at.center * (22 / 17))}>
          <path class="wheel" d={BARREL} />
          <circle class="cover" r="13" />
          <path class="engrave" d="M0 -9 A9 9 0 0 1 9 0" />
          <rect class="arbor" x="-2" y="-2" width="4" height="4" />
        </g>
      </g>

      <!-- The center wheel. -->
      <g class="turn" style={spin(3600, 1, at.center)}>
        <path class="wheel" d={CENTER.rim} fill-rule="evenodd" />
        {@render spokes(CENTER, 2.2)}
        <circle class="hub" r="3.4" />
      </g>

      <!-- Third wheel, with its pinion. -->
      <g transform="translate({T.x} {T.y})">
        <g class="turn" style={spin(450, -1, at.third)}>
          <path class="wheel" d={THIRD.rim} fill-rule="evenodd" />
          {@render spokes(THIRD, 1.8)}
          <path class="pinion" d={gearPath(2.6, 10, 0.7)} />
        </g>
      </g>

      <!-- The escape wheel. -->
      <g transform="translate({E.x} {E.y})">
        <g class="turn" style={spin(6, -1, at.escape, 30)}>
          <path class="wheel escape" d={ESCAPE} />
          {#each [0, 90, 180, 270] as a}<rect class="spoke" x="-0.6" y="-6.2" width="1.2" height="5" transform="rotate({a})" />{/each}
          <path class="pinion" d={gearPath(2, 8, 0.6)} />
        </g>
      </g>

      <!-- Fourth wheel: once a minute, the small seconds. -->
      <g transform="translate({F.x} {F.y})">
        <g class="turn" style={spin(60, 1, at.fourth, 300)}>
          <path class="wheel" d={FOURTH.rim} fill-rule="evenodd" />
          {@render spokes(FOURTH, 1.7)}
          <path class="pinion" d={gearPath(2.4, 10, 0.7)} />
        </g>
      </g>

      <!-- The train bridge over third, fourth and escape. -->
      <path class="bridge" d="M{T.x} {T.y}L{F.x} {F.y}L{E.x} {E.y}" />
      {#each [T, F, E] as j}<circle class="boss" cx={j.x} cy={j.y} r="3.4" />{/each}

      <!-- The pallet fork, rocking a beat at a time. -->
      <g transform="translate({P.x} {P.y})">
        <g class="rock" style={swing(6, 0.1)}>
          {#each STONES as s}
            <line class="lever" x1="0" y1="0" x2={s.x - P.x} y2={s.y - P.y} />
            <circle class="stone" cx={s.x - P.x} cy={s.y - P.y} r="0.9" />
          {/each}
          <line class="lever" x1="0" y1="0" x2={FORK.x - P.x} y2={FORK.y - P.y} />
        </g>
        <circle class="jewel" r="0.9" />
      </g>

      <!-- The balance, swinging five beats a second, and its hairspring. -->
      <g transform="translate({B.x} {B.y})">
        <g class="rock" style={swing(200, 0.1)}>
          <circle class="balance" r="12.4" />
          {#each [0, 120, 240] as a}<rect class="arm" x="-0.55" y="-12" width="1.1" height="12" transform="rotate({a})" />{/each}
          {#each Array.from({ length: 10 }, (_, k) => k * 36) as a}<circle class="screw-head" cx="0" cy="-12.9" r="0.75" transform="rotate({a})" />{/each}
        </g>
        <g class="rock" style={swing(28, 0.1)}><path class="spring" d={SPRING} /></g>
      </g>
    {/key}

    <!-- The balance cock, its jewel, and the bridges' screws and jewels. -->
    <path class="cock" d="M-45 9 Q-41 15 {B.x} {B.y}" />
    {#each [B, T, F, E, { x: 0, y: 0 }] as j}<circle class="jewel" cx={j.x} cy={j.y} r="1.25" /><circle class="glint" cx={j.x - 0.35} cy={j.y - 0.4} r="0.35" />{/each}
    {#each [[-45, 9], [6, 38], [-8, 33], [20, 27]] as [x, y]}
      <g transform="translate({x} {y})"><circle class="screw" r="1.6" /><line class="slot" x1="-1.1" x2="1.1" transform="rotate({x * 7})" /></g>
    {/each}

    <!-- The chapter ring. -->
    <path class="ring" d="M0 -56.5A56.5 56.5 0 1 0 0 56.5A56.5 56.5 0 1 0 0 -56.5ZM0 -48.5A48.5 48.5 0 1 1 0 48.5A48.5 48.5 0 1 1 0 -48.5Z" fill-rule="evenodd" />
    {#each Array.from({ length: 60 }, (_, k) => k) as k}
      <line class={['index', { major: k % 5 === 0 }]} y1={k % 5 === 0 ? -56 : -56} y2={k % 5 === 0 ? (marks ? -54 : -50.5) : -54.6} transform="rotate({k * 6})" />
    {/each}
    {#if marks}
      {#each NUMS as n}
        {const a = $derived((n * 30 * Math.PI) / 180)}
        <text class="num" x={Math.sin(a) * 51.4} y={-Math.cos(a) * 51.4 + 1.9} text-anchor="middle">{n}</text>
      {/each}
      <!-- The small seconds' track. -->
      {#each Array.from({ length: 12 }, (_, k) => k) as k}
        <line class="index" y1="-16.6" y2={k % 3 === 0 ? -14.6 : -15.6} transform="translate({F.x} {F.y}) rotate({k * 30})" />
      {/each}
    {/if}

    <!-- Hands: hours and minutes on the center wheel, seconds on the fourth. -->
    <g class="hand" style:transform="rotate({hour}deg)">
      <path d="M-1.9 4 L-2.2 -18 L0 -29 L2.2 -18 L1.9 4 Z" />
    </g>
    <g class="hand" style:transform="rotate({minute}deg)">
      <path d="M-1.4 5 L-1.5 -36 L0 -46 L1.5 -36 L1.4 5 Z" />
    </g>
    <circle class="cap" r="2.6" />
    <g transform="translate({F.x} {F.y})">
      <g class="turn" style={spin(60, 1, at.fourth, 300)}>
        <line class="seconds" y1="3.4" y2="-13" />
        <circle class="seconds-cap" r="1.2" />
      </g>
    </g>
  </svg>
</Reading>

<style>
  .movement { display: block; width: 3.4em; height: auto; overflow: visible; }
  .plate { fill: var(--ink); fill-opacity: 0.06; stroke: var(--ink); stroke-opacity: 0.3; stroke-width: 0.6; }
  .perlage { fill: none; stroke: var(--ink); stroke-opacity: 0.05; stroke-width: 0.6; }
  .wheel { fill: var(--accent); fill-opacity: 0.78; stroke: var(--ink); stroke-opacity: 0.25; stroke-width: 0.2; }
  .escape { fill-opacity: 0.9; }
  .spoke { fill: var(--accent); fill-opacity: 0.78; }
  .hub { fill: var(--accent); stroke: var(--ink); stroke-opacity: 0.3; stroke-width: 0.3; }
  .pinion { fill: var(--ink); fill-opacity: 0.55; }
  .cover { fill: var(--ink); fill-opacity: 0.1; stroke: var(--ink); stroke-opacity: 0.25; stroke-width: 0.3; }
  .engrave { fill: none; stroke: var(--ink); stroke-opacity: 0.25; stroke-width: 0.4; }
  .arbor { fill: var(--ink); fill-opacity: 0.6; }
  .bridge { fill: none; stroke: var(--ink); stroke-opacity: 0.14; stroke-width: 6.5; stroke-linecap: round; stroke-linejoin: round; }
  .boss { fill: var(--paper); fill-opacity: 0.4; stroke: var(--ink); stroke-opacity: 0.25; stroke-width: 0.4; }
  .cock { fill: none; stroke: var(--ink); stroke-opacity: 0.16; stroke-width: 5; stroke-linecap: round; }
  .lever { stroke: var(--ink); stroke-opacity: 0.6; stroke-width: 1.3; stroke-linecap: round; }
  .stone { fill: #c22a3a; }
  .balance { fill: none; stroke: var(--accent); stroke-width: 1.5; }
  .arm { fill: var(--accent); }
  .screw-head { fill: var(--accent); stroke: var(--ink); stroke-opacity: 0.4; stroke-width: 0.2; }
  .spring { fill: none; stroke: var(--ink); stroke-opacity: 0.55; stroke-width: 0.32; }
  .jewel { fill: #c22a3a; stroke: var(--ink); stroke-opacity: 0.3; stroke-width: 0.25; }
  .glint { fill: #fff; opacity: 0.75; }
  .screw { fill: var(--ink); fill-opacity: 0.5; stroke: var(--ink); stroke-opacity: 0.4; stroke-width: 0.25; }
  .slot { stroke: var(--paper); stroke-width: 0.45; }
  .ring { fill: var(--paper); fill-opacity: 0.88; stroke: var(--ink); stroke-opacity: 0.3; stroke-width: 0.4; }
  .index { stroke: var(--ink); stroke-opacity: 0.55; stroke-width: 0.35; }
  .index.major { stroke-opacity: 0.9; stroke-width: 0.9; }
  .num { font-size: 4.6px; fill: var(--ink); font-family: var(--font); font-variant-numeric: tabular-nums; }
  .hand path { fill: var(--ink); stroke: var(--paper); stroke-opacity: 0.7; stroke-width: 0.5; stroke-linejoin: round; }
  .cap { fill: var(--ink); stroke: var(--paper); stroke-opacity: 0.7; stroke-width: 0.4; }
  .seconds { stroke: var(--accent); stroke-width: 0.6; stroke-linecap: round; }
  .seconds-cap { fill: var(--accent); }
  @keyframes -global-mv-cw { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  @keyframes -global-mv-ccw { from { transform: rotate(0deg); } to { transform: rotate(-360deg); } }
  @keyframes -global-mv-swing { from { transform: rotate(calc(var(--amp) * -1)); } to { transform: rotate(var(--amp)); } }
</style>
