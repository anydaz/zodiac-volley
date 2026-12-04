<script lang="ts">
  import type { Side } from '@zodiac/sim';

  import type { GameMode } from '../../state/screen';
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = {
    mode: GameMode;
    winner: Side;
    score: readonly [number, number];
    onrematch: () => void;
    onpickagain: () => void;
    onmenu: () => void;
  };
  let { mode, winner, score, onrematch, onpickagain, onmenu }: Props = $props();
  const t = STRINGS.results;
  const message = $derived(
    mode === 'cpu' ? (winner === 0 ? t.youWin : t.cpuWins) : t.playerWins(winner),
  );
</script>

<section class="screen" aria-live="polite">
  <div class="message"><Headline size={56} tone="gold" level={1}>{message}</Headline></div>
  <p class="score">{t.score(score[0], score[1])}</p>
  <div class="menu">
    <MenuList label={message}>
      <MenuButton label={t.rematch} onclick={onrematch} isDefault />
      <MenuButton label={t.pickAgain} onclick={onpickagain} />
      <MenuButton label={t.mainMenu} onclick={onmenu} />
    </MenuList>
  </div>
</section>

<style>
  .screen {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 136px;
  }
  .message {
    animation: pulse 0.7s ease-in-out infinite alternate;
  }
  @keyframes pulse {
    to {
      scale: 1.04;
    }
  }
  .score {
    margin: var(--space-2) 0 0;
    font-size: 26px;
    font-weight: 800;
    color: var(--color-white);
    -webkit-text-stroke: 0.18em var(--color-ink);
    paint-order: stroke fill;
  }
  .menu {
    margin-top: var(--space-5);
  }
  @media (prefers-reduced-motion: reduce) {
    .message {
      animation: none;
    }
  }
</style>
