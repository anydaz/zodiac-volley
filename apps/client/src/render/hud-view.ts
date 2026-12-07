import {
  CHARACTERS,
  constants,
  cooldownFramesOf,
  FRAMES_PER_SECOND,
  isSkillArmed,
  skillConditionMet,
  type Side,
  type SimState,
} from '@zodiac/sim';
import { Container, Graphics, Sprite, Text } from 'pixi.js';

import { SPRITE_SCALE } from '../assets/animations';
import { CHARACTER_ART } from '../assets/character-art';
import type { PixelFont } from '../assets/pixel-font';
import type { MatchText } from './match-text';
import { createPixelText } from './pixel-text';
import type { SpriteChoice } from './player-view';

const { WORLD_WIDTH } = constants;

const PANEL_Y = 48;
const PANEL_INSET_X = 44;
const READY_COLOR = '#ffe14d';
const READY_LIGHT = '#fff2a8';
const CHARGING_COLOR = '#8fd3ff';
const CHARGING_LIGHT = '#c4ecff';
/** Charged, but the skill can't be used right now (e.g. the ball is on the other side). */
const BLOCKED_COLOR = '#9a9aae';
const BLOCKED_LIGHT = '#c9c9d6';
/** Armed: the skill was used and waits to go off (the cooldown already runs). */
const ARMED_COLOR = '#ffa64d';
const TRACK_COLOR = '#4a4a72';
const OUTLINE_COLOR = '#2b2b4a';
const MESSAGE_Y = 170;
/** Ticks per frame of the idle animation in the ring. */
const PORTRAIT_FRAME_TICKS = 12;
/** The ready halo blinks on for half of this many ticks. */
const READY_BLINK_TICKS = 30;

/** Ring radii in art px (1 art px = 2 world px), measured to each pixel's middle. */
const RING = { window: 12, inner: 13, outer: 14.5, outline: 15.5, halo: 16.5 } as const;

type RingCell = {
  /** Art px offset of the pixel from the ring centre. */
  readonly x: number;
  readonly y: number;
  readonly band: 'window' | 'inner' | 'outer' | 'outline' | 'halo';
  /** Where on the ring it sits: 0 at the top, growing clockwise to 1. */
  readonly turn: number;
};

/** Every art pixel of the ring, sorted into bands. Computed once. */
export function ringCells(): RingCell[] {
  const cells: RingCell[] = [];
  const reach = Math.ceil(RING.halo);
  for (let y = -reach; y < reach; y++) {
    for (let x = -reach; x < reach; x++) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      const d = Math.hypot(cx, cy);
      const band =
        d <= RING.window
          ? 'window'
          : d <= RING.inner
            ? 'inner'
            : d <= RING.outer
              ? 'outer'
              : d <= RING.outline
                ? 'outline'
                : d <= RING.halo
                  ? 'halo'
                  : null;
      if (!band) continue;
      const turn = (Math.atan2(cx, -cy) / (Math.PI * 2) + 1) % 1;
      cells.push({ x, y, band, turn });
    }
  }
  return cells;
}

export type HudView = {
  draw: (state: SimState, tick: number) => void;
  destroy: () => void;
};

const secondsLeft = (frames: number): number => Math.ceil(frames / FRAMES_PER_SECOND);

/** Skill cooldown ring with the animal's head, score and skill status for one side. */
function createSkillPanel(
  root: Container,
  font: PixelFont,
  side: Side,
  state: SimState,
  text: MatchText,
  spriteFor: SpriteChoice,
) {
  const isLeft = side === 0;
  const x = isLeft ? PANEL_INSET_X : WORLD_WIDTH - PANEL_INSET_X;
  const character = state.players[side].character;
  const art = CHARACTER_ART[character];
  const fullCooldownFrames = cooldownFramesOf(CHARACTERS[character].skill);
  const skillName = text.skillName(character);
  const cells = ringCells();

  const backing = new Graphics();
  for (const c of cells) {
    if (c.band === 'window') backing.rect(x + c.x * 2, PANEL_Y + c.y * 2, 2, 2);
  }
  backing.fill({ color: OUTLINE_COLOR, alpha: 0.65 });

  // The head: the idle animation, cut to the ring's window.
  const head = new Sprite();
  head.anchor.set(art.hudHead.x / 64, art.hudHead.y / 64);
  head.scale.set(SPRITE_SCALE * (isLeft ? 1 : -1), SPRITE_SCALE);
  head.position.set(x, PANEL_Y);
  head.roundPixels = true;
  const headWindow = new Graphics();
  for (const c of cells) {
    if (c.band === 'window') headWindow.rect(x + c.x * 2, PANEL_Y + c.y * 2, 2, 2);
  }
  headWindow.fill('#ffffff');
  head.mask = headWindow;
  const emoji = new Text({
    text: art.emoji,
    style: { fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", sans-serif', fontSize: 26 },
  });
  emoji.anchor.set(0.5);
  emoji.position.set(x, PANEL_Y + 1);

  const ring = new Graphics();
  const score = createPixelText(font, {
    scale: 4,
    color: READY_COLOR,
    align: isLeft ? 'left' : 'right',
  });
  score.root.position.set(isLeft ? x + 42 : x - 42, PANEL_Y);
  const status = createPixelText(font, { align: isLeft ? 'left' : 'right' });
  status.root.position.set(isLeft ? 12 : WORLD_WIDTH - 12, PANEL_Y + 44);
  root.addChild(backing, head, headWindow, emoji, ring, score.root, status.root);

  /** What the ring shows now; it is redrawn only when this changes. */
  let drawn = '';

  return {
    draw: (s: SimState, tick: number) => {
      const cooldown = s.players[side].skillCooldownFrames;
      const isReady = cooldown === 0;
      const isBlocked = isReady && !skillConditionMet(s, side);
      const charged = 1 - cooldown / fullCooldownFrames;

      const idle = spriteFor(character)?.idle;
      const frame = idle?.[Math.floor(tick / PORTRAIT_FRAME_TICKS) % idle.length];
      head.visible = frame !== undefined;
      emoji.visible = !head.visible;
      if (frame && head.texture !== frame.texture) head.texture = frame.texture;

      const showHalo = isReady && !isBlocked && tick % READY_BLINK_TICKS < READY_BLINK_TICKS / 2;
      const key = `${isReady}:${isBlocked}:${showHalo}:${cells.filter((c) => c.turn < charged).length}`;
      if (key !== drawn) {
        drawn = key;
        ring.clear();
        const paint = (band: RingCell['band'], color: string, lit?: boolean) => {
          let any = false;
          for (const c of cells) {
            if (c.band !== band || (lit !== undefined && c.turn < charged !== lit)) continue;
            ring.rect(x + c.x * 2, PANEL_Y + c.y * 2, 2, 2);
            any = true;
          }
          if (any) ring.fill(color);
        };
        paint('outline', OUTLINE_COLOR);
        paint('outer', TRACK_COLOR, false);
        paint('inner', TRACK_COLOR, false);
        const [color, light] = isBlocked
          ? [BLOCKED_COLOR, BLOCKED_LIGHT]
          : isReady
            ? [READY_COLOR, READY_LIGHT]
            : [CHARGING_COLOR, CHARGING_LIGHT];
        paint('outer', color, true);
        paint('inner', light, true);
        if (showHalo) paint('halo', READY_COLOR);
      }

      score.set(String(s.score[side]));
      const isArmed = isSkillArmed(s, side);
      const state = isArmed
        ? text.skillArmed
        : isReady
          ? text.skillReady
          : text.seconds(String(secondsLeft(cooldown)));
      status.set(`${skillName} · ${state}`);
      status.setColor(
        isArmed ? ARMED_COLOR : isBlocked ? BLOCKED_LIGHT : isReady ? READY_COLOR : '#ffffff',
      );
    },
  };
}

/** Scores, skill cooldowns, effect banners and the serve / point message, in the pixel font. */
export function createHudView(
  layer: Container,
  font: PixelFont,
  state: SimState,
  text: MatchText,
  spriteFor: SpriteChoice,
): HudView {
  const root = new Container();
  const panels = ([0, 1] as const).map((side) =>
    createSkillPanel(root, font, side, state, text, spriteFor),
  );

  const firstTo = createPixelText(font);
  firstTo.root.alpha = 0.85;
  firstTo.root.position.set(WORLD_WIDTH / 2, 22);
  firstTo.set(text.firstTo(state.config.winScore));
  const plowBanner = createPixelText(font, { color: '#f3d58c' });
  plowBanner.root.position.set(WORLD_WIDTH / 2, 46);
  const windBanner = createPixelText(font, { color: '#cfefff' });
  const message = createPixelText(font, { scale: 4 });
  root.addChild(firstTo.root, plowBanner.root, windBanner.root, message.root);
  layer.addChild(root);

  return {
    draw: (s, tick) => {
      for (const panel of panels) panel.draw(s, tick);

      const plow = s.effects.findLast((e) => e.kind === 'plow');
      const wind = s.effects.findLast((e) => e.kind === 'stormWind');
      plowBanner.root.visible = plow !== undefined;
      if (plow) {
        const owner = s.players[plow.owner].character;
        plowBanner.set(text.plowBanner(owner, secondsLeft(plow.framesLeft)));
      }
      windBanner.root.visible = wind !== undefined;
      if (wind) {
        windBanner.root.position.set(WORLD_WIDTH / 2, plow ? 68 : 46);
        windBanner.set(text.windBanner(wind.dir, secondsLeft(wind.framesLeft)));
      }

      const phase = s.phase;
      const shown =
        phase.kind === 'serve'
          ? text.ready
          : phase.kind === 'point'
            ? text.pointScored(phase.scorer)
            : null;
      message.root.visible = shown !== null;
      if (shown !== null) {
        message.set(shown);
        // A gentle bob, in whole art px.
        message.root.position.set(
          WORLD_WIDTH / 2,
          MESSAGE_Y + Math.round(Math.sin(tick * 0.15)) * 2,
        );
      }
    },
    destroy: () => root.destroy({ children: true }),
  };
}
