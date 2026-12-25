import {
  Color3, Color4, DynamicTexture, Mesh, MeshBuilder, ParticleSystem, PointLight, Scene, StandardMaterial, Texture, Vector3,
} from '@babylonjs/core';
import type { CompanionProfile } from '../combat/types';
import type { Simulation } from '../combat/simulation';
import type { CombatEffects } from './combatEffects';
import { radialTexture } from './textures';

/**
 * Ultimate cinematic visuals (render side only; the sim owns timing, damage and the hold).
 *
 * Driven by the attacker's current move stage (MoveData.cine) and its frame, so it is deterministic and
 * replays the same every time:
 *   summon: the arena darkens, electric-blue lightning, a glowing portal opens behind the fighter, the
 *           companion steps out, raises both hands and builds a blue-and-gold energy sphere;
 *   absorb: the sphere flies into the fighter, the companion steps back through the portal and it closes;
 *           the fighter bursts into blue flame with gold lightning crackling around them;
 *   aerial: the flames stay on through the rising combination;
 *   slam:   ground-shattering strike: a big electric shockwave, floor cracks, a flash; then the camera returns.
 * The companion is a flat cut-out (body plus two arms that rotate at the shoulders) until a 3D model exists.
 */
export type UltimateCue = 'thunder' | 'portal' | 'charge' | 'absorb' | 'shatter';

interface Bolt {
  mesh: Mesh;
  life: number;
  gold: boolean;
}

const BOLT_POINTS = 12;

export class UltimateFx {
  private owner = -1;
  private profile: CompanionProfile | null = null;
  private kBody: Mesh | null = null;
  private kArmL: Mesh | null = null;
  private kArmR: Mesh | null = null;
  private kMats: StandardMaterial[] = [];
  private portal: Mesh;
  private portalRing: Mesh;
  private sphere: Mesh;
  private sphereRing: Mesh;
  private tint: Mesh;
  private crack: Mesh;
  private crackT = 0;
  private flash: Mesh;
  private flashT = 0;
  private light: PointLight;
  private bolts: Bolt[] = [];
  private boltBlue: StandardMaterial;
  private boltGold: StandardMaterial;
  private flames: ParticleSystem;
  private boltTimer = 0;
  private lastStage = '';
  private lastFrame = -1;
  private slammed = false;
  private seed = 1;
  private savedLights: { l: { intensity: number }; v: number }[] | null = null;
  private textures: Texture[] = [];
  /** Sounds asked for this frame (drained by the app). */
  cues: UltimateCue[] = [];
  /** Background darkening wanted this frame (0..1). */
  dim = 0;
  /** Camera framing wanted this frame, or null for the normal fight camera. */
  cam: { pos: Vector3; target: Vector3 } | null = null;
  reducedFlashing = false;

  constructor(private scene: Scene, private fx: CombatEffects, private base: string) {
    // The cinematic's own glows and cut-outs draw in rendering group 1, after the arena's see-through layers
    // (background dimmers, light beams), which don't write depth and would otherwise wash over them. Depth is
    // kept, so the fighters still hide what is behind them.
    scene.setRenderingAutoClearDepthStencil(1, false, false, false);
    this.portal = this.glowPlane('ultPortal', 1.9, 2.7, this.portalTexture(), [0.4, 0.6, 0.95]);
    this.portalRing = this.glowPlane('ultPortalRing', 2.15, 2.95, this.ringTexture('rgba(255,210,90,1)'), [0.9, 0.75, 0.35]);
    this.sphere = this.glowPlane('ultSphere', 1, 1, this.orbTexture(), [1, 1, 1]);
    this.sphereRing = this.glowPlane('ultSphereRing', 1.3, 1.3, this.ringTexture('rgba(255,200,60,1)'), [1.1, 0.85, 0.3]);
    // draw order: portal behind the companion, the sphere in front of everything
    this.portal.alphaIndex = 1;
    this.portalRing.alphaIndex = 2;
    this.sphere.alphaIndex = 20;
    this.sphereRing.alphaIndex = 21;
    // dark blue tint over the arena (behind the fighters, in front of the backdrop)
    this.tint = MeshBuilder.CreatePlane('ultTint', { width: 70, height: 34 }, scene);
    this.tint.position.set(0, 6, 1.1);
    const tm = new StandardMaterial('ultTintMat', scene);
    tm.diffuseColor = Color3.Black();
    tm.emissiveColor = new Color3(0.01, 0.03, 0.09);
    tm.disableLighting = true;
    tm.alpha = 0;
    this.tint.material = tm;
    this.tint.isPickable = false;
    this.tint.isVisible = false;
    // floor cracks left by the final strike
    this.crack = MeshBuilder.CreatePlane('ultCrack', { width: 5, height: 2.6 }, scene);
    this.crack.rotation.x = Math.PI / 2;
    this.crack.position.y = 0.025;
    const cm = new StandardMaterial('ultCrackMat', scene);
    const ct = this.crackTexture();
    cm.diffuseColor = Color3.Black();
    cm.emissiveColor = new Color3(0.45, 0.75, 1.3);
    cm.opacityTexture = ct;
    cm.disableLighting = true;
    cm.backFaceCulling = false;
    this.crack.material = cm;
    this.crack.isPickable = false;
    this.crack.isVisible = false;
    // full-screen white flash on the final strike (a plane right in front of the camera)
    this.flash = MeshBuilder.CreatePlane('ultFlash', { width: 4, height: 3 }, scene);
    const fm = new StandardMaterial('ultFlashMat', scene);
    fm.diffuseColor = Color3.Black();
    fm.emissiveColor = new Color3(0.8, 0.9, 1);
    fm.disableLighting = true;
    fm.alpha = 0;
    this.flash.material = fm;
    this.flash.isPickable = false;
    this.flash.isVisible = false;
    this.light = new PointLight('ultLight', new Vector3(0, 1.5, -1), scene);
    this.light.diffuse = new Color3(0.4, 0.65, 1);
    this.light.specular = new Color3(0.3, 0.5, 1);
    this.light.intensity = 0;
    this.light.range = 9;
    this.boltBlue = this.emissive('ultBoltBlue', new Color3(0.6, 0.85, 1.6));
    this.boltGold = this.emissive('ultBoltGold', new Color3(1.5, 1.15, 0.4));
    for (let i = 0; i < 7; i++) {
      const gold = i >= 4;
      const mesh = MeshBuilder.CreateTube('ultBolt' + i, { path: this.boltPath(0, 0, 0, 1, 0.1), radius: gold ? 0.018 : 0.035, tessellation: 4, updatable: true }, scene);
      mesh.material = gold ? this.boltGold : this.boltBlue;
      mesh.isPickable = false;
      mesh.isVisible = false;
      this.bolts.push({ mesh, life: 0, gold });
    }
    // blue flames around the empowered fighter
    const ps = new ParticleSystem('ultFlames', 900, scene);
    ps.particleTexture = radialTexture(scene, 'ultFlameTex', 'rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
    ps.emitter = new Vector3(0, 1, 0);
    ps.minEmitBox = new Vector3(-0.35, -0.9, -0.2);
    ps.maxEmitBox = new Vector3(0.35, 0.8, 0.2);
    ps.color1 = new Color4(0.35, 0.7, 1, 1);
    ps.color2 = new Color4(0.15, 0.35, 1, 1);
    ps.colorDead = new Color4(0.9, 0.75, 0.2, 0);
    ps.minSize = 0.12;
    ps.maxSize = 0.34;
    ps.minLifeTime = 0.25;
    ps.maxLifeTime = 0.55;
    ps.direction1 = new Vector3(-0.2, 2.2, -0.1);
    ps.direction2 = new Vector3(0.2, 3.4, 0.1);
    ps.gravity = new Vector3(0, 1.5, 0);
    ps.minEmitPower = 0.5;
    ps.maxEmitPower = 1.1;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    ps.emitRate = 0;
    ps.start();
    this.flames = ps;
  }

  // ------------------------------------------------------------ building blocks

  private emissive(name: string, c: Color3): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    m.emissiveColor = c;
    m.disableLighting = true;
    return m;
  }

  private glowPlane(name: string, w: number, h: number, tex: Texture, color: [number, number, number]): Mesh {
    const m = MeshBuilder.CreatePlane(name, { width: w, height: h }, this.scene);
    const mat = new StandardMaterial(name + 'Mat', this.scene);
    mat.diffuseColor = Color3.Black();
    // emissive colour ADDS to the texture: keep it dark and let the texture carry the colours
    mat.emissiveTexture = tex;
    mat.emissiveColor = new Color3(...color).scale(0.08);
    mat.opacityTexture = tex;
    mat.disableLighting = true;
    mat.disableDepthWrite = true;
    mat.alphaMode = 1; // additive
    mat.backFaceCulling = false;
    m.material = mat;
    m.isPickable = false;
    m.isVisible = false;
    m.renderingGroupId = 1;
    this.textures.push(tex);
    return m;
  }

  private canvasTexture(name: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): DynamicTexture {
    // no mipmaps: generated canvas textures with mipmaps sampled as a flat average on some GPUs (SwiftShader)
    const t = new DynamicTexture(name, { width: w, height: h }, this.scene, false);
    const ctx = t.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, w, h);
    draw(ctx);
    t.hasAlpha = true;
    t.update();
    return t;
  }

  /** An oval swirl: bright rim, deep blue inside, spiral arms. */
  private portalTexture(): DynamicTexture {
    return this.canvasTexture('ultPortalTex', 256, 256, (ctx) => {
      const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
      g.addColorStop(0, 'rgba(150,205,255,0.75)');
      g.addColorStop(0.45, 'rgba(40,110,255,0.6)');
      g.addColorStop(0.8, 'rgba(15,45,170,0.5)');
      g.addColorStop(0.93, 'rgba(140,200,255,0.9)');
      g.addColorStop(1, 'rgba(160,220,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(128, 128, 126, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,225,255,0.5)';
      ctx.lineWidth = 3;
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        for (let a = 0; a < 5.5; a += 0.05) {
          const r = 8 + a * 21;
          const x = 128 + Math.cos(a + (k * Math.PI * 2) / 5) * r;
          const y = 128 + Math.sin(a + (k * Math.PI * 2) / 5) * r;
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    });
  }

  /** Energy sphere: white-hot core, electric blue body, gold rim, soft edge. */
  private orbTexture(): DynamicTexture {
    return this.canvasTexture('ultOrbTex', 256, 256, (ctx) => {
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.18, 'rgba(160,215,255,0.95)');
      g.addColorStop(0.5, 'rgba(40,120,255,0.85)');
      g.addColorStop(0.78, 'rgba(255,190,60,0.8)');
      g.addColorStop(1, 'rgba(255,200,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 3;
      let s = 5;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < 7; k++) {
        let x = 128, y = 128;
        ctx.beginPath();
        ctx.moveTo(x, y);
        const a0 = rnd() * Math.PI * 2;
        for (let j = 0; j < 5; j++) {
          x += Math.cos(a0 + (rnd() - 0.5)) * 18;
          y += Math.sin(a0 + (rnd() - 0.5)) * 18;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    });
  }

  private ringTexture(color: string): DynamicTexture {
    return this.canvasTexture('ultRingTex', 256, 256, (ctx) => {
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 7;
      // broken ring: arcs that read as spinning when the plane turns
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        ctx.arc(128, 128, 112, (k * Math.PI) / 3, (k * Math.PI) / 3 + 0.75);
        ctx.stroke();
      }
    });
  }

  private crackTexture(): DynamicTexture {
    return this.canvasTexture('ultCrackTex', 512, 256, (ctx) => {
      let s = 11;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      ctx.strokeStyle = 'rgba(255,255,255,1)';
      ctx.lineCap = 'round';
      for (let k = 0; k < 14; k++) {
        let x = 256, y = 128;
        const a0 = (k / 14) * Math.PI * 2 + rnd() * 0.3;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 0; j < 7; j++) {
          const a = a0 + (rnd() - 0.5) * 0.7;
          x += Math.cos(a) * (18 + rnd() * 20);
          y += Math.sin(a) * (9 + rnd() * 10);
          ctx.lineTo(x, y);
          ctx.lineWidth = Math.max(1, 5 - j * 0.7);
        }
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(256, 128, 0, 256, 128, 60);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
    });
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** A jagged lightning path between two points. */
  private boltPath(x0: number, y0: number, x1: number, y1: number, z: number): Vector3[] {
    const pts: Vector3[] = [];
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (let i = 0; i < BOLT_POINTS; i++) {
      const t = i / (BOLT_POINTS - 1);
      const j = i === 0 || i === BOLT_POINTS - 1 ? 0 : (this.rnd() - 0.5) * len * 0.16;
      pts.push(new Vector3(x0 + (x1 - x0) * t + j, y0 + (y1 - y0) * t + (this.rnd() - 0.5) * len * 0.04, z));
    }
    return pts;
  }

  private strike(b: Bolt, x0: number, y0: number, x1: number, y1: number, z: number, life: number): void {
    MeshBuilder.CreateTube(b.mesh.name, { path: this.boltPath(x0, y0, x1, y1, z), radius: b.gold ? 0.018 : 0.035, tessellation: 4, instance: b.mesh });
    b.mesh.isVisible = true;
    b.life = life;
  }

  private spritePart(name: string, url: string, w: number, h: number, alphaIndex: number): Mesh {
    const m = MeshBuilder.CreatePlane(name, { width: w, height: h }, this.scene);
    const mat = new StandardMaterial(name + 'Mat', this.scene);
    const tex = new Texture(this.base + url, this.scene, true, true, Texture.BILINEAR_SAMPLINGMODE);
    tex.hasAlpha = true;
    mat.diffuseTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    // self-lit cut-out: keeps his true colours readable in the darkened arena
    mat.emissiveTexture = tex;
    mat.diffuseColor = new Color3(0.4, 0.4, 0.4);
    mat.emissiveColor = new Color3(0.75, 0.75, 0.78);
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    m.material = mat;
    m.isPickable = false;
    m.alphaIndex = alphaIndex;
    m.renderingGroupId = 1;
    m.isVisible = false;
    this.kMats.push(mat);
    return m;
  }

  // ------------------------------------------------------------ setup

  /** Called when the fighters change: which player (if any) has an ultimate with companion support. */
  setOwners(profiles: (CompanionProfile | undefined)[]): void {
    this.clearCompanion();
    this.owner = profiles.findIndex((p) => p?.support === 'ultimate');
    this.profile = this.owner >= 0 ? profiles[this.owner]! : null;
    const p = this.profile;
    if (!p) return;
    const h = p.height * 1.05;
    const aspect = p.aspect?.stand ?? 0.4;
    const w = h * aspect;
    const rig = p.rig;
    this.kBody = this.spritePart('ultCompanion', rig?.body ?? p.sprites.stand, w, h, 10);
    this.kBody.billboardMode = Mesh.BILLBOARDMODE_Y;
    if (rig) {
      const arm = (url: string, pivot: [number, number], idx: number) => {
        const m = this.spritePart('ultCompanionArm' + idx, url, w, h, 11);
        m.parent = this.kBody;
        m.position.z = -0.002;
        m.setPivotPoint(new Vector3((pivot[0] - 0.5) * w, (0.5 - pivot[1]) * h, 0));
        return m;
      };
      this.kArmL = arm(rig.armL, rig.shoulderL, 0);
      this.kArmR = arm(rig.armR, rig.shoulderR, 1);
    }
  }

  private clearCompanion(): void {
    for (const m of [this.kArmL, this.kArmR, this.kBody]) m?.dispose();
    for (const m of this.kMats) {
      m.diffuseTexture?.dispose();
      m.dispose();
    }
    this.kMats = [];
    this.kBody = this.kArmL = this.kArmR = null;
  }

  private setCompanionVisible(v: boolean): void {
    for (const m of [this.kBody, this.kArmL, this.kArmR]) if (m) m.isVisible = v;
  }

  private setLights(factor: number): void {
    if (factor >= 0.999) {
      if (this.savedLights) {
        for (const s of this.savedLights) s.l.intensity = s.v;
        this.savedLights = null;
      }
      return;
    }
    if (!this.savedLights) this.savedLights = this.scene.lights.filter((l) => l !== this.light).map((l) => ({ l, v: l.intensity }));
    for (const s of this.savedLights) s.l.intensity = s.v * factor;
  }

  // ------------------------------------------------------------ per frame

  update(dt: number, time: number, sim: Simulation | null, pos: { x: number; y: number }[], cinematicCamera: boolean): void {
    this.dim = 0;
    this.cam = null;
    const att = sim?.fighters.find((f) => f.state === 'attack' && f.move?.cine && (f.move.cine !== 'strike' || f.moveConnected));
    const stage = att?.move?.cine ?? '';
    if (!sim || !att || !stage) {
      this.idle(dt);
      return;
    }
    const i = att.idx;
    const bx = pos[i].x;
    const by = pos[i].y;
    const fc = att.facing;
    const m = att.move!;
    const dur = Math.max(1, m.startup + m.active);
    const t = Math.min(1, att.moveFrame / dur);
    if (stage !== this.lastStage) {
      this.seed = 7 + sim.frame;
      if (stage === 'summon') this.cues.push('thunder');
      if (stage === 'absorb') this.cues.push('absorb');
      if (stage !== 'slam') this.slammed = false;
      this.lastStage = stage;
    }
    const advanced = att.moveFrame !== this.lastFrame;
    this.lastFrame = att.moveFrame;
    const kx = bx - fc * 1.25; // where the companion stands
    const px = bx - fc * 1.9; // the portal
    const ease = (v: number) => v * v * (3 - 2 * v);
    const seg = (a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));

    // darkness and lightning (everything but the very end of the slam)
    const late = stage === 'slam' ? Math.max(0, (att.moveFrame - m.startup - m.active) / Math.max(1, m.recovery)) : 0;
    const dark = stage === 'summon' ? ease(seg(0, 0.12)) : stage === 'strike' ? 0.2 : 1 - ease(late);
    this.dim = dark * 0.85;
    this.tintAlpha(dark * 0.55);
    this.setLights(1 - dark * 0.55);
    this.boltTimer -= dt;
    if (dark > 0.4 && this.boltTimer <= 0 && stage !== 'strike') {
      this.boltTimer = this.reducedFlashing ? 0.6 : 0.16 + this.rnd() * 0.22;
      const b = this.bolts.slice(0, 4).find((x) => x.life <= 0);
      if (b) {
        const x0 = bx + (this.rnd() - 0.5) * 12;
        this.strike(b, x0, 9, x0 + (this.rnd() - 0.5) * 3, this.rnd() < 0.5 ? 0 : 2 + this.rnd() * 3, 1.0, 0.12);
        if (!this.reducedFlashing) this.light.intensity = Math.max(this.light.intensity, 0.9);
        if (this.rnd() < 0.35) this.cues.push('thunder');
      }
    }

    // portal and companion
    const portalOpen = stage === 'summon' ? ease(seg(0.16, 0.32)) : stage === 'absorb' ? 1 - ease(seg(0.55, 0.85)) : 0;
    if (stage === 'summon' && advanced && att.moveFrame === Math.round(dur * 0.16)) this.cues.push('portal');
    this.portal.isVisible = this.portalRing.isVisible = portalOpen > 0.01;
    if (portalOpen > 0.01) {
      this.portal.position.set(px, 1.35, 0.45);
      this.portalRing.position.set(px, 1.35, 0.44);
      this.portal.scaling.set(portalOpen * 0.85, portalOpen, 1);
      this.portalRing.scaling.set(portalOpen * 0.85, portalOpen, 1);
      // the swirl turns inside an upright oval
      ((this.portal.material as StandardMaterial).emissiveTexture as Texture).wAng = time * 1.6 * fc;
      ((this.portalRing.material as StandardMaterial).emissiveTexture as Texture).wAng = -time * 2.4 * fc;
    }
    let kVis = 0; // 0 hidden .. 1 fully out
    let kPos = px;
    let arms = 0; // 0 down .. 1 overhead
    if (stage === 'summon') {
      const out = ease(seg(0.3, 0.46));
      kVis = out;
      kPos = px + (kx - px) * out;
      arms = ease(seg(0.5, 0.64));
    } else if (stage === 'absorb') {
      const back = ease(seg(0.32, 0.62));
      kVis = 1 - back;
      kPos = kx + (px - kx) * back;
      arms = 1 - ease(seg(0.1, 0.3));
    }
    if (this.kBody && this.profile) {
      this.setCompanionVisible(kVis > 0.01);
      if (kVis > 0.01) {
        const h = this.profile.height * 1.05;
        const s = 0.55 + 0.45 * kVis;
        this.kBody.scaling.set(s, s, 1);
        this.kBody.position.set(kPos, (h / 2) * s, 0.2 - 0.15 * kVis);
        const body = this.kBody.material as StandardMaterial;
        body.alpha = kVis;
        // a blue rim of portal light while he passes through
        const glow = 0.75 + (1 - kVis) * 0.5;
        body.emissiveColor.set(glow * 0.92, glow * 0.95, glow * 1.1);
        for (const a of [this.kArmL, this.kArmR]) if (a) {
          (a.material as StandardMaterial).alpha = kVis;
          (a.material as StandardMaterial).emissiveColor.copyFrom(body.emissiveColor);
        }
        if (this.kArmL) this.kArmL.rotation.z = arms * 2.6;
        if (this.kArmR) this.kArmR.rotation.z = -arms * 2.6;
      }
    }

    // energy sphere: grows over his raised hands, then flies into the fighter
    let sVis = 0, sx = kx, sy = 2.1, sr = 0;
    const h = this.profile?.height ?? 1.2;
    const overHead = h * 1.1;
    if (stage === 'summon') {
      const grow = ease(seg(0.6, 0.95));
      sVis = grow;
      sr = 0.12 + grow * 0.36;
      sx = kx;
      sy = overHead + sr * 0.5;
      if (advanced && att.moveFrame === Math.round(dur * 0.6)) this.cues.push('charge');
      if (grow > 0 && advanced && att.moveFrame % 4 === 0) this.fx.spark(att.moveFrame % 8 === 0 ? 'electric' : 'gold', sx, sy, 0.1, 3);
    } else if (stage === 'absorb') {
      const fly = ease(seg(0, 0.32));
      sVis = 1 - ease(seg(0.3, 0.42));
      sr = 0.48 - fly * 0.18;
      sx = kx + (bx - kx) * fly;
      sy = overHead + 0.4 + (1.2 + by - overHead - 0.4) * fly + Math.sin(fly * Math.PI) * 0.5;
    }
    this.sphere.isVisible = this.sphereRing.isVisible = sVis > 0.01;
    if (sVis > 0.01) {
      const pulse = 1 + Math.sin(time * 18) * 0.06;
      this.sphere.position.set(sx, sy, -0.3);
      this.sphereRing.position.set(sx, sy, -0.31);
      this.sphere.scaling.setAll(sr * 2 * pulse);
      this.sphereRing.scaling.setAll(sr * 2 * (1.05 + Math.sin(time * 9) * 0.05));
      this.sphereRing.rotation.z = time * 5;
      this.sphere.rotation.z = -time * 3;
      (this.sphere.material as StandardMaterial).alpha = sVis;
      (this.sphereRing.material as StandardMaterial).alpha = sVis;
      this.light.position.set(sx, sy, -1);
      this.light.intensity = Math.max(this.light.intensity, 1.4 * sVis);
    }

    // empowered fighter: blue flames, gold lightning crackling around the body
    const powered = (stage === 'absorb' && t > 0.36) || stage === 'aerial' || (stage === 'slam' && late < 0.6);
    if (stage === 'absorb' && advanced && att.moveFrame === Math.round(dur * 0.38)) {
      this.fx.shockwave(bx, [0.4, 0.7, 1], 3);
      this.fx.spark('electric', bx, 1.2 + by, -0.2, 30);
    }
    this.flames.emitRate = powered ? 520 : 0;
    (this.flames.emitter as Vector3).set(bx, 1 + by, -0.05);
    if (powered) {
      this.light.position.set(bx, 1.4 + by, -1.2);
      this.light.intensity = Math.max(this.light.intensity, 1.1);
      if (advanced && att.moveFrame % 5 === 0) {
        const b = this.bolts.slice(4).find((x) => x.life <= 0);
        if (b) {
          const a = this.rnd() * Math.PI * 2;
          const r0 = 0.25 + this.rnd() * 0.2, r1 = 0.55 + this.rnd() * 0.35;
          this.strike(b, bx + Math.cos(a) * r0, 1.1 + by + Math.sin(a) * r0 * 1.6, bx + Math.cos(a) * r1, 1.1 + by + Math.sin(a) * r1 * 1.8, -0.35, 0.09);
        }
      }
    }

    // ground shatter
    if (stage === 'slam' && !this.slammed && att.moveFrame >= m.startup + 1) {
      this.slammed = true;
      this.cues.push('shatter');
      this.fx.shockwave(bx + fc * 0.7, [0.45, 0.75, 1], 9);
      this.fx.shockwave(bx + fc * 0.7, [1, 0.8, 0.3], 6);
      this.fx.spark('debris', bx + fc * 0.7, 0.1, -0.2, 40);
      this.fx.spark('electric', bx + fc * 0.7, 0.3, -0.2, 50);
      this.crack.position.x = bx + fc * 0.7;
      this.crackT = 2.2;
      this.flashT = this.reducedFlashing ? 0 : 0.35;
      for (const b of this.bolts.slice(0, 4)) {
        const x0 = bx + fc * 0.7;
        this.strike(b, x0, 0.05, x0 + (this.rnd() - 0.5) * 9, 0.05 + this.rnd() * 0.8, -0.1, 0.3);
      }
    }

    // camera
    if (cinematicCamera) {
      const C = (x: number, y: number, z: number) => new Vector3(x, y, z);
      if (stage === 'strike') this.cam = null;
      else if (stage === 'summon' && t < 0.3) this.cam = { pos: C(bx + fc * 1.7, 1.45, -3.1), target: C(bx - fc * 0.4, 1.35, 0.3) };
      else if (stage === 'summon' || (stage === 'absorb' && t < 0.34)) this.cam = { pos: C(bx - fc * 0.4, 1.05, -3.7), target: C(bx - fc * 1.0, 1.4, 0.3) };
      else if (stage === 'absorb') this.cam = { pos: C(bx + fc * 0.9, 1.55, -3.4), target: C(bx, 1.3 + by, 0) };
      else if (stage === 'aerial') this.cam = { pos: C(bx + fc * 0.5, 1.7 + by * 0.6, -5.2), target: C(bx + fc * 0.5, 1.15 + by, 0) };
      else if (stage === 'slam' && late < 0.45) this.cam = { pos: C(bx + fc * 0.6, 2.3, -6.6), target: C(bx + fc * 0.6, 0.9, 0) };
    }
    this.tick(dt);
  }

  private tintAlpha(a: number): void {
    this.tint.isVisible = a > 0.01;
    (this.tint.material as StandardMaterial).alpha = a;
  }

  private idle(dt: number): void {
    if (this.lastStage) {
      this.lastStage = '';
      this.slammed = false;
    }
    this.tintAlpha(0);
    this.setLights(1);
    this.portal.isVisible = this.portalRing.isVisible = false;
    this.sphere.isVisible = this.sphereRing.isVisible = false;
    this.setCompanionVisible(false);
    this.flames.emitRate = 0;
    this.tick(dt);
  }

  private tick(dt: number): void {
    for (const b of this.bolts) {
      if (b.life > 0) {
        b.life -= dt;
        if (b.life <= 0) b.mesh.isVisible = false;
      }
    }
    this.light.intensity *= Math.exp(-dt * 6);
    if (this.crackT > 0) {
      this.crackT -= dt;
      this.crack.isVisible = this.crackT > 0;
      (this.crack.material as StandardMaterial).alpha = Math.min(1, this.crackT / 0.8);
    }
    if (this.flashT > 0) {
      this.flashT -= dt;
      const cam = this.scene.activeCamera;
      if (cam) {
        const fwd = cam.getForwardRay(1).direction;
        this.flash.position.copyFrom(cam.position.add(fwd.scale(0.5)));
        this.flash.lookAt(cam.position);
        this.flash.rotation.y += Math.PI;
      }
      this.flash.isVisible = this.flashT > 0;
      (this.flash.material as StandardMaterial).alpha = Math.max(0, this.flashT / 0.35) * 0.85;
    } else this.flash.isVisible = false;
  }

  dispose(): void {
    this.clearCompanion();
    for (const m of [this.portal, this.portalRing, this.sphere, this.sphereRing, this.tint, this.crack, this.flash]) {
      m.material?.dispose();
      m.dispose();
    }
    for (const b of this.bolts) b.mesh.dispose();
    this.boltBlue.dispose();
    this.boltGold.dispose();
    for (const t of this.textures) t.dispose();
    this.flames.dispose();
    this.light.dispose();
    this.setLights(1);
  }
}
