import { BattleRenderer } from '../render/battleRenderer';
import { InputManager } from '../input/inputManager';
import { applyBalance, loadBalance } from '../dev/balance';
import { DEFAULT_KEYS_P1, DEFAULT_KEYS_P2, sanitizeKeyBindings, sanitizePadBindings } from '../input/bindings';
import { audio, type Sfx } from '../audio/audioEngine';
import { MatchSession, type MatchOptions } from '../game-modes/matchSession';
import { loadSettings, saveSettings, type Settings } from '../settings/settings';
import { applyCreatorUnlock, loadProgress, recordArcadeWin, recordFinisher, recordMatch, recordAchievement, hasAchievement, wonWithCompanion, saveProgress, type Progress } from '../progression/progression';
import { arcadeAdvance, arcadeContinue, arcadeResult, buildLadder, newRun, type ArcadeRun } from '../game-modes/arcade';
import { ARENAS, RANDOM_ARENA } from '../data/arenas';
import { CREATOR_PACK, creatorUnlocked, isCreator } from '../data/fighters/creator';
import { applyLegendTuning, loadLegendTuning } from '../dev/legendTuning';
import { EXECUTIVE_BOSS, PLAYABLE, SELECTABLE } from '../data/fighters';
import { loadPersonalPack } from '../personal/personalPack';
import type { FighterDef } from '../combat/types';
import { RAGE_HEALTH_THRESHOLD } from '../combat/constants';

/** The royal hall behind the menus and the character select. */
export const SHOWCASE_ARENA = 'throne-room';

export type Screen = 'loading' | 'title' | 'menu' | 'select' | 'battle' | 'fighters' | 'settings' | 'credits' | 'balance' | 'owner' | 'finishers' | 'arcade';

type Listener = () => void;

/** Top-level game controller shared by the React UI. */
export class GameApp {
  renderer: BattleRenderer | null = null;
  readonly input = new InputManager();
  settings: Settings = loadSettings();
  progress: Progress = loadProgress();
  session: MatchSession | null = null;
  screen: Screen = 'loading';
  lastResult: { earned: number; winner: number | null; unlock?: 'streak' | 'challengeDone' | 'unlocked'; achievement?: { name: string; desc: string } } | null = null;
  /** The last blow each player took this round (for 'won with ...' achievements). */
  private lastBlow: ({ attacker: number; moveId: string } | null)[] = [null, null];
  private koBlow: { attacker: number; moveId: string } | null = null;
  /** Per player: their ultimate connected at least once this match. */
  private ultimateLanded = [false, false];
  disconnectNotice: string | null = null;
  /** Short-lived "controller connected / disconnected" toast. */
  padNotice: string | null = null;
  private padNoticeTimer = 0;

  private showPadNotice(text: string): void {
    this.padNotice = text;
    clearTimeout(this.padNoticeTimer);
    this.padNoticeTimer = window.setTimeout(() => {
      this.padNotice = null;
      this.emit();
    }, 3500);
    this.emit();
  }
  private listeners = new Set<Listener>();
  private lastFrame = performance.now();
  private pauseHeld = false;
  private showcase: [FighterDef, FighterDef] = [PLAYABLE[0], PLAYABLE[1]];
  private resultRecorded = false;
  /** False while a winner's companion celebrates (the results screen waits for it). */
  resultsReady = false;
  devTools = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEV_TOOLS === 'true';
  frameMs = 16.7;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(): void {
    this.listeners.forEach((l) => l());
  }

  async init(canvas: HTMLCanvasElement, onProgress: (p: number, label: string) => void): Promise<void> {
    onProgress(0.1, 'Starting graphics engine');
    this.input.attach();
    this.input.deadzone = this.settings.deadzone;
    this.input.vibration = this.settings.vibration;
    this.applyBindings();
    await loadPersonalPack();
    this.applyAudioSettings();
    this.renderer = await BattleRenderer.create(canvas, this.settings);
    onProgress(0.55, 'Building The Underground');
    await new Promise((r) => setTimeout(r, 30));
    this.renderer.setFighters(this.showcase[0], 0, this.showcase[1], 0);
    onProgress(0.85, 'Warming up fighters');
    await this.renderer.scene.whenReadyAsync();
    onProgress(1, 'Ready');
    window.addEventListener('resize', () => this.renderer?.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.session && this.session.opts.mode !== 'versus' && !this.session.paused) {
        this.session.pause('hidden');
        audio.suspend();
        this.emit();
      }
    });
    this.input.onPadDisconnected = (index) => {
      const s = this.session;
      if (s && this.screen === 'battle' && this.input.devices.some((d) => d.kind === 'gamepad' && d.index === index)) {
        s.pause('disconnect');
        this.disconnectNotice = 'Controller disconnected. Reconnect it, or press Resume to continue on keyboard.';
        this.emit();
      }
      if (this.session) this.input.autoAssign(this.session.opts.mode === 'versus' ? 2 : 1);
      this.showPadNotice('Controller disconnected');
    };
    this.input.onPadConnected = (_index, id) => {
      // A Bluetooth pad often connects (or reconnects under a new index) after the match has started:
      // hand it to the players straight away instead of waiting for the next match.
      if (this.session) this.input.autoAssign(this.session.opts.mode === 'versus' ? 2 : 1);
      if (this.disconnectNotice) this.disconnectNotice = 'Controller reconnected. Press Resume to continue.';
      this.showPadNotice(`Controller connected · ${padName(id)}`);
    };
    this.renderer.engine.runRenderLoop(() => this.frame());
    this.screen = 'title';
    this.emit();
  }

  private frame(): void {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.frameMs = now - this.lastFrame;
    this.lastFrame = now;
    const r = this.renderer!;
    if (this.screen !== 'battle' || !this.session) this.input.pausePressed(); // drain menu Escape taps
    if (this.screen === 'battle' && this.session) {
      const s = this.session;
      const pauseDown = this.input.pausePressed();
      if (pauseDown && !this.pauseHeld && s.sim.phase !== 'matchOver') {
        if (s.paused) this.resume();
        else this.pause();
      }
      this.pauseHeld = pauseDown;
      const alpha = s.tick(now);
      if (s.finale.state === 'playing') {
        const press = this.input.takeAnyPress(); // drains presses made before the cinematic too
        if (press && s.finale.frame > 30) s.skipFinale();
      }
      r.renderBattle(s.paused ? 0 : dt, s.sim, alpha, s.finale);
      // sounds, vibration and announcer lines cued by Final Judgment timeline
      for (const c of r.companions.cues.splice(0)) audio.play(c.cue, 1, c.x);
      for (const c of r.ultimate.cues.splice(0)) audio.play(c);
      for (const c of r.finaleCues.splice(0)) {
        if (c.kind === 'sound' && c.name) audio.play(c.name as Sfx);
        else if (c.kind === 'announce' && c.name) audio.announce(c.name);
        else if (c.kind === 'rumble') {
          this.input.vibrate(0, c.amount ?? 0.6, 260);
          this.input.vibrate(1, c.amount ?? 0.6, 260);
        }
      }
      if (s.sim.phase === 'matchOver' && !this.resultRecorded) this.recordResult();
    } else {
      r.renderShowcase(dt, this.screen === 'select' ? 'select' : 'menu');
    }
  }

  applyAudioSettings(): void {
    audio.volumes = { ...this.settings.volume };
    audio.announcerVoice = this.settings.announcerVoice;
    audio.applyVolumes();
  }

  /** Loads saved (validated) bindings into the input manager. */
  applyBindings(): void {
    const c = this.settings.controls;
    this.input.keyBindings = [sanitizeKeyBindings(c?.keys?.[0], DEFAULT_KEYS_P1), sanitizeKeyBindings(c?.keys?.[1], DEFAULT_KEYS_P2)];
    this.input.padBindings = sanitizePadBindings(c?.pad);
  }

  /** Saves the input manager's current bindings (null resets to defaults). */
  saveBindings(reset = false): void {
    this.updateSettings({ controls: reset ? null : { keys: [this.input.keyBindings[0], this.input.keyBindings[1]], pad: this.input.padBindings } });
    this.applyBindings();
    this.emit();
  }

  updateSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch, volume: { ...this.settings.volume, ...(patch.volume ?? {}) } };
    saveSettings(this.settings);
    this.applyAudioSettings();
    this.input.deadzone = this.settings.deadzone;
    this.input.vibration = this.settings.vibration;
    this.renderer?.applySettings(this.settings);
    if (this.session) {
      this.session.reducedMotion = this.settings.reducedMotion;
      this.session.finalNoteWindow = this.settings.finalNoteWindow;
      this.session.simpleFinishers = this.settings.simpleFinishers;
      this.session.autoFinishers = this.settings.autoFinishers;
    }
    this.emit();
  }

  go(screen: Screen): void {
    this.screen = screen;
    // leaving for anything but a fight or the ladder ends the Arcade run
    if (screen !== 'battle' && screen !== 'arcade') {
      this.arcade = null;
      this.arcadeFighter = null;
    }
    if (screen === 'arcade') {
      this.endSession();
      audio.setMood('select');
    }
    if (screen === 'menu' || screen === 'title' || screen === 'fighters' || screen === 'settings' || screen === 'credits' || screen === 'balance' || screen === 'owner' || screen === 'finishers') {
      this.endSession();
      audio.setMood('menu');
      this.renderer?.setArena(SHOWCASE_ARENA);
      this.renderer?.setFighters(this.showcase[0], 0, this.showcase[1], 0);
    }
    if (screen === 'select') {
      this.endSession();
      audio.setMood('select');
    }
    this.emit();
  }

  previewFighters(a: FighterDef, ca: number, b: FighterDef, cb: number): void {
    this.renderer?.setFighters(a, ca, b, cb);
  }

  previewArena(id: string): void {
    this.renderer?.setArena(id);
  }

  startMatch(opts: MatchOptions): void {
    this.endSession();
    if (import.meta.env.DEV) {
      // developer balancing overrides (never in production builds)
      const t = loadBalance();
      opts = { ...opts, p1: applyBalance(opts.p1, t[opts.p1.id]), p2: applyBalance(opts.p2, t[opts.p2.id]) };
    }
    // the owner's tuning for his legendary creator fighter (Legendary configuration only)
    const tune = (d: FighterDef) => (isCreator(d.id) && d.legend ? applyLegendTuning(d, loadLegendTuning()) : d);
    opts = { ...opts, p1: tune(opts.p1), p2: tune(opts.p2) };
    const s = new MatchSession(opts);
    s.reducedMotion = this.settings.reducedMotion;
    s.finalNoteWindow = this.settings.finalNoteWindow;
    s.simpleFinishers = this.settings.simpleFinishers;
    s.autoFinishers = this.settings.autoFinishers;
    this.input.autoAssign(opts.mode === 'versus' ? 2 : 1);
    s.readInput = (p) => this.input.read(p);
    s.afterStep = () => this.input.endStep();
    this.wireEvents(s);
    this.session = s;
    this.resultRecorded = false;
    this.resultsReady = false;
    this.lastResult = null;
    this.lastBlow = [null, null];
    this.koBlow = null;
    this.ultimateLanded = [false, false];
    this.renderer!.setArena(opts.arena ?? 'underground');
    this.renderer!.setFighters(opts.p1, opts.costumes[0], opts.p2, opts.costumes[1]);
    this.renderer!.showHitboxes = false;
    this.screen = 'battle';
    audio.setMood('fight');
    this.startMusic();
    audio.resync();
    this.emit();
  }

  private wireEvents(s: MatchSession): void {
    const r = () => this.renderer!;
    s.onEvent((e) => {
      switch (e.type) {
        case 'hit': {
          this.lastBlow[e.defender] = { attacker: e.attacker, moveId: e.moveId };
          if (s.sim.fighters[e.attacker].def.moves[e.moveId]?.cine) this.ultimateLanded[e.attacker] = true;
          const heavy = e.damage >= 70;
          audio.play(e.super ? 'impact' : heavy ? 'hitHeavy' : 'hitLight', Math.min(1.2, 0.6 + e.damage / 150), e.x);
          if (e.counter) audio.play('counter');
          r().onHit(e.x, e.y, e.super ? 'super' : e.counter ? 'counter' : heavy ? 'heavy' : 'hit', e.damage);
          this.input.vibrate(e.defender as 0 | 1, heavy ? 0.9 : 0.4, heavy ? 180 : 80);
          if (heavy) audio.cheer();
          const mv = s.sim.fighters[e.attacker].def.moves[e.moveId];
          if (mv?.shake) r().camera.shake(0.15 * mv.shake);
          break;
        }
        case 'block':
          audio.play(e.perfect ? 'perfect' : 'block', 1, e.x);
          if (e.perfect) audio.announce('Perfect counter!');
          r().onHit(e.x, e.y, e.perfect ? 'perfect' : 'block', 0);
          break;
        case 'revengeBreak':
          audio.play('guardBreak');
          audio.announce('Revenge breaker!');
          r().effects.shockwave(e.x, [1, 0.1, 0.12], 3);
          r().effects.burst([1, 0.15, 0.15], e.x, e.y, -0.2, 90);
          r().camera.shake(0.08);
          break;
        case 'clash':
          if (e.phase === 'start') {
            audio.play('super', 0.8);
            audio.announce('Power clash!');
            r().effects.burst([1, 0.75, 0.2], e.x, e.y, -0.2, 120);
          } else {
            audio.play('impact', 1.1, e.x);
            r().effects.burst(e.winner == null ? [0.9, 0.9, 0.95] : [1, 0.75, 0.2], e.x, e.y, -0.2, 160);
            r().camera.shake(0.1);
          }
          break;
        case 'pull':
          audio.play('whiff');
          break;
        case 'catch':
          audio.play('meter', 0.6);
          break;
        case 'whiff':
          audio.play('whiff');
          break;
        case 'jump':
          audio.play('jump');
          break;
        case 'land':
          audio.play('land', 0.6, s.sim.fighters[e.player].x);
          r().onLand(s.sim.fighters[e.player].x);
          break;
        case 'knockdown':
          audio.play('land', 2.2, s.sim.fighters[e.player].x);
          r().onLand(s.sim.fighters[e.player].x);
          r().camera.shake(0.05);
          break;
        case 'dash':
          audio.play('dash');
          break;
        case 'throw':
          audio.play('throw');
          break;
        case 'throwTech':
          audio.play('tech');
          break;
        case 'guardBreak':
          audio.play('guardBreak');
          break;
        case 'companion':
          r().companionEvent(s.sim, e.phase, e.player, e.x);
          if (e.phase === 'hit') {
            if (s.sim.fighters[e.player].def.companion?.style === 'blast') r().camera.shake(0.14);
            else {
              audio.play('boom', 0.8);
              r().effects.shockwave(e.x, [1, 0.7, 0.25], 2.2);
              r().camera.shake(0.08);
            }
          }
          break;
        case 'special': {
          const caller = s.sim.fighters[e.player].def;
          const vm = caller.moves[e.moveId];
          if (e.moveId === caller.moveMap.assist) {
            // companion call: a whistle (or a crack of lightning), then the shout
            audio.play(caller.companion?.style === 'blast' ? 'lightning' : 'whistle');
            if (vm?.voice) {
              const line = vm.voice;
              setTimeout(() => audio.fighterLine(line), 520);
            }
          } else if (vm?.voice) audio.fighterLine(vm.voice);
          if (e.moveId === 'finalNoteOffer') {
            audio.play('finaleSting');
            audio.announce('Now do them dirty!');
          } else if (e.moveId === 'finalNote') {
            audio.play('super');
            audio.setMood('victory');
          } else if (e.moveId === 'rage') {
            audio.play('rage');
            audio.announce('Overthrow activated!');
            audio.setMood('rage');
          } else if (e.moveId === s.sim.crownBreaker(s.sim.fighters[e.player]).id) {
            audio.play('special');
            audio.announce('Crown breaker!');
          } else if (e.super) {
            audio.play('super');
            const f = s.sim.fighters[e.player];
            r().effects.spark('super', f.x, 1.2, -0.3);
          } else {
            audio.play(s.sim.fighters[e.player].def.moves[e.moveId]?.projectile ? 'projectile' : 'special');
          }
          break;
        }
        case 'ability':
          audio.play('super', 0.7);
          break;
        case 'meterLevel':
          audio.play('meter');
          break;
        case 'roundStart':
          audio.announce(s.callouts[s.callouts.length - 1]?.text === 'FINAL ROUND' ? 'Final round' : `Round ${e.round}`);
          audio.setMood('fight');
          audio.resync();
          break;
        case 'fight':
          audio.announce('Fight!');
          break;
        case 'ko':
          this.koBlow = this.lastBlow[e.loser];
          audio.play('ko');
          audio.announce(e.perfect ? 'Knockout! Perfect!' : 'Knockout!');
          audio.cheer();
          r().camera.shake(0.12);
          break;
        case 'timeout':
          this.koBlow = null;
          audio.announce('Time!');
          break;
        case 'matchEnd':
          audio.setMood('victory');
          setTimeout(() => audio.announce(e.winner === null ? 'Draw game' : s.opts.mode === 'cpu' && e.winner === 1 ? 'You lose' : 'Winner! The crown is yours!'), 400);
          this.emit();
          break;
        case 'comboEnd':
          if (e.hits >= 6) audio.announce('Crown combo!');
          break;
        default:
          break;
      }
      // Adaptive music: intense when someone is in danger.
      if (e.type === 'hit' && s.sim.phase === 'fight') {
        const low = s.sim.fighters.some((f) => f.health / f.maxHealth <= RAGE_HEALTH_THRESHOLD);
        if (low && audio.mood === 'fight') audio.setMood('intense');
      }
    });
  }

  private recordResult(): void {
    const s = this.session!;
    this.resultRecorded = true;
    const wDef = s.sim.matchWinner === null ? null : s.sim.fighters[s.sim.matchWinner].def;
    if (wDef?.companion) {
      this.resultsReady = false;
      const match = s;
      setTimeout(() => {
        if (this.session === match) {
          this.resultsReady = true;
          this.emit();
        }
      }, 2600);
    } else this.resultsReady = true;
    if (s.opts.mode === 'training') return;
    const me = s.sim.fighters[0];
    const w = s.sim.matchWinner;
    const result = {
      fighter: me.def.id,
      opponent: s.sim.fighters[1].def.id,
      mode: s.opts.mode,
      difficulty: s.opts.difficulty,
      won: w === null ? null : w === 0,
      maxCombo: me.stats.maxCombo,
      knockouts: s.sim.roundHistory.filter((x) => x === 0).length,
      perfect: s.sim.lastKoPerfect && w === 0,
      specials: me.stats.specials,
      supers: me.stats.supers,
    };
    const recorded = recordMatch(this.progress, result);
    const earned = recorded.earned;
    let progress = recorded.progress;
    let unlock: 'streak' | 'challengeDone' | 'unlocked' | undefined;
    if (CREATOR_PACK && !creatorUnlocked(progress.unlocks)) {
      const u = applyCreatorUnlock(progress, result, { id: CREATOR_PACK.id, streak: CREATOR_PACK.unlock.streak, minDifficulty: CREATOR_PACK.unlock.minDifficulty });
      progress = u.progress;
      unlock = u.event;
    }
    if (s.finale.performed && s.finale.human && s.finale.script) progress = recordFinisher(progress, s.finale.script.id);
    // secret achievement: the match-deciding blow was the player's companion assist
    let achievement: { name: string; desc: string } | undefined;
    const ach = me.def.companion?.achievement;
    const earnedIt = me.def.companion?.support === 'ultimate'
      ? this.ultimateLanded[0]
      : this.koBlow?.attacker === 0 && wonWithCompanion(me.def, this.koBlow.moveId);
    if (ach && w === 0 && earnedIt && !hasAchievement(progress, ach.id)) {
      progress = recordAchievement(progress, ach.id);
      achievement = { name: ach.name, desc: ach.desc };
    }
    if (this.arcade?.state === 'fighting') {
      this.arcade = arcadeResult(this.arcade, w === 0);
      if (w === 0) progress = recordArcadeWin(progress, this.arcade.fighter, this.arcade.state === 'cleared');
    }
    this.progress = progress;
    saveProgress(progress);
    this.lastResult = { earned, winner: w, unlock, achievement };
    this.emit();
  }

  /** Fight music: the creator's own theme when he fights and the owner has supplied the file, else a random beat. */
  private startMusic(): void {
    const s = this.session;
    const theme = CREATOR_PACK?.theme;
    const creatorIn = !!s && s.sim.fighters.some((f) => isCreator(f.def.id));
    audio.startFightTrack(creatorIn ? theme?.url : undefined, theme?.name);
  }

  /** Replaces saved progress (owner tools: unlock / reset). */
  setProgress(p: Progress): void {
    this.progress = p;
    saveProgress(p);
    this.emit();
  }

  pause(): void {
    this.session?.pause('menu');
    audio.suspend();
    this.emit();
  }

  resume(): void {
    this.disconnectNotice = null;
    audio.resume();
    this.session?.resume();
    this.input.clear();
    this.emit();
  }

  /** The Arcade run in progress (null outside Arcade mode). */
  arcade: ArcadeRun | null = null;
  arcadeFighter: FighterDef | null = null;

  /** Start an Arcade run with this fighter: six rivals that get harder, then the boss. */
  startArcade(fighter: FighterDef, costume: number, difficulty: number): void {
    const pool = SELECTABLE.map((d) => d.id);
    const arenas = ARENAS.filter((a) => a.playable && a.id !== RANDOM_ARENA).map((a) => a.id);
    this.arcadeFighter = fighter;
    this.arcade = newRun(fighter.id, costume, difficulty, buildLadder(fighter.id, pool, arenas, difficulty, Math.random, !!EXECUTIVE_BOSS));
    this.go('arcade');
  }

  /** Play the current rung of the ladder. */
  arcadeFight(): void {
    const run = this.arcade;
    if (!run || !this.arcadeFighter) return;
    const stage = run.stages[run.index];
    const p2 = stage.boss && EXECUTIVE_BOSS ? EXECUTIVE_BOSS : SELECTABLE.find((d) => d.id === stage.opponent) ?? PLAYABLE[0];
    const fighter = this.arcadeFighter;
    this.startMatch({
      mode: 'cpu', p1: fighter, p2, costumes: [run.costume, fighter.id === p2.id ? 1 : 0], difficulty: stage.difficulty,
      roundsToWin: this.settings.roundsToWin, roundSeconds: this.settings.roundSeconds, seed: Math.floor(Math.random() * 1e9), arena: stage.arena,
    });
    this.arcade = { ...run, state: 'fighting' };
    this.emit();
  }

  /** After a win: show the ladder with the next rival. */
  arcadeNext(): void {
    if (!this.arcade) return;
    this.arcade = arcadeAdvance(this.arcade);
    this.go('arcade');
  }

  /** After a loss: try the same rival again. */
  arcadeRetry(): void {
    if (!this.arcade) return;
    this.arcade = arcadeContinue(this.arcade);
    this.arcadeFight();
  }

  rematch(): void {
    if (!this.session) return;
    this.session.rematch();
    this.lastBlow = [null, null];
    this.koBlow = null;
    this.ultimateLanded = [false, false];
    this.resultRecorded = false;
    this.resultsReady = false;
    this.lastResult = null;
    audio.resume();
    audio.setMood('fight');
    this.startMusic();
    this.emit();
  }

  endSession(): void {
    this.session = null;
    this.disconnectNotice = null;
    audio.resume();
  }
}

export const app = new GameApp();

if (app.devTools && typeof window !== 'undefined') {
  (window as unknown as { __rr: GameApp }).__rr = app;
  (window as unknown as { __rrAudio: typeof audio }).__rrAudio = audio;
}

/** "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)" -> "Xbox Wireless Controller". */
export function padName(id: string): string {
  const name = id.replace(/\s*\((?:STANDARD GAMEPAD\s*)?Vendor:.*\)\s*$/i, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim();
  return name || 'Gamepad';
}
