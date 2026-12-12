import { FRAME_MS } from '../combat/constants';

/**
 * Fixed-timestep loop: the simulation always advances in exact 1/60 s steps,
 * rendering happens every display frame with an interpolation alpha.
 * Large gaps (tab hidden, breakpoint) are clamped so the sim never "spirals".
 */
export class FixedStepLoop {
  private acc = 0;
  private last = -1;
  timeScale = 1;
  maxStepsPerFrame = 5;

  constructor(private stepFn: () => void) {}

  /** Call once per display frame with a ms timestamp. Returns the interpolation alpha. */
  tick(nowMs: number): number {
    if (this.last < 0) this.last = nowMs;
    let dt = nowMs - this.last;
    this.last = nowMs;
    if (dt > 250) dt = FRAME_MS; // came back from a hidden tab: don't fast-forward
    this.acc += dt * this.timeScale;
    let steps = 0;
    while (this.acc >= FRAME_MS && steps < this.maxStepsPerFrame) {
      this.stepFn();
      this.acc -= FRAME_MS;
      steps++;
    }
    if (steps === this.maxStepsPerFrame) this.acc = 0;
    return this.acc / FRAME_MS;
  }

  reset(): void {
    this.acc = 0;
    this.last = -1;
  }
}
