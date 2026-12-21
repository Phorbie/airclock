<!--
  Backgrounds other than a plain color: a gradient, a slow aurora, the sky as
  the sun moves, a picture or a slideshow, one of the shader scenes, or the
  night sky, solar system or Earth drawn from real positions (the last three
  kinds loaded on their own). Loaded only when a design asks for one.
-->
<script lang="ts">
  import { useTicker } from '../lib/ticker.svelte';
  import { skyNow } from '../lib/sky';
  import type { ThemeSettings } from '../lib/schema';
  import { slowly } from '../lib/slowly';
  const ticker = useTicker();

  let {
    theme,
    coords,
    still,
    onpaper,
  }: {
    theme: ThemeSettings;
    coords?: { lat: number; lon: number };
    still: boolean;
    /** The sky's middle color, for the stage's muted tones. */
    onpaper?: (color: string | null) => void;
  } = $props();

  const second = $derived(theme.bg2 ?? 'color-mix(in srgb, var(--accent-c, var(--ink)) 24%, var(--paper))');
  const minute = $derived(Math.floor(ticker.now / 60000));
  const sky = $derived(theme.background === 'sky' ? skyNow(new Date(minute * 60000), coords?.lat ?? 40, coords?.lon ?? 0) : null);
  $effect(() => {
    onpaper?.(sky?.paper ?? null);
    return () => onpaper?.(null);
  });
  let el: HTMLDivElement;
  // The aurora drifts at 8 frames a second.
  $effect(() => {
    if (theme.background === 'aurora' && !still) return slowly(el);
  });
  const GENERATIVE = ['flow', 'lava', 'waves', 'contours', 'starfield', 'bokeh', 'nebula', 'planet'];
  const SPACE = ['nightsky', 'orrery', 'earth'];
  const generative = $derived(GENERATIVE.includes(theme.background) ? import('./ambient/Generative.svelte') : null);
</script>

<div class={['backdrop', theme.background, { still }]} bind:this={el} aria-hidden="true" style:--second={second}>
  {#if theme.background === 'gradient'}
    <div class="fill gradient"></div>
  {:else if theme.background === 'aurora'}
    <div class="blob a"></div>
    <div class="blob b"></div>
    <div class="blob c"></div>
  {:else if theme.background === 'sky' && sky}
    <div class="fill" style:background="linear-gradient(to bottom, {sky.top}, {sky.horizon})"></div>
  {:else if theme.background === 'image'}
    {#await import('./ambient/Frame.svelte') then { default: Frame }}<Frame {theme} {still} />{/await}
  {:else if SPACE.includes(theme.background)}
    {#await import('./ambient/SpaceBg.svelte') then { default: SpaceBg }}
      <SpaceBg kind={theme.background} {theme} {coords} {still} />
    {/await}
  {:else if generative}
    {#await generative then { default: Generative }}
      <Generative kind={theme.background} {theme} {still} />
    {/await}
  {/if}
</div>

<style>
  .backdrop {
    position: absolute;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
  }
  .fill { position: absolute; inset: 0; }
  .gradient { background: linear-gradient(160deg, var(--paper) 15%, var(--second)); }
  .blob {
    position: absolute;
    width: 75%;
    min-height: 70%;
    aspect-ratio: 1;
    border-radius: 50%;
    opacity: 0.55;
    animation: drift 46s ease-in-out infinite alternate;
  }
  .a { left: -18%; top: -30%; background: radial-gradient(closest-side, var(--second), transparent); }
  .b {
    right: -22%;
    top: 10%;
    background: radial-gradient(closest-side, color-mix(in srgb, var(--accent-c, var(--ink)) 40%, var(--paper)), transparent);
    animation-duration: 61s;
    animation-delay: -20s;
  }
  .c {
    left: 15%;
    bottom: -45%;
    background: radial-gradient(closest-side, color-mix(in srgb, var(--second) 60%, var(--ink) 12%), transparent);
    animation-duration: 53s;
    animation-delay: -35s;
  }
  .still .blob { animation: none; }
  @keyframes drift {
    0% { transform: translate(0, 0) scale(1); }
    50% { transform: translate(12%, 8%) scale(1.12); }
    100% { transform: translate(-8%, 14%) scale(0.94); }
  }
</style>
