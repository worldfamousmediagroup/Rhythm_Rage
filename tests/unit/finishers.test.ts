import { describe, expect, it } from 'vitest';
import { PRIMARY_FINAL_NOTES, STAGE_FINALES, CommandMatcher, commandText, primaryFinalNote, finisherSlots } from '../../src/finishers';
import { ROSTER, SELECTABLE } from '../../src/data/fighters';
import { Btn } from '../../src/combat/types';
import { warpedFrames } from '../../src/render/finalNoteDirector';

const CLIPS = 'idle walkF walkB crouch block crouchBlock jumpStart jumpAir land dashF dashB jab cross hook kickFront kickSide kickRound kickSpin crJab crHook crKick airPunch airKick overhead blast powerBurst powerUp throw hitHigh hitMid hitBack knockdown wakeup ko dizzy victory victory2 sing dance intro greet sitEnter sit'.split(' ');

describe('Final Judgment catalog', () => {
  it('has a primary Final Judgment for every roster fighter in the public build', () => {
    for (const r of ROSTER) {
      if (r.creator || r.privateLegend) continue;
      const def = r.def ?? null;
      const s = def ? primaryFinalNote(def) : PRIMARY_FINAL_NOTES.find((x) => x.owner === r.id);
      expect(s, r.id).toBeDefined();
    }
    expect(PRIMARY_FINAL_NOTES.length).toBe(25);
  });

  it('every command is unique and ends with Super, and none clashes with the Stage Finale', () => {
    const all = [...PRIMARY_FINAL_NOTES, ...SELECTABLE.map((d) => primaryFinalNote(d)!).filter((s) => !PRIMARY_FINAL_NOTES.includes(s))];
    const texts = all.map((s) => commandText(s.command));
    expect(new Set(texts).size).toBe(texts.length);
    for (const s of all) expect(s.command[s.command.length - 1]).toBe('SU');
    for (const t of texts) expect(t).not.toBe(commandText(STAGE_FINALES[0].command));
  });

  it('every timeline uses real animation clips and stays inside its length', () => {
    for (const s of [...PRIMARY_FINAL_NOTES, ...STAGE_FINALES]) {
      for (const c of [...s.winner, ...s.loser]) {
        expect(CLIPS, `${s.id}: ${c.clip}`).toContain(c.clip);
        expect(c.at).toBeLessThan(s.frames);
      }
      for (const p of s.props) expect(p.until).toBeLessThanOrEqual(s.frames);
      expect(s.victory.length).toBeGreaterThan(3);
      expect(s.available).toBe(true);
    }
  });

  it('Encore and Ultimate slots are planned, never available', () => {
    const slots = finisherSlots(SELECTABLE[0]);
    expect(slots.primary).toBeDefined();
    expect(slots.planned.map((p) => p.slot)).toEqual(['encore', 'ultimate']);
    expect(slots.planned.every((p) => !('available' in p))).toBe(true);
  });

  it('slow motion stretches clip time only inside its window', () => {
    const s = PRIMARY_FINAL_NOTES.find((x) => x.slow?.length)!;
    const w = s.slow![0];
    expect(warpedFrames(s, w.at)).toBe(w.at);
    expect(warpedFrames(s, w.until)).toBeCloseTo(w.at + (w.until - w.at) * w.rate);
  });
});

describe('CommandMatcher', () => {
  it('reads directions relative to facing and needs the steps in order', () => {
    const m = new CommandMatcher(['D', 'F', 'SU']);
    let f = 0;
    const press = (bits: number, facing: 1 | -1 = -1) => {
      const a = m.feed(bits, facing, f++);
      m.feed(0, facing, f++);
      return a;
    };
    // facing left: forward is Left
    expect(press(Btn.Down)).toBe(false);
    expect(press(Btn.Left)).toBe(false);
    expect(press(Btn.Super)).toBe(true);
    // wrong order fails
    expect(press(Btn.Left)).toBe(false);
    expect(press(Btn.Down)).toBe(false);
    expect(press(Btn.Super)).toBe(false);
  });

  it('times out between steps', () => {
    const m = new CommandMatcher(['D', 'SU']);
    m.feed(Btn.Down, 1, 0);
    m.feed(0, 1, 1);
    expect(m.feed(Btn.Super, 1, 200)).toBe(false);
  });
});
