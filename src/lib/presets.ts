/**
 * The built-in presets. Each is an ordinary design, exactly what a user could
 * build, so `?p=watch` is shorthand for a link. The clock page loads this
 * module only for ?p= links.
 */
import { validate, type Design } from './schema';
import './schema-more';
import './scenes';
import { cityPlace, findCity } from './cities';
import { DEFAULT_DESIGN } from './default';
// Designs here are validated without withWidgets: the options of every face must be known.
import './schema-faces';

export { DEFAULT_DESIGN };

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

const preset = (id: string, name: string, blurb: string, d: object): Preset => {
  const design = validate(d);
  if (import.meta.env.DEV) kept(id, d, design);
  return { id, name, blurb, design };
};

/** In development and tests: every value a preset sets must survive validation (no typos, no out-of-range values). */
function kept(id: string, src: Record<string, any>, d: Design) {
  const same = (where: string, a: Record<string, unknown> = {}, b: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(a))
      if (JSON.stringify(b[k]) !== JSON.stringify(v)) throw new Error(`Preset ${id}: ${where}.${k} became ${JSON.stringify(b[k])}`);
  };
  same('theme', src.theme, d.theme);
  same('display', src.display, d.display);
  if (d.widgets.length !== (src.widgets ?? []).length) throw new Error(`Preset ${id}: a widget was dropped`);
  src.widgets?.forEach((w: Record<string, any>, i: number) => same(`${w.type}`, w.props, d.widgets[i].props));
  if ((src.scenes?.length ?? 0) !== (d.scenes?.length ?? 0)) throw new Error(`Preset ${id}: a scene was dropped`);
  src.scenes?.forEach((s: Record<string, any>, i: number) => {
    const sc = d.scenes![i];
    same(`scene ${i} when`, s.when, sc.when as unknown as Record<string, unknown>);
    same(`scene ${i} theme`, s.theme, sc.theme);
    if (sc.widgets.length !== s.widgets.length) throw new Error(`Preset ${id}: scene ${i} dropped a widget`);
    s.widgets.forEach((w: Record<string, any>, k: number) => same(`scene ${i} ${w.type}`, w.props, sc.widgets[k].props));
  });
}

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
  // Phase 3: faces, dials, fonts, colors and backgrounds.
  preset('flip', 'Flip', 'Split-flap cards that fold over as the minutes turn.', {
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'flip' } }],
  }),
  preset('led', 'LED', 'Glowing red segments, like an old alarm clock.', {
    theme: { mode: 'dark', fg: '#ff2a1a', bg: '#0a0000', accent: '#ff2a1a' },
    widgets: [{ type: 'clock', slot: 'c', props: { face: 'segment', glow: true, blink: true } }],
  }),
  preset('matrix', 'Dot matrix', 'Amber dots on black, like a station sign.', {
    theme: { mode: 'dark', fg: '#ffb000', bg: '#000000', accent: '#b36b00', font: 'silkscreen' },
    widgets: [date, { type: 'clock', slot: 'c', props: { face: 'matrix', seconds: true } }],
  }),
  preset('words', 'Words', 'A grid of letters that spells out the time.', {
    theme: { font: 'mono' },
    widgets: [logo, { type: 'clock', slot: 'c', props: { face: 'word' } }],
  }),
  preset('sentence', 'Sentence', 'The time, written out to the minute, in Fraunces.', {
    theme: { mode: 'light', fg: '#3b2f2a', bg: '#fff8e7', accent: '#c0582f', font: 'fraunces' },
    widgets: [date, { type: 'clock', slot: 'c', props: { face: 'word', words: 'sentence' } }],
  }),
  preset('binary', 'Binary', 'Hours, minutes and seconds as lit bits.', {
    theme: { mode: 'dark', fg: '#39ff88', bg: '#000000', accent: '#1f8a4c', font: 'mono' },
    widgets: [date, { type: 'clock', slot: 'c', props: { face: 'binary', seconds: true, numerals: true, hours: '24' } }],
  }),
  preset('railway', 'Railway', 'A station clock whose red second hand waits at 12.', {
    theme: { mode: 'light' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'analog', dial: 'railway', seconds: true, motion: 'railway' } }],
  }),
  preset('chrono', 'Chronograph', 'Sub-dials for the seconds and a 24-hour hand.', {
    theme: { mode: 'dark', fg: '#cbd5e1', bg: '#1e293b', accent: '#38bdf8' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'analog', dial: 'chrono', seconds: true, motion: 'sweep' } }],
  }),
  preset('roman', 'Roman', 'Roman numerals and a Garamond date on cream.', {
    theme: { mode: 'light', fg: '#3b2f2a', bg: '#fff8e7', accent: '#c0582f', font: 'serif' },
    widgets: [date, { type: 'clock', slot: 'c', props: { face: 'analog', dial: 'roman' } }],
  }),
  preset('bauhaus', 'Bauhaus', 'Bold numerals, plain hands and a red second hand.', {
    theme: { mode: 'light', fg: '#111111', bg: '#f2efe6', accent: '#e30613', font: 'outfit' },
    widgets: [logo, { type: 'clock', slot: 'c', props: { face: 'analog', dial: 'bauhaus', numerals: true, seconds: true } }],
  }),
  preset('year', 'Year progress', 'The time, and how much of the day, month and year has gone.', {
    widgets: [logo, date, { type: 'clock', slot: 'c' }, { type: 'progress', slot: 'c', props: { week: true } }],
  }),
  preset('sky', 'Sky', 'The background follows the sun where the clock is.', {
    theme: { background: 'sky' },
    widgets: [
      { type: 'clock', slot: 'c', props: { zone: city('nyc'), date: 'below' } },
      { type: 'weather', slot: 'br', props: { place: city('nyc'), sun: true } },
    ],
  }),
  preset('aurora', 'Aurora', 'Thin digits over slowly drifting color.', {
    theme: { mode: 'dark', bg: '#05070d', background: 'aurora', bg2: '#1fd1a5', accent: '#7c5cff' },
    widgets: [date, { type: 'clock', slot: 'c', props: { weight: 'thin' } }],
  }),
  preset('sunset', 'Sunset', 'Gradient Fraunces digits with a soft glow.', {
    theme: { mode: 'dark', bg: '#1b1026', background: 'gradient', bg2: '#4a1d3f', font: 'fraunces' },
    widgets: [
      { type: 'date', slot: 'tr', props: { color: '#ffd6a5' } },
      { type: 'clock', slot: 'c', props: { gradient: true, glow: true, color: '#ffd6a5', accent: '#ff5e7e', weight: 'light' } },
    ],
  }),
  preset('neon', 'Neon', 'Pink and cyan, glowing, in Unbounded.', {
    theme: { mode: 'dark', fg: '#ff4fd8', bg: '#0a0014', accent: '#00e5ff', font: 'unbounded' },
    widgets: [date, { type: 'clock', slot: 'c', props: { glow: true, seconds: true, weight: 'light' } }],
  }),
  preset('departures', 'Departures', 'Four cities on flip cards, like an airport board.', {
    theme: { mode: 'dark', bg: '#111214' },
    widgets: [
      logo,
      ...['nyc', 'london', 'dubai', 'tokyo'].map((k) => ({
        type: 'clock',
        slot: 'c',
        props: { zone: city(k), face: 'flip', labelStyle: 'city', hours: '24' },
      })),
    ],
  }),
  preset('poster', 'Poster', 'Huge, condensed, black digits that fill the screen.', {
    theme: { mode: 'light', fg: '#111111', bg: '#ffffff', accent: '#e30613', font: 'archivo' },
    display: { fill: 1 },
    widgets: [{ type: 'clock', slot: 'c', props: { width: 62, weight: 'black', meridiem: false, tracking: -0.02 } }],
  }),
  preset('pixel', 'Pixel', 'Doto dots for the time, Silkscreen for the rest.', {
    theme: { mode: 'dark', fg: '#e6e9ff', bg: '#0b1030', accent: '#7c8cff', font: 'doto' },
    widgets: [
      { type: 'date', slot: 'tr', props: { font: 'silkscreen' } },
      { type: 'clock', slot: 'c', props: { weight: 'black' } },
      { type: 'weather', slot: 'br', props: { font: 'silkscreen' } },
    ],
  }),
  preset('roll', 'Rolling digits', 'Each digit rolls into place, in Space Grotesk.', {
    theme: { font: 'display' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { change: 'roll', seconds: true } }],
  }),
  // Phase 4: widgets that do things, scenes and screens that stay on.
  preset('pomodoro', 'Pomodoro', 'Focus for 25 minutes, rest for 5, with a soft bell between.', {
    theme: { mode: 'dark', fg: '#ffe3d6', bg: '#1c1311', accent: '#ff7a59' },
    widgets: [
      { type: 'clock', slot: 'tl', props: { labelStyle: 'none' } },
      { type: 'timer', slot: 'c', props: { mode: 'pomodoro' } },
      { type: 'text', slot: 'bc', props: { source: 'quotes', rotate: '5m' } },
    ],
  }),
  preset('newyear', 'New Year', 'Days, hours, minutes and seconds to midnight on New Year’s Eve.', {
    theme: { mode: 'dark', bg: '#0b0820', background: 'gradient', bg2: '#3b1d5e', accent: '#ffd36b', font: 'unbounded' },
    widgets: [logo, date, { type: 'countdown', slot: 'c', props: { seconds: true, weight: 'light' } }],
  }),
  preset('month', 'Wall calendar', 'The time beside this month, and the week’s weather.', {
    widgets: [
      { type: 'weather', slot: 'tr', props: { days: 4, condition: false } },
      { type: 'clock', slot: 'c', props: { date: 'below' } },
      { type: 'calendar', slot: 'c' },
    ],
  }),
  preset('family', 'Family board', 'The time, the weather and what’s next on your calendar.', {
    widgets: [
      { type: 'clock', slot: 'c', props: { date: 'below' } },
      { type: 'weather', slot: 'tr', props: { days: 3, condition: false } },
      { type: 'events', slot: 'c', props: { count: 5, place: true } },
    ],
  }),
  preset('quotes', 'Quote board', 'A new line every five minutes, the time in the corner.', {
    theme: { font: 'fraunces' },
    widgets: [
      { type: 'text', slot: 'c', props: { source: 'quotes', rotate: '5m', quote: true, measure: 12 } },
      { type: 'clock', slot: 'br', props: { labelStyle: 'none' } },
    ],
  }),
  preset('planner', 'Day planner', 'Your day as a line: blocks, daylight, and where now is.', {
    widgets: [
      logo,
      date,
      { type: 'clock', slot: 'c' },
      {
        type: 'timeline',
        slot: 'bc',
        size: 1.5,
        props: { from: 7, to: 22, blocks: '7-8 Run\n9-12 Deep work\n12-13 Lunch\n13-15:30 Meetings\n16-18 Email\n19-21 Family' },
      },
    ],
  }),
  preset('forecast', 'Forecast', 'Now, the next 24 hours, and the days ahead.', {
    widgets: [
      { type: 'clock', slot: 'tl', props: { labelStyle: 'none' } },
      date,
      { type: 'weather', slot: 'c', props: { emphasis: 'both', feels: true, rain: true, hourly: true, days: 5 } },
    ],
  }),
  preset('kitchen', 'Kitchen', 'Big time, an oven timer, and the weather.', {
    widgets: [
      date,
      { type: 'weather', slot: 'tr' },
      { type: 'clock', slot: 'c' },
      { type: 'timer', slot: 'br', props: { minutes: 12, label: 'Oven' } },
    ],
  }),
  preset('daynight', 'Day and night', 'Bright, with the weather, by day; a dim red clock after sunset.', {
    theme: { mode: 'light' },
    display: { dim: 'night', dimLevel: 0.3 },
    widgets: [date, { type: 'clock', slot: 'c' }, { type: 'weather', slot: 'br', props: { arc: true } }],
    scenes: [
      {
        name: 'Night',
        when: { sun: 'night' },
        theme: { mode: 'dark', fg: '#ff453a', bg: '#000000' },
        display: { fill: 0.65 },
        widgets: [{ type: 'clock', slot: 'c', props: { weight: 'thin', meridiem: false } }],
      },
    ],
  }),
  preset('rainy', 'Rainy day', 'Rain on the glass, a serif clock and tomorrow’s forecast.', {
    theme: { mode: 'dark', fg: '#d8dee9', bg: '#2e3440', accent: '#88c0d0', font: 'fraunces', weather: 'rain' },
    widgets: [date, { type: 'clock', slot: 'c', props: { weight: 'light' } }, { type: 'weather', slot: 'br', props: { days: 3 } }],
  }),
  preset('stargazer', 'Stargazer', 'A drifting star field and what the sky holds tonight.', {
    theme: { mode: 'dark', fg: '#e6e9ff', bg: '#0b1030', accent: '#7c8cff', font: 'sora', background: 'starfield' },
    widgets: [{ type: 'clock', slot: 'c', props: { weight: 'thin' } }, { type: 'sky', slot: 'bl' }],
  }),
  preset('lava', 'Lava lamp', 'Slow warm blobs behind big flip cards.', {
    theme: { mode: 'dark', fg: '#ffb000', bg: '#2a1512', accent: '#ff6b6b', font: 'bricolage', background: 'lava' },
    widgets: [{ type: 'clock', slot: 'c', props: { face: 'flip' } }],
  }),
  preset('nightstand', 'Nightstand', 'Dim and warm, with the night sky outside. Set an alarm with the clock button.', {
    theme: { mode: 'dark', fg: '#a39486', bg: '#000000', accent: '#5c5048', font: 'outfit', weather: 'stars' },
    display: { fill: 0.7, dim: 'night', dimLevel: 0.4 },
    widgets: [
      { type: 'clock', slot: 'c', props: { weight: 'thin', meridiem: false, date: 'below' } },
      { type: 'weather', slot: 'br', props: { condition: false } },
    ],
  }),
  preset('hello', 'Hello', 'A greeting that follows the day, over soft color.', {
    theme: { mode: 'light', fg: '#352f5b', bg: '#efeaff', accent: '#7559f0', font: 'fraunces', background: 'flow' },
    widgets: [
      { type: 'text', slot: 'tc', size: 1.8, props: { text: '{greeting}. It’s {weekday}.', measure: 30 } },
      { type: 'clock', slot: 'c', props: { weight: 'light' } },
      { type: 'text', slot: 'bc', size: 1.2, props: { text: 'Sunset at {sunset} · {daylight} of daylight', measure: 40 } },
    ],
  }),
  preset('snowday', 'Snow day', 'Snow falling past a quiet analog dial.', {
    theme: { mode: 'dark', fg: '#cbd5e1', bg: '#1e293b', accent: '#38bdf8', font: 'manrope', weather: 'snow', background: 'gradient' },
    widgets: [date, { type: 'clock', slot: 'c', props: { face: 'analog', dial: 'minimal' } }],
  }),
  // Space (Phase 6).
  preset('observatory', 'Observatory', 'Tonight’s real sky over New York, with local time, star time and the moon.', {
    theme: { mode: 'dark', fg: '#e8ecff', accent: '#8fa8ff', font: 'sora', background: 'nightsky' },
    widgets: [
      { type: 'clock', slot: 'c', props: { zone: city('nyc'), weight: 'thin' } },
      { type: 'clock', slot: 'c', props: { zone: city('nyc'), time: 'sidereal', weight: 'thin', seconds: true } },
      { type: 'moon', slot: 'tr' },
    ],
  }),
  preset('starchart', 'Star chart', 'The time drawn as constellations, redrawn as it changes, over the stars.', {
    theme: { mode: 'dark', fg: '#dfe6ff', accent: '#9fb4ff', background: 'nightsky', lines: 'off' },
    widgets: [{ type: 'clock', slot: 'c', props: { face: 'constellation' } }],
  }),
  preset('orbit', 'Orbit', 'Hours and minutes in orbit round a sun, the seconds a moon.', {
    theme: { mode: 'dark', fg: '#f2ecff', bg: '#07060f', accent: '#ffb46b', background: 'nebula' },
    widgets: [{ type: 'clock', slot: 'c', props: { face: 'orbit', seconds: true, motion: 'sweep' } }],
  }),
  preset('totality', 'Totality', 'Black digits in front of a breathing corona.', {
    theme: { mode: 'dark', fg: '#fff3dc', bg: '#000000', accent: '#ffb347', font: 'fraunces' },
    widgets: [{ type: 'clock', slot: 'c', props: { face: 'eclipse', weight: 'black' } }, { type: 'moon', slot: 'br', props: { caption: false } }],
  }),
  preset('stardust', 'Stardust', 'Digits of glowing dust that burst and gather again, above the planet.', {
    theme: { mode: 'dark', fg: '#fff1d6', bg: '#04050a', accent: '#ffb46b', background: 'planet' },
    widgets: [{ type: 'clock', slot: 'c', props: { face: 'stardust', weight: 'bold' } }],
  }),
  preset('solar', 'Solar system', 'Every planet where it is right now, slowly circling under the time.', {
    theme: { mode: 'dark', fg: '#eef2ff', accent: '#7fa7ff', font: 'outfit', background: 'orrery' },
    widgets: [date, { type: 'clock', slot: 'c', props: { weight: 'thin' } }],
  }),
  preset('mars', 'Mars base', 'Earth time and Mars time, with the sol, over the red planet.', {
    theme: { mode: 'dark', fg: '#ffe9dc', bg: '#0a0504', accent: '#ff8a4c', bg2: '#8a3a1c', font: 'display', background: 'planet' },
    widgets: [
      { type: 'clock', slot: 'c', props: { label: 'Earth', date: 'below' } },
      { type: 'clock', slot: 'c', props: { time: 'mars', date: 'below' } },
    ],
  }),
  preset('mission', 'Mission control', 'Day and night across the world, and three cities’ clocks.', {
    theme: { mode: 'dark', fg: '#e6f0ff', accent: '#5fd4ff', font: 'martian', background: 'earth' },
    widgets: world.map((zone) => ({ type: 'clock', slot: 'c', props: { zone, labelStyle: 'code', weight: 'light', date: 'below' } })),
  }),
  preset('moonlight', 'Moonlight', 'Tonight’s moon, its phase, and the time beneath it.', {
    theme: { mode: 'dark', fg: '#d9dde8', bg: '#05060a', accent: '#aab6d6', font: 'fraunces' },
    display: { arrange: 'column' },
    widgets: [{ type: 'moon', slot: 'c' }, { type: 'clock', slot: 'c', props: { weight: 'light' } }],
  }),
  // Free layout: each widget in a box of the 24 × 24 grid, [left, top, width, height] in cells.
  preset('dashboard', 'Wall dashboard', 'Tiles, like a dashboard: the time, the forecast, the month and the day as a line.', {
    theme: { font: 'outfit' },
    display: { layout: 'free' },
    widgets: [
      { type: 'clock', slot: 'c', box: [1, 1, 14, 9], props: { date: 'below' } },
      { type: 'weather', slot: 'tr', box: [16, 1, 7, 9], props: { days: 3, condition: false } },
      { type: 'calendar', slot: 'c', box: [16, 11, 7, 7] },
      { type: 'progress', slot: 'c', box: [1, 11, 14, 7], props: { week: true } },
      {
        type: 'timeline',
        slot: 'bc',
        box: [1, 19, 22, 4],
        props: { from: 7, to: 22, blocks: '7-8 Run\n9-12 Deep work\n12-13 Lunch\n13-15:30 Meetings\n16-18 Email\n19-21 Family' },
      },
    ],
  }),
  preset('cover', 'Cover', 'Like a magazine cover: huge digits low on the left, the day set small above.', {
    theme: { mode: 'light', fg: '#141414', bg: '#f1ece4', accent: '#d2361f', font: 'archivo' },
    display: { layout: 'free' },
    widgets: [
      { type: 'text', slot: 'tl', box: [1, 1, 12, 3], props: { text: '{weekday}', font: 'fraunces' } },
      { type: 'date', slot: 'tr', box: [15, 1, 8, 2], props: { format: 'daymonth' } },
      { type: 'clock', slot: 'c', box: [0, 9, 19, 15], props: { width: 62, weight: 'black', meridiem: false, tracking: -0.02 } },
      { type: 'weather', slot: 'br', box: [19, 19, 5, 4], props: { condition: false } },
    ],
  }),
  preset('two-places', 'Two places', 'Home and away, half the screen each, with the world’s day and night between them.', {
    theme: { mode: 'dark', fg: '#eef2ff', bg: '#0b0f1a', accent: '#7fa7ff', font: 'sora' },
    display: { layout: 'free' },
    widgets: [
      { type: 'clock', slot: 'c', box: [0, 1, 12, 13], props: { zone: world[0], labelStyle: 'city', date: 'below', weight: 'light' } },
      { type: 'clock', slot: 'c', box: [12, 1, 12, 13], props: { zone: world[2], labelStyle: 'city', date: 'below', weight: 'light' } },
      { type: 'earth', slot: 'bc', box: [3, 15, 18, 8] },
    ],
  }),
  preset('window', 'Night window', 'A big moon high on the right, and the time small and low on the left, over tonight’s stars.', {
    theme: { mode: 'dark', fg: '#dfe4f2', bg: '#05060a', accent: '#aab6d6', font: 'fraunces', background: 'nightsky' },
    display: { layout: 'free' },
    widgets: [
      { type: 'moon', slot: 'tr', box: [13, 1, 10, 13] },
      { type: 'clock', slot: 'bl', box: [1, 17, 9, 6], props: { weight: 'light', date: 'below' } },
    ],
  }),
  // Ways to tell time (Phase 10)
  preset('rings', 'Rings', 'Hours, minutes and seconds as three rings filling round, read against the numbers.', {
    theme: { mode: 'dark', accent: '#ff6b6b' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'linear', shape: 'rings', paint: 'bar', seconds: true, motion: 'sweep' } }],
  }),
  preset('liquid', 'Liquid', 'Three tubes filling with the hours, the minutes and the seconds.', {
    theme: { mode: 'dark', fg: '#d8f3ff', bg: '#06121c', accent: '#4fc3ff' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'linear', paint: 'liquid', seconds: true } }],
  }),
  preset('skyband', 'Sky band', 'Today as one band, colored as the sky is where you are from real sunrise to sunset, with a marker at now.', {
    theme: { mode: 'dark', background: 'sky' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'skyband', reading: 'time' } }],
  }),
  preset('chroma', 'Chroma', 'The whole screen one color: the hour is its hue, the minutes its shade.', {
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'chroma', wash: 'screen' } }],
  }),
  preset('hex', 'Hex color', 'At 10:42:07 the screen is the color #104207.', {
    theme: { font: 'mono' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'hex', wash: 'screen', seconds: true } }],
  }),
  preset('bits', 'True binary', 'Hours, minutes and seconds in rows of bits, with place values and sums to read them by.', {
    theme: { mode: 'dark', font: 'mono', fg: '#39ff88', bg: '#000000', accent: '#1f8f4e' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'binary', code: 'true', seconds: true } }],
  }),
  preset('tally', 'Tally', 'The hours and minutes counted in chalk strokes, struck through in fives.', {
    theme: { mode: 'dark', font: 'caveat', fg: '#ecebe4', bg: '#1f2a24', accent: '#c9c4a8' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'tally' } }],
  }),
  preset('minutes', '1,440', 'Every minute of the day as a square. The ones gone are lit; this one blinks.', {
    theme: { mode: 'dark', accent: '#ffb000' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'minutes' } }],
  }),
  // Mathematics (Phase 10)
  preset('equation', 'Equation', 'Each minute, a sum for the hour and one for the minutes. The answers appear halfway through.', {
    theme: { mode: 'light', fg: '#0b1f4d', bg: '#f4f1ea', accent: '#c8102e', font: 'fraunces' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'equation', level: 'medium' } }],
  }),
  preset('fibonacci', 'Fibonacci', 'Squares of 1, 1, 2, 3 and 5: the warm ones add up to the hour, the cool ones to the minutes.', {
    theme: { mode: 'light', fg: '#1a1a1c', bg: '#f5f5f3', accent: '#1a1a1c' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'fibonacci' } }],
  }),
  preset('numerals', 'Roman numerals', 'The hours, minutes and seconds in Roman numerals. N, for nulla, is zero.', {
    theme: { mode: 'dark', fg: '#ecdcb8', bg: '#1a1410', accent: '#b08d57', font: 'bodoni' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'numerals', seconds: true } }],
  }),
  preset('cuneiform', 'Cuneiform', 'Base 60 in wedges, as Babylon counted: a digit each for the hours, minutes and seconds.', {
    theme: { mode: 'light', fg: '#3a2617', bg: '#c9a57e', accent: '#7a4a2a' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'numerals', system: 'babylonian', seconds: true } }],
  }),
  preset('maya', 'Maya', 'Base 20 in dots and bars, as the Maya counted, with a shell for zero.', {
    theme: { mode: 'dark', fg: '#d7ead9', bg: '#10201a', accent: '#5fb38a' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'numerals', system: 'maya' } }],
  }),
  preset('percent', 'Day gone', 'How much of the day has gone, in percent, on a scale from midnight to midnight.', {
    theme: { mode: 'dark', accent: '#ffb000', font: 'sora' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'decimal' } }],
  }),
  preset('revolution', 'Decimal time', '10 hours a day and 100 minutes an hour, as France decreed in 1793.', {
    theme: { mode: 'light', fg: '#3b2f2a', bg: '#fff8e7', accent: '#c0582f', font: 'playfair' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'decimal', unit: 'decimal', seconds: true } }],
  }),
  preset('unix', 'Unix time', 'The seconds since 1970, as computers count, with the time under it.', {
    theme: { mode: 'dark', fg: '#ffb000', bg: '#000000', accent: '#7a5500', font: 'mono' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'decimal', unit: 'unix', reading: 'time' } }],
  }),
  // Geometry (Phase 10)
  preset('polygon', 'Polygon', 'A corner for each hour, from a triangle at 3 to twelve corners at 12, its outline drawn round by the minutes.', {
    theme: { mode: 'dark', fg: '#e8eef5', bg: '#0c1220', accent: '#5ec8ff', font: 'sora' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'polygon' } }],
  }),
  preset('rose', 'Rose', 'A rose with a petal for each hour, drawn by a pen that goes once round in the hour.', {
    theme: { mode: 'light', fg: '#3d1f2b', bg: '#fbf3f0', accent: '#d1495b', font: 'fraunces' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'rose' } }],
  }),
  preset('sundial', 'Sundial', 'The real sun’s shadow where you are, on hour lines set so it reads the clock.', {
    theme: { mode: 'light', fg: '#2f2a24', bg: '#e9e4da', accent: '#b5832a', font: 'playfair' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'sundial' } }],
  }),
  preset('suntime', 'Sun time', 'A true sundial: the sun’s own time, ahead of or behind the clock by the place and the season.', {
    theme: { mode: 'dark', fg: '#efe2c4', bg: '#1d1a14', accent: '#c9a14a', font: 'instrument' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'sundial', solar: 'sun' } }],
  }),
  // Fantasy (Phase 10)
  preset('candle', 'Candle', 'A candle clock lit at 12 that burns down a ring an hour.', {
    theme: { mode: 'dark', fg: '#f3e6cc', bg: '#140f0b', accent: '#b3261e', font: 'fraunces' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'candle' } }],
  }),
  preset('hourglass', 'Hourglass', 'The sand runs through once an hour and the glass turns over on the hour.', {
    theme: { mode: 'light', fg: '#3a2e22', bg: '#efe6d2', accent: '#c8963e', font: 'playfair' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'hourglass' } }],
  }),
  preset('incense', 'Incense', 'A trail of incense in twelve rows, one burned each hour, as old Chinese seal clocks kept time.', {
    theme: { mode: 'light', fg: '#3b2a1f', bg: '#e8dcc6', accent: '#b5562b', font: 'serif' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'incense' } }],
  }),
  preset('ouroboros', 'Ouroboros', 'A serpent whose head points to the hour, growing a scale a minute until it bites its tail.', {
    theme: { mode: 'dark', fg: '#e7dfc6', bg: '#0e1512', accent: '#4fb477', font: 'bodoni' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'ouroboros' } }],
  }),
  preset('glyphs', 'Glyphs', 'The time in an invented script of staves and twigs, with its key.', {
    theme: { mode: 'dark', fg: '#e9e6ff', bg: '#16122b', accent: '#8f7cff', font: 'sora' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'glyphs' } }],
  }),
  preset('planetary', 'Planetary hours', 'Day and night in twelve unequal hours from the real sunrise and sunset, each ruled by a planet.', {
    theme: { mode: 'dark', fg: '#e8e4d8', bg: '#0d1324', accent: '#f0c75e', font: 'playfair' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'oldhours' } }],
  }),
  preset('temple', 'Temple bells', 'Japan’s old hours: six of day and six of night, named for animals and rung in bells.', {
    theme: { mode: 'light', fg: '#2b2522', bg: '#f3ece0', accent: '#b7282e', font: 'instrument' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'oldhours', old: 'temple' } }],
  }),
  preset('monastery', 'Monastery', 'The hours of prayer, Prime to Vigils, kept by the sun as a monastery kept them.', {
    theme: { mode: 'dark', fg: '#eadfc8', bg: '#1b1611', accent: '#9c2f2f', font: 'bodoni' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'oldhours', old: 'monastic' } }],
  }),
  // Physics
  preset('balls', 'Ball clock', 'Steel balls ride a lift and roll onto rails that count minutes, fives and hours, tipping as they fill.', {
    theme: { mode: 'dark', fg: '#e3e6ea', bg: '#111317', accent: '#c9a24a', font: 'sora' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'balls' } }],
  }),
  preset('sand', 'Sand', 'Digits of sand: when one changes, the sand that no longer fits falls out and fresh sand pours in.', {
    theme: { mode: 'dark', fg: '#f1e3c8', bg: '#17110b', accent: '#e0b46a', font: 'sora' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'sand' } }],
  }),
  preset('dunes', 'Dunes', 'Sand over the whole screen with the time pressed into it, collapsing and refilling each minute.', {
    theme: { mode: 'dark', fg: '#f1e3c8', bg: '#120d08', accent: '#d9ac68', font: 'sora' },
    widgets: [logo, { type: 'date', slot: 'bc' }, { type: 'clock', slot: 'c', props: { face: 'sand', pour: 'screen' } }],
  }),
  preset('movement', 'Movement', 'An open watch movement, every wheel turning at its true speed and the balance beating five times a second.', {
    theme: { mode: 'dark', fg: '#ece6da', bg: '#0f1114', accent: '#c9a25a', font: 'instrument' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'movement' } }],
  }),
  preset('wall', 'Sunlit wall', 'Light from a window behind you crosses the wall where the real sun puts it, with today’s path and its hours.', {
    theme: { mode: 'dark', fg: '#efe6d8', bg: '#2a231d', accent: '#e8b46a', font: 'fraunces' },
    widgets: [logo, date, { type: 'clock', slot: 'c', props: { face: 'wall', labelStyle: 'none' } }, { type: 'clock', slot: 'bc', props: { seconds: false, labelStyle: 'none' } }],
  }),
];

/** The gallery's sections. Every preset is in exactly one (a test checks). */
export const GROUPS: { id: string; name: string; blurb: string; ids: string[] }[] = [
  {
    id: 'everyday',
    name: 'Everyday',
    blurb: 'Time, date and weather for a desk, a kitchen or a hallway, with timers, countdowns and calendars.',
    ids: ['minimal', 'desk', 'world', 'analog-world', 'weather', 'forecast', 'calendar', 'month', 'family', 'planner', 'kitchen', 'pomodoro', 'newyear', 'quotes', 'hello', 'year'],
  },
  {
    id: 'bedside',
    name: 'Bedside and night',
    blurb: 'Dim, warm and kind to a dark room. Set alarms with the clock button beside Customize.',
    ids: ['nightstand', 'bedside', 'daynight', 'moonlight'],
  },
  {
    id: 'space',
    name: 'Space',
    blurb: 'The real sky, the planets where they are today, and the time told by stars, orbits and eclipses.',
    ids: ['observatory', 'starchart', 'orbit', 'totality', 'stardust', 'solar', 'mars', 'mission', 'stargazer'],
  },
  {
    id: 'tell',
    name: 'Ways to tell time',
    blurb: 'The time as a picture to read: tracks, the day’s sky, a color, bits, strokes or squares. Each has marks to read it by; tap it to see the digits.',
    ids: ['linear', 'rings', 'liquid', 'skyband', 'chroma', 'hex', 'binary', 'bits', 'tally', 'minutes'],
  },
  {
    id: 'math',
    name: 'Mathematics',
    blurb: 'Sums to work out, Fibonacci squares, Roman, Babylonian and Maya numerals, and the day counted in percent, decimal hours or Unix seconds.',
    ids: ['equation', 'fibonacci', 'numerals', 'cuneiform', 'maya', 'percent', 'revolution', 'unix'],
  },
  {
    id: 'geometry',
    name: 'Geometry',
    blurb: 'A shape with a corner for each hour, a rose with a petal for each, and a sundial casting the real sun’s shadow where you are.',
    ids: ['polygon', 'rose', 'sundial', 'suntime'],
  },
  {
    id: 'fantasy',
    name: 'Fantasy',
    blurb: 'A candle, an hourglass, an incense trail and a serpent; an invented script; and the old unequal hours of the planets, Japan’s temple bells and the monastery.',
    ids: ['candle', 'hourglass', 'incense', 'ouroboros', 'glyphs', 'planetary', 'temple', 'monastery'],
  },
  {
    id: 'physics',
    name: 'Physics',
    blurb: 'A rolling-ball clock, sand that pours when the time changes, an open watch movement, and sunlight crossing the wall where the real sun puts it.',
    ids: ['balls', 'sand', 'dunes', 'movement', 'wall'],
  },
  {
    id: 'dials',
    name: 'Dials',
    blurb: 'Analog faces, from a station clock to a chronograph.',
    ids: ['analog', 'watch', 'railway', 'chrono', 'roman', 'bauhaus'],
  },
  {
    id: 'type',
    name: 'Type and digits',
    blurb: 'Flip cards, LEDs, dot matrix and words.',
    ids: ['flip', 'departures', 'led', 'matrix', 'pixel', 'roll', 'words', 'sentence', 'poster', 'serif', 'colors'],
  },
  {
    id: 'ambience',
    name: 'Color and weather',
    blurb: 'Slow color, the sky outside, and rain or snow on the glass.',
    ids: ['sky', 'aurora', 'sunset', 'neon', 'rainy', 'snowday', 'lava'],
  },
  {
    id: 'free',
    name: 'Free layout',
    blurb: 'Widgets placed anywhere on a grid. Customize, then Layout: Free, to make your own.',
    ids: ['dashboard', 'cover', 'two-places', 'window'],
  },
];

export function presetById(id: string): Preset | undefined {
  const k = id.toLowerCase();
  return PRESETS.find((p) => p.id === k);
}
