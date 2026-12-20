import { Color3, DynamicTexture, Mesh, MeshBuilder, Scene, StandardMaterial, Texture } from '@babylonjs/core';
import type { CompanionProfile } from '../combat/types';
import type { CombatEffects, SparkKind } from './combatEffects';
import { radialTexture } from './textures';

/**
 * Companion assist visuals (render side only; the sim owns hit detection through a companion projectile).
 *
 * The companion is a flat cut-out sprite (camera-facing) with procedural motion: a running bob, an
 * energy glow and spark trail, a leap arc into the target, a rebound, two "bark" hops with a body
 * wiggle, and a run off screen. It also joins entrances (sometimes) and celebrates a match win beside
 * its owner. A real 3D model with run, leap, bark, tail-wag and head-rub animations would replace the
 * sprite; see docs/COMPANIONS.md.
 */
type Mode = 'hidden' | 'run' | 'impact' | 'bounce' | 'celebrate' | 'exit' | 'arrive' | 'sit' | 'rub'
  // blast style: lightning dash, jump-spin shockwave, landing, fist bump, flash in/out
  | 'spin' | 'land' | 'bump' | 'pose' | 'flashOut';

interface Actor {
  profile: CompanionProfile;
  run: Mesh;
  stand: Mesh;
  glow: Mesh;
  shadow: Mesh;
  /** Blast style: the energy beam from his hands to the target (fades out). */
  beam: Mesh | null;
  beamT: number;
  mode: Mode;
  /** Target fighter during the attack (for the leap aim and the contact hold). */
  target: number;
  /** Height above the floor this frame (shared by the leap and the impact). */
  lift: number;
  t: number;
  x: number;
  y: number;
  dir: 1 | -1;
  from: number;
  to: number;
  /** After 'arrive': the mode to settle into. */
  then: 'sit' | 'rub';
  barks: number;
  /** Owner position (blast style returns to its owner for the fist bump). */
  owner: { x: number; facing: 1 | -1 };
  sparks: [SparkKind, SparkKind];
  sparkT: number;
  pawsT: number;
  energised: boolean;
}

export type CompanionCue = 'bark' | 'paws' | 'lightning' | 'blast' | 'fistBump';

const Z = -0.35; // a little in front of the fighters so the companion reads clearly
/** He takes off this far (gap to the target's body) and meets the target at chest height. */
const LEAP_START = 2.6;
const CONTACT_GAP = 0.5;
const LEAP_PEAK = 0.78;
const IMPACT_S = 0.14;
const BOUNCE_S = 0.36;
const CELEBRATE_S = 1.5;
const EXIT_SPEED = 9;
const OFF_X = 13;
/** Blast style: jumps when this far from the target and releases the shockwave around BLAST_GAP. */
const BLAST_JUMP = 4.2;
const BLAST_GAP = 2.0;
const BLAST_PEAK = 0.85;

export class CompanionFx {
  private actors: (Actor | null)[] = [null, null];
  private textures = new Map<string, Texture>();
  private glowMat: StandardMaterial;
  private shadowMat: StandardMaterial;
  /** Sounds asked for this frame (drained by the app). */
  cues: { cue: CompanionCue; x: number }[] = [];

  constructor(private scene: Scene, private fx: CombatEffects, private base: string) {
    this.glowMat = new StandardMaterial('companionGlow', scene);
    this.glowMat.diffuseColor = Color3.Black();
    this.glowMat.emissiveTexture = radialTexture(scene, 'companionGlowTex', 'rgba(255,110,50,0.5)', 'rgba(200,16,46,0)', 128);
    this.glowMat.opacityTexture = this.glowMat.emissiveTexture;
    this.glowMat.disableLighting = true;
    this.glowMat.alphaMode = 1; // additive
    this.glowMat.backFaceCulling = false;
    // soft contact shadow on the floor: anchors him to the arena so his depth and height read
    this.shadowMat = new StandardMaterial('companionShadow', scene);
    this.shadowMat.diffuseColor = Color3.Black();
    this.shadowMat.specularColor = Color3.Black();
    this.shadowMat.opacityTexture = radialTexture(scene, 'companionShadowTex', 'rgba(0,0,0,0.75)', 'rgba(0,0,0,0)', 64);
    this.shadowMat.disableLighting = true;
    this.shadowMat.backFaceCulling = false;
  }

  private electricMat: StandardMaterial | null = null;
  private electricGlow(): StandardMaterial {
    if (!this.electricMat) {
      const m = (this.electricMat = new StandardMaterial('companionGlowBlue', this.scene));
      m.diffuseColor = Color3.Black();
      m.emissiveTexture = radialTexture(this.scene, 'companionGlowBlueTex', 'rgba(120,190,255,0.55)', 'rgba(40,90,255,0)', 128);
      m.opacityTexture = m.emissiveTexture;
      m.disableLighting = true;
      m.alphaMode = 1;
      m.backFaceCulling = false;
    }
    return this.electricMat;
  }

  /** A bright energy-beam strip: white-hot core, coloured edges, soft ends. */
  private beamMaterial(color: [number, number, number]): StandardMaterial {
    const m = new StandardMaterial('companionBeamMat', this.scene);
    const tex = new DynamicTexture('companionBeamTex', { width: 128, height: 32 }, this.scene, false);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    const v = ctx.createLinearGradient(0, 0, 0, 32);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.5, 'rgba(255,255,255,1)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 128, 32);
    ctx.globalCompositeOperation = 'destination-in';
    const h = ctx.createLinearGradient(0, 0, 128, 0);
    h.addColorStop(0, 'rgba(0,0,0,0)');
    h.addColorStop(0.15, 'rgba(0,0,0,1)');
    h.addColorStop(0.85, 'rgba(0,0,0,1)');
    h.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = h;
    ctx.fillRect(0, 0, 128, 32);
    tex.hasAlpha = true;
    tex.update();
    m.diffuseColor = Color3.Black();
    m.emissiveColor = new Color3(...color).scale(1.4);
    m.opacityTexture = tex;
    m.disableLighting = true;
    m.alphaMode = 1;
    m.backFaceCulling = false;
    return m;
  }

  private texture(url: string): Texture {
    let t = this.textures.get(url);
    if (!t) {
      t = new Texture(this.base + url, this.scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
      t.hasAlpha = true;
      this.textures.set(url, t);
    }
    return t;
  }

  private sprite(name: string, url: string, height: number, aspect: number): Mesh {
    const m = MeshBuilder.CreatePlane(name, { width: height * aspect, height }, this.scene);
    const mat = new StandardMaterial(name + 'Mat', this.scene);
    const tex = this.texture(url);
    mat.diffuseTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    mat.emissiveColor = new Color3(0.42, 0.4, 0.4);
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    m.material = mat;
    m.isPickable = false;
    m.billboardMode = Mesh.BILLBOARDMODE_Y;
    m.isVisible = false;
    return m;
  }

  /** Called when the fighters change (a new match). */
  setOwners(profiles: (CompanionProfile | undefined)[]): void {
    this.reset(true);
    profiles.forEach((p, i) => {
      if (!p) return;
      const h = p.height;
      const run = this.sprite('companionRun' + i, p.sprites.run, h, p.aspect?.run ?? 1.65);
      const stand = this.sprite('companionStand' + i, p.sprites.stand, h * 1.05, p.aspect?.stand ?? 0.75);
      const blast = p.style === 'blast';
      const glow = MeshBuilder.CreatePlane('companionGlow' + i, blast ? { width: h * 1.4, height: h * 1.4 } : { width: h * 2.6, height: h * 1.5 }, this.scene);
      glow.material = p.energy === 'electric' ? this.electricGlow() : this.glowMat;
      glow.isPickable = false;
      glow.billboardMode = Mesh.BILLBOARDMODE_Y;
      glow.isVisible = false;
      const shadow = MeshBuilder.CreatePlane('companionShadow' + i, { width: h * 1.9, height: h * 0.7 }, this.scene);
      shadow.material = this.shadowMat;
      shadow.rotation.x = Math.PI / 2;
      shadow.isPickable = false;
      shadow.isVisible = false;
      let beam: Mesh | null = null;
      if (blast) {
        beam = MeshBuilder.CreatePlane('companionBeam' + i, { width: 1, height: 0.3 }, this.scene);
        beam.material = this.beamMaterial(p.energy === 'electric' ? [0.55, 0.8, 1] : [1, 0.35, 0.25]);
        beam.isPickable = false;
        beam.isVisible = false;
      }
      this.actors[i] = {
        beam, beamT: 0,
        profile: p, run, stand, glow, shadow, target: 1 - i, lift: 0, owner: { x: 0, facing: 1 },
        sparks: p.energy === 'electric' ? ['electric', 'gold'] : ['crimson', 'gold'], mode: 'hidden', t: 0, x: 0, y: 0, dir: 1, from: 0, to: 0, then: 'sit', barks: 0, sparkT: 0, pawsT: 0, energised: false,
      };
    });
  }

  private reset(dispose = false): void {
    for (const a of this.actors) {
      if (!a) continue;
      a.mode = 'hidden';
      if (dispose) {
        a.run.material?.dispose();
        a.stand.material?.dispose();
        a.run.dispose();
        a.stand.dispose();
        a.glow.dispose();
        a.shadow.dispose();
        if (a.beam) {
          (a.beam.material as StandardMaterial | null)?.opacityTexture?.dispose();
          a.beam.material?.dispose();
          a.beam.dispose();
        }
      }
    }
    if (dispose) this.actors = [null, null];
  }

  has(player: number): boolean {
    return !!this.actors[player];
  }

  /** Sim companion events: 'enter' (called in), 'hit' (leapt into the target), 'blocked' (bounced off a guard). */
  event(phase: 'enter' | 'hit' | 'blocked', player: number, x: number, targetX: number): void {
    const a = this.actors[player];
    if (!a) return;
    if (phase === 'enter') {
      a.mode = 'run';
      a.x = x;
      a.t = 0;
      a.pawsT = 0;
      a.energised = true;
      return;
    }
    a.dir = targetX >= x ? 1 : -1;
    a.t = 0;
    if (a.profile.style === 'blast') {
      // the shockwave lands: hold the spin in the air, then come down
      a.mode = 'spin';
      a.x = x;
      a.barks = phase === 'hit' ? 0 : 2;
      this.cues.push({ cue: 'blast', x: targetX });
      const [c1, c2] = a.sparks;
      this.fx.shockwave(x + a.dir * 0.8, c1 === 'electric' ? [0.3, 0.6, 1] : [1, 0.15, 0.12], 3.5);
      this.fx.shockwave(x + a.dir * 0.8, [1, 0.78, 0.3], 2.4);
      // the energy blast travels from his hands to the target
      const y0 = BLAST_PEAK + a.profile.height * 0.55;
      if (a.beam) {
        a.beamT = 0.3;
        const len = Math.abs(targetX - x);
        a.beam.position.set((x + targetX) / 2, (y0 + 1.1) / 2, Z - 0.05);
        a.beam.scaling.set(len, 1, 1);
        a.beam.rotation.z = Math.atan2(1.1 - y0, targetX - x);
        a.beam.isVisible = true;
      }
      for (let n = 0; n <= 8; n++) {
        const u = n / 8;
        this.fx.spark(n % 2 ? c2 : c1, x + (targetX - x) * u, y0 + (1.1 - y0) * u, -0.3, 14);
      }
      this.fx.spark(c1, targetX, 1.1, -0.3, 90);
      this.fx.spark(c2, targetX, 1.1, -0.3, 60);
      return;
    }
    // he meets the target's body (chest on a clean hit, the guard on a block), holds through the hit-stop, then drops back
    a.mode = 'impact';
    a.from = targetX - a.dir * CONTACT_GAP;
    a.x = a.from;
    a.to = a.from - a.dir * 1.3;
    a.barks = phase === 'hit' ? 0 : 2; // no celebration after a block
  }

  /** Round-one entrance: sometimes the companion runs in and sits beside its owner. */
  entrance(player: number, ownerX: number, facing: 1 | -1, roll: number): void {
    const a = this.actors[player];
    if (!a || roll >= a.profile.entranceChance) return;
    if (a.profile.style === 'blast') return this.flashIn(a, ownerX - facing * 0.9, 'pose');
    this.arrive(a, ownerX - facing * 0.95, facing, 'sit');
  }

  /** Match won: the companion runs to its owner for a head rub. */
  victory(player: number, ownerX: number, facing: 1 | -1): void {
    const a = this.actors[player];
    if (!a || a.mode === 'rub' || (a.mode === 'arrive' && a.then === 'rub')) return;
    if (a.profile.style === 'blast') {
      a.owner = { x: ownerX, facing };
      return this.flashIn(a, ownerX + facing * 0.85, 'rub');
    }
    this.arrive(a, ownerX + facing * 0.75, facing, 'rub');
  }

  /** The round starts: an entrance companion runs off. */
  leave(player: number): void {
    const a = this.actors[player];
    if (!a) return;
    if (a.profile.style === 'blast') {
      if (a.mode === 'pose') this.flashOut(a);
      return;
    }
    if (a.mode !== 'sit' && a.mode !== 'arrive') return;
    a.mode = 'exit';
    a.dir = a.x < 0 ? -1 : 1;
    a.energised = false;
  }

  /** Blast style: appears in a flash of lightning. */
  private flashIn(a: Actor, spot: number, then: 'pose' | 'rub' | 'bump'): void {
    a.x = spot;
    a.mode = then;
    a.t = 0;
    a.barks = 0;
    a.energised = false;
    this.flash(a);
  }

  private flashOut(a: Actor): void {
    this.flash(a);
    a.mode = 'hidden';
  }

  private flash(a: Actor): void {
    const [c1, c2] = a.sparks;
    const y = a.profile.height * 0.5;
    this.fx.spark(c1, a.x, y, Z, 70);
    this.fx.spark(c2, a.x, y, Z, 40);
    this.fx.spark(c1, a.x, 0.05, Z, 30);
    this.cues.push({ cue: 'lightning', x: a.x });
  }

  private arrive(a: Actor, spot: number, facing: 1 | -1, then: 'sit' | 'rub'): void {
    const fromLeft = spot < 0 ? true : spot > 0 ? false : facing > 0;
    a.from = fromLeft ? -OFF_X + 2 : OFF_X - 2;
    a.x = a.from;
    a.to = spot;
    a.dir = a.to >= a.from ? 1 : -1;
    a.mode = 'arrive';
    a.then = then;
    a.t = 0;
    a.barks = 0;
    a.energised = false;
    a.pawsT = 0;
  }

  /** Clears everything at a round change. */
  roundReset(): void {
    for (const a of this.actors) if (a && a.mode !== 'sit' && a.mode !== 'arrive' && a.mode !== 'pose') a.mode = 'hidden';
  }

  /**
   * Per render frame. `projectiles`: the sim's live projectiles (a companion's runs with it).
   */
  update(dt: number, time: number, projectiles: { owner: number; x: number; vx: number; data: { visual?: string; companion?: unknown } }[], fighters: { x: number; y: number }[] = []): void {
    this.actors.forEach((a, i) => {
      if (!a) return;
      const p = projectiles.find((q) => q.owner === i && q.data.companion && q.data.visual === a.profile.visual);
      if (p) {
        if (a.mode !== 'run') {
          a.mode = 'run';
          a.t = 0;
          a.energised = true;
        }
        a.x = p.x;
        a.dir = p.vx >= 0 ? 1 : -1;
      } else if (a.mode === 'run') {
        a.mode = 'hidden'; // ran off screen without connecting
      }
      a.t += dt;
      if (a.profile.style === 'blast') {
        if (fighters[i]) a.owner = { x: fighters[i].x, facing: fighters[i].x <= (fighters[1 - i]?.x ?? 0) ? 1 : -1 };
        this.updateBlast(a, dt, time, fighters);
        return;
      }
      let pose: 'run' | 'stand' = 'run';
      let lift = 0;
      let tilt = 0;
      let squash = 1;
      switch (a.mode) {
        case 'hidden':
          break;
        case 'run': {
          // sprint, then launch at the target so he arrives in the air at chest height exactly when the hit lands
          const tgt = fighters[a.target];
          const gap = tgt ? (tgt.x - a.x) * a.dir - CONTACT_GAP : 99;
          const k = tgt && tgt.y < 0.3 && gap < LEAP_START - CONTACT_GAP && gap > -0.6 ? Math.min(1, Math.max(0, 1 - gap / (LEAP_START - CONTACT_GAP))) : 0;
          if (k > 0) {
            lift = Math.sin((k * Math.PI) / 2) * LEAP_PEAK;
            tilt = 0.28 - k * 0.32; // nose up on take-off, levelling out to bite
          } else {
            // bounding gallop: the body pitches and lifts with each stride
            const ph = time * 17;
            lift = Math.max(0, Math.sin(ph)) * 0.09;
            tilt = Math.sin(ph + 0.6) * 0.1;
            a.pawsT -= dt;
            if (a.pawsT <= 0) {
              a.pawsT = 0.85;
              this.cues.push({ cue: 'paws', x: a.x });
            }
          }
          break;
        }
        case 'impact': {
          lift = LEAP_PEAK;
          tilt = -0.05;
          if (a.t >= IMPACT_S) {
            a.mode = 'bounce';
            a.t = 0;
            this.fx.spark('gold', a.x + a.dir * 0.3, LEAP_PEAK + 0.3, -0.3, 40);
            this.fx.spark('crimson', a.x + a.dir * 0.3, LEAP_PEAK + 0.3, -0.3, 40);
          }
          break;
        }
        case 'exit':
        case 'arrive': {
          if (a.mode === 'exit') {
            a.x += a.dir * EXIT_SPEED * dt;
            if (Math.abs(a.x) > OFF_X) a.mode = 'hidden';
          } else if (a.mode === 'arrive') {
            const k = Math.min(1, a.t / 0.85);
            a.x = a.from + (a.to - a.from) * (1 - (1 - k) * (1 - k));
            if (k >= 1) {
              a.mode = a.then;
              a.t = 0;
              this.cues.push({ cue: 'bark', x: a.x });
            }
          }
          const ph = time * 17;
          lift = Math.max(0, Math.sin(ph)) * 0.08;
          tilt = Math.sin(ph + 0.6) * 0.1;
          a.pawsT -= dt;
          if (a.pawsT <= 0 && a.mode !== 'hidden') {
            a.pawsT = 0.85;
            this.cues.push({ cue: 'paws', x: a.x });
          }
          break;
        }
        case 'bounce': {
          // knocked back off the target: a short backward arc down to the floor, feet first
          const k = Math.min(1, a.t / BOUNCE_S);
          a.x = a.from + (a.to - a.from) * k;
          lift = LEAP_PEAK * (1 - k) * (1 - k) + Math.sin(k * Math.PI) * 0.25;
          tilt = -0.35 * (1 - k);
          if (k >= 1) {
            this.fx.spark('dust', a.x, 0.05, Z, 10);
            a.t = 0;
            a.energised = false;
            if (a.barks >= 2) {
              a.mode = 'exit';
              a.dir = (a.x < 0 ? -1 : 1) as 1 | -1;
            } else a.mode = 'celebrate';
          }
          break;
        }
        case 'celebrate': {
          pose = 'stand';
          // two proud barks (little hops) and a happy wiggle, then off he goes
          const hop = (at: number) => {
            const u = (a.t - at) / 0.22;
            return u > 0 && u < 1 ? Math.sin(u * Math.PI) * 0.12 : 0;
          };
          lift = hop(0.15) + hop(0.65);
          if (a.barks === 0 && a.t >= 0.15) {
            a.barks = 1;
            this.cues.push({ cue: 'bark', x: a.x });
          } else if (a.barks === 1 && a.t >= 0.65) {
            a.barks = 2;
            this.cues.push({ cue: 'bark', x: a.x });
          }
          tilt = Math.sin(a.t * 32) * 0.06;
          if (a.t >= CELEBRATE_S) {
            a.mode = 'exit';
            a.t = 0;
            a.dir = (a.x < 0 ? -1 : 1) as 1 | -1;
          }
          break;
        }
        case 'sit':
          pose = 'stand';
          squash = 1 + Math.sin(time * 4) * 0.015; // breathing
          tilt = Math.sin(time * 1.7) * 0.03;
          break;
        case 'rub':
          pose = 'stand';
          // leans up into the owner's hand, wiggling happily
          lift = Math.max(0, Math.sin(a.t * 3.2)) * 0.05;
          tilt = Math.sin(a.t * 3.2) * 0.07 + Math.sin(a.t * 30) * 0.025;
          if (Math.floor(a.t * 1.2) !== Math.floor((a.t - dt) * 1.2) && Math.random() < 0.5) this.fx.spark('gold', a.x, 0.75, Z - 0.05, 6);
          if (a.t > 0.4 && a.barks === 0) {
            a.barks = 1;
            this.cues.push({ cue: 'bark', x: a.x });
          }
          break;
      }
      const visible = a.mode !== 'hidden';
      const showRun = visible && pose === 'run';
      a.run.isVisible = showRun;
      a.stand.isVisible = visible && !showRun;
      const m = showRun ? a.run : a.stand;
      const h = showRun ? a.profile.height : a.profile.height * 1.05;
      m.position.set(a.x, lift + (h * squash) / 2, Z);
      // the run pose faces right in the source art; the front-facing stand pose is never mirrored
      m.scaling.set(showRun ? a.dir : 1, squash, 1);
      // positive tilt = nose up (the side sprite faces +x before mirroring)
      m.rotation.z = showRun ? tilt * a.dir : tilt;
      a.shadow.isVisible = visible;
      if (visible) {
        const air = Math.min(1, lift / 0.9);
        a.shadow.position.set(a.x, 0.015, Z + 0.1);
        a.shadow.scaling.set(1 - air * 0.45, 1 - air * 0.45, 1);
        a.shadow.visibility = 1 - air * 0.6;
      }
      // crimson and gold energy while he is on the attack
      const charged = visible && a.energised && (a.mode === 'run' || a.mode === 'impact');
      a.glow.isVisible = charged;
      a.glow.visibility = 0.7;
      if (charged) {
        a.glow.position.set(a.x - a.dir * a.profile.height * 0.25, lift + a.profile.height * 0.5, Z + 0.05);
        const s = 1 + Math.sin(time * 18) * 0.08;
        a.glow.scaling.set(s, s, s);
        a.glow.rotation.z = tilt * a.dir;
        a.sparkT -= dt;
        if (a.sparkT <= 0) {
          a.sparkT = 0.035;
          const back = a.x - a.dir * a.profile.height * 0.45;
          this.fx.spark(Math.random() < 0.5 ? 'crimson' : 'gold', back, lift + 0.15 + Math.random() * a.profile.height * 0.7, Z, 5);
        }
      }
    });
  }

  /**
   * Blast style (a superhero-style companion): a lightning dash in, a jump with two full spins that releases
   * a shockwave at range, a landing in the hero crouch, a fist bump with the owner, then gone in a flash.
   * The sprite is one front-facing pose; spins and streaks are done by scaling it (no real animation).
   */
  private updateBlast(a: Actor, dt: number, time: number, fighters: { x: number; y: number }[]): void {
    const h = a.profile.height;
    const [c1, c2] = a.sparks;
    let lift = 0;
    let sx = 1;
    let sy = 1;
    let alpha = 1;
    let charged = false;
    const tgt = fighters[a.target];
    switch (a.mode) {
      case 'hidden':
        break;
      case 'run': {
        // supernatural speed: a stretched, see-through streak of him inside the lightning, then the jump
        const gap = tgt ? Math.abs(tgt.x - a.x) : 99;
        const k = gap < BLAST_JUMP ? Math.min(1, (BLAST_JUMP - gap) / (BLAST_JUMP - BLAST_GAP)) : 0;
        charged = true;
        if (k > 0) {
          lift = Math.sin((k * Math.PI) / 2) * BLAST_PEAK;
          sx = Math.cos(k * Math.PI * 4); // two full spins on the way up
          alpha = 1;
        } else {
          sx = 1.7;
          sy = 0.86;
          alpha = 0.55 + Math.random() * 0.2;
          lift = 0.05;
          a.pawsT -= dt;
          if (a.pawsT <= 0) {
            a.pawsT = 0.3;
            this.cues.push({ cue: 'lightning', x: a.x });
          }
        }
        break;
      }
      case 'spin': {
        // the release: hangs in the air mid-spin while the shockwave hits
        lift = BLAST_PEAK;
        sx = Math.cos(a.t * 30);
        charged = true;
        if (a.t >= 0.28) {
          a.mode = 'land';
          a.t = 0;
          a.from = a.x;
          a.to = a.x - a.dir * 0.6;
        }
        break;
      }
      case 'land': {
        const k = Math.min(1, a.t / 0.3);
        a.x = a.from + (a.to - a.from) * k;
        lift = BLAST_PEAK * (1 - k * k);
        sy = k >= 1 ? 0.92 : 1;
        // stays down in the hero crouch while the owner finishes the combination, then goes for the fist bump
        if (k >= 1 && a.t > 1.5) {
          this.fx.spark('dust', a.x, 0.05, Z, 12);
          a.t = 0;
          if (a.barks >= 2) this.flashOut(a);
          else this.flashIn(a, a.owner.x - a.owner.facing * 0.85, 'bump');
        }
        break;
      }
      case 'bump':
      case 'rub': {
        // fist bump: a gold-and-blue burst between them at fist height
        if (a.barks === 0 && a.t >= 0.3) {
          a.barks = 1;
          const fx = (a.x + a.owner.x) / 2;
          this.fx.spark(c2, fx, 1.0, Z - 0.05, 40);
          this.fx.spark(c1, fx, 1.0, Z - 0.05, 30);
          this.cues.push({ cue: 'fistBump', x: fx });
        }
        sy = 1 + Math.sin(a.t * 3) * 0.01;
        if (a.mode === 'bump' && a.t >= 1.1) this.flashOut(a);
        break;
      }
      case 'pose':
        sy = 1 + Math.sin(time * 4) * 0.012;
        if (Math.random() < dt * 3) this.fx.spark(c1, a.x + (Math.random() - 0.5) * h * 0.5, Math.random() * h, Z, 4);
        break;
      default:
        a.mode = 'hidden';
    }
    if (a.beam && a.beamT > 0) {
      a.beamT -= dt;
      a.beam.visibility = Math.max(0, a.beamT / 0.3);
      a.beam.scaling.y = 1 + (0.3 - a.beamT) * 4;
      if (a.beamT <= 0) a.beam.isVisible = false;
    }
    const visible = a.mode !== 'hidden';
    a.run.isVisible = false;
    a.stand.isVisible = visible;
    a.shadow.isVisible = visible;
    a.glow.isVisible = visible && charged;
    if (!visible) return;
    const m = a.stand;
    const hh = h * 1.05;
    m.position.set(a.x, lift + (hh * sy) / 2, Z);
    m.scaling.set(Math.sign(sx || 1) * Math.max(0.22, Math.abs(sx)), sy, 1); // the front pose is never mirrored on purpose: sx < 0 is the back half of a spin
    m.rotation.z = 0;
    m.visibility = alpha;
    const air = Math.min(1, lift / 1.2);
    a.shadow.position.set(a.x, 0.015, Z + 0.1);
    a.shadow.scaling.set(0.8 - air * 0.4, 0.8 - air * 0.4, 1);
    a.shadow.visibility = 1 - air * 0.6;
    if (charged) {
      a.glow.position.set(a.x, lift + hh * 0.5, Z + 0.05);
      const s = 1.2 + Math.sin(time * 22) * 0.15;
      a.glow.scaling.set(s * (a.mode === 'run' && sx > 1 ? 1.8 : 1), s, s);
      a.sparkT -= dt;
      if (a.sparkT <= 0) {
        a.sparkT = 0.03;
        this.fx.spark(Math.random() < 0.65 ? c1 : c2, a.x + (Math.random() - 0.5) * h * 0.6, lift + Math.random() * hh, Z, 7);
      }
    }
  }

  dispose(): void {
    this.reset(true);
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    this.glowMat.dispose();
    this.electricMat?.dispose();
    this.electricMat = null;
    this.shadowMat.dispose();
  }
}
