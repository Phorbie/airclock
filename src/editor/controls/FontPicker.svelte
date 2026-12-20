<!--
  The font browser: every self-hosted font as a live sample, by kind, and any
  Google Font by name. A widget can also follow the design's font.
-->
<script lang="ts">
  import FONTS from '../../lib/fonts.json';
  import { fontAttrs } from '../../lib/fonts';
  import { cleanValue } from '../../lib/schema';
  import Icon from '../Icon.svelte';

  let {
    label,
    value,
    onchange,
    inherit = false,
    sample = '3:42',
  }: {
    label: string;
    value: string;
    onchange: (v: string) => void;
    /** Offer "Design font" (the empty value). */
    inherit?: boolean;
    sample?: string;
  } = $props();

  const KINDS = [
    ['all', 'All'],
    ['sans', 'Sans'],
    ['serif', 'Serif'],
    ['mono', 'Mono'],
    ['display', 'Display'],
    ['hand', 'Hand'],
  ] as const;

  const own = $derived(FONTS.find((f) => f.id === value));
  const google = $derived(!!value && !own);
  let open = $state(false);
  let kind = $state<string>('all');
  let name = $state('');
  let bad = $state(false);
  const id = 'fp' + Math.random().toString(36).slice(2, 8);
  const shown = $derived(kind === 'all' ? FONTS : FONTS.filter((f) => f.kind === kind));
  const current = $derived(fontAttrs(value));

  function useGoogle() {
    const v = cleanValue({ kind: 'font', default: '', label }, name.trim().replace(/\s+/g, ' '));
    bad = typeof v !== 'string' || !v;
    if (bad) return;
    // One of ours, typed by name, uses our copy.
    const ours = FONTS.find((f) => f.id === v || f.name.toLowerCase() === String(v).toLowerCase());
    onchange(ours?.id ?? String(v));
    name = '';
  }
</script>

<div class="field">
  <div class="ui-label">{label}</div>
  <button class="now" aria-expanded={open} aria-controls={id} onclick={() => (open = !open)}>
    <span class="now-sample" data-font={current.attr} style:--font={current.stack}>{sample}</span>
    <span class="now-name">{value ? (own?.name ?? value) : 'Design font'}{#if google}<small>Google Fonts</small>{/if}</span>
    <Icon name={open ? 'down' : 'chevron'} size={16} />
  </button>
  {#if open}
    <div class="browser" {id}>
      <div class="kinds" role="group" aria-label="Kind">
        {#each KINDS as [k, l] (k)}
          <button class={['chip', { on: kind === k }]} aria-pressed={kind === k} onclick={() => (kind = k)}>{l}</button>
        {/each}
      </div>
      <div class="list" role="radiogroup" aria-label={label}>
        {#if inherit && kind === 'all'}
          <button role="radio" aria-checked={!value} class="font" onclick={() => onchange('')}>
            <span class="sample inherit">{sample}</span>
            <span class="name">Design font</span>
          </button>
        {/if}
        {#each shown as f (f.id)}
          <button role="radio" aria-checked={value === f.id} class="font" onclick={() => onchange(f.id)} title={f.family}>
            <span class="sample" data-font={f.id}>{sample}</span>
            <span class="name">{f.name}</span>
          </button>
        {/each}
      </div>
      <form
        class="google"
        onsubmit={(e) => {
          e.preventDefault();
          useGoogle();
        }}
      >
        <label for="{id}-g">Any Google Font</label>
        <div class="row">
          <input
            id="{id}-g"
            class="ui-input"
            type="text"
            maxlength="40"
            placeholder={google ? value : 'Lobster, Bebas Neue, …'}
            bind:value={name}
            oninput={() => (bad = false)}
            aria-invalid={bad}
          />
          <button class="ui-btn" type="submit" disabled={!name.trim()}>Use</button>
        </div>
        <div class={['doc', { bad }]}>
          {bad ? 'Type the family name as Google Fonts writes it, such as “Bebas Neue”.' : 'Loaded from Google Fonts when the clock opens.'}
        </div>
      </form>
    </div>
  {/if}
</div>

<style>
  .field { display: grid; gap: 6px; padding: 4px 0; }
  .now {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 12px;
    padding: 6px 10px;
    border: 1px solid var(--ui-line);
    border-radius: 10px;
    background: var(--ui-raise);
    color: var(--ui-fg);
    cursor: pointer;
    text-align: left;
  }
  .now-sample { font-family: var(--font); font-size: 24px; font-weight: 300; line-height: 1.15; min-width: 2.6em; }
  .now-name { display: grid; font-weight: 550; }
  .now-name small { font-weight: 400; color: var(--ui-muted); font-size: 11.5px; }
  .browser { display: grid; gap: 10px; padding: 4px 0 6px; }
  .kinds { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip {
    padding: 4px 10px;
    border-radius: 99px;
    border: 1px solid var(--ui-line);
    background: none;
    color: var(--ui-muted);
    cursor: pointer;
    font-size: 12px;
  }
  .chip.on { background: var(--ui-fg); color: var(--ui-bg); border-color: var(--ui-fg); }
  .list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; max-height: 330px; overflow-y: auto; padding: 2px; }
  .font {
    display: grid;
    justify-items: center;
    gap: 2px;
    padding: 9px 4px 7px;
    border-radius: 9px;
    border: 1px solid var(--ui-line);
    background: var(--ui-raise);
    color: var(--ui-fg);
    cursor: pointer;
    min-width: 0;
  }
  .font:hover { border-color: color-mix(in srgb, var(--ui-accent) 60%, var(--ui-line)); }
  .font[aria-checked='true'] { border-color: var(--ui-accent); box-shadow: 0 0 0 1px var(--ui-accent); }
  .sample { font-family: var(--font); font-size: 22px; font-weight: 300; line-height: 1.15; white-space: nowrap; }
  .inherit { font-family: var(--ui-font); color: var(--ui-muted); }
  .name { font-size: 11px; color: var(--ui-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .google { display: grid; gap: 6px; }
  .google label { font-size: 12.5px; color: var(--ui-muted); }
  .row { display: grid; grid-template-columns: 1fr auto; gap: 6px; }
  .doc { color: var(--ui-muted); font-size: 12px; }
  .doc.bad { color: var(--ui-warn); }
</style>
