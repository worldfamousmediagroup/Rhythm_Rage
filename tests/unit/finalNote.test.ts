import { describe, expect, it } from 'vitest';
import { MatchSession, FINAL_NOTE_OFFER_FROM, FINAL_NOTE_OFFER_TO, FINAL_NOTE_FRAMES } from '../../src/game-modes/matchSession';
import { PHANTOM } from '../../src/data/fighters/phantom';
import { EMPRESS } from '../../src/data/fighters/empress';
import { Btn, type InputBits } from '../../src/combat/types';

function session(roundsToWin = 1) {
  const s = new MatchSession({ mode: 'versus', p1: PHANTOM, p2: EMPRESS, costumes: [0, 0], difficulty: 2, roundsToWin, roundSeconds: 99 });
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

function stepToKoFrame(s: MatchSession, f: number) {
  for (let i = 0; i < 400 && s.sim.phase === 'ko' && s.sim.phaseFrame < f; i++) s.stepOnce();
}

describe('The Final Note', () => {
  it('is offered to the winner of a match-deciding K.O. and plays on a fresh Super press', () => {
    const { s, held } = session();
    koP2(s);
    stepToKoFrame(s, FINAL_NOTE_OFFER_FROM + 2);
    expect(s.finale.state).toBe('offer');
    expect(s.finale.winner).toBe(0);
    held[0] = Btn.Super;
    s.stepOnce();
    expect(s.finale.state).toBe('playing');
    expect(s.finale.performed).toBe(true);
    const phaseFrame = s.sim.phaseFrame;
    s.stepOnce();
    expect(s.sim.phaseFrame).toBe(phaseFrame); // the sim waits while the cinematic plays
    for (let i = 1; i <= 80; i++) s.tick(1000 + i * 100);
    expect(s.finale.frame).toBe(FINAL_NOTE_FRAMES);
    expect(s.finale.state).toBe('done');
  });

  it('ignores a Super that was already held through the K.O.', () => {
    const { s, held } = session();
    held[0] = Btn.Super;
    koP2(s);
    stepToKoFrame(s, FINAL_NOTE_OFFER_FROM + 10);
    expect(s.finale.state).toBe('offer');
  });

  it('closes the offer after the window', () => {
    const { s } = session();
    koP2(s);
    stepToKoFrame(s, FINAL_NOTE_OFFER_TO + 5);
    expect(s.finale.state === 'offer').toBe(false);
    expect(s.finale.performed).toBe(false);
  });

  it('is not offered when the K.O. does not decide the match', () => {
    const { s } = session(2);
    koP2(s);
    stepToKoFrame(s, FINAL_NOTE_OFFER_FROM + 10);
    expect(s.finale.state).toBe('none');
  });

  it('can be skipped', () => {
    const { s, held } = session();
    koP2(s);
    stepToKoFrame(s, FINAL_NOTE_OFFER_FROM + 2);
    held[0] = Btn.Super;
    s.stepOnce();
    s.skipFinale();
    s.tick(1016);
    expect(s.finale.state).toBe('done');
  });
});
