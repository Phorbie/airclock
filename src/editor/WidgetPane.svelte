<!-- The inspector for one widget: where it sits, its size, and its own options. -->
<script lang="ts">
  import { askOffers, offers } from './offers.svelte';
  import { docFor } from '../lib/docs';
  import { GRID, WIDGETS, validate, type Design, type PropDef, type Widget, type Zone } from '../lib/schema';
  import { typeLabel } from '../lib/schema-ui';
  import { align, isFree, moveWidget, resize, restack, setBox, setProp, sizeOf, type Align } from '../lib/edit';
  import { boxOf } from '../lib/layout';
  import { zoneName, zoneTz } from '../lib/time';
  import { FACE_GROUPS, MORE, PICTURED, STYLE, SWATCHES, faceGuide, optionLabel } from './hints';
  import ThumbPicker from './controls/ThumbPicker.svelte';
  import Field from './controls/Field.svelte';
  import Slider from './controls/Slider.svelte';
  import SlotPicker from './controls/SlotPicker.svelte';
  import Icon from './Icon.svelte';
  import { TOKENS, fill } from '../lib/placeholders';

  let {
    design,
    w,
    apply,
    onback,
    onremove,
    onduplicate,
    focusZone = false,
  }: {
    design: Design;
    w: Widget;
    apply: (next: Design, key?: string) => void;
    onback: () => void;
    onremove: () => void;
    onduplicate: () => void;
    focusZone?: boolean;
  } = $props();

  let showMore = $state(false);
  let showStyle = $state(false);
  const touch = matchMedia('(pointer: coarse)').matches;

  const defs = $derived(Object.entries(WIDGETS[w.type].props as Record<string, PropDef>));
  // Your calendars only where the site has them (or the design already uses them).
  $effect(() => {
    if (w.type === 'events') askOffers();
  });
  const offered = (k: string) => k !== 'from' || w.type !== 'events' || offers.calendars || w.props.from === 'account';
  const visible = $derived(defs.filter(([k, def]) => (!def.when || def.when(w.props)) && offered(k)));
  const more = $derived(visible.filter(([k]) => MORE[w.type]?.includes(k)));
  const style = $derived(visible.filter(([k]) => STYLE.includes(k)));
  const main = $derived(visible.filter(([k]) => !MORE[w.type]?.includes(k) && !STYLE.includes(k)));
  const styled = $derived(style.filter(([k, def]) => w.props[k] !== def.default).length);

  // Miniatures for pictured options: this widget alone, in the design's colors, with each choice.
  function pictures(k: string, def: PropDef) {
    if (def.kind !== 'enum') return [];
    return def.options.map((o) => ({
      value: o,
      label: optionLabel(k, o),
      design: validate({
        theme: design.theme,
        display: { fill: 0.9 },
        widgets: [
          {
            type: w.type,
            slot: 'c',
            props: { ...$state.snapshot(w.props), [k]: o, label: '', labelStyle: 'none', date: 'none', dayOffset: false },
          },
        ],
      }),
    }));
  }
  const square = (k: string) => k !== 'face';
  const box = $derived(boxOf(w));
  const ALIGNS: [Align, string][] = [
    ['left', 'Left'], ['center', 'Center'], ['right', 'Right'], ['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom'], ['wide', 'Full width'],
  ];
  const cells = (v: number) => v + (v === 1 ? ' cell' : ' cells');
  const size = $derived(sizeOf(design, w.id));
  const counts = $derived(
    design.widgets.reduce<Record<string, number>>((m, x) => ((m[x.slot] = (m[x.slot] ?? 0) + 1), m), {}),
  );

  // The zone date samples are shown in.
  const tz = $derived.by(() => {
    const z = w.props.zone as Zone | undefined;
    if (z === 'clock') return zoneTz(design.widgets.find((x) => x.type === 'clock')?.props.zone as Zone);
    return zoneTz(z);
  });
  // Live values for a text widget, each with what it reads right now.
  const tokens = $derived.by(() => {
    if (w.type !== 'text') return undefined;
    const zone = (design.widgets.find((x) => x.type === 'clock')?.props.zone ?? 'local') as Zone;
    const now = Date.now();
    return TOKENS.map(([k, label]) => [k, `${label} · ${fill(`{${k}}`, now, zone, zoneTz(zone))}`] as [string, string]);
  });
  const labelPlaceholder = $derived(w.type !== 'clock' || w.props.zone === 'local' ? 'Automatic' : zoneName(w.props.zone as Zone));
</script>

<header class="head">
  <button class="ui-icon" onclick={onback} aria-label="Back to the whole design" title="Back (Esc)"><Icon name="back" /></button>
  <h2>{typeLabel(w.type)}</h2>
  <button class="ui-icon" onclick={onduplicate} aria-label="Duplicate" title="Duplicate (Ctrl+D)"><Icon name="duplicate" /></button>
  <button class="ui-icon" onclick={onremove} aria-label="Delete" title="Delete (Del)"><Icon name="trash" /></button>
</header>

{#if isFree(design)}
<section class="ui-section free">
  <div class="ui-label">Line it up</div>
  <div class="aligns" role="group" aria-label="Line it up">
    {#each ALIGNS as [a, label] (a)}
      <button class="ui-btn" onclick={() => apply(align(design, w.id, a))}>{label}</button>
    {/each}
  </div>
  {#if box[2] < GRID}<Slider label="From the left" value={box[0]} min={0} max={GRID - box[2]} step={1} format={cells} onchange={(v) => apply(setBox(design, w.id, [v, box[1], box[2], box[3]]), 'bx:' + w.id)} />{/if}
  {#if box[3] < GRID}<Slider label="From the top" value={box[1]} min={0} max={GRID - box[3]} step={1} format={cells} onchange={(v) => apply(setBox(design, w.id, [box[0], v, box[2], box[3]]), 'by:' + w.id)} />{/if}
  <Slider label="Width" value={box[2]} min={1} max={GRID} step={1} format={cells} onchange={(v) => apply(setBox(design, w.id, [box[0], box[1], v, box[3]]), 'bw:' + w.id)} />
  <Slider label="Height" value={box[3]} min={1} max={GRID} step={1} format={cells} onchange={(v) => apply(setBox(design, w.id, [box[0], box[1], box[2], v]), 'bh:' + w.id)} />
  <div class="aligns" role="group" aria-label="Layer">
    <button class="ui-btn" onclick={() => apply(restack(design, w.id, 'front'))}>Bring to front</button>
    <button class="ui-btn" onclick={() => apply(restack(design, w.id, 'back'))}>Send to back</button>
  </div>
  <p class="ui-hint">
    {touch
      ? 'Drag it on the clock, and its edges and corners to resize it.'
      : 'Drag it on the clock, and its edges and corners to resize it. The arrow keys move it a cell; with Shift they resize it.'}
  </p>
</section>
{:else}
<section class="ui-section">
  <div class="place">
    <div class="map">
      <div class="ui-label">Position</div>
      <SlotPicker value={w.slot} {counts} onchange={(s) => apply(moveWidget(design, w.id, s))} />
    </div>
    <div class="size">
      <Slider
        label="Size"
        value={size.value}
        min={size.min}
        max={size.max}
        step={size.step}
        format={(v) => (size.kind === 'fill' ? Math.round(v * 100) + '%' : '×' + v.toFixed(2).replace(/\.?0+$/, ''))}
        onchange={(v) => apply(resize(design, w.id, v), 'size:' + w.id)}
      />
      <p class="ui-hint">
        {size.kind === 'fill'
          ? 'How much of the screen it fills.'
          : touch
            ? 'Or drag its corner on the clock, or pinch.'
            : 'Or drag its corner on the clock, or scroll over it.'}
      </p>
    </div>
  </div>
</section>
{/if}

{#if main.length}
  <section class="ui-section fields">
    {#each main as [k, def] (k)}
      {#if PICTURED.includes(k) && def.kind === 'enum'}
        <ThumbPicker
          label={def.label ?? k}
          value={String(w.props[k])}
          options={pictures(k, def)}
          w={square(k) ? 300 : 480}
          h={300}
          columns={square(k) ? 3 : 4}
          groups={k === 'face' ? FACE_GROUPS : undefined}
          onchange={(v) => apply(setProp(design, w.id, k, v))}
        />
        {#if k === 'face' && faceGuide(w.props)}
          {const [guide, precision] = $derived(faceGuide(w.props)!)}
          <div class="guide">
            <p class="ui-hint">{guide}</p>
            <p class="ui-hint"><strong>Reads {precision.toLowerCase()}.</strong>{w.props.peek === 'off' ? '' : ' Tap the clock, or press OK, to see the time in digits for a moment.'}</p>
          </div>
        {/if}
      {:else}
        <Field
          name={k}
          {def}
          doc={docFor(w.type, k)}
          value={w.props[k]}
          {tz}
          allowClock={w.type === 'date'}
          autofocus={focusZone && (def.kind === 'zone' || def.kind === 'location' || k === 'url')}
          placeholder={k === 'label' ? labelPlaceholder : k === 'url' ? 'https://…/basic.ics' : ''}
          tokens={k === 'text' ? tokens : undefined}
          swatches={SWATCHES.fg}
          onchange={(v) => {
            let next = setProp(design, w.id, k, v);
            // Your calendars keep their addresses with the account: drop the one in the link.
            if (w.type === 'events' && k === 'from' && v === 'account') next = setProp(next, w.id, 'url', '');
            apply(next, def.kind === 'text' || def.kind === 'number' ? `${w.id}:${k}` : undefined);
          }}
        />
      {/if}
    {/each}
  </section>
{:else}
  <section class="ui-section">
    <p class="ui-hint">The Air:Clock wordmark. It links to airclock.net, except in kiosk mode.</p>
  </section>
{/if}

{#if style.length}
  <section class="ui-section fields">
    <button class="disclose" aria-expanded={showStyle} onclick={() => (showStyle = !showStyle)}>
      <span>Style</span>
      {#if styled}<span class="count">{styled} set</span>{/if}
      <Icon name={showStyle ? 'down' : 'chevron'} size={16} />
    </button>
    {#if showStyle}
      {#each style as [k, def] (k)}
        <Field
          name={k}
          {def}
          doc={docFor(w.type, k)}
          value={w.props[k]}
          swatches={SWATCHES.fg}
          onchange={(v) => apply(setProp(design, w.id, k, v), def.kind === 'number' ? `${w.id}:${k}` : undefined)}
        />
      {/each}
    {/if}
  </section>
{/if}

{#if more.length}
  <section class="ui-section fields">
    <button class="disclose" aria-expanded={showMore} onclick={() => (showMore = !showMore)}>
      <span>More options</span>
      <span class="count">{more.length}</span>
      <Icon name={showMore ? 'down' : 'chevron'} size={16} />
    </button>
    {#if showMore}
      {#each more as [k, def] (k)}
        <Field
          name={k}
          {def}
          doc={docFor(w.type, k)}
          value={w.props[k]}
          {tz}
          placeholder={k === 'label' ? labelPlaceholder : ''}
          onchange={(v) => apply(setProp(design, w.id, k, v), def.kind === 'text' || def.kind === 'number' ? `${w.id}:${k}` : undefined)}
        />
      {/each}
    {/if}
  </section>
{/if}

<style>
  .guide { display: grid; gap: 6px; margin: -2px 0 4px; }
  .guide p { margin: 0; }
  .guide strong { color: var(--ui-fg); font-weight: 550; }
  .head {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 8px 8px 8px 6px;
    background: var(--ui-bg);
    border-bottom: 1px solid var(--ui-line);
  }
  h2 { flex: 1; margin: 0 0 0 4px; font-size: 15px; font-weight: 650; }
  .place { display: grid; grid-template-columns: auto 1fr; gap: 16px; align-items: start; }
  .free { display: grid; gap: 8px; }
  .aligns { display: flex; flex-wrap: wrap; gap: 6px; }
  .aligns .ui-btn { padding: 5px 10px; font-size: 12.5px; }
  .map { display: grid; gap: 6px; }
  .size .ui-hint { margin: 2px 0 0; }
  .fields { display: grid; gap: 6px; }
  .disclose {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 4px 0;
    border: 0;
    background: none;
    cursor: pointer;
    color: var(--ui-muted);
    font-weight: 550;
  }
  .disclose span:first-child { flex: 1; text-align: left; }
  .count {
    font-size: 11px;
    padding: 1px 7px;
    border-radius: 99px;
    background: var(--ui-hover);
  }
</style>
