import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYS_P1, DEFAULT_KEYS_P2, DEFAULT_PAD, remapKey, remapPad, sanitizeKeyBindings, sanitizePadBindings, type KeyBindings } from '../../src/input/bindings';
import { loadSettings, saveSettings, type KV } from '../../src/settings/settings';

const defaults = (): [KeyBindings, KeyBindings] => [structuredClone(DEFAULT_KEYS_P1), structuredClone(DEFAULT_KEYS_P2)];

function allKeys(b: [KeyBindings, KeyBindings]) {
  return b.flatMap((m) => Object.values(m).flat());
}

describe('key remapping', () => {
  it('binds a free key', () => {
    const r = remapKey(defaults(), 0, 'LP', 'KeyF')!;
    expect(r.bindings[0].LP).toEqual(['KeyF']);
    expect(r.swapped).toBeNull();
  });

  it('swaps when the key is already used, so no key is shared and nothing is unbound', () => {
    const r = remapKey(defaults(), 0, 'LP', 'KeyK')!; // K is P1 Heavy Punch
    expect(r.bindings[0].LP).toEqual(['KeyK']);
    expect(r.bindings[0].HP).toEqual(['KeyJ']);
    expect(r.swapped).toEqual({ player: 0, action: 'HP' });
    const keys = allKeys(r.bindings);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('resolves conflicts across players', () => {
    const r = remapKey(defaults(), 0, 'Up', 'ArrowUp')!;
    expect(r.bindings[0].Up).toEqual(['ArrowUp']);
    expect(r.bindings[1].Up).toEqual(['KeyW']);
    expect(r.swapped).toEqual({ player: 1, action: 'Up' });
  });

  it('refuses reserved keys and leaves the input untouched', () => {
    const b = defaults();
    expect(remapKey(b, 0, 'LP', 'Escape')).toBeNull();
    expect(remapKey(b, 0, 'LP', 'Enter')).toBeNull();
    expect(b[0].LP).toEqual(['KeyJ']);
  });
});

describe('controller remapping', () => {
  it('swaps face buttons', () => {
    const r = remapPad(DEFAULT_PAD, 'LP', 3)!; // Triangle/Y is Heavy Punch
    expect(r.bindings.LP).toEqual([3]);
    expect(r.bindings.HP).toEqual([2]);
    expect(DEFAULT_PAD.LP).toEqual([2]); // input not mutated
  });

  it('lets Super become a single button and gives its old single button to the displaced action', () => {
    const r = remapPad(DEFAULT_PAD, 'Super', 5)!; // R1/RB is Special
    expect(r.bindings.Super).toEqual([[5]]);
    expect(r.bindings.Special).toEqual([6]);
  });

  it('refuses pause and D-pad buttons', () => {
    expect(remapPad(DEFAULT_PAD, 'LP', 9)).toBeNull();
    expect(remapPad(DEFAULT_PAD, 'LP', 12)).toBeNull();
  });
});

describe('saved bindings', () => {
  it('round-trip through settings storage and survive bad data', () => {
    const mem = new Map<string, string>();
    const kv: KV = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) };
    const r = remapKey(defaults(), 0, 'LP', 'KeyF')!;
    const s = loadSettings(kv);
    saveSettings({ ...s, controls: { keys: r.bindings, pad: remapPad(DEFAULT_PAD, 'LP', 3)!.bindings } }, kv);
    const back = loadSettings(kv);
    expect(sanitizeKeyBindings(back.controls!.keys[0], DEFAULT_KEYS_P1).LP).toEqual(['KeyF']);
    expect(sanitizePadBindings(back.controls!.pad).LP).toEqual([3]);
    // malformed entries fall back to defaults per action
    expect(sanitizeKeyBindings({ LP: [42], HP: 'x', LK: ['Escape'] }, DEFAULT_KEYS_P1)).toEqual(DEFAULT_KEYS_P1);
    expect(sanitizePadBindings({ LP: [-1], Super: [[6, 'a']] })).toEqual(DEFAULT_PAD);
    expect(sanitizeKeyBindings(null, DEFAULT_KEYS_P2)).toEqual(DEFAULT_KEYS_P2);
  });
});
