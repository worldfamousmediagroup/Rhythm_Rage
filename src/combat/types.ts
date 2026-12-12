/**
 * Core combat types. This module (and everything in src/combat) is pure
 * TypeScript: no React, no Babylon.js, no DOM. That keeps the simulation
 * deterministic, unit-testable and portable to a native engine later.
 */

/** Bit flags for one frame of player input. Directions are absolute (screen space). */
export const Btn = {
  Up: 1 << 0,
  Down: 1 << 1,
  Left: 1 << 2,
  Right: 1 << 3,
  LP: 1 << 4,
  HP: 1 << 5,
  LK: 1 << 6,
  HK: 1 << 7,
  Block: 1 << 8,
  Throw: 1 << 9,
  Special: 1 << 10,
  Super: 1 << 11,
} as const;

export type InputBits = number;

/** Axis-aligned box relative to the fighter origin (feet), x measured in the facing direction. */
export interface Box {
  x: number; // centre offset, forward positive
  y: number; // bottom
  w: number;
  h: number;
}

/** World-space box (resolved from a Box + fighter position/facing). */
export interface WorldBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export type HitLevel = 'high' | 'mid' | 'low' | 'overhead';

export type MoveKind = 'normal' | 'special' | 'super' | 'throw' | 'air';

export interface MoveData {
  id: string;
  name: string;
  kind: MoveKind;
  /** Animation clip key in the animation registry (render side only). */
  anim: string;
  startup: number; // frames before the first active frame
  active: number;
  recovery: number;
  damage: number;
  chip: number; // damage dealt through block
  hitstun: number;
  blockstun: number;
  hitstop: number;
  /** Horizontal push applied to the defender (units per frame, decays). */
  pushback: number;
  level: HitLevel;
  hitbox: Box;
  /** Optional hurtbox extension while active/recovery (limb is out). */
  extendHurt?: Box;
  knockdown?: boolean;
  /** Launch velocity on hit (vertical). Makes the defender airborne (juggle). */
  launch?: number;
  /** Forward velocity of the attacker during startup+active (lunges). */
  advance?: number;
  /** Frames [from, to] (inclusive) where the attacker is strike-invulnerable. */
  invuln?: [number, number];
  /** Meter gained by the attacker on hit (on block: half). */
  meterGain: number;
  /** Meter cost (specials EX / supers). */
  meterCost?: number;
  /** Move ids this move can chain into on hit/block (target combos). */
  chains?: string[];
  /** Can be cancelled into a special / super on hit or block. */
  specialCancel?: boolean;
  /** Guard damage applied to the defender's guard gauge on block. */
  guardDamage: number;
  /** Projectile spawned on the first active frame. */
  projectile?: ProjectileData;
  /** Air move: ends on landing. */
  air?: boolean;
}

export interface ProjectileData {
  speed: number;
  life: number;
  box: Box;
  damage: number;
  chip: number;
  hitstun: number;
  blockstun: number;
  hitstop: number;
  pushback: number;
  guardDamage: number;
}

export interface FighterStats {
  power: number; // 1-10 (display)
  speed: number;
  defense: number;
  technique: number;
  agility: number;
  special: number;
}

export interface FighterPhysics {
  maxHealth: number;
  walkForward: number; // units per frame
  walkBack: number;
  dashSpeed: number;
  dashFrames: number;
  jumpVelocity: number;
  jumpForward: number;
  gravity: number;
  /** Damage multiplier on incoming damage (defense stat). */
  defenseMul: number;
}

/** The move list a fighter maps onto inputs. Values are MoveData ids. */
export interface MoveMap {
  lp: string;
  hp: string;
  lk: string;
  hk: string;
  crLp: string;
  crLk: string;
  crHp: string;
  crHk: string;
  fHp: string; // forward + HP: overhead
  jLp: string;
  jHp: string;
  jLk: string;
  jHk: string;
  throw: string;
  specialP: string; // Special + punch
  specialK: string; // Special + kick
  super: string;
}

export interface FighterDef {
  id: string;
  name: string;
  title: string;
  gender: 'male' | 'female';
  style: string;
  signature: string;
  bio: string;
  stats: FighterStats;
  physics: FighterPhysics;
  moves: Record<string, MoveData>;
  moveMap: MoveMap;
  /** AI personality bias. */
  ai: { aggression: number; zoning: number; jumpiness: number };
  /** Render-side look key (model builder). */
  model: string;
  costumes: { id: string; name: string; colors: Record<string, string> }[];
  /** True when the fighter is playable in this build. */
  playable: boolean;
}

export type FighterStateName =
  | 'idle'
  | 'walkF'
  | 'walkB'
  | 'crouch'
  | 'dashF'
  | 'dashB'
  | 'jumpSquat'
  | 'air'
  | 'land'
  | 'attack'
  | 'block'
  | 'blockstun'
  | 'hitstun'
  | 'airHit'
  | 'knockdown'
  | 'getup'
  | 'throwing'
  | 'thrown'
  | 'guardBreak'
  | 'ko'
  | 'victory'
  | 'intro';

export type SimEvent =
  | { type: 'hit'; attacker: number; defender: number; damage: number; counter: boolean; combo: number; level: HitLevel; moveId: string; super: boolean; x: number; y: number; onBeat: boolean }
  | { type: 'block'; attacker: number; defender: number; perfect: boolean; x: number; y: number }
  | { type: 'whiff'; player: number; moveId: string }
  | { type: 'throw'; attacker: number; defender: number }
  | { type: 'throwTech'; a: number; b: number }
  | { type: 'guardBreak'; player: number }
  | { type: 'knockdown'; player: number }
  | { type: 'jump'; player: number }
  | { type: 'land'; player: number }
  | { type: 'dash'; player: number }
  | { type: 'special'; player: number; moveId: string; super: boolean }
  | { type: 'meterLevel'; player: number; level: number }
  | { type: 'roundStart'; round: number }
  | { type: 'fight' }
  | { type: 'ko'; loser: number; double: boolean; perfect: boolean }
  | { type: 'timeout' }
  | { type: 'roundEnd'; winner: number | null; round: number }
  | { type: 'matchEnd'; winner: number | null }
  | { type: 'comboEnd'; player: number; hits: number; damage: number };
