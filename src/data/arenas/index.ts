import { BACKDROP_ARENAS } from '../backdropArenaList';

/** Arena registry. Only implemented arenas are selectable. */
export interface ArenaInfo {
  id: string;
  name: string;
  description: string;
  playable: boolean;
}

/** Picks a random real arena when the player chooses "Random Arena". */
export const RANDOM_ARENA = 'random';

export const ARENAS: ArenaInfo[] = [
  { id: 'throne-room', name: 'The Throne Room', description: 'A dark royal hall: black marble, a crimson carpet up to a towering gold throne, and an empty crown turning above it.', playable: true },
  { id: 'underground', name: 'The Underground', description: 'Luxury underground nightclub: red and purple neon, DJ booth, smoke, a crowd that reacts to every hit.', playable: true },
  { id: 'studio', name: 'The Recording Studio', description: 'A high-end live room after midnight: oak floor, award records on the walls, and a producer riding the faders behind the glass.', playable: true },
  { id: RANDOM_ARENA, name: 'Random Arena', description: 'A different arena every fight.', playable: true },
  ...BACKDROP_ARENAS.map((a) => ({ id: a.id, name: a.name, description: 'Painted arena from the owner arena pack.', playable: true })),
];

export function resolveArena(id: string, rand: () => number = Math.random): string {
  if (id !== RANDOM_ARENA) return id;
  const pool = ARENAS.filter((a) => a.playable && a.id !== RANDOM_ARENA);
  return pool[Math.floor(rand() * pool.length) % pool.length].id;
}
