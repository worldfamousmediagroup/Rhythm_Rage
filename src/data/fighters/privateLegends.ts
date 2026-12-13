import type { FighterDef } from '../../combat/types';
import type { ClipConfig } from '../../animations/clipSelect';

/**
 * Optional PRIVATE legendary fighters besides the creator (for example the creator's family), added by
 * the owner for his private build. Each lives in a git-ignored file:
 *
 *   src/private/legends/<name>.ts     exports `LEGEND: PrivateLegend`
 *   public/assets/private/*           model (.glb) and portrait / VS art
 *
 * A clone of the public repository has none, so `PRIVATE_LEGENDS` is empty and nothing changes. They are
 * ordinary selectable fighters: no unlock path (the owner asked for them to be pickable by every player).
 */
export interface PrivateLegend {
  def: FighterDef;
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
  /** Roster position: inserted right after this roster id (default: after the creator / built fighters). */
  after?: string;
}

const found = import.meta.glob<PrivateLegend>('../../private/legends/*.ts', { eager: true, import: 'LEGEND' });

export const PRIVATE_LEGENDS: PrivateLegend[] = Object.values(found).sort((a, b) => a.def.id.localeCompare(b.def.id));
