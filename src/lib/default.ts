/** The design a bare link shows. Kept apart from the presets, which load only for ?p= links. */
import { validate, type Design } from './schema';

export const DEFAULT_DESIGN: Design = validate({
  widgets: [
    { type: 'logo', slot: 'tl' },
    { type: 'date', slot: 'tr' },
    { type: 'clock', slot: 'c' },
  ],
});
