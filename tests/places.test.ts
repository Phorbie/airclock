import { describe, expect, it } from 'vitest';
import { CITIES, canonicalZone, cityOf, cityPlace, findCity, normalize, resolveZone } from '../src/lib/cities';
import { isValidZone, validate, sameDesign } from '../src/lib/schema';
import { daylight, solarElevation } from '../src/lib/sun';
import { DEFAULT_DESIGN, PRESETS, presetById } from '../src/lib/presets';
import screens from '../scripts/screens.mjs?raw';

describe('cities', () => {
  it('every city has a zone this runtime knows, and sane coordinates', () => {
    for (const c of CITIES) {
      expect(isValidZone(c.tz), c.name).toBe(true);
      if (c.lat !== undefined) {
        expect(Math.abs(c.lat)).toBeLessThanOrEqual(90);
        expect(Math.abs(c.lon!)).toBeLessThanOrEqual(180);
      }
    }
  });

  it('aliases are unique', () => {
    const keys = CITIES.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('finds cities however they are typed', () => {
    expect(findCity('São Paulo')?.key).toBe('saopaulo');
    expect(findCity('new_york')?.key).toBe('nyc');
    expect(findCity('NEW-YORK')?.key).toBe('nyc');
    expect(findCity("st john's")?.key).toBe('stjohns');
    expect(normalize('Zürich')).toBe('zurich');
  });

  it('keeps the city name, not the zone city: mumbai stays Mumbai', () => {
    expect(resolveZone('mumbai')).toMatchObject({ tz: 'Asia/Kolkata', name: 'Mumbai' });
  });

  it('IANA zones resolve case-insensitively, borrowing table coordinates when the city matches', () => {
    expect(canonicalZone('asia/tokyo')).toBe('Asia/Tokyo');
    expect(resolveZone('asia/tokyo')).toMatchObject({ tz: 'Asia/Tokyo', name: 'Tokyo', lat: 35.68 });
    expect(resolveZone('America/Boise')).toEqual({ tz: 'America/Boise' });
    expect(resolveZone('Nowhere/Special')).toBeUndefined();
  });

  it('cityOf recognises exactly a table place', () => {
    const p = cityPlace(findCity('tokyo')!);
    expect(cityOf(p)?.key).toBe('tokyo');
    expect(cityOf({ ...p, name: 'Office' })).toBeUndefined();
  });
});

describe('sun', () => {
  it('high at noon in summer, below the horizon at midnight', () => {
    expect(solarElevation(new Date('2026-06-21T12:00:00Z'), 51.5, -0.13)).toBeCloseTo(61.9, 0);
    expect(daylight(new Date('2026-06-21T00:00:00Z'), 51.5, -0.13)).toBe('night');
    expect(daylight(new Date('2026-06-21T12:00:00Z'), 51.5, -0.13)).toBe('day');
  });

  it('polar night and midnight sun', () => {
    expect(daylight(new Date('2026-12-21T11:00:00Z'), 78.2, 15.6)).toBe('night'); // Svalbard
    expect(daylight(new Date('2026-06-21T23:00:00Z'), 78.2, 15.6)).toBe('day');
  });
});

describe('presets', () => {
  it('are valid, distinct and stable under validation', () => {
    const all = [DEFAULT_DESIGN, ...PRESETS.map((p) => p.design)];
    for (const d of all) expect(sameDesign(validate(JSON.parse(JSON.stringify(d))), d)).toBe(true);
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) expect(sameDesign(all[i], all[j])).toBe(false);
  });

  it('still open all ten v1 presets, the retired ones as the preset that replaced them', () => {
    for (const id of ['minimal', 'bedside', 'world', 'analog', 'watch', 'linear', 'weather', 'serif', 'colors', 'analog-world'])
      expect(presetById(id), id).toBeDefined();
    expect(presetById('watch')!.id).toBe('analog');
    expect(presetById('Bedside')!.id).toBe('nightstand');
  });

  it('send every retired id to exactly one kept preset, never one still in use', () => {
    const ids = PRESETS.map((p) => p.id);
    const was = PRESETS.flatMap((p) => p.was ?? []);
    expect(was).toHaveLength(35);
    expect(new Set(was).size).toBe(was.length);
    for (const id of was) expect(ids).not.toContain(id);
  });

  it('make a gallery of at least 30, all listed for the screenshot check', () => {
    expect(PRESETS.length + 1).toBeGreaterThanOrEqual(30);
    const src = screens;
    const listed = [...src.slice(src.indexOf('const PRESETS'), src.indexOf('];', src.indexOf('const PRESETS'))).matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
    expect(listed).toEqual(PRESETS.map((p) => p.id));
  });

  it('the default design shows the logo, the date and one clock', () => {
    expect(DEFAULT_DESIGN.widgets.map((w) => `${w.type}@${w.slot}`)).toEqual(['logo@tl', 'date@tr', 'clock@c']);
  });
});
