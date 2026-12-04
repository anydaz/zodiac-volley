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
  <div class="message"><Headline scale={5} tone="gold" level={1}>{message}</Headline></div>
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
    animation: bob 0.7s steps(2, jump-none) infinite alternate;
  }
  /* Whole font px only (the message is at 5 stage px per font px). */
  @keyframes bob {
    to {
      translate: 0 -5px;
    }
  }
  .score {
    margin: var(--space-2) 0 0;
    font-size: var(--text-3);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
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
