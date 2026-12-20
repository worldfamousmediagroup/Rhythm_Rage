/**
 * Offline synthesis of physical contact sounds (punches, kicks, blocks, body slams).
 * Each sound is layered the way a recorded hit is: a short skin "crack", a mid
 * "smack" of flesh or leather, a low body "thump" with a falling pitch, and for
 * heavy hits a few bone/cloth "crunch" clicks, soft saturation and early room
 * reflections. Variants are rendered with different random seeds so repeated
 * hits never sound identical. Pure TS: no Web Audio here, so it can be unit tested.
 */

export type ImpactKind = 'light' | 'heavy' | 'block' | 'slam';

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type FilterType = 'lowpass' | 'highpass' | 'bandpass';

/** RBJ biquad, applied in place. */
function biquad(x: Float32Array, sr: number, type: FilterType, freq: number, q: number): Float32Array {
  const w = (2 * Math.PI * Math.min(freq, sr * 0.45)) / sr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (type === 'lowpass') {
    b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
  } else if (type === 'highpass') {
    b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
  } else {
    b0 = alpha; b1 = 0; b2 = -alpha;
  }
  const a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const y = (b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = xi; y2 = y1; y1 = y;
    x[i] = y;
  }
  return x;
}

interface Layer { gain: number; tau: number; attack?: number; delay?: number }

function noiseLayer(out: Float32Array, sr: number, r: () => number, l: Layer, type: FilterType, freq: number, q: number): void {
  const n = out.length;
  const buf = new Float32Array(n);
  const d0 = Math.floor((l.delay ?? 0) * sr);
  const att = Math.max(1, Math.floor((l.attack ?? 0.0008) * sr));
  for (let i = d0; i < n; i++) {
    const t = (i - d0) / sr;
    const env = Math.min(1, (i - d0) / att) * Math.exp(-t / l.tau);
    if (env < 1e-5 && i - d0 > att) break;
    buf[i] = (r() * 2 - 1) * env;
  }
  biquad(buf, sr, type, freq, q);
  if (type === 'bandpass') biquad(buf, sr, type, freq, q); // steeper skirt, less "hiss"
  for (let i = 0; i < n; i++) out[i] += buf[i] * l.gain;
}

/** Damped sine whose pitch falls from f0 toward f0*floor: the body/chest resonance. */
function thumpLayer(out: Float32Array, sr: number, l: Layer, f0: number, floor: number, pitchTau: number): void {
  let phase = 0;
  const att = Math.max(1, Math.floor((l.attack ?? 0.0015) * sr));
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    const env = Math.min(1, i / att) * Math.exp(-t / l.tau);
    if (env < 1e-5 && i > att) break;
    const f = f0 * (floor + (1 - floor) * Math.exp(-t / pitchTau));
    phase += (2 * Math.PI * f) / sr;
    out[i] += Math.sin(phase) * env * l.gain;
  }
}

/** A handful of tiny bright clicks spread over the first few tens of ms: cloth snap / bone crunch. */
function crunchLayer(out: Float32Array, sr: number, r: () => number, count: number, spread: number, gain: number): void {
  for (let c = 0; c < count; c++) {
    const at = Math.floor(r() * spread * sr);
    const len = Math.floor((0.0004 + r() * 0.0012) * sr);
    const g = gain * (0.4 + r() * 0.6) * Math.exp(-at / sr / (spread * 0.6));
    const click = new Float32Array(len * 4);
    for (let i = 0; i < len; i++) click[i] = (r() * 2 - 1) * (1 - i / len);
    biquad(click, sr, 'bandpass', 2500 + r() * 3000, 1.2);
    for (let i = 0; i < click.length && at + i < out.length; i++) out[at + i] += click[i] * g;
  }
}

function reflections(x: Float32Array, sr: number, taps: [number, number][]): void {
  const src = Float32Array.from(x);
  for (const [sec, g] of taps) {
    const d = Math.floor(sec * sr);
    for (let i = d; i < x.length; i++) x[i] += src[i - d] * g;
  }
}

function finish(x: Float32Array, sr: number, drive: number, peak = 0.9): Float32Array {
  let m = 0;
  if (drive > 0) {
    const k = 1 + drive;
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / Math.tanh(k);
  }
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  // 3 ms fade-out guard against clicks at the very end
  const f = Math.min(x.length, Math.floor(0.003 * sr));
  for (let i = 0; i < f; i++) x[x.length - 1 - i] *= i / f;
  return x;
}

export const IMPACT_LENGTH: Record<ImpactKind, number> = { light: 0.22, heavy: 0.45, block: 0.16, slam: 0.6 };

/** Render one variant of a contact sound as mono samples in [-1, 1]. */
export function renderImpact(kind: ImpactKind, sr: number, seed: number): Float32Array {
  const r = rng(seed * 7919 + kind.length * 131);
  const v = (a: number, b: number) => a + (b - a) * r();
  const out = new Float32Array(Math.floor(IMPACT_LENGTH[kind] * sr));
  switch (kind) {
    case 'light': // jab / light kick: tight skin slap over a short chest thump
      noiseLayer(out, sr, r, { gain: v(0.5, 0.7), tau: 0.0035 }, 'highpass', v(2200, 3200), 0.7);
      noiseLayer(out, sr, r, { gain: v(1.6, 2.1), tau: v(0.014, 0.02) }, 'bandpass', v(900, 1300), 0.9);
      noiseLayer(out, sr, r, { gain: v(0.9, 1.1), tau: v(0.018, 0.024) }, 'lowpass', v(300, 380), 0.7);
      thumpLayer(out, sr, { gain: v(0.75, 0.9), tau: v(0.025, 0.032) }, v(130, 150), 0.55, 0.02);
      thumpLayer(out, sr, { gain: 0.45, tau: 0.05 }, v(70, 80), 0.7, 0.04); // sub punch
      crunchLayer(out, sr, r, 5, 0.02, 0.35);
      reflections(out, sr, [[v(0.011, 0.016), 0.18], [v(0.023, 0.03), 0.1]]);
      biquad(out, sr, 'highpass', 40, 0.7);
      return finish(out, sr, 1.4);
    case 'heavy': // strong punch / kick: deep body hit, cloth and bone crunch, a bit of room
      noiseLayer(out, sr, r, { gain: v(0.6, 0.8), tau: 0.005 }, 'highpass', v(1800, 2600), 0.7);
      noiseLayer(out, sr, r, { gain: v(1.8, 2.3), tau: v(0.026, 0.036) }, 'bandpass', v(650, 900), 0.8);
      noiseLayer(out, sr, r, { gain: v(1.3, 1.6), tau: v(0.035, 0.045) }, 'lowpass', v(220, 300), 0.7);
      thumpLayer(out, sr, { gain: v(1.1, 1.3), tau: v(0.055, 0.07) }, v(100, 120), 0.5, 0.03);
      thumpLayer(out, sr, { gain: 0.9, tau: v(0.11, 0.14) }, v(52, 60), 0.65, 0.06); // deep sub boom
      crunchLayer(out, sr, r, 16, 0.06, 0.7); // bone crunch
      noiseLayer(out, sr, r, { gain: 0.12, tau: 0.06, attack: 0.01, delay: 0.01 }, 'highpass', 3500, 0.6); // cloth swish tail
      reflections(out, sr, [[v(0.013, 0.018), 0.3], [v(0.027, 0.034), 0.2], [v(0.045, 0.055), 0.12], [v(0.08, 0.1), 0.07]]);
      biquad(out, sr, 'highpass', 32, 0.7);
      return finish(out, sr, 2.6);
    case 'block': // forearm / guard: padded leather smack, short and dull, no skin crack
      noiseLayer(out, sr, r, { gain: v(1.6, 2.0), tau: v(0.01, 0.014) }, 'bandpass', v(1300, 1700), 1.4);
      noiseLayer(out, sr, r, { gain: v(0.7, 0.9), tau: v(0.02, 0.028) }, 'lowpass', v(400, 520), 0.8);
      thumpLayer(out, sr, { gain: v(0.35, 0.45), tau: v(0.025, 0.035) }, v(210, 250), 0.7, 0.02);
      crunchLayer(out, sr, r, 2, 0.01, 0.15);
      reflections(out, sr, [[v(0.009, 0.012), 0.15]]);
      biquad(out, sr, 'highpass', 90, 0.7);
      return finish(out, sr, 1.0);
    case 'slam': // body hitting the floor: big low thud, floor rattle
      noiseLayer(out, sr, r, { gain: v(0.9, 1.1), tau: v(0.03, 0.04) }, 'bandpass', v(450, 600), 0.8);
      noiseLayer(out, sr, r, { gain: v(1.6, 2.0), tau: v(0.06, 0.08) }, 'lowpass', v(160, 220), 0.7);
      thumpLayer(out, sr, { gain: 1.3, tau: v(0.1, 0.13) }, v(62, 72), 0.65, 0.05);
      crunchLayer(out, sr, r, 22, 0.14, 0.45);
      reflections(out, sr, [[v(0.018, 0.024), 0.3], [v(0.04, 0.05), 0.18], [v(0.07, 0.08), 0.1]]);
      biquad(out, sr, 'highpass', 30, 0.7);
      return finish(out, sr, 2.0);
  }
}

export const IMPACT_VARIANTS = 4;
