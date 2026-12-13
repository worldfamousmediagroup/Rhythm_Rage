import type { FighterDef } from '../../combat/types';
import { CREATOR_PACK } from './creator';
import { GRAVITY_X, MISS_VOLTAGE, MOON_PHANTOM, QUEEN_SOLARA, SHADOW_ANGEL, TITAN_SOUL } from './legends';

/**
 * Character registry for the PUBLIC build: RHYTHM & BATTLE.
 *
 * 24 original fictional fighters plus a secret final boss. Only fighters whose gameplay is really
 * implemented have a `def`; the rest are shown on the select screen as COMING SOON and cannot be
 * picked. No real performer's likeness, voice or music is used anywhere in the build.
 *
 * `art` points at select-screen / VS art cut from the approved concept sheets. Two sheet images
 * are deliberately NOT shipped (Moon Phantom uses a render of his 3D model, Royal Vex shows a
 * silhouette) because those drawings resemble real performers too closely.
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
}

const e = (id: string, name: string, gender: 'male' | 'female', archetype: string, superName: string, def?: FighterDef, art = true): RosterEntry => ({
  id, name, gender, archetype, superName, def, art,
});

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
  // coming soon
  e('silk-dynasty', 'SILK DYNASTY', 'male', 'Smooth counter-fighter', 'Velvet Impact'),
  e('royal-vex', 'ROYAL VEX', 'male', 'Showman striker', 'Royal Thunder', undefined, false),
  e('mr-suave', 'MR. SUAVE', 'male', 'Counter specialist', 'Midnight Counter'),
  e('lyrik', 'LYRIK', 'male', 'Combo technician', 'Rhythm Rush'),
  e('bass-king', 'BASS KING', 'male', 'Shockwave bruiser', 'Bassquake'),
  e('tru-flame', 'TRU FLAME', 'male', 'Fire rushdown', 'Inferno Rush'),
  e('nocturne', 'NOCTURNE', 'male', 'Night stalker', 'Nightfall'),
  e('rebel-swing', 'REBEL SWING', 'male', 'Brawler', 'Rebel Strike'),
  e('gold-rush', 'GOLD RUSH', 'male', 'Power puncher', 'Golden Impact'),
  e('crimson-vixen', 'CRIMSON VIXEN', 'female', 'Aggressive kicker', 'Crimson Storm'),
  e('lady-triumph', 'LADY TRIUMPH', 'female', 'Resilient all-rounder', 'Soul Survivor'),
  e('velocity', 'VELOCITY', 'female', 'Speed kicker', 'Velocity Kick'),
  e('velvet-noir', 'VELVET NOIR', 'female', 'Seductive trickster', 'Midnight Embrace'),
  e('ivory-soul', 'IVORY SOUL', 'female', 'Graceful zoner', 'Harmony Shock'),
  e('harmony', 'HARMONY', 'female', 'Sonic zoner', 'Sonic Wave'),
  e('reign', 'REIGN', 'female', 'Royal powerhouse', 'Royal Impact'),
  e('nova-soul', 'NOVA SOUL', 'female', 'Cosmic mixup', 'Cosmic Shift'),
  e('lady-thunder', 'LADY THUNDER', 'female', 'Vocal powerhouse', 'Vocal Thunder'),
  // secret final boss
  { id: 'the-executive', name: 'THE EXECUTIVE', gender: 'male', archetype: 'Final boss', superName: 'Hostile Takeover', secret: true },
];

/** Always-available fighters (the creator is added to selection only once unlocked). */
export const PLAYABLE: FighterDef[] = ROSTER.filter((r) => r.def?.playable && !r.creator).map((r) => r.def!);

export function getFighter(id: string): FighterDef {
  const f = PLAYABLE.find((d) => d.id === id);
  if (!f) throw new Error(`Unknown or unavailable fighter: ${id}`);
  return f;
}

/** Select / VS art for a roster id (undefined when the fighter has none). */
export function rosterArt(id: string | undefined): { portrait: string; full: string } | undefined {
  const r = ROSTER.find((x) => x.id === id);
  if (!r?.art) return undefined;
  const base = import.meta.env.BASE_URL;
  if (r.creator && CREATOR_PACK) return { portrait: base + CREATOR_PACK.portrait, full: base + CREATOR_PACK.art };
  return { portrait: `${base}assets/portraits/${r.id}.jpg`, full: `${base}assets/art/${r.id}.jpg` };
}
