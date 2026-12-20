/** How far through the day, week, month and year a moment is, on a zone's wall clock. */
import type { Parts } from './time';

export type Span = 'day' | 'week' | 'month' | 'year';

const daysIn = (y: number, mo: number) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function spanFraction(t: Parts, span: Span, weekStart: 'monday' | 'sunday' = 'monday'): number {
  const day = (t.h * 3600 + t.mi * 60 + t.s) / 86400;
  switch (span) {
    case 'day':
      return day;
    case 'week': {
      const first = weekStart === 'monday' ? 1 : 0;
      return (((t.wd - first + 7) % 7) + day) / 7;
    }
    case 'month':
      return (t.d - 1 + day) / daysIn(t.y, t.mo);
    case 'year': {
      const start = Date.UTC(t.y, 0, 1);
      const doy = (Date.UTC(t.y, t.mo - 1, t.d) - start) / 86400000;
      return (doy + day) / (leap(t.y) ? 366 : 365);
    }
  }
}
