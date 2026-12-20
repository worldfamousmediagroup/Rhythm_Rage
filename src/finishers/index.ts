import type { FighterDef } from '../combat/types';
import { PLANNED_SLOTS, PRIMARY_FINAL_NOTES } from './catalog';
import { STAGE_FINALES } from './stage';
import type { FinisherScript } from './types';

export * from './types';
export { PLANNED_SLOTS, PRIMARY_FINAL_NOTES } from './catalog';
export { STAGE_FINALES, PLANNED_STAGE_FINALES, STAGE_FINALE_COMMAND } from './stage';
export { CommandMatcher, commandText, stepGlyph, stepsPressed } from './commands';

const BY_OWNER = new Map(PRIMARY_FINAL_NOTES.map((s) => [s.owner, s]));
/** The two original prototype fighters share the kit (and model) of their roster successors. */
const ALIAS: Record<string, string> = { phantom: 'moon-phantom', empress: 'queen-solara' };

/**
 * Developer overrides (owner tools only): per-finisher patches for the command, length, lines,
 * victory dialogue and timeline tracks, plus a switch for Stage Finales. Empty in normal play.
 */
export type FinisherOverride = Partial<Pick<FinisherScript, 'command' | 'frames' | 'victory' | 'lines' | 'camera' | 'light' | 'fx' | 'props' | 'winner' | 'loser' | 'slow' | 'name'>>;
let OVERRIDES: Record<string, FinisherOverride> = {};
let STAGE_ON = true;
export function setFinisherOverrides(o: Record<string, FinisherOverride>, stageFinales = true): void {
  OVERRIDES = o;
  STAGE_ON = stageFinales;
}
const withOverride = (s: FinisherScript | undefined): FinisherScript | undefined => (s && OVERRIDES[s.id] ? { ...s, ...OVERRIDES[s.id] } : s);

/** The primary Final Judgment a fighter performs: its own script (private legends carry theirs), else the catalog's. */
export function primaryFinalNote(def: FighterDef): FinisherScript | undefined {
  return withOverride(def.finalNote?.script ?? BY_OWNER.get(ALIAS[def.id] ?? def.id) ?? BY_OWNER.get(ALIAS[def.model] ?? def.model));
}

/** The Stage Finale for an arena, if that set supports one. */
export function stageFinale(arenaId: string | undefined): FinisherScript | undefined {
  if (!STAGE_ON) return undefined;
  return withOverride(STAGE_FINALES.find((s) => s.owner === `stage:${arenaId}` && s.available));
}

/** Every slot of a fighter for the collection: built primaries plus the planned Encore and Ultimate. */
export function finisherSlots(def: FighterDef) {
  return { primary: primaryFinalNote(def), planned: PLANNED_SLOTS(def.id) };
}
