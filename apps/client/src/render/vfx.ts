import { constants, hitboxRadius, type Side, type SimState } from '@zodiac/sim';
import { Graphics, type Container } from 'pixi.js';

import type { PixelFont } from '../assets/pixel-font';
import { createPixelText, type PixelText } from './pixel-text';
import type { Layers } from './layers';

const { GROUND_Y, WORLD_WIDTH } = constants;

// Pool sizes: the most of each the prototype ever shows at once, with headroom.
const PARTICLE_POOL_SIZE = 160;
const POPUP_POOL_SIZE = 8;
const WIND_LINE_COUNT = 26;

/** Particles shrink and fade over this many frames (prototype). */
const PARTICLE_FADE_FRAMES = 22;
/** Per-frame drag on particle velocity. */
const PARTICLE_DRAG = 0.92;
const POPUP_FRAMES = 70;
const POPUP_FADE_FRAMES = 20;
const POPUP_RISE_PX = 0.5;
const BEAM_FRAMES = 16;

type Particle = {
  view: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
};

type Popup = { view: Container; text: PixelText; y: number; life: number };

type Beam = { owner: Side; life: number };

type WindLine = { x: number; y: number; length: number; speed: number };

export type Vfx = {
  /** Spike impact: sparks flying out from the ball. */
  sparks: (x: number, y: number) => void;
  /** Ox stomp: dust kicked up along the sand (or the floor at `y`, on a Goat's Mountain). */
  dust: (x: number, y?: number) => void;
  /** One sparkle drifting down behind a Moon Leap. */
  moonTrail: (x: number, y: number) => void;
  /** Moon Leap heavy spike: a burst of moon sparkles. */
  moonPuff: (x: number, y: number) => void;
  /** Tiger's roar: sound rings bursting out of its mouth. */
  roarBurst: (x: number, y: number) => void;
  /** The roar's shockwave front on the floor at (x, y): sand kicked up in a rolling ripple. */
  roarRipple: (x: number, y: number) => void;
  /** Pig's belly-flop: a wave of mud thrown from (x, y) over the net toward `dir`. */
  mudSplash: (x: number, y: number, dir: 1 | -1) => void;
  /** A squelch in the mud at a player's feet (x, y): a few brown blobs. */
  mudSplat: (x: number, y: number) => void;
  /** Dog's spit: a drop or two of drool falling from its mouth at (x, y). */
  drool: (x: number, y: number) => void;
  /** Dog's spit scored: a pink heart of sparkles rising from (x, y). */
  heartPop: (x: number, y: number) => void;
  /** Rat's ball splitting: a puff of smoke the two balls fly out of. */
  smokePuff: (x: number, y: number) => void;
  /** A Rat's fake ball popping. */
  pop: (x: number, y: number) => void;
  /** Text rising over a player. */
  popup: (x: number, y: number, text: string, color: string) => void;
  /** Stone Gaze glare from `owner` to the opponent. */
  beam: (owner: Side) => void;
  /** Screen shake; a bigger hit replaces a smaller one. */
  shake: (amountPx: number) => void;
  /** Removes particles, popups and beams (the court resets between rallies). */
  clear: () => void;
  /** Once per simulated frame: particles, popups, beams and shake age. */
  afterStep: (state: SimState) => void;
  draw: (state: SimState) => void;
  destroy: () => void;
};

/** Sparkles in a Dog's heart pop, and how big the heart is (px per curve unit). */
const HEART_POINTS = 24;
const HEART_SCALE = 1.6;

export function createVfx(layers: Layers, font: PixelFont): Vfx {
  const particles: Particle[] = Array.from({ length: PARTICLE_POOL_SIZE }, () => {
    const view = new Graphics().circle(0, 0, 1).fill('#ffffff');
    view.visible = false;
    layers.particles.addChild(view);
    return { view, x: 0, y: 0, vx: 0, vy: 0, life: 0 };
  });
  const popups: Popup[] = Array.from({ length: POPUP_POOL_SIZE }, () => {
    const text = createPixelText(font, { color: '#ffe14d' });
    text.root.visible = false;
    layers.popups.addChild(text.root);
    return { view: text.root, text, y: 0, life: 0 };
  });
  const beams: Beam[] = [];
  const beamView = new Graphics();
  layers.beams.addChild(beamView);
  const windLines: WindLine[] = Array.from({ length: WIND_LINE_COUNT }, () => ({
    x: Math.random() * WORLD_WIDTH,
    y: 20 + Math.random() * 400,
    length: 30 + Math.random() * 60,
    speed: 8 + Math.random() * 8,
  }));
  const windView = new Graphics();
  layers.weather.addChild(windView);
  let shakePx = 0;

  const spawn = (x: number, y: number, vx: number, vy: number, life: number, color: string) => {
    // Reuse the oldest-dying slot when the pool is full.
    let slot = particles[0];
    for (const p of particles) {
      if (p.life <= 0) {
        slot = p;
        break;
      }
      if (slot && p.life < slot.life) slot = p;
    }
    if (!slot) return;
    Object.assign(slot, { x, y, vx, vy, life });
    slot.view.tint = color;
    slot.view.visible = true;
  };

  const stormWindOf = (state: SimState) => {
    for (let i = state.effects.length - 1; i >= 0; i--) {
      const effect = state.effects[i];
      if (effect?.kind === 'stormWind') return effect;
    }
    return null;
  };

  return {
    sparks: (x, y) => {
      for (let i = 0; i < 14; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 4;
        spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 22, '#fff078');
      }
    },
    dust: (x, y = GROUND_Y) => {
      for (let i = 0; i < 20; i++) {
        const vx = (Math.random() - 0.5) * 6;
        spawn(x + (Math.random() - 0.5) * 60, y, vx, -Math.random() * 5, 30, '#d2aa64');
      }
    },
    moonTrail: (x, y) => spawn(x, y, 0, 0.5, 25, '#fffac8'),
    moonPuff: (x, y) => {
      for (let i = 0; i < 10; i++) {
        // Mostly sideways and down, with the ball.
        const angle = Math.PI * (0.05 + Math.random() * 0.9);
        const speed = 1.5 + Math.random() * 2.5;
        spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 24, '#fffac8');
      }
    },
    roarBurst: (x, y) => {
      for (let ring = 0; ring < 3; ring++) {
        for (let i = 0; i < 12; i++) {
          // Rings of orange and cream flying out, the later ones slower so they trail.
          const angle = (i / 12) * Math.PI * 2;
          const speed = 4.5 - ring * 1.2;
          const color = ring % 2 === 0 ? '#ff8a1e' : '#ffe0b0';
          spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 20, color);
        }
      }
    },
    roarRipple: (x, y) => {
      for (let i = 0; i < 4; i++) {
        // Sand thrown up and forward over the wave front, with a few orange shock sparks.
        const color = i === 0 ? '#ff8a1e' : '#d2aa64';
        spawn(
          x + (Math.random() - 0.5) * 16,
          y,
          (Math.random() - 0.5) * 2,
          -2 - Math.random() * 3,
          18,
          color,
        );
      }
    },
    mudSplash: (x, y, dir) => {
      for (let i = 0; i < 36; i++) {
        // Thrown high and far toward the opponent: it rains down over their half.
        const speed = 6 + Math.random() * 9;
        const lift = 6 + Math.random() * 6;
        const color = i % 3 === 0 ? '#a87b52' : '#7c5432';
        spawn(x + (Math.random() - 0.5) * 30, y, dir * speed * 0.6, -lift, 40, color);
      }
    },
    mudSplat: (x, y) => {
      for (let i = 0; i < 6; i++) {
        const color = i % 2 === 0 ? '#7c5432' : '#a87b52';
        spawn(
          x + (Math.random() - 0.5) * 24,
          y,
          (Math.random() - 0.5) * 3,
          -1 - Math.random() * 2.5,
          16,
          color,
        );
      }
    },
    drool: (x, y) => {
      for (let i = 0; i < 3; i++) {
        spawn(
          x + (Math.random() - 0.5) * 8,
          y + 6,
          (Math.random() - 0.5) * 0.6,
          1.5 + i,
          24,
          '#cfefff',
        );
      }
    },
    heartPop: (x, y) => {
      // Points on a heart curve, drifting up together so the shape holds while it fades.
      for (let i = 0; i < HEART_POINTS; i++) {
        const t = (i / HEART_POINTS) * Math.PI * 2;
        const hx = 16 * Math.sin(t) ** 3;
        const hy = -(
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t)
        );
        spawn(
          x + hx * HEART_SCALE,
          y + hy * HEART_SCALE,
          0,
          -1.2,
          40,
          i % 2 ? '#ff7fa8' : '#ff4f86',
        );
      }
    },
    smokePuff: (x, y) => {
      for (let i = 0; i < 18; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.8 + Math.random() * 2.2;
        const color = i % 3 === 0 ? '#f4f0e8' : '#b9b2c4';
        spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed - 0.3, 28, color);
      }
    },
    pop: (x, y) => {
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2;
        spawn(x, y, Math.cos(angle) * 4, Math.sin(angle) * 4, 14, i % 2 ? '#e9d8a6' : '#3fae7a');
      }
    },
    popup: (x, y, text, color) => {
      const slot = popups.find((p) => p.life <= 0) ?? popups[0];
      if (!slot) return;
      slot.text.set(text);
      slot.text.setColor(color);
      slot.view.x = x;
      slot.y = y;
      slot.life = POPUP_FRAMES;
      slot.view.visible = true;
    },
    beam: (owner) => {
      beams.push({ owner, life: BEAM_FRAMES });
    },
    shake: (amountPx) => {
      shakePx = Math.max(shakePx, amountPx);
    },
    clear: () => {
      for (const p of [...particles, ...popups]) {
        p.life = 0;
        p.view.visible = false;
      }
      beams.length = 0;
    },
    afterStep: (state) => {
      for (const p of particles) {
        if (p.life <= 0) continue;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= PARTICLE_DRAG;
        p.vy *= PARTICLE_DRAG;
        p.life -= 1;
        if (p.life <= 0) p.view.visible = false;
      }
      for (const p of popups) {
        if (p.life <= 0) continue;
        p.life -= 1;
        p.y -= POPUP_RISE_PX;
        if (p.life <= 0) p.view.visible = false;
      }
      for (const beam of beams) beam.life -= 1;
      for (let i = beams.length - 1; i >= 0; i--) {
        if ((beams[i]?.life ?? 0) <= 0) beams.splice(i, 1);
      }
      const wind = stormWindOf(state);
      if (wind) {
        for (const line of windLines) {
          line.x += line.speed * wind.dir;
          if (line.x > WORLD_WIDTH + 80) line.x = -80;
          if (line.x < -80) line.x = WORLD_WIDTH + 80;
        }
      }
      if (shakePx > 0) shakePx -= 1;
    },
    draw: (state) => {
      for (const p of particles) {
        if (p.life <= 0) continue;
        p.view.position.set(p.x, p.y);
        p.view.scale.set((3 * p.life) / PARTICLE_FADE_FRAMES + 1);
        p.view.alpha = Math.min(1, p.life / PARTICLE_FADE_FRAMES);
      }
      for (const p of popups) {
        if (p.life <= 0) continue;
        p.view.y = Math.round(p.y / 2) * 2;
        p.view.alpha = Math.min(1, p.life / POPUP_FADE_FRAMES);
      }

      beamView.clear();
      for (const beam of beams) {
        const a = beam.life / BEAM_FRAMES;
        const p = state.players[beam.owner];
        const q = state.players[beam.owner === 0 ? 1 : 0];
        const pr = hitboxRadius(p.character);
        const qr = hitboxRadius(q.character);
        const x1 = p.x + (beam.owner === 0 ? 1 : -1) * pr * 0.3;
        const y1 = p.y - pr * 1.7;
        const x2 = q.x;
        const y2 = q.y - qr;
        beamView
          .moveTo(x1, y1)
          .lineTo(x2, y2)
          .stroke({ color: '#be78ff', alpha: 0.55 * a, width: 16 * a + 4, cap: 'round' })
          .moveTo(x1, y1)
          .lineTo(x2, y2)
          .stroke({ color: '#ffe96b', alpha: a, width: 3, cap: 'round' })
          .circle(x2, y2, qr * (1.6 - a * 0.6))
          .fill({ color: '#c88cff', alpha: 0.35 * a });
      }

      windView.clear();
      const wind = stormWindOf(state);
      if (wind) {
        for (const line of windLines) {
          windView
            .moveTo(line.x, line.y)
            .quadraticCurveTo(
              line.x - (wind.dir * line.length) / 2,
              line.y - 4,
              line.x - wind.dir * line.length,
              line.y,
            );
        }
        windView.stroke({
          color: '#468cc8',
          alpha: Math.min(1, wind.framesLeft / 30) * 0.55,
          width: 3,
          cap: 'round',
        });
      }

      // Shake is visual-only randomness (frontend.md → Golden rules).
      layers.world.position.set(
        shakePx > 0 ? (Math.random() - 0.5) * shakePx : 0,
        shakePx > 0 ? (Math.random() - 0.5) * shakePx : 0,
      );
    },
    destroy: () => {
      layers.world.position.set(0, 0);
      const owned: Container[] = [
        ...particles.map((p) => p.view),
        ...popups.map((p) => p.view),
        beamView,
        windView,
      ];
      for (const view of owned) view.destroy();
    },
  };
}
