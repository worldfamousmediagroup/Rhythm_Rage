import { Constants, RawCubeTexture, type BaseTexture, type Scene } from '@babylonjs/core';

/**
 * A tiny procedural environment cube (no downloads): dark club ceiling, warm
 * stage wash at the horizon, magenta/red neon bounce. Gives PBR skin, fabric
 * and metal something believable to reflect.
 */
export function createStudioEnvironment(scene: Scene, tint: [number, number, number] = [0.55, 0.12, 0.35]): BaseTexture {
  const N = 32;
  const faces: Uint8Array[] = [];
  // face order: +X, -X, +Y, -Y, +Z, -Z
  const dirOf = (f: number, u: number, v: number): [number, number, number] => {
    switch (f) {
      case 0: return [1, -v, -u];
      case 1: return [-1, -v, u];
      case 2: return [u, 1, v];
      case 3: return [u, -1, -v];
      case 4: return [u, -v, 1];
      default: return [-u, -v, -1];
    }
  };
  for (let f = 0; f < 6; f++) {
    const data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = ((x + 0.5) / N) * 2 - 1, v = ((y + 0.5) / N) * 2 - 1;
        const d = dirOf(f, u, v);
        const l = Math.hypot(d[0], d[1], d[2]);
        const dy = d[1] / l;
        const horizon = Math.exp(-dy * dy * 9);
        const top = Math.max(0, dy);
        // soft key light panel above-front, neon bounce at the horizon
        const key = Math.pow(Math.max(0, (d[1] * 0.7 - d[2] * 0.7) / l), 24) * 3;
        const r = 0.03 + horizon * tint[0] + top * 0.12 + key;
        const g = 0.025 + horizon * tint[1] + top * 0.1 + key * 0.92;
        const b = 0.04 + horizon * tint[2] + top * 0.14 + key * 0.85;
        const o = (y * N + x) * 4;
        data[o] = Math.min(255, Math.round(Math.pow(Math.min(1, r), 1 / 2.2) * 255));
        data[o + 1] = Math.min(255, Math.round(Math.pow(Math.min(1, g), 1 / 2.2) * 255));
        data[o + 2] = Math.min(255, Math.round(Math.pow(Math.min(1, b), 1 / 2.2) * 255));
        data[o + 3] = 255;
      }
    }
    faces.push(data);
  }
  const tex = new RawCubeTexture(scene, faces, N, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_UNSIGNED_BYTE, true, true, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
  tex.gammaSpace = true;
  return tex;
}
