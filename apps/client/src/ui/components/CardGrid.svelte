<script lang="ts">
  import type { Snippet } from 'svelte';

  import { rowLength } from '../../state/character-select';

  type Props = { count: number; children: Snippet };
  let { count, children }: Props = $props();

  // Card and spacing sizes in stage px. The row gap leaves room for P2's ring below a card and
  // the player badge above the next one.
  const CARD_WIDTH = 176;
  const CARD_HEIGHT = 372;
  const COLUMN_GAP = 12;
  const ROW_GAP = 28;
  // Room on the 800 x 500 stage: the width minus the outer P2 ring, and the height between the
  // grid's top and the hint line.
  const MAX_WIDTH = 776;
  const MAX_HEIGHT = 370;

  const perRow = $derived(rowLength(count));
  const rows = $derived(Math.ceil(count / perRow));
  const width = $derived(perRow * (CARD_WIDTH + COLUMN_GAP) - COLUMN_GAP);
  const height = $derived(rows * (CARD_HEIGHT + ROW_GAP) - ROW_GAP);
  const scale = $derived(Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height));
</script>

<!-- Character cards in two rows, a short last row centred. They keep their pixel size while the
     grid fits the stage, and the whole grid scales down once it doesn't. -->
<div class="cards">
  <div
    class="grid"
    style:width="{width}px"
    style:column-gap="{COLUMN_GAP}px"
    style:row-gap="{ROW_GAP}px"
    style:scale
  >
    {@render children()}
  </div>
</div>

<style>
  .cards {
    position: absolute;
    top: 76px;
    left: 0;
    right: 0;
    display: flex;
    justify-content: center;
  }
  .grid {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    transform-origin: top center;
  }
</style>
