/**
 * Every face that tells time as a picture, read back for all 1,440 minutes of
 * a day from the shape it would draw, at the precision it claims.
 */
import { describe, expect, it } from 'vitest';
import {
  bandAt,
  binaryRows,
  bitsOf,
  cellOf,
  chromaColor,
  hexOf,
  hourHue,
  hueHour,
  inkOn,
  luminance,
  minuteOfDay,
  oklch,
  placeValues,
  readBand,
  readBits,
  readCell,
  readChroma,
  readHex,
  readTally,
  readTracks,
  shadeStep,
  tally,
  tallyHour,
  tracks,
} from '../src/lib/tell';
import type { Parts } from '../src/lib/time';

const at = (m: number, s = 0): Parts => ({ y: 2026, mo: 12, d: 22, h: Math.floor(m / 60), mi: m % 60, s, wd: 2 });
const DAY = Array.from({ length: 1440 }, (_, m) => m);

describe('reading every minute back', () => {
  it('Linear, to the minute, on 12- and 24-hour tracks', () => {
    for (const m of DAY) {
      for (const s of [0, 30, 59]) {
        expect(readTracks(tracks(at(m, s), false, true))).toBe(m);
        expect(readTracks(tracks(at(m, s), true, false))).toBe(m % 720);
      }
    }
  });

  it('Sky band, to the minute along the day', () => {
    for (const m of DAY) expect(readBand(bandAt(at(m, 45)))).toBe(m);
  });

  it('Chroma, to five minutes, on a 12-hour wheel', () => {
    for (const m of DAY) {
      const t = at(m);
      const read = readChroma(hueHour(hourHue(t.h)), shadeStep(t.mi));
      expect(m % 720 - read).toBeGreaterThanOrEqual(0);
      expect(m % 720 - read).toBeLessThan(5);
    }
  });

  it('Hex, to the second', () => {
    for (const m of DAY) for (const s of [0, 7, 59]) expect(readHex(hexOf(at(m, s)))).toBe(m * 60 + s);
    expect(hexOf(at(10 * 60 + 42, 7))).toBe('#104207');
  });

  it('True binary, to the second', () => {
    for (const m of DAY) {
      const t = at(m, m % 60);
      const [h, mi, s] = binaryRows(t, false, true);
      expect(readBits(h.bits) * 60 + readBits(mi.bits)).toBe(m);
      expect(readBits(s.bits)).toBe(t.s);
      const [h12] = binaryRows(t, true, false);
      expect(readBits(h12.bits)).toBe(t.h % 12 || 12);
    }
    expect(bitsOf(5, 4)).toEqual([false, true, false, true]);
    expect(placeValues(6)).toEqual([32, 16, 8, 4, 2, 1]);
  });

  it('Tally, to the minute', () => {
    for (const m of DAY) {
      const t = at(m);
      expect(readTally(tally(tallyHour(t.h, false))) * 60 + readTally(tally(t.mi))).toBe(m);
      expect(readTally(tally(tallyHour(t.h, true)))).toBe(t.h % 12 || 12);
      expect(tally(t.mi).ones).toBeLessThan(5);
    }
  });

  it('1,440, to the minute', () => {
    for (const m of DAY) {
      const c = cellOf(minuteOfDay(at(m)));
      expect(c.row).toBeLessThan(24);
      expect(c.col).toBeLessThan(60);
      expect(readCell(c)).toBe(m);
    }
  });
});

describe('color', () => {
  it('gives the twelve hours twelve different colors, all in gamut', () => {
    const colors = Array.from({ length: 12 }, (_, h) => chromaColor(h, 30));
    expect(new Set(colors).size).toBe(12);
    for (const c of colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('pales as the hour goes on', () => {
    for (let h = 0; h < 12; h++) expect(luminance(chromaColor(h, 55))).toBeGreaterThan(luminance(chromaColor(h, 0)));
  });

  it('picks text that reads on it', () => {
    expect(inkOn('#000000')).toBe('#ffffff');
    expect(inkOn('#ffffff')).toBe('#111114');
    expect(oklch(1, 0, 0)).toBe('#ffffff');
    expect(oklch(0, 0, 0)).toBe('#000000');
  });
});
