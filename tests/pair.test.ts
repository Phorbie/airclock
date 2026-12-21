import { describe, expect, it } from 'vitest';
import { CODE, newCode, readCode, showCode, splitLink } from '../src/lib/pair';
import { sample, upcoming } from '../src/lib/events';
import { calendarUrl } from '../worker/urls';

describe('pairing codes', () => {
  it('are 8 characters with no I, L, O or U', () => {
    for (let i = 0; i < 200; i++) expect(newCode()).toMatch(CODE);
    expect(new Set(Array.from({ length: 50 }, newCode)).size).toBe(50);
  });

  it('read the way people type them', () => {
    expect(readCode('7kq2-m9xd')).toBe('7KQ2M9XD');
    expect(readCode(' 7KQ2 M9XD ')).toBe('7KQ2M9XD');
    // I and L are read as 1, O as 0.
    expect(readCode('IL0O-ABCD')).toBe('1100ABCD');
    expect(readCode('7KQ2M9X')).toBeNull();
    expect(readCode('7KQ2M9XDU')).toBeNull();
    expect(readCode('UUUUUUUU')).toBeNull();
    expect(showCode('7KQ2M9XD')).toBe('7KQ2-M9XD');
  });

  it('split links into query and hash', () => {
    expect(splitLink('?p=desk')).toEqual(['?p=desk', '']);
    expect(splitLink('#d=abc')).toEqual(['', '#d=abc']);
    expect(splitLink('?t=dark#d=abc')).toEqual(['?t=dark', '#d=abc']);
    expect(splitLink('')).toEqual(['', '']);
  });
});

describe('events', () => {
  const now = Date.parse('2026-12-21T15:00:00Z');
  const today = '2026-12-21';

  it('keep what is still to come or under way', () => {
    const events = [
      { allDay: false as const, start: now - 7200_000, end: now - 3600_000, title: 'over' },
      { allDay: false as const, start: now - 1800_000, end: now + 1800_000, title: 'now' },
      { allDay: false as const, start: now + 3600_000, end: now + 7200_000, title: 'later' },
      { allDay: true as const, start: '2026-12-20', end: '2026-12-21', title: 'yesterday' },
      { allDay: true as const, start: '2026-12-20', end: '2026-12-23', title: 'trip' },
      { allDay: true as const, start: '2026-12-22', end: '2026-12-23', title: 'tomorrow' },
    ];
    expect(upcoming(events, now, today).map((e) => e.title)).toEqual(['now', 'later', 'trip', 'tomorrow']);
  });

  it('have samples that are all to come', () => {
    const s = sample(now, today);
    expect(s.events).toHaveLength(5);
    expect(upcoming(s.events, now, today)).toHaveLength(5);
  });
});

describe('calendar addresses the Worker fetches', () => {
  const ok = (s: string) => {
    const u = calendarUrl(s);
    return typeof u === 'string' ? u : u.href;
  };

  it('take https, http and webcal', () => {
    expect(ok('https://calendar.google.com/calendar/ical/x%40group/private-abc/basic.ics')).toMatch(/^https:\/\/calendar\.google\.com\//);
    expect(ok('webcal://p01-caldav.icloud.com/published/2/abc')).toBe('https://p01-caldav.icloud.com/published/2/abc');
    expect(ok('  http://example.com/cal.ics#x ')).toBe('http://example.com/cal.ics');
  });

  it('refuse other schemes, passwords and odd ports', () => {
    expect(ok('')).toMatch(/Give/);
    expect(ok('ftp://example.com/a.ics')).toMatch(/start with/);
    expect(ok('file:///etc/passwd')).toMatch(/start with/);
    expect(ok('https://me:pw@example.com/a.ics')).toMatch(/password/);
    expect(ok('https://example.com:8443/a.ics')).toMatch(/port/);
    expect(ok('not a url')).toMatch(/web address/);
  });

  it('refuse private and local addresses', () => {
    for (const s of [
      'http://localhost/a.ics', 'http://127.0.0.1/a.ics', 'http://2130706433/a.ics', 'http://0x7f.1/a.ics',
      'http://10.1.2.3/a.ics', 'http://172.20.0.1/a.ics', 'http://192.168.1.10/a.ics', 'http://169.254.169.254/latest',
      'http://100.64.0.1/a.ics', 'http://[::1]/a.ics', 'http://[fd00::1]/a.ics', 'http://[::ffff:7f00:1]/a.ics',
      'http://printer.local/a.ics', 'http://intranet/a.ics', 'http://0.0.0.0/a.ics',
    ]) expect(ok(s), s).toMatch(/private/);
    expect(typeof calendarUrl('http://127.0.0.1:4400/a.ics', true)).not.toBe('string');
  });
});
