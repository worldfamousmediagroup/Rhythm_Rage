import { describe, expect, it } from 'vitest';
import { Btn } from '../../src/combat/types';
import { STALE_MIN } from '../../src/combat/constants';
import { makeSim, place, run, skipIntro, tap } from './helpers';

/** Land P1's standing light punch on a fresh, idle P2 and return the damage it did. */
function jabDamage(sim: ReturnType<typeof makeSim>) {
  place(sim, 0, 0.9);
  const b = sim.fighters[1];
  const before = b.health;
  const ev = [...tap(sim, Btn.LP), ...run(sim, 40)];
  const hit = ev.find((e) => e.type === 'hit');
  return { dmg: before - b.health, stale: hit && hit.type === 'hit' ? hit.stale ?? 0 : -1 };
}

describe('anti-spam (stale moves)', () => {
  it('repeating the same move does less and less damage, down to a floor', () => {
    const s = makeSim();
    skipIntro(s);
    const d = Array.from({ length: 7 }, () => jabDamage(s));
    expect(d[0].stale).toBe(0);
    expect(d[1].dmg).toBeLessThan(d[0].dmg);
    expect(d[3].dmg).toBeLessThan(d[1].dmg);
    expect(d[3].stale).toBe(3);
    expect(d[6].dmg).toBeGreaterThanOrEqual(Math.floor(d[0].dmg * STALE_MIN));
  });

  it('mixing in other moves restores full damage', () => {
    const s = makeSim();
    skipIntro(s);
    const first = jabDamage(s).dmg;
    for (let i = 0; i < 3; i++) jabDamage(s);
    // eight other moves push the jabs out of the recent-move list
    for (let i = 0; i < 8; i++) {
      place(s, 0, 0.9);
      tap(s, i % 2 ? Btn.LK : Btn.HK);
      run(s, 50);
    }
    expect(jabDamage(s).dmg).toBe(first);
  });

  it('the stale list resets each round', () => {
    const s = makeSim();
    skipIntro(s);
    for (let i = 0; i < 3; i++) jabDamage(s);
    expect(s.fighters[0].recentMoves.length).toBe(3);
    s.fighters[0].resetForRound(-1, 1);
    expect(s.fighters[0].recentMoves).toEqual([]);
  });
});
