import { Btn, type InputBits } from '../combat/types';
import type { Step } from './types';

const BUTTON: Record<Exclude<Step, 'U' | 'D' | 'F' | 'B'>, number> = {
  LP: Btn.LP, HP: Btn.HP, LK: Btn.LK, HK: Btn.HK, SP: Btn.Special, SU: Btn.Super, BL: Btn.Block, TH: Btn.Throw,
};

/** Frames allowed between two steps of a command. */
export const STEP_GAP = 40;

/** Turn one frame of raw input into the steps newly pressed this frame (directions relative to facing). */
export function stepsPressed(now: InputBits, prev: InputBits, facing: 1 | -1): Step[] {
  const fresh = now & ~prev;
  const out: Step[] = [];
  const fwd = facing === 1 ? Btn.Right : Btn.Left;
  const back = facing === 1 ? Btn.Left : Btn.Right;
  if (fresh & Btn.Up) out.push('U');
  if (fresh & Btn.Down) out.push('D');
  if (fresh & fwd) out.push('F');
  if (fresh & back) out.push('B');
  for (const [k, bit] of Object.entries(BUTTON)) if (fresh & bit) out.push(k as Step);
  return out;
}

/**
 * Watches inputs for one command. Steps must come in order, each within STEP_GAP frames of the
 * previous one; a wrong button (not a direction) restarts the command. Directions in between are
 * forgiven so a sloppy quarter-circle still counts.
 */
export class CommandMatcher {
  private idx = 0;
  private last = -999;
  private prev: InputBits;
  /** Every step seen (for the practice input history), newest last. */
  history: { step: Step; frame: number; ok: boolean }[] = [];

  constructor(public command: Step[], heldAtStart: InputBits = 0) {
    this.prev = heldAtStart;
  }

  get progress(): number {
    return this.idx;
  }

  /** Feed one frame; returns true on the frame the command completes. */
  feed(bits: InputBits, facing: 1 | -1, frame: number): boolean {
    const steps = stepsPressed(bits, this.prev, facing);
    this.prev = bits;
    for (const s of steps) {
      if (this.idx > 0 && frame - this.last > STEP_GAP) this.idx = 0;
      const want = this.command[this.idx];
      const ok = s === want;
      this.history.push({ step: s, frame, ok });
      if (this.history.length > 24) this.history.shift();
      if (ok) {
        this.idx++;
        this.last = frame;
        if (this.idx >= this.command.length) {
          this.idx = 0;
          return true;
        }
      } else if (!['U', 'D', 'F', 'B'].includes(s)) {
        // a wrong button restarts; it may itself be the first step
        this.idx = s === this.command[0] ? 1 : 0;
        this.last = frame;
      }
    }
    return false;
  }
}

const GLYPH: Record<Step, string> = { U: '↑', D: '↓', F: '→', B: '←', LP: 'LP', HP: 'HP', LK: 'LK', HK: 'HK', SP: 'SPECIAL', SU: 'SUPER', BL: 'BLOCK', TH: 'THROW' };

/** "↓ → SUPER" (forward drawn as →; it flips with the side you stand on). */
export function commandText(c: Step[]): string {
  return c.map((s) => GLYPH[s]).join(' ');
}

export function stepGlyph(s: Step): string {
  return GLYPH[s];
}
