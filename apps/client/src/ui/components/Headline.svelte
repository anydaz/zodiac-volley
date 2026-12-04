<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = {
    /** Font size in logical px (the stage is 800×500). */
    size: number;
    tone?: 'gold' | 'white';
    level?: 1 | 2 | 3;
    children: Snippet;
  };
  let { size, tone = 'white', level = 2, children }: Props = $props();
</script>

<svelte:element
  this={`h${level}`}
  class="headline"
  class:gold={tone === 'gold'}
  style:font-size="{size}px"
>
  {@render children()}
</svelte:element>

<style>
  .headline {
    margin: 0;
    font-weight: 800;
    line-height: 1.1;
    color: var(--color-sky-text);
    -webkit-text-stroke: var(--outline-text) var(--color-ink);
    paint-order: stroke fill;
    text-align: center;
    letter-spacing: 0.01em;
  }

  .gold {
    color: var(--color-gold);
  }
</style>
