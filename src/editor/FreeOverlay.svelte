<!--
  Lies over the clock while editing a free layout. Selects a widget on press,
  moves it by dragging, and resizes it by its edges and corners, always in
  whole cells of the grid, live. While a box moves it shows the grid and the
  lines the box lines up with: another widget's edges or center, or the
  screen's center. Reads where the grid is from the page each frame while a
  box moves and a few times a second otherwise, as the slot overlay does.
-->
<script lang="ts">
  import { GRID, type Box, type Design } from '../lib/schema';
  import { boxOf, guides } from '../lib/layout';
  import { typeLabel } from '../lib/schema-ui';
  import { zoneName } from '../lib/time';

  let {
    design,
    selected,
    onselect,
    onbox,
  }: {
    design: Design;
    selected: string | null;
    onselect: (id: string | null) => void;
    /** A widget's new box; `key` is the same for every step of one drag, so it undoes as one. */
    onbox: (id: string, box: Box, key: string) => void;
  } = $props();

  let el = $state<HTMLDivElement>();
  /** The grid, in the overlay's pixels. */
  let area = $state({ x: 0, y: 0, w: 0, h: 0 });
  let hover = $state<string | null>(null);

  type Edges = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
  let drag = $state<{ id: string; edges: Edges; sx: number; sy: number; start: Box; moved: boolean; key: string } | null>(null);
  let serial = 0;

  const SLOP = 8; // extra hit area, px

  $effect(() => {
    let raf = 0;
    let readAt = 0;
    const frame = (now: number) => {
      if (el && (drag || now - readAt > 250)) {
        readAt = now;
        const grid = document.querySelector('.screen .free');
        if (grid) {
          const o = el.getBoundingClientRect();
          const r = grid.getBoundingClientRect();
          const next = { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
          if (Math.abs(next.x - area.x) + Math.abs(next.y - area.y) + Math.abs(next.w - area.w) + Math.abs(next.h - area.h) > 0.5) area = next;
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  });

  const cw = $derived(area.w / GRID);
  const ch = $derived(area.h / GRID);
  const boxes = $derived(design.widgets.map((w) => [w.id, boxOf(w)] as const));
  const px = ([x, y, w, h]: Box) => ({ x: area.x + x * cw, y: area.y + y * ch, w: w * cw, h: h * ch });

  const local = (e: PointerEvent) => {
    const o = el!.getBoundingClientRect();
    return { x: e.clientX - o.left, y: e.clientY - o.top };
  };

  /** The smallest widget under a point, so a small widget wins over a big one around or under it. */
  function hit(x: number, y: number): string | null {
    let best: string | null = null;
    let size = Infinity;
    for (const [id, b] of boxes) {
      const r = px(b);
      if (x >= r.x - SLOP && x <= r.x + r.w + SLOP && y >= r.y - SLOP && y <= r.y + r.h + SLOP && b[2] * b[3] < size) {
        best = id;
        size = b[2] * b[3];
      }
    }
    return best;
  }

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  function down(e: PointerEvent) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (drag) return;
    const p = local(e);
    const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-edges]');
    const id = handle && selected ? selected : hit(p.x, p.y);
    if (!handle) onselect(id);
    const b = boxes.find(([i]) => i === id)?.[1];
    if (!id || !b) return;
    el!.setPointerCapture(e.pointerId);
    drag = { id, edges: (handle?.dataset.edges as Edges) ?? 'move', sx: p.x, sy: p.y, start: b, moved: false, key: `box:${id}:${++serial}` };
  }

  function move(e: PointerEvent) {
    const p = local(e);
    if (!drag) {
      if (e.pointerType === 'mouse') hover = hit(p.x, p.y);
      return;
    }
    if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 5) return;
    drag.moved = true;
    const dx = Math.round((p.x - drag.sx) / cw);
    const dy = Math.round((p.y - drag.sy) / ch);
    let [x, y, w, h] = drag.start;
    const edges = drag.edges;
    if (edges === 'move') {
      x = clamp(x + dx, 0, GRID - w);
      y = clamp(y + dy, 0, GRID - h);
    } else {
      if (edges.includes('w')) {
        const nx = clamp(x + dx, 0, x + w - 1);
        w += x - nx;
        x = nx;
      }
      if (edges.includes('e')) w = clamp(w + dx, 1, GRID - x);
      if (edges.includes('n')) {
        const ny = clamp(y + dy, 0, y + h - 1);
        h += y - ny;
        y = ny;
      }
      if (edges.includes('s')) h = clamp(h + dy, 1, GRID - y);
    }
    onbox(drag.id, [x, y, w, h], drag.key);
  }

  function up() {
    drag = null;
  }

  const moving = $derived(drag?.moved ? (boxes.find(([i]) => i === drag!.id)?.[1] ?? null) : null);
  const lines = $derived(moving && drag ? guides(moving, boxes.filter(([i]) => i !== drag!.id).map(([, b]) => b)) : null);

  function name(id: string): string {
    const w = design.widgets.find((x) => x.id === id);
    if (!w) return '';
    const base = typeLabel(w.type);
    return w.type === 'clock' ? `${base} · ${w.props.zone === 'local' ? 'Local' : zoneName(w.props.zone as never)}` : base;
  }

  const HANDLES: Edges[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
</script>

<div
  class={['overlay', { dragging: drag?.moved && drag.edges === 'move' }]}
  bind:this={el}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onpointerleave={() => (hover = null)}
  aria-hidden="true"
>
  {#if moving}
    <div
      class="grid"
      style:left="{area.x}px"
      style:top="{area.y}px"
      style:width="{area.w}px"
      style:height="{area.h}px"
      style:background-size="{cw}px {ch}px"
    ></div>
    {#each lines?.x ?? [] as gx (gx)}
      <div class={['guide', 'v', { mid: gx === GRID / 2 }]} style:left="{area.x + gx * cw}px" style:top="{area.y}px" style:height="{area.h}px"></div>
    {/each}
    {#each lines?.y ?? [] as gy (gy)}
      <div class={['guide', 'h', { mid: gy === GRID / 2 }]} style:top="{area.y + gy * ch}px" style:left="{area.x}px" style:width="{area.w}px"></div>
    {/each}
  {/if}

  {#each boxes as [id, b] (id)}
    {const r = $derived(px(b))}
    {const isSel = $derived(id === selected)}
    <div
      class={['box', { sel: isSel, hover: id === hover && !isSel }]}
      style:left="{r.x}px"
      style:top="{r.y}px"
      style:width="{r.w}px"
      style:height="{r.h}px"
    >
      {#if isSel || id === hover}
        <span class={['chip', 'ed', { below: r.y < 26 }]}>{name(id)} <span class="dim">{b[2]}×{b[3]}</span></span>
      {/if}
      {#if isSel}
        {#each HANDLES as h (h)}<span class="handle {h}" data-edges={h}></span>{/each}
      {/if}
    </div>
  {/each}
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0 var(--edit-right, 0px) var(--edit-bottom, 0px) 0;
    z-index: 20;
    touch-action: none;
    transition: inset 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
    --sel: #4f8cff;
  }
  .overlay.dragging { cursor: grabbing; }
  .grid {
    position: absolute;
    pointer-events: none;
    outline: 1px solid color-mix(in srgb, var(--sel) 30%, transparent);
    background-image:
      linear-gradient(to right, color-mix(in srgb, var(--ink) 14%, transparent) 1px, transparent 1px),
      linear-gradient(to bottom, color-mix(in srgb, var(--ink) 14%, transparent) 1px, transparent 1px);
  }
  .guide { position: absolute; pointer-events: none; background: #ff4fa3; }
  .guide.v { width: 1px; margin-left: -0.5px; }
  .guide.h { height: 1px; margin-top: -0.5px; }
  .guide.mid { background: #ff4fa3; box-shadow: 0 0 0 1px rgb(255 79 163 / 0.35); }
  .box {
    position: absolute;
    border-radius: 6px;
    border: 1px dashed color-mix(in srgb, var(--ink) 28%, transparent);
    pointer-events: none;
    transition: border-color 120ms ease;
  }
  .box.hover { border: 1px solid color-mix(in srgb, var(--sel) 70%, transparent); }
  .box.sel {
    border: 1.5px solid var(--sel);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--sel) 20%, transparent);
  }
  .chip {
    position: absolute;
    left: -1px;
    bottom: calc(100% + 5px);
    padding: 3px 8px;
    border-radius: 6px;
    background: var(--sel);
    color: #fff;
    font-size: 11.5px;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.3);
  }
  .chip .dim { opacity: 0.75; font-weight: 500; margin-left: 4px; }
  .chip.below { bottom: auto; top: calc(100% + 5px); }
  .box:not(.sel) .chip { background: color-mix(in srgb, var(--sel) 80%, black); opacity: 0.9; }
  .handle {
    position: absolute;
    width: 12px;
    height: 12px;
    margin: -6px;
    border-radius: 3px;
    background: #fff;
    border: 2px solid var(--sel);
    pointer-events: auto;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.35);
  }
  /* Bigger targets for fingers. */
  @media (pointer: coarse) {
    .handle { width: 22px; height: 22px; margin: -11px; border-radius: 6px; }
  }
  .nw { left: 0; top: 0; cursor: nwse-resize; }
  .n { left: 50%; top: 0; cursor: ns-resize; }
  .ne { left: 100%; top: 0; cursor: nesw-resize; }
  .e { left: 100%; top: 50%; cursor: ew-resize; }
  .se { left: 100%; top: 100%; cursor: nwse-resize; }
  .s { left: 50%; top: 100%; cursor: ns-resize; }
  .sw { left: 0; top: 100%; cursor: nesw-resize; }
  .w { left: 0; top: 50%; cursor: ew-resize; }
</style>
