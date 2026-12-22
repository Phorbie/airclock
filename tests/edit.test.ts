import { beforeEach, describe, expect, it } from 'vitest';
import {
  History,
  addWidget,
  contrast,
  duplicateWidget,
  fixContrast,
  homeSlot,
  moveWidget,
  neighbour,
  removeWidget,
  resize,
  setDisplay,
  setProp,
  setTheme,
  shownColors,
  sizeOf,
} from '../src/lib/edit';
import { validate, type Design } from '../src/lib/schema';
import { DEFAULT_DESIGN, presetById } from '../src/lib/presets';
import { deleteSaved, freshName, listSaved, renameSaved, saveDesign } from '../src/lib/saved';

const order = (d: Design) => d.widgets.map((w) => `${w.type}@${w.slot}`);

describe('edit operations', () => {
  it('never changes the input and keeps ids', () => {
    const before = JSON.stringify(DEFAULT_DESIGN);
    const clock = DEFAULT_DESIGN.widgets.find((w) => w.type === 'clock')!;
    const d = setProp(DEFAULT_DESIGN, clock.id, 'face', 'analog');
    expect(JSON.stringify(DEFAULT_DESIGN)).toBe(before);
    expect(d.widgets.find((w) => w.id === clock.id)?.props.face).toBe('analog');
    expect(d.widgets.map((w) => w.id)).toEqual(DEFAULT_DESIGN.widgets.map((w) => w.id));
  });

  it('coerces values through the schema', () => {
    const clock = DEFAULT_DESIGN.widgets.find((w) => w.type === 'clock')!;
    expect(setProp(DEFAULT_DESIGN, clock.id, 'face', 'cuckoo').widgets[2].props.face).toBe('digital');
    expect(setProp(DEFAULT_DESIGN, clock.id, 'nope', 1)).toBe(DEFAULT_DESIGN);
    expect(setTheme(DEFAULT_DESIGN, 'fg', 'F00').theme.fg).toBe('#ff0000');
    expect(setDisplay(DEFAULT_DESIGN, 'fill', 4).display.fill).toBe(1);
  });

  it('adds widgets to their usual free slot', () => {
    expect(homeSlot(DEFAULT_DESIGN, 'date')).toBe('br'); // tr and tl are taken
    const { design, id } = addWidget(DEFAULT_DESIGN, 'weather');
    expect(design.widgets.at(-1)).toMatchObject({ id, type: 'weather', slot: 'br' });
    expect(addWidget(DEFAULT_DESIGN, 'clock').design.widgets.at(-1)?.slot).toBe('c');
  });

  it('duplicates right after the original with a new id', () => {
    const clock = DEFAULT_DESIGN.widgets[2];
    const zoned = setProp(DEFAULT_DESIGN, clock.id, 'zone', 'Asia/Tokyo');
    const { design, id } = duplicateWidget(zoned, clock.id);
    expect(design.widgets).toHaveLength(4);
    expect(design.widgets[3].id).toBe(id);
    expect(id).not.toBe(clock.id);
    expect(design.widgets[3].props.zone).toEqual({ tz: 'Asia/Tokyo' });
  });

  it('removes', () => {
    const d = removeWidget(DEFAULT_DESIGN, DEFAULT_DESIGN.widgets[0].id);
    expect(order(d)).toEqual(['date@tr', 'clock@c']);
  });

  it('moves between slots and reorders within one', () => {
    const world = validate({
      widgets: [{ type: 'logo', slot: 'tl' }, ...['America/New_York', 'Europe/London', 'Asia/Tokyo'].map((zone) => ({ type: 'clock', slot: 'c', props: { zone } }))],
    });
    const [, ny, ldn, tyo] = world.widgets;
    // Tokyo first among the center clocks.
    expect(moveWidget(world, tyo.id, 'c', 0).widgets.map((w) => w.id)).toEqual([world.widgets[0].id, tyo.id, ny.id, ldn.id]);
    // London to the bottom right.
    const moved = moveWidget(world, ldn.id, 'br');
    expect(moved.widgets.find((w) => w.id === ldn.id)?.slot).toBe('br');
    // A move that changes nothing returns the same design.
    expect(moveWidget(world, tyo.id, 'c')).toBe(world);
  });

  it('walks the 3×3 grid', () => {
    expect(neighbour('c', 1, 0)).toBe('mr');
    expect(neighbour('tl', -1, -1)).toBe('tl');
    expect(neighbour('tc', 0, 2)).toBe('bc');
  });

  it('sizes a lone center widget through the fill', () => {
    const clock = DEFAULT_DESIGN.widgets[2];
    expect(sizeOf(DEFAULT_DESIGN, clock.id).kind).toBe('fill');
    expect(resize(DEFAULT_DESIGN, clock.id, 0.6).display.fill).toBe(0.6);
    const date = DEFAULT_DESIGN.widgets[1];
    expect(sizeOf(DEFAULT_DESIGN, date.id).kind).toBe('size');
    expect(resize(DEFAULT_DESIGN, date.id, 1.5).widgets[1].size).toBe(1.5);
    const two = addWidget(DEFAULT_DESIGN, 'clock').design;
    expect(sizeOf(two, clock.id).kind).toBe('size');
  });
});

describe('History', () => {
  const at = (n: number) => validate({ display: { fill: n } });
  let t = 0;
  const h = () => new History(3, 800, () => t);
  beforeEach(() => (t = 0));

  it('undoes and redoes', () => {
    const hist = h();
    hist.record(at(0.5));
    hist.record(at(0.6));
    expect(hist.undo(at(0.7))?.display.fill).toBe(0.6);
    expect(hist.undo(at(0.6))?.display.fill).toBe(0.5);
    expect(hist.undo(at(0.5))).toBeUndefined();
    expect(hist.redo(at(0.5))?.display.fill).toBe(0.6);
    expect(hist.canRedo).toBe(true);
    hist.record(at(0.6));
    expect(hist.canRedo).toBe(false);
  });

  it('merges quick changes with the same key', () => {
    const hist = h();
    hist.record(at(0.5), 'fill');
    t = 300;
    hist.record(at(0.55), 'fill');
    t = 600;
    hist.record(at(0.6), 'fill');
    expect(hist.past).toHaveLength(1);
    t = 2000;
    hist.record(at(0.65), 'fill');
    expect(hist.past).toHaveLength(2);
    hist.record(at(0.7), 'scale');
    expect(hist.past).toHaveLength(3);
  });

  it('keeps a bounded number of steps', () => {
    const hist = h();
    for (let i = 0; i < 6; i++) hist.record(at(0.5 + i / 20));
    expect(hist.past).toHaveLength(3);
  });
});

describe('contrast', () => {
  it('matches WCAG reference values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrast('#ffd700', '#1a0033')).toBeGreaterThan(10);
  });

  it('knows the colours a design shows', () => {
    expect(shownColors(validate({}).theme, true)).toEqual({ fg: '#ececee', bg: '#0b0b0d' });
    expect(shownColors(validate({ theme: { mode: 'light', bg: '#000' } }).theme)).toEqual({ fg: '#1a1a1c', bg: '#000000' });
  });

  it('fixes low contrast while keeping the hue', () => {
    const fixed = fixContrast('#444466', '#000000');
    expect(contrast(fixed, '#000000')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(fixed, '#000000')).toBeLessThan(5);
    const [r, , b] = [1, 3, 5].map((i) => parseInt(fixed.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r);
    expect(fixContrast('#ffffff', '#000000')).toBe('#ffffff');
    expect(contrast(fixContrast('#dddddd', '#f5f5f3'), '#f5f5f3')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('saved designs', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    };
  });

  it('saves, lists newest first, renames and deletes', () => {
    const a = saveDesign('Kitchen', presetById('nightstand')!.design);
    const b = saveDesign('  ', DEFAULT_DESIGN);
    const list = listSaved();
    expect(list.map((s) => s.name)).toEqual(['Untitled', 'Kitchen']);
    expect(list[1].design.theme.bg).toBe('#000000');
    renameSaved(a.id, 'Bedroom');
    expect(listSaved()[1].name).toBe('Bedroom');
    deleteSaved(b.id);
    expect(listSaved()).toHaveLength(1);
  });

  it('suggests unused names and survives junk', () => {
    expect(freshName()).toBe('My clock');
    saveDesign('My clock', DEFAULT_DESIGN);
    expect(freshName()).toBe('My clock 2');
    store.set('ac:saved', '{not json');
    expect(listSaved()).toEqual([]);
  });
});
