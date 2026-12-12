import { Simulation, type MatchConfig } from '../../src/combat/simulation';
import { PHANTOM } from '../../src/data/fighters/phantom';
import { EMPRESS } from '../../src/data/fighters/empress';
import { ROUND_INTRO_FRAMES } from '../../src/combat/constants';
import type { InputBits } from '../../src/combat/types';

export function makeSim(over: Partial<MatchConfig> = {}): Simulation {
  return new Simulation({ p1: PHANTOM, p2: EMPRESS, roundsToWin: 2, roundSeconds: 99, ...over });
}

/** Step until the intro is over and fighters are idle (also flushes freeze frames). */
export function skipIntro(sim: Simulation): void {
  for (let i = 0; i < ROUND_INTRO_FRAMES + 5; i++) sim.step([0, 0]);
}

export function run(sim: Simulation, frames: number, p1: InputBits = 0, p2: InputBits = 0) {
  const events = [];
  for (let i = 0; i < frames; i++) events.push(...sim.step([p1, p2]));
  return events;
}

/** Press a button for one frame then release. */
export function tap(sim: Simulation, p1: InputBits, p2: InputBits = 0, after = 0) {
  const ev = [...sim.step([p1, p2])];
  ev.push(...run(sim, after));
  return ev;
}

/** Put the fighters at given x positions (p1 left of p2). */
export function place(sim: Simulation, x1: number, x2: number) {
  const [a, b] = sim.fighters;
  a.x = a.prevX = x1;
  b.x = b.prevX = x2;
  a.facing = x2 > x1 ? 1 : -1;
  b.facing = x2 > x1 ? -1 : 1;
}
