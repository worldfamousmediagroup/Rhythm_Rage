import { describe, expect, it } from 'vitest';
import { Btn, type FighterDef, type MoveData } from '../../src/combat/types';
import * as C from '../../src/combat/constants';
import { DEFAULT_CROWN_BREAKER } from '../../src/combat/simulation';
import { PHANTOM } from '../../src/data/fighters/phantom';
import { EMPRESS } from '../../src/data/fighters/empress';
import { makeSim, place, run, skipIntro, tap } from './helpers';

const base = (over: Partial<MoveData>): MoveData => ({
  id: 'x', name: 'X', kind: 'special', anim: 'blast', startup: 10, active: 1, recovery: 20, damage: 0, chip: 0, hitstun: 0, blockstun: 0,
  hitstop: 0, pushback: 0, level: 'mid', hitbox: { x: 0, y: 0, w: 0, h: 0 }, meterGain: 0, guardDamage: 0, ...over,
});

/** PHANTOM with extra moves on Back + Special + punch / kick. */
function withMoves(pb: MoveData, kb?: MoveData, extra: MoveData[] = []): FighterDef {
  const moves = { ...PHANTOM.moves, [pb.id]: pb, ...(kb ? { [kb.id]: kb } : {}), ...Object.fromEntries(extra.map((m) => [m.id, m])) };
  return { ...PHANTOM, moves, moveMap: { ...PHANTOM.moveMap, specialPB: pb.id, ...(kb ? { specialKB: kb.id } : {}) } };
}

const BACK = Btn.Left; // p1 faces right

describe('Revenge Meter', () => {
  it('taking damage builds revenge energy', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    const b = sim.fighters[1];
    b.meter = 0;
    tap(sim, Btn.HP, 0, 30);
    const taken = b.maxHealth - b.health;
    expect(taken).toBeGreaterThan(0);
    expect(b.meter).toBeGreaterThanOrEqual(taken * C.REVENGE_PER_DAMAGE);
  });

  it('Revenge Breaker (Block + Throw while hit) frees the defender, costs two levels, once per round', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    const b = sim.fighters[1];
    b.meter = 300;
    sim.step([Btn.HP, 0]);
    let ev = run(sim, 12);
    expect(['hitstun', 'airHit']).toContain(b.state);
    ev = run(sim, 16, 0, Btn.Block | Btn.Throw);
    expect(ev.some((e) => e.type === 'revengeBreak' && e.player === 1)).toBe(true);
    expect(b.meter).toBeLessThanOrEqual(300 - C.REVENGE_BREAK_COST + 40);
    expect(b.strikeInvulnerable).toBe(true);
    expect(b.revengeUsed).toBe(true);
  });
});

describe('Overthrow Mode', () => {
  it('is limited to one use per match by default, and configurable', () => {
    for (const uses of [undefined, 2]) {
      const sim = makeSim({ overthrowUses: uses });
      skipIntro(sim);
      const a = sim.fighters[0];
      a.health = Math.floor(a.maxHealth * 0.15);
      tap(sim, Btn.Block | Btn.Super, 0, 2);
      expect(a.rage).toBeGreaterThan(0);
      a.rage = 0;
      a.resetForRound(-1.6, 1); // a new round keeps the match count
      a.state = 'idle';
      a.health = Math.floor(a.maxHealth * 0.15);
      tap(sim, Btn.Block | Btn.Super, 0, 2);
      expect(a.rage > 0).toBe(uses === 2);
    }
  });
});

describe('Crown Breaker', () => {
  it('HP + HK starts the slow guard breaker, which breaks a full guard on block', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 1.0);
    sim.step([Btn.HP | Btn.HK, Btn.Block]);
    const a = sim.fighters[0];
    expect(a.move?.id).toBe('crownBreaker');
    expect(a.move!.startup).toBeGreaterThanOrEqual(20);
    const ev = run(sim, 40, 0, Btn.Block);
    expect(ev.some((e) => e.type === 'guardBreak' && e.player === 1)).toBe(true);
  });

  it('is punishable: recovery outlasts the opponent\'s fastest normal', () => {
    expect(DEFAULT_CROWN_BREAKER.recovery).toBeGreaterThan(PHANTOM.moves.lp.startup + 10);
  });
});

describe('Perfect Counter', () => {
  it('a block pressed just before the hit leaves the defender free almost at once', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    const startup = PHANTOM.moves.hp.startup;
    sim.step([Btn.HP, 0]);
    run(sim, startup - 3);
    const ev = run(sim, 6, 0, Btn.Block);
    const blk = ev.find((e) => e.type === 'block');
    expect(blk && blk.type === 'block' && blk.perfect).toBe(true);
    run(sim, C.PERFECT_COUNTER_STUN + 16, 0, Btn.Block);
    expect(sim.fighters[1].actionable).toBe(true);
  });
});

describe('Power Clash', () => {
  const orb = base({ id: 'orb', projectile: { speed: 0.1, life: 120, box: { x: 0, y: 0.8, w: 0.5, h: 0.5 }, damage: 60, chip: 5, hitstun: 20, blockstun: 12, hitstop: 8, pushback: 0.05, guardDamage: 10 } });
  const mk = () => {
    const d = withMoves(orb);
    const sim = makeSim({ p1: d, p2: { ...d, id: 'p2' } });
    skipIntro(sim);
    place(sim, -2, 2);
    sim.step([BACK | Btn.Special | Btn.LP, Btn.Right | Btn.Special | Btn.LP]);
    let ev: ReturnType<typeof run> = [];
    for (let i = 0; i < 60 && !sim.clash; i++) ev = ev.concat(run(sim, 1));
    return { sim, ev };
  };

  it('two projectiles meeting start a clash; the faster presser wins and the projectile goes on', () => {
    const { sim } = mk();
    expect(sim.clash).not.toBeNull();
    const ev = [];
    for (let i = 0; i < C.CLASH_FRAMES + 2; i++) ev.push(...sim.step([i % 8 < 4 ? Btn.LP : 0, i % 16 === 0 ? Btn.LP : 0]));
    const end = ev.find((e) => e.type === 'clash' && e.phase === 'end');
    expect(end && end.type === 'clash' && end.winner).toBe(0);
    expect(sim.projectiles.filter((p) => p.alive).map((p) => p.owner)).toEqual([0]);
  });

  it('holding a button counts (accessible) but steady tapping beats it; a turbo is capped', () => {
    const { sim } = mk();
    for (let i = 0; i < C.CLASH_FRAMES - 1; i++) sim.step([Btn.LP, i % 2 ? Btn.LP : 0]);
    const [held, turbo] = sim.clash!.presses;
    expect(held).toBeGreaterThan(5);
    expect(turbo).toBeLessThanOrEqual(Math.ceil(C.CLASH_FRAMES / C.CLASH_TAP_GAP));
    expect(turbo).toBeGreaterThan(held);
  });
});

describe('boomerang, immobilize, lasso', () => {
  it('a boomerang projectile hits several times and returns to the thrower', () => {
    const hat = base({ id: 'hat', cooldown: 120, projectile: { speed: 0.14, life: 200, box: { x: 0, y: 0.9, w: 0.5, h: 0.4 }, damage: 30, chip: 4, hitstun: 18, blockstun: 10, hitstop: 4, pushback: 0.01, guardDamage: 6, boomerang: 3, hits: 3, hitInterval: 8 } });
    const sim = makeSim({ p1: withMoves(hat) });
    skipIntro(sim);
    place(sim, -1.5, 0.5);
    sim.step([BACK | Btn.Special | Btn.LP, 0]);
    const ev = run(sim, 160);
    expect(ev.filter((e) => e.type === 'hit' && e.attacker === 0).length).toBeGreaterThanOrEqual(2);
    expect(ev.some((e) => e.type === 'catch' && e.player === 0)).toBe(true);
    // cooldown: no second throw straight away
    expect(sim.fighters[0].cooldowns.hat).toBe(0);
  });

  it('a signature move on cooldown cannot be used again', () => {
    const hat = base({ id: 'hat', cooldown: 300, projectile: { speed: 0.3, life: 10, box: { x: 0, y: 0.9, w: 0.3, h: 0.3 }, damage: 10, chip: 0, hitstun: 10, blockstun: 5, hitstop: 0, pushback: 0, guardDamage: 0 } });
    const sim = makeSim({ p1: withMoves(hat) });
    skipIntro(sim);
    place(sim, -5, 5);
    sim.step([BACK | Btn.Special | Btn.LP, 0]);
    run(sim, 60);
    sim.step([BACK | Btn.Special | Btn.LP, 0]);
    expect(sim.fighters[0].move?.id).not.toBe('hat');
  });

  it('immobilize holds the defender, and pressing buttons escapes sooner', () => {
    const weave = base({ id: 'weave', projectile: { speed: 0.2, life: 60, box: { x: 0, y: 0.8, w: 0.5, h: 0.5 }, damage: 40, chip: 4, hitstun: 16, blockstun: 10, hitstop: 4, pushback: 0, guardDamage: 6, immobilize: 100 } });
    const held = (mash: boolean) => {
      const sim = makeSim({ p1: withMoves(weave) });
      skipIntro(sim);
      place(sim, -1.5, 0.5);
      sim.step([BACK | Btn.Special | Btn.LP, 0]);
      let n = 0;
      for (let i = 0; i < 200; i++) {
        sim.step([0, mash && i % 4 === 0 ? Btn.LP : 0]);
        if (sim.fighters[1].escapable) n++;
      }
      return n;
    };
    const still = held(false), mashed = held(true);
    expect(still).toBeGreaterThan(80);
    expect(mashed).toBeLessThan(still * 0.6);
  });

  it('a lasso pulls the rival in, then plays its scripted follow-up into a launcher', () => {
    const upper = base({ id: 'upper', anim: 'uppercut', startup: 6, active: 4, recovery: 22, damage: 90, hitstun: 30, hitstop: 12, launch: 0.24, hitbox: { x: 0.7, y: 0.8, w: 0.8, h: 1.0 }, guardDamage: 10 });
    const tease = base({ id: 'tease', anim: 'idle', startup: 30, active: 1, recovery: 0, next: 'upper' });
    const lasso = base({ id: 'lasso', anim: 'blast', startup: 16, active: 4, recovery: 24, damage: 20, hitstun: 60, hitstop: 6, pull: 0.75, onHit: 'tease', hitbox: { x: 1.8, y: 0.8, w: 2.6, h: 0.6 }, guardDamage: 5 });
    const sim = makeSim({ p1: withMoves(lasso, undefined, [tease, upper]), p2: EMPRESS });
    skipIntro(sim);
    place(sim, -1.5, 1.5);
    sim.step([BACK | Btn.Special | Btn.LP, 0]);
    const ev = run(sim, 80);
    expect(ev.some((e) => e.type === 'pull')).toBe(true);
    expect(Math.abs(sim.fighters[1].x - sim.fighters[0].x)).toBeLessThan(1.3);
    expect(ev.some((e) => e.type === 'hit' && e.moveId === 'upper')).toBe(true);
  });
});
