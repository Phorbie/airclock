<!--
  Sand: the time in falling sand. In the digits, each digit is a glass vessel
  full of sand; when a digit changes, the sand that no longer fits falls out,
  the rest settles into the new shape and fresh sand pours in from above to
  fill it. On the whole screen, sand fills the screen and the digits are
  hollows in it: when one changes, the sand collapses into the old hollow and
  more pours in at the top.

  The time decides the shape; the sand only animates the change, for the few
  seconds it takes, then stops (a still screen costs nothing). Previews, low
  power and reduced motion show it settled. An invisible copy of the plain
  digits sets the size, so the face lays out exactly like the digital face.
-->
<script lang="ts">
  import { getContext } from 'svelte';
  import Digital from './Digital.svelte';
  import { reducedMotion } from '../../lib/motion';
  import { openings, sandStep, shadeAt } from '../../lib/tell-physics';
  import { bleed } from './tell/bleed';
  import { rgbOf } from '../../lib/space/color';
  import type { FaceProps } from './faces';

  let props: FaceProps = $props();
  const preview = getContext<boolean>('ac:preview') ?? false;
  const screen = $derived(props.p.pour === 'screen');

  let box: HTMLSpanElement;
  let probe: HTMLSpanElement;
  let canvas = $state<HTMLCanvasElement>();

  function run(canvas: HTMLCanvasElement, whole: boolean) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    const still = preview || props.lowPower || reducedMotion();
    const buf = document.createElement('canvas');
    const stage = canvas.closest<HTMLElement>('.stage');
    const bctx = buf.getContext('2d')!;

    let W = 0, H = 0, cell = 4, dpr = 1, ox = 0, oy = 0;
    let sand: Uint8Array = new Uint8Array(0), solid: Uint8Array = new Uint8Array(0), region: Uint8Array = new Uint8Array(0), marks: Uint8Array = new Uint8Array(0);
    let img: ImageData | null = null;
    const palette = new Uint32Array(256), lit = new Uint32Array(256), shade = new Uint32Array(256);
    let edge = 0;
    // Grains in the air: falling out of a vessel, or pouring into one.
    type Grain = { x: number; y: number; vy: number; vx: number; g: number; into: number; life: number };
    let air: Grain[] = [];
    let tops: number[] = [];
    let raf = 0, tick = 0, quiet = 0, began = 0;
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    function colors() {
      let [r, g, b] = rgbOf(getComputedStyle(probe).color);
      // A gray accent makes gray sand: then it is sand-colored.
      if (Math.max(r, g, b) - Math.min(r, g, b) < 40) [r, g, b] = [222, 184, 120];
      const [ir, ig, ib] = rgbOf(getComputedStyle(box).color);
      // Shades of the sand color, a little lighter and darker, each grain its own.
      for (let k = 0; k < 256; k++) {
        const f = 0.8 + 0.34 * ((k * 37) % 256) / 255;
        const pack = (m: number) => {
          const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f * m)));
          return (255 << 24) | (c(b) << 16) | (c(g) << 8) | c(r);
        };
        palette[k] = pack(1);
        lit[k] = pack(1.22);
        shade[k] = pack(0.62);
      }
      edge = (90 << 24) | (ib << 16) | (ig << 8) | ir;
      // Over sand on the whole screen, the other widgets are written in a deep shade of it.
      if (whole) stage?.style.setProperty('--sand-ink', `rgb(${Math.round(r * 0.22)}, ${Math.round(g * 0.2)}, ${Math.round(b * 0.18)})`);
    }

    /** The digits drawn into a grid-sized mask: 1 where a digit is. */
    function mask(): Uint8Array {
      const m = document.createElement('canvas');
      m.width = W;
      m.height = H;
      const mc = m.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings)!;
      const base = whole ? (canvas.parentElement as HTMLElement).getBoundingClientRect() : box.getBoundingClientRect();
      const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      mc.fillStyle = mc.strokeStyle = '#fff';
      mc.textBaseline = 'middle';
      mc.lineJoin = 'round';
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const text = n.textContent ?? '';
        const cs = getComputedStyle(n.parentElement!);
        for (let i = 0; i < text.length; i++) {
          if (!text[i].trim()) continue;
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const r = range.getBoundingClientRect();
          const px = parseFloat(cs.fontSize) / cell;
          // Sand wants sturdy strokes: the digits are drawn bold, fitted to the plain glyph's box.
          mc.font = `800 ${px}px ${cs.fontFamily}`;
          mc.lineWidth = px * 0.05;
          const natural = mc.measureText(text[i]).width || 1;
          const x = (r.left - base.left) / cell + ox, y = (r.top - base.top + r.height / 2) / cell + oy;
          mc.setTransform(r.width / cell / natural, 0, 0, 1, x, y);
          mc.fillText(text[i], 0, 0);
          mc.strokeText(text[i], 0, 0);
          mc.setTransform(1, 0, 0, 1, 0, 0);
        }
      }
      const a = mc.getImageData(0, 0, W, H).data;
      const out = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) out[i] = a[i * 4 + 3] > 110 ? 1 : 0;
      return out;
    }

    /** Size the grid and canvas, and lay the sand settled. */
    function layout() {
      dpr = Math.min(2, devicePixelRatio || 1);
      if (whole) {
        const r = (canvas.parentElement as HTMLElement).getBoundingClientRect();
        if (!r.width) return false;
        cell = Math.max(3, Math.min(r.width, r.height) / 170);
        W = Math.ceil(r.width / cell);
        H = Math.ceil(r.height / cell);
        ox = oy = 0;
        Object.assign(canvas.style, { left: '0', top: '0', width: `${W * cell}px`, height: `${H * cell}px` });
      } else {
        const r = box.getBoundingClientRect();
        if (!r.width) return false;
        const digits = parseFloat(getComputedStyle(box).fontSize) || r.height;
        cell = Math.max(1.5, digits / 80);
        // Room above for sand pouring in, and a little round the edges.
        oy = Math.ceil((r.height * 0.45) / cell);
        ox = 2;
        W = Math.ceil(r.width / cell) + ox * 2;
        // And below, for sand falling out of a vessel as it fades.
        H = Math.ceil(r.height / cell) + oy + Math.ceil((r.height * 0.3) / cell);
        Object.assign(canvas.style, { left: `${-ox * cell}px`, top: `${-oy * cell}px`, width: `${W * cell}px`, height: `${H * cell}px` });
      }
      canvas.width = Math.round(W * cell * dpr);
      canvas.height = Math.round(H * cell * dpr);
      buf.width = W;
      buf.height = H;
      img = bctx.createImageData(W, H);
      marks = new Uint8Array(W);
      colors();
      shape(false);
      return true;
    }

    /** Set the digits' shape; animate the change, or lay it settled. */
    function shape(animate: boolean) {
      const next = mask();
      if (!animate || still || sand.length !== W * H) {
        region = next;
        solid = whole ? next.slice() : next.map((v) => 1 - v);
        sand = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) if (!solid[i]) sand[i] = shadeAt(i);
        air = [];
        draw();
        return;
      }
      const leaving = (i: number) => (whole ? next[i] : !next[i]);
      // Sand where the new shape has no room for it falls away.
      for (let i = 0; i < W * H; i++) {
        if (sand[i] && leaving(i)) {
          air.push({ x: i % W, y: Math.floor(i / W), vx: (rand() - 0.5) * 0.3, vy: rand() * 0.2, g: sand[i], into: -1, life: 1 });
          sand[i] = 0;
        }
      }
      region = next;
      solid = whole ? next.slice() : next.map((v) => 1 - v);
      tops = whole ? Array.from({ length: W }, (_, x) => x).filter((x) => !solid[x]) : openings(region, W, H);
      began = performance.now();
      quiet = 0;
      if (!raf) raf = requestAnimationFrame(frame);
    }

    function full() {
      for (let i = 0; i < W * H; i++) if (!solid[i] && !sand[i]) return false;
      return true;
    }

    function pour() {
      if (whole) {
        // In at the top edge of the screen, wherever there is room.
        for (const x of tops) if (!sand[x] && rand() < 0.7) sand[x] = shadeAt(x + tick);
        return;
      }
      // Into each vessel's openings, falling from above.
      for (const i of tops) {
        if (sand[i] || rand() > 0.35) continue;
        const x = i % W;
        air.push({ x, y: 0, vx: 0, vy: 0.4, g: shadeAt(i + tick), into: i, life: 1 });
      }
    }

    function fly() {
      const keep: Grain[] = [];
      for (const a of air) {
        a.vy += 0.12;
        a.x += a.vx;
        a.y += a.vy;
        if (a.into >= 0) {
          const ty = Math.floor(a.into / W);
          if (a.y >= ty) {
            if (!sand[a.into]) sand[a.into] = a.g;
            continue;
          }
        } else {
          a.life -= 0.01;
          if (a.life <= 0 || a.y > H + 2) continue;
        }
        keep.push(a);
      }
      air = keep;
    }

    function draw() {
      if (!img) return;
      const px = new Uint32Array(img.data.buffer);
      for (let i = 0; i < W * H; i++) {
        const g = sand[i];
        if (g) {
          // On the whole screen the hollows read as cut in, lit from the top left:
          // sand just above or left of a hollow is in shade, just below or right of one catches the light.
          let c = palette[g];
          if (whole) {
            const x = i % W;
            if ((i + W < W * H && solid[i + W]) || (x < W - 1 && solid[i + 1])) c = shade[g];
            else if ((i >= W && solid[i - W]) || (x > 0 && solid[i - 1])) c = lit[g];
          }
          px[i] = c;
        } else if (!whole && !region[i] && ((i % W > 0 && region[i - 1]) || (i % W < W - 1 && region[i + 1]) || (i >= W && region[i - W]) || (i + W < W * H && region[i + W]))) {
          // The vessel's glass, just outside it.
          px[i] = edge;
        } else px[i] = 0;
      }
      bctx.putImageData(img, 0, 0);
      ctx!.setTransform(1, 0, 0, 1, 0, 0);
      ctx!.clearRect(0, 0, canvas.width, canvas.height);
      ctx!.imageSmoothingEnabled = false;
      ctx!.drawImage(buf, 0, 0, canvas.width, canvas.height);
      const k = cell * dpr;
      for (const a of air) {
        const c = palette[a.g];
        ctx!.globalAlpha = a.into >= 0 ? Math.min(1, 0.25 + a.y / 6) : Math.max(0, a.life);
        ctx!.fillStyle = `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`;
        ctx!.fillRect(Math.round(a.x) * k, Math.round(a.y) * k, k, k);
      }
      ctx!.globalAlpha = 1;
    }

    function frame(now: number) {
      raf = 0;
      if (document.documentElement.dataset.sleep) {
        raf = requestAnimationFrame(frame);
        return;
      }
      let moved = 0;
      for (let k = 0; k < 2; k++) {
        if (!full()) pour();
        moved += sandStep(sand, solid, W, H, tick++, rand, 0.55, marks);
        fly();
      }
      draw();
      quiet = moved === 0 && air.length === 0 ? quiet + 1 : 0;
      if ((quiet > 6 && full()) || now - began > 9000) {
        // Settled, or taking too long: lay it exactly, and stop.
        shape(false);
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    let lastText = '';
    let ready = false;
    const update = (animate: boolean) => {
      lastText = box.textContent ?? '';
      if (!animate || !ready) ready = layout();
      else shape(true);
    };
    update(false);
    void document.fonts?.ready.then(() => update(false));
    // The observer reports once on start; that only matters if the first layout found no size.
    let sized = false;
    const target = whole ? (canvas.parentElement as HTMLElement) : box;
    const ro = new ResizeObserver(() => {
      if (sized || !ready) update(false);
      sized = true;
    });
    ro.observe(target);
    if (whole) ro.observe(box);
    const mo = new MutationObserver(() => {
      if ((box.textContent ?? '') !== lastText) update(true);
    });
    mo.observe(box, { subtree: true, characterData: true, childList: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      stage?.style.removeProperty('--sand-ink');
    };
  }

  // Run the sand on whichever canvas is showing; start again when it changes.
  $effect(() => {
    if (!canvas) return;
    return run(canvas, screen);
  });
</script>

<span class="sand">
  <span class="sizer" bind:this={box}><Digital {...props} /></span>
  <span class="probe" bind:this={probe}></span>
  {#if screen}
    <span class="home"><span class="bleed sand-screen" {@attach bleed('sand')}><canvas bind:this={canvas} aria-hidden="true"></canvas></span></span>
  {:else}
    <canvas class="near" bind:this={canvas} aria-hidden="true"></canvas>
  {/if}
</span>

<style>
  .sand {
    position: relative;
    display: inline-block;
  }
  .sizer {
    display: inline-block;
    color: var(--ink);
  }
  .sizer :global(.digital) { opacity: 0; }
  .probe { position: absolute; color: var(--accent); }
  .home { display: none; }
  canvas { position: absolute; pointer-events: none; }
  .bleed {
    position: absolute;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
  }
  /* Over the sand, the other widgets are written in a deep shade of it. */
  /* Not the accent, which the sand's own color comes from; but the logo's colon would vanish in the sand. */
  :global(.stage[data-bleed='sand'] .widget) { --ink: var(--sand-ink, #3a2e1c); --muted: var(--sand-ink, #3a2e1c); }
  :global(.stage[data-bleed='sand'] .logo) { --accent: var(--sand-ink, #3a2e1c); }
  :global(.stage[data-bleed] > .backdrop), :global(.stage[data-bleed] > .wx) { display: none; }
</style>
