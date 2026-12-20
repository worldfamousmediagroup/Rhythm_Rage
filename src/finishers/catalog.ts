import { COL, SHOT, W, cmd, finisher, impact } from './kit';
import type { FinisherScript } from './types';

/**
 * The primary Final Judgment of every roster fighter (the owner's private legends bring their own).
 * Everything is stylised and non-graphic: the beaten fighter is knocked down, never hurt on screen.
 * Built from the shared animation library plus procedural props, lights and particles.
 */
const F = 420;

export const PRIMARY_FINAL_NOTES: FinisherScript[] = [
  // ------------------------------------------------------------ male fighters
  finisher({
    id: 'moon-phantom.primary', owner: 'moon-phantom', slot: 'primary', name: 'The Last Eclipse', available: true, frames: F,
    desc: 'Shadow duplicates surround the opponent and merge into an enormous eclipse-energy strike.',
    command: cmd('B', 'D', 'SU'), victory: 'Even the moon bows out.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 40, clip: 'powerUp', fade: 0.2 }, { at: 150, clip: 'dashF', pos: [-0.88, 0, 0], moveFrames: 30 }, { at: 200, clip: 'kickSpin', rate: 0.9, fade: 0.05 }],
    camera: [SHOT.wide(0, 0), SHOT.loser(50, 40), SHOT.low(190, 20), SHOT.wide(250, 30)],
    light: [{ at: 0, dark: 0.92, blend: 30, spot: { x: 0, color: [0.7, 0.75, 1], intensity: 2.2 } }],
    props: [
      { at: 50, until: 210, prop: 'ghosts', pos: [0, 0, 0], count: 6, color: COL.shadow, anim: 'orbit', scale: 1.0 },
      { at: 120, until: 260, prop: 'eclipse', pos: [0, 3.4, 1.5], scale: 1.6, anim: 'grow', color: COL.violet },
    ],
    fx: [{ at: 60, until: 200, kind: 'lightning', pos: [0, 1, 0], color: COL.violet }, ...impact(215, [0, 1.2, 0], COL.violet, 1.3), { at: 30, kind: 'sound', name: 'whoosh' }],
    lines: [{ at: 120, until: 200, text: 'ECLIPSE', style: 'shout' }],
  }, 215),

  finisher({
    id: 'silk-dynasty.primary', owner: 'silk-dynasty', slot: 'primary', name: 'Silent Symphony', available: true, frames: F,
    desc: 'Elegant precision strikes synchronized with original R&B music.',
    command: cmd('F', 'B', 'F', 'SU'), victory: 'Smooth. Like I never left.',
    winner: [{ at: 0, clip: 'idle', pos: [-0.85, 0, 0], face: 'other' }, { at: 60, clip: 'jab', fade: 0.05 }, { at: 95, clip: 'cross', fade: 0.05 }, { at: 130, clip: 'hook', fade: 0.05 }, { at: 165, clip: 'kickFront', fade: 0.05 }, { at: 200, clip: 'kickRound', fade: 0.05 }],
    slow: [{ at: 195, until: 245, rate: 0.35 }],
    camera: [SHOT.side(0, 0), SHOT.winner(90, 50), SHOT.low(195, 20)],
    light: [{ at: 0, dark: 0.85, blend: 25, spot: { x: -0.4, color: [1, 0.85, 0.95], intensity: 2.4 } }],
    props: [{ at: 50, until: 260, prop: 'notes', pos: [-0.4, 1.4, 0], count: 8, color: COL.rose, anim: 'orbit' }],
    fx: [
      { at: 64, kind: 'burst', pos: [0, 1.5, 0], color: COL.rose, amount: 30 }, { at: 99, kind: 'burst', pos: [0, 1.4, 0], color: COL.rose, amount: 30 },
      { at: 134, kind: 'burst', pos: [0, 1.5, 0], color: COL.rose, amount: 30 }, { at: 169, kind: 'burst', pos: [0, 1.0, 0], color: COL.rose, amount: 30 },
      ...[64, 99, 134, 169].map((at) => ({ at, kind: 'sound' as const, name: 'chime' })),
      ...impact(212, [0, 1.3, 0], COL.rose, 1),
    ],
  }, 212),

  finisher({
    id: 'gravity-x.primary', owner: 'gravity-x', slot: 'primary', name: 'Ground Zero', available: true, frames: F,
    desc: 'Supernatural gravity manipulation followed by an explosive ground impact.',
    command: cmd('U', 'D', 'SU'), victory: 'What goes up comes down. Hard.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'powerUp', fade: 0.2 }, { at: 150, clip: 'jumpAir', pos: [-0.6, 1.6, 0], moveFrames: 30 }, { at: 196, clip: 'airKick', pos: [-0.2, 0, 0], moveFrames: 14, fade: 0.05 }],
    loser: [
      { at: 0, clip: 'knockdown', from: 1.6, hold: true, pos: [0, 0, 0], face: 'other' },
      { at: 30, clip: 'hitBack', hold: true, from: 0.2, fade: 0.3, pos: [0, 2.2, 0], moveFrames: 90 },
      { at: 196, clip: 'knockdown', pos: [0, 0, 0], moveFrames: 14, fade: 0.05 },
    ],
    camera: [SHOT.wide(0, 0), SHOT.sky(40, 60), SHOT.low(190, 15), SHOT.wide(240, 40)],
    light: [{ at: 0, dark: 0.85, blend: 30, spot: { x: 0, color: [1, 0.3, 0.35], intensity: 2.6 } }],
    props: [{ at: 30, until: 215, prop: 'vortex', pos: [0, 1.6, 0], color: COL.crimson, anim: 'spin', scale: 1.2 }, { at: 210, until: 380, prop: 'cracks', pos: [0, 0.01, 0], color: COL.crimson, anim: 'grow', scale: 1.6 }],
    slow: [{ at: 120, until: 150, rate: 0.3 }],
    fx: [{ at: 30, kind: 'sound', name: 'whoosh' }, ...impact(210, [0, 0.3, 0], COL.crimson, 1.6)],
  }, 210),

  finisher({
    id: 'royal-vex.primary', owner: 'royal-vex', slot: 'primary', name: 'Kingdom Collapse', available: true, frames: F,
    desc: 'Royal throne manifestation followed by purple-and-gold lightning.',
    command: cmd('B', 'F', 'SU'), victory: 'Kneel. The kingdom is mine.',
    winner: [{ at: 0, clip: 'idle', pos: [-1.6, 0, 0.3], face: 'other' }, { at: 40, clip: 'sitEnter', pos: [-1.74, 0.5, 0.3], moveFrames: 40, fade: 0.2 }, { at: 110, clip: 'sit', fade: 0.2 }, { at: 200, clip: 'blast', fade: 0.08 }],
    camera: [SHOT.wide(0, 0), SHOT.winner(40, 60), SHOT.wide(200, 25)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.purple, tintAmount: 0.4, spot: { x: -1.6, color: [0.85, 0.6, 1], intensity: 2.4 } }],
    props: [{ at: 20, until: 400, prop: 'throne', pos: [-1.6, 0, 0.3], anim: 'rise', color: COL.purple }, { at: 200, until: 400, prop: 'crown', pos: [-1.6, 2.4, 0.3], anim: 'pulse', color: COL.gold }],
    fx: [{ at: 205, until: 260, kind: 'lightning', pos: [0, 1.2, 0], color: COL.purple }, { at: 205, until: 260, kind: 'lightning', pos: [0, 1.4, 0], color: COL.gold }, ...impact(215, [0, 1.2, 0], COL.purple, 1.2)],
  }, 215),

  finisher({
    id: 'mr-suave.primary', owner: 'mr-suave', slot: 'primary', name: 'The Perfect Ending', available: true, frames: F,
    desc: 'Rose presentation followed by a deceptive lightning-fast knockout.',
    command: cmd('F', 'D', 'SU'), victory: 'Every ending should be this beautiful.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'walkF', pos: [-0.88, 0, 0], moveFrames: 50, fade: 0.2 }, { at: 80, clip: 'greet', fade: 0.2 }, { at: 196, clip: 'cross', rate: 1.6, fade: 0.03 }],
    camera: [SHOT.side(0, 0), SHOT.loser(70, 40), SHOT.low(192, 8)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.rose, tintAmount: 0.25, spot: { x: -0.3, color: [1, 0.8, 0.85], intensity: 2.4 } }],
    props: [{ at: 80, until: 196, prop: 'rose', pos: [-0.25, 1.25, -0.15], anim: 'pulse', color: COL.crimson }],
    slow: [{ at: 192, until: 230, rate: 0.25 }],
    fx: [{ at: 196, kind: 'flash', amount: 0.9 }, ...impact(200, [0, 1.5, 0], COL.rose, 0.9)],
    lines: [{ at: 100, until: 180, text: 'For you.', speaker: 'Mr. Suave' }],
  }, 200),

  finisher({
    id: 'lyrik.primary', owner: 'lyrik', slot: 'primary', name: 'Mic Drop', available: true, frames: F,
    desc: 'Rhythmic combat combination followed by a supernatural microphone-generated bass explosion.',
    command: cmd('D', 'F', 'HP', 'SU'), victory: 'That\'s the last bar.',
    winner: [{ at: 0, clip: 'idle', pos: [-0.85, 0, 0], face: 'other' }, { at: 40, clip: 'jab' }, { at: 70, clip: 'cross' }, { at: 100, clip: 'kickSide' }, { at: 140, clip: 'sing', pos: [-1.3, 0, 0], moveFrames: 20, fade: 0.2 }, { at: 220, clip: 'blast', fade: 0.06 }],
    camera: [SHOT.side(0, 0), SHOT.winner(140, 30), SHOT.wide(215, 20)],
    props: [{ at: 140, until: 236, prop: 'mic', pos: [-1.05, 1.45, -0.15], anim: 'pulse', color: COL.silver }, { at: 236, until: 300, prop: 'mic', pos: [-1.05, 1.45, -0.15], to: [-1.0, 0.05, -0.2], anim: 'fly', color: COL.silver }],
    fx: [{ at: 44, kind: 'sound', name: 'hitLight' }, { at: 74, kind: 'sound', name: 'hitLight' }, { at: 104, kind: 'sound', name: 'hitHeavy' }, ...impact(232, [-0.5, 1.2, 0], COL.cyan, 1.4), { at: 232, kind: 'sound', name: 'bass' }],
    lines: [{ at: 250, until: 300, text: 'MIC DROP', style: 'shout' }],
  }, 232),

  finisher({
    id: 'bass-king.primary', owner: 'bass-king', slot: 'primary', name: 'Maximum Volume', available: true, frames: F,
    desc: 'Giant supernatural speakers unleash overwhelming bass waves.',
    command: cmd('D', 'B', 'HP', 'SU'), victory: 'Turn it up. Oh wait, it\'s already up.',
    winner: [{ at: 0, clip: 'idle', pos: [-1.5, 0, 0], face: 'other' }, { at: 50, clip: 'powerUp', fade: 0.2 }, { at: 170, clip: 'powerBurst', fade: 0.08 }],
    camera: [SHOT.wide(0, 0), SHOT.high(40, 50), SHOT.wide(170, 20)],
    props: [{ at: 30, until: 400, prop: 'speakers', pos: [-1.5, 0, 0.6], anim: 'rise', scale: 1.4, color: COL.cyan }],
    fx: [
      ...[175, 190, 205, 220].map((at) => ({ at, kind: 'ring' as const, pos: [-1.2, 1.0, 0] as [number, number, number], color: COL.cyan, amount: 5 })),
      ...[175, 190, 205, 220].map((at) => ({ at, kind: 'sound' as const, name: 'bass' })),
      { at: 175, kind: 'shake', amount: 0.08 }, { at: 205, kind: 'shake', amount: 0.1 },
      ...impact(222, [0, 1.2, 0], COL.cyan, 1.2),
    ],
  }, 222),

  finisher({
    id: 'tru-flame.primary', owner: 'tru-flame', slot: 'primary', name: 'Burnout', available: true, frames: F,
    desc: 'Supernatural fire surrounds the opponent before an explosive combination.',
    command: cmd('F', 'F', 'HK', 'SU'), victory: 'You got burned. Simple as that.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 40, clip: 'blast', fade: 0.1 }, { at: 150, clip: 'dashF', pos: [-0.88, 0, 0], moveFrames: 15 }, { at: 170, clip: 'hook' }, { at: 195, clip: 'kickSpin' }],
    camera: [SHOT.wide(0, 0), SHOT.loser(50, 40), SHOT.side(160, 25)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.fire, tintAmount: 0.45, spot: { x: 0, color: [1, 0.6, 0.3], intensity: 2.6 } }],
    props: [{ at: 50, until: 240, prop: 'fireRing', pos: [0, 0.02, 0], color: COL.fire, anim: 'grow', scale: 1.3 }],
    fx: [{ at: 50, until: 230, kind: 'lightning', pos: [0, 0.6, 0], color: COL.fire }, { at: 174, kind: 'burst', pos: [0, 1.4, 0], color: COL.fire, amount: 60 }, ...impact(210, [0, 1, 0], COL.fire, 1.3)],
  }, 210),

  finisher({
    id: 'nocturne.primary', owner: 'nocturne', slot: 'primary', name: 'Eternal Midnight', available: true, frames: F,
    desc: 'Arena blackout followed by a massive shadow-energy attack.',
    command: cmd('B', 'B', 'SU'), victory: 'Goodnight. Forever.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 60, clip: 'idle', visible: false }, { at: 180, clip: 'overhead', pos: [-0.6, 0, 0], visible: true, fade: 0.02 }],
    camera: [SHOT.wide(0, 0), SHOT.loser(60, 40), SHOT.low(178, 6)],
    light: [{ at: 0, dark: 0.7, blend: 30 }, { at: 60, dark: 1, blend: 8, spot: null }, { at: 180, dark: 0.9, blend: 4, spot: { x: -0.3, color: [0.6, 0.4, 1], intensity: 3 } }],
    props: [{ at: 70, until: 180, prop: 'ghosts', pos: [0, 0, 0], count: 4, color: COL.shadow, anim: 'orbit', scale: 1.2 }, { at: 182, until: 260, prop: 'vortex', pos: [0, 1, 0], color: COL.shadow, anim: 'grow' }],
    fx: [{ at: 60, kind: 'sound', name: 'whoosh' }, ...impact(196, [0, 1.1, 0], COL.shadow, 1.5)],
    lines: [{ at: 90, until: 170, text: 'MIDNIGHT', style: 'shout' }],
  }, 196),

  finisher({
    id: 'rebel-swing.primary', owner: 'rebel-swing', slot: 'primary', name: 'No Rules', available: true, frames: F,
    desc: 'Original old-school choreography transformed into a cinematic combat combination.',
    command: cmd('F', 'B', 'LK', 'SU'), victory: 'Rules? I don\'t read those.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'camera' }, { at: 30, clip: 'dance', fade: 0.2 }, { at: 150, clip: 'dashF', pos: [-0.88, 0, 0], moveFrames: 15, face: 'other' }, { at: 168, clip: 'kickFront' }, { at: 188, clip: 'hook' }, { at: 206, clip: 'kickRound' }],
    camera: [SHOT.winner(0, 0), SHOT.wide(150, 25)],
    light: [{ at: 0, dark: 0.8, blend: 25, tint: COL.lime, tintAmount: 0.3, spot: { x: -1.2, color: [0.9, 1, 0.6], intensity: 2.6 } }],
    props: [{ at: 30, until: 150, prop: 'disco', pos: [-1.2, 3, 0], anim: 'spin', color: COL.lime }],
    fx: [{ at: 172, kind: 'burst', pos: [0, 1, 0], color: COL.lime, amount: 40 }, { at: 192, kind: 'burst', pos: [0, 1.4, 0], color: COL.lime, amount: 40 }, ...impact(216, [0, 1.2, 0], COL.lime, 1.1)],
  }, 216),

  finisher({
    id: 'titan-soul.primary', owner: 'titan-soul', slot: 'primary', name: 'Earthshaker', available: true, frames: F,
    desc: 'Supernatural power slam that fractures the arena floor.',
    command: cmd('D', 'U', 'SU'), victory: 'The ground remembers my name.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 40, clip: 'powerUp', fade: 0.2 }, { at: 150, clip: 'jumpAir', pos: [-0.6, 1.1, 0], moveFrames: 25 }, { at: 185, clip: 'powerBurst', pos: [-0.85, 0, 0], moveFrames: 10, fade: 0.05 }],
    camera: [SHOT.wide(0, 0), SHOT.low(40, 60), SHOT.high(185, 10), SHOT.wide(250, 40)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.gold, tintAmount: 0.3, spot: { x: -1.2, color: [1, 0.85, 0.5], intensity: 2.6 } }],
    props: [{ at: 195, until: 400, prop: 'cracks', pos: [-0.3, 0.01, 0], color: COL.gold, anim: 'grow', scale: 2 }],
    fx: [{ at: 40, until: 180, kind: 'lightning', pos: [-1.2, 1, 0], color: COL.gold }, ...impact(195, [-0.3, 0.2, 0], COL.gold, 1.8), { at: 195, kind: 'burst', pos: [-0.3, 0.1, 0], color: [0.5, 0.42, 0.36], amount: 160 }],
  }, 195),

  finisher({
    id: 'gold-rush.primary', owner: 'gold-rush', slot: 'primary', name: '24-Karat Knockout', available: true, frames: F,
    desc: 'Golden disco transformation followed by a rapid energy-powered combination.',
    command: cmd('F', 'U', 'SU'), victory: 'Solid gold, baby. Solid gold.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'camera' }, { at: 30, clip: 'dance', fade: 0.2 }, { at: 140, clip: 'dashF', pos: [-0.88, 0, 0], moveFrames: 12, face: 'other' }, { at: 155, clip: 'jab', rate: 1.5 }, { at: 168, clip: 'cross', rate: 1.5 }, { at: 181, clip: 'hook', rate: 1.5 }, { at: 196, clip: 'kickSpin' }],
    camera: [SHOT.winner(0, 0), SHOT.side(140, 20)],
    light: [{ at: 0, dark: 0.8, blend: 25, tint: COL.gold, tintAmount: 0.55, spot: { x: -1.2, color: [1, 0.85, 0.4], intensity: 2.8 } }],
    props: [{ at: 20, until: 400, prop: 'disco', pos: [-0.6, 3.2, 0], anim: 'spin', color: COL.gold, scale: 1.3 }],
    fx: [{ at: 30, until: 140, kind: 'lightning', pos: [-1.2, 1, 0], color: COL.gold }, ...[158, 171, 184].map((at) => ({ at, kind: 'burst' as const, pos: [0, 1.4, 0] as [number, number, number], color: COL.gold, amount: 40 })), ...impact(208, [0, 1.2, 0], COL.gold, 1.2)],
  }, 208),

  // ------------------------------------------------------------ female fighters
  finisher({
    id: 'queen-solara.primary', owner: 'queen-solara', slot: 'primary', name: 'Bow to the Crown', available: true, frames: F,
    desc: 'Summons a supernatural sun and releases an enormous solar-energy explosion.',
    command: cmd('U', 'F', 'SU'), victory: 'Bow. The sun only rises for me.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'powerUp', fade: 0.2 }, { at: 190, clip: 'blast', fade: 0.06 }],
    camera: [SHOT.wide(0, 0), SHOT.sky(40, 70), SHOT.wide(190, 20)],
    light: [{ at: 0, dark: 0.8, blend: 30, tint: COL.sun, tintAmount: 0.5, spot: { x: -1.2, color: [1, 0.8, 0.5], intensity: 2.6 } }, { at: 200, dark: 0.1, blend: 10, tint: COL.sun, tintAmount: 0.8 }],
    props: [{ at: 40, until: 220, prop: 'sun', pos: [-0.6, 4.3, 2.6], anim: 'grow', scale: 1.0, color: COL.sun }, { at: 40, until: 400, prop: 'crown', pos: [-1.2, 2.2, 0], anim: 'pulse', color: COL.gold }],
    fx: [{ at: 200, kind: 'flash', amount: 1 }, ...impact(205, [0, 1.2, 0], COL.sun, 1.8)],
  }, 205),

  finisher({
    id: 'crimson-vixen.primary', owner: 'crimson-vixen', slot: 'primary', name: 'Red Reign', available: true, frames: F,
    desc: 'Crimson energy duplicates perform synchronized spinning attacks.',
    command: cmd('B', 'F', 'LK', 'SU'), victory: 'Red looks good on everything. Especially victory.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 40, clip: 'powerUp', fade: 0.2 }, { at: 150, clip: 'kickSpin' }, { at: 180, clip: 'kickSpin' }, { at: 210, clip: 'kickRound' }],
    camera: [SHOT.wide(0, 0), SHOT.high(60, 50), SHOT.low(205, 15)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.crimson, tintAmount: 0.4, spot: { x: 0, color: [1, 0.3, 0.3], intensity: 2.5 } }],
    props: [{ at: 60, until: 230, prop: 'ghosts', pos: [0, 0, 0], count: 4, color: COL.crimson, anim: 'spin', scale: 1.1 }],
    fx: [...[150, 180].map((at) => ({ at: at + 8, kind: 'burst' as const, pos: [0, 1.2, 0] as [number, number, number], color: COL.crimson, amount: 50 })), ...impact(220, [0, 1.2, 0], COL.crimson, 1.2)],
  }, 220),

  finisher({
    id: 'shadow-angel.primary', owner: 'shadow-angel', slot: 'primary', name: 'Fallen Halo', available: true, frames: F,
    desc: 'Supernatural wings appear before a cinematic aerial shadow attack.',
    command: cmd('U', 'B', 'SU'), victory: 'Angels fall. I choose where.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 40, clip: 'powerUp', fade: 0.2 }, { at: 120, clip: 'jumpAir', pos: [-0.8, 2.2, 0], moveFrames: 40 }, { at: 190, clip: 'airKick', pos: [-0.25, 0.2, 0], moveFrames: 14, fade: 0.04 }, { at: 214, clip: 'land', pos: [-0.85, 0, 0], moveFrames: 8 }],
    camera: [SHOT.wide(0, 0), SHOT.sky(110, 40), SHOT.low(188, 12)],
    light: [{ at: 0, dark: 0.9, blend: 30, tint: COL.violet, tintAmount: 0.3, spot: { x: -1, color: [0.75, 0.6, 1], intensity: 2.4 } }],
    props: [{ at: 50, until: 240, prop: 'wings', pos: [-1.2, 1.35, 0.12], color: COL.shadow, anim: 'grow' }, { at: 50, until: 240, prop: 'halo', pos: [-1.2, 2.05, 0], color: COL.violet, anim: 'pulse' }],
    slow: [{ at: 180, until: 215, rate: 0.35 }],
    fx: [...impact(204, [0, 1, 0], COL.violet, 1.3)],
  }, 204),

  finisher({
    id: 'miss-voltage.primary', owner: 'miss-voltage', slot: 'primary', name: 'Power Outage', available: true, frames: F,
    desc: 'Absorbs city electricity before releasing a massive electrical blast.',
    command: cmd('F', 'D', 'F', 'SU'), victory: 'Lights out. Bill\'s on you.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'powerUp', fade: 0.2 }, { at: 200, clip: 'blast', fade: 0.06 }],
    camera: [SHOT.wide(0, 0), SHOT.winner(40, 50), SHOT.wide(200, 15)],
    light: [{ at: 0, dark: 0.5, blend: 20, tint: COL.electric, tintAmount: 0.3 }, { at: 40, dark: 0.75, blend: 30, spot: { x: -1.2, color: [0.7, 0.85, 1], intensity: 2.6 } }, { at: 190, dark: 1, blend: 6, spot: null }, { at: 206, dark: 0.4, blend: 4, tint: COL.electric, tintAmount: 0.7 }],
    props: [{ at: 40, until: 200, prop: 'pillars', pos: [-1.2, 0, 0.4], count: 5, color: COL.electric, anim: 'pulse' }],
    fx: [{ at: 40, until: 200, kind: 'lightning', pos: [-1.2, 1.2, 0], color: COL.electric }, { at: 190, kind: 'sound', name: 'zap' }, ...impact(206, [0, 1.2, 0], COL.electric, 1.5), { at: 206, until: 250, kind: 'lightning', pos: [0, 1, 0], color: COL.electric }],
  }, 206),

  finisher({
    id: 'lady-triumph.primary', owner: 'lady-triumph', slot: 'primary', name: 'Unbreakable', available: true, frames: F,
    desc: 'Absorbs energy and returns it through a powerful golden shockwave.',
    command: cmd('B', 'U', 'SU'), victory: 'You can\'t break what was built to last.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'block', fade: 0.15 }, { at: 150, clip: 'powerUp', fade: 0.2 }, { at: 200, clip: 'powerBurst', fade: 0.05 }],
    camera: [SHOT.wide(0, 0), SHOT.winner(30, 40), SHOT.wide(200, 15)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.gold, tintAmount: 0.35, spot: { x: -1.2, color: [1, 0.9, 0.6], intensity: 2.5 } }],
    props: [{ at: 30, until: 200, prop: 'halo', pos: [-1.2, 1.1, 0], color: COL.gold, anim: 'pulse', scale: 2.2 }],
    fx: [...[40, 70, 100, 130].map((at) => ({ at, kind: 'burst' as const, pos: [-1.0, 1.2, 0] as [number, number, number], color: COL.gold, amount: 35 })), ...[40, 70, 100, 130].map((at) => ({ at, kind: 'sound' as const, name: 'block' })), ...impact(205, [-0.6, 0.5, 0], COL.gold, 1.7)],
  }, 205),

  finisher({
    id: 'velocity.primary', owner: 'velocity', slot: 'primary', name: 'Breaking the Sound Barrier', available: true, frames: F,
    desc: 'Supernatural speed generates an energy tornado followed by a sonic kick.',
    command: cmd('F', 'F', 'F', 'SU'), victory: 'Blink and you missed it. You missed it.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'dashF', pos: [0.9, 0, 0.6], moveFrames: 12 }, { at: 45, clip: 'dashB', pos: [-0.9, 0, -0.6], moveFrames: 12 }, { at: 60, clip: 'dashF', pos: [0.9, 0, -0.5], moveFrames: 12 }, { at: 75, clip: 'dashB', pos: [-0.9, 0, 0.5], moveFrames: 12 }, { at: 90, clip: 'dashF', pos: [0.8, 0, 0.6], moveFrames: 12 }, { at: 105, clip: 'idle', pos: [-1.0, 0, 0], moveFrames: 14 }, { at: 190, clip: 'kickFront', pos: [-0.6, 0, 0], moveFrames: 8, fade: 0.04 }],
    camera: [SHOT.wide(0, 0), SHOT.high(30, 30), SHOT.low(186, 10)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.cyan, tintAmount: 0.3, spot: { x: 0, color: [0.7, 1, 1], intensity: 2.4 } }],
    props: [{ at: 30, until: 200, prop: 'tornado', pos: [0, 0, 0], color: COL.cyan, anim: 'spin', scale: 1.2 }],
    slow: [{ at: 188, until: 212, rate: 0.3 }],
    fx: [{ at: 30, kind: 'sound', name: 'whoosh' }, { at: 60, kind: 'sound', name: 'whoosh' }, { at: 90, kind: 'sound', name: 'whoosh' }, { at: 196, kind: 'ring', pos: [-0.3, 1.3, 0], color: COL.white, amount: 3 }, ...impact(200, [0, 1.2, 0], COL.cyan, 1.3)],
  }, 200),

  finisher({
    id: 'velvet-noir.primary', owner: 'velvet-noir', slot: 'primary', name: 'The Black Rose', available: true, frames: F,
    desc: 'Black rose petals transform into a powerful violet energy vortex.',
    command: cmd('D', 'B', 'LP', 'SU'), victory: 'Every rose has its thorn. I\'m all thorn.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'greet', fade: 0.2 }, { at: 120, clip: 'powerUp', fade: 0.2 }, { at: 200, clip: 'blast', fade: 0.06 }],
    camera: [SHOT.winner(0, 0), SHOT.loser(110, 40), SHOT.wide(200, 20)],
    light: [{ at: 0, dark: 0.88, blend: 30, tint: COL.violet, tintAmount: 0.35, spot: { x: -1.2, color: [0.8, 0.6, 1], intensity: 2.3 } }],
    props: [{ at: 30, until: 120, prop: 'rose', pos: [-0.9, 1.3, -0.2], anim: 'pulse', color: [0.08, 0.02, 0.1] }, { at: 110, until: 240, prop: 'vortex', pos: [0, 1, 0], color: COL.violet, anim: 'grow', scale: 1.3 }],
    fx: [{ at: 110, until: 210, kind: 'lightning', pos: [0, 1, 0], color: COL.violet }, ...impact(210, [0, 1.2, 0], COL.violet, 1.3)],
  }, 210),

  finisher({
    id: 'ivory-soul.primary', owner: 'ivory-soul', slot: 'primary', name: 'Final Composition', available: true, frames: F,
    desc: 'Summons a supernatural piano that releases energy with each musical note.',
    command: cmd('B', 'D', 'LP', 'SU'), victory: 'That was the finale. Applause, please.',
    winner: [{ at: 0, clip: 'idle', pos: [-1.6, 0, 0.5], face: 'camera' }, { at: 30, clip: 'sing', fade: 0.2 }, { at: 200, clip: 'blast', face: 'other', fade: 0.1 }],
    camera: [SHOT.wide(0, 0), SHOT.winner(30, 40), SHOT.wide(195, 20)],
    light: [{ at: 0, dark: 0.88, blend: 30, tint: COL.white, tintAmount: 0.25, spot: { x: -1.6, color: [1, 0.97, 0.9], intensity: 2.6 } }],
    props: [{ at: 25, until: 400, prop: 'piano', pos: [-1.3, 0, 0.3], anim: 'rise', color: COL.white }, { at: 60, until: 220, prop: 'notes', pos: [-0.5, 1.4, 0], count: 10, color: COL.white, anim: 'orbit' }],
    fx: [...[70, 100, 130, 160, 185].map((at) => ({ at, kind: 'burst' as const, pos: [0, 1.2, 0] as [number, number, number], color: COL.white, amount: 25 })), ...[70, 100, 130, 160, 185].map((at) => ({ at, kind: 'sound' as const, name: 'chime' })), ...impact(208, [0, 1.2, 0], COL.white, 1.3)],
  }, 208),

  finisher({
    id: 'harmony.primary', owner: 'harmony', slot: 'primary', name: 'Perfect Harmony', available: true, frames: F,
    desc: 'Multiple supernatural versions generate musical frequencies that combine into one massive attack.',
    command: cmd('F', 'B', 'LP', 'SU'), victory: 'All of me, in perfect tune.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'sing', fade: 0.2 }, { at: 200, clip: 'blast', fade: 0.06 }],
    camera: [SHOT.wide(0, 0), SHOT.high(40, 50), SHOT.wide(200, 20)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.rose, tintAmount: 0.3, spot: { x: -1.2, color: [1, 0.85, 0.95], intensity: 2.4 } }],
    props: [{ at: 40, until: 215, prop: 'ghosts', pos: [-1.2, 0, 0.3], count: 3, color: COL.rose, anim: 'static', scale: 1.4 }],
    fx: [...[60, 100, 140].map((at, i) => ({ at, kind: 'ring' as const, pos: [-1.2, 1.4, 0] as [number, number, number], color: [COL.rose, COL.violet, COL.cyan][i], amount: 3 })), ...[60, 100, 140].map((at) => ({ at, kind: 'sound' as const, name: 'chime' })), ...impact(210, [0, 1.2, 0], COL.rose, 1.4)],
  }, 210),

  finisher({
    id: 'reign.primary', owner: 'reign', slot: 'primary', name: 'Queen\'s Judgment', available: true, frames: F,
    desc: 'Royal throne manifestation followed by a powerful energy knockout.',
    command: cmd('U', 'U', 'SU'), victory: 'Judgment is final. So are you.',
    winner: [{ at: 0, clip: 'idle', pos: [-1.6, 0, 0.3], face: 'other' }, { at: 40, clip: 'sitEnter', pos: [-1.74, 0.5, 0.3], moveFrames: 40, fade: 0.2 }, { at: 110, clip: 'sit', fade: 0.2 }, { at: 170, clip: 'jumpAir', pos: [-0.8, 0.6, 0], moveFrames: 20 }, { at: 192, clip: 'overhead', pos: [-0.85, 0, 0], moveFrames: 8, fade: 0.04 }],
    camera: [SHOT.wide(0, 0), SHOT.winner(40, 60), SHOT.low(188, 14)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.purple, tintAmount: 0.3, spot: { x: -1.6, color: [1, 0.75, 1], intensity: 2.4 } }],
    props: [{ at: 20, until: 400, prop: 'throne', pos: [-1.6, 0, 0.3], anim: 'rise', color: [0.45, 0.05, 0.25] }, { at: 110, until: 400, prop: 'crown', pos: [-1.6, 2.4, 0.3], anim: 'pulse', color: COL.gold }],
    fx: [...impact(205, [0, 1.2, 0], COL.purple, 1.4)],
  }, 205),

  finisher({
    id: 'nova-soul.primary', owner: 'nova-soul', slot: 'primary', name: 'Supernova', available: true, frames: F,
    desc: 'Cosmic dimensional transition followed by a stellar explosion.',
    command: cmd('U', 'D', 'U', 'SU'), victory: 'I\'m a star. You\'re stardust.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'powerUp', fade: 0.2 }, { at: 200, clip: 'powerBurst', fade: 0.06 }],
    camera: [SHOT.wide(0, 0), SHOT.sky(40, 70), SHOT.wide(200, 15)],
    light: [{ at: 0, dark: 0.95, blend: 40, tint: COL.cosmic, tintAmount: 0.6, spot: { x: -1.2, color: [0.7, 0.75, 1], intensity: 2 } }],
    props: [{ at: 30, until: 250, prop: 'portal', pos: [-0.6, 1.4, 1.6], color: COL.cosmic, anim: 'grow', scale: 2 }, { at: 60, until: 230, prop: 'notes', pos: [-0.6, 2, 0.8], count: 14, color: COL.white, anim: 'orbit', scale: 1.5 }, { at: 140, until: 215, prop: 'sun', pos: [0, 1.2, 0], color: COL.cosmic, anim: 'grow', scale: 0.8 }],
    fx: [{ at: 205, kind: 'flash', amount: 1 }, ...impact(208, [0, 1.2, 0], COL.cosmic, 1.8)],
  }, 208),

  finisher({
    id: 'lady-thunder.primary', owner: 'lady-thunder', slot: 'primary', name: 'Heaven\'s Roar', available: true, frames: F,
    desc: 'A supernatural choir combines its voices into an enormous sonic blast.',
    command: cmd('D', 'F', 'LP', 'SU'), victory: 'Heaven heard me. Now so did you.',
    winner: [{ at: 0, clip: 'idle', pos: W, face: 'other' }, { at: 30, clip: 'sing', fade: 0.2 }, { at: 200, clip: 'blast', fade: 0.06 }],
    camera: [SHOT.wide(0, 0), SHOT.high(40, 50), SHOT.low(198, 15)],
    light: [{ at: 0, dark: 0.85, blend: 30, tint: COL.white, tintAmount: 0.3, spot: { x: -1.2, color: [1, 1, 0.9], intensity: 2.6 } }],
    props: [{ at: 40, until: 230, prop: 'pillars', pos: [-1.6, 0, 1.2], count: 7, color: COL.white, anim: 'rise' }],
    fx: [...[80, 120, 160].map((at) => ({ at, kind: 'sound' as const, name: 'choir' })), ...[205, 215, 225].map((at) => ({ at, kind: 'ring' as const, pos: [-0.8, 1.3, 0] as [number, number, number], color: COL.white, amount: 5 })), ...impact(208, [0, 1.2, 0], COL.electric, 1.5)],
  }, 208),

  // ------------------------------------------------------------ boss
  finisher({
    id: 'the-executive.primary', owner: 'the-executive', slot: 'primary', name: 'Own Your Soul', available: true, frames: 480,
    desc: 'The arena becomes a supernatural boardroom; contracts and golden chains surround the opponent, he signs, snaps and the deal detonates.',
    command: cmd('B', 'B', 'F', 'SU'), victory: 'You should\'ve read the fine print.',
    winner: [{ at: 0, clip: 'idle', pos: [-1.4, 0, 0.3], face: 'other' }, { at: 40, clip: 'sitEnter', pos: [-1.55, 0.02, 0.3], moveFrames: 30, fade: 0.2 }, { at: 100, clip: 'sit', fade: 0.2 }, { at: 220, clip: 'greet', pos: [-1.4, 0, 0.3], moveFrames: 20, fade: 0.2 }, { at: 262, clip: 'blast', fade: 0.06 }],
    camera: [SHOT.wide(0, 0), SHOT.loser(100, 40), SHOT.winner(200, 30), SHOT.wide(260, 12)],
    light: [{ at: 0, dark: 0.92, blend: 30, tint: COL.gold, tintAmount: 0.35, spot: { x: -1.4, color: [1, 0.9, 0.7], intensity: 2.2 } }],
    props: [
      { at: 20, until: 470, prop: 'boardroom', pos: [-1.0, 0, 1.4], anim: 'rise', color: COL.gold },
      { at: 80, until: 275, prop: 'contracts', pos: [0, 1.2, 0], count: 8, color: COL.white, anim: 'orbit' },
      { at: 130, until: 275, prop: 'chains', pos: [0, 1, 0], color: COL.gold, anim: 'grow' },
    ],
    fx: [{ at: 200, kind: 'sound', name: 'chime' }, { at: 262, kind: 'sound', name: 'snap' }, ...impact(266, [0, 1.2, 0], COL.gold, 1.7)],
    lines: [{ at: 200, until: 250, text: 'Signed.', speaker: 'The Executive' }],
  }, 266),
];

/** Encore / Ultimate slots: designed into the system, not built yet, never playable. */
export const PLANNED_SLOTS = (owner: string) => [
  { id: `${owner}.encore`, owner, slot: 'encore' as const, requirement: 'Win 10 Arcade fights with this fighter' },
  { id: `${owner}.ultimate`, owner, slot: 'ultimate' as const, requirement: 'Win a tournament with this fighter' },
];
