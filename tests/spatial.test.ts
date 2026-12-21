import { describe, expect, it } from 'vitest';
import { score, type Dir } from '../src/lib/spatial';

/** A box at x, y, w wide and h tall, shaped like a DOMRect. */
const box = (x: number, y: number, w = 40, h = 20) =>
  ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y }) as DOMRect;

/** Which of `boxes` an arrow from `from` goes to. */
function nearest(from: DOMRect, dir: Dir, boxes: Record<string, DOMRect>) {
  let best = '';
  let low = Infinity;
  for (const [name, b] of Object.entries(boxes)) {
    const s = score(from, b, dir);
    if (s < low) [best, low] = [name, s];
  }
  return best || null;
}

describe('arrow-key focus', () => {
  const here = box(100, 100);

  it('never goes backwards', () => {
    expect(score(here, box(20, 100), 'right')).toBe(Infinity);
    expect(score(here, box(100, 20), 'down')).toBe(Infinity);
    expect(score(here, box(100, 200), 'up')).toBe(Infinity);
  });

  it('takes the next control in the same row', () => {
    expect(nearest(here, 'right', { next: box(150, 100), far: box(400, 100), below: box(150, 140) })).toBe('next');
  });

  it('prefers a control straight below to a nearer one off to the side', () => {
    expect(nearest(here, 'down', { below: box(100, 170), side: box(300, 125) })).toBe('below');
  });

  it('picks, among a row below, the one most nearly in line', () => {
    const row = { a: box(40, 140), b: box(90, 140), c: box(140, 140) };
    expect(nearest(here, 'down', row)).toBe('b');
  });

  it('reaches a wide control below from a narrow one, and back', () => {
    const wide = box(0, 160, 400, 30);
    expect(nearest(here, 'down', { wide })).toBe('wide');
    expect(nearest(wide, 'up', { here, other: box(300, 100) })).not.toBeNull();
  });

  it('does not count a neighbour in the same row as below it', () => {
    expect(score(here, box(150, 104), 'down')).toBe(Infinity);
  });
});
