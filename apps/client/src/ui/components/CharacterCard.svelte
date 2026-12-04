<script lang="ts">
  import { CHARACTERS, type CharacterId } from '@zodiac/sim';

  import { CHARACTER_ART } from '../../assets/character-art';
  import type { Portrait } from '../../lib/portrait';
  import { CHARACTER_TEXT, STRINGS } from '../strings';
  import StatBar from './StatBar.svelte';

  export type CardCursor = { slot: 0 | 1; label: string; isLocked: boolean };

  type Props = {
    id: CharacterId;
    portrait: Portrait | undefined;
    /** Player cursors on this card. */
    cursors: readonly CardCursor[];
    onpick: () => void;
  };
  let { id, portrait, cursors, onpick }: Props = $props();

  const def = $derived(CHARACTERS[id]);
  const art = $derived(CHARACTER_ART[id]);
  const text = $derived(CHARACTER_TEXT[id]);
  const isLockedHere = $derived(cursors.some((c) => c.isLocked));
  const stats = $derived([
    { label: STRINGS.select.stats.speed, value: def.stats.speed },
    { label: STRINGS.select.stats.power, value: def.stats.power },
    { label: STRINGS.select.stats.size, value: def.stats.size },
  ]);
</script>

<!-- Keyboard and gamepad pick with each player's own controls, so the card is pointer-only. -->
<button
  class="card"
  type="button"
  tabindex="-1"
  class:p1={cursors.some((c) => c.slot === 0)}
  class:p2={cursors.some((c) => c.slot === 1)}
  class:locked-p1={cursors.some((c) => c.slot === 0 && c.isLocked)}
  class:locked-p2={cursors.some((c) => c.slot === 1 && c.isLocked)}
  onclick={onpick}
>
  {#each cursors as cursor (cursor.slot)}
    <span class="badge" class:right={cursor.slot === 1}>
      {cursor.label}{cursor.isLocked ? ` ${STRINGS.select.locked}` : ''}
    </span>
  {/each}
  <span class="portrait" class:bob={isLockedHere}>
    {#if portrait}<img
        src={portrait.url}
        class:pixel={portrait.isPixelArt}
        alt=""
        width="160"
        height="150"
      />{/if}
  </span>
  <span class="name"><span aria-hidden="true">{art.emoji}</span> {text.name}</span>
  <span class="stats">
    {#each stats as stat (stat.label)}
      <StatBar
        label={stat.label}
        value={stat.value}
        color={art.barColor}
        description={STRINGS.select.statLabel(stat.label, stat.value)}
      />
    {/each}
  </span>
  <span class="skill">
    {text.skillName} · {STRINGS.select.cooldown(def.skill.cooldownSec)}
  </span>
  <span class="description">{text.skillDescription}</span>
</button>

<style>
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 176px;
    height: 372px;
    padding: var(--space-3) var(--space-3) 0;
    border: none;
    border-radius: var(--radius-card);
    background: var(--color-card);
    color: var(--color-card-text);
    cursor: pointer;
    text-align: center;
  }

  /* P1's frame sits on the card, P2's just outside it, so both show on one card. */
  .p1 {
    box-shadow: 0 0 0 4px var(--color-p1);
  }
  .locked-p1 {
    box-shadow: 0 0 0 6px var(--color-p1);
  }
  .p2::after,
  .locked-p2::after {
    content: '';
    position: absolute;
    inset: -9px;
    border: 4px solid var(--color-p2);
    border-radius: calc(var(--radius-card) + 6px);
    pointer-events: none;
  }
  .locked-p2::after {
    border-width: 6px;
  }

  .badge {
    position: absolute;
    top: -14px;
    left: 8px;
    min-width: 60px;
    padding: 3px var(--space-2);
    border-radius: var(--radius-pill);
    background: var(--color-p1);
    color: var(--color-white);
    font-size: 13px;
    font-weight: 800;
    z-index: 1;
  }
  .badge.right {
    left: auto;
    right: 8px;
    background: var(--color-p2);
  }

  .portrait {
    display: block;
    width: 160px;
    height: 150px;
    margin-top: var(--space-1);
  }
  .portrait img {
    display: block;
  }
  .portrait img.pixel {
    image-rendering: pixelated;
  }
  .bob {
    animation: bob 0.52s ease-out infinite alternate;
  }
  @keyframes bob {
    to {
      translate: 0 -14px;
    }
  }

  .name {
    margin-top: var(--space-2);
    font-size: 22px;
    font-weight: 800;
  }

  .stats {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-top: var(--space-3);
  }

  .skill {
    margin-top: var(--space-3);
    font-size: 14px;
    font-weight: 800;
  }

  .description {
    margin-top: var(--space-1);
    font-size: 11.5px;
    font-weight: 600;
    line-height: 15px;
    color: var(--color-card-muted);
  }

  @media (prefers-reduced-motion: reduce) {
    .bob {
      animation: none;
      translate: 0 -8px;
    }
  }
</style>
