/**
 * Options of the faces that tell time as pictures (TELL in schema.ts). This
 * module joins them to the clock's options when it loads: the clock page loads
 * it only for a design that uses one of those faces (withWidgets), the editor,
 * quick links and the gallery always. Declared here, not in schema.ts, so the
 * clock page carries none of them until it needs them.
 *
 * Every one of these faces shares the reading help (`reading`).
 */
import { TELL, WIDGETS, type PropDef, type PropMap, type When } from './schema';

const isFace = (...faces: string[]): When => (p) => faces.includes(String(p.face));
const tells: When = (p) => (TELL as readonly string[]).includes(String(p.face));
const linear = isFace('linear');

export const FACE_PROPS = {
  /** How much help the face shows: the picture alone, or marks and numbers to read it by. */
  reading: { kind: 'enum', options: ['art', 'marks'], default: 'marks', label: 'Reading help', when: tells },
  // Linear
  marker: {
    kind: 'enum', options: ['circle', 'line', 'triangle', 'diamond', 'none'], default: 'circle', label: 'Marker', when: linear,
  },
  markerSize: {
    kind: 'number', min: 0.5, max: 2, step: 0.05, default: 1, label: 'Marker size',
    when: (p) => p.face === 'linear' && p.marker !== 'none',
  },
  wide: { kind: 'bool', default: false, label: 'Full width', when: linear },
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
