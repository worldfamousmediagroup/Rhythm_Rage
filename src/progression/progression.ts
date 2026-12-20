import type { KV } from '../settings/settings';

/** Local player progression, saved in localStorage. Platinum Points are a virtual, non-purchasable reward. */
export interface Progress {
  version: 1;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  highestCombo: number;
  knockouts: number;
  perfects: number;
  specials: number;
  supers: number;
  platinumPoints: number;
  fighterUse: Record<string, number>;
  /** Secret unlocks (kept forever once earned). */
  unlocks: Record<string, boolean>;
  /** Creator fighter unlock progress. */
  creator: CreatorProgress;
  /** Final Judgments performed in matches, by finisher id. */
  finishers: Record<string, number>;
  /** Arcade mode, by fighter id: fights won and full ladders cleared. */
  arcade: Record<string, ArcadeProgress>;
}

export interface ArcadeProgress {
  wins: number;
  clears: number;
}

export interface CreatorProgress {
  /** Current run of qualifying Play Now wins (the challenge). */
  streak: number;
  /** The challenge has been completed: the exhibition battle is open. */
  challengeDone: boolean;
  /** Which configuration the owner plays (Legendary by default). */
  mode: 'legendary' | 'competitive';
}

/** Rules of the creator unlock (data from the private creator pack; defaults keep tests self-contained). */
export interface CreatorUnlockRules {
  id: string;
  streak: number;
  minDifficulty: number;
}

export const EMPTY_PROGRESS: Progress = {
  version: 1, matches: 0, wins: 0, losses: 0, draws: 0, highestCombo: 0, knockouts: 0, perfects: 0, specials: 0, supers: 0, platinumPoints: 0, fighterUse: {},
  unlocks: {}, creator: { streak: 0, challengeDone: false, mode: 'legendary' }, finishers: {}, arcade: {},
};

/** Fills fields added after a save was written (older saves stay valid). */
function normalize(p: Partial<Progress>): Progress {
  const base = structuredClone(EMPTY_PROGRESS);
  return { ...base, ...p, unlocks: { ...(p.unlocks ?? {}) }, creator: { ...base.creator, ...(p.creator ?? {}) }, finishers: { ...(p.finishers ?? {}) }, arcade: { ...(p.arcade ?? {}) } };
}

const KEY = 'rr.progress.v1';

function storage(): KV | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadProgress(kv: KV | null = storage()): Progress {
  try {
    const raw = kv?.getItem(KEY);
    if (!raw) return structuredClone(EMPTY_PROGRESS);
    return normalize(JSON.parse(raw));
  } catch {
    return structuredClone(EMPTY_PROGRESS);
  }
}

export function saveProgress(p: Progress, kv: KV | null = storage()): void {
  try {
    kv?.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export interface MatchResult {
  fighter: string;
  /** Opponent fighter id, game mode and CPU difficulty index (used by unlock challenges). */
  opponent?: string;
  mode?: 'cpu' | 'versus' | 'training';
  difficulty?: number;
  won: boolean | null; // null = draw
  maxCombo: number;
  knockouts: number;
  perfect: boolean;
  specials: number;
  supers: number;
}

/** Points: 100 per win, 30 per loss/draw, bonuses for perfects and combos. */
export function pointsFor(r: MatchResult): number {
  let p = r.won === true ? 100 : 30;
  if (r.perfect) p += 50;
  p += Math.min(50, r.maxCombo * 5);
  p += r.supers * 10;
  return p;
}

export function recordMatch(p: Progress, r: MatchResult): { progress: Progress; earned: number } {
  const earned = pointsFor(r);
  const next: Progress = {
    ...p,
    matches: p.matches + 1,
    wins: p.wins + (r.won === true ? 1 : 0),
    losses: p.losses + (r.won === false ? 1 : 0),
    draws: p.draws + (r.won === null ? 1 : 0),
    highestCombo: Math.max(p.highestCombo, r.maxCombo),
    knockouts: p.knockouts + r.knockouts,
    perfects: p.perfects + (r.perfect ? 1 : 0),
    specials: p.specials + r.specials,
    supers: p.supers + r.supers,
    platinumPoints: p.platinumPoints + earned,
    fighterUse: { ...p.fighterUse, [r.fighter]: (p.fighterUse[r.fighter] ?? 0) + 1 },
  };
  return { progress: next, earned };
}

/**
 * Creator unlock, step by step:
 *  1. the challenge: `rules.streak` Play Now wins in a row at `rules.minDifficulty` or higher, with any other fighter
 *     (a loss or a draw at qualifying difficulty resets the run; easier matches do not count either way);
 *  2. the exhibition: beat the creator himself as the CPU opponent at qualifying difficulty -> unlocked for good.
 * Returns the new progress and what changed, for the results screen.
 */
export function applyCreatorUnlock(p: Progress, r: MatchResult, rules: CreatorUnlockRules): { progress: Progress; event?: 'streak' | 'challengeDone' | 'unlocked' } {
  if (p.unlocks[rules.id] || r.mode !== 'cpu' || (r.difficulty ?? 0) < rules.minDifficulty) return { progress: p };
  const c = { ...p.creator };
  if (r.opponent === rules.id) {
    if (c.challengeDone && r.won === true) return { progress: { ...p, unlocks: { ...p.unlocks, [rules.id]: true }, creator: c }, event: 'unlocked' };
    return { progress: p };
  }
  if (r.fighter === rules.id || c.challengeDone) return { progress: p };
  if (r.won === true) {
    c.streak += 1;
    if (c.streak >= rules.streak) {
      c.challengeDone = true;
      return { progress: { ...p, creator: c }, event: 'challengeDone' };
    }
    return { progress: { ...p, creator: c }, event: 'streak' };
  }
  c.streak = 0;
  return { progress: { ...p, creator: c } };
}

export function favoriteFighter(p: Progress): string | null {
  let best: string | null = null;
  let n = 0;
  for (const [k, v] of Object.entries(p.fighterUse)) if (v > n) { best = k; n = v; }
  return best;
}

export function exportSave(p: Progress): string {
  return JSON.stringify(p, null, 2);
}

export function importSave(json: string): Progress {
  const parsed = JSON.parse(json);
  if (typeof parsed !== 'object' || parsed === null || parsed.version !== 1) throw new Error('Not an Overthrown save file');
  return normalize(parsed);
}

/** Counts a Final Judgment performed in a match (collection progress). */
export function recordFinisher(p: Progress, id: string): Progress {
  return { ...p, finishers: { ...p.finishers, [id]: (p.finishers[id] ?? 0) + 1 } };
}

/** An Arcade fight was won (and maybe the whole ladder cleared) with this fighter. */
export function recordArcadeWin(p: Progress, fighter: string, cleared: boolean): Progress {
  const cur = p.arcade[fighter] ?? { wins: 0, clears: 0 };
  return { ...p, arcade: { ...p.arcade, [fighter]: { wins: cur.wins + 1, clears: cur.clears + (cleared ? 1 : 0) } } };
}

/** Secret achievements are kept in `unlocks` under this prefix. */
export const achievementKey = (id: string) => 'achievement:' + id;

export function hasAchievement(p: Progress, id: string): boolean {
  return !!p.unlocks[achievementKey(id)];
}

export function recordAchievement(p: Progress, id: string): Progress {
  return { ...p, unlocks: { ...p.unlocks, [achievementKey(id)]: true } };
}

/** True when the blow that decided the match was the winner's companion assist (the companion's own hit or its follow-up). */
export function wonWithCompanion(winner: { moves: Record<string, { companionChain?: boolean }>; companion?: unknown }, finalBlowMoveId: string | undefined): boolean {
  if (!winner.companion || !finalBlowMoveId) return false;
  return finalBlowMoveId === 'companion' || !!winner.moves[finalBlowMoveId]?.companionChain;
}
