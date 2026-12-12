import type { FighterDef, FighterStats, MoveData } from '../combat/types';

/**
 * Developer balancing overrides. Pure functions (unit-tested); the editing UI is only
 * compiled into development builds (see BalanceScreen and its import.meta.env.DEV guard).
 * Multipliers are 1 = unchanged.
 */
export interface BalanceOverride {
  stats?: Partial<FighterStats>;
  health?: number; // multiplier
  damage?: number; // multiplier on every move's damage (and projectile damage)
  moveSpeed?: number; // walk / dash multiplier
  jump?: number; // jump velocity multiplier
  meterGain?: number; // meter generation multiplier
  specialCost?: number; // multiplier on enhanced-special and super meter costs
  comboScaling?: number; // damage lost per extra combo hit (default 0.1)
  recovery?: number; // frames added to every move's recovery
  defense?: number; // incoming-damage multiplier
}

export type BalanceTable = Record<string, BalanceOverride>;

export const BALANCE_KEYS: { key: Exclude<keyof BalanceOverride, 'stats'>; label: string; min: number; max: number; step: number; base: number }[] = [
  { key: 'health', label: 'Health ×', min: 0.5, max: 1.5, step: 0.05, base: 1 },
  { key: 'damage', label: 'Attack damage ×', min: 0.5, max: 1.5, step: 0.05, base: 1 },
  { key: 'defense', label: 'Damage taken ×', min: 0.6, max: 1.4, step: 0.02, base: 1 },
  { key: 'moveSpeed', label: 'Movement speed ×', min: 0.6, max: 1.5, step: 0.05, base: 1 },
  { key: 'jump', label: 'Jump height ×', min: 0.7, max: 1.3, step: 0.02, base: 1 },
  { key: 'meterGain', label: 'Meter generation ×', min: 0.5, max: 2, step: 0.05, base: 1 },
  { key: 'specialCost', label: 'Special / super cost ×', min: 0.5, max: 1.5, step: 0.05, base: 1 },
  { key: 'comboScaling', label: 'Combo scaling per hit', min: 0, max: 0.25, step: 0.01, base: 0.1 },
  { key: 'recovery', label: 'Recovery frames +', min: -6, max: 10, step: 1, base: 0 },
];

export function applyBalance(def: FighterDef, o: BalanceOverride | undefined): FighterDef {
  if (!o || !Object.keys(o).length) return def;
  const dm = o.damage ?? 1;
  const rec = o.recovery ?? 0;
  const cost = o.specialCost ?? 1;
  const moves: Record<string, MoveData> = {};
  for (const [id, m] of Object.entries(def.moves)) {
    moves[id] = {
      ...m,
      damage: Math.round(m.damage * dm),
      recovery: Math.max(1, m.recovery + rec),
      meterCost: m.meterCost ? Math.round(m.meterCost * cost) : m.meterCost,
      projectile: m.projectile ? { ...m.projectile, damage: Math.round(m.projectile.damage * dm) } : undefined,
    };
  }
  const p = def.physics;
  const sp = o.moveSpeed ?? 1;
  return {
    ...def,
    stats: { ...def.stats, ...o.stats },
    physics: {
      ...p,
      maxHealth: Math.round(p.maxHealth * (o.health ?? 1)),
      walkForward: p.walkForward * sp,
      walkBack: p.walkBack * sp,
      dashSpeed: p.dashSpeed * sp,
      jumpVelocity: p.jumpVelocity * (o.jump ?? 1),
      defenseMul: p.defenseMul * (o.defense ?? 1),
    },
    moves,
    tuning: { ...def.tuning, meterGainMul: (def.tuning?.meterGainMul ?? 1) * (o.meterGain ?? 1), comboScaleStep: o.comboScaling ?? def.tuning?.comboScaleStep },
  };
}

const KEY = 'rhythm-rage.dev.balance';

export function loadBalance(): BalanceTable {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return raw && typeof raw === 'object' ? (raw as BalanceTable) : {};
  } catch {
    return {};
  }
}

export function saveBalance(t: BalanceTable): void {
  localStorage.setItem(KEY, JSON.stringify(t));
}
