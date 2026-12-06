<script lang="ts">
  import { CHARACTER_IDS, type CharacterId } from '@zodiac/sim';

  import type { Portrait } from '../../lib/portrait';
  import type { OnlineView } from '../../net/online-connection';
  import CharacterCard, { type CardCursor } from '../components/CharacterCard.svelte';
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = {
    view: OnlineView;
    /** Our cursor on the select screen (moved locally, sent to the server). */
    cursor: number;
    portraits: Readonly<Partial<Record<CharacterId, Portrait>>>;
    onpick: (index: number) => void;
    onleave: () => void;
  };
  let { view, cursor, portraits, onpick, onleave }: Props = $props();
  const t = STRINGS.online;

  const phase = $derived(view.room?.phase ?? null);
  const isPicking = $derived(
    view.status !== 'error' && (phase === 'select' || phase === 'countdown'),
  );
  const me = $derived(view.room?.players.find((p) => p.seat === view.seat) ?? null);
  const rival = $derived(view.room?.players.find((p) => p.seat !== view.seat) ?? null);

  const cursorsAt = (index: number): CardCursor[] => {
    const id = CHARACTER_IDS[index];
    const seat = view.seat ?? 0;
    const here: CardCursor[] = [];
    if (index === cursor) here.push({ slot: seat, label: t.you, isLocked: me?.isLocked ?? false });
    if (rival?.character != null && rival.character === id) {
      here.push({ slot: rival.seat, label: t.rival, isLocked: rival.isLocked });
    }
    return here;
  };

  // The server sends time left when select starts; count it down locally between updates.
  let now = $state(performance.now());
  let receivedAt = $state(performance.now());
  $effect(() => {
    void view.room;
    receivedAt = performance.now();
  });
  $effect(() => {
    const id = setInterval(() => (now = performance.now()), 250);
    return () => clearInterval(id);
  });
  const secondsLeft = $derived.by(() => {
    const ms = view.room?.selectTimeLeftMs;
    return ms == null ? null : Math.max(0, Math.ceil((ms - (now - receivedAt)) / 1000));
  });

  const status = $derived.by((): string => {
    if (view.status === 'error') return t.errors[view.error ?? 'connection-lost'];
    if (view.status === 'reconnecting') return t.reconnecting;
    if (phase === 'lobby') return view.code ? t.waitingFriend : t.searching;
    if (phase === 'countdown') return t.getReady;
    if (phase === 'select') {
      if (rival?.isLocked) return t.rivalReady;
      return secondsLeft === null ? t.rivalPicking : t.timeLeft(secondsLeft);
    }
    return t.connecting;
  });
</script>

{#if isPicking}
  <section class="screen">
    <div class="scrim"></div>
    <div class="heading">
      <Headline scale={3} tone="gold" level={1}>{STRINGS.select.heading}</Headline>
    </div>
    <p class="status" role="status">{status}</p>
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
    <p class="hint">{t.selectHint}</p>
  </section>
{:else}
  <section class="screen centered">
    <Headline scale={4} tone="gold" level={1}>{t.heading}</Headline>
    {#if view.status !== 'error' && phase === 'lobby' && view.code}
      <p class="line">{t.shareCode}</p>
      <p class="code">{view.code}</p>
    {/if}
    <p class="line" role="status">{status}</p>
    <div class="menu">
      <MenuList label={t.heading}>
        <MenuButton
          label={view.status === 'error' ? t.back : t.leave}
          onclick={onleave}
          isDefault
        />
      </MenuList>
    </div>
  </section>
{/if}

<style>
  .screen {
    position: absolute;
    inset: 0;
  }
  .centered {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 70px;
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
  .status {
    position: absolute;
    top: 52px;
    left: 0;
    right: 0;
    margin: 0;
    text-align: center;
    font-size: var(--text-2);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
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
    font-size: var(--text-2);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
  }
  .line {
    margin: var(--space-5) 0 0;
    font-size: var(--text-2);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
  }
  .code {
    margin: var(--space-3) 0 0;
    font-size: var(--text-3);
    letter-spacing: 6px;
    color: var(--color-gold);
    text-shadow: var(--outline-pixel);
    user-select: text;
  }
  .menu {
    margin-top: var(--space-6);
  }
</style>
