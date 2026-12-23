<!--
  The inspector when no widget is selected: starting points, the widgets,
  colors, font, layout, scenes (until a design has some) and screen settings.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { docFor } from '../lib/docs';
  import { DISPLAY, THEME, WIDGETS, WIDGET_TYPES, sameDesign, validate, type Design, type PropDef, type WidgetType, type Zone } from '../lib/schema';
  import { typeLabel } from '../lib/schema-ui';
  import { AA, BUILT_IN, contrast, fixContrast, isFree, setDisplay, setTheme, shownColors } from '../lib/edit';
  import { toAuto, toFree } from '../lib/layout';
  import { DEFAULT_DESIGN, PRESETS } from '../lib/presets';
  import { deleteSaved, type Saved } from '../lib/saved';
  import { zoneName } from '../lib/time';
  import { PALETTES, SWATCHES, WIDGET_BLURBS, optionLabel } from './hints';
  import Field from './controls/Field.svelte';
  import FontPicker from './controls/FontPicker.svelte';
  import ThumbPicker from './controls/ThumbPicker.svelte';
  import ColorField from './controls/ColorField.svelte';
  import Segmented from './controls/Segmented.svelte';
  import Slider from './controls/Slider.svelte';
  import Toggle from './controls/Toggle.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import Thumb from '../components/Thumb.svelte';
  import PhotoShelf from './controls/PhotoShelf.svelte';
  import { surprise } from './surprise';

  let {
    design,
    apply,
    select,
    add,
    saved,
    onsavedchange,
    keyboard,
    startOpen = false,
    inScene = false,
    scenes,
  }: {
    design: Design;
    apply: (next: Design, key?: string) => void;
    select: (id: string) => void;
    add: (type: WidgetType) => void;
    saved: Saved[];
    onsavedchange: () => void;
    keyboard: boolean;
    startOpen?: boolean;
    /** Editing a scene: screen settings belong to the whole design, so they are not shown. */
    inScene?: boolean;
    /** The Scenes section, when the design has none yet: shown after Layout. */
    scenes?: Snippet;
  } = $props();

  // Display care, for screens that stay on, and how scenes change by hand.
  const CARE = ['oled', 'shift', 'dim', 'dimFrom', 'dimTo', 'dimLevel', 'off', 'offFrom', 'offTo', 'chime'] as const;
  const careShown = $derived(
    [...CARE, ...(design.scenes?.length ? (['switch'] as const) : [])].filter((k) => {
      const def = DISPLAY[k] as PropDef;
      return !def.when || def.when(design.display);
    }),
  );

  let adding = $state(false);
  let gallery = $state<HTMLElement>();

  $effect(() => {
    if (startOpen) gallery?.scrollIntoView({ block: 'start' });
  });

  const starts = $derived([
    ...saved.map((s) => ({ id: s.id, name: s.name, design: s.design, saved: true })),
    { id: 'default', name: 'Default', design: DEFAULT_DESIGN, saved: false },
    ...PRESETS.map((p) => ({ id: p.id, name: p.name, design: p.design, saved: false })),
  ]);
  const current = $derived(starts.findIndex((s) => sameDesign(s.design, design)));

  const SAMPLES: Record<WidgetType, Design> = {
    clock: validate({ widgets: [{ type: 'clock', slot: 'c' }] }),
    date: validate({ widgets: [{ type: 'date', slot: 'c', props: { zone: 'local' } }] }),
    weather: validate({ widgets: [{ type: 'weather', slot: 'c' }] }),
    progress: validate({ widgets: [{ type: 'progress', slot: 'c' }] }),
    logo: validate({ widgets: [{ type: 'logo', slot: 'c' }] }),
    countdown: validate({ widgets: [{ type: 'countdown', slot: 'c' }] }),
    timer: validate({ widgets: [{ type: 'timer', slot: 'c', props: { mode: 'pomodoro' } }] }),
    text: validate({ widgets: [{ type: 'text', slot: 'c', props: { source: 'quotes' } }] }),
    calendar: validate({ widgets: [{ type: 'calendar', slot: 'c' }] }),
    timeline: validate({ widgets: [{ type: 'timeline', slot: 'c', props: { blocks: '9-12 Focus, 13-17 Meetings' } }] }),
    sky: validate({ widgets: [{ type: 'sky', slot: 'c' }] }),
    solar: validate({ widgets: [{ type: 'solar', slot: 'c' }] }),
    moon: validate({ widgets: [{ type: 'moon', slot: 'c', props: { caption: false } }] }),
    earth: validate({ widgets: [{ type: 'earth', slot: 'c' }] }),
    events: validate({ widgets: [{ type: 'events', slot: 'c', props: { count: 3, heading: false } }] }),
  };
  // The sample thumbnails wear the design's own colors.
  const sample = (t: WidgetType) => validate({ ...SAMPLES[t], theme: design.theme });

  const prefersDark = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)').matches : true;
  const shown = $derived(shownColors(design.theme, prefersDark));
  const ratio = $derived(contrast(shown.fg, shown.bg));

  function palette(p: (typeof PALETTES)[number]) {
    const d = $state.snapshot(design) as Design;
    apply(validate({ ...d, theme: { ...d.theme, mode: p.mode, fg: p.fg, bg: p.bg, accent: p.accent } }));
  }
  const paletteOn = (p: (typeof PALETTES)[number]) =>
    design.theme.mode === p.mode && design.theme.fg === p.fg && design.theme.bg === p.bg && design.theme.accent === p.accent;
  const swatch = (p: (typeof PALETTES)[number]) => ({ fg: p.fg ?? BUILT_IN[p.mode].fg, bg: p.bg ?? BUILT_IN[p.mode].bg });

  function summary(w: Design['widgets'][number]): string {
    const p = w.props;
    switch (w.type) {
      case 'clock':
        return `${p.zone === 'local' ? 'Local time' : zoneName(p.zone as Zone)} · ${optionLabel('face', String(p.face))}`;
      case 'date':
        return p.zone === 'local' ? 'Local date' : p.zone === 'clock' ? 'Follows the first clock' : zoneName(p.zone as Zone);
      case 'weather':
        return p.place === 'auto' ? 'Your location' : (p.place as { name?: string }).name ?? 'Set place';
      case 'progress':
        return (['day', 'week', 'month', 'year'] as const).filter((k) => p[k]).map((k) => k[0].toUpperCase() + k.slice(1)).join(', ') || 'Nothing shown';
      case 'countdown':
        return String(p.label || (p.to ? 'To ' + String(p.to).replace('T', ' ') : 'To New Year'));
      case 'timer':
        return p.mode === 'timer' ? `${p.minutes} min` : p.mode === 'pomodoro' ? `Pomodoro ${p.work}/${p.rest}` : 'Stopwatch';
      case 'text':
        return p.source === 'quotes' ? 'Quotes' : String(p.text).split('\n')[0];
      case 'calendar':
        return p.months === 1 ? 'This month' : `${p.months} months`;
      case 'timeline':
        return `${p.from}:00–${p.to}:00`;
      case 'sky':
      case 'moon':
        return p.zone === 'clock' ? 'Where the first clock is' : zoneName(p.zone as Zone);
      case 'solar':
        return `${p.planets === 'inner' ? 'Mercury to Mars' : 'All eight planets'}${p.speed === 'fast' ? ' · a day a second' : ''}`;
      case 'earth':
        return p.lights ? 'With city lights' : 'Day and night';
      case 'events':
        if (p.from === 'account') return 'Your calendars';
        return p.url ? String(p.url).replace(/^\w+:\/\/(?:www\.)?([^/]+).*$/, '$1') : 'Sample events';
      default:
        return '';
    }
  }
  const SLOT_SHORT: Record<string, string> = { tl: 'Top left', tc: 'Top', tr: 'Top right', ml: 'Left', c: 'Center', mr: 'Right', bl: 'Bottom left', bc: 'Bottom', br: 'Bottom right' };
  const ICON: Record<WidgetType, IconName> = {
    clock: 'clock', date: 'date', weather: 'weather', progress: 'progress', logo: 'logo',
    countdown: 'countdown', timer: 'timer', text: 'text', calendar: 'calendar', timeline: 'timeline', sky: 'sky',
    solar: 'solar', moon: 'moon', earth: 'earth', events: 'events',
  };

  const BACKDROP = ['lines', 'bg2', 'image', 'photos', 'every', 'drift', 'blur', 'dim'] as const;
  // Each background as a miniature of this design.
  const backgrounds = $derived(
    THEME.background.options.map((o) => {
      const d = $state.snapshot(design) as Design;
      return { value: o, label: optionLabel('background', o), design: validate({ ...d, theme: { ...d.theme, background: o } }) };
    }),
  );
  // And each kind of weather over it, on a smaller screen so rain and snow show.
  const weathers = $derived(
    THEME.weather.options.map((o) => {
      const d = $state.snapshot(design) as Design;
      return { value: o, label: optionLabel('weather', o), design: validate({ ...d, theme: { ...d.theme, weather: o } }) };
    }),
  );

  const centered = $derived(design.widgets.filter((w) => w.slot === 'c').length);

  /**
   * Free layout starts with every widget where it is on screen now: its box
   * on the stage, as fractions of the stage inside its margins.
   */
  function goFree(): Design {
    const stage = document.querySelector<HTMLElement>('.screen .stage');
    const rects: Record<string, [number, number, number, number]> = {};
    if (stage) {
      const r = stage.getBoundingClientRect();
      const cs = getComputedStyle(stage);
      const [pl, pr, pt, pb] = [cs.paddingLeft, cs.paddingRight, cs.paddingTop, cs.paddingBottom].map(parseFloat);
      const w = r.width - pl - pr, h = r.height - pt - pb;
      for (const n of stage.querySelectorAll<HTMLElement>('[data-wid]')) {
        const b = n.getBoundingClientRect();
        const l = r.left + pl, t = r.top + pt;
        rects[n.dataset.wid!] = [(b.left - l) / w, (b.top - t) / h, (b.right - l) / w, (b.bottom - t) / h];
      }
    }
    return toFree(design, rects);
  }
  const KEYS = [
    ['Click', 'Select a widget'],
    ['Drag', 'Move it to another spot'],
    ['Scroll', 'Resize it'],
    ['← ↑ → ↓', 'Move the selected widget'],
    ['Del', 'Delete it'],
    ['Ctrl D', 'Duplicate it'],
    ['Ctrl Z', 'Undo'],
    ['Ctrl ⇧ Z', 'Redo'],
    ['Esc', 'Back, then close'],
    ['E', 'Close the editor'],
    ['?', 'Help'],
  ];
</script>

<section class="ui-section" bind:this={gallery}>
  <h3 class="ui-title">
    Start from
    <button
      class="ui-btn ghost add-btn"
      title="A new palette, font, face and background that go together. Undo brings yours back."
      onclick={() => apply(surprise($state.snapshot(design) as Design))}
    >
      <Icon name="shuffle" size={16} />Surprise me
    </button>
  </h3>
  <!-- One Tab stop for the row (the design on show, or the first); the arrows move along it. -->
  <div class="starts" role="list">
    {#each starts as s, i (s.id)}
      {const on = $derived(sameDesign(s.design, design))}
      <div class="start" role="listitem">
        <button
          class={['card', { on }]}
          aria-pressed={on}
          tabindex={i === Math.max(0, current) ? 0 : -1}
          onclick={() => apply(validate($state.snapshot(s.design)))}
          title={s.name}
        >
          <Thumb design={s.design} label="Preview of {s.name}" />
        </button>
        <span class="start-name">{s.name}</span>
        {#if s.saved}
          <button
            class="forget"
            aria-label="Delete {s.name} from your designs"
            title="Delete from your designs"
            onclick={() => {
              deleteSaved(s.id);
              onsavedchange();
            }}><Icon name="close" size={12} /></button
          >
        {/if}
      </div>
    {/each}
  </div>
  <a class="all" href="/presets">All looks, in the gallery</a>
</section>

<section class="ui-section">
  <h3 class="ui-title">
    Widgets
    <button class="ui-btn ghost add-btn" aria-expanded={adding} onclick={() => (adding = !adding)}>
      <Icon name={adding ? 'close' : 'plus'} size={16} />{adding ? 'Close' : 'Add'}
    </button>
  </h3>
  {#if adding}
    <div class="palette">
      {#each WIDGET_TYPES as t (t)}
        <button
          class="kind"
          onclick={() => {
            add(t);
            adding = false;
          }}
        >
          <span class="kind-thumb"><Thumb design={sample(t)} w={640} h={360} label="{typeLabel(t)} sample" /></span>
          <span class="kind-name">{typeLabel(t)}</span>
          <span class="kind-blurb">{WIDGET_BLURBS[t]}</span>
        </button>
      {/each}
    </div>
  {/if}
  {#if design.widgets.length}
    <ul class="list">
      {#each design.widgets as w (w.id)}
        <li>
          <button data-row={w.id} onclick={() => select(w.id)}>
            <!-- The grid sits inside: old TV browsers cannot lay out a button as one. -->
            <span class="row">
              <Icon name={ICON[w.type]} size={17} />
              <span class="w-name">{typeLabel(w.type)}</span>
              <span class="w-sum">{summary(w)}</span>
              <span class="w-slot">{isFree(design) && w.box ? `${w.box[2]} × ${w.box[3]}` : SLOT_SHORT[w.slot]}</span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else if !adding}
    <p class="ui-hint">An empty screen. Add a clock to begin.</p>
  {/if}
</section>

<section class="ui-section">
  <h3 class="ui-title">Colors</h3>
  <div class="palettes">
    {#each PALETTES as p (p.name)}
      {const c = $derived(swatch(p))}
      <button class={['pal', { on: paletteOn(p) }]} aria-pressed={paletteOn(p)} onclick={() => palette(p)} style:--pf={c.fg} style:--pb={c.bg}>
        <span class="pal-chip" aria-hidden="true">3:42</span>
        <span>{p.name}</span>
      </button>
    {/each}
  </div>
  <div class="ui-label mode-lbl">Theme</div>
  <Segmented
    label="Theme"
    value={design.theme.mode}
    options={THEME.mode.options.map((o) => ({ value: o, label: optionLabel('mode', o) }))}
    onchange={(v) => apply(setTheme(design, 'mode', v))}
  />
  <ColorField label="Text" value={design.theme.fg} swatches={SWATCHES.fg} onchange={(v) => apply(setTheme(design, 'fg', v), 'fg')} />
  <ColorField label="Background" value={design.theme.bg} swatches={SWATCHES.bg} onchange={(v) => apply(setTheme(design, 'bg', v), 'bg')} />
  <ColorField label="Accent" value={design.theme.accent} swatches={SWATCHES.accent} onchange={(v) => apply(setTheme(design, 'accent', v), 'accent')} />
  {#if ratio < AA}
    <div class="warn" role="status">
      <Icon name="warn" size={16} />
      <span>
        Low contrast, {ratio.toFixed(1)}:1. Small text such as labels and dates needs 4.5:1 to read well.
      </span>
      <button class="ui-btn" onclick={() => apply(setTheme(design, 'fg', fixContrast(shown.fg, shown.bg)))}>Fix</button>
    </div>
  {/if}
</section>

<section class="ui-section fields">
  <h3 class="ui-title">Background</h3>
  <ThumbPicker
    label="Background"
    showLabel={false}
    value={design.theme.background}
    options={backgrounds}
    w={640}
    h={400}
    columns={4}
    onchange={(v) => apply(setTheme(design, 'background', v))}
  />
  {#if docFor('theme', 'background')}<p class="ui-hint">{docFor('theme', 'background')}</p>{/if}
  {#each BACKDROP as k (k)}
    {const def = $derived(THEME[k] as PropDef)}
    {#if !def.when || def.when(design.theme)}
      <Field
        name={k}
        {def}
        doc={docFor('theme', k)}
        value={design.theme[k]}
        swatches={SWATCHES.bg}
        placeholder={k === 'image' ? 'https://… (one per line)' : 'https://…'}
        onchange={(v) => apply(setTheme(design, k, v), k)}
      />
      {#if k === 'photos' && design.theme.photos}<PhotoShelf />{/if}
    {/if}
  {/each}
  <ThumbPicker
    label="Weather"
    value={design.theme.weather}
    options={weathers}
    w={360}
    h={225}
    columns={4}
    onchange={(v) => apply(setTheme(design, 'weather', v))}
  />
  {#if design.display.oled && design.theme.weather !== 'off'}
    <p class="ui-hint">True black is on, so the weather is hidden.</p>
  {:else if docFor('theme', 'weather')}<p class="ui-hint">{docFor('theme', 'weather')}</p>{/if}
</section>

<section class="ui-section">
  <h3 class="ui-title">Font</h3>
  <FontPicker label="Font" value={design.theme.font} onchange={(v) => apply(setTheme(design, 'font', v))} />
</section>

<section class="ui-section">
  <h3 class="ui-title">Layout</h3>
  <Segmented
    label="Layout"
    value={design.display.layout}
    options={[{ value: 'auto', label: 'Auto' }, { value: 'free', label: 'Free' }]}
    onchange={(v) => apply(v === 'free' ? goFree() : toAuto(design))}
  />
  <p class="ui-hint">
    {isFree(design)
      ? 'Drag widgets anywhere on a grid, and resize them by their edges and corners. Auto puts them back where they were.'
      : 'Widgets sit at the center, the corners and the sides, and size themselves to fit.'}
  </p>
  {#if isFree(design)}
    <div class="ui-label mode-lbl">On a screen of another shape</div>
    <Segmented
      label="Other screens"
      value={design.display.frame}
      options={[{ value: 'stretch', label: 'Stretch' }, { value: 'keep', label: 'Keep shape' }]}
      onchange={(v) => apply(setDisplay(setDisplay(design, 'shape', Math.round((innerWidth / innerHeight) * 100) / 100), 'frame', v))}
    />
  {:else}
  <Slider
    label="Fill"
    value={design.display.fill}
    min={DISPLAY.fill.min}
    max={DISPLAY.fill.max}
    step={DISPLAY.fill.step}
    format={(v) => Math.round(v * 100) + '%'}
    onchange={(v) => apply(setDisplay(design, 'fill', v), 'fill')}
  />
  {#if centered > 1}
    <div class="ui-label mode-lbl">Arrange the center</div>
    <Segmented
      label="Arrangement"
      value={design.display.arrange}
      options={DISPLAY.arrange.options.map((o) => ({ value: o, label: optionLabel('arrange', o) }))}
      onchange={(v) => apply(setDisplay(design, 'arrange', v))}
    />
  {/if}
  <Slider
    label="Corner size"
    value={design.display.scale}
    min={DISPLAY.scale.min}
    max={DISPLAY.scale.max}
    step={DISPLAY.scale.step}
    format={(v) => '×' + v.toFixed(2).replace(/\.?0+$/, '')}
    onchange={(v) => apply(setDisplay(design, 'scale', v), 'scale')}
  />
  {/if}
</section>

{#if scenes}{@render scenes()}{/if}

{#if !inScene}
  <section class="ui-section">
    <h3 class="ui-title">Screen</h3>
    <Toggle label={(DISPLAY.kiosk as PropDef).label ?? ''} doc={docFor('display', 'kiosk')} checked={design.display.kiosk} onchange={(v) => apply(setDisplay(design, 'kiosk', v))} />
    <Toggle
      label={(DISPLAY.lowPower as PropDef).label ?? ''}
      doc={docFor('display', 'lowPower')}
      checked={design.display.lowPower}
      onchange={(v) => apply(setDisplay(design, 'lowPower', v))}
    />
    {#each careShown as k (k)}
      <Field
        name={k}
        def={DISPLAY[k] as PropDef}
        doc={docFor('display', k)}
        value={design.display[k]}
        onchange={(v) => apply(setDisplay(design, k, v), k)}
      />
    {/each}
  </section>
{/if}

{#if keyboard}
  <section class="ui-section">
    <h3 class="ui-title">Shortcuts</h3>
    <dl class="keys">
      {#each KEYS as [k, v] (k)}
        <dt>{#each k.split(' ') as part (part)}<kbd>{part}</kbd>{/each}</dt>
        <dd>{v}</dd>
      {/each}
    </dl>
  </section>
{/if}

<style>
  .starts {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 132px;
    gap: 10px;
    overflow-x: auto;
    margin: 0 -16px;
    padding: 2px 16px 8px;
    scroll-snap-type: x proximity;
    scroll-padding-inline: 16px;
    scrollbar-width: thin;
  }
  .start { position: relative; display: grid; gap: 5px; scroll-snap-align: start; }
  .card {
    padding: 0;
    border: 1px solid var(--ui-line);
    border-radius: 8px;
    overflow: hidden;
    cursor: pointer;
    background: var(--ui-raise);
    transition: box-shadow 120ms ease;
  }
  .card:hover { box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-accent) 50%, transparent); }
  .card.on { box-shadow: 0 0 0 2px var(--ui-accent); }
  .start-name { font-size: 12px; color: var(--ui-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .forget {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 0;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.6);
    color: #fff;
    cursor: pointer;
    opacity: 0;
  }
  .start:hover .forget, .forget:focus-visible { opacity: 1; }
  @media (pointer: coarse) { .forget { opacity: 1; } }

  .all { display: inline-block; margin-top: 4px; color: var(--ui-accent); font-size: 12.5px; text-decoration: none; }
  .all:hover { text-decoration: underline; }
  .add-btn { height: 28px; padding: 0 8px; text-transform: none; letter-spacing: 0; font-size: 13px; color: var(--ui-accent); }
  .palette { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
  .kind {
    display: grid;
    gap: 2px;
    padding: 0 0 8px;
    border: 1px solid var(--ui-line);
    border-radius: 10px;
    background: var(--ui-raise);
    cursor: pointer;
    text-align: left;
    overflow: hidden;
  }
  .kind:hover { border-color: var(--ui-accent); }
  .kind-thumb { display: block; margin-bottom: 6px; }
  .kind-name { padding: 0 9px; font-weight: 600; }
  .kind-blurb { padding: 0 9px; font-size: 11.5px; color: var(--ui-muted); line-height: 1.3; }

  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .list button {
    display: block;
    width: 100%;
    padding: 8px 8px;
    border: 0;
    border-radius: 8px;
    background: none;
    cursor: pointer;
    text-align: left;
    color: var(--ui-muted);
  }
  .list button:hover { background: var(--ui-hover); }
  .row {
    display: grid;
    grid-template-columns: auto auto 1fr auto;
    align-items: center;
    gap: 9px;
  }
  .w-name { color: var(--ui-fg); font-weight: 550; }
  .w-sum { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; }
  .w-slot { font-size: 11.5px; color: var(--ui-muted); }

  .palettes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .pal {
    display: grid;
    gap: 4px;
    justify-items: center;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    font-size: 11.5px;
    color: var(--ui-muted);
  }
  .pal-chip {
    width: 100%;
    height: 34px;
    display: grid;
    place-items: center;
    border-radius: 8px;
    background: var(--pb);
    color: var(--pf);
    font-weight: 300;
    font-size: 15px;
    border: 1px solid color-mix(in srgb, var(--ui-fg) 14%, transparent);
  }
  .pal.on .pal-chip { box-shadow: 0 0 0 2px var(--ui-bg), 0 0 0 4px var(--ui-accent); }
  .pal.on { color: var(--ui-fg); }
  .mode-lbl { margin: 4px 0 6px; }

  .warn {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 10px;
    align-items: center;
    margin-top: 10px;
    padding: 10px 12px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--ui-warn) 14%, transparent);
    color: var(--ui-fg);
    font-size: 12.5px;
  }
  .warn :global(svg) { color: var(--ui-warn); }

  .fields { display: grid; gap: 6px; }

  .keys { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 0; align-items: center; }
  .keys dt { display: flex; gap: 3px; }
  .keys dd { margin: 0; color: var(--ui-muted); }
</style>
