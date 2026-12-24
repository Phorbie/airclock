<!--
  The private stats page: how many screens are open, when and where, read from
  /api/stats with the key set on the Worker (STATS_KEY). The key stays on this
  device. Days and hours are in this device's time zone.
-->
<script lang="ts">
  import { OPEN_FOR, type Report, type Share } from '../../../worker/stats';
  import TimeChart, { type Point } from './TimeChart.svelte';

  const KEY = 'ac:stats-key';
  const store = (() => {
    try {
      return localStorage;
    } catch {
      return null;
    }
  })();

  let key = $state(store?.getItem(KEY) ?? '');
  let typed = $state('');
  let report = $state<Report | null>(null);
  let problem = $state('');
  let loading = $state(false);
  let updated = $state<Date | null>(null);
  let measure = $state<'hours' | 'opens'>('hours');

  async function load() {
    if (!key) return;
    loading = true;
    try {
      const res = await fetch('/api/stats', { headers: { authorization: `Bearer ${key}` }, cache: 'no-store' });
      if (res.status === 401) {
        problem = 'That key is wrong.';
        forget();
      } else if (res.status === 404) {
        problem = 'Stats are not set up yet: add a STATS_KEY secret to the airclock Worker in Cloudflare (Settings, Variables and Secrets), then try again.';
      } else if (!res.ok) {
        problem = `The stats did not load (${res.status}). Try again in a minute.`;
      } else {
        report = await res.json();
        updated = new Date();
        problem = '';
      }
    } catch {
      problem = 'Could not reach the stats. Check the connection and try again.';
    }
    loading = false;
  }
  function submit(e: SubmitEvent) {
    e.preventDefault();
    key = typed.trim();
    typed = '';
    store?.setItem(KEY, key);
    void load();
  }
  function forget() {
    key = '';
    report = null;
    store?.removeItem(KEY);
  }

  $effect(() => {
    void load();
    // Fresh numbers every five minutes while the page is in view.
    const id = setInterval(() => document.visibilityState === 'visible' && load(), 5 * 60_000);
    return () => clearInterval(id);
  });

  const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const pct = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 });
  const hourLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' });
  const dayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const shortDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
  const region = (() => {
    try {
      return new Intl.DisplayNames(['en'], { type: 'region' });
    } catch {
      return null;
    }
  })();

  const at = (hour: string) => new Date(Date.parse(`${hour}:00:00Z`));
  const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /** The last 14 days of complete hours. */
  const hourly = $derived<Point[]>(
    (report?.hours ?? []).slice(-337, -1).map((h) => {
      const d = at(h.hour);
      return { label: hourLabel.format(d), short: shortDay.format(d), value: h.screens, tick: d.getHours() === 0 };
    }),
  );
  /** The last 30 days here, today still counting. */
  const days = $derived.by(() => {
    const m = new Map<string, { date: Date; opens: number; remotes: number; hours: number }>();
    for (const h of report?.hours ?? []) {
      const d = at(h.hour);
      const k = dayOf(d);
      const day = m.get(k) ?? { date: d, opens: 0, remotes: 0, hours: 0 };
      day.opens += h.opens;
      day.remotes += h.remotes;
      day.hours += h.screens;
      m.set(k, day);
    }
    // The first day is only partly in the report.
    return [...m.values()].slice(-30);
  });
  const daily = $derived<Point[]>(
    days.map((d, i) => ({ label: dayLabel.format(d.date), short: shortDay.format(d.date), value: d.opens, tick: true, partial: i === days.length - 1 })),
  );

  const last = $derived(report ? report.hours[report.hours.length - 2] : null);
  const peak = $derived(hourly.reduce<Point | null>((best, p) => (!best || p.value > best.value ? p : best), null));
  const today = $derived(days.length ? days[days.length - 1] : null);
  const empty = $derived(!!report && !report.hours.some((h) => h.screens || h.opens || h.remotes));

  const DEVICE: Record<string, string> = { tv: 'TV', computer: 'Computer', tablet: 'Tablet', phone: 'Phone' };
  const LOOK: Record<string, string> = { default: 'No look chosen', custom: 'Their own design', other: 'Other' };
  const OPEN: Record<string, string> = { '1': '1 hour', '2-7': '2–7 hours', '8-23': '8–23 hours', '24-167': '1–7 days', '168+': 'A week or more' };
  const BROWSER: Record<string, string> = { current: 'Current', old: 'Older' };
  const APP: Record<string, string> = {
    web: 'The website', android: 'Android phone or tablet', androidtv: 'Google TV or Android TV', firetv: 'Fire TV',
    vega: 'Fire TV (Vega OS)', tizen: 'Samsung TV', webos: 'LG TV', ios: 'iPhone or iPad',
  };
  const looks = (k: string) => LOOK[k] ?? k.charAt(0).toUpperCase() + k.slice(1).replace(/-/g, ' ');
  const country = (k: string) => (k === 'XX' ? 'Unknown' : (region?.of(k) ?? k));

  interface Card {
    title: string;
    note?: string;
    shares: Share[];
    name: (k: string) => string;
    by: 'hours' | 'opens';
    ordered?: boolean;
  }
  const cards = $derived.by<Card[]>(() => {
    if (!report) return [];
    const w = report.week;
    const ord = OPEN_FOR.map((k) => w.openFor.find((s) => s.key === k)).filter((s): s is Share => !!s);
    return [
      { title: 'Kind of screen', shares: w.device, name: (k) => DEVICE[k] ?? k, by: measure },
      { title: 'Look', note: 'The starting look in the link. Retired looks show under their old names.', shares: w.look, name: looks, by: measure },
      { title: 'Country', shares: w.country, name: country, by: measure },
      { title: 'How long screens stay open', note: 'Screen time only: a screen counts here once it has been open an hour.', shares: ord, name: (k) => OPEN[k] ?? k, by: 'hours', ordered: true },
      { title: 'Browser', note: 'Older browsers get the compatibility build.', shares: w.legacy, name: (k) => BROWSER[k] ?? k, by: measure },
      ...(w.app?.length ? [{ title: 'Website or app', note: 'Counted since the store apps began.', shares: w.app, name: (k: string) => APP[k] ?? k, by: measure }] : []),
    ];
  });
  function rows(c: Card) {
    const total = c.shares.reduce((n, s) => n + s[c.by], 0);
    const list = c.shares.filter((s) => s[c.by] > 0 || c.ordered);
    if (!c.ordered) list.sort((a, b) => b[c.by] - a[c.by]);
    return { total, list: list.map((s) => ({ ...s, label: c.name(s.key), share: total ? s[c.by] / total : 0 })) };
  }

  // Weather: calls to each source, and ours beside Open-Meteo's.
  const SOURCE: Record<string, string> = {
    met: 'MET Norway',
    openweather: 'OpenWeather, now',
    'openweather-forecast': 'OpenWeather, rain chances',
    'openweather-air': 'OpenWeather, air',
    'open-meteo': 'Open-Meteo, comparing',
  };
  const wx = $derived(report?.weather ?? null);
  const owMonth = $derived((wx?.calls ?? []).filter((c) => c.source.startsWith('openweather')).reduce((n, c) => n + c.month, 0));
  const deg = (n: number) => `${n.toFixed(1)}°`;
  const signed = (n: number) => (n > 0 ? `+${n.toFixed(1)}°` : n < 0 ? `−${Math.abs(n).toFixed(1)}°` : '0.0°');
</script>

<div class="stats">
  {#if !key}
    <form class="key" onsubmit={submit}>
      <label for="stats-key">Stats key</label>
      <div class="row">
        <input id="stats-key" type="password" autocomplete="off" spellcheck="false" required bind:value={typed} />
        <button type="submit">Show stats</button>
      </div>
      <p class="hint">The STATS_KEY secret set on the airclock Worker in Cloudflare. It stays on this device.</p>
      {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
    </form>
  {:else}
    <div class="bar">
      <span class="when" aria-live="polite">
        {#if loading}Loading…{:else if updated}Updated {clock.format(updated)}{/if}
      </span>
      <button type="button" onclick={load} disabled={loading}>Refresh</button>
      <button type="button" class="quiet" onclick={forget}>Forget the key</button>
    </div>
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}

    {#if report}
      <div class={['body', { stale: loading }]}>
        {#if empty}
          <p class="note">No screens counted yet. Each screen says so when it opens, then once an hour while it stays open and in view.</p>
        {/if}
        <section class="now" aria-label="Right now">
          <div class="hero">
            <span class="label">Screens open in the last hour</span>
            <span class="value">{num.format(last?.screens ?? 0)}</span>
            {#if last}<span class="sub">The hour to {clock.format(new Date(at(last.hour).getTime() + 3600_000))}</span>{/if}
          </div>
          <dl class="tiles">
            <div><dt>Most at once, 14 days</dt><dd>{num.format(peak?.value ?? 0)}</dd>{#if peak?.value}<span class="sub">{peak.label}</span>{/if}</div>
            <div><dt>Opened today</dt><dd>{num.format(today?.opens ?? 0)}</dd></div>
            <div><dt>Opened, 7 days</dt><dd>{num.format(report.week.opens)}</dd></div>
            <div><dt>Screen time, 7 days</dt><dd>{num.format(report.week.hours)} h</dd></div>
            <div><dt>Phones editing, 7 days</dt><dd>{num.format(report.week.remotes)}</dd></div>
          </dl>
        </section>
        {#if report.sampled}
          <p class="note">Some counts are estimates: with many screens open, each one checks in less often and stands for several.</p>
        {/if}

        <section>
          <h2>Screens open, each hour</h2>
          <p class="say">The last 14 days, in this device’s time zone.</p>
          <TimeChart points={hourly} kind="area" name="Screens open each hour, the last 14 days" unit="screens" heading="Hour" />
        </section>

        <section>
          <h2>Screens opened, each day</h2>
          <p class="say">The last 30 days. Today is still counting.</p>
          <TimeChart points={daily} kind="columns" name="Screens opened each day, the last 30 days" unit="opened" heading="Day" />
        </section>

        <section>
          <div class="head">
            <h2>Who, the last 7 days</h2>
            <div class="seg" role="radiogroup" aria-label="Count by">
              <label><input type="radio" name="measure" value="hours" bind:group={measure} /><span>Screen time</span></label>
              <label><input type="radio" name="measure" value="opens" bind:group={measure} /><span>Opens</span></label>
            </div>
          </div>
          <div class="cards">
            {#each cards as c (c.title)}
              {const r = $derived(rows(c))}
              <article class="card">
                <h3>{c.title}</h3>
                {#if c.note}<p class="say">{c.note}</p>{/if}
                {#if !r.total}
                  <p class="say">Nothing yet.</p>
                {:else}
                  <ul class="meters" aria-label={c.title}>
                    {#each r.list as s (s.key)}
                      <li title="{num.format(s.hours)} h screen time, {num.format(s.opens)} opened">
                        <span class="name">{s.label}</span>
                        <span class="track" aria-hidden="true"><span class="fill" style:width="{s.share * 100}%"></span></span>
                        <span class="fig">{pct.format(s.share)}</span>
                      </li>
                    {/each}
                  </ul>
                  <details>
                    <summary>Show as a table</summary>
                    <table>
                      <thead><tr><th scope="col">{c.title}</th><th scope="col" class="num">Screen time</th><th scope="col" class="num">Opened</th></tr></thead>
                      <tbody>
                        {#each r.list as s (s.key)}
                          <tr><td>{s.label}</td><td class="num">{num.format(s.hours)} h</td><td class="num">{num.format(s.opens)}</td></tr>
                        {/each}
                      </tbody>
                    </table>
                  </details>
                {/if}
              </article>
            {/each}
          </div>
        </section>
        {#if wx}
          <section>
            <h2>Weather</h2>
            <p class="say">Calls from the Worker to each source, by the UTC calendar.</p>
            <dl class="tiles">
              {#each wx.calls as c (c.source)}
                <div><dt>{SOURCE[c.source] ?? c.source}</dt><dd>{num.format(c.month)}</dd><span class="sub">this month · {num.format(c.today)} today</span></div>
              {:else}
                <div><dt>Calls this month</dt><dd>0</dd></div>
              {/each}
            </dl>
            <div class="allow">
              <span class="label">OpenWeather’s free allowance this month</span>
              <span class="track" aria-hidden="true"><span class="fill" style:width="{Math.min(1, owMonth / wx.owLimit) * 100}%"></span></span>
              <span class="sub">{num.format(owMonth)} of {num.format(wx.owLimit)} ({pct.format(owMonth / wx.owLimit)}). Refreshes stretch past 80%.</span>
            </div>

            <h3 class="sub-head">Ours beside Open-Meteo</h3>
            {#if !wx.compare.all}
              <p class="say">Nothing to compare yet. Every hour the Worker asks both about the same 15 cities; the first answers come within the hour.</p>
            {:else}
              {const all = $derived(wx.compare.all)}
              <p class="say">
                Since {hourLabel.format(at(wx.compare.since ?? ''))}, {num.format(all.hours)} city-hours. Now is OpenWeather’s when it has a key, else MET’s.
                Temperatures in °C; “sky” is the icon a screen shows.
              </p>
              <dl class="tiles">
                <div><dt>Temperature now, apart by</dt><dd>{deg(all.tempAbs)}</dd><span class="sub">ours {signed(all.temp)} on average</span></div>
                <div><dt>Same sky now</dt><dd>{pct.format(all.sameSky)}</dd></div>
                <div><dt>Tomorrow’s high, apart by</dt><dd>{deg(all.hiAbs)}</dd><span class="sub">low {deg(all.loAbs)}</span></div>
                <div><dt>Same sky tomorrow</dt><dd>{pct.format(all.sameDay)}</dd>{#if all.chanceAbs >= 0}<span class="sub">rain chance {all.chanceAbs} points apart</span>{/if}</div>
              </dl>
              <div class="wide">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">City</th><th scope="col" class="num">Hours</th><th scope="col" class="num">Now, apart</th><th scope="col" class="num">Ours</th>
                      <th scope="col" class="num">Feels, apart</th><th scope="col" class="num">Same sky</th><th scope="col" class="num">High, apart</th>
                      <th scope="col" class="num">Low, apart</th><th scope="col" class="num">Same sky tomorrow</th><th scope="col" class="num">Rain chance, apart</th>
                    </tr>
                  </thead>
                  <tbody>
                    {#each wx.compare.cities as c (c.city)}
                      <tr>
                        <td>{c.city}</td><td class="num">{num.format(c.hours)}</td><td class="num">{deg(c.tempAbs)}</td><td class="num">{signed(c.temp)}</td>
                        <td class="num">{deg(c.feelsAbs)}</td><td class="num">{pct.format(c.sameSky)}</td><td class="num">{deg(c.hiAbs)}</td>
                        <td class="num">{deg(c.loAbs)}</td><td class="num">{pct.format(c.sameDay)}</td><td class="num">{c.chanceAbs >= 0 ? c.chanceAbs : '—'}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
              {#if wx.compare.apart.length}
                <h3 class="sub-head">Furthest apart</h3>
                <ul class="apart">
                  {#each wx.compare.apart as a (a.hour + a.city)}
                    <li>
                      <span class="when">{hourLabel.format(at(a.hour))}</span> <strong>{a.city}</strong>:
                      ours {deg(a.ours.temp)} {a.ours.sky.toLowerCase()}, Open-Meteo {deg(a.theirs.temp)} {a.theirs.sky.toLowerCase()}
                    </li>
                  {/each}
                </ul>
              {/if}
            {/if}
          </section>
        {/if}
        <p class="say foot">
          Counted without cookies or IDs: what kind of screen, its look, how long it has been open and the country.
          Your own screens count too; to leave one out, open <a href="/privacy">Privacy</a> on it.
        </p>
      </div>
    {/if}
  {/if}
</div>

<style>
  .stats {
    --series: light-dark(#257de0, #338ced);
    --grid: color-mix(in srgb, var(--ink) 9%, var(--paper));
    margin-top: 24px;
  }
  button, input { font: inherit; color: inherit; }
  button {
    padding: 7px 14px; border-radius: 8px; border: 1px solid var(--faint); background: transparent; cursor: pointer;
  }
  button:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); }
  button.quiet { border-color: transparent; color: var(--muted); }
  button:disabled { opacity: 0.5; cursor: default; }
  .key { max-width: 440px; display: grid; gap: 6px; }
  .key label { font-weight: 600; }
  .key .row { display: flex; gap: 8px; }
  .key input { flex: 1; min-width: 0; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--faint); background: transparent; }
  .hint, .say { color: var(--muted); font-size: 14px; margin: 0; }
  .problem { color: inherit; padding: 10px 12px; border-radius: 8px; box-shadow: inset 3px 0 0 var(--muted); background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .note { padding: 10px 12px; border-radius: 8px; background: color-mix(in srgb, var(--ink) 5%, transparent); font-size: 15px; }
  .bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .bar .when { margin-right: auto; color: var(--muted); font-size: 14px; }
  .body { transition: opacity 0.2s; }
  .body.stale { opacity: 0.55; }
  section { margin-top: 40px; }
  h2 { font-size: 20px; font-weight: 600; margin: 0 0 2px; }
  h3 { font-size: 16px; font-weight: 600; margin: 0 0 2px; }
  .now { margin-top: 24px; }
  .hero { display: grid; justify-items: start; }
  .label, dt { color: var(--muted); font-size: 14px; }
  .hero .value { font-size: 64px; font-weight: 600; line-height: 1.05; letter-spacing: -0.02em; }
  .sub { color: var(--muted); font-size: 13px; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 16px 20px; margin: 24px 0 0; padding-top: 20px; border-top: 1px solid var(--grid); }
  .tiles div { display: grid; align-content: start; }
  dd { color: var(--ink); margin: 0; font-size: 26px; font-weight: 600; line-height: 1.2; }
  .head { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; justify-content: space-between; }
  .seg { display: inline-flex; padding: 3px; border-radius: 10px; background: color-mix(in srgb, var(--ink) 7%, transparent); }
  .seg label { position: relative; }
  .seg input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
  .seg span { display: block; padding: 5px 12px; border-radius: 8px; font-size: 14px; }
  .seg input:checked + span { background: var(--paper); box-shadow: 0 1px 3px rgb(0 0 0 / 0.15); font-weight: 600; }
  .seg input:focus-visible + span { outline: 2px solid var(--ink); outline-offset: 1px; }
  .cards { columns: 2 300px; column-gap: 40px; margin-top: 16px; }
  .card { break-inside: avoid; padding-bottom: 32px; }
  .meters { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 6px; }
  .meters li { display: grid; grid-template-columns: minmax(0, 8.5em) 1fr 3em; align-items: center; gap: 10px; font-size: 14px; padding: 2px 4px; margin: 0 -4px; border-radius: 6px; }
  .meters li:hover { background: color-mix(in srgb, var(--ink) 5%, transparent); }
  .name { overflow-wrap: anywhere; }
  .track { height: 10px; }
  .fill { display: block; height: 100%; min-width: 2px; background: var(--series); border-radius: 0 4px 4px 0; }
  .fig { text-align: right; font-variant-numeric: tabular-nums; }
  details { margin-top: 8px; font-size: 14px; }
  summary { cursor: pointer; color: var(--muted); width: max-content; }
  table { border-collapse: collapse; margin-top: 8px; width: 100%; }
  th, td { padding: 3px 10px 3px 0; text-align: left; border-bottom: 1px solid var(--grid); }
  th { font-weight: 600; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .foot { margin-top: 40px; }
  .sub-head { margin-top: 32px; }
  .allow { display: grid; gap: 4px; margin-top: 20px; max-width: 520px; }
  .allow .track { background: var(--grid); border-radius: 4px; overflow: hidden; }
  .allow .fill { border-radius: 0 4px 4px 0; }
  .wide { overflow-x: auto; margin-top: 16px; font-size: 14px; }
  .wide table { min-width: 760px; }
  .wide th { font-size: 13px; vertical-align: bottom; }
  .apart { list-style: none; padding: 0; margin: 8px 0 0; display: grid; gap: 4px; font-size: 14px; }
  .apart .when { color: var(--muted); font-variant-numeric: tabular-nums; }
</style>
