/**
 * Where a face that follows the sun takes it from: the clock's own place, a
 * city in the table for its zone, or else a guess, 40° north at the longitude
 * the zone's offset suggests.
 */
import { CITIES } from './cities';
import type { Place } from './schema';
import type { Parts } from './time';

export interface Spot { lat: number; lon: number; guess: boolean }

/** The zone's offset from UTC in ms, from the clock's reading and the instant. */
export const zoneOffset = (t: Parts, now: number) =>
  Math.round((Date.UTC(t.y, t.mo - 1, t.d, t.h, t.mi, t.s) - now) / 900_000) * 900_000;

export function spotOf(place: Place | undefined, zone: unknown, offset: number): Spot {
  const spot = place?.lat !== undefined ? place : CITIES.find((c) => typeof zone === 'object' && zone !== null && c.tz === (zone as Place).tz && c.lat !== undefined);
  if (spot?.lat !== undefined && spot.lon !== undefined) return { lat: spot.lat, lon: spot.lon, guess: false };
  return { lat: 40, lon: (offset / 3600_000) * 15, guess: true };
}
