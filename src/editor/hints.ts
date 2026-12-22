/**
 * How the inspector presents the schema: option labels, which options sit
 * behind "More", color swatches and palettes. Presentation only; what an
 * option means and allows stays in src/lib/schema.ts.
 */
import type { WidgetType } from '../lib/schema';

/** Labels for enum options, by prop name. Missing ones are capitalized. */
export const OPTION_LABELS: Record<string, Record<string, string>> = {
  labelStyle: { auto: 'Auto', city: 'City', code: 'Code', offset: 'UTC±', none: 'None' },
  hours: { auto: 'Auto', '12': '12h', '24': '24h' },
  date: { none: 'Off', below: 'Below', beside: 'Beside' },
  units: { auto: 'Auto', c: '°C', f: '°F', days: 'Days', hours: 'Hours' },
  emphasis: { none: 'None', icon: 'Icon', temp: 'Temp', both: 'Both' },
  mode: { auto: 'Auto', dark: 'Dark', light: 'Light', sun: 'Sun', timer: 'Timer', pomodoro: 'Pomodoro', stopwatch: 'Stopwatch' },
  after: { up: 'Count up', message: 'Message' },
  source: { mine: 'My text', quotes: 'Quotes' },
  every: { '20s': '20 s', '1m': '1 min', '5m': '5 min', '15m': '15 min', '1h': 'Hourly' },
  rotate: { off: 'Off', '10s': '10 s', '30s': '30 s', '1m': '1 min', '5m': '5 min', '1h': 'Hourly', day: 'Daily' },
  dim: { off: 'Off', night: 'At night', hours: 'Set hours' },
  chime: { off: 'Off', hourly: 'Hourly', quarters: 'Quarters' },
  switch: { off: 'Off', tap: 'Tap', swipe: 'Swipe' },
  arrange: { auto: 'Auto', row: 'Row', column: 'Column', grid: 'Grid' },
  motion: { tick: 'Tick', sweep: 'Sweep', railway: 'Railway' },
  reading: { art: 'Picture only', marks: 'Marks', time: 'Marks + time' },
  peek: { tap: 'On tap', minute: 'Every minute', off: 'Off' },
  paint: { line: 'Line', bar: 'Bar', gradient: 'Gradient', liquid: 'Liquid' },
  shape: { straight: 'Straight', rings: 'Rings' },
  wash: { face: 'On the face', screen: 'Whole screen' },
  code: { digits: 'Each digit', true: 'Whole numbers' },
  unit: { percent: 'Percent', decimal: '10 hours', beats: 'Beats', unix: 'Unix' },
  planets: { all: 'All eight', inner: 'Mercury to Mars' },
  speed: { real: 'Now', fast: 'A day a second' },
  face: {
    digital: 'Digits', flip: 'Flip', segment: '7-segment', matrix: 'Dot matrix',
    word: 'Words', binary: 'Binary', analog: 'Analog', linear: 'Linear',
    orbit: 'Orbit', constellation: 'Constellation', eclipse: 'Eclipse', stardust: 'Stardust',
    skyband: 'Sky band', chroma: 'Chroma', hex: 'Hex color', tally: 'Tally', minutes: '1,440',
    equation: 'Equation', fibonacci: 'Fibonacci', numerals: 'Numerals', decimal: 'Decimal',
    polygon: 'Polygon', rose: 'Rose', sundial: 'Sundial',
    candle: 'Candle', hourglass: 'Hourglass', incense: 'Incense', ouroboros: 'Ouroboros', glyphs: 'Glyphs', oldhours: 'Old hours',
    balls: 'Ball clock', sand: 'Sand', movement: 'Movement', wall: 'Sunlit wall',
  },
  solar: { clock: 'Clock time', sun: 'Sun time' },
  old: { planets: 'Planets', temple: 'Temple bells', monastic: 'Monastery' },
  pour: { digits: 'In the digits', screen: 'Whole screen' },
  dial: { classic: 'Classic', minimal: 'Minimal', railway: 'Railway', chrono: 'Chronograph', roman: 'Roman', bauhaus: 'Bauhaus' },
  background: {
    solid: 'Solid', gradient: 'Gradient', aurora: 'Aurora', sky: 'Sky', image: 'Picture',
    flow: 'Flow', lava: 'Lava', waves: 'Waves', contours: 'Contours', starfield: 'Stars', bokeh: 'Bokeh',
    nightsky: 'Night sky', orrery: 'Solar system', earth: 'Earth', nebula: 'Nebula', planet: 'From orbit',
  },
  lines: { off: 'Off', lines: 'Lines', names: 'Lines and names' },
  time: { earth: 'Earth', mars: 'Mars', sidereal: 'Star time' },
  weather: { off: 'None', live: 'Live', rain: 'Rain', snow: 'Snow', storm: 'Storm', fog: 'Fog', clouds: 'Clouds', stars: 'Night' },
};

/** How sliders show their values, by prop name. */
export const FORMATS: Record<string, (v: number) => string> = {
  width: (v) => `${v}%`,
  tracking: (v) => `${+(v * 100).toFixed(1)}%`,
  blur: (v) => `${v}px`,
  dim: (v) => `${Math.round(v * 100)}%`,
  dimLevel: (v) => `${Math.round(v * 100)}%`,
  markerSize: (v) => `×${v}`,
  // The day timeline's first and last hour.
  from: hour,
  to: hour,
};

function hour(h: number): string {
  if (h % 24 === 0) return 'Midnight';
  return new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' });
}

/** The style options every text widget shares (schema LOOK), shown together under "Style". */
export const STYLE = ['font', 'weight', 'width', 'tracking', 'color', 'accent', 'gradient', 'glow'];

/** Options picked from live miniatures instead of words. */
export const PICTURED = ['face', 'dial', 'hands'];

/** The faces in families, as the face picker shows them. */
export const FACE_GROUPS: { name: string; values: string[] }[] = [
  { name: 'Digits', values: ['digital', 'flip', 'segment', 'matrix'] },
  { name: 'Dials', values: ['analog', 'orbit'] },
  { name: 'Starlight', values: ['constellation', 'eclipse', 'stardust'] },
  { name: 'Bars and colors', values: ['linear', 'skyband', 'chroma', 'hex'] },
  { name: 'Words, bits and counts', values: ['word', 'binary', 'tally', 'minutes'] },
  { name: 'Mathematics', values: ['equation', 'fibonacci', 'numerals', 'decimal'] },
  { name: 'Geometry', values: ['polygon', 'rose', 'sundial'] },
  { name: 'Fantasy', values: ['candle', 'hourglass', 'incense', 'ouroboros', 'glyphs', 'oldhours'] },
  { name: 'Physics', values: ['balls', 'sand', 'movement', 'wall'] },
];

/**
 * How to read each face that tells time as a picture, and how closely it can
 * be read: shown under the face picker. Honest about precision, so nobody
 * reads Chroma to the minute.
 */
type Guide = [guide: string, precision: string];
const toSecond = (p: Record<string, unknown>, otherwise: string) => (p.seconds ? 'To the second' : otherwise);

export const FACE_GUIDES: Record<string, Guide | ((p: Record<string, unknown>) => Guide)> = {
  linear: ['Each track fills as its hand would go round: hours on top, then minutes, then seconds. Read how far each has filled against its numbers.', 'To the minute'],
  skyband: ['Today from midnight to midnight, colored as the sky is where the clock is, from the real sunrise and sunset. The marker is now.', 'To about a quarter hour'],
  chroma: ['The hour is the color, twelve hues round the wheel from red at 12; the minutes are the shade, deep on the hour and paler every five minutes.', 'To five minutes'],
  hex: ['10:42:07 paints the color #104207: hours, minutes and seconds read as a color code, so it drifts all day.', 'To the second, from the code'],
  binary: ['Each digit as bits, 8 4 2 1 from the top; or, with whole numbers, the hours, minutes and seconds each in a row of bits. Add the place values of the lit ones.', 'To the second'],
  tally: ['The hours, then the minutes, counted in strokes, every fifth struck through the four before it.', 'To the minute'],
  minutes: ['Every minute of the day as a square, 24 rows of 60. The minutes gone are lit; the current one blinks.', 'To the minute'],
  equation: ['Each minute brings a sum that comes to the hour and one that comes to the minutes. Work them out; with Marks the answers appear small halfway through the minute.', 'To the minute'],
  fibonacci: ['Squares of 1, 1, 2, 3 and 5. Add the warm ones for the hour and the cool ones for the minutes in fives; a split square counts for both. Each dot is one more minute. A 12-hour clock.', 'To the minute'],
  numerals: (p) => [
    {
      babylonian: 'Base 60, as Babylon counted, which is why an hour has 60 minutes: the hours, minutes and seconds are a digit each, a corner wedge for every ten and an upright wedge for every one. Slanted wedges mark an empty place.',
      maya: 'Base 20, as the Maya counted: a dot is one and a bar is five, and the upper level counts twenty times as much. The shell is zero.',
    }[String(p.system)] ?? 'Roman numerals: I is 1, V 5, X 10 and L 50, and a smaller one before a larger is taken away, so XL is 40. N, for nulla, is zero.',
    toSecond(p, 'To the minute'),
  ],
  decimal: (p) => ({
    decimal: ['French decimal time, decreed in 1793: 10 hours a day, 100 minutes an hour and 100 seconds a minute, so 5:00 is noon and a decimal minute is 86.4 of ours.', toSecond(p, 'To about a minute and a half')],
    beats: ['The day in 1,000 beats, the same moment everywhere: @000 is midnight in Central Europe (UTC+1), and a beat is 86.4 seconds.', toSecond(p, 'To about a minute and a half')],
    unix: ['The seconds since the start of 1970, UTC, as computers count time, the same moment everywhere.', 'To the second'],
  } as Record<string, Guide>)[String(p.unit)] ?? ['How much of the day has gone, in percent: 50% is noon, and each hundredth of a percent is under 9 seconds.', toSecond(p, 'To about 9 seconds')],
  polygon: ['A shape with a corner for each hour: a ring with one corner at 1, a lens at 2, a triangle at 3, up to twelve corners at 12. Its outline is drawn round as the minutes pass, and the ring of 60 ticks counts them.', 'To the minute'],
  rose: ['A rose with a petal for each hour, drawn by a pen that goes once round in the hour, so the pen points to the minutes on the ring of 60 ticks.', 'To the minute'],
  sundial: (p) => [
    p.solar === 'sun'
      ? 'A garden sundial where the clock is. The shadow falls where the real sun casts it, on lines of sun time, which runs ahead of or behind the clock with the longitude, the season and summer time.'
      : 'A garden sundial where the clock is. The shadow falls where the real sun casts it, and the hour lines are set for this place and today, so the shadow reads clock time.',
    'To about ten minutes; at night a dashed line shows where the sun would cast it',
  ],
  candle: ['A candle clock lit at 12 that burns down a ring an hour: the ring just below the flame is the coming hour, and notches between the rings mark ten minutes.', 'To ten minutes'],
  hourglass: ['The sand runs through once an hour and the glass turns over on the hour. Lines on the lower glass mark the quarters, and a band lights below for each hour since 12.', 'To about five minutes'],
  incense: ['An incense seal, as old Chinese clocks burned: a trail of powder in twelve rows, lit at 12, one row an hour. The ember\'s row is the hour, numbered at its turns, and beads mark the quarters.', 'To the quarter hour'],
  ouroboros: ['A serpent circles the dial. Its head points to the hour, as an hour hand would, and its body grows a scale a minute, banded every five, so at :59 it almost bites its tail.', 'To the minute'],
  glyphs: (p) => [
    'The time in an invented script. Each digit is a stave with twigs: 1 and 2 on the right, 4 and 8 on the left, the upper one first, adding up to the digit. Zero is a lozenge.',
    toSecond(p, 'To the minute'),
  ],
  oldhours: (p) => [
    ({
      temple: 'Japan\'s temple hours, as the Edo period kept them: day and night each in six, from sunrise and sunset, named for animals of the zodiac and rung with 9 down to 4 bells. The Horse begins at noon.',
      monastic: 'The monastic hours, prayed at the old unequal hours: Prime at sunrise, Terce at the third hour, Sext at the sixth, None at the ninth, then Vespers, Compline at nightfall and Vigils in the night.',
    } as Record<string, string>)[String(p.old)] ??
      'The old unequal hours: day and night each in twelve, from the real sunrise and sunset, so summer days have long hours. Each is ruled by a planet: the day\'s own first, then down the old order Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon.',
    'The old hour, and how far through it',
  ],
  balls: ['A rolling-ball clock. A ball rides the lift each minute and rolls onto the top rail, a ball for each minute past the five. When a rail fills it tips: its balls run back to the tray and one rolls on to the rail below, which counts the fives; the bottom rail counts the hours, the brass ball that never leaves included.', 'To the minute'],
  movement: ['An open watch movement, every wheel turning at its true speed: the center wheel once an hour under the minute hand, the fourth wheel once a minute with the small seconds, and the balance beating five times a second. Read the hands as on any dial.', 'To the second, from the small seconds'],
  wall: ['Sunlight from a window behind you falls on the wall where the real sun puts it, crossing from the west side in the morning to the east in the evening, lower the higher the sun. With Marks, the dotted line is today\'s path of the light, the hours along it.', 'To about half an hour, from the marks; at night the moon may light it'],
};

/** How to read a clock's face, for its options, if it is one drawn as a picture. */
export function faceGuide(p: Record<string, unknown>): Guide | undefined {
  const g = FACE_GUIDES[String(p.face)];
  return typeof g === 'function' ? g(p) : g;
}

export const optionLabel = (prop: string, v: string) =>
  OPTION_LABELS[prop]?.[v] ?? v.charAt(0).toUpperCase() + v.slice(1);

/** Options shown under "More" instead of up front. */
export const MORE: Partial<Record<WidgetType, string[]>> = {
  clock: [
    'label', 'pad', 'meridiem', 'blink', 'dateFormat', 'dayOffset', 'hoursOffset', 'dayNight', 'workHours',
    'markerSize', 'ring', 'hourColor', 'minuteColor', 'secondColor', 'dialColor', 'peek',
  ],
  date: ['dayOfYear'],
  weather: ['iconStyle', 'name', 'sun', 'feels', 'rain', 'uv', 'air', 'arc', 'moon'],
  progress: ['weekStart'],
  countdown: ['zone', 'units', 'seconds', 'captions', 'after', 'done'],
  timer: ['sound', 'controls'],
  text: ['quote', 'measure'],
  calendar: ['zone', 'weekStart', 'heading', 'weeks', 'outside'],
  timeline: ['zone', 'daylight', 'hours'],
  sky: ['heading'],
  solar: ['speed'],
  earth: ['zone'],
  events: ['days', 'heading', 'zone'],
};

/** Shown on the widget's card in the add palette. */
export const WIDGET_BLURBS: Record<WidgetType, string> = {
  clock: 'Any city: digits, flip cards, words, dials and more',
  date: 'Today, in six formats',
  weather: 'Temperature and sky, here or anywhere',
  progress: 'How far through the day, week, month and year',
  logo: 'The Air:Clock wordmark',
  countdown: 'Days, hours and minutes to a date, or since one',
  timer: 'A kitchen timer, Pomodoro or stopwatch you tap to start',
  text: 'Your own words, or a quote that changes',
  calendar: 'This month at a glance, today marked',
  timeline: 'The day as a line: now, daylight and your blocks',
  sky: 'Golden hour, the moon, planets, meteors and eclipses',
  solar: 'Every planet where it is now around the sun',
  moon: 'Tonight’s moon, its phase and the next full moon',
  earth: 'The world map with night, twilight and city lights',
  events: 'What’s next on your calendar, from its .ics link',
};

export const SWATCHES = {
  fg: ['#ffffff', '#a39486', '#ffd700', '#ffb000', '#7fdbff', '#39ff88', '#ff6b6b', '#1a1a1c'],
  bg: ['#000000', '#1a0033', '#0d1b2a', '#0f2a1d', '#2a1512', '#f5f5f3', '#fff8e7', '#ffffff'],
  accent: ['#ff6b6b', '#ffb000', '#ffd700', '#39ff88', '#7fdbff', '#4f8cff', '#c792ea', '#8a8a8f'],
};

/** Ready-made color sets, one tap each. */
export const PALETTES: { name: string; mode: 'dark' | 'light'; fg: string | null; bg: string | null; accent: string | null }[] = [
  { name: 'Night', mode: 'dark', fg: null, bg: null, accent: null },
  { name: 'Paper', mode: 'light', fg: null, bg: null, accent: null },
  { name: 'Bedside', mode: 'dark', fg: '#a39486', bg: '#000000', accent: '#5c5048' },
  { name: 'Gold', mode: 'dark', fg: '#ffd700', bg: '#1a0033', accent: '#c792ea' },
  { name: 'Terminal', mode: 'dark', fg: '#39ff88', bg: '#000000', accent: '#1f8a4c' },
  { name: 'Ocean', mode: 'dark', fg: '#cfe8ff', bg: '#0d1b2a', accent: '#4f8cff' },
  { name: 'Ember', mode: 'dark', fg: '#ffb000', bg: '#2a1512', accent: '#ff6b6b' },
  { name: 'Cream', mode: 'light', fg: '#3b2f2a', bg: '#fff8e7', accent: '#c0582f' },
  { name: 'Fjord', mode: 'dark', fg: '#d8dee9', bg: '#2e3440', accent: '#88c0d0' },
  { name: 'Midnight', mode: 'dark', fg: '#e6e9ff', bg: '#0b1030', accent: '#7c8cff' },
  { name: 'Neon', mode: 'dark', fg: '#ff4fd8', bg: '#0a0014', accent: '#00e5ff' },
  { name: 'Forest', mode: 'dark', fg: '#d9ead3', bg: '#0f2a1d', accent: '#8fce00' },
  { name: 'Slate', mode: 'dark', fg: '#cbd5e1', bg: '#1e293b', accent: '#38bdf8' },
  { name: 'Dusk', mode: 'dark', fg: '#ffd5c2', bg: '#2b1b2e', accent: '#ff7f6b' },
  { name: 'Mint', mode: 'light', fg: '#0f3d33', bg: '#e8f5ef', accent: '#1f9e78' },
  { name: 'Rose', mode: 'light', fg: '#4a1f2c', bg: '#fdeef1', accent: '#d64570' },
  { name: 'Sand', mode: 'light', fg: '#4b3b2a', bg: '#efe6d8', accent: '#a8714a' },
  { name: 'Ink', mode: 'light', fg: '#0b1f4d', bg: '#f4f1ea', accent: '#c8102e' },
  { name: 'Lavender', mode: 'light', fg: '#352f5b', bg: '#efeaff', accent: '#7559f0' },
  { name: 'Swiss', mode: 'light', fg: '#111111', bg: '#ffffff', accent: '#e30613' },
];


/** Devices the preview strip shows, in CSS pixels. */
export const DEVICES = [
  { id: 'phone', name: 'Phone', w: 390, h: 844 },
  { id: 'phone-land', name: 'Phone, landscape', w: 844, h: 390 },
  { id: 'tablet', name: 'Tablet 4:3', w: 1024, h: 768 },
  { id: 'tv', name: 'TV 16:9', w: 1920, h: 1080 },
  { id: 'pi', name: 'Raspberry Pi display', w: 800, h: 480 },
  { id: 'ultrawide', name: 'Monitor 21:9', w: 2560, h: 1080 },
] as const;
