<!-- The digital face with animated digit changes; loaded only for designs that ask for it. -->
<script lang="ts">
  import Digital from './Digital.svelte';
  import DigitCells from './DigitCells.svelte';
  import type { FaceProps } from './faces';

  let { t, p, seconds, h12, lowPower }: FaceProps = $props();
</script>

<Digital {t} {p} {seconds} {h12} {lowPower} Cells={DigitCells} />
