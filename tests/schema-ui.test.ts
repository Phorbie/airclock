import { describe, expect, it } from 'vitest';
import { CORE_TYPES, DISPLAY, LOOK, THEME, WIDGETS, WIDGET_BASE, WIDGET_TYPES, type PropMap } from '../src/lib/schema';
import '../src/lib/schema-more';
import '../src/lib/schema-faces';
import { typeLabel, UI } from '../src/lib/schema-ui';

const MAPS: Record<string, PropMap> = { look: LOOK, theme: THEME, display: DISPLAY, base: WIDGET_BASE };
for (const t of CORE_TYPES) MAPS[t] = WIDGETS[t].props;

describe('editor labels (schema-ui)', () => {
  it('labels every option the inspector can show', () => {
    for (const t of WIDGET_TYPES)
      for (const [k, def] of Object.entries(WIDGETS[t].props as PropMap)) expect(def.label, `${t}.${k}`).toBeTruthy();
    for (const [scope, map] of Object.entries({ theme: THEME, display: DISPLAY, base: WIDGET_BASE }))
      for (const [k, def] of Object.entries(map as PropMap)) expect(def.label, `${scope}.${k}`).toBeTruthy();
  });

  it('names only options that are declared', () => {
    for (const [scope, entries] of Object.entries(UI))
      for (const k of Object.keys(entries)) expect(MAPS[scope]?.[k], `${scope}.${k}`).toBeDefined();
  });

  it('names every widget type', () => {
    for (const t of WIDGET_TYPES) expect(typeLabel(t)).not.toBe(t);
  });

  it('puts the face options right after the face', () => {
    const keys = Object.keys(WIDGETS.clock.props);
    expect(keys.slice(keys.indexOf('face') + 1, keys.indexOf('face') + 3)).toEqual(['reading', 'marker']);
    expect(keys.at(-1)).toBe('glow');
  });
});
