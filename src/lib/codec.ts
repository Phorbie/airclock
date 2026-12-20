/**
 * Links. A design travels in the URL one of two ways:
 *
 *   ?z=tokyo,nyc&fc=analog   quick params, applied on top of the default design
 *                            or of a preset (?p=watch&t=light)
 *   #d=…                     the whole design, deflated and base64url-encoded
 *
 * This module reads links; link.ts writes them (loaded only when a design changes).
 */
import {
  DISPLAY,
  THEME,
  cleanValue,
  isFontId,
  makeWidget,
  minify,
  sameDesign,
  validate,
  DATE_FORMATS,
  WIDGETS,
  type Design,
  type Location,
  type Place,
  type Widget,
  type Zone,
} from './schema';
import { DEFAULT_DESIGN } from './default';
import type { Preset } from './presets';
import { cityOf, cityPlace, findCity, resolveZone } from './cities';

// ---------------------------------------------------------------------------
// Hash: the whole design
// ---------------------------------------------------------------------------

export function toB64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  let b = s.replace(/-/g, '+').replace(/_/g, '/');
  while (b.length % 4) b += '=';
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}

export async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function decodeDesign(s: string): Promise<Design | null> {
  try {
    const bytes = await through(fromB64url(s), new DecompressionStream('deflate-raw'));
    return validate(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Quick params
// ---------------------------------------------------------------------------

/** Long names people may type, mapped to the short names links are written with. */
const LONG: Record<string, string> = {
  preset: 'p', tz: 'z', zone: 'z', zones: 'z', label: 'l', labels: 'l', labelstyle: 'ls',
  face: 'fc', hours: 'h', format: 'h', seconds: 's', blink: 'b', theme: 't', font: 'f',
  accent: 'ac', weather: 'w', units: 'u', date: 'd', logo: 'lg', kiosk: 'k',
  lowpower: 'lp', layout: 'ly', arrange: 'ly', size: 'sz', fill: 'sz', scale: 'gs',
};

/** The order quick params are written in. */
export const ORDER = ['p', 'z', 'l', 'ls', 'fc', 'h', 's', 'b', 't', 'f', 'fg', 'bg', 'ac', 'w', 'u', 'd', 'lg', 'k', 'lp', 'ly', 'sz', 'gs'];

export const FILL_NAMES: Record<string, number> = { xs: 0.5, s: 0.65, m: 0.8, l: 0.9, xl: 1 };
export const SCALE_NAMES: Record<string, number> = { xs: 0.6, s: 0.8, m: 1, l: 1.25, xl: 1.5 };
const FACE_NAMES: Record<string, string> = {
  d: 'digital', a: 'analog', l: 'linear', led: 'segment', '7seg': 'segment', dots: 'matrix', words: 'word', bin: 'binary',
};

export type Quick = Map<string, string>;

/** Read quick params from a query string, long names folded onto short ones. */
export function readQuick(search: string): Quick {
  const q: Quick = new Map();
  const shortSeen = new Set<string>();
  for (const [rawKey, value] of new URLSearchParams(search)) {
    const lower = rawKey.toLowerCase();
    const key = LONG[lower] ?? lower;
    if (!ORDER.includes(key)) continue;
    // The short name wins when both are present.
    if (key === lower) shortSeen.add(key);
    else if (shortSeen.has(key)) continue;
    q.set(key, value.trim());
  }
  return q;
}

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
    if (def.options?.includes(val)) setAll(clocks, prop, val);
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
      if ((def.options as readonly string[]).includes(v.toLowerCase())) theme[prop] = v.toLowerCase();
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

/** Design for a URL's query, given the presets when it names one (?p=). */
export function fromQuery(search: string, presets: readonly Preset[] = []): Design {
  const q = readQuick(search);
  const p = q.get('p')?.toLowerCase();
  const base = (p && presets.find((x) => x.id === p)?.design) || DEFAULT_DESIGN;
  return applyQuick(base, q);
}

/** True when a link can be read without loading anything more: no ?p= and no #d=. */
export const readsNow = (search: string, hash: string) => !hashPayload(hash) && !readQuick(search).has('p');

export function hashPayload(hash: string): string | null {
  const m = /^#?(?:.*&)?d=([A-Za-z0-9_-]+)/.exec(hash);
  return m ? m[1] : null;
}

export async function fromUrl(search: string, hash: string): Promise<Design> {
  const payload = hashPayload(hash);
  if (payload) {
    const base = await decodeDesign(payload);
    if (base) return applyQuick(base, readQuick(search));
  }
  const presets = readQuick(search).has('p') ? (await import('./presets')).PRESETS : [];
  return fromQuery(search, presets);
}

