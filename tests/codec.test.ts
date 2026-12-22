import { describe, expect, it } from 'vitest';
import { decodeDesign, fromUrl, readQuick } from '../src/lib/codec';
import { applyQuick, fromQuery } from '../src/lib/quick';
import { encodeDesign, toQuick, toUrl } from '../src/lib/link';
import { DEFAULT_DESIGN, GROUPS, PRESETS, presetById } from '../src/lib/presets';
import { makeWidget, sameDesign, validate, type Design } from '../src/lib/schema';

const roundTrip = async (d: Design) => {
  const url = await toUrl(d);
  const u = new URL('https://airclock.net/' + url);
  return { url, back: await fromUrl(u.search, u.hash) };
};

describe('quick params', () => {
  it('no params gives the default design', () => {
    expect(sameDesign(fromQuery(''), DEFAULT_DESIGN)).toBe(true);
  });

  it('resolves cities, IANA zones and local in order', () => {
    const d = fromQuery('?z=tokyo,America/Chicago,local,nonsense,mumbai');
    const zones = d.widgets.filter((w) => w.type === 'clock').map((w) => w.props.zone);
    expect(zones).toEqual([
      { tz: 'Asia/Tokyo', name: 'Tokyo', lat: 35.68, lon: 139.69 },
      { tz: 'America/Chicago', name: 'Chicago', lat: 41.88, lon: -87.63 },
      'local',
      { tz: 'Asia/Kolkata', name: 'Mumbai', lat: 19.08, lon: 72.88 },
    ]);
  });

  it('accepts long names, and the short name wins', () => {
    expect(readQuick('?theme=light&t=dark').get('t')).toBe('dark');
    expect(readQuick('?t=dark&theme=light').get('t')).toBe('dark');
    expect(fromQuery('?face=analog').widgets.find((w) => w.type === 'clock')!.props.face).toBe('analog');
  });

  it('ignores invalid values', () => {
    const d = fromQuery('?fc=cuckoo&t=purple&fg=zzz&sz=huge&h=13');
    expect(sameDesign(d, DEFAULT_DESIGN)).toBe(true);
  });

  it('applies on top of a preset', () => {
    const d = fromQuery('?p=railway&t=dark', PRESETS);
    const railway = presetById('railway')!.design;
    expect(d.theme.mode).toBe('dark');
    expect(d.widgets.find((w) => w.type === 'clock')!.props).toEqual(railway.widgets.find((w) => w.type === 'clock')!.props);
  });

  it('opens the preset that replaced a retired one', () => {
    expect(sameDesign(fromQuery('?p=watch', PRESETS), presetById('analog')!.design)).toBe(true);
    expect(sameDesign(fromQuery('?p=hex', PRESETS), presetById('chroma')!.design)).toBe(true);
    expect(fromQuery('?p=stargazer&t=light', PRESETS).theme.mode).toBe('light');
  });

  it('shows the face or background that replaced a retired one', () => {
    const face = (q: string) => fromQuery(q).widgets.find((w) => w.type === 'clock')!.props;
    expect(face('?fc=hex')).toMatchObject({ face: 'chroma', hex: true });
    expect(face('?fc=rose')).toMatchObject({ face: 'polygon', figure: 'petals' });
    expect(face('?fc=tally').face).toBe('linear');
    expect(face('?fc=minutes').face).toBe('decimal');
    expect(face('?fc=glyphs').face).toBe('numerals');
    expect(face('?fc=incense').face).toBe('candle');
    expect(fromQuery('?bk=starfield').theme.background).toBe('nebula');
    expect(fromQuery('?bk=bokeh').theme.background).toBe('flow');
    expect(face('?fc=constructor').face).toBe('digital');
    expect(fromQuery('?bk=__proto__').theme.background).toBe('solid');
  });

  it('reads a design saved with a retired face, background or option, scenes too', () => {
    const d = validate({
      theme: { background: 'starfield' },
      widgets: [
        { type: 'clock', slot: 'c', props: { face: 'hex', wash: 'screen', seconds: true } },
        { type: 'clock', slot: 'bc', props: { face: 'rose', reading: 'art' } },
      ],
    });
    expect(d.theme.background).toBe('nebula');
    expect(d.widgets[0].props).toMatchObject({ face: 'chroma', hex: true, wash: 'screen', seconds: true });
    expect(d.widgets[1].props).toMatchObject({ face: 'polygon', figure: 'petals', reading: 'art' });
  });

  it('weather by city, coordinates and off', () => {
    expect(fromQuery('?w=paris').widgets.find((w) => w.type === 'weather')!.props.place).toMatchObject({ name: 'Paris' });
    expect(fromQuery('?w=51.5,-0.12').widgets.find((w) => w.type === 'weather')!.props.place).toEqual({ lat: 51.5, lon: -0.12 });
    expect(fromQuery('?p=forecast&w=0', PRESETS).widgets.some((w) => w.type === 'weather')).toBe(false);
  });

  it('date off removes date widgets and inline dates', () => {
    const d = fromQuery('?p=analog-world&d=0', PRESETS);
    expect(d.widgets.some((w) => w.type === 'date')).toBe(false);
    expect(d.widgets.filter((w) => w.type === 'clock').every((w) => w.props.date === 'none')).toBe(true);
  });

  it('named and numeric sizes', () => {
    expect(fromQuery('?sz=xl').display.fill).toBe(1);
    expect(fromQuery('?sz=0.55').display.fill).toBe(0.55);
    expect(fromQuery('?gs=l').display.scale).toBe(1.25);
  });
});

describe('links', () => {
  it('default design is an empty link', async () => {
    expect(await toUrl(DEFAULT_DESIGN)).toBe('');
  });

  it('every preset is ?p=<id>', async () => {
    for (const p of PRESETS) expect(await toUrl(p.design)).toBe(`?p=${p.id}`);
  });

  it('writes readable params when they rebuild the design', async () => {
    const d = fromQuery('?z=tokyo,nyc&fc=analog&t=dark');
    expect(await toUrl(d)).toBe('?z=tokyo,nyc&fc=analog&t=dark');
  });

  it('picks the shortest base', async () => {
    const d = fromQuery('?p=railway&t=dark&k=1', PRESETS);
    expect(await toUrl(d)).toBe('?p=railway&t=dark&k=1');
  });

  it('falls back to the hash for what params cannot say, and the hash round-trips', async () => {
    const d = structuredClone(DEFAULT_DESIGN);
    d.widgets.push(makeWidget('clock', 'bl', { zone: { tz: 'Asia/Tokyo', name: 'Office' }, face: 'analog' }, 0.8));
    const { url, back } = await roundTrip(d);
    expect(url.startsWith('#d=')).toBe(true);
    expect(sameDesign(back, d)).toBe(true);
  });

  it('round-trips a spread of designs', async () => {
    const cases = [
      '?z=sydney,london&l=Home,Work&h=24&s=1',
      '?p=desk&f=serif&ac=ff8800',
      '?w=tokyo&u=c&d=iso&lg=0',
      '?fc=linear&s=1&sz=0.6&gs=1.5&ly=column',
      '?p=nightstand&k=1&fg=0',
    ];
    for (const c of cases) {
      const d = fromQuery(c, PRESETS);
      const { back } = await roundTrip(d);
      expect(sameDesign(back, d), c).toBe(true);
    }
  });

  it('a corrupt hash falls back to the query', async () => {
    const d = await fromUrl('?t=light', '#d=not-really-deflate');
    expect(d.theme.mode).toBe('light');
  });

  it('hash payload survives encode/decode with unicode', async () => {
    const d = validate({ widgets: [{ type: 'clock', slot: 'c', props: { label: 'Zürich — 東京' } }] });
    const back = await decodeDesign(await encodeDesign(d));
    expect(back && sameDesign(back, d)).toBe(true);
  });

  it('quick params apply on top of a hash design', async () => {
    const base = validate({ widgets: [{ type: 'clock', slot: 'c', props: { face: 'analog', numerals: true } }] });
    const hash = '#d=' + (await encodeDesign(base));
    const d = await fromUrl('?k=1', hash);
    expect(d.display.kiosk).toBe(true);
    expect(d.widgets[0].props.numerals).toBe(true);
  });

  it('toQuick returns null when nothing fits', () => {
    const d = validate({ widgets: [{ type: 'weather', slot: 'tl', props: { emphasis: 'both' } }] });
    expect(toQuick(d)).toBeNull();
  });
});

describe('applyQuick', () => {
  it('does not mutate its base', () => {
    const before = JSON.stringify(DEFAULT_DESIGN);
    applyQuick(DEFAULT_DESIGN, readQuick('?z=tokyo&t=dark&w=paris&d=0&lg=0'));
    expect(JSON.stringify(DEFAULT_DESIGN)).toBe(before);
  });
});

describe('gallery groups', () => {
  it('put every preset in exactly one group', () => {
    const ids = GROUPS.flatMap((g) => g.ids);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(PRESETS.map((p) => p.id).sort());
  });
});
