<!--
  Scenes: the design itself ("Main") and its other looks, each with a
  schedule. Picking one makes the rest of the inspector, and the stage, edit
  that scene.
-->
<script module lang="ts">
  // A scene just added waits for its name (see add).
  let naming = false;
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import type { Design } from '../lib/schema';
  import { ALL_DAYS, MAX_SCENES, WHEN, newScene, setScenes } from '../lib/scenes';
  import { fmt } from '../lib/time';
  import { weekStartOf } from '../lib/days';
  import { docFor } from '../lib/docs';
  import Field from './controls/Field.svelte';
  import Segmented from './controls/Segmented.svelte';
  import Toggle from './controls/Toggle.svelte';
  import Icon from './Icon.svelte';

  let {
    design,
    view,
    scene,
    onpick,
    apply,
  }: {
    design: Design;
    view: Design;
    scene: number;
    onpick: (i: number) => void;
    apply: (next: Design, key?: string) => void;
  } = $props();

  const scenes = $derived(design.scenes ?? []);
  const s = $derived(scenes[scene]);
  let nameInput = $state<HTMLInputElement>();

  function change(i: number, edit: (sc: NonNullable<Design['scenes']>[number]) => void, key?: string) {
    const list = structuredClone($state.snapshot(scenes)) as NonNullable<Design['scenes']>;
    edit(list[i]);
    apply(setScenes($state.snapshot(design) as Design, list), key);
  }

  async function add(copyOf: Design = view, name?: string) {
    const d = $state.snapshot(design) as Design;
    const next = setScenes(d, [...(d.scenes ?? []), newScene(d, copyOf, name)]);
    naming = true;
    apply(next);
    onpick((next.scenes?.length ?? 1) - 1);
    await tick();
    if (naming && nameInput) {
      naming = false;
      nameInput.select();
    }
  }
  // The first scene moves the bar to the top of the panel, where it is drawn anew.
  $effect(() => {
    if (naming && nameInput) {
      naming = false;
      nameInput.focus({ preventScroll: true });
      nameInput.select();
      nameInput.scrollIntoView({ block: 'nearest' });
    }
  });

  function remove() {
    const d = $state.snapshot(design) as Design;
    const list = (d.scenes ?? []).filter((_, i) => i !== scene);
    onpick(-1);
    apply(setScenes(d, list));
  }

  // Weekday initials, Monday first or Sunday first as the browser's language has it.
  const first = weekStartOf('auto');
  const WEEK = Array.from({ length: 7 }, (_, k) => {
    const day = (k + first) % 7;
    return {
      day,
      short: fmt(undefined, { weekday: 'narrow', timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + day)),
      long: fmt(undefined, { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + day)),
    };
  });
  const WEEKDAYS = 0b0111110;
  const WEEKEND = 0b1000001;
</script>

<section class="ui-section scenes">
  <h3 class="ui-title">Scenes</h3>
  <div class="chips">
    {#if scenes.length}
      <div class="chips" role="tablist" aria-label="Scenes">
        <button role="tab" class="chip" aria-selected={scene < 0} onclick={() => onpick(-1)}>Main</button>
        {#each scenes as sc, i (i)}
          <button role="tab" class="chip" aria-selected={scene === i} onclick={() => onpick(i)}>
            <Icon name="scene" size={14} />{sc.name}
          </button>
        {/each}
      </div>
    {/if}
    {#if scenes.length < MAX_SCENES}
      <button class="chip add" onclick={() => add()} aria-label="Add a scene" title="Add a scene: a copy of this look with its own schedule">
        <Icon name="plus" size={14} />{scenes.length ? '' : 'Add a scene'}
      </button>
    {/if}
  </div>

  {#if !s}
    <p class="ui-hint note">
      {#if scenes.length}
        Main shows whenever no scene's schedule applies. A scene's colors, layout and widgets are its own; screen settings are shared.
      {:else}
        Another look in the same link: dim and red at night, a calendar on weekends, something else in portrait.
      {/if}
    </p>
  {:else}
    <div class="field">
      <label class="ui-label" for="scene-name">Name</label>
      <input
        id="scene-name"
        class="ui-input"
        maxlength="30"
        value={s.name}
        bind:this={nameInput}
        onchange={(e) => change(scene, (sc) => (sc.name = e.currentTarget.value.trim() || sc.name))}
      />
    </div>
    <Toggle
      label={WHEN.auto.label}
      doc={docFor('scene', 'auto')}
      checked={s.when.auto}
      onchange={(v) => change(scene, (sc) => (sc.when.auto = v))}
    />
    {#if s.when.auto}
      <div class="times">
        <Field name="from" def={WHEN.from} value={s.when.from} onchange={(v) => change(scene, (sc) => (sc.when.from = String(v)))} />
        <Field name="to" def={WHEN.to} value={s.when.to} onchange={(v) => change(scene, (sc) => (sc.when.to = String(v)))} />
      </div>
      <p class="ui-hint">
        {s.when.from && s.when.to && s.when.from !== s.when.to ? 'A window that ends before it starts runs overnight.' : 'Set both times for a time window; leave them empty for all day.'}
      </p>
      <div class="ui-label sub">Days</div>
      <div class="days" role="group" aria-label="Days">
        {#each WEEK as d (d.day)}
          <button
            class="day"
            aria-pressed={!!((s.when.days >> d.day) & 1)}
            aria-label={d.long}
            title={d.long}
            onclick={() => change(scene, (sc) => (sc.when.days ^= 1 << d.day))}>{d.short}</button
          >
        {/each}
        <span class="presets">
          <button class="ui-btn ghost small" onclick={() => change(scene, (sc) => (sc.when.days = WEEKDAYS))}>Weekdays</button>
          <button class="ui-btn ghost small" onclick={() => change(scene, (sc) => (sc.when.days = WEEKEND))}>Weekend</button>
          <button class="ui-btn ghost small" onclick={() => change(scene, (sc) => (sc.when.days = ALL_DAYS))}>Every day</button>
        </span>
      </div>
      <div class="ui-label sub">Sun</div>
      <Segmented
        label="Sun"
        value={s.when.sun}
        options={[
          { value: 'any', label: 'Any time' },
          { value: 'day', label: 'Daytime' },
          { value: 'night', label: 'Night' },
        ]}
        onchange={(v) => change(scene, (sc) => (sc.when.sun = v as typeof sc.when.sun))}
      />
      <div class="ui-label sub">Screen</div>
      <Segmented
        label="Screen"
        value={s.when.orient}
        options={[
          { value: 'any', label: 'Any' },
          { value: 'portrait', label: 'Portrait' },
          { value: 'landscape', label: 'Landscape' },
        ]}
        onchange={(v) => change(scene, (sc) => (sc.when.orient = v as typeof sc.when.orient))}
      />
    {/if}
    <div class="actions">
      {#if scenes.length < MAX_SCENES}
        <button class="ui-btn" onclick={() => add(view, `${s.name} copy`.slice(0, 30))}><Icon name="duplicate" size={16} />Duplicate</button>
      {/if}
      <button class="ui-btn danger" onclick={remove}><Icon name="trash" size={16} />Delete scene</button>
    </div>
    <p class="ui-hint note">The first scene whose schedule applies is shown; Main shows when none does. Everything below edits {s.name}.</p>
  {/if}
</section>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip {
    height: 30px;
    padding: 0 11px;
    border-radius: 999px;
    border: 1px solid var(--ui-line);
    background: var(--ui-raise);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chip:hover { background: var(--ui-hover); }
  .chip[aria-selected='true'] { background: var(--ui-accent-soft); border-color: var(--ui-accent); color: var(--ui-fg); font-weight: 550; }
  .chip.add { color: var(--ui-muted); border-style: dashed; }
  .note { margin: 10px 0 0; line-height: 1.45; }
  .field { display: grid; gap: 6px; padding: 10px 0 4px; }
  .times { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .sub { margin: 10px 0 6px; font-size: 13px; }
  .days { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
  .day {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 1px solid var(--ui-line);
    background: var(--ui-raise);
    cursor: pointer;
    font-size: 12px;
    font-weight: 600;
    color: var(--ui-muted);
  }
  .day[aria-pressed='true'] { background: var(--ui-accent-fill); border-color: transparent; color: var(--ui-accent-fg); }
  .presets { display: inline-flex; flex-wrap: wrap; margin-left: 4px; }
  .small { height: 28px; padding: 0 8px; font-size: 12px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
</style>
