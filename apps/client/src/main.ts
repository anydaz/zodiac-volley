import { constants } from '@zodiac/sim';
import { mount } from 'svelte';

import { createAudio } from './audio/audio';
import { boundCodes } from './input/bindings';
import { createKeyboard } from './input/keyboard';
import { connectedGamepads, createLocalInput } from './input/local-input';
import { startGameLoop } from './loop/game-loop';
import { cpuInputSource, createOfflineMatch } from './loop/offline-match';
import { createPresenter } from './loop/presenter';
import { createRenderer } from './render/create-renderer';
import type { MatchText } from './render/match-text';
import { createMatchView } from './render/match-view';
import { createScene } from './render/scene';
import { createAudioSettingsStore } from './state/audio-settings';
import { createBindingsStore } from './state/bindings';
import App from './ui/App.svelte';
import { matchText } from './ui/strings';

// Composition root: the only module that knows about every layer (frontend.md).
const gameHost = document.getElementById('game');
const uiHost = document.getElementById('ui');
if (!gameHost || !uiHost) throw new Error('index.html is missing #game or #ui');

const renderer = await createRenderer(gameHost);
const scene = createScene(renderer.app.stage);
mount(App, { target: uiHost, props: { version: '0.0.0' } });

const audioSettings = createAudioSettingsStore(localStorage);
const audio = createAudio(audioSettings.get());
audioSettings.subscribe(audio.apply);
// Until the settings screen (P2.6): M toggles mute, like the prototype.
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) audioSettings.toggleMute();
});

const bindings = createBindingsStore(localStorage);
const keyboard = createKeyboard();
keyboard.capture(boundCodes(bindings.get()));
const input = createLocalInput(keyboard, connectedGamepads, bindings.get);

// Until the menus (P2.6): you (any key set or gamepad) vs the CPU.
const seed = 1;
const match = createOfflineMatch(
  { seed, characters: ['ox', 'snake'], winScore: constants.DEFAULT_WIN_SCORE },
  [() => input.read(0, 'solo'), cpuInputSource(seed, 1)],
);
const text: MatchText = matchText(true);
const view = createMatchView(scene, match.state, text);
const presenter = createPresenter([view.showEvent, audio.playEvent]);

startGameLoop({
  tick: () => {
    scene.advance();
    input.poll();
    const events = match.step();
    presenter.present(events, match.state);
    view.afterStep(match.state);
  },
  render: () => {
    view.draw(match.state);
    renderer.render();
  },
});
