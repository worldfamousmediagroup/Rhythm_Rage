import type { FighterDef, MoveData } from '../combat/types';
import type { KV } from '../settings/settings';

/**
 * Owner tuning for a legendary fighter. Every value is a percentage of a STANDARD fighter (or
 * seconds), so the panel reads the way the design brief is written ("health 125%"). Pure functions
 * (unit-tested); the editing UI is the owner panel, which only exists in owner/dev builds.
 */
export interface LegendTuning {
  healthPct: number;
  damagePct: number;
  speedPct: number;
  /** Incoming damage removed, in percent (15 = takes 85%). */
  defensePct: number;
  /** Dash and jump distance. */
  agilityPct: number;
  /** Guard (stamina) recovery. */
  staminaPct: number;
  /** Extra multiplier on specials, enhanced specials and the super. */
  specialPct: number;
  meterPct: number;
  counterPct: number;
  rageSeconds: number;
  /** Health restored by the recovery ability, percent of max health. */
  healPct: number;
}

/** Health of a standard fighter (the roster's middle). */
export const STANDARD_HEALTH = 1000;

export const TUNING_KEYS: { key: keyof LegendTuning; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'healthPct', label: 'Health', min: 80, max: 160, step: 5, unit: '%' },
  { key: 'damagePct', label: 'Attack damage', min: 80, max: 150, step: 5, unit: '%' },
  { key: 'speedPct', label: 'Movement speed', min: 80, max: 140, step: 5, unit: '%' },
  { key: 'defensePct', label: 'Damage reduction', min: 0, max: 40, step: 1, unit: '%' },
  { key: 'agilityPct', label: 'Agility (dash / jump)', min: 80, max: 130, step: 5, unit: '%' },
  { key: 'staminaPct', label: 'Stamina recovery', min: 50, max: 200, step: 5, unit: '%' },
  { key: 'specialPct', label: 'Special attack strength', min: 70, max: 150, step: 5, unit: '%' },
  { key: 'meterPct', label: 'Energy (meter) generation', min: 50, max: 200, step: 5, unit: '%' },
  { key: 'counterPct', label: 'Counterattack damage', min: 80, max: 200, step: 5, unit: '%' },
  { key: 'rageSeconds', label: 'Overthrow Mode duration', min: 4, max: 20, step: 1, unit: 's' },
  { key: 'healPct', label: 'Health recovery ability', min: 0, max: 30, step: 1, unit: '%' },
];

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The values a fighter definition already has, as tuning percentages. */
export function tuningOf(def: FighterDef): LegendTuning {
  const heal = Object.values(def.moves).find((m) => m.heal)?.heal?.fraction ?? 0;
  return {
    healthPct: Math.round((def.physics.maxHealth / STANDARD_HEALTH) * 100),
    damagePct: Math.round((def.legend?.damageMul ?? 1) * 100),
    speedPct: Math.round((def.legend?.speedMul ?? 1) * 100),
    defensePct: Math.round((def.legend?.damageReduction ?? 0) * 100),
    agilityPct: 100,
    staminaPct: Math.round((def.legend?.guardRegenMul ?? 1) * 100),
    specialPct: 100,
    meterPct: Math.round((def.tuning?.meterGainMul ?? 1) * 100),
    counterPct: Math.round((def.legend?.counterDamageMul ?? 1) * 100),
    rageSeconds: Math.round((def.rageMode?.frames ?? 8 * 60) / 60),
    healPct: Math.round(heal * 100),
  };
}

/** Applies owner tuning on top of a fighter definition (returns a new definition). */
export function applyLegendTuning(def: FighterDef, t: Partial<LegendTuning> | undefined): FighterDef {
  if (!t || !Object.keys(t).length) return def;
  const v = { ...tuningOf(def), ...t };
  const agility = v.agilityPct / 100;
  const special = v.specialPct / 100;
  const moves: Record<string, MoveData> = {};
  for (const [id, m] of Object.entries(def.moves)) {
    const boosted = m.kind === 'special' || m.kind === 'super';
    const dmg = (n: number) => (boosted ? Math.round(n * special) : n);
    moves[id] = {
      ...m,
      damage: dmg(m.damage),
      projectile: m.projectile ? { ...m.projectile, damage: dmg(m.projectile.damage) } : undefined,
      heal: m.heal ? { ...m.heal, fraction: v.healPct / 100 } : undefined,
    };
  }
  return {
    ...def,
    moves,
    physics: {
      ...def.physics,
      maxHealth: Math.round((STANDARD_HEALTH * v.healthPct) / 100),
      dashSpeed: r2(def.physics.dashSpeed * agility * 1000) / 1000,
      jumpForward: r2(def.physics.jumpForward * agility * 1000) / 1000,
    },
    legend: {
      scars: def.legend?.scars,
      damageMul: v.damagePct / 100,
      speedMul: v.speedPct / 100,
      damageReduction: v.defensePct / 100,
      guardRegenMul: v.staminaPct / 100,
      counterDamageMul: v.counterPct / 100,
    },
    tuning: { ...def.tuning, meterGainMul: v.meterPct / 100 },
    rageMode: def.rageMode ? { ...def.rageMode, frames: Math.round(v.rageSeconds * 60) } : undefined,
  };
}

const KEY = 'rb.owner.legendTuning';

function storage(): KV | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadLegendTuning(kv: KV | null = storage()): Partial<LegendTuning> {
  try {
    const raw = kv?.getItem(KEY);
    const o = raw ? JSON.parse(raw) : {};
    const out: Partial<LegendTuning> = {};
    for (const k of TUNING_KEYS) {
      const n = o?.[k.key];
      if (typeof n === 'number' && Number.isFinite(n)) out[k.key] = Math.min(k.max, Math.max(k.min, n));
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLegendTuning(t: Partial<LegendTuning>, kv: KV | null = storage()): void {
  try {
    kv?.setItem(KEY, JSON.stringify(t));
  } catch {
    /* ignore */
  }
}
