<!--
  The analog face. Six dials (classic, minimal, railway, chronograph, Roman,
  Bauhaus), five hand shapes, a color per hand, and three ways for the second
  hand to move: an eased tick, a sweep, or the railway sweep that waits at 12.
-->
<script lang="ts">
  import { useTicker } from '../../lib/ticker.svelte';
  import { reducedMotion } from '../../lib/motion';
  import type { FaceProps } from './faces';
  const ticker = useTicker();

  let { t, p, seconds }: FaceProps = $props();

  const AUTO_HANDS: Record<string, string> = {
    classic: 'line', minimal: 'line', railway: 'baton', chrono: 'sword', roman: 'leaf', bauhaus: 'line',
  };
  const dial = $derived(p.dial);
  const hands = $derived(p.hands === 'auto' ? AUTO_HANDS[dial] : p.hands);
  const thin = $derived(dial === 'minimal' || dial === 'bauhaus');
  // Motion that needs animation frames falls back to ticking when the system asks for less motion.
  const motion = $derived(p.motion !== 'tick' && reducedMotion() ? 'tick' : p.motion);
  const frames = $derived(seconds && motion !== 'tick');

  $effect(() => {
    if (frames) return ticker.sweep();
  });

  // Angles only ever grow, so an eased step from 59 to 0 goes forward, not back round the dial.
  function unwrap() {
    let last = 0, turns = 0;
    return (deg: number) => {
      if (deg < last - 180) turns++;
      last = deg;
      return deg + 360 * turns;
    };
  }
  const uh = unwrap(), um = unwrap(), us = unwrap();

  const msInMinute = $derived(frames ? ticker.frame % 60000 : t.s * 1000);
  const secDeg = $derived(motion === 'railway' ? Math.min(1, msInMinute / 58500) * 360 : (msInMinute / 1000) * 6);
  const minDeg = $derived(motion === 'railway' ? t.mi * 6 : (t.mi + t.s / 60) * 6);
  const hourDeg = $derived(((t.h % 12) + t.mi / 60) * 30);
  const hour = $derived(uh(hourDeg));
  const minute = $derived(um(minDeg));
  const second = $derived(us(secDeg));

  const hourColor = $derived(p.hourColor ?? 'var(--ink)');
  const minuteColor = $derived(p.minuteColor ?? 'var(--ink)');
  const secondColor = $derived(p.secondColor ?? (dial === 'railway' ? '#e0321f' : 'var(--accent)'));

  /** A hand pointing up from the center: `len` long, `w` wide at its widest. */
  function handPath(shape: string, len: number, w: number, tail: number): string {
    switch (shape) {
      case 'baton':
        return `M${-w / 2},${tail} L${-w * 0.38},${-len} L${w * 0.38},${-len} L${w / 2},${tail} Z`;
      case 'leaf':
        return `M0,${tail} Q${w * 1.25},${-len * 0.42} 0,${-len} Q${-w * 1.25},${-len * 0.42} 0,${tail} Z`;
      case 'sword':
        return `M${-w / 2},${tail} L${-w * 0.42},${-len * 0.78} L0,${-len} L${w * 0.42},${-len * 0.78} L${w / 2},${tail} Z`;
      case 'arrow':
        return `M${-w * 0.22},${tail} L${-w * 0.22},${-len * 0.68} L${-w * 0.62},${-len * 0.66} L0,${-len} L${w * 0.62},${-len * 0.66} L${w * 0.22},${-len * 0.68} L${w * 0.22},${tail} Z`;
      default:
        return `M${-w / 2},${tail} L${-w / 2},${-len} L${w / 2},${-len} L${w / 2},${tail} Z`;
    }
  }
  const hourW = $derived(thin ? 4.6 : hands === 'line' ? 6.5 : 9);
  const minuteW = $derived(thin ? 3.2 : hands === 'line' ? 4.4 : 7);
  const hourPath = $derived(handPath(hands, 50, hourW, 12));
  const minutePath = $derived(handPath(hands, 80, minuteW, 14));

  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const polar = (i: number, of: number, r: number) => {
    const a = (i / of) * 2 * Math.PI;
    return { x: +(Math.sin(a) * r).toFixed(2), y: +(-Math.cos(a) * r).toFixed(2) };
  };
  const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
</script>

<svg class={['analog', dial]} viewBox="-100 -100 200 200" role="img" aria-label="Analog clock">
  {#if p.dialColor}<circle class="fill" r="98" fill={p.dialColor} />{/if}

  {#if dial === 'classic'}
    {#if p.ring}<circle class="ring" r="97" />{/if}
    {#each range(60) as i}
      {#if i % 5 === 0}
        <line class="mark major" y1={p.numerals ? -91 : -90} y2={p.numerals ? -83 : -77} transform="rotate({i * 6})" />
      {:else}
        <line class="mark minor" y1="-90" y2="-86" transform="rotate({i * 6})" />
      {/if}
    {/each}
    {#if p.numerals}
      {#each range(12) as i}
        {const at = $derived(polar(i || 12, 12, 69))}
        <text x={at.x} y={at.y} dy="0.35em">{i || 12}</text>
      {/each}
    {/if}
  {:else if dial === 'minimal'}
    {#each range(12) as i}
      {const at = $derived(polar(i, 12, 88))}
      <circle class="dot" cx={at.x} cy={at.y} r={i % 3 === 0 ? 3.2 : 1.9} />
    {/each}
    {#if p.numerals}
      {#each [0, 3, 6, 9] as i}
        {const at = $derived(polar(i, 12, 72))}
        <text class="light" x={at.x} y={at.y} dy="0.35em">{i || 12}</text>
      {/each}
    {/if}
  {:else if dial === 'railway'}
    {#each range(60) as i}
      {#if i % 5 === 0}
        <rect class="bar" x="-3.6" y="-95" width="7.2" height="26" transform="rotate({i * 6})" />
      {:else}
        <rect class="bar" x="-1.4" y="-95" width="2.8" height="8.5" transform="rotate({i * 6})" />
      {/if}
    {/each}
  {:else if dial === 'chrono'}
    <circle class="ring" r="97" />
    {#each range(60) as i}
      <line class={['mark', i % 5 === 0 ? 'major-thin' : 'minor']} y1="-97" y2={i % 5 === 0 ? -90 : -93} transform="rotate({i * 6})" />
    {/each}
    {#each range(12) as i}
      {const at = $derived(polar(i, 12, 83))}
      <text class="scale" x={at.x} y={at.y} dy="0.35em">{(i || 12) * 5}</text>
    {/each}
    {#each range(12) as i}
      {#if i % 3 !== 0 || i === 0 || i === 6}
        <rect class="index" x="-2.4" y="-72" width="4.8" height={i === 0 ? 18 : 13} transform="rotate({i * 30})" />
      {/if}
    {/each}
    {#each [-42, 42] as cx}
      <g transform="translate({cx} 0)">
        <circle class="sub" r="19" />
        {#each range(12) as i}
          <line class="mark minor" y1="-19" y2={i % 3 === 0 ? -14 : -16.5} transform="rotate({i * 30})" />
        {/each}
      </g>
    {/each}
    <!-- Small seconds on the left, a 24-hour hand on the right. -->
    <g transform="translate(-42 0) rotate({seconds ? (t.s * 6) : 0})">
      <line class="subhand" y1="4" y2="-16" style:stroke={secondColor} />
    </g>
    <g transform="translate(42 0) rotate({(t.h + t.mi / 60) * 15})">
      <line class="subhand" y1="4" y2="-16" />
    </g>
  {:else if dial === 'roman'}
    <circle class="ring" r="97" />
    <circle class="ring thin" r="85" />
    <circle class="ring thin" r="91" />
    {#each range(60) as i}
      <line class="mark track" y1="-91" y2="-85" transform="rotate({i * 6})" />
    {/each}
    {#each range(12) as i}
      {const at = $derived(polar(i, 12, 70))}
      <text class="roman" x={at.x} y={at.y} dy="0.36em">{ROMAN[i]}</text>
    {/each}
  {:else if dial === 'bauhaus'}
    {#each range(60) as i}
      <line class={['mark', i % 5 === 0 ? 'major-thin' : 'minor']} y1="-92" y2={i % 5 === 0 ? -84 : -88} transform="rotate({i * 6})" />
    {/each}
    {#if p.numerals}
      {#each range(12) as i}
        {const at = $derived(polar(i || 12, 12, 72))}
        <text class="light" x={at.x} y={at.y} dy="0.35em">{i || 12}</text>
      {/each}
    {/if}
  {/if}

  <g class={['hand', { eased: motion !== 'sweep' }]} style:transform="rotate({hour}deg)">
    {#if hands === 'line'}
      <line class="rod" y1="12" y2="-50" stroke={hourColor} stroke-width={hourW} />
    {:else}
      <path d={hourPath} fill={hourColor} stroke={hourColor} />
    {/if}
  </g>
  <g class={['hand', { eased: motion !== 'sweep' }]} style:transform="rotate({minute}deg)">
    {#if hands === 'line'}
      <line class="rod" y1="14" y2="-80" stroke={minuteColor} stroke-width={minuteW} />
    {:else}
      <path d={minutePath} fill={minuteColor} stroke={minuteColor} />
    {/if}
  </g>
  {#if seconds && dial !== 'chrono'}
    <g class={['hand', 'second', { eased: motion === 'tick' }]} style:transform="rotate({second}deg)" style:--sc={secondColor}>
      {#if dial === 'railway'}
        <line y1="28" y2="-58" />
        <circle cy="-60" r="8.5" />
      {:else if dial === 'bauhaus'}
        <line y1="0" y2="-88" />
        <line class="weight" y1="0" y2="24" />
      {:else}
        <line y1="22" y2="-86" />
      {/if}
      <circle r={dial === 'railway' ? 3 : 4} />
    </g>
  {:else}
    <circle class="cap" r={thin ? 3.2 : 4.5} fill={minuteColor} />
  {/if}
</svg>

<style>
  .analog {
    display: block;
    width: 3em;
    height: 3em;
    overflow: visible;
  }
  :global(.edge) .analog { width: 4em; height: 4em; }
  .ring { fill: none; stroke: var(--muted); stroke-width: 1.6; opacity: 0.7; }
  .ring.thin { stroke-width: 0.8; }
  .roman .ring { stroke: var(--ink); }
  .mark { stroke-linecap: round; }
  .major { stroke: var(--ink); stroke-width: 3.2; }
  .major-thin { stroke: var(--ink); stroke-width: 1.6; }
  .minor { stroke: var(--muted); stroke-width: 1.1; opacity: 0.8; }
  .track { stroke: var(--muted); stroke-width: 0.8; stroke-linecap: butt; }
  .dot { fill: var(--ink); }
  .bar { fill: var(--ink); }
  .index { fill: var(--ink); }
  .sub { fill: none; stroke: var(--muted); stroke-width: 1; }
  .subhand { stroke: var(--ink); stroke-width: 1.8; stroke-linecap: round; }
  text {
    fill: var(--ink);
    font-size: 17px;
    font-family: var(--font);
    font-weight: 400;
    text-anchor: middle;
    font-variant-numeric: lining-nums;
  }
  text.light { font-weight: 300; font-size: 15px; }
  text.scale { font-size: 7.5px; fill: var(--muted); }
  text.roman { font-size: 15px; letter-spacing: -0.04em; }
  .hand path { stroke-width: 0.6; stroke-linejoin: round; }
  .rod { stroke-linecap: round; }
  .hand.eased { transition: transform 220ms cubic-bezier(0.3, 1.7, 0.5, 1); }
  .second line { stroke: var(--sc); stroke-width: 1.6; stroke-linecap: round; }
  .second .weight { stroke-width: 4.5; }
  .second circle { fill: var(--sc); }
  .railway .second line { stroke-width: 2.6; stroke-linecap: butt; }
  .cap { stroke: none; }
</style>
