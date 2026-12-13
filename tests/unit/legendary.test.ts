import { describe, expect, it } from 'vitest';
import { Simulation } from '../../src/combat/simulation';
import { Btn, type FighterDef } from '../../src/combat/types';
import { PHANTOM } from '../../src/data/fighters/phantom';
import { EMPRESS } from '../../src/data/fighters/empress';
import { mv } from '../../src/data/fighters/common';
import { applyCreatorUnlock, EMPTY_PROGRESS, importSave, type MatchResult } from '../../src/progression/progression';
import { applyLegendTuning, tuningOf } from '../../src/dev/legendTuning';
import { pickLine } from '../../src/game-modes/matchSession';
import { place, run, skipIntro, tap } from './helpers';

/** A synthetic legendary fighter (generic systems only: no real person's data in public tests). */
const LEGEND: FighterDef = {
  ...PHANTOM,
  id: 'test-legend',
  physics: { ...PHANTOM.physics, maxHealth: 1250 },
  legend: { damageMul: 1.15, damageReduction: 0.15, speedMul: 1.1, counterDamageMul: 1.25, guardRegenMul: 1.25, scars: { ratio: 0.25, capPerRound: 100 } },
  tuning: { meterGainMul: 1.25 },
  rageMode: { name: 'Test Crown', desc: '', damageMul: 1.2, speedMul: 1.1, meterMul: 1.5, frames: 720, damageReduction: 0.1, displayRating: 125 },
  moves: {
    ...PHANTOM.moves,
    abilityHeal: mv({ id: 'abilityHeal', name: 'Heal', kind: 'special', meterCost: 100, startup: 30, active: 1, recovery: 22, damage: 0, hitbox: { x: 0, y: 0, w: 0, h: 0 }, meterGain: 0, heal: { fraction: 0.15, usesPerRound: 1 } }),
    abilityBuff: mv({ id: 'abilityBuff', name: 'Buff', kind: 'special', meterCost: 100, startup: 24, active: 1, recovery: 18, damage: 0, hitbox: { x: 0, y: 0, w: 0, h: 0 }, meterGain: 0, empower: { frames: 480, damageMul: 1.1, damageReduction: 0.1, usesPerRound: 1 } }),
  },
  moveMap: { ...PHANTOM.moveMap, abilityHeal: 'abilityHeal', abilityBuff: 'abilityBuff' },
};

const sim = (p1: FighterDef, p2: FighterDef) => {
  const s = new Simulation({ p1, p2, roundsToWin: 2, roundSeconds: 99 });
  skipIntro(s);
  return s;
};

/** Damage dealt by P1's heavy punch to P2. */
function hpDamage(p1: FighterDef, p2: FighterDef): number {
  const s = sim(p1, p2);
  place(s, 0, 0.9);
  tap(s, Btn.HP, 0, 15);
  return s.fighters[1].maxHealth - s.fighters[1].health;
}

describe('legendary fighter modifiers', () => {
  it('deals more damage and takes less (reduction capped)', () => {
    const base = hpDamage(PHANTOM, EMPRESS);
    expect(hpDamage(LEGEND, EMPRESS)).toBeGreaterThan(base);
    expect(hpDamage(EMPRESS, LEGEND)).toBeLessThan(hpDamage(EMPRESS, PHANTOM));
  });

  it('moves faster', () => {
    const a = sim(PHANTOM, EMPRESS);
    const b = sim(LEGEND, EMPRESS);
    const x0 = a.fighters[0].x;
    run(a, 30, Btn.Right);
    run(b, 30, Btn.Right);
    expect(b.fighters[0].x - x0).toBeGreaterThan(a.fighters[0].x - x0);
  });

  it('Beautiful Scars turns damage taken into meter, capped per round', () => {
    const s = sim(EMPRESS, LEGEND);
    place(s, 0, 0.9);
    const j = s.fighters[1];
    for (let i = 0; i < 12; i++) {
      tap(s, Btn.HP, 0, 40);
      place(s, 0, 0.9);
    }
    expect(j.scarsGained).toBeGreaterThan(0);
    expect(j.scarsGained).toBeLessThanOrEqual(100);
  });

  it('the recovery ability heals once per round, costs meter and cannot overheal', () => {
    const s = sim(LEGEND, EMPRESS);
    const a = s.fighters[0];
    a.meter = 300;
    a.health = 500;
    tap(s, Btn.Block | Btn.Special, 0, 60);
    expect(a.health).toBe(500 + Math.round(1250 * 0.15));
    expect(a.meter).toBe(200);
    tap(s, Btn.Block | Btn.Special, 0, 60);
    expect(a.health).toBe(500 + Math.round(1250 * 0.15));
    expect(a.meter).toBe(200);
  });

  it('the power-up lasts a fixed time and does not stack', () => {
    const s = sim(LEGEND, EMPRESS);
    const a = s.fighters[0];
    a.meter = 300;
    tap(s, Btn.Special | Btn.Throw, 0, 50);
    expect(a.buff).toBeGreaterThan(400);
    const left = a.buff;
    tap(s, Btn.Special | Btn.Throw, 0, 50);
    expect(a.buff).toBeLessThan(left);
    expect(a.meter).toBe(200);
    run(s, 500);
    expect(a.buff).toBe(0);
  });

  it('its Rage Mode lasts its own duration and still only once per round', () => {
    const s = sim(LEGEND, EMPRESS);
    const a = s.fighters[0];
    a.meter = 300;
    a.health = 200;
    tap(s, Btn.Block | Btn.Super, 0, 2);
    expect(a.rage).toBeGreaterThan(700);
    run(s, 720);
    expect(a.rage).toBe(0);
    tap(s, Btn.Block | Btn.Super, 0, 2);
    expect(a.rage).toBe(0);
  });
});

describe('owner tuning', () => {
  it('reads the fighter values back as percentages', () => {
    const t = tuningOf(LEGEND);
    expect(t).toMatchObject({ healthPct: 125, damagePct: 115, speedPct: 110, defensePct: 15, meterPct: 125, counterPct: 125, staminaPct: 125, rageSeconds: 12, healPct: 15 });
  });
  it('applies overrides without touching the original', () => {
    const d = applyLegendTuning(LEGEND, { healthPct: 100, damagePct: 100, rageSeconds: 8, healPct: 10 });
    expect(d.physics.maxHealth).toBe(1000);
    expect(d.legend?.damageMul).toBe(1);
    expect(d.rageMode?.frames).toBe(480);
    expect(d.moves.abilityHeal.heal?.fraction).toBe(0.1);
    expect(LEGEND.physics.maxHealth).toBe(1250);
  });
});

describe('creator unlock progression', () => {
  const rules = { id: 'test-legend', streak: 3, minDifficulty: 3 };
  const win = (over: Partial<MatchResult> = {}): MatchResult => ({ fighter: 'moon-phantom', opponent: 'gravity-x', mode: 'cpu', difficulty: 3, won: true, maxCombo: 0, knockouts: 2, perfect: false, specials: 0, supers: 0, ...over });

  it('needs a streak at the right difficulty, then the exhibition win', () => {
    let p = structuredClone(EMPTY_PROGRESS);
    p = applyCreatorUnlock(p, win({ difficulty: 2 }), rules).progress;
    expect(p.creator.streak).toBe(0);
    p = applyCreatorUnlock(p, win(), rules).progress;
    p = applyCreatorUnlock(p, win(), rules).progress;
    expect(p.creator.streak).toBe(2);
    p = applyCreatorUnlock(p, win({ won: false }), rules).progress;
    expect(p.creator.streak).toBe(0);
    // beating the legend early does nothing
    expect(applyCreatorUnlock(p, win({ opponent: 'test-legend' }), rules).progress.unlocks['test-legend']).toBeUndefined();
    for (let i = 0; i < 3; i++) p = applyCreatorUnlock(p, win(), rules).progress;
    expect(p.creator.challengeDone).toBe(true);
    const lost = applyCreatorUnlock(p, win({ opponent: 'test-legend', won: false }), rules);
    expect(lost.progress.unlocks['test-legend']).toBeUndefined();
    const u = applyCreatorUnlock(p, win({ opponent: 'test-legend' }), rules);
    expect(u.event).toBe('unlocked');
    expect(u.progress.unlocks['test-legend']).toBe(true);
  });

  it('old saves without unlock fields still load', () => {
    const p = importSave(JSON.stringify({ version: 1, wins: 4 }));
    expect(p.wins).toBe(4);
    expect(p.unlocks).toEqual({});
    expect(p.creator.mode).toBe('legendary');
  });
});

describe('dialogue lines', () => {
  it('picks deterministically and handles empty lists', () => {
    expect(pickLine(undefined, 3)).toBeUndefined();
    expect(pickLine(['a', 'b'], 3)).toBe('b');
  });
});
