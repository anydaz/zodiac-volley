<script lang="ts">
  import type { Portrait } from '../lib/portrait';
  import type { CharacterId } from '@zodiac/sim';
  import type { Readable } from 'svelte/store';

  import type { Bindings } from '../input/bindings';
  import type { OnlineView } from '../net/online-connection';
  import { fitLetterbox, LOGICAL_HEIGHT_PX, LOGICAL_WIDTH_PX } from '../lib/letterbox';
  import type { AccountView } from '../state/account';
  import type { AudioSettings } from '../state/audio-settings';
  import type { SelectState } from '../state/character-select';
  import type { Screen } from '../state/screen';
  import type { UiActions } from './actions';
  import MuteBadge from './components/MuteBadge.svelte';
  import OnlineBanner from './components/OnlineBanner.svelte';
  import AccountScreen from './screens/AccountScreen.svelte';
  import ModeSelectScreen from './screens/ModeSelectScreen.svelte';
  import OnlineJoinScreen from './screens/OnlineJoinScreen.svelte';
  import OnlineMenuScreen from './screens/OnlineMenuScreen.svelte';
  import OnlineResultsScreen from './screens/OnlineResultsScreen.svelte';
  import OnlineRoomScreen from './screens/OnlineRoomScreen.svelte';
  import PauseScreen from './screens/PauseScreen.svelte';
  import ResultsScreen from './screens/ResultsScreen.svelte';
  import SelectScreen from './screens/SelectScreen.svelte';
  import SettingsScreen from './screens/SettingsScreen.svelte';
  import TitleScreen from './screens/TitleScreen.svelte';
  import { STRINGS } from './strings';
  import './theme.css';

  type Props = {
    screen: Readable<Screen>;
    select: Readable<SelectState>;
    audio: Readable<AudioSettings>;
    bindings: Readable<Bindings>;
    portraits: Readable<Partial<Record<CharacterId, Portrait>>>;
    online: Readable<OnlineView>;
    onlineCursor: Readable<number>;
    account: Readable<AccountView>;
    actions: UiActions;
  };
  let {
    screen,
    select,
    audio,
    bindings,
    portraits,
    online,
    onlineCursor,
    account,
    actions,
  }: Props = $props();

  // Online match trouble, shown over the court.
  const banner = $derived.by(() => {
    if ($screen.name !== 'match' || $screen.mode !== 'online') return null;
    if ($online.status === 'reconnecting') return STRINGS.online.reconnecting;
    if (!$online.isOpponentConnected) return STRINGS.online.rivalDropped;
    return null;
  });

  let viewportWidth = $state(LOGICAL_WIDTH_PX);
  let viewportHeight = $state(LOGICAL_HEIGHT_PX);
  // Same letterbox as the canvas, so the UI lines up with the game underneath.
  const box = $derived(fitLetterbox(viewportWidth, viewportHeight));
</script>

<svelte:window bind:innerWidth={viewportWidth} bind:innerHeight={viewportHeight} />

<div
  class="stage"
  data-screen={$screen.name}
  style:left="{box.leftPx}px"
  style:top="{box.topPx}px"
  style:scale={box.scale}
>
  {#if $screen.name === 'title'}
    <TitleScreen
      onplay={actions.play}
      onsettings={actions.openSettings}
      onaccount={$account.status === 'off' ? null : actions.openAccount}
    />
  {:else if $screen.name === 'account'}
    <AccountScreen
      view={$account}
      onretry={actions.retryAccount}
      onsignin={actions.signIn}
      onsignout={actions.signOut}
      onrename={actions.rename}
      onback={actions.back}
    />
  {:else if $screen.name === 'modeSelect'}
    <ModeSelectScreen onchoose={actions.chooseMode} onback={actions.back} />
  {:else if $screen.name === 'select'}
    <SelectScreen select={$select} portraits={$portraits} onpick={actions.pickCard} />
  {:else if $screen.name === 'paused'}
    <PauseScreen
      onresume={actions.resume}
      onsettings={actions.openSettings}
      onquit={actions.quitToMenu}
    />
  {:else if $screen.name === 'results'}
    <ResultsScreen
      mode={$screen.mode}
      winner={$screen.winner}
      score={$screen.score}
      onrematch={actions.rematch}
      onpickagain={actions.pickAgain}
      onmenu={actions.quitToMenu}
    />
  {:else if $screen.name === 'online'}
    <OnlineMenuScreen
      onquickmatch={actions.quickMatch}
      oncreate={actions.createRoom}
      onjoin={actions.openJoin}
      onback={actions.back}
    />
  {:else if $screen.name === 'onlineJoin'}
    <OnlineJoinScreen onjoin={actions.joinRoom} onback={actions.back} />
  {:else if $screen.name === 'onlineRoom'}
    <OnlineRoomScreen
      view={$online}
      cursor={$onlineCursor}
      portraits={$portraits}
      onpick={actions.pickOnlineCard}
      onleave={actions.leaveOnline}
    />
  {:else if $screen.name === 'onlineResults'}
    <OnlineResultsScreen
      view={$online}
      onrematch={actions.onlineRematch}
      onmenu={actions.leaveOnline}
    />
  {:else if $screen.name === 'settings'}
    <SettingsScreen
      audio={$audio}
      bindings={$bindings}
      onvolume={actions.setVolume}
      onmute={actions.setMuted}
      onrebind={actions.rebind}
      onresetcontrols={actions.resetControls}
      onback={actions.back}
    />
  {/if}
  {#if banner}<OnlineBanner message={banner} />{/if}
  {#if $audio.isMuted}<MuteBadge />{/if}
</div>

<style>
  .stage {
    position: absolute;
    width: 800px;
    height: 500px;
    transform-origin: 0 0;
    overflow: hidden;
    font-family: var(--font-game);
    /* The pixel font has one weight: never fake bold or slanted pixels. */
    font-synthesis: none;
    /* Frames and sprite images scale up as crisp pixels (inherited). */
    image-rendering: pixelated;
    pointer-events: auto;
    user-select: none;
  }

  /* During play the canvas gets the pointer; only overlays catch clicks. */
  .stage[data-screen='match'] {
    pointer-events: none;
  }
</style>
