import { assertNever } from './assert-never.ts';
import type { ActiveEffect, MatchPhase, PlayerState, SimState } from './types.ts';

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

type Hasher = {
  number(n: number): void;
  string(s: string): void;
  boolean(b: boolean): void;
  digest(): number;
};

/** FNV-1a (32-bit) over a canonical byte stream: numbers as float64, strings as UTF-16 units. */
function createHasher(): Hasher {
  let h = FNV_OFFSET_BASIS;
  const view = new DataView(new ArrayBuffer(8));
  const byte = (b: number): void => {
    h = Math.imul(h ^ b, FNV_PRIME) >>> 0;
  };
  const hasher: Hasher = {
    number(n) {
      // -0 and 0 are the same state; every NaN gets one bit pattern.
      view.setFloat64(0, n === 0 ? 0 : n);
      if (Number.isNaN(n)) view.setFloat64(0, Number.NaN);
      for (let i = 0; i < 8; i++) byte(view.getUint8(i));
    },
    string(s) {
      hasher.number(s.length);
      for (let i = 0; i < s.length; i++) {
        const unit = s.charCodeAt(i);
        byte(unit & 0xff);
        byte(unit >>> 8);
      }
    },
    boolean(b) {
      byte(b ? 1 : 0);
    },
    digest: () => h,
  };
  return hasher;
}

function hashPhase(h: Hasher, phase: MatchPhase): void {
  h.string(phase.kind);
  switch (phase.kind) {
    case 'serve':
      h.number(phase.framesLeft);
      break;
    case 'play':
      break;
    case 'point':
      h.number(phase.framesLeft);
      h.number(phase.scorer);
      break;
    case 'over':
      h.number(phase.winner);
      break;
    default:
      assertNever(phase);
  }
}

function hashPlayer(h: Hasher, p: PlayerState): void {
  h.number(p.side);
  h.string(p.character);
  h.number(p.x);
  h.number(p.y);
  h.number(p.vy);
  h.boolean(p.isAirborne);
  h.number(p.spikeFrames);
  h.boolean(p.dive !== null);
  if (p.dive !== null) {
    h.number(p.dive.framesLeft);
    h.number(p.dive.dir);
  }
  h.number(p.hitCooldownFrames);
  h.number(p.skillCooldownFrames);
  h.number(p.castFrames);
  h.number(p.stoneFrames);
  h.number(p.prevInput);
}

function hashEffect(h: Hasher, e: ActiveEffect): void {
  h.string(e.kind);
  h.number(e.owner);
  switch (e.kind) {
    case 'plow':
      h.number(e.framesLeft);
      h.number(e.targetX);
      h.number(e.slideSpeed);
      break;
    case 'stormWind':
      h.number(e.framesLeft);
      h.number(e.dir);
      h.number(e.accel);
      break;
    case 'moonLeap':
      h.number(e.framesLeft);
      h.number(e.jumpScale);
      h.number(e.spikeSpeedScale);
      h.number(e.spikeDropBoost);
      h.number(e.slamFromAboveNetPx);
      h.number(e.slamDropPerPx);
      h.number(e.slamMaxDrop);
      break;
    case 'blazingDash':
      h.number(e.framesLeft);
      h.number(e.comboFrames);
      h.number(e.vx);
      h.number(e.vy);
      h.boolean(e.isHitBuffered);
      break;
    case 'dashArmed':
      h.boolean(e.isHitBuffered);
      break;
    case 'mountain':
      h.number(e.framesLeft);
      h.number(e.totalFrames);
      h.number(e.rampFrames);
      h.number(e.heightPx);
      break;
    case 'perch':
      h.number(e.framesLeft);
      h.string(e.stage);
      if (e.stage !== 'perched') {
        h.number(e.fromX);
        h.number(e.fromY);
      }
      if (e.stage === 'hop') h.number(e.toX);
      break;
    case 'decoyArmed':
      h.number(e.spreadVxScale);
      h.number(e.spreadVy);
      break;
    case 'clawArmed':
      h.number(e.spikeSpeedScale);
      h.number(e.spikeDropBoost);
      h.number(e.knockbackPx);
      h.number(e.knockbackFrames);
      h.number(e.immobilizeFrames);
      break;
    case 'clawBall':
      h.number(e.knockbackPx);
      h.number(e.knockbackFrames);
      h.number(e.immobilizeFrames);
      break;
    case 'clawKnockback':
      h.number(e.framesLeft);
      h.number(e.vx);
      h.number(e.immobilizeFrames);
      break;
    case 'hairCloneTower':
      h.number(e.framesLeft);
      h.number(e.riseFramesLeft);
      h.number(e.clones.length);
      for (const body of e.clones) hashPlayer(h, body);
      break;
    case 'decoyBall':
      h.number(e.x);
      h.number(e.y);
      h.number(e.vx);
      h.number(e.vy);
      h.boolean(e.isPowered);
      break;
    default:
      assertNever(e);
  }
}

/**
 * 32-bit hash of everything in the state, in a fixed field order. Peers exchange it to detect
 * desyncs (P3.5) and golden replays pin it. Add every new state field here (`hash.test.ts`
 * fails until you do).
 */
export function hashState(s: SimState): number {
  const h = createHasher();
  h.number(s.config.seed);
  h.string(s.config.characters[0]);
  h.string(s.config.characters[1]);
  h.number(s.config.winScore);
  h.number(s.frame);
  hashPhase(h, s.phase);
  hashPlayer(h, s.players[0]);
  hashPlayer(h, s.players[1]);
  h.number(s.ball.x);
  h.number(s.ball.y);
  h.number(s.ball.vx);
  h.number(s.ball.vy);
  h.boolean(s.ball.isPowered);
  h.number(s.net.x);
  h.number(s.effects.length);
  for (const effect of s.effects) hashEffect(h, effect);
  h.number(s.score[0]);
  h.number(s.score[1]);
  h.number(s.servingSide);
  h.number(s.rng);
  return h.digest();
}
