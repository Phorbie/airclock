<!-- One choice from several, each shown as a live miniature of the screen. -->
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

  function key(e: KeyboardEvent) {
    const d = { ArrowRight: 1, ArrowDown: columns, ArrowLeft: -1, ArrowUp: -columns }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const i = options.findIndex((o) => o.value === value);
    const next = options[Math.min(options.length - 1, Math.max(0, i + d))];
    onchange(next.value);
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-v="${CSS.escape(next.value)}"]`)?.focus();
  }
</script>

<div class="field">
  {#if showLabel}<div class="ui-label">{label}</div>{/if}
  <div class="grid" role="radiogroup" aria-label={label} tabindex="-1" onkeydown={key} style:--cols={columns}>
    {#each options as o (o.value)}
      {const on = $derived(o.value === value)}
      <button role="radio" aria-checked={on} tabindex={on ? 0 : -1} data-v={o.value} class={['opt', { on }]} onclick={() => onchange(o.value)}>
        <span class="shot"><Thumb design={o.design} {w} {h} /></span>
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
