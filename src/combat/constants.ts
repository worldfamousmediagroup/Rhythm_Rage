/** Global combat tuning. All timings are in 60 Hz simulation frames. */
export const SIM_HZ = 60;
export const FRAME_MS = 1000 / SIM_HZ;

export const STAGE_HALF_WIDTH = 6.5;
export const MAX_SEPARATION = 8.0; // camera-bound distance between fighters
export const START_X = 1.6;

export const PUSHBOX_W = 0.62;
export const PUSHBOX_H_STAND = 1.8;
export const PUSHBOX_H_CROUCH = 1.15;
export const HURT_STAND = { x: 0, y: 0, w: 0.72, h: 1.85 };
export const HURT_CROUCH = { x: 0, y: 0, w: 0.8, h: 1.15 };
export const HURT_AIR = { x: 0, y: 0.25, w: 0.7, h: 1.5 };

export const INPUT_BUFFER_FRAMES = 6;
export const DASH_TAP_WINDOW = 12;
export const JUMP_SQUAT = 4;
export const LAND_FRAMES = 4;
export const KNOCKDOWN_FRAMES = 42;
export const GETUP_FRAMES = 22;
export const GUARD_BREAK_FRAMES = 50;

export const THROW_RANGE = 1.25;
export const THROW_TECH_WINDOW = 9;
export const THROW_ANIM_FRAMES = 34;

export const PERFECT_BLOCK_WINDOW = 6;
export const JUGGLE_LIMIT = 3;
export const COMBO_SCALE_STEP = 0.1;
export const COMBO_SCALE_MIN = 0.3;
/** Anti-spam: the last STALE_QUEUE moves a fighter started (supers excluded). Each earlier copy of a move in that list
 * takes STALE_STEP off its damage, chip, guard damage and meter gain, down to STALE_MIN. Mixing moves up clears it. */
export const STALE_QUEUE = 8;
export const STALE_STEP = 0.15;
export const STALE_MIN = 0.4;
export const SUPER_SCALE_MIN = 0.5;
export const HITSTUN_DECAY_MAX = 8;
export const COUNTER_DAMAGE_MUL = 1.2;
export const COUNTER_HITSTUN_BONUS = 4;

export const GUARD_MAX = 100;
export const GUARD_REGEN = 0.35;
export const GUARD_REGEN_DELAY = 60;

/** Rhythm Meter: 4 levels of 100 (FLOW, GROOVE, PLATINUM, RAGE). */
export const METER_PER_LEVEL = 100;
export const METER_MAX = 400;
export const METER_LEVEL_NAMES = ['—', 'FLOW', 'GROOVE', 'PLATINUM', 'RAGE'] as const;
export const SUPER_COST = 200;
export const PERFECT_BLOCK_METER = 12;
export const ON_BEAT_METER_MUL = 1.5;

/** Rage Mode: comeback state. */
export const RAGE_HEALTH_THRESHOLD = 0.3;
export const RAGE_COST = 100;
export const RAGE_FRAMES = 8 * SIM_HZ;
export const RAGE_DAMAGE_MUL = 1.15;

/** Soundtrack tempo shared by the sim beat clock and the audio engine. */
export const BPM = 96;
export const FRAMES_PER_BEAT = (SIM_HZ * 60) / BPM;
export const ON_BEAT_WINDOW = 5; // frames either side of the beat

export const SUPER_FREEZE = 36;
export const ROUND_INTRO_FRAMES = 110;
export const FIGHT_CALL_FRAME = 80;
export const KO_FRAMES = 170;
