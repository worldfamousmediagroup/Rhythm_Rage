import {
  Color3, Color4, DirectionalLight, HemisphericLight, Mesh, MirrorTexture, Plane, PointLight, Scene, ShadowGenerator,
  StandardMaterial, Texture, TransformNode, Vector3, VertexData,
} from '@babylonjs/core';
import type { GraphicsQuality } from '../settings/settings';
import type { Arena } from './underground';
import { projectUV, solveCamera, type VirtualCamera } from './backdropProjection';

/** One painted arena, as written by tools/arena-backdrops/import.py. */
export interface BackdropArenaInfo {
  id: string;
  name: string;
  image: string;
  aspect: number;
  horizon: number;
  floor: number;
  left: string;
  right: string;
  back: string;
  floorTint: string;
}

/** Grid surface whose UVs come from projecting each vertex through the painting's virtual camera. */
function projectedGrid(
  name: string, scene: Scene, cam: VirtualCamera, nx: number, ny: number,
  at: (i: number, j: number) => [number, number, number], normal: [number, number, number],
): Mesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const [x, y, z] = at(i / nx, j / ny);
      positions.push(x, y, z);
      normals.push(...normal);
      const [u, v] = projectUV(cam, x, y, z);
      uvs.push(u, 1 - v);
    }
  }
  const row = nx + 1;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  const m = new Mesh(name, scene);
  vd.applyToMesh(m);
  m.isPickable = false;
  return m;
}

const lift = (hex: string, minMax = 0.85): Color3 => {
  const c = Color3.FromHexString(hex);
  const m = Math.max(c.r, c.g, c.b, 0.001);
  const k = minMax / m;
  return new Color3(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k));
};

/**
 * A fight arena built from one of the owner's arena paintings: the painting is
 * projected onto a real floor and back wall (see backdropProjection.ts), and the
 * fighters are lit with colours sampled from the painting.
 */
export function buildBackdropArena(info: BackdropArenaInfo, scene: Scene, quality: GraphicsQuality): Arena {
  const root = new TransformNode('backdrop-' + info.id, scene);
  const cam = solveCamera(info);
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  const tex = new Texture(base + info.image, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 8;

  const back = Color3.FromHexString(info.back);
  scene.clearColor = new Color4(back.r * 0.4, back.g * 0.4, back.b * 0.4, 1);
  scene.ambientColor = new Color3(0.12, 0.12, 0.14);
  scene.fogMode = Scene.FOGMODE_NONE;

  const nearZ = -7;
  const floor = projectedGrid('bdFloor', scene, cam, 48, 48, (a, b) => {
    // denser rows near the camera, where the projection changes fastest
    const t = Math.pow(b, 1.6);
    return [-45 + a * 90, 0, nearZ + t * (cam.wallZ - nearZ)];
  }, [0, 1, 0]);
  const wall = projectedGrid('bdWall', scene, cam, 40, 32, (a, b) => [-80 + a * 160, b * 45, cam.wallZ], [0, 0, -1]);
  floor.parent = root;
  wall.parent = root;

  const wallMat = new StandardMaterial('bdWallMat', scene);
  wallMat.diffuseColor = Color3.Black();
  wallMat.specularColor = Color3.Black();
  wallMat.emissiveTexture = tex;
  wallMat.disableLighting = true;
  wallMat.fogEnabled = false;
  wallMat.backFaceCulling = false;
  wall.material = wallMat;

  // The floor is lit by one straight-down white light that only it sees: the
  // painting shows unchanged, but the fighters' contact shadows land on it.
  const floorMat = new StandardMaterial('bdFloorMat', scene);
  floorMat.diffuseTexture = tex;
  floorMat.specularColor = Color3.Black();
  floorMat.fogEnabled = false;
  floorMat.backFaceCulling = false;
  floor.material = floorMat;
  floor.receiveShadows = true;
  const floorLight = new DirectionalLight('bdFloorLight', new Vector3(0.0001, -1, 0.0001), scene);
  floorLight.position = new Vector3(0, 12, 0);
  floorLight.diffuse = Color3.White();
  floorLight.specular = Color3.Black();
  floorLight.intensity = 1;
  floorLight.includedOnlyMeshes = [floor];

  let shadow: ShadowGenerator | null = null;
  if (quality !== 'low') {
    shadow = new ShadowGenerator(quality === 'ultra' ? 2048 : 1024, floorLight);
    shadow.useBlurExponentialShadowMap = true;
    shadow.blurKernel = 24;
    shadow.darkness = 0.45;
    floorLight.shadowMinZ = 0.1;
    floorLight.shadowMaxZ = 20;
  }
  let mirror: MirrorTexture | null = null;
  if (quality === 'high' || quality === 'ultra') {
    mirror = new MirrorTexture('bdMirror', quality === 'ultra' ? 1024 : 512, scene, true);
    mirror.mirrorPlane = new Plane(0, -1, 0, 0);
    mirror.level = 0.16;
    floorMat.reflectionTexture = mirror;
  }

  // Fighter lighting from the painting's own colours.
  const leftC = lift(info.left);
  const rightC = lift(info.right);
  const hemi = new HemisphericLight('bdHemi', new Vector3(0, 1, -0.3), scene);
  hemi.intensity = 0.5;
  hemi.diffuse = Color3.Lerp(lift(info.back, 1), Color3.White(), 0.55);
  hemi.groundColor = lift(info.floorTint, 0.35);
  const key = new DirectionalLight('bdKey', new Vector3(0.3, -0.85, 0.6), scene);
  key.intensity = 0.95;
  key.diffuse = new Color3(1, 0.95, 0.9);
  const rimL = new PointLight('bdRimL', new Vector3(-5, 3.2, 2.2), scene);
  rimL.diffuse = leftC.clone();
  rimL.intensity = 1.0;
  rimL.range = 14;
  const rimR = new PointLight('bdRimR', new Vector3(5, 3.2, 2.2), scene);
  rimR.diffuse = rightC.clone();
  rimR.intensity = 1.0;
  rimR.range = 14;
  for (const l of [hemi, key, rimL, rimR]) l.excludedMeshes.push(floor, wall);

  return {
    id: info.id,
    root,
    shadow,
    mirror,
    glow: [],
    update(_t, beat, hype, surge) {
      const pulse = Math.pow(1 - beat, 3);
      const k = surge?.strength ?? 0;
      rimL.intensity = 0.9 + pulse * (0.25 + k * 0.9) + hype * 0.2 + k * 0.8;
      rimR.intensity = rimL.intensity;
      // home-stage reaction: the rim lights swing to the fighter's colour
      const c = surge ? new Color3(...surge.color) : leftC;
      Color3.LerpToRef(leftC, c, k, rimL.diffuse);
      Color3.LerpToRef(rightC, surge ? c : rightC, k, rimR.diffuse);
    },
    setRenderList(meshes) {
      if (mirror) mirror.renderList = meshes;
      if (shadow) {
        const map = shadow.getShadowMap();
        if (map) map.renderList = meshes;
      }
    },
    dispose() {
      shadow?.dispose();
      mirror?.dispose();
      [floorLight, hemi, key, rimL, rimR].forEach((l) => l.dispose());
      root.dispose(false, true);
      wallMat.dispose();
      floorMat.dispose();
      tex.dispose();
    },
  };
}
