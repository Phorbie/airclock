/**
 * Editing a design: small pure operations, an undo history, and the color
 * contrast check. Only the editor loads this module.
 *
 * Every operation takes a design and returns a new, validated one; the input
 * is never changed. Widget ids survive, so the stage updates in place.
 */
import {
  DISPLAY,
  SLOTS,
  THEME,
  WIDGETS,
  WIDGET_BASE,
  cleanValue,
  makeWidget,
  validate,
  type Design,
  type PropDef,
  type Slot,
  type Widget,
  type WidgetType,
} from './schema';

// A design is plain JSON. (Svelte state proxies cannot be structured-cloned.)
const copy = (d: Design): Design => JSON.parse(JSON.stringify(d));

export const find = (d: Design, id: string | null | undefined): Widget | undefined =>
  id ? d.widgets.find((w) => w.id === id) : undefined;

export function setProp(d: Design, id: string, key: string, value: unknown): Design {
  const out = copy(d);
  const w = find(out, id);
  if (!w) return d;
  const def = (WIDGETS[w.type].props as Record<string, PropDef>)[key];
  if (!def) return d;
  w.props[key] = cleanValue(def, value);
  return validate(out);
}

export function setSize(d: Design, id: string, size: number): Design {
  const out = copy(d);
  const w = find(out, id);
  if (!w) return d;
  w.size = cleanValue(WIDGET_BASE.size, size) as number;
  return validate(out);
}

export function setTheme<K extends keyof typeof THEME>(d: Design, key: K, value: unknown): Design {
  const out = copy(d);
  (out.theme as Record<string, unknown>)[key] = cleanValue(THEME[key], value);
  return validate(out);
}

export function setDisplay<K extends keyof typeof DISPLAY>(d: Design, key: K, value: unknown): Design {
  const out = copy(d);
  (out.display as Record<string, unknown>)[key] = cleanValue(DISPLAY[key], value);
  return validate(out);
}

/** Where a new widget of this type goes when no slot is given: its usual place, if free. */
const HOMES: Record<WidgetType, Slot[]> = {
  clock: ['c'],
  date: ['tr', 'tl', 'br', 'bl', 'tc', 'bc'],
  weather: ['br', 'tc', 'bl', 'tr', 'bc', 'tl'],
  progress: ['bl', 'br', 'tc', 'bc', 'tl', 'tr'],
  logo: ['tl', 'bl', 'tr', 'br'],
  countdown: ['tc', 'bc', 'c', 'tr', 'br'],
  timer: ['br', 'bl', 'tr', 'c'],
  text: ['bc', 'tc', 'c', 'bl', 'br'],
  calendar: ['tr', 'br', 'tl', 'bl', 'c'],
  timeline: ['bc', 'tc', 'c'],
  sky: ['bl', 'br', 'tl', 'tr', 'c'],
  solar: ['c', 'br', 'bl', 'tr', 'tl'],
  moon: ['tr', 'tl', 'br', 'bl', 'c'],
  earth: ['bc', 'tc', 'c', 'bl', 'br'],
  events: ['bl', 'br', 'tr', 'tl', 'mr', 'c'],
};

export function homeSlot(d: Design, type: WidgetType): Slot {
  const homes = HOMES[type];
  if (type === 'clock') return 'c';
  return homes.find((s) => !d.widgets.some((w) => w.slot === s)) ?? homes[0];
}

export function addWidget(
  d: Design,
  type: WidgetType,
  slot: Slot = homeSlot(d, type),
  props: Record<string, unknown> = {},
): { design: Design; id: string } {
  const out = copy(d);
  const w = makeWidget(type, slot, props);
  out.widgets.push(w);
  return { design: validate(out), id: w.id };
}

export function removeWidget(d: Design, id: string): Design {
  const out = copy(d);
  out.widgets = out.widgets.filter((w) => w.id !== id);
  return validate(out);
}

/** The copy goes right after the original, in the same slot. */
export function duplicateWidget(d: Design, id: string): { design: Design; id: string } {
  const out = copy(d);
  const i = out.widgets.findIndex((w) => w.id === id);
  if (i < 0) return { design: d, id };
  const src = out.widgets[i];
  const w = makeWidget(src.type, src.slot, src.props, src.size);
  out.widgets.splice(i + 1, 0, w);
  return { design: validate(out), id: w.id };
}

/**
 * Move a widget to a slot. `index` is its position among the widgets already
 * in that slot (the moved widget not counted); omitted, it goes last.
 */
export function moveWidget(d: Design, id: string, slot: Slot, index?: number): Design {
  const out = copy(d);
  const from = out.widgets.findIndex((w) => w.id === id);
  if (from < 0) return d;
  const [w] = out.widgets.splice(from, 1);
  w.slot = slot;
  const inSlot = out.widgets.map((x, i) => [x, i] as const).filter(([x]) => x.slot === slot);
  let at: number;
  if (index === undefined || index >= inSlot.length) at = inSlot.length ? inSlot[inSlot.length - 1][1] + 1 : out.widgets.length;
  else at = inSlot[Math.max(0, index)][1];
  out.widgets.splice(at, 0, w);
  const next = validate(out);
  return JSON.stringify(next.widgets) === JSON.stringify(d.widgets) ? d : next;
}

/** The slot next to this one on the 3×3 grid, or the same slot at an edge. */
export function neighbour(slot: Slot, dx: number, dy: number): Slot {
  const i = SLOTS.indexOf(slot);
  const x = Math.min(2, Math.max(0, (i % 3) + dx));
  const y = Math.min(2, Math.max(0, Math.floor(i / 3) + dy));
  return SLOTS[y * 3 + x];
}

/**
 * What "size" means for a widget. A lone widget in the center always fills
 * it, so its size is the design's fill; anywhere else it is the widget's own.
 */
export function sizeOf(d: Design, id: string): { kind: 'fill' | 'size'; value: number; min: number; max: number; step: number } {
  const w = find(d, id);
  const alone = w?.slot === 'c' && d.widgets.filter((x) => x.slot === 'c').length === 1;
  if (alone) return { kind: 'fill', value: d.display.fill, min: DISPLAY.fill.min, max: DISPLAY.fill.max, step: DISPLAY.fill.step };
  const b = WIDGET_BASE.size;
  return { kind: 'size', value: w?.size ?? b.default, min: b.min, max: b.max, step: b.step };
}

export function resize(d: Design, id: string, value: number): Design {
  return sizeOf(d, id).kind === 'fill' ? setDisplay(d, 'fill', value) : setSize(d, id, value);
}

// ---------------------------------------------------------------------------
// Undo history
// ---------------------------------------------------------------------------

/**
 * Snapshots of earlier designs. Changes with the same key in quick succession
 * (one slider drag, one typed label) collapse into a single step.
 */
export class History {
  past: Design[] = [];
  future: Design[] = [];
  private lastKey: string | undefined;
  private lastAt = 0;

  constructor(
    private limit = 100,
    private window = 800,
    private clock: () => number = () => Date.now(),
  ) {}

  /** Call before changing `current`. */
  record(current: Design, key?: string) {
    const now = this.clock();
    const merge = key !== undefined && key === this.lastKey && now - this.lastAt < this.window;
    this.lastKey = key;
    this.lastAt = now;
    this.future = [];
    if (merge) return;
    this.past.push(current);
    if (this.past.length > this.limit) this.past.shift();
  }

  /** Stop the next change merging into the last one. */
  seal() {
    this.lastKey = undefined;
  }

  undo(current: Design): Design | undefined {
    const prev = this.past.pop();
    if (!prev) return undefined;
    this.future.push(current);
    this.seal();
    return prev;
  }

  redo(current: Design): Design | undefined {
    const next = this.future.pop();
    if (!next) return undefined;
    this.past.push(current);
    this.seal();
    return next;
  }

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
}

// ---------------------------------------------------------------------------
// Contrast (WCAG 2)
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as RGB;
}

export const rgbToHex = (c: RGB) =>
  '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The page's own colors when a design leaves them on auto (see global.css). */
export const BUILT_IN = {
  dark: { fg: '#ececee', bg: '#0b0b0d' },
  light: { fg: '#1a1a1c', bg: '#f5f5f3' },
};

/** The text and background colors a design actually shows. */
export function shownColors(theme: Design['theme'], prefersDark = true): { fg: string; bg: string } {
  // Sun mode is dark half the day; sky backgrounds are always dark.
  const mode =
    theme.background === 'sky' || theme.mode === 'sun' ? 'dark'
    : theme.mode === 'auto' ? (prefersDark ? 'dark' : 'light')
    : theme.mode;
  return { fg: theme.fg ?? BUILT_IN[mode].fg, bg: theme.bg ?? BUILT_IN[mode].bg };
}

/** WCAG AA for normal text. Clock digits are large, but labels and dates are not. */
export const AA = 4.5;

/**
 * The nearest color to `fg`, keeping its hue, that reaches `target` against
 * `bg`: mixed toward white on dark backgrounds, toward black on light ones.
 */
export function fixContrast(fg: string, bg: string, target = AA): string {
  if (contrast(fg, bg) >= target) return fg;
  const towardWhite = luminance(bg) < 0.18;
  const end: RGB = towardWhite ? [255, 255, 255] : [0, 0, 0];
  const start = hexToRgb(fg);
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) {
    const t = (lo + hi) / 2;
    const c = rgbToHex(start.map((v, k) => v + (end[k] - v) * t) as RGB);
    if (contrast(c, bg) >= target) hi = t;
    else lo = t;
  }
  const out = rgbToHex(start.map((v, k) => v + (end[k] - v) * hi) as RGB);
  return contrast(out, bg) >= target ? out : rgbToHex(end);
}
