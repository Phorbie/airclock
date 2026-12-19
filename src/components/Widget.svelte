<script lang="ts">
  import { getContext } from 'svelte';
  import type { Widget, Zone } from '../lib/schema';
  import Clock from './widgets/Clock.svelte';
  import DateWidget from './widgets/DateWidget.svelte';
  import Logo from './widgets/Logo.svelte';

  let {
    w,
    edge,
    firstZone,
    several,
    lowPower,
    kiosk,
  }: { w: Widget; edge: boolean; firstZone: Zone; several: boolean; lowPower: boolean; kiosk: boolean } = $props();
  const preview = getContext<boolean>('ac:preview');
</script>

<div class={['widget', w.type, { edge }]} data-wid={w.id} style:--size={edge ? w.size : null}>
  {#if w.type === 'clock'}
    <Clock p={w.props as any} {edge} {several} {lowPower} />
  {:else if w.type === 'date'}
    <DateWidget p={w.props as any} {firstZone} {edge} />
  {:else if w.type === 'weather'}
    <!-- Loaded on demand: most designs have no weather. -->
    {#await import('./widgets/Weather.svelte') then { default: Weather }}
      <Weather p={w.props as any} {edge} />
    {/await}
  {:else if w.type === 'logo'}
    <Logo link={!kiosk && !preview} />
  {/if}
</div>

<style>
  /* A flex column, not inline content: inline boxes would sit on a line as tall as the digits. */
  .widget {
    display: flex;
    flex-direction: column;
    align-items: inherit;
  }
  .widget.edge {
    font-size: calc(1em * var(--size, 1));
    max-width: 100%;
  }
</style>
