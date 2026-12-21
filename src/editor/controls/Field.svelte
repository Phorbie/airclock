<!-- One option, drawn from its declaration in the schema. -->
<script lang="ts">
  import { tick } from 'svelte';
  import type { PropDef, Place } from '../../lib/schema';
  import { DATE_FORMATS } from '../../lib/schema';
  import { formatDate } from '../../lib/time';
  import { FORMATS, optionLabel } from '../hints';
  import { WEIGHTS } from '../../lib/fonts';
  import FontPicker from './FontPicker.svelte';
  import Segmented from './Segmented.svelte';
  import Toggle from './Toggle.svelte';
  import Slider from './Slider.svelte';
  import ColorField from './ColorField.svelte';
  import CitySearch from './CitySearch.svelte';

  let {
    name,
    def,
    doc,
    value,
    onchange,
    tz,
    allowClock = false,
    autofocus = false,
    placeholder = '',
    swatches = [],
    tokens,
  }: {
    name: string;
    def: PropDef;
    /** One line of help (docs.ts). */
    doc?: string;
    value: unknown;
    onchange: (v: unknown) => void;
    /** For live date samples. */
    tz?: string;
    allowClock?: boolean;
    autofocus?: boolean;
    placeholder?: string;
    swatches?: string[];
    /** Live values the text may hold, offered in an Insert menu: [token, label]. */
    tokens?: [string, string][];
  } = $props();

  let area = $state<HTMLTextAreaElement>();

  // Puts "{token}" where the cursor is (or over the selection), then puts the cursor after it.
  function insert(token: string) {
    if (!token || !area) return;
    const v = String(value ?? '');
    const from = area.selectionStart ?? v.length, to = area.selectionEnd ?? from;
    const add = `{${token}}`;
    if (v.length - (to - from) + add.length > (def.kind === 'text' ? def.max : Infinity)) return;
    onchange(v.slice(0, from) + add + v.slice(to));
    const el = area;
    tick().then(() => {
      el.focus();
      el.setSelectionRange(from + add.length, from + add.length);
    });
  }

  const isDateFormat = $derived(def.kind === 'enum' && def.options === DATE_FORMATS);
  const id = 'f' + Math.random().toString(36).slice(2, 8);

  function sample(f: string) {
    try {
      return formatDate(new Date(), tz, f);
    } catch {
      return f;
    }
  }
</script>

{#if def.kind === 'bool'}
  <Toggle label={def.label} doc={doc} checked={value === true} onchange={(v) => onchange(v)} />
{:else if def.kind === 'enum' && isDateFormat}
  <div class="field">
    <label for={id}>{def.label}</label>
    <select {id} class="ui-input" value={String(value)} onchange={(e) => onchange(e.currentTarget.value)}>
      {#each def.options as o (o)}
        <option value={o}>{sample(o)}</option>
      {/each}
    </select>
  </div>
{:else if def.kind === 'enum' && (def.options.length <= 5 || name === 'weight')}
  <div class="field">
    <div class="ui-label">{def.label}</div>
    <Segmented
      label={def.label}
      wrap={def.options.length > 5}
      value={String(value)}
      onchange={(v) => onchange(v)}
      options={def.options.map((o) => ({
        value: o,
        label: optionLabel(name, o),
        style: name === 'weight' && WEIGHTS[o] ? `font-weight:${WEIGHTS[o]}` : undefined,
      }))}
    />
    {#if doc}<div class="doc">{doc}</div>{/if}
  </div>
{:else if def.kind === 'enum'}
  <div class="field">
    <label for={id}>{def.label}</label>
    <select {id} class="ui-input" value={String(value)} onchange={(e) => onchange(e.currentTarget.value)}>
      {#each def.options as o (o)}
        <option value={o}>{optionLabel(name, o)}</option>
      {/each}
    </select>
  </div>
{:else if def.kind === 'number'}
  <Slider label={def.label} value={Number(value)} min={def.min} max={def.max} step={def.step} format={FORMATS[name]} onchange={(v) => onchange(v)} />
  {#if doc}<div class="doc">{doc}</div>{/if}
{:else if def.kind === 'font'}
  <FontPicker label={def.label} value={String(value ?? '')} inherit={def.default === ''} onchange={(v) => onchange(v)} />
{:else if def.kind === 'color'}
  <ColorField label={def.label} value={(value as string | null) ?? null} {swatches} onchange={(v) => onchange(v)} />
{:else if def.kind === 'text' && def.lines}
  <div class="field">
    <div class="head">
      <label for={id}>{def.label}</label>
      {#if tokens}
        <select
          class="ui-input insert"
          aria-label="Insert a live value"
          onchange={(e) => {
            insert(e.currentTarget.value);
            e.currentTarget.value = '';
          }}
        >
          <option value="">Insert…</option>
          {#each tokens as [k, label] (k)}<option value={k}>{label}</option>{/each}
        </select>
      {/if}
    </div>
    <textarea
      bind:this={area}
      {id}
      class="ui-input"
      rows={Math.min(8, Math.max(3, String(value ?? '').split('\n').length))}
      maxlength={def.max}
      value={String(value ?? '')}
      placeholder={placeholder}
      oninput={(e) => onchange(e.currentTarget.value)}
    ></textarea>
    {#if doc}<div class="doc">{doc}</div>{/if}
  </div>
{:else if def.kind === 'time' || def.kind === 'moment'}
  <div class="field">
    <label for={id}>{def.label}</label>
    <div class="row">
      <input
        {id}
        class="ui-input"
        type={def.kind === 'time' ? 'time' : 'datetime-local'}
        value={String(value ?? '')}
        onchange={(e) => onchange(e.currentTarget.value)}
      />
      {#if def.kind === 'moment' && value}
        <button class="ui-btn ghost" onclick={() => onchange('')}>Clear</button>
      {/if}
    </div>
    {#if doc}<div class="doc">{doc}</div>{/if}
  </div>
{:else if def.kind === 'text'}
  <div class="field">
    <label for={id}>{def.label}</label>
    <!-- svelte-ignore a11y_autofocus: only when a widget asks for its missing setting -->
    <input
      {autofocus}
      {id}
      class="ui-input"
      type="text"
      maxlength={def.max}
      value={String(value ?? '')}
      placeholder={placeholder || 'Automatic'}
      oninput={(e) => onchange(e.currentTarget.value)}
    />
    {#if doc}<div class="doc">{doc}</div>{/if}
  </div>
{:else if def.kind === 'zone' || def.kind === 'location'}
  <CitySearch
    kind={def.kind}
    label={def.label}
    {value}
    {allowClock}
    {autofocus}
    onchange={(v: string | Place) => onchange(v)}
  />
{/if}

<style>
  .field { display: grid; gap: 6px; padding: 4px 0; }
  .doc { color: var(--ui-muted); font-size: 12px; }
  select.ui-input { appearance: auto; padding-right: 6px; }
  textarea.ui-input { height: auto; min-height: 4.5em; padding: 8px 10px; resize: vertical; font: inherit; line-height: 1.4; }
  .row { display: flex; gap: 6px; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .head select.insert { width: auto; flex: none; height: 28px; padding: 0 6px; font-size: 13px; color: var(--ui-accent); }
  .row .ui-input { flex: 1; min-width: 0; }
</style>
