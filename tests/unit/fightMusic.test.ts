import { describe, expect, it } from 'vitest';
import { FIGHT_TRACKS, pickTrack } from '../../src/audio/audioEngine';
import fightMusic from '../../src/data/fightMusic.json';

describe('fight music', () => {
  it('has no R&B fight beats (retired by the owner); only the private fight theme may play', () => {
    expect(fightMusic).toEqual([]);
    expect(FIGHT_TRACKS.length).toBeLessThanOrEqual(1);
  });
  it('never repeats the previous track and covers every track', () => {
    const seen = new Set<number>();
    let last = -1;
    for (let k = 0; k < 2000; k++) {
      const i = pickTrack(14, last);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(14);
      expect(i).not.toBe(last);
      seen.add(i);
      last = i;
    }
    expect(seen.size).toBe(14);
  });
  it('handles edge cases', () => {
    expect(pickTrack(0, -1)).toBe(-1);
    expect(pickTrack(1, 0)).toBe(0);
    expect(pickTrack(3, 2, () => 0.9999)).toBe(1);
    expect(pickTrack(3, 0, () => 0)).toBe(1);
  });
});
