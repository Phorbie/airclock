import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchOnline } from '../src/editor/places';

// Small files in the shape scripts/places.mjs writes.
const FILES: Record<string, unknown> = {
  po: {
    rows: [
      ['Porto Alegre', 'Rio Grande do Sul', 'BR', -30.03, -51.23, 'America/Sao_Paulo'],
      ['Portland', 'Oregon', 'US', 45.52, -122.68, 'America/Los_Angeles'],
      ['Porto', 'Porto', 'PT', 41.15, -8.61, 'Europe/Lisbon'],
      ['Portland', 'Maine', 'US', 43.66, -70.26, 'America/New_York'],
    ],
  },
  lo: { rows: [['Łódź', 'Łódź Voivodeship', 'PL', 51.77, 19.45, 'Europe/Warsaw', 'Lodz']] },
  sa: { split: true, rows: [['San Antonio', 'Texas', 'US', 29.42, -98.49, 'America/Chicago']] },
  san: {
    rows: [
      ['San Antonio', 'Texas', 'US', 29.42, -98.49, 'America/Chicago'],
      ['Santiago', 'Santiago Metropolitan', 'CL', -33.46, -70.65, 'America/Santiago'],
    ],
  },
};
const asked: string[] = [];
function serve(offline = false) {
  asked.length = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    if (offline) throw new TypeError('Failed to fetch');
    const key = url.match(/\/places\/(\w+)\.json$/)?.[1] ?? '';
    return key in FILES
      ? new Response(JSON.stringify(FILES[key]), { headers: { 'content-type': 'application/json' } })
      : new Response('<!doctype html>Not found', { status: 404, headers: { 'content-type': 'text/html' } });
  });
}
afterEach(() => vi.unstubAllGlobals());

describe('place search from our own list', () => {
  it('finds towns by their first letters, whole names first, with region and country', async () => {
    serve();
    const hits = await searchOnline('Porto');
    expect(hits.map((h) => h.name)).toEqual(['Porto', 'Porto Alegre']);
    expect(hits[0]).toMatchObject({ detail: 'Porto, Portugal', place: { tz: 'Europe/Lisbon', name: 'Porto', lat: 41.15, lon: -8.61 } });
    expect(asked).toEqual(['/places/po.json']);
  });

  it('narrows by region or country', async () => {
    serve();
    expect((await searchOnline('portland, maine')).map((h) => h.place.tz)).toEqual(['America/New_York']);
    expect((await searchOnline('portland us')).map((h) => h.detail)).toEqual(['Oregon, United States', 'Maine, United States']);
  });

  it('finds a name by its plain spelling', async () => {
    serve();
    expect((await searchOnline('lodz')).map((h) => h.name)).toEqual(['Łódź']);
  });

  it('opens the three-letter file where two letters would be too many', async () => {
    serve();
    expect((await searchOnline('Sa')).map((h) => h.name)).toEqual(['San Antonio']);
    expect((await searchOnline('Santia')).map((h) => h.name)).toEqual(['Santiago']);
  });

  it('finds nothing where no town starts so, and says so when offline', async () => {
    serve();
    expect(await searchOnline('qx')).toEqual([]);
    expect(await searchOnline('q')).toEqual([]);
    serve(true);
    await expect(searchOnline('zz')).rejects.toThrow();
  });
});
