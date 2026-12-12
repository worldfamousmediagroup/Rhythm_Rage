import { describe, expect, it } from 'vitest';
import { buildPersonalDefs } from '../../src/personal/personalPack';
import { PHANTOM } from '../../src/data/fighters/phantom';
import { EMPRESS } from '../../src/data/fighters/empress';

describe('personal pack manifest', () => {
  it('re-skins existing fighters with new names and art, keeping their gameplay', () => {
    const out = buildPersonalDefs(
      { entries: [{ id: 'nova', name: 'Nova', base: 'empress', portrait: 'nova/portrait.jpg', art: ['nova/pose1.jpg'] }] },
      [PHANTOM, EMPRESS],
      './personal-pack/',
    );
    expect(out).toHaveLength(1);
    expect(out[0].def.id).toBe('pp-nova');
    expect(out[0].def.name).toBe('NOVA');
    expect(out[0].def.moves).toBe(EMPRESS.moves);
    expect(out[0].def.model).toBe(EMPRESS.model);
    expect(out[0].art.portrait).toBe('./personal-pack/nova/portrait.jpg');
  });

  it('drops unsafe paths, unknown bases, duplicates and junk', () => {
    const out = buildPersonalDefs(
      {
        entries: [
          { id: 'a', name: 'A', base: 'phantom', portrait: '../secret.jpg' },
          { id: 'b', name: 'B', base: 'nobody', portrait: 'b/p.jpg' },
          { id: 'c', name: 'C', base: 'phantom', portrait: 'c/p.jpg', art: ['https://x.example/a.jpg', 'c/ok.png'] },
          { id: 'c', name: 'C2', base: 'phantom', portrait: 'c/p.jpg' },
          'junk',
        ],
      },
      [PHANTOM, EMPRESS],
      '/pp/',
    );
    expect(out.map((o) => o.def.id)).toEqual(['pp-c']);
    expect(out[0].art.art).toEqual(['/pp/c/ok.png']);
    expect(buildPersonalDefs(null, [PHANTOM], '')).toEqual([]);
  });
});
