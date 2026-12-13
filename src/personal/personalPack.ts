import type { FighterDef } from '../combat/types';
import { ROSTER, PLAYABLE, SELECTABLE } from '../data/fighters';

/**
 * Optional PERSONAL pack: 2D art (portraits and pose art) and display names that
 * re-skin the existing fighters' UI for one person's private, local play.
 *
 * - The art lives in a git-ignored `personal-pack/` folder next to package.json and
 *   is served only by the local dev/preview server (see vite.config.ts). It is
 *   never committed, bundled or deployed.
 * - Each entry plays exactly like an existing fighter (`base`) with the same 3D
 *   model; only the name and the 2D art change. No 3D likeness or voice is made.
 * - Loaded only in `npm run dev`, or in a build made with VITE_PERSONAL_PACK=true.
 */
export interface PersonalEntry {
  id: string;
  name: string;
  base: string;
  portrait: string;
  art: string[];
}

export interface PersonalArt {
  portrait: string;
  art: string[];
}

const ART = new Map<string, PersonalArt>();

export function personalArt(fighterId: string | undefined): PersonalArt | undefined {
  return fighterId ? ART.get(fighterId) : undefined;
}

export function personalPackActive(): boolean {
  return ART.size > 0;
}

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const SAFE_FILE = /^[a-z0-9][a-z0-9-]{0,40}\/[A-Za-z0-9_-]{1,40}\.(jpg|jpeg|png|webp)$/;

/** Validates manifest data and turns it into roster entries (pure; unit-tested). */
export function buildPersonalDefs(manifest: unknown, bases: FighterDef[], prefix: string): { def: FighterDef; art: PersonalArt }[] {
  const list = (manifest as { entries?: unknown })?.entries;
  if (!Array.isArray(list)) return [];
  const out: { def: FighterDef; art: PersonalArt }[] = [];
  const seen = new Set<string>();
  for (const raw of list.slice(0, 64)) {
    const e = raw as Partial<PersonalEntry>;
    const base = bases.find((b) => b.id === e.base);
    if (!base || typeof e.id !== 'string' || !SAFE_ID.test(e.id) || seen.has(e.id)) continue;
    if (typeof e.name !== 'string' || !e.name.trim() || typeof e.portrait !== 'string' || !SAFE_FILE.test(e.portrait)) continue;
    const art = Array.isArray(e.art) ? e.art.filter((a): a is string => typeof a === 'string' && SAFE_FILE.test(a)).slice(0, 6) : [];
    seen.add(e.id);
    const id = `pp-${e.id}`;
    out.push({
      def: { ...base, id, name: e.name.trim().slice(0, 24).toUpperCase() },
      art: { portrait: prefix + e.portrait, art: art.map((a) => prefix + a) },
    });
  }
  return out;
}

export async function loadPersonalPack(): Promise<number> {
  const env = import.meta.env;
  if (!(env.DEV || env.VITE_PERSONAL_PACK === 'true')) return 0;
  const prefix = (env.BASE_URL ?? './') + 'personal-pack/';
  try {
    const res = await fetch(prefix + 'manifest.json', { cache: 'no-store' });
    if (!res.ok) return 0;
    const built = buildPersonalDefs(await res.json(), PLAYABLE.slice(), prefix);
    const firstLocked = ROSTER.findIndex((r) => !r.def?.playable);
    const at = firstLocked < 0 ? ROSTER.length : firstLocked;
    built.forEach(({ def, art }, i) => {
      ART.set(def.id, art);
      const baseEntry = ROSTER.find((r) => r.def?.id === PLAYABLE.find((p) => p.model === def.model)?.id);
      ROSTER.splice(at + i, 0, { id: def.id, name: def.name, superName: def.signature, archetype: `Plays like ${baseEntry?.name ?? def.model}`, gender: baseEntry?.gender ?? 'male', def });
      PLAYABLE.push(def);
      SELECTABLE.push(def);
    });
    return built.length;
  } catch {
    return 0;
  }
}
