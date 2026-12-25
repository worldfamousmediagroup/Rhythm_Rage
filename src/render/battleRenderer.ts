import {
  AbstractEngine, Color3, DefaultRenderingPipeline, Engine, GlowLayer, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3, WebGPUEngine,
} from '@babylonjs/core';
import type { CharacterView } from '../characters/characterView';
import { ProceduralCharacter } from '../characters/proceduralCharacter';
import { SkinnedCharacter } from '../characters/skinnedCharacter';
import { modelEntryFor } from '../characters/modelRegistry';
import { createStudioEnvironment } from './studioEnvironment';
import { FinalNoteDirector, type FinaleFrame } from './finalNoteDirector';
import type { FinaleState } from '../game-modes/matchSession';
import { buildArena, type Arena } from '../arenas';
import type { ArenaSurge } from '../arenas/underground';
import { FightCamera, type CameraMode } from '../camera/fightCamera';
import { CombatEffects } from '../effects/combatEffects';
import { CompanionFx } from '../effects/companionFx';
import { UltimateFx } from '../effects/ultimateFx';
import type { AnimInput } from '../animations/poses';
import type { FighterDef, WorldBox } from '../combat/types';
import type { Simulation } from '../combat/simulation';
import type { Settings } from '../settings/settings';
import { Btn } from '../combat/types';
import { buildProp, disposeProp, type BuiltProp } from './finisherProps';

export interface RendererInfo {
  backend: 'WebGPU' | 'WebGL2' | 'WebGL1';
  fps: number;
}

/**
 * Babylon.js presentation layer. Reads the simulation (never writes to it).
 */
export class BattleRenderer {
  readonly engine: AbstractEngine;
  readonly scene: Scene;
  readonly camera: FightCamera;
  readonly backend: RendererInfo['backend'];
  arena: Arena;
  private arenaId = 'throne-room';
  effects: CombatEffects;
  rigs: [CharacterView, CharacterView] | null = null;
  /** Bumped whenever the fighter pair changes, so late model loads are discarded. */
  private rigGen = 0;
  /** Resolves when both realistic models are in (or have failed and fallen back). */
  modelsReady: Promise<void> = Promise.resolve();
  private rigKeys: [string, string] = ['', ''];
  private glow: GlowLayer | null = null;
  private pipeline: DefaultRenderingPipeline | null = null;
  private debugBoxes: Mesh[] = [];
  private debugMats: Record<string, StandardMaterial> = {};
  private facingAngle: [number, number] = [0, Math.PI];
  showHitboxes = false;
  private settings: Settings;
  private time = 0;
  hype = 0;
  contextLost = false;
  private finale: FinalNoteDirector;

  private constructor(engine: AbstractEngine, backend: RendererInfo['backend'], settings: Settings) {
    this.engine = engine;
    this.backend = backend;
    this.settings = settings;
    this.scene = new Scene(engine);
    this.scene.skipPointerMovePicking = true;
    this.camera = new FightCamera(this.scene);
    this.scene.environmentTexture = createStudioEnvironment(this.scene);
    this.arena = buildArena(this.arenaId, this.scene, settings.graphics);
    this.effects = new CombatEffects(this.scene, settings.graphics === 'low');
    this.companions = new CompanionFx(this.scene, this.effects, import.meta.env.BASE_URL);
    this.ultimate = new UltimateFx(this.scene, this.effects, import.meta.env.BASE_URL);
    this.finale = new FinalNoteDirector(this.scene);
    this.applySettings(settings);
    engine.onContextLostObservable.add(() => (this.contextLost = true));
    engine.onContextRestoredObservable.add(() => (this.contextLost = false));
  }

  /** WebGPU when available (and allowed), otherwise WebGL 2 (Babylon falls back to WebGL 1 if needed). */
  static async create(canvas: HTMLCanvasElement, settings: Settings): Promise<BattleRenderer> {
    let engine: AbstractEngine | null = null;
    let backend: RendererInfo['backend'] = 'WebGL2';
    if (settings.preferWebGPU) {
      try {
        if (await WebGPUEngine.IsSupportedAsync) {
          const gpu = new WebGPUEngine(canvas, { antialias: true, stencil: true, adaptToDeviceRatio: true });
          await gpu.initAsync();
          engine = gpu;
          backend = 'WebGPU';
        }
      } catch (e) {
        console.warn('[render] WebGPU init failed, falling back to WebGL', e);
        engine = null;
      }
    }
    if (!engine) {
      const gl = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }, true);
      backend = gl.webGLVersion >= 2 ? 'WebGL2' : 'WebGL1';
      engine = gl;
    }
    return new BattleRenderer(engine, backend, settings);
  }

  applySettings(s: Settings): void {
    const qualityChanged = s.graphics !== this.settings.graphics;
    const modelsChanged = s.realisticModels !== this.settings.realisticModels;
    this.settings = s;
    this.engine.setHardwareScalingLevel(1 / Math.max(0.4, Math.min(1, s.renderScale)) / (s.graphics === 'low' ? 1.25 : 1));
    this.camera.shakeEnabled = s.cameraShake && !s.reducedMotion;
    this.camera.cinematic = s.cinematicCamera && !s.reducedMotion;
    this.effects.enabled = s.particles;
    if (modelsChanged && this.rigs && this.lastFighters) {
      this.rigKeys = ['', ''];
      const [a, b, c, d] = this.lastFighters;
      this.rigs.forEach((r) => r.dispose());
      this.webs.forEach((w) => w && disposeProp(w));
      this.webs = [null, null];
      this.rigs = null;
      this.setFighters(a, b, c, d);
    }
    if (qualityChanged) {
      this.rebuildArena();
    }
    // Glow / bloom
    if (s.graphics !== 'low' && s.bloom) {
      if (!this.glow) {
        this.glow = new GlowLayer('glow', this.scene, { mainTextureRatio: s.graphics === 'ultra' ? 0.5 : 0.35, blurKernelSize: 48 });
        this.glow.intensity = 0.85;
      }
    } else if (this.glow) {
      this.glow.dispose();
      this.glow = null;
    }
    if (this.pipeline) {
      this.pipeline.dispose();
      this.pipeline = null;
    }
    if (s.graphics === 'high' || s.graphics === 'ultra') {
      const p = new DefaultRenderingPipeline('pp', true, this.scene, [this.camera.cam]);
      p.fxaaEnabled = true;
      p.imageProcessingEnabled = true;
      p.imageProcessing.contrast = 1.25;
      p.imageProcessing.exposure = 1.05;
      p.imageProcessing.vignetteEnabled = true;
      p.imageProcessing.vignetteWeight = 2.2;
      p.imageProcessing.vignetteColor.set(0, 0, 0, 1);
      p.bloomEnabled = s.bloom;
      p.bloomThreshold = 0.75;
      p.bloomWeight = 0.25;
      p.bloomKernel = 48;
      this.pipeline = p;
    }
  }

  /** Build (or reuse) the two fighter views. Rebuilt only when fighter/costume changes. */
  private lastFighters: [FighterDef, number, FighterDef, number] | null = null;
  setFighters(d1: FighterDef, c1: number, d2: FighterDef, c2: number): void {
    this.lastFighters = [d1, c1, d2, c2];
    this.companions.setOwners([d1.companion, d2.companion]);
    // one set of ultimate visuals serves whichever player performs it (also in a mirror match)
    this.ultimate.setOwners([d1.companion, d2.companion]);
    this.companionStage = { round: 0, intro: false, victory: false, frame: 0 };
    const k1 = `${d1.id}:${c1}`;
    // Mirror match: give P2 the alternate costume automatically.
    if (d1.id === d2.id && c1 === c2) c2 = (c2 + 1) % d2.costumes.length;
    const k2 = `${d2.id}:${c2}`;
    if (this.rigs && this.rigKeys[0] === k1 && this.rigKeys[1] === k2) return;
    const old = this.rigs;
    const keep = [old && this.rigKeys[0] === k1 ? old[0] : null, old && this.rigKeys[1] === k2 ? old[1] : null];
    const r1 = keep[0] ?? new ProceduralCharacter(this.scene, d1, c1, 'p1');
    const r2 = keep[1] ?? new ProceduralCharacter(this.scene, d2, c2, 'p2');
    if (old) {
      if (old[0] !== r1) old[0].dispose();
      if (old[1] !== r2) old[1].dispose();
    }
    this.rigs = [r1, r2];
    this.rigKeys = [k1, k2];
    this.registerRigMeshes();
    const gen = ++this.rigGen;
    const loads: Promise<void>[] = [];
    [[d1, c1], [d2, c2]].forEach(([d, c], i) => {
      const view = this.rigs![i];
      if (view.kind === 'skinned' || !this.settings.realisticModels || !modelEntryFor(d as FighterDef)) return;
      loads.push(
        SkinnedCharacter.load(this.scene, d as FighterDef, c as number, i === 0 ? 'p1' : 'p2')
          .then((sk) => {
            if (gen !== this.rigGen || !this.rigs) {
              sk.dispose();
              return;
            }
            const prev = this.rigs[i];
            sk.root.position.copyFrom(prev.root.position);
            sk.root.rotation.copyFrom(prev.root.rotation);
            prev.dispose();
            this.rigs[i] = sk;
            this.registerRigMeshes();
          })
          .catch((e) => console.warn('[render] realistic model unavailable, keeping the stylised fallback', e)),
      );
    });
    this.modelsReady = Promise.all(loads).then(() => undefined);
  }

  /** Switches the stage (no-op if it is already showing). */
  setArena(id: string): void {
    if (id === this.arenaId) return;
    this.arenaId = id;
    this.rebuildArena();
  }

  private rebuildArena(): void {
    if (this.finale.active) this.finale.end();
    this.arena.dispose();
    this.arena = buildArena(this.arenaId, this.scene, this.settings.graphics);
    this.registerRigMeshes();
  }

  private registerRigMeshes(): void {
    if (!this.rigs) return;
    const meshes = [...this.rigs[0].meshes, ...this.rigs[1].meshes] as Mesh[];
    this.arena.setRenderList(meshes);
    if (this.glow) for (const r of this.rigs) for (const m of r.glowMeshes) this.glow.addIncludedOnlyMesh(m);
    if (this.glow) for (const m of this.arena.glow) this.glow.addIncludedOnlyMesh(m);
  }

  setCameraMode(m: CameraMode): void {
    if (this.camera.mode !== m) {
      this.camera.mode = m;
    }
  }

  /** Menu / select scenes: fighters pose without a simulation. */
  renderShowcase(dt: number, mode: 'menu' | 'select'): void {
    this.time += dt;
    this.setCameraMode(mode);
    if (this.rigs) {
      const xs = mode === 'select' ? [-1.15, 1.15] : [-1.1, 1.1];
      this.rigs.forEach((rig, i) => {
        // the select screen shows the fighters' full artwork instead of the 3D figures
        rig.root.setEnabled(mode !== 'select');
        rig.root.position.set(xs[i], 0, mode === 'select' ? 0 : 0.6);
        const ang = i === 0 ? (mode === 'select' ? -0.5 : 0) : Math.PI + (mode === 'select' ? 0.5 : 0);
        rig.root.rotation.y = ang;
        const victory = mode === 'menu' && Math.floor(this.time / 6 + i) % 2 === 0;
        const a: AnimInput = {
          model: rig.def.model, state: victory ? 'victory' : 'idle', stateFrame: Math.floor(((this.time % 6) * 60)), move: null, moveFrame: 0,
          crouching: false, vy: 0, time: this.time * 60 + i * 30, lowGuard: false,
        };
        rig.animate(a, dt, 0.5);
      });
    }
    this.camera.update(dt, { x1: -1, y1: 0, x2: 1, y2: 0, time: this.time });
    this.arena.update(this.time, (this.time * 96) / 60 % 1, 0.2);
    this.effects.aura(0, null);
    this.effects.aura(1, null);
    this.effects.projectiles([], this.time);
    this.companions.update(dt, this.time, []);
    this.ultimate.update(dt, this.time, null, [], false);
    this.effects.dimBackground(0);
    this.hideDebug();
    this.scene.render();
  }

  /** Battle rendering with interpolation between the previous and current sim state. */
  private fxKey: [string, string] = ['', ''];

  /** Sounds, vibration and announcer lines Final Judgment asked for this frame (drained by the app). */
  finaleCues: { kind: 'sound' | 'rumble' | 'announce'; name?: string; amount?: number }[] = [];

  /** Effects requested by Final Judgment director. */
  private finaleFx(fn: FinaleFrame): void {
    for (const c of fn.crackle) {
      if (Math.random() < 0.4) this.effects.burst(c.color, c.world.x + (Math.random() - 0.5) * 0.9, c.world.y + (Math.random() - 0.5) * 1.4, c.world.z - 0.2, 10);
    }
    for (const c of fn.fx) {
      const p = c.world;
      switch (c.kind) {
        case 'burst':
          if (p) this.effects.burst(c.color ?? [1, 0.8, 0.3], p.x, p.y, p.z - 0.2, c.amount ?? 60);
          break;
        case 'ring':
          if (p) this.effects.shockwave(p.x, c.color ?? [1, 0.8, 0.3], c.amount ?? 4);
          break;
        case 'shake':
          this.camera.shake(c.amount ?? 0.1);
          break;
        case 'sound':
        case 'rumble':
        case 'announce':
          this.finaleCues.push({ kind: c.kind, name: c.name, amount: c.amount });
          break;
      }
    }
  }
  private rageSparkT = [0, 0];

  /**
   * Move-driven visual effects keyed by MoveData.fx (fired once, on the first active frame), plus
   * the gold lightning that crackles around a legendary fighter in Rage Mode.
   */
  private legendFx(sim: Simulation, i: number, x: number, y: number): void {
    const f = sim.fighters[i];
    const fx = this.effects;
    const m = f.move;
    if (f.def.legend && f.rage > 0) {
      this.rageSparkT[i] -= 1;
      if (this.rageSparkT[i] <= 0) {
        this.rageSparkT[i] = 6 + Math.floor(Math.random() * 10);
        fx.spark('gold', x + (Math.random() - 0.5) * 0.6, y + 0.4 + Math.random() * 1.4, -0.2, 14);
      }
    }
    if (!m || f.state !== 'attack' || !m.fx || f.moveFrame < m.startup) return;
    const key = `${m.id}:${sim.frame - f.moveFrame}`;
    if (this.fxKey[i] === key) return;
    this.fxKey[i] = key;
    const hx = x + f.facing * 0.8;
    switch (m.fx) {
      case 'crimson-punch':
        fx.spark('crimson', hx, y + 1.25, -0.2, 50);
        fx.shockwave(hx, [1, 0.1, 0.1], 1.2);
        break;
      case 'mma-combo':
        fx.spark('crimson', hx, y + 1.1, -0.2, 24);
        break;
      case 'guard-crush':
        fx.spark('gold', hx, y + 1.1, -0.2, 40);
        fx.spark('crimson', hx, y + 1.1, -0.2, 40);
        break;
      case 'crown-gold':
        fx.showCrown(x, y + 2.35, 1.0);
        fx.spark('gold', hx, y + 1.6, -0.2, 80);
        break;
      case 'ground-break':
        fx.shockwave(hx, [1, 0.12, 0.1], 4.5);
        fx.shockwave(hx, [1, 0.75, 0.25], 3);
        fx.spark('debris', hx, y + 0.1, -0.2, 70);
        fx.spark('crimson', hx, y + 0.2, -0.2, 60);
        this.camera.shake(0.07);
        break;
      case 'legend-heal':
        fx.spark('gold', x, y + 1.0, -0.2, 90);
        break;
      case 'legend-buff':
        fx.showCrown(x, y + 2.35, 1.4);
        fx.spark('gold', x, y + 1.2, -0.2, 70);
        fx.spark('crimson', x, y + 1.2, -0.2, 50);
        break;
      case 'legend-super':
        fx.showCrown(x, y + 2.35, 1.6);
        fx.spark('gold', hx, y + 1.0, -0.2, 120);
        fx.shockwave(hx, [1, 0.12, 0.1], 5);
        fx.shockwave(hx, [1, 0.75, 0.25], 3.5);
        fx.spark('debris', hx, y + 0.1, -0.2, 90);
        this.camera.shake(0.1);
        break;
      case 'rose-strike':
        fx.spark('crimson', hx, y + 1.25, -0.2, 40);
        fx.spark('gold', hx, y + 1.25, -0.2, 20);
        break;
      case 'rose-petals':
        fx.spark('crimson', hx, y + 1.0, -0.2, 60);
        break;
      case 'gold-chains':
        fx.spark('gold', hx, y + 0.9, -0.2, 70);
        fx.shockwave(hx, [1, 0.78, 0.3], 1.6);
        break;
      case 'rose-shield':
        fx.spark('gold', x, y + 1.1, -0.2, 60);
        fx.spark('crimson', x, y + 1.1, -0.2, 40);
        fx.shockwave(x, [1, 0.6, 0.55], 1.4);
        break;
      case 'gold-lightning':
        fx.spark('gold', hx, y + 1.6, -0.2, 90);
        fx.shockwave(hx, [1, 0.8, 0.3], 2.2);
        break;
      case 'royal-super':
        fx.spark('crimson', hx, y + 1.0, -0.2, 110);
        fx.spark('gold', hx, y + 1.3, -0.2, 90);
        fx.shockwave(hx, [1, 0.55, 0.5], 4.5);
        fx.shockwave(hx, [1, 0.78, 0.3], 3);
        this.camera.shake(0.08);
        break;
      case 'crown-breaker':
        fx.showCrown(hx, y + 1.9, 0.7);
        fx.spark('gold', hx, y + 1.2, -0.2, 70);
        fx.spark('crimson', hx, y + 1.2, -0.2, 50);
        fx.shockwave(hx, [1, 0.75, 0.25], 2);
        this.camera.shake(0.06);
        break;
      case 'companion-call': // the whistle: a crimson-and-gold flare at the caller's raised hand
        fx.spark('gold', x + f.facing * 0.35, y + 1.95, -0.2, 26);
        fx.spark('crimson', x + f.facing * 0.35, y + 1.95, -0.2, 18);
        break;
      case 'sonic-wave':
        // a red-and-gold sound blast: three rings rolling out from the fighter
        fx.shockwave(x + f.facing * 0.4, [1, 0.12, 0.1], 5.5);
        fx.shockwave(x + f.facing * 0.4, [1, 0.75, 0.25], 4);
        fx.shockwave(x + f.facing * 0.4, [1, 0.4, 0.2], 2.5);
        fx.spark('crimson', hx, y + 1.5, -0.2, 70);
        fx.spark('gold', hx, y + 1.5, -0.2, 70);
        this.camera.shake(0.12);
        break;
      case 'hat-throw':
        fx.spark('gold', hx, y + 1.6, -0.2, 30);
        break;
      case 'hair-bind':
        fx.spark('gold', hx, y + 1.3, -0.2, 30);
        fx.spark('crimson', hx, y + 1.3, -0.2, 20);
        break;
      case 'royal-collapse':
        fx.showCrown(x, y + 2.35, 1.8);
        fx.shockwave(hx, [1, 0.12, 0.1], 6);
        fx.shockwave(hx, [1, 0.75, 0.25], 4.5);
        fx.shockwave(hx, [0.4, 0.35, 0.35], 3);
        fx.spark('debris', hx, y + 0.1, -0.2, 140);
        fx.spark('gold', hx, y + 1.0, -0.2, 120);
        fx.spark('crimson', hx, y + 0.4, -0.2, 90);
        this.camera.shake(0.16);
        break;
      default:
        break;
    }
  }

  /** Companion assists (e.g. a pet that runs in): sprites, energy trail, entrance and victory moments. */
  companions: CompanionFx;
  ultimate: UltimateFx;
  private companionStage = { round: 0, intro: false, victory: false, frame: 0 };

  /** Sim companion event: the target is the other fighter. */
  companionEvent(sim: Simulation, phase: 'enter' | 'hit' | 'blocked', player: number, x: number): void {
    this.companions.event(phase, player, x, sim.fighters[1 - player].x);
  }

  private companionStageUpdate(sim: Simulation, pos: { x: number; y: number }[], finalePlaying: boolean): void {
    const st = this.companionStage;
    if (sim.frame < st.frame) {
      // a rematch restarted the same session
      st.round = 0;
      st.victory = false;
    }
    st.frame = sim.frame;
    if (sim.round !== st.round) {
      st.round = sim.round;
      st.intro = false;
      this.companions.roundReset();
    }
    if (sim.phase === 'intro' && sim.round === 1 && !st.intro) {
      st.intro = true;
      for (let i = 0; i < 2; i++) this.companions.entrance(i, pos[i].x, sim.fighters[i].facing, Math.random());
    }
    if (sim.phase === 'fight') for (let i = 0; i < 2; i++) this.companions.leave(i);
    const w = sim.matchWinner;
    if (sim.phase === 'matchOver' && w !== null && !finalePlaying && !st.victory && this.companions.has(w)) {
      st.victory = true;
      this.companions.victory(w, pos[w].x, sim.fighters[w].facing);
    }
  }

  /** Glowing hair-weave web wrapped around a fighter held by a web move (e.g. Weave Web). */
  private webs: (BuiltProp | null)[] = [null, null];
  private webFx(i: number, frames: number, x: number, y: number): void {
    let w = this.webs[i];
    if (frames <= 0) {
      if (w) {
        disposeProp(w);
        this.webs[i] = null;
      }
      return;
    }
    if (!w) {
      w = this.webs[i] = buildProp(this.scene, 'web', [0.95, 0.72, 0.32]);
      w.root.scaling.setAll(0.01);
    }
    // wraps in over 8 frames, shimmers while held
    const grow = Math.min(1, (this.time * 60 - (w.root.metadata?.t0 ?? (w.root.metadata = { t0: this.time * 60 }).t0)) / 8);
    const s = 1.15 * grow;
    w.root.scaling.set(s, s, s);
    w.root.position.set(x, y + 1.0, 0);
    w.root.rotation.y = this.time * 0.8;
    for (const m of w.mats) m.alpha = 0.55 + 0.3 * Math.sin(this.time * 9) * 0.5 + (frames < 20 ? (frames / 20) * 0.3 - 0.3 : 0);
  }

  /** Home-stage reaction: the arena answers its owner's Rage Mode (energy colour) and Final Judgment (gold). */
  private homeSurge(sim: Simulation, finale?: FinaleState): ArenaSurge | undefined {
    if (finale?.state === 'playing') {
      const w = sim.fighters[finale.winner];
      if (w.def.homeArena === this.arenaId) return { color: [1, 0.78, 0.3], strength: Math.min(1, finale.frame / 40) };
    }
    for (const f of sim.fighters) {
      if (f.rage > 0 && f.def.homeArena === this.arenaId) {
        const c = Color3.FromHexString(f.def.energy ?? '#C8102E');
        return { color: [c.r, c.g, c.b], strength: Math.min(1, f.rage / 30) };
      }
    }
    return undefined;
  }

  renderBattle(dt: number, sim: Simulation, alpha: number, finale?: FinaleState): void {
    this.time += dt;
    this.setCameraMode('battle');
    const rigs = this.rigs;
    if (!rigs) return;
    const pos: { x: number; y: number }[] = [];
    const playing = finale?.state === 'playing';
    if (playing && finale!.script && !this.finale.active) this.finale.begin([sim.fighters[0].x, sim.fighters[1].x], finale!.script, import.meta.env.BASE_URL);
    if ((!playing || !finale!.script) && this.finale.active) this.finale.end();
    const fn = playing && this.finale.active
      ? this.finale.frame(finale!, {
          reducedMotion: this.settings.reducedMotion, reducedFlashing: this.settings.reducedFlashing,
          particles: this.settings.particles ? this.settings.finisherParticles : 0.2, base: import.meta.env.BASE_URL,
        })
      : null;
    if (fn) this.finaleFx(fn);
    sim.fighters.forEach((f, i) => {
      const rig = rigs[i];
      const x = f.prevX + (f.x - f.prevX) * alpha;
      const y = f.prevY + (f.y - f.prevY) * alpha;
      pos.push({ x, y });
      rig.root.position.set(x, y, 0);
      const targetAng = f.facing === 1 ? 0 : Math.PI;
      let cur = this.facingAngle[i];
      let diff = targetAng - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cur += diff * Math.min(1, dt * 18);
      this.facingAngle[i] = cur;
      rig.root.rotation.y = cur;
      if (!rig.root.isEnabled(false)) rig.root.setEnabled(true);
      const act = fn?.actors[i];
      if (act?.pos) rig.root.position.copyFrom(act.pos);
      if (act?.yaw !== undefined) rig.root.rotation.y = act.yaw;
      if (act) for (const m of rig.meshes) m.isVisible = act.visible;
      else for (const m of rig.meshes) if (!m.isVisible) m.isVisible = true;
      const a: AnimInput = {
        model: rig.def.model, state: f.state,
        // after a Final Judgment the beaten fighter stays down instead of replaying the fall
        stateFrame: f.state === 'ko' && finale?.performed && !playing ? Math.max(f.stateFrame, 240) : f.stateFrame, move: f.move, moveFrame: f.moveFrame,
        crouching: f.crouching, vy: f.vy, time: sim.frame, lowGuard: f.buffer.isHeld(Btn.Down),
        override: act?.override,
      };
      rig.animate(a, dt, playing ? 1 : sim.freeze > 0 && sim.superFreezeOwner !== i ? 0 : 1);
      this.effects.setLegendAura(i, !!f.def.legend);
      this.effects.aura(i, f.rage > 0 || f.buff > 0 ? new Vector3(x, y, 0) : null);
      if (!playing) this.legendFx(sim, i, x, y);
      this.webFx(i, !playing && f.webbed > 0 ? f.webbed : 0, x, y);
    });

    const so = sim.superFreezeOwner;
    const focus = so >= 0 ? { x: pos[so].x, y: pos[so].y, facing: sim.fighters[so].facing, strength: Math.min(1, sim.freeze / 10) } : null;
    this.ultimate.reducedFlashing = this.settings.reducedFlashing;
    this.ultimate.update(dt, this.time, playing ? null : sim, pos, this.camera.cinematic);
    this.effects.dimBackground(Math.max(so >= 0 ? Math.min(1, sim.freeze / 8) : 0, this.ultimate.dim));
    this.camera.override = fn ? { pos: fn.camPos, target: fn.camTarget } : this.ultimate.cam;
    this.camera.update(dt, { x1: pos[0].x, y1: pos[0].y, x2: pos[1].x, y2: pos[1].y, focus, time: this.time });
    this.hype = Math.max(0.15, this.hype - dt * 0.15);
    this.arena.update(this.time, (this.time * 1.6) % 1, Math.min(1, this.hype), this.homeSurge(sim, finale));
    this.effects.projectiles(sim.projectiles, this.time, (o) => !!sim.fighters[o]?.def.legend);
    this.companionStageUpdate(sim, pos, playing);
    this.companions.update(dt, this.time, sim.projectiles, pos);
    this.effects.tick(dt);
    if (this.showHitboxes) this.drawDebug(sim);
    else this.hideDebug();
    this.scene.render();
  }

  // -------------------------------------------------------------- debug boxes

  private debugMat(kind: string, color: Color3): StandardMaterial {
    let m = this.debugMats[kind];
    if (!m) {
      m = new StandardMaterial('dbg_' + kind, this.scene);
      m.emissiveColor = color;
      m.diffuseColor = Color3.Black();
      m.disableLighting = true;
      m.alpha = 0.35;
      m.backFaceCulling = false;
      this.debugMats[kind] = m;
    }
    return m;
  }

  private drawDebug(sim: Simulation): void {
    const boxes: [WorldBox, string, Color3][] = [];
    for (const f of sim.fighters) {
      for (const h of f.hurtboxes()) boxes.push([h, 'hurt', new Color3(0.2, 0.6, 1)]);
      boxes.push([f.pushbox(), 'push', new Color3(1, 1, 0.2)]);
      const hb = f.hitbox();
      if (hb) boxes.push([hb, 'hit', new Color3(1, 0.1, 0.1)]);
    }
    for (const p of sim.projectiles) boxes.push([sim.projBox(p), 'hit', new Color3(1, 0.1, 0.1)]);
    while (this.debugBoxes.length < boxes.length) {
      const m = MeshBuilder.CreatePlane('dbgBox', { size: 1 }, this.scene);
      m.isPickable = false;
      this.debugBoxes.push(m);
    }
    this.debugBoxes.forEach((m, i) => {
      const b = boxes[i];
      m.isVisible = !!b;
      if (!b) return;
      const [w, kind, col] = b;
      m.material = this.debugMat(kind, col);
      m.position.set((w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, kind === 'push' ? -0.45 : kind === 'hit' ? -0.55 : -0.5);
      m.scaling.set(Math.max(0.01, w.x1 - w.x0), Math.max(0.01, w.y1 - w.y0), 1);
    });
  }

  private hideDebug(): void {
    for (const m of this.debugBoxes) m.isVisible = false;
  }

  /** Visual reaction to sim events (sparks, shake, crowd). */
  onHit(x: number, y: number, kind: 'hit' | 'heavy' | 'counter' | 'block' | 'perfect' | 'super', damage: number): void {
    this.effects.spark(kind, x, y);
    if (kind !== 'block' && kind !== 'perfect') {
      this.camera.shake(Math.min(0.12, 0.015 + damage / 1500));
      this.hype = Math.min(1, this.hype + damage / 300);
    }
  }

  onLand(x: number): void {
    this.effects.spark('dust', x, 0.05, 0);
  }

  get fps(): number {
    return this.engine.getFps();
  }

  resize(): void {
    this.engine.resize();
  }

  dispose(): void {
    this.rigs?.forEach((r) => r.dispose());
    this.companions.dispose();
    this.ultimate.dispose();
    this.effects.dispose();
    this.finale.dispose();
    this.arena.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
