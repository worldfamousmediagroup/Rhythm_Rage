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
  // Shrink the title until it fits with a margin (long names used to clip at the edges).
  let px = 120;
  do {
    ctx.font = `italic 900 ${px}px "Arial Black", Impact, sans-serif`;
  } while (ctx.measureText(text).width > w * 0.9 && (px -= 6) > 40);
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

function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** Warm oak planks for the studio live room. */
export function woodFloorTexture(scene: Scene): DynamicTexture {
  const w = 1024, h = 1024;
  const t = new DynamicTexture('woodFloorTex', { width: w, height: h }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  const rnd = seeded(31);
  const rows = 8;
  const ph = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * 400;
    while (x < w) {
      const len = 260 + rnd() * 380;
      const tone = 0.75 + rnd() * 0.3;
      ctx.fillStyle = `rgb(${Math.round(120 * tone)},${Math.round(74 * tone)},${Math.round(42 * tone)})`;
      ctx.fillRect(x, r * ph, len, ph);
      // grain
      for (let g = 0; g < 26; g++) {
        const gy = r * ph + rnd() * ph;
        ctx.strokeStyle = `rgba(${rnd() < 0.5 ? '40,20,8' : '190,130,80'},${0.06 + rnd() * 0.1})`;
        ctx.lineWidth = 0.6 + rnd() * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        const k = (rnd() - 0.5) * 8;
        ctx.bezierCurveTo(x + len * 0.3, gy + k, x + len * 0.6, gy - k, x + len, gy + k * 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(20,10,4,0.85)';
      ctx.fillRect(x, r * ph, 2, ph); // butt joint
      x += len;
    }
    ctx.fillStyle = 'rgba(20,10,4,0.9)';
    ctx.fillRect(0, r * ph, w, 2); // seam
  }
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.update();
  return t;
}

/** Woven fabric for acoustic panels. */
export function fabricTexture(scene: Scene, name: string, base: [number, number, number]): DynamicTexture {
  const s = 256;
  const t = new DynamicTexture(name, { width: s, height: s }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  const rnd = seeded(97);
  ctx.fillStyle = `rgb(${base.join(',')})`;
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < s; i += 2) {
    ctx.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.07})`;
    ctx.fillRect(0, i, s, 1);
    ctx.fillStyle = `rgba(255,255,255,${0.02 + rnd() * 0.04})`;
    ctx.fillRect(i, 0, 1, s);
  }
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.update();
  return t;
}

/** An original patterned rug (geometric medallion, no copied design). */
export function rugTexture(scene: Scene): DynamicTexture {
  const w = 1024, h = 512;
  const t = new DynamicTexture('rugTex', { width: w, height: h }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#4a0f16';
  ctx.fillRect(0, 0, w, h);
  const border = (inset: number, color: string, lw: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  };
  border(14, '#1a0b10', 20);
  border(34, '#b88a3a', 6);
  border(48, '#16243a', 16);
  border(64, '#b88a3a', 3);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  // small repeating diamonds in the field
  ctx.fillStyle = 'rgba(184,138,58,0.18)';
  for (let y = -200; y <= 200; y += 40) {
    for (let x = -460; x <= 460; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, y - 8); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 8); ctx.lineTo(x - 8, y);
      ctx.fill();
    }
  }
  // central medallion: a soft lozenge in muted tones
  for (let k = 0; k < 4; k++) {
    const r = 118 - k * 26;
    ctx.fillStyle = ['#2a2238', '#8c6a34', '#5a1820', '#b9a578'][k];
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rr = r * (1 + 0.08 * Math.cos(a * 6));
      ctx.lineTo(Math.cos(a) * rr * 1.7, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const rnd = seeded(5);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,230,200'},${rnd() * 0.06})`;
    ctx.fillRect(rnd() * w, rnd() * h, 2, 2);
  }
  t.update();
  return t;
}

/** Mixing console surface: fader lanes, knobs, meter bridge. */
export function consoleTexture(scene: Scene): DynamicTexture {
  const w = 1024, h = 256;
  const t = new DynamicTexture('consoleTex', { width: w, height: h }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#1c1d22';
  ctx.fillRect(0, 0, w, h);
  const ch = 32;
  const rnd = seeded(13);
  for (let i = 0; i < ch; i++) {
    const x = 8 + i * ((w - 16) / ch);
    const cw = (w - 16) / ch - 4;
    ctx.fillStyle = '#26272e';
    ctx.fillRect(x, 6, cw, h - 12);
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = ['#c8c8cc', '#d04040', '#4070d0', '#d0b040', '#c8c8cc'][k];
      ctx.beginPath();
      ctx.arc(x + cw / 2, 20 + k * 22, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(x + cw / 2 - 1.5, 135, 3, 100);
    ctx.fillStyle = '#e8e8ea';
    ctx.fillRect(x + 3, 140 + rnd() * 80, cw - 6, 9);
  }
  t.update();
  return t;
}

/** Glowing studio sign, e.g. a RECORDING light. */
export function lightSignTexture(scene: Scene, name: string, text: string, color: string): DynamicTexture {
  const w = 512, h = 128;
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#120303';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 72px "Arial Black", Impact, sans-serif';
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2 + 4);
  t.update();
  return t;
}
