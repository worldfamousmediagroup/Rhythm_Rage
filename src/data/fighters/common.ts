import type { MoveData } from '../../combat/types';

/** Builds a MoveData with sensible defaults so fighter files stay readable. */
export function mv(p: Partial<MoveData> & Pick<MoveData, 'id' | 'name' | 'startup' | 'active' | 'recovery' | 'damage' | 'hitbox'>): MoveData {
  return {
    kind: 'normal',
    anim: p.id,
    chip: 0,
    hitstun: 16,
    blockstun: 11,
    hitstop: 8,
    pushback: 0.09,
    level: 'mid',
    meterGain: 8,
    guardDamage: 8,
    ...p,
  };
}

/** Shared throw used by every fighter (damage tuned per fighter). */
export function throwMove(name: string, damage: number): MoveData {
  return mv({
    id: 'throw',
    name,
    kind: 'throw',
    startup: 5,
    active: 2,
    recovery: 22,
    damage,
    hitbox: { x: 0.65, y: 0.6, w: 0.9, h: 0.8 },
    meterGain: 15,
    guardDamage: 0,
  });
}

export function moveRecord(list: MoveData[]): Record<string, MoveData> {
  const out: Record<string, MoveData> = {};
  for (const m of list) out[m.id] = m;
  return out;
}
