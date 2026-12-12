import {
  Color3, Color4, DirectionalLight, HemisphericLight, InstancedMesh, Mesh, MeshBuilder, MirrorTexture, ParticleSystem, Plane, PointLight, Scene,
  ShadowGenerator, StandardMaterial, TransformNode, Vector3,
} from '@babylonjs/core';
import { consoleTexture, fabricTexture, lightSignTexture, radialTexture, rugTexture, woodFloorTexture } from '../effects/textures';
import type { GraphicsQuality } from '../settings/settings';
import type { Arena } from './underground';

/**
 * ARENA 2: THE RECORDING STUDIO — a high-end live room after midnight.
 * Warm oak floor and rug, acoustic panelling, award records on the walls and a
 * glass wall onto the control room, where a producer rides the faders.
 * Procedural geometry and textures only (original, no external assets).
 * Everything here is decoration and never touches the combat simulation.
 */
export function buildRecordingStudio(scene: Scene, quality: GraphicsQuality): Arena {
  const root = new TransformNode('studio', scene);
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
  const box = (name: string, w: number, h: number, d: number, pos: Vector3, material: StandardMaterial, parent: TransformNode = root) =>
    place(MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene), pos, material, parent);

  scene.clearColor = new Color4(0.03, 0.02, 0.015, 1);
  scene.ambientColor = new Color3(0.16, 0.13, 0.1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.018;
  scene.fogColor = new Color3(0.06, 0.04, 0.03);

  // Lights: warm tungsten in the live room, cool blue spill from the control room.
  const hemi = new HemisphericLight('stHemi', new Vector3(0, 1, -0.3), scene);
  hemi.intensity = 0.5;
  hemi.diffuse = new Color3(1, 0.85, 0.68);
  hemi.groundColor = new Color3(0.18, 0.1, 0.06);
  const key = new DirectionalLight('stKey', new Vector3(0.3, -1, 0.6), scene);
  key.position = new Vector3(-4, 10, -6);
  key.intensity = 1.0;
  key.diffuse = new Color3(1, 0.9, 0.78);
  const warmL = new PointLight('stWarmL', new Vector3(-4.5, 4.2, 1.2), scene);
  warmL.diffuse = new Color3(1, 0.7, 0.4);
  warmL.intensity = 0.8;
  warmL.range = 12;
  const warmR = new PointLight('stWarmR', new Vector3(4.5, 4.2, 1.2), scene);
  warmR.diffuse = new Color3(1, 0.7, 0.4);
  warmR.intensity = 0.8;
  warmR.range = 12;
  const booth = new PointLight('stBooth', new Vector3(0, 2.6, 9.2), scene);
  booth.diffuse = new Color3(0.35, 0.55, 1);
  booth.intensity = 1.1;
  booth.range = 9;

  let shadow: ShadowGenerator | null = null;
  if (quality !== 'low') {
    shadow = new ShadowGenerator(quality === 'ultra' ? 2048 : 1024, key);
    shadow.useBlurExponentialShadowMap = quality !== 'medium';
    shadow.usePercentageCloserFiltering = quality === 'medium';
    shadow.blurKernel = 16;
    shadow.darkness = 0.4;
  }

  // Floor: polished oak with a rug under the fight.
  const floorMat = mat('stFloorMat', '#ffffff', undefined, 0.45);
  const wt = woodFloorTexture(scene);
  wt.uScale = 5;
  wt.vScale = 2.6;
  floorMat.diffuseTexture = wt;
  floorMat.specularPower = 96;
  const floor = place(MeshBuilder.CreateGround('stFloor', { width: 30, height: 16 }, scene), new Vector3(0, 0, 3), floorMat);
  floor.receiveShadows = true;
  let mirror: MirrorTexture | null = null;
  if (quality === 'high' || quality === 'ultra') {
    mirror = new MirrorTexture('stMirror', quality === 'ultra' ? 1024 : 512, scene, true);
    mirror.mirrorPlane = new Plane(0, -1, 0, 0);
    mirror.level = 0.16;
    floorMat.reflectionTexture = mirror;
  }
  const rugMat = mat('stRugMat', '#ffffff', undefined, 0.02);
  rugMat.diffuseTexture = rugTexture(scene);
  const rug = place(MeshBuilder.CreateGround('stRug', { width: 11, height: 4.6 }, scene), new Vector3(0, 0.006, 0.4), rugMat);
  rug.receiveShadows = true;

  // Walls: back wall with a big window onto the control room.
  const wallMat = mat('stWallMat', '#3a2a22', undefined, 0.05);
  const WIN_L = -4.6, WIN_R = 4.6, WIN_B = 1.3, WIN_T = 3.9, WZ = 7.5;
  box('stWallLow', 30, WIN_B, 0.3, new Vector3(0, WIN_B / 2, WZ), wallMat);
  box('stWallHigh', 30, 8 - WIN_T, 0.3, new Vector3(0, (8 + WIN_T) / 2, WZ), wallMat);
  for (const side of [-1, 1]) {
    const w = 15 - WIN_R;
    box('stWallSide', w, WIN_T - WIN_B, 0.3, new Vector3(side * (WIN_R + w / 2), (WIN_B + WIN_T) / 2, WZ), wallMat);
  }
  const frameMat = mat('stFrameMat', '#1b120c', undefined, 0.4);
  box('stSill', WIN_R - WIN_L + 0.3, 0.12, 0.5, new Vector3(0, WIN_B, WZ - 0.05), frameMat);
  box('stHead', WIN_R - WIN_L + 0.3, 0.12, 0.42, new Vector3(0, WIN_T, WZ), frameMat);
  for (const x of [WIN_L, 0, WIN_R]) box('stMullion', 0.1, WIN_T - WIN_B, 0.36, new Vector3(x, (WIN_B + WIN_T) / 2, WZ), frameMat);
  const glassMat = mat('stGlass', '#24303c', undefined, 0.6);
  glassMat.alpha = 0.07;
  glassMat.specularPower = 256;
  glassMat.backFaceCulling = false;
  place(MeshBuilder.CreatePlane('stGlassPane', { width: WIN_R - WIN_L, height: WIN_T - WIN_B }, scene), new Vector3(0, (WIN_B + WIN_T) / 2, WZ - 0.02), glassMat);
  for (const x of [-15, 15]) {
    const sw = place(MeshBuilder.CreatePlane('stSide', { width: 16, height: 8 }, scene), new Vector3(x, 4, 1), wallMat);
    sw.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
  }
  const ceilMat = mat('stCeilMat', '#140d09');
  const ceil = place(MeshBuilder.CreatePlane('stCeil', { width: 34, height: 16 }, scene), new Vector3(0, 7.2, 1), ceilMat);
  ceil.rotation.x = -Math.PI / 2;

  // Acoustic panels on the back wall, two fabric tones, and a wooden slat diffuser over the window.
  const fabA = mat('stFabA', '#ffffff', undefined, 0.02);
  fabA.diffuseTexture = fabricTexture(scene, 'stFabATex', [88, 62, 48]);
  const fabB = mat('stFabB', '#ffffff', undefined, 0.02);
  fabB.diffuseTexture = fabricTexture(scene, 'stFabBTex', [38, 44, 58]);
  for (let i = 0; i < 2; i++) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < 2; row++) {
        const x = side * (5.6 + i * 1.5 + (side > 0 ? 0 : 0));
        box('stPanel', 1.3, 1.5, 0.12, new Vector3(x, 1.5 + row * 1.7, WZ - 0.2), (i + row) % 2 ? fabA : fabB);
      }
    }
  }
  const slatMat = mat('stSlat', '#7a4c2a', undefined, 0.2);
  for (let i = 0; i < 28; i++) {
    const depth = 0.08 + ((i * 7) % 5) * 0.05;
    box('stSlat', 0.22, 1.1, depth, new Vector3(-4.6 + i * 0.34, 5.45, WZ - 0.15 - depth / 2), slatMat);
  }

  // RECORDING light on the control-room wall, seen through the glass (pulses on the beat).
  const recMat = mat('stRecMat', '#000000', '#ffffff');
  recMat.emissiveTexture = lightSignTexture(scene, 'stRecTex', 'RECORDING', '#ff3b30');
  recMat.disableLighting = true;
  const rec = place(MeshBuilder.CreatePlane('stRec', { width: 1.6, height: 0.4 }, scene), new Vector3(0, 3.62, 12.2), recMat);
  glow.push(rec);
  box('stRecBox', 1.7, 0.48, 0.1, new Vector3(0, 3.62, 12.28), frameMat);

  // Award records: original framed discs (platinum and gold), no real titles or artists.
  const plat = mat('stPlat', '#d8dce4', undefined, 1);
  plat.specularPower = 200;
  plat.emissiveColor = new Color3(0.08, 0.08, 0.09);
  const gold = mat('stGold', '#c9a24a', undefined, 1);
  gold.specularPower = 160;
  gold.emissiveColor = new Color3(0.08, 0.06, 0.02);
  const matte = mat('stMatte', '#e9e4da', undefined, 0.02);
  const label = mat('stLabel', '#7a1420', undefined, 0.1);
  const recordPos: [number, number][] = [[-12.6, 3.4], [-10.6, 3.4], [10.6, 3.4], [12.6, 3.4], [-11.6, 5.3], [11.6, 5.3]];
  recordPos.forEach(([x, y], i) => {
    box('stRecFrame', 1.3, 1.6, 0.08, new Vector3(x, y, WZ - 0.2), frameMat);
    box('stRecMatte', 1.15, 1.45, 0.02, new Vector3(x, y, WZ - 0.25), matte);
    const d = place(MeshBuilder.CreateCylinder('stDisc', { height: 0.015, diameter: 0.82, tessellation: 40 }, scene), new Vector3(x, y + 0.12, WZ - 0.27), i % 3 === 2 ? gold : plat);
    d.rotation.x = Math.PI / 2;
    void d;
    const l = place(MeshBuilder.CreateCylinder('stDiscLabel', { height: 0.02, diameter: 0.26, tessellation: 24 }, scene), new Vector3(x, y + 0.12, WZ - 0.28), label);
    l.rotation.x = Math.PI / 2;
    box('stPlaque', 0.6, 0.14, 0.02, new Vector3(x, y - 0.5, WZ - 0.26), gold);
  });

  // Control room behind the glass.
  const crFloor = place(MeshBuilder.CreateGround('stCrFloor', { width: 12, height: 5 }, scene), new Vector3(0, 0.01, 10), mat('stCrFloorMat', '#15120f', undefined, 0.2));
  void crFloor;
  const crWall = place(MeshBuilder.CreatePlane('stCrWall', { width: 12, height: 6 }, scene), new Vector3(0, 3, 12.4), mat('stCrWallMat', '#1a1c24'));
  void crWall;
  for (let i = 0; i < 6; i++) box('stCrPanel', 1.4, 1.6, 0.1, new Vector3(-4.2 + i * 1.68, 1.45, 12.3), i % 2 ? fabB : fabA);
  const desk = new TransformNode('stDesk', scene);
  desk.parent = root;
  desk.position = new Vector3(0, 0, 8.7);
  box('stDeskBody', 6.4, 0.85, 1.1, new Vector3(0, 0.425, 0.2), mat('stDeskMat', '#2a1a10', undefined, 0.3), desk);
  const consoleMat = mat('stConsoleMat', '#ffffff', undefined, 0.5);
  consoleMat.diffuseTexture = consoleTexture(scene);
  const top = box('stConsoleTop', 6.2, 0.06, 1.0, new Vector3(0, 0.92, 0.2), consoleMat, desk);
  top.rotation.x = -0.22;
  // Meter bridge: little bars that bounce with the music.
  const meterMats = [mat('stMeterG', '#000000', '#1e9a4c'), mat('stMeterY', '#000000', '#b08c22'), mat('stMeterR', '#000000', '#b82a22')];
  box('stBridge', 6.2, 0.36, 0.12, new Vector3(0, 1.2, 0.72), mat('stBridgeMat', '#101114', undefined, 0.4), desk);
  const meterBase = MeshBuilder.CreateBox('stMeter', { width: 0.07, height: 1, depth: 0.02 }, scene);
  meterBase.setPivotPoint(new Vector3(0, -0.5, 0));
  meterBase.isVisible = false;
  meterBase.parent = desk;
  const meters: { m: InstancedMesh; seed: number }[] = [];
  const perColor = [12, 6, 4];
  let mi = 0;
  meterMats.forEach((mm, ci) => {
    const proto = meterBase.clone('stMeterProto' + ci) as Mesh;
    proto.material = mm;
    proto.isVisible = false;
    proto.parent = desk;
    for (let k = 0; k < perColor[ci]; k++, mi++) {
      const inst = proto.createInstance('stMeterI');
      inst.parent = desk;
      inst.position = new Vector3(-2.9 + mi * 0.27, 1.06, 0.65);
      inst.scaling = new Vector3(1, 0.1, 1);
      meters.push({ m: inst, seed: mi * 1.7 });
    }
  });
  // Studio monitors on stands either side of the desk.
  const spkMat = mat('stSpk', '#141416', undefined, 0.3);
  const coneMat = mat('stCone', '#3a3a3e', undefined, 0.5);
  const cones: Mesh[] = [];
  for (const x of [-2.8, 2.8]) {
    box('stStand', 0.08, 1.2, 0.08, new Vector3(x, 0.6, 8.3), spkMat);
    box('stMon', 0.42, 0.62, 0.4, new Vector3(x, 1.5, 8.3), spkMat);
    const c = place(MeshBuilder.CreateCylinder('stMonCone', { height: 0.04, diameter: 0.26, tessellation: 20 }, scene), new Vector3(x, 1.42, 8.09), coneMat);
    c.rotation.x = Math.PI / 2;
    cones.push(c);
  }
  // Producer silhouette riding the faders, and a friend on the sofa at the back.
  const silMat = mat('stSil', '#0b0a0c', undefined, 0.2);
  const producer = new TransformNode('stProducer', scene);
  producer.parent = root;
  producer.position = new Vector3(0.6, 0, 9.7);
  place(MeshBuilder.CreateCapsule('stProdBody', { height: 1.0, radius: 0.24 }, scene), new Vector3(0, 1.05, 0), silMat, producer);
  const prodHead = place(MeshBuilder.CreateSphere('stProdHead', { diameter: 0.26 }, scene), new Vector3(0, 1.72, -0.04), silMat, producer);
  box('stChair', 0.6, 0.5, 0.6, new Vector3(0.6, 0.25, 9.8), mat('stChairMat', '#1a1a1e', undefined, 0.4));
  box('stSofa', 2.6, 0.45, 0.8, new Vector3(-3, 0.3, 11.6), mat('stSofaMat', '#3a2018', undefined, 0.05));
  const friend = place(MeshBuilder.CreateCapsule('stFriend', { height: 0.9, radius: 0.22 }, scene), new Vector3(-3.4, 0.95, 11.6), silMat);
  const friendHead = place(MeshBuilder.CreateSphere('stFriendHead', { diameter: 0.25 }, scene), new Vector3(-3.4, 1.55, 11.58), silMat);
  void friend;

  // The control room sits on a raised floor so the desk shows above the window sill.
  const cr = new TransformNode('stControlRoom', scene);
  cr.parent = root;
  cr.position.y = 0.8;
  for (const n of root.getChildren()) {
    if (n !== cr && /^st(Cr|Desk|Stand|Mon|Producer|Chair|Sofa|Friend)/.test(n.name)) n.parent = cr;
  }

  // Live-room instruments and gear.
  const metal = mat('stMetal', '#9a9ca4', undefined, 0.9);
  const black = mat('stBlack', '#101012', undefined, 0.5);
  // Vocal mic: tripod stand, boom, large-diaphragm capsule, pop filter.
  const micStand = new TransformNode('stMicStand', scene);
  micStand.parent = root;
  micStand.position = new Vector3(-8.2, 0, 3.2);
  for (let i = 0; i < 3; i++) {
    const leg = box('stMicLeg', 0.03, 0.03, 0.5, new Vector3(Math.sin((i * 2 * Math.PI) / 3) * 0.2, 0.08, Math.cos((i * 2 * Math.PI) / 3) * 0.2), black, micStand);
    leg.rotation.y = (i * 2 * Math.PI) / 3;
  }
  place(MeshBuilder.CreateCylinder('stMicPole', { height: 1.5, diameter: 0.035 }, scene), new Vector3(0, 0.85, 0), black, micStand);
  const boom = place(MeshBuilder.CreateCylinder('stMicBoom', { height: 0.9, diameter: 0.025 }, scene), new Vector3(0.3, 1.65, -0.1), black, micStand);
  boom.rotation.z = -1.2;
  place(MeshBuilder.CreateCapsule('stMic', { height: 0.24, radius: 0.045 }, scene), new Vector3(0.72, 1.8, -0.18), metal, micStand);
  const popMat = mat('stPop', '#202024', undefined, 0.05);
  popMat.alpha = 0.55;
  popMat.backFaceCulling = false;
  const pop = place(MeshBuilder.CreateDisc('stPopFilter', { radius: 0.12, tessellation: 24 }, scene), new Vector3(0.55, 1.8, -0.25), popMat, micStand);
  pop.rotation.y = -0.9;
  // Upright piano.
  const piano = new TransformNode('stPiano', scene);
  piano.parent = root;
  piano.position = new Vector3(-11.4, 0, 5.6);
  const lacquer = mat('stLacquer', '#0c0a0a', undefined, 0.9);
  lacquer.specularPower = 180;
  box('stPianoBody', 1.6, 1.3, 0.6, new Vector3(0, 0.65, 0), lacquer, piano);
  box('stPianoKeysW', 1.4, 0.04, 0.22, new Vector3(0, 0.78, -0.4), mat('stIvory', '#eeeae0', undefined, 0.3), piano);
  box('stPianoLid', 1.6, 0.04, 0.3, new Vector3(0, 0.82, -0.36), lacquer, piano).position.y = 0.86;
  box('stPianoBench', 0.9, 0.5, 0.35, new Vector3(0, 0.25, -0.85), lacquer, piano);
  // Guitar amp and cab.
  const tolex = mat('stTolex', '#1a1815', undefined, 0.1);
  const grille = mat('stGrille', '#5a4a3a', undefined, 0.05);
  box('stCab', 1.2, 1.2, 0.55, new Vector3(9.4, 0.6, 4.4), tolex);
  box('stCabGrille', 1.05, 1.05, 0.02, new Vector3(9.4, 0.6, 4.115), grille);
  box('stHead', 1.2, 0.4, 0.5, new Vector3(9.4, 1.4, 4.4), tolex);
  const ampLamp = box('stAmpLamp', 0.06, 0.06, 0.02, new Vector3(9.85, 1.45, 4.14), mat('stAmpLampMat', '#000', '#ff5020'));
  glow.push(ampLamp);
  // Guitar on a stand (simple, generic electric shape).
  const guitar = new TransformNode('stGuitar', scene);
  guitar.parent = root;
  guitar.position = new Vector3(10.9, 0, 3.6);
  guitar.rotation.z = 0.12;
  const sunburst = mat('stBurst', '#8a3a14', undefined, 0.8);
  place(MeshBuilder.CreateCylinder('stGtrBody', { height: 0.08, diameter: 0.5, tessellation: 28 }, scene), new Vector3(0, 0.45, 0), sunburst, guitar).rotation.x = Math.PI / 2;
  place(MeshBuilder.CreateCylinder('stGtrBody2', { height: 0.08, diameter: 0.38, tessellation: 28 }, scene), new Vector3(0, 0.78, 0), sunburst, guitar).rotation.x = Math.PI / 2;
  box('stGtrNeck', 0.07, 0.75, 0.04, new Vector3(0, 1.28, 0), mat('stNeck', '#3a2412', undefined, 0.3), guitar);
  box('stGtrStand', 0.3, 0.3, 0.3, new Vector3(0, 0.15, 0.05), black, guitar);
  // Pendant lamps with warm bulbs.
  const cord = mat('stCord', '#050505');
  const bulbMat = mat('stBulb', '#000000', '#ffb060');
  bulbMat.disableLighting = true;
  const lamps: TransformNode[] = [];
  for (let i = 0; i < 5; i++) {
    const p = new TransformNode('stLamp', scene);
    p.parent = root;
    p.position = new Vector3(-6 + i * 3, 7.2, 2.2 + (i % 2) * 1.2);
    place(MeshBuilder.CreateCylinder('stLampCord', { height: 1.9, diameter: 0.015 }, scene), new Vector3(0, -0.95, 0), cord, p);
    const shade = place(MeshBuilder.CreateCylinder('stShade', { height: 0.28, diameterTop: 0.12, diameterBottom: 0.42, tessellation: 24, cap: Mesh.CAP_START }, scene), new Vector3(0, -2.0, 0), mat('stShadeMat' + i, '#1c1410', undefined, 0.6), p);
    shade.material!.backFaceCulling = false;
    const bulb = place(MeshBuilder.CreateSphere('stBulb', { diameter: 0.12, segments: 8 }, scene), new Vector3(0, -2.12, 0), bulbMat, p);
    glow.push(bulb);
    lamps.push(p);
  }
  // Floor cables (just enough clutter to feel used).
  for (const [x1, z1, x2, z2] of [[-8.2, 3.2, -6.5, 5.6], [9.4, 4.2, 7.4, 6.9]]) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const c = box('stCable', 0.025, 0.015, len, new Vector3((x1 + x2) / 2, 0.01, (z1 + z2) / 2), black);
    c.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  }

  // Dust in the lamp light.
  const particles: ParticleSystem[] = [];
  const motes = new ParticleSystem('stMotes', quality === 'low' ? 50 : 160, scene);
  motes.particleTexture = radialTexture(scene, 'stMoteTex');
  motes.emitter = new Vector3(0, 3, 2);
  motes.minEmitBox = new Vector3(-10, -2.5, -2);
  motes.maxEmitBox = new Vector3(10, 3, 4);
  motes.color1 = new Color4(1, 0.8, 0.55, 0.5);
  motes.color2 = new Color4(1, 0.9, 0.75, 0.35);
  motes.colorDead = new Color4(0, 0, 0, 0);
  motes.minSize = 0.015;
  motes.maxSize = 0.045;
  motes.minLifeTime = 5;
  motes.maxLifeTime = 10;
  motes.emitRate = quality === 'low' ? 6 : 18;
  motes.gravity = new Vector3(0, 0.01, 0);
  motes.direction1 = new Vector3(-0.06, 0.03, -0.03);
  motes.direction2 = new Vector3(0.06, 0.08, 0.03);
  motes.blendMode = ParticleSystem.BLENDMODE_ADD;
  motes.preWarmCycles = 200;
  motes.start();
  particles.push(motes);

  const arena: Arena = {
    id: 'studio',
    root,
    shadow,
    mirror,
    glow,
    update(t, beat, hype) {
      const pulse = Math.pow(1 - beat, 3);
      recMat.emissiveColor.set(0.55 + pulse * 0.45, 0.55 + pulse * 0.45, 0.55 + pulse * 0.45);
      warmL.intensity = 0.75 + hype * 0.25;
      warmR.intensity = 0.75 + hype * 0.25;
      booth.intensity = 1.0 + pulse * 0.25;
      for (const { m, seed } of meters) {
        const level = 0.12 + pulse * (0.12 + 0.06 * Math.sin(seed)) + (0.5 + 0.5 * Math.sin(t * 7 + seed * 3)) * 0.08 + hype * 0.1;
        m.scaling.y = Math.min(0.3, level);
      }
      for (const c of cones) {
        const s = 1 + pulse * 0.1;
        c.scaling.set(s, 1, s);
      }
      const nod = Math.pow(Math.max(0, Math.sin(beat * Math.PI)), 2);
      producer.rotation.x = nod * 0.08;
      prodHead.position.y = 1.72 - nod * 0.04;
      friendHead.position.y = 1.55 - nod * 0.03 * (0.5 + hype);
      lamps.forEach((l, i) => {
        l.rotation.z = Math.sin(t * 0.6 + i) * 0.015;
      });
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
      [hemi, key, warmL, warmR, booth].forEach((l) => l.dispose());
      root.dispose(false, true);
      meterBase.dispose();
      mats.forEach((m) => m.dispose());
    },
  };
  return arena;
}
