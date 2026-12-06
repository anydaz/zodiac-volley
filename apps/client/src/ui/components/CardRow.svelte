<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = { count: number; children: Snippet };
  let { count, children }: Props = $props();
</script>

<!-- Character cards in one row. They keep their pixel size while they fit on the 800 px stage,
     and the whole row scales down once the roster outgrows it. -->
<div class="cards" style:--count={count}>
  {@render children()}
</div>

<style>
  .cards {
    position: absolute;
    top: 76px;
    left: 0;
    right: 0;
    display: flex;
    justify-content: center;
    gap: 12px;
    transform-origin: top center;
    /* Stage 800 px minus room for the outer P2 ring; each card is 176 px plus a 12 px gap. */
    scale: min(1, calc(776 / (var(--count) * 188 - 12)));
  }
</style>
