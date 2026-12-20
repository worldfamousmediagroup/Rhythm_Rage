import { FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import { STAGE_HALF_WIDTH } from '../combat/constants';

export type CameraMode = 'menu' | 'select' | 'battle';

/**
 * Side-view fighting camera: frames both fighters, zooms with distance, stays on
 * the fighting plane, and handles short cinematic moments (super zoom, KO dolly)
 * that always ease back to the standard view.
 */
export class FightCamera {
  readonly cam: FreeCamera;
  private pos = new Vector3(0, 1.6, -7);
  private target = new Vector3(0, 1.1, 0);
  private shakeAmt = 0;
  private shakeT = 0;
  shakeEnabled = true;
  cinematic = true;
  mode: CameraMode = 'menu';
  /** Cinematic override (Final Judgment): the camera glides to this framing. */
  override: { pos: Vector3; target: Vector3 } | null = null;

  constructor(scene: Scene) {
    this.cam = new FreeCamera('fightCam', this.pos.clone(), scene);
    this.cam.minZ = 0.1;
    this.cam.maxZ = 80;
    this.cam.fov = 0.72;
    this.cam.inputs.clear();
    this.cam.setTarget(this.target);
  }

  shake(amount: number): void {
    if (!this.shakeEnabled) return;
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  snap(): void {
    this.cam.position.copyFrom(this.pos);
    this.cam.setTarget(this.target);
  }

  update(dt: number, opts: {
    x1: number; y1: number; x2: number; y2: number;
    focus?: { x: number; y: number; facing: number; strength: number } | null;
    time: number;
  }): void {
    let desiredPos: Vector3;
    let desiredTarget: Vector3;
    const k = 1 - Math.exp(-dt * 6);
    if (this.mode === 'menu') {
      // a slow sweep in front of the fighters, keeping the throne and its crown in the shot behind them
      const a = Math.sin(opts.time * 0.11) * 0.45;
      desiredPos = new Vector3(Math.sin(a) * 7.2, 1.7 + Math.sin(opts.time * 0.23) * 0.25, -Math.cos(a) * 7.2 + 0.6);
      desiredTarget = new Vector3(Math.sin(a) * -0.6, 2.2, 3);
    } else if (this.mode === 'select') {
      // tilted up a little so the throne and its crown show between the fighter art
      desiredPos = new Vector3(0, 1.5, -4.6);
      desiredTarget = new Vector3(0, 2.15, 0);
    } else {
      const mx = (opts.x1 + opts.x2) / 2;
      const sep = Math.abs(opts.x1 - opts.x2);
      const my = Math.max(opts.y1, opts.y2);
      const dist = Math.min(9.5, Math.max(5.2, 3.6 + sep * 0.62));
      const lim = STAGE_HALF_WIDTH - dist * 0.45;
      const cx = Math.max(-lim, Math.min(lim, mx));
      desiredPos = new Vector3(cx, 1.75 + my * 0.35, -dist);
      desiredTarget = new Vector3(cx, 1.08 + my * 0.4, 0);
      const f = opts.focus;
      if (f && this.cinematic && f.strength > 0) {
        const zoomPos = new Vector3(f.x + f.facing * 0.9, 1.35, -3.0);
        const zoomTarget = new Vector3(f.x + f.facing * 0.2, 1.2 + f.y, 0);
        desiredPos = Vector3.Lerp(desiredPos, zoomPos, f.strength);
        desiredTarget = Vector3.Lerp(desiredTarget, zoomTarget, f.strength);
      }
    }
    if (this.override) {
      desiredPos = this.override.pos;
      desiredTarget = this.override.target;
    }
    this.pos = Vector3.Lerp(this.pos, desiredPos, this.mode === 'battle' ? 1 - Math.exp(-dt * 9) : k);
    this.target = Vector3.Lerp(this.target, desiredTarget, this.mode === 'battle' ? 1 - Math.exp(-dt * 9) : k);
    this.cam.position.copyFrom(this.pos);
    if (this.shakeAmt > 0.001) {
      this.shakeT += dt * 60;
      this.cam.position.x += Math.sin(this.shakeT * 2.3) * this.shakeAmt;
      this.cam.position.y += Math.cos(this.shakeT * 3.1) * this.shakeAmt * 0.7;
      this.shakeAmt *= Math.exp(-dt * 12);
    }
    this.cam.setTarget(this.target);
  }
}
