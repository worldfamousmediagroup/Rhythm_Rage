import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputManager, normalizePad } from '../../src/input/inputManager';
import { Btn } from '../../src/combat/types';

type FakePad = { index: number; id: string; connected: boolean; mapping: string; buttons: { pressed: boolean; value: number }[]; axes: number[] };
const pad = (index: number, mapping = 'standard', pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): FakePad => ({
  index, id: `Pad ${index}`, connected: true, mapping,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })), axes,
});
function withPads(list: (FakePad | null)[]) {
  vi.stubGlobal('navigator', { getGamepads: () => list });
}
afterEach(() => vi.unstubAllGlobals());

describe('gamepads (Bluetooth or USB)', () => {
  it('reads a standard-layout pad: stick, D-pad and face buttons', () => {
    const m = new InputManager();
    withPads([pad(0, 'standard', [0, 15], [0, 0.9, 0, 0])]);
    m.autoAssign(1);
    expect(m.devices[0]).toEqual({ kind: 'gamepad', index: 0 });
    const bits = m.read(0);
    expect(bits & Btn.Right).toBeTruthy(); // D-pad right
    expect(bits & Btn.Down).toBeTruthy(); // stick down
    expect(bits & Btn.LK).toBeTruthy(); // A / Cross = light kick
  });

  it('a pad that connects (or reconnects under a new index) is picked up straight away', () => {
    const m = new InputManager();
    withPads([]);
    m.autoAssign(1);
    expect(m.devices[0].kind).toBe('keyboard');
    withPads([null, null, pad(2, 'standard', [0])]);
    m.autoAssign(1);
    expect(m.devices[0]).toEqual({ kind: 'gamepad', index: 2 });
    expect(m.read(0) & Btn.LK).toBeTruthy();
  });

  it('two pads go to player 1 and player 2 in versus', () => {
    const m = new InputManager();
    withPads([pad(0), pad(1, 'standard', [0])]);
    m.autoAssign(2);
    expect(m.devices).toEqual([{ kind: 'gamepad', index: 0 }, { kind: 'gamepad', index: 1 }]);
    expect(m.read(1) & Btn.LK).toBeTruthy();
    expect(m.read(0) & Btn.LK).toBeFalsy();
  });

  it('a non-standard Bluetooth pad: the hat-axis D-pad is read as D-pad buttons', () => {
    const hat = (v: number) => normalizePad({ mapping: '', buttons: [], axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, v] }).buttons;
    expect(hat(-1)[12]).toBe(true); // up
    expect(hat(-3 / 7)[15]).toBe(true); // right
    expect(hat(1 / 7)[13]).toBe(true); // down
    expect(hat(5 / 7)[14]).toBe(true); // left
    const ur = hat(-5 / 7);
    expect(ur[12] && ur[15]).toBe(true); // up-right
    expect(hat(1.2857).slice(12, 16).some(Boolean)).toBe(false); // centred
    expect(hat(0).slice(12, 16).some(Boolean)).toBe(false); // an unrelated axis resting at 0
  });

  it('the menus and the title screen accept a pad press', () => {
    const m = new InputManager();
    withPads([pad(0, 'standard', [0])]);
    expect(m.takeAnyPress()?.code).toBe('Gamepad');
    expect(m.menuPoll().confirm).toBe(true);
  });
});
