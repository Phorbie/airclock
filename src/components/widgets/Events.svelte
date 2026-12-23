<!--
  What's next on a calendar: the coming events from its .ics address, or from
  your calendars (the signed-in account's), grouped by day, with what's under way now marked. Refreshes every 15 minutes and keeps the
  last list for a reload or an outage (lib/events). Until an address is set it
  shows sample events and says where to add one.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { fmt, parts, zoneTz } from '../../lib/time';
  import { cached, load, LoadError, MINE, REFRESH, sample, upcoming, type CalEvent, type Feed } from '../../lib/events';
  import type { Zone } from '../../lib/schema';
  import type { EventsProps } from '../../lib/schema-more';
  const ticker = useTicker();

  let { p, id, firstZone, edge }: { p: EventsProps; id: string; firstZone: Zone; edge: boolean } = $props();

  onMount(() => ticker.use());

  const tz = $derived(zoneTz(p.zone === 'clock' ? firstZone : p.zone) ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const mine = $derived(p.from === 'account');
  const url = $derived(mine ? MINE : p.url.trim());
  let signedOut = $state(false);
  // Once a minute is plenty for a list of events.
  const minute = $derived(Math.floor(ticker.now / 60_000) * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dayOf = (ms: number) => {
    const t = parts(new Date(ms), tz);
    return `${t.y}-${pad(t.mo)}-${pad(t.d)}`;
  };
  const today = $derived(dayOf(minute));

  let feed = $state<Feed | null>(null);
  let error = $state('');

  $effect(() => {
    const u = url, zone = tz, days = p.days;
    error = '';
    signedOut = false;
    if (!u) {
      feed = null;
      return;
    }
    // A local copy: reading `feed` here would make this effect rerun on every load.
    const kept = cached(u, zone, days);
    feed = kept;
    let gone = false;
    const go = () =>
      load(u, zone, days).then(
        (f) => gone || ((feed = f), (error = '')),
        (e: Error) => {
          if (gone) return;
          error = e.message;
          // Signed out: stop showing the account's events on this screen.
          if (e instanceof LoadError && e.signedOut) (feed = null), (signedOut = true);
        },
      );
    // A list fresh from the cache waits out its 15 minutes; a new address waits for typing to stop.
    const age = kept ? Date.now() - kept.at : Infinity;
    let timer = setTimeout(function tick() {
      void go();
      timer = setTimeout(tick, REFRESH);
    }, age < REFRESH ? REFRESH - age : 700);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  });

  const shown = $derived(url ? feed : sample(minute, today));
  const list = $derived.by(() => {
    if (!shown) return [];
    const rows = upcoming(shown.events, minute, today).map((e) => ({
      e,
      day: e.allDay ? (e.start < today ? today : e.start) : dayOf(Math.max(e.start, minute)),
      now: e.allDay ? e.start <= today : e.start <= minute,
    }));
    // By day; in a day, all-day events first, then by time.
    const at = (e: CalEvent) => (e.allDay ? 0 : e.start);
    rows.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : at(a.e) - at(b.e)));
    return rows.slice(0, p.count);
  });

  // Day names in the browser's language: Today, Tomorrow, a weekday this week, a date after.
  const rtf = typeof Intl.RelativeTimeFormat === 'function' ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }) : null;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  function dayLabel(day: string): string {
    const [y, m, d] = day.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    const ahead = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
    if (ahead < 2) return rtf ? cap(rtf.format(ahead, 'day')) : ahead ? 'Tomorrow' : 'Today';
    const at = new Date(Date.UTC(y, m - 1, d, 12));
    return fmt(undefined, ahead < 7 ? { weekday: 'long', timeZone: 'UTC' } : { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(at);
  }
  const clock = (ms: number) => fmt(undefined, { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(ms);
  function timeLabel(e: CalEvent, now: boolean): string {
    if (e.allDay) {
      const [y, m, d] = e.end.split('-').map(Number);
      const last = new Date(Date.UTC(y, m - 1, d - 1, 12)).toISOString().slice(0, 10);
      return now && last > today ? `Until ${dayLabel(last)}` : 'All day';
    }
    if (now) return e.end > e.start ? `Now, until ${clock(e.end)}` : 'Now';
    return clock(e.start);
  }

  const place = () => dispatchEvent(new CustomEvent('ac:place', { detail: id }));
</script>

<div class={['events', { edge }]}>
  {#if p.heading && shown?.name}<div class="name">{shown.name}</div>{/if}
  {#if list.length}
    <ol>
      {#each list as row, i (i)}
        <li class={{ now: row.now }}>
          <span class="day">{i && list[i - 1].day === row.day ? '' : dayLabel(row.day)}</span>
          <span class="time">{timeLabel(row.e, row.now)}</span>
          <span class="what">
            <span class="title">{row.e.title}</span>
            {#if p.place && row.e.location}<span class="where">{row.e.location}</span>{/if}
          </span>
        </li>
      {/each}
    </ol>
  {:else if shown}
    <p class="none">Nothing in the next {p.days === 1 ? 'day' : `${p.days} days`}</p>
  {:else if !error}
    <p class="none">Loading the calendar…</p>
  {/if}
  {#if !url}
    <button class="note" onclick={place}>Sample events. Add your calendar’s address</button>
  {:else if signedOut}
    <a class="note" href="/account">{error}</a>
  {:else if error && !feed}
    <p class="note">{mine ? error : `Couldn’t load the calendar: ${error}`}</p>
  {/if}
</div>

<style>
  .events { font-size: 0.17em; line-height: 1.25; text-align: left; display: grid; gap: 0.7em; max-width: 100%; }
  .events.edge { font-size: 0.8em; }
  .name { font-weight: 600; letter-spacing: 0.02em; color: var(--muted); font-size: 0.8em; text-transform: uppercase; }
  ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: auto auto minmax(0, 1fr); gap: 0.45em 0.9em; }
  li { display: contents; }
  .day { font-weight: 600; white-space: nowrap; }
  .time { color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
  .what { display: grid; min-width: 0; }
  .title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .where { color: var(--muted); font-size: 0.8em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .now .time, .now .title { color: var(--accent-c, var(--ink)); }
  .now .time { font-weight: 600; }
  .none { margin: 0; color: var(--muted); }
  .note {
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    font-size: 0.75em;
    color: var(--muted);
    text-align: left;
    cursor: pointer;
  }
  button.note, a.note { text-decoration: underline; text-underline-offset: 0.2em; }
</style>
