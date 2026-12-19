/**
 * The v2 schema: the single description of everything a design can hold.
 *
 * Every option is declared once, here. Validation, defaults, the link codec,
 * the minifier that keeps links short, and (from Phase 2) the inspector and the
 * reference page all read these declarations. Adding an option means adding
 * one entry to one of the maps below.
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
  /** One line for the reference page and inspector tooltips. */
  doc?: string;
  /** Show this option in the inspector only when this returns true. */
  when?: When;
}

export type PropDef =
  | (Base<boolean> & { kind: 'bool' })
  | (Base<string> & { kind: 'enum'; options: readonly string[] })
  | (Base<number> & { kind: 'number'; min: number; max: number; step: number })
  | (Base<string | null> & { kind: 'color' })
  | (Base<string> & { kind: 'text'; max: number })
  | (Base<Zone> & { kind: 'zone' })
  | (Base<Location> & { kind: 'location' });

export type PropMap = Record<string, PropDef>;

const isFace = (...faces: string[]): When => (p) => faces.includes(String(p.face));

// ---------------------------------------------------------------------------
// Widgets
// ---------------------------------------------------------------------------

export const DATE_FORMATS = ['short', 'med', 'long', 'iso', 'weekday', 'daymonth'] as const;

export const WIDGETS = {
  clock: {
    label: 'Clock',
    props: {
      zone: { kind: 'zone', default: 'local', label: 'Time zone' },
      label: { kind: 'text', max: 40, default: '', label: 'Label', doc: 'Leave empty to label automatically.' },
      labelStyle: {
        kind: 'enum', options: ['auto', 'city', 'code', 'offset', 'none'], default: 'auto', label: 'Label style',
        doc: 'Auto shows the city when the clock is not local time or there is more than one clock.',
      },
      face: { kind: 'enum', options: ['digital', 'analog', 'linear'], default: 'digital', label: 'Face' },
      hours: {
        kind: 'enum', options: ['auto', '12', '24'], default: 'auto', label: 'Hours',
        doc: 'Auto follows the browser language.', when: isFace('digital'),
      },
      pad: { kind: 'bool', default: false, label: 'Zero-pad 12-hour time', when: isFace('digital') },
      seconds: { kind: 'bool', default: false, label: 'Seconds', doc: 'Digits, a second hand, or a seconds track.' },
      meridiem: { kind: 'bool', default: true, label: 'AM/PM', when: isFace('digital') },
      blink: { kind: 'bool', default: false, label: 'Blink colon', when: isFace('digital') },
      weight: {
        kind: 'enum', options: ['thin', 'light', 'regular', 'bold'], default: 'light', label: 'Weight',
        when: isFace('digital'),
      },
      dial: { kind: 'bool', default: true, label: 'Dial ring', when: isFace('analog') },
      numerals: { kind: 'bool', default: false, label: 'Numerals', when: isFace('analog', 'linear') },
      hands: { kind: 'enum', options: ['line', 'arrow'], default: 'line', label: 'Hands', when: isFace('analog') },
      motion: {
        kind: 'enum', options: ['tick', 'sweep'], default: 'tick', label: 'Second motion',
        when: (p) => p.face !== 'digital' && p.seconds === true,
      },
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
        doc: 'Shows "+1 day" when this clock is on a different date than yours.',
      },
      hoursOffset: { kind: 'bool', default: false, label: 'Hours from local', doc: 'Shows "+5h" next to the label.' },
      dayNight: { kind: 'bool', default: false, label: 'Day/night marker', doc: 'Needs a city with coordinates.' },
      workHours: { kind: 'bool', default: false, label: 'Dim outside 9:00–18:00' },
    },
  },
  date: {
    label: 'Date',
    props: {
      zone: { kind: 'zone', default: 'clock', label: 'Time zone', doc: '"clock" follows the first clock.' },
      format: { kind: 'enum', options: DATE_FORMATS, default: 'med', label: 'Format' },
      big: { kind: 'bool', default: false, label: 'Big day number' },
      week: { kind: 'bool', default: false, label: 'Week number' },
      dayOfYear: { kind: 'bool', default: false, label: 'Day of year' },
    },
  },
  weather: {
    label: 'Weather',
    props: {
      place: { kind: 'location', default: 'auto', label: 'Location', doc: '"auto" asks the browser for your location.' },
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
        doc: 'Makes the icon, the temperature, or both large.',
      },
    },
  },
  logo: {
    label: 'Logo',
    props: {},
  },
} as const satisfies Record<string, { label: string; props: PropMap }>;

export type WidgetType = keyof typeof WIDGETS;
export const WIDGET_TYPES = Object.keys(WIDGETS) as WidgetType[];

/** Common to every widget instance, whatever its type. */
export const WIDGET_BASE = {
  size: { kind: 'number', min: 0.25, max: 6, step: 0.05, default: 1, label: 'Size' },
} as const satisfies PropMap;

// ---------------------------------------------------------------------------
// Design-wide settings
// ---------------------------------------------------------------------------

export const THEME = {
  mode: { kind: 'enum', options: ['auto', 'dark', 'light'], default: 'auto', label: 'Theme' },
  font: { kind: 'enum', options: ['sans', 'mono', 'serif', 'display'], default: 'sans', label: 'Font' },
  fg: { kind: 'color', default: null, label: 'Text' },
  bg: { kind: 'color', default: null, label: 'Background' },
  accent: { kind: 'color', default: null, label: 'Accent' },
} as const satisfies PropMap;

export const DISPLAY = {
  fill: {
    kind: 'number', min: 0.3, max: 1, step: 0.01, default: 0.8, label: 'Fill',
    doc: 'How much of the center area the main widgets fill.',
  },
  arrange: {
    kind: 'enum', options: ['auto', 'row', 'column', 'grid'], default: 'auto', label: 'Arrangement',
    doc: 'How several widgets in the center share the space.',
  },
  scale: { kind: 'number', min: 0.5, max: 3, step: 0.05, default: 1, label: 'Corner size', doc: 'Scales widgets outside the center.' },
  kiosk: { kind: 'bool', default: false, label: 'Kiosk mode', doc: 'Hides controls, keeps the screen awake, fullscreen on first tap.' },
  lowPower: { kind: 'bool', default: false, label: 'Low power', doc: 'Updates once a minute, no animation.' },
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
      : P extends { kind: 'text' }
        ? string
        : P['default'] extends boolean
          ? boolean
          : P['default'] extends number
            ? number
            : P extends { kind: 'enum'; options: readonly (infer O)[] }
              ? O
              : P['default'];
type Values<M extends PropMap> = { -readonly [K in keyof M]: ValueOf<M[K]> };

export type ThemeSettings = Values<typeof THEME>;
export type DisplaySettings = Values<typeof DISPLAY>;
export type ClockProps = Values<typeof WIDGETS.clock.props>;
export type DateProps = Values<typeof WIDGETS.date.props>;
export type WeatherProps = Values<typeof WIDGETS.weather.props>;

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
    case 'zone':
      if (v === 'local' || v === 'clock') return v;
      if (typeof v === 'string') return isValidZone(v) ? { tz: v } : def.default;
      return cleanPlace(v, true, false) ?? def.default;
    case 'location':
      if (v === 'auto') return v;
      return cleanPlace(v, false, true) ?? def.default;
  }
}

function cleanProps(map: PropMap, input: unknown): Record<string, unknown> {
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
      ids.add(made.id);
      widgets.push(made);
    }
  }
  return {
    v: 2,
    theme: cleanProps(THEME, src.theme) as ThemeSettings,
    display: cleanProps(DISPLAY, src.display) as DisplaySettings,
    widgets,
  };
}

// ---------------------------------------------------------------------------
// Minify: drop everything that equals its default, so links stay short
// ---------------------------------------------------------------------------

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function minProps(map: PropMap, values: Record<string, unknown>): Record<string, unknown> | undefined {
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
  return out;
}

/** True when two designs would render identically (ids aside). */
export function sameDesign(a: Design, b: Design): boolean {
  return same(minify(a), minify(b));
}
