import type { CameraCue, FinisherScript, FxCue, RGB, Step, Vec3 } from './types';

/** Shared building blocks for authoring finisher timelines. */

export const COL = {
  gold: [1, 0.78, 0.3] as RGB,
  crimson: [1, 0.12, 0.12] as RGB,
  violet: [0.6, 0.3, 1] as RGB,
  purple: [0.55, 0.15, 0.85] as RGB,
  blue: [0.3, 0.6, 1] as RGB,
  cyan: [0.3, 0.95, 1] as RGB,
  white: [1, 1, 1] as RGB,
  fire: [1, 0.45, 0.08] as RGB,
  rose: [1, 0.35, 0.55] as RGB,
  roseGold: [1, 0.62, 0.5] as RGB,
  electric: [0.55, 0.8, 1] as RGB,
  lime: [0.75, 1, 0.25] as RGB,
  shadow: [0.35, 0.2, 0.6] as RGB,
  sun: [1, 0.6, 0.15] as RGB,
  cosmic: [0.45, 0.55, 1] as RGB,
  silver: [0.85, 0.88, 0.95] as RGB,
};

/** Where the winner stands by default (stage space). */
export const W: Vec3 = [-1.2, 0, 0];

export const SHOT = {
  wide: (at: number, blend = 30): CameraCue => ({ at, pos: [-0.6, 1.5, -4.8], target: [-0.6, 0.9, 0], blend }),
  winner: (at: number, blend = 30): CameraCue => ({ at, pos: [-2.4, 1.3, -2.7], target: [-1.2, 1.1, 0], blend }),
  low: (at: number, blend = 30): CameraCue => ({ at, pos: [-0.5, 0.35, -3.3], target: [-0.5, 1.5, 0], blend }),
  face: (at: number, blend = 40): CameraCue => ({ at, pos: [-0.75, 1.9, -1.45], target: [-1.2, 1.75, 0], blend }),
  loser: (at: number, blend = 25): CameraCue => ({ at, pos: [0.9, 1.2, -2.6], target: [0, 1, 0], blend }),
  high: (at: number, blend = 40): CameraCue => ({ at, pos: [-0.6, 4.2, -3.6], target: [-0.6, 0.2, 0], blend }),
  side: (at: number, blend = 40): CameraCue => ({ at, pos: [1.9, 1.2, -3.2], target: [-0.7, 1.1, 0], blend }),
  sky: (at: number, blend = 40): CameraCue => ({ at, pos: [-0.6, 0.8, -5.2], target: [-0.5, 2.4, 0], blend }),
};

/** The big hit: particles, rings, shake, rumble, flash and sound, all on one frame. */
export function impact(at: number, pos: Vec3, color: RGB, size = 1): FxCue[] {
  return [
    { at, kind: 'burst', pos, color, amount: Math.round(140 * size) },
    { at, kind: 'burst', pos: [pos[0], 0.15, pos[2]], color: COL.white, amount: Math.round(50 * size) },
    { at, kind: 'ring', pos: [pos[0], 0.05, pos[2]], color, amount: 4 * size },
    { at: at + 4, kind: 'ring', pos: [pos[0], 0.05, pos[2]], color: COL.white, amount: 2.6 * size },
    { at, kind: 'shake', amount: 0.12 * size },
    { at, kind: 'rumble', amount: Math.min(1, 0.7 * size) },
    { at, kind: 'flash', amount: 0.6 },
    { at, kind: 'sound', name: 'impact' },
    { at: at + 2, kind: 'sound', name: 'boom' },
  ];
}

export interface Draft extends Omit<FinisherScript, 'winner' | 'loser' | 'camera' | 'light' | 'props' | 'fx'> {
  winner?: FinisherScript['winner'];
  loser?: FinisherScript['loser'];
  camera?: FinisherScript['camera'];
  light?: FinisherScript['light'];
  props?: FinisherScript['props'];
  fx?: FinisherScript['fx'];
}

/**
 * Fill in the parts most finishers share: the loser rises groggy and drops on the climax,
 * the lights dim in and come back for the victory pose, and the victory line closes the scene.
 */
export function finisher(d: Draft, climax: number, opts: { endClip?: string; outroShot?: boolean } = {}): FinisherScript {
  const end = d.frames;
  const loser = d.loser ?? [
    { at: 0, clip: 'knockdown', from: 1.6, hold: true, pos: [0, 0, 0], face: 'other' },
    { at: 20, clip: 'wakeup', rate: 0.8, fade: 0.25 },
    { at: 70, clip: 'dizzy', fade: 0.3 },
    { at: climax, clip: 'hitHigh', fade: 0.04 },
    { at: climax + 14, clip: 'knockdown', fade: 0.1 },
  ];
  const winner = [...(d.winner ?? [])];
  if (opts.endClip !== '') winner.push({ at: end - 80, clip: opts.endClip ?? 'victory', fade: 0.35 });
  const camera = [...(d.camera ?? [SHOT.wide(0, 0)])];
  if (opts.outroShot !== false) camera.push(SHOT.face(end - 75, 45));
  const light = [...(d.light ?? [{ at: 0, dark: 0.85, blend: 30, spot: { x: W[0], color: COL.white, intensity: 2.4 } }])];
  light.push({ at: end - 90, dark: 0.35, blend: 40 });
  const lines = [...(d.lines ?? []), { at: end - 70, until: end, text: d.victory, speaker: undefined, style: 'line' as const }];
  return { ...d, winner, loser, camera, light, props: d.props ?? [], fx: d.fx ?? [], lines };
}

export const cmd = (...s: Step[]): Step[] => s;
