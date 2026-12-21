<script lang="ts">
  import { getContext } from 'svelte';
  import { feedFor, type Reading } from '../../lib/weather.svelte';
  import { describeCode } from '../../lib/wmo';
  import type { WeatherProps, Location } from '../../lib/schema';
  import WeatherIcon from './WeatherIcon.svelte';

  let { p, edge }: { p: WeatherProps; edge: boolean } = $props();

  // Previews (editor, gallery) show a sample instead of asking for location.
  const preview = getContext<boolean>('ac:preview');
  const SAMPLE: Reading = { temp: 18, code: 2, isDay: true, sunrise: '07:12', sunset: '16:31', fetched: 0 };

  const feed = $derived(feedFor(p.place as Location, p.units as 'auto' | 'c' | 'f'));
  $effect(() => {
    if (!preview) return feed.use();
  });

  const r = $derived(preview ? SAMPLE : feed.reading);
  const info = $derived(r ? describeCode(r.code) : null);
  const bigIcon = $derived(p.emphasis === 'icon' || p.emphasis === 'both');
  const bigTemp = $derived(p.emphasis === 'temp' || p.emphasis === 'both');
  const updated = $derived(
    r ? new Date(r.fetched).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '',
  );
  // A reading kept from earlier says how old it is.
  const old = $derived(!preview && feed.status !== 'ok' && !!r && Date.now() - r.fetched > 20 * 60000);
  const extras = $derived(p.feels || p.rain || p.uv || p.air || p.hourly || p.days > 0 || p.arc || p.moon);
  const more = $derived(extras ? import('./WeatherMore.svelte') : null);

  // No location: ask the browser again, else open this widget's city field in the editor.
  let asking = $state(false);
  async function ask(e: MouseEvent) {
    const id = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-wid]')?.dataset.wid;
    asking = true;
    const found = await feed.retry();
    asking = false;
    if (!found) dispatchEvent(new CustomEvent('ac:place', { detail: id }));
  }
</script>

<div class={['weather', { edge, stale: !preview && feed.status === 'stale' }]} title={r ? `Updated ${updated}` : undefined}>
  {#if r && info}
    <div class={['main', { big: bigIcon || bigTemp }]}>
      {#if p.icon}
        <span class={['icon', { big: bigIcon }]}><WeatherIcon kind={info.icon} day={r.isDay} style={p.iconStyle} /></span>
      {/if}
      <span class={['temp', { big: bigTemp }]}>{r.temp < 0 ? '−' : ''}{Math.abs(r.temp)}°<span class="unit">{feed.units.toUpperCase()}</span></span>
    </div>
    {#if p.condition && info.text}<div class="line">{info.text}</div>{/if}
    {#if p.sun && r.sunrise && r.sunset}
      <div class="line sun">
        <span>↑ {r.sunrise}</span><span>↓ {r.sunset}</span>
      </div>
    {/if}
    {#if p.name && (preview || feed.name)}
      <div class="line name">{preview ? (typeof p.place === 'object' && p.place.name) || 'Your city' : feed.name}{!preview && feed.approx ? ' (approx.)' : ''}</div>
    {/if}
    {#if more}
      {#await more then { default: More }}<More {p} {r} {preview} place={feed.place} units={feed.units} />{/await}
    {/if}
    {#if old}<div class="line note">{navigator.onLine ? 'as of' : 'Offline · as of'} {updated}</div>{/if}
  {:else if feed.status === 'denied'}
    <button class="line note ask" onclick={ask} disabled={asking}>Weather needs your location or a city. Set one</button>
  {:else if feed.status === 'error'}
    <div class="line note">{navigator.onLine ? 'Weather unavailable' : 'Offline'}</div>
  {:else}
    <div class="line note loading" aria-label="Loading weather">···</div>
  {/if}
</div>

<style>
  .weather {
    display: flex;
    flex-direction: column;
    align-items: inherit;
    line-height: 1.2;
    white-space: nowrap;
    font-size: 0.32em;
    transition: opacity 400ms;
  }
  .weather.edge { font-size: 1em; }
  .weather.edge .main { font-size: 1.3em; }
  .stale { opacity: 0.55; }
  .ask {
    padding: 0.2em 0;
    border: 0;
    border-bottom: 1px solid currentColor;
    background: none;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
  }
  .main {
    display: flex;
    align-items: center;
    gap: 0.35em;
  }
  .icon {
    display: inline-flex;
    font-size: 1.25em;
    color: var(--ink);
  }
  .icon.big { font-size: 3em; }
  .temp {
    font-variant-numeric: tabular-nums;
    font-weight: 400;
  }
  .temp.big {
    font-size: 2.6em;
    font-weight: 300;
    line-height: 1;
    letter-spacing: -0.02em;
  }
  .unit {
    font-size: 0.55em;
    color: var(--muted);
    margin-left: 0.08em;
    vertical-align: 0.55em;
    letter-spacing: 0.04em;
  }
  .temp.big .unit { font-size: 0.32em; vertical-align: 1.4em; }
  .line {
    font-size: 0.8em;
    color: var(--muted);
    margin-top: 0.25em;
  }
  .sun { display: flex; gap: 0.8em; font-variant-numeric: tabular-nums; }
  .note { font-size: 0.75em; }
  .loading { letter-spacing: 0.2em; }
</style>
