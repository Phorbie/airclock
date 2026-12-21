import { describe, expect, it } from 'vitest';
import { FIXED, moodFor, moodOf, particles } from '../src/lib/ambience';
import { THEME } from '../src/lib/schema';

describe('weather moods', () => {
  it('maps weather codes to what is drawn', () => {
    expect(moodFor(0, true)).toMatchObject({ rain: 0, snow: 0, fog: 0, clouds: 0, stars: 0, storm: false });
    expect(moodFor(3, true).clouds).toBeGreaterThan(0.8);
    expect(moodFor(45, true).fog).toBeGreaterThan(0.5);
    expect(moodFor(61, true).rain).toBeLessThan(moodFor(65, true).rain);
    expect(moodFor(71, true).snow).toBeLessThan(moodFor(75, true).snow);
    expect(moodFor(95, true)).toMatchObject({ storm: true });
    expect(moodFor(95, true).rain).toBeGreaterThan(0.5);
  });

  it('shows stars only on a clear enough night', () => {
    expect(moodFor(0, false).stars).toBe(1);
    expect(moodFor(1, false).stars).toBeGreaterThan(0.5);
    expect(moodFor(0, true).stars).toBe(0);
    expect(moodFor(3, false).stars).toBe(0);
    expect(moodFor(61, false).stars).toBe(0);
    expect(moodFor(45, false).stars).toBe(0);
  });

  it('leans rain with the wind, east or west', () => {
    expect(moodFor(63, true, 30, 270).lean).toBeGreaterThan(0);
    expect(moodFor(63, true, 30, 90).lean).toBeLessThan(0);
    expect(moodFor(63, true, 30, 0).lean).toBe(0);
    expect(moodFor(63, true, 200, 270).lean).toBe(1);
    expect(moodFor(63, true).lean).toBe(0);
  });

  it('reads a design setting', () => {
    expect(moodOf('off', { code: 61, isDay: true })).toBeNull();
    expect(moodOf('live', null)).toBeNull();
    expect(moodOf('live', { code: 73, isDay: true })!.snow).toBeGreaterThan(0);
    expect(moodOf('stars', null)!.stars).toBe(1);
    expect(moodOf('rain', null)!.rain).toBeGreaterThan(0);
    expect(moodOf('nonsense', null)).toBeNull();
  });

  it('offers every fixed mood as a setting, and nothing else', () => {
    expect(THEME.weather.options).toEqual(['off', 'live', ...Object.keys(FIXED)]);
    for (const k of Object.keys(FIXED)) expect(moodOf(k, null)).not.toBeNull();
  });

  it('scales particles with the screen, up to a limit', () => {
    expect(particles(1, 1000, 1000, 100)).toBe(100);
    expect(particles(0.5, 1000, 1000, 100)).toBe(50);
    expect(particles(1, 500, 500, 100)).toBe(25);
    expect(particles(1, 4000, 4000, 100)).toBe(250);
    expect(particles(0, 1000, 1000, 100)).toBe(0);
  });
});
