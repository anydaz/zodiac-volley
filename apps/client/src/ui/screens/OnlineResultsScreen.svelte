<script lang="ts">
  import type { OnlineView } from '../../net/online-connection';
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = { view: OnlineView; onrematch: () => void; onmenu: () => void };
  let { view, onrematch, onmenu }: Props = $props();
  const t = STRINGS.online;

  const end = $derived(view.end);
  const message = $derived(
    end === null || end.winner === null
      ? t.noContest
      : end.winner === view.seat
        ? t.youWin
        : t.youLose,
  );
  const reason = $derived(end ? t.reasons[end.reason] : '');
  const me = $derived(view.room?.players.find((p) => p.seat === view.seat) ?? null);
  const rival = $derived(view.room?.players.find((p) => p.seat !== view.seat) ?? null);
  const isRivalHere = $derived(rival !== null && rival.isConnected && view.status === 'connected');
  const note = $derived.by(() => {
    if (view.status === 'error') return t.errors[view.error ?? 'connection-lost'];
    if (!isRivalHere) return t.rivalLeft;
    if (rival?.wantsRematch) return t.rivalWantsRematch;
    return '';
  });
</script>

<section class="screen" aria-live="polite">
  <div class="message"><Headline scale={5} tone="gold" level={1}>{message}</Headline></div>
  {#if end}<p class="score">{STRINGS.results.score(end.score[0], end.score[1])}</p>{/if}
  {#if reason}<p class="line">{reason}</p>{/if}
  {#if note}<p class="line">{note}</p>{/if}
  <div class="menu">
    <MenuList label={message}>
      {#if isRivalHere}
        <MenuButton
          label={me?.wantsRematch ? t.rematchSent : t.rematch}
          onclick={onrematch}
          isDefault
        />
        <MenuButton label={t.mainMenu} onclick={onmenu} />
      {:else}
        <MenuButton label={t.mainMenu} onclick={onmenu} isDefault />
      {/if}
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
    padding-top: 120px;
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
    margin: var(--space-3) 0 0;
    font-size: var(--text-3);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
  }
  .line {
    margin: var(--space-2) 0 0;
    font-size: var(--text-2);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
  }
  .menu {
    margin-top: var(--space-5);
  }
</style>
