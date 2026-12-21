<!--
  The stardust face: the time drawn in glowing particles. When a digit
  changes, its dust bursts and swirls into the new digit; the others stay put.
  Settled, it shimmers at a dozen frames a second; it runs at full rate only
  while something moves. Previews, low power and reduced motion show it
  settled and still.

  An invisible copy of the plain digits sets the size, so the face lays out
  exactly like the digital face; each character's dust lands on its glyph.
-->
<script lang="ts">
  import { getContext, onMount } from 'svelte';
  import Digital from './Digital.svelte';
  import { reducedMotion } from '../../lib/motion';
  import { isLight } from '../../lib/space/color';
  import type { FaceProps } from './faces';

  let props: FaceProps = $props();
  const preview = getContext<boolean>('ac:preview') ?? false;

  let box: HTMLSpanElement;
  let probe: HTMLSpanElement;
  let canvas: HTMLCanvasElement;

  onMount(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const still = preview || props.lowPower || reducedMotion();

    // Particles, as parallel arrays: position, velocity, target, size (relative to the digits), twinkle phase, opacity.
    const MAX = 3000;
    const px = new Float32Array(MAX), py = new Float32Array(MAX);
    const vx = new Float32Array(MAX), vy = new Float32Array(MAX);
    const tx = new Float32Array(MAX), ty = new Float32Array(MAX);
    const size = new Float32Array(MAX), phase = new Float32Array(MAX), alpha = new Float32Array(MAX);
    const on = new Uint8Array(MAX);
    let count = 0;
    const spare: number[] = [];

    let dpr = 1, W = 0, H = 0, margin = 0, unit = 1, ink = '#fff', accent = '#9cf', bright = true;
    let slots: { ch: string; ids: number[] }[] = [];
    let moving = 0, raf = 0, last = performance.now(), lastDraw = 0;

    function colors() {
      ink = getComputedStyle(box).color;
      accent = getComputedStyle(probe).color;
      // Light adds up on a dark ground; on a light one the dust is simply drawn.
      bright = isLight(ink);
    }

    /** Each visible character of the hidden digits, with its box and font. */
    function glyphs() {
      const out: { ch: string; rect: DOMRect; font: string; px: number }[] = [];
      const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const text = n.textContent ?? '';
        const cs = getComputedStyle(n.parentElement!);
        for (let i = 0; i < text.length; i++) {
          if (!text[i].trim()) continue;
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          out.push({ ch: text[i], rect: range.getBoundingClientRect(), font: `${cs.fontWeight} {SIZE}px ${cs.fontFamily}`, px: parseFloat(cs.fontSize) });
        }
      }
      return out;
    }

    /** Points on one glyph, in canvas pixels: the same glyph always gives the same points. */
    const sampler = new OffscreenCanvas(8, 8);
    const sg = sampler.getContext('2d', { willReadFrequently: true })!;
    function sample(g: { ch: string; rect: DOMRect; font: string; px: number }, base: DOMRect, top: number): [number, number][] {
      // Sample at about 120 px for the largest digits, whatever the screen, so dust is
      // equally dense in the small AM/PM and seconds.
      const k = 120 / Math.max(1, top);
      const w = Math.ceil(g.rect.width * k) + 4, h = Math.ceil(g.rect.height * k) + 4;
      sampler.width = w;
      sampler.height = h;
      sg.font = g.font.replace('{SIZE}', String(g.px * k));
      sg.textBaseline = 'middle';
      sg.fillStyle = sg.strokeStyle = '#fff';
      // A stroke thickens thin weights so their dust still reads as digits.
      sg.lineWidth = g.px * k * 0.045;
      sg.lineJoin = 'round';
      const natural = sg.measureText(g.ch).width || 1;
      sg.setTransform((g.rect.width * k) / natural, 0, 0, 1, 2, h / 2 + g.px * k * 0.02);
      sg.fillText(g.ch, 0, 0);
      sg.strokeText(g.ch, 0, 0);
      sg.setTransform(1, 0, 0, 1, 0, 0);
      const img = sg.getImageData(0, 0, w, h).data;
      const out: [number, number][] = [];
      const step = 120 / 42;
      let seed = g.ch.charCodeAt(0) * 9301 + 49297;
      const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      for (let y = step / 2; y < h; y += step)
        for (let x = (Math.round(y / step) % 2) * (step / 2); x < w; x += step) {
          const jx = x + (rand() - 0.5) * step * 0.8, jy = y + (rand() - 0.5) * step * 0.8;
          if (img[(Math.floor(jy) * w + Math.floor(jx)) * 4 + 3] > 110)
            out.push([((jx - 2) / k + g.rect.left - base.left) * dpr + margin, ((jy - 2) / k + g.rect.top - base.top) * dpr + margin]);
        }
      return out.sort((a, b) => a[1] - b[1]);
    }

    function take(): number {
      const i = spare.pop() ?? (count < MAX ? count++ : -1);
      if (i >= 0) return i;
      // Out of fresh dust: reuse any that has faded out.
      for (let j = 0; j < count; j++) if (!on[j] && alpha[j] < 0.02) return j;
      return -1;
    }

    function layout(changedOnly: boolean) {
      const base = box.getBoundingClientRect();
      if (!base.width) return;
      if (!changedOnly) {
        dpr = Math.min(2, devicePixelRatio || 1);
        margin = Math.round(base.height * 0.4 * dpr);
        W = Math.round(base.width * dpr) + margin * 2;
        H = Math.round(base.height * dpr) + margin * 2;
        canvas.width = W;
        canvas.height = H;
        Object.assign(canvas.style, { left: `${-margin / dpr}px`, top: `${-margin / dpr}px`, width: `${W / dpr}px`, height: `${H / dpr}px` });
        colors();
      }
      const gs = glyphs();
      const top = Math.max(1, ...gs.map((g) => g.px));
      unit = Math.max(1.2, (top * dpr) / 66);
      const first = slots.length === 0;
      const next: typeof slots = [];
      gs.forEach((g, n) => {
        const old = slots[n];
        const same = old && old.ch === g.ch;
        if (changedOnly && same) return void next.push(old);
        const pts = sample(g, base, top);
        const ids = (old?.ids ?? []).slice().sort((a, b) => py[a] - py[b]);
        const burst = changedOnly && !still;
        const cx = (g.rect.left + g.rect.width / 2 - base.left) * dpr + margin;
        const cy = (g.rect.top + g.rect.height / 2 - base.top) * dpr + margin;
        const mine: number[] = [];
        pts.forEach(([x, y], j) => {
          let i = ids[j];
          if (i === undefined) {
            i = take();
            if (i < 0) return;
            // New dust appears from the middle of the glyph, or anywhere at the start.
            px[i] = first && !still ? Math.random() * W : cx;
            py[i] = first && !still ? Math.random() * H : cy;
            vx[i] = vy[i] = 0;
            size[i] = (0.6 + Math.random() * 0.7) * (Math.random() < 0.04 ? 1.8 : 1);
            phase[i] = Math.random() * 6.28;
            alpha[i] = 0;
          }
          on[i] = 1;
          tx[i] = x;
          ty[i] = y;
          if (burst) {
            const a = Math.random() * 6.28, s = (4 + Math.random() * 13) * unit;
            vx[i] += Math.cos(a) * s;
            vy[i] += Math.sin(a) * s;
          }
          if (!changedOnly && !first) {
            // A resize moves the dust at once.
            px[i] = x;
            py[i] = y;
          }
          mine.push(i);
        });
        // Dust this glyph no longer needs drifts up and fades.
        for (const i of ids.slice(pts.length)) on[i] = 0;
        next.push({ ch: g.ch, ids: mine });
      });
      for (const s of slots.slice(gs.length)) for (const i of s.ids) on[i] = 0;
      slots = next;
      if (still) for (let i = 0; i < count; i++) (px[i] = tx[i]), (py[i] = ty[i]), (alpha[i] = on[i]);
      else moving = 2600;
    }

    function draw(now: number) {
      ctx!.clearRect(0, 0, W, H);
      ctx!.globalCompositeOperation = bright ? 'lighter' : 'source-over';
      for (let i = 0; i < count; i++) {
        if (alpha[i] < 0.02) continue;
        const tw = still ? 1 : 0.8 + 0.2 * Math.sin(phase[i] + now / 650);
        ctx!.globalAlpha = Math.min(1, alpha[i] * tw);
        ctx!.fillStyle = size[i] > 1.4 ? accent : ink;
        const s = size[i] * unit;
        ctx!.fillRect(px[i] - s / 2, py[i] - s / 2, s, s);
      }
      ctx!.globalAlpha = 1;
    }

    function step(dt: number) {
      const f = Math.min(3, dt / 16.7);
      const k = 0.05 * f, damp = Math.pow(0.85, f);
      for (let i = 0; i < count; i++) {
        if (on[i]) {
          vx[i] = (vx[i] + (tx[i] - px[i]) * k) * damp;
          vy[i] = (vy[i] + (ty[i] - py[i]) * k) * damp;
          alpha[i] = Math.min(1, alpha[i] + 0.05 * f);
        } else if (alpha[i] > 0) {
          vx[i] *= damp;
          vy[i] = vy[i] * damp - 0.03 * unit * f;
          alpha[i] = Math.max(0, alpha[i] - 0.025 * f);
          if (alpha[i] === 0) spare.push(i);
        }
        px[i] += vx[i] * f;
        py[i] += vy[i] * f;
      }
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = now - last;
      last = now;
      if (document.documentElement.dataset.sleep) return;
      if (moving > 0) {
        step(dt);
        moving -= dt;
      } else if (now - lastDraw < 80) return;
      lastDraw = now;
      draw(now);
    }

    let lastText = '';
    const update = (changedOnly: boolean) => {
      lastText = box.textContent ?? '';
      layout(changedOnly);
      draw(performance.now());
    };
    update(false);
    // The digits' shapes change when their font arrives.
    void document.fonts?.ready.then(() => update(false));
    // The observer reports once on start; only later changes of size matter.
    let sized = false;
    const ro = new ResizeObserver(() => (sized ? update(false) : (sized = true)));
    ro.observe(box);
    const mo = new MutationObserver(() => {
      if ((box.textContent ?? '') !== lastText) update(true);
    });
    mo.observe(box, { subtree: true, characterData: true, childList: true });
    if (!still) raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
    };
  });
</script>

<span class="stardust">
  <span class="sizer" bind:this={box}><Digital {...props} /></span>
  <span class="probe" bind:this={probe}></span>
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
</span>

<style>
  .stardust {
    position: relative;
    display: inline-block;
  }
  .sizer {
    display: inline-block;
    color: var(--ink);
  }
  /* The digits stay for layout and screen readers; only the dust shows. */
  .sizer :global(.digital) { opacity: 0; }
  .probe { position: absolute; color: color-mix(in srgb, var(--accent) 70%, var(--ink)); }
  canvas {
    position: absolute;
    pointer-events: none;
  }
</style>
