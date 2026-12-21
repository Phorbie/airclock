<!-- Your own words, one line or several taking turns, or a quote that changes. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { reducedMotion } from '../../lib/motion';
  import { QUOTES, splitQuote } from '../../lib/quotes';
  import { zoneTz } from '../../lib/time';
  import { fill, hasTokens } from '../../lib/placeholders';
  import type { Zone } from '../../lib/schema';
  import type { TextProps } from '../../lib/schema-more';
  const ticker = useTicker();

  let { p, edge, firstZone }: { p: TextProps; edge: boolean; firstZone: Zone } = $props();

  onMount(() => ticker.use());

  const own = $derived(p.text.split('\n').map((l) => l.trim()).filter(Boolean));
  // Live values such as {time} or {sunset}, worked out again each minute.
  const minute = $derived(Math.floor(ticker.now / 60_000) * 60_000);
  const filled = $derived(hasTokens(p.text) ? own.map((l) => fill(l, minute, firstZone, zoneTz(firstZone))) : own);
  const lines = $derived(p.source === 'quotes' ? QUOTES : filled);
  const PERIOD: Record<string, number> = { off: 0, '10s': 10, '30s': 30, '1m': 60, '5m': 300, '1h': 3600, day: 86400 };
  // Chosen by the clock, so every screen with this design shows the same line and a reload keeps it.
  // A day starts at local midnight; quotes with no rotation change once a day.
  const index = $derived.by(() => {
    if (lines.length < 2) return 0;
    const period = PERIOD[p.rotate] || (p.source === 'quotes' ? 86400 : 0);
    if (!period) return 0;
    const local = ticker.now / 1000 - new Date(ticker.now).getTimezoneOffset() * 60;
    return Math.floor(local / period) % lines.length;
  });
  const line = $derived(splitQuote(lines[index] ?? ''));
  // My own text keeps any " — " as written unless quote marks are on.
  const body = $derived(p.quote || p.source === 'quotes' ? line.text : lines[index] ?? '');
  const by = $derived(p.quote || p.source === 'quotes' ? line.by : '');
</script>

<div class={['text', { edge, quote: p.quote }]} style:--measure="{p.measure}em">
  {#key index}
    <div class={['line', { fade: !reducedMotion() && lines.length > 1 }]}>
      <p class="body glyph">{#if p.quote}<span class="mark">“</span>{/if}{body}{#if p.quote}<span class="mark">”</span>{/if}</p>
      {#if by}<p class="by">— {by}</p>{/if}
    </div>
  {/key}
</div>

<style>
  .text { font-size: 0.3em; max-width: var(--measure); text-align: inherit; }
  .text.edge { font-size: 1em; }
  p { margin: 0; }
  .body {
    line-height: 1.25;
    font-weight: var(--wt, 400);
    text-wrap: balance;
    white-space: pre-line;
  }
  .quote .body { font-style: italic; }
  .mark { color: var(--accent); }
  .by { margin-top: 0.6em; font-size: max(0.62em, 11px); color: var(--muted); letter-spacing: 0.02em; }
  .fade { animation: fade 900ms ease both; }
  @keyframes fade { from { opacity: 0; } }
</style>
