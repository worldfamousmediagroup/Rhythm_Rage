import type { FighterStateName, MoveData } from '../combat/types';

/**
 * Procedural pose animation library + registry.
 *
 * Poses are Euler rotations (degrees) for a shared humanoid joint set. Clips
 * are sampled from the SIMULATION's frame counters, so what you see is always
 * in sync with hitboxes; animation never decides whether an attack hits.
 * When real skeletal GLB animations arrive, they plug in behind the same
 * `sampleAnimation` interface (keyed by the same animation ids).
 */

export const JOINTS = [
  'hips', 'spine', 'chest', 'head',
  'uArmLead', 'fArmLead', 'uArmRear', 'fArmRear',
  'thighLead', 'shinLead', 'footLead', 'thighRear', 'shinRear', 'footRear',
] as const;
export type Joint = (typeof JOINTS)[number];
export type Euler = [number, number, number];

export interface Pose {
  rot: Partial<Record<Joint, Euler>>;
  /** Extra hip height offset (airborne / lying down). */
  lift?: number;
  /** Whole-body spin around Y in degrees (spin kicks). */
  spin?: number;
  /** If true, hips are placed by leg IK (feet on the floor). */
  grounded?: boolean;
}

export type FullPose = { rot: Record<Joint, Euler>; lift: number; spin: number; grounded: boolean };

const Z = (z: number): Euler => [0, 0, z];
const XYZ = (x: number, y: number, z: number): Euler => [x, y, z];

export const STANCE: Pose = {
  grounded: true,
  rot: {
    hips: XYZ(0, -20, 0), spine: Z(-6), chest: XYZ(0, 12, -4), head: XYZ(0, 8, 6),
    uArmLead: XYZ(-10, 0, 40), fArmLead: Z(105), uArmRear: XYZ(-15, 0, 22), fArmRear: Z(125),
    thighLead: Z(22), shinLead: Z(-22), footLead: Z(0), thighRear: Z(-16), shinRear: Z(-14), footRear: Z(10),
  },
};

const GUARD: Pose = {
  grounded: true,
  rot: { ...STANCE.rot, spine: Z(-2), uArmLead: XYZ(-15, 0, 55), fArmLead: Z(125), uArmRear: XYZ(-20, 0, 50), fArmRear: Z(130), head: XYZ(0, 0, -8) },
};

const CROUCH: Pose = {
  grounded: true,
  rot: { ...STANCE.rot, spine: Z(-22), chest: XYZ(0, 10, -8), head: XYZ(0, 0, 20), thighLead: Z(80), shinLead: Z(-110), footLead: Z(25), thighRear: Z(40), shinRear: Z(-120), footRear: Z(60) },
};

const CROUCH_GUARD: Pose = { grounded: true, rot: { ...CROUCH.rot, uArmLead: XYZ(-15, 0, 55), fArmLead: Z(125), uArmRear: XYZ(-20, 0, 50), fArmRear: Z(130) } };

const HIT: Pose = {
  grounded: true,
  rot: { ...STANCE.rot, spine: Z(16), chest: XYZ(0, -10, 14), head: XYZ(0, 0, 26), uArmLead: XYZ(-30, 0, -10), fArmLead: Z(50), uArmRear: XYZ(-30, 0, -25), fArmRear: Z(40) },
};
const AIR: Pose = {
  rot: { ...STANCE.rot, thighLead: Z(70), shinLead: Z(-100), thighRear: Z(30), shinRear: Z(-90), spine: Z(-10), uArmLead: XYZ(-10, 0, 50), fArmLead: Z(100) },
};
const AIR_HIT: Pose = {
  rot: { ...HIT.rot, spine: Z(30), chest: Z(15), thighLead: Z(30), shinLead: Z(-30), thighRear: Z(-10), shinRear: Z(-40), uArmLead: XYZ(-60, 0, 40), uArmRear: XYZ(-50, 0, -60) },
};
const LYING: Pose = {
  lift: 0.18,
  rot: { ...STANCE.rot, hips: XYZ(0, 0, 88), spine: Z(4), chest: Z(0), head: Z(-10), thighLead: Z(10), shinLead: Z(-10), thighRear: Z(-5), shinRear: Z(-5),
    uArmLead: XYZ(-70, 0, 10), fArmLead: Z(20), uArmRear: XYZ(-70, 0, -10), fArmRear: Z(15), footLead: Z(-30), footRear: Z(-30) },
};
const GUARD_BREAK: Pose = {
  grounded: true,
  rot: { ...HIT.rot, spine: Z(22), head: Z(30), uArmLead: XYZ(-60, 0, 150), fArmLead: Z(20), uArmRear: XYZ(-60, 0, 140), fArmRear: Z(20) },
};
const DASH: Pose = {
  grounded: true,
  rot: { ...STANCE.rot, spine: Z(-24), thighLead: Z(55), shinLead: Z(-60), thighRear: Z(-35), shinRear: Z(-30), uArmLead: XYZ(-10, 0, 30), uArmRear: XYZ(-10, 0, -20), fArmRear: Z(80) },
};
const BACKDASH: Pose = { grounded: true, rot: { ...STANCE.rot, spine: Z(14), thighLead: Z(40), shinLead: Z(-20), thighRear: Z(-10), shinRear: Z(-50) } };

/** Attack keyframes: windup (end of startup) and strike (active frames). */
export interface AttackClip {
  windup: Pose;
  strike: Pose;
  strike2?: Pose; // alternate strike for multi-hit visuals (super)
  spinDuringActive?: number;
}

const withRot = (base: Pose, rot: Pose['rot'], extra: Partial<Pose> = {}): Pose => ({ ...base, ...extra, rot: { ...base.rot, ...rot } });

const AIRBASE: Pose = { rot: AIR.rot };

export const ATTACK_CLIPS: Record<string, AttackClip> = {
  lp: {
    windup: withRot(STANCE, { chest: XYZ(0, 20, -4), uArmLead: XYZ(-10, 0, 50), fArmLead: Z(120) }),
    strike: withRot(STANCE, { chest: XYZ(0, -10, -8), spine: Z(-10), uArmLead: XYZ(-5, 0, 90), fArmLead: Z(4), head: XYZ(0, 0, 0) }),
  },
  hp: {
    windup: withRot(STANCE, { chest: XYZ(0, 40, -2), uArmRear: XYZ(-10, 0, 20), fArmRear: Z(140) }),
    strike: withRot(STANCE, { hips: XYZ(0, 15, 0), chest: XYZ(0, -35, -12), spine: Z(-14), uArmRear: XYZ(-5, 0, 92), fArmRear: Z(6), uArmLead: XYZ(-20, 0, 20), fArmLead: Z(110), thighRear: Z(-25), shinRear: Z(0) }),
  },
  lk: {
    windup: withRot(STANCE, { thighLead: Z(60), shinLead: Z(-100), spine: Z(4) }),
    strike: withRot(STANCE, { thighLead: Z(78), shinLead: Z(-4), footLead: Z(-30), spine: Z(14), thighRear: Z(-6), shinRear: Z(-8) }),
  },
  hk: {
    windup: withRot(STANCE, { hips: XYZ(0, 40, 0), thighRear: Z(70), shinRear: Z(-110), spine: Z(8), thighLead: Z(5), shinLead: Z(-10) }),
    strike: withRot(STANCE, { hips: XYZ(0, 70, 0), thighRear: Z(118), shinRear: Z(-4), footRear: Z(-30), spine: Z(30), chest: XYZ(0, -20, 8), thighLead: Z(-4), shinLead: Z(-6), uArmLead: XYZ(-30, 0, 40) }),
  },
  crLp: {
    windup: withRot(CROUCH, { uArmLead: XYZ(-10, 0, 50), fArmLead: Z(120) }),
    strike: withRot(CROUCH, { uArmLead: XYZ(-5, 0, 85), fArmLead: Z(5), chest: XYZ(0, -10, -8) }),
  },
  crLk: {
    windup: withRot(CROUCH, { thighLead: Z(60), shinLead: Z(-120) }),
    strike: withRot(CROUCH, { thighLead: Z(90), shinLead: Z(-2), footLead: Z(-40), spine: Z(-8) }),
  },
  crHp: {
    windup: withRot(CROUCH, { uArmRear: XYZ(-10, 0, -10), fArmRear: Z(120), spine: Z(-30) }),
    strike: withRot(STANCE, { spine: Z(8), chest: XYZ(0, -25, 10), uArmRear: XYZ(-5, 0, 168), fArmRear: Z(12), thighRear: Z(-10), shinRear: Z(-4) }),
  },
  crHk: {
    windup: withRot(CROUCH, { hips: XYZ(0, 30, 0), thighRear: Z(40), shinRear: Z(-120) }),
    strike: withRot(CROUCH, { hips: XYZ(0, 80, 0), thighRear: Z(92), shinRear: Z(-2), footRear: Z(-40), spine: Z(-30) }),
  },
  overhead: {
    windup: withRot(STANCE, { spine: Z(12), uArmLead: XYZ(-20, 0, 175), fArmLead: Z(40), uArmRear: XYZ(-20, 0, 165), fArmRear: Z(40) }),
    strike: withRot(STANCE, { spine: Z(-30), chest: Z(-10), uArmLead: XYZ(-15, 0, 70), fArmLead: Z(10), uArmRear: XYZ(-15, 0, 62), fArmRear: Z(12), thighLead: Z(45), shinLead: Z(-50) }),
  },
  jLp: { windup: withRot(AIRBASE, { uArmLead: XYZ(-10, 0, 50), fArmLead: Z(120) }), strike: withRot(AIRBASE, { uArmLead: XYZ(-5, 0, 70), fArmLead: Z(5) }) },
  jHp: { windup: withRot(AIRBASE, { uArmRear: XYZ(-15, 0, 170), fArmRear: Z(50) }), strike: withRot(AIRBASE, { uArmRear: XYZ(-5, 0, 55), fArmRear: Z(5), spine: Z(-25) }) },
  jLk: { windup: AIRBASE, strike: withRot(AIRBASE, { thighLead: Z(40), shinLead: Z(-5), footLead: Z(-30) }) },
  jHk: { windup: withRot(AIRBASE, { thighLead: Z(80), shinLead: Z(-120) }), strike: withRot(AIRBASE, { thighLead: Z(55), shinLead: Z(0), thighRear: Z(40), shinRear: Z(-110), spine: Z(18), footLead: Z(-40) }) },
  throw: {
    windup: withRot(STANCE, { uArmLead: XYZ(-20, 0, 70), fArmLead: Z(40), uArmRear: XYZ(-20, 0, 65), fArmRear: Z(45), spine: Z(-15) }),
    strike: withRot(STANCE, { uArmLead: XYZ(-10, 0, 85), fArmLead: Z(25), uArmRear: XYZ(-10, 0, 80), fArmRear: Z(25), spine: Z(-18) }),
  },
  dashStrike: {
    windup: withRot(DASH, { spine: Z(-34), uArmLead: XYZ(-10, 0, -20), fArmLead: Z(70) }),
    strike: withRot(DASH, { spine: Z(-30), uArmLead: XYZ(-5, 0, 88), fArmLead: Z(0), thighLead: Z(70), shinLead: Z(-75), thighRear: Z(-45), shinRear: Z(-10) }),
  },
  spinKick: {
    windup: withRot(STANCE, { thighRear: Z(50), shinRear: Z(-110), spine: Z(6), uArmLead: XYZ(-40, 0, 90), fArmLead: Z(10) }),
    strike: withRot(STANCE, { thighRear: Z(105), shinRear: Z(-2), footRear: Z(-30), spine: Z(26), thighLead: Z(-4), shinLead: Z(-6), uArmLead: XYZ(-70, 0, 100), fArmLead: Z(5) }),
    spinDuringActive: 360,
  },
  projectile: {
    windup: withRot(STANCE, { chest: XYZ(0, 35, 0), uArmLead: XYZ(-10, 0, 10), fArmLead: Z(110), uArmRear: XYZ(-10, 0, 5), fArmRear: Z(115), thighLead: Z(40), shinLead: Z(-40) }),
    strike: withRot(STANCE, { chest: XYZ(0, -5, -6), spine: Z(-12), uArmLead: XYZ(0, 0, 90), fArmLead: Z(0), uArmRear: XYZ(0, 0, 85), fArmRear: Z(0), thighLead: Z(45), shinLead: Z(-45), thighRear: Z(-30), shinRear: Z(-4) }),
  },
  crownBreaker: {
    windup: withRot(STANCE, { thighLead: Z(155), shinLead: Z(-10), spine: Z(18), thighRear: Z(-8), shinRear: Z(-6), uArmLead: XYZ(-60, 0, 60), uArmRear: XYZ(-60, 0, -30) }),
    strike: withRot(STANCE, { thighLead: Z(42), shinLead: Z(-6), footLead: Z(-20), spine: Z(-22), thighRear: Z(-20), shinRear: Z(-10), uArmLead: XYZ(-50, 0, 20), uArmRear: XYZ(-60, 0, -40) }),
  },
  super: {
    windup: withRot(STANCE, { spine: Z(10), chest: XYZ(0, 40, 0), uArmLead: XYZ(-40, 0, 160), fArmLead: Z(20), uArmRear: XYZ(-40, 0, 150), fArmRear: Z(20), thighLead: Z(40), shinLead: Z(-50) }),
    strike: withRot(STANCE, { spine: Z(-16), chest: XYZ(0, -15, -10), uArmLead: XYZ(-5, 0, 90), fArmLead: Z(3), thighLead: Z(55), shinLead: Z(-55), thighRear: Z(-35), shinRear: Z(-5) }),
    strike2: withRot(STANCE, { spine: Z(-16), chest: XYZ(0, 30, -10), uArmRear: XYZ(-5, 0, 95), fArmRear: Z(3), hips: XYZ(0, 20, 0), thighRear: Z(90), shinRear: Z(-4), thighLead: Z(-5) }),
    spinDuringActive: 360,
  },
};

const VICTORY: Record<string, Pose> = {
  phantom: withRot(STANCE, { hips: XYZ(0, 60, 0), chest: XYZ(0, 20, 0), spine: Z(4), head: XYZ(0, 30, -12), uArmLead: XYZ(-20, 0, 150), fArmLead: Z(110), uArmRear: XYZ(-10, 0, -15), fArmRear: Z(20), thighLead: Z(-10), shinLead: Z(-10), thighRear: Z(10), shinRear: Z(-30) }),
  empress: withRot(STANCE, { hips: XYZ(0, 70, 0), spine: Z(6), head: XYZ(0, 20, -16), uArmLead: XYZ(-35, 0, 170), fArmLead: Z(10), uArmRear: XYZ(-35, 0, 165), fArmRear: Z(10), thighLead: Z(8), shinLead: Z(-4), thighRear: Z(-8), shinRear: Z(-4) }),
};

const INTRO: Record<string, Pose> = {
  phantom: withRot(STANCE, { hips: XYZ(0, 80, 0), head: XYZ(0, 0, 25), uArmLead: XYZ(-20, 0, 160), fArmLead: Z(120), thighLead: Z(5), shinLead: Z(-5), thighRear: Z(-5), shinRear: Z(-5) }),
  empress: withRot(STANCE, { hips: XYZ(0, 70, 0), spine: Z(6), uArmLead: XYZ(-60, 0, 40), fArmLead: Z(120), uArmRear: XYZ(-60, 0, 35), fArmRear: Z(125), thighLead: Z(5), shinLead: Z(-3), thighRear: Z(-5), shinRear: Z(-3) }),
};

export interface AnimInput {
  model: string;
  state: FighterStateName;
  stateFrame: number;
  move: MoveData | null;
  moveFrame: number;
  crouching: boolean;
  vy: number;
  /** Absolute frame counter for idle breathing. */
  time: number;
  /** Blocking with Down held. */
  lowGuard: boolean;
  /** Cinematics may force a specific skeletal clip (seconds into it). */
  override?: { clip: string; t: number; fade?: number };
}

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const rot: Pose['rot'] = {};
  for (const j of JOINTS) {
    const ra = a.rot[j] ?? STANCE.rot[j] ?? [0, 0, 0];
    const rb = b.rot[j] ?? STANCE.rot[j] ?? [0, 0, 0];
    rot[j] = [ra[0] + (rb[0] - ra[0]) * t, ra[1] + (rb[1] - ra[1]) * t, ra[2] + (rb[2] - ra[2]) * t];
  }
  return {
    rot,
    lift: (a.lift ?? 0) + ((b.lift ?? 0) - (a.lift ?? 0)) * t,
    spin: (a.spin ?? 0) + ((b.spin ?? 0) - (a.spin ?? 0)) * t,
    grounded: t < 0.5 ? a.grounded : b.grounded,
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Target pose for a fighter this frame. */
export function sampleAnimation(i: AnimInput): Pose {
  const breathe = Math.sin(i.time * 0.08) * 2;
  switch (i.state) {
    case 'idle':
    case 'land':
      return withRot(STANCE, { spine: Z(-6 + breathe), chest: XYZ(0, 12, -4 - breathe) });
    case 'walkF':
    case 'walkB': {
      const ph = i.stateFrame * 0.22 * (i.state === 'walkF' ? 1 : -1);
      const s = Math.sin(ph);
      return withRot(STANCE, {
        thighLead: Z(22 + s * 18), shinLead: Z(-22 - Math.max(0, -s) * 30),
        thighRear: Z(-16 - s * 18), shinRear: Z(-14 - Math.max(0, s) * 30),
        spine: Z(-6 + Math.cos(ph * 2) * 2),
      });
    }
    case 'dashF':
      return DASH;
    case 'dashB':
      return BACKDASH;
    case 'crouch':
      return CROUCH;
    case 'jumpSquat':
      return lerpPose(STANCE, CROUCH, 0.6);
    case 'air':
      return AIR;
    case 'block':
    case 'blockstun':
      return i.lowGuard ? CROUCH_GUARD : GUARD;
    case 'hitstun':
      return i.crouching ? withRot(CROUCH, { spine: Z(10), head: Z(25) }) : HIT;
    case 'airHit':
      return AIR_HIT;
    case 'guardBreak':
      return GUARD_BREAK;
    case 'knockdown':
    case 'ko':
      return i.state === 'ko' && i.vy !== 0 ? lerpPose(AIR_HIT, LYING, 0.5) : LYING;
    case 'getup':
      return lerpPose(LYING, CROUCH, ease(Math.min(1, i.stateFrame / 18)));
    case 'thrown':
      return withRot(HIT, { spine: Z(25), uArmLead: XYZ(-40, 0, 90) }, { lift: Math.min(0.4, i.stateFrame * 0.02) });
    case 'throwing':
      return lerpPose(ATTACK_CLIPS.throw.strike, withRot(STANCE, { spine: Z(16), uArmLead: XYZ(-10, 0, 165), fArmLead: Z(10), uArmRear: XYZ(-10, 0, 160), fArmRear: Z(10) }), ease(Math.min(1, i.stateFrame / 20)));
    case 'victory':
      return VICTORY[i.model] ?? VICTORY.phantom;
    case 'intro':
      return i.stateFrame < 60 ? INTRO[i.model] ?? INTRO.phantom : lerpPose(INTRO[i.model] ?? INTRO.phantom, STANCE, ease(Math.min(1, (i.stateFrame - 60) / 30)));
    case 'attack':
      return sampleAttack(i);
    default:
      return STANCE;
  }
}

function sampleAttack(i: AnimInput): Pose {
  const m = i.move;
  if (!m) return STANCE;
  const clip = ATTACK_CLIPS[m.anim] ?? ATTACK_CLIPS.lp;
  const base: Pose = m.air ? AIR : i.crouching && m.anim.startsWith('cr') ? CROUCH : STANCE;
  const f = i.moveFrame;
  const s = Math.max(1, m.startup);
  if (f <= s) {
    // Startup: stance -> windup (70%), windup -> strike (last 30%).
    const t = f / s;
    if (t < 0.7) return lerpPose(base, clip.windup, ease(t / 0.7));
    return lerpPose(clip.windup, clip.strike, ease((t - 0.7) / 0.3));
  }
  if (f <= m.startup + m.active) {
    let strike = clip.strike;
    if (clip.strike2 && Math.floor((f - m.startup) / 3) % 2 === 1) strike = clip.strike2;
    if (clip.spinDuringActive) return { ...strike, spin: (clip.spinDuringActive * (f - m.startup)) / m.active };
    return strike;
  }
  const r = (f - m.startup - m.active) / Math.max(1, m.recovery);
  return lerpPose(clip.strike, base, ease(Math.min(1, r)));
}

export function toFull(p: Pose): FullPose {
  const rot = {} as Record<Joint, Euler>;
  for (const j of JOINTS) rot[j] = (p.rot[j] ?? STANCE.rot[j] ?? [0, 0, 0]).slice() as Euler;
  return { rot, lift: p.lift ?? 0, spin: p.spin ?? 0, grounded: !!p.grounded };
}

/** Exponential blend of the displayed pose toward a target (animation blending). */
export function blendToward(cur: FullPose, target: Pose, k: number): void {
  for (const j of JOINTS) {
    const t = target.rot[j] ?? STANCE.rot[j] ?? [0, 0, 0];
    const c = cur.rot[j];
    c[0] += (t[0] - c[0]) * k;
    c[1] += (t[1] - c[1]) * k;
    c[2] += (t[2] - c[2]) * k;
  }
  cur.lift += ((target.lift ?? 0) - cur.lift) * k;
  // Spin snaps (it is a fast rotation already driven by frames).
  cur.spin = target.spin ?? 0;
  cur.grounded = !!target.grounded;
}
