import { describe, expect, it } from 'vitest';
import { projectUV, solveCamera } from '../../src/arenas/backdropProjection';

describe('arena backdrop projection', () => {
  const p = { aspect: 1672 / 941, horizon: 0.6, floor: 0.76 };
  const c = solveCamera(p);
  it('puts the fighting spot on the painted stage centre', () => {
    const [u, v] = projectUV(c, 0, 0, 0);
    expect(u).toBeCloseTo(0.5, 5);
    expect(v).toBeCloseTo(0.76, 3);
  });
  it('puts the floor/wall seam on the painted horizon', () => {
    const [, v] = projectUV(c, 0, 0, c.wallZ);
    expect(v).toBeCloseTo(0.6, 3);
    expect(c.wallZ).toBeGreaterThan(4);
  });
  it('maps the stage edges inside the painting', () => {
    for (const x of [-6.5, 6.5]) {
      const [u] = projectUV(c, x, 0, 0);
      expect(u).toBeGreaterThan(0);
      expect(u).toBeLessThan(1);
    }
    const [, top] = projectUV(c, 0, 8, c.wallZ);
    expect(top).toBeGreaterThan(0);
  });
});

import { ARENAS, RANDOM_ARENA, resolveArena } from '../../src/data/arenas';
describe('arena list', () => {
  it('random resolves to a real playable arena', () => {
    for (const r of [0, 0.3, 0.99]) {
      const id = resolveArena(RANDOM_ARENA, () => r);
      expect(id).not.toBe(RANDOM_ARENA);
      expect(ARENAS.find((a) => a.id === id)?.playable).toBe(true);
    }
    expect(resolveArena('studio')).toBe('studio');
  });
  it('has no unplayable placeholder entries', () => {
    expect(ARENAS.every((a) => a.playable)).toBe(true);
  });
});
