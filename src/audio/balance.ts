/**
 * The mix, in one place. Every sound has a part to play, and the part decides how loud it is, whatever its recording is:
 *
 *   lead    what the moment is about: a blow, a check, a king's fall. Everything else steps back for it.
 *   plain   what someone does: a piece is set down, a gate opens, a horse calls.
 *   small   what only makes it feel real: steps, cloth, the first tremble of a piece.
 *   air     what is far off, in the sky. One at a time, and seldom.
 *   bed     the place itself. One at a time.
 *   none    not heard. The picture says it already.
 *
 * The numbers are decibels (LUFS) at the loudest moment. Music lies under all of it; see `score.ts`.
 */
export type Part = 'lead' | 'plain' | 'small' | 'air' | 'bed' | 'none'
export const LEVEL: Record<Part, number> = { lead: -19, plain: -24, small: -31, air: -30, bed: -37, none: -99 }
/** How many of each part may be heard at once. */
export const MOST: Record<Part, number> = { lead: 2, plain: 3, small: 2, air: 1, bed: 2, none: 0 }
/** The least time between two sounds of a part, in seconds; `air` leaves long gaps. */
export const REST: Record<Part, number> = { lead: 0.25, plain: 0.12, small: 0.16, air: 14, bed: 0, none: 0 }

const list = (s: string) => s.split(' ')
const PARTS: [Part, string[]][] = [
  ['lead', list('blow-p blow-n blow-b blow-r blow-q blow-k die-k check duel-steel birth cagebreak crowndrop tunnel horn hoofland castle laugh')],
  ['small', list('lift form boot stomp hoof hoofsoft hoofsnow bootgrass bootsnow bootwood shoe kneel snort swing swing-light swing-wind wake-p wake-n wake-b wake-r wake-q appear glide roll soul seat return pic-1 pic-2 pic-3 pic-4 pic-5 pic-6 page paper quill tick bread setdown teardrop stone doves fireout tap panel away good leap tremble practice bowl icering')],
  ['air', list('sob titan-blow dragon-gold dragon-dark dragon-fire thunder howl crow')],
  ['none', list('aim slide fold rollstop vanish banner rockfall blast volley zap comet wings titan-draw cloth lantern leaf tread gust')],
]
const parts = new Map(PARTS.flatMap(([p, names]) => names.map((n) => [n, p] as const)))
export const partOf = (name: string): Part => parts.get(name) ?? (name.startsWith('bed-') ? 'bed' : 'plain')
/** How much a recording has to be turned down or up for its part. */
export const trim = (name: string, loud: number) => Math.min(2, 10 ** ((LEVEL[partOf(name)] - loud) / 20))
