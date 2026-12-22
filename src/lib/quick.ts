/**
 * Quick params: short, hand-typeable link options (?z=tokyo,nyc&fc=analog)
 * applied on top of the default design, a preset (?p=railway) or a #d= design.
 * Loaded only for links that have them.
 */
import {
  DISPLAY,
  THEME,
  cleanValue,
  isFontId,
  makeWidget,
  validate,
  DATE_FORMATS,
  RETIRED_BACKGROUNDS,
  RETIRED_FACES,
  WIDGETS,
  type Design,
  type Location,
  type Widget,
  type Zone,
} from './schema';
import { DEFAULT_DESIGN } from './default';
import type { Preset } from './presets';
import { cityPlace, findCity, resolveZone } from './cities';
import { readQuick, type Quick } from './codec';
// Designs here are validated without withWidgets: the options of every face must be known.
import './schema-faces';

export const FILL_NAMES: Record<string, number> = { xs: 0.5, s: 0.65, m: 0.8, l: 0.9, xl: 1 };
export const SCALE_NAMES: Record<string, number> = { xs: 0.6, s: 0.8, m: 1, l: 1.25, xl: 1.5 };
const FACE_NAMES: Record<string, string> = {
  d: 'digital', a: 'analog', l: 'linear', led: 'segment', '7seg': 'segment', dots: 'matrix', words: 'word', bin: 'binary',
};

const on = (v: string) => cleanValue({ kind: 'bool', default: false, label: '' }, v) === true;
const isOff = (v: string) => /^(0|off|false|no|none|hide)$/i.test(v);

function parseLocation(v: string): Location | undefined {
  if (/^(1|on|true|yes|auto)$/i.test(v)) return 'auto';
  const m = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/.exec(v);
  if (m) {
    const lat = +m[1], lon = +m[2];
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
    return undefined;
  }
  const c = findCity(v);
  return c && c.lat !== undefined ? cityPlace(c) : undefined;
}

function parseZone(token: string): Zone | undefined {
  if (/^(local|here)$/i.test(token)) return 'local';
  return resolveZone(token);
}

export const clocksIn = (d: Design, slot?: string) =>
  d.widgets.filter((w) => w.type === 'clock' && (!slot || w.slot === slot));

function setAll(ws: Widget[], key: string, value: unknown) {
  for (const w of ws) w.props[key] = value;
}

/** Apply quick params on top of a design. Unknown or invalid values are ignored. */
export function applyQuick(base: Design, q: Quick): Design {
  const d: Design = structuredClone(base);
  const get = (k: string) => q.get(k);
  let v: string | undefined;

  // Zones first: they decide which clocks the clock options below apply to.
  if ((v = get('z'))) {
    const zones = v.split(',').map(parseZone).filter((z): z is Zone => !!z);
    if (zones.length) {
      const center = clocksIn(d, 'c');
      const template = { ...(center[0] ?? clocksIn(d)[0])?.props };
      delete template.label;
      delete template.zone;
      const at = center.length ? d.widgets.indexOf(center[0]) : d.widgets.length;
      const fresh = zones.slice(0, 12).map((zone) => makeWidget('clock', 'c', { ...template, zone }));
      const kept = d.widgets.filter((w) => !center.includes(w));
      kept.splice(Math.min(at, kept.length), 0, ...fresh);
      d.widgets = kept;
    }
  }
  if ((v = get('l')) !== undefined) {
    const labels = v.split(',');
    clocksIn(d, 'c').forEach((w, i) => (w.props.label = (labels[i] ?? '').slice(0, 40)));
  }

  const clocks = clocksIn(d);
  const clockOpt = (k: string, prop: string, map?: (s: string) => string) => {
    if ((v = get(k)) === undefined) return;
    const val = map ? map(v.toLowerCase()) : v.toLowerCase();
    const def = (WIDGETS.clock.props as Record<string, { options?: readonly string[] }>)[prop];
    // A retired face is let through: validate, below, shows the one that replaced it.
    if (def.options?.includes(val) || (prop === 'face' && !!RETIRED_FACES[val]?.face)) setAll(clocks, prop, val);
  };
  clockOpt('ls', 'labelStyle');
  clockOpt('fc', 'face', (s) => FACE_NAMES[s] ?? s);
  clockOpt('h', 'hours');
  if ((v = get('s')) !== undefined) setAll(clocks, 'seconds', on(v));
  if ((v = get('b')) !== undefined) setAll(clocks, 'blink', on(v));

  // Theme
  const theme = d.theme as Record<string, unknown>;
  const themeOpt = (k: string, prop: keyof typeof THEME, color = false) => {
    if ((v = get(k)) === undefined) return;
    if (color && isOff(v)) return void (theme[prop] = null);
    const def = THEME[prop];
    if (color) {
      const val = cleanValue(def, '#' + v.replace(/^#/, ''));
      if (val !== null) theme[prop] = val;
    } else if (def.kind === 'enum') {
      // A retired background shows the one that replaced it.
      const val = prop === 'background' ? (RETIRED_BACKGROUNDS[v.toLowerCase()] ?? v.toLowerCase()) : v.toLowerCase();
      if ((def.options as readonly string[]).includes(val)) theme[prop] = val;
    } else if (def.kind === 'font') {
      // Our own fonts by id in any case (f=Mono), otherwise a Google Fonts family name.
      const val = cleanValue(def, isFontId(v.toLowerCase()) ? v.toLowerCase() : v);
      if (val !== def.default || v.toLowerCase() === def.default) theme[prop] = val;
    }
  };
  themeOpt('t', 'mode');
  themeOpt('f', 'font');
  themeOpt('fg', 'fg', true);
  themeOpt('bg', 'bg', true);
  themeOpt('ac', 'accent', true);
  themeOpt('bk', 'background');
  themeOpt('wx', 'weather');

  // Weather
  if ((v = get('w')) !== undefined) {
    if (isOff(v)) d.widgets = d.widgets.filter((w) => w.type !== 'weather');
    else {
      const place = parseLocation(v);
      if (place) {
        let ws = d.widgets.filter((w) => w.type === 'weather');
        if (!ws.length) {
          d.widgets.push(makeWidget('weather', 'br'));
          ws = d.widgets.filter((w) => w.type === 'weather');
        }
        if (!/^(1|on|true|yes)$/i.test(v)) setAll(ws, 'place', place);
      }
    }
  }
  if ((v = get('u')) !== undefined && ['auto', 'c', 'f'].includes(v.toLowerCase())) {
    setAll(d.widgets.filter((w) => w.type === 'weather'), 'units', v.toLowerCase());
  }

  // Date
  if ((v = get('d')) !== undefined) {
    const s = v.toLowerCase();
    if (isOff(s)) {
      d.widgets = d.widgets.filter((w) => w.type !== 'date');
      setAll(clocksIn(d), 'date', 'none');
    } else {
      const dates = d.widgets.filter((w) => w.type === 'date');
      const inline = clocksIn(d).filter((w) => w.props.date !== 'none');
      if (!dates.length && !inline.length) dates.push(d.widgets[d.widgets.push(makeWidget('date', 'tr')) - 1]);
      if ((DATE_FORMATS as readonly string[]).includes(s)) {
        setAll(dates, 'format', s);
        setAll(inline, 'dateFormat', s);
      } else if (s === 'big') setAll(dates, 'big', true);
    }
  }

  // Logo
  if ((v = get('lg')) !== undefined) {
    const has = d.widgets.some((w) => w.type === 'logo');
    if (isOff(v)) d.widgets = d.widgets.filter((w) => w.type !== 'logo');
    else if (on(v) && !has) d.widgets.unshift(makeWidget('logo', 'tl'));
  }

  // Display
  const display = d.display as Record<string, unknown>;
  if ((v = get('k')) !== undefined) display.kiosk = on(v);
  if ((v = get('lp')) !== undefined) display.lowPower = on(v);
  if ((v = get('ly')) !== undefined && (DISPLAY.arrange.options as readonly string[]).includes(v.toLowerCase())) {
    display.arrange = v.toLowerCase();
  }
  if ((v = get('sz')) !== undefined) {
    const n = FILL_NAMES[v.toLowerCase()] ?? parseFloat(v);
    if (Number.isFinite(n)) display.fill = cleanValue(DISPLAY.fill, n);
  }
  if ((v = get('gs')) !== undefined) {
    const n = SCALE_NAMES[v.toLowerCase()] ?? parseFloat(v);
    if (Number.isFinite(n)) display.scale = cleanValue(DISPLAY.scale, n);
  }

  return validate(d);
}

/** Design for quick params, given the presets when they name one (?p=). */
export function fromQuick(q: Quick, presets: readonly Preset[] = []): Design {
  const p = q.get('p')?.toLowerCase();
  // A retired preset's id opens the preset that replaced it.
  const named = p ? (presets.find((x) => x.id === p) ?? presets.find((x) => x.was?.includes(p))) : undefined;
  const base = named?.design ?? DEFAULT_DESIGN;
  return applyQuick(base, q);
}

/** Design for a URL's query string. */
export const fromQuery = (search: string, presets: readonly Preset[] = []) => fromQuick(readQuick(search), presets);
