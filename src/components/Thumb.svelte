<!--
  A live, scaled-down screen: the real stage laid out at a virtual size (a
  1280×720 screen by default) and shrunk to fit. It runs only near the screen.

  Each one is a whole stage to build, and they come into view several at a
  time (opening the editor, scrolling a list of them). They are built one after
  another, as many in a frame as fit in a few milliseconds, so a slow TV or
  tablet fills them in while it keeps responding. One that scrolls away is kept
  for a few seconds, so scrolling back does not build it again.
-->
<script module lang="ts">
  import { flushSync } from 'svelte';

  const queue = new Set<() => void>();
  let frame = 0;
  function pump() {
    const start = performance.now();
    for (const build of queue) {
      queue.delete(build);
      build();
      if (performance.now() - start > 8) break;
    }
    frame = queue.size ? requestAnimationFrame(pump) : 0;
  }
  function later(build: () => void) {
    queue.add(build);
    frame ||= requestAnimationFrame(pump);
  }
</script>

<script lang="ts">
  import type { Design } from '../lib/schema';
  import Stage from './Stage.svelte';
  import { watchSizes } from '../lib/sizes';

  let { design, w = 1280, h = 720, label }: { design: Design; w?: number; h?: number; label?: string } = $props();

  let box = $state<HTMLDivElement>();
  let cw = $state(0);
  let built = $state(false);

  // The width, read in the shared observer's batch rather than on mount (bind:clientWidth).
  $effect(() => {
    const el = box;
    if (el) return watchSizes([el], () => (cw = el.clientWidth));
  });

  $effect(() => {
    if (!box) return;
    // Built now, so the time it takes counts against this frame's few milliseconds.
    const build = () => flushSync(() => (built = true));
    let drop: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        clearTimeout(drop);
        if (e.isIntersecting) {
          if (!built) later(build);
        } else {
          queue.delete(build);
          drop = setTimeout(() => (built = false), 5000);
        }
      },
      { rootMargin: '120px' },
    );
    io.observe(box);
    return () => {
      io.disconnect();
      queue.delete(build);
      clearTimeout(drop);
    };
  });
</script>

<div class="thumb" bind:this={box} style:aspect-ratio="{w} / {h}" style:height={cw ? `${(cw * h) / w}px` : null} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
  {#if built && cw}
    <div class="vp" style:width="{w}px" style:height="{h}px" style:transform="scale({cw / w})">
      <Stage {design} preview scale={cw / w} />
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
