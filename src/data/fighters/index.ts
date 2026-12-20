import type { FighterDef } from '../../combat/types';
import { CREATOR_PACK } from './creator';
import { PRIVATE_LEGENDS } from './privateLegends';
import generatedModels from '../characterModels.generated.json';
import { GRAVITY_X, MISS_VOLTAGE, MOON_PHANTOM, QUEEN_SOLARA, SHADOW_ANGEL, TITAN_SOUL } from './legends';

/**
 * Character registry for the PUBLIC build: OVERTHROWN.
 *
 * The owner's OVERTHROWN character designs: 22 original fictional fighters in four factions plus a secret
 * final boss. Six own a finished move set; the others are playable stand-ins on one of those six, clearly
 * labelled. No real performer's likeness, voice or music is used anywhere in the build.
 *
 * `art` points at select-screen / VS art cut from the owner's character design sheets (labels cropped off).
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

/** True when a fighter has her or his own imported 3D body (see tools/character-builder/import-model.mjs). */
const hasBody = (id: string) => id in (generatedModels as { characters: Record<string, unknown> }).characters;

const withSuper = (base: FighterDef, superName: string) =>
  Object.fromEntries(Object.entries(base.moves).map(([k, m]) => [k, k === 'super' ? { ...m, name: superName } : m]));

/**
 * A fighter who owns one of the six finished move sets under a new identity (name, art, bio, super name).
 * The 3D body stays the move set's original model until the fighter's own model is imported.
 */
function owner(base: FighterDef, id: string, name: string, archetype: string, superName: string, title: string, energy: string, bio: string): FighterDef {
  return {
    ...base, id, name, title, archetype, style: archetype, signature: superName, energy, moves: withSuper(base, superName), playable: true,
    bio: hasBody(id) ? bio : `${bio} (${name}'s own 3D model is not made yet, so ${base.gender === 'female' ? 'she' : 'he'} uses a temporary body.)`,
    ...(hasBody(id) ? { body: id } : {}),
  };
}

const VELOCITY = owner(MISS_VOLTAGE, 'velocity', 'VELOCITY', 'Speed rushdown', 'Redline Rush', 'Royal Bloodline', '#FF7A1A',
  'The fastest runner the Royal Bloodline ever raised. Velocity never lets a rival breathe: blurring jabs, multi-hit rushes and kicks that keep the pressure on even when they are blocked.');
const VANDAL = owner(GRAVITY_X, 'vandal', 'VANDAL', 'Street acrobat', 'Wildstyle Breaker', 'Underground', '#E8452C',
  'A rooftop painter who tags the city by night and fights the same way: off walls, upside down and out of reach. Vandal hangs in the air a beat longer than anyone and comes down like a dropped spray can.');
const TITAN = owner(TITAN_SOUL, 'titan', 'TITAN', 'Heavyweight grappler', 'Iron Collapse', 'Elite', '#E0A040',
  'A foundry giant with a steam-driven iron arm. Titan walks through punches, catches rivals in a crushing grip and ends fights with one enormous slam.');
const EMPRESS = owner(QUEEN_SOLARA, 'the-empress', 'EMPRESS', 'Zoner', 'Imperial Decree', 'Elite', '#F2C45A',
  'She rules the Elite from a throne of gold. Empress keeps rivals at a distance with waves of golden light and punishes anyone who jumps at her with a pillar of fire.');

/**
 * Stand-in kit: a not-yet-built fighter plays with a finished fighter's move set and 3D body, under their
 * own name, portrait and super name. Clearly labelled STAND-IN everywhere so nobody mistakes it for the
 * fighter's real kit.
 */
function standIn(id: string, name: string, gender: 'male' | 'female', archetype: string, superName: string, base: FighterDef, art = true): RosterEntry {
  const def: FighterDef = {
    ...base,
    id,
    name,
    title: `Stand-in kit: plays as ${base.name}`,
    archetype,
    style: archetype,
    signature: superName,
    bio: hasBody(id)
      ? `STAND-IN KIT. ${name} has ${gender === 'female' ? 'her' : 'his'} own 3D body, but ${gender === 'female' ? 'her' : 'his'} own moves and voice are not built yet, so this version borrows ${base.name}'s fighting style.`
      : `STAND-IN. ${name}'s own moves, model and voice are not built yet, so this version borrows ${base.name}'s fighting style and 3D body.`,
    moves: withSuper(base, superName),
    playable: true,
    ...(hasBody(id) ? { body: id } : {}),
  };
  delete (def as { body?: string }).body;
  if (hasBody(id)) def.body = id;
  return { id, name, gender, archetype, superName, def, art, standIn: { base: base.name } };
}

/**
 * The Arcade final boss. CPU only, never selectable. His own kit is not built yet, so this is a boss STAND-IN on
 * Titan's moves and body, with more health and harder hits.
 */
function executiveBoss(): RosterEntry {
  const base = standIn('the-executive', 'THE EXECUTIVE', 'male', 'Final boss', 'Hostile Takeover', TITAN, false);
  const moves = Object.fromEntries(Object.entries(base.def!.moves).map(([k, m]) => [k, { ...m, damage: Math.round(m.damage * 1.1) }]));
  const def: FighterDef = {
    ...base.def!,
    title: 'Final boss (stand-in kit: plays as Titan)',
    bio: "The man who owns every contract in the city. BOSS STAND-IN: The Executive's own moves, model and voice are not built yet, so this version borrows Titan's fighting style and 3D body, with 30% more health and 10% harder hits.",
    physics: { ...base.def!.physics, maxHealth: Math.round(base.def!.physics.maxHealth * 1.3) },
    moves,
    playable: false,
  };
  return { ...base, def };
}

const own = (d: FighterDef): RosterEntry => ({ id: d.id, name: d.name, gender: d.gender, archetype: d.archetype ?? '', superName: d.signature, def: d, art: true });

/**
 * The OVERTHROWN roster (owner's character designs, 2026-12-20): 22 fighters in four factions, plus the owner's
 * private Royal Bosses and the secret final boss. Six own a finished move set; the rest are labelled stand-ins.
 */
export const ROSTER: RosterEntry[] = [
  // Royal Bloodline
  e('moon-phantom', 'MOON PHANTOM', 'male', 'Evasive technician', 'Eclipse Strike', MOON_PHANTOM),
  e('shadow-angel', 'SHADOW ANGEL', 'female', 'Trickster', 'Silent Eclipse', SHADOW_ANGEL),
  own(VELOCITY),
  standIn('ivory-soul', 'IVORY SOUL', 'female', 'Ice zoner', 'Frostbound Aria', EMPRESS),
  standIn('harmony', 'HARMONY', 'female', 'Earth-ring zoner', 'Jade Cyclone', EMPRESS),
  // Underground
  standIn('havoc', 'HAVOC', 'male', 'Brawler', 'Demolition Day', TITAN),
  own(VANDAL),
  standIn('reaper', 'REAPER', 'male', 'Smoke assassin', 'Last Breath', MOON_PHANTOM),
  standIn('knox', 'KNOX', 'male', 'Heavyweight boxer', 'Crown Knockout', TITAN),
  standIn('renegade', 'RENEGADE', 'female', 'Combat rushdown', 'Breach and Clear', VELOCITY),
  standIn('switchblade', 'SWITCHBLADE', 'male', 'Blade dancer', 'Steel Monsoon', VANDAL),
  // Supernaturals
  standIn('obsidian', 'OBSIDIAN', 'male', 'Magma juggernaut', 'Eruption', TITAN),
  standIn('nyx', 'NYX', 'female', 'Night trickster', 'Endless Night', SHADOW_ANGEL),
  standIn('mirage', 'MIRAGE', 'male', 'Illusionist', 'Phantom Oasis', MOON_PHANTOM),
  standIn('venom-rose', 'VENOM ROSE', 'female', 'Poison trickster', 'Thorn Bloom', SHADOW_ANGEL),
  standIn('tempest', 'TEMPEST', 'male', 'Storm striker', 'Thunderhead', VANDAL),
  standIn('crimson-hex', 'CRIMSON HEX', 'female', 'Blood-sigil zoner', 'Scarlet Sigil', EMPRESS),
  // Elite
  own(TITAN),
  own(EMPRESS),
  standIn('ghost', 'GHOST', 'male', 'Stealth ninja', 'Vanishing Point', MOON_PHANTOM),
  standIn('ronin-zero', 'RONIN ZERO', 'male', 'Cyber swordsman', 'Zero Cut', VANDAL),
  standIn('valkyrie', 'VALKYRIE', 'female', 'Winged rushdown', 'Skyfall Lance', VELOCITY),
  // Royal Bosses: the owner's private legendary fighters (present only in his private build)
  ...(CREATOR_PACK
    ? [{ id: CREATOR_PACK.id, name: CREATOR_PACK.legendary.name, gender: CREATOR_PACK.legendary.gender, archetype: CREATOR_PACK.legendary.archetype ?? 'Legendary',
        superName: CREATOR_PACK.legendary.signature, def: CREATOR_PACK.legendary, art: true, secret: true, creator: true } satisfies RosterEntry]
    : []),
  ...PRIVATE_LEGENDS.map((l): RosterEntry => ({ id: l.def.id, name: l.def.name, gender: l.def.gender, archetype: l.def.archetype ?? 'Legendary',
    superName: l.def.signature, def: l.def, art: true, privateLegend: true })),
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
  return { portrait: `${base}assets/portraits/${r.id}.jpg`, full: `${base}assets/art/${r.id}.webp` };
}
