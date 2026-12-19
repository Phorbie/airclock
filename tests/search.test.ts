import { beforeAll, describe, expect, it } from 'vitest';
import { loadPlaces, merge, searchLocal, type Hit } from '../src/editor/places';
import { isValidZone } from '../src/lib/schema';

beforeAll(async () => {
  await loadPlaces();
});

const names = (hits: Hit[]) => hits.map((h) => h.name);

describe('place search', () => {
  it('finds bundled cities by name, alias and prefix, best first', () => {
    expect(searchLocal('mumbai')[0]).toMatchObject({ name: 'Mumbai', detail: 'India', place: { tz: 'Asia/Kolkata' } });
    expect(searchLocal('bombay')[0].name).toBe('Mumbai');
    expect(searchLocal('san')[0].name).toMatch(/^San/);
    expect(searchLocal('sao paulo')[0].name).toBe('São Paulo');
  });

  it('includes cities beyond the hand-made table', () => {
    const kinshasa = searchLocal('kinshasa')[0];
    expect(kinshasa).toMatchObject({ name: 'Kinshasa', place: { tz: 'Africa/Kinshasa' } });
    expect(kinshasa.place.lat).toBeCloseTo(-4.33, 1);
  });

  it('narrows by country', () => {
    expect(searchLocal('hyderabad')[0].detail).toBe('India');
    expect(searchLocal('hyderabad pk')[0].detail).toBe('Pakistan');
    expect(searchLocal('hyderabad pakistan')[0].detail).toBe('Pakistan');
  });

  it('every bundled zone works in this runtime', async () => {
    const all = await loadPlaces();
    expect(all.length).toBeGreaterThan(500);
    for (const e of all) expect(isValidZone(e.place.tz!), e.name).toBe(true);
  });

  it('understands IANA names and fixed offsets', () => {
    expect(searchLocal('asia/tok').some((h) => h.place.tz === 'Asia/Tokyo')).toBe(true);
    expect(searchLocal('UTC+5')[0]).toMatchObject({ name: 'UTC+5', place: { tz: 'Etc/GMT-5' } });
    expect(searchLocal('gmt-3')[0].place.tz).toBe('Etc/GMT+3');
    expect(searchLocal('utc+15').some((h) => h.name === 'UTC+15')).toBe(false);
  });

  it('merges online results without repeating a city', () => {
    const local = searchLocal('paris', 3);
    const online: Hit[] = [
      { key: 'g:1', name: 'Paris', detail: 'Île-de-France, France', place: { tz: 'Europe/Paris', name: 'Paris', lat: 48.85, lon: 2.35 } },
      { key: 'g:2', name: 'Paris', detail: 'Texas, United States', place: { tz: 'America/Chicago', name: 'Paris', lat: 33.66, lon: -95.55 } },
    ];
    const out = merge(local, online);
    expect(names(out).filter((n) => n === 'Paris')).toHaveLength(2);
  });
});
