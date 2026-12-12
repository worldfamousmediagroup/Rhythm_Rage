import {
  Color3, Mesh, MeshBuilder, SpotLight, StandardMaterial, TransformNode, Vector3, type Light, type Scene,
} from '@babylonjs/core';
import { FINAL_NOTE_FRAMES, type FinaleState } from '../game-modes/matchSession';

/** What the director wants for one fighter this frame. */
export interface FinaleActor {
  override?: { clip: string; t: number; fade?: number };
  /** World position override (x, y, z) and facing yaw (radians, 0 = facing +X). */
  pos?: Vector3;
  yaw?: number;
  visible: boolean;
}

export interface FinaleFrame {
  actors: [FinaleActor, FinaleActor];
  camPos: Vector3;
  camTarget: Vector3;
  /** 0..1 how far the arena lights are dimmed. */
  dark: number;
}

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const seg = (f: number, a: number, b: number) => ease((f - a) / (b - a));

/**
 * THE FINAL NOTE cinematics. Pure presentation: the simulation is frozen while
 * this runs. Nothing graphic happens; every finisher is a stage moment (a
 * spotlight trick, a throne, a wall of sound). With reduced motion the camera
 * stays still and changes are fades only.
 */
export class FinalNoteDirector {
  private root: TransformNode;
  private spot: SpotLight;
  private rose: TransformNode;
  private throne: TransformNode;
  private waves: Mesh[] = [];
  private waveMat: StandardMaterial;
  private saved: Map<Light, { i: number; d: Color3 }> | null = null;
  private start = { x: [0, 0] as number[], center: 0 };
  active = false;

  constructor(private scene: Scene) {
    this.root = new TransformNode('finalNote', scene);
    this.spot = new SpotLight('fnSpot', new Vector3(0, 6, -1), new Vector3(0, -1, 0.15), Math.PI / 7, 6, scene);
    this.spot.diffuse = new Color3(1, 0.95, 0.85);
    this.spot.specular = new Color3(1, 1, 1);
    this.spot.intensity = 0;
    this.spot.setEnabled(false);

    // A single rose (stem + leaves + bloom), lying on the stage.
    this.rose = new TransformNode('fnRose', scene);
    this.rose.parent = this.root;
    const stemMat = new StandardMaterial('fnStem', scene);
    stemMat.diffuseColor = new Color3(0.08, 0.3, 0.1);
    const petalMat = new StandardMaterial('fnPetal', scene);
    petalMat.diffuseColor = new Color3(0.55, 0.02, 0.06);
    petalMat.specularColor = new Color3(0.3, 0.1, 0.1);
    const stem = MeshBuilder.CreateCylinder('fnStemM', { height: 0.42, diameter: 0.012, tessellation: 6 }, scene);
    stem.rotation.z = Math.PI / 2;
    stem.material = stemMat;
    stem.parent = this.rose;
    for (let i = 0; i < 7; i++) {
      const p = MeshBuilder.CreateSphere('fnPetalM', { diameter: 0.07, segments: 6 }, scene);
      const a = (i / 7) * Math.PI * 2;
      p.position.set(0.22, Math.cos(a) * 0.018, Math.sin(a) * 0.018);
      p.scaling.set(0.6, 1, 0.55);
      p.rotation.x = a;
      p.material = petalMat;
      p.parent = this.rose;
    }
    const leaf = MeshBuilder.CreateSphere('fnLeaf', { diameter: 0.06, segments: 4 }, scene);
    leaf.scaling.set(1.2, 0.15, 0.5);
    leaf.position.set(0.05, 0.01, 0.02);
    leaf.material = stemMat;
    leaf.parent = this.rose;
    this.rose.setEnabled(false);

    // The Empress's throne platform: a stepped dais with a tall back.
    this.throne = new TransformNode('fnThrone', scene);
    this.throne.parent = this.root;
    const gold = new StandardMaterial('fnGold', scene);
    gold.diffuseColor = new Color3(0.4, 0.3, 0.09);
    gold.specularColor = new Color3(1, 0.85, 0.4);
    gold.specularPower = 64;
    gold.emissiveColor = new Color3(0.04, 0.03, 0.005);
    const velvet = new StandardMaterial('fnVelvet', scene);
    velvet.diffuseColor = new Color3(0.35, 0.02, 0.06);
    velvet.specularColor = new Color3(0.1, 0.05, 0.05);
    const dais = MeshBuilder.CreateCylinder('fnDais', { height: 0.5, diameterTop: 1.5, diameterBottom: 1.8, tessellation: 40 }, scene);
    dais.position.y = -0.25;
    dais.material = gold;
    dais.parent = this.throne;
    const seat = MeshBuilder.CreateBox('fnSeat', { width: 0.62, height: 0.46, depth: 0.58 }, scene);
    seat.position.set(-0.08, 0.23, 0);
    seat.material = velvet;
    seat.parent = this.throne;
    const back = MeshBuilder.CreateBox('fnBack', { width: 0.12, height: 1.35, depth: 0.7 }, scene);
    back.position.set(-0.4, 0.68, 0);
    back.material = gold;
    back.parent = this.throne;
    this.throne.setEnabled(false);

    // Sound-wall rings.
    this.waveMat = new StandardMaterial('fnWave', scene);
    this.waveMat.emissiveColor = new Color3(1, 0.8, 0.35);
    this.waveMat.diffuseColor = Color3.Black();
    this.waveMat.disableLighting = true;
    this.waveMat.alpha = 0;
    for (let i = 0; i < 4; i++) {
      const w = MeshBuilder.CreateTorus('fnWaveM', { diameter: 1.2, thickness: 0.05, tessellation: 40 }, scene);
      w.rotation.z = Math.PI / 2;
      w.material = this.waveMat;
      w.isPickable = false;
      w.setEnabled(false);
      w.parent = this.root;
      this.waves.push(w);
    }
  }

  /** Call once when the cinematic starts. */
  begin(x: [number, number]): void {
    this.active = true;
    this.start = { x: [...x], center: (x[0] + x[1]) / 2 };
    this.saved = new Map();
    for (const l of this.scene.lights) if (l !== this.spot) this.saved.set(l, { i: l.intensity, d: l.diffuse.clone() });
    this.spot.setEnabled(true);
  }

  end(): void {
    if (!this.active) return;
    this.active = false;
    if (this.saved) for (const [l, v] of this.saved) {
      l.intensity = v.i;
      l.diffuse.copyFrom(v.d);
    }
    this.saved = null;
    this.spot.setEnabled(false);
    this.spot.intensity = 0;
    this.rose.setEnabled(false);
    this.throne.setEnabled(false);
    for (const w of this.waves) w.setEnabled(false);
  }

  frame(f: FinaleState, model: string, reducedMotion: boolean): FinaleFrame {
    const w = f.winner;
    const l = 1 - w;
    const wx = this.start.x[w];
    const lx = this.start.x[l];
    const dir = Math.sign(lx - wx) || 1;
    const t = f.frame;
    const actors: [FinaleActor, FinaleActor] = [{ visible: true }, { visible: true }];
    const A = actors[w];
    const L = actors[l];
    L.override = { clip: 'knockdown', t: 99, fade: 0.3 };
    let dark = seg(t, 0, 30) * 0.92;
    let camPos = new Vector3((wx + lx) / 2, 1.5, -4.6);
    let camTarget = new Vector3((wx + lx) / 2, 0.9, 0);
    this.spot.intensity = 0;

    if (model === 'phantom') {
      // Spotlight snaps onto the beaten opponent; he circles them, takes a bow, the light cuts out.
      this.spot.position.set(lx, 6, -0.8);
      this.spot.direction.set(0, -1, 0.13);
      this.spot.intensity = t < 30 ? 0 : t < 200 ? 2.6 : t < 236 ? 0 : 2.6 * seg(t, 236, 256);
      const circleT = seg(t, 40, 170);
      const ang = -Math.PI / 2 + circleT * Math.PI * 2;
      const r = 1.25;
      if (t >= 40 && t < 200) {
        const px = lx + Math.cos(ang) * r * -dir;
        const pz = Math.sin(ang) * r * 0.8;
        A.pos = new Vector3(px, 0, pz);
        // face along the direction of travel (yaw 0 = +X; +PI/2 = toward the camera)
        const vx = Math.sin(ang) * dir, vz = Math.cos(ang) * 0.8;
        A.yaw = t < 170 ? Math.atan2(-vz, vx) : Math.PI / 2;
        A.override = t < 170 ? { clip: 'walkF', t: ((t - 40) / 60) % 1.79, fade: 0.2 } : { clip: 'greet', t: (t - 170) / 60 + 0.6, fade: 0.2 };
      } else if (t >= 200) {
        A.visible = t < 214; // vanishes in the dark
        this.rose.setEnabled(t >= 236);
        this.rose.position.set(lx + dir * 0.55, 0.02, -0.35);
        this.rose.rotation.y = 0.4 * dir;
      } else {
        A.override = { clip: 'idle', t: t / 60, fade: 0.2 };
      }
      dark = t < 200 ? dark : t < 236 ? 1 : 1 - seg(t, 260, 300) * 0.5;
      if (!reducedMotion) {
        const orbit = seg(t, 30, 200) * 0.9 - 0.45;
        camPos = new Vector3(lx + Math.sin(orbit) * 4.2, 1.7 - seg(t, 30, 200) * 0.3, -Math.cos(orbit) * 4.2);
        camTarget = new Vector3(lx, 0.7, 0);
      }
    } else if (model === 'empress') {
      // The stage rises like a throne; she sits, flicks her hand, a wall of sound rolls out; gold light floods in.
      const rise = seg(t, 20, 80) * 0.5;
      this.throne.setEnabled(true);
      this.throne.position.set(wx - dir * 0.15, rise, 0.25);
      this.throne.rotation.y = dir > 0 ? 0 : Math.PI;
      A.pos = new Vector3(wx, rise, 0.25);
      A.yaw = dir > 0 ? 0 : Math.PI;
      A.override = t < 85 ? { clip: 'idle', t: t / 60 } : t < 150 ? { clip: 'sitEnter', t: (t - 85) / 60 * 1.4, fade: 0.2 } : t < 200 ? { clip: 'sit', t: (t - 150) / 60 } : t < 230 ? { clip: 'blast', t: Math.min(0.41, (t - 200) / 60), fade: 0.08 } : { clip: 'sit', t: (t - 230) / 60, fade: 0.4 };
      if (t >= 150) A.pos = new Vector3(wx - dir * 0.14, rise + 0.02, 0.25);
      this.spot.position.set(wx, 6, -0.6);
      this.spot.direction.set(0, -1, 0.1);
      this.spot.intensity = 2.4 * seg(t, 10, 40);
      this.spot.diffuse.set(1, 0.85, 0.55);
      for (let i = 0; i < this.waves.length; i++) {
        const wt = (t - 205 - i * 7) / 45;
        const on = wt > 0 && wt < 1;
        const m = this.waves[i];
        m.setEnabled(on);
        if (on) {
          m.position.set(wx + dir * (0.4 + wt * Math.abs(lx - wx)), 1.0 + rise, 0);
          const s = 1 + wt * (reducedMotion ? 0.6 : 2.4);
          m.scaling.set(s, s, s);
        }
      }
      this.waveMat.alpha = t > 205 && t < 270 ? 0.75 * (1 - seg(t, 230, 270)) : 0;
      const flood = seg(t, 215, 250);
      dark = Math.max(0, dark - flood * 0.7);
      if (this.saved) for (const [lt, v] of this.saved) Color3.LerpToRef(v.d, new Color3(1, 0.8, 0.45), flood * 0.6, lt.diffuse);
      if (!reducedMotion) {
        const push = seg(t, 20, 150);
        camPos = new Vector3(wx + dir * (1.6 + push * 0.6), 1.3 + push * 0.4, -3.2 - push * 0.6);
        camTarget = new Vector3(wx + dir * 0.2, 1.0 + rise * 0.8, 0);
        if (t > 200) {
          const wide = seg(t, 200, 240);
          camPos = Vector3.Lerp(camPos, new Vector3((wx + lx) / 2, 1.8, -5.2), wide);
          camTarget = Vector3.Lerp(camTarget, new Vector3((wx + lx) / 2, 0.9, 0), wide);
        }
      }
    } else {
      // Generic: spotlight and a victory pose.
      this.spot.position.set(wx, 6, -0.8);
      this.spot.intensity = 2.4 * seg(t, 10, 40);
      A.override = { clip: 'victory', t: t / 60 };
    }

    if (this.saved) for (const [lt, v] of this.saved) lt.intensity = v.i * (1 - dark);
    if (t >= FINAL_NOTE_FRAMES) this.end();
    return { actors, camPos, camTarget, dark };
  }

  dispose(): void {
    this.end();
    this.root.dispose(false, true);
    this.spot.dispose();
    this.waveMat.dispose();
  }
}
