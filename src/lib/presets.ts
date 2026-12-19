/**
 * The default design and the built-in presets. Each is an ordinary design,
 * exactly what a user could build, so `?p=watch` is shorthand for a link.
 */
import { validate, type Design } from './schema';
import { cityPlace, findCity } from './cities';

const city = (key: string) => cityPlace(findCity(key)!);
const world = ['nyc', 'london', 'tokyo'].map(city);

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  design: Design;
}

const logo = { type: 'logo', slot: 'tl' };
const date = { type: 'date', slot: 'tr' };

export const DEFAULT_DESIGN: Design = validate({
  widgets: [logo, date, { type: 'clock', slot: 'c' }],
});

const preset = (id: string, name: string, blurb: string, d: object): Preset => ({
  id,
  name,
  blurb,
  design: validate(d),
});

export const PRESETS: Preset[] = [
  preset('minimal', 'Minimal', 'The time, nothing else.', {
    widgets: [{ type: 'clock', slot: 'c' }],
  }),
  preset('bedside', 'Bedside', 'Dim, warm and awake all night. Kiosk mode, low power.', {
    theme: { mode: 'dark', fg: '#a39486', bg: '#000000', accent: '#5c5048' },
    display: { kiosk: true, lowPower: true, fill: 0.7 },
    widgets: [{ type: 'clock', slot: 'c', props: { date: 'below', weight: 'thin' } }],
  }),
  preset('world', 'World clocks', 'Three cities with their zone codes and dates.', {
    widgets: [
      logo,
      ...world.map((zone) => ({
        type: 'clock',
        slot: 'c',
        props: { zone, labelStyle: 'code', date: 'below' },
      })),
    ],
  }),
  preset('analog', 'Analog', 'A clean dial with a ticking second hand.', {
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'analog', seconds: true } }],
  }),
  preset('watch', 'Watch', 'Numerals, arrow hands and a sweeping second hand.', {
    widgets: [
      logo,
      date,
      {
        type: 'clock',
        slot: 'c',
        props: { face: 'analog', seconds: true, motion: 'sweep', numerals: true, hands: 'arrow' },
      },
    ],
  }),
  preset('linear', 'Linear', 'Hours, minutes and seconds as filling bars.', {
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'linear', seconds: true, motion: 'sweep' } }],
  }),
  preset('weather', 'Mono weather', 'Monospaced time with local weather.', {
    theme: { font: 'mono' },
    widgets: [logo, date, { type: 'clock', slot: 'c' }, { type: 'weather', slot: 'br', size: 1.4 }],
  }),
  preset('serif', 'Light serif', 'Book-like serif on paper white.', {
    theme: { mode: 'light', font: 'serif' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { weight: 'regular' } }],
  }),
  preset('colors', 'Custom colors', 'Gold on deep violet, with a blinking colon.', {
    theme: { font: 'display', fg: '#ffd700', bg: '#1a0033' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { blink: true } }],
  }),
  preset('analog-world', 'Analog world clocks', 'Three dials, three cities.', {
    widgets: [
      logo,
      { type: 'date', slot: 'tr', props: { zone: 'local' } },
      ...world.map((zone) => ({
        type: 'clock',
        slot: 'c',
        props: { zone, face: 'analog', labelStyle: 'code', dayNight: true },
      })),
    ],
  }),
  preset('desk', 'Desk', 'Your time large, weather, and three cities along the bottom.', {
    widgets: [
      logo,
      date,
      { type: 'weather', slot: 'tc', props: { condition: false } },
      { type: 'clock', slot: 'c', props: { seconds: true } },
      ...['london', 'tokyo', 'sf'].map((k, i) => ({
        type: 'clock',
        slot: ['bl', 'bc', 'br'][i],
        props: { zone: city(k), labelStyle: 'city', hoursOffset: true, dayNight: true },
      })),
    ],
  }),
  preset('calendar', 'Calendar', 'A big date with the week number, time in the corner.', {
    widgets: [
      logo,
      { type: 'clock', slot: 'tr', props: { labelStyle: 'none' } },
      { type: 'date', slot: 'c', props: { big: true, week: true, zone: 'local' } },
    ],
  }),
];

export function presetById(id: string): Preset | undefined {
  const k = id.toLowerCase();
  return PRESETS.find((p) => p.id === k);
}
