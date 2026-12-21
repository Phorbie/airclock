import { describe, expect, it } from 'vitest';
import { EMPTY, due, nextOf, nextRing, rang, repeatLabel, sunrise, untilLabel, type Alarm, type Night } from '../src/lib/alarms';

const at = (s: string) => new Date(s); // local time: tests run in the TZ vitest is given
const alarm = (o: Partial<Alarm>): Alarm => ({ id: 'a', time: '06:30', days: 0, on: true, sunrise: false, sound: 'bells', ...o });
const night = (...alarms: Alarm[]): Night => ({ ...EMPTY, alarms });

/** Steps through a night a second at a time (in 5 s strides), as the clock does, and lists what rang when. */
function simulate(n: Night, from: string, to: string, stride = 5000) {
  const rings: string[] = [];
  let last = at(from);
  for (let t = last.getTime() + stride; t <= at(to).getTime(); t += stride) {
    const now = new Date(t);
    const a = due(n, last, now);
    if (a) {
      rings.push(`${a.id}@${now.toTimeString().slice(0, 8)}`);
      n = rang(n, a.id);
    }
    last = now;
  }
  return { rings, n };
}

describe('alarms', () => {
  it('finds the next ring for once, weekdays and skipped alarms', () => {
    // Saturday Dec 19, 2026, 22:00
    const sat = at('2026-12-19T22:00:00');
    expect(nextRing(alarm({}), sat)).toEqual(at('2026-12-20T06:30:00'));
    expect(nextRing(alarm({ days: 62 }), sat)).toEqual(at('2026-12-21T06:30:00'));
    expect(nextRing(alarm({ days: 127, skip: '2026-12-20' }), sat)).toEqual(at('2026-12-21T06:30:00'));
    expect(nextRing(alarm({ on: false }), sat)).toBeNull();
    expect(nextRing(alarm({ time: '23:00' }), sat)).toEqual(at('2026-12-19T23:00:00'));
  });

  it('rings once, on time, across a simulated night', () => {
    const { rings, n } = simulate(night(alarm({})), '2026-12-19T22:00:00', '2026-12-20T09:00:00');
    expect(rings).toEqual(['a@06:30:00']);
    // A one-time alarm switches itself off.
    expect(n.alarms[0].on).toBe(false);
  });

  it('rings a weekday alarm on Monday, not over the weekend', () => {
    const { rings } = simulate(night(alarm({ days: 62 })), '2026-12-19T00:00:00', '2026-12-22T00:00:00', 30_000);
    expect(rings).toEqual(['a@06:30:00']);
  });

  it('rings two alarms in order and skips one day', () => {
    const n = night(alarm({ id: 'early', time: '05:45', days: 127, skip: '2026-12-20' }), alarm({ id: 'late', time: '07:10', days: 127 }));
    expect(simulate(n, '2026-12-19T22:00:00', '2026-12-21T08:00:00', 10_000).rings).toEqual(['late@07:10:00', 'early@05:45:00', 'late@07:10:00']);
  });

  it('rings a snooze when it ends', () => {
    let n = night(alarm({ days: 127 }));
    n = { ...n, snooze: { id: 'a', until: at('2026-12-20T06:39:00').getTime() } };
    expect(due(n, at('2026-12-20T06:38:55'), at('2026-12-20T06:39:00'))?.id).toBe('a');
    expect(due(n, at('2026-12-20T06:38:50'), at('2026-12-20T06:38:55'))).toBeNull();
    expect(nextOf(n, at('2026-12-20T06:31:00'))!.at).toEqual(at('2026-12-20T06:39:00'));
  });

  it('does not ring hours late after the device slept', () => {
    const n = night(alarm({}));
    expect(due(n, at('2026-12-20T05:00:00'), at('2026-12-20T06:45:00'))?.id).toBe('a');
    expect(due(n, at('2026-12-20T05:00:00'), at('2026-12-20T07:30:00'))).toBeNull();
  });

  it('warms the screen over the half hour before an alarm with sunrise', () => {
    const n = night(alarm({ sunrise: true }));
    expect(sunrise(n, at('2026-12-20T05:55:00'))).toBe(0);
    expect(sunrise(n, at('2026-12-20T06:15:00'))).toBeCloseTo(0.5);
    expect(sunrise(n, at('2026-12-20T06:29:59'))).toBeGreaterThan(0.99);
    expect(sunrise(night(alarm({})), at('2026-12-20T06:15:00'))).toBe(0);
  });

  it('labels repeats and waits', () => {
    expect(repeatLabel(0)).toBe('Once');
    expect(repeatLabel(127)).toBe('Every day');
    expect(repeatLabel(62)).toBe('Weekdays');
    expect(repeatLabel(65)).toBe('Weekends');
    expect(repeatLabel(2 | 8, 'en-US')).toBe('Mon Wed');
    expect(untilLabel(30_000)).toBe('in under a minute');
    expect(untilLabel(12 * 60_000)).toBe('in 12 min');
    expect(untilLabel((7 * 60 + 48) * 60_000)).toBe('in 7 h 48 min');
    expect(untilLabel(120 * 60_000)).toBe('in 2 h');
  });
});
