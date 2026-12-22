<!--
  The nine slots. Top and bottom bands get the same height and the side
  columns the same width, so the center is always the true center of the
  screen. Widgets outside the center are sized from the stage's container
  (container query units), so a stage renders the same full screen, in the
  editor beside a panel, or as a scaled-down preview; the center is sized by
  Fit. The theme is scoped to the stage, so previews of different designs can
  share a page.
-->
<script lang="ts">
  import { setContext } from 'svelte';
  import type { Design, Slot, Widget as W, Zone } from '../lib/schema';
  import Fit from './Fit.svelte';
  import Widget from './Widget.svelte';
  import { fontAttrs } from '../lib/fonts';
  import { tickerFor } from '../lib/ticker.svelte';
  import { daylight } from '../lib/sun';
  import { homeCoords } from '../lib/home';
  import { reducedMotion } from '../lib/motion';
  import { watchSizes } from '../lib/sizes';

  let {
    design,
    preview = false,
    scale = 1,
  }: {
    design: Design;
    preview?: boolean;
    /** How much a preview is shrunk on screen: its backgrounds draw no finer than that. */
    scale?: number;
  } = $props();
  // Previews never ask for location or fetch weather, and their logo is not a link.
  // svelte-ignore state_referenced_locally
  setContext('ac:preview', preview);
  setContext('ac:scale', () => Math.min(1, scale || 1));
  // svelte-ignore state_referenced_locally
  const ticker = tickerFor(preview);
  setContext('ac:ticker', ticker);

  const by = (slot: Slot) => design.widgets.filter((w) => w.slot === slot);
  const clocks = $derived(design.widgets.filter((w) => w.type === 'clock'));
  const firstZone = $derived((clocks[0]?.props.zone as Zone | undefined) ?? 'local');
  const several = $derived(clocks.length > 1);

  let topH = $state(0);
  let botH = $state(0);
  let topK = $state(1);
  let botK = $state(1);
  // Not there in a free layout.
  let topEl = $state<HTMLDivElement>();
  let botEl = $state<HTMLDivElement>();

  /**
   * How much a band must shrink so its three slots fit side by side with the
   * middle one centered, and it takes at most 30% of the screen's height.
   */
  function bandScale(band: HTMLElement, k: number): number {
    const widths = Array.from(band.children, (slot) =>
      Math.max(0, ...Array.from(slot.children, (w) => (w as HTMLElement).offsetWidth / k)),
    );
    const gapPx = parseFloat(getComputedStyle(band).columnGap) / k || 0;
    const [l, c, r] = widths;
    const need = c ? 2 * Math.max(l, r) + c + 2 * gapPx : l + r + (l && r ? gapPx : 0);
    const kw = need > band.clientWidth ? band.clientWidth / need : 1;
    const tall = band.offsetHeight / k;
    const maxH = (band.parentElement?.clientHeight ?? 0) * 0.3;
    const kh = maxH && tall > maxH ? maxH / tall : 1;
    const s = Math.min(kw, kh);
    return s >= 1 ? 1 : Math.max(0.45, Math.floor(s * 100) / 100);
  }

  // A free layout (each widget in a box of its own) loads its own stage part.
  const free = $derived(design.display.layout === 'free' ? import('./Free.svelte') : null);

  $effect(() => {
    void design;
    const top = topEl, bot = botEl;
    if (free || !top || !bot) return;
    const measure = () => {
      topK = bandScale(top, topK);
      botK = bandScale(bot, botK);
    };
    const watched: Element[] = [];
    for (const band of [top, bot]) {
      watched.push(band);
      for (const slot of band.children) watched.push(...slot.children);
    }
    return watchSizes(watched, measure);
  });
  let leftW = $state(0);
  let rightW = $state(0);
  let leftEl = $state<HTMLDivElement>();
  let rightEl = $state<HTMLDivElement>();
  // Read in the shared observer's batch: bind:clientWidth reads once on mount too,
  // which forces a layout for every preview that is built.
  $effect(() =>
    free || !topEl || !botEl || !leftEl || !rightEl
      ? undefined
      : watchSizes([topEl, botEl, leftEl, rightEl], () => {
          topH = topEl!.clientHeight;
          botH = botEl!.clientHeight;
          leftW = leftEl!.clientWidth;
          rightW = rightEl!.clientWidth;
        }),
  );
  let gap = $state(0);
  let probe: HTMLDivElement;

  $effect(() => {
    void design.display.scale;
    return watchSizes([probe], () => (gap = probe.offsetWidth));
  });

  const font = $derived(fontAttrs(design.theme.font));

  // Sun mode and the sky background follow the sun where the design is.
  const theme = $derived(design.theme);
  const sky = $derived(theme.background === 'sky');
  const sunny = $derived(theme.mode === 'sun' || sky);
  // The night sky and the Earth need the place too; every space background is dark.
  const space = $derived(['nightsky', 'orrery', 'earth', 'nebula', 'planet'].includes(theme.background));
  const coords = $derived(sunny || theme.background === 'nightsky' || theme.background === 'earth' ? homeCoords(design) : undefined);
  $effect(() => {
    if (sunny) return ticker.use();
  });
  const minute = $derived(Math.floor(ticker.now / 60000));
  // True black for OLED screens: dark, on #000, with no backdrop. The sky and the stars are dark too.
  const oled = $derived(design.display.oled);
  const mode = $derived.by(() => {
    if (sky || space || oled || theme.background === 'starfield') return 'dark';
    if (theme.mode !== 'sun') return theme.mode;
    if (!coords) return 'auto';
    return daylight(new Date(minute * 60000), coords.lat, coords.lon) === 'day' ? 'light' : 'dark';
  });
  let skyPaper = $state<string | null>(null);
  const backdrop = $derived(theme.background === 'solid' || oled ? null : import('./Backdrop.svelte'));
  // Rain, snow, fog and stars over the background; true black keeps the screen black.
  const weather = $derived(theme.weather === 'off' || oled ? null : import('./ambient/Weatherfx.svelte'));
  const still = $derived(preview || design.display.lowPower || reducedMotion());
  const band = $derived(Math.max(topH, botH));
  const side = $derived(Math.max(leftW, rightW));
</script>

{#snippet slot(name: Slot, edge = true)}
  {#each by(name) as w (w.id)}
    <Widget {w} {edge} {firstZone} {several} lowPower={design.display.lowPower} kiosk={design.display.kiosk} />
  {/each}
{/snippet}

<div
  class={['stage', 'scope', { preview }]}
  data-theme={mode}
  data-font={font.attr}
  style:--font={font.stack}
  style:--fg-c={design.theme.fg}
  style:--bg-c={oled ? '#000' : (sky && skyPaper) || design.theme.bg}
  style:--accent-c={design.theme.accent}
  style:--scale={design.display.scale}
  style:--band="{band && !free ? band + gap : 0}px"
  style:--side="{side && !free ? side + gap : 0}px"
>
  <div class="probe" bind:this={probe} aria-hidden="true"></div>
  {#if backdrop}
    {#await backdrop then { default: Backdrop }}
      <Backdrop {theme} {coords} {still} onpaper={(c) => (skyPaper = c)} />
    {/await}
  {/if}
  {#if weather}
    {#await weather then { default: Weatherfx }}<Weatherfx {design} {still} />{/await}
  {/if}
  {#if free}
    {#await free then { default: Free }}<Free {design} {firstZone} {several} />{/await}
  {:else}
  <div class="band top" bind:this={topEl} style:--k={topK}>
    <div class="slot tl" data-slot="tl">{@render slot('tl')}</div>
    <div class="slot tc" data-slot="tc">{@render slot('tc')}</div>
    <div class="slot tr" data-slot="tr">{@render slot('tr')}</div>
  </div>
  <div class="mid">
    <div class="slot ml" data-slot="ml" bind:this={leftEl}>{@render slot('ml')}</div>
    <div class="center" data-slot="c">
      <Fit widgets={by('c')} fill={design.display.fill} arrange={design.display.arrange}>
        {#snippet item(w: W)}
          <Widget {w} edge={false} {firstZone} {several} lowPower={design.display.lowPower} kiosk={design.display.kiosk} />
        {/snippet}
      </Fit>
    </div>
    <div class="slot mr" data-slot="mr" bind:this={rightEl}>{@render slot('mr')}</div>
  </div>
  <div class="band bottom" bind:this={botEl} style:--k={botK}>
    <div class="slot bl" data-slot="bl">{@render slot('bl')}</div>
    <div class="slot bc" data-slot="bc">{@render slot('bc')}</div>
    <div class="slot br" data-slot="br">{@render slot('br')}</div>
  </div>
  {/if}
</div>

<style>
  .stage {
    --edge: calc(clamp(13px, 0.85vw + 0.85vh + 3px, 46px) * var(--scale, 1));
    --edge: calc(clamp(13px, 0.85cqw + 0.85cqh + 3px, 46px) * var(--scale, 1));
    --pad: max(14px, calc(var(--edge) * 1.15));
    position: absolute;
    inset: 0;
    overflow: hidden;
    isolation: isolate;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--font);
    transition: background-color 300ms ease, color 300ms ease;
    display: grid;
    grid-template-rows: var(--band) minmax(0, 1fr) var(--band);
    padding: max(var(--pad), env(safe-area-inset-top)) max(var(--pad), env(safe-area-inset-right))
      max(var(--pad), env(safe-area-inset-bottom)) max(var(--pad), env(safe-area-inset-left));
    font-size: var(--edge);
    line-height: 1.25;
    user-select: none;
    -webkit-user-select: none;
  }
  .preview { pointer-events: none; }
  .probe {
    position: absolute;
    width: calc(var(--edge) * 0.9);
    height: 0;
    visibility: hidden;
  }
  .band {
    font-size: calc(1em * var(--k, 1));
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: var(--edge);
    min-width: 0;
  }
  .top { align-self: start; align-items: start; }
  .bottom { align-self: end; align-items: end; }
  .slot {
    display: flex;
    flex-direction: column;
    gap: 0.6em;
    min-width: 0;
  }
  .tl, .bl, .ml { align-items: flex-start; text-align: left; }
  .tc, .bc { align-items: center; text-align: center; }
  .tr, .br, .mr { align-items: flex-end; text-align: right; justify-self: end; }
  .mid {
    display: grid;
    grid-template-columns: var(--side) minmax(0, 1fr) var(--side);
    align-items: center;
    min-height: 0;
  }
  .ml, .mr { width: max-content; }
  .mr { grid-column: 3; }
  .center {
    grid-column: 2;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }
</style>
