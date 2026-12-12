import { describe, expect, it } from 'vitest';
import { IMPACT_LENGTH, renderImpact, type ImpactKind } from '../../src/audio/impactSynth';

const kinds: ImpactKind[] = ['light', 'heavy', 'block', 'slam'];
const rms = (x: Float32Array, a: number, b: number) => {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
};

describe('contact sound synthesis', () => {
  for (const k of kinds) {
    it(`${k}: finite, normalised, front-loaded`, () => {
      const sr = 48000;
      const x = renderImpact(k, sr, 1);
      expect(x.length).toBe(Math.floor(IMPACT_LENGTH[k] * sr));
      let peak = 0;
      let peakAt = 0;
      for (let i = 0; i < x.length; i++) {
        expect(Number.isFinite(x[i])).toBe(true);
        if (Math.abs(x[i]) > peak) { peak = Math.abs(x[i]); peakAt = i; }
      }
      expect(peak).toBeGreaterThan(0.85);
      expect(peak).toBeLessThanOrEqual(0.9001);
      expect(peakAt / sr).toBeLessThan(0.03); // the hit lands immediately
      const n = x.length;
      expect(rms(x, n - Math.floor(n / 10), n)).toBeLessThan(rms(x, 0, Math.floor(n / 10)) * 0.1); // and dies away
      expect(Math.abs(x[n - 1])).toBeLessThan(0.01); // no click at the end
    });
  }
  it('variants differ and are deterministic', () => {
    const a = renderImpact('heavy', 44100, 1);
    const b = renderImpact('heavy', 44100, 2);
    const a2 = renderImpact('heavy', 44100, 1);
    expect(Array.from(a.slice(0, 2000))).toEqual(Array.from(a2.slice(0, 2000)));
    let diff = 0;
    for (let i = 0; i < 4000; i++) diff += Math.abs(a[i] - b[i]);
    expect(diff).toBeGreaterThan(10);
  });
  it('heavy hits carry more low end and last longer than light hits', () => {
    const sr = 44100;
    const l = renderImpact('light', sr, 3);
    const h = renderImpact('heavy', sr, 3);
    expect(rms(h, Math.floor(0.08 * sr), Math.floor(0.15 * sr))).toBeGreaterThan(rms(l, Math.floor(0.08 * sr), Math.floor(0.15 * sr)) * 1.5);
  });
});
