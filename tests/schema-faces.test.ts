import { describe, expect, it } from 'vitest';
import { validate, withWidgets, WIDGETS } from '../src/lib/schema';

describe('face options load with the first design that needs them', () => {
  it('leaves them out of the clock page until then', () => {
    expect('reading' in WIDGETS.clock.props).toBe(false);
  });

  it('loads them for a design with a face that tells time as a picture, and keeps them', async () => {
    const src = { widgets: [{ type: 'clock', slot: 'c', props: { face: 'linear', wide: true, reading: 'art' } }] };
    await withWidgets({ widgets: [{ type: 'clock', props: { face: 'digital' } }] });
    expect('reading' in WIDGETS.clock.props).toBe(false);
    await withWidgets(src);
    const d = validate(src);
    expect(d.widgets[0].props).toMatchObject({ face: 'linear', wide: true, reading: 'art', marker: 'circle' });
  });
});
