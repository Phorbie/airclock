<!-- A number on a track, with its value. -->
<script lang="ts">
  let {
    value,
    min,
    max,
    step,
    label,
    onchange,
    format = (v: number) => (Math.round(v * 100) / 100).toString(),
  }: {
    value: number;
    min: number;
    max: number;
    step: number;
    label: string;
    onchange: (v: number) => void;
    format?: (v: number) => string;
  } = $props();
  const id = 's' + Math.random().toString(36).slice(2, 8);
  const pct = $derived(((value - min) / (max - min)) * 100);
</script>

<div class="slider">
  <div class="head">
    <label for={id}>{label}</label>
    <output for={id}>{format(value)}</output>
  </div>
  <input {id} type="range" {min} {max} {step} {value} style:--pct="{pct}%" oninput={(e) => onchange(+e.currentTarget.value)} />
</div>

<style>
  .slider { display: grid; gap: 4px; padding: 4px 0; }
  .head { display: flex; justify-content: space-between; }
  output { color: var(--ui-muted); font-variant-numeric: tabular-nums; }
  input {
    width: 100%;
    height: 22px;
    margin: 0;
    background: transparent;
    appearance: none;
    -webkit-appearance: none;
    cursor: pointer;
  }
  input::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 4px;
    background: linear-gradient(to right, var(--ui-accent) var(--pct), var(--ui-line) var(--pct));
  }
  input::-moz-range-track {
    height: 4px;
    border-radius: 4px;
    background: linear-gradient(to right, var(--ui-accent) var(--pct), var(--ui-line) var(--pct));
  }
  input::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 18px;
    height: 18px;
    margin-top: -7px;
    border-radius: 50%;
    background: #fff;
    border: 0;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.4);
  }
  input::-moz-range-thumb {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #fff;
    border: 0;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.4);
  }
</style>
