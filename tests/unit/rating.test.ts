import { describe, expect, it } from 'vitest';
import { ROSTER } from '../../src/data/fighters';
import { overallRating, ROSTER_OVR_CAP } from '../../src/data/rating';

describe('overall ratings', () => {
  it('caps every regular roster fighter at 97', () => {
    const regular = ROSTER.filter((r) => r.def && !r.def.ratings);
    expect(regular.length).toBeGreaterThan(5);
    for (const r of regular) {
      const ovr = overallRating(r.def!);
      expect(ovr, r.id).toBeLessThanOrEqual(ROSTER_OVR_CAP);
      expect(ovr, r.id).toBeGreaterThanOrEqual(60);
    }
  });
  it('a fighter with its own rating keeps it', () => {
    const s = { power: 10, speed: 10, defense: 10, technique: 10, agility: 10, special: 10 };
    expect(overallRating({ stats: s })).toBe(97);
    expect(overallRating({ stats: s, ratings: { overall: 98, attributes: {} } })).toBe(98);
  });
});
