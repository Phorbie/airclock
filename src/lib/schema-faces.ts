/**
 * Options of the faces that tell time as pictures (TELL in schema.ts). This
 * module joins them to the clock's options when it loads: the clock page loads
 * it only for a design that uses one of those faces (withWidgets), the editor,
 * quick links and the gallery always. Declared here, not in schema.ts, so the
 * clock page carries none of them until it needs them.
 *
 * Every one of these faces shares the reading help: how much help the face
 * shows (`reading`) and a peek at the plain time (`peek`).
 */
import { TELL, WIDGETS, type PropDef, type PropMap, type When } from './schema';

export const isFace = (...faces: string[]): When => (p) => faces.includes(String(p.face));
const tells: When = (p) => (TELL as readonly string[]).includes(String(p.face));
const linear = isFace('linear');

export const FACE_PROPS = {
  reading: {
    kind: 'enum', options: ['art', 'marks', 'time'], default: 'marks', label: 'Reading help', when: tells,
  },
  peek: { kind: 'enum', options: ['tap', 'minute', 'off'], default: 'tap', label: 'Peek at the time', when: tells },
  // Linear
  shape: { kind: 'enum', options: ['bars', 'rings'], default: 'bars', label: 'Shape', when: linear },
  track: {
    kind: 'enum', options: ['line', 'bar', 'gradient', 'liquid'], default: 'line', label: 'Tracks', when: linear,
  },
  marker: {
    kind: 'enum', options: ['circle', 'line', 'triangle', 'diamond', 'none'], default: 'circle', label: 'Marker',
    when: (p) => p.face === 'linear' && p.track === 'line',
  },
  markerSize: {
    kind: 'number', min: 0.5, max: 2, step: 0.05, default: 1, label: 'Marker size',
    when: (p) => p.face === 'linear' && p.track === 'line' && p.marker !== 'none',
  },
  wide: { kind: 'bool', default: false, label: 'Full width', when: (p) => p.face === 'linear' && p.shape === 'bars' },
  // Chroma and Hex
  paint: { kind: 'enum', options: ['face', 'screen'], default: 'face', label: 'Color fills', when: isFace('chroma', 'hex') },
  // Binary
  code: { kind: 'enum', options: ['bcd', 'binary'], default: 'bcd', label: 'Code', when: isFace('binary') },
} as const satisfies PropMap;

// Join the clock's options right after `face`, where the inspector shows them.
const clock = WIDGETS.clock as { props: PropMap };
if (!('reading' in clock.props)) {
  const props: PropMap = {};
  for (const [k, def] of Object.entries(clock.props)) {
    props[k] = def;
    if (k === 'face') Object.assign(props, FACE_PROPS as Record<string, PropDef>);
  }
  clock.props = props;
}
