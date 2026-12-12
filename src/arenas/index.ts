import type { Scene } from '@babylonjs/core';
import type { GraphicsQuality } from '../settings/settings';
import { buildUnderground, type Arena } from './underground';
import { buildRecordingStudio } from './recordingStudio';

export type { Arena } from './underground';

/** Builders for every arena that is actually implemented (see src/data/arenas for the list shown in menus). */
export const ARENA_BUILDERS: Record<string, (scene: Scene, quality: GraphicsQuality) => Arena> = {
  underground: buildUnderground,
  studio: buildRecordingStudio,
};

export function buildArena(id: string, scene: Scene, quality: GraphicsQuality): Arena {
  return (ARENA_BUILDERS[id] ?? buildUnderground)(scene, quality);
}
