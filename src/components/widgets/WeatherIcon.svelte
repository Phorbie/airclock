<!--
  Weather icons drawn for three styles: outline (strokes), mono (filled
  silhouettes) and color. 24×24, built from a few shared shapes.
-->
<script lang="ts">
  import type { IconKind } from '../../lib/wmo';

  let { kind, day = true, style = 'outline' }: { kind: IconKind; day?: boolean; style?: string } = $props();

  const CLOUD = 'M7 19h10.2a4.1 4.1 0 0 0 .6-8.15A5.6 5.6 0 0 0 7.1 9.9 4.55 4.55 0 0 0 7 19z';
  const CLOUD_HIGH = 'M7 15h10.2a4.1 4.1 0 0 0 .6-8.15A5.6 5.6 0 0 0 7.1 5.9 4.55 4.55 0 0 0 7 15z';
  const SMALL_CLOUD = 'M9.5 20h8a3.3 3.3 0 0 0 .5-6.55 4.5 4.5 0 0 0-8.5-.8A3.7 3.7 0 0 0 9.5 20z';
  const MOON = 'M17.5 14.2A7 7 0 1 1 9.8 4.5a5.6 5.6 0 0 0 7.7 9.7z';
  const SMALL_MOON = 'M13 10.4A5 5 0 1 1 7.6 3.5a4 4 0 0 0 5.4 6.9z';
  const precip = $derived(['drizzle', 'rain', 'sleet', 'snow', 'thunder'].includes(kind));
</script>

<svg class="wx {style}" viewBox="0 0 24 24" aria-hidden="true">
  {#if kind === 'clear'}
    {#if day}
      <circle class="sun" cx="12" cy="12" r="4.6" />
      <g class="sun-rays">
        {#each [0, 45, 90, 135, 180, 225, 270, 315] as a}
          <line x1="12" y1="2.2" x2="12" y2="4.4" transform="rotate({a} 12 12)" />
        {/each}
      </g>
    {:else}
      <path class="moon" d={MOON} transform="translate(1.5 1.5)" />
    {/if}
  {:else if kind === 'partly'}
    {#if day}
      <circle class="sun" cx="8.5" cy="8.5" r="3.4" />
      <g class="sun-rays">
        {#each [0, 45, 90, 135, 180, 225, 270, 315] as a}
          <line x1="8.5" y1="1.6" x2="8.5" y2="3.1" transform="rotate({a} 8.5 8.5)" />
        {/each}
      </g>
    {:else}
      <path class="moon" d={SMALL_MOON} transform="translate(1.6 1.4)" />
    {/if}
    <path class="cloud front" d={SMALL_CLOUD} />
  {:else if kind === 'cloud'}
    <path class="cloud" d={CLOUD} transform="translate(0 -1.5)" />
  {:else if kind === 'fog'}
    <g class="fog">
      <line x1="3.5" y1="8" x2="20.5" y2="8" />
      <line x1="5.5" y1="12" x2="18.5" y2="12" />
      <line x1="3.5" y1="16" x2="20.5" y2="16" />
    </g>
  {:else}
    <path class="cloud" d={CLOUD_HIGH} />
  {/if}
  {#if precip}
    {#if kind === 'drizzle'}
      <g class="drop"><line x1="9" y1="18" x2="8.4" y2="19.6" /><line x1="15" y1="18" x2="14.4" y2="19.6" /><line x1="12" y1="20.5" x2="11.4" y2="22.1" /></g>
    {:else if kind === 'rain'}
      <g class="drop"><line x1="8.6" y1="17.5" x2="7.4" y2="21" /><line x1="12.6" y1="17.5" x2="11.4" y2="21" /><line x1="16.6" y1="17.5" x2="15.4" y2="21" /></g>
    {:else if kind === 'sleet'}
      <g class="drop"><line x1="8.6" y1="17.5" x2="7.6" y2="20.5" /><line x1="15.6" y1="17.5" x2="14.6" y2="20.5" /></g>
      <g class="flake"><circle cx="12" cy="19.5" r="1" /></g>
    {:else if kind === 'snow'}
      <g class="flake"><circle cx="8" cy="18.6" r="1.05" /><circle cx="12" cy="18.6" r="1.05" /><circle cx="16" cy="18.6" r="1.05" /><circle cx="10" cy="21.8" r="1.05" /><circle cx="14" cy="21.8" r="1.05" /></g>
    {:else}
      <polygon class="bolt" points="12.8,15.2 9.6,19.6 12,19.6 10.8,23 14.6,18.2 12.2,18.2" />
    {/if}
  {/if}
</svg>

<style>
  .wx {
    width: 1em;
    height: 1em;
    flex: none;
    overflow: visible;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  /* Outline: strokes only; the front cloud is painted with the page colour to hide what is behind it. */
  .outline * { fill: none; stroke: currentColor; stroke-width: 1.5; }
  .outline .front { fill: var(--paper); }
  .outline .flake circle, .outline .bolt { fill: currentColor; stroke: none; }
  /* Mono: filled shapes; a page-coloured edge keeps overlaps apart. */
  .mono * { fill: currentColor; stroke: currentColor; stroke-width: 1.5; }
  .mono .front { stroke: var(--paper); stroke-width: 1.4; paint-order: stroke; }
  .mono .fog, .mono .drop, .mono .sun-rays { fill: none; }
  /* Color */
  .color * { stroke-width: 1.5; }
  .color .sun { fill: #f6b830; stroke: #f6b830; }
  .color .sun-rays { stroke: #f6b830; }
  .color .moon { fill: #c8d0ea; stroke: #c8d0ea; }
  .color .cloud { fill: #c2c9d4; stroke: #c2c9d4; }
  .color .front { stroke: var(--paper); stroke-width: 1.4; paint-order: stroke; }
  .color .fog { stroke: #aab2bf; fill: none; }
  .color .drop { stroke: #4a9bf0; fill: none; }
  .color .flake circle { fill: #a6d8ff; stroke: none; }
  .color .bolt { fill: #ffcc33; stroke: #e0a800; stroke-width: 0.6; }
</style>
