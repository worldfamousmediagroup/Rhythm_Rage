import { describe, expect, it } from 'vitest';
import { Simulation } from '../../src/combat/simulation';
import { PHANTOM } from '../../src/data/fighters/phantom';
import { EMPRESS } from '../../src/data/fighters/empress';
import { Btn, type FighterDef } from '../../src/combat/types';
import { place, run, skipIntro, tap } from './helpers';

/** A synthetic fighter whose standing light punch binds for 60 frames on a clean hit. */
function binder(): FighterDef {
  const jab = PHANTOM.moves[PHANTOM.moveMap.lp!];
  return { ...PHANTOM, id: 'test-binder', moves: { ...PHANTOM.moves, [jab.id]: { ...jab, bind: 60 } } };
}

describe('bind (chains) and last stand', () => {
  it('a binding hit stops the defender walking for a limited time', () => {
    const s = new Simulation({ p1: binder(), p2: EMPRESS, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, 0, 0.9);
    const ev = [...tap(s, Btn.LP), ...run(s, 20)];
    expect(ev.some((e) => e.type === 'ability' && 'kind' in e && e.kind === 'bind')).toBe(true);
    const b = s.fighters[1];
    expect(b.bound).toBeGreaterThan(0);
    run(s, 15); // let hitstun end
    const x0 = b.x;
    run(s, 10, 0, Btn.Right); // P2 faces left, so Right is walking back
    expect(b.x).toBeCloseTo(x0, 5);
    run(s, 70);
    expect(b.bound).toBe(0);
    const x1 = b.x;
    run(s, 10, 0, Btn.Right);
    expect(b.x).not.toBeCloseTo(x1, 3);
  });

  it('last stand cuts incoming damage only below its health threshold', () => {
    const hurtBy = (health: number) => {
      const tough: FighterDef = { ...EMPRESS, id: 'test-tough', legend: { damageMul: 1, damageReduction: 0, speedMul: 1, counterDamageMul: 1, lastStand: { threshold: 0.3, damageReduction: 0.2 } } };
      const s = new Simulation({ p1: PHANTOM, p2: tough, roundsToWin: 2, roundSeconds: 99 });
      skipIntro(s);
      place(s, 0, 0.9);
      s.fighters[1].health = health;
      tap(s, Btn.LP);
      run(s, 20);
      return health - s.fighters[1].health;
    };
    const max = new Simulation({ p1: PHANTOM, p2: EMPRESS, roundsToWin: 2, roundSeconds: 99 }).fighters[1].maxHealth;
    const full = hurtBy(max);
    const low = hurtBy(Math.round(max * 0.25));
    expect(full).toBeGreaterThan(0);
    expect(low).toBeLessThan(full);
  });
});
