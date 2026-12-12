import { Simulation } from '../combat/simulation';
import { Btn, type FighterDef, type InputBits, type SimEvent } from '../combat/types';
import { CpuController, DIFFICULTIES } from '../ai/cpu';
import { FixedStepLoop } from '../engine/gameLoop';
import { METER_LEVEL_NAMES } from '../combat/constants';

export type MatchMode = 'cpu' | 'versus' | 'training';
export type DummyMode = 'stand' | 'crouch' | 'block' | 'blockLow' | 'jump' | 'cpu';

export interface MatchOptions {
  mode: MatchMode;
  p1: FighterDef;
  p2: FighterDef;
  costumes: [number, number];
  difficulty: number;
  roundsToWin: number;
  roundSeconds: number;
  seed?: number;
}

export interface Callout {
  id: number;
  text: string;
  sub?: string;
  kind: 'big' | 'left' | 'right' | 'center';
  color?: string;
  t: number;
}

/**
 * One match: owns the simulation, the fixed-step loop and the controllers.
 * Input sources are injected (keyboard/gamepad readers), so this class is
 * also usable headless in tests.
 */
export class MatchSession {
  readonly opts: MatchOptions;
  sim: Simulation;
  readonly loop: FixedStepLoop;
  cpu: CpuController | null = null;
  dummyMode: DummyMode = 'stand';
  paused = false;
  pauseReason: 'menu' | 'disconnect' | 'hidden' | null = null;
  callouts: Callout[] = [];
  private calloutId = 0;
  private koSlowmo = 0;
  private listeners: ((e: SimEvent) => void)[] = [];
  readInput: (p: 0 | 1) => InputBits = () => 0;
  afterStep: () => void = () => {};
  lastInputs: [InputBits, InputBits] = [0, 0];
  reducedMotion = false;
  elapsedMs = 0;

  constructor(opts: MatchOptions) {
    this.opts = opts;
    this.sim = this.makeSim();
    this.loop = new FixedStepLoop(() => this.stepOnce());
    this.makeCpu();
  }

  private makeSim(): Simulation {
    const o = this.opts;
    return new Simulation({
      p1: o.p1,
      p2: o.p2,
      roundsToWin: o.roundsToWin,
      roundSeconds: o.mode === 'training' ? 0 : o.roundSeconds,
      training: o.mode === 'training' ? { infiniteHealth: true, infiniteMeter: false } : undefined,
    });
  }

  private makeCpu(): void {
    const o = this.opts;
    if (o.mode === 'cpu' || o.mode === 'training') {
      this.cpu = new CpuController(1, DIFFICULTIES[o.difficulty] ?? DIFFICULTIES[2], o.p2.ai, o.seed ?? 1337);
    } else this.cpu = null;
  }

  onEvent(fn: (e: SimEvent) => void): () => void {
    this.listeners.push(fn);
    return () => (this.listeners = this.listeners.filter((l) => l !== fn));
  }

  setDifficulty(i: number): void {
    if (this.cpu) this.cpu.difficulty = DIFFICULTIES[i] ?? DIFFICULTIES[2];
  }

  private dummyInput(): InputBits {
    const me = this.sim.fighters[1];
    const toward = me.facing === 1 ? Btn.Right : Btn.Left;
    void toward;
    switch (this.dummyMode) {
      case 'crouch':
        return Btn.Down;
      case 'block':
        return Btn.Block;
      case 'blockLow':
        return Btn.Block | Btn.Down;
      case 'jump':
        return this.sim.frame % 50 < 2 ? Btn.Up : 0;
      case 'cpu':
        return this.cpu ? this.cpu.update(this.sim) : 0;
      default:
        return 0;
    }
  }

  stepOnce(): void {
    const p1 = this.readInput(0);
    let p2: InputBits;
    if (this.opts.mode === 'versus') p2 = this.readInput(1);
    else if (this.opts.mode === 'training') p2 = this.dummyInput();
    else p2 = this.cpu!.update(this.sim);
    if (this.opts.mode === 'training' && this.dummyMode !== 'cpu') this.cpu?.update(this.sim); // keep observation history warm
    this.lastInputs = [p1, p2];
    const events = this.sim.step([p1, p2]);
    this.afterStep();
    for (const e of events) {
      this.toCallout(e);
      for (const l of this.listeners) l(e);
    }
  }

  /** Called every display frame. Returns interpolation alpha. */
  tick(nowMs: number): number {
    if (this.paused) {
      this.loop.reset();
      return 1;
    }
    if (this.koSlowmo > 0) {
      this.loop.timeScale = 0.35;
      this.koSlowmo--;
    } else this.loop.timeScale = 1;
    this.elapsedMs = nowMs;
    return this.loop.tick(nowMs);
  }

  pause(reason: MatchSession['pauseReason'] = 'menu'): void {
    if (this.sim.phase === 'matchOver') return;
    this.paused = true;
    this.pauseReason = reason;
  }

  resume(): void {
    this.paused = false;
    this.pauseReason = null;
    this.loop.reset();
  }

  /** Rematch with the same fighters: reuses all loaded assets, only resets the sim. */
  rematch(): void {
    this.sim = this.makeSim();
    this.cpu?.reset();
    this.callouts = [];
    this.paused = false;
    this.loop.reset();
  }

  private callout(text: string, kind: Callout['kind'], color?: string, sub?: string): void {
    this.callouts.push({ id: ++this.calloutId, text, kind, color, sub, t: this.elapsedMs || performance.now() });
    if (this.callouts.length > 12) this.callouts.shift();
  }

  private toCallout(e: SimEvent): void {
    const side = (p: number): Callout['kind'] => (p === 0 ? 'left' : 'right');
    switch (e.type) {
      case 'roundStart': {
        const r = this.sim;
        const final = r.fighters[0].wins === r.config.roundsToWin - 1 && r.fighters[1].wins === r.config.roundsToWin - 1;
        this.callout(final ? 'FINAL ROUND' : `ROUND ${e.round}`, 'big');
        break;
      }
      case 'fight':
        this.callout('FIGHT!', 'big', '#FF3030');
        break;
      case 'ko':
        this.callout(e.double ? 'DOUBLE K.O.' : 'K.O.', 'big', '#FF3030', e.perfect ? 'PERFECT' : undefined);
        if (!this.reducedMotion) this.koSlowmo = 70;
        break;
      case 'timeout':
        this.callout('TIME', 'big');
        break;
      case 'roundEnd':
        break;
      case 'matchEnd':
        break;
      case 'block':
        if (e.perfect) this.callout('PERFECT BLOCK', side(e.defender), '#7fd6ff');
        break;
      case 'hit':
        if (e.counter) this.callout('COUNTER', side(e.attacker), '#D4AF37');
        if (e.onBeat && e.combo >= 2) this.callout('ON BEAT', side(e.attacker), '#c58bff');
        break;
      case 'guardBreak':
        this.callout('GUARD BREAK', side(1 - e.player), '#FF3030');
        break;
      case 'throwTech':
        this.callout('TECH', 'center', '#C5C8D0');
        break;
      case 'special':
        if (e.moveId === 'rage') this.callout('RAGE ACTIVATED', side(e.player), '#FF3030');
        else if (e.super) this.callout(this.sim.fighters[e.player].def.moves[e.moveId]?.name.toUpperCase() ?? 'SUPER', side(e.player), '#D4AF37');
        break;
      case 'meterLevel':
        if (e.level >= 2) this.callout(METER_LEVEL_NAMES[e.level], side(e.player), e.level >= 4 ? '#FF3030' : '#D4AF37');
        break;
      case 'comboEnd':
        if (e.hits >= 3) this.callout(e.hits >= 6 ? 'PLATINUM COMBO' : `${e.hits} HIT COMBO`, side(1 - e.player), '#F5F5F7', `${e.damage} DMG`);
        break;
      default:
        break;
    }
  }
}
