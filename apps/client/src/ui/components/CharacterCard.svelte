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
    border: 0 solid transparent;
    border-image: var(--frame-card);
    background: none;
    color: var(--color-card-text);
    cursor: pointer;
    text-align: center;
  }

  /* P1's ring hugs the card, P2's sits just outside it, so both show on one card. Rings are
     2 art px thick (3 when locked); their insets are those widths in stage px. */
  .p1::before,
  .locked-p1::before,
  .p2::after,
  .locked-p2::after {
    content: '';
    position: absolute;
    border: 0 solid transparent;
    pointer-events: none;
  }
  .p1::before {
    inset: -4px;
    border-image: var(--frame-ring-p1);
  }
  .locked-p1::before {
    inset: -6px;
    border-image: var(--frame-ring-p1-locked);
  }
  .p2::after {
    inset: -10px;
    border-image: var(--frame-ring-p2);
  }
  .locked-p2::after {
    inset: -12px;
    border-image: var(--frame-ring-p2-locked);
  }

  .badge {
    position: absolute;
    top: -14px;
    left: 8px;
    min-width: 60px;
    padding: 4px var(--space-2);
    border: 0 solid transparent;
    border-image: var(--frame-badge-p1);
    color: var(--color-white);
    font-size: var(--text-1);
    z-index: 1;
  }
  .badge.right {
    left: auto;
    right: 8px;
    border-image: var(--frame-badge-p2);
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
    font-size: var(--text-2);
  }

  .stats {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-top: var(--space-3);
  }

  .skill {
    margin-top: var(--space-3);
    font-size: var(--text-1);
  }

  .description {
    margin-top: var(--space-1);
    font-size: var(--text-1);
    line-height: 12px;
    color: var(--color-card-muted);
  }

  @media (prefers-reduced-motion: reduce) {
    .bob {
      animation: none;
      translate: 0 -8px;
    }
  }
</style>
