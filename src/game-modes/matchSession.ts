import { Simulation } from '../combat/simulation';
import { Btn, type FighterDef, type InputBits, type SimEvent } from '../combat/types';
import { CpuController, DIFFICULTIES } from '../ai/cpu';
import { FixedStepLoop } from '../engine/gameLoop';
import { METER_LEVEL_NAMES } from '../combat/constants';
import { CommandMatcher, primaryFinalNote, stageFinale, type FinisherScript } from '../finishers';

/** Final Judgment plays on its own after this long if the winner has not started a command (3 s). */
const AUTO_FINISHER_FRAMES = 180;

export type MatchMode = 'cpu' | 'versus' | 'training';

/** FINAL JUDGMENT: an optional, non-graphic cinematic finisher after the match-deciding K.O. */
export const FINAL_NOTE_OFFER_FROM = 24; // KO-phase frame when the prompt appears (after the K.O. freeze)
export const FINAL_NOTE_FRAMES = 300; // default cinematic length (5 s)
export const DEFAULT_FINAL_NOTE_WINDOW = 10; // seconds

export interface FinaleState {
  state: 'none' | 'offer' | 'playing' | 'done';
  winner: number;
  /** Cinematic frame (0..length) while playing. */
  frame: number;
  /** Cinematic length in frames (FINAL_NOTE_FRAMES unless the winner's Final Judgment sets its own). */
  length: number;
  /** Whether the winner is a human player (shows the prompt). */
  human: boolean;
  performed: boolean;
  /** The finisher being offered / played (null when the winner has none). */
  script: FinisherScript | null;
  /** Primary Final Judgment or the arena's Stage Finale. */
  kind: 'primary' | 'stage';
  /** Frames since the prompt appeared, and the window length (0 = no limit, practice). */
  offerFrame: number;
  offerFrames: number;
  /** Wall-clock time the prompt has been up, in 60ths of a second (the window is real seconds even on a slow device). */
  offerClock: number;
  /** The arena's Stage Finale, when this arena has one. */
  stage: FinisherScript | null;
  /** Steps entered so far (practice input history), newest last. */
  history: { step: string; ok: boolean }[];
  /** How far into the command the player is. */
  progress: number;
}

const NO_FINALE = (): FinaleState => ({
  state: 'none', winner: -1, frame: 0, length: FINAL_NOTE_FRAMES, human: false, performed: false,
  script: null, kind: 'primary', offerFrame: 0, offerFrames: 0, offerClock: 0, stage: null, history: [], progress: 0,
});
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
  /** Stage id (src/arenas). Purely visual: the simulation is identical on every stage. */
  arena?: string;
  /** Final Judgment practice: the dummy drops to one hit, the prompt never times out, and the round resets after each try. */
  practice?: boolean;
}

export interface Callout {
  id: number;
  text: string;
  sub?: string;
  kind: 'big' | 'left' | 'right' | 'center' | 'quote';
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
  /** Perfect Counter: a short slow-motion beat (render frames). */
  private counterSlowmo = 0;
  private listeners: ((e: SimEvent) => void)[] = [];
  readInput: (p: 0 | 1) => InputBits = () => 0;
  afterStep: () => void = () => {};
  lastInputs: [InputBits, InputBits] = [0, 0];
  reducedMotion = false;
  elapsedMs = 0;
  finale: FinaleState = NO_FINALE();
  private finaleCpuWill = false;
  private finaleClock = 0;
  private finalePrev: InputBits = Btn.Super; // a Super still held from the K.O. does not count
  private matchers: { primary: CommandMatcher | null; stage: CommandMatcher | null } = { primary: null, stage: null };
  /** Final Judgment window in seconds (settings). */
  finalNoteWindow = DEFAULT_FINAL_NOTE_WINDOW;
  /** Any Super press performs Final Judgment (settings: simplified commands). */
  simpleFinishers = false;
  /** Every winner finishes the match: if no command is entered, the Final Judgment plays on its own. */
  autoFinishers = true;
  /** Finishers performed this session (for progression): ids. */
  performedLog: string[] = [];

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
      roundsToWin: o.practice ? 1 : o.roundsToWin,
      roundSeconds: o.mode === 'training' ? 0 : o.roundSeconds,
      training: o.mode === 'training' && !o.practice ? { infiniteHealth: true, infiniteMeter: false } : undefined,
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
    if (this.opts.practice) {
      // one clean hit finishes the dummy; after each try the round starts over
      const d = this.sim.fighters[1];
      if (this.sim.phase === 'fight' && d.health > 1) d.health = 1;
      if (this.sim.phase === 'matchOver' || (this.finale.state === 'done' && this.finale.winner >= 0)) {
        this.rematch();
        return;
      }
    }
    this.updateFinaleOffer(p1, p2);
    // the match result is already decided: the K.O. holds while the prompt is up and while the cinematic plays
    if (this.finale.state === 'playing' || this.finale.state === 'offer') return;
    const events = this.sim.step([p1, p2]);
    this.afterStep();
    for (const e of events) {
      this.toCallout(e);
      for (const l of this.listeners) l(e);
    }
  }

  /** Is the K.O. that just happened going to end the match? */
  private matchDecidingKo(): number {
    const sim = this.sim;
    if ((this.opts.mode === 'training' && !this.opts.practice) || sim.phase !== 'ko' || sim.roundWinner === null) return -1;
    const w = sim.roundWinner;
    const loser = sim.fighters[1 - w];
    if (loser.health > 0) return -1; // time-outs do not get a finisher
    return sim.fighters[w].wins + 1 >= sim.config.roundsToWin ? w : -1;
  }

  private updateFinaleOffer(p1: InputBits, p2: InputBits): void {
    const f = this.finale;
    if (f.state === 'playing' || f.state === 'done') return;
    if (f.state === 'none') {
      const w = this.matchDecidingKo();
      if (w < 0 || this.sim.phaseFrame < FINAL_NOTE_OFFER_FROM) return;
      const human = this.opts.mode !== 'cpu' || w === 0;
      const wdef = this.sim.fighters[w].def;
      const primary = primaryFinalNote(wdef) ?? null;
      const stage = stageFinale(this.opts.arena) ?? null;
      if (!primary && !stage) {
        this.finale = { ...NO_FINALE(), state: 'done', winner: w };
        return;
      }
      this.finale = {
        ...NO_FINALE(), state: 'offer', winner: w, human, script: primary, stage,
        offerFrames: this.opts.practice ? 0 : Math.round(this.finalNoteWindow * 60),
      };
      const held = w === 0 ? p1 : p2;
      this.matchers = {
        primary: primary ? new CommandMatcher(primary.command, held) : null,
        stage: stage ? new CommandMatcher(stage.command, held) : null,
      };
      this.finalePrev = held;
      // A CPU winner performs it sometimes (seeded, so replays match).
      this.finaleCpuWill = !human && (this.autoFinishers || ((this.opts.seed ?? 1337) + this.sim.round * 7 + this.sim.frame) % 2 === 0);
      this.callout('NOW DO THEM DIRTY!', 'big', '#D4AF37');
      for (const l of this.listeners) l({ type: 'special', player: w, moveId: 'finalNoteOffer', super: false });
      return;
    }
    // offer: the window counts down while the K.O. holds
    const w = f.winner;
    const bits = w === 0 ? p1 : p2;
    const facing = this.sim.fighters[w].facing;
    f.offerFrame++;
    let pick: 'primary' | 'stage' | null = null;
    if (f.human) {
      const fresh = bits & ~this.finalePrev;
      if (this.simpleFinishers && fresh & Btn.Super) pick = bits & Btn.Down && f.stage ? 'stage' : f.script ? 'primary' : 'stage';
      if (!pick && this.matchers.stage?.feed(bits, facing, f.offerFrame)) pick = 'stage';
      if (!pick && this.matchers.primary?.feed(bits, facing, f.offerFrame)) pick = 'primary';
      const m = this.matchers.primary ?? this.matchers.stage;
      if (m) {
        f.history = m.history.map((h) => ({ step: h.step, ok: h.ok }));
        f.progress = m.progress;
      }
      // Block declines and finishes the match normally
      if (!pick && fresh & Btn.Block && !this.opts.practice) {
        f.state = 'done';
        this.finalePrev = bits;
        return;
      }
      this.finalePrev = bits;
      // Auto finish: nobody started a command after a few seconds (or the window is about to close).
      if (!pick && this.autoFinishers && !this.opts.practice && f.script) {
        const t = Math.max(f.offerFrame, f.offerClock);
        const idle = f.progress === 0 && t >= AUTO_FINISHER_FRAMES;
        const closing = f.offerFrames > 0 && t >= f.offerFrames - 1;
        if (idle || closing) pick = 'primary';
      }
    } else if (f.offerFrame >= 45) {
      if (this.finaleCpuWill && f.script) pick = 'primary';
      else f.state = 'done';
    }
    if (pick) {
      const script = pick === 'stage' ? f.stage! : f.script!;
      f.script = script;
      f.kind = pick;
      f.state = 'playing';
      f.frame = 0;
      f.length = script.frames;
      f.performed = true;
      this.finaleClock = 0;
      this.performedLog.push(script.id);
      for (const l of this.listeners) l({ type: 'special', player: w, moveId: 'finalNote', super: true });
      return;
    }
    if (f.offerFrames > 0 && Math.max(f.offerFrame, f.offerClock) >= f.offerFrames) f.state = 'done';
  }

  /** Practice / developer preview: play a finisher right now (the sim holds still; nothing is scored). */
  previewFinale(script: FinisherScript, winner = 0): void {
    this.finale = { ...NO_FINALE(), state: 'playing', winner, human: true, script, kind: script.slot === 'stage' ? 'stage' : 'primary', length: script.frames, performed: true };
    this.finaleClock = 0;
    this.elapsedMs = 0;
    for (const l of this.listeners) l({ type: 'special', player: winner, moveId: 'finalNote', super: true });
  }

  /** Skip the rest of the cinematic (any button). */
  skipFinale(): void {
    if (this.finale.state === 'playing') this.finale.frame = this.finale.length;
  }

  /** Called every display frame. Returns interpolation alpha. */
  tick(nowMs: number): number {
    if (this.paused) {
      this.loop.reset();
      return 1;
    }
    if (this.finale.state === 'playing') {
      // The simulation holds still; the cinematic runs on display time.
      const dt = this.elapsedMs ? Math.min(100, nowMs - this.elapsedMs) : 16;
      this.elapsedMs = nowMs;
      this.finaleClock += dt;
      this.finale.frame = Math.min(this.finale.length, Math.max(this.finale.frame, Math.floor((this.finaleClock / 1000) * 60)));
      if (this.finale.frame >= this.finale.length) {
        this.finale.state = 'done';
        this.loop.reset();
        // a preview outside a K.O. hands straight back to the fight
        if (this.sim.phase === 'fight') this.finale = NO_FINALE();
      }
      return 1;
    }
    if (this.finale.state === 'offer' && this.elapsedMs) this.finale.offerClock += (Math.min(100, Math.max(0, nowMs - this.elapsedMs)) * 60) / 1000;
    if (this.koSlowmo > 0) {
      this.loop.timeScale = 0.35;
      this.koSlowmo--;
    } else if (this.counterSlowmo > 0) {
      this.loop.timeScale = 0.3;
      this.counterSlowmo--;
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
    this.finale = NO_FINALE();
    this.finalePrev = Btn.Super;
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
        if (this.sim.round === 1) {
          for (const f of this.sim.fighters) {
            const q = pickLine(f.def.quotes?.entrance, (this.opts.seed ?? 0) + f.idx);
            if (q) this.callout(`“${q}”`, 'quote', '#F5F5F7', f.def.name);
          }
        }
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
        if (e.perfect) {
          this.callout('PERFECT COUNTER', side(e.defender), '#7fd6ff', 'PUNISH NOW');
          if (!this.reducedMotion) this.counterSlowmo = 18;
        }
        break;
      case 'revengeBreak':
        this.callout('REVENGE BREAKER', side(e.player), '#FF3030', 'COMBO BROKEN');
        break;
      case 'clash':
        if (e.phase === 'start') this.callout('POWER CLASH!', 'big', '#D4AF37', 'MASH ATTACK');
        else this.callout(e.winner == null ? 'CLASH CANCELLED' : `${this.sim.fighters[e.winner].def.name.toUpperCase()} WINS THE CLASH`, 'center', '#D4AF37');
        break;
      case 'escape':
        this.callout('ESCAPED', side(e.player), '#C5C8D0');
        break;
      case 'hit':
        if (e.counter) this.callout('COUNTER', side(e.attacker), '#D4AF37');
        // anti-spam feedback: the same move again and again is losing its power
        if ((e.stale ?? 0) >= 3 && e.combo <= 1) this.callout('TOO PREDICTABLE', side(e.attacker), '#9aa0ad', 'MIX IT UP');
        break;
      case 'guardBreak':
        this.callout('GUARD BREAK', side(1 - e.player), '#FF3030');
        break;
      case 'throwTech':
        this.callout('TECH', 'center', '#C5C8D0');
        break;
      case 'special':
        if (e.moveId === 'rage') {
          const d = this.sim.fighters[e.player].def;
          const named = d.rageMode?.displayRating !== undefined;
          this.callout(named ? d.rageMode!.name.toUpperCase() : 'OVERTHROW MODE', named ? 'big' : side(e.player), '#FF3030', named ? 'OVERTHROW MODE' : 'NOTHING LEFT TO LOSE');
          const q = pickLine(d.quotes?.rage, this.sim.frame);
          if (q) this.callout(`“${q}”`, 'quote', '#F5F5F7', d.name);
        }
        else if (e.moveId === this.sim.crownBreaker(this.sim.fighters[e.player]).id) this.callout(this.sim.crownBreaker(this.sim.fighters[e.player]).name.toUpperCase(), side(e.player), '#FF3030', 'UNBLOCKABLE GUARD BREAK');
        else if (e.super) this.callout(this.sim.fighters[e.player].def.moves[e.moveId]?.name.toUpperCase() ?? 'SUPER', side(e.player), '#D4AF37');
        else {
          const m = this.sim.fighters[e.player].def.moves[e.moveId];
          if (m?.shout) {
            this.callout(m.name.toUpperCase(), side(e.player), '#D4AF37');
            this.callout(`“${m.shout}”`, 'quote', '#F5F5F7', this.sim.fighters[e.player].def.name);
          }
        }
        break;
      case 'ability': {
        if (e.kind === 'bind') {
          this.callout('IMMOBILIZED', side(1 - e.player), '#D4AF37', 'MASH TO ESCAPE');
          break;
        }
        const m = this.sim.fighters[e.player].def.moves[e.moveId];
        if (m) this.callout(m.name.toUpperCase(), side(e.player), '#D4AF37', m.heal ? 'HEALTH RESTORED' : m.empower ? 'POWER UP' : undefined);
        break;
      }
      case 'meterLevel':
        if (e.level >= 2) this.callout(METER_LEVEL_NAMES[e.level], side(e.player), e.level >= 4 ? '#FF3030' : '#D4AF37');
        break;
      case 'comboEnd':
        if (e.hits >= 3) this.callout(e.hits >= 6 ? 'CROWN COMBO' : `${e.hits} HIT COMBO`, side(1 - e.player), '#F5F5F7', `${e.damage} DMG`);
        break;
      default:
        break;
    }
  }
}

/** Picks one line from a list (deterministic for a given seed). */
export function pickLine(list: string[] | undefined, seed: number): string | undefined {
  if (!list?.length) return undefined;
  return list[Math.abs(Math.floor(seed)) % list.length];
}
