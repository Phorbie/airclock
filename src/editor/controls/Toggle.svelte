<!-- An on/off switch with its label; the whole row is the target. -->
<script lang="ts">
  let { checked, onchange, label, doc }: { checked: boolean; onchange: (v: boolean) => void; label: string; doc?: string } =
    $props();
</script>

<button type="button" class="toggle" role="switch" aria-checked={checked} onclick={() => onchange(!checked)}>
  <span class="copy">
    <span>{label}</span>
    {#if doc}<span class="doc">{doc}</span>{/if}
  </span>
  <span class="track" aria-hidden="true"><span class="knob"></span></span>
</button>

<style>
  .toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    width: 100%;
    min-height: 36px;
    padding: 4px 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .copy { display: grid; gap: 1px; }
  .doc { color: var(--ui-muted); font-size: 12px; }
  .track {
    flex: none;
    width: 34px;
    height: 20px;
    border-radius: 99px;
    background: var(--ui-line);
    position: relative;
    transition: background-color 150ms ease;
  }
  .knob {
    position: absolute;
    left: 2px;
    top: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.3);
    transition: translate 150ms cubic-bezier(0.3, 0.7, 0.4, 1);
  }
  [aria-checked='true'] .track { background: var(--ui-accent); }
  [aria-checked='true'] .knob { translate: 14px 0; }
</style>
