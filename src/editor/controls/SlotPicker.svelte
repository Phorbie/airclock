<!-- Where a widget sits: the nine slots as a small map of the screen. -->
<script lang="ts">
  import { SLOTS, type Slot } from '../../lib/schema';

  const NAMES: Record<Slot, string> = {
    tl: 'Top left', tc: 'Top center', tr: 'Top right',
    ml: 'Middle left', c: 'Center', mr: 'Middle right',
    bl: 'Bottom left', bc: 'Bottom center', br: 'Bottom right',
  };
  let { value, onchange, counts }: { value: Slot; onchange: (s: Slot) => void; counts: Record<string, number> } = $props();
</script>

<div class="map" role="radiogroup" aria-label="Position">
  {#each SLOTS as s (s)}
    <button
      type="button"
      role="radio"
      class={s}
      aria-checked={s === value}
      aria-label={NAMES[s]}
      title={NAMES[s]}
      onclick={() => onchange(s)}
    >
      {#if (counts[s] ?? 0) > 0}<span class={['dot', { many: (counts[s] ?? 0) > 1 }]}></span>{/if}
    </button>
  {/each}
</div>

<style>
  .map {
    display: grid;
    grid-template-columns: 1fr 1.6fr 1fr;
    grid-template-rows: 1fr 1.6fr 1fr;
    gap: 3px;
    width: 120px;
    aspect-ratio: 16 / 10;
    padding: 3px;
    border-radius: 9px;
    background: var(--ui-hover);
  }
  button {
    border: 0;
    border-radius: 5px;
    background: var(--ui-raise);
    cursor: pointer;
    display: grid;
    place-items: center;
    padding: 0;
  }
  button:hover { background: color-mix(in srgb, var(--ui-accent) 25%, var(--ui-raise)); }
  button[aria-checked='true'] { background: var(--ui-accent); }
  .dot { width: 5px; height: 5px; border-radius: 50%; background: var(--ui-faint); }
  .dot.many { box-shadow: 7px 0 0 var(--ui-faint); translate: -3.5px 0; }
  [aria-checked='true'] .dot { background: #fff; }
  [aria-checked='true'] .dot.many { box-shadow: 7px 0 0 #fff; }
</style>
