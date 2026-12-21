import { describe, expect, it } from 'vitest';
import { eventsBetween, wallToUtc, zoneOf } from '../src/lib/ics';

const cal = (...events: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Home', ...events.flatMap((e) => ['BEGIN:VEVENT', ...e.trim().split('\n').map((l) => l.trim().replace(/^~/, ' ')), 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const at = (s: string) => Date.parse(s);
const titles = (r: ReturnType<typeof eventsBetween>) => r.events.map((e) => e.title);
const starts = (r: ReturnType<typeof eventsBetween>) => r.events.map((e) => (e.allDay ? e.start : new Date(e.start).toISOString()));

describe('calendar files', () => {
  it('reads a timed event in its zone, with its name and place', () => {
    const r = eventsBetween(
      cal(`UID:1
        DTSTART;TZID=America/New_York:20261222T090000
        DTEND;TZID=America/New_York:20261222T100000
        SUMMARY:Stand-up\\, quick
        LOCATION:Room 4`),
      at('2026-12-22T00:00:00Z'),
      at('2026-12-23T00:00:00Z'),
      'Europe/London',
    );
    expect(r.name).toBe('Home');
    expect(r.events).toEqual([{ allDay: false, start: at('2026-12-22T14:00:00Z'), end: at('2026-12-22T15:00:00Z'), title: 'Stand-up, quick', location: 'Room 4' }]);
  });

  it('keeps a weekly meeting at 9:00 local across a clock change', () => {
    const r = eventsBetween(
      cal(`UID:w
        DTSTART;TZID=America/New_York:20260302T090000
        DURATION:PT30M
        RRULE:FREQ=WEEKLY;BYDAY=MO
        SUMMARY:Weekly`),
      at('2026-03-01T00:00:00Z'),
      at('2026-03-17T00:00:00Z'),
      'America/New_York',
    );
    // EST (UTC-5) on Mar 2, EDT (UTC-4) from Mar 8.
    expect(starts(r)).toEqual(['2026-03-02T14:00:00.000Z', '2026-03-09T13:00:00.000Z', '2026-03-16T13:00:00.000Z']);
  });

  it('expands monthly by weekday ordinal, skips EXDATE and moves an instance', () => {
    const r = eventsBetween(
      cal(
        `UID:m
         DTSTART:20260113T170000Z
         DTEND:20260113T180000Z
         RRULE:FREQ=MONTHLY;BYDAY=2TU
         EXDATE:20260310T170000Z
         SUMMARY:Book club`,
        `UID:m
         RECURRENCE-ID:20260414T170000Z
         DTSTART:20260416T170000Z
         DTEND:20260416T180000Z
         SUMMARY:Book club (moved)`,
      ),
      at('2026-02-01T00:00:00Z'),
      at('2026-05-31T00:00:00Z'),
      'UTC',
    );
    expect(titles(r)).toEqual(['Book club', 'Book club (moved)', 'Book club']);
    expect(starts(r)).toEqual(['2026-02-10T17:00:00.000Z', '2026-04-16T17:00:00.000Z', '2026-05-12T17:00:00.000Z']);
  });

  it('handles all-day events, yearly birthdays and COUNT', () => {
    const r = eventsBetween(
      cal(
        `UID:b
         DTSTART;VALUE=DATE:19900105
         RRULE:FREQ=YEARLY
         SUMMARY:Sam's birthday`,
        `UID:c
         DTSTART;VALUE=DATE:20270101
         DTEND;VALUE=DATE:20270103
         SUMMARY:Away`,
        `UID:d
         DTSTART:20261228T120000Z
         RRULE:FREQ=DAILY;COUNT=3
         SUMMARY:Pills`,
      ),
      at('2026-12-28T00:00:00Z'),
      at('2027-01-10T00:00:00Z'),
      'UTC',
    );
    expect(r.events.map((e) => `${e.title} ${e.allDay ? e.start + '→' + e.end : new Date(e.start).toISOString().slice(0, 10)}`)).toEqual([
      'Pills 2026-12-28',
      'Pills 2026-12-29',
      'Pills 2026-12-30',
      'Away 2027-01-01→2027-01-03',
      "Sam's birthday 2027-01-05→2027-01-06",
    ]);
  });

  it('stops at UNTIL, skips cancelled events, takes the last weekday with BYSETPOS', () => {
    const r = eventsBetween(
      cal(
        `UID:u
         DTSTART:20260105T080000Z
         RRULE:FREQ=WEEKLY;UNTIL=20260119T080000Z
         SUMMARY:Short run`,
        `UID:x
         DTSTART:20260107T080000Z
         STATUS:CANCELLED
         SUMMARY:Called off`,
        `UID:p
         DTSTART:20260130T160000Z
         RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1
         SUMMARY:Month end`,
      ),
      at('2026-01-01T00:00:00Z'),
      at('2026-03-01T00:00:00Z'),
      'UTC',
    );
    expect(titles(r)).toEqual(['Short run', 'Short run', 'Short run', 'Month end', 'Month end']);
    expect(starts(r).slice(3)).toEqual(['2026-01-30T16:00:00.000Z', '2026-02-27T16:00:00.000Z']);
  });

  it('reads folded lines, Windows zone names and floating times', () => {
    const text = cal(
      `UID:f
       DTSTART;TZID="Pacific Standard Time":20261223T083000
       DURATION:PT1H
       SUMMARY:A very long title that a calendar
        ~folds onto a second line`,
      `UID:g
       DTSTART:20261223T190000
       SUMMARY:Floating dinner`,
    );
    const r = eventsBetween(text, at('2026-12-23T00:00:00Z'), at('2026-12-24T12:00:00Z'), 'Asia/Tokyo');
    expect(r.events[0]).toMatchObject({ title: 'Floating dinner', start: at('2026-12-23T10:00:00Z') });
    expect(r.events[1]).toMatchObject({ title: 'A very long title that a calendarfolds onto a second line', start: at('2026-12-23T16:30:00Z') });
  });

  it('works out zones calendars write oddly', () => {
    expect(zoneOf('/mozilla.org/20050126_1/America/New_York')).toBe('America/New_York');
    expect(zoneOf('W. Europe Standard Time')).toBe('Europe/Berlin');
    expect(zoneOf('Nowhere/Special')).toBe('');
    // A time skipped by the spring change moves forward with it.
    expect(new Date(wallToUtc(2026, 3, 8, 2, 30, 0, 'America/New_York')).toISOString()).toBe('2026-03-08T07:30:00.000Z');
  });

  it('is quick on a big calendar of old repeating events', () => {
    const many = Array.from({ length: 400 }, (_, i) => `UID:r${i}
      DTSTART;TZID=Europe/Paris:2016${String((i % 12) + 1).padStart(2, '0')}0${(i % 9) + 1}T${String(8 + (i % 10)).padStart(2, '0')}0000
      DURATION:PT1H
      RRULE:FREQ=${['DAILY', 'WEEKLY', 'MONTHLY'][i % 3]}${i % 3 === 1 ? ';BYDAY=MO,WE,FR' : ''}
      SUMMARY:Event ${i}`);
    const t0 = performance.now();
    const r = eventsBetween(cal(...many), at('2026-12-21T00:00:00Z'), at('2026-12-28T00:00:00Z'), 'Europe/Paris', 1000);
    const ms = performance.now() - t0;
    expect(r.events.length).toBeGreaterThan(500);
    expect(ms).toBeLessThan(400);
  });
});
