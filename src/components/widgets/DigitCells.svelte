<!-- A run of animated characters, keyed from the right so "9" to "10" adds a cell on the left. -->
<script lang="ts">
  import DigitCell from './DigitCell.svelte';

  let { text, kind }: { text: string; kind: string } = $props();
  const cells = $derived(text.split('').map((ch, i) => ({ ch, key: text.length - i })));
</script>

{#each cells as c (c.key)}<DigitCell ch={c.ch} {kind} />{/each}
