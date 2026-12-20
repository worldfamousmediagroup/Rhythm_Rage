/**
 * Arcade mode: one fighter climbs a ladder of six CPU rivals that get harder, then faces the final boss.
 * Pure data and rules (no UI, no Babylon) so it can be unit-tested.
 */

export const ARCADE_RIVALS = 6;
export const ARCADE_BOSS = 'the-executive';
/** Highest CPU difficulty index (Legend). */
const MAX_DIFFICULTY = 4;

export interface ArcadeStage {
  opponent: string;
  arena: string;
  difficulty: number;
  boss: boolean;
}

export interface ArcadeRun {
  fighter: string;
  costume: number;
  /** Difficulty the player chose for the first fight. */
  startDifficulty: number;
  stages: ArcadeStage[];
  /** The fight being played now (or next). */
  index: number;
  /** Times the player continued after a loss. */
  continues: number;
  /** Fights won in this run. */
  wins: number;
  state: 'ladder' | 'fighting' | 'won' | 'lost' | 'cleared';
}

/** Difficulty of fight `i`: rises by one step every two fights; the boss is at least Hard. */
export function stageDifficulty(start: number, i: number, boss: boolean): number {
  if (boss) return Math.min(MAX_DIFFICULTY, Math.max(3, start + 2));
  return Math.min(MAX_DIFFICULTY, start + Math.floor(i / 2));
}

/**
 * Six different rivals (never the player's own fighter), each on its own arena where possible, then the boss.
 * `pool` is the ids a CPU can play; `arenas` the real arena ids.
 */
export function buildLadder(fighter: string, pool: string[], arenas: string[], start: number, rand: () => number = Math.random, hasBoss = true): ArcadeStage[] {
  const shuffle = <T,>(a: T[]): T[] => {
    const out = [...a];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const rivals = shuffle(pool.filter((id) => id !== fighter && id !== ARCADE_BOSS));
  while (rivals.length && rivals.length < ARCADE_RIVALS) rivals.push(...rivals.slice(0, ARCADE_RIVALS - rivals.length));
  const stages = shuffle(arenas);
  const out: ArcadeStage[] = rivals.slice(0, ARCADE_RIVALS).map((opponent, i) => ({
    opponent, arena: stages[i % Math.max(1, stages.length)] ?? 'underground', difficulty: stageDifficulty(start, i, false), boss: false,
  }));
  if (hasBoss) out.push({ opponent: ARCADE_BOSS, arena: arenas.includes('underground') ? 'underground' : stages[0] ?? 'underground', difficulty: stageDifficulty(start, ARCADE_RIVALS, true), boss: true });
  return out;
}

export function newRun(fighter: string, costume: number, startDifficulty: number, stages: ArcadeStage[]): ArcadeRun {
  return { fighter, costume, startDifficulty, stages, index: 0, continues: 0, wins: 0, state: 'ladder' };
}

/** Apply the result of the current fight. A draw counts as a loss (the player can continue). */
export function arcadeResult(run: ArcadeRun, won: boolean): ArcadeRun {
  if (!won) return { ...run, state: 'lost' };
  const wins = run.wins + 1;
  const last = run.index >= run.stages.length - 1;
  return { ...run, wins, state: last ? 'cleared' : 'won' };
}

/** After a win: move on to the next rung. */
export function arcadeAdvance(run: ArcadeRun): ArcadeRun {
  return { ...run, index: Math.min(run.stages.length - 1, run.index + 1), state: 'ladder' };
}

/** After a loss: try the same fight again. */
export function arcadeContinue(run: ArcadeRun): ArcadeRun {
  return { ...run, continues: run.continues + 1, state: 'ladder' };
}

/** Arcade wins needed per fighter before that fighter's Encore Final Judgment would unlock. */
export const ENCORE_ARCADE_WINS = 10;
