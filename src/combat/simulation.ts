import { Btn, type FighterDef, type InputBits, type MoveData, type ProjectileData, type SimEvent } from './types';
import { Fighter, overlaps } from './fighter';
import * as C from './constants';

export type MatchPhase = 'intro' | 'fight' | 'ko' | 'matchOver';

export interface TrainingOptions {
  infiniteHealth: boolean;
  infiniteMeter: boolean;
}

export interface MatchConfig {
  p1: FighterDef;
  p2: FighterDef;
  roundsToWin: number;
  /** Seconds per round; 0 = unlimited. */
  roundSeconds: number;
  training?: TrainingOptions;
  /** Overthrow Mode activations allowed per fighter per match (default OVERTHROW_USES_PER_MATCH). */
  overthrowUses?: number;
}

export interface Projectile {
  owner: number;
  x: number;
  y: number;
  vx: number;
  life: number;
  data: ProjectileData;
  /** Staleness of the move that threw it (anti-spam). */
  stale?: number;
  alive: boolean;
  /** Where it was thrown from (boomerangs turn around after data.boomerang units). */
  startX: number;
  returning: boolean;
  hitCount: number;
  /** Frames since spawn, and the frame of its last hit (multi-hit spacing). */
  age: number;
  lastHit: number;
}

/** A Power Clash in progress: two projectiles locked together while both players press buttons. */
export interface Clash {
  a: Projectile;
  b: Projectile;
  frames: number;
  /** Presses counted per player (index = player). */
  presses: [number, number];
  lastCount: [number, number];
  x: number;
  y: number;
}

/** The shared Crown Breaker: a slow, clearly telegraphed guard-breaking strike (HP + HK). A fighter may define its own. */
export const DEFAULT_CROWN_BREAKER: MoveData = {
  id: 'crownBreaker', name: 'Crown Breaker', kind: 'special', anim: 'overhead', startup: 24, active: 3, recovery: 26,
  damage: 80, chip: 8, hitstun: 22, blockstun: 16, hitstop: 14, pushback: 0.14, level: 'mid', knockdown: true, advance: 0.06,
  hitbox: { x: 0.8, y: 0.7, w: 0.9, h: 1.0 }, extendHurt: { x: 0.6, y: 0.6, w: 0.7, h: 1.0 }, meterGain: 10, guardDamage: 100, fx: 'crown-breaker',
};

/**
 * The deterministic fighting simulation. Advance it with step(inputs) at 60 Hz.
 * It never reads clocks, randomness, the DOM or the renderer.
 */
export class Simulation {
  readonly config: MatchConfig;
  readonly fighters: [Fighter, Fighter];
  projectiles: Projectile[] = [];
  /** Total frames stepped (drives the beat clock). */
  frame = 0;
  phase: MatchPhase = 'intro';
  phaseFrame = 0;
  round = 1;
  timerFrames: number;
  freeze = 0; // global hitstop / super freeze
  superFreezeOwner = -1;
  events: SimEvent[] = [];
  roundWinner: number | null = null;
  matchWinner: number | null = null;
  roundHistory: (number | null)[] = [];
  lastKoPerfect = false;
  /** Power Clash in progress (everything else waits). */
  clash: Clash | null = null;

  constructor(config: MatchConfig) {
    this.config = config;
    this.fighters = [new Fighter(0, config.p1), new Fighter(1, config.p2)];
    this.timerFrames = config.roundSeconds * C.SIM_HZ;
    this.startRound();
  }

  get training(): boolean {
    return !!this.config.training;
  }

  get timerSeconds(): number {
    if (this.config.roundSeconds <= 0) return Infinity;
    return Math.ceil(this.timerFrames / C.SIM_HZ);
  }

  private startRound(): void {
    const [a, b] = this.fighters;
    a.resetForRound(-C.START_X, 1);
    b.resetForRound(C.START_X, -1);
    this.projectiles = [];
    this.clash = null;
    this.timerFrames = this.config.roundSeconds * C.SIM_HZ;
    this.freeze = 0;
    this.roundWinner = null;
    if (this.training) {
      this.phase = 'fight';
      this.phaseFrame = 0;
      a.setState('idle');
      b.setState('idle');
      return;
    }
    this.phase = 'intro';
    this.phaseFrame = 0;
    this.events.push({ type: 'roundStart', round: this.round });
  }

  /** Training: reset positions without touching anything else. */
  resetPositions(): void {
    const [a, b] = this.fighters;
    const ma = a.meter, mb = b.meter;
    a.resetForRound(-C.START_X, 1);
    b.resetForRound(C.START_X, -1);
    a.meter = ma;
    b.meter = mb;
    a.setState('idle');
    b.setState('idle');
    this.projectiles = [];
  }

  step(inputs: [InputBits, InputBits]): SimEvent[] {
    this.events = [];
    const [a, b] = this.fighters;
    for (const f of this.fighters) {
      f.prevX = f.x;
      f.prevY = f.y;
    }
    this.frame++;

    // Buffers always record inputs (so presses during hitstop are not lost).
    for (const f of this.fighters) {
      const other = this.fighters[1 - f.idx];
      const fwd = f.facing === 1 ? Btn.Right : Btn.Left;
      const back = f.facing === 1 ? Btn.Left : Btn.Right;
      const bits = this.phase === 'matchOver' ? 0 : inputs[f.idx];
      f.buffer.update(bits, this.frame, fwd, back);
      if (f.buffer.justPressed(Btn.Block)) f.lastBlockPress = this.frame;
      void other;
    }

    if (this.phase === 'matchOver') return this.events;

    if (this.clash) {
      this.stepClash(inputs);
      return this.events;
    }

    if (this.freeze > 0) {
      this.freeze--;
      if (this.freeze === 0) this.superFreezeOwner = -1;
      return this.events;
    }

    this.phaseFrame++;
    if (this.phase === 'intro') {
      if (this.phaseFrame === C.FIGHT_CALL_FRAME) this.events.push({ type: 'fight' });
      if (this.phaseFrame >= C.ROUND_INTRO_FRAMES) {
        this.phase = 'fight';
        this.phaseFrame = 0;
        a.setState('idle');
        b.setState('idle');
      }
      return this.events;
    }

    const controllable = this.phase === 'fight';
    for (const f of this.fighters) {
      if (controllable) this.handleInput(f);
    }
    for (const f of this.fighters) this.advance(f);
    for (const f of this.fighters) this.updateCineHold(f);
    this.updateProjectiles();
    this.resolvePushboxes();
    this.updateFacing();
    if (controllable || this.phase === 'ko') {
      this.resolveThrows();
      this.resolveStrikes();
    }
    for (const f of this.fighters) this.postFrame(f);

    if (this.phase === 'fight') {
      if (this.config.roundSeconds > 0 && !this.cinematicActive) {
        this.timerFrames--;
        if (this.timerFrames <= 0) {
          this.timerFrames = 0;
          this.events.push({ type: 'timeout' });
          const ra = a.health / a.maxHealth, rb = b.health / b.maxHealth;
          this.endRound(ra > rb ? 0 : rb > ra ? 1 : null, false);
        }
      }
      if (this.phase === 'fight') this.checkKo();
    } else if (this.phase === 'ko') {
      if (this.roundWinner !== null) {
        const w = this.fighters[this.roundWinner];
        if (w.actionable && this.phaseFrame > 50) {
          w.setState('victory');
          w.move = null;
        }
      }
      if (this.phaseFrame >= C.KO_FRAMES) this.finishRound();
    }
    return this.events;
  }

  // ---------------------------------------------------------------- input

  private handleInput(f: Fighter): void {
    const buf = f.buffer;
    const fr = this.frame;
    const fwdBit = f.facing === 1 ? Btn.Right : Btn.Left;
    const backBit = f.facing === 1 ? Btn.Left : Btn.Right;
    const down = buf.isHeld(Btn.Down);
    const fwd = buf.isHeld(fwdBit);
    const back = buf.isHeld(backBit);
    const mm = f.def.moveMap;
    const mv = (id: string) => f.def.moves[id];

    // Throw tech while being thrown.
    if (f.state === 'thrown') {
      const grabber = this.fighters[f.throwPartner];
      const untechable = !!grabber && !!grabber.def.moves[grabber.throwMoveId]?.grab;
      if (!untechable && f.stateFrame <= C.THROW_TECH_WINDOW && buf.buffered(Btn.Throw, fr, C.THROW_TECH_WINDOW)) {
        buf.consume(Btn.Throw);
        this.throwTech(this.fighters[f.throwPartner], f);
      }
      return;
    }

    // Immobilized: every fresh press shortens the hold.
    if (f.state === 'hitstun' && f.escapable) {
      const any = Btn.LP | Btn.HP | Btn.LK | Btn.HK | Btn.Up | Btn.Down | Btn.Left | Btn.Right | Btn.Throw | Btn.Special;
      const pressed = buf.held & ~buf.prev & any;
      if (pressed && f.stun > 1) {
        f.stun = Math.max(1, f.stun - C.ESCAPE_PER_PRESS);
        if (f.stun === 1) this.events.push({ type: 'escape', player: f.idx });
      }
    }

    // Revenge Breaker: Block + Throw while being hit. Costs two Revenge levels, once per round.
    if ((f.state === 'hitstun' || f.state === 'airHit' || f.state === 'blockstun') && buf.isHeld(Btn.Block) && buf.buffered(Btn.Throw, fr)) {
      buf.consume(Btn.Throw);
      if (!f.revengeUsed && f.meter >= C.REVENGE_BREAK_COST && f.health > 0) return this.revengeBreak(f);
      return;
    }

    // Overthrow Mode activation: Block + Super, low health, limited uses per match.
    if (buf.buffered(Btn.Super, fr) && buf.isHeld(Btn.Block)) {
      // Block + Super is always an Overthrow attempt; never let it leak into a super.
      buf.consume(Btn.Super);
      if (!this.canRage(f) || f.state === 'attack' || f.inHitOrBlockStun) return;
      f.meter -= C.RAGE_COST;
      f.rage = f.def.rageMode?.frames ?? C.RAGE_FRAMES;
      f.rageUsed = true;
      f.overthrowUses++;
      this.events.push({ type: 'special', player: f.idx, moveId: 'rage', super: false });
      return;
    }

    // Cancels out of a connected normal.
    if (f.state === 'attack' && f.move && f.moveConnected) {
      const m = f.move;
      const win = f.moveFrame >= m.startup && f.moveFrame <= m.startup + m.active + 8;
      if (win) {
        if (m.specialCancel) {
          const sp = this.readSpecial(f);
          if (sp) return this.startMove(f, sp);
        }
        if (m.chains) {
          const next = this.readNormal(f, down, fwd);
          if (next && m.chains.includes(next.id)) return this.startMove(f, next);
        }
      }
      return;
    }

    // Air normals.
    if (f.state === 'air' && !f.airActionUsed) {
      const id = buf.buffered(Btn.HK, fr) ? mm.jHk : buf.buffered(Btn.HP, fr) ? mm.jHp : buf.buffered(Btn.LK, fr) ? mm.jLk : buf.buffered(Btn.LP, fr) ? mm.jLp : null;
      if (id) {
        for (const bt of [Btn.LP, Btn.HP, Btn.LK, Btn.HK]) buf.consume(bt);
        f.airActionUsed = true;
        f.move = mv(id);
        f.moveFrame = 0;
        f.moveConnected = false;
        f.state = 'attack';
        f.stateFrame = 0;
      }
      return;
    }

    if (!f.actionable) return;

    const ab = this.readAbility(f);
    if (ab) return this.startMove(f, ab);

    const sp = this.readSpecial(f);
    if (sp) return this.startMove(f, sp);

    // Crown Breaker: Heavy Punch + Heavy Kick together.
    if (buf.buffered(Btn.HP, fr) && buf.buffered(Btn.HK, fr)) {
      buf.consume(Btn.HP); buf.consume(Btn.HK);
      return this.startMove(f, this.crownBreaker(f));
    }

    if (buf.buffered(Btn.Throw, fr)) {
      buf.consume(Btn.Throw);
      return this.startMove(f, mv(back && mm.throwB ? mm.throwB : mm.throw));
    }

    // Counter stances: Block + punch / kick.
    if (buf.isHeld(Btn.Block) && (mm.counterP || mm.counterK)) {
      if (mm.counterP && (buf.buffered(Btn.LP, fr) || buf.buffered(Btn.HP, fr))) {
        buf.consume(Btn.LP); buf.consume(Btn.HP);
        return this.startMove(f, mv(mm.counterP));
      }
      if (mm.counterK && (buf.buffered(Btn.LK, fr) || buf.buffered(Btn.HK, fr))) {
        buf.consume(Btn.LK); buf.consume(Btn.HK);
        return this.startMove(f, mv(mm.counterK));
      }
    }

    const normal = this.readNormal(f, down, fwd);
    if (normal) return this.startMove(f, normal);

    const bound = f.bound > 0;
    if (buf.isHeld(Btn.Up) && !bound) {
      f.jumpDir = fwd ? 1 : back ? -1 : 0;
      f.setState('jumpSquat');
      f.crouching = false;
      return;
    }

    if (buf.dashRequest !== 0 && !down && !buf.isHeld(Btn.Block) && !bound) {
      f.dashDir = buf.dashRequest;
      f.setState(buf.dashRequest === 1 ? 'dashF' : 'dashB');
      f.crouching = false;
      this.events.push({ type: 'dash', player: f.idx });
      return;
    }

    if (buf.isHeld(Btn.Block)) {
      f.crouching = down;
      f.setState('block');
      return;
    }
    if (down) {
      f.crouching = true;
      f.setState('crouch');
      return;
    }
    f.crouching = false;
    if (fwd && !bound) f.setState('walkF');
    else if (back && !bound) f.setState('walkB');
    else f.setState('idle');
  }

  canRage(f: Fighter): boolean {
    return f.overthrowUses < (this.config.overthrowUses ?? C.OVERTHROW_USES_PER_MATCH) && f.rage === 0 && f.meter >= C.RAGE_COST && f.health / f.maxHealth <= C.RAGE_HEALTH_THRESHOLD;
  }

  crownBreaker(f: Fighter): MoveData {
    const id = f.def.moveMap.crownBreaker;
    return (id && f.def.moves[id]) || f.def.moves.crownBreaker || DEFAULT_CROWN_BREAKER;
  }

  /** Meter cost of a move right now: Overthrow Mode halves enhanced specials. */
  private cost(f: Fighter, m: MoveData): number {
    const c = m.meterCost ?? 0;
    return f.rage > 0 && m.ex ? Math.floor(c / 2) : c;
  }

  /** The fighter's ultimate can be used now: full meter and not yet used this round. */
  ultimateReady(f: Fighter): boolean {
    const id = f.def.moveMap.ultimate;
    const u = id ? f.def.moves[id] : undefined;
    return !!u && f.meter >= C.METER_MAX && (f.abilityUses[u.id] ?? 0) < 1;
  }

  /** Training: fill a fighter's meter completely (to practise supers and ultimates). */
  fillMeter(idx: number): void {
    if (this.training) this.fighters[idx].meter = C.METER_MAX;
  }

  /** An ultimate cinematic is playing (the round timer pauses). */
  get cinematicActive(): boolean {
    return this.fighters.some((f) => f.cineHold > 0 || (f.state === 'attack' && !!f.move?.cine && f.move.cine !== 'strike'));
  }

  private onCooldown(f: Fighter, m: MoveData): boolean {
    return (f.cooldowns[m.id] ?? 0) > 0;
  }

  private revengeBreak(f: Fighter): void {
    const o = this.fighters[1 - f.idx];
    f.meter -= C.REVENGE_BREAK_COST;
    f.revengeUsed = true;
    f.move = null;
    f.stun = 0;
    f.escapable = false;
    f.invulnTimer = C.REVENGE_BREAK_INVULN;
    if (f.y > 0.0001) {
      f.setState('air');
      f.vy = Math.max(f.vy, 0.05);
      f.vx = 0;
      f.airActionUsed = true;
    } else f.setState('idle');
    const away = Math.sign(o.x - f.x) || f.facing;
    o.move = null;
    if (!o.airborne) {
      o.setState('blockstun');
      o.stun = 16;
    }
    o.pushVel = away * 0.3;
    this.projectiles = this.projectiles.filter((p) => p.owner === f.idx);
    this.freeze = Math.max(this.freeze, 10);
    this.events.push({ type: 'revengeBreak', player: f.idx, x: f.x, y: f.y + 1.1 });
  }

  /** Legendary abilities: Block + Special = recovery, Special + Throw = power-up. Limited uses, meter costs. */
  private readAbility(f: Fighter): MoveData | null {
    const buf = f.buffer;
    const fr = this.frame;
    const mm = f.def.moveMap;
    const attackBtn = buf.buffered(Btn.LP, fr) || buf.buffered(Btn.HP, fr) || buf.buffered(Btn.LK, fr) || buf.buffered(Btn.HK, fr);
    const usable = (id: string | undefined): MoveData | null => {
      const m = id ? f.def.moves[id] : undefined;
      if (!m) return null;
      const limit = m.heal?.usesPerRound ?? m.empower?.usesPerRound ?? Infinity;
      if ((f.abilityUses[m.id] ?? 0) >= limit) return null;
      if (f.meter < (m.meterCost ?? 0)) return null;
      if (m.empower && f.buff > 0) return null;
      if (m.heal && f.health >= f.maxHealth) return null;
      return m;
    };
    if (mm.abilityHeal && !attackBtn && buf.isHeld(Btn.Block) && buf.buffered(Btn.Special, fr)) {
      const m = usable(mm.abilityHeal);
      buf.consume(Btn.Special);
      return m;
    }
    if (mm.assist && buf.isHeld(Btn.Down) && buf.buffered(Btn.Throw, fr) && (buf.isHeld(Btn.Special) || buf.buffered(Btn.Special, fr))) {
      const m = f.def.moves[mm.assist];
      buf.consume(Btn.Throw);
      buf.consume(Btn.Special);
      if (!m || this.onCooldown(f, m) || this.projectiles.some((p) => p.owner === f.idx && p.alive && p.data.companion)) return null;
      return m;
    }
    if (mm.abilityBuff && buf.buffered(Btn.Throw, fr) && (buf.isHeld(Btn.Special) || buf.buffered(Btn.Special, fr))) {
      const m = usable(mm.abilityBuff);
      buf.consume(Btn.Throw);
      buf.consume(Btn.Special);
      return m;
    }
    return null;
  }

  private readSpecial(f: Fighter): MoveData | null {
    const buf = f.buffer;
    const fr = this.frame;
    const mm = f.def.moveMap;
    if (mm.ultimate && buf.buffered(Btn.Super, fr) && !buf.isHeld(Btn.Block) && (buf.isHeld(Btn.Special) || buf.buffered(Btn.Special, fr))) {
      const u = f.def.moves[mm.ultimate];
      if (u && this.ultimateReady(f)) {
        buf.consume(Btn.Super);
        buf.consume(Btn.Special);
        return u;
      }
    }
    if (buf.buffered(Btn.Super, fr) && !buf.isHeld(Btn.Block)) {
      const s = f.def.moves[mm.super];
      if (f.meter >= this.cost(f, s)) {
        buf.consume(Btn.Super);
        return s;
      }
    }
    const spec = buf.buffered(Btn.Special, fr) || buf.isHeld(Btn.Special);
    if (!spec) return null;
    const fwd = buf.isHeld(f.facing === 1 ? Btn.Right : Btn.Left);
    const back = buf.isHeld(f.facing === 1 ? Btn.Left : Btn.Right);
    const pick = (base: string, b?: string, ex?: string): MoveData => {
      if (fwd && ex) {
        const e = f.def.moves[ex];
        if (f.meter >= this.cost(f, e)) return e;
      }
      if (back && b) return f.def.moves[b];
      return f.def.moves[base];
    };
    if (buf.buffered(Btn.LP, fr) || buf.buffered(Btn.HP, fr)) {
      const m = pick(mm.specialP, mm.specialPB, mm.exP);
      if (m.projectile && this.projectiles.some((p) => p.owner === f.idx && p.alive)) return null;
      if (this.onCooldown(f, m) || f.meter < this.cost(f, m)) return null;
      buf.consume(Btn.LP); buf.consume(Btn.HP); buf.consume(Btn.Special);
      return m;
    }
    if (buf.buffered(Btn.LK, fr) || buf.buffered(Btn.HK, fr)) {
      const m = pick(mm.specialK, mm.specialKB, mm.exK);
      if (m.projectile && this.projectiles.some((p) => p.owner === f.idx && p.alive)) return null;
      if (this.onCooldown(f, m) || f.meter < this.cost(f, m)) return null;
      buf.consume(Btn.LK); buf.consume(Btn.HK); buf.consume(Btn.Special);
      return m;
    }
    return null;
  }

  private readNormal(f: Fighter, down: boolean, fwd: boolean): MoveData | null {
    const buf = f.buffer;
    const fr = this.frame;
    const mm = f.def.moveMap;
    let id: string | null = null;
    let btn = 0;
    if (buf.buffered(Btn.HK, fr)) { id = down ? mm.crHk : mm.hk; btn = Btn.HK; }
    else if (buf.buffered(Btn.HP, fr)) { id = down ? mm.crHp : fwd ? mm.fHp : mm.hp; btn = Btn.HP; }
    else if (buf.buffered(Btn.LK, fr)) { id = down ? mm.crLk : mm.lk; btn = Btn.LK; }
    else if (buf.buffered(Btn.LP, fr)) { id = down ? mm.crLp : mm.lp; btn = Btn.LP; }
    if (!id) return null;
    buf.consume(btn);
    return f.def.moves[id];
  }

  private startMove(f: Fighter, m: MoveData): void {
    if (m.ultimate) {
      f.meter = 0;
      f.abilityUses[m.id] = (f.abilityUses[m.id] ?? 0) + 1;
    } else if (m.meterCost) f.meter -= this.cost(f, m);
    if (m.cooldown) f.cooldowns[m.id] = m.cooldown;
    f.move = m;
    f.moveFrame = 0;
    f.moveConnected = false;
    f.hitCount = 0;
    f.lastHitFrame = -99;
    f.armorUsed = false;
    if (m.kind === 'super') f.moveStale = 0;
    else {
      f.moveStale = f.recentMoves.filter((id) => id === m.id).length;
      f.recentMoves.push(m.id);
      if (f.recentMoves.length > C.STALE_QUEUE) f.recentMoves.shift();
    }
    f.state = 'attack';
    f.stateFrame = 0;
    f.crouching = m.anim.startsWith('cr');
    f.vx = 0;
    if (m.kind === 'special' || m.kind === 'super') {
      if (m.kind === 'special') f.stats.specials++;
      else f.stats.supers++;
      this.events.push({ type: 'special', player: f.idx, moveId: m.id, super: m.kind === 'super' });
      if (m.kind === 'super') {
        this.freeze = C.SUPER_FREEZE;
        this.superFreezeOwner = f.idx;
      }
    }
  }

  // -------------------------------------------------------------- physics

  private advance(f: Fighter): void {
    f.stateFrame++;
    const p = f.def.physics;
    const spd = (f.rage > 0 ? (f.def.rageMode?.speedMul ?? 1) : 1) * (f.def.legend?.speedMul ?? 1);
    switch (f.state) {
      case 'walkF':
        f.x += f.facing * p.walkForward * spd;
        break;
      case 'walkB':
        f.x -= f.facing * p.walkBack * spd;
        break;
      case 'dashF':
      case 'dashB': {
        const t = f.stateFrame / p.dashFrames;
        const speed = p.dashSpeed * spd * (1 - t * 0.7) * (f.state === 'dashB' ? 0.85 : 1);
        f.x += f.facing * f.dashDir * speed;
        if (f.stateFrame >= p.dashFrames) f.setState('idle');
        break;
      }
      case 'jumpSquat':
        if (f.stateFrame >= C.JUMP_SQUAT) {
          f.setState('air');
          f.vy = p.jumpVelocity;
          f.vx = f.jumpDir * p.jumpForward * f.facing;
          f.airActionUsed = false;
          this.events.push({ type: 'jump', player: f.idx });
        }
        break;
      case 'air':
        this.airPhysics(f);
        break;
      case 'land':
        if (f.stateFrame >= C.LAND_FRAMES) f.setState('idle');
        break;
      case 'attack': {
        const m = f.move!;
        f.moveFrame++;
        if (m.advance && f.moveFrame <= m.startup + m.active) f.x += f.facing * m.advance;
        if (m.lift) {
          const t = Math.min(1, f.moveFrame / Math.max(1, m.startup + m.active));
          const e = t * t * (3 - 2 * t);
          f.y = m.lift[0] + (m.lift[1] - m.lift[0]) * e;
          f.vy = 0;
        }
        if (m.teleport && f.moveFrame === m.startup) {
          const o = this.fighters[1 - f.idx];
          if (m.teleport === 'behind') {
            const side = -Math.sign(f.x - o.x) || -f.facing;
            f.x = Math.max(-C.STAGE_HALF_WIDTH + 0.4, Math.min(C.STAGE_HALF_WIDTH - 0.4, o.x + side * 0.95));
            f.facing = (o.x > f.x ? 1 : -1) as 1 | -1;
          } else f.x -= f.facing * 2.6;
          this.events.push({ type: 'teleport', player: f.idx, x: f.x });
        }
        if ((m.heal || m.empower) && f.moveFrame === m.startup + 1) {
          f.abilityUses[m.id] = (f.abilityUses[m.id] ?? 0) + 1;
          if (m.heal) f.health = Math.min(f.maxHealth, f.health + Math.round(f.maxHealth * m.heal.fraction));
          if (m.empower) {
            f.buff = m.empower.frames;
            f.buffDamageMul = m.empower.damageMul;
            f.buffReduction = m.empower.damageReduction;
          }
          this.events.push({ type: 'ability', player: f.idx, moveId: m.id });
        }
        if (m.projectile && f.moveFrame === m.startup + 1) {
          const comp = m.projectile.companion;
          const px = comp
            ? Math.max(-C.STAGE_HALF_WIDTH - 0.9, Math.min(C.STAGE_HALF_WIDTH + 0.9, f.x - f.facing * comp.spawnBehind))
            : f.x + f.facing * 0.8;
          if (comp) this.events.push({ type: 'companion', phase: 'enter', player: f.idx, x: px });
          this.projectiles.push({
            owner: f.idx, x: px, y: f.y, vx: m.projectile.speed * f.facing,
            life: m.projectile.life, data: m.projectile, alive: true, stale: f.moveStale,
            startX: px, returning: false, hitCount: 0, age: 0, lastHit: -99,
          });
        }
        if (m.air) {
          this.airPhysics(f);
          if (f.state !== 'attack') break; // landed
          if (f.moveFrame >= m.startup + m.active + m.recovery) {
            f.state = 'air';
            f.move = null;
          }
        } else if (f.moveFrame >= m.startup + m.active + m.recovery) {
          if (!f.moveConnected && m.kind !== 'throw' && !m.next) this.events.push({ type: 'whiff', player: f.idx, moveId: m.id });
          if (m.next && f.def.moves[m.next]) {
            this.startMove(f, f.def.moves[m.next]);
            break;
          }
          f.move = null;
          f.crouching = f.buffer.isHeld(Btn.Down);
          f.setState(f.crouching ? 'crouch' : 'idle');
        }
        break;
      }
      case 'hitstun':
      case 'blockstun':
      case 'guardBreak':
        f.stun--;
        if (f.stun <= 0) {
          f.stun = 0;
          f.escapable = false;
          if (f.state === 'blockstun' && f.buffer.isHeld(Btn.Block)) f.setState('block');
          else f.setState(f.crouching ? 'crouch' : 'idle');
        }
        break;
      case 'airHit':
        this.airPhysics(f);
        break;
      case 'knockdown':
        if (f.stateFrame >= C.KNOCKDOWN_FRAMES && f.health > 0) f.setState('getup');
        break;
      case 'getup':
        if (f.stateFrame >= C.GETUP_FRAMES) {
          f.setState('idle');
          f.crouching = false;
        }
        break;
      case 'throwing':
        this.advanceThrow(f);
        break;
      case 'ko':
        if (f.y > 0 || f.vy !== 0) this.airPhysics(f);
        break;
      default:
        break;
    }

    if (f.pushVel !== 0) {
      f.x += f.pushVel;
      f.pushVel *= 0.82;
      if (Math.abs(f.pushVel) < 0.002) f.pushVel = 0;
    }
    this.clampWall(f);
  }

  private airPhysics(f: Fighter): void {
    f.x += f.vx;
    f.y += f.vy;
    f.vy -= f.def.physics.gravity;
    if (f.y <= 0 && f.vy < 0) {
      f.y = 0;
      f.vy = 0;
      f.vx = 0;
      if (f.state === 'airHit' || f.state === 'ko') {
        if (f.state === 'ko') return;
        f.setState('knockdown');
        f.juggle = 0;
        this.events.push({ type: 'knockdown', player: f.idx });
        if (f.health <= 0) f.setState('ko');
      } else {
        f.move = null;
        f.setState('land');
        this.events.push({ type: 'land', player: f.idx });
      }
    }
  }

  private clampWall(f: Fighter): void {
    const lim = C.STAGE_HALF_WIDTH - C.PUSHBOX_W / 2;
    if (f.x < -lim) f.x = -lim;
    if (f.x > lim) f.x = lim;
  }

  private atWall(f: Fighter): boolean {
    return Math.abs(f.x) >= C.STAGE_HALF_WIDTH - C.PUSHBOX_W / 2 - 0.05;
  }

  private resolvePushboxes(): void {
    const [a, b] = this.fighters;
    // Max separation (camera bounds): undo the outward movement of whoever moved away.
    const dist = Math.abs(a.x - b.x);
    if (dist > C.MAX_SEPARATION) {
      const over = dist - C.MAX_SEPARATION;
      const da = Math.abs(a.x - b.prevX) - Math.abs(a.prevX - b.prevX);
      const mover = da > 0 ? a : b;
      const other = mover === a ? b : a;
      mover.x += Math.sign(other.x - mover.x) * over;
    }
    if (a.state === 'thrown' || b.state === 'thrown') return;
    const pa = a.pushbox(), pb = b.pushbox();
    if (!overlaps(pa, pb)) return;
    const overlap = Math.min(pa.x1, pb.x1) - Math.max(pa.x0, pb.x0);
    let dir = Math.sign(b.x - a.x); // +1: b is to the right of a
    if (dir === 0) dir = a.facing;
    // If one fighter is airborne and crossing over, let them land on the far side naturally.
    const half = overlap / 2;
    a.x -= dir * half;
    b.x += dir * half;
    this.clampWall(a);
    this.clampWall(b);
    // Re-check: if wall prevented separation, push the other one fully.
    const pa2 = a.pushbox(), pb2 = b.pushbox();
    if (overlaps(pa2, pb2)) {
      const ov = Math.min(pa2.x1, pb2.x1) - Math.max(pa2.x0, pb2.x0);
      if (this.atWall(a)) b.x += dir * ov;
      else a.x -= dir * ov;
      this.clampWall(a);
      this.clampWall(b);
    }
  }

  private updateFacing(): void {
    const [a, b] = this.fighters;
    for (const f of [a, b]) {
      const o = f === a ? b : a;
      const canTurn = f.actionable || f.state === 'land' || f.state === 'jumpSquat' || f.state === 'getup' || f.state === 'intro';
      if (canTurn && Math.abs(o.x - f.x) > 0.05) f.facing = o.x > f.x ? 1 : -1;
    }
  }

  // ---------------------------------------------------------------- throws

  private resolveThrows(): void {
    const [a, b] = this.fighters;
    const ta = this.throwActive(a), tb = this.throwActive(b);
    if (ta && tb && this.inThrowRange(a, b) && !a.move?.grab && !b.move?.grab) {
      this.throwTech(a, b);
      return;
    }
    for (const [att, def] of [[a, b], [b, a]] as const) {
      if (!this.throwActive(att)) continue;
      if (!this.inThrowRange(att, def) || def.throwInvulnerable) continue;
      att.throwMoveId = att.move!.id;
      att.setState('throwing');
      att.throwPartner = def.idx;
      def.setState('thrown');
      def.throwPartner = att.idx;
      def.move = null;
      def.crouching = false;
      def.facing = (att.facing * -1) as 1 | -1;
      def.x = att.x + att.facing * 0.75;
      this.events.push({ type: 'throw', attacker: att.idx, defender: def.idx });
      return;
    }
  }

  private throwActive(f: Fighter): boolean {
    return f.state === 'attack' && (f.move?.kind === 'throw' || !!f.move?.grab) && f.moveFrame === f.move!.startup + 1;
  }

  private inThrowRange(a: Fighter, d: Fighter): boolean {
    const m = a.move;
    const range = m?.grab ? m.hitbox.x + m.hitbox.w / 2 + 0.36 : C.THROW_RANGE;
    return Math.abs(a.x - d.x) <= range && !d.airborne;
  }

  private throwTech(a: Fighter, b: Fighter): void {
    for (const f of [a, b]) {
      f.move = null;
      f.setState('blockstun');
      f.stun = 14;
      f.throwPartner = -1;
      f.pushVel = -f.facing * 0.14;
    }
    this.events.push({ type: 'throwTech', a: a.idx, b: b.idx });
  }

  private advanceThrow(att: Fighter): void {
    const def = this.fighters[att.throwPartner];
    if (!def || def.state !== 'thrown') {
      if (att.stateFrame > 4) {
        att.setState('idle');
        att.move = null;
      }
      return;
    }
    if (att.stateFrame === 20) {
      const m = att.def.moves[att.throwMoveId] ?? att.def.moves[att.def.moveMap.throw];
      const dmg = Math.round(m.damage * this.damageMul(att, def));
      this.dealDamage(att, def, dmg);
      att.meter = Math.min(C.METER_MAX, att.meter + m.meterGain);
      att.stats.throws++;
      def.setState('airHit');
      def.vy = 0.13;
      def.vx = att.facing * 0.05;
      if (m.swapSides) {
        def.x = Math.max(-C.STAGE_HALF_WIDTH + 0.3, Math.min(C.STAGE_HALF_WIDTH - 0.3, att.x - att.facing * 0.9));
        def.vx = -att.facing * 0.05;
      }
      def.juggle = C.JUGGLE_LIMIT; // no juggles after a throw
      def.throwPartner = -1;
      this.freeze = 8;
      this.events.push({ type: 'hit', attacker: att.idx, defender: def.idx, damage: dmg, counter: false, combo: 1, level: 'mid', moveId: m.id, super: false, x: def.x, y: 1.0 });
    }
  }

  // --------------------------------------------------------------- strikes

  private resolveStrikes(): void {
    const [a, b] = this.fighters;
    const pending: [Fighter, Fighter, MoveData][] = [];
    for (const [att, def] of [[a, b], [b, a]] as const) {
      const hb = att.hitbox();
      if (!hb || def.strikeInvulnerable) continue;
      if (def.hurtboxes().some((h) => overlaps(hb, h))) pending.push([att, def, att.move!]);
    }
    // Apply simultaneously (trades), using pre-hit state for both.
    const snapshot = pending.map(([, def]) => ({ def, wasAttacking: def.state === 'attack' && def.movePhase !== 'recovery' }));
    pending.forEach(([att, def, m], i) => {
      att.moveConnected = true;
      att.hitCount++;
      att.lastHitFrame = att.moveFrame;
      const cm = def.move;
      if (def.state === 'attack' && cm?.counter && def.movePhase === 'active' && cm.counter.levels.includes(m.level)) {
        // counter: the strike is absorbed and answered
        const fu = def.def.moves[cm.counter.followUp];
        att.hitCount = m.hits ?? 1;
        def.move = fu;
        def.moveFrame = fu.startup + fu.active;
        def.moveConnected = true;
        this.events.push({ type: 'counter', player: def.idx, moveId: cm.id, x: def.x, y: 1.2 });
        this.applyStrike(def, att, fu, true, def.x + def.facing * 0.6, 1.2);
        return;
      }
      this.applyStrike(att, def, m, snapshot[i].wasAttacking, att.x + att.facing * (m.hitbox.x + m.hitbox.w / 2), att.y + m.hitbox.y + m.hitbox.h / 2);
    });
  }

  private updateProjectiles(): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      p.x += p.vx;
      p.age++;
      p.life--;
      const range = p.data.boomerang;
      if (range) {
        const owner = this.fighters[p.owner];
        if (!p.returning && Math.abs(p.x - p.startX) >= range) {
          p.returning = true;
          p.vx = -p.vx;
        }
        // back in the thrower's hand
        if (p.returning && Math.sign(owner.x - p.x) !== Math.sign(p.vx)) {
          p.alive = false;
          this.events.push({ type: 'catch', player: p.owner });
          continue;
        }
        if (Math.abs(p.x) > C.STAGE_HALF_WIDTH + 0.5 && !p.returning) {
          p.returning = true;
          p.vx = -p.vx;
        }
      }
      if (p.life <= 0 || Math.abs(p.x) > C.STAGE_HALF_WIDTH + 1) p.alive = false;
    }
    // Projectile vs projectile: a Power Clash.
    const live = this.projectiles.filter((p) => p.alive);
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const p = live[i], q = live[j];
        if (p.owner !== q.owner && p.alive && q.alive && !p.data.companion && !q.data.companion && overlaps(this.projBox(p), this.projBox(q)) && this.phase === 'fight') {
          const a = p.owner === 0 ? p : q, b = a === p ? q : p;
          this.clash = { a, b, frames: C.CLASH_FRAMES, presses: [0, 0], lastCount: [-99, -99], x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + 1 };
          this.events.push({ type: 'clash', phase: 'start', x: this.clash.x, y: this.clash.y });
          return;
        }
      }
    for (const p of live) {
      if (!p.alive) continue;
      const def = this.fighters[1 - p.owner];
      if (def.strikeInvulnerable) continue;
      const maxHits = p.data.hits ?? 1;
      if (p.hitCount >= maxHits || p.age - p.lastHit < (p.data.hitInterval ?? 6)) continue;
      if (def.hurtboxes().some((h) => overlaps(this.projBox(p), h))) {
        p.hitCount++;
        p.lastHit = p.age;
        if (p.hitCount >= maxHits && !p.data.boomerang) p.alive = false;
        const att = this.fighters[p.owner];
        const last = p.hitCount >= maxHits;
        const asMove: MoveData = {
          id: p.data.companion ? 'companion' : 'projectile', name: 'Projectile', kind: 'special', anim: '', startup: 0, active: 1, recovery: 0,
          damage: p.data.damage, chip: p.data.chip, hitstun: p.data.hitstun, blockstun: p.data.blockstun, hitstop: p.data.hitstop,
          pushback: p.data.pushback, level: 'mid', hitbox: p.data.box, meterGain: 10, guardDamage: p.data.guardDamage, bind: p.data.bind,
          immobilize: p.data.immobilize, knockdown: last ? p.data.knockdown : undefined, launch: last ? p.data.launch : undefined,
          damageFrac: p.data.damageFrac,
        };
        this.applyStrike(att, def, asMove, def.state === 'attack' && def.movePhase !== 'recovery', p.x, p.y + p.data.box.y + p.data.box.h / 2, Math.sign(p.vx) as 1 | -1, p.stale ?? 0);
        const comp = p.data.companion;
        if (comp) {
          const clean = def.state !== 'blockstun' && def.state !== 'block';
          this.events.push({ type: 'companion', phase: clean ? 'hit' : 'blocked', player: p.owner, x: p.x });
          // the owner follows up when free (not hit, not mid-attack)
          const free = att.state === 'idle' || att.state === 'walkF' || att.state === 'walkB' || att.state === 'crouch' || (att.state === 'attack' && att.movePhase === 'recovery');
          if (clean && comp.followUp && free && att.def.moves[comp.followUp]) {
            this.startMove(att, att.def.moves[comp.followUp]);
            att.moveConnected = true;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  /** One frame of a Power Clash: count presses, then the side with more pushes its projectile through. */
  private stepClash(inputs: [InputBits, InputBits]): void {
    const c = this.clash!;
    const ATTACKS = Btn.LP | Btn.HP | Btn.LK | Btn.HK;
    for (const f of this.fighters) {
      const i = f.idx;
      const bits = inputs[i];
      const tapped = (bits & ATTACKS & ~f.buffer.prev) !== 0;
      const held = (bits & ATTACKS) !== 0;
      const since = this.frame - c.lastCount[i];
      if ((tapped && since >= C.CLASH_TAP_GAP) || (held && !tapped && since >= C.CLASH_HOLD_RATE)) {
        c.presses[i]++;
        c.lastCount[i] = this.frame;
      }
    }
    c.frames--;
    if (c.frames > 0) return;
    const [pa, pb] = c.presses;
    const winner = pa === pb ? null : pa > pb ? 0 : 1;
    this.clash = null;
    if (winner === null) {
      c.a.alive = c.b.alive = false;
    } else {
      const win = winner === 0 ? c.a : c.b, lose = winner === 0 ? c.b : c.a;
      lose.alive = false;
      win.data = { ...win.data, damage: Math.round(win.data.damage * C.CLASH_WIN_DAMAGE_MUL), chip: Math.round(win.data.chip * C.CLASH_WIN_DAMAGE_MUL) };
      win.x += win.vx * 6; // clear of the collision point
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.events.push({ type: 'clash', phase: 'end', x: c.x, y: c.y, winner });
  }

  projBox(p: Projectile) {
    const b = p.data.box;
    return { x0: p.x - b.w / 2, x1: p.x + b.w / 2, y0: p.y + b.y, y1: p.y + b.y + b.h };
  }

  private canBlock(def: Fighter, level: MoveData['level']): boolean {
    if (def.airborne) return false;
    if (def.state !== 'block' && def.state !== 'blockstun') return false;
    if (def.state === 'blockstun' && !def.buffer.isHeld(Btn.Block)) return false;
    const crouch = def.buffer.isHeld(Btn.Down);
    if (level === 'low') return crouch;
    if (level === 'overhead') return !crouch;
    return true;
  }

  private damageMul(att: Fighter, def: Fighter): number {
    const out = (att.rage > 0 ? (att.def.rageMode?.damageMul ?? C.RAGE_DAMAGE_MUL) : 1) * (att.def.legend?.damageMul ?? 1) * (att.buff > 0 ? att.buffDamageMul : 1);
    // Damage reductions add up but are capped so nothing becomes invulnerable.
    const ls = def.def.legend?.lastStand;
    const lastStand = ls && def.health / def.maxHealth <= ls.threshold ? ls.damageReduction : 0;
    const red = Math.min(0.5, (def.def.legend?.damageReduction ?? 0) + lastStand + (def.buff > 0 ? def.buffReduction : 0) + (def.rage > 0 ? def.def.rageMode?.damageReduction ?? 0 : 0));
    return out * def.def.physics.defenseMul * (1 - red);
  }

  private hasArmor(f: Fighter): boolean {
    const m = f.move;
    if (f.state !== 'attack' || !m || f.armorUsed || f.movePhase === 'recovery') return false;
    if (m.armor && f.moveFrame >= m.armor[0] && f.moveFrame <= m.armor[1]) return true;
    const heavy = m.id === 'hp' || m.id === 'hk' || m.kind === 'special';
    return f.rage > 0 && !!f.def.rageMode?.armorHeavies && heavy && f.movePhase === 'startup';
  }

  private dealDamage(att: Fighter, def: Fighter, dmg: number): void {
    att.stats.damageDealt += dmg;
    // Revenge energy: taking damage builds the meter.
    if (dmg > 0) this.gainMeter(def, dmg * C.REVENGE_PER_DAMAGE);
    const scars = def.def.legend?.scars;
    if (scars && dmg > 0) {
      const gain = Math.min(dmg * scars.ratio, scars.capPerRound - def.scarsGained);
      if (gain > 0) {
        def.scarsGained += gain;
        this.gainMeter(def, gain);
      }
    }
    if (this.training && this.config.training?.infiniteHealth) {
      def.health = Math.max(1, def.health - dmg);
    } else {
      def.health = Math.max(0, def.health - dmg);
    }
  }

  private applyStrike(att: Fighter, def: Fighter, m: MoveData, wasAttacking: boolean, hx: number, hy: number, dirOverride?: 1 | -1, staleOverride?: number): void {
    if (m.damageFrac) m = { ...m, damage: Math.round(def.maxHealth * m.damageFrac) };
    const dir = dirOverride ?? att.facing;
    // anti-spam: a move repeated over and over does less and builds less meter
    const stale = m.kind === 'super' ? 0 : staleOverride ?? att.moveStale;
    const staleMul = Math.max(C.STALE_MIN, 1 - C.STALE_STEP * stale);
    if (this.canBlock(def, m.level)) {
      const perfect = this.frame - def.lastBlockPress <= C.PERFECT_BLOCK_WINDOW;
      def.crouching = def.buffer.isHeld(Btn.Down);
      def.setState('blockstun');
      def.stateFrame = 0;
      // Perfect Counter: free almost at once, with time to answer.
      def.stun = perfect ? C.PERFECT_COUNTER_STUN : Math.max(4, m.blockstun);
      if (!perfect && m.chip > 0) def.health = Math.max(1, def.health - Math.max(1, Math.round(m.chip * staleMul)));
      def.guard -= (perfect ? m.guardDamage / 2 : m.guardDamage) * staleMul;
      def.guardIdle = 0;
      att.meter = Math.min(C.METER_MAX, att.meter + (m.meterGain / 2) * staleMul);
      this.gainMeter(def, perfect ? C.PERFECT_BLOCK_METER : 3);
      if (perfect) def.stats.perfectBlocks++;
      this.applyPush(att, def, m.pushback * 0.9, dir);
      this.freeze = Math.max(this.freeze, Math.max(2, m.hitstop - 3));
      this.events.push({ type: 'block', attacker: att.idx, defender: def.idx, perfect, x: hx, y: hy });
      if (def.guard <= 0) {
        def.guard = C.GUARD_MAX;
        def.setState('guardBreak');
        def.stun = C.GUARD_BREAK_FRAMES;
        this.events.push({ type: 'guardBreak', player: def.idx });
      }
      return;
    }

    // Super armour absorbs one strike (not supers, not while already in a combo).
    if (this.hasArmor(def) && m.kind !== 'super' && def.comboHits === 0) {
      def.armorUsed = true;
      const dmg = Math.max(1, Math.round(m.damage * 0.6 * staleMul * this.damageMul(att, def)));
      this.dealDamage(att, def, dmg);
      this.gainMeter(att, m.meterGain / 2);
      this.freeze = Math.max(this.freeze, Math.max(4, m.hitstop - 2));
      this.events.push({ type: 'armor', player: def.idx, x: hx, y: hy });
      return;
    }

    // Clean hit.
    const counter = wasAttacking;
    const n = def.comboHits;
    const minScale = m.kind === 'super' ? C.SUPER_SCALE_MIN : C.COMBO_SCALE_MIN;
    // Overthrow Mode improves combo potential: damage scaling falls off half as fast.
    const step = (att.def.tuning?.comboScaleStep ?? C.COMBO_SCALE_STEP) * (att.rage > 0 ? 0.5 : 1);
    const scale = Math.max(minScale, 1 - step * Math.max(0, n - 1));
    const dmg = Math.max(1, Math.round(m.damage * scale * staleMul * (counter ? C.COUNTER_DAMAGE_MUL * (att.def.legend?.counterDamageMul ?? 1) : 1) * this.damageMul(att, def)));
    this.dealDamage(att, def, dmg);
    def.comboHits++;
    def.comboDamage += dmg;
    att.stats.hits++;
    att.stats.maxCombo = Math.max(att.stats.maxCombo, def.comboHits);

    const decay = Math.min(C.HITSTUN_DECAY_MAX, Math.floor(n / 2) * 2);
    const stun = Math.max(6, m.hitstun + (counter ? C.COUNTER_HITSTUN_BONUS : 0) - decay);

    def.move = null;
    const held = (!!m.hold || def.cineHold > 0) && !m.launch && !m.knockdown;
    if (!m.hold && (m.launch || m.knockdown)) def.cineHold = 0;
    if (!held && (def.airborne || m.launch || m.knockdown)) {
      def.setState('airHit');
      def.stateFrame = 0;
      def.vy = m.launch ?? (def.airborne ? 0.1 : 0.09);
      if (def.y <= 0) def.y = 0.01;
      def.vx = dir * 0.035;
      def.juggle++;
      def.crouching = false;
    } else {
      def.setState('hitstun');
      def.stateFrame = 0;
      def.stun = stun;
    }
    this.applyPush(att, def, m.pushback, dir);
    if (m.bind) {
      def.bound = Math.max(def.bound, m.bind);
      this.events.push({ type: 'ability', player: att.idx, moveId: m.id, kind: 'bind' });
    }
    if (m.hold && def.state === 'hitstun') {
      def.cineHold = m.hold;
      def.stun = Math.max(def.stun, m.hold);
      def.escapable = false;
    } else if (held) def.stun = Math.max(def.stun, def.cineHold);
    if (m.immobilize && def.state === 'hitstun') {
      def.stun = Math.max(def.stun, m.immobilize);
      def.escapable = !m.web;
      if (m.web) def.webbed = def.stun;
      this.events.push({ type: 'ability', player: att.idx, moveId: m.id, kind: 'bind' });
    }
    if (m.pull !== undefined && !def.airborne) {
      def.x = Math.max(-C.STAGE_HALF_WIDTH + 0.4, Math.min(C.STAGE_HALF_WIDTH - 0.4, att.x + att.facing * m.pull));
      def.pushVel = 0;
      this.events.push({ type: 'pull', attacker: att.idx, defender: def.idx });
    }
    if (m.onHit && att.state === 'attack' && att.move?.id === m.id && att.def.moves[m.onHit]) {
      this.startMove(att, att.def.moves[m.onHit]);
      att.moveConnected = true;
    }

    const gain = m.meterGain * staleMul * (att.rage > 0 ? (att.def.rageMode?.meterMul ?? 1.5) : 1) * (att.def.tuning?.meterGainMul ?? 1);
    this.gainMeter(att, gain);
    this.gainMeter(def, m.meterGain / 2);
    this.freeze = Math.max(this.freeze, m.hitstop + (counter ? 2 : 0));
    this.events.push({ type: 'hit', attacker: att.idx, defender: def.idx, damage: dmg, counter, combo: def.comboHits, level: m.level, moveId: m.id, super: m.kind === 'super', x: hx, y: hy, stale });
  }

  private gainMeter(f: Fighter, amt: number): void {
    const before = Math.floor(f.meter / C.METER_PER_LEVEL);
    f.meter = Math.min(C.METER_MAX, f.meter + amt);
    const after = Math.floor(f.meter / C.METER_PER_LEVEL);
    if (after > before) this.events.push({ type: 'meterLevel', player: f.idx, level: after });
  }

  private applyPush(att: Fighter, def: Fighter, amount: number, dir: number): void {
    if (this.atWall(def) && Math.sign(def.x) === dir) {
      att.pushVel = -dir * amount;
    } else {
      def.pushVel = dir * amount;
    }
  }

  /** An ultimate's held defender stays in front of the attacker and is carried up and down with them. */
  private updateCineHold(f: Fighter): void {
    if (f.cineHold <= 0) return;
    f.cineHold--;
    const o = this.fighters[1 - f.idx];
    const going = o.state === 'attack' && !!o.move?.cine && f.state === 'hitstun' && f.health > 0;
    if (!going) {
      f.cineHold = 0;
      f.stun = Math.min(f.stun, 20);
      if (f.y > 0.001 && f.state === 'hitstun') {
        f.setState('airHit');
        f.vy = 0;
      }
      return;
    }
    f.y = o.y;
    f.vy = 0;
    f.x = Math.max(-C.STAGE_HALF_WIDTH + 0.4, Math.min(C.STAGE_HALF_WIDTH - 0.4, o.x + o.facing * 0.95));
    f.pushVel = 0;
    if (f.stun < 2) f.stun = 2;
  }

  // --------------------------------------------------------- per frame end

  private postFrame(f: Fighter): void {
    if (f.rage > 0) f.rage--;
    if (f.buff > 0) f.buff--;
    if (f.bound > 0) f.bound--;
    if (f.webbed > 0) f.webbed = f.state === 'hitstun' || f.state === 'airHit' ? f.webbed - 1 : 0;
    if (f.invulnTimer > 0) f.invulnTimer--;
    for (const k in f.cooldowns) if (f.cooldowns[k] > 0) f.cooldowns[k]--;
    if (f.state !== 'blockstun' && f.state !== 'block') {
      f.guardIdle++;
      if (f.guardIdle > C.GUARD_REGEN_DELAY) f.guard = Math.min(C.GUARD_MAX, f.guard + C.GUARD_REGEN * (f.def.legend?.guardRegenMul ?? 1));
    }
    // Combo ends when the defender is free again.
    const inCombo = f.state === 'hitstun' || f.state === 'airHit' || f.state === 'knockdown' || f.state === 'guardBreak' || f.state === 'thrown';
    if (!inCombo && f.comboHits > 0 && f.state !== 'ko') {
      this.events.push({ type: 'comboEnd', player: f.idx, hits: f.comboHits, damage: f.comboDamage });
      f.comboHits = 0;
      f.comboDamage = 0;
      f.juggle = 0;
      if (this.training && this.config.training?.infiniteHealth) f.health = f.maxHealth;
      // Training never ends a round, so an ultimate becomes usable again once its combo is over.
      const o = this.fighters[1 - f.idx];
      const ult = o.def.moveMap.ultimate;
      if (this.training && ult) delete o.abilityUses[ult];
    }
    if (this.training && this.config.training?.infiniteMeter) f.meter = C.METER_MAX;
  }

  // ---------------------------------------------------------------- rounds

  private checkKo(): void {
    const [a, b] = this.fighters;
    const aDead = a.health <= 0, bDead = b.health <= 0;
    if (!aDead && !bDead) return;
    const winner = aDead && bDead ? null : aDead ? 1 : 0;
    this.endRound(winner, true);
    const double = aDead && bDead;
    const perfect = winner !== null && this.fighters[winner].health === this.fighters[winner].maxHealth;
    this.lastKoPerfect = perfect;
    for (const f of [a, b]) {
      if (f.health <= 0) {
        f.move = null;
        if (f.airborne) {
          f.state = 'ko';
          f.stateFrame = 0;
          if (f.vy <= 0) f.vy = 0.08;
        } else {
          f.setState('ko');
          f.y = 0.001;
          f.vy = 0.1;
          f.vx = -f.facing * 0.04;
        }
      }
    }
    this.events.push({ type: 'ko', loser: aDead ? 0 : 1, double, perfect });
    this.freeze = 24;
  }

  private endRound(winner: number | null, _ko: boolean): void {
    this.phase = 'ko';
    this.phaseFrame = 0;
    this.roundWinner = winner;
    this.projectiles = [];
    this.clash = null;
  }

  private finishRound(): void {
    const [a, b] = this.fighters;
    const w = this.roundWinner;
    if (w === null) {
      a.wins++;
      b.wins++;
    } else this.fighters[w].wins++;
    this.roundHistory.push(w);
    this.events.push({ type: 'roundEnd', winner: w, round: this.round });
    const need = this.config.roundsToWin;
    if (a.wins >= need || b.wins >= need) {
      this.phase = 'matchOver';
      this.matchWinner = a.wins >= need && b.wins >= need ? null : a.wins >= need ? 0 : 1;
      this.events.push({ type: 'matchEnd', winner: this.matchWinner });
      return;
    }
    this.round++;
    this.startRound();
  }
}
