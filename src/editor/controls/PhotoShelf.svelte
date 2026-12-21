<!-- The photos kept on this device for the photo frame: add, look over, remove. -->
<script lang="ts">
  import { onMount } from 'svelte';

  type Lib = typeof import('../../lib/photos');
  let lib: Lib | undefined;
  let items = $state<{ id: string; url: string }[]>([]);
  let busy = $state(false);
  let input: HTMLInputElement;

  async function refresh() {
    lib ??= await import('../../lib/photos');
    const all = await lib.list();
    const had = new Map(items.map((i) => [i.id, i.url]));
    items = all.map((p) => ({ id: p.id, url: had.get(p.id) ?? URL.createObjectURL(p.blob) }));
    for (const [id, url] of had) if (!all.some((p) => p.id === id)) URL.revokeObjectURL(url);
  }

  onMount(() => {
    refresh();
    addEventListener('ac:photos', refresh);
    return () => {
      removeEventListener('ac:photos', refresh);
      items.forEach((i) => URL.revokeObjectURL(i.url));
    };
  });

  async function picked() {
    if (!input.files?.length || !lib) return;
    busy = true;
    await lib.add(Array.from(input.files));
    input.value = '';
    busy = false;
  }
</script>

<div class="shelf">
  <div class="row">
    <button class="ui-btn" type="button" disabled={busy} onclick={() => input.click()}>{busy ? 'Adding…' : 'Add photos'}</button>
    <span class="count">{items.length ? `${items.length} on this device` : 'None yet'}</span>
    {#if items.length}
      <button class="ui-link" type="button" onclick={() => lib?.clear()}>Remove all</button>
    {/if}
  </div>
  <input bind:this={input} type="file" accept="image/*" multiple hidden onchange={picked} />
  {#if items.length}
    <div class="grid">
      {#each items as p (p.id)}
        <div class="photo">
          <img src={p.url} alt="" />
          <button type="button" aria-label="Remove this photo" onclick={() => lib?.remove(p.id)}>×</button>
        </div>
      {/each}
    </div>
  {/if}
  <p class="ui-hint">They stay in this browser and are not part of the link.</p>
</div>

<style>
  .shelf { display: grid; gap: 8px; padding: 2px 0 6px; }
  .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .count { color: var(--ui-muted); font-size: 13px; flex: 1; }
  .ui-link { background: none; border: 0; padding: 0; color: var(--ui-accent, #5b9cff); font: inherit; font-size: 13px; cursor: pointer; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 6px; max-height: 196px; overflow: auto; }
  .photo { position: relative; aspect-ratio: 1; border-radius: 6px; overflow: hidden; background: var(--ui-raise); }
  .photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .photo button {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 20px;
    height: 20px;
    border: 0;
    border-radius: 50%;
    background: rgb(0 0 0 / 0.6);
    color: #fff;
    font-size: 14px;
    line-height: 20px;
    padding: 0;
    cursor: pointer;
    opacity: 0;
  }
  .photo:hover button, .photo button:focus-visible { opacity: 1; }
  @media (hover: none) { .photo button { opacity: 1; } }
  .ui-hint { margin: 0; }
</style>
