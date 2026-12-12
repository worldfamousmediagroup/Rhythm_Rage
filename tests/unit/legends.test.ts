import { describe, expect, it } from 'vitest';
import { Simulation } from '../../src/combat/simulation';
import { Btn, type FighterDef, type InputBits, type MoveMap } from '../../src/combat/types';
import { LEGENDS } from '../../src/data/fighters/legends';
import { PHANTOM } from '../../src/data/fighters/phantom';
import { place, run, skipIntro } from './helpers';

const P = Btn.LP;

/** Input bits (p1 facing right) that perform the move bound to a move-map slot. */
function inputFor(def: FighterDef, moveId: string): InputBits {
  const slot = (Object.keys(def.moveMap) as (keyof MoveMap)[]).find((k) => def.moveMap[k] === moveId);
  const map: Record<string, InputBits> = {
    lp: Btn.LP, hp: Btn.HP, lk: Btn.LK, hk: Btn.HK, crLp: Btn.Down | Btn.LP, crLk: Btn.Down | Btn.LK, crHp: Btn.Down | Btn.HP, crHk: Btn.Down | Btn.HK,
    fHp: Btn.Right | Btn.HP, throw: Btn.Throw, throwB: Btn.Left | Btn.Throw,
    specialP: Btn.Special | P, specialK: Btn.Special | Btn.LK, specialPB: Btn.Left | Btn.Special | P, specialKB: Btn.Left | Btn.Special | Btn.LK,
    exP: Btn.Right | Btn.Special | P, exK: Btn.Right | Btn.Special | Btn.LK, super: Btn.Super, counterP: Btn.Block | P, counterK: Btn.Block | Btn.LK,
  };
  if (!slot || map[slot] === undefined) throw new Error(`${def.id}: no input for ${moveId}`);
  return map[slot];
}

function sim(def: FighterDef, dummy: FighterDef = PHANTOM) {
  const s = new Simulation({ p1: def, p2: dummy, roundsToWin: 2, roundSeconds: 99, training: { infiniteHealth: true, infiniteMeter: true, dummy: 'stand' } as never });
  skipIntro(s);
  place(s, -0.6, 0.35);
  return s;
}

/** Performs a combo route; returns the number of route steps that connected. */
function perform(def: FighterDef, route: string[]): { steps: number; hits: number } {
  const s = sim(def);
  const [a] = s.fighters;
  a.meter = 400;
  let steps = 0, hits = 0;
  for (let i = 0; i < route.length; i++) {
    const want = route[i];
    let started = false;
    for (let f = 0; f < 90 && !started; f++) {
      const ev = s.step([inputFor(def, want), 0]);
      hits += ev.filter((e) => e.type === 'hit' && e.attacker === 0).length;
      // release the buttons (keep holding the direction) so the next press is a fresh press
      const dirs = inputFor(def, want) & (Btn.Left | Btn.Right | Btn.Down | Btn.Block);
      const ev2 = s.step([dirs, 0]);
      hits += ev2.filter((e) => e.type === 'hit' && e.attacker === 0).length;
      started = a.move?.id === want || (a.move?.id === `${want}Hit`);
    }
    if (!started) break;
    // wait for this step to connect
    let connected = false;
    const proj = !!def.moves[want].projectile;
    for (let f = 0; f < 80 && !connected; f++) {
      const ev = s.step([0, 0]);
      const h = ev.filter((e) => e.type === 'hit' && e.attacker === 0 || e.type === 'throw' && e.attacker === 0).length;
      hits += h;
      connected = (a.moveConnected && a.move?.id === want) || (proj && h > 0);
      if (a.state !== 'attack' && !proj) break;
    }
    if (!connected) break;
    steps++;
  }
  run(s, 60);
  return { steps, hits };
}

describe('R&B Legends roster: the first six', () => {
  it('has six distinct playable fighters with the full ability set', () => {
    expect(LEGENDS).toHaveLength(6);
    for (const d of LEGENDS) {
      const kinds = Object.values(d.moves);
      expect(d.playable).toBe(true);
      expect(kinds.filter((m) => ['lp', 'hp', 'lk', 'hk', 'crLp', 'crLk', 'crHp', 'crHk'].includes(m.id))).toHaveLength(8);
      expect(['specialP', 'specialK', 'specialPB', 'specialKB'].every((k) => d.moves[k]?.kind === 'special')).toBe(true);
      expect(kinds.filter((m) => m.ex)).toHaveLength(2);
      expect(kinds.filter((m) => m.kind === 'throw')).toHaveLength(2);
      expect(kinds.filter((m) => m.kind === 'counter')).toHaveLength(2);
      expect(d.moves.super.kind).toBe('super');
      expect(d.rageMode).toBeTruthy();
      expect(d.finalNote).toBeTruthy();
      expect(d.combos).toHaveLength(10);
      expect(d.costumes).toHaveLength(5);
      for (const id of Object.values(d.moveMap)) expect(d.moves[id as string], `${d.id} ${id}`).toBeTruthy();
    }
  });

  it('gives every fighter a different special-move kit and physics', () => {
    const sig = LEGENDS.map((d) => ['specialP', 'specialK', 'specialPB', 'specialKB'].map((k) => d.moves[k].name).join('|'));
    expect(new Set(sig).size).toBe(6);
    const phys = LEGENDS.map((d) => JSON.stringify(d.physics));
    expect(new Set(phys).size).toBe(6);
  });

  for (const d of LEGENDS) {
    for (const c of d.combos!) {
      it(`${d.name}: combo "${c.name}" (${c.route.join(' > ')}) connects every step`, () => {
        const r = perform(d, c.route);
        expect(r.steps).toBe(c.route.length);
      });
    }
  }
});

describe('new combat mechanics', () => {
  const get = (id: string) => LEGENDS.find((d) => d.id === id)!;

  it('counter stance absorbs a strike and hits back', () => {
    const s = new Simulation({ p1: get('moon-phantom'), p2: PHANTOM, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, -0.4, 0.4);
    s.step([Btn.Block | Btn.LP, 0]);
    run(s, 3);
    const ev = run(s, 30, 0, Btn.HP);
    expect(ev.some((e) => e.type === 'counter' && e.player === 0)).toBe(true);
    expect(s.fighters[1].health).toBeLessThan(s.fighters[1].maxHealth);
    expect(s.fighters[0].health).toBe(s.fighters[0].maxHealth);
  });

  it('Titan Soul armour absorbs a jab during Soul Shoulder and still hits', () => {
    const s = new Simulation({ p1: get('titan-soul'), p2: PHANTOM, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, -0.9, 0.2);
    s.step([Btn.Special | Btn.LP, 0]);
    run(s, 3);
    const ev = run(s, 40, 0, Btn.LP);
    expect(ev.some((e) => e.type === 'armor' && e.player === 0)).toBe(true);
    expect(ev.some((e) => e.type === 'hit' && e.attacker === 0 && e.moveId === 'specialP')).toBe(true);
  });

  it('command grab beats a blocking opponent and cannot be teched', () => {
    const s = new Simulation({ p1: get('titan-soul'), p2: PHANTOM, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, -0.5, 0.5);
    s.step([Btn.Left | Btn.Special | Btn.LP, Btn.Block]);
    const ev = run(s, 8, 0, Btn.Block);
    expect(ev.some((e) => e.type === 'throw' && e.attacker === 0)).toBe(true);
    // a tech attempt after being grabbed does nothing
    ev.push(...run(s, 60, 0, Btn.Throw));
    expect(ev.some((e) => e.type === 'throw' && e.attacker === 0)).toBe(true);
    expect(ev.some((e) => e.type === 'throwTech')).toBe(false);
    expect(s.fighters[1].health).toBe(s.fighters[1].maxHealth - Math.round(165 * PHANTOM.physics.defenseMul));
  });

  it('back throw puts the opponent on the other side', () => {
    const s = new Simulation({ p1: get('queen-solara'), p2: PHANTOM, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, 0, 0.7);
    s.step([Btn.Left | Btn.Throw, 0]);
    run(s, 40);
    expect(s.fighters[1].x).toBeLessThan(s.fighters[0].x);
  });

  it('Silent Step teleports behind the opponent', () => {
    const s = new Simulation({ p1: get('shadow-angel'), p2: PHANTOM, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, -2.5, 1.0);
    s.step([Btn.Special | Btn.LK, 0]);
    const ev = run(s, 20);
    expect(ev.some((e) => e.type === 'teleport')).toBe(true);
    expect(s.fighters[0].x).toBeGreaterThan(s.fighters[1].x);
  });

  it('multi-hit rush hits three times', () => {
    const s = new Simulation({ p1: get('miss-voltage'), p2: PHANTOM, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, -0.5, 0.4);
    s.step([Btn.Special | Btn.LP, 0]);
    const ev = run(s, 60);
    expect(ev.filter((e) => e.type === 'hit' && e.attacker === 0 && e.moveId === 'specialP')).toHaveLength(3);
  });

  it('enhanced specials need and spend one meter level', () => {
    const s = new Simulation({ p1: get('gravity-x'), p2: PHANTOM, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, -0.5, 0.4);
    s.fighters[0].meter = 0;
    s.step([Btn.Right | Btn.Special | Btn.LP, 0]);
    expect(s.fighters[0].move?.id).toBe('specialP');
    run(s, 80);
    s.fighters[0].meter = 150;
    s.step([Btn.Right | Btn.Special | Btn.LP, 0]);
    expect(s.fighters[0].move?.id).toBe('exP');
    expect(s.fighters[0].meter).toBe(50);
  });

  it('per-fighter Rage Mode changes speed', () => {
    const s = new Simulation({ p1: get('shadow-angel'), p2: PHANTOM, roundsToWin: 2, roundSeconds: 99 });
    skipIntro(s);
    place(s, -3, 3);
    const f = s.fighters[0];
    f.health = f.maxHealth * 0.2;
    f.meter = 100;
    s.step([Btn.Block | Btn.Super, 0]);
    expect(f.rage).toBeGreaterThan(0);
    const x0 = f.x;
    run(s, 10, Btn.Right);
    expect(f.x - x0).toBeGreaterThan(9 * f.def.physics.walkForward * 1.25);
  });
});
