import { describe, expect, it } from 'vitest';
import generated from '../../src/data/characterModels.generated.json';
import { ROSTER } from '../../src/data/fighters';
import { modelEntryFor } from '../../src/characters/modelRegistry';

describe('stand-in 3D bodies', () => {
  const models = (generated as { characters: Record<string, { url?: string }> }).characters;

  it('every imported model in the manifest has a url and rig data', () => {
    for (const [id, m] of Object.entries(models)) {
      expect(m.url, id).toBe(`assets/characters/${id}.glb`);
      expect((m as { hipHeight?: number }).hipHeight, id).toBeGreaterThan(0.5);
    }
  });

  it('a stand-in with its own imported model is drawn with it, and keeps its borrowed kit', () => {
    for (const r of ROSTER.filter((x) => x.standIn && x.def)) {
      const def = r.def!;
      if (models[r.id]) {
        expect(def.body, r.id).toBe(r.id);
        expect(modelEntryFor(def)?.url, r.id).toBe(`assets/characters/${r.id}.glb`);
        expect(def.model, r.id).not.toBe(r.id);
      } else {
        expect(def.body, r.id).toBeUndefined();
        expect(modelEntryFor(def)?.url, r.id).toBe(`assets/characters/${def.model}.glb`);
      }
    }
  });
});
