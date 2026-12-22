import { describe, expect, it } from 'vitest';
import { GRID, minify, sameDesign, validate } from '../src/lib/schema';
import '../src/lib/scenes';
import { alignOf, boxFromRect, boxOf, fit, guides, placeNew, toAuto, toFree } from '../src/lib/layout';

const design = () =>
  validate({
    widgets: [
      { type: 'clock', slot: 'c' },
      { type: 'date', slot: 'tr' },
      { type: 'logo', slot: 'tl' },
    ],
  });

describe('free layout', () => {
  it('keeps boxes on the grid', () => {
    const d = validate({
      display: { layout: 'free' },
      widgets: [
        { type: 'clock', box: [-3, 2.4, 40, 0] },
        { type: 'date', box: [30, 30, 2, 2] },
        { type: 'logo', box: 'nope' },
        { type: 'logo', box: [1, 2, 3] },
      ],
    });
    expect(d.widgets.map((w) => w.box)).toEqual([[0, 2, GRID, 1], [GRID - 1, GRID - 1, 1, 1], undefined, undefined]);
  });

  it('puts a widget without a box where its slot is', () => {
    const [clock, date] = design().widgets;
    expect(boxOf(clock)).toEqual([5, 5, 14, 14]);
    expect(alignOf(boxOf(date))).toEqual(['end', 'start']);
    expect(alignOf(boxOf(clock))).toEqual(['center', 'center']);
  });

  it('lines content up with an edge of the screen its box is near', () => {
    expect(alignOf([0, 0, 6, 3])).toEqual(['start', 'start']);
    expect(alignOf([2, 19, 8, 3])).toEqual(['start', 'end']); // two cells in still counts
    expect(alignOf([3, 10, 8, 3])).toEqual(['center', 'center']);
    expect(alignOf([16, 1, 7, 9])).toEqual(['end', 'start']);
    expect(alignOf([1, 0, 22, GRID])).toEqual(['center', 'center']); // as near both
  });

  it('turns a measured rectangle into the cells it covers', () => {
    expect(boxFromRect([0.25, 0.25, 0.75, 0.75])).toEqual([6, 6, 12, 12]);
    // A sliver into the next cell does not take it.
    expect(boxFromRect([0.251, 0.1, 0.5 + 0.1 / GRID, 0.2])).toEqual([6, 2, 6, 3]);
    expect(boxFromRect([0.99, 0.99, 1, 1])).toEqual([GRID - 1, GRID - 1, 1, 1]);
    expect(fit([22, -4, 5, 30])).toEqual([19, 0, 5, GRID]);
  });

  it('switches a design to free, each widget where it was', () => {
    const d = design();
    const [clock, date] = d.widgets;
    const free = toFree(d, { [clock.id]: [0.2, 0.3, 0.8, 0.7], [date.id]: [0.8, 0, 1, 0.08] });
    expect(free.display).toMatchObject({ layout: 'free', frame: 'stretch' });
    expect(free.widgets.map((w) => w.box)).toEqual([[5, 7, 14, 10], [19, 0, 5, 2], [0, 0, 6, 3]]);
    // Slots stay, so going back to Auto puts everything back.
    expect(free.widgets.map((w) => w.slot)).toEqual(['c', 'tr', 'tl']);
    const auto = toAuto(validate({ ...free, display: { ...free.display, frame: 'keep', shape: 1.5 } }));
    expect(sameDesign(auto, d)).toBe(true);
    expect(auto.widgets.every((w) => !w.box)).toBe(true);
  });

  it('keeps boxes in links only while the layout is free', () => {
    const d = validate({ ...toFree(design(), {}), display: { layout: 'free', frame: 'keep', shape: 1.5 } });
    const m = minify(d) as { widgets: { box?: number[] }[]; display: Record<string, unknown> };
    expect(m.widgets[0].box).toEqual([5, 5, 14, 14]);
    expect(m.display).toEqual({ layout: 'free', frame: 'keep', shape: 1.5 });
    expect(sameDesign(validate(JSON.parse(JSON.stringify(m))), d)).toBe(true);
    const auto = validate({ ...d, display: { ...d.display, layout: 'auto' } });
    expect((minify(auto) as { widgets: { box?: number[] }[] }).widgets[0].box).toBeUndefined();
  });

  it('gives a scene its own layout', () => {
    const d = toFree(design(), {});
    const both = validate({ ...design(), scenes: [{ name: 'Free', display: d.display, widgets: d.widgets }] });
    expect(both.display.layout).toBe('auto');
    expect(both.scenes?.[0].display.layout).toBe('free');
    expect(both.scenes?.[0].widgets[0].box).toEqual([5, 5, 14, 14]);
    const again = validate(JSON.parse(JSON.stringify(minify(both))));
    expect(sameDesign(again, both)).toBe(true);
  });

  it('places a new widget in a free spot near the center', () => {
    const d = toFree(validate({ widgets: [{ type: 'clock', box: [6, 9, 12, 6] }] }), {});
    const box = placeNew(d, 'date');
    const [x, y, w, h] = box;
    expect([w, h]).toEqual([6, 3]);
    const c = d.widgets[0].box!;
    expect(x < c[0] + c[2] && c[0] < x + w && y < c[1] + c[3] && c[1] < y + h).toBe(false);
  });

  it('finds the lines a box lines up with', () => {
    expect(guides([6, 0, 12, 4], [[0, 10, 6, 4]])).toEqual({ x: [6, 12], y: [] });
    expect(guides([0, 10, 4, 4], [[8, 12, 4, 2]])).toEqual({ x: [12].filter(() => false), y: [12, 14] });
  });
});
