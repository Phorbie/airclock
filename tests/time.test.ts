import { describe, expect, it, vi } from 'vitest';
import {
  angles, clockLabel, dayDiff, dayOfYear, digital, formatDate, hoursFromLocal, isoWeek, localZone, offsetLabel,
  offsetMinutes, parts, uses12h, zoneCode,
} from '../src/lib/time';

const jan = new Date('2026-01-15T12:00:00Z');
const jul = new Date('2026-07-15T12:00:00Z');

describe('parts and digits', () => {
  it('reads wall-clock time in a zone', () => {
    const p = parts(new Date('2026-12-19T20:42:07Z'), 'America/New_York');
    expect(p).toMatchObject({ y: 2026, mo: 12, d: 19, h: 15, mi: 42, s: 7, wd: 6 });
  });

  it('midnight is 0 in 24-hour time, never 24', () => {
    const p = parts(new Date('2026-12-19T00:05:00Z'), 'UTC');
    expect(digital(p, { h12: false, pad: false })).toMatchObject({ hh: '00', mm: '05', ap: '' });
  });

  it('12-hour time is unpadded by default: 5:15, and 12 at noon and midnight', () => {
    const at = (iso: string) => parts(new Date(iso), 'UTC');
    expect(digital(at('2026-01-01T05:15:00Z'), { h12: true, pad: false, locale: 'en-US' })).toMatchObject({ hh: '5', ap: 'AM' });
    expect(digital(at('2026-01-01T05:15:00Z'), { h12: true, pad: true, locale: 'en-US' }).hh).toBe('05');
    expect(digital(at('2026-01-01T00:00:00Z'), { h12: true, pad: false, locale: 'en-US' }).hh).toBe('12');
    expect(digital(at('2026-01-01T12:30:00Z'), { h12: true, pad: false, locale: 'en-US' })).toMatchObject({ hh: '12', ap: 'PM' });
  });

  it('auto hours follow the language', () => {
    expect(uses12h('auto', 'en-US')).toBe(true);
    expect(uses12h('auto', 'en-GB')).toBe(false);
    expect(uses12h('24', 'en-US')).toBe(false);
    expect(uses12h('12', 'de-DE')).toBe(true);
  });

  it('hand angles', () => {
    expect(angles({ y: 0, mo: 0, d: 0, h: 15, mi: 0, s: 0, wd: 0 })).toEqual({ hour: 90, minute: 0, second: 0 });
    expect(angles({ y: 0, mo: 0, d: 0, h: 0, mi: 30, s: 30, wd: 0 }).minute).toBeCloseTo(183);
  });
});

describe('zones', () => {
  it('offsets, including half hours and daylight time', () => {
    expect(offsetMinutes(jan, 'Asia/Kolkata')).toBe(330);
    expect(offsetMinutes(jan, 'America/New_York')).toBe(-300);
    expect(offsetMinutes(jul, 'America/New_York')).toBe(-240);
    expect(offsetLabel(330)).toBe('UTC+5:30');
    expect(offsetLabel(-480)).toBe('UTC−8');
    expect(offsetLabel(0)).toBe('UTC');
  });

  it('codes people recognise, with daylight variants', () => {
    const cases: [string, string, string][] = [
      ['America/New_York', 'EST', 'EDT'],
      ['Europe/London', 'GMT', 'BST'],
      ['Asia/Tokyo', 'JST', 'JST'],
      ['Asia/Kolkata', 'IST', 'IST'],
      ['Asia/Shanghai', 'CST', 'CST'],
      ['Europe/Paris', 'CET', 'CEST'],
      ['Australia/Sydney', 'AEDT', 'AEST'],
      ['Pacific/Auckland', 'NZDT', 'NZST'],
      ['Asia/Jerusalem', 'IST', 'IDT'],
      ['UTC', 'UTC', 'UTC'],
    ];
    for (const [tz, a, b] of cases) expect([zoneCode(jan, tz), zoneCode(jul, tz)], tz).toEqual([a, b]);
  });

  it('falls back to an offset for zones without a code', () => {
    expect(zoneCode(jan, 'Asia/Amman')).toBe('UTC+3');
  });

  it('day differences across the date line', () => {
    // 20:42 in New York is already tomorrow in Tokyo.
    const now = new Date('2026-12-20T01:42:00Z');
    expect(dayDiff(now, 'Asia/Tokyo') - dayDiff(now, 'America/New_York')).toBe(1);
  });

  it('hours from local is empty for the same offset', () => {
    expect(hoursFromLocal(jan, Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe('');
  });

  it('labels', () => {
    const tokyo = { tz: 'Asia/Tokyo', name: 'Tokyo' };
    expect(clockLabel(jan, 'local', 'auto', '', { several: false })).toBe('');
    expect(clockLabel(jan, tokyo, 'auto', '', { several: false })).toBe('Tokyo');
    expect(clockLabel(jan, tokyo, 'code', '', { several: true })).toBe('JST');
    expect(clockLabel(jan, tokyo, 'offset', '', { several: true })).toBe('UTC+9');
    expect(clockLabel(jan, tokyo, 'city', 'Office', { several: true })).toBe('Office');
    expect(clockLabel(jan, tokyo, 'none', 'Office', { several: true })).toBe('');
    expect(clockLabel(jan, { tz: 'America/Argentina/Buenos_Aires' }, 'city', '', { several: true })).toBe('Buenos Aires');
  });
});

describe('dates', () => {
  it('formats', () => {
    expect(formatDate(jan, 'UTC', 'iso')).toBe('2026-01-15');
    expect(formatDate(jan, 'UTC', 'med', 'en-US')).toBe('Thu, Jan 15');
    expect(formatDate(jan, 'UTC', 'long', 'en-US')).toBe('Thursday, January 15, 2026');
    expect(formatDate(jan, 'UTC', 'short', 'en-US')).toBe('1/15');
    expect(formatDate(jan, 'UTC', 'weekday', 'en-US')).toBe('Thursday');
  });

  it('ISO weeks and day of year', () => {
    expect(isoWeek(2026, 12, 19)).toBe(51);
    expect(isoWeek(2027, 1, 1)).toBe(53);
    expect(isoWeek(2026, 1, 1)).toBe(1);
    expect(dayOfYear(2026, 12, 31)).toBe(365);
    expect(dayOfYear(2028, 12, 31)).toBe(366);
  });
});

describe('the local zone', () => {
  it('is looked up at most once a minute', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));
      const zone = localZone();
      expect(zone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
      const spy = vi.spyOn(Intl, 'DateTimeFormat');
      vi.setSystemTime(new Date('2026-12-21T12:00:30Z'));
      expect(localZone()).toBe(zone);
      expect(spy).not.toHaveBeenCalled();
      vi.setSystemTime(new Date('2026-12-21T12:01:30Z'));
      expect(localZone()).toBe(zone);
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });
});
