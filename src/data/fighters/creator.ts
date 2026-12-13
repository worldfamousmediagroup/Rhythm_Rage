import type { FighterDef } from '../../combat/types';
import type { ClipConfig } from '../../animations/clipSelect';

/**
 * Optional CREATOR fighter: the game owner's own legendary character.
 *
 * The owner authorised his own likeness and brand for his PRIVATE build only. Everything that
 * identifies him (fighter data, name, dialogue, 3D model, portrait art, theme music) lives in
 * git-ignored files:
 *
 *   src/private/creator.ts            exports `CREATOR: CreatorPack`
 *   public/assets/private/*           model (.glb), portrait / VS art, optional theme audio
 *
 * A clone of the public repository has none of these, so `CREATOR_PACK` is undefined and the
 * game shows only the original fictional roster. This file and the systems it feeds (legendary
 * modifiers, the unlock challenge, the legendary select card) are generic.
 */
export type CreatorMode = 'legendary' | 'competitive';

export interface CreatorPack {
  /** Roster id (also the fighter id of both configurations). */
  id: string;
  /** Full-power configuration: casual, local and owner play. */
  legendary: FighterDef;
  /** Balanced configuration for any fair / ranked context (no legendary multipliers). */
  competitive: FighterDef;
  model: {
    url: string;
    height: number;
    hipHeight: number;
    pelvisRest: number[];
    materials: string[];
    clipConfig: ClipConfig;
    source: string;
  };
  /** Paths relative to BASE_URL. */
  portrait: string;
  art: string;
  /** Select-screen card text. */
  card: {
    heightLabel: string;
    weightLabel: string;
    colors: string;
    classification: string;
    voiceNote: string;
  };
  unlock: {
    challengeName: string;
    /** Consecutive Play Now wins needed, at or above `minDifficulty` (index into DIFFICULTIES). */
    streak: number;
    minDifficulty: number;
    exhibitionName: string;
    /** Steps that are part of the design but not playable in this build (shown, not required). */
    futureSteps: string[];
    /** Owner choice: the fighter starts unlocked (the owner panel can still lock him again). */
    startUnlocked?: boolean;
  };
  /** Optional theme played when he fights (owner-supplied audio, path relative to BASE_URL). */
  theme?: { name: string; url?: string };
}

const found = import.meta.glob<CreatorPack>('../../private/creator.ts', { eager: true, import: 'CREATOR' });

export const CREATOR_PACK: CreatorPack | undefined = Object.values(found)[0];

export function creatorDef(mode: CreatorMode): FighterDef | undefined {
  if (!CREATOR_PACK) return undefined;
  return mode === 'competitive' ? CREATOR_PACK.competitive : CREATOR_PACK.legendary;
}

export function isCreator(id: string | undefined): boolean {
  return !!CREATOR_PACK && id === CREATOR_PACK.id;
}

/** Unlocked if earned or granted, or by default when the pack says so (an explicit `false` re-locks). */
export function creatorUnlocked(unlocks: Record<string, boolean>): boolean {
  if (!CREATOR_PACK) return false;
  return unlocks[CREATOR_PACK.id] ?? !!CREATOR_PACK.unlock.startUnlocked;
}
