<!-- One choice from a few, as a row of buttons. Left and Right change it; Up and
     Down leave it for the controls above and below (lib/spatial). -->
<script lang="ts">
  interface Option {
    value: string;
    label: string;
    style?: string;
    title?: string;
  }
  let {
    options,
    value,
    onchange,
    label,
    wrap = false,
  }: { options: Option[]; value: string; onchange: (v: string) => void; label: string; wrap?: boolean } = $props();

  function key(e: KeyboardEvent) {
    const i = options.findIndex((o) => o.value === value);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const next = options[(i + d + options.length) % options.length];
    onchange(next.value);
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-v="${CSS.escape(next.value)}"]`)?.focus();
  }
</script>

<div class={['seg', { wrap }]} role="radiogroup" aria-label={label} tabindex="-1" onkeydown={key}>
  {#each options as o (o.value)}
    <button
      type="button"
      role="radio"
      aria-checked={o.value === value}
      tabindex={o.value === value ? 0 : -1}
      data-v={o.value}
      title={o.title}
      style={o.style}
      onclick={() => onchange(o.value)}>{o.label}</button
    >
  {/each}
</div>

<style>
  .seg {
    display: flex;
    padding: 3px;
    gap: 2px;
    border-radius: 10px;
    background: var(--ui-hover);
    width: 100%;
  }
  .seg.wrap { flex-wrap: wrap; }
  button {
    flex: 1 1 0;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--ui-muted);
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: background-color 120ms ease, color 120ms ease;
  }
  .wrap button { flex: 1 0 auto; }
  button:hover { color: var(--ui-fg); }
  button[aria-checked='true'] {
    background: var(--ui-raise);
    color: var(--ui-fg);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.25);
  }
</style>
