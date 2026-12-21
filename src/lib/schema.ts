/**
 * The v2 schema: the single description of everything a design can hold.
 *
 * Every option is declared once, here. Validation, defaults, the link codec,
 * the minifier that keeps links short, the inspector and the reference page all
 * read these declarations. Adding an option means adding one entry to one of
 * the maps below, and a line of help to docs.ts if it needs one (kept apart so
 * the clock page does not carry the prose).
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

type When = (props: Record<string, unknown>) => boolean;
interface Base<T> {
  default: T;
  label: string;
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

const isFace = (...faces: string[]): When => (p) => faces.includes(String(p.face));

/** Self-hosted fonts, as listed in fonts.json (a test keeps the two in step). */
export const FONT_IDS: readonly string[] = [
  'sans', 'display', 'outfit', 'manrope', 'dm-sans', 'sora', 'archivo', 'bricolage',
  'nunito', 'serif', 'fraunces', 'playfair', 'bodoni', 'instrument', 'mono', 'fira-code',
  'martian', 'unbounded', 'big-shoulders', 'syne', 'orbitron', 'comfortaa', 'doto', 'silkscreen',
  'caveat'
];
/** Anything else that looks like a font family name is fetched from Google Fonts. */
export const isFontId = (v: string) => FONT_IDS.includes(v);

export const FACES = ['digital', 'flip', 'segment', 'matrix', 'word', 'binary', 'analog', 'linear', 'orbit', 'constellation', 'eclipse', 'stardust'] as const;
/** Faces that show the time as digits. */
const DIGITS = ['digital', 'flip', 'segment', 'matrix', 'constellation', 'eclipse', 'stardust'];
export const DIALS = ['classic', 'minimal', 'railway', 'chrono', 'roman', 'bauhaus'] as const;
const NUMERAL_DIALS: string[] = ['classic', 'minimal', 'bauhaus'];

// ---------------------------------------------------------------------------
// Widgets
// ---------------------------------------------------------------------------

export const DATE_FORMATS = ['short', 'med', 'long', 'iso', 'weekday', 'daymonth'] as const;

/** Faces drawn as shapes rather than text: gradient text does not apply to them. */
const SHAPES = ['flip', 'segment', 'matrix', 'binary', 'analog', 'linear', 'orbit', 'constellation', 'eclipse', 'stardust'];

/** Style options every text-bearing widget shares. */
export const LOOK = {
  font: { kind: 'font', default: '', label: 'Font' },
  weight: {
    kind: 'enum', options: ['auto', 'thin', 'light', 'regular', 'medium', 'bold', 'black'], default: 'auto', label: 'Weight',
  },
  width: {
    kind: 'number', min: 50, max: 150, step: 1, default: 100, label: 'Width',
  },
  tracking: { kind: 'number', min: -0.1, max: 0.4, step: 0.005, default: 0, label: 'Letter spacing' },
  color: { kind: 'color', default: null, label: 'Color' },
  accent: { kind: 'color', default: null, label: 'Accent' },
  gradient: {
    kind: 'bool', default: false, label: 'Gradient text',
    when: (p) => !SHAPES.includes(String(p.face)),
  },
  glow: { kind: 'bool', default: false, label: 'Glow' },
} as const satisfies PropMap;

const CORE = {
  clock: {
    label: 'Clock',
    props: {
      zone: { kind: 'zone', default: 'local', label: 'Time zone', when: (p) => p.time !== 'mars' },
      time: { kind: 'enum', options: ['earth', 'mars', 'sidereal'], default: 'earth', label: 'Time' },
      label: { kind: 'text', max: 40, default: '', label: 'Label' },
      labelStyle: {
        kind: 'enum', options: ['auto', 'city', 'code', 'offset', 'none'], default: 'auto', label: 'Label style',
      },
      face: {
        kind: 'enum', options: FACES, default: 'digital', label: 'Face',
      },
      hours: {
        kind: 'enum', options: ['auto', '12', '24'], default: 'auto', label: 'Hours', when: isFace(...DIGITS, 'binary'),
      },
      pad: { kind: 'bool', default: false, label: 'Zero-pad 12-hour time', when: isFace(...DIGITS) },
      seconds: {
        kind: 'bool', default: false, label: 'Seconds',
        when: (p) => p.face !== 'word',
      },
      meridiem: { kind: 'bool', default: true, label: 'AM/PM', when: isFace(...DIGITS) },
      blink: { kind: 'bool', default: false, label: 'Blink colon', when: isFace('digital', 'segment', 'matrix') },
      change: {
        kind: 'enum', options: ['none', 'fade', 'slide', 'roll', 'flip'], default: 'none', label: 'Digit change',
        when: isFace('digital'),
      },
      words: {
        kind: 'enum', options: ['grid', 'sentence'], default: 'grid', label: 'Layout', when: isFace('word'),
      },
      dial: {
        kind: 'enum', options: DIALS, default: 'classic', label: 'Dial', when: isFace('analog'),
      },
      ring: {
        kind: 'bool', default: true, label: 'Dial ring', when: (p) => p.face === 'analog' && p.dial === 'classic',
      },
      numerals: {
        kind: 'bool', default: false, label: 'Numerals',
        when: (p) => isFace('linear', 'binary', 'orbit')(p) || (p.face === 'analog' && NUMERAL_DIALS.includes(String(p.dial))),
      },
      hands: {
        kind: 'enum', options: ['auto', 'line', 'arrow', 'baton', 'leaf', 'sword'], default: 'auto', label: 'Hands', when: isFace('analog'),
      },
      motion: {
        kind: 'enum', options: ['tick', 'sweep', 'railway'], default: 'tick', label: 'Second motion',
        when: (p) => isFace('analog', 'linear', 'orbit')(p) && p.seconds === true,
      },
      hourColor: { kind: 'color', default: null, label: 'Hour hand', when: isFace('analog', 'orbit') },
      minuteColor: { kind: 'color', default: null, label: 'Minute hand', when: isFace('analog', 'orbit') },
      secondColor: { kind: 'color', default: null, label: 'Second hand', when: (p) => isFace('analog', 'orbit')(p) && p.seconds === true },
      dialColor: { kind: 'color', default: null, label: 'Dial color', when: isFace('analog') },
      ticks: { kind: 'bool', default: true, label: 'Tick marks', when: isFace('linear') },
      marker: {
        kind: 'enum', options: ['circle', 'line', 'triangle', 'diamond', 'none'], default: 'circle',
        label: 'Marker', when: isFace('linear'),
      },
      markerSize: { kind: 'number', min: 0.5, max: 2, step: 0.05, default: 1, label: 'Marker size', when: isFace('linear') },
      wide: { kind: 'bool', default: false, label: 'Full width', when: isFace('linear') },
      date: { kind: 'enum', options: ['none', 'below', 'beside'], default: 'none', label: 'Date' },
      dateFormat: {
        kind: 'enum', options: DATE_FORMATS, default: 'med', label: 'Date format', when: (p) => p.date !== 'none',
      },
      dayOffset: {
        kind: 'bool', default: true, label: 'Day marker',
      },
      hoursOffset: { kind: 'bool', default: false, label: 'Hours from local' },
      dayNight: { kind: 'bool', default: false, label: 'Day/night marker' },
      workHours: { kind: 'bool', default: false, label: 'Dim outside 9:00–18:00' },
      ...LOOK,
    },
  },
  date: {
    label: 'Date',
    props: {
      zone: { kind: 'zone', default: 'clock', label: 'Time zone' },
      format: { kind: 'enum', options: DATE_FORMATS, default: 'med', label: 'Format' },
      big: { kind: 'bool', default: false, label: 'Big day number' },
      week: { kind: 'bool', default: false, label: 'Week number' },
      dayOfYear: { kind: 'bool', default: false, label: 'Day of year' },
      ...LOOK,
    },
  },
  weather: {
    label: 'Weather',
    props: {
      place: { kind: 'location', default: 'auto', label: 'Location' },
      units: { kind: 'enum', options: ['auto', 'c', 'f'], default: 'auto', label: 'Units' },
      icon: { kind: 'bool', default: true, label: 'Icon' },
      iconStyle: {
        kind: 'enum', options: ['outline', 'mono', 'color'], default: 'outline', label: 'Icon style',
        when: (p) => p.icon === true,
      },
      condition: { kind: 'bool', default: true, label: 'Condition' },
      sun: { kind: 'bool', default: false, label: 'Sunrise and sunset' },
      name: { kind: 'bool', default: false, label: 'Place name' },
      emphasis: {
        kind: 'enum', options: ['none', 'icon', 'temp', 'both'], default: 'none', label: 'Emphasis',
      },
      feels: { kind: 'bool', default: false, label: 'Feels like' },
      rain: { kind: 'bool', default: false, label: 'Chance of rain' },
      uv: { kind: 'bool', default: false, label: 'UV index' },
      air: { kind: 'bool', default: false, label: 'Air quality' },
      hourly: { kind: 'bool', default: false, label: 'Next 24 hours' },
      days: { kind: 'number', min: 0, max: 7, step: 1, default: 0, label: 'Days ahead' },
      arc: { kind: 'bool', default: false, label: 'Sun arc' },
      moon: { kind: 'bool', default: false, label: 'Moon phase' },
      ...LOOK,
    },
  },
  progress: {
    label: 'Progress',
    props: {
      zone: { kind: 'zone', default: 'clock', label: 'Time zone' },
      style: { kind: 'enum', options: ['rings', 'bars'], default: 'rings', label: 'Style' },
      day: { kind: 'bool', default: true, label: 'Day' },
      week: { kind: 'bool', default: false, label: 'Week' },
      month: { kind: 'bool', default: true, label: 'Month' },
      year: { kind: 'bool', default: true, label: 'Year' },
      labels: { kind: 'bool', default: true, label: 'Labels' },
      percent: { kind: 'bool', default: true, label: 'Percent' },
      weekStart: {
        kind: 'enum', options: ['monday', 'sunday'], default: 'monday', label: 'Week starts', when: (p) => p.week === true,
      },
      ...LOOK,
    },
  },
  logo: {
    label: 'Logo',
    props: {},
  },
} as const satisfies Record<string, { label: string; props: PropMap }>;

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
 * widget type it names that has not joined the registry yet, and scenes.
 */
export async function withWidgets(src: unknown): Promise<void> {
  const json = JSON.stringify(src) ?? '';
  await Promise.all([
    MORE_TYPES.some((t) => !(t in WIDGETS) && json.includes(`"type":"${t}"`)) && import('./schema-more'),
    !EXTRA.validate && json.includes('"scenes"') && import('./scenes'),
  ]);
}

/** Filled in by scenes.ts, which loads only for designs that have scenes. */
export const EXTRA: {
  validate?: (src: Record<string, unknown>, d: Design, ids: Set<string>) => void;
  minify?: (d: Design, out: Record<string, unknown>) => void;
} = {};

export type WidgetType = keyof typeof WIDGETS;
export const WIDGET_TYPES = [...Object.keys(CORE), ...MORE_TYPES] as WidgetType[];

/** Common to every widget instance, whatever its type. */
export const WIDGET_BASE = {
  size: { kind: 'number', min: 0.25, max: 6, step: 0.05, default: 1, label: 'Size' },
} as const satisfies PropMap;

// ---------------------------------------------------------------------------
// Design-wide settings
// ---------------------------------------------------------------------------

export const THEME = {
  mode: { kind: 'enum', options: ['auto', 'dark', 'light', 'sun'], default: 'auto', label: 'Theme' },
  font: { kind: 'font', default: 'sans', label: 'Font' },
  fg: { kind: 'color', default: null, label: 'Text' },
  bg: { kind: 'color', default: null, label: 'Background' },
  accent: { kind: 'color', default: null, label: 'Accent' },
  background: {
    kind: 'enum',
    options: [
      'solid', 'gradient', 'aurora', 'sky', 'image', 'flow', 'lava', 'waves', 'contours', 'starfield', 'bokeh',
      'nightsky', 'orrery', 'earth', 'nebula', 'planet',
    ],
    default: 'solid',
    label: 'Background',
  },
  lines: {
    kind: 'enum', options: ['off', 'lines', 'names'], default: 'lines', label: 'Constellations',
    when: (p) => p.background === 'nightsky',
  },
  bg2: {
    kind: 'color', default: null, label: 'Second color',
    when: (p) => p.background === 'gradient' || p.background === 'aurora',
  },
  image: { kind: 'text', max: 2000, lines: true, default: '', label: 'Picture links', when: (p) => p.background === 'image' },
  photos: { kind: 'bool', default: false, label: 'Photos on this device', when: (p) => p.background === 'image' },
  every: {
    kind: 'enum', options: ['20s', '1m', '5m', '15m', '1h'], default: '1m', label: 'Change every',
    when: (p) => p.background === 'image' && (p.photos === true || String(p.image).trim().includes('\n')),
  },
  drift: { kind: 'bool', default: true, label: 'Slow pan and zoom', when: (p) => p.background === 'image' },
  blur: { kind: 'number', min: 0, max: 40, step: 1, default: 0, label: 'Blur', when: (p) => p.background === 'image' },
  dim: { kind: 'number', min: 0, max: 0.9, step: 0.05, default: 0.35, label: 'Dim', when: (p) => p.background === 'image' },
  weather: {
    kind: 'enum', options: ['off', 'live', 'rain', 'snow', 'storm', 'fog', 'clouds', 'stars'], default: 'off', label: 'Weather',
  },
} as const satisfies PropMap;

export const DISPLAY = {
  fill: {
    kind: 'number', min: 0.3, max: 1, step: 0.01, default: 0.8, label: 'Fill',
  },
  arrange: {
    kind: 'enum', options: ['auto', 'row', 'column', 'grid'], default: 'auto', label: 'Arrangement',
  },
  scale: { kind: 'number', min: 0.5, max: 3, step: 0.05, default: 1, label: 'Corner size' },
  kiosk: { kind: 'bool', default: false, label: 'Kiosk mode' },
  lowPower: { kind: 'bool', default: false, label: 'Low power' },
  // Display care, for screens that stay on.
  shift: { kind: 'bool', default: false, label: 'Burn-in shift' },
  oled: { kind: 'bool', default: false, label: 'True black' },
  dim: { kind: 'enum', options: ['off', 'night', 'hours'], default: 'off', label: 'Dim' },
  dimFrom: { kind: 'time', default: '22:00', label: 'Dim from', when: (p) => p.dim === 'hours' },
  dimTo: { kind: 'time', default: '07:00', label: 'Dim until', when: (p) => p.dim === 'hours' },
  dimLevel: {
    kind: 'number', min: 0.1, max: 0.9, step: 0.05, default: 0.6, label: 'Dim by', when: (p) => p.dim !== 'off',
  },
  off: { kind: 'bool', default: false, label: 'Screen-off hours' },
  offFrom: { kind: 'time', default: '01:00', label: 'Off from', when: (p) => p.off === true },
  offTo: { kind: 'time', default: '06:00', label: 'Off until', when: (p) => p.off === true },
  chime: { kind: 'enum', options: ['off', 'hourly', 'quarters'], default: 'off', label: 'Chime' },
  /** How a person changes scenes by hand, as well as their schedules. */
  switch: { kind: 'enum', options: ['off', 'tap', 'swipe'], default: 'off', label: 'Change scene by' },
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
export type ClockProps = Values<typeof WIDGETS.clock.props>;
export type DateProps = Values<typeof WIDGETS.date.props>;
export type WeatherProps = Values<typeof WIDGETS.weather.props>;
export type ProgressProps = Values<typeof WIDGETS.progress.props>;

export interface Widget<T extends WidgetType = WidgetType> {
  id: string;
  type: T;
  slot: Slot;
  size: number;
  props: Record<string, unknown>;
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
  display: Pick<DisplaySettings, 'fill' | 'arrange' | 'scale'>;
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
      const made = makeWidget(o.type as WidgetType, slot, o.props as Record<string, unknown>, o.size as number);
      // Keep ids across edits so the page updates widgets in place instead of rebuilding them.
      if (typeof o.id === 'string' && /^w[0-9a-z]{1,8}$/.test(o.id) && !ids.has(o.id)) made.id = o.id;
      while (ids.has(made.id)) made.id = newId();
      ids.add(made.id);
      widgets.push(made);
    }
  }
  const d: Design = {
    v: 2,
    theme: cleanProps(THEME, src.theme) as ThemeSettings,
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
    if (!same(values[key], def.default)) out[key] = values[key];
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
