import { useWords } from '../words'
import './words.css'

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

/** What the two in a capture say, each on the side of the screen where they stand. */
export function Words() {
  const said = useWords((s) => s.said)
  return (
    <div className="speeches">
      {said.map((s) => (
        <p key={s.key} className={`speech ${s.color} ${s.left ? 'left' : 'right'} ${s.part}`}>
          <small>{s.color === 'w' ? 'Ivory' : 'Midnight'} {NAME[s.type]}</small>
          <span>{s.text}</span>
        </p>
      ))}
    </div>
  )
}
