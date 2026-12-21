<!--
  The eclipse face: the digits are dark, like the moon in front of the sun,
  and lit only from behind, by a bright rim and a corona that slowly breathes
  (stepped at 8 frames a second; still in previews, low power and reduced motion).
  Two copies of the digits: a blurred glow behind (its breathing is only an
  opacity change, which costs next to nothing) and the silhouette in front.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import Digital from './Digital.svelte';
  import { reducedMotion } from '../../lib/motion';
  import { slowly } from '../../lib/slowly';
  import type { FaceProps } from './faces';

  let props: FaceProps = $props();
  const preview = getContext<boolean>('ac:preview') ?? false;
  const still = $derived(preview || props.lowPower || reducedMotion());
  // The breathing is stepped a few times a second: it moves too slowly for more to show.
  let root: HTMLSpanElement;
  $effect(() => {
    if (!still) return slowly(root);
  });
</script>

<span class={['eclipse', { still }]} bind:this={root}>
  <span class="corona" aria-hidden="true"><Digital {...props} /></span>
  <span class="disc"><Digital {...props} /></span>
</span>

<style>
  .eclipse {
    --corona-c: color-mix(in srgb, #ffe2b0 50%, var(--accent));
    position: relative;
    display: inline-grid;
  }
  .eclipse > span { grid-area: 1 / 1; }
  .corona {
    color: var(--corona-c);
    filter: blur(0.06em);
    opacity: 0.85;
    text-shadow:
      0 0 0.12em var(--corona-c),
      0 0 0.3em color-mix(in srgb, var(--corona-c) 60%, transparent);
    animation: breathe 14s ease-in-out infinite alternate;
    will-change: opacity;
  }
  .disc {
    /* Above the glow: the glow's own layer would otherwise paint over it. */
    position: relative;
    z-index: 1;
    color: var(--paper);
    text-shadow:
      0 0 0.012em #fffaf0,
      0 0 0.035em var(--corona-c),
      0 0 0.08em color-mix(in srgb, var(--corona-c) 70%, transparent);
  }
  /* The rest of the clock (AM/PM, seconds) keeps its own colors, as silhouettes too. */
  .disc :global(.ap), .disc :global(.ss) { color: var(--paper); }
  .still .corona { animation: none; }
  @keyframes breathe {
    from { opacity: 0.55; }
    to { opacity: 0.95; }
  }
  @media (prefers-reduced-motion: reduce) {
    .corona { animation: none; }
  }
</style>
