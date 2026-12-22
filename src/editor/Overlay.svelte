<!--
  Lies over the live clock while editing. Outlines every widget, selects on
  press, drags a widget to any of the nine slots, and resizes it with the
  corner handle, the wheel, or two fingers. Reads the widgets' boxes from the
  page each frame while anything moves (a drag, a change, the clock re-fitting
  or the panel sliding) and a few times a second otherwise: reading them forces
  a layout, which a slow TV cannot spare every frame.
-->
<script lang="ts">
  import { WIDGETS, type Design, type Slot } from '../lib/schema';
  import { typeLabel } from '../lib/schema-ui';
  import { zoneName } from '../lib/time';
  import { watchSizes } from '../lib/sizes';

  interface R {
    x: number;
    y: number;
    w: number;
    h: number;
  }
  let {
    design,
    selected,
    onselect,
    onmove,
    onresize,
    sizeValue,
  }: {
    design: Design;
    selected: string | null;
    onselect: (id: string | null) => void;
    onmove: (id: string, slot: Slot, index: number) => void;
    onresize: (id: string, value: number, key: string) => void;
    sizeValue: (id: string) => { value: number; min: number; max: number };
  } = $props();

  let el = $state<HTMLDivElement>();
  let W = $state(0);
  let H = $state(0);
  let rects = $state<Record<string, R>>({});
  let hover = $state<string | null>(null);

  type Drag =
    | { mode: 'move'; id: string; sx: number; sy: number; x: number; y: number; moved: boolean }
    | { mode: 'resize'; id: string; cx: number; cy: number; d0: number; start: number }
    | { mode: 'pinch'; id: string; d0: number; start: number };
  let drag = $state<Drag | null>(null);
  const pointers = new Map<number, { x: number; y: number }>();

  const PAD = 6; // outline distance from the widget, px
  const SLOP = 8; // extra hit area, px

  // Until when to read the boxes every frame.
  let busyUntil = 0;
  const busy = () => (busyUntil = performance.now() + 1000);
  $effect(() => {
    // A new design, or a widget or the screen changing size (the clock re-fitting,
    // the panel sliding). Watching anew reports every size once, which counts too.
    void design;
    if (!el) return;
    const stop = watchSizes([el, ...document.querySelectorAll('.screen [data-wid]')], busy);
    addEventListener('resize', busy);
    return () => {
      stop();
      removeEventListener('resize', busy);
    };
  });

  $effect(() => {
    let raf = 0;
    let readAt = 0;
    const frame = (now: number) => {
      if (el && (drag || now < busyUntil || now - readAt > 250)) {
        readAt = now;
        const o = el.getBoundingClientRect();
        const next: Record<string, R> = {};
        let changed = false;
        for (const n of document.querySelectorAll<HTMLElement>('.screen [data-wid]')) {
          const r = n.getBoundingClientRect();
          const id = n.dataset.wid!;
          const v = { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
          next[id] = v;
          const p = rects[id];
          if (!p || Math.abs(p.x - v.x) + Math.abs(p.y - v.y) + Math.abs(p.w - v.w) + Math.abs(p.h - v.h) > 0.5) changed = true;
        }
        if (changed || Object.keys(next).length !== Object.keys(rects).length) rects = next;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  });

  const local = (e: PointerEvent | WheelEvent) => {
    const o = el!.getBoundingClientRect();
    return { x: e.clientX - o.left, y: e.clientY - o.top };
  };

  /** The smallest widget under a point, so a small widget wins over the one around it. */
  function hit(x: number, y: number): string | null {
    let best: string | null = null;
    let area = Infinity;
    for (const [id, r] of Object.entries(rects)) {
      const pad = PAD + SLOP;
      if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad && r.w * r.h < area) {
        best = id;
        area = r.w * r.h;
      }
    }
    return best;
  }

  // Drop zones: the bands at the top and bottom, the sides, and the large center.
  const TOP = 0.2, SIDE = 0.2;
  function zoneAt(x: number, y: number): Slot {
    const row = y < H * TOP ? 't' : y > H * (1 - TOP) ? 'b' : 'm';
    if (row === 'm') return x < W * SIDE ? 'ml' : x > W * (1 - SIDE) ? 'mr' : 'c';
    const col = x < W / 3 ? 'l' : x > (2 * W) / 3 ? 'r' : 'c';
    return (row + col) as Slot;
  }
  const zones = $derived.by(() => {
    const t = H * TOP, m = H * (1 - 2 * TOP), s = W * SIDE;
    const z: [Slot, R][] = [
      ['tl', { x: 0, y: 0, w: W / 3, h: t }],
      ['tc', { x: W / 3, y: 0, w: W / 3, h: t }],
      ['tr', { x: (2 * W) / 3, y: 0, w: W / 3, h: t }],
      ['ml', { x: 0, y: t, w: s, h: m }],
      ['c', { x: s, y: t, w: W - 2 * s, h: m }],
      ['mr', { x: W - s, y: t, w: s, h: m }],
      ['bl', { x: 0, y: t + m, w: W / 3, h: t }],
      ['bc', { x: W / 3, y: t + m, w: W / 3, h: t }],
      ['br', { x: (2 * W) / 3, y: t + m, w: W / 3, h: t }],
    ];
    return z;
  });

  /** Where in the target slot's order the dragged widget lands. */
  function indexAt(slot: Slot, id: string, x: number, y: number): number {
    const others = design.widgets.filter((w) => w.slot === slot && w.id !== id);
    let i = 0;
    for (const w of others) {
      const r = rects[w.id];
      if (!r) continue;
      const before = slot === 'c' ? r.y + r.h < y || (r.y <= y && r.x + r.w / 2 < x) : r.y + r.h / 2 < y;
      if (before) i++;
    }
    return i;
  }

  const target = $derived(drag?.mode === 'move' && drag.moved ? zoneAt(drag.x, drag.y) : null);

  function down(e: PointerEvent) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    el!.setPointerCapture(e.pointerId);
    if (pointers.size === 2 && selected) {
      const [a, b] = [...pointers.values()];
      drag = { mode: 'pinch', id: selected, d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, start: sizeValue(selected).value };
      return;
    }
    if (pointers.size > 1) return;
    const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-handle]');
    if (handle && selected && rects[selected]) {
      const r = rects[selected];
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      drag = { mode: 'resize', id: selected, cx, cy, d0: Math.max(8, Math.hypot(p.x - cx, p.y - cy)), start: sizeValue(selected).value };
      return;
    }
    const id = hit(p.x, p.y);
    onselect(id);
    if (id) drag = { mode: 'move', id, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false };
  }

  function move(e: PointerEvent) {
    const p = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (!drag) {
      if (e.pointerType === 'mouse') hover = hit(p.x, p.y);
      return;
    }
    if (drag.mode === 'move') {
      drag.x = p.x;
      drag.y = p.y;
      if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) > 6) drag.moved = true;
    } else if (drag.mode === 'resize') {
      const d = Math.hypot(p.x - drag.cx, p.y - drag.cy);
      onresize(drag.id, clamp(drag.id, (drag.start * d) / drag.d0), 'resize:' + drag.id);
    } else if (drag.mode === 'pinch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      onresize(drag.id, clamp(drag.id, (drag.start * Math.hypot(a.x - b.x, a.y - b.y)) / drag.d0), 'resize:' + drag.id);
    }
  }

  function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (drag?.mode === 'move' && drag.moved && e.type === 'pointerup') {
      const slot = zoneAt(drag.x, drag.y);
      onmove(drag.id, slot, indexAt(slot, drag.id, drag.x, drag.y));
    }
    if (!pointers.size || drag?.mode === 'pinch') drag = null;
  }

  function clamp(id: string, v: number) {
    const s = sizeValue(id);
    return Math.min(s.max, Math.max(s.min, Math.round(v * 100) / 100));
  }

  // Wheel to resize. Added by hand: it must not be passive.
  $effect(() => {
    const node = el;
    if (!node) return;
    const wheel = (e: WheelEvent) => {
      const p = local(e);
      const id = hit(p.x, p.y) ?? selected;
      if (!id) return;
      e.preventDefault();
      if (id !== selected) onselect(id);
      const s = sizeValue(id);
      const factor = Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 600);
      onresize(id, clamp(id, s.value * factor), 'wheel:' + id);
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  });

  function name(id: string): string {
    const w = design.widgets.find((x) => x.id === id);
    if (!w) return '';
    const base = typeLabel(w.type);
    if (w.type === 'clock') return `${base} · ${w.props.zone === 'local' ? 'Local' : zoneName(w.props.zone as never)}`;
    return base;
  }

  const SLOT_NAMES: Record<Slot, string> = {
    tl: 'Top left', tc: 'Top', tr: 'Top right', ml: 'Left', c: 'Center', mr: 'Right', bl: 'Bottom left', bc: 'Bottom', br: 'Bottom right',
  };
</script>

<div
  class={['overlay', { dragging: drag?.mode === 'move' && drag.moved, resizing: drag?.mode === 'resize' || drag?.mode === 'pinch' }]}
  bind:this={el}
  bind:clientWidth={W}
  bind:clientHeight={H}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onpointerleave={() => (hover = null)}
  aria-hidden="true"
>
  {#if target}
    {#each zones as [slot, z] (slot)}
      <div class={['zone', { on: slot === target }]} style:left="{z.x}px" style:top="{z.y}px" style:width="{z.w}px" style:height="{z.h}px">
        <span>{SLOT_NAMES[slot]}</span>
      </div>
    {/each}
  {/if}

  {#each Object.entries(rects) as [id, r] (id)}
    {const isSel = $derived(id === selected)}
    {const lifted = $derived(drag?.mode === 'move' && drag.moved && drag.id === id)}
    <div
      class={['box', { sel: isSel, hover: id === hover && !isSel, lifted }]}
      style:left="{r.x - PAD}px"
      style:top="{r.y - PAD}px"
      style:width="{r.w + PAD * 2}px"
      style:height="{r.h + PAD * 2}px"
    >
      {#if isSel || id === hover}
        <span class={['chip', 'ed', { below: r.y - PAD < 26 }]}>{name(id)}</span>
      {/if}
      {#if isSel && !lifted}
        <span class="handle" data-handle></span>
      {/if}
    </div>
    {#if lifted && drag?.mode === 'move'}
      <div
        class="ghost"
        style:left="{r.x - PAD + drag.x - drag.sx}px"
        style:top="{r.y - PAD + drag.y - drag.sy}px"
        style:width="{r.w + PAD * 2}px"
        style:height="{r.h + PAD * 2}px"
      ></div>
    {/if}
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
  .overlay.resizing { cursor: nwse-resize; }
  .box {
    position: absolute;
    border-radius: 8px;
    border: 1px dashed color-mix(in srgb, var(--ink) 28%, transparent);
    pointer-events: none;
    transition: border-color 120ms ease;
  }
  .box.hover { border: 1px solid color-mix(in srgb, var(--sel) 70%, transparent); }
  .box.sel {
    border: 1.5px solid var(--sel);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--sel) 20%, transparent);
  }
  .box.lifted { opacity: 0.35; }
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
  .chip.below { bottom: auto; top: calc(100% + 5px); }
  .box:not(.sel) .chip { background: color-mix(in srgb, var(--sel) 80%, black); opacity: 0.9; }
  .handle {
    position: absolute;
    right: -7px;
    bottom: -7px;
    width: 14px;
    height: 14px;
    border-radius: 4px;
    background: #fff;
    border: 2px solid var(--sel);
    pointer-events: auto;
    cursor: nwse-resize;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.35);
  }
  /* Bigger target for fingers. */
  @media (pointer: coarse) {
    .handle { width: 22px; height: 22px; right: -11px; bottom: -11px; border-radius: 6px; }
  }
  .ghost {
    position: absolute;
    border-radius: 8px;
    border: 1.5px solid var(--sel);
    background: color-mix(in srgb, var(--sel) 14%, transparent);
    pointer-events: none;
  }
  .zone {
    position: absolute;
    padding: 6px;
    pointer-events: none;
    display: grid;
    place-items: center;
  }
  .zone::before {
    content: '';
    position: absolute;
    inset: 6px;
    border-radius: 12px;
    border: 1.5px dashed color-mix(in srgb, var(--ink) 25%, transparent);
    transition: background-color 120ms ease, border-color 120ms ease;
  }
  .zone span {
    position: relative;
    font: 600 12px/1 var(--ui-font);
    color: color-mix(in srgb, var(--ink) 45%, transparent);
    letter-spacing: 0.02em;
  }
  .zone.on::before { border-color: var(--sel); background: color-mix(in srgb, var(--sel) 12%, transparent); }
  .zone.on span { color: var(--sel); }
</style>
