import {
  Color3, Color4, DirectionalLight, DynamicTexture, HemisphericLight, type Material, Mesh, MeshBuilder, MirrorTexture, ParticleSystem, PBRMaterial,
  Plane, PointLight, Scene, ShadowGenerator, StandardMaterial, Texture, TransformNode, Vector3,
} from '@babylonjs/core';
import { radialTexture, smokeTexture } from '../effects/textures';
import type { GraphicsQuality } from '../settings/settings';
import type { Arena } from './underground';
import { createStudioEnvironment } from '../render/studioEnvironment';

/**
 * THE THRONE ROOM: a dark royal hall. Polished black marble, a crimson carpet running up a stepped dais to a towering
 * gold throne, an empty crown turning above it ("every king can fall"), braziers, chandeliers, moonlit arched windows
 * and gold dust in the air. Built from procedural geometry and canvas textures only (original, no external assets).
 * Used behind the main menu and the character select, and playable as an arena.
 */

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function canvasTex(scene: Scene, name: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, wrap = false): DynamicTexture {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  draw(ctx);
  if (wrap) t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.update();
  return t;
}

/**
 * Normal map from a height field drawn on a canvas (white = high). Sobel filter, tangent-space RGB.
 */
function normalMap(scene: Scene, name: string, w: number, h: number, drawHeight: (ctx: CanvasRenderingContext2D) => void, strength = 2): DynamicTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const hc = c.getContext('2d')!;
  drawHeight(hc);
  const src = hc.getImageData(0, 0, w, h).data;
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  const out = ctx.createImageData(w, h);
  const H = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const o = (y * w + x) * 4;
      out.data[o] = ((-dx / l) * 0.5 + 0.5) * 255;
      out.data[o + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out.data[o + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out.data[o + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.update();
  return t;
}

/** Fine random grain for height maps (fabric, stone pitting). */
function grain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, amount: number) {
  const rnd = seeded(seed);
  for (let i = 0; i < (w * h) / 6; i++) {
    const v = rnd();
    ctx.fillStyle = `rgba(${v < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * amount})`;
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

/** Black and dark-grey marble tiles with pale veins. */
function marbleTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, 'trMarble', 1024, 1024, (ctx) => {
    const rnd = seeded(31);
    const n = 4;
    const s = 1024 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const dark = (i + j) % 2 === 0;
        const base = ctx.createLinearGradient(i * s, j * s, (i + 1) * s, (j + 1) * s);
        base.addColorStop(0, dark ? '#08070b' : '#22202a');
        base.addColorStop(0.5, dark ? '#0d0b10' : '#2a2731');
        base.addColorStop(1, dark ? '#060508' : '#1d1b22');
        ctx.fillStyle = base;
        ctx.fillRect(i * s, j * s, s, s);
        ctx.save();
        ctx.beginPath();
        ctx.rect(i * s, j * s, s, s);
        ctx.clip();
        // soft clouds in the stone
        for (let k = 0; k < 6; k++) {
          const cx = i * s + rnd() * s, cy = j * s + rnd() * s, rr = s * (0.2 + rnd() * 0.4);
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
          g.addColorStop(0, dark ? 'rgba(60,45,35,0.18)' : 'rgba(200,195,210,0.1)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(i * s, j * s, s, s);
        }
        // blurred under-veins, then crisp veins
        ctx.filter = 'blur(3px)';
        for (let v = 0; v < 3; v++) {
          ctx.strokeStyle = dark ? 'rgba(170,130,80,0.18)' : 'rgba(235,230,240,0.16)';
          ctx.lineWidth = 4 + rnd() * 6;
          ctx.beginPath();
          let x = i * s + rnd() * s, y = j * s;
          ctx.moveTo(x, y);
          for (let k = 0; k < 10; k++) { x += (rnd() - 0.5) * 70; y += s / 10; ctx.lineTo(x, y); }
          ctx.stroke();
        }
        ctx.filter = 'none';
        // veins
        for (let v = 0; v < 6; v++) {
          ctx.strokeStyle = dark ? `rgba(180,150,110,${0.08 + rnd() * 0.1})` : `rgba(230,225,235,${0.08 + rnd() * 0.12})`;
          ctx.lineWidth = 0.6 + rnd() * 1.4;
          ctx.beginPath();
          let x = i * s + rnd() * s;
          let y = j * s;
          ctx.moveTo(x, y);
          for (let k = 0; k < 8; k++) {
            x += (rnd() - 0.5) * 60;
            y += s / 8;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.restore();
        // gold grout
        ctx.strokeStyle = 'rgba(120,88,34,0.8)';
        ctx.lineWidth = 4;
        ctx.strokeRect(i * s + 2, j * s + 2, s - 4, s - 4);
      }
  }, true);
}

/** Crimson velvet carpet with gold borders and a repeating crown motif. */
function carpetTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, 'trCarpet', 256, 512, (ctx) => {
    ctx.fillStyle = '#5c0812';
    ctx.fillRect(0, 0, 256, 512);
    const rnd = seeded(9);
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,80,90'},${rnd() * 0.06})`;
      ctx.fillRect(rnd() * 256, rnd() * 512, 2, 2);
    }
    ctx.fillStyle = '#c9a24a';
    ctx.fillRect(10, 0, 10, 512);
    ctx.fillRect(236, 0, 10, 512);
    ctx.fillStyle = '#7a5a1c';
    ctx.fillRect(26, 0, 3, 512);
    ctx.fillRect(227, 0, 3, 512);
    // small crowns down the middle
    ctx.fillStyle = 'rgba(201,162,74,0.45)';
    for (const y of [128, 384]) drawCrown(ctx, 128, y, 46);
  }, true);
}

/** A simple original five-point crown silhouette. */
function drawCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number) {
  const h = w * 0.72;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h * 0.15);
  ctx.lineTo(cx - w * 0.3, cy + h * 0.1);
  ctx.lineTo(cx - w * 0.17, cy - h / 2);
  ctx.lineTo(cx, cy + h * 0.02);
  ctx.lineTo(cx + w * 0.17, cy - h / 2);
  ctx.lineTo(cx + w * 0.3, cy + h * 0.1);
  ctx.lineTo(cx + w / 2, cy - h * 0.15);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath();
  ctx.fill();
}

/** Tall crimson banner with a gold crown and a fallen-crown chevron. */
function bannerTexture(scene: Scene, name: string, base = '#6a0a16'): DynamicTexture {
  return canvasTex(scene, name, 256, 640, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, '#2a0308');
    g.addColorStop(0.5, base);
    g.addColorStop(1, '#2a0308');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 640);
    // swallowtail bottom (transparent notch)
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(0, 640);
    ctx.lineTo(128, 560);
    ctx.lineTo(256, 640);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#c9a24a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(14, 0); ctx.lineTo(14, 625); ctx.lineTo(128, 548); ctx.lineTo(242, 625); ctx.lineTo(242, 0);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 30, 196, 440);
    ctx.fillStyle = '#d4af37';
    drawCrown(ctx, 128, 200, 130);
    // gems
    ctx.fillStyle = '#ff2a3a';
    for (const x of [-34, 0, 34]) {
      ctx.beginPath();
      ctx.arc(128 + x, 228, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(70, 320); ctx.lineTo(128, 370); ctx.lineTo(186, 320);
    ctx.moveTo(70, 350); ctx.lineTo(128, 400); ctx.lineTo(186, 350);
    ctx.stroke();
  });
}

/** Dark carved stone blocks for the walls. */
function stoneTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, 'trStone', 512, 512, (ctx) => {
    ctx.fillStyle = '#0d0b10';
    ctx.fillRect(0, 0, 512, 512);
    const rnd = seeded(77);
    const rows = 8;
    const ph = 512 / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -64 : 0;
      while (x < 512) {
        const len = 128;
        const v = 18 + Math.floor(rnd() * 10);
        ctx.fillStyle = `rgb(${v},${v - 3},${v + 2})`;
        ctx.fillRect(x + 2, r * ph + 2, len - 4, ph - 4);
        x += len;
      }
    }
  }, true);
}

/** Gothic arched window: moonlit glass with lead mullions; transparent outside the arch. */
function windowTexture(scene: Scene): DynamicTexture {
  const t = canvasTex(scene, 'trWindow', 256, 640, (ctx) => {
    ctx.clearRect(0, 0, 256, 640);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(8, 640);
    ctx.lineTo(8, 200);
    ctx.quadraticCurveTo(8, 40, 128, 8);
    ctx.quadraticCurveTo(248, 40, 248, 200);
    ctx.lineTo(248, 640);
    ctx.closePath();
    ctx.clip();
    const g = ctx.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, '#9fb8ff');
    g.addColorStop(0.5, '#3d4f99');
    g.addColorStop(1, '#141a3a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 640);
    // a moon
    const m = ctx.createRadialGradient(170, 150, 0, 170, 150, 60);
    m.addColorStop(0, 'rgba(255,250,235,1)');
    m.addColorStop(0.35, 'rgba(230,235,255,0.8)');
    m.addColorStop(1, 'rgba(160,180,255,0)');
    ctx.fillStyle = m;
    ctx.fillRect(0, 0, 256, 640);
    ctx.strokeStyle = '#0a0a10';
    ctx.lineWidth = 7;
    for (const x of [88, 168]) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 640); ctx.stroke();
    }
    for (let y = 160; y < 640; y += 96) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#8a6a2a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(8, 640);
    ctx.lineTo(8, 200);
    ctx.quadraticCurveTo(8, 40, 128, 8);
    ctx.quadraticCurveTo(248, 40, 248, 200);
    ctx.lineTo(248, 640);
    ctx.stroke();
  });
  t.hasAlpha = true;
  return t;
}

export function buildThroneRoom(scene: Scene, quality: GraphicsQuality): Arena {
  const root = new TransformNode('throneRoom', scene);
  const glow: Mesh[] = [];
  const mats: Material[] = [];
  const texes: DynamicTexture[] = [];
  const mat = (name: string, diffuse: string, emissive?: string, spec = 0.1, power = 32) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(diffuse);
    m.specularColor = new Color3(spec, spec * 0.9, spec * 0.7);
    m.specularPower = power;
    if (emissive) m.emissiveColor = Color3.FromHexString(emissive);
    mats.push(m);
    return m;
  };
  const place = <T extends Mesh>(m: T, pos: Vector3, material: Material, parent: TransformNode = root): T => {
    m.position = pos;
    m.material = material;
    m.parent = parent;
    m.isPickable = false;
    return m;
  };
  const tex = <T extends DynamicTexture>(t: T) => {
    texes.push(t);
    return t;
  };

  scene.clearColor = new Color4(0.015, 0.01, 0.02, 1);
  scene.ambientColor = new Color3(0.16, 0.12, 0.1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.022;
  scene.fogColor = new Color3(0.05, 0.025, 0.03);

  // Physically based materials: real metal for the gold, polished stone, velvet with sheen. Metals and stone reflect
  // the room itself (a reflection probe rendered once, below), so the gold picks up firelight and windows.
  const pbrMats: PBRMaterial[] = [];
  const pbr = (name: string, albedo: string, metallic: number, roughness: number, emissive?: string) => {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(albedo).toLinearSpace();
    m.metallic = metallic;
    m.roughness = roughness;
    if (emissive) m.emissiveColor = Color3.FromHexString(emissive).toLinearSpace();
    m.usePhysicalLightFalloff = false;
    m.directIntensity = 2.2;
    m.environmentIntensity = 1.5;
    mats.push(m);
    pbrMats.push(m);
    return m;
  };
  const gold = pbr('trGold', '#d9a548', 1, 0.38);
  const goldBright = pbr('trGoldBright', '#ffd06a', 1, 0.24);
  const velvet = pbr('trVelvet', '#5c0814', 0, 0.82);
  velvet.sheen.isEnabled = true;
  velvet.sheen.color = new Color3(1, 0.35, 0.4);
  velvet.sheen.intensity = 0.6;
  const darkMarble = pbr('trDarkMarble', '#16131a', 0, 0.14);
  darkMarble.clearCoat.isEnabled = true;
  darkMarble.clearCoat.intensity = 0.6;
  const iron = pbr('trIron', '#2b2724', 0.85, 0.55);

  // Lights: warm firelight from the braziers, cold moonlight from the windows, a gold key on the throne
  const hemi = new HemisphericLight('trHemi', new Vector3(0, 1, -0.3), scene);
  hemi.intensity = 0.38;
  hemi.diffuse = new Color3(1, 0.85, 0.7);
  hemi.groundColor = new Color3(0.12, 0.04, 0.05);
  const key = new DirectionalLight('trKey', new Vector3(0.3, -1, 0.6), scene);
  key.position = new Vector3(-4, 12, -6);
  key.intensity = 0.95;
  key.diffuse = new Color3(1, 0.9, 0.78);
  const moon = new DirectionalLight('trMoon', new Vector3(0, -0.5, -1), scene);
  moon.intensity = 0.35;
  moon.diffuse = new Color3(0.55, 0.65, 1);
  moon.specular = new Color3(0.4, 0.5, 0.9);
  const throneLight = new PointLight('trThroneLight', new Vector3(0, 7, 7.5), scene);
  throneLight.diffuse = new Color3(1, 0.78, 0.4);
  throneLight.intensity = 0.8;
  throneLight.range = 12;
  const fires: PointLight[] = [];

  let shadow: ShadowGenerator | null = null;
  if (quality !== 'low') {
    shadow = new ShadowGenerator(quality === 'ultra' ? 2048 : 1024, key);
    shadow.useBlurExponentialShadowMap = quality !== 'medium';
    shadow.usePercentageCloserFiltering = quality === 'medium';
    shadow.blurKernel = 16;
    shadow.darkness = 0.4;
  }

  // Floor: polished marble with reflections
  const floorMat = pbr('trFloorMat', '#ffffff', 0, 0.16);
  const ft = tex(marbleTexture(scene));
  ft.uScale = 7;
  ft.vScale = 6;
  floorMat.albedoTexture = ft;
  floorMat.clearCoat.isEnabled = true;
  floorMat.clearCoat.intensity = 0.8;
  floorMat.clearCoat.roughness = 0.05;
  const fn = tex(normalMap(scene, 'trFloorN', 512, 512, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 512, 512);
    c.strokeStyle = '#000';
    c.lineWidth = 5;
    for (let k = 0; k <= 4; k++) {
      c.beginPath(); c.moveTo(k * 128, 0); c.lineTo(k * 128, 512); c.stroke();
      c.beginPath(); c.moveTo(0, k * 128); c.lineTo(512, k * 128); c.stroke();
    }
  }, 1.5));
  fn.uScale = 7;
  fn.vScale = 6;
  floorMat.bumpTexture = fn;
  const floor = place(MeshBuilder.CreateGround('trFloor', { width: 32, height: 28 }, scene), new Vector3(0, 0, 2), floorMat);
  floor.receiveShadows = true;
  let mirror: MirrorTexture | null = null;
  if (quality === 'high' || quality === 'ultra') {
    mirror = new MirrorTexture('trMirror', quality === 'ultra' ? 1024 : 512, scene, true);
    mirror.mirrorPlane = new Plane(0, -1, 0, 0);
    mirror.level = 0.32;
    floorMat.reflectionTexture = mirror;
  }

  // Royal carpet up the middle to the dais
  const carpetMat = pbr('trCarpetMat', '#ffffff', 0, 0.92);
  const ct = tex(carpetTexture(scene));
  ct.vScale = 5;
  carpetMat.albedoTexture = ct;
  carpetMat.sheen.isEnabled = true;
  carpetMat.sheen.color = new Color3(1, 0.3, 0.3);
  carpetMat.sheen.intensity = 0.5;
  const cn = tex(normalMap(scene, 'trCarpetN', 256, 256, (c) => {
    c.fillStyle = '#808080';
    c.fillRect(0, 0, 256, 256);
    grain(c, 256, 256, 3, 0.5);
  }, 1.2));
  cn.uScale = 6;
  cn.vScale = 30;
  carpetMat.bumpTexture = cn;
  const carpet = place(MeshBuilder.CreateGround('trCarpet', { width: 3.2, height: 18 }, scene), new Vector3(0, 0.012, -2.2), carpetMat);
  carpet.receiveShadows = true;

  // Stepped dais
  const daisZ = 9.6;
  const steps = [
    { w: 9, d: 6.4, y: 0.15, z: daisZ },
    { w: 7.6, d: 5.4, y: 0.45, z: daisZ + 0.35 },
    { w: 6.2, d: 4.4, y: 0.75, z: daisZ + 0.7 },
  ];
  steps.forEach((s, i) => {
    place(MeshBuilder.CreateBox('trStep' + i, { width: s.w, height: 0.3, depth: s.d }, scene), new Vector3(0, s.y, s.z), darkMarble).receiveShadows = true;
    const edge = place(MeshBuilder.CreateBox('trStepEdge' + i, { width: s.w + 0.02, height: 0.04, depth: 0.04 }, scene), new Vector3(0, s.y + 0.15, s.z - s.d / 2), goldBright);
    void edge;
    place(MeshBuilder.CreateBox('trStepCarpet' + i, { width: 3.2, height: 0.31, depth: s.d - 0.2 }, scene), new Vector3(0, s.y + 0.005, s.z + 0.1), carpetMat);
  });
  const daisTop = 0.9;

  // The throne
  const throne = new TransformNode('trThrone', scene);
  throne.parent = root;
  throne.position = new Vector3(0, daisTop, daisZ + 1.2);
  place(MeshBuilder.CreateBox('trThroneBase', { width: 2.6, height: 0.55, depth: 1.9 }, scene), new Vector3(0, 0.275, 0), gold, throne);
  place(MeshBuilder.CreateBox('trSeat', { width: 2.0, height: 0.28, depth: 1.5 }, scene), new Vector3(0, 0.69, -0.1), velvet, throne);
  place(MeshBuilder.CreateBox('trBackFrame', { width: 2.6, height: 4.4, depth: 0.3 }, scene), new Vector3(0, 2.75, 0.75), gold, throne);
  place(MeshBuilder.CreateBox('trBackPanel', { width: 1.9, height: 3.6, depth: 0.1 }, scene), new Vector3(0, 2.65, 0.57), velvet, throne);
  // pointed crest on the back: a gold diamond rising above the frame, a ruby finial on top
  const crest = place(MeshBuilder.CreateBox('trCrest', { width: 1.5, height: 1.5, depth: 0.28 }, scene), new Vector3(0, 4.95, 0.75), gold, throne);
  crest.rotation.z = Math.PI / 4;
  place(MeshBuilder.CreateSphere('trCrestKnob', { diameter: 0.3, segments: 12 }, scene), new Vector3(0, 6.05, 0.75), goldBright, throne);
  // gold inset border on the velvet back panel
  for (const [w, h, x, y] of [[1.95, 0.07, 0, 4.45], [1.95, 0.07, 0, 0.85], [0.07, 3.6, -0.95, 2.65], [0.07, 3.6, 0.95, 2.65], [1.3, 0.05, 0, 3.7]] as const) {
    place(MeshBuilder.CreateBox('trInset', { width: w, height: h, depth: 0.04 }, scene), new Vector3(x, y, 0.5), goldBright, throne);
  }
  for (const x of [-1.3, 1.3]) {
    place(MeshBuilder.CreateBox('trArm', { width: 0.32, height: 0.55, depth: 1.7 }, scene), new Vector3(x, 1.0, -0.05), gold, throne);
    place(MeshBuilder.CreateSphere('trArmKnob', { diameter: 0.38, segments: 12 }, scene), new Vector3(x, 1.35, -0.9), goldBright, throne);
    place(MeshBuilder.CreateCylinder('trPost', { height: 4.9, diameter: 0.3, tessellation: 16 }, scene), new Vector3(x, 2.45, 0.75), goldBright, throne);
    place(MeshBuilder.CreateSphere('trPostKnob', { diameter: 0.42, segments: 12 }, scene), new Vector3(x, 5.0, 0.75), goldBright, throne);
  }
  // ruby set in the back panel
  const ruby = place(MeshBuilder.CreatePolyhedron('trRuby', { type: 1, size: 0.18 }, scene), new Vector3(0, 4.3, 0.5), mat('trRubyMat', '#ff1030', '#ff1030', 1), throne);
  glow.push(ruby);

  // The crown: an empty crown turning above the throne
  const crown = new TransformNode('trCrown', scene);
  crown.parent = root;
  crown.position = new Vector3(0, daisTop + 6.6, daisZ + 1.5);
  const crownGold = pbr('trCrownGold', '#ffd774', 1, 0.2, '#5a3608');
  place(MeshBuilder.CreateCylinder('trCrownBand', { height: 0.38, diameter: 1.3, tessellation: 32, cap: Mesh.NO_CAP, sideOrientation: Mesh.DOUBLESIDE }, scene), Vector3.Zero(), crownGold, crown);
  for (const y of [-0.19, 0.19]) {
    place(MeshBuilder.CreateTorus('trCrownRim', { diameter: 1.32, thickness: 0.07, tessellation: 32 }, scene), new Vector3(0, y, 0), crownGold, crown);
  }
  const gemMat = mat('trGem', '#ff2040', '#ff1030', 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = place(MeshBuilder.CreateCylinder('trSpike', { height: 0.55, diameterTop: 0, diameterBottom: 0.3, tessellation: 4 }, scene), new Vector3(Math.cos(a) * 0.62, 0.45, Math.sin(a) * 0.62), crownGold, crown);
    spike.rotation.y = -a;
    place(MeshBuilder.CreateSphere('trSpikeTip', { diameter: 0.12, segments: 8 }, scene), new Vector3(Math.cos(a) * 0.62, 0.75, Math.sin(a) * 0.62), crownGold, crown);
    const gem = place(MeshBuilder.CreatePolyhedron('trCrownGem', { type: 1, size: 0.07 }, scene), new Vector3(Math.cos(a) * 0.67, 0, Math.sin(a) * 0.67), gemMat, crown);
    glow.push(gem);
  }
  crown.scaling.setAll(1.3);
  // a soft halo behind the crown
  const haloMat = new StandardMaterial('trHaloMat', scene);
  haloMat.diffuseColor = Color3.Black();
  haloMat.emissiveColor = new Color3(1, 0.75, 0.3);
  const haloTex = tex(radialTexture(scene, 'trHaloTex', 'rgba(255,210,120,0.55)', 'rgba(255,160,60,0)', 128));
  haloMat.opacityTexture = haloTex;
  haloMat.emissiveTexture = haloTex;
  haloMat.disableLighting = true;
  haloMat.backFaceCulling = false;
  mats.push(haloMat);
  const halo = place(MeshBuilder.CreatePlane('trHalo', { size: 5.5 }, scene), new Vector3(0, daisTop + 6.6, daisZ + 2.6), haloMat);
  halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
  // a shaft of light falling on the throne
  const shaftMat = new StandardMaterial('trShaftMat', scene);
  shaftMat.diffuseColor = Color3.Black();
  shaftMat.emissiveColor = new Color3(1, 0.82, 0.45);
  shaftMat.alpha = 0.04;
  shaftMat.disableLighting = true;
  shaftMat.backFaceCulling = false;
  mats.push(shaftMat);
  place(MeshBuilder.CreateCylinder('trShaft', { height: 11, diameterTop: 1.2, diameterBottom: 5.2, tessellation: 24, cap: Mesh.NO_CAP }, scene), new Vector3(0, 6.4, daisZ + 1.2), shaftMat);

  // Walls
  const stoneMat = pbr('trStoneMat', '#ffffff', 0, 0.88);
  const st = tex(stoneTexture(scene));
  st.uScale = 6;
  st.vScale = 3;
  stoneMat.albedoTexture = st;
  const sn = tex(normalMap(scene, 'trStoneN', 512, 512, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 512, 512);
    const ph = 64;
    for (let row = 0; row < 8; row++) {
      for (let x = row % 2 ? -64 : 0; x < 512; x += 128) {
        const g = c.createLinearGradient(0, row * ph, 0, row * ph + ph);
        g.addColorStop(0, '#999'); g.addColorStop(0.15, '#eee'); g.addColorStop(0.85, '#ddd'); g.addColorStop(1, '#888');
        c.fillStyle = g;
        c.fillRect(x + 3, row * ph + 3, 122, ph - 6);
      }
    }
    grain(c, 512, 512, 11, 0.35);
  }, 2.5));
  sn.uScale = 6;
  sn.vScale = 3;
  stoneMat.bumpTexture = sn;
  place(MeshBuilder.CreatePlane('trBackWall', { width: 34, height: 14 }, scene), new Vector3(0, 7, 14), stoneMat);
  for (const x of [-15, 15]) {
    const sw = place(MeshBuilder.CreatePlane('trSideWall', { width: 30, height: 14 }, scene), new Vector3(x, 7, 1), stoneMat);
    sw.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
  }
  const fw = place(MeshBuilder.CreatePlane('trFrontWall', { width: 34, height: 14 }, scene), new Vector3(0, 7, -13), stoneMat);
  fw.rotation.y = Math.PI;
  const ceil = place(MeshBuilder.CreatePlane('trCeil', { width: 34, height: 30 }, scene), new Vector3(0, 13, 1), mat('trCeilMat', '#08060a'));
  ceil.rotation.x = -Math.PI / 2;
  // gold cornice along the back wall
  place(MeshBuilder.CreateBox('trCornice', { width: 30, height: 0.12, depth: 0.1 }, scene), new Vector3(0, 10.5, 13.9), goldBright);

  // Great banner behind the throne, smaller banners between the windows
  const bigBanner = mat('trBigBanner', '#ffffff', '#1a0306', 0.05);
  bigBanner.diffuseTexture = tex(bannerTexture(scene, 'trBannerTex'));
  bigBanner.diffuseTexture.hasAlpha = true;
  bigBanner.useAlphaFromDiffuseTexture = true;
  bigBanner.backFaceCulling = false;
  const banners: Mesh[] = [];
  banners.push(place(MeshBuilder.CreatePlane('trBanner', { width: 4.2, height: 10.5 }, scene), new Vector3(0, 7.6, 13.85), bigBanner));
  for (const x of [-9, 9]) banners.push(place(MeshBuilder.CreatePlane('trBannerS', { width: 2.2, height: 5.5 }, scene), new Vector3(x, 7.2, 13.85), bigBanner));
  // banners hung down the side walls
  for (const z of [-2, 5]) {
    for (const x of [-14.9, 14.9]) {
      const b = place(MeshBuilder.CreatePlane('trBannerSide', { width: 2.2, height: 5.5 }, scene), new Vector3(x, 7.2, z), bigBanner);
      b.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
      banners.push(b);
    }
  }
  // gold rods holding the banners
  place(MeshBuilder.CreateCylinder('trRod', { height: 4.8, diameter: 0.1 }, scene), new Vector3(0, 12.9, 13.8), goldBright).rotation.z = Math.PI / 2;

  // Moonlit arched windows
  const winMat = new StandardMaterial('trWinMat', scene);
  const wt = tex(windowTexture(scene));
  winMat.diffuseColor = Color3.Black();
  winMat.emissiveTexture = wt;
  winMat.opacityTexture = wt;
  winMat.disableLighting = true;
  mats.push(winMat);
  for (const x of [-5.4, 5.4, -12.4, 12.4]) {
    const w = place(MeshBuilder.CreatePlane('trWindow', { width: 2.4, height: 6 }, scene), new Vector3(x, 6.8, 13.9), winMat);
    glow.push(w);
  }
  // moonbeams slanting in from the windows
  const rayMat = new StandardMaterial('trRayMat', scene);
  rayMat.diffuseColor = Color3.Black();
  rayMat.emissiveColor = new Color3(0.55, 0.65, 1);
  rayMat.alpha = 0.02;
  rayMat.disableLighting = true;
  rayMat.backFaceCulling = false;
  mats.push(rayMat);
  for (const x of [-5.4, 5.4]) {
    const ray = place(MeshBuilder.CreateBox('trRay', { width: 1.6, height: 0.02, depth: 9 }, scene), new Vector3(x, 5, 10), rayMat);
    ray.rotation.x = -0.55;
  }

  // Pillars: dark marble shafts with gold bases, bands and capitals
  for (const z of [3.5, 8, 12.5]) {
    for (const x of [-8.6, 8.6]) {
      place(MeshBuilder.CreateCylinder('trPillar', { height: 12, diameter: 1.05, tessellation: 40 }, scene), new Vector3(x, 6, z), darkMarble);
      place(MeshBuilder.CreateBox('trPillarBase', { width: 1.5, height: 0.6, depth: 1.5 }, scene), new Vector3(x, 0.3, z), gold);
      place(MeshBuilder.CreateBox('trPillarCap', { width: 1.5, height: 0.5, depth: 1.5 }, scene), new Vector3(x, 10.6, z), gold);
      for (const y of [0.8, 3.6, 10.2]) {
        place(MeshBuilder.CreateTorus('trBand', { diameter: 1.08, thickness: 0.08, tessellation: 24 }, scene), new Vector3(x, y, z), goldBright);
      }
    }
  }

  // Braziers flanking the dais and the carpet, with firelight
  const flameTex = tex(radialTexture(scene, 'trFlameTex', 'rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64));
  const particles: ParticleSystem[] = [];
  const brazierSpots = [new Vector3(-4.2, 0, 7.2), new Vector3(4.2, 0, 7.2), new Vector3(-6.4, 0, 3.4), new Vector3(6.4, 0, 3.4)];
  brazierSpots.forEach((p, i) => {
    place(MeshBuilder.CreateCylinder('trBrazierStand', { height: 1.3, diameterTop: 0.18, diameterBottom: 0.5, tessellation: 12 }, scene), new Vector3(p.x, 0.65, p.z), iron);
    place(MeshBuilder.CreateCylinder('trBrazierBowl', { height: 0.35, diameterTop: 0.95, diameterBottom: 0.35, tessellation: 20 }, scene), new Vector3(p.x, 1.45, p.z), gold);
    const coals = place(MeshBuilder.CreateCylinder('trCoals', { height: 0.04, diameter: 0.85, tessellation: 20 }, scene), new Vector3(p.x, 1.6, p.z), mat('trCoalMat' + i, '#200400', '#ff5010'));
    glow.push(coals);
    const light = new PointLight('trFire' + i, new Vector3(p.x, 2.2, p.z), scene);
    light.diffuse = new Color3(1, 0.55, 0.2);
    light.intensity = 0.7;
    light.range = i < 2 ? 7 : 6;
    fires.push(light);
    const fire = new ParticleSystem('trFlames' + i, quality === 'low' ? 40 : 110, scene);
    fire.particleTexture = flameTex;
    fire.emitter = new Vector3(p.x, 1.6, p.z);
    fire.minEmitBox = new Vector3(-0.3, 0, -0.3);
    fire.maxEmitBox = new Vector3(0.3, 0.05, 0.3);
    fire.color1 = new Color4(1, 0.65, 0.2, 0.9);
    fire.color2 = new Color4(1, 0.3, 0.05, 0.8);
    fire.colorDead = new Color4(0.3, 0.02, 0, 0);
    fire.minSize = 0.25;
    fire.maxSize = 0.6;
    fire.minLifeTime = 0.35;
    fire.maxLifeTime = 0.8;
    fire.emitRate = quality === 'low' ? 45 : 110;
    fire.direction1 = new Vector3(-0.15, 1, -0.15);
    fire.direction2 = new Vector3(0.15, 1.6, 0.15);
    fire.minEmitPower = 0.6;
    fire.maxEmitPower = 1.2;
    fire.gravity = new Vector3(0, 0.6, 0);
    fire.blendMode = ParticleSystem.BLENDMODE_ADD;
    fire.preWarmCycles = 60;
    fire.start();
    particles.push(fire);
  });

  // Chandeliers: gold rings of candles hanging from chains
  const candleFlame = mat('trCandleFlame', '#000000', '#ffc060');
  const chandeliers: TransformNode[] = [];
  for (const z of [1.5, 7.5]) {
    const ch = new TransformNode('trChandelier', scene);
    ch.parent = root;
    ch.position = new Vector3(0, 9.2, z);
    place(MeshBuilder.CreateCylinder('trChain', { height: 3.8, diameter: 0.05 }, scene), new Vector3(0, 1.9, 0), iron, ch);
    place(MeshBuilder.CreateTorus('trChRing', { diameter: 3, thickness: 0.1, tessellation: 40 }, scene), Vector3.Zero(), gold, ch);
    place(MeshBuilder.CreateTorus('trChRing2', { diameter: 1.7, thickness: 0.08, tessellation: 32 }, scene), new Vector3(0, -0.45, 0), gold, ch);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = i % 2 ? 1.5 : 1.5;
      place(MeshBuilder.CreateCylinder('trCandle', { height: 0.28, diameter: 0.07 }, scene), new Vector3(Math.cos(a) * r, 0.18, Math.sin(a) * r), mat('trWax' + z + i, '#efe6d4', '#2a2218'), ch);
      const f = place(MeshBuilder.CreateSphere('trCandleFlame', { diameter: 0.09, segments: 6 }, scene), new Vector3(Math.cos(a) * r, 0.37, Math.sin(a) * r), candleFlame, ch);
      f.scaling.y = 1.8;
      glow.push(f);
    }
    chandeliers.push(ch);
  }
  const chLight = new PointLight('trChLight', new Vector3(0, 8.6, 4.5), scene);
  chLight.diffuse = new Color3(1, 0.8, 0.55);
  chLight.intensity = 0.55;
  chLight.range = 14;

  // Haze and drifting gold dust
  if (quality !== 'low') {
    const smoke = new ParticleSystem('trHaze', quality === 'ultra' ? 110 : 60, scene);
    smoke.particleTexture = tex(smokeTexture(scene));
    smoke.emitter = new Vector3(0, 0.2, 4);
    smoke.minEmitBox = new Vector3(-12, 0, -4);
    smoke.maxEmitBox = new Vector3(12, 0.5, 8);
    smoke.color1 = new Color4(0.45, 0.25, 0.15, 0.12);
    smoke.color2 = new Color4(0.3, 0.1, 0.12, 0.1);
    smoke.colorDead = new Color4(0, 0, 0, 0);
    smoke.minSize = 3;
    smoke.maxSize = 6;
    smoke.minLifeTime = 7;
    smoke.maxLifeTime = 12;
    smoke.emitRate = quality === 'ultra' ? 10 : 6;
    smoke.direction1 = new Vector3(-0.15, 0.03, 0);
    smoke.direction2 = new Vector3(0.15, 0.1, 0.1);
    smoke.minEmitPower = 0.1;
    smoke.maxEmitPower = 0.25;
    smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    smoke.preWarmCycles = 300;
    smoke.start();
    particles.push(smoke);
  }
  const dust = new ParticleSystem('trDust', quality === 'low' ? 80 : 260, scene);
  dust.particleTexture = tex(radialTexture(scene, 'trDustTex'));
  dust.emitter = new Vector3(0, 4, 5);
  dust.minEmitBox = new Vector3(-12, -4, -7);
  dust.maxEmitBox = new Vector3(12, 5, 8);
  dust.color1 = new Color4(1, 0.82, 0.4, 0.85);
  dust.color2 = new Color4(1, 0.6, 0.25, 0.6);
  dust.colorDead = new Color4(0, 0, 0, 0);
  dust.minSize = 0.025;
  dust.maxSize = 0.07;
  dust.minLifeTime = 5;
  dust.maxLifeTime = 9;
  dust.emitRate = quality === 'low' ? 10 : 30;
  dust.gravity = new Vector3(0, -0.015, 0);
  dust.direction1 = new Vector3(-0.08, -0.04, -0.05);
  dust.direction2 = new Vector3(0.08, 0.08, 0.05);
  dust.blendMode = ParticleSystem.BLENDMODE_ADD;
  dust.preWarmCycles = 200;
  dust.start();
  particles.push(dust);

  if (mirror) mirror.renderList = [];

  // Warm firelit surroundings for the metal and polished stone to reflect (restored when the arena is disposed)
  const prevEnv = scene.environmentTexture;
  const env = createStudioEnvironment(scene, [0.85, 0.42, 0.14]);
  scene.environmentTexture = env;

  const crownY = crown.position.y;
  const arena: Arena = {
    id: 'throne-room',
    root,
    shadow,
    mirror,
    glow,
    update(t, _beat, hype, surge) {
      crown.rotation.y = t * 0.45;
      crown.position.y = crownY + Math.sin(t * 0.9) * 0.12;
      crown.rotation.z = Math.sin(t * 0.6) * 0.05;
      fires.forEach((f, i) => {
        const flick = Math.sin(t * 13 + i * 2.1) * 0.08 + Math.sin(t * 7.3 + i) * 0.06;
        f.intensity = 0.65 + flick + hype * 0.25 + (surge ? surge.strength * 0.6 : 0);
        if (surge) f.diffuse = Color3.Lerp(new Color3(1, 0.55, 0.2), new Color3(...surge.color), surge.strength);
      });
      throneLight.intensity = 0.75 + Math.sin(t * 0.9) * 0.08 + (surge ? surge.strength * 0.8 : 0);
      for (const c of chandeliers) c.rotation.y = Math.sin(t * 0.25) * 0.08;
      banners.forEach((b, i) => {
        b.rotation.z = Math.sin(t * 0.8 + i) * 0.006;
      });
      shaftMat.alpha = 0.035 + Math.sin(t * 0.7) * 0.01 + hype * 0.02;
    },
    setRenderList(meshes) {
      if (mirror) mirror.renderList = meshes;
      if (shadow) {
        const map = shadow.getShadowMap();
        if (map) map.renderList = meshes;
      }
    },
    dispose() {
      if (scene.environmentTexture === env) scene.environmentTexture = prevEnv;
      env.dispose();
      particles.forEach((p) => p.dispose());
      shadow?.dispose();
      mirror?.dispose();
      [hemi, key, moon, throneLight, chLight, ...fires].forEach((l) => l.dispose());
      root.dispose(false, true);
      mats.forEach((m) => m.dispose());
      texes.forEach((x) => x.dispose());
    },
  };
  return arena;
}
