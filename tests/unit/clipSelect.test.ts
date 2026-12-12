import { describe, expect, it } from 'vitest';
import { selectClip, DEFAULT_MOVE_CLIPS, type ClipInfo } from '../../src/animations/clipSelect';
import type { AnimInput } from '../../src/animations/poses';
import { PHANTOM } from '../../src/data/fighters/phantom';
import generated from '../../src/data/characterModels.generated.json';

const clips = (generated as unknown as { clips: Record<string, ClipInfo> }).clips;
const base: AnimInput = { model: 'phantom', state: 'idle', stateFrame: 0, move: null, moveFrame: 0, crouching: false, vy: 0, time: 0, lowGuard: false };

describe('skeletal clip selection', () => {
  it('every default move clip exists in the animation library', () => {
    for (const c of Object.values(DEFAULT_MOVE_CLIPS)) expect(clips[c], c).toBeTruthy();
  });

  it('pins the strike (contact) moment to the first active frame', () => {
    const lp = PHANTOM.moves.lp;
    const atActive = selectClip({ ...base, state: 'attack', move: lp, moveFrame: lp.startup }, clips);
    expect(atActive.clip).toBe('jab');
    expect(atActive.t).toBeCloseTo(clips.jab.contact!, 5);
    const start = selectClip({ ...base, state: 'attack', move: lp, moveFrame: 0 }, clips);
    expect(start.t).toBe(0);
    const end = selectClip({ ...base, state: 'attack', move: lp, moveFrame: lp.startup + lp.active + lp.recovery }, clips);
    expect(end.t).toBeCloseTo(clips.jab.duration, 5);
  });

  it('is deterministic and keeps clip time inside the clip', () => {
    const states: AnimInput['state'][] = ['idle', 'walkF', 'walkB', 'crouch', 'dashF', 'dashB', 'air', 'land', 'block', 'blockstun', 'hitstun', 'airHit', 'knockdown', 'getup', 'guardBreak', 'thrown', 'throwing', 'ko', 'victory', 'intro', 'jumpSquat'];
    for (const st of states) {
      for (const fr of [0, 5, 30, 200]) {
        const a = selectClip({ ...base, state: st, stateFrame: fr, time: fr * 3 }, clips);
        const b = selectClip({ ...base, state: st, stateFrame: fr, time: fr * 3 }, clips);
        expect(a).toEqual(b);
        expect(clips[a.clip], `${st} -> ${a.clip}`).toBeTruthy();
        expect(a.t).toBeGreaterThanOrEqual(0);
        expect(a.t).toBeLessThanOrEqual(clips[a.clip].duration + 1e-6);
      }
    }
  });

  it('uses the crouching guard when blocking low', () => {
    expect(selectClip({ ...base, state: 'block', lowGuard: true }, clips).clip).toBe('crouchBlock');
    expect(selectClip({ ...base, state: 'block' }, clips).clip).toBe('block');
  });
});
