import type { FighterDef } from '../combat/types';

/** Ceiling for every regular roster fighter. Only the legendary fighters rate higher. */
export const ROSTER_OVR_CAP = 97;

/**
 * Overall rating shown on cards. Legendary fighters carry their own rating; everyone else gets one
 * derived from their 1-10 display stats, capped at 97.
 */
export function overallRating(def: Pick<FighterDef, 'stats' | 'ratings'>): number {
  if (def.ratings?.overall) return def.ratings.overall;
  const s = def.stats;
  const avg = (s.power + s.speed + s.defense + s.technique + s.agility + s.special) / 6;
  return Math.min(ROSTER_OVR_CAP, Math.round(60 + avg * 3.7));
}
