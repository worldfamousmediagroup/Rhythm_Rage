import { describe, expect, it } from 'vitest';
import { CpuController, DIFFICULTIES } from '../../src/ai/cpu';
import { makeSim, skipIntro } from './helpers';
import { Btn } from '../../src/combat/types';

function playMatch(diffIdx: number, frames = 60 * 60, seed = 7) {
  const sim = makeSim();
  const cpu = new CpuController(1, DIFFICULTIES[diffIdx], sim.fighters[1].def.ai, seed);
  let attacks = 0, blocks = 0;
  for (let i = 0; i < frames && sim.phase !== 'matchOver'; i++) {
    const bits = cpu.update(sim);
    if (bits & (Btn.LP | Btn.HP | Btn.LK | Btn.HK)) attacks++;
    if (bits & Btn.Block) blocks++;
    // P1 is a simple "pressure" bot: walk in and jab.
    const p1 = i % 20 < 14 ? Btn.Right : i % 20 === 15 ? Btn.LP : 0;
    sim.step([p1, bits]);
  }
  return { sim, attacks, blocks };
}

describe('CPU opponent', () => {
  it('has five difficulty levels', () => {
    expect(DIFFICULTIES.map((d) => d.name)).toEqual(['Beginner', 'Easy', 'Normal', 'Hard', 'Legend']);
  });

  it('higher levels react faster and make fewer mistakes, without stat boosts', () => {
    for (let i = 1; i < DIFFICULTIES.length; i++) {
      expect(DIFFICULTIES[i].reaction).toBeLessThan(DIFFICULTIES[i - 1].reaction);
      expect(DIFFICULTIES[i].errorRate).toBeLessThan(DIFFICULTIES[i - 1].errorRate);
    }
    // Damage is never part of difficulty.
    for (const d of DIFFICULTIES) expect(Object.keys(d)).not.toContain('damage');
  });

  it('never reacts faster than its reaction delay allows (no input reading)', () => {
    const sim = makeSim();
    skipIntro(sim);
    const cpu = new CpuController(1, DIFFICULTIES[4], sim.fighters[1].def.ai, 1);
    // Feed a few frames, then P1 starts an attack: the CPU cannot see it until `reaction` frames later.
    const seen = (cpu as unknown as { seen(): unknown }).seen.bind(cpu);
    for (let i = 0; i < DIFFICULTIES[4].reaction - 1; i++) {
      cpu.update(sim);
      sim.step([0, 0]);
    }
    expect(seen()).toBeNull();
  });

  it('moves, attacks and blocks during a match', () => {
    const { attacks, blocks, sim } = playMatch(2);
    expect(attacks).toBeGreaterThan(5);
    expect(blocks).toBeGreaterThan(0);
    expect(sim.fighters[0].health).toBeLessThan(sim.fighters[0].maxHealth);
  });

  it('Legend beats Beginner more often than not (smarter decisions)', () => {
    let legendWins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const sim = makeSim();
      const a = new CpuController(0, DIFFICULTIES[4], sim.fighters[0].def.ai, seed);
      const b = new CpuController(1, DIFFICULTIES[0], sim.fighters[1].def.ai, seed * 31);
      for (let i = 0; i < 60 * 60 * 6 && sim.phase !== 'matchOver'; i++) sim.step([a.update(sim), b.update(sim)]);
      if (sim.matchWinner === 0) legendWins++;
    }
    expect(legendWins).toBeGreaterThanOrEqual(4);
  });
});
