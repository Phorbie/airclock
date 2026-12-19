/**
 * One search box for every place: the bundled cities (no network needed),
 * IANA zone names, UTC offsets, and Open-Meteo's geocoder for everything else.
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

interface Geo {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  country?: string;
  country_code?: string;
  admin1?: string;
}

/** Open-Meteo's free geocoder: any town on Earth, with its time zone. */
export async function searchOnline(query: string, signal?: AbortSignal): Promise<Hit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const body = (await res.json()) as { results?: Geo[] };
  return (body.results ?? [])
    .filter((g) => g.timezone && g.timezone !== 'GMT')
    .map((g) => ({
      key: 'g:' + g.id,
      name: g.name,
      detail: [g.admin1, g.country ?? countryName(g.country_code ?? '')].filter(Boolean).join(', '),
      place: {
        tz: g.timezone,
        name: g.name,
        lat: Math.round(g.latitude * 1e4) / 1e4,
        lon: Math.round(g.longitude * 1e4) / 1e4,
      },
    }));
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
