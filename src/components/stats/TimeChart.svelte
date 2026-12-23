<!--
  One series over time, for the stats page: an area (screens running, by hour) or
  columns (screens opened, by day). A crosshair and tooltip follow the pointer, or
  the arrow keys once the chart has focus; every value is also in the table under it.
-->
<script lang="ts">
  export interface Point {
    /** In the tooltip and the table: Tue, Dec 22, 3 PM. */
    label: string;
    /** Under a tick: Dec 22. */
    short: string;
    value: number;
    /** Still counting (today). */
    partial?: boolean;
    /** Has a tick under it. */
    tick?: boolean;
  }
  let { points, kind, name, unit, heading }: { points: Point[]; kind: 'area' | 'columns'; name: string; unit: string; heading: string } = $props();

  const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const PH = 200; // plot height
  const T = 22; // room above the plot for the end label
  const AX = 28; // x-axis band
  const L = 40; // y labels
  const R = 12;

  let width = $state(640);
  let at = $state<number | null>(null);

  const plotW = $derived(Math.max(120, width - L - R));
  const n = $derived(points.length);
  /** A round top for the y axis, and its ticks: 1, 2 or 5 times a power of ten apart. */
  const scale = $derived.by(() => {
    const top = Math.max(1, ...points.map((p) => p.value));
    const raw = top / 4;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag * 10);
    const max = Math.ceil(top / step) * step;
    return { max, ticks: Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step) };
  });
  const band = $derived(plotW / Math.max(1, n));
  const x = (i: number) => L + (kind === 'area' ? (n < 2 ? plotW / 2 : (i * plotW) / (n - 1)) : (i + 0.5) * band);
  const y = (v: number) => T + PH - (v / scale.max) * PH;
  const bar = $derived(Math.min(24, Math.max(2, band - 2)));

  const line = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(''));
  const area = $derived(n ? `${line}L${x(n - 1).toFixed(1)},${T + PH}L${x(0).toFixed(1)},${T + PH}Z` : '');
  /** A column: square at the baseline, a 4px round at its end. */
  const columnPath = (i: number) => {
    const h = Math.max(0, T + PH - y(points[i].value));
    if (h <= 0) return '';
    const r = Math.min(4, h, bar / 2);
    const x0 = x(i) - bar / 2, x1 = x(i) + bar / 2, y1 = T + PH, y0 = y1 - h;
    return `M${x0},${y1}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x1 - r}Q${x1},${y0} ${x1},${y0 + r}V${y1}Z`;
  };

  /** Ticks at least 64px apart. */
  const ticks = $derived.by(() => {
    const all = points.flatMap((p, i) => (p.tick ? [i] : []));
    const out: number[] = [];
    for (const i of all) if (!out.length || x(i) - x(out[out.length - 1]) >= 64) out.push(i);
    return out;
  });

  function find(px: number) {
    const i = kind === 'area' ? Math.round(((px - L) / plotW) * (n - 1)) : Math.floor((px - L) / band);
    return Math.max(0, Math.min(n - 1, i));
  }
  function move(e: PointerEvent) {
    const box = (e.currentTarget as SVGElement).getBoundingClientRect();
    at = find(e.clientX - box.left);
  }
  function key(e: KeyboardEvent) {
    const i = at ?? n - 1;
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key];
    if (next !== undefined) {
      at = Math.max(0, Math.min(n - 1, next));
      e.preventDefault();
    } else if (e.key === 'Escape') at = null;
  }
  const last = $derived(n ? points[n - 1] : null);
  const sel = $derived(n ? points[at ?? n - 1] : null);
  /** Beside the crosshair, so it never hides the value it reads: right of it, or left near the end. */
  const tipLeft = $derived(at === null ? 0 : x(at) + 12 + 180 <= width ? x(at) + 12 : Math.max(0, x(at) - 12 - 180));
</script>

<figure class="chart" bind:clientWidth={width}>
  <!-- A slider over the points: arrow keys move through them and a screen reader reads each. -->
  <div
    class="plot"
    tabindex="0"
    role="slider"
    aria-label={name}
    aria-valuemin={0}
    aria-valuemax={Math.max(0, n - 1)}
    aria-valuenow={at ?? n - 1}
    aria-valuetext={sel ? `${fmt.format(sel.value)} ${unit}, ${sel.label}${sel.partial ? ' so far' : ''}` : 'No data'}
    onkeydown={key}
    onfocus={() => (at ??= n - 1)}
    onblur={() => (at = null)}
  >
    <svg width={width} height={T + PH + AX} onpointermove={move} onpointerleave={() => (at = null)} aria-hidden="true">
      {#each scale.ticks as t (t)}
        <line class="grid" x1={L} x2={L + plotW} y1={y(t)} y2={y(t)} />
        <text class="tick" x={L - 8} y={y(t)} dy="0.32em" text-anchor="end">{fmt.format(t)}</text>
      {/each}
      {#each ticks as i (i)}
        <text class="tick" x={x(i)} y={T + PH + 18} text-anchor="middle">{points[i].short}</text>
      {/each}
      {#if kind === 'area'}
        <path class="wash" d={area} />
        <path class="line" d={line} />
        {#if last}
          <circle class="dot" cx={x(n - 1)} cy={y(last.value)} r="4" />
          <text class="end" x={x(n - 1)} y={y(last.value) - 10} text-anchor="end">{fmt.format(last.value)}</text>
        {/if}
        {#if at !== null}
          <line class="cross" x1={x(at)} x2={x(at)} y1={T} y2={T + PH} />
          <circle class="dot" cx={x(at)} cy={y(points[at].value)} r="4" />
        {/if}
      {:else}
        {#each points as p, i (i)}
          <path class={['col', { partial: p.partial, on: at === i }]} d={columnPath(i)} />
        {/each}
      {/if}
      <line class="base" x1={L} x2={L + plotW} y1={T + PH} y2={T + PH} />
      <!-- The whole plot is the target, so the pointer only has to be near a value. -->
      <rect x={L} y={T} width={plotW} height={PH} fill="transparent" />
    </svg>
    {#if at !== null}
      <div class="tip" style:left="{tipLeft}px" aria-hidden="true">
        <span class="key" aria-hidden="true"></span>
        <strong>{fmt.format(points[at].value)}</strong> {unit}
        <span class="when">{points[at].label}{points[at].partial ? ' (so far)' : ''}</span>
      </div>
    {/if}
  </div>
  <details>
    <summary>Show as a table</summary>
    <table>
      <thead><tr><th scope="col">{heading}</th><th scope="col" class="num">{unit[0].toUpperCase() + unit.slice(1)}</th></tr></thead>
      <tbody>
        {#each points as p, i (i)}
          <tr><td>{p.label}{p.partial ? ' (so far)' : ''}</td><td class="num">{fmt.format(p.value)}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
</figure>

<style>
  .chart { margin: 8px 0 0; }
  .plot { position: relative; border-radius: 6px; outline-offset: 4px; touch-action: pan-y; }
  svg { display: block; overflow: visible; }
  .grid, .base { stroke: var(--grid); stroke-width: 1; shape-rendering: crispEdges; }
  .base { stroke: var(--faint); }
  .tick { fill: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
  .end { fill: var(--ink); font-size: 13px; font-weight: 600; }
  .line { fill: none; stroke: var(--series); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .wash { fill: var(--series); opacity: 0.1; }
  .dot { fill: var(--series); stroke: var(--paper); stroke-width: 2; }
  .cross { stroke: var(--muted); stroke-width: 1; }
  .col { fill: var(--series); }
  .col.partial { opacity: 0.45; }
  .col.on { fill: color-mix(in srgb, var(--series) 72%, var(--paper)); }
  .tip {
    position: absolute; top: 4px; width: 180px; box-sizing: border-box; pointer-events: none;
    padding: 8px 10px; border-radius: 8px; background: var(--paper); color: var(--ink);
    box-shadow: 0 0 0 1px var(--faint), 0 6px 18px rgb(0 0 0 / 0.18); font-size: 13px; line-height: 1.35;
  }
  .tip strong { font-size: 16px; }
  .tip .key { display: inline-block; width: 12px; height: 2px; margin-right: 6px; vertical-align: middle; background: var(--series); }
  .tip .when { display: block; color: var(--muted); }
  details { margin-top: 6px; font-size: 14px; }
  summary { cursor: pointer; color: var(--muted); width: max-content; }
  table { border-collapse: collapse; margin-top: 8px; min-width: 280px; }
  th, td { padding: 3px 14px 3px 0; text-align: left; border-bottom: 1px solid var(--grid); }
  th { font-weight: 600; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
</style>
