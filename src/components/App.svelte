<script lang="ts">
  import { onMount } from 'svelte';
  import Stage from './Stage.svelte';
  import { fromUrl, readsNow } from '../lib/codec';
  import { DEFAULT_DESIGN } from '../lib/default';
  import { ticker } from '../lib/ticker.svelte';
  import { validate, type Design } from '../lib/schema';

  let design = $state<Design>(validate(DEFAULT_DESIGN));
  let ready = $state(readsNow(location.search, location.hash));
  // A design with scenes shows the one that applies (SceneSwitch says which).
  let sceneView = $state<Design | null>(null);
  let editScene = $state(-1);
  const shown = $derived(sceneView ?? design);
  // The editor and its button load on demand; until then the page is just the clock.
  let editing = $state(false);
  let editStart = $state<'design' | 'presets'>('design');
  let editPick = $state<string | undefined>();
  let launcher = $state(false);
  // Keys that called the launcher up (a remote has no pointer to move).
  let summon = $state(0);
  let firstVisit = $state(false);
  // The start screen: a first visit to the plain address, until a choice is made.
  let start = $state(false);
  let help = $state(false);
  // Keep this screen on: a setting of this device (lib/awake), not of the design.
  let awake = $state(false);
  // Alarms, sleep sounds and brightness: loaded on first touch, or at once when set.
  let bedside = $state(false);
  let night = $state(false);
  // Pairing (components/pair): this is the phone editing a screen (?remote=CODE,
  // or ?screen=CODE for one in My screens), or a screen that phones edit.
  // 0: neither, 1: paired, 2: and its sheet opens.
  const remote = /[?&](remote|screen)=/.test(location.search);
  let pair = $state(remote ? 1 : 0);
  const wantLauncher = () => (launcher = true);
  const openPair = () => dispatchEvent(new Event('ac:pair'));
  const onPair = () => (pair ||= 2);

  function edit(from: 'design' | 'presets' = 'design', pick?: string) {
    editStart = from;
    editPick = pick;
    editing = true;
  }

  /** Close the start screen for good, then do what was picked. */
  function started(then: () => void) {
    start = false;
    try {
      localStorage.setItem('ac:seen', '1');
    } catch {}
    then();
  }
  async function keepAwake(on: boolean) {
    awake = on;
    (await import('../lib/awake')).setAwake(on);
  }

  async function load() {
    design = await fromUrl(location.search, location.hash);
    ready = true;
  }

  // The editor's changes: already valid. The address bar follows a moment later.
  let writeTimer: ReturnType<typeof setTimeout> | undefined;
  function setDesign(next: Design) {
    design = next;
    clearTimeout(writeTimer);
    // The phone editing a screen keeps ?remote= (or ?screen=) in its address.
    if (remote) return;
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
    if (!awake) return;
    let stop: (() => void) | undefined, gone = false;
    void import('../lib/awake').then((a) => gone || (stop = a.holdAwake()));
    return () => ((gone = true), stop?.());
  });

  $effect(() => {
    if (!design.display.kiosk || editing || remote) return;
    let stop: (() => void) | undefined, gone = false;
    void import('../lib/kiosk').then((k) => gone || (stop = k.startKiosk(document.documentElement)));
    return () => ((gone = true), stop?.());
  });

  function onKey(e: KeyboardEvent) {
    if (editing || start || help || e.metaKey || e.ctrlKey || e.altKey) return;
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
    // T, H, S, D, K, + and − change the design (lib/keys, loaded on first use).
    if ('thsdk+=-_'.includes(e.key)) {
      const key = e.key;
      void import('../lib/keys').then((k) => {
        const d = $state.snapshot(design) as Design;
        k.changeFor(key, d);
        setDesign(validate(d));
      });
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
        void import('../lib/fullscreen').then((f) => f.toggleFullscreen());
        break;
      case 'a':
        night = true;
        break;
      case 'p':
      case 'P':
        edit('presets');
        break;
      case '?':
        help = true;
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
    const plain = !location.hash && [...params.keys()].every((k) => k === 'tv' || k === 'app');
    if (params.has('tv') || params.has('app')) {
      // Read by the head loader already.
      params.delete('tv');
      params.delete('app');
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
      if (localStorage.getItem('ac:pair')) pair ||= 1;
      bedside = !remote && !!localStorage.getItem('ac:night');
      awake = localStorage.getItem('ac:awake') === '1';
      firstVisit = !localStorage.getItem('ac:seen');
      // A shared link opens straight to its design; the start screen waits for a plain visit.
      if (firstVisit && plain) start = true;
      else if (firstVisit) {
        localStorage.setItem('ac:seen', '1');
        launcher = true;
      }
    } catch {}
    // An app's Back closes what is open first (lib/spatial.ts).
    if (document.documentElement.dataset.app) void import('../lib/spatial').then((s) => s.exposeBack());
    const onNav = () => void load();
    const onPlace = (e: Event) => edit('design', (e as CustomEvent<string | undefined>).detail);
    addEventListener('ac:place', onPlace);
    addEventListener('ac:pair', onPair);
    addEventListener('popstate', onNav);
    addEventListener('hashchange', onNav);

    // The offline cache, new deploys on screens that stay open for weeks, and
    // counting open screens (no cookies, no ID: lib/count.ts).
    let stopUpdates: (() => void) | undefined;
    let stopCount: (() => void) | undefined;
    if (import.meta.env.PROD) {
      void import('../lib/updates').then((u) => (stopUpdates = u.watchUpdates()));
      void import('../lib/count').then((c) => (stopCount = c.countScreen(remote)));
    }
    return () => {
      removeEventListener('ac:place', onPlace);
      removeEventListener('ac:pair', onPair);
      removeEventListener('popstate', onNav);
      removeEventListener('hashchange', onNav);
      stopUpdates?.();
      stopCount?.();
    };
  });
</script>

<svelte:window onkeydown={onKey} onpointermove={wantLauncher} onpointerdown={wantLauncher} />

<main class="screen" aria-label="Clock">
  {#if ready}
    <Stage design={shown} />
  {/if}
</main>
{#if ready && !editing && !remote && (design.display.shift || design.display.dim !== 'off' || design.display.off || design.display.chime !== 'off')}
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
{#if pair && ready}
  {#await import('./pair/Pair.svelte') then { default: Pair }}
    <Pair {remote} open={pair > 1} {design} apply={(d, first) => (setDesign(d), first && edit())} stop={() => (pair = 0)} />
  {/await}
{/if}
{#if help}
  {#await import('./Help.svelte') then { default: Help }}<Help onclose={() => (help = false)} />{/await}
{/if}
{#if start && ready}
  {#await import('./Start.svelte') then { default: Start }}
    <Start
      {awake}
      onawake={keepAwake}
      onpick={(d) => started(() => ((launcher = true), setDesign(validate(JSON.parse(JSON.stringify(d))))))}
      onmake={() => started(() => edit())}
      onplain={() => started(() => (launcher = true))}
      onpair={() => started(() => ((launcher = true), openPair()))}
    />
  {/await}
{:else if editing}
  {#await import('../editor/Editor.svelte') then { default: Editor }}
    <Editor {design} set={setDesign} close={() => (editing = false)} start={editStart} pick={editPick} onscene={(i) => (editScene = i)} />
  {/await}
{:else if launcher && ready && (!design.display.kiosk || summon)}
  {#await import('./Launcher.svelte') then { default: Launcher }}
    <Launcher onopen={() => edit()} onnight={() => (night = true)} first={firstVisit} {summon} {awake} onawake={design.display.kiosk ? undefined : keepAwake} paired={!!pair} onpair={remote ? undefined : openPair} kiosk={design.display.kiosk} />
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
