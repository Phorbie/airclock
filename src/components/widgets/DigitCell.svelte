<!-- One character of the digital face that animates when it changes. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { reducedMotion } from '../../lib/motion';

  let { ch, kind }: { ch: string; kind: string } = $props();

  // svelte-ignore state_referenced_locally
  let cur = $state(ch);
  let prev = $state<string | null>(null);
  let n = $state(0);

  $effect(() => {
    const next = ch;
    untrack(() => {
      if (next === cur) return;
      prev = reducedMotion() ? null : cur;
      cur = next;
      n++;
    });
  });
</script>

<span class="cell {kind}">
  {#key n}
    {#if prev !== null}<span class="old" onanimationend={() => (prev = null)}>{prev}</span>{/if}
    <span class={['new', { moving: prev !== null }]}>{cur}</span>
  {/key}
</span>

<style>
  .cell { position: relative; display: inline-block; }
  .old { position: absolute; inset: 0; }
  .roll { overflow: clip; overflow-clip-margin: 0.04em; }
  .flip { perspective: 1.6em; }
  .fade .old { animation: fade-out 420ms ease both; }
  .fade .moving { animation: fade-in 420ms ease both; }
  .slide .old { animation: slide-out 380ms cubic-bezier(0.4, 0, 0.6, 1) both; }
  .slide .moving { animation: slide-in 380ms cubic-bezier(0.2, 0.7, 0.3, 1) both; }
  .roll .old { animation: roll-out 480ms cubic-bezier(0.5, 0, 0.2, 1) both; }
  .roll .moving { animation: roll-in 480ms cubic-bezier(0.5, 0, 0.2, 1) both; }
  .flip .old { animation: flip-out 200ms ease-in both; transform-origin: 50% 50%; }
  .flip .moving { animation: flip-in 200ms ease-out 200ms both; transform-origin: 50% 50%; }
  @keyframes fade-out { to { opacity: 0; } }
  @keyframes fade-in { from { opacity: 0; } }
  @keyframes slide-out { to { opacity: 0; transform: translateY(-0.3em); } }
  @keyframes slide-in { from { opacity: 0; transform: translateY(0.3em); } }
  @keyframes roll-out { to { transform: translateY(-100%); } }
  @keyframes roll-in { from { transform: translateY(100%); } }
  @keyframes flip-out { to { transform: rotateX(90deg); opacity: 0.4; } }
  @keyframes flip-in { from { transform: rotateX(-90deg); opacity: 0.4; } }
</style>
