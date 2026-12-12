import { DynamicTexture, Scene, Texture } from '@babylonjs/core';

/** Procedurally generated textures (no external image assets needed). */

export function radialTexture(scene: Scene, name: string, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 64): DynamicTexture {
  const t = new DynamicTexture(name, { width: size, height: size }, scene, false);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  t.hasAlpha = true;
  t.update();
  return t;
}

export function smokeTexture(scene: Scene): DynamicTexture {
  const size = 128;
  const t = new DynamicTexture('smokeTex', { width: size, height: size }, scene, false);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);
  // A few overlapping soft blobs give a wispy shape.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) {
    const x = size / 2 + (rnd() - 0.5) * size * 0.4;
    const y = size / 2 + (rnd() - 0.5) * size * 0.4;
    const r = size * (0.15 + rnd() * 0.25);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  t.hasAlpha = true;
  t.update();
  return t;
}

export function floorTexture(scene: Scene): DynamicTexture {
  const size = 512;
  const t = new DynamicTexture('floorTex', { width: size, height: size }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#0c0c11';
  ctx.fillRect(0, 0, size, size);
  const n = 8;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = 14 + ((i * 7 + j * 13) % 5) * 2;
      ctx.fillStyle = `rgb(${v},${v},${v + 5})`;
      ctx.fillRect((i * size) / n + 2, (j * size) / n + 2, size / n - 4, size / n - 4);
    }
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.update();
  return t;
}

export function brickTexture(scene: Scene): DynamicTexture {
  const w = 512, h = 256;
  const t = new DynamicTexture('brickTex', { width: w, height: h }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#0d0b0d';
  ctx.fillRect(0, 0, w, h);
  const bw = 64, bh = 24;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < h; y += bh) {
    const off = (y / bh) % 2 ? bw / 2 : 0;
    for (let x = -bw; x < w + bw; x += bw) {
      const v = 22 + Math.floor(rnd() * 14);
      ctx.fillStyle = `rgb(${v + 6},${v},${v})`;
      ctx.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
    }
  }
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.update();
  return t;
}

export function neonSignTexture(scene: Scene, text: string, sub: string): DynamicTexture {
  const w = 1024, h = 256;
  const t = new DynamicTexture('signTex', { width: w, height: h }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 120px "Arial Black", Impact, sans-serif';
  ctx.shadowColor = '#FF3030';
  ctx.shadowBlur = 30;
  ctx.strokeStyle = '#FF3030';
  ctx.lineWidth = 8;
  ctx.strokeText(text, w / 2, 140);
  ctx.fillStyle = '#ffd6d6';
  ctx.fillText(text, w / 2, 140);
  ctx.font = '700 44px "Arial", sans-serif';
  ctx.shadowColor = '#b04dff';
  ctx.fillStyle = '#e8c8ff';
  ctx.fillText(sub, w / 2, 215);
  t.hasAlpha = true;
  t.update();
  return t;
}
