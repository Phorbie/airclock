<script lang="ts">
  import { onMount } from 'svelte';
  import Stage from './Stage.svelte';
  import { fromUrl, readsNow } from '../lib/codec';
  import { DEFAULT_DESIGN } from '../lib/default';
  import { ticker } from '../lib/ticker.svelte';
  import { toggleFullscreen } from '../lib/fullscreen';
  import { uses12h } from '../lib/time';
  import { makeWidget, validate, DISPLAY, type Design } from '../lib/schema';

  let design = $state<Design>(validate(DEFAULT_DESIGN));
  let ready = $state(readsNow(location.search, location.hash));
  // A design with scenes shows the one that applies (SceneSwitch says which).
  let sceneView = $state<Design | null>(null);
  let editScene = $state(-1);
  const shown = $derived(sceneView ?? design);
  // The editor and its button load on demand; until then the page is just the clock.
  let editing = $state(false);
  let editStart = $state<'design' | 'presets'>('design');
  let launcher = $state(false);
  // Keys that called the launcher up (a remote has no pointer to move).
  let summon = $state(0);
  let firstVisit = $state(false);
  // Alarms, sleep sounds and brightness: loaded on first touch, or at once when set.
  let bedside = $state(false);
  let night = $state(false);
  const wantLauncher = () => (launcher = true);

  function edit(start: 'design' | 'presets' = 'design') {
    editStart = start;
    editing = true;
  }

  async function load() {
    design = await fromUrl(location.search, location.hash);
    ready = true;
  }

  /** Change the design and write it back to the address bar. */
  async function update(change: (d: Design) => void) {
    const d = $state.snapshot(design) as Design;
    change(d);
    design = validate(d);
    const { toUrl } = await import('../lib/link');
    history.replaceState(null, '', location.pathname + (await toUrl(design)));
  }

  // The editor's changes: already valid. The address bar follows a moment later.
  let writeTimer: ReturnType<typeof setTimeout> | undefined;
  function setDesign(next: Design) {
    design = next;
    clearTimeout(writeTimer);
    writeTimer = setTimeout(async () => {
      const { toUrl } = await import('../lib/link');
      history.replaceState(null, '', location.pathname + (await toUrl(design)));
    }, 250);
  }

  // Theme onto the page root.
  $effect(() => {
    const root = document.documentElement;
    const t = shown.theme;
    root.dataset.theme = t.mode;
    root.dataset.font = t.font; // the stage carries Google fonts itself
    for (const [k, v] of [['--fg-c', t.fg], ['--bg-c', t.bg], ['--accent-c', t.accent]] as const) {
      if (v) root.style.setProperty(k, v);
      else root.style.removeProperty(k);
    }
    const bg = getComputedStyle(root).getPropertyValue('--paper').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bg ?? bg);
  });

  $effect(() => {
    ticker.lowPower = design.display.lowPower;
  });

  $effect(() => {
    if (!design.display.kiosk || editing) return;
    let stop: (() => void) | undefined, gone = false;
    void import('../lib/kiosk').then((k) => gone || (stop = k.startKiosk(document.documentElement)));
    return () => ((gone = true), stop?.());
  });

  const clocks = (d: Design) => d.widgets.filter((w) => w.type === 'clock');
  const step = (v: number, by: number, def: { min: number; max: number }) =>
    Math.min(def.max, Math.max(def.min, Math.round((v + by) * 100) / 100));

  function onKey(e: KeyboardEvent) {
    if (editing || e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as Element).closest('input, textarea, select, [contenteditable]')) return;
    // A remote's arrows or OK on the bare clock call up its buttons. With scenes,
    // Left and Right still change the scene.
    const bare = e.target === document.body || e.target === document.documentElement;
    const scenes = !!design.scenes?.length;
    if (bare && !night && ['ArrowUp', 'ArrowDown', 'Enter', ...(scenes ? [] : ['ArrowLeft', 'ArrowRight'])].includes(e.key)) {
      launcher = true;
      summon++;
      e.preventDefault();
      return;
    }
    switch (e.key) {
      case 'e':
      case 'E':
        edit();
        break;
      case 'f':
      case 'F':
        void toggleFullscreen();
        break;
      case 't':
        update((d) => {
          const modes = ['auto', 'dark', 'light', 'sun'] as const;
          d.theme.mode = modes[(modes.indexOf(d.theme.mode) + 1) % modes.length];
        });
        break;
      case 'h':
        update((d) => {
          const next = uses12h(String(clocks(d)[0]?.props.hours ?? 'auto')) ? '24' : '12';
          for (const c of clocks(d)) c.props.hours = next;
        });
        break;
      case 's':
        update((d) => {
          const next = !clocks(d)[0]?.props.seconds;
          for (const c of clocks(d)) c.props.seconds = next;
        });
        break;
      case 'd':
        update((d) => {
          const has = d.widgets.some((w) => w.type === 'date') || clocks(d).some((c) => c.props.date !== 'none');
          if (has) {
            d.widgets = d.widgets.filter((w) => w.type !== 'date');
            for (const c of clocks(d)) c.props.date = 'none';
          } else d.widgets.push(makeWidget('date', 'tr'));
        });
        break;
      case 'k':
        update((d) => (d.display.kiosk = !d.display.kiosk));
        break;
      case '+':
      case '=':
        update((d) => (d.display.fill = step(d.display.fill, 0.05, DISPLAY.fill)));
        break;
      case '-':
      case '_':
        update((d) => (d.display.fill = step(d.display.fill, -0.05, DISPLAY.fill)));
        break;
      case 'a':
        night = true;
        break;
      case 'p':
      case 'P':
      case '?':
        edit('presets');
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  onMount(() => {
    if (!ready) void load();
    // ?edit (the gallery's Remix links) opens the editor; it is not part of the design.
    const params = new URLSearchParams(location.search);
    if (params.has('tv')) {
      // Read by the head loader already.
      params.delete('tv');
      const rest = params.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    }
    if (params.has('edit')) {
      params.delete('edit');
      const rest = params.toString();
      history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
      edit();
    }
    try {
      bedside = !!localStorage.getItem('ac:night');
      firstVisit = !localStorage.getItem('ac:seen');
      if (firstVisit) {
        localStorage.setItem('ac:seen', '1');
        launcher = true;
      }
    } catch {}
    const onNav = () => void load();
    addEventListener('popstate', onNav);
    addEventListener('hashchange', onNav);

    // Pick up new deploys on screens that stay open for weeks (not while an alarm is set).
    let poll: ReturnType<typeof setInterval> | undefined;
    if (import.meta.env.PROD) {
      navigator.serviceWorker?.register('/sw.js').catch(() => {});
      poll = setInterval(async () => {
        try {
          const res = await fetch('/version.json', { cache: 'no-store' });
          const { build } = await res.json();
          if (build && build !== __BUILD_ID__ && !document.documentElement.dataset.keep) location.reload();
        } catch {}
      }, 30 * 60_000);
    }
    return () => {
      removeEventListener('popstate', onNav);
      removeEventListener('hashchange', onNav);
      clearInterval(poll);
    };
  });
</script>

<svelte:window onkeydown={onKey} onpointermove={wantLauncher} onpointerdown={wantLauncher} />

<main class="screen" aria-label="Clock">
  {#if ready}
    <Stage design={shown} />
  {/if}
</main>
{#if ready && !editing && (design.display.shift || design.display.dim !== 'off' || design.display.off || design.display.chime !== 'off')}
  {#await import('./Care.svelte') then { default: Care }}<Care {design} />{/await}
{/if}
{#if ready && design.scenes?.length}
  {#await import('./SceneSwitch.svelte') then { default: Switch }}
    <Switch {design} force={editing ? editScene : undefined} onview={(d) => (sceneView = d)} />
  {/await}
{/if}
{#if ready && (bedside || launcher || night)}
  {#await import('./night/Bedside.svelte') then { default: Bedside }}<Bedside design={shown} {editing} bind:open={night} />{/await}
{/if}
{#if editing}
  {#await import('../editor/Editor.svelte') then { default: Editor }}
    <Editor {design} set={setDesign} close={() => (editing = false)} start={editStart} onscene={(i) => (editScene = i)} />
  {/await}
{:else if launcher && ready && (!design.display.kiosk || summon)}
  {#await import('./Launcher.svelte') then { default: Launcher }}
    <Launcher onopen={() => edit()} onnight={() => (night = true)} first={firstVisit} {summon} />
  {/await}
{/if}

<style>
  /* The stage sizes itself from this box (container query units). The editor narrows it. */
  .screen {
    position: fixed;
    inset: 0 var(--edit-right, 0px) var(--edit-bottom, 0px) 0;
    container-type: size;
    transition: inset 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
</style>
