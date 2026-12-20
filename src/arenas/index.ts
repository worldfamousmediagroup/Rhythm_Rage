import type { Scene } from '@babylonjs/core';
import type { GraphicsQuality } from '../settings/settings';
import { buildUnderground, type Arena } from './underground';
import { buildRecordingStudio } from './recordingStudio';
import { buildThroneRoom } from './throneRoom';
import { buildBackdropArena } from './backdrop';
import { BACKDROP_ARENAS } from '../data/backdropArenaList';

export type { Arena } from './underground';

/** Builders for every arena that is actually implemented (see src/data/arenas for the list shown in menus). */
export const ARENA_BUILDERS: Record<string, (scene: Scene, quality: GraphicsQuality) => Arena> = {
  underground: buildUnderground,
  studio: buildRecordingStudio,
  'throne-room': buildThroneRoom,
  ...Object.fromEntries(BACKDROP_ARENAS.map((a) => [a.id, (scene: Scene, q: GraphicsQuality) => buildBackdropArena(a, scene, q)])),
};

export function buildArena(id: string, scene: Scene, quality: GraphicsQuality): Arena {
  return (ARENA_BUILDERS[id] ?? buildUnderground)(scene, quality);
}
