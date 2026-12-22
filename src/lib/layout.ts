/**
 * Free layout: every widget in a box of its own on a GRID × GRID grid that
 * spans the screen (inside its margins). Loaded with the free stage and the
 * editor, never by a design laid out in the nine slots.
 */
import { GRID, validate, type Box, type Design, type Slot, type Widget, type WidgetType } from './schema';

/** Where a widget goes in a free layout when it has no box yet: its slot's corner of the screen. */
const SLOT_BOXES: Record<Slot, Box> = {
  tl: [0, 0, 6, 3],
  tc: [9, 0, 6, 3],
  tr: [18, 0, 6, 3],
  ml: [0, 9, 5, 6],
  c: [5, 5, 14, 14],
  mr: [19, 9, 5, 6],
  bl: [0, 21, 6, 3],
  bc: [9, 21, 6, 3],
  br: [18, 21, 6, 3],
};

export const boxOf = (w: Widget): Box => w.box ?? SLOT_BOXES[w.slot];

/** How near an edge of the screen a box is, in cells, for its content to line up with that edge. */
const NEAR = 2;

const lean = (from: number, size: number): 'start' | 'center' | 'end' => {
  const before = from, after = GRID - from - size;
  if (before < after && before <= NEAR) return 'start';
  if (after < before && after <= NEAR) return 'end';
  return 'center';
};

/**
 * How a widget's content sits in its box, across and down: a box near one
 * edge of the screen keeps its content against that edge, so a column of
 * widgets down the left lines up on the left. Otherwise it is centered.
 */
export function alignOf([x, y, w, h]: Box): ['start' | 'center' | 'end', 'start' | 'center' | 'end'] {
  return [lean(x, w), lean(y, h)];
}

/** Keeps a box on the grid, at least one cell in each direction. */
export function fit([x, y, w, h]: Box): Box {
  w = Math.min(GRID, Math.max(1, Math.round(w)));
  h = Math.min(GRID, Math.max(1, Math.round(h)));
  return [Math.min(GRID - w, Math.max(0, Math.round(x))), Math.min(GRID - h, Math.max(0, Math.round(y))), w, h];
}

/**
 * The box a measured rectangle covers. `r` is left, top, right and bottom as
 * fractions of the grid area (0–1); the box takes every cell the rectangle
 * reaches into by more than a fifth of a cell.
 */
export function boxFromRect([l, t, r, b]: [number, number, number, number]): Box {
  const cells = (v: number) => Math.round(v * GRID * 1000) / 1000;
  const lo = (v: number) => Math.floor(cells(v) + 0.2);
  const hi = (v: number) => Math.ceil(cells(v) - 0.2);
  const x = Math.max(0, lo(l));
  const y = Math.max(0, lo(t));
  return fit([x, y, Math.max(1, hi(r) - x), Math.max(1, hi(b) - y)]);
}

/**
 * The design laid out freely, each widget where it is on screen now: `rects`
 * by widget id, as boxFromRect takes them. Widgets not measured get their
 * slot's box.
 */
export function toFree(d: Design, rects: Record<string, [number, number, number, number]>): Design {
  return validate({
    ...d,
    display: { ...d.display, layout: 'free' },
    widgets: d.widgets.map((w) => ({ ...w, box: rects[w.id] ? boxFromRect(rects[w.id]) : boxOf(w) })),
  });
}

/** Back to the nine slots, each widget in the slot it had: boxes and the free layout's settings go. */
export function toAuto(d: Design): Design {
  const { layout: _, frame: __, shape: ___, ...display } = d.display;
  return validate({ ...d, display, widgets: d.widgets.map(({ box: _, ...w }) => w) });
}

const overlaps = (a: Box, b: Box) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

/** A box for a new widget: its usual size, in the first free spot from the center out. */
export function placeNew(d: Design, type: WidgetType): Box {
  const [w, h] = type === 'clock' ? [12, 6] : ['calendar', 'timeline', 'events', 'solar', 'earth'].includes(type) ? [8, 6] : [6, 3];
  const taken = d.widgets.map(boxOf);
  const cx = (GRID - w) / 2, cy = (GRID - h) / 2;
  const spots: Box[] = [];
  for (let y = 0; y <= GRID - h; y++) for (let x = 0; x <= GRID - w; x++) spots.push([x, y, w, h]);
  spots.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  return spots.find((s) => !taken.some((t) => overlaps(s, t))) ?? fit([cx, cy, w, h]);
}

/** Lines a box lines up with, to draw while it moves: where its edges or center meet another's, or the screen's center. */
export function guides(box: Box, others: Box[]): { x: number[]; y: number[] } {
  const xs = (b: Box) => [b[0], b[0] + b[2] / 2, b[0] + b[2]];
  const ys = (b: Box) => [b[1], b[1] + b[3] / 2, b[1] + b[3]];
  const tx = new Set([GRID / 2, ...others.flatMap(xs)]);
  const ty = new Set([GRID / 2, ...others.flatMap(ys)]);
  return { x: [...new Set(xs(box).filter((v) => tx.has(v)))], y: [...new Set(ys(box).filter((v) => ty.has(v)))] };
}
