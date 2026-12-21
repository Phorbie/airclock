<!-- A QR code, dark on white whatever the theme, so every phone camera reads it. -->
<script lang="ts">
  import { encode } from 'uqr';

  let { text, label }: { text: string; label: string } = $props();

  const qr = $derived(encode(text, { ecc: 'M', border: 2 }));
  const path = $derived.by(() => {
    let d = '';
    qr.data.forEach((row, y) => {
      // One run per stretch of dark modules keeps the path short.
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        let w = 1;
        while (row[x + w]) w++;
        d += `M${x} ${y}h${w}v1h-${w}z`;
        x += w;
      }
    });
    return d;
  });
</script>

<svg class="qr" viewBox="0 0 {qr.size} {qr.size}" role="img" aria-label={label} shape-rendering="crispEdges">
  <rect width={qr.size} height={qr.size} fill="#fff" />
  <path d={path} fill="#000" />
</svg>

<style>
  .qr { display: block; aspect-ratio: 1; border-radius: 10px; }
</style>
