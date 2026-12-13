import generated from '../data/characterModels.generated.json';
import type { ClipConfig, ClipInfo } from '../animations/clipSelect';
import { CREATOR_PACK } from '../data/fighters/creator';
import { PRIVATE_LEGENDS } from '../data/fighters/privateLegends';

/**
 * Character model registry: the swappable part of the character pipeline.
 *
 * Each fighter's `model` id resolves to a skinned glTF model. Any model that
 * follows the Rhythm & Rage humanoid skeleton ("rr-humanoid-v1": Unreal-style
 * bone names root, pelvis, spine_01..03, neck_01, head, clavicle/upperarm/
 * lowerarm/hand, fingers, thigh/calf/foot/ball, in the shared T-pose rest
 * orientation) drops in by adding an entry here: the shared animation library
 * is retargeted onto it by bone name at load time. A model with different bone
 * names supplies `boneMap`. Costume colours are applied to named materials.
 *
 * Only ORIGINAL characters are registered. A licensed likeness model may be
 * added only after documented rights exist (see docs/CHARACTER_PIPELINE.md).
 */

export interface ModelEntry {
  url: string;
  /** Model bone name -> library bone name, when they differ. */
  boneMap?: Record<string, string>;
  /** Hip height (m) in the bind pose, used to scale pelvis motion. */
  hipHeight: number;
  height: number;
  /** Costume colour key -> material name(s) in the model. */
  materialSlots: Record<string, string[]>;
  clipConfig: ClipConfig;
  /** CC0 / licence note shown in Credits. */
  source: string;
}

const G = generated as unknown as {
  characters: Record<string, { url: string; height: number; hipHeight: number; materials: string[] }>;
  clips: Record<string, ClipInfo & { effector?: string }>;
  animSkeleton: { pelvisRest: number[]; hipHeight: number };
  animations: { url: string };
};

export const ANIMATION_LIBRARY = {
  url: G.animations.url,
  clips: G.clips as Record<string, ClipInfo>,
  pelvisRest: G.animSkeleton.pelvisRest,
  hipHeight: G.animSkeleton.hipHeight,
};

const MH_SOURCE = 'Built from CC0 MakeHuman/MPFB2 assets; animations CC0 (Mesh2Motion).';

export const MODEL_REGISTRY: Record<string, ModelEntry> = {
  phantom: {
    ...G.characters.phantom,
    materialSlots: { jacket: ['jacket'], shirt: ['shirt'], pants: ['pants'], accent: ['accent'], skin: ['skin'], hair: ['hair'], shoe: ['shoes'] },
    clipConfig: { moves: { hp: 'hook', dashStrike: 'cross', super: 'kickSpin' }, victory: 'dance', intro: 'intro' },
    source: MH_SOURCE,
  },
  empress: {
    ...G.characters.empress,
    materialSlots: { top: ['top'], pants: ['pants'], accent: ['crown'], coat: ['coat'], skin: ['skin'], hair: ['hair'], boot: ['boots'] },
    clipConfig: { moves: { super: 'powerBurst', crownBreaker: 'overhead' }, victory: 'victory2', intro: 'sing' },
    source: MH_SOURCE,
  },
  ...legend('moon-phantom', { moves: { hp: 'hook', super: 'kickSpin' }, victory: 'dance', intro: 'intro' }),
  ...legend('gravity-x', { moves: { super: 'kickSpin' }, victory: 'victory', intro: 'dance' }),
  ...legend('titan-soul', { moves: {}, victory: 'victory2', intro: 'intro' }),
  ...legend('queen-solara', { moves: {}, victory: 'victory2', intro: 'sing' }),
  ...legend('shadow-angel', { moves: {}, victory: 'victory', intro: 'intro' }),
  ...legend('miss-voltage', { moves: {}, victory: 'dance', intro: 'dance' }),
  // the owner's private creator model (private build only)
  ...(CREATOR_PACK
    ? { [CREATOR_PACK.legendary.model]: { ...CREATOR_PACK.model, materialSlots: Object.fromEntries(CREATOR_PACK.model.materials.map((m) => [m, [m]])) } }
    : {}),
  // other private legendary fighters (private build only)
  ...Object.fromEntries(PRIVATE_LEGENDS.map((l) => [l.def.model, { ...l.model, materialSlots: Object.fromEntries(l.model.materials.map((m) => [m, [m]])) }])),
};

/** Stand-in bodies: imported models for fighters that still borrow another fighter's moves (see `FighterDef.body`). */
for (const id of Object.keys(G.characters)) {
  if (!MODEL_REGISTRY[id]) Object.assign(MODEL_REGISTRY, legend(id, { moves: {}, victory: 'victory2', intro: 'intro' }));
}

/** The 3D model a fighter is drawn with: its own body if it has one, else its kit's model. */
export function modelEntryFor(def: { model: string; body?: string }): ModelEntry | undefined {
  return (def.body && MODEL_REGISTRY[def.body]) || MODEL_REGISTRY[def.model];
}

/** R&B Legends models: every material is its own costume colour slot (slot name = material name). */
function legend(id: string, clipConfig: ClipConfig): Record<string, ModelEntry> {
  const g = G.characters[id];
  if (!g) return {};
  const fixed = new Set(['skin', 'eyes', 'lashes', 'hair']);
  const materialSlots = Object.fromEntries(g.materials.filter((m) => !fixed.has(m)).map((m) => [m, [m]]));
  return { [id]: { ...g, materialSlots, clipConfig, source: MH_SOURCE } };
}
