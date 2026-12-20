<script lang="ts">
  import { getContext } from 'svelte';
  import type { Widget, Zone } from '../lib/schema';
  import { fontAttrs, WEIGHTS } from '../lib/fonts';
  import Clock from './widgets/Clock.svelte';
  import DateWidget from './widgets/DateWidget.svelte';
  import Logo from './widgets/Logo.svelte';
  import { moreView } from './widgets/more';

  let {
    w,
    edge,
    firstZone,
    several,
    lowPower,
    kiosk,
  }: { w: Widget; edge: boolean; firstZone: Zone; several: boolean; lowPower: boolean; kiosk: boolean } = $props();
  const preview = getContext<boolean>('ac:preview');
  // Per-widget style (schema LOOK): font, weight, width, letter spacing, colors, gradient, glow.
  const look = $derived(w.props as Record<string, any>);
  const font = $derived(fontAttrs(look.font ?? ''));
  const type = $derived(w.type);
  const more = $derived(moreView(type));
</script>

<div
  class={['widget', w.type, { edge, gradient: look.gradient, glow: look.glow }]}
  data-wid={w.id}
  data-font={font.attr}
  style:--font={font.stack}
  style:--size={edge ? w.size : null}
  style:--w-ink={look.color}
  style:--w-accent={look.accent}
  style:--wt={WEIGHTS[look.weight]}
  style:--track={look.tracking ? look.tracking + 'em' : null}
  style:font-stretch={look.width && look.width !== 100 ? look.width + '%' : null}
>
  {#if w.type === 'clock'}
    <Clock p={w.props as any} {edge} {several} {lowPower} />
  {:else if w.type === 'date'}
    <DateWidget p={w.props as any} {firstZone} {edge} />
  {:else if w.type === 'weather'}
    <!-- Loaded on demand: most designs have no weather. -->
    {#await import('./widgets/Weather.svelte') then { default: Weather }}
      <Weather p={w.props as any} {edge} />
    {/await}
  {:else if w.type === 'progress'}
    {#await import('./widgets/Progress.svelte') then { default: Progress }}
      <Progress p={w.props as any} {firstZone} {edge} />
    {/await}
  {:else if w.type === 'logo'}
    <Logo link={!kiosk && !preview} />
  {:else if more}
    {#await more then View}
      <View p={w.props} id={w.id} {firstZone} {edge} {lowPower} />
    {/await}
  {/if}
</div>

<style>
  /* A flex column, not inline content: inline boxes would sit on a line as tall as the digits. */
  .widget {
    /* Colors are worked out again here so a widget's own color and accent carry into its muted tones. */
    --ink: var(--w-ink, var(--fg-c, var(--fg)));
    --muted: color-mix(in srgb, var(--ink) 52%, var(--paper));
    --faint: color-mix(in srgb, var(--ink) 18%, var(--paper));
    --accent: var(--w-accent, var(--accent-c, var(--muted)));
    display: flex;
    flex-direction: column;
    align-items: inherit;
    color: var(--ink);
    font-family: var(--font);
    font-weight: var(--wt);
    letter-spacing: var(--track);
  }
  .glow {
    --glow: color-mix(in srgb, var(--w-accent, var(--accent-c, var(--ink))) 65%, transparent);
    filter: drop-shadow(0 0 0.04em var(--glow)) drop-shadow(0 0 0.22em var(--glow));
  }
  /* Inline-block pieces (the colon, animated digits) paint their own copy of the gradient. */
  .gradient :global(.glyph),
  .gradient :global(.glyph *) {
    background: linear-gradient(to bottom, var(--ink) 10%, var(--accent));
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .widget.edge {
    font-size: calc(1em * var(--size, 1));
    max-width: 100%;
  }
</style>
