import { describe, expect, it } from 'vitest';
import { PLAYABLE, ROSTER, SELECTABLE, getFighter } from '../../src/data/fighters';

describe('stand-in fighters', () => {
  it('every named, non-secret fighter can be picked', () => {
    for (const r of ROSTER.filter((x) => !x.secret)) expect(SELECTABLE.some((d) => d.id === r.id), r.id).toBe(true);
  });
  it('stand-ins are labelled, keep their own name and super name, and borrow a built kit', () => {
    const standIns = ROSTER.filter((r) => r.standIn && !r.secret); // the Arcade boss stand-in is CPU only
    expect(standIns.length).toBe(18);
    for (const r of standIns) {
      const d = getFighter(r.id);
      expect(d.name).toBe(r.name);
      expect(d.title).toMatch(/^Stand-in kit/);
      expect(d.bio).toMatch(/^STAND-IN/);
      expect(d.moves.super.name).toBe(r.superName);
      expect(PLAYABLE.some((p) => p.model === d.model)).toBe(true);
    }
  });
  it('the built fighters are unchanged and the final boss stays locked', () => {
    expect(PLAYABLE.length).toBe(6);
    expect(SELECTABLE.some((d) => d.id === 'the-executive')).toBe(false);
  });
});
