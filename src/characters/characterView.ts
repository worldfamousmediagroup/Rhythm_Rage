import type { AbstractMesh, Mesh, TransformNode } from '@babylonjs/core';
import type { AnimInput } from '../animations/poses';
import type { FighterDef } from '../combat/types';

/**
 * What the renderer needs from a fighter's visual representation.
 * Implemented by the realistic skinned model (SkinnedCharacter) and by the
 * procedural fallback (ProceduralCharacter). Combat code never sees either.
 */
export interface CharacterView {
  readonly root: TransformNode;
  readonly meshes: AbstractMesh[];
  readonly glowMeshes: Mesh[];
  readonly def: FighterDef;
  readonly kind: 'skinned' | 'procedural';
  /**
   * Advance the visual pose for this render frame.
   * @param snap how quickly to blend (0 = frozen this frame, 1 = default rate)
   */
  animate(input: AnimInput, dt: number, snap: number): void;
  dispose(): void;
}
