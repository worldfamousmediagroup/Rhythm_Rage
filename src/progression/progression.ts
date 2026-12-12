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
}

export const EMPTY_PROGRESS: Progress = {
  version: 1, matches: 0, wins: 0, losses: 0, draws: 0, highestCombo: 0, knockouts: 0, perfects: 0, specials: 0, supers: 0, platinumPoints: 0, fighterUse: {},
};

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
    return { ...structuredClone(EMPTY_PROGRESS), ...JSON.parse(raw) };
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
  if (typeof parsed !== 'object' || parsed === null || parsed.version !== 1) throw new Error('Not a Rhythm & Rage save file');
  return { ...structuredClone(EMPTY_PROGRESS), ...parsed };
}
