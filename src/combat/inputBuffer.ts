import { Btn, type InputBits } from './types';
import { DASH_TAP_WINDOW, INPUT_BUFFER_FRAMES } from './constants';

const BUFFERED = [Btn.LP, Btn.HP, Btn.LK, Btn.HK, Btn.Throw, Btn.Special, Btn.Super, Btn.Up] as const;

/**
 * Per-player input buffer. Records the frame each button was last pressed so
 * that presses made slightly early (during hitstop/recovery) still come out.
 * Also detects forward/back double taps for dashes. Directions here are
 * relative to the fighter's facing (forward/back), resolved by the caller.
 */
export class InputBuffer {
  held: InputBits = 0;
  prev: InputBits = 0;
  private pressFrame = new Map<number, number>();
  private lastFwdTap = -999;
  private lastBackTap = -999;
  dashRequest: 0 | 1 | -1 = 0;
  history: { frame: number; bits: InputBits }[] = [];

  /** Feed raw bits for this frame. fwdBit/backBit are the absolute direction bits for forward/back. */
  update(bits: InputBits, frame: number, fwdBit: number, backBit: number): void {
    this.prev = this.held;
    this.held = bits;
    const pressed = bits & ~this.prev;
    for (const b of BUFFERED) if (pressed & b) this.pressFrame.set(b, frame);
    this.dashRequest = 0;
    if (pressed & fwdBit) {
      if (frame - this.lastFwdTap <= DASH_TAP_WINDOW) {
        this.dashRequest = 1;
        this.lastFwdTap = -999;
      } else this.lastFwdTap = frame;
    }
    if (pressed & backBit) {
      if (frame - this.lastBackTap <= DASH_TAP_WINDOW) {
        this.dashRequest = -1;
        this.lastBackTap = -999;
      } else this.lastBackTap = frame;
    }
    if (bits !== this.prev) {
      this.history.push({ frame, bits });
      if (this.history.length > 40) this.history.shift();
    }
  }

  /** True if the button was pressed within the buffer window (and not consumed). */
  buffered(btn: number, frame: number, window = INPUT_BUFFER_FRAMES): boolean {
    const f = this.pressFrame.get(btn);
    return f !== undefined && frame - f <= window;
  }

  consume(btn: number): void {
    this.pressFrame.delete(btn);
  }

  isHeld(btn: number): boolean {
    return (this.held & btn) !== 0;
  }

  justPressed(btn: number): boolean {
    return (this.held & btn) !== 0 && (this.prev & btn) === 0;
  }

  reset(): void {
    this.held = 0;
    this.prev = 0;
    this.pressFrame.clear();
    this.dashRequest = 0;
    this.lastFwdTap = this.lastBackTap = -999;
  }
}
