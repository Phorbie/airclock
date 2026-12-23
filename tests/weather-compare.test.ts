import { describe, expect, it } from 'vitest';
import { sampleOf, summarizeCompare, type Sample } from '../worker/weather-compare';

const s = (hour: string, city: string, source: Sample['source'], o: Partial<Sample> = {}): Sample => ({
  hour, city, source, temp: 10, code: 0, feels: 9, wind: 10, hi: 12, lo: 4, dayCode: 3, chance: 20, ...o,
});

describe('weather comparison', () => {
  it('pairs each hour’s two answers and sums how far apart they are', () => {
    const r = summarizeCompare([
      s('2026-12-23T10', 'Oslo', 'ours', { temp: 1, code: 3 }),
      s('2026-12-23T10', 'Oslo', 'open-meteo', { temp: 2, code: 2 }),
      s('2026-12-23T11', 'Oslo', 'ours', { temp: 3, code: 61, hi: 14 }),
      s('2026-12-23T11', 'Oslo', 'open-meteo', { temp: 2, code: 63, chance: 60 }),
      s('2026-12-23T10', 'London', 'ours', { temp: 8 }),
      s('2026-12-23T10', 'London', 'open-meteo', { temp: 12 }),
      // No pair: left out.
      s('2026-12-23T12', 'London', 'ours', { temp: 40 }),
    ]);
    expect(r.since).toBe('2026-12-23T10');
    expect(r.cities.map((c) => c.city)).toEqual(['Oslo', 'London']);
    const oslo = r.cities[0];
    expect(oslo).toMatchObject({ hours: 2, temp: 0, tempAbs: 1, sameSky: 0.5, hiAbs: 1, chanceAbs: 20 });
    expect(r.cities[1]).toMatchObject({ hours: 1, temp: -4, tempAbs: 4, sameSky: 1 });
    expect(r.all).toMatchObject({ hours: 3, tempAbs: 2 });
    expect(r.apart[0]).toMatchObject({ city: 'London', ours: { temp: 8, sky: 'Clear' }, theirs: { temp: 12 } });
  });

  it('is empty before the first hour', () => {
    expect(summarizeCompare([])).toEqual({ since: null, cities: [], all: null, apart: [] });
  });

  it('reads tomorrow from a reading, and nothing from a broken one', () => {
    const reading = {
      current: { time: '', temperature_2m: 5, apparent_temperature: 2, weather_code: 3, is_day: 1 as const, wind_speed_10m: 12, wind_direction_10m: 0 },
      daily: {
        time: ['2026-12-23', '2026-12-24'], weather_code: [3, 61], temperature_2m_max: [6, 8], temperature_2m_min: [1, 3],
        precipitation_probability_max: [10, 70], sunrise: [], sunset: [],
      },
    };
    expect(sampleOf(reading, 'h', 'Oslo', 'ours')).toMatchObject({ temp: 5, hi: 8, lo: 3, dayCode: 61, chance: 70 });
    expect(sampleOf({ ...reading, daily: { ...reading.daily, time: ['2026-12-23'] } }, 'h', 'Oslo', 'ours')).toBeNull();
  });
});
