import { describe, expect, it } from 'vitest';
import { MAX_DESIGNS, MAX_DESIGN_BYTES, TOMBSTONE_DAYS, cleanSync, mergeDesigns, type DesignRow } from '../worker/design-sync';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const row = (id: string, at: number, up = at, extra: Partial<DesignRow> = {}): DesignRow => ({
  id, name: id, d: JSON.stringify({ v: 2, id }), at, up, gone: 0, ...extra,
});
const item = (id: string, at: number, up = at, name = id) => ({ id, name, d: { v: 2, id, name }, at, up });

describe('cleanSync', () => {
  it('keeps good designs and tidies names and times', () => {
    const c = cleanSync({ account: 'a1', items: [{ id: 'sabc1', name: '  Kitchen  ', d: { v: 2 }, at: NOW - 10, up: NOW - 5 }], gone: [{ id: 'sold1', up: NOW - 1 }] }, NOW)!;
    expect(c.account).toBe('a1');
    expect(c.items).toEqual([{ id: 'sabc1', name: 'Kitchen', d: { v: 2 }, at: NOW - 10, up: NOW - 5 }]);
    expect(c.gone).toEqual([{ id: 'sold1', up: NOW - 1 }]);
  });

  it('pulls times from the future back to now', () => {
    const c = cleanSync({ items: [{ id: 'sabc1', name: 'x', d: {}, at: NOW + DAY, up: NOW + 2 * DAY }] }, NOW)!;
    expect(c.items[0].at).toBe(NOW);
    expect(c.items[0].up).toBe(NOW);
  });

  it('drops designs it can’t use, and refuses what isn’t a sync', () => {
    const big = { v: 2, t: 'x'.repeat(MAX_DESIGN_BYTES) };
    const c = cleanSync(
      { items: [{ id: 'bad id!', d: {}, at: 1 }, { id: 'sabc1', d: 'text', at: 1 }, { id: 'sabc2', d: big, at: 1 }, { id: 'sabc3', d: {}, at: 'x' }, { id: 'sabc4', name: '', d: {}, at: 5 }] },
      NOW,
    )!;
    expect(c.items.map((i) => [i.id, i.name, i.up])).toEqual([['sabc4', 'Untitled', 5]]);
    expect(cleanSync(null, NOW)).toBeNull();
    expect(cleanSync({ items: 'no' }, NOW)).toBeNull();
    expect(cleanSync({ items: Array(MAX_DESIGNS * 2 + 1).fill({}) }, NOW)).toBeNull();
  });
});

describe('mergeDesigns', () => {
  it('adds new designs and answers them newest first', () => {
    const m = mergeDesigns([row('sold1', 100)], [item('snew1', 200)], [], NOW);
    expect(m.designs.map((d) => d.id)).toEqual(['snew1', 'sold1']);
    expect(m.write.map((r) => r.id)).toEqual(['snew1']);
    expect(m.designs[0].d).toEqual({ v: 2, id: 'snew1', name: 'snew1' });
  });

  it('keeps the later of two changes to a design, and its first saved time', () => {
    const later = mergeDesigns([row('s1111', 100, 300)], [item('s1111', 150, 400, 'Renamed')], [], NOW);
    expect(later.designs[0]).toMatchObject({ name: 'Renamed', at: 100, up: 400 });
    const earlier = mergeDesigns([row('s1111', 100, 300)], [item('s1111', 100, 200, 'Stale')], [], NOW);
    expect(earlier.designs[0].name).toBe('s1111');
    expect(earlier.write).toEqual([]);
  });

  it('remembers a deletion, so an older copy can’t bring a design back', () => {
    const T = NOW - DAY;
    const del = mergeDesigns([row('s1111', T, T + 300)], [], [{ id: 's1111', up: T + 500 }], NOW);
    expect(del.designs).toEqual([]);
    expect(del.write[0]).toMatchObject({ id: 's1111', gone: 1, up: T + 500, d: '' });
    const back = mergeDesigns(del.write, [item('s1111', T, T + 300)], [], NOW);
    expect(back.designs).toEqual([]);
    // A change made after the deletion wins.
    expect(mergeDesigns(del.write, [item('s1111', T, T + 600)], [], NOW).designs.map((d) => d.id)).toEqual(['s1111']);
  });

  it('lets a deletion win over a change made at the same moment, but not a later one', () => {
    const T = NOW - DAY;
    expect(mergeDesigns([row('s1111', T, T + 300)], [], [{ id: 's1111', up: T + 300 }], NOW).designs).toEqual([]);
    expect(mergeDesigns([row('s1111', T, T + 300)], [], [{ id: 's1111', up: T + 200 }], NOW).designs).toHaveLength(1);
  });

  it('keeps only the newest designs past the most an account keeps', () => {
    const rows = Array.from({ length: MAX_DESIGNS }, (_, i) => row(`s${String(i).padStart(4, '0')}`, 1000 + i));
    const m = mergeDesigns(rows, [item('snewest', 5000)], [], NOW);
    expect(m.designs).toHaveLength(MAX_DESIGNS);
    expect(m.designs[0].id).toBe('snewest');
    expect(m.designs.some((d) => d.id === 's0000')).toBe(false);
    expect(m.write.find((r) => r.id === 's0000')).toMatchObject({ gone: 1, up: NOW });
  });

  it('forgets deletions after a while', () => {
    const old = row('s1111', 0, NOW - (TOMBSTONE_DAYS + 1) * DAY, { gone: 1, d: '', name: '' });
    const recent = row('s2222', 0, NOW - DAY, { gone: 1, d: '', name: '' });
    const m = mergeDesigns([old, recent], [], [], NOW);
    expect(m.drop).toEqual(['s1111']);
    expect(m.write).toEqual([]);
  });
});
