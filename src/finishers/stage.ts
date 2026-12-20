import { COL, SHOT, cmd, finisher, impact } from './kit';
import type { FinisherScript } from './types';

/** Every Stage Finale command is the same, so players learn it once. */
export const STAGE_FINALE_COMMAND = cmd('D', 'D', 'SU');

/**
 * Stage Finales: arena-specific finishers. Only arenas whose set actually has the pieces the
 * scene needs are enabled; the painted backdrop arenas are flat images, so their concepts stay
 * planned until those sets are modelled.
 */
export const STAGE_FINALES: FinisherScript[] = [
  finisher({
    id: 'stage:studio', owner: 'stage:studio', slot: 'stage', name: 'Studio Feedback', available: true, frames: 420,
    desc: 'The studio monitors swing toward the opponent and a wall of speaker-generated sound blasts them across the room.',
    command: STAGE_FINALE_COMMAND, victory: 'That\'s a wrap.',
    winner: [{ at: 0, clip: 'idle', pos: [-1.3, 0, 0], face: 'other' }, { at: 40, clip: 'sing', fade: 0.2 }, { at: 190, clip: 'blast', fade: 0.06 }],
    loser: [
      { at: 0, clip: 'knockdown', from: 1.6, hold: true, pos: [0, 0, 0], face: 'other' },
      { at: 20, clip: 'wakeup', rate: 0.8, fade: 0.25 },
      { at: 70, clip: 'dizzy', fade: 0.3 },
      { at: 200, clip: 'hitBack', fade: 0.04, pos: [1.6, 0.4, 0.4], moveFrames: 20 },
      { at: 220, clip: 'knockdown', pos: [2.0, 0, 0.4], moveFrames: 10, fade: 0.1 },
    ],
    camera: [SHOT.wide(0, 0), SHOT.high(40, 50), SHOT.side(190, 15), SHOT.wide(240, 40)],
    light: [{ at: 0, dark: 0.8, blend: 30, tint: COL.cyan, tintAmount: 0.3, spot: { x: -1.3, color: [0.8, 0.95, 1], intensity: 2.4 } }],
    props: [{ at: 30, until: 400, prop: 'speakers', pos: [-1.3, 0, 0.9], anim: 'rise', scale: 1.8, color: COL.cyan }],
    fx: [...[195, 205, 215].map((at) => ({ at, kind: 'ring' as const, pos: [-0.8, 1.2, 0] as [number, number, number], color: COL.cyan, amount: 6 })), ...[195, 205, 215].map((at) => ({ at, kind: 'sound' as const, name: 'bass' })), ...impact(205, [0.4, 1.2, 0], COL.cyan, 1.5)],
  }, 205),
];

/** Stage Finale concepts from the design, with what each still needs. Shown as planned, never playable. */
export const PLANNED_STAGE_FINALES: { arena: string; name: string; needs: string }[] = [
  { arena: 'The Abyss', name: 'Glass Impact', needs: 'A modelled aquarium set, glass-crack shader and animated sharks; the current arena is a flat painted backdrop.' },
  { arena: 'Brooklyn After Dark', name: 'Water Tower', needs: 'A 3D water tower prop and splash simulation; the current arena is a flat painted backdrop.' },
  { arena: 'The Underworld', name: 'Flood', needs: 'A 3D sewer set with a water-surface flood animation; the current arena is a flat painted backdrop.' },
  { arena: 'Empire Square', name: 'Billboard Knockout', needs: 'A modelled billboard with a light-up sign rig; the current arena is a flat painted backdrop.' },
  { arena: 'The Royal Vault', name: 'Vault Break', needs: 'A vault arena with money and gold-bar props; the current arena is a flat painted backdrop.' },
  { arena: 'Flight of the Fallen', name: 'Cabin Shockwave', needs: 'A jet cabin arena; the current arena is a flat painted backdrop.' },
  { arena: 'Heaven\'s Betrayal', name: 'Dimensional Portal', needs: 'A split heaven/hell arena; the current arena is a flat painted backdrop.' },
  { arena: 'Cathedral of Flames', name: 'Candle Storm', needs: 'A palace arena with individually lit candle props; the current arena is a flat painted backdrop.' },
  { arena: 'Forgotten Underground', name: 'Last Train', needs: 'A 3D platform with an animated departing carriage; the current arena is a flat painted backdrop.' },
];
