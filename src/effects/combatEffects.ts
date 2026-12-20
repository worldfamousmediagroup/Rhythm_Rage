import { Color3, Color4, Mesh, MeshBuilder, ParticleSystem, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { radialTexture } from './textures';

export type SparkKind = 'hit' | 'heavy' | 'counter' | 'block' | 'perfect' | 'super' | 'dust' | 'gold' | 'crimson' | 'electric' | 'debris' | 'tint0' | 'tint1' | 'tint2';

/** Pooled hit sparks, projectile visuals and rage auras. */
export class CombatEffects {
  private systems = new Map<SparkKind, ParticleSystem>();
  private emitters = new Map<SparkKind, Vector3>();
  private projPool: Mesh[] = [];
  private projMat: StandardMaterial;
  private goldProjMat: StandardMaterial | null = null;
  private auras: ParticleSystem[] = [];
  private auraTargets: (Vector3 | null)[] = [null, null];
  private dim: Mesh;
  private waveMat: StandardMaterial;
  private waves: { mesh: Mesh; t: number; x: number; max: number; color: Color3 }[] = [];
  private crown: Mesh;
  private crownMat: StandardMaterial;
  private crownT = 0;
  private legendAura: [boolean, boolean] = [false, false];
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
    // legendary energy: metallic gold lightning sparks, crimson bursts and ground debris
    make('gold', new Color4(1, 0.82, 0.3, 1), new Color4(1, 0.95, 0.7, 1), [0.03, 0.14], [6, 14], 300);
    make('crimson', new Color4(0.95, 0.05, 0.1, 1), new Color4(1, 0.3, 0.2, 1), [0.08, 0.3], [4, 10], 300);
    make('electric', new Color4(0.25, 0.55, 1, 1), new Color4(0.75, 0.9, 1, 1), [0.03, 0.13], [6, 15], 400);
    make('debris', new Color4(0.35, 0.3, 0.3, 1), new Color4(0.55, 0.45, 0.4, 1), [0.05, 0.14], [3, 7], 200);
    this.systems.get('debris')!.gravity = new Vector3(0, -14, 0);
    // three recolourable systems for Final Judgment bursts (round-robin so two colours can fire on one frame)
    for (const k of ['tint0', 'tint1', 'tint2'] as const) make(k, new Color4(1, 1, 1, 1), new Color4(1, 1, 1, 1), [0.06, 0.3], [4, 12], 500);

    // ground shockwave rings (pooled) and a floating crown
    this.waveMat = new StandardMaterial('shockMat', scene);
    this.waveMat.emissiveColor = new Color3(1, 0.2, 0.15);
    this.waveMat.diffuseColor = Color3.Black();
    this.waveMat.disableLighting = true;
    this.waveMat.alpha = 0;
    for (let i = 0; i < 3; i++) {
      const w = MeshBuilder.CreateTorus('shock' + i, { diameter: 1, thickness: 0.06, tessellation: 48 }, scene);
      w.material = this.waveMat.clone('shockMat' + i);
      w.isPickable = false;
      w.isVisible = false;
      this.waves.push({ mesh: w, t: -1, x: 0, max: 4, color: new Color3(1, 0.2, 0.15) });
    }
    this.crownMat = new StandardMaterial('crownMat', scene);
    this.crownMat.diffuseColor = new Color3(0.45, 0.33, 0.08);
    this.crownMat.emissiveColor = new Color3(0.9, 0.62, 0.15);
    this.crownMat.specularColor = new Color3(1, 0.9, 0.5);
    this.crownMat.alpha = 0;
    this.crown = MeshBuilder.CreateCylinder('crownBand', { height: 0.12, diameter: 0.34, tessellation: 24 }, scene);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = MeshBuilder.CreateCylinder('crownSpike', { height: 0.16, diameterTop: 0, diameterBottom: 0.07, tessellation: 4 }, scene);
      spike.position.set(Math.cos(a) * 0.15, 0.13, Math.sin(a) * 0.15);
      spike.parent = this.crown;
      spike.material = this.crownMat;
      spike.isPickable = false;
    }
    this.crown.material = this.crownMat;
    this.crown.isPickable = false;
    this.crown.setEnabled(false);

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

  private tintNext = 0;
  /** A burst in any colour (Final Judgments). color: linear RGB. */
  burst(color: [number, number, number], x: number, y: number, z = -0.2, count = 60): void {
    if (!this.enabled) count = Math.round(count * 0.25);
    if (count <= 0) return;
    const kind = (['tint0', 'tint1', 'tint2'] as const)[this.tintNext++ % 3];
    const ps = this.systems.get(kind)!;
    ps.color1 = new Color4(color[0], color[1], color[2], 1);
    ps.color2 = new Color4(Math.min(1, color[0] * 0.5 + 0.5), Math.min(1, color[1] * 0.5 + 0.5), Math.min(1, color[2] * 0.5 + 0.5), 1);
    this.emitters.get(kind)!.set(x, y, z);
    ps.manualEmitCount = count;
  }

  /** Extra projectile shapes by `ProjectileData.visual` ('hat', 'weave'); anything else is the glowing ring. */
  private shapedPools = new Map<string, Mesh[]>();

  private makeShaped(visual: string): Mesh {
    const sc = this.scene;
    if (visual === 'hat') {
      // a spinning black brimmed hat with a gold band, thrown edge-first
      const brim = MeshBuilder.CreateCylinder('hatBrim', { diameter: 0.62, height: 0.025, tessellation: 32 }, sc);
      const crown = MeshBuilder.CreateCylinder('hatCrown', { diameterTop: 0.3, diameterBottom: 0.34, height: 0.2, tessellation: 24 }, sc);
      crown.position.y = 0.11;
      const band = MeshBuilder.CreateCylinder('hatBand', { diameter: 0.345, height: 0.04, tessellation: 24 }, sc);
      band.position.y = 0.035;
      const black = new StandardMaterial('hatMat', sc);
      black.diffuseColor = new Color3(0.04, 0.04, 0.05);
      black.specularColor = new Color3(0.3, 0.3, 0.3);
      black.emissiveColor = new Color3(0.08, 0.02, 0.02);
      const gold = new StandardMaterial('hatBandMat', sc);
      gold.emissiveColor = new Color3(1, 0.72, 0.2);
      gold.disableLighting = true;
      brim.material = crown.material = black;
      band.material = gold;
      const hat = Mesh.MergeMeshes([brim, crown, band], true, true, undefined, false, true)!;
      hat.rotation.x = Math.PI / 2.4;
      return hat;
    }
    // 'weave': a long braided hair strand with a gold cuff, flying straight
    const strand = MeshBuilder.CreateCylinder('weave', { diameterTop: 0.08, diameterBottom: 0.2, height: 1.1, tessellation: 12 }, sc);
    const cuff = MeshBuilder.CreateTorus('weaveCuff', { diameter: 0.14, thickness: 0.04, tessellation: 16 }, sc);
    cuff.position.y = -0.45;
    const hair = new StandardMaterial('weaveMat', sc);
    hair.diffuseColor = new Color3(0.12, 0.06, 0.04);
    hair.emissiveColor = new Color3(0.55, 0.16, 0.26);
    const gold = new StandardMaterial('weaveCuffMat', sc);
    gold.emissiveColor = new Color3(1, 0.72, 0.2);
    gold.disableLighting = true;
    strand.material = hair;
    cuff.material = gold;
    const w = Mesh.MergeMeshes([strand, cuff], true, true, undefined, false, true)!;
    w.rotation.z = Math.PI / 2;
    return w;
  }

  /** Sync projectile visuals with the sim. */
  projectiles(list: { owner?: number; x: number; y: number; vx: number; data: { box: { y: number; h: number }; visual?: string; companion?: unknown } }[], t: number, goldOwner?: (owner: number) => boolean): void {
    if (!this.goldProjMat) {
      this.goldProjMat = this.projMat.clone('projGold');
      this.goldProjMat.emissiveColor = new Color3(1, 0.72, 0.2);
    }
    // companions draw themselves (CompanionFx)
    const rings = list.filter((p) => p.data.visual !== 'hat' && p.data.visual !== 'weave' && !p.data.companion);
    while (this.projPool.length < rings.length) {
      const ring = MeshBuilder.CreateTorus('proj', { diameter: 0.6, thickness: 0.09, tessellation: 24 }, this.scene);
      ring.material = this.projMat;
      ring.rotation.y = Math.PI / 2;
      ring.isPickable = false;
      this.projPool.push(ring);
    }
    this.projPool.forEach((m, i) => {
      const p = rings[i];
      m.isVisible = !!p;
      if (!p) return;
      m.material = goldOwner && p.owner !== undefined && goldOwner(p.owner) ? this.goldProjMat! : this.projMat;
      m.position.set(p.x, p.y + p.data.box.y + p.data.box.h / 2, 0);
      const s = 1 + Math.sin(t * 30 + i) * 0.15;
      m.scaling.set(s, s, s);
    });
    for (const visual of ['hat', 'weave']) {
      const mine = list.filter((p) => p.data.visual === visual);
      let pool = this.shapedPools.get(visual);
      if (!pool) this.shapedPools.set(visual, (pool = []));
      while (pool.length < mine.length) {
        const m = this.makeShaped(visual);
        m.isPickable = false;
        pool.push(m);
      }
      pool.forEach((m, i) => {
        const p = mine[i];
        m.isVisible = !!p;
        if (!p) return;
        m.position.set(p.x, p.y + p.data.box.y + p.data.box.h / 2, 0);
        if (visual === 'hat') m.rotation.y = t * 22; // spins like a thrown hat
        else m.rotation.x = Math.sin(t * 40 + i) * 0.25; // the strand whips
      });
    }
  }

  /** Expanding ground ring (Ground Breaker, super slams). color: linear RGB. */
  shockwave(x: number, color: [number, number, number] = [1, 0.15, 0.12], max = 4.5): void {
    const w = this.waves.find((v) => v.t < 0) ?? this.waves[0];
    w.t = 0;
    w.x = x;
    w.max = max;
    w.color.set(...color);
    (w.mesh.material as StandardMaterial).emissiveColor.copyFrom(w.color);
    w.mesh.isVisible = true;
  }

  /** Shows the crown above a fighter's head for `seconds`. */
  showCrown(x: number, y: number, seconds = 0.9): void {
    this.crown.position.set(x, y, -0.1);
    this.crownT = seconds;
    this.crown.setEnabled(true);
  }

  /** Per render frame: animates shockwaves and the crown. */
  tick(dt: number): void {
    for (const w of this.waves) {
      if (w.t < 0) continue;
      w.t += dt;
      const k = w.t / 0.55;
      if (k >= 1) {
        w.t = -1;
        w.mesh.isVisible = false;
        continue;
      }
      const r = 0.3 + k * w.max;
      w.mesh.position.set(w.x, 0.04, 0);
      w.mesh.scaling.set(r, 1, r);
      (w.mesh.material as StandardMaterial).alpha = 0.9 * (1 - k);
    }
    if (this.crownT > 0) {
      this.crownT -= dt;
      this.crown.rotation.y += dt * 2.5;
      this.crown.position.y += dt * 0.15;
      this.crownMat.alpha = Math.min(1, this.crownT * 3, 1);
      if (this.crownT <= 0) this.crown.setEnabled(false);
    }
  }

  /** Legendary fighters' aura burns crimson and gold. */
  setLegendAura(idx: number, on: boolean): void {
    if (this.legendAura[idx] === on) return;
    this.legendAura[idx] = on;
    const a = this.auras[idx];
    a.color1 = on ? new Color4(0.95, 0.05, 0.1, 0.95) : new Color4(1, 0.1, 0.12, 0.9);
    a.color2 = on ? new Color4(1, 0.78, 0.25, 0.85) : new Color4(1, 0.45, 0.1, 0.7);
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
    this.shapedPools.forEach((pool) => pool.forEach((m) => m.dispose()));
    this.projMat.dispose();
    this.waves.forEach((w) => w.mesh.dispose());
    this.crown.dispose();
    this.dim.dispose();
    this.dimMat.dispose();
  }
}
