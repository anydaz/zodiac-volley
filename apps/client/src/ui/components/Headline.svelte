<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = {
    /** Stage px per font px (the stage is 800×500): whole numbers keep the pixels even. */
    scale: number;
    tone?: 'gold' | 'white';
    level?: 1 | 2 | 3;
    children: Snippet;
  };
  let { scale, tone = 'white', level = 2, children }: Props = $props();
</script>

<svelte:element
  this={`h${level}`}
  class="headline"
  class:gold={tone === 'gold'}
  style:font-size="{scale * 10}px"
>
  {@render children()}
</svelte:element>

<style>
  .headline {
    margin: 0;
    line-height: 1;
    color: var(--color-sky-text);
    text-shadow: var(--outline-pixel);
    text-align: center;
  }

  .gold {
    color: var(--color-gold);
  }
</style>
