import type { Scene } from '@babylonjs/core';
import { blendToward, sampleAnimation, type AnimInput } from '../animations/poses';
import type { FighterDef } from '../combat/types';
import type { CharacterView } from './characterView';
import { FighterRig } from './rig';

/** Fallback look: the procedural primitive rig. Used while the realistic model loads, or if it cannot load. */
export class ProceduralCharacter implements CharacterView {
  readonly kind = 'procedural' as const;
  private rig: FighterRig;
  constructor(scene: Scene, readonly def: FighterDef, costume: number, name: string) {
    this.rig = new FighterRig(scene, def, costume, name);
  }
  get root() {
    return this.rig.root;
  }
  get meshes() {
    return this.rig.meshes;
  }
  get glowMeshes() {
    return this.rig.glowMeshes;
  }
  animate(input: AnimInput, dt: number, snap: number): void {
    const rate = input.state === 'attack' ? 40 : input.state === 'hitstun' || input.state === 'blockstun' ? 30 : input.state === 'victory' || input.state === 'idle' ? 10 : 16;
    blendToward(this.rig.pose, sampleAnimation(input), snap <= 0 ? 0 : 1 - Math.exp(-dt * rate * snap));
    this.rig.setPose(this.rig.pose);
  }
  dispose(): void {
    this.rig.dispose();
  }
}
