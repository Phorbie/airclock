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
  units: { auto: 'Auto', c: '°C', f: '°F' },
  emphasis: { none: 'None', icon: 'Icon', temp: 'Temp', both: 'Both' },
  mode: { auto: 'Auto', dark: 'Dark', light: 'Light' },
  arrange: { auto: 'Auto', row: 'Row', column: 'Column', grid: 'Grid' },
  motion: { tick: 'Tick', sweep: 'Sweep' },
};

export const optionLabel = (prop: string, v: string) =>
  OPTION_LABELS[prop]?.[v] ?? v.charAt(0).toUpperCase() + v.slice(1);

/** Options shown under "More" instead of up front. */
export const MORE: Partial<Record<WidgetType, string[]>> = {
  clock: ['label', 'pad', 'meridiem', 'blink', 'dateFormat', 'dayOffset', 'hoursOffset', 'dayNight', 'workHours', 'markerSize', 'ticks', 'dial'],
  date: ['dayOfYear'],
  weather: ['iconStyle', 'name', 'sun'],
};

/** Shown on the widget's card in the add palette. */
export const WIDGET_BLURBS: Record<WidgetType, string> = {
  clock: 'Any city, digital, analog or linear',
  date: 'Today, in six formats',
  weather: 'Temperature and sky, here or anywhere',
  logo: 'The Air:Clock wordmark',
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
];

/** The sample each font is shown with in the font picker. */
export const FONT_LABELS: Record<string, string> = { sans: 'Sans', mono: 'Mono', serif: 'Serif', display: 'Display' };

/** Devices the preview strip shows, in CSS pixels. */
export const DEVICES = [
  { id: 'phone', name: 'Phone', w: 390, h: 844 },
  { id: 'phone-land', name: 'Phone, landscape', w: 844, h: 390 },
  { id: 'tablet', name: 'Tablet 4:3', w: 1024, h: 768 },
  { id: 'tv', name: 'TV 16:9', w: 1920, h: 1080 },
  { id: 'pi', name: 'Raspberry Pi display', w: 800, h: 480 },
  { id: 'ultrawide', name: 'Monitor 21:9', w: 2560, h: 1080 },
] as const;
