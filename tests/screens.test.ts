import { describe, expect, it } from 'vitest';
import { CODE, LINK, cleanName, readCode, screenName } from '../worker/codes';
import { CODE as BROWSER_CODE, readCode as browserReadCode } from '../src/lib/pair';

describe('pairing codes on the Worker', () => {
  it('reads a code as people type it', () => {
    expect(readCode('7kq2-m9xd')).toBe('7KQ2M9XD');
    expect(readCode(' 7KQ2 M9XD ')).toBe('7KQ2M9XD');
    expect(readCode('ILO0ABCD')).toBe('1100ABCD');
    expect(readCode('7KQ2M9X')).toBeNull();
    expect(readCode('7KQ2M9XU')).toBeNull();
    expect(readCode(42)).toBeNull();
  });

  it('agrees with the browser', () => {
    expect(CODE.source).toBe(BROWSER_CODE.source);
    for (const typed of ['7kq2-m9xd', 'iloo-abcd', 'nope', '0123 4567']) expect(readCode(typed)).toBe(browserReadCode(typed));
  });
});

describe('My screens', () => {
  it('names a new screen by its kind, numbering repeats', () => {
    expect(screenName([], 'tv')).toBe('TV');
    expect(screenName(['TV'], 'tv')).toBe('TV 2');
    expect(screenName(['TV', 'TV 2', 'Kitchen'], 'tv')).toBe('TV 3');
    expect(screenName(['TV'], 'tablet')).toBe('Tablet');
    expect(screenName([], null)).toBe('Screen');
  });

  it('tidies a name', () => {
    expect(cleanName('  Kitchen\n  TV ')).toBe('Kitchen TV');
    expect(cleanName('x'.repeat(60))).toHaveLength(40);
    expect(cleanName(7)).toBe('');
  });

  it('takes design links as toUrl writes them, and nothing else', () => {
    for (const ok of ['', '?p=bedside', '#d=abc_-123']) expect(LINK.test(ok)).toBe(true);
    for (const bad of ['https://evil.example/', 'javascript:alert(1)', 'p=x']) expect(LINK.test(bad)).toBe(false);
  });
});
