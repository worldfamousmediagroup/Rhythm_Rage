import type { FighterDef } from '../../combat/types';
import { PHANTOM } from './phantom';
import { EMPRESS } from './empress';

/**
 * Character registry for the PUBLIC build. Only original fictional fighters.
 * The six-fighter prototype roster is listed; unfinished ones are shown as locked.
 * (Any future licensed roster is tracked privately in docs/private and is never
 * imported into the game build.)
 */
export interface RosterEntry {
  id: string;
  name: string;
  archetype: string;
  gender: 'male' | 'female';
  def?: FighterDef;
}

export const ROSTER: RosterEntry[] = [
  { id: 'phantom', name: 'THE PHANTOM', archetype: 'Evasive dance fighter', gender: 'male', def: PHANTOM },
  { id: 'empress', name: 'THE EMPRESS', archetype: 'Powerful offense', gender: 'female', def: EMPRESS },
  { id: 'flashpoint', name: 'FLASHPOINT', archetype: 'All-rounder', gender: 'female' },
  { id: 'landslide', name: 'LANDSLIDE', archetype: 'Grappler / heavyweight', gender: 'male' },
  { id: 'volta', name: 'VOLTA', archetype: 'Rushdown kickboxer', gender: 'female' },
  { id: 'smokescreen', name: 'SMOKESCREEN', archetype: 'Trickster', gender: 'male' },
];

export const PLAYABLE: FighterDef[] = ROSTER.filter((r) => r.def?.playable).map((r) => r.def!);

export function getFighter(id: string): FighterDef {
  const f = PLAYABLE.find((d) => d.id === id);
  if (!f) throw new Error(`Unknown or unavailable fighter: ${id}`);
  return f;
}
