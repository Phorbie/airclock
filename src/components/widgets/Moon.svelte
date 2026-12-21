<!--
  Tonight's moon, painted from its real seas and craters, lit from the sun's
  side, the right way up for the hemisphere it is seen from. Under it, the
  phase, how much is lit, and when the next full or new moon comes.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { fmt, parts, zoneTz } from '../../lib/time';
  import { placeOf } from '../../lib/days';
  import { phaseName } from '../../lib/moon';
  import { moonImage, next, phase } from '../../lib/space/moonface';
  import { isLight, rgbOf } from '../../lib/space/color';
  import SpaceCanvas, { type Paint } from './SpaceCanvas.svelte';
  import type { Zone } from '../../lib/schema';
  import type { MoonProps } from '../../lib/schema-more';
  const ticker = useTicker();

  let { p, firstZone, edge }: { p: MoonProps; firstZone: Zone; edge: boolean } = $props();

  onMount(() => ticker.use());

  const zone = $derived(p.zone === 'clock' ? firstZone : p.zone);
  const tz = $derived(zoneTz(zone));
  const south = $derived((placeOf(zone, tz)?.lat ?? 1) < 0);
  // The light moves slowly: ten minutes at a time is plenty.
  const t = $derived(Math.floor(ticker.now / 600_000) * 600_000);
  const now = $derived(phase(t));

  const day = (ms: number) => {
    const q = parts(new Date(ms), tz);
    return Date.UTC(q.y, q.mo - 1, q.d) / 86_400_000;
  };
  const when = (ms: number) => {
    const days = day(ms) - day(t);
    if (days <= 0) return 'tonight';
    if (days === 1) return 'tomorrow';
    if (days < 7) return fmt(undefined, { weekday: 'long', timeZone: tz }).format(ms);
    return fmt(undefined, { month: 'short', day: 'numeric', timeZone: tz }).format(ms);
  };
  const caption = $derived.by(() => {
    if (!p.caption) return null;
    const full = next(t, 180), fresh = next(t, 0);
    const soon = full <= fresh ? { name: 'Full moon', at: full } : { name: 'New moon', at: fresh };
    return {
      name: phaseName(now.elongation / 360),
      lit: `${Math.round(now.lit * 100)}% lit`,
      next: `${soon.name} ${when(soon.at)}`,
    };
  });

  const paint: Paint = $derived.by(() => {
    const at = t, turn = south ? Math.PI : 0, lit = now.lit;
    return (ctx, w, h, dpr, color) => {
      const light = isLight(color('var(--paper)'));
      const size = Math.min(w, h);
      const x = (w - size) / 2, y = (h - size) / 2;
      // A soft halo on a dark ground, brighter as the moon fills.
      if (!light) {
        const g = ctx.createRadialGradient(w / 2, h / 2, size * 0.42, w / 2, h / 2, size * 0.5);
        g.addColorStop(0, `rgba(220,226,240,${0.05 + 0.1 * lit})`);
        g.addColorStop(1, 'rgba(220,226,240,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      // Painted pixel by pixel, at most 600 across, then scaled.
      const disc = Math.round(size * 0.84);
      const px = Math.min(600, disc);
      const img = moonImage(px, at, turn, light ? [212, 208, 200] : [236, 232, 222], light ? 0.14 : 1);
      const off = new OffscreenCanvas(px, px);
      off.getContext('2d')!.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(off, x + (size - disc) / 2, y + (size - disc) / 2, disc, disc);
      if (light) {
        // The dark side's outline, so a thin crescent still reads as a whole moon.
        const [r, gg, b] = rgbOf(color('var(--faint)'));
        ctx.strokeStyle = `rgb(${r},${gg},${b})`;
        ctx.lineWidth = dpr;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, disc / 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    };
  });
</script>

<div class={['moon', { edge }]}>
  <div class="disc">
    <SpaceCanvas {paint} label="The moon tonight: {phaseName(now.elongation / 360)}, {Math.round(now.lit * 100)}% lit" />
  </div>
  {#if caption}
    <div class="caption">
      <b>{caption.name}</b> · {caption.lit}<br />
      <span>{caption.next}</span>
    </div>
  {/if}
</div>

<style>
  .moon { display: flex; flex-direction: column; align-items: center; }
  .disc { position: relative; width: 1.5em; height: 1.5em; }
  .edge .disc { width: 6.5em; height: 6.5em; }
  .caption { font-size: 0.11em; line-height: 1.35; text-align: center; white-space: nowrap; margin-top: 0.3em; }
  .edge .caption { font-size: 0.75em; }
  b { font-weight: 600; }
  span { color: var(--muted); }
</style>
