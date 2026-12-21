/**
 * The clock's one-letter shortcuts that change the design (T, H, S, D, K, +
 * and −), loaded on the first such key so the clock's own bundle stays small.
 */
import { uses12h } from './time';
import { makeWidget, DISPLAY, type Design } from './schema';

const clocks = (d: Design) => d.widgets.filter((w) => w.type === 'clock');
const step = (v: number, by: number, def: { min: number; max: number }) =>
  Math.min(def.max, Math.max(def.min, Math.round((v + by) * 100) / 100));

/** Change a copy of the design for one of the keys above. */
export function changeFor(key: string, d: Design): void {
  switch (key) {
    case 't': {
      const modes = ['auto', 'dark', 'light', 'sun'] as const;
      d.theme.mode = modes[(modes.indexOf(d.theme.mode) + 1) % modes.length];
      break;
    }
    case 'h': {
      const next = uses12h(String(clocks(d)[0]?.props.hours ?? 'auto')) ? '24' : '12';
      for (const c of clocks(d)) c.props.hours = next;
      break;
    }
    case 's': {
      const next = !clocks(d)[0]?.props.seconds;
      for (const c of clocks(d)) c.props.seconds = next;
      break;
    }
    case 'd': {
      const has = d.widgets.some((w) => w.type === 'date') || clocks(d).some((c) => c.props.date !== 'none');
      if (has) {
        d.widgets = d.widgets.filter((w) => w.type !== 'date');
        for (const c of clocks(d)) c.props.date = 'none';
      } else d.widgets.push(makeWidget('date', 'tr'));
      break;
    }
    case 'k':
      d.display.kiosk = !d.display.kiosk;
      break;
    case '+':
    case '=':
      d.display.fill = step(d.display.fill, 0.05, DISPLAY.fill);
      break;
    case '-':
    case '_':
      d.display.fill = step(d.display.fill, -0.05, DISPLAY.fill);
      break;
  }
}
