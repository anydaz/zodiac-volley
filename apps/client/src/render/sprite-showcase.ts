import { Container, Graphics, Text, type Application } from 'pixi.js';

import { ANIMATION_NAMES, type AnimationName } from '../assets/animations';
import { loadCharacter } from '../assets/load-character';
import type { CharacterId } from '../assets/manifest';
import { LOGICAL_WIDTH_PX } from '../lib/letterbox';
import { createCharacterView, type CharacterView, type Facing } from './create-character-view';
import { hitboxCentreAboveFeetPx, hitboxRadiusPx } from './temp-hitbox';

// Temporary scene (PLAN A3) until the real renderer (P2.3) and the Sprite Lab (A5):
// shows the exported sprites on the court at game scale, with their hitboxes.
const GROUND_Y_PX = 440;
const NET_TOP_Y_PX = 290;
const CYCLE_MS = 1600;

const PLACEMENTS: readonly { id: CharacterId; xPx: number; facing: Facing }[] = [
  { id: 'ox', xPx: 220, facing: 1 },
  { id: 'snake', xPx: 580, facing: -1 },
];

export type SpriteShowcase = { destroy: () => void };

/** Cycles every animation on Ox and Snake. Keys 1–9 pick one, H toggles hitboxes. */
export async function createSpriteShowcase(app: Application): Promise<SpriteShowcase> {
  const root = new Container();
  const net = new Graphics()
    .rect(LOGICAL_WIDTH_PX / 2 - 5, NET_TOP_Y_PX, 10, GROUND_Y_PX - NET_TOP_Y_PX)
    .fill('#f4f4f4');
  const hitboxes = new Graphics();
  const label = new Text({
    text: '',
    style: { fill: '#ffffff', fontFamily: 'system-ui, sans-serif', fontSize: 20 },
  });
  label.anchor.set(0.5, 0);
  label.position.set(LOGICAL_WIDTH_PX / 2, 24);

  const views: { id: CharacterId; view: CharacterView }[] = [];
  for (const p of PLACEMENTS) {
    const view = createCharacterView(await loadCharacter(p.id), p.facing);
    view.sprite.position.set(p.xPx, GROUND_Y_PX);
    views.push({ id: p.id, view });
  }
  root.addChild(net, ...views.map((v) => v.view.sprite), hitboxes, label);
  app.stage.addChild(root);

  let index = 0;
  const show = (name: AnimationName): void => {
    for (const { view } of views) view.play(name);
    label.text = `${name}   ·   keys 1–9 pick, H hitboxes`;
    const isDiving = name.startsWith('dive');
    hitboxes.clear();
    PLACEMENTS.forEach((p) => {
      hitboxes
        .circle(p.xPx, GROUND_Y_PX - hitboxCentreAboveFeetPx(p.id, isDiving), hitboxRadiusPx(p.id))
        .stroke({ color: '#ff00ff', width: 2, alpha: 0.8 });
    });
  };
  const next = (): void => {
    index = (index + 1) % ANIMATION_NAMES.length;
    show(ANIMATION_NAMES[index] ?? 'idle');
  };
  show('idle');

  let timer = window.setInterval(next, CYCLE_MS);
  const onKey = (e: KeyboardEvent): void => {
    if (e.key.toLowerCase() === 'h') {
      hitboxes.visible = !hitboxes.visible;
      return;
    }
    const picked = ANIMATION_NAMES[Number(e.key) - 1];
    if (!picked) return;
    index = ANIMATION_NAMES.indexOf(picked);
    show(picked);
    window.clearInterval(timer);
    timer = window.setInterval(next, CYCLE_MS);
  };
  window.addEventListener('keydown', onKey);

  return {
    destroy: () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
      for (const { view } of views) view.destroy();
      root.destroy({ children: true });
    },
  };
}
