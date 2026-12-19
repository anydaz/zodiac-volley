<script lang="ts">
  import type { CharacterId } from '@zodiac/sim';
  import { Application } from 'pixi.js';
  import { onMount } from 'svelte';

  import { loadSpriteLibrary, matchReadySheet } from '../../assets/sprite-library';
  import { DEFAULT_BINDINGS } from '../../input/bindings';
  import type { Portrait } from '../../lib/portrait';
  import { createAnimalArt } from '../../render/animal-art';
  import { renderPortraits } from '../../render/portraits';
  import type { SelectState } from '../../state/character-select';
  import type { GameMode } from '../../state/screen';
  import ModeSelectScreen from '../../ui/screens/ModeSelectScreen.svelte';
  import PauseScreen from '../../ui/screens/PauseScreen.svelte';
  import ResultsScreen from '../../ui/screens/ResultsScreen.svelte';
  import SelectScreen from '../../ui/screens/SelectScreen.svelte';
  import SettingsScreen from '../../ui/screens/SettingsScreen.svelte';
  import TitleScreen from '../../ui/screens/TitleScreen.svelte';
  import '../../ui/theme.css';

  // P2.6 UI screens on an 800×500 stage, over a plain sky instead of the live game.

  type Props = {
    screen: 'title' | 'modeSelect' | 'select' | 'pause' | 'results' | 'settings';
    mode?: GameMode;
    select?: SelectState;
    winner?: 0 | 1;
    isMuted?: boolean;
  };
  let { screen, mode = 'cpu', select, winner = 0, isMuted = false }: Props = $props();

  const noop = (): void => undefined;
  let portraits: Partial<Record<CharacterId, Portrait>> = $state({});

  onMount(() => {
    if (screen !== 'select') return;
    const app = new Application();
    const art = createAnimalArt();
    let isMounted = true;
    void app
      .init({ width: 1, height: 1, backgroundAlpha: 0, antialias: true })
      .then(() => loadSpriteLibrary())
      .then((library) =>
        renderPortraits(app.renderer, art, 2, (id) => matchReadySheet(library, id)),
      )
      .then((urls) => {
        if (isMounted) portraits = urls;
      })
      .finally(() => {
        art.destroy();
        app.destroy(true);
      });
    return () => {
      isMounted = false;
    };
  });
</script>

<div class="stage">
  {#if screen === 'title'}
    <TitleScreen onplay={noop} onsettings={noop} onaccount={null} />
  {:else if screen === 'modeSelect'}
    <ModeSelectScreen onchoose={noop} onback={noop} />
  {:else if screen === 'select' && select}
    <SelectScreen {select} {portraits} onpick={noop} />
  {:else if screen === 'pause'}
    <PauseScreen onresume={noop} onsettings={noop} onquit={noop} />
  {:else if screen === 'results'}
    <ResultsScreen
      {mode}
      {winner}
      score={winner === 0 ? [15, 9] : [11, 15]}
      onrematch={noop}
      onpickagain={noop}
      onmenu={noop}
    />
  {:else if screen === 'settings'}
    <SettingsScreen
      audio={{ volume: 0.8, isMuted }}
      bindings={DEFAULT_BINDINGS}
      onvolume={noop}
      onmute={noop}
      onrebind={noop}
      onresetcontrols={noop}
      onback={noop}
    />
  {/if}
</div>

<style>
  .stage {
    position: relative;
    width: 800px;
    height: 500px;
    overflow: hidden;
    font-family: var(--font-game);
    background: linear-gradient(#4fb3f6, #bfe8ff 88%, #f3d58c 88%);
  }
</style>
