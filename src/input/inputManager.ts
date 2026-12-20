import { Btn, type InputBits } from '../combat/types';
import { DEFAULT_KEYS_P1, DEFAULT_KEYS_P2, DEFAULT_PAD, type Action, type KeyBindings, type PadBindings } from './bindings';

export type DeviceRef = { kind: 'keyboard'; bindings: 0 | 1 } | { kind: 'gamepad'; index: number };

export interface PadInfo {
  index: number;
  id: string;
  connected: boolean;
  /** 'standard' when the browser knows the layout; '' for many Bluetooth pads. */
  mapping?: string;
  buttons: boolean[];
  axes: number[];
}

/**
 * Collects keyboard + gamepad state and produces per-player input bits.
 * Browser-specific: lives outside the combat simulation.
 */
export class InputManager {
  private keys = new Set<string>();
  /** Keys pressed since the last menu poll / sim step (so very short taps are never lost). */
  private menuLatch = new Set<string>();
  private simLatch = new Set<string>();
  /** Escape tapped since the last pause poll (a tap shorter than one frame must still pause). */
  private pauseTap = false;
  private anyPress: { code: string; shift: boolean } | null = null;
  /** On-screen touch controls (player 1): buttons held now, and buttons tapped since the last sim step. */
  private touchHeld = 0;
  private touchTap = 0;

  /** Touch controls: set the held buttons (direction pad + action buttons) for player 1. */
  setTouch(bits: InputBits): void {
    this.touchTap |= bits & ~this.touchHeld;
    this.touchHeld = bits;
  }
  /** Touch pause button. */
  touchPause(): void {
    this.pauseTap = true;
  }

  /** Any key / pointer press since the last call (title screen "press any button"). */
  takeAnyPress(): { code: string; shift: boolean } | null {
    const p = this.anyPress;
    this.anyPress = null;
    if (p) return p;
    if (this.pads().some((x) => x.buttons.some(Boolean))) return { code: 'Gamepad', shift: false };
    return null;
  }
  keyBindings: [KeyBindings, KeyBindings] = [structuredClone(DEFAULT_KEYS_P1), structuredClone(DEFAULT_KEYS_P2)];
  padBindings: PadBindings = structuredClone(DEFAULT_PAD);
  deadzone = 0.35;
  /** Device assigned to each player. */
  devices: [DeviceRef, DeviceRef] = [{ kind: 'keyboard', bindings: 0 }, { kind: 'keyboard', bindings: 1 }];
  onPadConnected?: (index: number, id: string) => void;
  onPadDisconnected?: (index: number) => void;
  private listeners: (() => void)[] = [];
  private prevMenu = 0;
  private menuRepeat = 0;

  attach(target: Window = window): void {
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      this.keys.add(e.code);
      if (!e.repeat) {
        // a bare modifier is not a "press any key" (so Shift+Enter reaches the title screen intact)
        if (!/^(Shift|Control|Alt|Meta)/.test(e.code)) this.anyPress = { code: e.code, shift: e.shiftKey };
        this.menuLatch.add(e.code);
        this.simLatch.add(e.code);
        if (e.code === 'Escape') this.pauseTap = true;
      }
      // Keep the page from scrolling during play.
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.code);
    const blur = () => this.clear();
    const pointer = () => (this.anyPress = { code: 'Pointer', shift: false });
    target.addEventListener('pointerdown', pointer);
    const pc = (e: GamepadEvent) => this.onPadConnected?.(e.gamepad.index, e.gamepad.id);
    const pd = (e: GamepadEvent) => this.onPadDisconnected?.(e.gamepad.index);
    target.addEventListener('keydown', down);
    target.addEventListener('keyup', up);
    target.addEventListener('blur', blur);
    target.addEventListener('gamepadconnected', pc);
    target.addEventListener('gamepaddisconnected', pd);
    this.listeners.push(() => {
      target.removeEventListener('keydown', down);
      target.removeEventListener('pointerdown', pointer);
      target.removeEventListener('keyup', up);
      target.removeEventListener('blur', blur);
      target.removeEventListener('gamepadconnected', pc);
      target.removeEventListener('gamepaddisconnected', pd);
    });
  }

  detach(): void {
    this.listeners.forEach((f) => f());
    this.listeners = [];
  }

  isKeyDown(code: string): boolean {
    return this.keys.has(code);
  }

  pads(): PadInfo[] {
    const out: PadInfo[] = [];
    const list = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of list) {
      if (!p) continue;
      out.push(normalizePad({ index: p.index, id: p.id, connected: p.connected, mapping: p.mapping, buttons: p.buttons.map((b) => b.pressed || b.value > 0.5), axes: [...p.axes] }));
    }
    return out;
  }

  /** Assign the first free gamepads to players in order (call on menu entry / hot plug). */
  autoAssign(players: 1 | 2): void {
    const pads = this.pads();
    if (players === 1) {
      this.devices[0] = pads[0] ? { kind: 'gamepad', index: pads[0].index } : { kind: 'keyboard', bindings: 0 };
      return;
    }
    this.devices[0] = pads[0] ? { kind: 'gamepad', index: pads[0].index } : { kind: 'keyboard', bindings: 0 };
    this.devices[1] = pads[1] ? { kind: 'gamepad', index: pads[1].index } : { kind: 'keyboard', bindings: pads[0] ? 0 : 1 };
  }

  /** Bits for a player. Player 1 on a gamepad also accepts the keyboard (convenient for testing). */
  read(player: 0 | 1): InputBits {
    const dev = this.devices[player];
    let bits = 0;
    if (dev.kind === 'keyboard') bits |= this.readKeys(this.keyBindings[dev.bindings]);
    else {
      bits |= this.readPad(dev.index);
      if (player === 0 && this.devices[1].kind !== 'keyboard') bits |= this.readKeys(this.keyBindings[0]);
      if (player === 0 && this.devices[1].kind === 'keyboard' && this.devices[1].bindings === 1) bits |= this.readKeys(this.keyBindings[0]);
    }
    if (player === 0) bits |= this.touchHeld | this.touchTap;
    return cleanSocd(bits);
  }

  padConnected(index: number): boolean {
    return this.pads().some((p) => p.index === index && p.connected);
  }

  private readKeys(b: KeyBindings): InputBits {
    let bits = 0;
    for (const action of Object.keys(b) as Action[]) {
      if (b[action].some((c) => this.keys.has(c) || this.simLatch.has(c))) bits |= Btn[action];
    }
    return bits;
  }

  /** Call after each simulation step: clears taps that were already delivered. */
  endStep(): void {
    this.simLatch.clear();
    this.touchTap = 0;
  }

  readPad(index: number): InputBits {
    const p = this.pads().find((x) => x.index === index);
    if (!p) return 0;
    let bits = 0;
    const [ax = 0, ay = 0] = p.axes;
    const b = p.buttons;
    if (ax < -this.deadzone || b[14]) bits |= Btn.Left;
    if (ax > this.deadzone || b[15]) bits |= Btn.Right;
    if (ay < -this.deadzone || b[12]) bits |= Btn.Up;
    if (ay > this.deadzone || b[13]) bits |= Btn.Down;
    const pb = this.padBindings;
    for (const action of ['LP', 'HP', 'LK', 'HK', 'Block', 'Throw', 'Special'] as const) {
      if (pb[action].some((i) => b[i])) bits |= Btn[action];
    }
    if (pb.Super.some((combo) => combo.every((i) => b[i]))) bits |= Btn.Super;
    return bits;
  }

  /** Pause button pressed on any device (edge-triggered by the caller). */
  pausePressed(): boolean {
    const tap = this.pauseTap;
    this.pauseTap = false;
    if (tap || this.keys.has('Escape')) return true;
    return this.pads().some((p) => p.buttons[9]);
  }

  /**
   * Menu navigation from keyboard (both bindings + arrows/Enter) and any pad.
   * Returns edge-triggered actions with auto-repeat for directions.
   */
  menuPoll(): { up: boolean; down: boolean; left: boolean; right: boolean; confirm: boolean; back: boolean } {
    const keyBits = (has: (c: string) => boolean) => {
      let b = 0;
      if (has('ArrowUp') || has('KeyW')) b |= 1;
      if (has('ArrowDown') || has('KeyS')) b |= 2;
      if (has('ArrowLeft') || has('KeyA')) b |= 4;
      if (has('ArrowRight') || has('KeyD')) b |= 8;
      if (has('Enter') || has('KeyJ')) b |= 16;
      if (has('Escape') || has('Backspace') || has('KeyK')) b |= 32;
      return b;
    };
    // Fresh key presses since the last poll always count, even if the frame rate is low.
    const latched = keyBits((c) => this.menuLatch.has(c));
    let raw = keyBits((c) => this.keys.has(c));
    for (const p of this.pads()) {
      const [ax = 0, ay = 0] = p.axes;
      if (p.buttons[12] || ay < -0.5) raw |= 1;
      if (p.buttons[13] || ay > 0.5) raw |= 2;
      if (p.buttons[14] || ax < -0.5) raw |= 4;
      if (p.buttons[15] || ax > 0.5) raw |= 8;
      if (p.buttons[0]) raw |= 16;
      if (p.buttons[1]) raw |= 32;
    }
    this.menuLatch.clear();
    const pressed = (raw & ~this.prevMenu) | latched;
    raw |= latched;
    const dirs = raw & 15;
    if (dirs && dirs === (this.prevMenu & 15)) {
      this.menuRepeat++;
    } else this.menuRepeat = 0;
    const repeat = this.menuRepeat > 18 && this.menuRepeat % 5 === 0 ? dirs : 0;
    this.prevMenu = raw;
    const e = pressed | repeat;
    return { up: !!(e & 1), down: !!(e & 2), left: !!(e & 4), right: !!(e & 8), confirm: !!(pressed & 16), back: !!(pressed & 32) };
  }

  /** Settings: controller vibration on/off. */
  vibration = true;

  vibrate(player: 0 | 1, strong: number, ms: number): void {
    if (!this.vibration) return;
    const dev = this.devices[player];
    if (dev.kind !== 'gamepad') return;
    const gp = navigator.getGamepads?.()[dev.index] as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }) | null;
    gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }).catch(() => undefined);
  }

  clear(): void {
    this.keys.clear();
    this.menuLatch.clear();
    this.simLatch.clear();
    this.pauseTap = false;
    this.touchHeld = 0;
    this.touchTap = 0;
  }
}

/** Opposite directions cancel (left+right = neutral, up+down = up). */
export function cleanSocd(bits: InputBits): InputBits {
  if (bits & Btn.Left && bits & Btn.Right) bits &= ~(Btn.Left | Btn.Right);
  if (bits & Btn.Up && bits & Btn.Down) bits &= ~Btn.Down;
  return bits;
}

function isTypingTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

/**
 * Many Bluetooth controllers (generic, 8BitDo, some PlayStation / Xbox pads on Firefox or Linux) are not given the
 * browser's "standard" layout. Their D-pad then often arrives as a hat axis (axis 9) instead of buttons 12-15.
 * Fold those into buttons 12-15 so the D-pad works everywhere; face buttons can be remapped in Settings.
 */
export function normalizePad<T extends { mapping?: string; buttons: boolean[]; axes: number[] }>(p: T): T {
  if (p.mapping === 'standard') return p;
  const buttons = [...p.buttons];
  while (buttons.length < 16) buttons.push(false);
  const set = (i: number) => (buttons[i] = true);
  const hat = p.axes.length >= 10 ? p.axes[9] : undefined;
  if (hat !== undefined && hat >= -1.05 && hat <= 1.05) {
    // 8-way hat: -1 up, then clockwise in steps of 2/7; anything above 1 is "centred"
    const step = ((hat + 1) * 7) / 2;
    // only exact hat positions count, so an unrelated axis resting at 0 is never read as a direction
    if (Math.abs(step - Math.round(step)) > 0.1) return { ...p, buttons };
    const pos = Math.round(step) % 8;
    if (pos === 7 || pos === 0 || pos === 1) set(12);
    if (pos >= 1 && pos <= 3) set(15);
    if (pos >= 3 && pos <= 5) set(13);
    if (pos >= 5 && pos <= 7) set(14);
  }
  return { ...p, buttons };
}
