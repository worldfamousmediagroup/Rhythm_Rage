import type { Box, HitLevel, MoveData, MoveMap } from '../../combat/types';
import { mv } from './common';

/**
 * Shared building blocks for the R&B Legends roster.
 *
 * Every fighter gets the same 13 normal SLOTS (so controls stay consistent), but the frame data,
 * damage, reach, chains and names come from a per-fighter profile, and each fighter supplies its
 * own specials, enhanced specials, counters, throws and super. Animation keys are clip ids from
 * the shared CC0 library (see tools/character-builder/characters.mjs).
 */

export type NormalKey = 'lp' | 'hp' | 'lk' | 'hk' | 'crLp' | 'crLk' | 'crHp' | 'crHk' | 'fHp' | 'jLp' | 'jHp' | 'jLk' | 'jHk';

export interface NormalProfile {
  names: Record<NormalKey, string>;
  /** Frames added to every normal's startup (negative = faster). */
  speed: number;
  /** Damage multiplier. */
  power: number;
  /** Horizontal reach multiplier for hitboxes. */
  reach: number;
  /** Frames added to recovery. */
  recovery: number;
  /** Target-combo chains (move ids). */
  chains: Partial<Record<NormalKey, string[]>>;
  /** Per-move overrides (animation, level, launch...). */
  over?: Partial<Record<NormalKey, Partial<MoveData>>>;
}

const BASE: Record<NormalKey, Parameters<typeof mv>[0]> = {
  lp: { id: 'lp', name: '', anim: 'lp', startup: 5, active: 2, recovery: 8, damage: 32, hitstun: 15, blockstun: 10, hitstop: 7, level: 'high',
    pushback: 0.045, hitbox: { x: 0.72, y: 1.28, w: 0.55, h: 0.25 }, extendHurt: { x: 0.5, y: 1.22, w: 0.4, h: 0.3 }, specialCancel: true, meterGain: 5 },
  hp: { id: 'hp', name: '', anim: 'hp', startup: 9, active: 3, recovery: 17, damage: 80, hitstun: 21, blockstun: 15, hitstop: 11, level: 'high', pushback: 0.07,
    hitbox: { x: 0.85, y: 1.2, w: 0.7, h: 0.38 }, extendHurt: { x: 0.6, y: 1.15, w: 0.5, h: 0.35 }, specialCancel: true, meterGain: 10, guardDamage: 15 },
  lk: { id: 'lk', name: '', anim: 'lk', startup: 6, active: 3, recovery: 9, damage: 38, hitstun: 16, blockstun: 10, hitstop: 7, pushback: 0.05,
    hitbox: { x: 0.88, y: 0.58, w: 0.6, h: 0.3 }, extendHurt: { x: 0.6, y: 0.55, w: 0.5, h: 0.3 }, specialCancel: true, meterGain: 5 },
  hk: { id: 'hk', name: '', anim: 'hk', startup: 11, active: 4, recovery: 20, damage: 90, hitstun: 22, blockstun: 16, hitstop: 12, level: 'high', pushback: 0.14,
    hitbox: { x: 1.0, y: 1.1, w: 0.82, h: 0.42 }, extendHurt: { x: 0.7, y: 1.05, w: 0.6, h: 0.4 }, meterGain: 11, guardDamage: 17 },
  crLp: { id: 'crLp', name: '', anim: 'crLp', startup: 5, active: 2, recovery: 8, damage: 26, hitstun: 14, blockstun: 9, hitstop: 6, pushback: 0.04,
    hitbox: { x: 0.7, y: 0.75, w: 0.5, h: 0.25 }, specialCancel: true, meterGain: 4 },
  crLk: { id: 'crLk', name: '', anim: 'crLk', startup: 6, active: 3, recovery: 10, damage: 28, hitstun: 15, blockstun: 9, hitstop: 6, level: 'low', pushback: 0.045,
    hitbox: { x: 0.9, y: 0.0, w: 0.7, h: 0.3 }, extendHurt: { x: 0.6, y: 0, w: 0.6, h: 0.3 }, specialCancel: true, meterGain: 4 },
  crHp: { id: 'crHp', name: '', anim: 'crHp', startup: 8, active: 4, recovery: 20, damage: 75, hitstun: 22, blockstun: 14, hitstop: 10, launch: 0.17, pushback: 0.03,
    hitbox: { x: 0.66, y: 1.0, w: 0.75, h: 1.2 }, specialCancel: true, meterGain: 10, guardDamage: 12 },
  crHk: { id: 'crHk', name: '', anim: 'crHk', startup: 10, active: 4, recovery: 24, damage: 75, hitstun: 20, blockstun: 14, hitstop: 10, level: 'low', knockdown: true,
    hitbox: { x: 1.0, y: 0.0, w: 0.9, h: 0.3 }, extendHurt: { x: 0.7, y: 0, w: 0.7, h: 0.3 }, meterGain: 10, guardDamage: 14 },
  fHp: { id: 'fHp', name: '', anim: 'overhead', startup: 18, active: 3, recovery: 15, damage: 70, hitstun: 19, blockstun: 12, hitstop: 10, level: 'overhead', advance: 0.03,
    hitbox: { x: 0.8, y: 0.9, w: 0.6, h: 0.9 }, meterGain: 10, guardDamage: 18 },
  jLp: { id: 'jLp', name: '', anim: 'jLp', kind: 'air', air: true, startup: 5, active: 6, recovery: 4, damage: 36, hitstun: 14, blockstun: 9, hitstop: 6, level: 'overhead',
    hitbox: { x: 0.6, y: 0.6, w: 0.55, h: 0.5 }, meterGain: 5 },
  jHp: { id: 'jHp', name: '', anim: 'jHp', kind: 'air', air: true, startup: 9, active: 5, recovery: 6, damage: 75, hitstun: 18, blockstun: 13, hitstop: 10, level: 'overhead',
    hitbox: { x: 0.7, y: 0.3, w: 0.7, h: 0.7 }, meterGain: 9 },
  jLk: { id: 'jLk', name: '', anim: 'jLk', kind: 'air', air: true, startup: 6, active: 8, recovery: 4, damage: 40, hitstun: 15, blockstun: 9, hitstop: 6, level: 'overhead',
    hitbox: { x: 0.6, y: 0.1, w: 0.6, h: 0.5 }, meterGain: 5 },
  jHk: { id: 'jHk', name: '', anim: 'jHk', kind: 'air', air: true, startup: 10, active: 5, recovery: 6, damage: 82, hitstun: 19, blockstun: 13, hitstop: 11, level: 'overhead',
    hitbox: { x: 0.85, y: 0.1, w: 0.8, h: 0.6 }, meterGain: 10 },
};

const scaleBox = (b: Box, reach: number): Box => ({ ...b, x: b.x * reach, w: b.w * (0.5 + reach * 0.5) });

export function normals(p: NormalProfile): MoveData[] {
  return (Object.keys(BASE) as NormalKey[]).map((k) => {
    const b = BASE[k];
    const o = p.over?.[k] ?? {};
    return mv({
      ...b,
      name: p.names[k],
      startup: Math.max(3, b.startup + p.speed),
      recovery: Math.max(3, b.recovery + p.recovery),
      damage: Math.round(b.damage * p.power),
      hitbox: scaleBox(b.hitbox, p.reach),
      extendHurt: b.extendHurt ? scaleBox(b.extendHurt, p.reach) : undefined,
      chains: p.chains[k],
      ...o,
    });
  });
}

/** Two throws: a forward throw and a back throw that swaps sides. */
export function throws(forward: string, fwdDmg: number, back: string, backDmg: number, over: Partial<MoveData> = {}): MoveData[] {
  const base = { kind: 'throw' as const, startup: 5, active: 2, recovery: 22, hitbox: { x: 0.65, y: 0.6, w: 0.9, h: 0.8 }, meterGain: 15, guardDamage: 0 };
  return [
    mv({ ...base, id: 'throw', name: forward, anim: 'throw', damage: fwdDmg, ...over }),
    mv({ ...base, id: 'throwB', name: back, anim: 'throw', damage: backDmg, swapSides: true, ...over }),
  ];
}

/** Counter stance + its automatic follow-up strike. */
export function counter(id: string, name: string, levels: HitLevel[], followName: string, damage: number, opts: { anim?: string; followAnim?: string; window?: number; launch?: number; knockdown?: boolean } = {}): MoveData[] {
  const fu = `${id}Hit`;
  return [
    mv({ id, name, kind: 'counter', anim: opts.anim ?? 'block', startup: 3, active: opts.window ?? 14, recovery: 20, damage: 0, hitstun: 0, blockstun: 0, hitstop: 0,
      hitbox: { x: 0, y: 0, w: 0, h: 0 }, counter: { levels, followUp: fu }, meterGain: 0, guardDamage: 0, fx: 'counter' }),
    mv({ id: fu, name: followName, kind: 'special', anim: opts.followAnim ?? 'hook', startup: 1, active: 2, recovery: 16, damage, hitstun: 24, blockstun: 0, hitstop: 14,
      knockdown: opts.knockdown ?? !opts.launch, launch: opts.launch, pushback: 0.14, hitbox: { x: 0.7, y: 0.6, w: 0.9, h: 1.0 }, meterGain: 14, guardDamage: 0 }),
  ];
}

export const FULL_MOVE_MAP: MoveMap = {
  lp: 'lp', hp: 'hp', lk: 'lk', hk: 'hk', crLp: 'crLp', crLk: 'crLk', crHp: 'crHp', crHk: 'crHk', fHp: 'fHp',
  jLp: 'jLp', jHp: 'jHp', jLk: 'jLk', jHk: 'jHk', throw: 'throw', specialP: 'specialP', specialK: 'specialK', super: 'super',
  specialPB: 'specialPB', specialKB: 'specialKB', exP: 'exP', exK: 'exK', throwB: 'throwB', counterP: 'counterP', counterK: 'counterK',
};

/** Meter cost of an enhanced special (one Rhythm Meter level). */
export const EX_COST = 100;
