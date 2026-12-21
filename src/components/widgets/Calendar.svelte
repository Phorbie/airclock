<!-- This month (or the next two as well), today marked, with week numbers if asked. -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { useTicker } from '../../lib/ticker.svelte';
  import { fmt, parts, zoneTz } from '../../lib/time';
  import { monthGrid, weekStartOf } from '../../lib/days';
  import type { Zone } from '../../lib/schema';
  import type { CalendarProps } from '../../lib/schema-more';
  const ticker = useTicker();

  let { p, firstZone, edge }: { p: CalendarProps; firstZone: Zone; edge: boolean } = $props();

  onMount(() => ticker.use());

  const tz = $derived(zoneTz(p.zone === 'clock' ? firstZone : p.zone));
  const today = $derived(parts(new Date(ticker.now), tz));
  const first = $derived(weekStartOf(p.weekStart));
  const months = $derived(
    Array.from({ length: p.months }, (_, i) => {
      const m0 = today.mo - 1 + i;
      const y = today.y + Math.floor(m0 / 12), mo = (m0 % 12) + 1;
      const name = fmt(undefined, { month: 'long', year: y === today.y ? undefined : 'numeric', timeZone: 'UTC' }).format(
        new Date(Date.UTC(y, mo - 1, 15)),
      );
      return { y, mo, name, weeks: monthGrid(y, mo, first) };
    }),
  );
  // Weekday initials in the browser's language, starting on the week's first day.
  const heads = $derived(
    Array.from({ length: 7 }, (_, i) =>
      fmt(undefined, { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + ((i + first) % 7)))),
    ),
  );
  const isToday = (d: { y: number; mo: number; d: number; in: boolean }) =>
    d.in && d.y === today.y && d.mo === today.mo && d.d === today.d;
</script>

<div class={['calendar', { edge, weeks: p.weeks }]}>
  {#each months as m (m.y * 12 + m.mo)}
    <div class="month">
      {#if p.heading}<div class="name">{m.name}</div>{/if}
      <div class="grid" role="grid" aria-label={m.name}>
        <div class="row heads" role="row">
          {#if p.weeks}<span class="wk" role="columnheader" aria-label="Week"></span>{/if}
          {#each heads as h, i (i)}<span role="columnheader">{h}</span>{/each}
        </div>
        {#each m.weeks as w (w.week + '-' + w.days[0].d)}
          <div class="row" role="row">
            {#if p.weeks}<span class="wk" role="rowheader">{w.week}</span>{/if}
            {#each w.days as d (d.mo * 40 + d.d)}
              <span
                role="gridcell"
                class={['day', { out: !d.in, today: isToday(d), weekend: d.wd === 0 || d.wd === 6 }]}
                aria-current={isToday(d) ? 'date' : undefined}>{d.in || p.outside ? d.d : ''}</span
              >
            {/each}
          </div>
        {/each}
      </div>
    </div>
  {/each}
</div>

<style>
  .calendar { display: flex; gap: 2.2em; font-size: 0.2em; line-height: 1; align-items: flex-start; }
  .calendar.edge { font-size: 0.85em; }
  .month { display: grid; gap: 0.7em; }
  .name { font-weight: 600; letter-spacing: 0.01em; text-align: left; }
  .grid { display: grid; gap: 0.15em; font-variant-numeric: tabular-nums; }
  .row { display: grid; grid-template-columns: repeat(7, 2.1em); }
  .weeks .row { grid-template-columns: 2em repeat(7, 2.1em); }
  .row > span { height: 1.9em; display: grid; place-items: center; border-radius: 50%; }
  .heads > span { color: var(--muted); font-size: 0.8em; height: 1.6em; }
  .wk { color: var(--faint); font-size: 0.75em; }
  .weekend { color: var(--muted); }
  .out { color: var(--faint); }
  .today {
    background: var(--accent-c, var(--ink));
    color: var(--paper);
    font-weight: 650;
  }
</style>
