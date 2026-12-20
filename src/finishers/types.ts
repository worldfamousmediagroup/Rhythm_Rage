/**
 * FINAL JUDGMENT: data model for cinematic finishers.
 *
 * Every finisher is a timeline of cues (frames at 60 per second). The render-side engine
 * (src/render/finisherEngine.ts) plays any script; nothing here touches Babylon, so scripts
 * and commands are unit-testable. Positions are in "stage space" around the beaten fighter:
 * x is measured from the loser toward the winner's side (negative = winner's side), y up, z
 * toward the back wall (negative = toward the camera).
 */

export type FinisherSlot = 'primary' | 'encore' | 'ultimate';

/** One step of a command. Directions are relative to the winner's facing (F = toward the loser). */
export type Step = 'U' | 'D' | 'F' | 'B' | 'LP' | 'HP' | 'LK' | 'HK' | 'SP' | 'SU' | 'BL' | 'TH';

export type Vec3 = [number, number, number];
export type RGB = [number, number, number];

export interface ActorCue {
  at: number;
  clip: string;
  /** Clip playback speed (1 = authored speed). */
  rate?: number;
  /** Start offset into the clip, seconds. */
  from?: number;
  /** Freeze the clip at `from` instead of playing it. */
  hold?: boolean;
  fade?: number;
  /** Stage-space position; when moveFrames is set the actor glides from where it was to here. */
  pos?: Vec3;
  moveFrames?: number;
  /** Which way the actor faces. */
  face?: 'other' | 'away' | 'camera';
  visible?: boolean;
}

export interface CameraCue {
  at: number;
  pos: Vec3;
  target: Vec3;
  /** Frames to blend from the previous shot (0 = cut). */
  blend?: number;
}

export interface LightCue {
  at: number;
  /** 0 = normal arena lighting, 1 = black. */
  dark: number;
  blend?: number;
  /** Tint the arena lights toward this colour (0..1 strength). */
  tint?: RGB;
  tintAmount?: number;
  /** Spotlight over a stage-space x (null = off). */
  spot?: { x: number; color: RGB; intensity: number } | null;
}

export type PropKind =
  | 'eclipse' | 'sun' | 'throne' | 'rose' | 'speakers' | 'mic' | 'piano' | 'wings' | 'halo' | 'hat' | 'web' | 'lasso'
  | 'contracts' | 'chains' | 'tornado' | 'portal' | 'disco' | 'ghosts' | 'fireRing' | 'vortex' | 'notes' | 'emblem'
  | 'boardroom' | 'pillars' | 'crown' | 'meteor' | 'cracks';

export interface PropCue {
  at: number;
  until: number;
  prop: PropKind;
  pos: Vec3;
  color?: RGB;
  scale?: number;
  /** spin: turn about Y; orbit: circle around pos; fly: travel pos -> to; grow: scale up from 0; pulse: breathe; rise: climb from below. */
  anim?: 'static' | 'spin' | 'orbit' | 'fly' | 'grow' | 'pulse' | 'rise' | 'boomerang';
  to?: Vec3;
  /** Count for multi-part props (ghosts, pillars, contracts, notes). */
  count?: number;
  /** Image for the emblem prop (path relative to BASE_URL). */
  image?: string;
}

export type FxKind = 'burst' | 'ring' | 'shake' | 'rumble' | 'sound' | 'flash' | 'lightning' | 'announce';

export interface FxCue {
  at: number;
  /** For lightning: keep crackling until this frame. */
  until?: number;
  kind: FxKind;
  pos?: Vec3;
  color?: RGB;
  /** burst: particle count; ring: max radius; shake: strength; rumble: 0..1; flash: 0..1. */
  amount?: number;
  /** sound: effect name; announce: spoken text. */
  name?: string;
}

/** Slow motion between two frames: clips play at `rate`. */
export interface SlowCue {
  at: number;
  until: number;
  rate: number;
}

export interface LineCue {
  at: number;
  until: number;
  text: string;
  speaker?: string;
  /** Subtitle style: 'line' for spoken dialogue, 'shout' for a big word on screen. */
  style?: 'line' | 'shout';
}

export interface FinisherScript {
  id: string;
  /** Fighter id this belongs to (or 'stage:<arena>' / 'duet:<a>+<b>'). */
  owner: string;
  slot: FinisherSlot | 'stage' | 'duet';
  name: string;
  desc: string;
  frames: number;
  command: Step[];
  /** Dialogue said at the end of the sequence (also shown on the results screen). */
  victory: string;
  winner: ActorCue[];
  loser: ActorCue[];
  camera: CameraCue[];
  light: LightCue[];
  props: PropCue[];
  fx: FxCue[];
  slow?: SlowCue[];
  lines?: LineCue[];
  /** Music handling: duck the beat, or hand over to the victory sting at this frame. */
  musicOutAt?: number;
  /** False when the sequence needs art or animation that does not exist yet. */
  available: boolean;
  /** What is still missing for a fully authored version (shown to the developer, documented). */
  missing?: string[];
}

/** An unbuilt slot: listed in the collection, never playable. */
export interface FinisherPlaceholder {
  id: string;
  owner: string;
  slot: FinisherSlot;
  requirement: string;
}
