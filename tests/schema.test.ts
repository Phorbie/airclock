import { describe, expect, it } from 'vitest';
import { cleanValue, minify, sameDesign, validate, WIDGETS, THEME, DISPLAY, makeWidget } from '../src/lib/schema';

describe('validate', () => {
  it('fills every default from nothing', () => {
    const d = validate(undefined);
    expect(d.v).toBe(2);
    expect(d.widgets).toEqual([]);
    for (const [k, def] of Object.entries(THEME)) expect((d.theme as any)[k]).toEqual(def.default);
    for (const [k, def] of Object.entries(DISPLAY)) expect((d.display as any)[k]).toEqual(def.default);
  });

  it('drops unknown widgets and props, and coerces bad values', () => {
    const d = validate({
      theme: { mode: 'neon', fg: 'FFF', extra: 1 },
      display: { fill: 9, scale: 'big' },
      widgets: [
        { type: 'toaster', slot: 'c' },
        { type: 'clock', slot: 'nowhere', props: { face: 'sundial', seconds: '1', zone: 'Mars/Olympus', label: 'x'.repeat(99) } },
      ],
    });
    expect(d.theme.mode).toBe('auto');
    expect(d.theme.fg).toBe('#ffffff');
    expect(d.display.fill).toBe(1);
    expect(d.display.scale).toBe(1);
    expect(d.widgets).toHaveLength(1);
    const c = d.widgets[0];
    expect(c.slot).toBe('c');
    expect(c.props.face).toBe('digital');
    expect(c.props.seconds).toBe(true);
    expect(c.props.zone).toBe('local');
    expect(String(c.props.label)).toHaveLength(40);
    expect('extra' in d.theme).toBe(false);
  });

  it('accepts zones as IANA strings or places, and rejects bad coordinates', () => {
    const z = WIDGETS.clock.props.zone;
    expect(cleanValue(z, 'Asia/Tokyo')).toEqual({ tz: 'Asia/Tokyo' });
    expect(cleanValue(z, { tz: 'Asia/Tokyo', name: 'Office', lat: 35.6812, lon: 139.7671 })).toEqual({
      tz: 'Asia/Tokyo', name: 'Office', lat: 35.6812, lon: 139.7671,
    });
    expect(cleanValue(z, { name: 'No zone' })).toBe('local');
    const loc = WIDGETS.weather.props.place;
    expect(cleanValue(loc, { lat: 95, lon: 0 })).toBe('auto');
    expect(cleanValue(loc, { lat: 48.85, lon: 2.35 })).toEqual({ lat: 48.85, lon: 2.35 });
  });

  it('snaps numbers to their step', () => {
    expect(cleanValue(DISPLAY.fill, 0.8333)).toBe(0.83);
    expect(cleanValue(DISPLAY.fill, 0.1)).toBe(0.3);
  });

  it('caps the number of widgets', () => {
    const d = validate({ widgets: Array.from({ length: 100 }, () => ({ type: 'logo', slot: 'tl' })) });
    expect(d.widgets.length).toBe(48);
  });

  it('keeps ids across validation so widgets update in place', () => {
    const w = makeWidget('clock', 'c');
    expect(validate({ widgets: [w] }).widgets[0].id).toBe(w.id);
    const dup = validate({ widgets: [w, { ...w }] }).widgets;
    expect(dup[0].id).not.toBe(dup[1].id);
  });
});

describe('minify', () => {
  it('drops defaults and round-trips through validate', () => {
    const d = validate({ theme: { mode: 'dark' }, widgets: [{ type: 'clock', slot: 'c', props: { face: 'analog' } }] });
    const m = minify(d);
    expect(m).toEqual({ v: 2, theme: { mode: 'dark' }, widgets: [{ type: 'clock', slot: 'c', props: { face: 'analog' } }] });
    expect(sameDesign(validate(m), d)).toBe(true);
  });
});
