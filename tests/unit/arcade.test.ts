import { describe, expect, it } from 'vitest';
import { ARCADE_BOSS, ARCADE_RIVALS, arcadeAdvance, arcadeContinue, arcadeResult, buildLadder, newRun, stageDifficulty } from '../../src/game-modes/arcade';
import { EXECUTIVE_BOSS, SELECTABLE } from '../../src/data/fighters';
import { EMPTY_PROGRESS, recordArcadeWin } from '../../src/progression/progression';

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const POOL = SELECTABLE.map((d) => d.id);
const ARENAS = ['underground', 'studio', 'a', 'b', 'c', 'd', 'e'];

describe('arcade ladder', () => {
  it('six different rivals (never yourself), each on a real arena, then the boss', () => {
    const l = buildLadder('moon-phantom', POOL, ARENAS, 1, seeded(7));
    expect(l).toHaveLength(ARCADE_RIVALS + 1);
    const rivals = l.slice(0, ARCADE_RIVALS).map((s) => s.opponent);
    expect(new Set(rivals).size).toBe(ARCADE_RIVALS);
    expect(rivals).not.toContain('moon-phantom');
    expect(rivals).not.toContain(ARCADE_BOSS);
    for (const s of l) expect(ARENAS).toContain(s.arena);
    expect(l[ARCADE_RIVALS]).toMatchObject({ opponent: ARCADE_BOSS, boss: true });
  });

  it('gets harder as you climb; the boss is at least Hard', () => {
    const l = buildLadder('gravity-x', POOL, ARENAS, 0, seeded(3));
    const d = l.map((s) => s.difficulty);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1]);
    expect(d[0]).toBe(0);
    expect(d.at(-1)).toBeGreaterThanOrEqual(3);
    expect(stageDifficulty(4, 5, false)).toBe(4); // capped at Legend
  });

  it('win moves you up, a loss lets you continue on the same rival, the boss win clears the run', () => {
    let run = newRun('titan-soul', 0, 2, buildLadder('titan-soul', POOL, ARENAS, 2, seeded(5)));
    run = arcadeResult(run, false);
    expect(run.state).toBe('lost');
    run = arcadeContinue(run);
    expect(run).toMatchObject({ index: 0, continues: 1, state: 'ladder' });
    for (let k = 0; k < run.stages.length - 1; k++) {
      run = arcadeResult(run, true);
      expect(run.state).toBe('won');
      run = arcadeAdvance(run);
    }
    run = arcadeResult(run, true);
    expect(run.state).toBe('cleared');
    expect(run.wins).toBe(run.stages.length);
  });

  it('the boss is CPU only, tougher, and labelled as a stand-in', () => {
    expect(EXECUTIVE_BOSS).toBeDefined();
    expect(EXECUTIVE_BOSS!.playable).toBe(false);
    expect(SELECTABLE.map((d) => d.id)).not.toContain(ARCADE_BOSS);
    expect(EXECUTIVE_BOSS!.physics.maxHealth).toBeGreaterThan(1200);
    expect(EXECUTIVE_BOSS!.bio).toMatch(/STAND-IN/);
  });

  it('arcade wins are recorded per fighter (Encore progress)', () => {
    let p = recordArcadeWin(structuredClone(EMPTY_PROGRESS), 'reign', false);
    p = recordArcadeWin(p, 'reign', true);
    expect(p.arcade.reign).toEqual({ wins: 2, clears: 1 });
  });
});
