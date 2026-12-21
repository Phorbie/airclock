<!-- The time in words: a letter grid lit in five-minute steps, or a sentence to the minute. -->
<script lang="ts">
  import { WORD_GRID, gridWords, litCells, sentence } from '../../lib/glyphs';
  import type { FaceProps } from './faces';

  let { t, p }: FaceProps = $props();

  const grid = $derived(gridWords(t.h, t.mi));
  const lit = $derived(litCells(grid.words));
  const said = $derived(sentence(t.h, t.mi));
</script>

{#if p.words === 'sentence'}
  <p class="sentence glyph" role="timer">{said}</p>
{:else}
  <div class="word" role="timer" aria-label={said}>
    <div class="grid" aria-hidden="true">
      {#each WORD_GRID as row, r}
        {#each row as ch, c}
          <span class={{ on: lit.has(`${r}:${c}`) }}>{ch}</span>
        {/each}
      {/each}
    </div>
    <div class="extra" aria-hidden="true">
      {#each [1, 2, 3, 4] as i}<span class={{ on: grid.extra >= i }}></span>{/each}
    </div>
  </div>
{/if}

<style>
  .word { display: flex; flex-direction: column; align-items: center; gap: 0.1em; }
  .grid {
    display: grid;
    grid-template-columns: repeat(13, 1.3em);
    grid-auto-rows: 1.32em;
    font-size: 0.2em;
    font-weight: 500;
    line-height: 1;
    letter-spacing: 0;
    text-align: center;
    place-items: center;
  }
  .grid span { color: color-mix(in srgb, var(--ink) 14%, transparent); transition: color 600ms ease; }
  .grid span.on { color: var(--ink); }
  .extra { display: flex; gap: 0.08em; }
  .extra span {
    width: 0.05em;
    height: 0.05em;
    border-radius: 50%;
    background: color-mix(in srgb, var(--ink) 14%, transparent);
  }
  .extra span.on { background: var(--accent); }
  .sentence {
    margin: 0;
    width: 7.5em;
    min-height: 3.2em;
    font-size: 0.42em;
    line-height: 1.06;
    font-weight: 300;
    letter-spacing: -0.01em;
    white-space: normal; /* the fit cell's nowrap; text-wrap alone undoes it only in newer browsers */
    text-wrap: balance;
    display: flex;
    align-items: center;
  }
</style>
