import {
  CHARACTERS,
  constants,
  cooldownFramesOf,
  FRAMES_PER_SECOND,
  type Side,
  type SimState,
} from '@zodiac/sim';
import { Container, Graphics, Text } from 'pixi.js';

import { CHARACTER_ART } from '../assets/character-art';
import { createLabel, GAME_FONT, setLabel } from './label';
import type { MatchText } from './match-text';

const { WORLD_WIDTH } = constants;

const PANEL_Y = 48;
const PANEL_INSET_X = 44;
const RING_RADIUS = 26;
const READY_COLOR = '#ffe14d';
const CHARGING_COLOR = '#8fd3ff';
const MESSAGE_Y = 170;

export type HudView = {
  draw: (state: SimState, tick: number) => void;
  destroy: () => void;
};

type SkillPanel = {
  draw: (state: SimState, tick: number) => void;
};

const secondsLeft = (frames: number): number => Math.ceil(frames / FRAMES_PER_SECOND);

/** Skill cooldown ring, emoji, score and skill status for one side. */
function createSkillPanel(root: Container, side: Side, state: SimState, text: MatchText) {
  const isLeft = side === 0;
  const x = isLeft ? PANEL_INSET_X : WORLD_WIDTH - PANEL_INSET_X;
  const character = state.players[side].character;
  const fullCooldownFrames = cooldownFramesOf(CHARACTERS[character].skill);
  const skillName = text.skillName(character);

  const ring = new Graphics();
  const emoji = new Text({
    text: CHARACTER_ART[character].emoji,
    style: { fontFamily: `${GAME_FONT}, "Apple Color Emoji", "Segoe UI Emoji"`, fontSize: 26 },
  });
  emoji.anchor.set(0.5);
  emoji.position.set(x, PANEL_Y + 1);
  const score = createLabel(44, READY_COLOR, isLeft ? 'left' : 'right');
  score.position.set(isLeft ? x + 42 : x - 42, PANEL_Y);
  const status = createLabel(13, '#ffffff', isLeft ? 'left' : 'right', '700');
  status.position.set(isLeft ? 16 : WORLD_WIDTH - 16, PANEL_Y + 46);
  root.addChild(ring, emoji, score, status);

  let wasReady: boolean | null = null;

  const panel: SkillPanel = {
    draw: (s, tick) => {
      const cooldown = s.players[side].skillCooldownFrames;
      const isReady = cooldown === 0;
      const charged = 1 - cooldown / fullCooldownFrames;

      ring.clear();
      ring.circle(x, PANEL_Y, RING_RADIUS + 4).fill({ color: '#2b2b4a', alpha: 0.65 });
      const start = -Math.PI / 2;
      ring
        .moveTo(x, PANEL_Y - RING_RADIUS)
        .arc(x, PANEL_Y, RING_RADIUS, start, start + charged * Math.PI * 2)
        .stroke({ color: isReady ? READY_COLOR : CHARGING_COLOR, width: 5, cap: 'round' });
      if (isReady) {
        const pulse = RING_RADIUS + 6 + Math.sin(tick * 0.2) * 2;
        ring.circle(x, PANEL_Y, pulse).stroke({ color: READY_COLOR, alpha: 0.6, width: 2 });
      }

      setLabel(score, String(s.score[side]));
      setLabel(
        status,
        `${skillName} · ${isReady ? text.skillReady : text.seconds(String(secondsLeft(cooldown)))}`,
      );
      if (isReady !== wasReady) {
        status.style.fill = isReady ? READY_COLOR : '#ffffff';
        wasReady = isReady;
      }
    },
  };
  return panel;
}

/** Scores, skill cooldowns, effect banners and the serve / point message. */
export function createHudView(layer: Container, state: SimState, text: MatchText): HudView {
  const root = new Container();
  const panels = [createSkillPanel(root, 0, state, text), createSkillPanel(root, 1, state, text)];

  const firstTo = createLabel(14, '#ffffff');
  firstTo.alpha = 0.85;
  firstTo.position.set(WORLD_WIDTH / 2, 22);
  setLabel(firstTo, text.firstTo(state.config.winScore));
  const plowBanner = createLabel(15, '#f3d58c', 'center', '700');
  plowBanner.position.set(WORLD_WIDTH / 2, 46);
  const windBanner = createLabel(15, '#cfefff', 'center', '700');
  const message = createLabel(44, '#ffffff');
  message.position.set(WORLD_WIDTH / 2, MESSAGE_Y);
  root.addChild(firstTo, plowBanner, windBanner, message);
  layer.addChild(root);

  return {
    draw: (s, tick) => {
      for (const panel of panels) panel.draw(s, tick);

      const plow = s.effects.findLast((e) => e.kind === 'plow');
      const wind = s.effects.findLast((e) => e.kind === 'stormWind');
      plowBanner.visible = plow !== undefined;
      if (plow) {
        const owner = s.players[plow.owner].character;
        setLabel(plowBanner, text.plowBanner(owner, secondsLeft(plow.framesLeft)));
      }
      windBanner.visible = wind !== undefined;
      if (wind) {
        windBanner.position.set(WORLD_WIDTH / 2, plow ? 68 : 46);
        setLabel(windBanner, text.windBanner(wind.dir, secondsLeft(wind.framesLeft)));
      }

      const phase = s.phase;
      const shown =
        phase.kind === 'serve'
          ? text.ready
          : phase.kind === 'point'
            ? text.pointScored(phase.scorer)
            : null;
      message.visible = shown !== null;
      if (shown !== null) {
        setLabel(message, shown);
        message.scale.set(1 + Math.sin(tick * 0.15) * 0.04);
      }
    },
    destroy: () => root.destroy({ children: true }),
  };
}
