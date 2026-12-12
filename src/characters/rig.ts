import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3, type AbstractMesh } from '@babylonjs/core';
import { JOINTS, STANCE, toFull, type FullPose, type Joint } from '../animations/poses';
import type { FighterDef } from '../combat/types';

/**
 * PLACEHOLDER CHARACTER MODELS.
 *
 * Procedurally built, hierarchically rigged humanoids (joint transforms driven by
 * the pose system). They are original, legally clean stand-ins with distinct
 * silhouettes, faces, outfits and hair, so the game is fully playable today.
 * They are meant to be replaced by production skinned GLB models; see
 * docs/ASSET_REQUIREMENTS.md. The rest of the game only talks to the
 * FighterRig interface (root, setPose, dispose), so a GLB-backed rig can
 * replace this one without touching combat code.
 */

const D2R = Math.PI / 180;

export interface RigDims {
  thigh: number;
  shin: number;
  footH: number;
  uArm: number;
  fArm: number;
  shoulder: number; // half width
  hipW: number;
}

type ExtraJoint = 'neck' | 'handLead' | 'handRear';

export class FighterRig {
  readonly root: TransformNode;
  readonly joints: Record<Joint | ExtraJoint, TransformNode>;
  readonly meshes: AbstractMesh[] = [];
  readonly dims: RigDims;
  pose: FullPose = toFull(STANCE);
  private mats = new Map<string, StandardMaterial>();
  private scene: Scene;
  /** Meshes that glow (picked up by the glow layer). */
  readonly glowMeshes: Mesh[] = [];
  readonly def: FighterDef;
  costume: number;

  constructor(scene: Scene, def: FighterDef, costume: number, name: string) {
    this.scene = scene;
    this.def = def;
    this.costume = costume;
    const female = def.gender === 'female';
    this.dims = female
      ? { thigh: 0.44, shin: 0.43, footH: 0.07, uArm: 0.27, fArm: 0.25, shoulder: 0.18, hipW: 0.105 }
      : { thigh: 0.46, shin: 0.45, footH: 0.08, uArm: 0.29, fArm: 0.27, shoulder: 0.215, hipW: 0.1 };
    this.root = new TransformNode(name, scene);
    const j = (n: string, parent: TransformNode, pos: Vector3) => {
      const t = new TransformNode(`${name}_${n}`, scene);
      t.parent = parent;
      t.position = pos;
      return t;
    };
    const d = this.dims;
    const hips = j('hips', this.root, new Vector3(0, 0.95, 0));
    const spine = j('spine', hips, new Vector3(0, 0.08, 0));
    const chest = j('chest', spine, new Vector3(0, 0.22, 0));
    const neck = j('neck', chest, new Vector3(0, 0.3, 0));
    const head = j('head', neck, new Vector3(0, 0.08, 0));
    const uArmLead = j('uArmLead', chest, new Vector3(0, 0.25, -d.shoulder));
    const fArmLead = j('fArmLead', uArmLead, new Vector3(0, -d.uArm, 0));
    const handLead = j('handLead', fArmLead, new Vector3(0, -d.fArm, 0));
    const uArmRear = j('uArmRear', chest, new Vector3(0, 0.25, d.shoulder));
    const fArmRear = j('fArmRear', uArmRear, new Vector3(0, -d.uArm, 0));
    const handRear = j('handRear', fArmRear, new Vector3(0, -d.fArm, 0));
    const thighLead = j('thighLead', hips, new Vector3(0, -0.04, -d.hipW));
    const shinLead = j('shinLead', thighLead, new Vector3(0, -d.thigh, 0));
    const footLead = j('footLead', shinLead, new Vector3(0, -d.shin, 0));
    const thighRear = j('thighRear', hips, new Vector3(0, -0.04, d.hipW));
    const shinRear = j('shinRear', thighRear, new Vector3(0, -d.thigh, 0));
    const footRear = j('footRear', shinRear, new Vector3(0, -d.shin, 0));
    this.joints = { hips, spine, chest, neck, head, uArmLead, fArmLead, handLead, uArmRear, fArmRear, handRear, thighLead, shinLead, footLead, thighRear, shinRear, footRear };

    if (def.model === 'empress') this.buildEmpress(def.costumes[costume]?.colors ?? def.costumes[0].colors);
    else this.buildPhantom(def.costumes[costume]?.colors ?? def.costumes[0].colors);
    this.setPose(this.pose);
  }

  // ------------------------------------------------------------ materials

  private mat(key: string, hex: string, opts: { spec?: number; power?: number; emissive?: number } = {}): StandardMaterial {
    const id = `${key}_${hex}_${opts.spec ?? 0.2}_${opts.emissive ?? 0}`;
    let m = this.mats.get(id);
    if (!m) {
      m = new StandardMaterial(`${this.root.name}_${id}`, this.scene);
      const c = Color3.FromHexString(hex);
      m.diffuseColor = c;
      m.specularColor = new Color3(opts.spec ?? 0.2, opts.spec ?? 0.2, opts.spec ?? 0.2);
      m.specularPower = opts.power ?? 32;
      if (opts.emissive) m.emissiveColor = c.scale(opts.emissive);
      this.mats.set(id, m);
    }
    return m;
  }

  private add<T extends Mesh>(mesh: T, parent: TransformNode, mat: StandardMaterial, pos = Vector3.Zero(), rot?: Vector3, scale?: Vector3): T {
    mesh.parent = parent;
    mesh.position = pos;
    if (rot) mesh.rotation = rot;
    if (scale) mesh.scaling = scale;
    mesh.material = mat;
    mesh.isPickable = false;
    this.meshes.push(mesh);
    return mesh;
  }

  private limb(name: string, parent: TransformNode, len: number, r: number, mat: StandardMaterial, rTop?: number) {
    if (rTop !== undefined) {
      const c = MeshBuilder.CreateCylinder(name, { height: len, diameterTop: rTop * 2, diameterBottom: r * 2, tessellation: 14 }, this.scene);
      this.add(c, parent, mat, new Vector3(0, -len / 2, 0));
      const cap = MeshBuilder.CreateSphere(name + 'j', { diameter: rTop * 2, segments: 10 }, this.scene);
      this.add(cap, parent, mat);
      return c;
    }
    const m = MeshBuilder.CreateCapsule(name, { height: len + r * 2, radius: r, tessellation: 14, subdivisions: 1 }, this.scene);
    return this.add(m, parent, mat, new Vector3(0, -len / 2, 0));
  }

  private face(skinHex: string, female: boolean, extras: { beard?: string; lips?: string; brow?: string }) {
    const J = this.joints;
    const skin = this.mat('skin', skinHex, { spec: 0.25, power: 24 });
    const dark = this.mat('eye', '#101010', { spec: 0.8, power: 128 });
    const white = this.mat('eyeW', '#EDEDED', { spec: 0.3 });
    const neck = this.add(MeshBuilder.CreateCylinder('neck', { height: 0.14, diameter: female ? 0.1 : 0.13, tessellation: 12 }, this.scene), J.neck, skin, new Vector3(0, 0, 0));
    void neck;
    const head = this.add(MeshBuilder.CreateSphere('head', { diameter: 0.24, segments: 20 }, this.scene), J.head, skin, new Vector3(0.0, 0.1, 0), undefined, new Vector3(1.0, female ? 1.13 : 1.12, female ? 0.88 : 0.92));
    void head;
    // Jaw
    this.add(MeshBuilder.CreateSphere('jaw', { diameter: 0.18, segments: 14 }, this.scene), J.head, skin, new Vector3(0.025, 0.03, 0), undefined, new Vector3(1.0, 0.75, female ? 0.82 : 0.95));
    for (const side of [-1, 1]) {
      this.add(MeshBuilder.CreateSphere('eyeW', { diameter: 0.034, segments: 8 }, this.scene), J.head, white, new Vector3(0.1, 0.125, side * 0.042), undefined, new Vector3(0.5, 0.7, 1));
      this.add(MeshBuilder.CreateSphere('eye', { diameter: 0.02, segments: 8 }, this.scene), J.head, dark, new Vector3(0.112, 0.125, side * 0.042));
      this.add(MeshBuilder.CreateBox('brow', { width: 0.02, height: 0.01, depth: 0.05 }, this.scene), J.head, this.mat('brow', extras.brow ?? '#1a1010'), new Vector3(0.112, 0.152, side * 0.044), new Vector3(side * (female ? 0.15 : 0.05), 0, 0));
      this.add(MeshBuilder.CreateSphere('ear', { diameter: 0.05, segments: 8 }, this.scene), J.head, skin, new Vector3(0.0, 0.11, side * 0.108), undefined, new Vector3(0.6, 1, 0.4));
    }
    this.add(MeshBuilder.CreateBox('nose', { width: 0.04, height: 0.05, depth: 0.03 }, this.scene), J.head, skin, new Vector3(0.122, 0.095, 0), new Vector3(0, 0, -0.25));
    this.add(MeshBuilder.CreateBox('mouth', { width: 0.01, height: 0.012, depth: 0.05 }, this.scene), J.head, this.mat('lips', extras.lips ?? '#5a2a24'), new Vector3(0.115, 0.045, 0));
    if (extras.beard) {
      this.add(MeshBuilder.CreateBox('goatee', { width: 0.03, height: 0.05, depth: 0.04 }, this.scene), J.head, this.mat('beard', extras.beard), new Vector3(0.1, 0.0, 0));
      this.add(MeshBuilder.CreateBox('mustache', { width: 0.015, height: 0.01, depth: 0.07 }, this.scene), J.head, this.mat('beard', extras.beard), new Vector3(0.118, 0.065, 0));
    }
  }

  // ------------------------------------------------------------ The Phantom

  private buildPhantom(c: Record<string, string>) {
    const J = this.joints;
    const d = this.dims;
    const jacket = this.mat('jacket', c.jacket, { spec: 0.35, power: 48 });
    const shirt = this.mat('shirt', c.shirt, { spec: 0.4 });
    const pants = this.mat('pants', c.pants, { spec: 0.25 });
    const skin = this.mat('skin', c.skin, { spec: 0.25, power: 24 });
    const accent = this.mat('accent', c.accent, { spec: 1, power: 96 });
    const glove = this.mat('glove', c.glove, { spec: 0.8, power: 64, emissive: 0.25 });
    const shoe = this.mat('shoe', c.shoe, { spec: 1, power: 128 });
    const hat = this.mat('hat', c.hat, { spec: 0.4 });

    // Torso + pelvis
    this.add(MeshBuilder.CreateCapsule('torso', { height: 0.62, radius: 0.17, tessellation: 16 }, this.scene), J.spine, jacket, new Vector3(0, 0.22, 0), undefined, new Vector3(0.78, 1, 1.32));
    this.add(MeshBuilder.CreateBox('shirtPanel', { width: 0.04, height: 0.36, depth: 0.12 }, this.scene), J.chest, shirt, new Vector3(0.125, 0.05, 0));
    this.add(MeshBuilder.CreateTorus('chain', { diameter: 0.2, thickness: 0.012, tessellation: 20 }, this.scene), J.chest, accent, new Vector3(0.04, 0.24, 0), new Vector3(0, 0, -0.5));
    this.add(MeshBuilder.CreateSphere('pelvis', { diameter: 0.34, segments: 12 }, this.scene), J.hips, pants, new Vector3(0, -0.02, 0), undefined, new Vector3(0.72, 0.6, 0.95));
    // Coat tails (long showman jacket)
    this.add(MeshBuilder.CreateCylinder('coatTail', { height: 0.42, diameterTop: 0.36, diameterBottom: 0.46, tessellation: 16 }, this.scene), J.hips, jacket, new Vector3(-0.02, -0.17, 0), undefined, new Vector3(0.82, 1, 1.15));
    this.add(MeshBuilder.CreateTorus('belt', { diameter: 0.31, thickness: 0.03, tessellation: 20 }, this.scene), J.hips, accent, new Vector3(0, 0.05, 0), undefined, new Vector3(0.82, 1, 1.12));
    // Arms (sleeves) + hands
    for (const side of ['Lead', 'Rear'] as const) {
      this.limb('uArm' + side, J[`uArm${side}`], d.uArm, 0.062, jacket);
      this.limb('fArm' + side, J[`fArm${side}`], d.fArm, 0.052, jacket);
      this.add(MeshBuilder.CreateCylinder('cuff' + side, { height: 0.03, diameter: 0.11 }, this.scene), J[`fArm${side}`], accent, new Vector3(0, -d.fArm + 0.04, 0));
      const handMat = side === 'Lead' ? glove : skin;
      this.add(MeshBuilder.CreateSphere('hand' + side, { diameter: 0.1, segments: 10 }, this.scene), J[`hand${side}`], handMat, new Vector3(0, -0.03, 0), undefined, new Vector3(1, 1.1, 0.8));
      if (side === 'Lead') this.glowMeshes.push(this.meshes[this.meshes.length - 1] as Mesh);
      // Legs
      this.limb('thigh' + side, J[`thigh${side}`], d.thigh, 0.075, pants, 0.085);
      this.limb('shin' + side, J[`shin${side}`], d.shin, 0.058, pants, 0.068);
      this.add(MeshBuilder.CreateBox('shoe' + side, { width: 0.26, height: 0.08, depth: 0.1 }, this.scene), J[`foot${side}`], shoe, new Vector3(0.06, -0.04, 0));
      this.add(MeshBuilder.CreateBox('sock' + side, { width: 0.09, height: 0.03, depth: 0.09 }, this.scene), J[`foot${side}`], this.mat('sock', '#F5F5F7', { emissive: 0.3 }), new Vector3(0, 0.0, 0));
    }
    this.face(c.skin, false, { beard: c.hair, brow: c.hair });
    // Fedora
    const H = J.head;
    this.add(MeshBuilder.CreateCylinder('hatBrim', { height: 0.018, diameter: 0.42, tessellation: 28 }, this.scene), H, hat, new Vector3(0.01, 0.215, 0), new Vector3(0, 0, -0.12));
    this.add(MeshBuilder.CreateCylinder('hatCrown', { height: 0.15, diameterTop: 0.2, diameterBottom: 0.25, tessellation: 24 }, this.scene), H, hat, new Vector3(0, 0.29, 0), new Vector3(0, 0, -0.12), new Vector3(1.1, 1, 0.95));
    this.add(MeshBuilder.CreateCylinder('hatBand', { height: 0.035, diameter: 0.255, tessellation: 24 }, this.scene), H, this.mat('band', '#C8102E', { emissive: 0.15 }), new Vector3(0.003, 0.24, 0), new Vector3(0, 0, -0.12), new Vector3(1.1, 1, 0.95));
    // Hair at the back of the neck
    this.add(MeshBuilder.CreateSphere('hairBack', { diameter: 0.2, segments: 10 }, this.scene), H, this.mat('hair', c.hair), new Vector3(-0.05, 0.12, 0), undefined, new Vector3(0.6, 0.8, 1.0));
  }

  // ------------------------------------------------------------ The Empress

  private buildEmpress(c: Record<string, string>) {
    const J = this.joints;
    const d = this.dims;
    const top = this.mat('top', c.top, { spec: 0.6, power: 64 });
    const pants = this.mat('pants', c.pants, { spec: 0.5, power: 64 });
    const skin = this.mat('skin', c.skin, { spec: 0.3, power: 24 });
    const accent = this.mat('accent', c.accent, { spec: 1, power: 96, emissive: 0.15 });
    const coat = this.mat('coat', c.coat, { spec: 0.3 });
    const boot = this.mat('boot', c.boot, { spec: 1, power: 128 });
    const crown = this.mat('crown', c.crown, { spec: 1, power: 128, emissive: 0.35 });
    const hair = this.mat('hair', c.hair, { spec: 0.35, power: 32 });
    const glove = this.mat('glove', c.glove, { spec: 0.7, power: 64 });

    // Torso: corset-style top, narrower waist
    this.add(MeshBuilder.CreateCapsule('torso', { height: 0.56, radius: 0.15, tessellation: 16 }, this.scene), J.spine, top, new Vector3(0, 0.22, 0), undefined, new Vector3(0.78, 1, 1.18));
    this.add(MeshBuilder.CreateSphere('bust', { diameter: 0.24, segments: 12 }, this.scene), J.chest, top, new Vector3(0.05, 0.1, 0), undefined, new Vector3(0.62, 0.55, 1.1));
    this.add(MeshBuilder.CreateTorus('beltE', { diameter: 0.27, thickness: 0.035, tessellation: 20 }, this.scene), J.spine, accent, new Vector3(0, 0.02, 0), undefined, new Vector3(0.85, 1, 1.1));
    this.add(MeshBuilder.CreateSphere('pelvis', { diameter: 0.36, segments: 12 }, this.scene), J.hips, pants, new Vector3(0, -0.02, 0), undefined, new Vector3(0.7, 0.62, 1.0));
    // Gold shoulder pieces
    for (const z of [-1, 1]) this.add(MeshBuilder.CreateSphere('pauldron', { diameter: 0.15, segments: 12 }, this.scene), J.chest, accent, new Vector3(0, 0.25, z * d.shoulder), undefined, new Vector3(1, 0.6, 1));
    // Cape behind the shoulders
    this.add(MeshBuilder.CreateBox('cape', { width: 0.025, height: 0.8, depth: 0.3 }, this.scene), J.chest, coat, new Vector3(-0.16, -0.12, 0), new Vector3(0, 0, -0.12));
    for (const side of ['Lead', 'Rear'] as const) {
      this.limb('uArm' + side, J[`uArm${side}`], d.uArm, 0.048, skin);
      this.limb('fArm' + side, J[`fArm${side}`], d.fArm, 0.044, glove);
      this.add(MeshBuilder.CreateTorus('bangle' + side, { diameter: 0.1, thickness: 0.018, tessellation: 16 }, this.scene), J[`fArm${side}`], accent, new Vector3(0, -0.02, 0));
      this.add(MeshBuilder.CreateSphere('hand' + side, { diameter: 0.088, segments: 10 }, this.scene), J[`hand${side}`], glove, new Vector3(0, -0.03, 0), undefined, new Vector3(1, 1.1, 0.8));
      this.limb('thigh' + side, J[`thigh${side}`], d.thigh, 0.07, pants, 0.088);
      this.limb('shin' + side, J[`shin${side}`], d.shin, 0.05, boot, 0.062);
      this.add(MeshBuilder.CreateBox('boot' + side, { width: 0.23, height: 0.075, depth: 0.09 }, this.scene), J[`foot${side}`], boot, new Vector3(0.05, -0.035, 0));
      this.add(MeshBuilder.CreateBox('heel' + side, { width: 0.03, height: 0.06, depth: 0.03 }, this.scene), J[`foot${side}`], accent, new Vector3(-0.05, -0.06, 0));
    }
    this.face(c.skin, true, { lips: '#8a1c2a', brow: c.hair });
    const H = J.head;
    // Voluminous hair + long braid
    this.add(MeshBuilder.CreateSphere('hairTop', { diameter: 0.29, segments: 16 }, this.scene), H, hair, new Vector3(-0.035, 0.15, 0), undefined, new Vector3(1.0, 1.02, 1.02));
    this.add(MeshBuilder.CreateSphere('hairBack', { diameter: 0.3, segments: 14 }, this.scene), H, hair, new Vector3(-0.09, 0.05, 0), undefined, new Vector3(0.8, 1.15, 1.05));
    let parent: TransformNode = H;
    for (let i = 0; i < 4; i++) {
      const seg = new TransformNode(`braid${i}`, this.scene);
      seg.parent = parent;
      seg.position = i === 0 ? new Vector3(-0.15, 0.0, 0) : new Vector3(0, -0.13, 0);
      seg.rotation = new Vector3(0, 0, i === 0 ? 0.35 : 0.08);
      this.add(MeshBuilder.CreateSphere('braid', { diameter: 0.085 - i * 0.01, segments: 8 }, this.scene), seg, hair, new Vector3(0, -0.06, 0), undefined, new Vector3(1, 1.5, 1));
      if (i === 1) this.add(MeshBuilder.CreateTorus('braidRing', { diameter: 0.07, thickness: 0.012, tessellation: 12 }, this.scene), seg, accent, new Vector3(0, -0.01, 0));
      parent = seg;
    }
    // Crown
    this.add(MeshBuilder.CreateTorus('crownBand', { diameter: 0.22, thickness: 0.022, tessellation: 28 }, this.scene), H, crown, new Vector3(-0.01, 0.255, 0), new Vector3(0, 0, -0.15));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const spike = this.add(MeshBuilder.CreateCylinder('crownSpike', { height: 0.07, diameterTop: 0, diameterBottom: 0.03, tessellation: 6 }, this.scene), H, crown,
        new Vector3(-0.01 + Math.cos(a) * 0.11, 0.29 + Math.cos(a) * 0.015, Math.sin(a) * 0.11), new Vector3(0, 0, -0.15));
      this.glowMeshes.push(spike);
    }
    this.add(MeshBuilder.CreateSphere('crownGem', { diameter: 0.035, segments: 8 }, this.scene), H, this.mat('gem', '#FF3030', { spec: 1, power: 128, emissive: 0.8 }), new Vector3(0.1, 0.27, 0));
    // Earrings
    for (const z of [-1, 1]) this.add(MeshBuilder.CreateTorus('earring', { diameter: 0.035, thickness: 0.006, tessellation: 12 }, this.scene), H, accent, new Vector3(0.0, 0.06, z * 0.11), new Vector3(Math.PI / 2, 0, 0));
  }

  // ------------------------------------------------------------ posing

  /** Apply a pose; if grounded, place the hips so the lowest foot touches the floor. */
  setPose(p: FullPose): void {
    this.pose = p;
    for (const j of JOINTS) {
      const r = p.rot[j];
      const n = this.joints[j];
      n.rotation.set(r[0] * D2R, r[1] * D2R, r[2] * D2R);
    }
    const hips = this.joints.hips;
    hips.rotation.y += p.spin * D2R;
    const d = this.dims;
    const lying = Math.abs(p.rot.hips[2]) > 45;
    if (lying) hips.position.y = p.lift;
    else if (p.grounded) hips.position.y = Math.max(this.legReach('Lead'), this.legReach('Rear')) + d.footH + p.lift;
    else hips.position.y = (d.thigh + d.shin + d.footH) * 0.97 + p.lift;
  }

  /** Vertical reach of a leg from the hip joint given its current (sagittal) angles. */
  private legReach(side: 'Lead' | 'Rear'): number {
    const p = this.pose.rot;
    const hipsZ = p.hips[2] * D2R;
    const a1 = hipsZ + p[`thigh${side}`][2] * D2R;
    const a2 = a1 + p[`shin${side}`][2] * D2R;
    // Hip yaw (Y) foreshortens nothing vertically, so 2D is enough.
    return this.dims.thigh * Math.cos(a1) + this.dims.shin * Math.cos(a2);
  }

  setVisible(v: boolean): void {
    for (const m of this.meshes) m.isVisible = v;
  }

  dispose(): void {
    this.root.dispose(false, true);
    for (const m of this.mats.values()) m.dispose();
  }
}
