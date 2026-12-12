import { Btn } from '../combat/types';

export type Action = keyof typeof Btn;

export const ACTIONS: { action: Action; label: string }[] = [
  { action: 'Up', label: 'Up / Jump' },
  { action: 'Down', label: 'Down / Crouch' },
  { action: 'Left', label: 'Left' },
  { action: 'Right', label: 'Right' },
  { action: 'LP', label: 'Light Punch' },
  { action: 'HP', label: 'Heavy Punch' },
  { action: 'LK', label: 'Light Kick' },
  { action: 'HK', label: 'Heavy Kick' },
  { action: 'Block', label: 'Block' },
  { action: 'Throw', label: 'Throw' },
  { action: 'Special', label: 'Special Modifier' },
  { action: 'Super', label: 'Super / Rage' },
];

/** Keyboard bindings use KeyboardEvent.code values so layouts don't matter. */
export type KeyBindings = Record<Action, string[]>;

export const DEFAULT_KEYS_P1: KeyBindings = {
  Up: ['KeyW'],
  Down: ['KeyS'],
  Left: ['KeyA'],
  Right: ['KeyD'],
  LP: ['KeyJ'],
  HP: ['KeyK'],
  LK: ['KeyL'],
  HK: ['KeyI'],
  Block: ['Space'],
  Throw: ['KeyU'],
  Special: ['KeyO'],
  Super: ['KeyP'],
};

/** Player 2 on the same keyboard: arrows + numpad. */
export const DEFAULT_KEYS_P2: KeyBindings = {
  Up: ['ArrowUp'],
  Down: ['ArrowDown'],
  Left: ['ArrowLeft'],
  Right: ['ArrowRight'],
  LP: ['Numpad4'],
  HP: ['Numpad5'],
  LK: ['Numpad1'],
  HK: ['Numpad2'],
  Block: ['Numpad0'],
  Throw: ['Numpad6'],
  Special: ['Numpad3'],
  Super: ['NumpadAdd'],
};

/**
 * Standard Gamepad mapping (https://w3c.github.io/gamepad/#remapping).
 * Index -> face buttons: 0 Cross/A, 1 Circle/B, 2 Square/X, 3 Triangle/Y,
 * 4 L1/LB, 5 R1/RB, 6 L2/LT, 7 R2/RT, 8 Share/View, 9 Options/Menu, 12-15 D-pad.
 */
export type PadBindings = Record<Exclude<Action, 'Up' | 'Down' | 'Left' | 'Right' | 'Super'>, number[]> & { Super: number[][] };

export const DEFAULT_PAD: PadBindings = {
  LP: [2],
  HP: [3],
  LK: [0],
  HK: [1],
  Block: [7],
  Throw: [4],
  Special: [5],
  // L2 + R2 together (or L2 alone, so it is reachable while blocking with R2 for Rage).
  Super: [[6, 7], [6]],
};

export const PAD_LABELS = {
  playstation: { 0: 'Cross', 1: 'Circle', 2: 'Square', 3: 'Triangle', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 9: 'Options' } as Record<number, string>,
  xbox: { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 9: 'Menu' } as Record<number, string>,
};

export function padFamily(id: string): 'playstation' | 'xbox' {
  const s = id.toLowerCase();
  if (s.includes('054c') || s.includes('dualsense') || s.includes('dualshock') || s.includes('playstation') || s.includes('wireless controller')) return 'playstation';
  return 'xbox';
}

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6).replace('Add', '+');
  if (code.startsWith('Arrow')) return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[code] ?? code;
  return code;
}
