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
  { action: 'Super', label: 'Super / Overthrow' },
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

// ---------------------------------------------------------------------------
// Remapping. Pure functions so they can be unit-tested without a browser.

/** Keys that keep their system/menu meaning and cannot be bound to a fight action. */
export const RESERVED_KEYS = new Set(['Escape', 'Enter', 'NumpadEnter', 'Tab', 'F1', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight', 'ContextMenu']);
/** Pad buttons that stay fixed: View/Share, Options/Menu (pause), stick clicks are allowed, the D-pad moves. */
export const RESERVED_PAD_BUTTONS = new Set([8, 9, 12, 13, 14, 15, 16]);
export const PAD_ACTIONS = ['LP', 'HP', 'LK', 'HK', 'Block', 'Throw', 'Special', 'Super'] as const;
export type PadAction = (typeof PAD_ACTIONS)[number];

export interface RemapResult<T> {
  bindings: T;
  /** Another slot that held the new input and received the old one instead (a swap), if any. */
  swapped: { player?: 0 | 1; action: Action } | null;
}

/**
 * Binds `code` as the only key for `action` of `player`. If the key is already
 * used anywhere on the keyboard (either player), that slot gets this action's
 * old key, so no two actions ever share a key and nothing is left unbound.
 * Returns null for reserved keys.
 */
export function remapKey(binds: [KeyBindings, KeyBindings], player: 0 | 1, action: Action, code: string): RemapResult<[KeyBindings, KeyBindings]> | null {
  if (RESERVED_KEYS.has(code) || !code) return null;
  const next = structuredClone(binds);
  const old = next[player][action][0];
  let swapped: RemapResult<unknown>['swapped'] = null;
  for (const p of [0, 1] as const) {
    for (const a of Object.keys(next[p]) as Action[]) {
      if (p === player && a === action) continue;
      const i = next[p][a].indexOf(code);
      if (i < 0) continue;
      if (old && !next[p][a].includes(old)) next[p][a][i] = old;
      else next[p][a].splice(i, 1);
      swapped = { player: p, action: a };
    }
  }
  next[player][action] = [code];
  return { bindings: next, swapped };
}

/** Same idea for the controller (shared by every pad). Super becomes a single button when remapped. */
export function remapPad(pad: PadBindings, action: PadAction, button: number): RemapResult<PadBindings> | null {
  if (RESERVED_PAD_BUTTONS.has(button) || !Number.isInteger(button) || button < 0) return null;
  const next = structuredClone(pad);
  const singles = (a: PadAction): number[] => (a === 'Super' ? next.Super.filter((c) => c.length === 1).map((c) => c[0]) : next[a]);
  const old = singles(action)[0];
  let swapped: RemapResult<unknown>['swapped'] = null;
  for (const a of PAD_ACTIONS) {
    if (a === action || !singles(a).includes(button)) continue;
    if (a === 'Super') {
      next.Super = next.Super.filter((c) => !(c.length === 1 && c[0] === button));
      if (old !== undefined) next.Super.push([old]);
    } else {
      const i = next[a].indexOf(button);
      if (old !== undefined && !next[a].includes(old)) next[a][i] = old;
      else next[a].splice(i, 1);
    }
    swapped = { action: a };
  }
  if (action === 'Super') next.Super = [[button]];
  else next[action] = [button];
  return { bindings: next, swapped };
}

/** Rebuilds key bindings from stored data, falling back to defaults for anything missing or malformed. */
export function sanitizeKeyBindings(raw: unknown, def: KeyBindings): KeyBindings {
  const out = structuredClone(def);
  if (!raw || typeof raw !== 'object') return out;
  for (const a of Object.keys(def) as Action[]) {
    const v = (raw as Record<string, unknown>)[a];
    if (Array.isArray(v) && v.length && v.every((c) => typeof c === 'string' && c.length < 40 && !RESERVED_KEYS.has(c))) out[a] = v.slice(0, 3) as string[];
  }
  return out;
}

export function sanitizePadBindings(raw: unknown): PadBindings {
  const out = structuredClone(DEFAULT_PAD);
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const okBtn = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 32;
  for (const a of PAD_ACTIONS) {
    const v = r[a];
    if (!Array.isArray(v) || !v.length) continue;
    if (a === 'Super') {
      if (v.every((c) => Array.isArray(c) && c.length && c.every(okBtn))) out.Super = v.slice(0, 3) as number[][];
    } else if (v.every(okBtn)) out[a] = v.slice(0, 3) as number[];
  }
  return out;
}

export function padButtonLabel(i: number, fam: 'playstation' | 'xbox'): string {
  return PAD_LABELS[fam][i] ?? ({ 10: fam === 'xbox' ? 'LS' : 'L3', 11: fam === 'xbox' ? 'RS' : 'R3' } as Record<number, string>)[i] ?? `Button ${i}`;
}
