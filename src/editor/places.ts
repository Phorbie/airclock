/**
 * One search box for every place: the bundled cities (no network needed),
 * IANA zone names, UTC offsets, and airclock.net's list of towns for everything
 * else (public/places, from GeoNames).
 * A result carries the time zone and coordinates, so it serves clocks and
 * weather alike, and keeps the name that was chosen.
 */
import { CITIES, normalize, zoneCity } from '../lib/cities';
import type { Place } from '../lib/schema';

export interface Hit {
  key: string;
  name: string;
  /** Country, region, or "Time zone". */
  detail: string;
  place: Place;
}

interface Entry {
  name: string;
  keys: string[];
  cc: string;
  place: Place;
}

let entries: Entry[] | undefined;
let loading: Promise<Entry[]> | undefined;

let regionNames: Intl.DisplayNames | undefined;
export function countryName(cc: string): string {
  if (!cc) return '';
  try {
    regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return regionNames.of(cc) ?? cc;
  } catch {
    return cc;
  }
}

/** The bundled cities, loaded on first use. */
export function loadPlaces(): Promise<Entry[]> {
  loading ??= import('./world-cities').then(({ WORLD, TABLE_COUNTRIES }) => {
    const cc = new Map(TABLE_COUNTRIES.split(',').map((s) => s.split(':') as [string, string]));
    const list: Entry[] = CITIES.map((c) => ({
      name: c.name,
      keys: [normalize(c.name), ...c.aliases],
      cc: cc.get(c.name) ?? '',
      place: c.lat === undefined ? { tz: c.tz, name: c.name } : { tz: c.tz, name: c.name, lat: c.lat, lon: c.lon },
    }));
    for (const line of WORLD.trim().split('\n')) {
      const [name, country, tz, lat, lon] = line.split('|');
      list.push({ name, keys: [normalize(name)], cc: country, place: { tz, name, lat: +lat, lon: +lon } });
    }
    entries = list;
    return list;
  });
  return loading;
}

let zones: string[] | undefined;
const allZones = () => (zones ??= ((Intl as any).supportedValuesOf?.('timeZone') as string[] | undefined) ?? []);

/** "UTC+5", "gmt-3": a fixed offset, as the Etc zone (whose sign is inverted). */
function offsetHit(q: string): Hit | undefined {
  const m = /^(?:utc|gmt)\s*([+-])\s*(\d{1,2})$/i.exec(q.trim());
  if (!m) return undefined;
  const h = Number(m[2]);
  if (h > 14 || (m[1] === '-' && h > 12)) return undefined;
  const name = `UTC${m[1]}${h}`;
  return { key: 'off:' + name, name, detail: 'Fixed offset, no daylight saving', place: { tz: `Etc/GMT${m[1] === '+' ? '-' : '+'}${h}`, name } };
}

/** Bundled matches, best first: exact name, then prefix, then a word start, then anywhere. */
export function searchLocal(query: string, limit = 8): Hit[] {
  const q = normalize(query);
  if (!q) return [];
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const scored: [number, number, Hit][] = [];
  const list = entries ?? [];
  list.forEach((e, i) => {
    let score = 9;
    for (const k of e.keys) {
      if (k === q) score = Math.min(score, 0);
      else if (k.startsWith(q)) score = Math.min(score, 1);
      else if (k.includes(q)) score = Math.min(score, 3);
    }
    if (score > 1 && words.length > 1) {
      // "portland us", "paris france"
      const country = normalize(countryName(e.cc));
      const [first, ...rest] = words;
      if (e.keys[0].startsWith(normalize(first)) && rest.every((w) => country.startsWith(normalize(w)) || e.cc.toLowerCase() === w))
        score = 2;
    }
    if (score < 9) scored.push([score, i, { key: 'c:' + e.name + e.cc, name: e.name, detail: countryName(e.cc), place: e.place }]);
  });
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = scored.slice(0, limit).map((s) => s[2]);

  const off = offsetHit(query);
  if (off) out.unshift(off);
  if (out.length < limit) {
    for (const tz of allZones()) {
      const n = normalize(tz);
      const city = normalize(zoneCity(tz));
      if (!(n.includes(q) || city.startsWith(q))) continue;
      if (out.some((h) => h.place.tz === tz && normalize(h.name) === city)) continue;
      out.push({ key: 'z:' + tz, name: zoneCity(tz), detail: tz, place: { tz } });
      if (out.length >= limit) break;
    }
  }
  return out.slice(0, limit);
}

/**
 * A town from airclock.net's own list (scripts/places.mjs, from GeoNames):
 * name, region, country, lat, lon, zone, and GeoNames' plain spelling when it differs.
 */
type Row = [string, string, string, number, number, string, string?];
interface Shard {
  /** Only the biggest places: three letters find the rest. */
  split?: boolean;
  rows: Row[];
  /** Each row's name and plain spelling, folded, worked out on first use. */
  keys?: string[][];
}
const shards = new Map<string, Promise<Shard | null>>();

/** One file of the list, kept for the session. A missing file (no town starts so) answers null. */
function shard(key: string): Promise<Shard | null> {
  let got = shards.get(key);
  if (!got) {
    got = fetch(`/places/${key}.json`)
      .then((res) => (res.ok && /json/.test(res.headers.get('content-type') ?? '') ? (res.json() as Promise<Shard>) : null))
      .catch((e) => {
        // Offline: try again next time.
        shards.delete(key);
        throw e;
      });
    shards.set(key, got);
  }
  return got;
}

/**
 * Any town of 5,000 people or more, from airclock.net's own list: only the file
 * for the first letters is fetched, so what's typed stays on this device.
 * "Portland, Maine" and "paris tx" narrow by region or country.
 */
export async function searchOnline(query: string, signal?: AbortSignal): Promise<Hit[]> {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const q = normalize(words.join(''));
  if (!/^[a-z0-9]{2}/.test(q)) return [];
  let s = await shard(q.slice(0, 2));
  if (s?.split && q.length > 2 && /^[a-z0-9]$/.test(q[2])) s = await shard(q.slice(0, 3));
  if (signal?.aborted) throw new DOMException('Search replaced', 'AbortError');
  if (!s) return [];
  const keys = (s.keys ??= s.rows.map((r) => [normalize(r[0]), r[6] ? normalize(r[6]) : '']));
  for (let k = words.length; k >= 1; k--) {
    const name = normalize(words.slice(0, k).join(''));
    const rest = words.slice(k).map(normalize);
    if (name.length < 2) break;
    const found: [number, number, Row][] = [];
    s.rows.forEach((r, i) => {
      const [a, b] = keys[i];
      if (!a.startsWith(name) && !(b && b.startsWith(name))) return;
      const country = normalize(countryName(r[2]));
      if (!rest.every((w) => normalize(r[1]).startsWith(w) || country.startsWith(w) || r[2].toLowerCase() === w)) return;
      // Whole names before longer ones, then biggest first (the file's order).
      found.push([a === name || b === name ? 0 : 1, i, r]);
    });
    if (found.length) {
      return found
        .sort((x, y) => x[0] - y[0] || x[1] - y[1])
        .slice(0, 8)
        .map(([, , [name, region, cc, lat, lon, tz]]) => ({
          key: `g:${lat},${lon}`,
          name,
          detail: [region, countryName(cc)].filter(Boolean).join(', '),
          place: { tz, name, lat, lon },
        }));
    }
  }
  return [];
}

/** Local and online results together, without repeating a city. */
export function merge(local: Hit[], online: Hit[], limit = 10): Hit[] {
  const out = [...local];
  for (const h of online) {
    const dup = out.some(
      (o) =>
        o.place.tz === h.place.tz &&
        normalize(o.name) === normalize(h.name) &&
        (o.place.lat === undefined || h.place.lat === undefined ||
          Math.abs(o.place.lat - h.place.lat) < 0.5 && Math.abs((o.place.lon ?? 0) - (h.place.lon ?? 0)) < 0.5),
    );
    if (!dup) out.push(h);
  }
  return out.slice(0, limit);
}
