/** Where on Earth a design is, for the sun: the first clock's place, the weather's place, or the device's zone. */
import { CITIES } from './cities';
import { localZone } from './time';
import type { Design, Place } from './schema';

type Coords = { lat: number; lon: number };
const at = (p: unknown): Coords | undefined => {
  const q = p as Place | undefined;
  return q && typeof q === 'object' && q.lat !== undefined && q.lon !== undefined ? { lat: q.lat, lon: q.lon } : undefined;
};
const inZone = (tz: string | undefined) => at(tz ? CITIES.find((c) => c.tz === tz && c.lat !== undefined) : undefined);

export function homeCoords(d: Design): Coords | undefined {
  const clock = d.widgets.find((w) => w.type === 'clock')?.props.zone as Place | string | undefined;
  return (
    at(clock) ??
    (typeof clock === 'object' ? inZone(clock.tz) : undefined) ??
    at(d.widgets.find((w) => w.type === 'weather')?.props.place) ??
    inZone(localZone())
  );
}
