<!--
  The editor. Loaded only when someone edits, so the clock itself stays
  small. The clock keeps running, live, in the space beside the panel (on a
  phone: above the sheet); every change shows at once and is one undo step.
  With keys or a TV remote the arrows move between the panel's controls
  (lib/spatial), and move a widget only when it was picked on the clock.
-->
<script lang="ts">
  import './editor.css';
  import { onMount, tick } from 'svelte';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import {
    History,
    addWidget,
    duplicateWidget,
    find,
    moveWidget,
    isFree,
    nudge,
    grow,
    setBox,
    neighbour,
    removeWidget,
    resize,
    setDisplay,
    sizeOf,
  } from '../lib/edit';
  import { freshName, listSaved, onSavedChange, saveDesign, syncSaved, syncedAccount, type Saved } from '../lib/saved';
  import { sameDesign, type Design, type WidgetType } from '../lib/schema';
  // Every widget type, whatever the design on screen uses, and scenes.
  import '../lib/schema-more';
  import '../lib/schema-faces';
  import '../lib/schema-ui';
  import { sceneView, withScene } from '../lib/scenes';
  import ScenesBar from './ScenesBar.svelte';
  import DesignPane from './DesignPane.svelte';
  import WidgetPane from './WidgetPane.svelte';
  import Overlay from './Overlay.svelte';
  import FreeOverlay from './FreeOverlay.svelte';
  import Icon from './Icon.svelte';
  import { first, go, installArrows } from '../lib/spatial';

  let {
    design,
    set,
    close,
    start = 'design',
    pick,
    onscene,
  }: {
    design: Design;
    set: (next: Design) => void;
    close: () => void;
    start?: 'design' | 'presets';
    /** A widget to open with its place field focused (the weather's "Set one"). */
    pick?: string;
    /** Which scene is being edited (-1: the design itself), so the page shows it. */
    onscene?: (i: number) => void;
  } = $props();

  // The scene being edited. Every pane and the overlay work on how it looks; changes go back into the design.
  let scene = $state(-1);
  const look = $derived(scene >= 0 && design.scenes?.[scene] ? sceneView(design, scene) : design);
  $effect(() => {
    if (scene >= (design.scenes?.length ?? 0)) scene = -1;
  });
  $effect(() => onscene?.(scene));
  function pickScene(i: number) {
    scene = i;
    selected = null;
  }

  const steps = new History();
  let version = $state(0);
  // `version` changes with every step, so these re-read the history.
  const canUndo = $derived.by(() => version >= 0 && steps.canUndo);
  const canRedo = $derived.by(() => version >= 0 && steps.canRedo);

  let selected = $state<string | null>(null);
  let focusZone = $state(false);
  // Picked on the clock itself, so the arrows move it between slots.
  let movable = $state(false);
  let view = $state<'none' | 'share' | 'devices' | 'help'>('none');
  let saved = $state<Saved[]>(listSaved());
  // Signed in: Your designs come from the account too, and follow it.
  let inAccount = $state(!!syncedAccount());
  $effect(() => {
    void syncSaved();
    return onSavedChange(() => {
      saved = listSaved();
      inAccount = !!syncedAccount();
    });
  });
  // Save beside Share: one tap keeps the design under Your designs (a name can be set in Share).
  const isSaved = $derived(saved.some((s) => sameDesign(s.design, design)));
  function save() {
    if (isSaved) return;
    const s = saveDesign(freshName(), $state.snapshot(design) as Design);
    saved = listSaved();
    announce = `Saved as ${s.name}. It is first under Start from.`;
  }
  let keyboard = $state(matchMedia('(hover: hover) and (pointer: fine)').matches);
  let wide = $state(matchMedia('(min-width: 760px)').matches);
  let full = $state(false);
  let panel = $state<HTMLElement>();
  let body = $state<HTMLElement>();
  let announce = $state('');

  const w = $derived(find(look, selected));

  /** Every change goes through here: one undo step, or merged into the last when `key` repeats quickly. */
  function apply(next: Design, key?: string) {
    if (next === look) return;
    commit(scene >= 0 ? withScene(design, scene, next) : next, key);
  }

  /** A change to the whole design (its scenes), not to the scene on show. */
  function commit(next: Design, key?: string) {
    if (next === design) return;
    steps.record($state.snapshot(design) as Design, key);
    version++;
    set(next);
  }

  function undo() {
    const prev = steps.undo($state.snapshot(design) as Design);
    if (!prev) return;
    set(prev);
    version++;
    announce = 'Undone';
  }

  function redo() {
    const next = steps.redo($state.snapshot(design) as Design);
    if (!next) return;
    set(next);
    version++;
    announce = 'Redone';
  }

  function select(id: string | null, zone = false, pointer = false) {
    const was = selected;
    selected = id;
    focusZone = zone;
    movable = pointer;
    // The control that had focus may be gone (the list turned into the widget's
    // pane, or back): keep focus in the panel, for keys and remotes, on the
    // widget's own row when coming back to the list.
    if (!pointer)
      void tick().then(() => {
        const at = document.activeElement;
        if (!body || (at && at !== document.body)) return;
        const row = !id && was ? body.querySelector<HTMLElement>(`[data-row="${CSS.escape(was)}"]`) : null;
        const f = row ?? first(body);
        if (f) go(f);
      });
  }

  function add(type: WidgetType) {
    const r = addWidget(look, type);
    apply(r.design);
    // A new clock asks for its city straight away.
    select(r.id, type === 'clock' || type === 'weather');
  }

  function duplicate() {
    if (!w) return;
    const r = duplicateWidget(look, w.id);
    apply(r.design);
    select(r.id, w.type === 'clock');
    announce = 'Duplicated';
  }

  function remove() {
    if (!w) return;
    apply(removeWidget(look, w.id));
    select(null);
    announce = 'Deleted. Ctrl+Z brings it back.';
  }

  const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Tab') keyboard = true;
    const typing = (e.target as Element | null)?.closest?.('input:not([type=range]), textarea, select, [contenteditable]');
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    if (view !== 'none') return; // the sheet handles its own keys
    if (mod && k === 'z' && !typing) {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && k === 'y' && !typing) {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && k === 'd') {
      e.preventDefault();
      duplicate();
      return;
    }
    if (typing || mod || e.altKey) {
      if (e.key === 'Escape' && typing) (typing as HTMLElement).blur();
      return;
    }
    switch (e.key) {
      case 'Escape':
        if (selected) select(null);
        else close();
        break;
      case 'e':
      case 'E':
        close();
        break;
      case '?':
        view = 'help';
        break;
      case 'Delete':
      case 'Backspace':
        if (!w) return;
        remove();
        break;
      case '+':
      case '=':
      case '-':
      case '_': {
        const up = e.key === '+' || e.key === '=';
        if (w && isFree(look)) apply(grow(look, w.id, up ? 1 : -1));
        else if (w) {
          const s = sizeOf(look, w.id);
          apply(resize(look, w.id, s.value * (up ? 1.08 : 1 / 1.08)), 'key-size:' + w.id);
        } else apply(setDisplay(look, 'fill', look.display.fill + (up ? 0.05 : -0.05)), 'fill');
        break;
      }
      default: {
        // On a control, the arrows belong to lib/spatial.
        const at = document.activeElement;
        if (!ARROWS[e.key] || (at && at !== document.body)) return;
        if (w && movable && isFree(look)) {
          // A cell at a time; with Shift, the box grows or shrinks from its right and bottom edges.
          const [dx, dy] = ARROWS[e.key];
          apply(nudge(look, w.id, dx, dy, e.shiftKey), 'nudge:' + w.id);
        } else if (w && movable) {
          const [dx, dy] = ARROWS[e.key];
          const slot = neighbour(w.slot, dx, dy);
          if (slot === w.slot) return;
          apply(moveWidget(look, w.id, slot));
        } else {
          const f = body && first(body);
          if (!f) return;
          go(f);
        }
        break;
      }
    }
    e.preventDefault();
  }

  // The clock makes room for the panel: beside it on wide screens, above it on phones.
  $effect(() => {
    const root = document.documentElement.style;
    if (wide) {
      // TVs draw the panel half as large again (editor.css), for reading across a room.
      const tv = document.documentElement.classList.contains('tv');
      root.setProperty('--edit-right', tv ? '540px' : '360px');
      root.removeProperty('--edit-bottom');
    } else {
      root.setProperty('--edit-bottom', '50dvh');
      root.removeProperty('--edit-right');
    }
    return () => {
      root.removeProperty('--edit-right');
      root.removeProperty('--edit-bottom');
    };
  });

  // A new selection starts at the top of the panel.
  $effect(() => {
    void selected;
    body?.scrollTo({ top: 0 });
  });

  onMount(() => {
    const mq = matchMedia('(min-width: 760px)');
    const onWide = () => (wide = mq.matches);
    mq.addEventListener('change', onWide);
    installArrows();
    if (pick && find(design, pick)) select(pick, true);
    else void tick().then(() => panel?.focus({ preventScroll: true }));
    return () => mq.removeEventListener('change', onWide);
  });

  // Loaded on first use; most edits never share.
  const ShareSheet = () => import('./ShareSheet.svelte');
  const Devices = () => import('./Devices.svelte');
</script>

<svelte:window onkeydown={onKey} />

{#if isFree(look)}
  <FreeOverlay design={look} {selected} onselect={(id) => select(id, false, true)} onbox={(id, box, key) => apply(setBox(look, id, box), key)} />
{:else}
  <Overlay
    design={look}
    {selected}
    onselect={(id) => select(id, false, true)}
    onmove={(id, slot, index) => apply(moveWidget(look, id, slot, index))}
    onresize={(id, v, key) => apply(resize(look, id, v), key)}
    sizeValue={(id) => sizeOf(look, id)}
  />
{/if}

<aside
  class={['panel', 'ed', { wide, full }]}
  aria-label="Editor"
  data-nav-scope
  tabindex="-1"
  bind:this={panel}
  transition:fly={wide ? { x: 360, duration: 260, easing: cubicOut, opacity: 1 } : { y: 400, duration: 260, easing: cubicOut, opacity: 1 }}
>
  <div class="bar">
    {#if !wide}
      <button class="grab" aria-label={full ? 'Make the editor smaller' : 'Make the editor taller'} onclick={() => (full = !full)}>
        <span></span>
      </button>
    {/if}
    <div class="bar-row">
      <button class="ui-icon" onclick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (Ctrl+Z)"><Icon name="undo" /></button>
      <button class="ui-icon" onclick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><Icon name="redo" /></button>
      <span class="spacer"></span>
      <button class="ui-icon" onclick={() => (view = 'help')} aria-label="Help" title="Help (?)"><Icon name="help" /></button>
      <button class="ui-icon" onclick={() => (view = 'devices')} aria-label="Preview on devices" title="Preview on devices">
        <Icon name="devices" />
      </button>
      <button class="ui-btn" onclick={save} aria-pressed={isSaved} title={isSaved ? 'Saved under Your designs' : inAccount ? 'Save to Your designs, in your account' : 'Save to Your designs, in this browser'}>
        <Icon name={isSaved ? 'check' : 'save'} size={16} />{isSaved ? 'Saved' : 'Save'}
      </button>
      <button class="ui-btn" onclick={() => (view = 'share')}><Icon name="share" size={16} />Share</button>
      <button class="ui-btn primary" onclick={close}>Done</button>
    </div>
  </div>
  <div class="body" bind:this={body}>
    {#if w}
      <WidgetPane
        design={look}
        {w}
        {apply}
        {focusZone}
        onback={() => select(null)}
        onremove={remove}
        onduplicate={duplicate}
      />
    {:else}
      <!-- A design with scenes needs its tabs on top (they say what the rest edits);
           without, Scenes is an advanced extra and sits lower down. -->
      {#snippet scenesBar()}<ScenesBar {design} view={look} {scene} onpick={pickScene} apply={commit} />{/snippet}
      {#if design.scenes?.length}{@render scenesBar()}{/if}
      <DesignPane
        scenes={design.scenes?.length ? undefined : scenesBar}
        design={look}
        inScene={scene >= 0}
        {apply}
        select={(id) => select(id)}
        {add}
        {saved}
        {keyboard}
        startOpen={start === 'presets'}
        onsavedchange={() => (saved = listSaved())}
      />
    {/if}
  </div>
  <div class="ui-sr" aria-live="polite">{announce}</div>
</aside>

{#if view === 'share'}
  {#await ShareSheet() then { default: Sheet }}
    <Sheet {design} onclose={() => (view = 'none')} onsaved={() => (saved = listSaved())} />
  {/await}
{:else if view === 'help'}
  {#await import('../components/Help.svelte') then { default: Help }}
    <Help onclose={() => (view = 'none')} />
  {/await}
{:else if view === 'devices'}
  {#await Devices() then { default: Strip }}
    <Strip {design} onclose={() => (view = 'none')} />
  {/await}
{/if}

<style>
  .panel {
    position: fixed;
    z-index: 30;
    display: flex;
    flex-direction: column;
    background: var(--ui-bg);
    outline: none;
    left: 0;
    right: 0;
    bottom: 0;
    height: 50dvh;
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -8px 30px rgb(0 0 0 / 0.35);
    transition: height 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .panel.full { height: 92dvh; }
  .panel.wide {
    left: auto;
    top: 0;
    width: 360px;
    height: auto;
    border-radius: 0;
    border-left: 1px solid var(--ui-line);
    box-shadow: none;
  }
  /* TVs: half as large again, for reading across a room (--edit-right follows). */
  :global(html.tv) .panel.wide { zoom: 1.5; }
  .bar {
    flex: none;
    border-bottom: 1px solid var(--ui-line);
  }
  .bar-row {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px 10px 8px 8px;
  }
  .spacer { flex: 1; }
  .grab {
    display: grid;
    place-items: center;
    width: 100%;
    height: 18px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .grab span { width: 40px; height: 4px; border-radius: 4px; background: var(--ui-line); }
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-bottom: env(safe-area-inset-bottom);
    scrollbar-width: thin;
  }
</style>
