import { describe, expect, it } from 'vitest';
import { MatchSession, FINAL_NOTE_OFFER_FROM } from '../../src/game-modes/matchSession';
import { PHANTOM } from '../../src/data/fighters/phantom';
import { EMPRESS } from '../../src/data/fighters/empress';
import { Btn, type InputBits } from '../../src/combat/types';
import { primaryFinalNote, stageFinale, type Step } from '../../src/finishers';

function session(roundsToWin = 1, arena?: string) {
  const s = new MatchSession({ mode: 'versus', p1: PHANTOM, p2: EMPRESS, costumes: [0, 0], difficulty: 2, roundsToWin, roundSeconds: 99, arena });
  const held: [InputBits, InputBits] = [0, 0];
  s.readInput = (p) => held[p];
  return { s, held };
}

/** Runs until the fight starts, then knocks out P2 the way a final hit would. */
function koP2(s: MatchSession) {
  for (let i = 0; i < 600 && s.sim.phase !== 'fight'; i++) s.stepOnce();
  expect(s.sim.phase).toBe('fight');
  const l = s.sim.fighters[1];
  l.health = 0;
  l.setState('ko');
  for (let i = 0; i < 400 && s.sim.phase !== 'ko'; i++) s.stepOnce();
  expect(s.sim.phase).toBe('ko');
}

function toOffer(s: MatchSession) {
  for (let i = 0; i < 400 && s.finale.state === 'none' && s.sim.phase === 'ko'; i++) s.stepOnce();
}

/** Press a command one step at a time (P1 faces right, so F = Right). */
function enter(s: MatchSession, held: [InputBits, InputBits], steps: Step[]) {
  const bit: Record<Step, number> = { U: Btn.Up, D: Btn.Down, F: Btn.Right, B: Btn.Left, LP: Btn.LP, HP: Btn.HP, LK: Btn.LK, HK: Btn.HK, SP: Btn.Special, SU: Btn.Super, BL: Btn.Block, TH: Btn.Throw };
  for (const st of steps) {
    held[0] = bit[st];
    s.stepOnce();
    held[0] = 0;
    s.stepOnce();
  }
}

describe('Final Judgment', () => {
  it('is offered after a match-deciding K.O. and the sim holds while the prompt is up', () => {
    const { s } = session();
    koP2(s);
    toOffer(s);
    expect(s.finale.state).toBe('offer');
    expect(s.finale.winner).toBe(0);
    expect(s.finale.offerFrames).toBe(600); // 10 seconds
    const pf = s.sim.phaseFrame;
    expect(pf).toBeGreaterThanOrEqual(FINAL_NOTE_OFFER_FROM);
    for (let i = 0; i < 200; i++) s.stepOnce();
    expect(s.sim.phaseFrame).toBe(pf);
    expect(s.sim.phase).toBe('ko');
  });

  it("plays the winner's own Final Judgment when its command is entered", () => {
    const { s, held } = session();
    koP2(s);
    toOffer(s);
    const script = primaryFinalNote(PHANTOM)!;
    expect(script.name).toBe('The Last Eclipse');
    enter(s, held, script.command);
    expect(s.finale.state).toBe('playing');
    expect(s.finale.script?.id).toBe(script.id);
    expect(s.finale.length).toBe(script.frames);
    for (let i = 1; i <= 120; i++) s.tick(1000 + i * 100);
    expect(s.finale.state).toBe('done');
    // the result was decided before: the match simply finishes
    for (let i = 0; i < 400 && s.sim.phase !== 'matchOver'; i++) s.stepOnce();
    expect(s.sim.phase).toBe('matchOver');
    expect(s.sim.fighters[0].wins).toBe(1);
  });

  it('a plain Super does nothing unless simplified commands are on', () => {
    const { s, held } = session();
    koP2(s);
    toOffer(s);
    enter(s, held, ['SU']);
    expect(s.finale.state).toBe('offer');
    s.simpleFinishers = true;
    enter(s, held, ['SU']);
    expect(s.finale.state).toBe('playing');
  });

  it('ignores a Super that was already held through the K.O.', () => {
    const { s, held } = session();
    s.simpleFinishers = true;
    held[0] = Btn.Super;
    koP2(s);
    toOffer(s);
    for (let i = 0; i < 10; i++) s.stepOnce();
    expect(s.finale.state).toBe('offer');
  });

  it('every winner finishes: it plays on its own when no command is entered', () => {
    const { s } = session();
    koP2(s);
    toOffer(s);
    for (let i = 0; i < 200 && s.finale.state === 'offer'; i++) s.stepOnce();
    expect(s.finale.state).toBe('playing');
    expect(s.finale.kind).toBe('primary');
    expect(s.finale.performed).toBe(true);
  });

  it('times out into the normal victory when Always finish is off', () => {
    const { s } = session();
    s.autoFinishers = false;
    s.finalNoteWindow = 2;
    koP2(s);
    toOffer(s);
    for (let i = 0; i < 125; i++) s.stepOnce();
    expect(s.finale.state).toBe('done');
    expect(s.finale.performed).toBe(false);
    for (let i = 0; i < 400 && s.sim.phase !== 'matchOver'; i++) s.stepOnce();
    expect(s.sim.phase).toBe('matchOver');
  });

  it('Block declines it', () => {
    const { s, held } = session();
    koP2(s);
    toOffer(s);
    enter(s, held, ['BL']);
    expect(s.finale.state).toBe('done');
  });

  it('is not offered when the K.O. does not decide the match', () => {
    const { s } = session(2);
    koP2(s);
    for (let i = 0; i < 40; i++) s.stepOnce();
    expect(s.finale.state).toBe('none');
  });

  it('offers the Stage Finale only on an arena that has one', () => {
    expect(stageFinale('studio')).toBeDefined();
    expect(stageFinale('underground')).toBeUndefined();
    const { s, held } = session(1, 'studio');
    koP2(s);
    toOffer(s);
    expect(s.finale.stage?.id).toBe('stage:studio');
    enter(s, held, ['D', 'D', 'SU']);
    expect(s.finale.state).toBe('playing');
    expect(s.finale.kind).toBe('stage');
  });

  it('can be skipped', () => {
    const { s, held } = session();
    koP2(s);
    toOffer(s);
    enter(s, held, primaryFinalNote(PHANTOM)!.command);
    s.skipFinale();
    s.tick(1016);
    expect(s.finale.state).toBe('done');
  });

  it('practice: the dummy falls to one hit, the prompt never expires, and the round restarts after a try', () => {
    const s = new MatchSession({ mode: 'training', practice: true, p1: PHANTOM, p2: EMPRESS, costumes: [0, 0], difficulty: 2, roundsToWin: 2, roundSeconds: 99 });
    const held: [InputBits, InputBits] = [0, 0];
    s.readInput = (p) => held[p];
    koP2(s);
    toOffer(s);
    expect(s.finale.offerFrames).toBe(0);
    for (let i = 0; i < 900; i++) s.stepOnce();
    expect(s.finale.state).toBe('offer');
    enter(s, held, primaryFinalNote(PHANTOM)!.command);
    expect(s.finale.state).toBe('playing');
    for (let i = 1; i <= 120; i++) s.tick(1000 + i * 100);
    s.stepOnce();
    expect(s.finale.state).toBe('none');
    expect(s.sim.phase).not.toBe('ko');
  });
});
