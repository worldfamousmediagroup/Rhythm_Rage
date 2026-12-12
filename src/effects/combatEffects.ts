import { Color3, Color4, Mesh, MeshBuilder, ParticleSystem, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { radialTexture } from './textures';

export type SparkKind = 'hit' | 'heavy' | 'counter' | 'block' | 'perfect' | 'super' | 'dust';

/** Pooled hit sparks, projectile visuals and rage auras. */
export class CombatEffects {
  private systems = new Map<SparkKind, ParticleSystem>();
  private emitters = new Map<SparkKind, Vector3>();
  private projPool: Mesh[] = [];
  private projMat: StandardMaterial;
  private auras: ParticleSystem[] = [];
  private auraTargets: (Vector3 | null)[] = [null, null];
  private dim: Mesh;
  private dimMat: StandardMaterial;
  enabled = true;

  constructor(private scene: Scene, lowQuality: boolean) {
    const tex = radialTexture(scene, 'sparkTex', 'rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    const make = (kind: SparkKind, c1: Color4, c2: Color4, size: [number, number], power: [number, number], cap: number) => {
      const ps = new ParticleSystem('spark_' + kind, lowQuality ? Math.floor(cap / 2) : cap, scene);
      const em = new Vector3(0, -100, 0);
      ps.particleTexture = tex;
      ps.emitter = em;
      ps.minEmitBox = ps.maxEmitBox = Vector3.Zero();
      ps.color1 = c1;
      ps.color2 = c2;
      ps.colorDead = new Color4(0, 0, 0, 0);
      ps.minSize = size[0];
      ps.maxSize = size[1];
      ps.minLifeTime = 0.12;
      ps.maxLifeTime = 0.35;
      ps.minEmitPower = power[0];
      ps.maxEmitPower = power[1];
      ps.direction1 = new Vector3(-1, -1, -1);
      ps.direction2 = new Vector3(1, 1, 1);
      ps.gravity = new Vector3(0, -6, 0);
      ps.blendMode = ParticleSystem.BLENDMODE_ADD;
      ps.emitRate = 0;
      ps.manualEmitCount = 0;
      ps.updateSpeed = 0.016;
      ps.start();
      this.systems.set(kind, ps);
      this.emitters.set(kind, em);
    };
    make('hit', new Color4(1, 0.35, 0.25, 1), new Color4(1, 0.85, 0.6, 1), [0.04, 0.16], [3, 7], 300);
    make('heavy', new Color4(1, 0.2, 0.15, 1), new Color4(1, 0.9, 0.5, 1), [0.06, 0.26], [4, 10], 400);
    make('counter', new Color4(1, 0.8, 0.2, 1), new Color4(1, 1, 0.7, 1), [0.06, 0.28], [4, 11], 300);
    make('block', new Color4(0.7, 0.8, 1, 1), new Color4(1, 1, 1, 1), [0.03, 0.12], [2, 5], 200);
    make('perfect', new Color4(0.5, 0.9, 1, 1), new Color4(1, 1, 1, 1), [0.06, 0.2], [3, 8], 200);
    make('super', new Color4(1, 0.15, 0.2, 1), new Color4(1, 0.75, 0.3, 1), [0.1, 0.45], [5, 14], 600);
    make('dust', new Color4(0.6, 0.55, 0.6, 0.5), new Color4(0.4, 0.4, 0.45, 0.3), [0.2, 0.5], [0.5, 1.5], 150);

    this.projMat = new StandardMaterial('projMat', scene);
    this.projMat.emissiveColor = new Color3(1, 0.25, 0.3);
    this.projMat.diffuseColor = Color3.Black();
    this.projMat.alpha = 0.85;
    this.projMat.disableLighting = true;

    for (let i = 0; i < 2; i++) {
      const aura = new ParticleSystem('aura' + i, lowQuality ? 60 : 160, scene);
      aura.particleTexture = tex;
      aura.emitter = new Vector3(0, -100, 0);
      aura.minEmitBox = new Vector3(-0.3, 0, -0.3);
      aura.maxEmitBox = new Vector3(0.3, 1.8, 0.3);
      aura.color1 = new Color4(1, 0.1, 0.12, 0.9);
      aura.color2 = new Color4(1, 0.45, 0.1, 0.7);
      aura.colorDead = new Color4(0.2, 0, 0, 0);
      aura.minSize = 0.08;
      aura.maxSize = 0.25;
      aura.minLifeTime = 0.3;
      aura.maxLifeTime = 0.7;
      aura.emitRate = 0;
      aura.direction1 = new Vector3(-0.2, 1, -0.2);
      aura.direction2 = new Vector3(0.2, 2, 0.2);
      aura.minEmitPower = 0.5;
      aura.maxEmitPower = 1.2;
      aura.blendMode = ParticleSystem.BLENDMODE_ADD;
      aura.start();
      this.auras.push(aura);
    }

    // Background dimmer used during super freeze (behind fighters, in front of the arena).
    this.dim = MeshBuilder.CreatePlane('superDim', { width: 60, height: 30 }, scene);
    this.dim.position = new Vector3(0, 5, 1.2);
    this.dimMat = new StandardMaterial('superDimMat', scene);
    this.dimMat.diffuseColor = Color3.Black();
    this.dimMat.emissiveColor = new Color3(0.08, 0, 0.01);
    this.dimMat.disableLighting = true;
    this.dimMat.alpha = 0;
    this.dim.material = this.dimMat;
    this.dim.isPickable = false;
    this.dim.isVisible = false;
  }

  spark(kind: SparkKind, x: number, y: number, z = -0.2, count?: number): void {
    if (!this.enabled && kind !== 'super') return;
    const ps = this.systems.get(kind)!;
    this.emitters.get(kind)!.set(x, y, z);
    ps.manualEmitCount = count ?? (kind === 'super' ? 120 : kind === 'heavy' || kind === 'counter' ? 60 : kind === 'dust' ? 20 : 30);
  }

  /** Sync projectile visuals with the sim. */
  projectiles(list: { x: number; y: number; vx: number; data: { box: { y: number; h: number } } }[], t: number): void {
    while (this.projPool.length < list.length) {
      const ring = MeshBuilder.CreateTorus('proj', { diameter: 0.6, thickness: 0.09, tessellation: 24 }, this.scene);
      ring.material = this.projMat;
      ring.rotation.y = Math.PI / 2;
      ring.isPickable = false;
      this.projPool.push(ring);
    }
    this.projPool.forEach((m, i) => {
      const p = list[i];
      m.isVisible = !!p;
      if (!p) return;
      m.position.set(p.x, p.y + p.data.box.y + p.data.box.h / 2, 0);
      const s = 1 + Math.sin(t * 30 + i) * 0.15;
      m.scaling.set(s, s, s);
    });
  }

  aura(idx: number, pos: Vector3 | null): void {
    this.auraTargets[idx] = pos;
    const a = this.auras[idx];
    if (pos) {
      (a.emitter as Vector3).copyFrom(pos);
      a.emitRate = this.enabled ? 120 : 30;
    } else a.emitRate = 0;
  }

  dimBackground(amount: number): void {
    this.dim.isVisible = amount > 0.01;
    this.dimMat.alpha = amount * 0.75;
  }

  dispose(): void {
    this.systems.forEach((s) => s.dispose());
    this.auras.forEach((a) => a.dispose());
    this.projPool.forEach((m) => m.dispose());
    this.projMat.dispose();
    this.dim.dispose();
    this.dimMat.dispose();
  }
}
