import { describe, expect, it } from 'vitest';
import { loadSettings, saveSettings, DEFAULT_SETTINGS, type KV } from '../../src/settings/settings';
import { loadProgress, saveProgress, recordMatch, exportSave, importSave, EMPTY_PROGRESS, favoriteFighter } from '../../src/progression/progression';
import { FixedStepLoop } from '../../src/engine/gameLoop';
import { cleanSocd } from '../../src/input/inputManager';
import { Btn } from '../../src/combat/types';
import { sampleAnimation } from '../../src/animations/poses';
import { PHANTOM } from '../../src/data/fighters/phantom';

function mem(): KV & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

describe('settings persistence', () => {
  it('round-trips and merges with defaults', () => {
    const kv = mem();
    saveSettings({ ...DEFAULT_SETTINGS, graphics: 'low', volume: { ...DEFAULT_SETTINGS.volume, music: 0.1 } }, kv);
    const s = loadSettings(kv);
    expect(s.graphics).toBe('low');
    expect(s.volume.music).toBe(0.1);
    expect(s.volume.sfx).toBe(DEFAULT_SETTINGS.volume.sfx);
  });
  it('survives corrupted storage', () => {
    const kv = mem();
    kv.setItem('rr.settings.v1', '{not json');
    expect(loadSettings(kv)).toEqual(DEFAULT_SETTINGS);
  });
});

describe('progression', () => {
  it('records wins, combos, points and favorite fighter', () => {
    let p = structuredClone(EMPTY_PROGRESS);
    ({ progress: p } = recordMatch(p, { fighter: 'phantom', won: true, maxCombo: 5, knockouts: 2, perfect: true, specials: 3, supers: 1 }));
    ({ progress: p } = recordMatch(p, { fighter: 'empress', won: false, maxCombo: 2, knockouts: 0, perfect: false, specials: 0, supers: 0 }));
    ({ progress: p } = recordMatch(p, { fighter: 'phantom', won: null, maxCombo: 1, knockouts: 1, perfect: false, specials: 0, supers: 0 }));
    expect([p.matches, p.wins, p.losses, p.draws]).toEqual([3, 1, 1, 1]);
    expect(p.highestCombo).toBe(5);
    expect(p.platinumPoints).toBeGreaterThan(0);
    expect(favoriteFighter(p)).toBe('phantom');
    const kv = mem();
    saveProgress(p, kv);
    expect(loadProgress(kv)).toEqual(p);
  });
  it('exports and imports save data, rejecting foreign files', () => {
    const p = { ...structuredClone(EMPTY_PROGRESS), wins: 9 };
    expect(importSave(exportSave(p)).wins).toBe(9);
    expect(() => importSave('{"hello":1}')).toThrow();
  });
});

describe('engine utilities', () => {
  it('fixed-step loop runs exactly 60 steps per second regardless of display rate', () => {
    let steps = 0;
    const loop = new FixedStepLoop(() => steps++);
    for (let t = 0; t <= 1000; t += 1000 / 144) loop.tick(t); // 144 Hz display
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
  });
  it('fixed-step loop does not fast-forward after a hidden tab', () => {
    let steps = 0;
    const loop = new FixedStepLoop(() => steps++);
    loop.tick(0);
    loop.tick(10_000);
    expect(steps).toBeLessThanOrEqual(1);
  });
  it('opposite directions cancel (SOCD)', () => {
    expect(cleanSocd(Btn.Left | Btn.Right | Btn.LP)).toBe(Btn.LP);
    expect(cleanSocd(Btn.Up | Btn.Down)).toBe(Btn.Up);
  });
  it('attack animation reaches its strike pose exactly when the move becomes active', () => {
    const m = PHANTOM.moves.hp;
    const base = { model: 'phantom', state: 'attack' as const, stateFrame: 0, move: m, crouching: false, vy: 0, time: 0, lowGuard: false };
    const atActive = sampleAnimation({ ...base, moveFrame: m.startup + 1 });
    const atStartup = sampleAnimation({ ...base, moveFrame: m.startup });
    expect(atActive.rot.uArmRear).toEqual(atStartup.rot.uArmRear);
  });
});
