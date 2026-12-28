import { create } from 'zustand'
import type { Color, PieceSymbol } from './game/rules'

/**
 * What the two in a capture say to each other: the attacker's challenge, the answer, and the last word of whoever falls.
 * They are said in passing, so each has to be read at a glance. Nothing here gives away what the stories of the two
 * kings tell, and nobody dies: whoever falls takes a seat and watches.
 */
type Part = 'strike' | 'answer' | 'fall'
type Lines = Record<Part, readonly string[]>
/** The longest line, in letters. */
export const LONGEST = 38

export const LINES: Record<`${Color}${PieceSymbol}`, Lines> = {
  // Young, afraid, and here all the same.
  wp: {
    strike: ['For home!', 'My knees shake. My sword does not!', 'I only walk forward!', 'Remember my face!', 'Small, but I am here!', 'One more step!', 'Mother, watch this!'],
    answer: ['I will not run!', 'You will have to get past me!', 'I promised to hold this square!', 'Come on, then!', 'I am not alone!'],
    fall: ['Did I hold long enough?', 'Go on without me!', 'I was almost there...', 'It was only one step more...', 'Tell them I stood.'],
  },
  // Gallant, quick, and in love with the charge.
  wn: {
    strike: ['Ride with the morning!', 'You looked left. I came right!', 'Hold on to your helmet!', 'Honour rides ahead of me!', 'Over the wall we go!', 'Make way for the light!'],
    answer: ['Steady, my friend. Steady!', 'I have ridden through worse!', 'My lance is ready!', 'A knight does not turn away!', 'Then let us ride!'],
    fall: ['Look after my horse...', 'What a ride it was...', 'My saddle is empty. Not my heart.', 'Ride on, all of you!', 'Well struck...'],
  },
  // Gentle, and sorry about it.
  wb: {
    strike: ['Light, guide my hand!', 'Forgive me for this!', 'Let the dawn answer you!', 'I pray for you. I strike as well!', 'Kneel before the light!', 'Mercy has an edge!'],
    answer: ['My faith is my shield!', 'You will not put this light out!', 'I am not afraid of the dark!', 'Be at peace, and be gone!', 'Heaven sees you!'],
    fall: ['I forgive you...', 'The light goes on without me...', 'Say a prayer for us both...', 'Keep the candles burning...', 'Peace, at last a little peace...'],
  },
  // A wall that talks as little as a wall.
  wr: {
    strike: ['The wall comes to you!', 'Move. I will not!', 'Stone remembers!', 'I have stood longer than you!', 'Break against me!', 'The gate is closed!'],
    answer: ['You strike at a mountain!', 'Behind me is my home!', 'Is that all?', 'Not one stone will fall!', 'Hit harder!'],
    fall: ['Even walls grow tired...', 'The gate... is open...', 'Build it again. Higher.', 'I held as long as I could...', 'Stone by stone...'],
  },
  // Warm, proud, and not to be crossed.
  wq: {
    strike: ['You have come far enough!', 'Look up. This is my sky!', 'I dance alone!', 'For every child of my kingdom!', 'Bow, or be blown away!', 'You woke the storm, not me!'],
    answer: ['Is this how you greet a queen?', 'My crown is not for you!', 'You are brave. It will not help!', 'Then dance with me!', 'I have stood in stronger winds!'],
    fall: ['Guard the king...', 'My people, do not weep...', 'The wind has turned...', 'A queen falls. Hope does not.', 'Keep my place on the board...'],
  },
  // Tired and kind, and still a king.
  wk: {
    strike: ['I did not want this!', 'A king fights beside his people!', 'Get away from my people!', 'My old arm still knows the way!', 'This ends here!', 'I ask no one to stand in my place!'],
    answer: ['Come, then!', 'I am still standing!', 'I will not leave them!'],
    fall: ['Forgive me...', 'My people...'],
  },
  // Hungry, cheeky and quick.
  bp: {
    strike: ['Nobody sees me coming!', 'I am tired of the front row!', 'Boo!', 'This one is mine!', 'I walked all night for this!', 'Shadows have teeth!', 'Out of my way!'],
    answer: ['Catch me first!', 'I have nothing to lose!', 'You are standing in my dark!', 'Bigger ones than you have tried!', 'Do your worst!'],
    fall: ['I nearly had you...', 'Hey! That is not fair...', 'The night has plenty more of us...', 'I was going to be a queen...', 'Fine. I was tired anyway...'],
  },
  // A hunter. He hears hearts beat.
  bn: {
    strike: ['Too late to run!', 'I can hear your heart!', 'The night has hooves!', 'Ride them down!', 'I never take the straight road!', 'Fear rides behind me!'],
    answer: ['You dare to meet me in the open?', 'My horse is not afraid of you!', 'I will ride through you!', 'Closer. Come closer!', 'The hunt is on!'],
    fall: ['Run free, my horse...', 'The hunter... hunted...', 'I will ride in your dreams...', 'The night is long. I will wait...', 'So this is how it feels...'],
  },
  // Cold, learned, whispering.
  bb: {
    strike: ['The stars foretold this!', 'Your name is in my book!', 'Hush. It is only the dark!', 'Your light is so very small!', 'I have read your last page!', 'Sleep now!'],
    answer: ['I foresaw you!', 'Your prayers will not reach me!', 'The dark does not break!', 'You do not know what you wake!', 'Such noise!'],
    fall: ['That... was not written...', 'The stars lied to me...', 'Another will turn the page...', 'How bright it is...', 'Remember what I told you...'],
  },
  // Slow, huge, and hungry for walls.
  br: {
    strike: ['Fall!', 'I am the night you cannot climb!', 'Your walls were made of sand!', 'The ground obeys me!', 'I crush what I meet!', 'Tremble!'],
    answer: ['You scratch at iron!', 'I do not move. I do not break!', 'Again. I felt nothing!', 'You are dust!', 'Stand still, little one!'],
    fall: ['The tower... falls...', 'Iron... bends...', 'You will hear me in the thunder...', 'So heavy...', 'The ground takes me back...'],
  },
  // Amused, elegant and dangerous.
  bq: {
    strike: ['Did you think I was sleeping?', 'How sweet. You brought a sword!', 'The night belongs to me!', 'Say goodbye to the sun!', 'I will wear your light!', 'You should have knelt!'],
    answer: ['Oh, now I am interested!', 'Careful. I bite!', 'You come to me? How charming!', 'Storms do not bow!', 'Show me, then!'],
    fall: ['How... rude...', 'The night will miss me...', 'I will be back before the moon...', 'So there is some fire in you...', 'My crown... do not touch my crown...'],
  },
  // Grim, and he never explains himself.
  bk: {
    strike: ['My night has no end!', 'You will kneel!', 'Do not make me do this twice!', 'I do not turn back!', 'The throne comes to you!', 'Out of the dark, I come!'],
    answer: ['You are not the first!', 'I have faced worse than you!', 'Then come!'],
    fall: ['Not yet...', 'My crown...'],
  },
}

/** Some meetings have words of their own, for the attacker's challenge. */
const MEETINGS: Record<string, readonly string[]> = {
  'p>q': ['Even queens can fall!', 'I was hoping for you!'], 'p>r': ['One stone at a time!', 'Big towers fall loudest!'], 'p>n': ['Get off that horse!'],
  'p>p': ['It is you or me!', 'We could have been friends!'], 'n>n': ['Finally, someone to race!'], 'b>b': ['Your prayers against mine!'],
  'r>r': ['Wall against wall!'], 'q>q': ['There is only one queen here!', 'I have waited for you!'], 'k>q': ['Even you will not stop me!'],
}

const last = new Map<string, string[]>()
/** One of them that has not been heard for a while. */
function pick(who: string, from: readonly string[], random: () => number) {
  const said = last.get(who) ?? [], fresh = from.filter((l) => !said.includes(l)), line = fresh[Math.floor(random() * fresh.length)] ?? from[0]
  last.set(who, [...said, line].slice(-Math.min(from.length - 1, 5)))
  return line
}
export function lineOf(color: Color, type: PieceSymbol, part: Part, against?: PieceSymbol, random = Math.random) {
  const own = MEETINGS[`${type}>${against}`]
  if (part === 'strike' && own && random() < 0.35) return pick(`${color}${type}>${against}`, own, random)
  return pick(`${color}${type}${part}`, LINES[`${color}${type}`][part], random)
}

/** How many more captures pass without a word. */
let quiet = Math.floor(Math.random() * 3)
/** Whether they speak in this capture: about one in three, never two in a row, so that words stay something special. */
export function speaks(random = Math.random) {
  if (quiet > 0) { quiet--; return false }
  quiet = 1 + Math.floor(random() * 3)
  return true
}

export interface Speech { key: number; color: Color; type: PieceSymbol; part: Part; text: string; /** Which side of the screen the speaker stands on. */ left: boolean }
/** The speech plates now on the screen. */
export const useWords = create<{ said: Speech[] }>()(() => ({ said: [] }))
let key = 0
/** Someone speaks. One of them has the word once at a time: a new line takes the place of the speaker's last one. */
export function say(s: Omit<Speech, 'key' | 'text'>, against?: PieceSymbol) {
  const speech = { ...s, key: ++key, text: lineOf(s.color, s.type, s.part, against) }
  useWords.setState(({ said }) => ({ said: s.part === 'fall' ? [speech] : [...said.filter((x) => x.color !== s.color), speech] }))
  return speech.key
}
export function hushed() { if (useWords.getState().said.length) useWords.setState({ said: [] }) }
