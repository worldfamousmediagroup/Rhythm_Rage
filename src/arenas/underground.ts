import {
  Color3, Color4, DirectionalLight, HemisphericLight, Mesh, MeshBuilder, MirrorTexture, ParticleSystem, Plane, PointLight, Scene,
  StandardMaterial, TransformNode, Vector3, InstancedMesh, ShadowGenerator,
} from '@babylonjs/core';
import { brickTexture, floorTexture, neonSignTexture, radialTexture, smokeTexture } from '../effects/textures';
import type { GraphicsQuality } from '../settings/settings';

/**
 * ARENA 1: THE UNDERGROUND — luxury underground nightclub.
 * Built entirely from procedural geometry/textures (original, no external assets).
 * Crowd and props are pure decoration: they never touch the combat simulation.
 */
/** A fighter's home-stage reaction (e.g. Rage Mode): colour and strength 0..1. */
export interface ArenaSurge {
  color: [number, number, number];
  strength: number;
}

export interface Arena {
  id: string;
  root: TransformNode;
  shadow: ShadowGenerator | null;
  mirror: MirrorTexture | null;
  glow: Mesh[];
  /** Per render frame. beat: 0..1 phase within the beat; hype: 0..1 crowd excitement. */
  update(timeSec: number, beat: number, hype: number, surge?: ArenaSurge): void;
  setRenderList(meshes: Mesh[]): void;
  dispose(): void;
}

export function buildUnderground(scene: Scene, quality: GraphicsQuality): Arena {
  const root = new TransformNode('underground', scene);
  const glow: Mesh[] = [];
  const mats: StandardMaterial[] = [];
  const mat = (name: string, diffuse: string, emissive?: string, spec = 0.1) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(diffuse);
    m.specularColor = new Color3(spec, spec, spec);
    if (emissive) m.emissiveColor = Color3.FromHexString(emissive);
    mats.push(m);
    return m;
  };
  const place = <T extends Mesh>(m: T, pos: Vector3, material: StandardMaterial, parent: TransformNode = root): T => {
    m.position = pos;
    m.material = material;
    m.parent = parent;
    m.isPickable = false;
    return m;
  };

  scene.clearColor = new Color4(0.02, 0.015, 0.03, 1);
  scene.ambientColor = new Color3(0.15, 0.12, 0.18);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.028;
  scene.fogColor = new Color3(0.05, 0.02, 0.07);

  // Lights
  const hemi = new HemisphericLight('ugHemi', new Vector3(0, 1, -0.3), scene);
  hemi.intensity = 0.45;
  hemi.diffuse = new Color3(0.75, 0.65, 0.95);
  hemi.groundColor = new Color3(0.2, 0.05, 0.1);
  const key = new DirectionalLight('ugKey', new Vector3(0.35, -1, 0.55), scene);
  key.position = new Vector3(-4, 10, -6);
  key.intensity = 1.05;
  key.diffuse = new Color3(1, 0.93, 0.9);
  const red = new PointLight('ugRed', new Vector3(-5, 3.5, 1.5), scene);
  red.diffuse = Color3.FromHexString('#FF3030');
  red.intensity = 0.9;
  red.range = 14;
  const purple = new PointLight('ugPurple', new Vector3(5, 3.5, 1.5), scene);
  purple.diffuse = Color3.FromHexString('#9b30ff');
  purple.intensity = 0.9;
  purple.range = 14;
  const rim = new PointLight('ugRim', new Vector3(0, 4, 4), scene);
  rim.diffuse = new Color3(0.9, 0.8, 1);
  rim.intensity = 0.6;
  rim.range = 10;

  let shadow: ShadowGenerator | null = null;
  if (quality !== 'low') {
    shadow = new ShadowGenerator(quality === 'ultra' ? 2048 : 1024, key);
    shadow.useBlurExponentialShadowMap = quality !== 'medium';
    shadow.usePercentageCloserFiltering = quality === 'medium';
    shadow.blurKernel = 16;
    shadow.darkness = 0.35;
  }

  // Floor
  const floor = place(MeshBuilder.CreateGround('ugFloor', { width: 30, height: 16 }, scene), new Vector3(0, 0, 3), mat('ugFloorMat', '#ffffff', undefined, 0.6));
  const fm = floor.material as StandardMaterial;
  const ft = floorTexture(scene);
  ft.uScale = 6;
  ft.vScale = 3.2;
  fm.diffuseTexture = ft;
  fm.specularPower = 128;
  floor.receiveShadows = true;
  let mirror: MirrorTexture | null = null;
  if (quality === 'high' || quality === 'ultra') {
    mirror = new MirrorTexture('ugMirror', quality === 'ultra' ? 1024 : 512, scene, true);
    mirror.mirrorPlane = new Plane(0, -1, 0, 0);
    mirror.level = 0.28;
    fm.reflectionTexture = mirror;
  }
  // Stage edge neon strips on the floor marking the fighting area
  for (const x of [-6.6, 6.6]) {
    const strip = place(MeshBuilder.CreateBox('ugEdge', { width: 0.06, height: 0.02, depth: 3.5 }, scene), new Vector3(x, 0.01, 0), mat('ugEdgeMat' + x, '#000000', '#FF3030'));
    glow.push(strip);
  }
  const front = place(MeshBuilder.CreateBox('ugFront', { width: 13.2, height: 0.015, depth: 0.04 }, scene), new Vector3(0, 0.01, -1.6), mat('ugFrontMat', '#000000', '#7a1030'));
  glow.push(front);

  // Back wall
  const wall = place(MeshBuilder.CreatePlane('ugWall', { width: 34, height: 10 }, scene), new Vector3(0, 5, 7.5), mat('ugWallMat', '#ffffff'));
  const bt = brickTexture(scene);
  bt.uScale = 8;
  bt.vScale = 4;
  (wall.material as StandardMaterial).diffuseTexture = bt;
  // Side walls
  for (const x of [-15, 15]) {
    const sw = place(MeshBuilder.CreatePlane('ugSide', { width: 16, height: 10 }, scene), new Vector3(x, 5, 1), wall.material as StandardMaterial);
    sw.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
  }
  // Ceiling
  const ceil = place(MeshBuilder.CreatePlane('ugCeil', { width: 34, height: 16 }, scene), new Vector3(0, 7.5, 1), mat('ugCeilMat', '#060508'));
  ceil.rotation.x = -Math.PI / 2;

  // Neon sign
  const sign = place(MeshBuilder.CreatePlane('ugSign', { width: 6, height: 1.5 }, scene), new Vector3(0, 3.35, 7.4), mat('ugSignMat', '#000000', '#a8a8a8'));
  const sm = sign.material as StandardMaterial;
  sm.emissiveTexture = neonSignTexture(scene, 'THE UNDERGROUND', 'LIVE  •  AFTER HOURS  •  NO CAMERAS');
  sm.opacityTexture = sm.emissiveTexture;
  sm.disableLighting = true;
  glow.push(sign);

  // Neon tubes on the wall
  const neonRed = mat('ugNeonRed', '#000000', '#FF3030');
  const neonPurple = mat('ugNeonPurple', '#000000', '#a040ff');
  for (let i = 0; i < 6; i++) {
    const x = -13 + i * 5.2;
    const tube = place(MeshBuilder.CreateCylinder('ugTube', { height: 3.2, diameter: 0.07 }, scene), new Vector3(x, 4.6, 7.35), i % 2 ? neonRed : neonPurple);
    tube.rotation.z = i % 2 ? 0.5 : -0.5;
    glow.push(tube);
  }
  const hz = place(MeshBuilder.CreateCylinder('ugTubeH', { height: 30, diameter: 0.06 }, scene), new Vector3(0, 6.6, 7.35), neonRed);
  hz.rotation.z = Math.PI / 2;
  glow.push(hz);

  // DJ booth
  const booth = new TransformNode('ugBooth', scene);
  booth.parent = root;
  booth.position = new Vector3(0, 0, 5.4);
  place(MeshBuilder.CreateBox('ugBoothBody', { width: 4.2, height: 1.15, depth: 1.2 }, scene), new Vector3(0, 0.575, 0), mat('ugBoothMat', '#121218', undefined, 0.5), booth);
  const boothStrip = place(MeshBuilder.CreateBox('ugBoothStrip', { width: 4.25, height: 0.08, depth: 0.02 }, scene), new Vector3(0, 0.9, -0.61), mat('ugBoothStripMat', '#000000', '#FF3030'), booth);
  glow.push(boothStrip);
  for (let i = 0; i < 5; i++) {
    const bar = place(MeshBuilder.CreateBox('ugBoothBar', { width: 0.12, height: 0.12 + i * 0.07, depth: 0.02 }, scene), new Vector3(-0.5 + i * 0.25, 0.2 + i * 0.035, -0.61), mat('ugBoothBarMat' + i, '#000000', i === 4 ? '#FF3030' : '#6a2a8a'), booth);
    glow.push(bar);
  }
  const vinyl = mat('ugVinyl', '#050505', undefined, 0.9);
  const platters: Mesh[] = [];
  for (const x of [-1.2, 1.2]) {
    place(MeshBuilder.CreateBox('ugDeck', { width: 0.9, height: 0.08, depth: 0.7 }, scene), new Vector3(x, 1.19, 0), mat('ugDeckMat' + x, '#2a2a33', undefined, 0.6), booth);
    platters.push(place(MeshBuilder.CreateCylinder('ugPlatter', { height: 0.02, diameter: 0.55, tessellation: 24 }, scene), new Vector3(x, 1.24, 0), vinyl, booth));
  }
  place(MeshBuilder.CreateBox('ugMixer', { width: 0.6, height: 0.1, depth: 0.55 }, scene), new Vector3(0, 1.2, 0), mat('ugMixerMat', '#1b1b22', '#220508', 0.8), booth);
  // DJ silhouette
  const djMat = mat('ugDJ', '#0a0a0e', undefined, 0.2);
  const dj = new TransformNode('ugDJNode', scene);
  dj.parent = booth;
  dj.position = new Vector3(0, 1.1, 0.5);
  place(MeshBuilder.CreateCapsule('ugDJBody', { height: 0.9, radius: 0.22 }, scene), new Vector3(0, 0.45, 0), djMat, dj).scaling = new Vector3(1, 1, 1.4);
  place(MeshBuilder.CreateSphere('ugDJHead', { diameter: 0.26 }, scene), new Vector3(0, 1.05, 0), djMat, dj);
  const phones = place(MeshBuilder.CreateTorus('ugDJPhones', { diameter: 0.3, thickness: 0.03 }, scene), new Vector3(0, 1.1, 0), mat('ugPhones', '#000', '#FF3030'), dj);
  phones.rotation.x = Math.PI / 2;
  phones.rotation.z = Math.PI / 2;
  glow.push(phones);

  // Speaker stacks
  const spkMat = mat('ugSpk', '#0e0e12', undefined, 0.3);
  const coneMat = mat('ugCone', '#1d1d24', undefined, 0.8);
  const cones: Mesh[] = [];
  for (const x of [-8.5, 8.5]) {
    for (let k = 0; k < 2; k++) {
      const y = 0.9 + k * 1.8;
      place(MeshBuilder.CreateBox('ugSpkBox', { width: 1.6, height: 1.75, depth: 1.2 }, scene), new Vector3(x, y, 4.2), spkMat);
      const cone = place(MeshBuilder.CreateCylinder('ugSpkCone', { height: 0.1, diameterTop: 0.9, diameterBottom: 0.5, tessellation: 24 }, scene), new Vector3(x, y, 3.58), coneMat);
      cone.rotation.x = -Math.PI / 2;
      cones.push(cone);
      const ring = place(MeshBuilder.CreateTorus('ugSpkRing', { diameter: 0.95, thickness: 0.03, tessellation: 24 }, scene), new Vector3(x, y, 3.56), neonRed);
      ring.rotation.x = Math.PI / 2;
      glow.push(ring);
    }
  }

  // Pillars with neon edges
  for (const x of [-11.5, 11.5]) {
    place(MeshBuilder.CreateBox('ugPillar', { width: 0.8, height: 7.5, depth: 0.8 }, scene), new Vector3(x, 3.75, 2.5), mat('ugPillarMat' + x, '#141218', undefined, 0.4));
    const strip = place(MeshBuilder.CreateBox('ugPillarStrip', { width: 0.05, height: 7.4, depth: 0.05 }, scene), new Vector3(x + (x < 0 ? 0.42 : -0.42), 3.75, 2.1), x < 0 ? neonRed : neonPurple);
    glow.push(strip);
  }

  // Overhead truss + moving light beams
  const trussMat = mat('ugTruss', '#3a3a44', undefined, 0.8);
  const truss = place(MeshBuilder.CreateBox('ugTruss', { width: 24, height: 0.25, depth: 0.25 }, scene), new Vector3(0, 6.4, 1.5), trussMat);
  void truss;
  const beamMat = new StandardMaterial('ugBeamMat', scene);
  beamMat.emissiveColor = new Color3(1, 0.2, 0.25);
  beamMat.diffuseColor = Color3.Black();
  beamMat.alpha = 0.06;
  beamMat.disableLighting = true;
  beamMat.backFaceCulling = false;
  mats.push(beamMat);
  const beamMat2 = beamMat.clone('ugBeamMat2');
  beamMat2.emissiveColor = new Color3(0.6, 0.25, 1);
  mats.push(beamMat2);
  const beams: TransformNode[] = [];
  for (let i = 0; i < 6; i++) {
    const pivot = new TransformNode('ugBeamPivot', scene);
    pivot.parent = root;
    pivot.position = new Vector3(-10 + i * 4, 6.3, 1.5);
    const cone = place(MeshBuilder.CreateCylinder('ugBeam', { height: 7, diameterTop: 0.15, diameterBottom: 2.2, tessellation: 18, cap: Mesh.NO_CAP }, scene), new Vector3(0, -3.5, 0), i % 2 ? beamMat : beamMat2, pivot);
    void cone;
    place(MeshBuilder.CreateCylinder('ugFixture', { height: 0.3, diameter: 0.3 }, scene), Vector3.Zero(), mat('ugFix' + i, '#222', i % 2 ? '#ff4040' : '#a050ff'), pivot);
    beams.push(pivot);
  }

  // Crowd: instanced silhouettes behind barriers on both sides of the booth.
  const crowdMat = mat('ugCrowd', '#09080c', undefined, 0.25);
  crowdMat.emissiveColor = new Color3(0.03, 0.01, 0.04);
  const body = MeshBuilder.CreateCapsule('ugCrowdBody', { height: 1.3, radius: 0.2, tessellation: 8 }, scene);
  const headM = MeshBuilder.CreateSphere('ugCrowdHead', { diameter: 0.25, segments: 6 }, scene);
  headM.position.y = 0.82;
  const person = Mesh.MergeMeshes([body, headM], true)!;
  person.material = crowdMat;
  person.parent = root;
  person.isVisible = false;
  person.isPickable = false;
  const crowd: { m: InstancedMesh; baseY: number; phase: number; arms: number }[] = [];
  const density = quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 26; i++) {
      if (rnd() > density) continue;
      const x = -13 + i * 1.04 + (rnd() - 0.5) * 0.4;
      if (Math.abs(x) < 2.6 && row < 2) continue; // gap for the DJ booth
      const z = 3.2 + row * 0.9 + (rnd() - 0.5) * 0.3;
      const inst = person.createInstance('ugFan');
      inst.parent = root;
      const s = 0.9 + rnd() * 0.25;
      inst.scaling = new Vector3(s, s, s);
      inst.position = new Vector3(x, 0.65 * s + row * 0.18, z);
      crowd.push({ m: inst, baseY: inst.position.y, phase: rnd() * Math.PI * 2, arms: rnd() });
    }
  }
  // Barrier rail
  const rail = place(MeshBuilder.CreateBox('ugRail', { width: 26, height: 0.06, depth: 0.06 }, scene), new Vector3(0, 1.0, 2.7), mat('ugRailMat', '#C5C8D0', undefined, 1));
  void rail;
  for (let i = 0; i < 14; i++) place(MeshBuilder.CreateBox('ugPost', { width: 0.05, height: 1, depth: 0.05 }, scene), new Vector3(-13 + i * 2, 0.5, 2.7), rail.material as StandardMaterial);

  // Smoke + floating particles
  const particles: ParticleSystem[] = [];
  if (quality !== 'low') {
    const smoke = new ParticleSystem('ugSmoke', quality === 'ultra' ? 140 : 80, scene);
    smoke.particleTexture = smokeTexture(scene);
    smoke.emitter = new Vector3(0, 0.2, 2.5);
    smoke.minEmitBox = new Vector3(-12, 0, -3);
    smoke.maxEmitBox = new Vector3(12, 0.6, 4);
    smoke.color1 = new Color4(0.5, 0.25, 0.6, 0.18);
    smoke.color2 = new Color4(0.6, 0.15, 0.2, 0.14);
    smoke.colorDead = new Color4(0, 0, 0, 0);
    smoke.minSize = 2.5;
    smoke.maxSize = 5;
    smoke.minLifeTime = 6;
    smoke.maxLifeTime = 10;
    smoke.emitRate = quality === 'ultra' ? 14 : 8;
    smoke.direction1 = new Vector3(-0.2, 0.05, 0);
    smoke.direction2 = new Vector3(0.2, 0.15, 0.1);
    smoke.minEmitPower = 0.1;
    smoke.maxEmitPower = 0.3;
    smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    smoke.preWarmCycles = 300;
    smoke.start();
    particles.push(smoke);
  }
  const motes = new ParticleSystem('ugMotes', quality === 'low' ? 60 : 200, scene);
  motes.particleTexture = radialTexture(scene, 'moteTex');
  motes.emitter = new Vector3(0, 3, 2);
  motes.minEmitBox = new Vector3(-12, -3, -3);
  motes.maxEmitBox = new Vector3(12, 3, 5);
  motes.color1 = new Color4(1, 0.3, 0.3, 0.8);
  motes.color2 = new Color4(0.8, 0.8, 1, 0.6);
  motes.colorDead = new Color4(0, 0, 0, 0);
  motes.minSize = 0.02;
  motes.maxSize = 0.06;
  motes.minLifeTime = 4;
  motes.maxLifeTime = 8;
  motes.emitRate = quality === 'low' ? 8 : 25;
  motes.gravity = new Vector3(0, 0.02, 0);
  motes.direction1 = new Vector3(-0.1, 0.05, -0.05);
  motes.direction2 = new Vector3(0.1, 0.15, 0.05);
  motes.blendMode = ParticleSystem.BLENDMODE_ADD;
  motes.preWarmCycles = 200;
  motes.start();
  particles.push(motes);

  // Everything static casts no shadow except the booth; fighters are added by the renderer.
  if (shadow) {
    floor.receiveShadows = true;
  }
  if (mirror) {
    mirror.renderList = [];
  }

  const arena: Arena = {
    id: 'underground',
    root,
    shadow,
    mirror,
    glow,
    update(t, beat, hype) {
      const pulse = Math.pow(1 - beat, 3); // spikes on the beat
      red.intensity = 0.6 + pulse * 0.7 + hype * 0.4;
      purple.intensity = 0.6 + (1 - pulse) * 0.3 + hype * 0.4;
      for (const c of cones) {
        const s = 1 + pulse * 0.12;
        c.scaling.set(s, 1, s);
      }
      for (const p of platters) p.rotation.y = t * 3.5;
      dj.position.y = 1.1 + pulse * 0.05;
      dj.rotation.y = Math.sin(t * 1.3) * 0.3;
      beams.forEach((b, i) => {
        b.rotation.z = Math.sin(t * 0.7 + i) * 0.5;
        b.rotation.x = Math.cos(t * 0.5 + i * 2) * 0.25;
      });
      beamMat.alpha = 0.04 + pulse * 0.05 + hype * 0.04;
      beamMat2.alpha = 0.04 + (1 - pulse) * 0.03 + hype * 0.04;
      for (const c of crowd) {
        const bounce = Math.max(0, Math.sin((t * Math.PI * 2 * 96) / 60 + c.phase)) * (0.04 + hype * 0.14);
        c.m.position.y = c.baseY + bounce;
        c.m.rotation.z = Math.sin(t * 1.1 + c.phase) * 0.05;
      }
    },
    setRenderList(meshes) {
      if (mirror) mirror.renderList = meshes;
      if (shadow) {
        const map = shadow.getShadowMap();
        if (map) map.renderList = meshes;
      }
    },
    dispose() {
      particles.forEach((p) => p.dispose());
      shadow?.dispose();
      mirror?.dispose();
      [hemi, key, red, purple, rim].forEach((l) => l.dispose());
      root.dispose(false, true);
      mats.forEach((m) => m.dispose());
    },
  };
  return arena;
}
