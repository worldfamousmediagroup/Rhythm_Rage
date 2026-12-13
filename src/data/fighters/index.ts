import type { FighterDef } from '../../combat/types';
import { CREATOR_PACK } from './creator';
import { PRIVATE_LEGENDS } from './privateLegends';
import generatedModels from '../characterModels.generated.json';
import { GRAVITY_X, MISS_VOLTAGE, MOON_PHANTOM, QUEEN_SOLARA, SHADOW_ANGEL, TITAN_SOUL } from './legends';

/**
 * Character registry for the PUBLIC build: RHYTHM & BATTLE.
 *
 * 24 original fictional fighters plus a secret final boss. Only fighters whose gameplay is really
 * implemented have a `def`; the rest are shown on the select screen as COMING SOON and cannot be
 * picked. No real performer's likeness, voice or music is used anywhere in the build.
 *
 * `art` points at select-screen / VS art cut from the approved concept sheets. Two sheet images
 * are deliberately NOT shipped (Royal Vex shows a silhouette; Moon Phantom's art comes from a later, original
 * card) because those drawings resemble real performers too closely.
 */
export interface RosterEntry {
  id: string;
  name: string;
  archetype: string;
  gender: 'male' | 'female';
  /** Name of the fighter's cinematic super. */
  superName: string;
  def?: FighterDef;
  /** Has portrait (select) and full-figure (VS) art. */
  art?: boolean;
  /** Secret boss: hidden identity, never selectable in this build. */
  secret?: boolean;
  /** The owner's legendary creator fighter: selectable only once unlocked (see progression). */
  creator?: boolean;
  /** Playable stand-in: this fighter's name and art on a finished fighter's moves and 3D body, until their own kit is built. */
  standIn?: { base: string };
  /** A private legendary fighter (see privateLegends.ts). */
  privateLegend?: boolean;
}

const e = (id: string, name: string, gender: 'male' | 'female', archetype: string, superName: string, def?: FighterDef, art = true): RosterEntry => ({
  id, name, gender, archetype, superName, def, art,
});

/**
 * Stand-in kit: a not-yet-built fighter plays with a finished fighter's move set and 3D body, under their
 * own name, portrait and super name. Clearly labelled STAND-IN everywhere so nobody mistakes it for the
 * fighter's real kit.
 */
/** True when a fighter has her or his own imported 3D body (see tools/character-builder/import-model.mjs). */
const hasBody = (id: string) => id in (generatedModels as { characters: Record<string, unknown> }).characters;

function standIn(id: string, name: string, gender: 'male' | 'female', archetype: string, superName: string, base: FighterDef, art = true): RosterEntry {
  const moves = Object.fromEntries(Object.entries(base.moves).map(([k, m]) => [k, k === 'super' ? { ...m, name: superName } : m]));
  const def: FighterDef = {
    ...base,
    id,
    name,
    title: `Stand-in kit: plays as ${base.name}`,
    style: archetype,
    signature: superName,
    bio: hasBody(id)
      ? `STAND-IN KIT. ${name} has ${gender === 'female' ? 'her' : 'his'} own 3D body, but ${gender === 'female' ? 'her' : 'his'} own moves and voice are not built yet, so this version borrows ${base.name}'s fighting style.`
      : `STAND-IN. ${name}'s own moves, model and voice are not built yet, so this version borrows ${base.name}'s fighting style and 3D body.`,
    moves,
    playable: true,
    ...(hasBody(id) ? { body: id } : {}),
  };
  return { id, name, gender, archetype, superName, def, art, standIn: { base: base.name } };
}

/**
 * The Arcade final boss. CPU only, never selectable. His own kit is not built yet, so this is a boss STAND-IN on
 * Titan Soul's moves and body, with more health and harder hits.
 */
function executiveBoss(): RosterEntry {
  const base = standIn('the-executive', 'THE EXECUTIVE', 'male', 'Final boss', 'Hostile Takeover', TITAN_SOUL, false);
  const moves = Object.fromEntries(Object.entries(base.def!.moves).map(([k, m]) => [k, { ...m, damage: Math.round(m.damage * 1.1) }]));
  const def: FighterDef = {
    ...base.def!,
    title: 'Final boss (stand-in kit: plays as Titan Soul)',
    bio: "The man who owns every contract in the city. BOSS STAND-IN: The Executive's own moves, model and voice are not built yet, so this version borrows Titan Soul's fighting style and 3D body, with 30% more health and 10% harder hits.",
    physics: { ...base.def!.physics, maxHealth: Math.round(base.def!.physics.maxHealth * 1.3) },
    moves,
    playable: false,
  };
  return { ...base, def };
}

export const ROSTER: RosterEntry[] = [
  // the first six (playable)
  e('moon-phantom', 'MOON PHANTOM', 'male', 'Evasive technician', 'Eclipse Strike', MOON_PHANTOM),
  e('gravity-x', 'GRAVITY X', 'male', 'Aerial acrobat', 'Gravity Breaker', GRAVITY_X),
  e('titan-soul', 'TITAN SOUL', 'male', 'Heavyweight grappler', 'Thunder Break', TITAN_SOUL),
  e('queen-solara', 'QUEEN SOLARA', 'female', 'Zoner', 'Solar Wrath', QUEEN_SOLARA),
  e('shadow-angel', 'SHADOW ANGEL', 'female', 'Trickster', 'Silent Eclipse', SHADOW_ANGEL),
  e('miss-voltage', 'MISS VOLTAGE', 'female', 'Rushdown', 'Electric Rhythm', MISS_VOLTAGE),
  // the owner's private legendary fighter (present only in his private build)
  ...(CREATOR_PACK
    ? [{ id: CREATOR_PACK.id, name: CREATOR_PACK.legendary.name, gender: CREATOR_PACK.legendary.gender, archetype: CREATOR_PACK.legendary.archetype ?? 'Legendary',
        superName: CREATOR_PACK.legendary.signature, def: CREATOR_PACK.legendary, art: true, secret: true, creator: true } satisfies RosterEntry]
    : []),
  // other private legendary fighters (private build only), selectable by everyone
  ...PRIVATE_LEGENDS.map((l): RosterEntry => ({ id: l.def.id, name: l.def.name, gender: l.def.gender, archetype: l.def.archetype ?? 'Legendary',
    superName: l.def.signature, def: l.def, art: true, privateLegend: true })),
  // stand-ins: playable now with a finished fighter's kit until their own is built
  standIn('silk-dynasty', 'SILK DYNASTY', 'male', 'Smooth counter-fighter', 'Velvet Impact', MOON_PHANTOM),
  standIn('royal-vex', 'ROYAL VEX', 'male', 'Showman striker', 'Royal Thunder', GRAVITY_X, false),
  standIn('mr-suave', 'MR. SUAVE', 'male', 'Counter specialist', 'Midnight Counter', MOON_PHANTOM),
  standIn('lyrik', 'LYRIK', 'male', 'Combo technician', 'Rhythm Rush', GRAVITY_X),
  standIn('bass-king', 'BASS KING', 'male', 'Shockwave bruiser', 'Bassquake', TITAN_SOUL),
  standIn('tru-flame', 'TRU FLAME', 'male', 'Fire rushdown', 'Inferno Rush', GRAVITY_X),
  standIn('nocturne', 'NOCTURNE', 'male', 'Night stalker', 'Nightfall', MOON_PHANTOM),
  standIn('rebel-swing', 'REBEL SWING', 'male', 'Brawler', 'Rebel Strike', TITAN_SOUL),
  standIn('gold-rush', 'GOLD RUSH', 'male', 'Power puncher', 'Golden Impact', TITAN_SOUL),
  standIn('crimson-vixen', 'CRIMSON VIXEN', 'female', 'Aggressive kicker', 'Crimson Storm', MISS_VOLTAGE),
  standIn('lady-triumph', 'LADY TRIUMPH', 'female', 'Resilient all-rounder', 'Soul Survivor', SHADOW_ANGEL),
  standIn('velocity', 'VELOCITY', 'female', 'Speed kicker', 'Velocity Kick', MISS_VOLTAGE),
  standIn('velvet-noir', 'VELVET NOIR', 'female', 'Seductive trickster', 'Midnight Embrace', SHADOW_ANGEL),
  standIn('ivory-soul', 'IVORY SOUL', 'female', 'Graceful zoner', 'Harmony Shock', QUEEN_SOLARA),
  standIn('harmony', 'HARMONY', 'female', 'Sonic zoner', 'Sonic Wave', QUEEN_SOLARA),
  standIn('reign', 'REIGN', 'female', 'Royal powerhouse', 'Royal Impact', QUEEN_SOLARA),
  standIn('nova-soul', 'NOVA SOUL', 'female', 'Cosmic mixup', 'Cosmic Shift', SHADOW_ANGEL),
  standIn('lady-thunder', 'LADY THUNDER', 'female', 'Vocal powerhouse', 'Vocal Thunder', QUEEN_SOLARA),
  // secret final boss
  { ...executiveBoss(), secret: true },
];

/** The fully built fighters (no stand-ins, no creator). */
export const PLAYABLE: FighterDef[] = ROSTER.filter((r) => r.def?.playable && !r.creator && !r.standIn && !r.privateLegend).map((r) => r.def!);
/** Everything a player can pick right now, stand-ins included (the creator is added once unlocked). */
export const SELECTABLE: FighterDef[] = ROSTER.filter((r) => r.def?.playable && !r.creator).map((r) => r.def!);

/** The Arcade final boss (CPU only). */
export const EXECUTIVE_BOSS: FighterDef | undefined = ROSTER.find((r) => r.id === 'the-executive')?.def;

export function getFighter(id: string): FighterDef {
  const f = SELECTABLE.find((d) => d.id === id);
  if (!f) throw new Error(`Unknown or unavailable fighter: ${id}`);
  return f;
}

/** Select / VS art for a roster id (undefined when the fighter has none). */
export function rosterArt(id: string | undefined): { portrait: string; full: string } | undefined {
  const r = ROSTER.find((x) => x.id === id);
  if (!r?.art) return undefined;
  const base = import.meta.env.BASE_URL;
  if (r.creator && CREATOR_PACK) return { portrait: base + CREATOR_PACK.portrait, full: base + CREATOR_PACK.art };
  const pl = r.privateLegend ? PRIVATE_LEGENDS.find((l) => l.def.id === r.id) : undefined;
  if (pl) return { portrait: base + pl.portrait, full: base + pl.art };
  return { portrait: `${base}assets/portraits/${r.id}.jpg`, full: `${base}assets/art/${r.id}.jpg` };
}
