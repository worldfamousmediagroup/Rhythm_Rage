import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Texture } from '@babylonjs/core';
import type { CompanionProfile } from '../combat/types';
import type { CombatEffects } from './combatEffects';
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
type Mode = 'hidden' | 'run' | 'leap' | 'bounce' | 'celebrate' | 'exit' | 'arrive' | 'sit' | 'rub';

interface Actor {
  profile: CompanionProfile;
  run: Mesh;
  stand: Mesh;
  glow: Mesh;
  mode: Mode;
  t: number;
  x: number;
  y: number;
  dir: 1 | -1;
  from: number;
  to: number;
  /** After 'arrive': the mode to settle into. */
  then: 'sit' | 'rub';
  barks: number;
  sparkT: number;
  pawsT: number;
  energised: boolean;
}

export type CompanionCue = 'bark' | 'paws';

const Z = -0.35; // a little in front of the fighters so the companion reads clearly
const LEAP_S = 0.32;
const BOUNCE_S = 0.36;
const CELEBRATE_S = 1.5;
const EXIT_SPEED = 9;
const OFF_X = 13;

export class CompanionFx {
  private actors: (Actor | null)[] = [null, null];
  private textures = new Map<string, Texture>();
  private glowMat: StandardMaterial;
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
      const run = this.sprite('companionRun' + i, p.sprites.run, h, 1.06);
      const stand = this.sprite('companionStand' + i, p.sprites.stand, h * 1.05, 0.75);
      const glow = MeshBuilder.CreatePlane('companionGlow' + i, { size: h * 1.7 }, this.scene);
      glow.material = this.glowMat;
      glow.isPickable = false;
      glow.billboardMode = Mesh.BILLBOARDMODE_ALL;
      glow.isVisible = false;
      this.actors[i] = {
        profile: p, run, stand, glow, mode: 'hidden', t: 0, x: 0, y: 0, dir: 1, from: 0, to: 0, then: 'sit', barks: 0, sparkT: 0, pawsT: 0, energised: false,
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
    if (phase === 'hit') {
      a.mode = 'leap';
      a.from = x;
      a.to = targetX - a.dir * 0.15;
    } else {
      a.mode = 'bounce';
      a.from = x;
      a.to = x - a.dir * 1.4;
      a.barks = 2; // no celebration after a block
    }
  }

  /** Round-one entrance: sometimes the companion runs in and sits beside its owner. */
  entrance(player: number, ownerX: number, facing: 1 | -1, roll: number): void {
    const a = this.actors[player];
    if (!a || roll >= a.profile.entranceChance) return;
    this.arrive(a, ownerX - facing * 0.95, facing, 'sit');
  }

  /** Match won: the companion runs to its owner for a head rub. */
  victory(player: number, ownerX: number, facing: 1 | -1): void {
    const a = this.actors[player];
    if (!a || a.mode === 'rub' || (a.mode === 'arrive' && a.then === 'rub')) return;
    this.arrive(a, ownerX + facing * 0.75, facing, 'rub');
  }

  /** The round starts: an entrance companion runs off. */
  leave(player: number): void {
    const a = this.actors[player];
    if (!a || (a.mode !== 'sit' && a.mode !== 'arrive')) return;
    a.mode = 'exit';
    a.dir = a.x < 0 ? -1 : 1;
    a.energised = false;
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
    for (const a of this.actors) if (a && a.mode !== 'sit' && a.mode !== 'arrive') a.mode = 'hidden';
  }

  /**
   * Per render frame. `projectiles`: the sim's live projectiles (a companion's runs with it).
   */
  update(dt: number, time: number, projectiles: { owner: number; x: number; vx: number; data: { visual?: string; companion?: unknown } }[]): void {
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
      let pose: 'run' | 'stand' = 'run';
      let lift = 0;
      let tilt = 0;
      let squash = 1;
      switch (a.mode) {
        case 'hidden':
          break;
        case 'run':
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
          lift = Math.abs(Math.sin(time * 26)) * 0.07;
          tilt = Math.sin(time * 26) * 0.05;
          a.pawsT -= dt;
          if (a.pawsT <= 0 && a.mode !== 'hidden') {
            a.pawsT = 0.85;
            this.cues.push({ cue: 'paws', x: a.x });
          }
          break;
        }
        case 'leap': {
          const k = Math.min(1, a.t / LEAP_S);
          a.x = a.from + (a.to - a.from) * k;
          lift = Math.sin(k * Math.PI) * 0.95 + k * 0.35;
          tilt = (0.45 - k * 0.7) * a.dir;
          if (k >= 1) {
            a.mode = 'bounce';
            a.t = 0;
            a.from = a.x;
            a.to = a.x - a.dir * 1.3;
            a.barks = 0;
            this.fx.spark('gold', a.x + a.dir * 0.2, 0.9, -0.3, 40);
            this.fx.spark('crimson', a.x + a.dir * 0.2, 0.9, -0.3, 40);
          }
          break;
        }
        case 'bounce': {
          const k = Math.min(1, a.t / BOUNCE_S);
          a.x = a.from + (a.to - a.from) * k;
          lift = 0.35 * (1 - k) + Math.sin(k * Math.PI) * 0.45;
          tilt = -a.dir * 0.3 * (1 - k);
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
      m.rotation.z = showRun ? tilt * a.dir : tilt;
      // crimson and gold energy while he is on the attack
      const charged = visible && a.energised && (a.mode === 'run' || a.mode === 'leap');
      a.glow.isVisible = charged;
      if (charged) {
        a.glow.position.set(a.x, lift + a.profile.height * 0.5, Z + 0.05);
        const s = 1 + Math.sin(time * 18) * 0.12;
        a.glow.scaling.set(s, s, s);
        a.sparkT -= dt;
        if (a.sparkT <= 0) {
          a.sparkT = 0.035;
          const back = a.x - a.dir * a.profile.height * 0.45;
          this.fx.spark(Math.random() < 0.5 ? 'crimson' : 'gold', back, lift + 0.15 + Math.random() * a.profile.height * 0.7, Z, 5);
        }
      }
    });
  }

  dispose(): void {
    this.reset(true);
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    this.glowMat.dispose();
  }
}
