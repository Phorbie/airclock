<!-- A color: Auto (the theme's own), a swatch, or any color from the picker. -->
<script lang="ts">
  let {
    value,
    swatches,
    label,
    onchange,
    auto = 'Auto',
  }: { value: string | null; swatches: string[]; label: string; onchange: (v: string | null) => void; auto?: string } =
    $props();
  const custom = $derived(value !== null && !swatches.includes(value));
</script>

<div class="color" role="group" aria-label={label}>
  <div class="ui-label">{label}</div>
  <div class="swatches">
    <button
      type="button"
      class={['sw', 'auto', { on: value === null }]}
      aria-pressed={value === null}
      title="{auto}: follows the light or dark theme"
      onclick={() => onchange(null)}>{auto}</button
    >
    {#each swatches as c (c)}
      <button
        type="button"
        class={['sw', { on: value === c }]}
        aria-pressed={value === c}
        aria-label={c}
        title={c}
        style:--c={c}
        onclick={() => onchange(c)}
      ></button>
    {/each}
    <label class={['sw', 'pick', { on: custom }]} title="Any color" style:--c={custom ? value : null}>
      <span class="ui-sr">Pick any color for {label}</span>
      <input type="color" value={value ?? '#888888'} oninput={(e) => onchange(e.currentTarget.value)} />
      {#if !custom}<span aria-hidden="true">+</span>{/if}
    </label>
  </div>
</div>

<style>
  .color { display: grid; gap: 6px; padding: 4px 0; }
  .swatches { display: flex; flex-wrap: wrap; gap: 6px; }
  .sw {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--ui-fg) 22%, transparent);
    background: var(--c);
    cursor: pointer;
    padding: 0;
    position: relative;
    display: grid;
    place-items: center;
  }
  .sw.on { box-shadow: 0 0 0 2px var(--ui-bg), 0 0 0 4px var(--ui-accent); }
  .auto {
    width: auto;
    padding: 0 9px;
    border-radius: 99px;
    background: var(--ui-raise);
    font-size: 12px;
    color: var(--ui-muted);
  }
  .auto.on { color: var(--ui-fg); }
  .pick {
    background: var(--c, conic-gradient(#ff6b6b, #ffd700, #39ff88, #7fdbff, #4f8cff, #c792ea, #ff6b6b));
    color: #fff;
    font-weight: 700;
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.6);
    overflow: hidden;
  }
  .pick input {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
    height: 100%;
    cursor: pointer;
    border: 0;
    padding: 0;
  }
</style>
