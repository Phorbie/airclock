<!--
  A live, scaled-down screen: the real stage laid out at a virtual size (a
  1280×720 screen by default) and shrunk to fit. It only runs while visible.
-->
<script lang="ts">
  import type { Design } from '../lib/schema';
  import Stage from './Stage.svelte';

  let { design, w = 1280, h = 720, label }: { design: Design; w?: number; h?: number; label?: string } = $props();

  let box = $state<HTMLDivElement>();
  let cw = $state(0);
  let visible = $state(false);

  $effect(() => {
    if (!box) return;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: '120px' });
    io.observe(box);
    return () => io.disconnect();
  });
</script>

<div class="thumb" bind:this={box} bind:clientWidth={cw} style:aspect-ratio="{w} / {h}" style:height={cw ? `${(cw * h) / w}px` : null} role="img" aria-label={label}>
  {#if visible && cw}
    <div class="vp" style:width="{w}px" style:height="{h}px" style:transform="scale({cw / w})">
      <Stage {design} preview />
    </div>
  {/if}
</div>

<style>
  .thumb {
    position: relative;
    width: 100%;
    overflow: hidden;
    contain: layout paint;
    border-radius: inherit;
  }
  .vp {
    position: absolute;
    left: 0;
    top: 0;
    transform-origin: 0 0;
    container-type: size;
    text-align: left;
    letter-spacing: normal;
  }
</style>
