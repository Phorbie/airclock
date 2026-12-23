<!--
  Pick a place by typing: bundled cities answer at once, airclock.net's list of
  towns (from GeoNames) adds the rest of the world a moment later. The chosen name is kept, so
  Mumbai stays Mumbai, not "Kolkata time".
-->
<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '../Icon.svelte';
  import { loadPlaces, merge, searchLocal, searchOnline, type Hit } from '../places';
  import { fmt, localZone, offsetMinutes, offsetLabel } from '../../lib/time';
  import { zoneCity } from '../../lib/cities';
  import type { Place } from '../../lib/schema';

  type Special = 'local' | 'clock' | 'auto';
  let {
    value,
    kind,
    label,
    onchange,
    allowClock = false,
    autofocus = false,
  }: {
    value: unknown;
    kind: 'zone' | 'location';
    label: string;
    onchange: (v: Special | Place) => void;
    allowClock?: boolean;
    autofocus?: boolean;
  } = $props();

  const specials: { value: Special; name: string; detail: string }[] = $derived(
    kind === 'location'
      ? [{ value: 'auto', name: 'My location', detail: 'Asks this browser where it is' }]
      : [
          { value: 'local', name: 'Local time', detail: `This device’s zone, now ${zoneCity(localZone())}` },
          ...(allowClock ? [{ value: 'clock' as const, name: 'Same as the first clock', detail: 'Follows the first clock’s zone' }] : []),
        ],
  );

  const POPULAR = ['New York', 'London', 'Tokyo', 'Paris', 'Sydney', 'Los Angeles', 'Singapore', 'Dubai', 'Mumbai', 'São Paulo'];

  let open = $state(false);
  let query = $state('');
  let local = $state<Hit[]>([]);
  let online = $state<Hit[]>([]);
  let popular = $state<Hit[]>([]);
  let status = $state<'idle' | 'loading' | 'failed'>('idle');
  let active = $state(0);
  let input = $state<HTMLInputElement>();
  let root = $state<HTMLDivElement>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ctrl: AbortController | undefined;
  const listId = 'cs' + Math.random().toString(36).slice(2, 8);

  const results = $derived(query.trim() ? merge(local, online, 10) : popular);
  type Item = { key: string; name: string; detail: string; pick: Special | Place; tz?: string };
  const items: Item[] = $derived([
    ...(query.trim() ? [] : specials.map((s) => ({ key: 's:' + s.value, name: s.name, detail: s.detail, pick: s.value }))),
    ...results.map((h) => ({ key: h.key, name: h.name, detail: h.detail, pick: h.place, tz: h.place.tz })),
  ]);

  const current = $derived.by(() => {
    if (value === 'local') return { name: 'Local time', detail: zoneCity(localZone()) };
    if (value === 'clock') return { name: 'Same as the first clock', detail: '' };
    if (value === 'auto') return { name: 'My location', detail: 'From this browser' };
    const p = (value ?? {}) as Place;
    return {
      name: p.name ?? (p.tz ? zoneCity(p.tz) : `${p.lat}, ${p.lon}`),
      detail: p.tz ?? (p.lat !== undefined ? `${p.lat}, ${p.lon}` : ''),
    };
  });

  function timeIn(tz: string | undefined): string {
    if (!tz) return '';
    try {
      const now = new Date();
      return `${fmt(undefined, { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(now)} · ${offsetLabel(offsetMinutes(now, tz))}`;
    } catch {
      return '';
    }
  }

  async function show() {
    open = true;
    query = '';
    active = 0;
    await tick();
    input?.focus();
    await loadPlaces();
    popular = POPULAR.map((n) => searchLocal(n, 1)[0]).filter(Boolean);
    if (query) local = searchLocal(query, 8);
  }

  function hide() {
    open = false;
    clearTimeout(timer);
    ctrl?.abort();
  }

  function type(q: string) {
    query = q;
    active = 0;
    local = searchLocal(q, 8);
    online = [];
    clearTimeout(timer);
    ctrl?.abort();
    if (q.trim().length < 2) {
      status = 'idle';
      return;
    }
    status = 'loading';
    timer = setTimeout(async () => {
      ctrl = new AbortController();
      try {
        online = await searchOnline(q, ctrl.signal);
        status = 'idle';
      } catch (e) {
        if ((e as Error).name !== 'AbortError') status = 'failed';
      }
    }, 280);
  }

  function pick(item: Item) {
    onchange(item.pick);
    hide();
  }

  function key(e: KeyboardEvent) {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && open && items.length) {
      e.preventDefault();
      const n = items.length;
      if (n) active = (active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[active]) pick(items[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      hide();
    }
  }

  $effect(() => {
    if (autofocus) void show();
  });
</script>

<div
  class="city"
  bind:this={root}
  onfocusout={() => {
    // The "Change" button vanishes as the box opens, which also fires focusout: look again once focus settles.
    setTimeout(() => {
      if (open && !root?.contains(document.activeElement)) hide();
    }, 0);
  }}
>
  <div class="ui-label">{label}</div>
  {#if !open}
    <button type="button" class="current" onclick={show} aria-label="{label}: {current.name}. Change">
      <Icon name={kind === 'location' ? 'pin' : 'clock'} size={16} />
      <span class="name">{current.name}</span>
      <span class="detail">{current.detail}</span>
      <span class="change">Change</span>
    </button>
  {:else}
    <div class="box">
      <Icon name="search" size={16} />
      <input
        bind:this={input}
        class="q"
        type="search"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={items[active] ? listId + '-' + active : undefined}
        aria-autocomplete="list"
        autocomplete="off"
        spellcheck="false"
        placeholder={kind === 'location' ? 'Search a town or city' : 'Search a city, zone or UTC+5'}
        value={query}
        oninput={(e) => type(e.currentTarget.value)}
        onkeydown={key}
      />
    </div>
    <ul class="results" id={listId} role="listbox" aria-label="Places" onpointerdown={(e) => e.preventDefault()}>
      {#each items as item, i (item.key)}
        <!-- Keys go through the search box (aria-activedescendant); the options only take clicks. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li class={{ active: i === active }}
          id="{listId}-{i}"
          role="option"
          aria-selected={i === active}
          onclick={() => pick(item)}
          onpointermove={() => (active = i)}
        >
          <span class="name">{item.name}</span>
          <span class="detail">{item.detail}</span>
          {#if item.tz}<span class="time">{timeIn(item.tz)}</span>{/if}
        </li>
      {/each}
      {#if query.trim() && status === 'loading'}
        <li class="note" aria-live="polite">Searching more places…</li>
      {:else if query.trim() && !items.length}
        <li class="note">{status === 'failed' ? 'No match among the built-in cities, and the place search is unreachable.' : 'No place by that name.'}</li>
      {/if}
    </ul>
  {/if}
</div>

<style>
  .city { display: grid; gap: 6px; padding: 4px 0; }
  .current {
    display: grid;
    grid-template-columns: auto 1fr auto;
    grid-template-rows: auto auto;
    align-items: center;
    column-gap: 9px;
    width: 100%;
    padding: 8px 10px;
    border-radius: 9px;
    border: 1px solid var(--ui-line);
    background: var(--ui-raise);
    cursor: pointer;
    text-align: left;
    color: var(--ui-muted);
  }
  .current:hover { background: var(--ui-hover); }
  .current .name { color: var(--ui-fg); font-weight: 550; grid-column: 2; }
  .current .detail { grid-column: 2; grid-row: 2; font-size: 12px; }
  .current .change { grid-column: 3; grid-row: 1 / 3; font-size: 12px; color: var(--ui-accent); }
  .box {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    height: 38px;
    border-radius: 9px;
    background: var(--ui-raise);
    outline: 2px solid var(--ui-accent);
    color: var(--ui-muted);
  }
  .q {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: 0;
    background: none;
    color: var(--ui-fg);
    font: inherit;
    font-size: 16px; /* no zoom on focus in iOS Safari */
    outline: none;
  }
  .q::-webkit-search-cancel-button { display: none; }
  .results {
    list-style: none;
    margin: 0;
    padding: 4px;
    border-radius: 9px;
    border: 1px solid var(--ui-line);
    background: var(--ui-raise);
    max-height: 300px;
    overflow-y: auto;
  }
  li {
    display: grid;
    grid-template-columns: 1fr auto;
    column-gap: 10px;
    padding: 7px 9px;
    border-radius: 7px;
    cursor: pointer;
  }
  li.active { background: var(--ui-accent-soft); }
  li .name { font-weight: 550; }
  li .detail { grid-row: 2; color: var(--ui-muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  li .time { grid-column: 2; grid-row: 1 / 3; align-self: center; color: var(--ui-muted); font-size: 12px; font-variant-numeric: tabular-nums; text-align: right; }
  li.note { display: block; cursor: default; color: var(--ui-muted); font-size: 12px; }
</style>
