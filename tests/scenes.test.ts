import { describe, expect, it } from 'vitest';
import { minify, sameDesign, validate, withWidgets, type Design } from '../src/lib/schema';
import { fromUrl } from '../src/lib/codec';
import { toUrl } from '../src/lib/link';

const NIGHT = {
  name: 'Night',
  when: { from: '22:00', to: '07:00' },
  theme: { mode: 'dark', fg: '#ff3b30' },
  display: { fill: 0.6, kiosk: true },
  widgets: [{ type: 'clock', slot: 'c', props: { seconds: true } }],
};
const SRC = {
  v: 2,
  display: { switch: 'swipe' },
  widgets: [{ type: 'clock', slot: 'c' }, { type: 'date', slot: 'tr' }],
  scenes: [NIGHT, { name: 'Weekend', when: { days: 65, sun: 'day' }, widgets: [{ type: 'calendar', slot: 'c' }] }, 'junk'],
};

async function load(src: unknown): Promise<Design> {
  await withWidgets(src);
  return validate(src);
}

describe('scenes in a design', () => {
  it('loads on demand and cleans each scene', async () => {
    const d = await load(SRC);
    expect(d.scenes).toHaveLength(2);
    const [night, weekend] = d.scenes!;
    expect(night).toMatchObject({ name: 'Night', when: { auto: true, from: '22:00', to: '07:00', days: 127, sun: 'any', orient: 'any' } });
    expect(night.theme).toMatchObject({ mode: 'dark', fg: '#ff3b30' });
    // A scene keeps only its layout; the screen settings are the design's.
    expect(night.display).toEqual({ layout: 'auto', frame: 'stretch', shape: 1.78, fill: 0.6, arrange: 'auto', scale: 1 });
    expect(night.widgets[0].props).toMatchObject({ seconds: true });
    expect(weekend.widgets[0].type).toBe('calendar');
  });

  it('gives every widget its own id across scenes', async () => {
    const d = await load({ ...SRC, widgets: [{ id: 'w1', type: 'clock', slot: 'c' }], scenes: [{ ...NIGHT, widgets: [{ id: 'w1', type: 'clock', slot: 'c' }] }] });
    const ids = [...d.widgets, ...d.scenes!.flatMap((s) => s.widgets)].map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('minifies to what validate reads back', async () => {
    const d = await load(SRC);
    const m = minify(d) as { scenes: Record<string, unknown>[] };
    expect(m.scenes[0]).toEqual({
      name: 'Night',
      when: { from: '22:00', to: '07:00' },
      theme: { mode: 'dark', fg: '#ff3b30' },
      display: { fill: 0.6 },
      widgets: [{ type: 'clock', slot: 'c', props: { seconds: true } }],
    });
    expect(sameDesign(validate(m), d)).toBe(true);
  });

  it('travels in a link', async () => {
    const d = await load(SRC);
    const url = await toUrl(d);
    const u = new URL(url, 'https://airclock.net/');
    expect(sameDesign(await fromUrl(u.search, u.hash), d)).toBe(true);
  });
});

describe('scene schedules', async () => {
  const { applies, pickScene, sceneView, withScene, newScene } = await import('../src/lib/scenes');
  const at = (hm: string, weekday = 3, sunUp = true, portrait = false) => ({
    minute: +hm.slice(0, 2) * 60 + +hm.slice(3),
    weekday,
    sunUp,
    portrait,
  });
  const when = (w: object) => ({ auto: true, from: '', to: '', days: 127, sun: 'any' as const, orient: 'any' as const, ...w });

  it('reads time windows, overnight ones too', () => {
    const day = when({ from: '09:00', to: '17:00' });
    expect(applies(day, at('09:00'))).toBe(true);
    expect(applies(day, at('16:59'))).toBe(true);
    expect(applies(day, at('17:00'))).toBe(false);
    const night = when({ from: '22:00', to: '07:00' });
    expect(applies(night, at('23:30'))).toBe(true);
    expect(applies(night, at('06:59'))).toBe(true);
    expect(applies(night, at('07:00'))).toBe(false);
    expect(applies(night, at('12:00'))).toBe(false);
    expect(applies(when({ from: '09:00' }), at('03:00'))).toBe(true);
  });

  it('counts the small hours as the night before', () => {
    // Weeknights only (Sunday to Thursday nights): Saturday 01:00 is Friday night, so no.
    const weeknights = when({ from: '22:00', to: '07:00', days: 0b0011111 });
    expect(applies(weeknights, at('23:00', 4))).toBe(true);
    expect(applies(weeknights, at('01:00', 5))).toBe(true);
    expect(applies(weeknights, at('01:00', 6))).toBe(false);
    expect(applies(weeknights, at('23:00', 5))).toBe(false);
  });

  it('follows the sun, the screen and the switch', () => {
    expect(applies(when({ sun: 'night' }), at('12:00', 3, false))).toBe(true);
    expect(applies(when({ sun: 'night' }), at('12:00', 3, true))).toBe(false);
    expect(applies(when({ orient: 'portrait' }), at('12:00', 3, true, true))).toBe(true);
    expect(applies(when({ orient: 'portrait' }), at('12:00'))).toBe(false);
    expect(applies(when({ auto: false }), at('12:00'))).toBe(false);
  });

  it('picks the first scene that applies, else the design', async () => {
    const d = await load(SRC);
    expect(pickScene(d, at('23:00', 3))).toBe(0);
    expect(pickScene(d, at('12:00', 6, true))).toBe(1);
    expect(pickScene(d, at('12:00', 3))).toBe(-1);
  });

  it('edits a scene through its view', async () => {
    const d = await load(SRC);
    const v = sceneView(d, 0);
    expect(v.display.switch).toBe('swipe');
    expect(v.display.fill).toBe(0.6);
    const edited = validate({ ...v, theme: { ...v.theme, fg: '#00ff00' }, display: { ...v.display, kiosk: true, fill: 0.7 } });
    const back = withScene(d, 0, edited);
    expect(back.scenes![0].theme.fg).toBe('#00ff00');
    expect(back.scenes![0].display.fill).toBe(0.7);
    // Screen settings changed in a scene view do not leak into the design.
    expect(back.display.kiosk).toBe(false);
    expect(back.widgets).toEqual(d.widgets);
  });

  it('starts a new scene as a copy, with new ids', async () => {
    const d = await load(SRC);
    const s = newScene(d, d);
    expect(s.name).toBe('Scene 3');
    expect(s.widgets.map((w) => w.type)).toEqual(['clock', 'date']);
    expect(s.widgets.some((w) => d.widgets.some((x) => x.id === w.id))).toBe(false);
  });
});
