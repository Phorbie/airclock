/**
 * What the inspector calls each option of the always-loaded declarations in
 * schema.ts, and when it shows it. Only the editor and the reference page load
 * this, so the clock page carries none of the words. Importing it fills in
 * `label` and `when` on those declarations (LOOK's are shared by every widget
 * that spreads them). Declarations that load lazily (schema-more, schema-faces,
 * scenes) keep their labels inline.
 */
import { CORE_TYPES, DISPLAY, LOOK, THEME, TELL, WIDGETS, WIDGET_BASE, type PropMap, type When, type WidgetType } from './schema';

const isFace = (...faces: string[]): When => (p) => faces.includes(String(p.face));
/** Faces that show the time as digits. */
const DIGITS = ['digital', 'flip', 'segment', 'matrix', 'constellation', 'eclipse', 'stardust', 'sand'];
const NUMERAL_DIALS: string[] = ['classic', 'minimal', 'bauhaus'];
/** Faces drawn as shapes rather than text: gradient text does not apply to them. */
/** Faces drawn too coarsely for seconds to show (they still move smoothly). */
const NO_SECONDS = ['polygon', 'sundial', 'candle', 'hourglass', 'ouroboros', 'oldhours', 'balls', 'movement', 'wall', 'sand'];
const SHAPES: string[] = ['flip', 'segment', 'matrix', 'analog', 'orbit', 'constellation', 'eclipse', 'stardust', 'sand', ...TELL];

type UI = string | [string, When];
export const UI: Record<string, Record<string, UI>> = {
  look: {
    font: 'Font',
    weight: 'Weight',
    width: 'Width',
    tracking: 'Letter spacing',
    color: 'Color',
    accent: 'Accent',
    gradient: ['Gradient text', (p) => !SHAPES.includes(String(p.face))],
    glow: 'Glow',
  },
  clock: {
    zone: ['Time zone', (p) => p.time !== 'mars'],
    time: 'Time',
    label: 'Label',
    labelStyle: 'Label style',
    face: 'Face',
    hours: ['Hours', isFace(...DIGITS, 'binary', 'linear', 'skyband', 'equation', 'numerals', 'sundial', 'wall')],
    pad: ['Zero-pad 12-hour time', isFace(...DIGITS)],
    // Faces that tell the time to the minute or coarser have no seconds to show.
    // Chroma only with its hex code, and Decimal not when it counts Unix seconds (those always show).
    seconds: ['Seconds', (p) =>
      !['word', 'skyband', 'equation', 'fibonacci', ...NO_SECONDS].includes(String(p.face)) &&
      !(p.face === 'chroma' && !p.hex) && !(p.face === 'decimal' && p.unit === 'unix')],
    meridiem: ['AM/PM', isFace(...DIGITS)],
    blink: ['Blink colon', isFace('digital', 'segment', 'matrix')],
    change: ['Digit change', isFace('digital')],
    words: ['Layout', isFace('word')],
    dial: ['Dial', isFace('analog')],
    ring: ['Dial ring', (p) => p.face === 'analog' && p.dial === 'classic'],
    numerals: ['Numerals', (p) => p.face === 'orbit' || (p.face === 'analog' && NUMERAL_DIALS.includes(String(p.dial)))],
    hands: ['Hands', isFace('analog')],
    motion: ['Second motion', (p) => isFace('analog', 'linear', 'orbit')(p) && p.seconds === true],
    hourColor: ['Hour hand', isFace('analog', 'orbit')],
    minuteColor: ['Minute hand', isFace('analog', 'orbit')],
    secondColor: ['Second hand', (p) => isFace('analog', 'orbit')(p) && p.seconds === true],
    dialColor: ['Dial color', isFace('analog')],
    date: 'Date',
    dateFormat: ['Date format', (p) => p.date !== 'none'],
    dayOffset: 'Day marker',
    hoursOffset: 'Hours from local',
    dayNight: 'Day/night marker',
    workHours: 'Dim outside 9:00–18:00',
  },
  date: {
    zone: 'Time zone',
    format: 'Format',
    big: 'Big day number',
    week: 'Week number',
    dayOfYear: 'Day of year',
  },
  weather: {
    place: 'Location',
    units: 'Units',
    icon: 'Icon',
    iconStyle: ['Icon style', (p) => p.icon === true],
    condition: 'Condition',
    sun: 'Sunrise and sunset',
    name: 'Place name',
    emphasis: 'Emphasis',
    feels: 'Feels like',
    rain: 'Chance of rain',
    uv: 'UV index',
    air: 'Air quality',
    hourly: 'Next 24 hours',
    days: 'Days ahead',
    arc: 'Sun arc',
    moon: 'Moon phase',
  },
  progress: {
    zone: 'Time zone',
    style: 'Style',
    day: 'Day',
    week: 'Week',
    month: 'Month',
    year: 'Year',
    labels: 'Labels',
    percent: 'Percent',
    weekStart: ['Week starts', (p) => p.week === true],
  },
  theme: {
    mode: 'Theme',
    font: 'Font',
    fg: 'Text',
    bg: 'Background',
    accent: 'Accent',
    background: 'Background',
    lines: ['Constellations', (p) => p.background === 'nightsky'],
    bg2: ['Second color', (p) => p.background === 'gradient' || p.background === 'aurora'],
    image: ['Picture links', (p) => p.background === 'image'],
    photos: ['Photos on this device', (p) => p.background === 'image'],
    every: ['Change every', (p) => p.background === 'image' && (p.photos === true || String(p.image).trim().includes('\n'))],
    drift: ['Slow pan and zoom', (p) => p.background === 'image'],
    blur: ['Blur', (p) => p.background === 'image'],
    dim: ['Dim', (p) => p.background === 'image'],
    weather: 'Weather',
  },
  display: {
    layout: 'Layout',
    frame: ['Other screens', (p) => p.layout === 'free'],
    // Set from the screen the layout is made on, never by hand.
    shape: ['Shape', () => false],
    fill: ['Fill', (p) => p.layout !== 'free'],
    arrange: ['Arrangement', (p) => p.layout !== 'free'],
    scale: ['Corner size', (p) => p.layout !== 'free'],
    kiosk: 'Kiosk mode',
    lowPower: 'Low power',
    shift: 'Burn-in shift',
    oled: 'True black',
    dim: 'Dim',
    dimFrom: ['Dim from', (p) => p.dim === 'hours'],
    dimTo: ['Dim until', (p) => p.dim === 'hours'],
    dimLevel: ['Dim by', (p) => p.dim !== 'off'],
    off: 'Screen-off hours',
    offFrom: ['Off from', (p) => p.off === true],
    offTo: ['Off until', (p) => p.off === true],
    chime: 'Chime',
    switch: 'Change scene by',
  },
  base: {
    size: 'Size',
  },
};

const TYPES: Record<string, string> = { clock: 'Clock', date: 'Date', weather: 'Weather', progress: 'Progress', logo: 'Logo' };

/** A widget type's name, as the editor shows it. */
export const typeLabel = (t: WidgetType): string => (WIDGETS[t] as { label?: string } | undefined)?.label ?? t;

function apply(map: PropMap, ui: Record<string, UI>) {
  for (const [k, v] of Object.entries(ui)) {
    const [label, when] = typeof v === 'string' ? [v] : v;
    if (map[k]) Object.assign(map[k], when ? { label, when } : { label });
  }
}

apply(LOOK, UI.look);
for (const t of CORE_TYPES) {
  Object.assign(WIDGETS[t], { label: TYPES[t] });
  apply(WIDGETS[t].props, UI[t] ?? {});
}
apply(THEME, UI.theme);
apply(DISPLAY, UI.display);
apply(WIDGET_BASE, UI.base);
