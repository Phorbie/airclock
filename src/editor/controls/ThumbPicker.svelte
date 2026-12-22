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
    groups,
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
    /** Families to show the options in, each under its name; options in none go last. */
    groups?: { name: string; values: string[] }[];
  } = $props();
  // One Tab stop for the lot: the chosen one, or the first.
  const chosen = $derived(options.some((o) => o.value === value));
  const sets = $derived.by(() => {
    if (!groups) return [{ name: '', items: options }];
    const by = (vs: string[]) => options.filter((o) => vs.includes(o.value)).sort((a, b) => vs.indexOf(a.value) - vs.indexOf(b.value));
    const named = groups.map((g) => ({ name: g.name, items: by(g.values) }));
    const rest = options.filter((o) => !groups.some((g) => g.values.includes(o.value)));
    return [...named, ...(rest.length ? [{ name: 'More', items: rest }] : [])].filter((s) => s.items.length);
  });
  const first = $derived(sets[0]?.items[0]?.value);

</script>

<div class="field">
  {#if showLabel}<div class="ui-label">{label}</div>{/if}
  <div class="sets" role="radiogroup" aria-label={label}>
    {#each sets as set (set.name)}
      {#if set.name}<div class="family" aria-hidden="true">{set.name}</div>{/if}
      <div class="grid" style:--cols={columns}>
        {#each set.items as o (o.value)}
          {const on = $derived(o.value === value)}
          <button role="radio" aria-checked={on} tabindex={on || (o.value === first && !chosen) ? 0 : -1} data-v={o.value} class={['opt', { on }]} onclick={() => onchange(o.value)}>
            <span class="shot" aria-hidden="true"><Thumb design={o.design} {w} {h} /></span>
            <span class="name">{o.label}</span>
          </button>
        {/each}
      </div>
    {/each}
  </div>
</div>

<style>
  .field { display: grid; gap: 6px; padding: 4px 0; }
  .sets { display: grid; gap: 8px; }
  .grid { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 8px; }
  .family { font-size: 11px; color: var(--ui-muted); margin-top: 4px; letter-spacing: 0.02em; }
  .family:first-child { margin-top: 0; }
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
