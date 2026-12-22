/**
 * Scenes: other looks in the same design, each with its own colors, layout
 * and widgets, shown on a schedule (a time window, weekdays, day or night,
 * the screen's orientation) or by hand. The first scene whose schedule
 * applies is shown; when none does, the design itself is.
 *
 * Loaded only for designs that have scenes (see withWidgets in schema.ts):
 * importing this module teaches validate() and minify() about them.
 */
import {
  DISPLAY,
  EXTRA,
  cleanProps,
  cleanValue,
  minProps,
  minify,
  newId,
  validate,
  type Design,
  type PropMap,
  type Scene,
  type SceneWhen,
} from './schema';

export const MAX_SCENES = 8;
export const ALL_DAYS = 127;

export const WHEN = {
  auto: { kind: 'bool', default: true, label: 'Switch on its own' },
  from: { kind: 'time', default: '', label: 'From' },
  to: { kind: 'time', default: '', label: 'Until' },
  days: { kind: 'number', min: 0, max: ALL_DAYS, step: 1, default: ALL_DAYS, label: 'Days' },
  sun: { kind: 'enum', options: ['any', 'day', 'night'], default: 'any', label: 'Sun' },
  orient: { kind: 'enum', options: ['any', 'portrait', 'landscape'], default: 'any', label: 'Screen' },
} as const satisfies PropMap;

const NAME = { kind: 'text', max: 30, default: '', label: 'Name' } as const;
const LAYOUT = ['layout', 'frame', 'shape', 'fill', 'arrange', 'scale'] as const;
const layoutOf = (display: Record<string, unknown>) =>
  Object.fromEntries(LAYOUT.map((k) => [k, display[k]])) as Scene['display'];

EXTRA.validate = (src, d, ids) => {
  if (!Array.isArray(src.scenes)) return;
  const scenes: Scene[] = [];
  for (const raw of src.scenes.slice(0, MAX_SCENES)) {
    if (!raw || typeof raw !== 'object') continue;
    const o = raw as Record<string, unknown>;
    const look = validate({ theme: o.theme, display: o.display, widgets: o.widgets });
    // Widget ids are unique across the whole design, scenes included.
    for (const w of look.widgets) {
      while (ids.has(w.id)) w.id = newId();
      ids.add(w.id);
    }
    scenes.push({
      name: (cleanValue(NAME, o.name) as string).trim() || `Scene ${scenes.length + 1}`,
      when: cleanProps(WHEN, o.when) as unknown as SceneWhen,
      theme: look.theme,
      display: layoutOf(look.display),
      widgets: look.widgets,
    });
  }
  if (scenes.length) d.scenes = scenes;
};

EXTRA.minify = (d, out) => {
  if (!d.scenes?.length) return;
  out.scenes = d.scenes.map((s) => {
    const { v: _, ...look } = minify(sceneView({ ...d, scenes: undefined }, s));
    const m: Record<string, unknown> = { name: s.name, ...look };
    const when = minProps(WHEN, s.when as unknown as Record<string, unknown>);
    if (when) m.when = when;
    // The scene's display holds only its layout.
    const display = minProps(Object.fromEntries(LAYOUT.map((k) => [k, DISPLAY[k]])), s.display);
    if (display) m.display = display;
    else delete m.display;
    return m;
  });
};

/** A scene as a design of its own, with the design's screen settings: what the stage shows. */
export function sceneView(d: Design, scene: Scene | number): Design {
  const s = typeof scene === 'number' ? d.scenes?.[scene] : scene;
  if (!s) return d;
  return { v: 2, theme: s.theme, display: { ...d.display, ...s.display }, widgets: s.widgets };
}

/** Put an edited scene view back into the design. Screen settings stay the design's. */
export function withScene(d: Design, i: number, view: Design): Design {
  if (!d.scenes?.[i]) return d;
  const scenes = d.scenes.slice();
  scenes[i] = { ...scenes[i], theme: view.theme, display: layoutOf(view.display), widgets: view.widgets };
  return validate({ ...d, scenes });
}

export function setScenes(d: Design, scenes: Scene[]): Design {
  return validate({ ...d, scenes });
}

/** A new scene: a copy of what is on screen, shown overnight. */
export function newScene(d: Design, from: Design, name?: string): Scene {
  const look = validate({ theme: from.theme, display: from.display, widgets: from.widgets.map(({ id: _, ...w }) => w) });
  return {
    name: name ?? `Scene ${(d.scenes?.length ?? 0) + 1}`,
    when: { auto: true, from: '22:00', to: '07:00', days: ALL_DAYS, sun: 'any', orient: 'any' },
    theme: look.theme,
    display: layoutOf(look.display),
    widgets: look.widgets,
  };
}

export interface Moment {
  /** Minutes after local midnight. */
  minute: number;
  /** 0 Sunday to 6 Saturday. */
  weekday: number;
  sunUp: boolean;
  portrait: boolean;
}

const minutes = (hm: string) => +hm.slice(0, 2) * 60 + +hm.slice(3, 5);

/**
 * Whether a schedule applies now. A window that runs past midnight belongs
 * to the day it starts: Friday 22:00 to 07:00 covers Saturday's small hours.
 */
export function applies(w: SceneWhen, m: Moment): boolean {
  if (!w.auto) return false;
  let day = m.weekday;
  if (w.from && w.to && w.from !== w.to) {
    const a = minutes(w.from), b = minutes(w.to);
    if (a < b ? m.minute < a || m.minute >= b : m.minute < a && m.minute >= b) return false;
    if (a > b && m.minute < b) day = (day + 6) % 7;
  }
  if (!((w.days >> day) & 1)) return false;
  if (w.sun !== 'any' && (w.sun === 'day') !== m.sunUp) return false;
  if (w.orient !== 'any' && (w.orient === 'portrait') !== m.portrait) return false;
  return true;
}

/** The scene to show now, or -1 for the design itself. */
export const pickScene = (d: Design, m: Moment) => d.scenes?.findIndex((s) => applies(s.when, m)) ?? -1;
