<script lang="ts">
  import type { Portrait } from '../../lib/portrait';
  import { CHARACTER_IDS, type CharacterId } from '@zodiac/sim';

  import type { SelectState } from '../../state/character-select';
  import CharacterCard, { type CardCursor } from '../components/CharacterCard.svelte';
  import Headline from '../components/Headline.svelte';
  import { STRINGS } from '../strings';

  type Props = {
    select: SelectState;
    portraits: Readonly<Partial<Record<CharacterId, Portrait>>>;
    onpick: (index: number) => void;
  };
  let { select, portraits, onpick }: Props = $props();
  const t = STRINGS.select;

  const labels = $derived(select.mode === 'cpu' ? [t.you, t.cpu] : [t.p1, t.p2]);
  const cursorsAt = (index: number): CardCursor[] =>
    select.cursors.flatMap((c, slot) =>
      c.index === index
        ? [{ slot: slot as 0 | 1, label: labels[slot] ?? '', isLocked: c.isLocked }]
        : [],
    );
</script>

<section class="screen">
  <div class="scrim"></div>
  <div class="heading"><Headline size={34} tone="gold" level={1}>{t.heading}</Headline></div>
  <div class="cards">
    {#each CHARACTER_IDS as id, index (id)}
      <CharacterCard
        {id}
        portrait={portraits[id]}
        cursors={cursorsAt(index)}
        onpick={() => onpick(index)}
      />
    {/each}
  </div>
  <p class="hint">{select.mode === 'cpu' ? t.hintVsCpu : t.hintVersus}</p>
</section>

<style>
  .screen {
    position: absolute;
    inset: 0;
  }
  .scrim {
    position: absolute;
    inset: 0;
    background: var(--color-scrim);
  }
  .heading {
    position: absolute;
    top: 22px;
    left: 0;
    right: 0;
  }
  .cards {
    position: absolute;
    top: 76px;
    left: 0;
    right: 0;
    display: flex;
    justify-content: center;
    gap: 12px;
  }
  .hint {
    position: absolute;
    bottom: 18px;
    left: 0;
    right: 0;
    margin: 0;
    text-align: center;
    font-size: 14px;
    font-weight: 700;
    color: var(--color-white);
    -webkit-text-stroke: 0.2em var(--color-ink);
    paint-order: stroke fill;
  }
</style>
