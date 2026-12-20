import { Btn, type InputBits, type FighterStateName, type HitLevel } from '../combat/types';
import type { Simulation } from '../combat/simulation';
import { SUPER_COST, CLASH_TAP_GAP as C_TAP_GAP } from '../combat/constants';
import { Rng } from './rng';

export interface Difficulty {
  id: string;
  name: string;
  /** Frames between something happening and the CPU being allowed to see it. */
  reaction: number;
  /** Frames between fresh offensive decisions. */
  thinkInterval: number;
  blockRate: number;
  lowHighReadRate: number; // chance of choosing the correct block height
  antiAirRate: number;
  comboRate: number;
  throwTechRate: number;
  errorRate: number; // chance of a random, sub-optimal action
  aggression: number;
  superRate: number;
}

/** Five levels. Higher levels decide better; they never get more damage or read live inputs. */
export const DIFFICULTIES: Difficulty[] = [
  { id: 'beginner', name: 'Beginner', reaction: 32, thinkInterval: 26, blockRate: 0.12, lowHighReadRate: 0.3, antiAirRate: 0.05, comboRate: 0.05, throwTechRate: 0.02, errorRate: 0.45, aggression: 0.35, superRate: 0.02 },
  { id: 'easy', name: 'Easy', reaction: 25, thinkInterval: 20, blockRate: 0.3, lowHighReadRate: 0.45, antiAirRate: 0.2, comboRate: 0.2, throwTechRate: 0.1, errorRate: 0.3, aggression: 0.45, superRate: 0.05 },
  { id: 'normal', name: 'Normal', reaction: 18, thinkInterval: 14, blockRate: 0.52, lowHighReadRate: 0.6, antiAirRate: 0.4, comboRate: 0.45, throwTechRate: 0.25, errorRate: 0.18, aggression: 0.55, superRate: 0.15 },
  { id: 'hard', name: 'Hard', reaction: 13, thinkInterval: 10, blockRate: 0.7, lowHighReadRate: 0.75, antiAirRate: 0.6, comboRate: 0.7, throwTechRate: 0.4, errorRate: 0.1, aggression: 0.62, superRate: 0.3 },
  { id: 'legend', name: 'Legend', reaction: 10, thinkInterval: 7, blockRate: 0.82, lowHighReadRate: 0.85, antiAirRate: 0.78, comboRate: 0.88, throwTechRate: 0.55, errorRate: 0.04, aggression: 0.68, superRate: 0.5 },
];

interface Observation {
  x: number;
  y: number;
  state: FighterStateName;
  attacking: boolean; // in startup or active frames
  /** How many times the opponent has just repeated this move (anti-spam read). */
  spam: number;
  level: HitLevel | null;
  airborne: boolean;
  vy: number;
  projectileIncoming: number; // distance of nearest incoming projectile, Infinity if none
}

/**
 * CPU opponent. It only looks at a delayed copy of the opponent's visible state
 * (never the opponent's controller input) and produces controller-style input bits
 * that go through exactly the same simulation rules as a human player.
 */
export class CpuController {
  readonly idx: number;
  difficulty: Difficulty;
  private rng: Rng;
  private history: Observation[] = [];
  private plan: InputBits[] = [];
  private holdBlockFrames = 0;
  private blockLow = false;
  private thinkTimer = 0;
  private personality: { aggression: number; zoning: number; jumpiness: number };

  constructor(idx: number, difficulty: Difficulty, personality: { aggression: number; zoning: number; jumpiness: number }, seed = 1234) {
    this.idx = idx;
    this.difficulty = difficulty;
    this.personality = personality;
    this.rng = new Rng(seed);
  }

  private observe(sim: Simulation): void {
    const o = sim.fighters[1 - this.idx];
    const me = sim.fighters[this.idx];
    let proj = Infinity;
    let projSpam = 0;
    for (const p of sim.projectiles) {
      if (p.owner === this.idx) continue;
      const toward = Math.sign(me.x - p.x) === Math.sign(p.vx);
      if (toward) {
        proj = Math.min(proj, Math.abs(me.x - p.x));
        projSpam = Math.max(projSpam, p.stale ?? 0);
      }
    }
    const phase = o.movePhase;
    this.history.push({
      x: o.x, y: o.y, state: o.state, attacking: phase === 'startup' || phase === 'active',
      level: o.move ? o.move.level : null, spam: Math.max(projSpam, o.move && o.move.kind !== 'super' ? o.moveStale : 0), airborne: o.airborne, vy: o.vy, projectileIncoming: proj,
    });
    if (this.history.length > 90) this.history.shift();
  }

  /** The opponent as it looked `reaction` frames ago. */
  private seen(): Observation | null {
    const i = this.history.length - 1 - this.difficulty.reaction;
    return i >= 0 ? this.history[i] : null;
  }

  update(sim: Simulation): InputBits {
    this.observe(sim);
    if (sim.phase !== 'fight') {
      this.plan = [];
      return 0;
    }
    const me = sim.fighters[this.idx];
    const d = this.difficulty;
    const seen = this.seen();
    const fwd = me.facing === 1 ? Btn.Right : Btn.Left;
    const back = me.facing === 1 ? Btn.Left : Btn.Right;
    const r = this.rng;

    // Power Clash and immobilize escapes: mash. The tap rate scales with difficulty (Beginner about 3/s, Legend about 7/s).
    if (sim.clash || (me.escapable && me.stun > 0)) {
      const gap = Math.max(C_TAP_GAP, Math.round(d.reaction / 3.2));
      this.plan = [];
      return sim.frame % gap === 0 && !r.chance(d.errorRate) ? Btn.LP : 0;
    }

    // Being thrown: guess a tech.
    if (me.state === 'thrown') {
      if (me.stateFrame === 3 && r.chance(d.throwTechRate)) return Btn.Throw;
      return 0;
    }

    // Keep blocking through blockstun / committed block.
    if (me.state === 'blockstun' || this.holdBlockFrames > 0) {
      this.holdBlockFrames = Math.max(0, this.holdBlockFrames - 1);
      if (seen?.attacking && seen.level) this.blockLow = this.pickBlockLow(seen.level);
      return Btn.Block | (this.blockLow ? Btn.Down : 0);
    }

    // Continue a planned sequence.
    if (this.plan.length > 0) return this.plan.shift()!;

    // Combo follow-ups: confirm on what is visible right now on our own move (we know if *we* hit).
    if (me.state === 'attack' && me.moveConnected) {
      const o = sim.fighters[1 - this.idx];
      if (o.state === 'hitstun' && r.chance(d.comboRate)) {
        if (me.meter >= SUPER_COST && r.chance(d.superRate)) return this.press(Btn.Super);
        return this.press(Btn.Special | (r.chance(0.5) ? Btn.LK : Btn.LP));
      }
      return 0;
    }

    if (!me.actionable || !seen) return 0;

    const dist = Math.abs(seen.x - me.x);

    // Defensive reactions (based on delayed information).
    if (seen.projectileIncoming < 3.2 && r.chance(Math.min(0.95, d.blockRate * (1 + 0.2 * seen.spam)))) {
      this.holdBlockFrames = 14;
      this.blockLow = false;
      if (r.chance(this.personality.jumpiness * 0.6)) {
        this.plan = [Btn.Up | fwd, Btn.Up | fwd, ...Array(14).fill(0), Btn.HK, Btn.HK];
        this.holdBlockFrames = 0;
        return this.plan.shift()!;
      }
      return Btn.Block;
    }
    if (seen.airborne && seen.state !== 'airHit' && dist < 2.6 && seen.vy < 0.05 && r.chance(d.antiAirRate * 0.25)) {
      return this.press(Btn.Down | Btn.HP);
    }
    if (seen.attacking && dist < 2.6 && !seen.airborne) {
      // A move the player keeps repeating gets read: the CPU blocks it more often, at the right height.
      const read = Math.min(0.6, 0.15 * seen.spam);
      if (r.chance(d.blockRate * (0.35 + read))) {
        this.blockLow = this.pickBlockLow(seen.level ?? 'mid', seen.spam >= 3);
        this.holdBlockFrames = 16;
        return Btn.Block | (this.blockLow ? Btn.Down : 0);
      }
    }

    // Offense: only every thinkInterval frames.
    if (this.thinkTimer > 0) {
      this.thinkTimer--;
      return dist > 2.2 && r.chance(this.aggr()) ? fwd : 0;
    }
    this.thinkTimer = d.thinkInterval + r.int(0, 6);

    if (r.chance(d.errorRate)) {
      // A random, sloppy action.
      return this.press(r.pick([Btn.HK, Btn.HP, Btn.Up | fwd, back, Btn.Down | Btn.HK, 0]));
    }

    if (me.meter >= SUPER_COST && dist < 2.0 && r.chance(d.superRate * 0.5)) return this.press(Btn.Super);

    if (dist > 3.6) {
      if (r.chance(this.personality.zoning) && me.def.moves[me.def.moveMap.specialP].projectile) return this.press(Btn.Special | Btn.LP);
      if (r.chance(this.personality.jumpiness * 0.3)) return this.walk(fwd, 6, Btn.Up | fwd);
      if (r.chance(0.35)) {
        this.plan = [fwd, 0, fwd];
        return 0;
      }
      return this.walk(fwd, d.thinkInterval);
    }
    if (dist > 1.7) {
      const roll = r.next();
      if (roll < 0.25 * this.aggr()) return this.press(Btn.HK);
      if (roll < 0.4 * this.aggr()) return this.press(Btn.Down | Btn.HK);
      if (roll < 0.4 * this.aggr() + this.personality.jumpiness * 0.25) {
        this.plan = [Btn.Up | fwd, Btn.Up | fwd, ...Array(16).fill(0), Btn.HP, Btn.HP];
        return this.plan.shift()!;
      }
      if (roll < 0.75) return this.walk(fwd, 10);
      return this.walk(back, 8);
    }
    // Close range.
    const roll = r.next();
    if (roll < 0.14) return this.press(Btn.Throw);
    if (roll < 0.34) {
      // Light string into a special if it hits (combo branch handles confirm).
      this.plan = [0, 0, 0, 0, 0, Btn.LP, Btn.LP];
      return this.press(Btn.LP);
    }
    if (roll < 0.46) return this.press(Btn.Down | Btn.LK);
    if (roll < 0.54) return this.press(fwd | Btn.HP);
    if (roll < 0.64) return this.press(Btn.Special | Btn.LK);
    if (roll < 0.72) return this.press(Btn.HP);
    if (roll < 0.72 + (1 - this.aggr()) * 0.3) {
      this.holdBlockFrames = 12;
      this.blockLow = r.chance(0.5);
      return Btn.Block;
    }
    return this.walk(back, 6);
  }

  private aggr(): number {
    return (this.difficulty.aggression + this.personality.aggression) / 2;
  }

  private pickBlockLow(level: HitLevel, known = false): boolean {
    const correct = level === 'low' ? true : level === 'overhead' ? false : this.blockLow;
    return known || this.rng.chance(this.difficulty.lowHighReadRate) ? correct : !correct;
  }

  /** Press for two frames then release, so the edge is visible to the sim. */
  private press(bits: InputBits): InputBits {
    this.plan.unshift(bits, 0);
    return bits;
  }

  private walk(dir: InputBits, frames: number, then?: InputBits): InputBits {
    this.plan = Array(Math.max(0, frames - 1)).fill(dir);
    if (then) this.plan.push(then, then);
    return dir;
  }

  reset(): void {
    this.history = [];
    this.plan = [];
    this.holdBlockFrames = 0;
    this.thinkTimer = 0;
  }
}
