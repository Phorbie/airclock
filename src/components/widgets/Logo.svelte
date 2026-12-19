<script lang="ts">
  let { link = true }: { link?: boolean } = $props();
</script>

{#if link}
  <a class="logo" href="/presets" aria-label="Air Clock: presets and help">Air<span class="colon">:</span>Clock</a>
{:else}
  <span class="logo" aria-label="Air Clock">Air<span class="colon">:</span>Clock</span>
{/if}

<style>
  .logo {
    display: inline-block;
    font-family: var(--ui-font);
    font-size: max(10px, 0.72em);
    font-weight: 500;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--ink);
    opacity: 0.42;
    text-decoration: none;
    line-height: 1;
    padding: 0.2em 0;
    transition: opacity 250ms;
  }
  a.logo:hover, a.logo:focus-visible { opacity: 0.9; }
  .colon {
    display: inline-block;
    color: var(--accent);
    padding: 0 0.06em;
    translate: 0 -0.12em;
  }
</style>
