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

export type MoveKind = 'normal' | 'special' | 'super' | 'throw' | 'air' | 'counter';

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
  /** Multi-hit: total hits and frames between hits (the active window must cover them). */
  hits?: number;
  hitInterval?: number;
  /** Frames [from, to] with one-hit super armour (absorbs a strike, takes reduced damage, keeps going). */
  armor?: [number, number];
  /** Command grab: an unblockable, untechable throw performed by a special. Range = hitbox reach. */
  grab?: boolean;
  /** Throws: the defender lands behind the attacker. */
  swapSides?: boolean;
  /** Repositions the attacker on the last startup frame. */
  teleport?: 'behind' | 'away';
  /** Counter stance: if a strike of these levels lands during the active frames, it is absorbed and `followUp` hits back. */
  counter?: { levels: HitLevel[]; followUp: string };
  /** Enhanced (meter) version of a special. */
  ex?: boolean;
  /** Self-heal on the first active frame: fraction of max health. Limited uses per round. */
  heal?: { fraction: number; usesPerRound: number };
  /** Temporary power-up on the first active frame (does not stack; limited uses per round). */
  empower?: { frames: number; damageMul: number; damageReduction: number; usesPerRound: number };
  /** Render hints: energy effect and sound cue keys. */
  /** On a clean hit: the defender cannot walk, dash or jump for this many frames (blocking and attacking still work). */
  bind?: number;
  /** On a clean hit: the defender is held helpless for this many frames; every button press takes ESCAPE_PER_PRESS off. */
  immobilize?: number;
  /** With immobilize: the defender is wrapped in a web (shown by the renderer) and cannot mash free. */
  web?: boolean;
  /** Frames before this move can be used again (signature abilities). */
  cooldown?: number;
  /** On a clean hit: the defender is pulled to this distance in front of the attacker (lasso moves). */
  pull?: number;
  /** Damage as a fraction of the defender's maximum health (replaces `damage`; scaling still applies). */
  damageFrac?: number;
  /** On a clean hit: the attacker goes straight into this move (scripted sequences, e.g. a lasso into a follow-up). */
  onHit?: string;
  /** Part of a companion-assist sequence (counts as the companion attack for results and achievements). */
  companionChain?: boolean;
  /** Ultimate: needs a completely full meter, uses all of it, and works once per round. */
  ultimate?: boolean;
  /** Cinematic hold: on a clean hit the defender is locked for this many frames (no mashing out, no juggle physics) while the scripted sequence plays. */
  hold?: number;
  /** Cinematic stage of an ultimate (render side drives lighting, camera and companion visuals from it). */
  cine?: 'strike' | 'summon' | 'absorb' | 'aerial' | 'slam';
  /** Attacker height over the move: rises or falls from [0] to [1] across startup + active (a held defender is carried along). */
  lift?: [number, number];
  /** When this move ends: the attacker goes straight into this move. */
  next?: string;
  /** Recorded voice line played when the move starts (path relative to BASE_URL; render side only). */
  voice?: string;
  /** Line the fighter shouts when the move starts (shown as an on-screen quote). */
  shout?: string;
  /** Screen-shake strength on hit, 0..1 (render side only, respects the camera-shake setting). */
  shake?: number;
  fx?: string;
  sfx?: string;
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
  /** See MoveData.bind. */
  bind?: number;
  /** See MoveData.immobilize. */
  immobilize?: number;
  /** Boomerang: flies this far out, turns around and returns to the thrower's hand. */
  boomerang?: number;
  /** Multi-hit projectile: total hits and frames between hits (it keeps flying until its hits are spent). */
  hits?: number;
  hitInterval?: number;
  knockdown?: boolean;
  launch?: number;
  /** Render look of the projectile (e.g. 'hat', 'hair'); energy orb by default. */
  visual?: string;
  /** See MoveData.damageFrac. */
  damageFrac?: number;
  /**
   * Companion assist (e.g. a pet): enters from this far behind the owner (off screen), never takes part in a
   * Power Clash and cannot be hit or targeted. `followUp`: the owner's move that starts when it lands a clean hit.
   */
  companion?: { spawnBehind: number; followUp?: string };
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
  /** Super + Special with a full meter: the fighter's ultimate (once per round). */
  ultimate?: string;
  /** Back + Special + punch / kick (third and fourth specials). */
  specialPB?: string;
  specialKB?: string;
  /** Forward + Special + punch / kick: enhanced specials (cost meter). */
  exP?: string;
  exK?: string;
  /** Back + Throw: second throw. */
  throwB?: string;
  /** Block + punch / kick: counter stances. */
  counterP?: string;
  counterK?: string;
  /** Heavy Punch + Heavy Kick together: Crown Breaker, a slow guard-breaking attack (a shared default when absent). */
  crownBreaker?: string;
  /** Block + Special (no attack button): self-recovery ability. */
  abilityHeal?: string;
  /** Special + Throw: temporary power-up ability. */
  abilityBuff?: string;
  /** Down + Special + Throw: companion assist (checked before abilityBuff). */
  assist?: string;
}

/** Per-fighter Rage Mode transformation. */
export interface RageProfile {
  name: string;
  desc: string;
  damageMul: number;
  speedMul: number;
  meterMul: number;
  /** Heavy normals and specials gain one-hit armour while raging. */
  armorHeavies?: boolean;
  /** Duration in frames (default RAGE_FRAMES). Still once per round. */
  frames?: number;
  /** Fraction of incoming damage removed while raging. */
  damageReduction?: number;
  /** Attribute rating shown while raging (display only). */
  displayRating?: number;
}

/**
 * Legendary fighter modifiers (data-driven, the private creator pack plugs in via src/data/fighters/creator.ts).
 * Health and meter generation are baked into physics / tuning by the builder;
 * these are the multipliers the simulation applies at runtime.
 */
export interface LegendProfile {
  damageMul: number;
  /** Fraction of incoming damage removed (0.15 = 15%). */
  damageReduction: number;
  speedMul: number;
  /** Extra multiplier on counter-hit damage dealt. */
  counterDamageMul: number;
  /** Guard (stamina) regeneration multiplier. */
  guardRegenMul?: number;
  /** Beautiful Scars: a share of damage taken becomes extra Revenge Meter, capped per round. */
  scars?: { ratio: number; capPerRound: number };
  /** Last-stand passive: extra damage reduction while health is at or below `threshold` (fraction of max). */
  lastStand?: { threshold: number; damageReduction: number; guardRegenMul?: number };
}

/** A documented combo route (move ids, executed with the chain / cancel rules). */
export interface ComboRoute {
  name: string;
  route: string[];
  notes?: string;
}

/** Tuning knobs the balance tool can change without touching move data. */
export interface FighterTuning {
  comboScaleStep?: number;
  meterGainMul?: number;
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
  /** 3D body override: a fighter that borrows another fighter's kit (`model`) but has its own imported 3D body. */
  body?: string;
  costumes: { id: string; name: string; colors: Record<string, string> }[];
  /** True when the fighter is playable in this build. */
  playable: boolean;
  /** Signature energy colour (hex), used by effects and the HUD. */
  energy?: string;
  rageMode?: RageProfile;
  finalNote?: {
    name: string;
    desc: string;
    /** Cinematic style key for Final Judgment director (defaults to the model id). */
    style?: string;
    /** Line shown on screen during the cinematic. */
    line?: string;
    /** Two-line win banner shown when the cinematic ends. */
    winText?: [string, string];
    /** Cinematic length in frames (default 300). */
    frames?: number;
    /** Emblem image shown behind the winner (path relative to BASE_URL). */
    emblem?: string;
    /** Full cinematic timeline (src/finishers). Fighters without one use the catalog entry for their id. */
    script?: import('../finishers/types').FinisherScript;
  };
  combos?: ComboRoute[];
  tuning?: FighterTuning;
  archetype?: string;
  legend?: LegendProfile;
  /** A non-fighting companion that can be called in (render, audio and profile data; the sim uses moveMap.assist). */
  companion?: CompanionProfile;
  /** Display ratings on a 0-100+ scale (legendary fighters). */
  ratings?: { overall: number; attributes: Record<string, number> };
  /** Secret fighter: hidden on the select screen until unlocked. */
  secret?: boolean;
  alias?: string;
  classification?: string;
  quotes?: { entrance: string[]; victory: string[]; rage: string[]; finalNote: string };
  homeArena?: string;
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
  | { type: 'hit'; attacker: number; defender: number; damage: number; counter: boolean; combo: number; level: HitLevel; moveId: string; super: boolean; x: number; y: number; stale?: number }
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
  | { type: 'armor'; player: number; x: number; y: number }
  | { type: 'counter'; player: number; moveId: string; x: number; y: number }
  | { type: 'ability'; player: number; moveId: string; kind?: 'bind' }
  | { type: 'teleport'; player: number; x: number }
  | { type: 'meterLevel'; player: number; level: number }
  | { type: 'roundStart'; round: number }
  | { type: 'fight' }
  | { type: 'ko'; loser: number; double: boolean; perfect: boolean }
  | { type: 'timeout' }
  | { type: 'roundEnd'; winner: number | null; round: number }
  | { type: 'matchEnd'; winner: number | null }
  | { type: 'comboEnd'; player: number; hits: number; damage: number }
  | { type: 'revengeBreak'; player: number; x: number; y: number }
  | { type: 'clash'; phase: 'start' | 'end'; x: number; y: number; winner?: number | null }
  | { type: 'catch'; player: number }
  | { type: 'companion'; phase: 'enter' | 'hit' | 'blocked'; player: number; x: number }
  | { type: 'escape'; player: number }
  | { type: 'pull'; attacker: number; defender: number };

/** A companion (e.g. a pet) that runs in for an assist, can join entrances and celebrates wins. It cannot be hit. */
export interface CompanionProfile {
  name: string;
  /** Profile line, e.g. "Loyal companion". */
  role: string;
  /** Matches ProjectileData.visual of the assist. */
  visual: string;
  /** Sprite images (paths relative to BASE_URL): a side-profile running/leaping pose facing right, and a front-facing standing pose. */
  sprites: { run: string; stand: string };
  /** Width / height of each sprite image. */
  aspect?: { run: number; stand: number };
  /** Height in metres on screen. */
  height: number;
  /** 'pounce' (default): runs in and leaps into the target. 'blast': flashes in at speed, jumps, spins and releases an energy shockwave at range. */
  style?: 'pounce' | 'blast';
  /** Energy colours: crimson and gold (default) or electric blue and gold. */
  energy?: 'crimson' | 'electric';
  /** Profile title shown after the name. */
  title?: string;
  /** 0..1: chance the companion joins the round-one entrance. */
  entranceChance: number;
  /** Text shown with the victory celebration. */
  victoryText?: string;
  /** Flat cut-out rig (images the size of the stand sprite): a body without arms plus each arm, which turns at its shoulder (pivots as 0..1 of width / height from the top left). */
  rig?: { body: string; armL: string; armR: string; shoulderL: [number, number]; shoulderR: [number, number] };
  /** How the companion fights: a called-in assist (default) or energy support inside the fighter's ultimate (untargetable, never attacks). */
  support?: 'assist' | 'ultimate';
  /** Secret achievement: for an assist, winning with the companion attack as the final blow; for ultimate support, winning a match in which the ultimate landed. */
  achievement?: { id: string; name: string; desc: string };
}
