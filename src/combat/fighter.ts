import type { FighterDef, FighterStateName, MoveData, Box, WorldBox } from './types';
import { InputBuffer } from './inputBuffer';
import {
  GUARD_MAX, HURT_AIR, HURT_CROUCH, HURT_STAND, JUGGLE_LIMIT, PUSHBOX_H_CROUCH, PUSHBOX_H_STAND, PUSHBOX_W,
} from './constants';

export interface FighterMatchStats {
  hits: number;
  maxCombo: number;
  specials: number;
  supers: number;
  throws: number;
  perfectBlocks: number;
  damageDealt: number;
}

/** Mutable runtime state for one fighter. Owned and mutated only by the Simulation. */
export class Fighter {
  readonly idx: number;
  readonly def: FighterDef;
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = 1;
  health: number;
  state: FighterStateName = 'intro';
  stateFrame = 0;
  move: MoveData | null = null;
  moveFrame = 0;
  moveConnected = false;
  stun = 0;
  pushVel = 0;
  comboHits = 0; // hits received in the current combo
  comboDamage = 0;
  juggle = 0;
  meter = 0;
  guard = GUARD_MAX;
  guardIdle = 0;
  airActionUsed = false;
  crouching = false;
  jumpDir = 0;
  dashDir = 0;
  lastBlockPress = -999;
  rage = 0;
  rageUsed = false;
  /** Empower ability (Self-Made): frames left and its multipliers. */
  buff = 0;
  /** Frames left of a movement bind (cannot walk, dash or jump). */
  bound = 0;
  /** Held by an immobilize effect: the current hitstun can be shortened by pressing buttons. */
  escapable = false;
  /** Frames left wrapped in a web (render hint; the hold itself is hitstun). */
  webbed = 0;
  /** Frames left in an ultimate's cinematic hold. */
  cineHold = 0;
  /** Overthrow Mode activations this match (not reset between rounds). */
  overthrowUses = 0;
  /** Revenge Breaker used this round. */
  revengeUsed = false;
  /** Strike invulnerability frames left (Revenge Breaker). */
  invulnTimer = 0;
  /** Cooldowns by move id: frames left. */
  cooldowns: Record<string, number> = {};
  buffDamageMul = 1;
  buffReduction = 0;
  /** Beautiful Scars meter gained this round. */
  scarsGained = 0;
  /** Ability uses this round, by move id. */
  abilityUses: Record<string, number> = {};
  wins = 0;
  throwPartner = -1;
  /** Move id of the throw being performed (normal throw, back throw or command grab). */
  throwMoveId = '';
  hitCount = 0;
  /** Ids of the last moves this fighter started (anti-spam), and how many earlier copies the current move had. */
  recentMoves: string[] = [];
  moveStale = 0;
  lastHitFrame = -99;
  armorUsed = false;
  readonly buffer = new InputBuffer();
  stats: FighterMatchStats = { hits: 0, maxCombo: 0, specials: 0, supers: 0, throws: 0, perfectBlocks: 0, damageDealt: 0 };

  constructor(idx: number, def: FighterDef) {
    this.idx = idx;
    this.def = def;
    this.health = def.physics.maxHealth;
  }

  get maxHealth(): number {
    return this.def.physics.maxHealth;
  }

  setState(s: FighterStateName): void {
    if (this.state !== s) {
      this.state = s;
      this.stateFrame = 0;
    }
  }

  get airborne(): boolean {
    return this.y > 0.0001 || this.state === 'air' || this.state === 'airHit' || (this.state === 'attack' && !!this.move?.air);
  }

  get actionable(): boolean {
    return this.state === 'idle' || this.state === 'walkF' || this.state === 'walkB' || this.state === 'crouch' || this.state === 'block';
  }

  get inHitOrBlockStun(): boolean {
    return this.state === 'hitstun' || this.state === 'blockstun' || this.state === 'airHit' || this.state === 'guardBreak';
  }

  /** Phase of the current move: 'startup' | 'active' | 'recovery' | null. */
  get movePhase(): 'startup' | 'active' | 'recovery' | null {
    const m = this.move;
    if (!m || this.state !== 'attack') return null;
    if (this.moveFrame <= m.startup) return 'startup';
    if (this.moveFrame <= m.startup + m.active) return 'active';
    return 'recovery';
  }

  get strikeInvulnerable(): boolean {
    if (this.state === 'knockdown' || this.state === 'getup' || this.state === 'ko' || this.state === 'thrown' || this.state === 'intro' || this.state === 'victory') return true;
    if (this.state === 'airHit' && this.juggle >= JUGGLE_LIMIT) return true;
    if (this.invulnTimer > 0) return true;
    const m = this.move;
    if (this.state === 'attack' && m?.invuln && this.moveFrame >= m.invuln[0] && this.moveFrame <= m.invuln[1]) return true;
    return false;
  }

  get throwInvulnerable(): boolean {
    return this.airborne || this.inHitOrBlockStun || this.state === 'knockdown' || this.state === 'getup' || this.state === 'thrown' ||
      this.state === 'throwing' || this.state === 'ko' || this.state === 'jumpSquat' || this.state === 'intro' || this.state === 'victory' ||
      (this.state === 'attack' && (this.move?.kind === 'super' || !!this.move?.invuln && this.moveFrame <= (this.move?.invuln?.[1] ?? 0)));
  }

  toWorld(b: Box): WorldBox {
    const cx = this.x + b.x * this.facing;
    return { x0: cx - b.w / 2, x1: cx + b.w / 2, y0: this.y + b.y, y1: this.y + b.y + b.h };
  }

  hurtboxes(): WorldBox[] {
    const base = this.airborne ? HURT_AIR : this.crouching ? HURT_CROUCH : HURT_STAND;
    const out = [this.toWorld(base)];
    const m = this.move;
    if (this.state === 'attack' && m?.extendHurt && this.moveFrame > m.startup - 2) out.push(this.toWorld(m.extendHurt));
    return out;
  }

  hitbox(): WorldBox | null {
    const m = this.move;
    if (!m || this.movePhase !== 'active' || m.kind === 'throw' || m.grab || m.hitbox.w <= 0) return null;
    if (this.moveConnected) {
      // multi-hit moves strike again after their interval
      if (!m.hits || this.hitCount >= m.hits || this.moveFrame - this.lastHitFrame < (m.hitInterval ?? 4)) return null;
    }
    return this.toWorld(m.hitbox);
  }

  pushbox(): WorldBox {
    const h = this.crouching ? PUSHBOX_H_CROUCH : PUSHBOX_H_STAND;
    return { x0: this.x - PUSHBOX_W / 2, x1: this.x + PUSHBOX_W / 2, y0: this.y, y1: this.y + h };
  }

  resetForRound(x: number, facing: 1 | -1): void {
    this.x = this.prevX = x;
    this.y = this.prevY = 0;
    this.vx = this.vy = 0;
    this.facing = facing;
    this.health = this.maxHealth;
    this.state = 'intro';
    this.stateFrame = 0;
    this.move = null;
    this.moveFrame = 0;
    this.moveConnected = false;
    this.stun = 0;
    this.pushVel = 0;
    this.comboHits = 0;
    this.comboDamage = 0;
    this.juggle = 0;
    this.guard = GUARD_MAX;
    this.guardIdle = 0;
    this.airActionUsed = false;
    this.crouching = false;
    this.rage = 0;
    this.rageUsed = false;
    this.buff = 0;
    this.bound = 0;
    this.escapable = false;
    this.webbed = 0;
    this.cineHold = 0;
    this.revengeUsed = false;
    this.invulnTimer = 0;
    this.cooldowns = {};
    this.buffDamageMul = 1;
    this.buffReduction = 0;
    this.scarsGained = 0;
    this.abilityUses = {};
    this.throwPartner = -1;
    this.throwMoveId = '';
    this.hitCount = 0;
    this.lastHitFrame = -99;
    this.recentMoves = [];
    this.moveStale = 0;
    this.armorUsed = false;
    this.buffer.reset();
  }
}

export function overlaps(a: WorldBox, b: WorldBox): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}
