<!-- The design on six screens at once, each laid out at its real size. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import type { Design } from '../lib/schema';
  import { DEVICES } from './hints';
  import Icon from './Icon.svelte';
  import Thumb from '../components/Thumb.svelte';

  let { design, onclose }: { design: Design; onclose: () => void } = $props();
  let dialog = $state<HTMLDialogElement>();
  onMount(() => dialog?.showModal());
</script>

<dialog bind:this={dialog} class="devices ed" aria-labelledby="dev-title" onclose={onclose}>
  <header>
    <h2 id="dev-title">On other screens</h2>
    <p class="ui-hint">Live, each at its real size in CSS pixels.</p>
    <button class="ui-btn" onclick={() => dialog?.close()}><Icon name="close" size={16} />Close</button>
  </header>
  <div class="grid">
    {#each DEVICES as d (d.id)}
      <figure style:--ar={d.w / d.h}>
        <div class="bezel"><Thumb {design} w={d.w} h={d.h} label="{d.name} preview" /></div>
        <figcaption>{d.name} <span>{d.w}×{d.h}</span></figcaption>
      </figure>
    {/each}
  </div>
</dialog>

<style>
  .devices {
    border: 0;
    padding: 0;
    width: 100vw;
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0;
    background: color-mix(in srgb, var(--ui-bg) 96%, transparent);
    overflow: auto;
  }
  .devices::backdrop { background: rgb(0 0 0 / 0.5); }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 20px;
    background: var(--ui-bg);
    border-bottom: 1px solid var(--ui-line);
  }
  h2 { margin: 0; font-size: 16px; }
  header .ui-hint { flex: 1; margin: 0; }
  .grid {
    --row: clamp(150px, 28vh, 280px);
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-end;
    gap: 28px 32px;
    padding: 28px 20px 40px;
  }
  figure { margin: 0; display: grid; gap: 8px; width: min(calc(var(--row) * var(--ar)), 100%); }
  .bezel {
    padding: 6px;
    border-radius: 12px;
    background: #050506;
    box-shadow: 0 0 0 1px #2a2a2e, 0 12px 30px rgb(0 0 0 / 0.35);
  }
  .bezel :global(.thumb) { border-radius: 6px; }
  figcaption { font-size: 12.5px; color: var(--ui-fg); text-align: center; }
  figcaption span { color: var(--ui-muted); margin-left: 4px; }
  @media (max-width: 600px) {
    header .ui-hint { display: none; }
    header h2 { flex: 1; }
    .grid { --row: 200px; }
  }
</style>
