import { constants } from '@zodiac/sim';
import { Text } from 'pixi.js';
import { mount } from 'svelte';

import { boundCodes } from './input/bindings';
import { createKeyboard } from './input/keyboard';
import { connectedGamepads, createLocalInput } from './input/local-input';
import { startGameLoop } from './loop/game-loop';
import { cpuInputSource, createOfflineMatch } from './loop/offline-match';
import { createRenderer } from './render/create-renderer';
import { createSpriteShowcase } from './render/sprite-showcase';
import { createBindingsStore } from './state/bindings';
import App from './ui/App.svelte';

// Composition root: the only module that knows about every layer (frontend.md).
const gameHost = document.getElementById('game');
const uiHost = document.getElementById('ui');
if (!gameHost || !uiHost) throw new Error('index.html is missing #game or #ui');

const renderer = await createRenderer(gameHost);
await createSpriteShowcase(renderer.app);
mount(App, { target: uiHost, props: { version: '0.0.0' } });

const bindings = createBindingsStore(localStorage);
const keyboard = createKeyboard();
keyboard.capture(boundCodes(bindings.get()));
const input = createLocalInput(keyboard, connectedGamepads, bindings.get);

// Until the match renderer (P2.3): you (any key set or gamepad) vs the CPU, at 60 Hz.
const seed = 1;
const match = createOfflineMatch(
  { seed, characters: ['ox', 'snake'], winScore: constants.DEFAULT_WIN_SCORE },
  [() => input.read(0, 'solo'), cpuInputSource(seed, 1)],
);
const status = new Text({ text: '', style: { fill: '#ffffff', fontSize: 14 } });
status.position.set(8, 478);
renderer.app.stage.addChild(status);

startGameLoop({
  tick: () => {
    input.poll();
    if (match.state.phase.kind !== 'over') match.step();
  },
  render: () => {
    const { frame, score } = match.state;
    const you = match.state.players[0];
    status.text = `frame ${frame} · ${score[0]}–${score[1]} · you x ${Math.round(you.x)} y ${Math.round(you.y)}`;
    renderer.render();
  },
});
