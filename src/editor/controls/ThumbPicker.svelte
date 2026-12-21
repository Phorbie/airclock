<!-- One choice from several, each shown as a live miniature of the screen. The
     arrows move between them without choosing (lib/spatial), so a slow TV does
     not redraw the clock at every step; Enter or OK chooses. -->
<script lang="ts">
  import type { Design } from '../../lib/schema';
  import Thumb from '../../components/Thumb.svelte';

  let {
    label,
    value,
    options,
    onchange,
    w = 480,
    h = 300,
    columns = 4,
    showLabel = true,
  }: {
    label: string;
    /** Off when a heading above already names the choice. */
    showLabel?: boolean;
    value: string;
    options: { value: string; label: string; design: Design }[];
    onchange: (v: string) => void;
    /** The virtual screen each miniature is laid out at. */
    w?: number;
    h?: number;
    columns?: number;
  } = $props();
  // One Tab stop for the lot: the chosen one, or the first.
  const chosen = $derived(options.some((o) => o.value === value));

</script>

<div class="field">
  {#if showLabel}<div class="ui-label">{label}</div>{/if}
  <div class="grid" role="radiogroup" aria-label={label} style:--cols={columns}>
    {#each options as o, i (o.value)}
      {const on = $derived(o.value === value)}
      <button role="radio" aria-checked={on} tabindex={on || (i === 0 && !chosen) ? 0 : -1} data-v={o.value} class={['opt', { on }]} onclick={() => onchange(o.value)}>
        <span class="shot" aria-hidden="true"><Thumb design={o.design} {w} {h} /></span>
        <span class="name">{o.label}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .field { display: grid; gap: 6px; padding: 4px 0; }
  .grid { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 8px; }
  .opt {
    display: grid;
    gap: 4px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    color: var(--ui-muted);
    font-size: 11.5px;
    min-width: 0;
  }
  .shot {
    display: block;
    border-radius: 7px;
    overflow: hidden;
    border: 1px solid var(--ui-line);
    transition: box-shadow 120ms ease;
  }
  .opt:hover .shot { box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-accent) 45%, transparent); }
  .on .shot { box-shadow: 0 0 0 2px var(--ui-accent); }
  .on { color: var(--ui-fg); }
  .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
