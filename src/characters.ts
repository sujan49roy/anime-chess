/**
 * The cast. These are stand-ins: to use real art, put a PNG, WebP or SVG with a
 * transparent background in public/characters and change `image` here. Any
 * number of characters works, and nothing else needs editing.
 */
export interface Character { id: string; name: string; image: string }

const file = (f: string) => `${import.meta.env.BASE_URL}characters/${f}`

export const CHARACTERS: Character[] = [
  { id: 'king', name: 'The king', image: file('king.svg') },
  { id: 'knight', name: 'The knight', image: file('knight.svg') },
  { id: 'queen', name: 'The queen', image: file('queen.svg') },
  { id: 'rook', name: 'The rook', image: file('rook.svg') },
  { id: 'bishop', name: 'The bishop', image: file('bishop.svg') },
  { id: 'pawn', name: 'The pawn', image: file('pawn.svg') },
]
