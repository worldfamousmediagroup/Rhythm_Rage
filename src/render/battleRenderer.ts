import {
  AbstractEngine, Color3, DefaultRenderingPipeline, Engine, GlowLayer, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3, WebGPUEngine,
} from '@babylonjs/core';
import { FighterRig } from '../characters/rig';
import { buildUnderground, type Arena } from '../arenas/underground';
import { FightCamera, type CameraMode } from '../camera/fightCamera';
import { CombatEffects } from '../effects/combatEffects';
import { blendToward, sampleAnimation, type AnimInput } from '../animations/poses';
import type { FighterDef, WorldBox } from '../combat/types';
import type { Simulation } from '../combat/simulation';
import type { Settings } from '../settings/settings';
import { Btn } from '../combat/types';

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
  effects: CombatEffects;
  rigs: [FighterRig, FighterRig] | null = null;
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

  private constructor(engine: AbstractEngine, backend: RendererInfo['backend'], settings: Settings) {
    this.engine = engine;
    this.backend = backend;
    this.settings = settings;
    this.scene = new Scene(engine);
    this.scene.skipPointerMovePicking = true;
    this.camera = new FightCamera(this.scene);
    this.arena = buildUnderground(this.scene, settings.graphics);
    this.effects = new CombatEffects(this.scene, settings.graphics === 'low');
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
    this.settings = s;
    this.engine.setHardwareScalingLevel(1 / Math.max(0.4, Math.min(1, s.renderScale)) / (s.graphics === 'low' ? 1.25 : 1));
    this.camera.shakeEnabled = s.cameraShake && !s.reducedMotion;
    this.camera.cinematic = s.cinematicCamera && !s.reducedMotion;
    this.effects.enabled = s.particles;
    if (qualityChanged) {
      this.arena.dispose();
      this.arena = buildUnderground(this.scene, s.graphics);
      this.registerRigMeshes();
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

  /** Build (or reuse) the two fighter rigs. Rigs are only rebuilt when fighter/costume changes. */
  setFighters(d1: FighterDef, c1: number, d2: FighterDef, c2: number): void {
    const k1 = `${d1.id}:${c1}`;
    // Mirror match: give P2 the alternate costume automatically.
    if (d1.id === d2.id && c1 === c2) c2 = (c2 + 1) % d2.costumes.length;
    const k2 = `${d2.id}:${c2}`;
    if (this.rigs && this.rigKeys[0] === k1 && this.rigKeys[1] === k2) return;
    const old = this.rigs;
    const r1 = old && this.rigKeys[0] === k1 ? old[0] : new FighterRig(this.scene, d1, c1, 'p1');
    const r2 = old && this.rigKeys[1] === k2 ? old[1] : new FighterRig(this.scene, d2, c2, 'p2');
    if (old) {
      if (old[0] !== r1) old[0].dispose();
      if (old[1] !== r2) old[1].dispose();
    }
    this.rigs = [r1, r2];
    this.rigKeys = [k1, k2];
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
        rig.root.position.set(xs[i], 0, mode === 'select' ? 0 : 0.6);
        const ang = i === 0 ? (mode === 'select' ? -0.5 : 0) : Math.PI + (mode === 'select' ? 0.5 : 0);
        rig.root.rotation.y = ang;
        const a: AnimInput = {
          model: rig.def.model, state: mode === 'menu' && Math.floor(this.time / 6 + i) % 2 === 0 ? 'victory' : 'idle', stateFrame: 0, move: null, moveFrame: 0,
          crouching: false, vy: 0, time: this.time * 60 + i * 30, lowGuard: false,
        };
        blendToward(rig.pose, sampleAnimation(a), 1 - Math.exp(-dt * 5));
        rig.setPose(rig.pose);
      });
    }
    this.camera.update(dt, { x1: -1, y1: 0, x2: 1, y2: 0, time: this.time });
    this.arena.update(this.time, (this.time * 96) / 60 % 1, 0.2);
    this.effects.aura(0, null);
    this.effects.aura(1, null);
    this.effects.projectiles([], this.time);
    this.effects.dimBackground(0);
    this.hideDebug();
    this.scene.render();
  }

  /** Battle rendering with interpolation between the previous and current sim state. */
  renderBattle(dt: number, sim: Simulation, alpha: number): void {
    this.time += dt;
    this.setCameraMode('battle');
    const rigs = this.rigs;
    if (!rigs) return;
    const pos: { x: number; y: number }[] = [];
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
      const a: AnimInput = {
        model: rig.def.model, state: f.state, stateFrame: f.stateFrame, move: f.move, moveFrame: f.moveFrame,
        crouching: f.crouching, vy: f.vy, time: sim.frame, lowGuard: f.buffer.isHeld(Btn.Down),
      };
      const target = sampleAnimation(a);
      // Attacks snap faster than locomotion so strikes read clearly.
      const rate = f.state === 'attack' ? 40 : f.state === 'hitstun' || f.state === 'blockstun' ? 30 : 16;
      blendToward(rig.pose, target, sim.freeze > 0 && sim.superFreezeOwner !== i ? 0 : 1 - Math.exp(-dt * rate));
      rig.setPose(rig.pose);
      this.effects.aura(i, f.rage > 0 ? new Vector3(x, y, 0) : null);
    });

    const so = sim.superFreezeOwner;
    const focus = so >= 0 ? { x: pos[so].x, y: pos[so].y, facing: sim.fighters[so].facing, strength: Math.min(1, sim.freeze / 10) } : null;
    this.effects.dimBackground(so >= 0 ? Math.min(1, sim.freeze / 8) : 0);
    this.camera.update(dt, { x1: pos[0].x, y1: pos[0].y, x2: pos[1].x, y2: pos[1].y, focus, time: this.time });
    this.hype = Math.max(0.15, this.hype - dt * 0.15);
    this.arena.update(this.time, sim.beatPhase, Math.min(1, this.hype));
    this.effects.projectiles(sim.projectiles, this.time);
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
    this.effects.dispose();
    this.arena.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
