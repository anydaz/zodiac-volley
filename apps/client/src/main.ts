import { mount } from 'svelte';

import { createRenderer } from './render/create-renderer';
import { createSpriteShowcase } from './render/sprite-showcase';
import App from './ui/App.svelte';

// Composition root: the only module that knows about every layer (frontend.md).
const gameHost = document.getElementById('game');
const uiHost = document.getElementById('ui');
if (!gameHost || !uiHost) throw new Error('index.html is missing #game or #ui');

const renderer = await createRenderer(gameHost);
await createSpriteShowcase(renderer.app);
mount(App, { target: uiHost, props: { version: '0.0.0' } });
