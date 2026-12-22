/**
 * Options of the faces that tell time as pictures (TELL in schema.ts), and Sand's. This
 * module joins them to the clock's options when it loads: the clock page loads
 * it only for a design that uses one of those faces (withWidgets), the editor,
 * quick links and the gallery always. Declared here, not in schema.ts, so the
 * clock page carries none of them until it needs them.
 *
 * Every one of these faces shares the reading help (`reading`, `peek`).
 */
import { TELL, WIDGETS, type PropDef, type PropMap, type When } from './schema';

const isFace = (...faces: string[]): When => (p) => faces.includes(String(p.face));
const tells: When = (p) => (TELL as readonly string[]).includes(String(p.face));
const linear = isFace('linear');

export const FACE_PROPS = {
  /** How much help the face shows: the picture alone, its marks and numbers, or those and the plain time. */
  reading: { kind: 'enum', options: ['art', 'marks', 'time'], default: 'marks', label: 'Reading help', when: tells },
  /** The plain time over the face for a few seconds: when the clock is tapped, also once a minute, or never. */
  peek: { kind: 'enum', options: ['tap', 'minute', 'off'], default: 'tap', label: 'Show the time', when: tells },
  // Linear
  paint: { kind: 'enum', options: ['line', 'bar', 'gradient', 'liquid'], default: 'line', label: 'Drawn as', when: linear },
  shape: {
    kind: 'enum', options: ['straight', 'rings'], default: 'straight', label: 'Shape',
    when: (p) => p.face === 'linear' && p.paint !== 'liquid',
  },
  marker: {
    kind: 'enum', options: ['circle', 'line', 'triangle', 'diamond', 'none'], default: 'circle', label: 'Marker',
    when: (p) => p.face === 'linear' && p.paint === 'line',
  },
  markerSize: {
    kind: 'number', min: 0.5, max: 2, step: 0.05, default: 1, label: 'Marker size',
    when: (p) => p.face === 'linear' && p.paint === 'line' && p.marker !== 'none',
  },
  wide: {
    kind: 'bool', default: false, label: 'Full width',
    when: (p) => p.face === 'linear' && p.paint !== 'liquid' && p.shape !== 'rings',
  },
  // Chroma. With the hex code it is the old Hex color face: 10:42:07 paints #104207.
  hex: { kind: 'bool', default: false, label: 'Hex code', when: isFace('chroma') },
  wash: { kind: 'enum', options: ['face', 'screen'], default: 'face', label: 'Color', when: isFace('chroma') },
  // Binary
  code: { kind: 'enum', options: ['digits', 'true'], default: 'digits', label: 'Bits', when: isFace('binary') },
  // Mathematics
  level: { kind: 'enum', options: ['easy', 'medium', 'hard'], default: 'easy', label: 'Sums', when: isFace('equation') },
  system: { kind: 'enum', options: ['roman', 'babylonian', 'maya'], default: 'roman', label: 'Numbers', when: isFace('numerals') },
  unit: { kind: 'enum', options: ['percent', 'decimal', 'beats', 'unix'], default: 'percent', label: 'Count', when: isFace('decimal') },
  // Geometry and Fantasy. Polygon's petals are the old Rose face.
  figure: { kind: 'enum', options: ['corners', 'petals'], default: 'corners', label: 'Shape', when: isFace('polygon') },
  solar: { kind: 'enum', options: ['clock', 'sun'], default: 'clock', label: 'Hour lines', when: isFace('sundial') },
  old: { kind: 'enum', options: ['planets', 'temple', 'monastic'], default: 'planets', label: 'Hours of', when: isFace('oldhours') },
  // Physics. Sand is a face of digits, not a picture, but its one option lives here with the rest.
  pour: { kind: 'enum', options: ['digits', 'screen'], default: 'digits', label: 'Sand', when: isFace('sand') },
} as const satisfies PropMap;

// Join the clock's options right after `face`, where the inspector shows them.
// The same object, so anything holding the clock's options sees them.
const props = (WIDGETS.clock as { props: PropMap }).props;
if (!('reading' in props)) {
  const keys = Object.keys(props);
  const after = keys.slice(keys.indexOf('face') + 1).map((k) => [k, props[k]] as const);
  for (const [k] of after) delete props[k];
  Object.assign(props, FACE_PROPS as Record<string, PropDef>);
  for (const [k, def] of after) props[k] = def;
}
