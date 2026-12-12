/** Arena registry. Only implemented arenas are selectable. */
export interface ArenaInfo {
  id: string;
  name: string;
  description: string;
  playable: boolean;
}

export const ARENAS: ArenaInfo[] = [
  { id: 'underground', name: 'The Underground', description: 'Luxury underground nightclub: red and purple neon, DJ booth, smoke, a crowd that reacts to every hit.', playable: true },
  { id: 'studio', name: 'The Recording Studio', description: 'A high-end live room after midnight: oak floor, award records on the walls, and a producer riding the faders behind the glass.', playable: true },
  { id: 'mainstage', name: 'The Main Stage', description: 'Massive concert venue with LED walls and pyrotechnics.', playable: false },
  { id: 'rooftop', name: 'Above the City', description: 'Luxury rooftop at midnight.', playable: false },
  { id: 'awards', name: 'The Awards Show', description: 'Red carpet, golden statues, camera flashes.', playable: false },
  { id: 'nineties', name: 'Back to the 90s', description: 'Basketball court, original graffiti art, vintage cars.', playable: false },
  { id: 'mansion', name: 'Platinum Mansion', description: 'Marble, gold and a grand staircase.', playable: false },
  { id: 'soulcity', name: 'Soul City', description: 'Record stores, neon and live venues.', playable: false },
];
