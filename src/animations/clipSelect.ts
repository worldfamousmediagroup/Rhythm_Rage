import type { AnimInput } from './poses';
import { GETUP_FRAMES, KNOCKDOWN_FRAMES } from '../combat/constants';

/**
 * Maps the simulation state of a fighter onto a skeletal animation clip and a
 * time inside it. Pure function: same input, same output, no Babylon.js.
 *
 * The simulation stays the source of truth. For attacks, the clip's moment of
 * full extension ("contact") is pinned to the move's first active frame, so
 * what you see lines up with the hitbox exactly like the procedural poses did.
 */

export interface ClipInfo {
  duration: number;
  loop: boolean;
  hold: boolean;
  /** Seconds into the clip where the striking limb is fully extended. */
  contact?: number;
}

export interface ClipChoice {
  clip: string;
  /** Seconds into the clip. */
  t: number;
  /** Cross-fade time (seconds) to use if this is a new clip. */
  fade: number;
}

/** Default mapping from move animation ids (fighter data) to clip ids. */
export const DEFAULT_MOVE_CLIPS: Record<string, string> = {
  lp: 'jab', hp: 'cross', lk: 'kickFront', hk: 'kickRound',
  crLp: 'crJab', crHp: 'crHook', crLk: 'crKick', crHk: 'crSweep',
  overhead: 'overhead', jLp: 'airPunch', jHp: 'airPunch', jLk: 'airKick', jHk: 'airKick',
  dashStrike: 'cross', spinKick: 'kickSpin', projectile: 'blast', crownBreaker: 'hook', super: 'kickSpin', throw: 'throw',
};

export interface ClipConfig {
  /** Overrides of DEFAULT_MOVE_CLIPS for this fighter. */
  moves?: Record<string, string>;
  victory?: string;
  intro?: string;
  dashFrames?: number;
}

const F = 60; // simulation frames per second

/**
 * Measured peak-extension times (seconds) for clips whose automatic contact detection picked the wrong
 * moment (the builder found the foot's farthest point during the recoil, not the kick). Checked by eye.
 */
export const CONTACT_FIX: Record<string, number> = { kickFront: 0.48, kickRound: 0.48, kickSpin: 0.6, airKick: 0.53, elbow: 0.29, crElbow: 0.29 };

export function selectClip(i: AnimInput, clips: Record<string, ClipInfo>, cfg: ClipConfig = {}): ClipChoice {
  const c = i.override && clips[i.override.clip] ? { clip: i.override.clip, t: i.override.t, fade: i.override.fade ?? 0.25 } : chooseClip(i, clips, cfg);
  const d = clips[c.clip]?.duration ?? 0;
  c.t = Math.max(0, Math.min(d, c.t));
  return c;
}

function chooseClip(i: AnimInput, clips: Record<string, ClipInfo>, cfg: ClipConfig): ClipChoice {
  const has = (c: string) => !!clips[c];
  const dur = (c: string) => clips[c]?.duration ?? 1;
  const loopT = (c: string, frames: number, speed = 1) => ((frames / F) * speed) % dur(c);
  const holdT = (c: string, frames: number, speed = 1) => Math.min(dur(c), (frames / F) * speed);
  switch (i.state) {
    case 'idle':
      return { clip: 'idle', t: loopT('idle', i.time), fade: 0.15 };
    case 'land':
      return { clip: 'land', t: holdT('land', i.stateFrame, 2.2) + 0.15, fade: 0.06 };
    case 'walkF':
      return { clip: 'walkF', t: loopT('walkF', i.stateFrame, 1.1), fade: 0.15 };
    case 'walkB':
      return { clip: 'walkB', t: loopT('walkB', i.stateFrame, 1.1), fade: 0.15 };
    case 'crouch':
      return { clip: 'crouch', t: loopT('crouch', i.time), fade: 0.1 };
    case 'jumpSquat':
      return { clip: 'crouch', t: 0.2, fade: 0.05 };
    case 'dashF':
    case 'dashB': {
      const c = i.state;
      const n = cfg.dashFrames ?? 14;
      return { clip: c, t: Math.min(1, i.stateFrame / n) * dur(c), fade: 0.05 };
    }
    case 'air':
      return i.vy > 0.02
        ? { clip: 'jumpStart', t: Math.min(dur('jumpStart'), dur('jumpStart') * 0.55 + i.stateFrame / F), fade: 0.08 }
        : { clip: 'jumpAir', t: loopT('jumpAir', i.stateFrame), fade: 0.2 };
    case 'block':
    case 'blockstun': {
      const c = i.lowGuard ? 'crouchBlock' : 'block';
      return { clip: c, t: Math.min(dur(c) * 0.6, 0.12 + i.stateFrame / F), fade: 0.05 };
    }
    case 'hitstun': {
      const c = i.crouching ? 'hitMid' : 'hitHigh';
      return { clip: c, t: holdT(c, i.stateFrame, 1.4), fade: 0.03 };
    }
    case 'airHit':
    case 'thrown':
      return { clip: 'hitBack', t: holdT('hitBack', i.stateFrame, 0.9), fade: 0.05 };
    case 'knockdown':
      return { clip: 'knockdown', t: Math.min(dur('knockdown'), dur('knockdown') * 0.35 + (i.stateFrame / KNOCKDOWN_FRAMES) * dur('knockdown') * 0.65), fade: 0.08 };
    case 'ko':
      return { clip: 'ko', t: holdT('ko', i.stateFrame, 1.1), fade: 0.08 };
    case 'getup':
      return { clip: 'wakeup', t: Math.min(1, i.stateFrame / GETUP_FRAMES) * dur('wakeup'), fade: 0.05 };
    case 'guardBreak':
      return { clip: 'dizzy', t: loopT('dizzy', i.stateFrame), fade: 0.08 };
    case 'throwing':
      return { clip: 'throw', t: holdT('throw', i.stateFrame, 1.2), fade: 0.04 };
    case 'victory': {
      const c = cfg.victory && has(cfg.victory) ? cfg.victory : 'victory';
      const info = clips[c];
      return { clip: c, t: info?.loop ? loopT(c, i.stateFrame) : holdT(c, i.stateFrame), fade: 0.25 };
    }
    case 'intro': {
      const c = cfg.intro && has(cfg.intro) ? cfg.intro : 'intro';
      if (i.stateFrame < 70) return { clip: c, t: loopT(c, i.stateFrame), fade: 0.2 };
      return { clip: 'idle', t: loopT('idle', i.time), fade: 0.35 };
    }
    case 'attack':
      return attackClip(i, clips, cfg);
    default:
      return { clip: 'idle', t: loopT('idle', i.time), fade: 0.15 };
  }
}

function attackClip(i: AnimInput, clips: Record<string, ClipInfo>, cfg: ClipConfig): ClipChoice {
  const m = i.move;
  if (!m) return { clip: 'idle', t: 0, fade: 0.1 };
  const id = cfg.moves?.[m.anim] ?? DEFAULT_MOVE_CLIPS[m.anim] ?? (clips[m.anim] ? m.anim : null) ?? (m.air ? 'airKick' : 'jab');
  const clip = clips[id] ? id : 'jab';
  const info = clips[clip] ?? { duration: 0.5, loop: false, hold: false };
  const f = i.moveFrame;
  const S = Math.max(1, m.startup);
  const A = Math.max(1, m.active);
  const R = Math.max(1, m.recovery);
  const contact = Math.min(info.duration, CONTACT_FIX[clip] ?? info.contact ?? info.duration * 0.4);
  const after = Math.min(info.duration, contact + Math.min(0.06, (info.duration - contact) * 0.15));
  // Hold the fully extended pose through the active frames and the first part of recovery,
  // so a kick or punch reads on screen instead of flashing by in two or three frames.
  const hold = Math.min(R - 1, Math.max(4, Math.round(R * 0.35)));
  let t: number;
  if (f <= S) t = contact * (f / S);
  else if (f <= S + A + hold) t = contact + (after - contact) * Math.min(1, (f - S) / (A + hold));
  else t = after + (info.duration - after) * Math.min(1, (f - S - A - hold) / Math.max(1, R - hold));
  return { clip, t, fade: 0.04 };
}
