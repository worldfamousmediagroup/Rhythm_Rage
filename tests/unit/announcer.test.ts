import { describe, expect, it } from 'vitest';
import gameSrc from '../../src/engine/gameApp.ts?raw';
import lines from '../../src/data/announcerLines.json';

describe('recorded announcer lines', () => {
  const map = lines as Record<string, string>;
  it('every fixed line the game announces has a recording on disk', () => {
    const src = gameSrc;
    const files = new Set(Object.keys(import.meta.glob('/public/assets/voice/announcer/*.mp3')).map((k) => k.replace('/public/', '')));
    const said = [...src.matchAll(/'((?:Now do them dirty|Deliver|Rage|Final round|Fight|Knockout|Time|Draw|You lose|Winner|Platinum)[^']*)'/g)].map((m) => m[1]);
    expect(said.length).toBeGreaterThan(8);
    for (const t of said) expect(map[t], t).toBeTruthy();
    for (let r = 1; r <= 9; r++) expect(map[`Round ${r}`]).toBeTruthy();
    for (const f of Object.values(map)) expect(files.has(f), f).toBe(true);
  });
});
