import { describe, expect, it } from 'vitest';
import { goodKey, seal, unseal } from '../worker/seal';
import { CALENDAR_SCOPE, fromGoogle, hasCalendarScope, merge, safeZone } from '../worker/gcal';
import { calendarName } from '../worker/feeds';

const KEY = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i * 7)));
const OTHER = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => 255 - i)));

describe('seal', () => {
  it('knows a good key', () => {
    expect(goodKey(KEY)).toBe(true);
    expect(goodKey(undefined)).toBe(false);
    expect(goodKey('')).toBe(false);
    expect(goodKey(btoa('short'))).toBe(false);
    expect(goodKey('not base64 at all!')).toBe(false);
  });
  it('opens what it sealed, only with the same key and place', async () => {
    const s = await seal(KEY, 'https://calendar.example/private/abc.ics', 'acct:ics:1');
    expect(s.startsWith('v1.')).toBe(true);
    expect(s).not.toContain('calendar.example');
    expect(await unseal(KEY, s, 'acct:ics:1')).toBe('https://calendar.example/private/abc.ics');
    expect(await unseal(OTHER, s, 'acct:ics:1')).toBeNull();
    expect(await unseal(KEY, s, 'acct:ics:2')).toBeNull();
    expect(await unseal(KEY, s.slice(0, -2) + 'AA', 'acct:ics:1')).toBeNull();
    expect(await unseal(KEY, 'plain text', 'acct:ics:1')).toBeNull();
  });
  it('seals the same thing differently each time', async () => {
    expect(await seal(KEY, 'x', 'c')).not.toBe(await seal(KEY, 'x', 'c'));
  });
});

describe('Google Calendar', () => {
  it('checks the permission Google gave', () => {
    expect(hasCalendarScope(`openid ${CALENDAR_SCOPE} email`)).toBe(true);
    expect(hasCalendarScope('openid email')).toBe(false);
    expect(hasCalendarScope(`${CALENDAR_SCOPE}.extra`)).toBe(false);
    expect(hasCalendarScope(undefined)).toBe(false);
  });
  it('reads timed and all-day events', () => {
    expect(fromGoogle({ summary: ' Standup ', location: 'Room 4', start: { dateTime: '2026-12-23T09:00:00-05:00' }, end: { dateTime: '2026-12-23T09:15:00-05:00' } })).toEqual({
      allDay: false,
      start: Date.UTC(2026, 11, 23, 14),
      end: Date.UTC(2026, 11, 23, 14, 15),
      title: 'Standup',
      location: 'Room 4',
    });
    expect(fromGoogle({ summary: 'Holiday', start: { date: '2026-12-24' }, end: { date: '2026-12-27' } })).toEqual({ allDay: true, start: '2026-12-24', end: '2026-12-27', title: 'Holiday' });
  });
  it('mends what is missing and drops what shouldn’t show', () => {
    expect(fromGoogle({ start: { date: '2026-12-31' } })).toMatchObject({ allDay: true, end: '2027-01-01', title: 'Busy' });
    expect(fromGoogle({ summary: 'x', start: { dateTime: '2026-12-23T09:00:00Z' } })).toMatchObject({ end: Date.UTC(2026, 11, 23, 9) });
    expect(fromGoogle({ status: 'cancelled', summary: 'x', start: { date: '2026-12-24' } })).toBeNull();
    expect(fromGoogle({ summary: 'x', start: { dateTime: '2026-12-23T09:00:00Z' }, attendees: [{ self: true, responseStatus: 'declined' }] })).toBeNull();
    expect(fromGoogle({ summary: 'x', start: { dateTime: '2026-12-23T09:00:00Z' }, attendees: [{ self: false, responseStatus: 'declined' }] })).not.toBeNull();
    expect(fromGoogle({ summary: 'x', start: { dateTime: 'soon' } })).toBeNull();
    expect(fromGoogle({ summary: 'x' })).toBeNull();
  });
});

describe('merge', () => {
  const now = Date.UTC(2026, 11, 23, 12);
  const at = (h: number) => Date.UTC(2026, 11, 23, h);
  it('puts calendars in one order, all-day first on its day, each event once', () => {
    const a = [
      { allDay: false as const, start: at(15), end: at(16), title: 'Later' },
      { allDay: false as const, start: at(13), end: at(14), title: 'Soon' },
    ];
    const b = [
      { allDay: true as const, start: '2026-12-24', end: '2026-12-25', title: 'Eve' },
      { allDay: false as const, start: at(13), end: at(14), title: 'Soon' },
      { allDay: false as const, start: at(9), end: at(10), title: 'Over' },
      { allDay: false as const, start: at(11), end: at(13), title: 'Under way' },
    ];
    expect(merge([a, b], now, 'UTC', 10).map((e) => e.title)).toEqual(['Under way', 'Soon', 'Later', 'Eve']);
    expect(merge([a, b], now, 'UTC', 2).map((e) => e.title)).toEqual(['Under way', 'Soon']);
  });
  it('places an all-day event at the start of its day in the zone', () => {
    const lists = [[
      { allDay: true as const, start: '2026-12-24', end: '2026-12-25', title: 'Day' },
      { allDay: false as const, start: Date.UTC(2026, 11, 24, 3), end: Date.UTC(2026, 11, 24, 4), title: 'Early' },
    ]];
    // 03:00 UTC is still the 23rd in New York, so it comes before the 24th.
    expect(merge(lists, now, 'America/New_York', 5).map((e) => e.title)).toEqual(['Early', 'Day']);
    expect(merge(lists, now, 'UTC', 5).map((e) => e.title)).toEqual(['Day', 'Early']);
  });
  it('turns unknown zones into UTC', () => {
    expect(safeZone('Europe/London')).toBe('Europe/London');
    expect(safeZone('Mars/Olympus')).toBe('UTC');
    expect(safeZone(null)).toBe('UTC');
  });
});

describe('calendarName', () => {
  it('reads X-WR-CALNAME, folded and escaped', () => {
    expect(calendarName('BEGIN:VCALENDAR\r\nX-WR-CALNAME:Family\\, home\r\nEND:VCALENDAR')).toBe('Family, home');
    expect(calendarName('BEGIN:VCALENDAR\nX-WR-CALNAME;VALUE=TEXT:Work \n calendar\nEND:VCALENDAR')).toBe('Work calendar');
    expect(calendarName('BEGIN:VCALENDAR\nEND:VCALENDAR')).toBe('');
  });
});
