/**
 * The v2 schema: the single description of everything a design can hold.
 *
 * Every option is declared once, here. Validation, defaults, the link codec,
 * the minifier that keeps links short, the inspector and the reference page all
 * read these declarations. Adding an option means adding one entry to one of
 * the maps below, its label (and when the inspector shows it) to schema-ui.ts,
 * and a line of help to docs.ts if it needs one. Labels and help are kept apart
 * so the clock page does not carry them.
 */

export type Slot = 'tl' | 'tc' | 'tr' | 'ml' | 'c' | 'mr' | 'bl' | 'bc' | 'br';
export const SLOTS: readonly Slot[] = ['tl', 'tc', 'tr', 'ml', 'c', 'mr', 'bl', 'bc', 'br'];

/** A named point on Earth. Clocks need `tz`; weather needs `lat`/`lon`. */
export interface Place {
  tz?: string;
  name?: string;
  lat?: number;
  lon?: number;
}

/** Where a clock or date takes its time zone from. */
export type Zone = 'local' | 'clock' | Place;
/** Where weather is measured. */
export type Location = 'auto' | Place;

export type When = (props: Record<string, unknown>) => boolean;
interface Base<T> {
  default: T;
  /** What the inspector calls it: from schema-ui.ts, or inline in a declaration that loads lazily. */
  label?: string;
  /** Show this option in the inspector only when this returns true. */
  when?: When;
}

export type PropDef =
  | (Base<boolean> & { kind: 'bool' })
  | (Base<string> & { kind: 'enum'; options: readonly string[] })
  | (Base<number> & { kind: 'number'; min: number; max: number; step: number })
  | (Base<string | null> & { kind: 'color' })
  /** `lines`: several lines, edited in a text area. */
  | (Base<string> & { kind: 'text'; max: number; lines?: boolean })
  /** A time of day, "22:30", or empty. */
  | (Base<string> & { kind: 'time' })
  /** A local date, "2027-01-01", or date and time, "2027-01-01T09:00", or empty. */
  | (Base<string> & { kind: 'moment' })
  /** A self-hosted font's id (fonts.json), or any Google Font by name. */
  | (Base<string> & { kind: 'font' })
  | (Base<Zone> & { kind: 'zone' })
  | (Base<Location> & { kind: 'location' });

export type PropMap = Record<string, PropDef>;

/** Self-hosted fonts, as listed in fonts.json (a test keeps the two in step). */
export const FONT_IDS: readonly string[] = [
  'sans', 'display', 'outfit', 'manrope', 'dm-sans', 'sora', 'archivo', 'bricolage',
  'nunito', 'serif', 'fraunces', 'playfair', 'bodoni', 'instrument', 'mono', 'fira-code',
  'martian', 'unbounded', 'big-shoulders', 'syne', 'orbitron', 'comfortaa', 'doto', 'silkscreen',
  'caveat'
];
/** Anything else that looks like a font family name is fetched from Google Fonts. */
export const isFontId = (v: string) => FONT_IDS.includes(v);

/**
 * Ways to tell time (Phase 10): faces that show the time as a picture to be read,
 * each with reading help. Their options are declared in schema-faces.ts, which
 * joins the clock's options when a design uses one of them (see withWidgets).
 */
export const TELL = ['linear', 'skyband', 'chroma', 'binary', 'equation', 'fibonacci', 'numerals', 'decimal',
  'polygon', 'sundial', 'candle', 'hourglass', 'ouroboros', 'oldhours', 'balls', 'movement', 'wall'] as const;

/**
 * Faces and backgrounds retired when the collection was curated (December 2026),
 * and what links that still name them show: the nearest kept one, with the option
 * that redraws a face that became an option of another (Hex is Chroma's hex
 * code, Rose is Polygon's petals).
 */
export const RETIRED_FACES: Record<string, Record<string, unknown>> = {
  hex: { face: 'chroma', hex: true },
  rose: { face: 'polygon', figure: 'petals' },
  tally: { face: 'linear' },
  minutes: { face: 'decimal' },
  glyphs: { face: 'numerals' },
  incense: { face: 'candle' },
};
export const RETIRED_BACKGROUNDS: Record<string, string> = { starfield: 'nebula', bokeh: 'flow' };
export const FACES = ['digital', 'flip', 'segment', 'matrix', 'word', 'analog', 'orbit', 'constellation', 'eclipse', 'stardust', 'sand', ...TELL] as const;
export const DIALS = ['classic', 'minimal', 'railway', 'chrono', 'roman', 'bauhaus'] as const;

// ---------------------------------------------------------------------------
// Widgets
// ---------------------------------------------------------------------------

export const DATE_FORMATS = ['short', 'med', 'long', 'iso', 'weekday', 'daymonth'] as const;

/** Style options every text-bearing widget shares. */
export const LOOK = {
  font: { kind: 'font', default: '' },
  weight: { kind: 'enum', options: ['auto', 'thin', 'light', 'regular', 'medium', 'bold', 'black'], default: 'auto' },
  width: { kind: 'number', min: 50, max: 150, step: 1, default: 100 },
  tracking: { kind: 'number', min: -0.1, max: 0.4, step: 0.005, default: 0 },
  color: { kind: 'color', default: null },
  accent: { kind: 'color', default: null },
  gradient: { kind: 'bool', default: false },
  glow: { kind: 'bool', default: false },
} as const satisfies PropMap;

const CORE = {
  clock: {
    props: {
      zone: { kind: 'zone', default: 'local' },
      time: { kind: 'enum', options: ['earth', 'mars', 'sidereal'], default: 'earth' },
      label: { kind: 'text', max: 40, default: '' },
      labelStyle: { kind: 'enum', options: ['auto', 'city', 'code', 'offset', 'none'], default: 'auto' },
      face: { kind: 'enum', options: FACES, default: 'digital' },
      hours: { kind: 'enum', options: ['auto', '12', '24'], default: 'auto' },
      pad: { kind: 'bool', default: false },
      seconds: { kind: 'bool', default: false },
      meridiem: { kind: 'bool', default: true },
      blink: { kind: 'bool', default: false },
      change: { kind: 'enum', options: ['none', 'fade', 'slide', 'roll', 'flip'], default: 'none' },
      words: { kind: 'enum', options: ['grid', 'sentence'], default: 'grid' },
      dial: { kind: 'enum', options: DIALS, default: 'classic' },
      ring: { kind: 'bool', default: true },
      numerals: { kind: 'bool', default: false },
      hands: { kind: 'enum', options: ['auto', 'line', 'arrow', 'baton', 'leaf', 'sword'], default: 'auto' },
      motion: { kind: 'enum', options: ['tick', 'sweep', 'railway'], default: 'tick' },
      hourColor: { kind: 'color', default: null },
      minuteColor: { kind: 'color', default: null },
      secondColor: { kind: 'color', default: null },
      dialColor: { kind: 'color', default: null },
      date: { kind: 'enum', options: ['none', 'below', 'beside'], default: 'none' },
      dateFormat: { kind: 'enum', options: DATE_FORMATS, default: 'med' },
      dayOffset: { kind: 'bool', default: true },
      hoursOffset: { kind: 'bool', default: false },
      dayNight: { kind: 'bool', default: false },
      workHours: { kind: 'bool', default: false },
      ...LOOK,
    },
  },
  date: {
    props: {
      zone: { kind: 'zone', default: 'clock' },
      format: { kind: 'enum', options: DATE_FORMATS, default: 'med' },
      big: { kind: 'bool', default: false },
      week: { kind: 'bool', default: false },
      dayOfYear: { kind: 'bool', default: false },
      ...LOOK,
    },
  },
  weather: {
    props: {
      place: { kind: 'location', default: 'auto' },
      units: { kind: 'enum', options: ['auto', 'c', 'f'], default: 'auto' },
      icon: { kind: 'bool', default: true },
      iconStyle: { kind: 'enum', options: ['outline', 'mono', 'color'], default: 'outline' },
      condition: { kind: 'bool', default: true },
      sun: { kind: 'bool', default: false },
      name: { kind: 'bool', default: false },
      emphasis: { kind: 'enum', options: ['none', 'icon', 'temp', 'both'], default: 'none' },
      feels: { kind: 'bool', default: false },
      rain: { kind: 'bool', default: false },
      uv: { kind: 'bool', default: false },
      air: { kind: 'bool', default: false },
      hourly: { kind: 'bool', default: false },
      days: { kind: 'number', min: 0, max: 7, step: 1, default: 0 },
      arc: { kind: 'bool', default: false },
      moon: { kind: 'bool', default: false },
      ...LOOK,
    },
  },
  progress: {
    props: {
      zone: { kind: 'zone', default: 'clock' },
      style: { kind: 'enum', options: ['rings', 'bars'], default: 'rings' },
      day: { kind: 'bool', default: true },
      week: { kind: 'bool', default: false },
      month: { kind: 'bool', default: true },
      year: { kind: 'bool', default: true },
      labels: { kind: 'bool', default: true },
      percent: { kind: 'bool', default: true },
      weekStart: { kind: 'enum', options: ['monday', 'sunday'], default: 'monday' },
      ...LOOK,
    },
  },
  logo: {
    props: {},
  },
} as const satisfies Record<string, { props: PropMap }>;

/**
 * Widgets most designs never use (countdown, timer, text, calendar, timeline, sky,
 * solar system, moon, day and night)
 * are declared in schema-more.ts, which joins this registry when the first
 * design that needs it loads (see withWidgets). The clock page stays small.
 */
export const MORE_TYPES = ['countdown', 'timer', 'text', 'calendar', 'timeline', 'sky', 'solar', 'moon', 'earth', 'events'] as const;
export const WIDGETS = CORE as typeof CORE & typeof import('./schema-more').MORE;

/**
 * Load what a design needs before it is validated: the declarations of any
 * widget type it names that has not joined the registry yet, the options of
 * the faces that tell time as pictures, and scenes.
 */
export async function withWidgets(src: unknown): Promise<void> {
  const json = JSON.stringify(src) ?? '';
  await Promise.all([
    MORE_TYPES.some((t) => !(t in WIDGETS) && json.includes(`"type":"${t}"`)) && import('./schema-more'),
    !('reading' in WIDGETS.clock.props) &&
      [...TELL, 'sand', ...Object.keys(RETIRED_FACES)].some((f) => json.includes(`"face":"${f}"`)) &&
      import('./schema-faces'),
    !EXTRA.validate && json.includes('"scenes"') && import('./scenes'),
  ]);
}

/** Filled in by scenes.ts, which loads only for designs that have scenes. */
export const EXTRA: {
  validate?: (src: Record<string, unknown>, d: Design, ids: Set<string>) => void;
  minify?: (d: Design, out: Record<string, unknown>) => void;
} = {};

export type WidgetType = keyof typeof WIDGETS;
/** The widget types declared here, always loaded. */
export const CORE_TYPES = Object.keys(CORE) as (keyof typeof CORE)[];
export const WIDGET_TYPES = [...CORE_TYPES, ...MORE_TYPES] as WidgetType[];

/** Common to every widget instance, whatever its type. */
export const WIDGET_BASE = {
  size: { kind: 'number', min: 0.25, max: 6, step: 0.05, default: 1 },
} as const satisfies PropMap;

// ---------------------------------------------------------------------------
// Design-wide settings
// ---------------------------------------------------------------------------

export const THEME = {
  mode: { kind: 'enum', options: ['auto', 'dark', 'light', 'sun'], default: 'auto' },
  font: { kind: 'font', default: 'sans' },
  fg: { kind: 'color', default: null },
  bg: { kind: 'color', default: null },
  accent: { kind: 'color', default: null },
  background: { kind: 'enum',
    options: [
      'solid', 'gradient', 'aurora', 'sky', 'image', 'flow', 'lava', 'waves', 'contours',
      'nightsky', 'orrery', 'earth', 'nebula', 'planet',
    ],
    default: 'solid',
  },
  lines: { kind: 'enum', options: ['off', 'lines', 'names'], default: 'lines' },
  bg2: { kind: 'color', default: null },
  image: { kind: 'text', max: 2000, lines: true, default: '' },
  photos: { kind: 'bool', default: false },
  every: { kind: 'enum', options: ['20s', '1m', '5m', '15m', '1h'], default: '1m' },
  drift: { kind: 'bool', default: true },
  blur: { kind: 'number', min: 0, max: 40, step: 1, default: 0 },
  dim: { kind: 'number', min: 0, max: 0.9, step: 0.05, default: 0.35 },
  weather: { kind: 'enum', options: ['off', 'live', 'rain', 'snow', 'storm', 'fog', 'clouds', 'stars'], default: 'off' },
} as const satisfies PropMap;

export const DISPLAY = {
  /** Auto: the nine slots. Free: each widget in its own box on a GRID × GRID grid. */
  layout: { kind: 'enum', options: ['auto', 'free'], default: 'auto' },
  /** A free layout on a screen of another shape: stretched to fill it, or kept to `shape`. */
  frame: { kind: 'enum', options: ['stretch', 'keep'], default: 'stretch' },
  /** The width over the height of the screen a free layout was made on. */
  shape: { kind: 'number', min: 0.3, max: 4, step: 0.01, default: 1.78 },
  fill: { kind: 'number', min: 0.3, max: 1, step: 0.01, default: 0.8 },
  arrange: { kind: 'enum', options: ['auto', 'row', 'column', 'grid'], default: 'auto' },
  scale: { kind: 'number', min: 0.5, max: 3, step: 0.05, default: 1 },
  kiosk: { kind: 'bool', default: false },
  lowPower: { kind: 'bool', default: false },
  // Display care, for screens that stay on.
  shift: { kind: 'bool', default: false },
  oled: { kind: 'bool', default: false },
  dim: { kind: 'enum', options: ['off', 'night', 'hours'], default: 'off' },
  dimFrom: { kind: 'time', default: '22:00' },
  dimTo: { kind: 'time', default: '07:00' },
  dimLevel: { kind: 'number', min: 0.1, max: 0.9, step: 0.05, default: 0.6 },
  off: { kind: 'bool', default: false },
  offFrom: { kind: 'time', default: '01:00' },
  offTo: { kind: 'time', default: '06:00' },
  chime: { kind: 'enum', options: ['off', 'hourly', 'quarters'], default: 'off' },
  /** How a person changes scenes by hand, as well as their schedules. */
  switch: { kind: 'enum', options: ['off', 'tap', 'swipe'], default: 'off' },
} as const satisfies PropMap;

// ---------------------------------------------------------------------------
// Types derived from the declarations
// ---------------------------------------------------------------------------

type ValueOf<P extends PropDef> = P extends { kind: 'zone' }
  ? Zone
  : P extends { kind: 'location' }
    ? Location
    : P extends { kind: 'color' }
      ? string | null
      : P extends { kind: 'text' | 'font' | 'time' | 'moment' }
        ? string
        : P['default'] extends boolean
          ? boolean
          : P['default'] extends number
            ? number
            : P extends { kind: 'enum'; options: readonly (infer O)[] }
              ? O
              : P['default'];
export type Values<M extends PropMap> = { -readonly [K in keyof M]: ValueOf<M[K]> };

export type ThemeSettings = Values<typeof THEME>;
export type DisplaySettings = Values<typeof DISPLAY>;
export type ClockProps = Values<typeof CORE.clock.props & typeof import('./schema-faces').FACE_PROPS>;
export type DateProps = Values<typeof WIDGETS.date.props>;
export type WeatherProps = Values<typeof WIDGETS.weather.props>;
export type ProgressProps = Values<typeof WIDGETS.progress.props>;

export interface Widget<T extends WidgetType = WidgetType> {
  id: string;
  type: T;
  slot: Slot;
  size: number;
  props: Record<string, unknown>;
  /** In a free layout: left, top, width and height, in cells of the GRID × GRID grid. */
  box?: Box;
}

export type Box = [x: number, y: number, w: number, h: number];
/** Cells across and down a free layout. */
export const GRID = 24;

/** A box that fits the grid, or none. */
function cleanBox(v: unknown): Box | undefined {
  if (!Array.isArray(v) || v.length !== 4) return;
  const [x, y, w, h] = v.map((n) => Math.round(Number(n)));
  if (![x, y, w, h].every(Number.isFinite)) return;
  const cx = Math.min(GRID - 1, Math.max(0, x));
  const cy = Math.min(GRID - 1, Math.max(0, y));
  return [cx, cy, Math.min(GRID - cx, Math.max(1, w)), Math.min(GRID - cy, Math.max(1, h))];
}

export interface Design {
  v: 2;
  theme: ThemeSettings;
  display: DisplaySettings;
  widgets: Widget[];
  /** Other looks, each shown on its own schedule; the design itself shows when none applies. */
  scenes?: Scene[];
}

export interface SceneWhen {
  /** False: shown only by hand (tap, swipe, arrow keys). */
  auto: boolean;
  /** "HH:MM", both set for a time window (it may run past midnight). */
  from: string;
  to: string;
  /** Weekdays, bit 0 Sunday to bit 6 Saturday. */
  days: number;
  sun: 'any' | 'day' | 'night';
  orient: 'any' | 'portrait' | 'landscape';
}

export interface Scene {
  name: string;
  when: SceneWhen;
  theme: ThemeSettings;
  /** A scene has its own layout; the other screen settings are the design's. */
  display: Pick<DisplaySettings, 'layout' | 'frame' | 'shape' | 'fill' | 'arrange' | 'scale'>;
  widgets: Widget[];
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isValidZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function cleanPlace(v: unknown, needTz: boolean, needCoords: boolean): Place | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const out: Place = {};
  if (typeof o.tz === 'string' && isValidZone(o.tz)) out.tz = o.tz;
  if (typeof o.name === 'string' && o.name.trim()) out.name = o.name.trim().slice(0, 40);
  const lat = Number(o.lat), lon = Number(o.lon);
  if (o.lat !== undefined && o.lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon)
      && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    out.lat = Math.round(lat * 1e4) / 1e4;
    out.lon = Math.round(lon * 1e4) / 1e4;
  }
  if (needTz && !out.tz) return null;
  if (needCoords && out.lat === undefined) return null;
  return out;
}

/** Coerce one value to what its declaration allows, or fall back to the default. */
export function cleanValue(def: PropDef, v: unknown): unknown {
  if (v === undefined || v === null) return def.default;
  switch (def.kind) {
    case 'bool':
      if (typeof v === 'boolean') return v;
      if (v === 1 || v === '1' || v === 'true' || v === 'on' || v === 'yes') return true;
      if (v === 0 || v === '0' || v === 'false' || v === 'off' || v === 'no') return false;
      return def.default;
    case 'enum':
      return def.options.includes(String(v)) ? String(v) : def.default;
    case 'number': {
      const n = Number(v);
      if (!Number.isFinite(n)) return def.default;
      const clamped = Math.min(def.max, Math.max(def.min, n));
      return Math.round(clamped / def.step) * def.step === clamped
        ? clamped
        : Number((Math.round(clamped / def.step) * def.step).toFixed(4));
    }
    case 'color': {
      if (typeof v !== 'string' || !HEX.test(v)) return def.default;
      let hex = v.replace('#', '').toLowerCase();
      if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
      return '#' + hex;
    }
    case 'text':
      return typeof v === 'string' ? v.slice(0, def.max) : def.default;
    case 'time':
      return typeof v === 'string' && /^(([01]\d|2[0-3]):[0-5]\d)?$/.test(v) ? v : def.default;
    case 'moment':
      return typeof v === 'string' && /^(\d{4}-[01]\d-[0-3]\d(T([01]\d|2[0-3]):[0-5]\d)?)?$/.test(v) ? v : def.default;
    case 'font': {
      if (typeof v !== 'string') return def.default;
      const name = v.trim().replace(/\s+/g, ' ');
      if (isFontId(name)) return name;
      // A Google Fonts family: letters, digits and spaces, with at least one capital (ids are lowercase).
      return /^[A-Za-z][A-Za-z0-9 ]{1,39}$/.test(name) && /[A-Z]/.test(name) ? name : def.default;
    }
    case 'zone':
      if (v === 'local' || v === 'clock') return v;
      if (typeof v === 'string') return isValidZone(v) ? { tz: v } : def.default;
      return cleanPlace(v, true, false) ?? def.default;
    case 'location':
      if (v === 'auto') return v;
      return cleanPlace(v, false, true) ?? def.default;
  }
}

export function cleanProps(map: PropMap, input: unknown): Record<string, unknown> {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(map)) out[key] = cleanValue(def, src[key]);
  return out;
}

let idCounter = 0;
export const newId = () => 'w' + (++idCounter).toString(36);

export function makeWidget<T extends WidgetType>(
  type: T,
  slot: Slot,
  props: Record<string, unknown> = {},
  size = 1,
): Widget<T> {
  return {
    id: newId(),
    type,
    slot,
    size: cleanValue(WIDGET_BASE.size, size) as number,
    props: cleanProps(WIDGETS[type].props, props),
  };
}

/** Turn anything (decoded JSON, a preset, user input) into a complete, valid design. */
export function validate(input: unknown): Design {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const widgets: Widget[] = [];
  const ids = new Set<string>();
  if (Array.isArray(src.widgets)) {
    for (const w of src.widgets.slice(0, 48)) {
      if (!w || typeof w !== 'object') continue;
      const o = w as Record<string, unknown>;
      if (typeof o.type !== 'string' || !(o.type in WIDGETS)) continue;
      const slot = SLOTS.includes(o.slot as Slot) ? (o.slot as Slot) : 'c';
      let props = o.props as Record<string, unknown> | undefined;
      const now = props && RETIRED_FACES[props.face as string];
      if (now) props = { ...props, ...now };
      const made = makeWidget(o.type as WidgetType, slot, props, o.size as number);
      // Keep ids across edits so the page updates widgets in place instead of rebuilding them.
      if (typeof o.id === 'string' && /^w[0-9a-z]{1,8}$/.test(o.id) && !ids.has(o.id)) made.id = o.id;
      const box = cleanBox(o.box);
      if (box) made.box = box;
      while (ids.has(made.id)) made.id = newId();
      ids.add(made.id);
      widgets.push(made);
    }
  }
  let theme = src.theme as Record<string, unknown> | undefined;
  const bg = theme && RETIRED_BACKGROUNDS[theme.background as string];
  if (bg) theme = { ...theme, background: bg };
  const d: Design = {
    v: 2,
    theme: cleanProps(THEME, theme) as ThemeSettings,
    display: cleanProps(DISPLAY, src.display) as DisplaySettings,
    widgets,
  };
  EXTRA.validate?.(src, d, ids);
  return d;
}

// ---------------------------------------------------------------------------
// Minify: drop everything that equals its default, so links stay short
// ---------------------------------------------------------------------------

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function minProps(map: PropMap, values: Record<string, unknown>): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(map)) {
    // Missing means the default: a design validated before an option joined (schema-faces).
    if (values[key] !== undefined && !same(values[key], def.default)) out[key] = values[key];
  }
  return Object.keys(out).length ? out : undefined;
}

/** The smallest object that `validate` turns back into the same design. */
export function minify(d: Design): Record<string, unknown> {
  const out: Record<string, unknown> = { v: 2 };
  const theme = minProps(THEME, d.theme);
  const display = minProps(DISPLAY, d.display);
  if (theme) out.theme = theme;
  if (display) out.display = display;
  out.widgets = d.widgets.map((w) => {
    const m: Record<string, unknown> = { type: w.type, slot: w.slot };
    if (w.size !== WIDGET_BASE.size.default) m.size = w.size;
    if (w.box && d.display.layout === 'free') m.box = w.box;
    const props = minProps(WIDGETS[w.type].props, w.props);
    if (props) m.props = props;
    return m;
  });
  EXTRA.minify?.(d, out);
  return out;
}

/** True when two designs would render identically (ids aside). */
export function sameDesign(a: Design, b: Design): boolean {
  return same(minify(a), minify(b));
}
