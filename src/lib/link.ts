/**
 * Writing links. `toUrl` writes quick params whenever they rebuild the design
 * exactly, and the whole design in the hash otherwise, so links stay readable
 * when they can be. Split from codec.ts so the clock page loads it only when
 * a design changes.
 */
import { minify, sameDesign, type Design, type Place, type Widget } from './schema';
import { DEFAULT_DESIGN, PRESETS } from './presets';
import { cityOf } from './cities';
import { ORDER, through, toB64url } from './codec';
import { applyQuick, clocksIn, FILL_NAMES, SCALE_NAMES } from './quick';

export async function encodeDesign(d: Design): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(minify(d)));
  return toB64url(await through(json, new CompressionStream('deflate-raw')));
}


function zoneToken(z: unknown): string | null {
  if (z === 'local') return 'local';
  if (!z || typeof z !== 'object') return null;
  const p = z as Place;
  const c = cityOf(p);
  if (c) return c.key;
  if (p.tz && p.name === undefined && p.lat === undefined) return p.tz;
  return null;
}

function locationToken(l: unknown): string | null {
  if (l === 'auto') return 'auto';
  if (!l || typeof l !== 'object') return null;
  const p = l as Place;
  const c = cityOf(p);
  if (c) return c.key;
  if (p.lat !== undefined && p.tz === undefined && p.name === undefined) return `${p.lat},${p.lon}`;
  return null;
}

const num = (n: number) => String(Number(n.toFixed(2)));
const hex = (c: unknown) => (c === null ? '0' : String(c).slice(1));

/** Quick params that might turn `base` into `target`; checked by the caller. */
function quickDiff(base: Design, target: Design): Map<string, string> | null {
  const out = new Map<string, string>();
  const b = base.theme, t = target.theme;
  if (b.mode !== t.mode) out.set('t', t.mode);
  if (b.font !== t.font) out.set('f', t.font);
  if (b.fg !== t.fg) out.set('fg', hex(t.fg));
  if (b.bg !== t.bg) out.set('bg', hex(t.bg));
  if (b.accent !== t.accent) out.set('ac', hex(t.accent));
  if (b.background !== t.background) out.set('bk', t.background);
  if (b.weather !== t.weather) out.set('wx', t.weather);

  const bc = clocksIn(base, 'c'), tc = clocksIn(target, 'c');
  const zones = (ws: Widget[]) => JSON.stringify(ws.map((w) => w.props.zone));
  if (zones(bc) !== zones(tc)) {
    if (!tc.length) return null;
    const tokens = tc.map((w) => zoneToken(w.props.zone));
    if (tokens.some((x) => x === null || x.includes(','))) return null;
    out.set('z', tokens.join(','));
  }
  const labels = tc.map((w) => String(w.props.label ?? ''));
  if (labels.some((l) => l.includes(','))) return null;
  if (labels.some(Boolean) || (out.has('z') ? false : bc.some((w) => w.props.label))) out.set('l', labels.join(','));

  const b0 = clocksIn(base)[0], t0 = clocksIn(target)[0];
  if (t0) {
    const bp = b0?.props ?? {};
    if (bp.labelStyle !== t0.props.labelStyle) out.set('ls', String(t0.props.labelStyle));
    if (bp.face !== t0.props.face) out.set('fc', String(t0.props.face));
    if (bp.hours !== t0.props.hours) out.set('h', String(t0.props.hours));
    if (bp.seconds !== t0.props.seconds) out.set('s', t0.props.seconds ? '1' : '0');
    if (bp.blink !== t0.props.blink) out.set('b', t0.props.blink ? '1' : '0');
  }

  const bw = base.widgets.find((w) => w.type === 'weather');
  const tw = target.widgets.find((w) => w.type === 'weather');
  if (tw) {
    const tok = locationToken(tw.props.place);
    if (tok === null) return null;
    if (!bw) out.set('w', tok === 'auto' ? '1' : tok);
    else if (JSON.stringify(bw.props.place) !== JSON.stringify(tw.props.place)) out.set('w', tok);
    if ((bw?.props.units ?? 'auto') !== tw.props.units) out.set('u', String(tw.props.units));
  } else if (bw) out.set('w', '0');

  const hasDate = (d: Design) =>
    d.widgets.some((w) => w.type === 'date') || clocksIn(d).some((w) => w.props.date !== 'none');
  const fmtOf = (d: Design) => {
    const w = d.widgets.find((x) => x.type === 'date');
    if (w) return String(w.props.format);
    const c = clocksIn(d).find((x) => x.props.date !== 'none');
    return c ? String(c.props.dateFormat) : 'med';
  };
  if (hasDate(base) && !hasDate(target)) out.set('d', '0');
  else if (hasDate(target)) {
    if (fmtOf(base) !== fmtOf(target) || !hasDate(base)) out.set('d', fmtOf(target) === 'med' ? '1' : fmtOf(target));
  }

  const hasLogo = (d: Design) => d.widgets.some((w) => w.type === 'logo');
  if (hasLogo(base) !== hasLogo(target)) out.set('lg', hasLogo(target) ? '1' : '0');

  const bd = base.display, td = target.display;
  if (bd.kiosk !== td.kiosk) out.set('k', td.kiosk ? '1' : '0');
  if (bd.lowPower !== td.lowPower) out.set('lp', td.lowPower ? '1' : '0');
  if (bd.arrange !== td.arrange) out.set('ly', td.arrange);
  if (bd.fill !== td.fill) {
    const name = Object.keys(FILL_NAMES).find((k) => FILL_NAMES[k] === td.fill);
    out.set('sz', name ?? num(td.fill));
  }
  if (bd.scale !== td.scale) {
    const name = Object.keys(SCALE_NAMES).find((k) => SCALE_NAMES[k] === td.scale);
    out.set('gs', name ?? num(td.scale));
  }
  return out;
}

const enc = (v: string) =>
  encodeURIComponent(v).replace(/%2C/g, ',').replace(/%2F/g, '/').replace(/%20/g, '+');

function serialize(q: Map<string, string>): string {
  const parts: string[] = [];
  for (const k of ORDER) if (q.has(k)) parts.push(`${k}=${enc(q.get(k)!)}`);
  return parts.length ? '?' + parts.join('&') : '';
}

/** The shortest quick-param query that rebuilds `d` exactly, or null. */
export function toQuick(d: Design): string | null {
  if (sameDesign(d, DEFAULT_DESIGN)) return '';
  // A design that is exactly a preset is written by name, even when params would be shorter.
  const exact = PRESETS.find((p) => sameDesign(p.design, d));
  if (exact) return `?p=${exact.id}`;
  const bases: [string | null, Design][] = [[null, DEFAULT_DESIGN], ...PRESETS.map((p) => [p.id, p.design] as [string, Design])];
  let best: string | null = null;
  for (const [id, base] of bases) {
    const q = quickDiff(base, d);
    if (!q) continue;
    if (id) q.set('p', id);
    if (!sameDesign(applyQuick(base, q), d)) continue;
    const s = serialize(q);
    if (best === null || s.length < best.length) best = s;
  }
  return best;
}

/** The query-and-hash part of a link to `d`: "", "?z=tokyo", or "#d=…". */
export async function toUrl(d: Design): Promise<string> {
  const quick = toQuick(d);
  if (quick !== null) return quick;
  return '#d=' + (await encodeDesign(d));
}
