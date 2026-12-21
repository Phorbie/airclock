/**
 * "Surprise me": a new look in one tap, but one that hangs together. Each mood
 * lists palettes, fonts, faces, backgrounds and weather that suit one
 * another; a roll picks a mood, then one of each. Widgets stay where they are,
 * and a background of the person's own pictures is kept.
 */
import { validate, type Design } from '../lib/schema';
import { PALETTES } from './hints';

interface Mood {
  name: string;
  palettes: string[];
  fonts: string[];
  /** A face, or "analog:dial". */
  faces: string[];
  weights: string[];
  backgrounds: string[];
  weather: string[];
}

export const MOODS: Mood[] = [
  {
    name: 'Calm night',
    palettes: ['Night', 'Midnight', 'Ocean', 'Fjord', 'Slate'],
    fonts: ['sans', 'manrope', 'outfit', 'dm-sans', 'sora'],
    faces: ['digital', 'digital', 'analog:minimal', 'linear'],
    weights: ['thin', 'light', 'auto'],
    backgrounds: ['starfield', 'aurora', 'flow', 'waves', 'solid'],
    weather: ['off', 'off', 'stars', 'clouds'],
  },
  {
    name: 'Warm',
    palettes: ['Ember', 'Gold', 'Dusk', 'Bedside'],
    fonts: ['bricolage', 'fraunces', 'syne', 'unbounded', 'display'],
    faces: ['flip', 'digital', 'segment'],
    weights: ['auto', 'bold'],
    backgrounds: ['lava', 'bokeh', 'gradient', 'solid'],
    weather: ['off'],
  },
  {
    name: 'Machine',
    palettes: ['Terminal', 'Neon', 'Midnight'],
    fonts: ['mono', 'fira-code', 'martian', 'doto', 'orbitron'],
    faces: ['segment', 'matrix', 'binary', 'digital'],
    weights: ['auto'],
    backgrounds: ['contours', 'solid', 'starfield'],
    weather: ['off', 'off', 'rain'],
  },
  {
    name: 'Paper',
    palettes: ['Paper', 'Cream', 'Sand', 'Ink', 'Swiss'],
    fonts: ['serif', 'fraunces', 'playfair', 'bodoni', 'instrument'],
    faces: ['word', 'analog:roman', 'analog:classic', 'analog:bauhaus', 'digital'],
    weights: ['auto', 'light'],
    backgrounds: ['solid', 'solid', 'contours', 'waves'],
    weather: ['off'],
  },
  {
    name: 'Fresh',
    palettes: ['Mint', 'Rose', 'Lavender', 'Swiss', 'Paper'],
    fonts: ['nunito', 'comfortaa', 'outfit', 'archivo', 'big-shoulders'],
    faces: ['digital', 'linear', 'analog:bauhaus', 'flip'],
    weights: ['auto', 'medium'],
    backgrounds: ['flow', 'bokeh', 'gradient', 'waves'],
    weather: ['off', 'off', 'clouds'],
  },
  {
    name: 'Deep space',
    palettes: ['Night', 'Midnight', 'Ocean', 'Slate'],
    fonts: ['sora', 'outfit', 'display', 'orbitron', 'sans'],
    faces: ['orbit', 'constellation', 'eclipse', 'stardust', 'digital'],
    weights: ['thin', 'light', 'auto', 'bold'],
    backgrounds: ['nightsky', 'orrery', 'earth', 'nebula', 'planet'],
    weather: ['off'],
  },
  {
    name: 'Weather',
    palettes: ['Fjord', 'Slate', 'Ocean', 'Forest', 'Night'],
    fonts: ['fraunces', 'manrope', 'instrument', 'sans'],
    faces: ['digital', 'analog:classic', 'analog:minimal'],
    weights: ['auto', 'light'],
    backgrounds: ['solid', 'waves', 'flow', 'gradient'],
    weather: ['rain', 'fog', 'snow', 'storm', 'clouds'],
  },
];

/** Faces that still read well when there are several clocks side by side. */
const SMALL = ['digital', 'flip', 'segment', 'analog'];

const look = (d: Design) => JSON.stringify([d.theme, d.widgets.filter((w) => w.type === 'clock').map((w) => [w.props.face, w.props.dial])]);

export function surprise(d: Design, rand: () => number = Math.random): Design {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length) % a.length];
  const clocks = d.widgets.filter((w) => w.type === 'clock').length;
  const mine = d.theme.background === 'image';
  let next = d;
  for (let i = 0; i < 8 && look(next) === look(d); i++) {
    const m = pick(MOODS);
    const name = pick(m.palettes);
    const p = PALETTES.find((x) => x.name === name)!;
    const faces = clocks > 1 ? m.faces.filter((f) => SMALL.includes(f.split(':')[0])) : m.faces;
    const [face, dial] = pick(faces.length ? faces : ['digital']).split(':');
    const weight = pick(m.weights);
    next = validate({
      ...d,
      theme: {
        ...d.theme,
        mode: p.mode,
        fg: p.fg,
        bg: p.bg,
        accent: p.accent,
        font: pick(m.fonts),
        background: mine ? 'image' : pick(m.backgrounds),
        bg2: null,
        weather: pick(m.weather),
      },
      // Every clock wears the new face; their own font and colors give way to the theme's.
      widgets: d.widgets.map((w) =>
        w.type !== 'clock'
          ? w
          : { ...w, props: { ...w.props, face, ...(dial ? { dial } : {}), font: '', weight, color: null, accent: null, gradient: false } },
      ),
    });
  }
  return next;
}
